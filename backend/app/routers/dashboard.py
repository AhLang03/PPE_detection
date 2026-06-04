# backend/app/routers/dashboard.py
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional
from datetime import datetime, timedelta
from sqlalchemy.orm import selectinload
# ✅ Correct — relative import
from ..models import Inspection
from ..schemas import InspectionResponse
from .. import crud, schemas
from ..database import get_db
from sqlalchemy import func, case, and_, cast, Integer


router = APIRouter(tags=["dashboard"])

@router.get("/api/dashboard/stats", response_model=schemas.DashboardStats)
async def get_dashboard_stats(
    days: int = Query(7, ge=1, le=30),
    db: AsyncSession = Depends(get_db)
):
    """Get dashboard statistics"""
    stats = await crud.get_dashboard_stats(db, days=days)
    return stats

@router.get("/api/dashboard/station-stats", response_model=List[schemas.StationStats])
async def get_station_stats(
    db: AsyncSession = Depends(get_db)
):
    """Get statistics for each station"""
    stats = await crud.get_station_stats(db)
    return stats

from sqlalchemy.orm import selectinload
from ..schemas import RecentActivity  # ensure this schema exists

@router.get("/api/dashboard/recent-activity", response_model=List[RecentActivity])
async def get_recent_activity(
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db)
):
    """
    Get recent detection activity formatted for the frontend.
    """
    # Query inspections with station joined
    stmt = (
        select(Inspection)
        .options(selectinload(Inspection.station))
        .order_by(Inspection.created_at.desc())
        .limit(limit)
    )
    result = await db.execute(stmt)
    inspections = result.scalars().all()

    # Transform to the expected shape
    activities = []
    for insp in inspections:
        station_name = insp.station.name if insp.station else "Unknown"
        # Determine result string
        result_str = "Compliant" if insp.is_compliant else "Violation"
        # Missing items – already a list in the model
        missing_list = insp.missing_items if isinstance(insp.missing_items, list) else []
        # Timestamp as ISO string
        timestamp = insp.created_at.isoformat() if insp.created_at else None

        activities.append({
            "id": insp.id,
            "station_name": station_name,
            "result": result_str,
            "missing_items": missing_list,
            "timestamp": timestamp,
            "image_thumbnail": None  # or optionally add a thumbnail URL
        })

    return activities

@router.get("/api/dashboard/compliance-trend")
async def get_compliance_trend(
    days: int = Query(7, ge=1, le=30),
    db: AsyncSession = Depends(get_db)
):
    """Get compliance trend data for charting"""
    stats = await crud.get_dashboard_stats(db, days=days)
    return stats.trend_data

@router.get("/api/dashboard/summary")
async def get_dashboard_summary(
    db: AsyncSession = Depends(get_db)
):
    """Get quick summary for dashboard widgets"""
    stats = await crud.get_dashboard_stats(db, days=1)
    recent = await crud.get_recent_activity(db, limit=5)
    
    return {
        "stats": stats,
        "recent": recent,
        "timestamp": datetime.now().isoformat()
    }
from datetime import datetime, timedelta
from sqlalchemy import func, select, Integer, cast

@router.get("/compliance-stats")
async def get_compliance_stats(
    period: str = "today",  # live, today, weekly, monthly, yearly
    db: AsyncSession = Depends(get_db)
):
    from ..models import Inspection

    now = datetime.now()

    if period == "live":
        # ✅ Rolling last 24 hours — for live dashboard
        start = now - timedelta(hours=24)
        label = "Last 24 hours"

    elif period == "today":
        # ✅ Calendar day midnight to now — for daily report
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        label = f"Today ({start.strftime('%d %b %Y')})"

    elif period == "shift":
        # ✅ Current 8h shift — auto detect which shift
        hour = now.hour
        if 0 <= hour < 8:
            shift_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        elif 8 <= hour < 16:
            shift_start = now.replace(hour=8, minute=0, second=0, microsecond=0)
        else:
            shift_start = now.replace(hour=16, minute=0, second=0, microsecond=0)
        start = shift_start
        label = f"Current shift (since {shift_start.strftime('%H:%M')})"

    elif period == "weekly":
        start = now - timedelta(days=7)
        label = "Last 7 days"

    elif period == "monthly":
        start = now - timedelta(days=30)
        label = "Last 30 days"

    elif period == "yearly":
        start = now - timedelta(days=365)
        label = "Last 365 days"

    else:
        start = now - timedelta(hours=24)
        label = "Last 24 hours"

    # ✅ Single query — camera source only (unique persons)
    result = await db.execute(
        select(
            func.count(Inspection.id).label("total"),
            func.sum(
                cast(Inspection.is_compliant, Integer)
            ).label("compliant")
        )
        .where(Inspection.source == 'camera')
        .where(Inspection.created_at >= start)
    )
    row = result.first()
    total = row.total or 0
    compliant = int(row.compliant or 0)
    violations = total - compliant

    return {
        "period": period,
        "label": label,
        "start": start.isoformat(),
        "total_persons": total,
        "compliant": compliant,
        "violations": violations,
        "compliance_pct": round((compliant / total * 100), 1) if total > 0 else 0,
        "violation_pct": round((violations / total * 100), 1) if total > 0 else 0,
    }

