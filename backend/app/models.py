# backend/app/models.py
from sqlalchemy import Column, Integer, String, DateTime, Boolean, JSON, ForeignKey, Float, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base
import json

from sqlalchemy import Column, Integer, String, DateTime, JSON
from datetime import datetime
from .database import Base

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    is_superuser = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    inspections = relationship("Inspection", back_populates="inspector")

class Station(Base):
    __tablename__ = "stations"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    code = Column(String(50), unique=True, nullable=False)
    location = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)
    requirements = Column(JSON, default=list)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    inspections = relationship("Inspection", back_populates="station")
    alerts = relationship("Alert", back_populates="station")
    
    def get_requirements(self):
        return self.requirements if self.requirements else []
    
    def set_requirements(self, requirements_list):
        self.requirements = requirements_list

class Inspection(Base):
    __tablename__ = "inspections"
    
    id = Column(Integer, primary_key=True, index=True)
    station_id = Column(Integer, ForeignKey("stations.id"), nullable=False)
    inspector_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    direction = Column(String(10), nullable=False, default='enter')
    # Detection results
    detected_items = Column(JSON, default=list)
    missing_items = Column(JSON, default=list)
    people_count = Column(Integer, default=0)
    is_compliant = Column(Boolean, default=False)

    track_id = Column(Integer, nullable=True)  # ✅ unique person tracking ID
    camera_id = Column(Integer, default=None, nullable=True)  #id camera

    # Video and screenshot paths
    video_path = Column(String(255), nullable=True)
    screenshot_path = Column(String(255), nullable=True)
    
    # Metadata
    source = Column(String(50), nullable=True)
    confidence = Column(Float, nullable=True)
    processing_time = Column(Float, nullable=True)
    
    # Telegram alert
    alert_sent = Column(Boolean, default=False)
    alert_time = Column(DateTime(timezone=True), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    station = relationship("Station", back_populates="inspections")
    inspector = relationship("User", back_populates="inspections")
    alerts = relationship("Alert", back_populates="inspection")

class Alert(Base):
    __tablename__ = "alerts"
    
    id = Column(Integer, primary_key=True, index=True)
    inspection_id = Column(Integer, ForeignKey("inspections.id"), nullable=False)
    station_id = Column(Integer, ForeignKey("stations.id"), nullable=False)
    
    message = Column(Text, nullable=True)
    missing_items = Column(JSON, default=list)
    screenshot_path = Column(String(255), nullable=True)
    telegram_message_id = Column(String(100), nullable=True)
    is_sent = Column(Boolean, default=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    sent_at = Column(DateTime(timezone=True), nullable=True)
    
    # Relationships
    inspection = relationship("Inspection", back_populates="alerts")
    station = relationship("Station", back_populates="alerts")