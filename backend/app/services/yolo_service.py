# backend/app/services/yolo_service.py
from datetime import datetime
import cv2
import numpy as np
from ultralytics import YOLO
import base64
from pathlib import Path
import time
from typing import List, Tuple, Optional, Dict, Any
import logging
import os
import torch

from ..config import settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class YOLOService:
    # Entrance boundary (green rectangle) – customize these coordinates
    ROI_X1 = 300
    ROI_Y1 = 30
    ROI_X2 = 1600
    ROI_Y2 = 1080

    # crossing line - middle of green zone
    CROSSING_LINE_X = 900
    # No global cooldown – we rely on _processed_track_ids per track

    # Person tracking memory
    _tracked_persons = {}
    _next_track_id = 0
    _prev_centers = []

    def __init__(self):
        self.model = None
        self.class_names = settings.PPE_CLASSES
        self.model_path = settings.MODEL_PATH
        # self.confidence_threshold = settings.CONFIDENCE_THRESHOLD
        logger.info(f"🔧 YOLO Service initialized")
        logger.info(f"📁 Model path from config: {self.model_path}")
        # logger.info(f"🎯 Confidence threshold: {self.confidence_threshold}")
        logger.info(f"📋 Expected classes from config: {self.class_names}")

        # Tracking state
        self._tracked_persons = {}
        self._processed_track_ids = set()
        self._track_first_x = {}
        self._next_track_id = 0
        self._last_id_reset_time = time.time()
        self._last_crossing_reset = datetime.now().date()
        self._last_shift_reset = datetime.now().date()
        self._ID_RESET_INTERVAL = 3600

    def parse_or_condition(self, item: str) -> Tuple[bool, List[str]]:
        if "_or_" in item:
            return True, item.split("_or_")
        return False, [item]

    def load_model(self) -> bool:
        """Load YOLO model - prioritize custom PPE model"""
        try:
            backend_dir = Path(__file__).parent.parent.parent
            possible_paths = [
                str(backend_dir / "models" / "yyolo8m_no_augment.pt"),
                "models/yolo8m_no_augment.pt",
                str(Path.cwd() / "models" / "yolo8m_no_augment.pt"),
                self.model_path,
                str(backend_dir / self.model_path),
                "yolo8m_no_augment.pt",
            ]
            logger.info(f"🔍 Searching for custom PPE model in:")
            for path in possible_paths:
                logger.info(f"  - {path}")

            for path in possible_paths:
                if os.path.exists(path):
                    try:
                        logger.info(f"✅ Found model at: {path}")
                        self.model = YOLO(path)

                        if torch.cuda.is_available():
                            self.model.to('cuda')
                            logger.info("🚀 Model moved to GPU")
                        else:
                            logger.warning("⚠️ GPU not available, using CPU")

                        self.model.fuse()
                        self.model.overrides['imgsz'] = 320
                        self.model.overrides['half'] = True if torch.cuda.is_available() else False

                        if hasattr(self.model, 'names') and self.model.names:
                            model_classes = self.model.names
                            logger.info(f"📋 Model classes loaded: {model_classes}")

                            if isinstance(model_classes, dict):
                                self.class_names = list(model_classes.values())
                            else:
                                self.class_names = list(model_classes)

                            logger.info(f"✅ Using model classes: {self.class_names}")

                            ppe_keywords = ['hard-hat', 'helmet', 'boots', 'gloves','jacket', 'mask', 'strap', 'belt']
                            has_ppe = any(keyword in str(self.class_names).lower() for keyword in ppe_keywords)

                            if len(self.class_names) > 10 and has_ppe:
                                logger.info(f"✅ PPE model confirmed with {len(self.class_names)} classes")
                            elif len(self.class_names) == 80:
                                logger.warning("⚠️ Appears to be a COCO model. Using config classes instead.")
                                self.class_names = settings.PPE_CLASSES
                            else:
                                logger.info(f"📋 Using model classes: {self.class_names}")
                        else:
                            logger.info(f"📋 Using config classes: {self.class_names}")

                        return True
                    except Exception as e:
                        logger.error(f"❌ Failed to load model from {path}: {e}")
                        continue

            logger.error("❌ Model not found in any of the paths")
            return False
        except Exception as e:
            logger.error(f"❌ Error loading model: {e}")
            return False

    def detect_image(self, image_path: str) -> Tuple[List[str], List[Dict], Optional[np.ndarray]]:
        if self.model is None:
            if not self.load_model():
                return [], [], None
        try:
            image = cv2.imread(image_path)
            if image is None:
                return [], [], None

            start_time = time.time()
            results = self.model(image_path, conf=self.confidence_threshold, verbose=False)
            processing_time = time.time() - start_time

            detected_items = []
            detections = []

            if len(results) > 0 and results[0].boxes is not None:
                boxes = results[0].boxes
                class_ids = boxes.cls.cpu().numpy().astype(int)
                confidences = boxes.conf.cpu().numpy()

                for i, class_id in enumerate(class_ids):
                    class_name = self.model.names.get(class_id, f"class_{class_id}") if hasattr(self.model, 'names') \
                        else (self.class_names[class_id] if class_id < len(self.class_names) else f"class_{class_id}")
                    detected_items.append(class_name)
                    detections.append({
                        "class": class_name,
                        "confidence": float(confidences[i]),
                        "bbox": boxes.xyxy[i].cpu().numpy().tolist()
                    })
                annotated_image = results[0].plot()
            else:
                annotated_image = image

            detected_items = list(dict.fromkeys(detected_items))
            return detected_items, detections, annotated_image
        except Exception as e:
            logger.error(f"❌ Detection error: {e}")
            return [], [], None

    def detect_frame(self, frame: np.ndarray) -> Tuple[List[str], List[Dict], np.ndarray]:
        if self.model is None:
            if not self.load_model():
                return [], [], frame
        try:
            # ── Step 1: run inference with near-zero conf so all boxes survive ──
            # Per-class filtering happens below in Python, not inside YOLO
            results = self.model(
                frame,
                conf=0.01,                          # pass everything through
                iou=settings.IOU_THRESHOLD,         # NMS fixed at 0.5
                verbose=False,
            )

            detected_items = []
            detections     = []
            kept_indices   = []   # track which boxes survive threshold filtering

            if len(results) > 0 and results[0].boxes is not None:
                boxes       = results[0].boxes
                class_ids   = boxes.cls.cpu().numpy().astype(int)
                confidences = boxes.conf.cpu().numpy()
                xyxy        = boxes.xyxy.cpu().numpy()

                # ── Step 2: apply per-class threshold ───────────────────────────
                for i, class_id in enumerate(class_ids):
                    class_name = (
                        self.model.names.get(class_id, f"class_{class_id}")
                        if hasattr(self.model, "names")
                        else (self.class_names[class_id]
                            if class_id < len(self.class_names)
                            else f"class_{class_id}")
                    )

                    # look up this class's threshold, fall back to default
                    threshold = settings.CLASS_THRESHOLDS.get(
                        class_name,
                        settings.DEFAULT_CONFIDENCE_THRESHOLD,
                    )

                    # ── only keep if score meets this class's threshold ─────────
                    if confidences[i] < threshold:
                        continue

                    kept_indices.append(i)
                    detected_items.append(class_name)
                    detections.append({
                        "class":      class_name,
                        "confidence": float(confidences[i]),
                        "bbox":       xyxy[i].tolist(),
                        "threshold":  threshold,   # useful for debugging
                    })

                # ── Step 3: draw only the kept boxes ────────────────────────────
                if kept_indices:
                    # filter the boxes tensor to kept indices only, then plot
                    import torch
                    kept_tensor = torch.tensor(kept_indices, dtype=torch.long)
                    results[0].boxes = results[0].boxes[kept_tensor]
                    annotated_frame  = results[0].plot()
                else:
                    annotated_frame = frame

            else:
                annotated_frame = frame

            detected_items = list(dict.fromkeys(detected_items))
            return detected_items, detections, annotated_frame

        except Exception as e:
            logger.error(f"❌ Frame detection error: {e}")
            return [], [], frame

    # ---------- FAST DETECTION (no I/O) for live camera ----------
    def detect_and_track(self, frame: np.ndarray, station_code: str = "ENT", camera_id: int = 1,
                        roi_x1=None, roi_y1=None, roi_x2=None, roi_y2=None,
                        crossing_line_x=None):
        """
        Lightweight version: tracks persons, accumulates PPE, detects crossing (both directions).
        Returns (annotated_frame, result_dict) with direction 'enter' or 'exit'.
        No database, no snapshot write, no alerts.
        """
        from .compliance import get_missing_ppe

        # Initialize per‑camera tracking dicts on first use
        if not hasattr(self, '_cam_tracked_persons'):
            self._cam_tracked_persons = {}
            self._cam_prev_centers = {}
            self._cam_processed_ids = {}
            self._cam_track_first_x = {}
            self._cam_last_shift_reset = {}
            self._cam_last_crossing_time = {}

        # Ensure structures exist for this camera
        if camera_id not in self._cam_tracked_persons:
            self._cam_tracked_persons[camera_id] = {}
            self._cam_prev_centers[camera_id] = []
            self._cam_processed_ids[camera_id] = set()
            self._cam_track_first_x[camera_id] = {}
            self._cam_last_shift_reset[camera_id] = datetime.now().date()
            self._cam_last_crossing_time[camera_id] = 0.0

        # Local references
        tracked_persons = self._cam_tracked_persons[camera_id]
        prev_centers = self._cam_prev_centers[camera_id]
        processed_ids = self._cam_processed_ids[camera_id]
        track_first_x = self._cam_track_first_x[camera_id]
        last_shift_reset = self._cam_last_shift_reset[camera_id]
        last_crossing_time = self._cam_last_crossing_time[camera_id]

        full_frame = frame.copy()
        h, w = full_frame.shape[:2]

        # Use passed ROI or class defaults
        rx1 = roi_x1 if roi_x1 is not None else self.ROI_X1
        ry1 = roi_y1 if roi_y1 is not None else self.ROI_Y1
        rx2 = roi_x2 if roi_x2 is not None else self.ROI_X2
        ry2 = roi_y2 if roi_y2 is not None else self.ROI_Y2
        line_x = crossing_line_x if crossing_line_x is not None else self.CROSSING_LINE_X

        # Day reset (per camera)
        today = datetime.now().date()
        if today != last_shift_reset:
            for tid, track in tracked_persons.items():
                track['entry_counted'] = False
                track['exit_counted'] = False
            track_first_x.clear()
            self._cam_last_shift_reset[camera_id] = today
            logger.info(f"Camera {camera_id}: Track IDs reset — new shift day")

        # Crop and detect (margins)
        left_margin = 300
        right_margin = 30
        top_margin = 30
        bot_margin = 30
        crop_x1 = max(0, rx1 - left_margin)
        crop_y1 = max(0, ry1 - top_margin)
        crop_x2 = min(w, rx2 + right_margin)
        crop_y2 = min(h, ry2 + bot_margin)
        crop = full_frame[crop_y1:crop_y2, crop_x1:crop_x2]

        detected_items, detections, annotated_crop = self.detect_frame(crop)
        full_frame[crop_y1:crop_y2, crop_x1:crop_x2] = annotated_crop

        # Draw zones
        cv2.rectangle(full_frame, (rx1, ry1), (rx2, ry2), (0, 255, 0), 3)
        cv2.putText(full_frame, "CHECK ZONE", (rx1 + 10, ry1 - 10),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        cv2.line(full_frame, (line_x, ry1), (line_x, ry2), (0, 255, 255), 2)
        cv2.putText(full_frame, "CHECK LINE", (line_x + 10, ry1 + 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)

        # Shift bboxes
        for det in detections:
            det['bbox'][0] += crop_x1
            det['bbox'][1] += crop_y1
            det['bbox'][2] += crop_x1
            det['bbox'][3] += crop_y1

        if "person" not in detected_items:
            tracked_persons.clear()
            self._cam_prev_centers[camera_id] = []
            return full_frame, None

        # Person tracking
        current_time = time.time()
        person_dets = [d for d in detections if d['class'] == 'person']
        current_centers = []
        for d in person_dets:
            x1b, y1b, x2b, y2b = d['bbox']
            cx = (x1b + x2b) / 2.0
            cy = (y1b + y2b) / 2.0
            person_ppe = set()
            for det in detections:
                if det['class'] == 'person':
                    continue
                dx = (det['bbox'][0] + det['bbox'][2]) / 2
                dy = (det['bbox'][1] + det['bbox'][3]) / 2
                if (x1b - 80 <= dx <= x2b + 80 and y1b - 80 <= dy <= y2b + 80):
                    person_ppe.add(det['class'])
            current_centers.append((cx, cy, d, person_ppe))

        active_track_ids = set()
        for (cx, cy, _, person_ppe) in current_centers:
            best_id = -1
            best_dist = 150.0
            for tid, track in tracked_persons.items():
                tx, ty = track['center']
                dist = np.hypot(cx - tx, cy - ty)
                if dist < best_dist:
                    best_dist = dist
                    best_id = tid
            if best_id >= 0:
                track = tracked_persons[best_id]
                track['center'] = (cx, cy)
                track['last_seen'] = current_time
                track['ppe_items'].update(person_ppe)
                track['min_x'] = min(track.get('min_x', cx), cx)
                track['max_x'] = max(track.get('max_x', cx), cx)
                active_track_ids.add(best_id)
            else:
                tid = self._next_track_id
                self._next_track_id += 1
                tracked_persons[tid] = {
                    'center': (cx, cy),
                    'ppe_items': set(person_ppe),
                    'last_seen': current_time,
                    'first_x': cx,
                    'first_seen': current_time,
                    'min_x': cx,
                    'max_x': cx,
                    'entry_counted': False,
                    'exit_counted': False,
                }
                track_first_x[tid] = cx
                active_track_ids.add(tid)

        # Remove stale tracks
        stale = [tid for tid, t in tracked_persons.items() if current_time - t['last_seen'] > 2.0]
        for tid in stale:
            del tracked_persons[tid]
            track_first_x.pop(tid, None)

        # Prepare for crossing
        curr_centers_list = [(track['center'], tid) for tid in active_track_ids if (track := tracked_persons.get(tid))]
        prev_centers = list(prev_centers)
        self._cam_prev_centers[camera_id] = [c[0] for c in curr_centers_list]
        if not prev_centers:
            return full_frame, None

        # Crossing detection
        crossing_track_id = None
        crossing_direction = None
        matched_prev = set()
        for prev_cx, prev_cy in prev_centers:
            best_dist = 150.0
            best_idx = -1
            for i, ((cur_cx, cur_cy), _) in enumerate(curr_centers_list):
                if i in matched_prev:
                    continue
                dist = np.hypot(prev_cx - cur_cx, prev_cy - cur_cy)
                if dist < best_dist:
                    best_dist = dist
                    best_idx = i
            if best_idx >= 0:
                matched_prev.add(best_idx)
                cur_cx = curr_centers_list[best_idx][0][0]
                cur_cy = curr_centers_list[best_idx][0][1]
                cur_tid = curr_centers_list[best_idx][1]
                track_obj = tracked_persons.get(cur_tid)
                if not track_obj:
                    continue
                min_x = track_obj.get('min_x', cur_cx)
                max_x = track_obj.get('max_x', cur_cx)
                if min_x < line_x <= cur_cx and ry1 <= cur_cy <= ry2:
                    crossing_track_id = cur_tid
                    crossing_direction = 'enter'
                    logger.info(f"Camera {camera_id}: Track {cur_tid} ENTERED (left→right) | min_x={min_x:.0f} cur_x={cur_cx:.0f}")
                    break
                if max_x > line_x >= cur_cx and ry1 <= cur_cy <= ry2:
                    crossing_track_id = cur_tid
                    crossing_direction = 'exit'
                    logger.info(f"Camera {camera_id}: Track {cur_tid} EXITED (right→left) | max_x={max_x:.0f} cur_x={cur_cx:.0f}")
                    break

        if crossing_track_id is None:
            return full_frame, None

        track = tracked_persons.get(crossing_track_id)
        if not track:
            return full_frame, None

        if crossing_direction == 'exit' and track.get('exit_counted'):
            logger.info(f"Camera {camera_id}: Track {crossing_track_id} exit already counted – skip")
            return full_frame, None
        if crossing_direction == 'enter' and track.get('entry_counted'):
            logger.info(f"Camera {camera_id}: Track {crossing_track_id} entry already counted – skip")
            return full_frame, None

        if crossing_direction == 'exit':
            track['exit_counted'] = True
            result = {
                'track_id': crossing_track_id,
                'detected_items': [],
                'missing_items': [],
                'is_compliant': True,
                'confidence': 0.0,
                'frame_for_snapshot': None,
                'direction': 'exit',
            }
            logger.info(f"Camera {camera_id}: Exit counted for track {crossing_track_id}")
            return full_frame, result

        # Entry direction: PPE check
        time_tracked = current_time - track.get('first_seen', current_time)
        if time_tracked < 2.0:
            logger.info(f"Camera {camera_id}: Track {crossing_track_id} – waiting for PPE accumulation")
            return full_frame, None

        accumulated_items = list(track['ppe_items'])
        missing = get_missing_ppe(station_code, accumulated_items + ['person'])
        is_compliant = len(missing) == 0
        confidence = max((d['confidence'] for d in detections), default=0)

        track['entry_counted'] = True
        result = {
            'track_id': crossing_track_id,
            'detected_items': accumulated_items,
            'missing_items': missing,
            'is_compliant': is_compliant,
            'confidence': confidence,
            'frame_for_snapshot': full_frame if not is_compliant else None,
            'direction': 'enter',
        }
        return full_frame, result
    # ---------- ORIGINAL DETECTION (with DB saving) – kept for compatibility ----------
    def detect_video(
        self,
        video_path: str,
        station_code: str,
        frame_interval: int = 3,
        db=None
    ) -> List[Dict]:
        """Process video file frame by frame for PPE compliance."""
        from ..models import Inspection, Station
        from .compliance import get_missing_ppe

        if self.model is None:
            if not self.load_model():
                return []

        should_close_db = False
        if db is None:
            from ..database import SessionLocal
            db = SessionLocal()
            should_close_db = True

        results = []

        try:
            cap = cv2.VideoCapture(video_path)
            if not cap.isOpened():
                logger.error(f"Could not open video: {video_path}")
                return []

            fps = cap.get(cv2.CAP_PROP_FPS) or 25
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            frame_count = 0
            last_inspection_time = 0
            cooldown = 3.0

            logger.info(f"Processing video: {total_frames} frames at {fps} FPS")

            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                frame_count += 1
                if frame_count % frame_interval != 0:
                    continue

                timestamp = frame_count / fps
                current_time = timestamp

                if current_time - last_inspection_time < cooldown:
                    continue

                detected_items, detections, annotated_frame = self.detect_frame(frame)

                if "person" not in detected_items:
                    continue

                missing = get_missing_ppe(station_code, detected_items + ['person'])

                logger.info(f"Frame {frame_count} | t={timestamp:.1f}s | Detected: {detected_items} | Missing: {missing}")

                _, buffer = cv2.imencode('.jpg', annotated_frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
                frame_b64 = base64.b64encode(buffer).decode('utf-8')

                try:
                    station = db.query(Station).filter(Station.code == station_code).first()
                    if station:
                        inspection = Inspection(
                            station_id=station.id,
                            detected_items=detected_items,
                            missing_items=missing,
                            people_count=1,
                            is_compliant=(len(missing) == 0),
                            source='video',
                            confidence=max(d['confidence'] for d in detections) if detections else 0,
                            camera_id = None,
                        )
                        db.add(inspection)
                        db.commit()
                        db.refresh(inspection)

                        if not inspection.is_compliant:
                            from .alert_services import alert_service   # ✅ fixed import
                            alert_service.queue_alert(
                                inspection_id=inspection.id,
                                station_name=station.name,
                                missing_items=missing,
                                screenshot_path=None
                            )

                        results.append({
                            "frame": frame_count,
                            "timestamp": round(timestamp, 2),
                            "total_frames": total_frames,
                            "fps": fps,
                            "detected_items": detected_items,
                            "missing_items": missing,
                            "is_compliant": len(missing) == 0,
                            "people_count": 1,
                            "inspection_id": inspection.id,
                            "annotated_frame": frame_b64,
                        })

                        last_inspection_time = current_time

                except Exception as e:
                    db.rollback()
                    logger.error(f"Error saving inspection at frame {frame_count}: {e}")

            cap.release()
            logger.info(f"Video processing complete. {len(results)} inspections recorded.")
            return results

        except Exception as e:
            logger.error(f"Video detection error: {e}")
            return []
        finally:
            if should_close_db:
                db.close()

    def get_missing_items(self, detected_items: List[str], station_requirements: List[str]) -> List[str]:
        ppe_detected = [item for item in detected_items if item != "person"]
        detected_set = set(ppe_detected)
        missing = []
        for req in station_requirements:
            is_or, options = self.parse_or_condition(req)
            if is_or:
                if not any(opt in detected_set for opt in options):
                    missing.append(req)
            else:
                if req not in detected_set:
                    missing.append(req)
        return missing

    def is_compliant(self, missing_items: List[str]) -> bool:
        return len(missing_items) == 0

    def get_people_count(self, detected_items: List[str]) -> int:
        return detected_items.count("person")

    def detect_and_check_entrance(
        self,
        frame: np.ndarray,
        station_code: str = "ENT",
        db=None
    ):
        """
        Original version with DB saving – kept for compatibility.
        """
        from ..models import Inspection, Station
        from .compliance import get_missing_ppe
        import os

        full_frame = frame.copy()
        h, w = full_frame.shape[:2]

        today = datetime.now().date()
        if today != self._last_shift_reset:
            self._processed_track_ids.clear()
            self._track_first_x.clear()
            self._last_shift_reset = today
            logger.info("🔄 Track IDs reset — new shift day")

        left_margin = 200
        right_margin = 30
        top_margin = 30
        bot_margin = 30
        rx1 = max(0, self.ROI_X1 - left_margin)
        ry1 = max(0, self.ROI_Y1 - top_margin)
        rx2 = min(w, self.ROI_X2 + right_margin)
        ry2 = min(h, self.ROI_Y2 + bot_margin)
        crop = full_frame[ry1:ry2, rx1:rx2]

        detected_items, detections, annotated_crop = self.detect_frame(crop)

        full_frame[ry1:ry2, rx1:rx2] = annotated_crop

        cv2.rectangle(full_frame, (self.ROI_X1, self.ROI_Y1), (self.ROI_X2, self.ROI_Y2), (0, 255, 0), 3)
        cv2.putText(full_frame, "CHECK ZONE", (self.ROI_X1 + 10, self.ROI_Y1 - 10),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        cv2.line(full_frame, (self.CROSSING_LINE_X, self.ROI_Y1), (self.CROSSING_LINE_X, self.ROI_Y2), (0, 255, 255), 2)
        cv2.putText(full_frame, "CHECK LINE", (self.CROSSING_LINE_X + 10, self.ROI_Y1 + 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)

        for det in detections:
            det['bbox'][0] += rx1
            det['bbox'][1] += ry1
            det['bbox'][2] += rx1
            det['bbox'][3] += ry1

        if "person" not in detected_items:
            self._tracked_persons.clear()
            self._prev_centers.clear()
            return full_frame, None

        current_time = time.time()
        person_dets = [d for d in detections if d['class'] == 'person']
        current_centers = []

        for d in person_dets:
            x1b, y1b, x2b, y2b = d['bbox']
            cx = (x1b + x2b) / 2.0
            cy = (y1b + y2b) / 2.0
            person_ppe = set()
            for det in detections:
                if det['class'] == 'person':
                    continue
                dx = (det['bbox'][0] + det['bbox'][2]) / 2
                dy = (det['bbox'][1] + det['bbox'][3]) / 2
                if (x1b - 80 <= dx <= x2b + 80 and y1b - 80 <= dy <= y2b + 80):
                    person_ppe.add(det['class'])
            current_centers.append((cx, cy, d, person_ppe))

        active_track_ids = set()
        for (cx, cy, person_det, person_ppe) in current_centers:
            best_id = -1
            best_dist = 150.0
            for tid, track in self._tracked_persons.items():
                tx, ty = track['center']
                dist = np.hypot(cx - tx, cy - ty)
                if dist < best_dist:
                    best_dist = dist
                    best_id = tid
            if best_id >= 0:
                track = self._tracked_persons[best_id]
                track['center'] = (cx, cy)
                track['last_seen'] = current_time
                track['ppe_items'].update(person_ppe)
                track['min_x'] = min(track.get('min_x', cx), cx)
                track['max_x'] = max(track.get('max_x', cx), cx)
                active_track_ids.add(best_id)
            else:
                tid = self._next_track_id
                self._next_track_id += 1
                self._tracked_persons[tid] = {
                    'center': (cx, cy),
                    'ppe_items': set(person_ppe),
                    'last_seen': current_time,
                    'first_x': cx,
                    'first_seen': current_time,
                    'min_x': cx,
                    'max_x': cx,
                }
                self._track_first_x[tid] = cx
                active_track_ids.add(tid)

        logger.info(f"Active tracks: {len(active_track_ids)}")
        for tid in active_track_ids:
            track = self._tracked_persons.get(tid)
            if track:
                cx, cy = track['center']
                logger.info(
                    f"  Track {tid} | center=({cx:.0f},{cy:.0f}) | "
                    f"first_x={self._track_first_x.get(tid, 0):.0f} | "
                    f"min_x={track.get('min_x', cx):.0f} | "
                    f"ppe={track['ppe_items']} | processed={tid in self._processed_track_ids}"
                )

        stale = [tid for tid, t in self._tracked_persons.items() if current_time - t['last_seen'] > 2.0]
        for tid in stale:
            del self._tracked_persons[tid]
            self._track_first_x.pop(tid, None)

        curr_centers_list = [(track['center'], tid) for tid in active_track_ids if (track := self._tracked_persons.get(tid))]
        prev_centers = list(self._prev_centers)
        self._prev_centers = [c[0] for c in curr_centers_list]

        if not prev_centers:
            return full_frame, None

        crossing_track_id = None
        matched_prev = set()

        for prev_cx, prev_cy in prev_centers:
            best_dist = 150.0
            best_idx = -1
            for i, ((cur_cx, cur_cy), _) in enumerate(curr_centers_list):
                if i in matched_prev:
                    continue
                dist = np.hypot(prev_cx - cur_cx, prev_cy - cur_cy)
                if dist < best_dist:
                    best_dist = dist
                    best_idx = i
            if best_idx >= 0:
                matched_prev.add(best_idx)
                cur_cx = curr_centers_list[best_idx][0][0]
                cur_cy = curr_centers_list[best_idx][0][1]
                cur_tid = curr_centers_list[best_idx][1]

                if cur_tid in self._processed_track_ids:
                    continue

                track_obj = self._tracked_persons.get(cur_tid)
                min_x = track_obj.get('min_x', cur_cx) if track_obj else cur_cx

                if (min_x < self.CROSSING_LINE_X <= cur_cx and self.ROI_Y1 <= cur_cy <= self.ROI_Y2):
                    crossing_track_id = cur_tid
                    logger.info(f"🚶 Track {cur_tid} crossed CROSSING_LINE_X={self.CROSSING_LINE_X} | min_x={min_x:.0f} cur_x={cur_cx:.0f}")
                    break

        if crossing_track_id is None:
            return full_frame, None

        track = self._tracked_persons.get(crossing_track_id)
        if not track:
            return full_frame, None

        min_x = track.get('min_x', 9999)
        if min_x >= self.CROSSING_LINE_X:
            logger.info(f"Track {crossing_track_id} min_x={min_x:.0f} >= {self.CROSSING_LINE_X} – exiting, skip")
            return full_frame, None

        if crossing_track_id in self._processed_track_ids:
            logger.info(f"Track {crossing_track_id} already counted – skip")
            return full_frame, None

        if current_time - self._last_crossing_time <= self.CROSSING_COOLDOWN:
            logger.info(f"Cooldown active – skip")
            return full_frame, None
        self._last_crossing_time = current_time

        time_tracked = current_time - track.get('first_seen', current_time)
        if time_tracked < 2.0:
            logger.info(f"Track {crossing_track_id} – waiting for PPE accumulation ({time_tracked:.1f}s < 2.0s)")
            return full_frame, None

        accumulated_items = list(track['ppe_items'])
        missing = get_missing_ppe(station_code, accumulated_items + ['person'])

        logger.info(f"{'─'*40}")
        logger.info(f"🚶 Person crossing | Track {crossing_track_id}")
        logger.info(f"📍 Station: {station_code}")
        logger.info(f"✅ Detected PPE: {accumulated_items}")
        logger.info(f"❌ Missing PPE:  {missing}")
        logger.info(f"📋 Compliant:   {len(missing) == 0}")
        logger.info(f"{'─'*40}")

        should_close_db = False
        if db is None:
            from ..database import SessionLocal
            db = SessionLocal()
            should_close_db = True

        try:
            station_obj = db.query(Station).filter(Station.code == station_code).first()
            if not station_obj:
                logger.error(f"❌ Station {station_code} not found in DB")
                return full_frame, None

            is_compliant = len(missing) == 0

            inspection = Inspection(
                station_id     = station_obj.id,
                detected_items = accumulated_items,
                missing_items  = missing,
                people_count   = 1,
                is_compliant   = is_compliant,
                source         = 'camera',
                track_id       = crossing_track_id,
                confidence     = max(d['confidence'] for d in detections) if detections else 0,
            )
            db.add(inspection)
            db.commit()
            db.refresh(inspection)
            logger.info(f"💾 Inspection {inspection.id} saved | compliant={is_compliant}")

            screenshot_path = None
            if not is_compliant:
                try:
                    os.makedirs("static/uploads", exist_ok=True)
                    snap_path = os.path.abspath(os.path.join(
                        "static/uploads",
                        f"violation_{inspection.id}_{int(time.time())}.jpg"
                    ))
                    saved = cv2.imwrite(snap_path, full_frame)
                    if saved:
                        screenshot_path = snap_path
                        inspection.screenshot_path = screenshot_path
                        db.commit()
                        logger.info(f"📸 Snapshot saved: {snap_path}")
                    else:
                        logger.error("❌ cv2.imwrite failed")
                except Exception as e:
                    logger.error(f"❌ Snapshot error: {e}")

            self._processed_track_ids.add(crossing_track_id)
            logger.info(f"✅ Track {crossing_track_id} marked as processed")

            if not is_compliant:
                from .alert_services import alert_service   # ✅ fixed import
                logger.info(f"🚨 Queuing Telegram alert for inspection {inspection.id}")
                alert_service.queue_alert(
                    inspection_id   = inspection.id,
                    station_name    = station_obj.name,
                    missing_items   = list(missing),
                    screenshot_path = screenshot_path
                )
                logger.info(f"📤 Alert queued for inspection {inspection.id}")

            return full_frame, inspection

        except Exception as e:
            db.rollback()
            logger.error(f"❌ DB error: {e}")
            return full_frame, None
        finally:
            if should_close_db:
                db.close()


# Create singleton instance
yolo_service = YOLOService()