"""Map Aggregates and Privacy-Safe Binning Endpoints."""
from datetime import datetime
from typing import Optional
from dateutil import parser as date_parser
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from bengal_safety_map.core.config import settings
from bengal_safety_map.core.database import get_db
from bengal_safety_map.models import AdministrativeArea, Incident
from bengal_safety_map.schemas import AggregateFeature, AggregateFeatureCollection, AggregateProperties
from bengal_safety_map.services.privacy.anonymizer import apply_small_cell_suppression

router = APIRouter(tags=["Map & Spatial Aggregates"])


def _parse_bbox(bbox: Optional[str]):
    if not bbox:
        return None
    parts = [p.strip() for p in bbox.split(",")]
    if len(parts) != 4:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="bbox must be min_lon,min_lat,max_lon,max_lat")
    try:
        min_lon, min_lat, max_lon, max_lat = (float(x) for x in parts)
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="bbox coordinates must be numeric") from err
    if min_lon >= max_lon or min_lat >= max_lat:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid bbox bounds")
    if (max_lon - min_lon) > settings.MAX_BBOX_SPAN_DEGREES or (max_lat - min_lat) > settings.MAX_BBOX_SPAN_DEGREES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Requested bounding box exceeds maximum allowed span")
    return min_lon, min_lat, max_lon, max_lat


@router.get("/map/aggregates", response_model=AggregateFeatureCollection, summary="Map Spatial Aggregates")
def get_map_aggregates(
    bbox: Optional[str] = Query(None, description="Optional min_lon,min_lat,max_lon,max_lat"),
    time_filter: Optional[str] = Query("all", pattern="^(all|night|day)$", description="Filter by temporal window"),
    category: Optional[str] = Query(None, description="Category code or comma-separated codes"),
    date_from: Optional[str] = Query(None, description="ISO 8601 start date"),
    date_to: Optional[str] = Query(None, description="ISO 8601 end date"),
    aggregation_level: Optional[str] = Query("ward", pattern="^(hex_500m|ward|district)$", description="Spatial aggregation level"),
    db: Session = Depends(get_db),
):
    """
    Returns privacy-safe spatial aggregates formatted as GeoJSON FeatureCollection.
    Enforces small-cell suppression (k-anonymity): any aggregate or sub-split with 0 < N < threshold displays '<5'.
    """
    parsed_bbox = _parse_bbox(bbox)
    area_type_target = "district" if aggregation_level == "district" else "ward"
    areas = db.query(AdministrativeArea).filter_by(area_type=area_type_target).all()

    categories = [c.strip() for c in category.split(",") if c.strip()] if category else []
    dt_from: Optional[datetime] = date_parser.parse(date_from) if date_from else None
    dt_to: Optional[datetime] = date_parser.parse(date_to) if date_to else None

    threshold = settings.MIN_AGGREGATE_COUNT
    features = []
    suppressed_count = 0

    for area in areas:
        if parsed_bbox:
            min_lon, min_lat, max_lon, max_lat = parsed_bbox
            if not (min_lon <= area.center_lon <= max_lon and min_lat <= area.center_lat <= max_lat):
                continue

        if area_type_target == "district":
            child_ids = [c.id for c in area.children] + [area.id]
            query = db.query(Incident).filter(
                Incident.administrative_area_id.in_(child_ids),
                Incident.is_withheld == False,
            )
        else:
            query = db.query(Incident).filter_by(administrative_area_id=area.id, is_withheld=False)

        if categories:
            query = query.filter(Incident.category_code.in_(categories))
        if dt_from:
            query = query.filter(Incident.occurred_at >= dt_from)
        if dt_to:
            query = query.filter(Incident.occurred_at <= dt_to)

        incidents = query.all()
        total_in_area = len(incidents)
        night_in_area = len([i for i in incidents if i.is_night is True])
        day_in_area = len([i for i in incidents if i.is_night is False])
        unknown_in_area = len([i for i in incidents if i.is_night is None])

        if time_filter == "night":
            effective_count = night_in_area
        elif time_filter == "day":
            effective_count = day_in_area
        else:
            effective_count = total_in_area

        display_total, is_supp = apply_small_cell_suppression(effective_count, threshold)
        if is_supp:
            suppressed_count += 1
            display_night = f"<{threshold}"
            display_day = f"<{threshold}"
            display_unknown = f"<{threshold}"
            dominant_cat = None
        else:
            display_night = f"<{threshold}" if (0 < night_in_area < threshold) else night_in_area
            display_day = f"<{threshold}" if (0 < day_in_area < threshold) else day_in_area
            display_unknown = f"<{threshold}" if (0 < unknown_in_area < threshold) else unknown_in_area
            dominant_cat = incidents[0].category_code if incidents else None

        feature = AggregateFeature(
            id=f"agg_{area.id}",
            geometry={
                "type": "Point",
                "coordinates": [area.center_lon, area.center_lat],
            },
            properties=AggregateProperties(
                cell_id=f"cell_{area.id}",
                area_id=area.id,
                area_name=area.name,
                total_count=display_total,
                night_count=display_night,
                day_count=display_day,
                unknown_time_count=display_unknown,
                is_suppressed=is_supp,
                dominant_category=dominant_cat,
            ),
        )
        features.append(feature)

    return AggregateFeatureCollection(
        features=features,
        metadata={
            "time_filter": time_filter,
            "category_filter": category or "all",
            "aggregation_level": aggregation_level,
            "small_cell_threshold": threshold,
            "total_cells": len(features),
            "suppressed_cells": suppressed_count,
            "disclaimer": "Aggregates represent reported incidents and do not predict individual danger.",
        },
    )
