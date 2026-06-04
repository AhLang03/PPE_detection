# backend/app/services/alert_service.py
import asyncio
import logging
from datetime import datetime
from typing import List, Optional

from ..database import AsyncSessionLocal          # <-- import our async session factory
from .telegram_service import telegram_service
from .. import crud

logger = logging.getLogger(__name__)

class AlertService:
    def __init__(self):
        self.alert_queue = asyncio.Queue()
        self.is_running = False

    # In alert_services.py – replace the async queue_alert with this:
    def queue_alert(self, inspection_id: int, station_name: str,
                    missing_items: List[str], screenshot_path: Optional[str] = None,
                    camera_id: Optional[int] = None, camera_name: Optional[str] = None):
        """Synchronous, thread‑safe method to queue an alert."""
        self.alert_queue.put_nowait({
            "inspection_id": inspection_id,
            "station_name": station_name,
            "missing_items": missing_items,
            "screenshot_path": screenshot_path,
            "camera_id": camera_id,
            "camera_name": camera_name,
            "timestamp": datetime.now()
        })
        logger.info(f"📝 Alert queued for inspection {inspection_id} (camera {camera_id})")
        logger.info(f"Queue size after adding: {self.alert_queue.qsize()}")

    async def process_alerts(self):
        """
        Continuously process the alert queue.
        Creates its own async DB session when it needs to mark an alert as sent.
        """
        self.is_running = True
        logger.info("🔔 Alert processor started")
        while self.is_running:
            try:
                # Wait for an alert (with timeout so we can check stop flag)
                alert = await asyncio.wait_for(
                    self.alert_queue.get(), timeout=5.0
                )
                logger.info(f"📨 Alert received for inspection {alert['inspection_id']}")
                logger.info(f"📍 Station: {alert['station_name']}")
                logger.info(f"❌ Missing: {alert['missing_items']}")
                logger.info(f"📎 Screenshot: {alert['screenshot_path']}")
                logger.info(f"📹 Camera: {alert['camera_name']}")

                # Send to Telegram
                success = await telegram_service.send_alert(
                    inspection_id=alert["inspection_id"],
                    station_name=alert["station_name"],
                    missing_items=alert["missing_items"],
                    screenshot_path=alert["screenshot_path"],
                    camera_id=alert.get("camera_id"),
                    camera_name=alert.get("camera_name")
                )

                if success:
                    # Mark alert as sent in the database (using a new session)
                    async with AsyncSessionLocal() as db:
                        await crud.update_inspection_alert_status(
                            db,
                            alert["inspection_id"],
                            True
                        )
                    logger.info(f"✅ Alert processed for inspection {alert['inspection_id']}")
                else:
                    logger.error(f"❌ Failed to send alert for inspection {alert['inspection_id']}")

                self.alert_queue.task_done()

            except asyncio.TimeoutError:
                # No alert in queue -> just check if we should stop
                continue
            except Exception as e:
                logger.error(f"❌ Error processing alert: {e}")
                continue

        logger.info("🛑 Alert processor stopped")

    async def stop(self):
        """Stop the alert processor"""
        self.is_running = False
        logger.info("🛑 Alert service stopped")


# Singleton instance
alert_service = AlertService()