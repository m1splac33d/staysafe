"""Automated Tests for Bengal Safety Map API, Privacy Controls, Packaging, and Append-Only History."""
import hashlib
import json
import os
import tempfile
from datetime import datetime, timezone

import pytest

# Allow running tests standalone without an external Postgres instance if DATABASE_URL is not set
if "DATABASE_URL" not in os.environ:
    _tmp_db = os.path.join(tempfile.gettempdir(), "bsm_pytest.db")
    if os.path.exists(_tmp_db):
        os.remove(_tmp_db)
    os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db}"

from fastapi.testclient import TestClient

from bengal_safety_map.core.config import settings
from bengal_safety_map.core.database import Base, SessionLocal, engine
from bengal_safety_map.main import app
from bengal_safety_map.models import Incident
from bengal_safety_map.services.deduplication.engine import DeduplicationEngine
from bengal_safety_map.services.etl.pipeline import ETLPipeline, _compute_is_night_ist
from bengal_safety_map.services.packaging.offline_packager import OfflinePackager
from bengal_safety_map.services.privacy.anonymizer import (
    apply_small_cell_suppression,
    compute_display_geometry,
    contains_pii,
    sanitize_narrative,
)


@pytest.fixture(scope="module", autouse=True)
def ensure_demo_seeded():
    """Ensures DB schema, demo dataset, and offline package exist for API integration tests."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(Incident).count() == 0:
            ETLPipeline(db).run_synthetic_demo_pipeline()
        OfflinePackager(db).generate_pilot_package("kolkata_metro")
    finally:
        db.close()


client = TestClient(app)


# -------------------------------------------------------------
# 1. Privacy & Spatial Safeguard Tests
# -------------------------------------------------------------
def test_pii_sanitization():
    """Verify phone numbers, landlines, emails, Aadhaar (spaced/unspaced), and PAN are redacted."""
    raw_text = (
        "Complainant contacted at +91 9876543210 or 033-22145678 or user@example.com "
        "with Aadhaar 2345 6789 0123 / 234567890123 and PAN ABCDE1234F."
    )
    assert contains_pii(raw_text) is True
    sanitized = sanitize_narrative(raw_text)
    assert "+91 9876543210" not in sanitized
    assert "033-22145678" not in sanitized
    assert "user@example.com" not in sanitized
    assert "2345 6789 0123" not in sanitized
    assert "234567890123" not in sanitized
    assert "ABCDE1234F" not in sanitized
    assert "[PHONE REDACTED]" in sanitized
    assert "[EMAIL REDACTED]" in sanitized
    assert "[ID REDACTED]" in sanitized


@pytest.mark.parametrize(
    "category_code",
    [
        "sexual_offenses_harassment",
        "domestic_violence_family",
        "offenses_against_minors",
    ],
)
def test_critical_category_spatial_suppression_even_if_tier_omitted(category_code: str):
    """Verify all critical categories suppress coordinates even if sensitivity_tier is understated."""
    lat, lon, precision = compute_display_geometry(
        category_code=category_code,
        sensitivity_tier="standard",
        canonical_lat=22.5726,
        canonical_lon=88.3639,
        area_center_lat=22.5700,
        area_center_lon=88.3600,
    )
    assert lat is None
    assert lon is None
    assert precision == "exact_suppressed"


def test_standard_and_ward_centroid_generalization():
    """Verify standard coords snap to 500m grid and cyber fraud snaps to ward centroid."""
    lat_std, lon_std, prec_std = compute_display_geometry(
        category_code="property_theft",
        sensitivity_tier="standard",
        canonical_lat=22.572619,
        canonical_lon=88.363914,
        area_center_lat=22.5700,
        area_center_lon=88.3600,
    )
    assert lat_std == 22.573
    assert lon_std == 88.364
    assert prec_std == "hex_500m"

    lat_w, lon_w, prec_w = compute_display_geometry(
        category_code="financial_fraud_cyber",
        sensitivity_tier="standard",
        canonical_lat=22.572619,
        canonical_lon=88.363914,
        area_center_lat=22.5768,
        area_center_lon=88.4344,
        spatial_policy="ward_centroid",
    )
    assert lat_w == 22.5768
    assert lon_w == 88.4344
    assert prec_w == "ward_centroid"


def test_small_cell_k_anonymity():
    """Verify small cell suppression boundary at N = 4 vs N = 5."""
    val_masked, is_supp = apply_small_cell_suppression(count=4, threshold=5)
    assert is_supp is True
    assert val_masked == "<5"

    val_unmasked, is_supp_false = apply_small_cell_suppression(count=5, threshold=5)
    assert is_supp_false is False
    assert val_unmasked == 5


def test_ist_night_window_conversion():
    """Verify UTC timestamps convert accurately to Asia/Kolkata before evaluating 20:00-05:00 IST."""
    # 14:30 UTC == 20:00 IST -> Night
    dt_night = datetime(2026, 9, 1, 14, 30, tzinfo=timezone.utc)
    assert _compute_is_night_ist(dt_night, "exact") is True

    # 14:29 UTC == 19:59 IST -> Day
    dt_day = datetime(2026, 9, 1, 14, 29, tzinfo=timezone.utc)
    assert _compute_is_night_ist(dt_day, "exact") is False

    # date_only precision -> Never inferred
    assert _compute_is_night_ist(dt_night, "date_only") is None


# -------------------------------------------------------------
# 2. Public API Data Leakage & BBox Validation Tests
# -------------------------------------------------------------
def test_public_incidents_never_expose_canonical_coordinates():
    """Critical Security Gate: Ensure public incidents response NEVER exposes canonical lat/lon/address."""
    response = client.get("/api/v1/incidents")
    assert response.status_code == 200
    data = response.json()
    assert "items" in data
    assert len(data["items"]) > 0

    for item in data["items"]:
        assert "canonical_latitude" not in item
        assert "canonical_longitude" not in item
        assert "canonical_address_raw" not in item

        if item["sensitivity_tier"] == "critical":
            assert item["latitude"] is None
            assert item["longitude"] is None
            assert item["spatial_precision"] == "exact_suppressed"


def test_map_aggregates_k_anonymity_and_bbox_cap():
    """Ensure map aggregates suppress sub-counts and dominant_category when <5, and cap giant bboxes."""
    response = client.get("/api/v1/map/aggregates")
    assert response.status_code == 200
    geojson = response.json()
    assert geojson["type"] == "FeatureCollection"
    assert len(geojson["features"]) > 0

    for feat in geojson["features"]:
        props = feat["properties"]
        if props["is_suppressed"]:
            assert props["total_count"] == "<5"
            assert props["night_count"] == "<5"
            assert props["day_count"] == "<5"
            assert props["unknown_time_count"] == "<5"
            assert props["dominant_category"] is None

    bad_bbox = client.get("/api/v1/map/aggregates?bbox=70.0,10.0,95.0,30.0")
    assert bad_bbox.status_code == 400


# -------------------------------------------------------------
# 3. Append-Only Case History & Legal Status Tests
# -------------------------------------------------------------
def test_append_only_case_history():
    """Verify adding later procedural milestones appends to timeline without overwriting prior history."""
    response = client.get("/api/v1/cases/CASE-2026-002")
    assert response.status_code == 200
    case_data = response.json()

    timeline = case_data["timeline"]
    assert len(timeline) >= 5

    statuses = [ev["status"] for ev in timeline]
    assert statuses == ["reported", "fir_registered", "chargesheet", "trial", "acquitted"]

    acquittal_ev = timeline[-1]
    assert acquittal_ev["status"] == "acquitted"
    assert acquittal_ev["is_guilt_finding"] is False
    assert "presumed innocent" in case_data["disclaimer"]


def test_case_conviction_vs_acquittal_differentiation():
    """Assert conviction and acquittal are clearly distinguished and backed by source citations."""
    res_conv = client.get("/api/v1/cases/CASE-2026-003")
    assert res_conv.status_code == 200
    conv_data = res_conv.json()
    assert conv_data["current_status"] == "convicted"
    assert conv_data["is_guilt_proven"] is True
    assert conv_data["timeline"][-1]["is_guilt_finding"] is True

    res_acq = client.get("/api/v1/cases/CASE-2026-002")
    assert res_acq.status_code == 200
    acq_data = res_acq.json()
    assert acq_data["current_status"] == "acquitted"
    assert acq_data["is_guilt_proven"] is False


# -------------------------------------------------------------
# 4. Conservative Deduplication & ETL Idempotency Tests
# -------------------------------------------------------------
def test_deduplication_engine():
    """Test candidate scoring and routing to operator review instead of blind auto-merge."""
    rec1 = {
        "source_record_id": "REC-001",
        "category_code": "property_theft",
        "administrative_area_id": "ward_kmc_central",
        "occurred_at": "2026-02-10T14:30:00Z",
    }
    rec2_exact = {
        "source_record_id": "REC-001",
        "category_code": "property_theft",
        "administrative_area_id": "ward_kmc_central",
        "occurred_at": "2026-02-10T14:30:00Z",
    }
    rec3_similar = {
        "source_record_id": "DIFF-999",
        "category_code": "property_theft",
        "administrative_area_id": "ward_kmc_central",
        "occurred_at": "2026-02-10T18:00:00Z",
    }
    rec4_distinct = {
        "source_record_id": "DIFF-123",
        "category_code": "traffic_road_safety",
        "administrative_area_id": "ward_howrah_station",
        "occurred_at": "2026-08-10T18:00:00Z",
    }

    conf_exact, _, status_exact = DeduplicationEngine.evaluate_candidate_match(rec1, rec2_exact)
    assert status_exact == "exact_match_merged"
    assert conf_exact >= 0.95

    conf_sim, _, status_sim = DeduplicationEngine.evaluate_candidate_match(rec1, rec3_similar)
    assert status_sim == "pending_operator_review"
    assert conf_sim >= 0.75

    conf_dist, _, status_dist = DeduplicationEngine.evaluate_candidate_match(rec1, rec4_distinct)
    assert status_dist == "distinct_record"
    assert conf_dist < 0.50


def test_etl_idempotency_skips_duplicate_artifact():
    """Verify re-running synthetic ETL with identical payload does not duplicate rows."""
    db = SessionLocal()
    try:
        res = ETLPipeline(db).run_synthetic_demo_pipeline(force=False)
        assert res["status"] == "skipped_duplicate"
    finally:
        db.close()


# -------------------------------------------------------------
# 5. Metadata, Area Summary & Offline Package Integrity Tests
# -------------------------------------------------------------
def test_system_metadata():
    """Verify pilot boundaries, emergency notice (112), and night-time policy definition."""
    response = client.get("/api/v1/metadata")
    assert response.status_code == 200
    meta = response.json()
    assert meta["pilot_area"]["area_code"] == "kolkata_metro"
    assert meta["temporal_policy"]["night_start_hour"] == 20
    assert meta["temporal_policy"]["night_end_hour"] == 5
    assert "112" in meta["emergency_notice"]


def test_area_summary_k_anonymity():
    """Verify sub-threshold wards are masked (<5) while district totals above threshold show counts."""
    ward_res = client.get("/api/v1/areas/ward_kmc_central/summary")
    assert ward_res.status_code == 200
    ward_summary = ward_res.json()
    assert ward_summary["is_suppressed"] is True
    assert ward_summary["total_records"] == "<5"
    assert ward_summary["rate_per_capita"] is None

    dist_res = client.get("/api/v1/areas/dist_kolkata/summary")
    assert dist_res.status_code == 200
    dist_summary = dist_res.json()
    assert dist_summary["is_suppressed"] is False
    assert isinstance(dist_summary["total_records"], int)
    assert dist_summary["total_records"] >= 5
    assert "uncertainty_notes" in dist_summary
    assert "caveats" in dist_summary


def test_offline_package_download_headers_and_checksum():
    """Verify offline package endpoint emits checksum headers matching exact downloaded JSON bytes."""
    list_res = client.get("/api/v1/offline-packages")
    assert list_res.status_code == 200
    packages = list_res.json()
    assert len(packages) >= 1
    pkg = packages[0]

    dl_res = client.get(pkg["download_url"])
    assert dl_res.status_code == 200
    assert dl_res.headers.get("X-Checksum-SHA256") == pkg["sha256_checksum"]
    assert "X-Data-Cutoff" in dl_res.headers
    assert "X-Package-Expires" in dl_res.headers
    assert "attachment;" in dl_res.headers.get("Content-Disposition", "")

    computed_sha = hashlib.sha256(dl_res.content).hexdigest()
    assert computed_sha == pkg["sha256_checksum"]

    bundle = json.loads(dl_res.content.decode("utf-8"))
    assert bundle["is_synthetic"] is True
    assert "area_summaries" in bundle
    assert "cases" in bundle


# -------------------------------------------------------------
# 6. Admin Auth Gate & Operational Feedback Channel Tests
# -------------------------------------------------------------
def test_admin_endpoints_fail_closed_without_token():
    """Assert admin endpoints require configured X-Admin-Token."""
    old_token = settings.ADMIN_API_TOKEN
    try:
        settings.ADMIN_API_TOKEN = ""
        res_unconfigured = client.get("/api/v1/admin/source-runs")
        assert res_unconfigured.status_code == 503

        settings.ADMIN_API_TOKEN = "test-operator-secret"
        res_unauth = client.get("/api/v1/admin/source-runs")
        assert res_unauth.status_code == 401

        res_ok = client.get("/api/v1/admin/source-runs", headers={"X-Admin-Token": "test-operator-secret"})
        assert res_ok.status_code == 200
    finally:
        settings.ADMIN_API_TOKEN = old_token


def test_feedback_channel_is_internal_only():
    """Assert submitted feedback is saved to review queue and not published as live map incidents."""
    before_count = client.get("/api/v1/incidents?page_size=100").json()["total"]
    payload = {
        "subject_type": "incident",
        "reference_id": "INC-2026-101",
        "report_text": "Requesting verification of timestamp precision. Reach me at +91 9999988888.",
        "contact_email": "citizen@example.org",
    }
    response = client.post("/api/v1/feedback", json=payload)
    assert response.status_code == 201
    res_data = response.json()
    assert res_data["status"] == "received"
    assert "queued for data governance review" in res_data["message"]

    after_count = client.get("/api/v1/incidents?page_size=100").json()["total"]
    assert after_count == before_count
