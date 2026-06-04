# backend/app/services/rtsp_service.py
import cv2
import threading
import time
import logging
import queue
from typing import Optional
import numpy as np

from .yolo_service import yolo_service
from ..models import Inspection, Station
from ..database import SessionLocal
from ..services.alert_services import alert_service

logger = logging.getLogger(__name__)


class RTSPCamera:
    def __init__(self, rtsp_url: str):
        self.rtsp_url = rtsp_url
        self.cap = None
        self.current_raw_frame = None
        self.annotated_frame = None
        self.display_frame = None
        self.is_running = False
        self.lock = threading.Lock()
        self.fps = 0
        self.frame_count = 0
        self.last_time = time.time()
        self.capture_thread = None
        self.detection_thread = None
        self.saver_thread = None
        self.detection_active = False
        self.saver_running = False
        self.db = None
        self.save_queue = queue.Queue()

    def start(self, station_code: str = "ENT") -> bool:
        try:
            logger.info(f"Connecting to RTSP camera: {self.rtsp_url}")
            self.cap = cv2.VideoCapture(self.rtsp_url)
            self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

            if not self.cap.isOpened():
                logger.error("Failed to open RTSP stream")
                return False

            # Warmup: read a few frames to stabilise
            for _ in range(5):
                ret, frame = self.cap.read()
                if ret:
                    self.current_raw_frame = frame
                    break
                time.sleep(0.1)

            from ..database import SessionLocal
            self.db = SessionLocal()

            self.is_running = True
            self.detection_active = True
            self.saver_running = True

            self.capture_thread = threading.Thread(target=self._capture_loop, daemon=True)
            self.detection_thread = threading.Thread(target=self._detection_loop, args=(station_code,), daemon=True)
            self.saver_thread = threading.Thread(target=self._saver_loop, daemon=True)

            self.capture_thread.start()
            self.detection_thread.start()
            self.saver_thread.start()

            logger.info("✅ RTSP camera + detection + saver started")
            return True
        except Exception as e:
            logger.error(f"Error starting RTSP camera: {e}")
            return False

    def _capture_loop(self):
        logger.info("Capture loop started (low‑latency mode)")
        reconnect_delay = 1.0

        while self.is_running and self.cap is not None:
            try:
                # Grab the next frame (fast, does not decode)
                if not self.cap.grab():
                    # If grab fails, fallback to read (slower)
                    ret, frame = self.cap.read()
                    if not ret or frame is None:
                        raise Exception("Frame read failed")
                else:
                    # Retrieve the decoded frame
                    ret, frame = self.cap.retrieve()
                    if not ret or frame is None:
                        raise Exception("Frame retrieve failed")

                reconnect_delay = 1.0   # reset on success

                with self.lock:
                    self.current_raw_frame = frame
                    # Only update display_frame if no annotated frame yet
                    if self.annotated_frame is None:
                        self.display_frame = frame

                self.frame_count += 1
                now = time.time()
                if now - self.last_time >= 1.0:
                    self.fps = self.frame_count
                    self.frame_count = 0
                    self.last_time = now
                    logger.debug(f"📷 Capture FPS: {self.fps}")

            except Exception as e:
                logger.warning(f"Capture error: {e} — reconnecting in {reconnect_delay}s")
                time.sleep(reconnect_delay)
                self._reconnect()
                reconnect_delay = min(reconnect_delay * 2, 10.0)

        logger.info("Capture loop exited")

    def get_raw_frame(self) -> Optional[np.ndarray]:
        """Thread-safe copy of the latest raw frame."""
        with self.lock:
            if self.current_raw_frame is not None:
                return self.current_raw_frame.copy()
        return None

    def _detection_loop(self, station_code: str):
        logger.info("Detection loop started (high speed mode)")
        last_run = 0
        # Target ~30 FPS detection – adjust based on your GPU
        min_interval = 0.033          # 30 Hz (if too heavy, set to 0.05 → 20 Hz)

        while self.detection_active and self.is_running:
            # Get the latest raw frame (non‑blocking copy)
            raw = self.get_raw_frame()
            if raw is None:
                time.sleep(0.001)     # very short wait when no frame
                continue

            now = time.time()
            # Wait only if we are running faster than the model can handle
            if now - last_run < min_interval:
                # Instead of sleeping, we yield the CPU briefly
                time.sleep(0.001)
                continue

            last_run = time.time()

            try:
                # Fast detection – no I/O
                annotated, result = yolo_service.detect_and_track(raw, station_code=station_code)

                with self.lock:
                    self.annotated_frame = annotated
                    self.display_frame = annotated

                if result is not None:
                    self.save_queue.put(result)

            except Exception as e:
                logger.error(f"Detection error: {e}")
                with self.lock:
                    self.display_frame = raw

        logger.info("Detection loop exited")

    def _saver_loop(self):
        logger.info("Saver loop started")
        while self.saver_running and self.is_running:
            try:
                job = self.save_queue.get(timeout=1.0)
            except queue.Empty:
                continue
            try:
                db = SessionLocal()
                station_obj = db.query(Station).filter(Station.code == "ENT").first()
                if not station_obj:
                    logger.error("Station ENT not found")
                    continue

                inspection = Inspection(
                    station_id=station_obj.id,
                    detected_items=job['detected_items'],
                    missing_items=job['missing_items'],
                    people_count=1,
                    is_compliant=job['is_compliant'],
                    source='camera',
                    track_id=job['track_id'],
                    confidence=job['confidence']
                )
                db.add(inspection)
                db.commit()
                db.refresh(inspection)

                screenshot_path = None
                if not job['is_compliant'] and job.get('frame_for_snapshot') is not None:
                    import os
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
                    alert_service.queue_alert(
                        inspection_id=inspection.id,
                        station_name=station_obj.name,
                        missing_items=job['missing_items'],
                        screenshot_path=screenshot_path
                    )
                logger.info(f"💾 Saved inspection {inspection.id} (compliant={job['is_compliant']})")
            except Exception as e:
                logger.error(f"Saver error: {e}", exc_info=True)
                db.rollback()
            finally:
                db.close()
            self.save_queue.task_done()
        logger.info("Saver loop exited")

    def get_frame(self) -> Optional[np.ndarray]:
        """Get latest display frame – always available, never blocks."""
        with self.lock:
            if self.display_frame is not None:
                return self.display_frame.copy()
            if self.current_raw_frame is not None:
                return self.current_raw_frame.copy()
        return None

    def stop(self):
        logger.info("🛑 Stopping RTSP camera...")
        self.is_running = False
        self.detection_active = False
        self.saver_running = False

        # Wait for threads
        for t in [self.detection_thread, self.saver_thread, self.capture_thread]:
            if t and t.is_alive():
                t.join(timeout=3)

        # Close DB
        if self.db:
            try:
                self.db.close()
            except Exception as e:
                logger.error(f"DB close error: {e}")
            self.db = None

        # Release camera
        if self.cap:
            try:
                self.cap.release()
            except Exception as e:
                logger.error(f"Camera release error: {e}")
            self.cap = None

        with self.lock:
            self.current_raw_frame = None
            self.display_frame = None
            self.annotated_frame = None

        logger.info("✅ RTSP camera stopped")

    def _reconnect(self):
        try:
            logger.info(f"🔄 Reconnecting to: {self.rtsp_url}")
            if self.cap:
                self.cap.release()
                self.cap = None

            self.cap = cv2.VideoCapture(self.rtsp_url)
            self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

            if self.cap.isOpened():
                # Test read
                ret, _ = self.cap.read()
                if ret:
                    logger.info("✅ RTSP reconnected successfully")
                    # Reset FPS counter
                    self.frame_count = 0
                    self.last_time = time.time()
                else:
                    logger.error("❌ Reconnected but frame read failed")
                    self.cap.release()
                    self.cap = None
            else:
                logger.error("❌ Failed to reopen RTSP stream")
                self.cap = None
        except Exception as e:
            logger.error(f"Reconnection failed: {e}")
            self.cap = None


# Global instance
rtsp_camera = None

def get_rtsp_camera():
    return rtsp_camera

def init_rtsp_camera(rtsp_url: str, station_code: str = "ENT"):
    global rtsp_camera
    rtsp_camera = RTSPCamera(rtsp_url)
    return rtsp_camera.start(station_code=station_code)