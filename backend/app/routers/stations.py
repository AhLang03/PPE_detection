# backend/app/routers/stations.py
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional

from .. import crud, schemas
from ..database import get_db
from ..config import settings

router = APIRouter(tags=["stations"])

@router.get("/api/stations", response_model=List[schemas.Station])
async def get_stations(
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db)
):
    """Get all active stations"""
    stations = await crud.get_stations(db, skip=skip, limit=limit)
    return stations

@router.get("/api/stations/all", response_model=List[schemas.Station])
async def get_all_stations(
    skip: int = 0,
    limit: int = 100,
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db)
):
    """Get all stations (including inactive if specified)"""
    stations = await crud.get_stations(db, skip=skip, limit=limit, active_only=not include_inactive)
    return stations

@router.get("/api/stations/{station_id}", response_model=schemas.Station)
async def get_station(
    station_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Get station by ID"""
    station = await crud.get_station(db, station_id)
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")
    return station

@router.get("/api/stations/code/{station_code}", response_model=schemas.Station)
async def get_station_by_code(
    station_code: str,
    db: AsyncSession = Depends(get_db)
):
    """Get station by code"""
    station = await crud.get_station_by_code(db, station_code)
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")
    return station

@router.post("/api/stations", response_model=schemas.Station)
async def create_station(
    station: schemas.StationCreate,
    db: AsyncSession = Depends(get_db)
):
    """Create new station"""
    # Check if station code already exists
    existing = await crud.get_station_by_code(db, station.code)
    if existing:
        raise HTTPException(status_code=400, detail="Station code already exists")
    
    return await crud.create_station(db, station)

@router.put("/api/stations/{station_id}", response_model=schemas.Station)
async def update_station(
    station_id: int,
    station_update: schemas.StationUpdate,
    db: AsyncSession = Depends(get_db)
):
    """Update station"""
    station = await crud.get_station(db, station_id)
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")
    
    return await crud.update_station(db, station_id, station_update)

@router.delete("/api/stations/{station_id}")
async def delete_station(
    station_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Delete station"""
    station = await crud.get_station(db, station_id)
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")
    
    await crud.delete_station(db, station_id)
    return {"message": "Station deleted successfully", "station_id": station_id}

@router.get("/api/stations/{station_id}/requirements")
async def get_station_requirements(
    station_id: int,
    db: AsyncSession = Depends(get_db)
):
    """Get station PPE requirements"""
    station = await crud.get_station(db, station_id)
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")
    
    return {
        "station_id": station_id,
        "station_name": station.name,
        "station_code": station.code,
        "requirements": station.requirements,
        "all_ppe_classes": settings.PPE_CLASSES
    }

@router.get("/api/stations/requirements/all")
async def get_all_requirements():
    """Get all station requirements from config"""
    return {
        "station_requirements": settings.STATION_REQUIREMENTS,
        "all_ppe_classes": settings.PPE_CLASSES
    }