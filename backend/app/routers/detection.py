# backend/app/routers/detection.py
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
import numpy as np
from pathlib import Path
from typing import List, Optional, Dict, Any
from .. import crud, schemas
from ..database import get_db
from ..services.yolo_service import yolo_service
from ..services.telegram_service import telegram_service
from ..config import settings
from ..utils import save_base64_image, create_thumbnail
import tempfile, os, json, base64, asyncio, cv2, uuid, time, shutil
import logging
from datetime import datetime, time, timedelta
from fastapi import Query
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload
from pytz import timezone
local_tz = timezone('Asia/Phnom_Penh')
logger = logging.getLogger(__name__)

router = APIRouter(tags=["detection"])

# Store active WebSocket connections
active_connections: Dict[str, WebSocket] = {}
@router.post("/api/detection/camera-capture", response_model=schemas.DetectionResponse)
async def detect_from_camera(
    background_tasks: BackgroundTasks,
    request: schemas.CameraCaptureRequest,
    db: AsyncSession = Depends(get_db)
):
    """Detect PPE from camera capture"""
    # Get station
    station = await crud.get_station_by_code(db, request.station_code)
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")
    
    # Save image
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"camera_{station.code}_{timestamp}_{uuid.uuid4().hex[:8]}.jpg"
    file_path = upload_dir / filename
    
    # Decode and save base64 image
    try:
        image_data = request.image
        if ',' in image_data:
            image_data = image_data.split(',')[1]
        
        img_bytes = base64.b64decode(image_data)
        with open(file_path, 'wb') as f:
            f.write(img_bytes)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")
    
    # Run detection
    start_time = time.time()
    result = yolo_service.detect_image(str(file_path))
    
    if isinstance(result, tuple) and len(result) == 3:
        detected_items, detections, annotated_image = result
    else:
        detected_items = result
        detections = []
        annotated_image = None
    
    processing_time = time.time() - start_time
    
    if annotated_image is not None:
        annotated_path = upload_dir / f"annotated_{filename}"
        cv2.imwrite(str(annotated_path), annotated_image)
        screenshot_path = upload_dir / f"screenshot_{filename}"
        cv2.imwrite(str(screenshot_path), annotated_image)
    else:
        annotated_path = None
        screenshot_path = None
    
    # Convert annotated image to base64
    annotated_base64 = None
    if annotated_path and annotated_path.exists():
        with open(annotated_path, "rb") as img_file:
            annotated_base64 = base64.b64encode(img_file.read()).decode('utf-8')
    
    people_count = detected_items.count("person") if "person" in detected_items else 0
    ppe_detected = [item for item in detected_items if item != "person"]
    
    # ✅ GUARD: if no person, return success without saving
    if "person" not in detected_items:
        return schemas.DetectionResponse(
            success=True,
            inspection_id=None,
            detected_items=ppe_detected,
            missing_items=[],
            is_compliant=True,
            people_count=0,
            annotated_image=annotated_base64,
            alert_sent=False
        )
    
    # Check missing items
    station_requirements = station.get_requirements() if hasattr(station, 'get_requirements') else station.requirements
    missing_items = yolo_service.get_missing_items(detected_items, station_requirements)
    is_compliant = yolo_service.is_compliant(missing_items)
    
    # Create inspection
    inspection_data = schemas.InspectionCreate(
        station_id=station.id,
        source="camera",
        detected_items=ppe_detected,
        missing_items=missing_items,
        people_count=people_count,
        image_path=str(file_path),
        screenshot_path=str(screenshot_path) if screenshot_path else None,
        confidence=settings.CONFIDENCE_THRESHOLD,
        processing_time=processing_time
    )
    
    inspection = await crud.create_inspection(db, inspection_data)
    
    alert_sent = False
    if missing_items and screenshot_path and telegram_service.bot:
        background_tasks.add_task(
            telegram_service.send_alert,
            inspection_id=inspection.id,
            station_name=station.name,
            missing_items=missing_items,
            screenshot_path=str(screenshot_path)
        )
        alert_sent = True
        await crud.update_inspection_alert_status(db, inspection.id, True)
    
    return schemas.DetectionResponse(
        success=True,
        inspection_id=inspection.id,
        detected_items=ppe_detected,
        missing_items=missing_items,
        is_compliant=is_compliant,
        people_count=people_count,
        annotated_image=annotated_base64,
        alert_sent=alert_sent
    )


