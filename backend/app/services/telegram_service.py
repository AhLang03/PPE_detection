# backend/app/services/telegram_service.py
import telegram
from telegram.error import TelegramError
import asyncio
import logging
from pathlib import Path
import os
from datetime import datetime
from typing import List, Optional
import aiohttp

from ..config import settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class TelegramService:
    def __init__(self):
        self.bot_token = settings.TELEGRAM_BOT_TOKEN
        self.chat_id = settings.TELEGRAM_CHAT_ID
        self.bot = None
        
        if self.bot_token and self.chat_id:
            try:
                self.bot = telegram.Bot(token=self.bot_token)
                logger.info("✅ Telegram bot initialized")
            except Exception as e:
                logger.error(f"❌ Telegram bot initialization failed: {e}")
        else:
            logger.warning("⚠️ Telegram bot not configured (missing token or chat_id)")
    
    async def send_alert(self, inspection_id: int, station_name: str,
                        missing_items: List[str], screenshot_path: Optional[str] = None,
                        camera_id: Optional[int] = None, camera_name: Optional[str] = None):
        """Send alert about missing PPE items"""  # ✅ docstring moved to top
        
        logger.info(f"🤖 Bot configured: {self.bot is not None}")
        logger.info(f"💬 Chat ID configured: {self.chat_id is not None}")
        logger.info(f"❌ Missing items received: {missing_items}")        # ✅ add
        logger.info(f"📎 Screenshot path: {screenshot_path}")             # ✅ add
        logger.info(f"📹 Camera: {camera_name}")                           # ✅ add

        if not self.bot or not self.chat_id:
            logger.warning("⚠️ Telegram not configured — skipping alert")
            return False

        # ✅ Guard — don't send if nothing is missing
        if not missing_items:
            logger.warning("⚠️ No missing items — skipping alert")
            return False

        try:
            import html
            separator = "-------------------"
            safe_station = html.escape(str(station_name))
            safe_items = [html.escape(str(item)) for item in missing_items]

            message = (
                f"🚨 <b>PPE VIOLATION ALERT</b>\n"
                f"{separator}\n"
                f"📍 Station: {safe_station}\n"
            )
            if camera_name:
                message += f"📹 Camera: {camera_name} (ID: {camera_id})\n"
            elif camera_id:
                message += f"📹 Camera: {camera_id}\n"
            message += (
                f"🆔 Inspection ID: {inspection_id}\n"
                f"⏰ Time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n"
                f"{separator}\n"
                f"❌ Missing Items:\n"
            )
            for item in safe_items:
                message += f"  - {item}\n"

            message += (
                f"{separator}\n"
                f"⚠️ Please take immediate action!"
            )

            # ✅ Send with photo if available
            if screenshot_path and os.path.exists(screenshot_path):
                logger.info(f"📸 Sending photo alert")
                with open(screenshot_path, 'rb') as photo:
                    await self.bot.send_photo(
                        chat_id=self.chat_id,
                        photo=photo,
                        caption=message,
                        parse_mode='HTML'
                    )
            else:
                # ✅ Log why no photo
                if screenshot_path:
                    logger.warning(f"⚠️ Screenshot not found at: {screenshot_path}")
                else:
                    logger.info(f"📨 Sending text alert — no screenshot")
                await self.bot.send_message(
                    chat_id=self.chat_id,
                    text=message,
                    parse_mode='HTML'
                )

            logger.info(f"✅ Telegram alert sent for inspection {inspection_id}")
            return True

        except TelegramError as e:
            logger.error(f"❌ Telegram error: {e}")
            return False
        except Exception as e:
            logger.error(f"❌ Error sending alert: {e}")
            return False
    
    async def send_message(self, text: str):
        """Send a simple text message"""
        if not self.bot or not self.chat_id:
            return False
        
        try:
            await self.bot.send_message(
                chat_id=self.chat_id,
                text=text,
                parse_mode='HTML'
            )
            return True
        except Exception as e:
            logger.error(f"❌ Error sending message: {e}")
            return False
    
    async def send_daily_report(self, stats: dict):
        """Send daily summary report"""
        if not self.bot or not self.chat_id:
            return False
        
        try:
            message = (
                f"📊 *Daily PPE Compliance Report*\n"
                f"━━━━━━━━━━━━━━━━\n"
                f"📅 *Date:* {datetime.now().strftime('%Y-%m-%d')}\n"
                f"━━━━━━━━━━━━━━━━\n"
                f"✅ *Total Inspections:* {stats.get('total', 0)}\n"
                f"✅ *Compliant:* {stats.get('compliant', 0)}\n"
                f"❌ *Violations:* {stats.get('violations', 0)}\n"
                f"📈 *Compliance Rate:* {stats.get('rate', 0)}%\n"
                f"━━━━━━━━━━━━━━━━\n"
            )
            
            # Add violations by station
            if stats.get('by_station'):
                message += "\n*Violations by Station:*\n"
                for station, count in stats['by_station'].items():
                    message += f"   • {station}: {count}\n"
            
            await self.bot.send_message(
                chat_id=self.chat_id,
                text=message,
                parse_mode='Markdown'
            )
            
            logger.info("✅ Daily report sent")
            return True
            
        except Exception as e:
            logger.error(f"❌ Error sending report: {e}")
            return False

# Create singleton instance
telegram_service = TelegramService()