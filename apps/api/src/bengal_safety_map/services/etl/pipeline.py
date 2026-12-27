"""ETL Pipeline with Idempotency, Privacy Redaction, and Quarantine Support."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo
from dateutil import parser
from sqlalchemy.orm import Session

from bengal_safety_map.core.config import settings
from bengal_safety_map.models import (
    AdministrativeArea,
    AuditLog,
    Case,
    CaseEvent,
    CategoryTaxonomy,
    DatasetRelease,
    DeduplicationCluster,
    Incident,
    IncidentLocation,
    PublicAggregate,
    RawArtifact,
    RawRecord,
    ReviewQueue,
    Source,
    SourceRun,
)
from bengal_safety_map.services.deduplication.engine import DeduplicationEngine
from bengal_safety_map.services.privacy.anonymizer import (
    CRITICAL_CATEGORY_CODES,
    apply_small_cell_suppression,
    compute_display_geometry,
    contains_pii,
    sanitize_narrative,
)


def _compute_is_night_ist(occurred_at: Optional[datetime], precision: str) -> Optional[bool]:
    """Evaluates night window strictly in configured local timezone (Asia/Kolkata) without guessing."""
    if not occurred_at or precision not in ("exact", "hour_only"):
        return None
    tz = ZoneInfo(settings.TIMEZONE)
    local_dt = occurred_at.replace(tzinfo=tz) if occurred_at.tzinfo is None else occurred_at.astimezone(tz)
    hour = local_dt.hour
    return hour >= settings.NIGHT_START_HOUR or hour < settings.NIGHT_END_HOUR


class ETLPipeline:
    def __init__(self, db: Session):
        self.db = db

    def run_synthetic_demo_pipeline(
        self,
        fixture_path: Optional[str] = None,
        force: bool = False,
    ) -> Dict[str, Any]:
        """Executes idempotent end-to-end ingestion of the synthetic pilot demo dataset."""
        from bengal_safety_map.services.etl.adapters.synthetic_demo import SyntheticDemoAdapter

        adapter = SyntheticDemoAdapter(fixture_path or "data/fixtures/demo_pilot_data.json")
        source_id = adapter.get_source_id()

        source = self.db.query(Source).filter_by(id=source_id).first()
        if not source:
            source = Source(
                id=source_id,
                name="Bengal Safety Map Synthetic Demonstration Generator",
                organization="Civic Data Sandbox",
                source_type="synthetic_demo",
                status="synthetic_demo",
                canonical_url="https://github.com/bengal-safety-map/demo-fixtures",
                license_terms="Creative Commons Public Domain Dedication (CC0)",
                coverage_jurisdiction="West Bengal (Pilot Municipalities)",
                coverage_period="2026-01-01 to 2026-09-26",
                verification_status="verified",
            )
            self.db.add(source)
            self.db.commit()

        raw_payload = adapter.fetch_raw_payload()
        raw_str = json.dumps(raw_payload, sort_keys=True)
        content_hash = hashlib.sha256(raw_str.encode("utf-8")).hexdigest()

        if not force:
            previous = (
                self.db.query(SourceRun)
                .filter_by(source_id=source_id, content_hash=content_hash, status="completed")
                .first()
            )
            if previous:
                release_id = raw_payload.get("dataset_release", {}).get("release_id", "synthetic_demo_v1")
                return {
                    "run_id": previous.id,
                    "status": "skipped_duplicate",
                    "records_read": previous.records_read or 0,
                    "records_written": 0,
                    "records_quarantined": 0,
                    "release_id": release_id,
                }

        run = SourceRun(
            source_id=source_id,
            status="running",
            started_at=datetime.now(timezone.utc),
            content_hash=content_hash,
        )
        self.db.add(run)
        self.db.commit()

        try:
            artifact = RawArtifact(
                source_run_id=run.id,
                artifact_hash=content_hash,
                retrieval_timestamp=datetime.now(timezone.utc),
            )
            self.db.add(artifact)

            self._ingest_taxonomy()
            self._ingest_administrative_areas(raw_payload.get("administrative_areas", []))

            for src_data in raw_payload.get("sources", []):
                existing_src = self.db.query(Source).filter_by(id=src_data["id"]).first()
                if not existing_src:
                    self.db.add(Source(**src_data))
            self.db.commit()

            self._ingest_cases(raw_payload.get("cases", []))

            incidents_data = raw_payload.get("incidents", [])
            records_written = 0
            records_quarantined = 0

            for inc_item in incidents_data:
                try:
                    wrote = self._process_single_incident(inc_item, run.id)
                    if wrote:
                        records_written += 1
                except Exception as err:
                    records_quarantined += 1
                    raw_rec = RawRecord(
                        source_id=source_id,
                        raw_payload=inc_item,
                        parse_status="quarantined",
                        quarantine_reason=str(err),
                    )
                    self.db.add(raw_rec)

            for cluster_item in raw_payload.get("deduplication_clusters", []):
                existing_cluster = (
                    self.db.query(DeduplicationCluster)
                    .filter_by(cluster_code=cluster_item["cluster_id"])
                    .first()
                )
                if not existing_cluster:
                    dedup = DeduplicationCluster(
                        cluster_code=cluster_item["cluster_id"],
                        master_incident_id=cluster_item["master_record_id"],
                        candidate_incident_id=cluster_item["candidate_record_id"],
                        match_confidence=cluster_item["match_confidence"],
                        match_reasons=cluster_item["match_reasons"],
                        review_status=cluster_item["review_status"],
                    )
                    self.db.add(dedup)

            release_meta = raw_payload.get("dataset_release", {})
            release_id = release_meta.get("release_id", "synthetic_demo_v1")
            release = self.db.query(DatasetRelease).filter_by(id=release_id).first()
            total_public = self.db.query(Incident).filter_by(is_withheld=False).count()
            if not release:
                release = DatasetRelease(
                    id=release_id,
                    version=release_meta.get("version", "1.0.0-demo"),
                    published_at=parser.parse(release_meta.get("published_at", "2026-09-27T10:00:00Z")),
                    data_cutoff=parser.parse(release_meta.get("data_cutoff", "2026-09-26T23:59:59Z")),
                    is_synthetic=bool(release_meta.get("is_synthetic", True)),
                    record_count=total_public,
                    description=release_meta.get("description", "Synthetic demo release"),
                )
                self.db.add(release)
            else:
                release.record_count = total_public

            self._precompute_aggregates(release_id)

            run.status = "completed"
            run.completed_at = datetime.now(timezone.utc)
            run.records_read = len(incidents_data)
            run.records_written = records_written
            run.records_quarantined = records_quarantined

            audit = AuditLog(
                actor="system_etl",
                action="ingest_synthetic_demo",
                target_entity="dataset_releases",
                target_id=release_id,
                details={"records_written": records_written, "quarantined": records_quarantined},
            )
            self.db.add(audit)
            self.db.commit()

            return {
                "run_id": run.id,
                "status": "completed",
                "records_read": len(incidents_data),
                "records_written": records_written,
                "records_quarantined": records_quarantined,
                "release_id": release_id,
            }

        except Exception as e:
            self.db.rollback()
            run.status = "failed"
            run.completed_at = datetime.now(timezone.utc)
            run.error_message = str(e)
            self.db.add(run)
            self.db.commit()
            raise e

    def _resolve_taxonomy_path(self) -> Path:
        candidates = [
            Path("packages/shared/taxonomy.json"),
            Path(__file__).resolve().parents[6] / "packages" / "shared" / "taxonomy.json",
        ]
        for candidate in candidates:
            if candidate.exists():
                return candidate
        raise FileNotFoundError("Could not locate packages/shared/taxonomy.json")

    def _ingest_taxonomy(self):
        """Loads canonical taxonomy if empty."""
        count = self.db.query(CategoryTaxonomy).count()
        if count > 0:
            return

        with open(self._resolve_taxonomy_path(), "r", encoding="utf-8") as f:
            tax_data = json.load(f)

        for cat in tax_data.get("categories", []):
            item = CategoryTaxonomy(
                code=cat["code"],
                name=cat["name"],
                parent_code=cat.get("parent_code"),
                sensitivity_tier=cat["sensitivity_tier"],
                spatial_policy=cat["spatial_policy"],
                description=cat["description"],
            )
            self.db.add(item)
        self.db.commit()

    def _ingest_administrative_areas(self, areas_data: List[Dict[str, Any]]):
        for area_dict in areas_data:
            existing = self.db.query(AdministrativeArea).filter_by(id=area_dict["id"]).first()
            if not existing:
                area = AdministrativeArea(
                    id=area_dict["id"],
                    name=area_dict["name"],
                    parent_id=area_dict.get("parent_id"),
                    area_type=area_dict["area_type"],
                    center_lat=area_dict["center_lat"],
                    center_lon=area_dict["center_lon"],
                    boundary_geojson=area_dict.get("boundary_geojson"),
                    population_2011=area_dict.get("population_2011"),
                )
                self.db.add(area)
        self.db.commit()

    def _ingest_cases(self, cases_data: List[Dict[str, Any]]) -> int:
        count = 0
        for c in cases_data:
            timeline = sorted(c.get("timeline", []), key=lambda item: item["event_order"])
            case_obj = self.db.query(Case).filter_by(public_id=c["public_id"]).first()
            if not case_obj:
                latest_event = timeline[-1] if timeline else None
                latest_status = latest_event["status"] if latest_event else "reported"
                is_guilt = bool(latest_event.get("is_guilt_finding", False) and latest_status == "convicted") if latest_event else False

                case_obj = Case(
                    public_id=c["public_id"],
                    category_code=c["category_code"],
                    administrative_area_id=c["administrative_area_id"],
                    current_status=latest_status,
                    is_guilt_proven=is_guilt,
                    disclaimer=c.get("disclaimer", "Allegation is not proof of guilt."),
                )
                self.db.add(case_obj)
                self.db.flush()
                count += 1

            existing_orders = {ev.event_order for ev in case_obj.events}
            for ev in timeline:
                if ev["event_order"] in existing_orders:
                    continue
                ev_date = parser.parse(ev["effective_date"])
                status_val = ev["status"]
                is_guilt_ev = bool(ev.get("is_guilt_finding", False) and status_val == "convicted")
                case_ev = CaseEvent(
                    case_id=case_obj.id,
                    event_order=ev["event_order"],
                    status=status_val,
                    status_label=status_val.replace("_", " ").title(),
                    effective_date=ev_date,
                    effective_date_precision=ev.get("effective_date_precision", "exact"),
                    source_id=ev["source_id"],
                    source_excerpt=sanitize_narrative(ev.get("source_excerpt")),
                    is_guilt_finding=is_guilt_ev,
                )
                self.db.add(case_ev)

            if timeline:
                latest_event = timeline[-1]
                case_obj.current_status = latest_event["status"]
                case_obj.is_guilt_proven = bool(
                    latest_event.get("is_guilt_finding", False) and latest_event["status"] == "convicted"
                )
        self.db.commit()
        return count

    def _process_single_incident(self, item: Dict[str, Any], run_id: str) -> bool:
        existing = self.db.query(Incident).filter_by(public_id=item["public_id"]).first()
        if existing:
            return False

        if contains_pii(item.get("raw_narrative")) or contains_pii(item.get("address")):
            raise ValueError("Quarantined: unresolved direct PII token detected in staged payload.")

        taxonomy = self.db.query(CategoryTaxonomy).filter_by(code=item["category_code"]).first()
        if not taxonomy:
            raise ValueError(f"Quarantined: unknown category_code '{item.get('category_code')}'.")

        area = self.db.query(AdministrativeArea).filter_by(id=item["administrative_area_id"]).first()
        area_lat = area.center_lat if area else settings.PILOT_CENTER_LAT
        area_lon = area.center_lon if area else settings.PILOT_CENTER_LON

        occurred_at = parser.parse(item["occurred_at"]) if item.get("occurred_at") else None
        time_precision = item.get("occurred_time_precision", "exact")
        is_night = _compute_is_night_ist(occurred_at, time_precision)

        case_id = None
        if item.get("case_public_id"):
            case_match = self.db.query(Case).filter_by(public_id=item["case_public_id"]).first()
            if case_match:
                case_id = case_match.id

        # Authoritative taxonomy tier overrides omitted or understated input tier
        tier = taxonomy.sensitivity_tier
        if item["category_code"] in CRITICAL_CATEGORY_CODES:
            tier = "critical"

        # Conservative candidate deduplication check against existing ward/category records
        siblings = (
            self.db.query(Incident)
            .filter_by(
                category_code=item["category_code"],
                administrative_area_id=item["administrative_area_id"],
                is_withheld=False,
            )
            .all()
        )
        for sib in siblings:
            conf, reasons, dedup_status = DeduplicationEngine.evaluate_candidate_match(
                {
                    "source_record_id": item.get("source_record_id"),
                    "category_code": item["category_code"],
                    "administrative_area_id": item["administrative_area_id"],
                    "occurred_at": occurred_at.isoformat() if occurred_at else "",
                },
                {
                    "source_record_id": None,
                    "category_code": sib.category_code,
                    "administrative_area_id": sib.administrative_area_id,
                    "occurred_at": sib.occurred_at.isoformat() if sib.occurred_at else "",
                },
            )
            if dedup_status == "pending_operator_review":
                self.db.add(
                    ReviewQueue(
                        entity_type="incident",
                        entity_id=item["public_id"],
                        reason=f"uncertain_duplicate ({conf}): {', '.join(reasons)} with {sib.public_id}",
                        status="pending",
                    )
                )

        display_lat, display_lon, precision = compute_display_geometry(
            category_code=item["category_code"],
            sensitivity_tier=tier,
            canonical_lat=item.get("latitude"),
            canonical_lon=item.get("longitude"),
            area_center_lat=area_lat,
            area_center_lon=area_lon,
            spatial_policy=taxonomy.spatial_policy,
        )

        incident = Incident(
            public_id=item["public_id"],
            category_code=item["category_code"],
            sensitivity_tier=tier,
            occurred_at=occurred_at,
            occurred_time_precision=time_precision,
            is_night=is_night,
            reported_at=parser.parse(item["reported_at"]) if item.get("reported_at") else None,
            administrative_area_id=item["administrative_area_id"],
            source_id=item["source_id"],
            case_id=case_id,
            is_synthetic=bool(item.get("is_synthetic", True)),
        )
        self.db.add(incident)
        self.db.flush()

        loc = IncidentLocation(
            incident_id=incident.id,
            canonical_latitude=item.get("latitude"),
            canonical_longitude=item.get("longitude"),
            canonical_address_raw=None,
            display_latitude=display_lat,
            display_longitude=display_lon,
            display_precision=precision,
            display_label=area.name if area else "Greater Kolkata Pilot Zone",
        )
        self.db.add(loc)
        return True

    def _precompute_aggregates(self, release_id: str):
        """Rebuilds idempotent privacy-safe area aggregates enforcing k-anonymity."""
        self.db.query(PublicAggregate).filter_by(release_id=release_id).delete()

        areas = self.db.query(AdministrativeArea).all()
        for area in areas:
            incidents = (
                self.db.query(Incident)
                .filter_by(administrative_area_id=area.id, is_withheld=False)
                .all()
            )
            total_count = len(incidents)
            _, is_supp = apply_small_cell_suppression(total_count, settings.MIN_AGGREGATE_COUNT)

            cell_geojson = {
                "type": "Point",
                "coordinates": [area.center_lon, area.center_lat],
            }

            agg = PublicAggregate(
                release_id=release_id,
                area_id=area.id,
                cell_id=f"agg_{area.id}",
                cell_geojson=cell_geojson,
                time_filter="all",
                count=total_count,
                is_suppressed=is_supp,
            )
            self.db.add(agg)
        self.db.commit()
