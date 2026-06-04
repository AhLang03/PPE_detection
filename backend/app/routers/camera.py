# backend/app/routers/camera.py
# backend/app/routers/camera.py

import asyncio
import base64
import logging
import time
import threading
import queue
from typing import Optional, Dict
import os
import cv2
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse

from ..services.yolo_service import yolo_service
from ..models import Inspection, Station
from ..database import SessionLocal
from ..services.alert_services import alert_service

from ..config import settings   # ✅ ONLY SOURCE OF CONFIG

logger = logging.getLogger(__name__)
cv2.setNumThreads(1)

router = APIRouter(prefix="/api/camera", tags=["Camera"])

# =========================
# CAMERA CONFIG (CLEAN)
# =========================
CAMERA_URLS: Dict[int, str] = settings.camera_urls

CAMERA_ROIS = {
    1: {
        "roi_x1": 300,
        "roi_y1": 30,
        "roi_x2": 1600,
        "roi_y2": 1080,
        "crossing_line_x": 900,
    },
    2: {
        "roi_x1": 450,
        "roi_y1": 120,
        "roi_x2": 2480,
        "roi_y2": 1440,
        "crossing_line_x": 1800,
    },
}
class CameraService:
    def __init__(self, camera_id: int, stream_url: str, roi_config: dict):
        self.camera_id = camera_id
        self.stream_url = stream_url
        self.roi_config = roi_config
        self.cap: Optional[cv2.VideoCapture] = None
        self.current_frame = None
        self.display_frame = None
        self.annotated_frame = None
        self.is_running = False
        self.lock = threading.Lock()
        self.display_lock = threading.Lock()
        self._init_lock = threading.Lock()
        self.fps = 0
        self.frame_count = 0
        self.last_time = time.time()
        self._capture_thread: Optional[threading.Thread] = None
        self._detection_thread: Optional[threading.Thread] = None
        self._display_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self._detection_active = False
        self.db = None
        self.last_detection_result = None
        self.save_queue = queue.Queue()
        self.saver_thread: Optional[threading.Thread] = None
        self.saver_running = False
        self._violation_time = 0.0
        self.VIOLATION_RESET_SECONDS = 3.0  

    def start(self) -> bool:
        if not self._init_lock.acquire(blocking=False):
            logger.warning(f"Camera {self.camera_id} init in progress")
            return self.is_running
        try:
            if self.is_running:
                logger.info(f"Camera {self.camera_id} already running")
                return True

            self._stop_internal()
            self._stop_event.clear()
            logger.info(f"Starting camera {self.camera_id}")

            cap = self._open_capture()
            if cap is None:
                logger.error(f"Camera {self.camera_id}: failed to open capture")
                return False

            from ..database import SessionLocal
            self.db = SessionLocal()

            # Warmup – read 5 frames
            warmup_success = False
            for _ in range(5):
                ret, frame = cap.read()
                if ret and frame is not None:
                    warmup_success = True
                    with self.lock:
                        self.current_frame = frame
                    break
                time.sleep(0.1)
            if not warmup_success:
                logger.error(f"Camera {self.camera_id} warmup failed")
                cap.release()
                return False

            with self.lock:
                self.cap = cap
                self.is_running = True
                self.frame_count = 0
                self.fps = 0
                self.last_time = time.time()

            self._capture_thread = threading.Thread(
                target=self._capture_loop, daemon=True, name=f"cam{self.camera_id}_capture"
            )
            self._capture_thread.start()

            self._display_thread = threading.Thread(
                target=self._display_loop, daemon=True, name=f"cam{self.camera_id}_display"
            )
            self._display_thread.start()

            # Detection thread (uses shared YOLO model)
            if not yolo_service.model:
                logger.info("Loading YOLO model...")
                yolo_service.load_model()

            self._detection_active = True
            self._detection_thread = threading.Thread(
                target=self._detection_loop, daemon=True, name=f"cam{self.camera_id}_detection"
            )
            self._detection_thread.start()

            self.saver_running = True
            self.saver_thread = threading.Thread(
                target=self._saver_loop, daemon=True, name=f"cam{self.camera_id}_saver"
            )
            self.saver_thread.start()

            logger.info(f"Camera {self.camera_id} started successfully")
            return True
        except Exception as e:
            logger.error(f"Error starting camera {self.camera_id}: {e}", exc_info=True)
            return False
        finally:
            self._init_lock.release()

    def _open_capture(self) -> Optional[cv2.VideoCapture]:
        try:
            cap = cv2.VideoCapture(self.stream_url, cv2.CAP_FFMPEG)
            if cap.isOpened():
                cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                cap.set(cv2.CAP_PROP_FPS, 25)
                logger.info(f"Camera {self.camera_id}: stream opened")
                return cap
            else:
                cap.release()
                logger.error(f"Camera {self.camera_id}: cannot open stream")
                return None
        except Exception as e:
            logger.error(f"Camera {self.camera_id}: open error {e}")
            return None

    def _capture_loop(self):
        logger.info(f"Camera {self.camera_id}: capture loop started")
        reconnect_delay = 1.0
        while not self._stop_event.is_set():
            with self.lock:
                cap = self.cap
                running = self.is_running
            if not running or cap is None:
                break

            try:
                if not cap.grab():
                    ret, frame = cap.read()
                    if not ret or frame is None:
                        raise Exception("Frame read failed")
                else:
                    ret, frame = cap.retrieve()
                    if not ret or frame is None:
                        raise Exception("Frame retrieve failed")

                reconnect_delay = 1.0
                with self.lock:
                    self.current_frame = frame
                    if self.annotated_frame is None:
                        self.display_frame = frame

                self.frame_count += 1
                now = time.time()
                if now - self.last_time >= 1.0:
                    self.fps = self.frame_count
                    self.frame_count = 0
                    self.last_time = now
                    logger.debug(f"Camera {self.camera_id}: capture FPS {self.fps}")

            except Exception as e:
                logger.warning(f"Camera {self.camera_id}: capture error {e} — reconnecting in {reconnect_delay}s")
                time.sleep(reconnect_delay)
                self._reconnect()
                reconnect_delay = min(reconnect_delay * 2, 10.0)

        with self.lock:
            if self.cap:
                self.cap.release()
                self.cap = None
        logger.info(f"Camera {self.camera_id}: capture loop exited")

    def _reconnect(self):
        try:
            if self.cap:
                self.cap.release()
            self.cap = self._open_capture()
            if self.cap and self.cap.isOpened():
                logger.info(f"Camera {self.camera_id}: reconnected")
            else:
                self.cap = None
        except Exception as e:
            logger.error(f"Camera {self.camera_id}: reconnect failed {e}")
            self.cap = None

    def _display_loop(self):
        logger.info(f"Camera {self.camera_id}: display loop started")
        ANNOTATION_MAX_AGE = 1.0
        while not self._stop_event.is_set():
            with self.lock:
                raw = self.current_frame.copy() if self.current_frame is not None else None
            if raw is None:
                time.sleep(0.002)
                continue

            # Draw ROI and crossing line
            cv2.rectangle(raw, (self.roi_config["roi_x1"], self.roi_config["roi_y1"]),
                        (self.roi_config["roi_x2"], self.roi_config["roi_y2"]), (0, 255, 0), 3)
            cv2.putText(raw, "CHECK ZONE",
                        (self.roi_config["roi_x1"] + 10, self.roi_config["roi_y1"] - 10),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
            cv2.line(raw, (self.roi_config["crossing_line_x"], self.roi_config["roi_y1"]),
                    (self.roi_config["crossing_line_x"], self.roi_config["roi_y2"]), (0, 255, 255), 2)
            cv2.putText(raw, "CHECK LINE",
                        (self.roi_config["crossing_line_x"] + 10, self.roi_config["roi_y1"] + 30),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)

            with self.display_lock:
                annotated = self.annotated_frame
                annotated_time = getattr(self, '_annotated_timestamp', 0)

            now = time.time()
            if annotated is not None and (now - annotated_time) < ANNOTATION_MAX_AGE:
                with self.display_lock:
                    self.display_frame = annotated
            else:
                with self.display_lock:
                    self.display_frame = raw

            time.sleep(0.005)  # small yield

        logger.info(f"Camera {self.camera_id}: display loop exited")

    def _detection_loop(self):
        logger.info(f"Camera {self.camera_id}: detection loop started")
        last_run = 0
        min_interval = 0.1   # 10 FPS detection (0.05 = 20 FPS)– adjust per hardware
        frame_counter = 0
        detection_count = 0
        detection_last_time = time.time()
        while self._detection_active and not self._stop_event.is_set():
            frame_counter +=1
            if frame_counter % 2 !=0:
                time.sleep(0.001)
                continue
            
            now = time.time()
            if now - last_run < min_interval:
                time.sleep(0.001)
                continue

            with self.lock:
                raw = self.current_frame.copy() if self.current_frame is not None else None
            if raw is None:
                time.sleep(0.001)
                continue

            last_run = time.time()
            try:
                # Pass ROI parameters from self.roi_config
                annotated, result = yolo_service.detect_and_track(
                    raw, station_code="ENT", camera_id=self.camera_id,
                    roi_x1=self.roi_config["roi_x1"],
                    roi_y1=self.roi_config["roi_y1"],
                    roi_x2=self.roi_config["roi_x2"],
                    roi_y2=self.roi_config["roi_y2"],
                    crossing_line_x=self.roi_config["crossing_line_x"]
                )

                with self.display_lock:
                    self.annotated_frame = annotated
                    self._annotated_timestamp = time.time()
                    self.display_frame = annotated
                    self.last_detection_result = result

                if result is not None:
                    # Add camera_id to result for storage
                    result['camera_id'] = self.camera_id
                    self.save_queue.put(result)
                    # stamp violation time
                    if result.get('direction') == 'enter' and not result.get('is_compliant'):
                        with self.display_lock:
                            self._violation_time = time.time()

                detection_count += 1
                if time.time() - detection_last_time >= 1.0:
                    logger.info(f"Camera {self.camera_id}: detection FPS {detection_count}")
                    detection_count = 0
                    detection_last_time = time.time()
            except Exception as e:
                logger.error(f"Camera {self.camera_id}: detection error {e}")
                with self.lock:
                    raw_fallback = self.current_frame.copy() if self.current_frame is not None else None
                if raw_fallback is not None:
                    with self.display_lock:
                        self.display_frame = raw_fallback
                time.sleep(0.1)
        logger.info(f"Camera {self.camera_id}: detection loop exited")

    def _saver_loop(self):
        logger.info(f"Camera {self.camera_id}: saver loop started")
        while self.saver_running and not self._stop_event.is_set():
            try:
                job = self.save_queue.get(timeout=1.0)
            except queue.Empty:
                continue
            try:
                db = SessionLocal()
                station_obj = db.query(Station).filter(Station.code == "ENT").first()
                if not station_obj:
                    logger.error(f"Camera {self.camera_id}: Station ENT not found")
                    continue

                inspection = Inspection(
                    camera_id=job.get('camera_id', self.camera_id),
                    station_id=station_obj.id,
                    detected_items=job['detected_items'],
                    missing_items=job['missing_items'],
                    people_count=1,
                    is_compliant=job['is_compliant'],
                    source='camera',
                    track_id=job['track_id'],
                    confidence=job['confidence'],
                    direction=job.get('direction', 'enter')
                )
                db.add(inspection)
                db.commit()
                db.refresh(inspection)

                screenshot_path = None
                if not job['is_compliant'] and job.get('frame_for_snapshot') is not None:
                    os.makedirs("static/uploads", exist_ok=True)
                    snap_path = os.path.abspath(os.path.join(
                        "static/uploads",
                        f"violation_{inspection.id}_{int(time.time())}.jpg"
                    ))
                    saved = cv2.imwrite(snap_path, job['frame_for_snapshot'])
                    if saved:
                        screenshot_path = snap_path
                        inspection.screenshot_path = screenshot_path
                        db.commit()

                if not job['is_compliant']:
                    # Map camera ID to friendly name
                    camera_name = None
                    if self.camera_id == 1:
                        camera_name = "Main Gate P9"
                    elif self.camera_id == 2:
                        camera_name = "Main Gate P8"
                    else:
                        camera_name = f"Camera {self.camera_id}"
                        
                    alert_service.queue_alert(
                        inspection_id=inspection.id,
                        station_name=station_obj.name,
                        missing_items=job['missing_items'],
                        screenshot_path=screenshot_path,
                        camera_id=self.camera_id,
                        camera_name=camera_name
                    )
                logger.info(f"Camera {self.camera_id}: saved inspection {inspection.id} (compliant={job['is_compliant']})")
            except Exception as e:
                logger.error(f"Camera {self.camera_id}: saver error {e}", exc_info=True)
                db.rollback()
            finally:
                db.close()
            self.save_queue.task_done()
        logger.info(f"Camera {self.camera_id}: saver loop exited")

    def get_frame_base64(self) -> Optional[str]:
        with self.display_lock:
            frame = self.display_frame.copy() if self.display_frame is not None else None
        if frame is None:
            with self.lock:
                raw = self.current_frame.copy() if self.current_frame is not None else None
            if raw is None:
                return None
            cv2.rectangle(raw, (yolo_service.ROI_X1, yolo_service.ROI_Y1),
                          (yolo_service.ROI_X2, yolo_service.ROI_Y2), (0, 255, 0), 3)
            cv2.putText(raw, "CHECK ZONE", (yolo_service.ROI_X1 + 10, yolo_service.ROI_Y1 - 10),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
            frame = raw
        try:
            success, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
            if success:
                return base64.b64encode(buffer).decode('utf-8')
        except Exception as e:
            logger.error(f"Camera {self.camera_id}: encoding error {e}")
        return None

    def get_fps(self) -> int:
        return self.fps

    def _stop_internal(self):
        self.is_running = False
        self._stop_event.set()
        self._detection_active = False
        self.saver_running = False

        with self.lock:
            if self.cap:
                self.cap.release()
                self.cap = None
            self.current_frame = None
            self.fps = 0
            self.frame_count = 0

        for t in [self._capture_thread, self._display_thread, self._detection_thread, self.saver_thread]:
            if t and t.is_alive():
                t.join(timeout=2.0)

        with self.display_lock:
            self.display_frame = None
            self.annotated_frame = None

        if self.db:
            self.db.close()
            self.db = None

    def stop(self):
        with self._init_lock:
            if not self.is_running:
                return
            self._stop_internal()
        logger.info(f"Camera {self.camera_id} stopped")


class CameraManager:
    def __init__(self):
        self.cameras: Dict[int, CameraService] = {}
        self.urls = CAMERA_URLS

    def start_camera(self, camera_id: int) -> bool:
        if camera_id in self.cameras and self.cameras[camera_id].is_running:
            return True
        if camera_id not in self.urls:
            logger.error(f"No URL for camera {camera_id}")
            return False
        cam = CameraService(camera_id, self.urls[camera_id], CAMERA_ROIS[camera_id])
        if cam.start():
            self.cameras[camera_id] = cam
            return True
        return False

    def stop_camera(self, camera_id: int) -> bool:
        if camera_id in self.cameras:
            self.cameras[camera_id].stop()
            del self.cameras[camera_id]
            return True
        return False

    def stop_all(self):
        for cam_id in list(self.cameras.keys()):
            self.stop_camera(cam_id)

    def get_camera(self, camera_id: int) -> Optional[CameraService]:
        return self.cameras.get(camera_id)

    def get_status(self, camera_id: int):
        cam = self.get_camera(camera_id)
        if cam and cam.is_running:
            return {
                "status": "running",
                "fps": cam.get_fps(),
                "has_frame": cam.current_frame is not None,
                "stream_url": self.urls.get(camera_id),
            }
        return {"status": "stopped", "fps": 0, "has_frame": False, "stream_url": None}


camera_manager = CameraManager()


# ---------- FastAPI Endpoints ----------
@router.post("/start/{camera_id}")
async def start_camera(
    camera_id: int,
    request: dict = None
):
    if request and request.get('url'):
        # Optionally update URL for this camera
        camera_manager.urls[camera_id] = request['url']
    success = camera_manager.start_camera(camera_id)
    if success:
        cam = camera_manager.get_camera(camera_id)
        return {"status": "success", "message": f"Camera {camera_id} started", "fps": cam.get_fps() if cam else 0}
    else:
        raise HTTPException(status_code=500, detail=f"Failed to start camera {camera_id}")

@router.get("/stream/{camera_id}")
async def video_feed(camera_id: int):
    cam = camera_manager.get_camera(camera_id)
    if not cam or not cam.is_running:
        raise HTTPException(status_code=400, detail=f"Camera {camera_id} not running")
    async def generate():
        last_sent_time = 0
        target_interval = 1 / 25
        while True:
            if not cam.is_running:
                await asyncio.sleep(0.1)
                continue
            now = time.time()
            if now - last_sent_time < target_interval:
                await asyncio.sleep(0.001)
                continue
            with cam.display_lock:
                frame = cam.display_frame
                if frame is not None:
                    frame = frame.copy()
            if frame is None:
                await asyncio.sleep(0.01)
                continue
            loop = asyncio.get_event_loop()
            frame_bytes = await loop.run_in_executor(
                None,
                lambda f=frame: cv2.imencode('.jpg', f, [cv2.IMWRITE_JPEG_QUALITY, 70])[1].tobytes()
            )
            yield (b'--frame\r\nContent-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
            last_sent_time = time.time()
    return StreamingResponse(generate(), media_type="multipart/x-mixed-replace; boundary=frame")

@router.websocket("/ws/stream/{camera_id}")
async def websocket_stream(websocket: WebSocket, camera_id: int):
    await websocket.accept()
    logger.info(f"📡 WebSocket connected for camera {camera_id}")

    cam = camera_manager.get_camera(camera_id)
    if not cam or not cam.is_running:
        await websocket.send_json({"error": f"Camera {camera_id} not running"})
        await websocket.close()
        return

    last_sent_time = 0
    target_interval = 1 / 25
    frame_count = 0
    last_log_time = time.time()

    try:                                    # ✅ wrap entire loop
        while True:
            if not cam.is_running:
                await asyncio.sleep(0.1)
                continue

            now = time.time()
            if now - last_sent_time < target_interval:
                await asyncio.sleep(0.001)
                continue

            with cam.display_lock:
                frame = cam.display_frame
                if frame is not None:
                    frame = frame.copy()

            if frame is None:
                await asyncio.sleep(0.01)
                continue

            loop = asyncio.get_event_loop()
            jpeg_bytes = await loop.run_in_executor(
                None,
                lambda f=frame: cv2.imencode(
                    '.jpg', f, [cv2.IMWRITE_JPEG_QUALITY, 65]
                )[1].tobytes()
            )
            frame_b64 = base64.b64encode(jpeg_bytes).decode('utf-8')

            # ✅ Violation check
            violation = False
            now_t = time.time()
            with cam.display_lock:
                v_time = getattr(cam, '_violation_time', 0.0)
            if now_t - v_time < cam.VIOLATION_RESET_SECONDS:
                violation = True

            await websocket.send_json({
                "frame": frame_b64,
                "fps": cam.get_fps(),
                "timestamp": time.time(),
                "violation": violation,
                "camera_id": camera_id,     # ✅ include camera_id
            })

            last_sent_time = time.time()

            # ✅ FPS log
            frame_count += 1
            now = time.time()
            if now - last_log_time >= 5.0:
                logger.info(f"📡 Camera {camera_id} WebSocket FPS: {frame_count // 5}")
                frame_count = 0
                last_log_time = now

    except WebSocketDisconnect:             # ✅ handle disconnect cleanly
        logger.info(f"📡 Camera {camera_id} WebSocket disconnected")
    except Exception as e:
        logger.error(f"📡 Camera {camera_id} WebSocket error: {e}")

@router.post("/stop/{camera_id}")
async def stop_camera(camera_id: int):
    camera_manager.stop_camera(camera_id)
    return {"status": "stopped", "message": f"Camera {camera_id} stopped"}

@router.post("/stop-all")
async def stop_all_cameras():
    camera_manager.stop_all()
    return {"status": "stopped", "message": "All cameras stopped"}

@router.get("/status/{camera_id}")
async def get_status(camera_id: int):
    return camera_manager.get_status(camera_id)