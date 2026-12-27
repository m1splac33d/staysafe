"""Offline Map and Data Packages Endpoints."""
import hashlib
import json
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session
from bengal_safety_map.core.database import get_db
from bengal_safety_map.models import OfflinePackage
from bengal_safety_map.schemas import OfflinePackageResponse
from bengal_safety_map.services.packaging.offline_packager import _sign_es256_payload

router = APIRouter(tags=["Offline Packages"])


def _as_utc(dt: datetime) -> datetime:
    """Normalizes naive SQLite timestamps to UTC-aware datetimes."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _canonical_bytes(payload: dict) -> bytes:
    return json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")


@router.get("/offline-packages", response_model=List[OfflinePackageResponse], summary="List Offline Packages")
def list_offline_packages(db: Session = Depends(get_db)):
    """Returns available downloadable regional offline packages with checksums and freshness dates."""
    packages = db.query(OfflinePackage).all()
    results = []
    now = datetime.now(timezone.utc)

    for pkg in packages:
        expires_utc = _as_utc(pkg.expires_at)
        is_stale = now > expires_utc
        payload = pkg.package_payload_json or {}
        canonical = _canonical_bytes(payload)
        sig = _sign_es256_payload(canonical)

        results.append(
            OfflinePackageResponse(
                package_id=pkg.id,
                area_code=pkg.area_code,
                area_name=pkg.area_name,
                release_version=pkg.release_version,
                data_cutoff=_as_utc(pkg.data_cutoff).isoformat(),
                record_count=pkg.record_count,
                file_size_bytes=pkg.file_size_bytes,
                sha256_checksum=pkg.sha256_checksum,
                created_at=_as_utc(pkg.created_at).isoformat(),
                expires_at=expires_utc.isoformat(),
                is_stale=is_stale,
                is_synthetic=bool(payload.get("is_synthetic", True)),
                signature_es256=sig,
                download_url=f"/api/v1/offline-packages/{pkg.id}/download",
            )
        )
    return results


@router.get("/offline-packages/{package_id}/download", summary="Download Offline Bundle")
def download_offline_package(package_id: str, db: Session = Depends(get_db)):
    """Downloads the canonical offline package JSON bundle with verified SHA-256 and expiry headers."""
    pkg = db.query(OfflinePackage).filter_by(id=package_id).first()
    if not pkg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Offline package not found")

    canonical = _canonical_bytes(pkg.package_payload_json)
    checksum = hashlib.sha256(canonical).hexdigest()
    sig = _sign_es256_payload(canonical)

    headers = {
        "X-Checksum-SHA256": checksum,
        "X-Data-Cutoff": _as_utc(pkg.data_cutoff).isoformat(),
        "X-Package-Expires": _as_utc(pkg.expires_at).isoformat(),
        "Content-Disposition": f'attachment; filename="{pkg.id}.json"',
        "Cache-Control": "public, max-age=300",
    }
    if sig:
        headers["X-Package-Signature-ES256"] = sig

    return Response(
        content=canonical,
        media_type="application/json; charset=utf-8",
        headers=headers,
    )
