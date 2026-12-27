"""Gated Open Government Data (data.gov.in) NCRB Aggregate Adapter (Disabled by Default)."""
from typing import Any, Dict, List
import requests
from bengal_safety_map.core.config import settings
from bengal_safety_map.services.etl.adapters.base import BaseSourceAdapter


class DataGovInNCRBAdapter(BaseSourceAdapter):
    """
    Adapter for Open Government Data Platform India (data.gov.in) NCRB statistical resources.
    Intentionally disabled until ENABLE_DATA_GOV_IN_ADAPTER=true, DATA_GOV_IN_API_KEY is supplied,
    and legal/schema validation passes docs/source-review-checklist.md.
    """

    BASE_URL = "https://api.data.gov.in/resource"

    def __init__(self, resource_id: str = "", timeout_seconds: int = 10):
        self.resource_id = resource_id.strip()
        self.timeout_seconds = timeout_seconds

    def get_source_id(self) -> str:
        return "ogd_india_ncrb_aggregates"

    def is_enabled(self) -> bool:
        return bool(
            settings.ENABLE_DATA_GOV_IN_ADAPTER
            and settings.DATA_GOV_IN_API_KEY.strip()
            and self.resource_id
        )

    def fetch_raw_payload(self) -> Dict[str, Any]:
        if not self.is_enabled():
            raise RuntimeError(
                "DataGovInNCRBAdapter is disabled. Set ENABLE_DATA_GOV_IN_ADAPTER=true, "
                "provide DATA_GOV_IN_API_KEY, and configure a vetted OGD resource_id."
            )
        url = f"{self.BASE_URL}/{self.resource_id}"
        params = {
            "api-key": settings.DATA_GOV_IN_API_KEY.strip(),
            "format": "json",
            "limit": 100,
        }
        response = requests.get(url, params=params, timeout=self.timeout_seconds)
        response.raise_for_status()
        return response.json()

    def parse_records(self, raw_payload: Dict[str, Any]) -> List[Dict[str, Any]]:
        records = raw_payload.get("records", [])
        if not isinstance(records, list):
            return []
        normalized: List[Dict[str, Any]] = []
        for row in records:
            if not isinstance(row, dict):
                continue
            normalized.append(
                {
                    "state_ut": row.get("state_ut") or row.get("states_uts") or "West Bengal",
                    "district": row.get("district") or row.get("city"),
                    "year": row.get("year"),
                    "raw_metrics": row,
                    "license": "Government Open Data Licence - India (GODL)",
                }
            )
        return normalized
