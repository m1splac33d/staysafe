"""FastAPI Application Entrypoint for Bengal Safety Map."""
import time
from collections import defaultdict, deque
from threading import Lock
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from bengal_safety_map.core.config import settings
from bengal_safety_map.api.v1.router import api_router
from bengal_safety_map.api.v1.routes.health import router as health_router
from bengal_safety_map.core.database import Base, engine

# Create database tables if not existing
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Bengal Safety Map API",
    version="1.0.0",
    description=(
        "Production-oriented civic-tech API for transparent, public-interest incident mapping, "
        "night-time pattern analysis, and institutional case timelines across West Bengal, India."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

_rate_lock = Lock()
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


@app.middleware("http")
async def rate_limit_and_security_headers(request: Request, call_next):
    limit = settings.RATE_LIMIT_PER_MINUTE
    if limit > 0 and request.url.path not in ("/health", "/ready", "/"):
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        with _rate_lock:
            bucket = _rate_buckets[client_ip]
            while bucket and now - bucket[0] > 60.0:
                bucket.popleft()
            if len(bucket) >= limit:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Try again shortly."},
                    headers={"Retry-After": "60"},
                )
            bucket.append(now)

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


app.include_router(api_router, prefix=settings.API_V1_PREFIX)
app.include_router(health_router)


@app.get("/")
def root():
    return {
        "service": "Bengal Safety Map API",
        "version": "1.0.0",
        "documentation": "/docs",
        "pilot_area": settings.PILOT_AREA_NAME,
        "emergency_helpline": "112 (West Bengal)",
    }
