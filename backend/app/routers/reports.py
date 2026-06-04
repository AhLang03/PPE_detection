from collections import Counter
from sqlalchemy import select

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional
from datetime import datetime, timedelta
import csv
import json
import os
from pathlib import Path
import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, landscape
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch

from .. import crud, schemas
from ..database import get_db
from ..config import settings
from ..utils import generate_report_filename
from ..models import Inspection   # needed for the missing-items endpoint
router = APIRouter(tags=["reports"])
@router.get("/api/reports/missing-items-summary")
async def missing_items_summary(
    station_id: Optional[int] = None,
    days: int = 7,
    db: AsyncSession = Depends(get_db)
):
    """Return top missing PPE items from inspections."""
    start_date = datetime.now() - timedelta(days=days)
    stmt = select(Inspection).filter(Inspection.created_at >= start_date)
    if station_id:
        stmt = stmt.where(Inspection.station_id == station_id)

    result = await db.execute(stmt)
    inspections = result.scalars().all()

    counter = Counter()
    for insp in inspections:
        if insp.missing_items:
            counter.update(insp.missing_items)

    return [
        {"item": item, "count": count}
        for item, count in counter.most_common()
    ]