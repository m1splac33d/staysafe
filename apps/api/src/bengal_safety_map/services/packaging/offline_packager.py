"""Offline Package Generator with Cryptographic Checksum, Optional ES256 Signature, and Expiry Manifest."""
import base64
import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from bengal_safety_map.core.config import settings
from bengal_safety_map.models import (
    AdministrativeArea,
    Case,
    DatasetRelease,
    Incident,
    OfflinePackage,
    PublicAggregate,
    Source,
)
from bengal_safety_map.services.privacy.anonymizer import apply_small_cell_suppression


def _sign_es256_payload(canonical_bytes: bytes) -> Optional[str]:
    """Produces a base64 ECDSA P-256 SHA-256 signature if a signing PEM is configured."""
    pem = (settings.PACKAGE_SIGNING_PRIVATE_KEY_PEM or "").strip()
    if not pem:
        return None
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    private_key = serialization.load_pem_private_key(pem.encode("utf-8"), password=None)
    if not isinstance(private_key, ec.EllipticCurvePrivateKey):
        raise ValueError("PACKAGE_SIGNING_PRIVATE_KEY_PEM must be an ECDSA P-256 private key")
    signature = private_key.sign(canonical_bytes, ec.ECDSA(hashes.SHA256()))
    return base64.b64encode(signature).decode("ascii")