@router.get("/recent", response_model=List[InspectionResponse])
async def get_recent(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Inspection)
        .options(selectinload(Inspection.station))  # ✅ load station relationship
        .order_by(Inspection.created_at.desc())
        .limit(10)
    )
    inspections = result.scalars().all()
    return [InspectionResponse.model_validate(insp) for insp in inspections]
# Add these imports at the top if missing
from ..models import Station
from datetime import datetime, timedelta
from fastapi import Query
from sqlalchemy import func, and_, cast, Integer
from ..models import Inspection
from ..schemas import EntranceStatsResponse  # we'll define this

@router.get("/api/dashboard/entrance-stats")
async def get_entrance_stats(
    period: str = Query("week", regex="^(today|week|month|year|custom)$"),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    camera_id: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db)
):
    # Determine date range
    now = datetime.now()
    if period == "today":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        end = now
    elif period == "week":
        start = now - timedelta(days=7)
        end = now
    elif period == "month":
        start = now - timedelta(days=30)
        end = now
    elif period == "year":
        start = now - timedelta(days=365)
        end = now
    else:  # custom
        if not start_date or not end_date:
            raise HTTPException(400, "Custom period requires start_date and end_date")
        start = datetime.strptime(start_date, "%Y-%m-%d").replace(hour=0, minute=0, second=0)
        end = datetime.strptime(end_date, "%Y-%m-%d").replace(hour=23, minute=59, second=59)

    # Base filters (shared by total and daily queries)
    base_filters = [
        Inspection.created_at.between(start, end),
        Inspection.source == 'camera'
    ]
    if camera_id is not None:
        base_filters.append(Inspection.camera_id == camera_id)

    # Total stats
    result = await db.execute(
        select(
            func.sum(case((Inspection.direction == 'enter', 1), else_=0)).label("enter_total"),
            func.sum(case((Inspection.direction == 'exit', 1), else_=0)).label("exit_total"),
            func.sum(case((and_(Inspection.direction == 'enter', Inspection.is_compliant == True), 1), else_=0)).label("compliant_enter"),
            func.sum(case((and_(Inspection.direction == 'enter', Inspection.is_compliant == False), 1), else_=0)).label("violation_enter")
        ).where(*base_filters)
    )
    row = result.first()
    enter_total = row.enter_total or 0
    exit_total = row.exit_total or 0
    compliant_enter = row.compliant_enter or 0
    violation_enter = row.violation_enter or 0
    total_people = enter_total + exit_total
    compliance_rate = (compliant_enter / enter_total * 100) if enter_total > 0 else 0
    violation_rate = (violation_enter / enter_total * 100) if enter_total > 0 else 0

    # Daily trend for the entire selected range
    trend_data = []
    loop_date = start.date()
    end_of_range = end.date()
    delta = timedelta(days=1)
    while loop_date <= end_of_range:
        day_start = datetime.combine(loop_date, datetime.min.time())
        day_end = datetime.combine(loop_date, datetime.max.time())
        day_filters = [
            Inspection.created_at.between(day_start, day_end),
            Inspection.source == 'camera'
        ]
        if camera_id is not None:
            day_filters.append(Inspection.camera_id == camera_id)
        day_result = await db.execute(
            select(
                func.sum(case((Inspection.direction == 'enter', 1), else_=0)).label("enter"),
                func.sum(case((Inspection.direction == 'exit', 1), else_=0)).label("exit"),
                func.sum(case((and_(Inspection.direction == 'enter', Inspection.is_compliant == True), 1), else_=0)).label("compliant")
            ).where(*day_filters)
        )
        day_enter, day_exit, day_compliant = day_result.first()
        day_enter = day_enter or 0
        day_exit = day_exit or 0
        day_compliant = day_compliant or 0
        trend_data.append({
            "date": loop_date.strftime("%Y-%m-%d"),
            "enter_count": day_enter,
            "exit_count": day_exit,
            "compliance_rate": (day_compliant / day_enter * 100) if day_enter > 0 else 0
        })
        loop_date += delta

    return {
        "enter_total": enter_total or 0,
        "exit_total": exit_total or 0,
        "total_people": total_people or 0,
        "compliant_enter": compliant_enter or 0,
        "violation_enter": violation_enter or 0,
        "compliance_rate": round(compliance_rate, 1) if compliance_rate else 0,
        "violation_rate": round(violation_rate, 1) if violation_rate else 0,
        "trend_data": trend_data or []
    }