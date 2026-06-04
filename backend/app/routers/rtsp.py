# backend/app/routers/rtsp.py
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
import cv2
import threading
import time
import base64
import logging
from typing import Optional
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/rtsp", tags=["RTSP"])

class RTSPStartRequest(BaseModel):
    rtsp_url: str

class RTSPService:
    def __init__(self):
        self.cap = None
        self.current_frame = None
        self.is_running = False
        self.lock = threading.Lock()
        self.fps = 0
        self.frame_count = 0
        self.last_time = time.time()
        self.rtsp_url = None
        self.error_message = None
    
    def start(self, rtsp_url: str):
        self.rtsp_url = rtsp_url
        self.error_message = None
        
        try:
            logger.info(f"Connecting to RTSP: {rtsp_url}")
            
            # Try to open the stream with different backends
            self.cap = cv2.VideoCapture(rtsp_url, cv2.CAP_FFMPEG)
            
            if not self.cap.isOpened():
                # Try with default backend
                self.cap = cv2.VideoCapture(rtsp_url)
                
            if not self.cap.isOpened():
                self.error_message = "Failed to open RTSP stream"
                logger.error(self.error_message)
                return False
            
            # Set buffer size to reduce latency
            self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            
            # Try to read first frame
            ret, frame = self.cap.read()
            if not ret:
                self.error_message = "Failed to read first frame from RTSP stream"
                logger.error(self.error_message)
                self.cap.release()
                return False
            
            self.current_frame = frame
            self.is_running = True
            
            # Start capture thread
            capture_thread = threading.Thread(target=self._capture_frames, daemon=True)
            capture_thread.start()
            
            logger.info(f"✅ RTSP stream started successfully")
            return True
            
        except Exception as e:
            self.error_message = f"Error starting RTSP: {str(e)}"
            logger.error(self.error_message)
            return False
    
    def _capture_frames(self):
        frame_read_count = 0
        last_log_time = time.time()
        
        while self.is_running and self.cap is not None:
            try:
                ret, frame = self.cap.read()
                frame_read_count += 1
                
                if ret:
                    with self.lock:
                        self.current_frame = frame
                    
                    # Update FPS every second
                    current_time = time.time()
                    if current_time - self.last_time >= 1.0:
                        self.fps = self.frame_count
                        self.frame_count = 0
                        self.last_time = current_time
                        logger.debug(f"RTSP FPS: {self.fps}")
                    else:
                        self.frame_count += 1
                else:
                    # Log every 5 seconds if no frames
                    if time.time() - last_log_time > 5:
                        logger.warning(f"No frames received for 5 seconds. Frames read: {frame_read_count}")
                        last_log_time = time.time()
                    
                    # Try to reconnect
                    time.sleep(0.5)
                    if self.cap:
                        self.cap.release()
                    self.cap = cv2.VideoCapture(self.rtsp_url)
                    if not self.cap.isOpened():
                        logger.error("Failed to reconnect to RTSP stream")
                        self.is_running = False
                        break
                    
            except Exception as e:
                logger.error(f"Frame capture error: {e}")
                time.sleep(0.5)
    
    def get_frame(self):
        with self.lock:
            if self.current_frame is not None:
                return self.current_frame.copy()
        return None
    
    def get_frame_base64(self):
        frame = self.get_frame()
        if frame is not None:
            _, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
            return base64.b64encode(buffer).decode('utf-8')
        return None
    
    def get_fps(self):
        return self.fps
    
    def get_error(self):
        return self.error_message
    
    def stop(self):
        self.is_running = False
        if self.cap:
            self.cap.release()
        logger.info("RTSP stream stopped")

# Create global instance
rtsp_service = RTSPService()

@router.post("/start")
async def start_rtsp(request: RTSPStartRequest):
    """Start RTSP camera stream"""
    success = rtsp_service.start(request.rtsp_url)
    if success:
        return {"status": "success", "message": "RTSP camera started", "fps": 0}
    else:
        error_msg = rtsp_service.get_error() or "Failed to start RTSP camera"
        raise HTTPException(status_code=500, detail=error_msg)

@router.get("/frame")
async def get_frame():
    """Get current frame as base64"""
    if not rtsp_service.is_running:
        raise HTTPException(status_code=400, detail="RTSP camera not started. Call /start first.")
    
    frame_base64 = rtsp_service.get_frame_base64()
    if frame_base64:
        return {"frame": frame_base64, "fps": rtsp_service.get_fps()}
    else:
        return {"frame": None, "fps": 0, "message": "No frame available"}

@router.get("/status")
async def get_status():
    """Get camera status"""
    return {
        "status": "running" if rtsp_service.is_running else "stopped",
        "fps": rtsp_service.get_fps(),
        "error": rtsp_service.get_error()
    }

@router.post("/stop")
async def stop_rtsp():
    """Stop RTSP camera"""
    rtsp_service.stop()
    return {"status": "stopped", "message": "RTSP camera stopped"}