@router.websocket("/api/detection/ws")
async def detection_websocket(websocket: WebSocket):
    """WebSocket for real-time detection"""
    await websocket.accept()
    client_id = str(uuid.uuid4())
    active_connections[client_id] = websocket
    
    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            
            if message.get("type") == "frame":
                image_data = message.get("image")
                station_code = message.get("station_code")
                
                if image_data and station_code:
                    if ',' in image_data:
                        image_data = image_data.split(',')[1]
                    
                    img_bytes = base64.b64decode(image_data)
                    nparr = np.frombuffer(img_bytes, np.uint8)
                    frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                    
                    result = yolo_service.detect_frame(frame)
                    
                    if isinstance(result, tuple) and len(result) == 3:
                        detected_items, detections, annotated_frame = result
                    else:
                        detected_items = result
                        detections = []
                        annotated_frame = frame
                    
                    _, buffer = cv2.imencode('.jpg', annotated_frame)
                    annotated_base64 = base64.b64encode(buffer).decode('utf-8')
                    
                    await websocket.send_json({
                        "type": "detection_result",
                        "detected_items": detected_items,
                        "detections": detections,
                        "annotated_image": annotated_base64
                    })
            
            elif message.get("type") == "ping":
                await websocket.send_json({"type": "pong", "timestamp": datetime.now().isoformat()})
                
    except WebSocketDisconnect:
        if client_id in active_connections:
            del active_connections[client_id]
    except Exception as e:
        print(f"WebSocket error: {e}")
    finally:
        if client_id in active_connections:
            del active_connections[client_id]

@router.get("/api/detection/history")
async def get_detection_history(
    skip: int = 0,
    limit: int = 50,
    station_id: Optional[int] = None,
    camera_id: Optional[int] = None,
    start_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="YYYY-MM-DD"),
    db: AsyncSession = Depends(get_db)
):
    from ..models import Inspection

    query = select(Inspection).options(selectinload(Inspection.station))
    count_query = select(func.count()).select_from(Inspection)

    if station_id is not None:
        query = query.where(Inspection.station_id == station_id)
        count_query = count_query.where(Inspection.station_id == station_id)
    if camera_id is not None:
        query = query.where(Inspection.camera_id == camera_id)
        count_query = count_query.where(Inspection.camera_id == camera_id)
    if start_date:
        start = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
        query = query.where(Inspection.created_at >= start)
        count_query = count_query.where(Inspection.created_at >= start)
    if end_date:
        end = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
        query = query.where(Inspection.created_at <= end)
        count_query = count_query.where(Inspection.created_at <= end)

    # Order by oldest first (ascending) so page 1 shows earliest records in range
    query = query.order_by(Inspection.created_at.asc()).offset(skip).limit(limit)

    result = await db.execute(query)
    inspections = result.scalars().all()
    total_result = await db.execute(count_query)
    total = total_result.scalar() or 0

    return {
        "items": inspections,
        "total": total,
        "skip": skip,
        "limit": limit
    }

@router.get("/api/detection/recent", response_model=List[schemas.RecentActivity])
async def get_recent_detections(
    limit: int = 10,
    db: AsyncSession = Depends(get_db)
):
    """Get recent detections"""
    activities = await crud.get_recent_activity(db, limit=limit)
    return activities


