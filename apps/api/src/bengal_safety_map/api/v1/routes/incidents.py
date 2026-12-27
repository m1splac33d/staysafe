"""Public Incidents Endpoints with Strict Privacy Controls."""
from typing import Optional
from dateutil import parser as date_parser
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from bengal_safety_map.core.database import get_db
from bengal_safety_map.models import Incident
from bengal_safety_map.schemas import PublicIncidentListResponse, PublicIncidentResponse
from bengal_safety_map.services.privacy.anonymizer import CRITICAL_CATEGORY_CODES

router = APIRouter(tags=["Incidents"])


def _serialize_incident(inc: Incident) -> PublicIncidentResponse:
    loc = inc.location
    area = inc.area
    parent_district = area.parent.name if area and area.parent else (area.name if area else "West Bengal")
    is_critical = inc.sensitivity_tier == "critical" or inc.category_code in CRITICAL_CATEGORY_CODES

    return PublicIncidentResponse(
        public_id=inc.public_id,
        category_code=inc.category_code,
        category_name=inc.category.name if inc.category else inc.category_code,
        sensitivity_tier="critical" if is_critical else inc.sensitivity_tier,
        occurred_at=inc.occurred_at,
        occurred_time_precision=inc.occurred_time_precision,
        is_night=inc.is_night,
        reported_at=inc.reported_at,
        published_at=inc.published_at,
        # Strictly suppress display coordinates for critical categories at serialization boundary as defense-in-depth
        latitude=None if is_critical else (loc.display_latitude if loc else None),
        longitude=None if is_critical else (loc.display_longitude if loc else None),
        spatial_precision="exact_suppressed" if is_critical else (loc.display_precision if loc else "exact_suppressed"),
        administrative_area_name=parent_district if is_critical else (area.name if area else "West Bengal"),
        district_name=parent_district,
        source_name=inc.source.name if inc.source else "Public Record",
        source_url=inc.source.canonical_url if inc.source else "",
        source_verification=inc.source.verification_status if inc.source else "unverified",
        has_case_timeline=inc.case_id is not None,
        case_public_id=inc.case.public_id if inc.case else None,
        is_synthetic=inc.is_synthetic,
    )


@router.get("/incidents", response_model=PublicIncidentListResponse, summary="List Public Incidents")
def list_incidents(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    category: Optional[str] = Query(None, description="Category code or comma-separated codes"),
    time_filter: Optional[str] = Query("all", pattern="^(all|night|day)$"),
    area_id: Optional[str] = Query(None, description="Administrative area filter"),
    date_from: Optional[str] = Query(None, description="ISO 8601 start date"),
    date_to: Optional[str] = Query(None, description="ISO 8601 end date"),
    db: Session = Depends(get_db),
):
    """
    Returns sanitized public incident records.
    Canonical coordinates and raw addresses are strictly excluded.
    Sensitive categories return null coordinates under strict spatial suppression.
    """
    query = db.query(Incident).filter(Incident.is_withheld == False)

    if category:
        categories = [c.strip() for c in category.split(",") if c.strip()]
        if len(categories) == 1:
            query = query.filter(Incident.category_code == categories[0])
        elif categories:
            query = query.filter(Incident.category_code.in_(categories))

    if time_filter == "night":
        query = query.filter(Incident.is_night == True)
    elif time_filter == "day":
        query = query.filter(Incident.is_night == False)

    if area_id:
        query = query.filter(Incident.administrative_area_id == area_id)

    if date_from:
        query = query.filter(Incident.occurred_at >= date_parser.parse(date_from))
    if date_to:
        query = query.filter(Incident.occurred_at <= date_parser.parse(date_to))

    total = query.count()
    items = (
        query.order_by(Incident.occurred_at.desc().nullslast())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return PublicIncidentListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=[_serialize_incident(inc) for inc in items],
        disclaimer=(
            "Incident records reflect documented public reports and administrative filings. "
            "Locations of sensitive categories are generalized or suppressed. An allegation is not evidence of guilt."
        ),
    )


@router.get("/incidents/{public_id}", response_model=PublicIncidentResponse, summary="Get Single Incident Detail")
def get_incident(public_id: str, db: Session = Depends(get_db)):
    """Returns single public incident detail with privacy-preserving fields."""
    inc = db.query(Incident).filter_by(public_id=public_id, is_withheld=False).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found or withheld")
    return _serialize_incident(inc)
