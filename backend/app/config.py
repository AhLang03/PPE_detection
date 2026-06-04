from pydantic_settings import BaseSettings
from typing import List, Optional, Dict


class Settings(BaseSettings):
    # App
    APP_NAME: str = "PPE Detection System"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True
    # =========================
    # CAMERA CONFIG (ADD THIS)
    # =========================
    CAMERA_URLS: Dict[int, str] = {
        1: "rtsp://default1",
        2: "rtsp://default2",
    }

    # OR load from env (BETTER)
    CAMERA_1_URL: Optional[str] = None
    CAMERA_2_URL: Optional[str] = None

    # Convert them into dictionary
    @property
    def camera_urls(self) -> Dict[int, str]:
        return {
            1: self.CAMERA_1_URL,
            2: self.CAMERA_2_URL,
        }
    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Database
    DATABASE_URL: str = "mysql+aiomysql://root:@localhost/ppe_system"

    # JWT
    SECRET_KEY: str = "your-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    
    # Token expiration

    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # YOLO
    MODEL_PATH: str = "models/yolo8m_no_augment.pt"
    IOU_THRESHOLD: float = 0.5
    DEFAULT_CONFIDENCE_THRESHOLD: float = 0.5

    # Telegram
    TELEGRAM_BOT_TOKEN: Optional[str] = None
    TELEGRAM_CHAT_ID: Optional[str] = None

    # Upload
    UPLOAD_DIR: str = "static/uploads"

    # CORS
    FRONTEND_CORS_ORIGINS: List[str] = [
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ]

    # PPE config
    CLASS_THRESHOLDS: Dict[str, float] = {
        "person": 0.75,
        "safety_boots": 0.60,
        "safety_helmet": 0.75,
        "safety_goggles": 0.50,
        "safety_gloves": 0.50,
        "face_mask": 0.50,
        "good_strap": 0.50,
        "denim_jacket": 0.60,
        "motorcycle_helmets": 0.80,
        "safety_belt": 0.40,
        "weld_helmet": 0.90,
    }

    STATION_REQUIREMENTS: Dict[str, List[str]] = {
        "ENT": ["safety_helmet", "good_strap", "safety_boots"],
        "CUT": ["safety_helmet", "good_strap", "safety_boots", "denim_jacket","safety_gloves", "weld_helmet"],
        "CLN": ["safety_helmet", "good_strap", "safety_boots", "face_mask"],
        "HGT": ["safety_helmet", "good_strap", "safety_boots", "safety_belt"]
    }

    PPE_CLASSES: List[str] = [
        "denim_jacket",
        "face_mask",
        "good_strap",
        "motorcycle_helmets",
        "person",
        "safety_belt",
        "safety_boots",
        "safety_gloves",
        "safety_goggles",
        "safety_helmet",
        "weld_helmet"
    ]

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()