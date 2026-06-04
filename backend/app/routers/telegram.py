# backend/app/routers/telegram.py
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional

from .. import crud, schemas
from ..database import get_db
from ..services.telegram_service import telegram_service
from ..config import settings

router = APIRouter(tags=["telegram"])

@router.get("/api/telegram/status")
async def get_telegram_status():
    """Get Telegram bot status"""
    return {
        "configured": telegram_service.bot is not None,
        "bot_token": bool(settings.TELEGRAM_BOT_TOKEN),
        "chat_id": bool(settings.TELEGRAM_CHAT_ID)
    }

@router.post("/api/telegram/test")
async def test_telegram(
    background_tasks: BackgroundTasks,
    message: Optional[str] = "Test message from PPE Detection System"
):
    """Test Telegram bot by sending a test message"""
    if not telegram_service.bot:
        raise HTTPException(status_code=400, detail="Telegram bot not configured")
    
    background_tasks.add_task(
        telegram_service.send_message,
        message
    )
    
    return {"success": True, "message": "Test message sent"}

@router.post("/api/telegram/alert/{inspection_id}")
async def resend_alert(
    background_tasks: BackgroundTasks,
    inspection_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Resend alert for a specific inspection"""
    if not telegram_service.bot:
        raise HTTPException(status_code=400, detail="Telegram bot not configured")
    
    inspection = await crud.get_inspection(db, inspection_id)
    if not inspection:
        raise HTTPException(status_code=404, detail="Inspection not found")
    
    if not inspection.missing_items:
        raise HTTPException(status_code=400, detail="No missing items to alert")
    
    background_tasks.add_task(
        telegram_service.send_alert,
        inspection_id=inspection.id,
        station_name=inspection.station.name if inspection.station else "Unknown",
        missing_items=inspection.missing_items,
        screenshot_path=inspection.screenshot_path
    )
    
    return {"success": True, "message": f"Alert resent for inspection {inspection_id}"}

@router.post("/api/telegram/daily-report")
async def send_daily_report(
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db)
):
    """Send daily summary report via Telegram"""
    if not telegram_service.bot:
        raise HTTPException(status_code=400, detail="Telegram bot not configured")
    
    # Get today's stats
    from datetime import datetime, timedelta
    start_date = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    end_date = datetime.now()
    
    inspections = await crud.get_inspections(
        db,
        start_date=start_date,
        end_date=end_date
    )
    
    total = len(inspections)
    compliant = sum(1 for i in inspections if i.is_compliant)
    violations = total - compliant
    rate = round((compliant / total * 100) if total > 0 else 0, 2)
    
    # Get violations by station
    station_violations = {}
    for insp in inspections:
        if not insp.is_compliant and insp.station:
            station_name = insp.station.name
            station_violations[station_name] = station_violations.get(station_name, 0) + 1
    
    stats = {
        "total": total,
        "compliant": compliant,
        "violations": violations,
        "rate": rate,
        "by_station": station_violations
    }
    
    background_tasks.add_task(
        telegram_service.send_daily_report,
        stats
    )
    
    return {"success": True, "message": "Daily report sent"}