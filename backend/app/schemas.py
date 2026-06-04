# backend/app/schemas.py
from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Dict, Any
from datetime import datetime

# =====================================================
# Authentication Schemas
# =====================================================
class LoginRequest(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    exp: Optional[int] = None

class TokenData(BaseModel):
    username: Optional[str] = None


# =====================================================
# User Schemas (Username and Password Only)
# =====================================================
class UserBase(BaseModel):
    username: str
    full_name: Optional[str] = None

class UserCreate(UserBase):
    password: str

class User(UserBase):
    id: int
    is_active: bool
    created_at: datetime
    
    model_config = ConfigDict(from_attributes=True)


# =====================================================
# Station Schemas
# =====================================================
class StationBase(BaseModel):
    name: str
    code: str
    location: Optional[str] = None

    # Main PPE rules
    requirements: List[str] = []

    # Special conditional rules
    conditional_rules: Optional[Dict[str, Any]] = {}

    description: Optional[str] = None

class StationCreate(StationBase):
    pass

class StationUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    location: Optional[str] = None
    requirements: Optional[List[str]] = None
    conditional_rules: Optional[Dict[str, Any]] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None

class Station(StationBase):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None
    
    model_config = ConfigDict(from_attributes=True)


# =====================================================
# Inspection Schemas
# =====================================================
class InspectionBase(BaseModel):
    station_id: int
    source: str

class InspectionCreate(InspectionBase):
    detected_items: List[str]
    missing_items: List[str]
    people_count: int = 0
    image_path: Optional[str] = None
    video_path: Optional[str] = None
    screenshot_path: Optional[str] = None
    confidence: Optional[float] = None
    processing_time: Optional[float] = None
class InspectionResponse(BaseModel):
    id: int
    station_name: str        # ✅ joined from station
    result: str              # ✅ "compliant" or "violation"
    timestamp: str           # ✅ formatted created_at
    detected_items: List[str]
    missing_items: List[str]
    is_compliant: bool

    class Config:
        from_attributes = True

from pydantic import BaseModel, model_validator
from typing import Optional, List

class InspectionResponse(BaseModel):
    id: int
    station_name: str = ""
    result: str = ""
    timestamp: str = ""
    detected_items: List[str] = []
    missing_items: List[str] = []
    is_compliant: bool = False
    source: Optional[str] = None
    confidence: Optional[float] = None
    alert_sent: bool = False

    @model_validator(mode='before')
    @classmethod
    def compute_fields(cls, obj):
        # ✅ Handle raw Inspection model object
        if hasattr(obj, '__dict__'):
            return {
                "id": obj.id,
                "station_name": obj.station.name if obj.station else "Unknown",
                "result": "compliant" if obj.is_compliant else "violation",
                "timestamp": obj.created_at.isoformat() if obj.created_at else "",
                "detected_items": obj.detected_items or [],
                "missing_items": obj.missing_items or [],
                "is_compliant": obj.is_compliant or False,
                "source": obj.source,
                "confidence": obj.confidence,
                "alert_sent": obj.alert_sent or False,
            }
        return obj

    class Config:
        from_attributes = True
# Alias so existing code still works
Inspection = InspectionResponse

# =====================================================
# Detection Schemas
# =====================================================
class DetectionRequest(BaseModel):
    station_code: str
    source: str = "camera"

class CameraCaptureRequest(BaseModel):
    image: str
    station_code: str

class DetectionResponse(BaseModel):
    success: bool
    inspection_id: Optional[int] = None
    detected_items: List[str] = []
    missing_items: List[str] = []
    is_compliant: bool = False
    people_count: int = 0
    annotated_image: Optional[str] = None
    alert_sent: bool = False
    message: Optional[str] = None


# =====================================================
# Dashboard Schemas
# =====================================================
class DashboardStats(BaseModel):
    total_inspections: int
    compliant_count: int
    violation_count: int
    compliance_rate: float
    alerts_sent: int
    active_stations: int

class StationStats(BaseModel):
    station_id: int
    station_name: str
    inspections: int
    violations: int
    compliance_rate: float
    common_violations: List[Dict[str, Any]] = []

class RecentActivity(BaseModel):
    id: int
    station_name: str
    result: str
    missing_items: List[str]
    timestamp: str
    image_thumbnail: Optional[str] = None


# =====================================================
# Report Schemas
# =====================================================
class ReportRequest(BaseModel):
    report_type: Optional[str] = "custom"
    format: Optional[str] = "pdf"
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    station_ids: Optional[List[int]] = None

class ReportSummary(BaseModel):
    total_inspections: int
    compliant: int
    violations: int
    compliance_rate: float
    start_date: str
    end_date: str
    report_type: str

class ReportResponse(BaseModel):
    success: bool
    report_url: Optional[str] = None
    summary: Optional[ReportSummary] = None
    message: Optional[str] = None


# =====================================================
# Alert Schemas
# =====================================================
class AlertBase(BaseModel):
    inspection_id: int
    station_id: int
    message: str
    missing_items: List[str] = []
    screenshot_path: Optional[str] = None

class AlertCreate(AlertBase):
    pass

class Alert(AlertBase):
    id: int
    telegram_message_id: Optional[str] = None
    is_sent: bool
    created_at: datetime
    sent_at: Optional[datetime] = None
    
    model_config = ConfigDict(from_attributes=True)


# =====================================================
# WebSocket Schemas
# =====================================================
class WebSocketMessage(BaseModel):
    type: str
    data: Dict[str, Any]
    timestamp: datetime

class CameraStreamStatus(BaseModel):
    station_id: int
    station_code: str
    is_streaming: bool
    message: Optional[str] = None

class RefreshRequest(BaseModel):
    refresh_token: str

class TrendPoint(BaseModel):
    date: str
    enter_count: int
    compliance_rate: float

class EntranceStatsResponse(BaseModel):
    enter_total: int
    exit_total: int
    total_people: int
    compliant_enter: int
    violation_enter: int
    compliance_rate: float
    violation_rate: float
    trend_data: List[TrendPoint]

class StationBrief(BaseModel):
    id: int
    name: str
    code: str
    location: Optional[str] = None

class InspectionFull(BaseModel):
    id: int
    station: StationBrief
    created_at: datetime
    detected_items: List[str]
    missing_items: List[str]
    people_count: int
    is_compliant: bool
    alert_sent: bool
    screenshot_path: Optional[str] = None
    direction: Optional[str] = None
    track_id: Optional[int] = None
    confidence: Optional[float] = None
    processing_time: Optional[float] = None
    source: Optional[str] = None

    class Config:
        from_attributes = True