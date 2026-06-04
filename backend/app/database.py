# backend/app/database.py
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy import create_engine                          # <-- sync engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool
import os

from .config import settings

# ------------------- ASYNC ENGINE (for FastAPI endpoints) -------------------
async_engine = create_async_engine(
    settings.DATABASE_URL,
    echo=True,
    future=True,
    poolclass=NullPool
)

AsyncSessionLocal = sessionmaker(
    async_engine,
    class_=AsyncSession,
    expire_on_commit=False
)

# ------------------- SYNC ENGINE (for background threads) -------------------
# Build a sync URL from the same database URL by replacing the driver prefix
# Example: "mysql+aiomysql://..." -> "mysql+pymysql://..."
sync_url = settings.DATABASE_URL.replace("+aiomysql", "+pymysql")   # adjust if you use other async driver

sync_engine = create_engine(sync_url, echo=True, poolclass=NullPool)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=sync_engine)

# dependency name kept as 'engine'          ← this was the old name, keep if used elsewhere
engine = async_engine   # so existing code that imports `engine` still works

Base = declarative_base()

# Dependency to get async DB session (for FastAPI)
async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()