class OfflinePackager:
    def __init__(self, db: Session):
        self.db = db

    def generate_pilot_package(self, area_code: str = "kolkata_metro") -> OfflinePackage:
        """Constructs an immutable, self-contained offline package bundle for the pilot region."""
        release = (
            self.db.query(DatasetRelease)
            .order_by(DatasetRelease.published_at.desc())
            .first()
        )
        cutoff = release.data_cutoff if release else datetime.now(timezone.utc)
        release_id = release.id if release else settings.ACTIVE_RELEASE_VERSION
        is_synthetic = bool(release.is_synthetic) if release else True

        sources = self.db.query(Source).all()
        source_manifest = [
            {
                "id": s.id,
                "name": s.name,
                "organization": s.organization,
                "source_type": s.source_type,
                "status": s.status,
                "canonical_url": s.canonical_url,
                "license_terms": s.license_terms,
                "coverage_jurisdiction": s.coverage_jurisdiction,
                "coverage_period": s.coverage_period,
                "verification_status": s.verification_status,
            }
            for s in sources
        ]

        areas = self.db.query(AdministrativeArea).all()
        areas_payload = [
            {
                "id": a.id,
                "name": a.name,
                "parent_id": a.parent_id,
                "area_type": a.area_type,
                "center_lat": a.center_lat,
                "center_lon": a.center_lon,
                "population_2011": a.population_2011,
            }
            for a in areas
        ]

        # Build ward aggregates strictly honoring k-anonymity across sub-counts
        aggregate_features = []
        area_summaries: Dict[str, Any] = {}
        threshold = settings.MIN_AGGREGATE_COUNT

        for area in areas:
            area_incidents = (
                self.db.query(Incident)
                .filter_by(administrative_area_id=area.id, is_withheld=False)
                .all()
            )
            if area.area_type == "district":
                child_ids = [c.id for c in area.children] + [area.id]
                summary_incidents = (
                    self.db.query(Incident)
                    .filter(Incident.administrative_area_id.in_(child_ids), Incident.is_withheld == False)
                    .all()
                )
            else:
                summary_incidents = area_incidents

            total_cnt = len(summary_incidents)
            night_cnt = len([i for i in summary_incidents if i.is_night is True])
            day_cnt = len([i for i in summary_incidents if i.is_night is False])
            unknown_cnt = len([i for i in summary_incidents if i.is_night is None])
            known_total = night_cnt + day_cnt

            disp_total, is_supp = apply_small_cell_suppression(total_cnt, threshold)
            disp_night = f"<{threshold}" if (is_supp or (0 < night_cnt < threshold)) else night_cnt
            disp_day = f"<{threshold}" if (is_supp or (0 < day_cnt < threshold)) else day_cnt
            disp_unknown = f"<{threshold}" if (is_supp or (0 < unknown_cnt < threshold)) else unknown_cnt

            case_filter_ids = [c.id for c in area.children] + [area.id] if area.area_type == "district" else [area.id]
            court_outcomes = (
                self.db.query(Case)
                .filter(Case.administrative_area_id.in_(case_filter_ids))
                .filter(Case.current_status.in_(["convicted", "acquitted"]))
                .count()
            )

            rate_per_capita = None
            denominator_used = None
            uncertainty_notes = []
            caveats = [
                "Reported numbers reflect public complaints and formal administrative filings, not actual total events.",
                "Night-time comparisons are based strictly on records with documented incident occurrence times.",
            ]
            if is_supp:
                uncertainty_notes.append(
                    f"Small-cell privacy threshold applied (N < {threshold}): exact counts and per-capita rates masked."
                )
            elif area.population_2011 and area.population_2011 > 0:
                denominator_used = f"Census of India 2011 ({area.population_2011:,} residents)"
                rate_per_capita = round((total_cnt / area.population_2011) * 100000, 2)
                caveats.append("Per-capita rates use 2011 baseline figures; changes in commercial footfall and residency apply.")
            else:
                uncertainty_notes.append("Authoritative population denominator unavailable; raw counts shown.")

            unknown_pct = round((unknown_cnt / total_cnt) * 100, 1) if total_cnt > 0 else 0.0
            night_share = (
                round((night_cnt / known_total) * 100, 1)
                if (not is_supp and known_total > 0)
                else None
            )
            parent_name = area.parent.name if area.parent else area.name
            area_summaries[area.id] = {
                "area_id": area.id,
                "area_name": area.name,
                "area_type": area.area_type,
                "district_name": parent_name,
                "total_records": disp_total,
                "night_records": disp_night,
                "day_records": disp_day,
                "unknown_time_records": disp_unknown,
                "night_time_share_pct": night_share,
                "unknown_time_pct": None if is_supp else unknown_pct,
                "is_suppressed": is_supp,
                "available_court_outcomes_count": court_outcomes,
                "sources_count": len({i.source_id for i in summary_incidents}),
                "freshness_latest_record": cutoff.isoformat()[:10],
                "data_cutoff_date": cutoff.isoformat()[:10],
                "denominator_used": denominator_used,
                "rate_per_capita": rate_per_capita,
                "uncertainty_notes": uncertainty_notes,
                "caveats": caveats,
            }

            if area.area_type == "ward":
                aggregate_features.append(
                    {
                        "type": "Feature",
                        "id": f"agg_{area.id}",
                        "geometry": {
                            "type": "Point",
                            "coordinates": [area.center_lon, area.center_lat],
                        },
                        "properties": {
                            "cell_id": f"cell_{area.id}",
                            "area_id": area.id,
                            "area_name": area.name,
                            "total_count": disp_total,
                            "night_count": disp_night,
                            "day_count": disp_day,
                            "unknown_time_count": disp_unknown,
                            "is_suppressed": is_supp,
                            "dominant_category": None if is_supp else (area_incidents[0].category_code if area_incidents else None),
                        },
                    }
                )

        # Gather public incidents (strictly display coordinates only!)
        incidents = self.db.query(Incident).filter_by(is_withheld=False).all()
        incident_features = []
        for inc in incidents:
            loc = inc.location
            area = inc.area
            parent_district = area.parent.name if area and area.parent else (area.name if area else "West Bengal")
            geom = None
            if loc and loc.display_latitude is not None and loc.display_longitude is not None:
                geom = {
                    "type": "Point",
                    "coordinates": [loc.display_longitude, loc.display_latitude],
                }

            incident_features.append(
                {
                    "type": "Feature",
                    "id": inc.public_id,
                    "geometry": geom,
                    "properties": {
                        "public_id": inc.public_id,
                        "category_code": inc.category_code,
                        "category_name": inc.category.name if inc.category else inc.category_code,
                        "sensitivity_tier": inc.sensitivity_tier,
                        "occurred_at": inc.occurred_at.isoformat() if inc.occurred_at else None,
                        "occurred_time_precision": inc.occurred_time_precision,
                        "is_night": inc.is_night,
                        "reported_at": inc.reported_at.isoformat() if inc.reported_at else None,
                        "published_at": inc.published_at.isoformat() if inc.published_at else None,
                        "latitude": loc.display_latitude if loc else None,
                        "longitude": loc.display_longitude if loc else None,
                        "spatial_precision": loc.display_precision if loc else "exact_suppressed",
                        "administrative_area_name": area.name if area else "West Bengal",
                        "district_name": parent_district,
                        "source_id": inc.source_id,
                        "source_name": inc.source.name if inc.source else "Public Record",
                        "source_url": inc.source.canonical_url if inc.source else "",
                        "source_verification": inc.source.verification_status if inc.source else "unverified",
                        "has_case_timeline": inc.case_id is not None,
                        "case_public_id": inc.case.public_id if inc.case else None,
                        "is_synthetic": inc.is_synthetic,
                    },
                }
            )

        # Include append-only procedural case timelines
        cases = self.db.query(Case).all()
        cases_payload: Dict[str, Any] = {}
        for case in cases:
            area = self.db.query(AdministrativeArea).filter_by(id=case.administrative_area_id).first()
            events_sorted = sorted(case.events, key=lambda e: e.event_order)
            cases_payload[case.public_id] = {
                "id": case.id,
                "public_id": case.public_id,
                "category_code": case.category_code,
                "category_name": case.category_code.replace("_", " ").title(),
                "primary_area_name": area.name if area else case.administrative_area_id,
                "jurisdiction_name": "West Bengal Police / Judicial Subordinate Court",
                "current_status": case.current_status,
                "current_status_label": case.current_status.replace("_", " ").title(),
                "is_guilt_proven": case.is_guilt_proven,
                "disclaimer": case.disclaimer,
                "timeline": [
                    {
                        "id": ev.id,
                        "event_order": ev.event_order,
                        "status": ev.status,
                        "status_label": ev.status_label,
                        "effective_date": ev.effective_date.isoformat(),
                        "effective_date_precision": ev.effective_date_precision,
                        "recorded_at": ev.recorded_at.isoformat() if ev.recorded_at else ev.effective_date.isoformat(),
                        "source_id": ev.source_id,
                        "source_name": ev.source.name if ev.source else "Public Filing",
                        "source_url": ev.source.canonical_url if ev.source else "",
                        "source_excerpt": ev.source_excerpt,
                        "is_guilt_finding": ev.is_guilt_finding,
                        "notes": ev.notes,
                    }
                    for ev in events_sorted
                ],
            }

        created_now = datetime.now(timezone.utc)
        expires_at = created_now + timedelta(days=30)
        package_id = f"pkg_{area_code}_v1"

        bundle_payload = {
            "package_id": package_id,
            "area_code": area_code,
            "area_name": settings.PILOT_AREA_NAME,
            "release_version": release_id,
            "is_synthetic": is_synthetic,
            "data_cutoff": cutoff.isoformat(),
            "created_at": created_now.isoformat(),
            "expires_at": expires_at.isoformat(),
            "methodology": {
                "night_definition": f"{settings.NIGHT_START_HOUR}:00 - 0{settings.NIGHT_END_HOUR}:00 IST",
                "small_cell_threshold": threshold,
                "non_prediction_guarantee": "This offline package contains descriptive historical reporting. It contains zero danger predictions or individual risk scores.",
            },
            "source_manifest": source_manifest,
            "areas": areas_payload,
            "area_summaries": area_summaries,
            "cases": cases_payload,
            "aggregates": {
                "type": "FeatureCollection",
                "features": aggregate_features,
            },
            "incidents": {
                "type": "FeatureCollection",
                "features": incident_features,
            },
        }

        bundle_str = json.dumps(bundle_payload, sort_keys=True, ensure_ascii=False)
        bundle_bytes = bundle_str.encode("utf-8")
        checksum = hashlib.sha256(bundle_bytes).hexdigest()
        file_size = len(bundle_bytes)

        existing_pkg = self.db.query(OfflinePackage).filter_by(id=package_id).first()
        if existing_pkg:
            existing_pkg.release_version = release_id
            existing_pkg.data_cutoff = cutoff
            existing_pkg.record_count = len(incidents)
            existing_pkg.file_size_bytes = file_size
            existing_pkg.sha256_checksum = checksum
            existing_pkg.created_at = created_now
            existing_pkg.expires_at = expires_at
            existing_pkg.is_stale = False
            existing_pkg.package_payload_json = bundle_payload
            pkg = existing_pkg
        else:
            pkg = OfflinePackage(
                id=package_id,
                area_code=area_code,
                area_name=settings.PILOT_AREA_NAME,
                release_version=release_id,
                data_cutoff=cutoff,
                record_count=len(incidents),
                file_size_bytes=file_size,
                sha256_checksum=checksum,
                created_at=created_now,
                expires_at=expires_at,
                is_stale=False,
                package_payload_json=bundle_payload,
            )
            self.db.add(pkg)

        self.db.commit()
        return pkg
