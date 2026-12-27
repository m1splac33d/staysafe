"""Administrative Areas and Area Summary Endpoints."""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from bengal_safety_map.core.config import settings
from bengal_safety_map.core.database import get_db
from bengal_safety_map.models import AdministrativeArea, Case, DatasetRelease, Incident
from bengal_safety_map.schemas import AdministrativeAreaResponse, AreaSummaryResponse
from bengal_safety_map.services.privacy.anonymizer import apply_small_cell_suppression

router = APIRouter(tags=["Administrative Geography"])


@router.get("/areas", response_model=List[AdministrativeAreaResponse], summary="List Administrative Areas")
def list_areas(
    parent_id: Optional[str] = Query(None, description="Filter by parent area ID"),
    area_type: Optional[str] = Query(None, description="Filter by area type (district, ward)"),
    db: Session = Depends(get_db),
):
    """Returns list of supported administrative geographies in West Bengal."""
    query = db.query(AdministrativeArea)
    if parent_id is not None:
        query = query.filter(AdministrativeArea.parent_id == parent_id)
    if area_type is not None:
        query = query.filter(AdministrativeArea.area_type == area_type)
    return query.all()


@router.get("/areas/{area_id}", response_model=AdministrativeAreaResponse, summary="Get Single Area")
def get_area(area_id: str, db: Session = Depends(get_db)):
    """Returns details for a specific administrative area."""
    area = db.query(AdministrativeArea).filter_by(id=area_id).first()
    if not area:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Area not found")
    return area


@router.get("/areas/{area_id}/summary", response_model=AreaSummaryResponse, summary="Area Descriptive Summary")
def get_area_summary(area_id: str, db: Session = Depends(get_db)):
    """
    Computes non-alarmist descriptive summary for an area:
    - Counts of reported records with small-cell suppression (k >= MIN_AGGREGATE_COUNT)
    - Night vs Day breakdown and Unknown occurrence time proportion
    - Available court-recorded outcomes
    - Sourced per-capita normalization if valid denominator exists and not suppressed
    """
    area = db.query(AdministrativeArea).filter_by(id=area_id).first()
    if not area:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Area not found")

    if area.area_type == "district":
        area_ids = [c.id for c in area.children] + [area.id]
        incidents = (
            db.query(Incident)
            .filter(Incident.administrative_area_id.in_(area_ids), Incident.is_withheld == False)
            .all()
        )
    else:
        area_ids = [area.id]
        incidents = (
            db.query(Incident)
            .filter_by(administrative_area_id=area.id, is_withheld=False)
            .all()
        )

    total_records = len(incidents)
    night_records = len([i for i in incidents if i.is_night is True])
    day_records = len([i for i in incidents if i.is_night is False])
    unknown_time_records = len([i for i in incidents if i.is_night is None])

    threshold = settings.MIN_AGGREGATE_COUNT
    display_total, is_suppressed = apply_small_cell_suppression(total_records, threshold)
    display_night = f"<{threshold}" if (is_suppressed or (0 < night_records < threshold)) else night_records
    display_day = f"<{threshold}" if (is_suppressed or (0 < day_records < threshold)) else day_records
    display_unknown = f"<{threshold}" if (is_suppressed or (0 < unknown_time_records < threshold)) else unknown_time_records

    known_time_total = night_records + day_records
    night_time_share_pct = (
        round((night_records / known_time_total) * 100, 1)
        if (not is_suppressed and known_time_total > 0)
        else None
    )
    unknown_time_pct = (
        round((unknown_time_records / total_records) * 100, 1)
        if (not is_suppressed and total_records > 0)
        else (0.0 if total_records == 0 else None)
    )

    court_outcomes_count = (
        db.query(Case)
        .filter(Case.administrative_area_id.in_(area_ids))
        .filter(Case.current_status.in_(["convicted", "acquitted"]))
        .count()
    )

    source_ids = {i.source_id for i in incidents}

    latest_dates = [
        (i.occurred_at or i.reported_at or i.created_at)
        for i in incidents
        if (i.occurred_at or i.reported_at or i.created_at) is not None
    ]
    latest_record_str = max(latest_dates).isoformat()[:10] if latest_dates else "N/A"
    release = db.query(DatasetRelease).order_by(DatasetRelease.published_at.desc()).first()
    cutoff_str = release.data_cutoff.isoformat()[:10] if release else latest_record_str

    denominator_used = None
    rate_per_capita = None
    uncertainty_notes = []
    caveats = [
        "Reported numbers reflect public complaints and formal administrative filings, not actual total events.",
        "Night-time comparisons are based strictly on records with documented incident occurrence times.",
    ]

    if is_suppressed:
        uncertainty_notes.append(
            f"Small-cell privacy threshold applied (N < {threshold}): exact sub-counts and per-capita rates are masked."
        )
    elif area.population_2011 and area.population_2011 > 0:
        denominator_used = f"Census of India 2011 ({area.population_2011:,} residents)"
        rate_per_capita = round((total_records / area.population_2011) * 100000, 2)
        caveats.append("Per-capita rates use 2011 baseline figures; changes in commercial footfall and residency apply.")
    else:
        uncertainty_notes.append("Authoritative population denominator unavailable for this specific zone; raw counts shown.")

    if not is_suppressed and unknown_time_pct is not None and unknown_time_pct > 20:
        uncertainty_notes.append(
            f"Significant temporal missingness: {unknown_time_pct}% of records lack exact occurrence time."
        )

    parent_name = area.parent.name if area.parent else area.name

    return AreaSummaryResponse(
        area_id=area.id,
        area_name=area.name,
        area_type=area.area_type,
        district_name=parent_name,
        total_records=display_total,
        night_records=display_night,
        day_records=display_day,
        unknown_time_records=display_unknown,
        night_time_share_pct=night_time_share_pct,
        unknown_time_pct=unknown_time_pct,
        is_suppressed=is_suppressed,
        available_court_outcomes_count=court_outcomes_count,
        sources_count=len(source_ids),
        freshness_latest_record=latest_record_str,
        data_cutoff_date=cutoff_str,
        denominator_used=denominator_used,
        rate_per_capita=rate_per_capita,
        uncertainty_notes=uncertainty_notes,
        caveats=caveats,
    )
