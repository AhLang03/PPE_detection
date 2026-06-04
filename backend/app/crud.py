# backend/app/crud.py - User CRUD operations (username and password only)

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload
from sqlalchemy import select, update, delete, func, and_
from typing import Optional, List
from datetime import datetime, timedelta
import json

from . import models, schemas

# =====================================================
# USER CRUD OPERATIONS (USERNAME & PASSWORD ONLY)
# =====================================================

async def get_user(db: AsyncSession, user_id: int):
    """Get user by ID"""
    result = await db.execute(
        select(models.User).where(models.User.id == user_id)
    )
    return result.scalar_one_or_none()

async def get_user_by_username(db: AsyncSession, username: str):
    """Get user by username (for login)"""
    result = await db.execute(
        select(models.User).where(models.User.username == username)
    )
    return result.scalar_one_or_none()

async def create_user(
    db: AsyncSession, 
    username: str, 
    hashed_password: str, 
    full_name: Optional[str] = None
):
    """
    Create a new user 
    """
    # Auto-generate email if not provided
    db_user = models.User(
        username=username,
        hashed_password=hashed_password,
        full_name=full_name,
        is_active=True,
        is_superuser=False
    )
    db.add(db_user)
    await db.commit()
    await db.refresh(db_user)
    return db_user

async def update_user(
    db: AsyncSession, 
    user_id: int, 
    full_name: Optional[str] = None,
    password: Optional[str] = None
):
    """Update user information"""
    update_data = {}
    if full_name is not None:
        update_data['full_name'] = full_name
    if password is not None:
        update_data['hashed_password'] = password
    
    if update_data:
        await db.execute(
            update(models.User)
            .where(models.User.id == user_id)
            .values(**update_data)
        )
        await db.commit()
    
    return await get_user(db, user_id)

async def delete_user(db: AsyncSession, user_id: int):
    """Delete user"""
    await db.execute(
        delete(models.User).where(models.User.id == user_id)
    )
    await db.commit()

async def get_all_users(db: AsyncSession, skip: int = 0, limit: int = 100):
    """Get all users (for admin)"""
    result = await db.execute(
        select(models.User)
        .offset(skip)
        .limit(limit)
        .order_by(models.User.username)
    )
    return result.scalars().all()

async def activate_user(db: AsyncSession, user_id: int, is_active: bool = True):
    """Activate or deactivate user"""
    await db.execute(
        update(models.User)
        .where(models.User.id == user_id)
        .values(is_active=is_active)
    )
    await db.commit()
    return await get_user(db, user_id)

# =====================================================
# STATION CRUD OPERATIONS
# =====================================================

async def get_stations(db: AsyncSession, skip: int = 0, limit: int = 100, active_only: bool = True):
    """Get all stations"""
    query = select(models.Station)
    if active_only:
        query = query.where(models.Station.is_active == True)
    query = query.offset(skip).limit(limit).order_by(models.Station.name)
    
    result = await db.execute(query)
    return result.scalars().all()

async def get_station(db: AsyncSession, station_id: int):
    """Get station by ID"""
    result = await db.execute(
        select(models.Station).where(models.Station.id == station_id)
    )
    return result.scalar_one_or_none()

async def get_station_by_code(db: AsyncSession, code: str):
    """Get station by code"""
    result = await db.execute(
        select(models.Station).where(models.Station.code == code)
    )
    return result.scalar_one_or_none()

# backend/app/crud.py
async def create_station(db: AsyncSession, station: schemas.StationCreate):
    """Create new station"""
    db_station = models.Station(
        name=station.name,
        code=station.code,
        location=station.location,
        description=getattr(station, 'description', None),
        requirements=station.requirements,  # This already includes OR conditions
        is_active=True
    )
    db.add(db_station)
    await db.commit()
    await db.refresh(db_station)
    return db_station

async def update_station(db: AsyncSession, station_id: int, station_update: schemas.StationUpdate):
    """Update station"""
    update_data = station_update.model_dump(exclude_unset=True)
    if update_data:
        await db.execute(
            update(models.Station)
            .where(models.Station.id == station_id)
            .values(**update_data)
        )
        await db.commit()
    
    return await get_station(db, station_id)

async def delete_station(db: AsyncSession, station_id: int):
    """Delete station"""
    await db.execute(
        delete(models.Station).where(models.Station.id == station_id)
    )
    await db.commit()

async def create_default_stations(db: AsyncSession):
    """Create default stations if they don't exist"""

    default_stations = [
        {
            "code": "ENT",
            "name": "Site Entrance",
            "location": "Main Entrance",
            "description": (
                "Main entrance PPE checkpoint. "
                "Normal workers require safety helmet, good strap and safety boots. "
                "Motorcycle riders only require motorcycle helmet and safety boots."
            ),
            "requirements": [
                "safety_helmet",
                "good_strap",
                "safety_boots"
            ],
            # Special condition for motorcycle riders
            "alternative_requirements": [
                "motorcycle_helmets",
                "safety_boots"
            ]
        },

        {
            "code": "CLN",
            "name": "Cleaning Station",
            "location": "Cleaning Area",
            "description": (
                "Cleaning station requiring respiratory protection."
            ),
            "requirements": [
                "safety_helmet",
                "good_strap",
                "safety_boots",
                "face_mask"
            ]
        },

        {
            "code": "CUT",
            "name": "Cutting Station",
            "location": "Cutting Area",
            "description": (
                "Cutting and welding operations requiring full PPE."
            ),
            "requirements": [
                "denim_jacket",
                "safety_helmet",
                "good_strap",
                "safety_boots",
                "safety_gloves",
                "weld_helmet"
            ]
        },

        {
            "code": "HGT",
            "name": "Working at Height",
            "location": "Elevated Area",
            "description": (
                "Working at height requires fall protection."
            ),
            "requirements": [
                "safety_helmet",
                "good_strap",
                "safety_boots",
                "safety_belt"
            ]
        }
    ]

    for station_data in default_stations:

        existing = await get_station_by_code(
            db,
            station_data["code"]
        )

        if not existing:

            station_payload = {
                "name": station_data["name"],
                "code": station_data["code"],
                "location": station_data["location"],
                "description": station_data.get("description"),
                "requirements": station_data["requirements"]
            }

            # Optional special condition
            if "alternative_requirements" in station_data:
                station_payload["alternative_requirements"] = (
                    station_data["alternative_requirements"]
                )

            station = schemas.StationCreate(**station_payload)

            await create_station(db, station)

            print(f"Created station: {station_data['name']}")

