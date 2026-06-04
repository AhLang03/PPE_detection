# backend/app/utils.py
import base64
import uuid
from pathlib import Path
from datetime import datetime, timedelta  
import cv2
import numpy as np
from typing import Optional
import os
import hashlib
import bcrypt

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against hashed password"""
    try:
        # Convert to bytes and verify
        return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception as e:
        print(f"Password verification error: {e}")
        return False

def get_password_hash(password: str) -> str:
    """Hash a password using bcrypt"""
    try:
        salt = bcrypt.gensalt()
        return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')
    except Exception as e:
        print(f"Password hashing error: {e}")
        return None

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """Create JWT access token"""
    from jose import jwt
    from .config import settings
    
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt

def save_base64_image(base64_string: str, upload_dir: str = "static/uploads") -> Optional[str]:
    """Save base64 image to file and return path"""
    try:
        # Create upload directory if not exists
        Path(upload_dir).mkdir(parents=True, exist_ok=True)
        
        # Generate filename
        filename = f"{uuid.uuid4().hex}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.jpg"
        filepath = Path(upload_dir) / filename
        
        # Remove data URL prefix if present
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
        
        # Decode and save
        image_data = base64.b64decode(base64_string)
        with open(filepath, 'wb') as f:
            f.write(image_data)
        
        return str(filepath)
    except Exception as e:
        print(f"Error saving base64 image: {e}")
        return None

def create_thumbnail(image_path: str, size: tuple = (300, 300)) -> Optional[str]:
    """Create thumbnail from image"""
    try:
        # Read image
        img = cv2.imread(image_path)
        if img is None:
            return None
        
        # Resize
        height, width = img.shape[:2]
        if height > width:
            new_height = size[1]
            new_width = int(width * (size[1] / height))
        else:
            new_width = size[0]
            new_height = int(height * (size[0] / width))
        
        thumbnail = cv2.resize(img, (new_width, new_height))
        
        # Save thumbnail
        path = Path(image_path)
        thumbnail_path = path.parent / f"thumb_{path.name}"
        cv2.imwrite(str(thumbnail_path), thumbnail)
        
        return str(thumbnail_path)
    except Exception as e:
        print(f"Error creating thumbnail: {e}")
        return None

def generate_report_filename(prefix: str = "report", extension: str = "pdf") -> str:
    """Generate unique report filename"""
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    unique_id = uuid.uuid4().hex[:8]
    return f"{prefix}_{timestamp}_{unique_id}.{extension}"

def format_timestamp(timestamp: datetime, format: str = "%Y-%m-%d %H:%M:%S") -> str:
    """Format timestamp for display"""
    return timestamp.strftime(format)

def calculate_compliance_rate(total: int, compliant: int) -> float:
    """Calculate compliance rate percentage"""
    return round((compliant / total * 100) if total > 0 else 0, 2)