@router.get("/api/detection/{inspection_id}", response_model=schemas.Inspection)
async def get_inspection_details(
    inspection_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Get inspection details by ID"""
    inspection = await crud.get_inspection(db, inspection_id)
    if not inspection:
        raise HTTPException(status_code=404, detail="Inspection not found")
    return inspection

@router.websocket("/ws/video-detection/{station_code}")
async def websocket_video_detection(
    websocket: WebSocket,
    station_code: str,
):
    await websocket.accept()
    tmp_path = None

    try:
        meta = await websocket.receive_json()
        filename = meta.get("filename", "video.mp4")
        filesize = meta.get("filesize", 0)

        chunks = []
        received = 0
        while received < filesize:
            chunk = await websocket.receive_bytes()
            chunks.append(chunk)
            received += len(chunk)

        video_bytes = b"".join(chunks)

        suffix = os.path.splitext(filename)[1] or ".mp4"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(video_bytes)
            tmp_path = tmp.name

        from ..database import SessionLocal
        from ..services.yolo_service import yolo_service
        from ..services.compliance import get_missing_ppe
        from ..services.alert_services import alert_service
        from ..models import Inspection, Station
        import cv2

        sync_db = SessionLocal()
        try:
            cap = cv2.VideoCapture(tmp_path)
            if not cap.isOpened():
                await websocket.send_json({
                    "type": "error",
                    "message": "Could not open video file"
                })
                return

            fps = cap.get(cv2.CAP_PROP_FPS) or 25
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            frame_count = 0
            inspection_count = 0
            violation_count = 0
            compliant_count = 0

            # ✅ Remove cooldown — send every frame with person detected
            # ✅ Only skip frames for DB saving, not for display
            last_saved_time = -3.0
            save_cooldown = 10.0      # save inspection every 3 seconds
            frame_interval = 2       # process every 2nd frame for performance

            # ✅ Pre-fetch station once — not inside the loop
            station = sync_db.query(Station).filter(
                Station.code == station_code
            ).first()

            if not station:
                await websocket.send_json({
                    "type": "error",
                    "message": f"Station {station_code} not found"
                })
                return

            logger.info(f"Processing video for station: {station.name}")

            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                frame_count += 1
                if frame_count % frame_interval != 0:
                    continue

                timestamp = frame_count / fps
                progress = round((frame_count / total_frames) * 100)

                # Run YOLO detection
                detected_items, detections, annotated_frame = yolo_service.detect_frame(frame)
                inspection_id = None
                missing = []
                is_compliant = True

                # ✅ Encode annotated frame
                _, buffer = cv2.imencode('.jpg', annotated_frame,
                                        [cv2.IMWRITE_JPEG_QUALITY, 80])
                frame_b64 = base64.b64encode(buffer).decode('utf-8')

                # ✅ Only do compliance check + DB save when person detected
                # and cooldown has passed
                if "person" in detected_items:
                    missing = get_missing_ppe(station_code, detected_items + ['person'])
                    is_compliant = len(missing) == 0

                    if timestamp - last_saved_time >= save_cooldown:
                        # ✅ Save snapshot before DB save
                        snapshot_path = None
                        if not is_compliant:
                            try:
                                snapshot_file = tempfile.NamedTemporaryFile(
                                    delete=False,
                                    suffix='.jpg',
                                    dir='static/uploads'
                                )
                                snapshot_file.write(buffer.tobytes())
                                snapshot_file.close()
                                snapshot_path = snapshot_file.name
                                logger.info(f"📸 Snapshot saved: {snapshot_path}")
                            except Exception as e:
                                logger.error(f"Failed to save snapshot: {e}")
                                snapshot_path = None

                        try:
                            inspection = Inspection(
                                station_id=station.id,
                                detected_items=detected_items,
                                missing_items=missing,
                                is_compliant=is_compliant,
                                source='video',
                                confidence=max(
                                    d['confidence'] for d in detections
                                ) if detections else 0,
                                camera_id = None,
                            )
                            sync_db.add(inspection)
                            sync_db.commit()
                            sync_db.refresh(inspection)
                            inspection_id = inspection.id
                            last_saved_time = timestamp

                            logger.info(f"Saved inspection {inspection_id} | missing: {missing}")

                            if not is_compliant:
                                asyncio.create_task(
                                    alert_service.queue_alert(
                                        inspection_id=inspection.id,
                                        station_name=station.name,
                                        missing_items=missing,
                                        screenshot_path=snapshot_path  # ✅ pass snapshot
                                    )
                                )

                        except Exception as e:
                            sync_db.rollback()
                            logger.error(f"DB error at frame {frame_count}: {e}")

                        # ✅ Count outside try/except
                        inspection_count += 1
                        if is_compliant:
                            compliant_count += 1
                        else:
                            violation_count += 1
                # ✅ Send every frame to frontend for smooth display
                await websocket.send_json({
                    "type": "frame",
                    "frame": frame_count,
                    "timestamp": round(timestamp, 2),
                    "total_frames": total_frames,
                    "progress": progress,
                    "fps": fps,
                    "annotated_frame": frame_b64,
                    "detected_items": detected_items,
                    "missing_items": missing,
                    "is_compliant": is_compliant,
                    "people_count": 0,
                    "inspection_id": inspection_id,
                })

                # ✅ Yield control between frames
                await asyncio.sleep(0)

            cap.release()

            await websocket.send_json({
                "type": "complete",
                "total_inspections": inspection_count,
                "violations": violation_count,
                "compliant": compliant_count,
            })

        finally:
            sync_db.close()

    except WebSocketDisconnect:
        logger.info("Video WebSocket disconnected")
    except Exception as e:
        logger.error(f"WebSocket video error: {e}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except:
            pass
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)