# =====================================================
# INSPECTION CRUD OPERATIONS  (updated)
# =====================================================

async def create_inspection(db: AsyncSession, inspection: schemas.InspectionCreate):
    """Create new inspection record (lists are stored as JSON automatically)."""
    db_inspection = models.Inspection(
        station_id=inspection.station_id,
        source=inspection.source,
        detected_items=inspection.detected_items,   # list → JSON column handles it
        missing_items=inspection.missing_items,
        people_count=inspection.people_count,
        is_compliant=len(inspection.missing_items) == 0,
        image_path=inspection.image_path,
        video_path=inspection.video_path,
        screenshot_path=inspection.screenshot_path,
        confidence=inspection.confidence,
        processing_time=inspection.processing_time,
    )
    db.add(db_inspection)
    await db.commit()
    await db.refresh(db_inspection)
    return db_inspection

async def get_inspections(
    db: AsyncSession,
    skip: int = 0,
    limit: int = 50,
    station_id: Optional[int] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
):
    """Get inspections with filters (station eagerly loaded)."""
    query = select(models.Inspection).options(joinedload(models.Inspection.station))

    if station_id:
        query = query.where(models.Inspection.station_id == station_id)
    if start_date:
        query = query.where(models.Inspection.created_at >= start_date)
    if end_date:
        query = query.where(models.Inspection.created_at <= end_date)

    query = query.order_by(models.Inspection.created_at.desc()).offset(skip).limit(limit)

    result = await db.execute(query)
    # .unique() is required when joinedload is used on a many-to-one relationship
    return result.scalars().unique().all()

async def get_inspection(db: AsyncSession, inspection_id: int):
    """Get inspection by ID (station eagerly loaded)."""
    result = await db.execute(
        select(models.Inspection)
        .options(joinedload(models.Inspection.station))
        .where(models.Inspection.id == inspection_id)
    )
    return result.scalar_one_or_none()

async def get_recent_activity(db: AsyncSession, limit: int = 10):
    """Get recent detection activity (station eagerly loaded)."""
    result = await db.execute(
        select(models.Inspection)
        .options(joinedload(models.Inspection.station))
        .order_by(models.Inspection.created_at.desc())
        .limit(limit)
    )
    return result.scalars().unique().all()

async def update_inspection_alert_status(db: AsyncSession, inspection_id: int, alert_sent: bool):
    """Update the alert_sent status of an inspection"""
    from sqlalchemy import select
    from .models import Inspection
    import logging
    logger = logging.getLogger(__name__)

    logger.info(f"🔔 Updating inspection {inspection_id} alert_sent to {alert_sent}")
    try:
        result = await db.execute(
            select(Inspection).where(Inspection.id == inspection_id)
        )
        inspection = result.scalar_one_or_none()
        if inspection:
            inspection.alert_sent = alert_sent
            await db.commit()
            await db.refresh(inspection)
            logger.info(f"✅ Inspection {inspection_id} updated successfully")
        else:
            logger.error(f"❌ Inspection {inspection_id} not found")
        return inspection
    except Exception as e:
        logger.error(f"❌ Error updating inspection {inspection_id}: {e}")
        await db.rollback()
        raise e
# =====================================================
# DASHBOARD STATISTICS
# =====================================================

async def get_dashboard_stats(db: AsyncSession, days: int = 7):
    """Get dashboard statistics"""
    # Total inspections
    total_result = await db.execute(
        select(func.count()).select_from(models.Inspection)
    )
    total = total_result.scalar() or 0
    
    # Compliant inspections
    compliant_result = await db.execute(
        select(func.count()).select_from(models.Inspection)
        .where(models.Inspection.is_compliant == True)
    )
    compliant = compliant_result.scalar() or 0
    
    # Violations
    violation_result = await db.execute(
        select(func.count()).select_from(models.Inspection)
        .where(models.Inspection.is_compliant == False)
    )
    violations = violation_result.scalar() or 0
    
    # Alerts sent
    alerts_result = await db.execute(
        select(func.count()).select_from(models.Inspection)
        .where(models.Inspection.alert_sent == True)
    )
    alerts = alerts_result.scalar() or 0
    
    # Active stations
    stations_result = await db.execute(
        select(func.count()).select_from(models.Station)
        .where(models.Station.is_active == True)
    )
    active_stations = stations_result.scalar() or 0
    
    # People detected
    people_result = await db.execute(
        select(func.coalesce(func.sum(models.Inspection.people_count), 0))
    )
    people = people_result.scalar() or 0
    
    # Compliance rate
    compliance_rate = round((compliant / total * 100) if total > 0 else 0, 2)
    
    return {
        "total_inspections": total,
        "compliant_count": compliant,
        "violation_count": violations,
        "compliance_rate": compliance_rate,
        "alerts_sent": alerts,
        "active_stations": active_stations,
        "people_detected": people
    }