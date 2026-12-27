"""Application configuration settings."""
import json
import os
from typing import Any, List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "Bengal Safety Map API"
    APP_ENV: str = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    # Database
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://postgres:postgres@localhost:5433/bengal_safety_map",
    )

    # Pilot Configuration (Default: Greater Kolkata Metro)
    PILOT_AREA_CODE: str = "kolkata_metro"
    PILOT_AREA_NAME: str = "Greater Kolkata Pilot (KMC, Bidhannagar, Howrah, New Town)"
    PILOT_CENTER_LAT: float = 22.5726
    PILOT_CENTER_LON: float = 88.3639
    PILOT_DEFAULT_ZOOM: int = 12
    PILOT_BBOX_MIN_LON: float = 88.2000
    PILOT_BBOX_MIN_LAT: float = 22.4000
    PILOT_BBOX_MAX_LON: float = 88.5500
    PILOT_BBOX_MAX_LAT: float = 22.7000

    # Temporal Policy (Asia/Kolkata IST)
    TIMEZONE: str = "Asia/Kolkata"
    NIGHT_START_HOUR: int = 20  # 8:00 PM
    NIGHT_END_HOUR: int = 5    # 5:00 AM

    # Privacy and Aggregation Safeguards
    MIN_AGGREGATE_COUNT: int = 5
    DEFAULT_SPATIAL_PRECISION: str = "hex_500m"
    MAX_BBOX_SPAN_DEGREES: float = 5.0

    # Dataset Release Tag
    ACTIVE_RELEASE_VERSION: str = "synthetic_demo_v1"

    # Security, Admin Auth & Rate Limiting (supplied via environment only)
    ADMIN_API_TOKEN: str = ""
    RATE_LIMIT_PER_MINUTE: int = 120
    PACKAGE_SIGNING_PRIVATE_KEY_PEM: str = ""
    PACKAGE_SIGNING_PUBLIC_KEY_PEM: str = ""

    # Prospective Gated Public Data Sources (disabled until vetted and keyed)
    DATA_GOV_IN_API_KEY: str = ""
    ENABLE_DATA_GOV_IN_ADAPTER: bool = False

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://localhost:8081",
        "http://127.0.0.1:8081",
    ]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> List[str]:
        if isinstance(value, str):
            raw = value.strip()
            if raw.startswith("["):
                return json.loads(raw)
            return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
        return value

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
