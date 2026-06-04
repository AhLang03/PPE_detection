# backend/app/main.py
import os
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import asyncio
import base64
import logging

from .config import settings
from .database import engine, Base, AsyncSessionLocal
from .routers import auth, stations, detection, dashboard, reports, telegram, camera
from .routers.camera import camera_manager        # reuse the singleton
from .services.yolo_service import yolo_service
from .services.alert_services import alert_service

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup → yield → shutdown"""
    print("🚀 Starting PPE Detection System...")

    # 1. Ensure directories exist
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    os.makedirs("static/reports", exist_ok=True)
    print("✅ Directories ready")

    # 2. Init database
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print("✅ Database initialised")

    # 3. Load YOLO model
    if yolo_service.load_model():
        print(f"✅ YOLO model loaded — {len(yolo_service.class_names)} classes")
    else:
        print("⚠️ YOLO model not loaded — check model path in config")

    # 4. Create default stations
    from .crud import create_default_stations
    async with AsyncSessionLocal() as db:
        await create_default_stations(db)
    print("✅ Default stations ready")

    # 5. Start alert processing loop ✅ moved print BEFORE yield
    asyncio.create_task(alert_service.process_alerts())
    print("✅ Alert processor running")

    print("✅ System ready")

    yield  # ✅ only ONE yield — application runs here

    # Shutdown — everything below runs on shutdown
    print("🛑 Shutting down — stopping camera...")
    camera_manager.stop_all()
    alert_service.is_running = False
    print("✅ Shutdown complete")

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="PPE Detection System",
    debug=settings.DEBUG,
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "ws://localhost:5174",      # ✅
        "ws://127.0.0.1:5174",     # ✅
        "ws://localhost:8000",      # ✅
        "ws://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(stations.router)
app.include_router(detection.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(telegram.router)
app.include_router(camera.router)   # REST endpoints: /api/camera/start|stop|frame|status

# ── Static files (mounted AFTER directories are guaranteed to exist) ──────────
app.mount("/static", StaticFiles(directory="static"), name="static")
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")


# ── WebSocket: live camera stream ─────────────────────────────────────────────
# Clients connect to ws://localhost:8000/ws/camera and receive JPEG frames
# as base64 JSON:  {"type": "frame", "data": "<base64>", "fps": 12}
# or status msgs:  {"type": "status", "status": "stopped"}
# @app.websocket("/ws/camera")
# async def websocket_camera(websocket: WebSocket):
#     await websocket.accept()
#     logger.info("WebSocket camera client connected")
#     try:
#         while True:
#             if camera_service.is_running:
#                 frame_b64 = camera_service.get_frame_base64()
#                 if frame_b64:
#                     await websocket.send_json({
#                         "type": "frame",
#                         "data": frame_b64,
#                         "fps": camera_service.get_fps(),
#                     })
#             else:
#                 await websocket.send_json({"type": "status", "status": "stopped"})
#             await asyncio.sleep(0.005)   # ~200 FPS max, but limited by available frames
#     except WebSocketDisconnect:
#         logger.info("WebSocket camera client disconnected")
#     except Exception as e:
#         logger.error(f"WebSocket error: {e}")


# ── Health / root ─────────────────────────────────────────────────────────────
@app.get("/")
async def root():
    return {
        "message": "👷 PPE Detection System API",
        "version": settings.APP_VERSION,
        "status": "running",
        "model_loaded": yolo_service.model is not None,
        "endpoints": {
            "docs": "/docs",
            "health": "/health",
            "camera_ws": "ws://localhost:8000/ws/camera",
        },
    }


@app.get("/health")
async def health_check():
    # Check each camera's running status
    cam1 = camera_manager.get_camera(1)
    cam2 = camera_manager.get_camera(2)
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "model_loaded": yolo_service.model is not None,
        "cameras": {
            "camera_1_running": cam1 is not None and cam1.is_running,
            "camera_2_running": cam2 is not None and cam2.is_running,
        },
        "database": "connected",
        "upload_dir": os.path.exists(settings.UPLOAD_DIR),
    }
