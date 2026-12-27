"""Privacy safeguards, spatial generalization, and small-cell suppression."""
import json
import re
from pathlib import Path
from typing import Any, Dict, Optional, Set, Tuple

# Regular expressions for identifying and redacting direct PII
PHONE_REGEX = re.compile(r"(\+91[\-\s]?)?[6-9]\d{9}")
LANDLINE_REGEX = re.compile(r"\b0\d{2,4}[-\s]?\d{6,8}\b")
EMAIL_REGEX = re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+")
AADHAAR_REGEX = re.compile(r"\b[2-9]\d{3}[-\s]?\d{4}[-\s]?\d{4}\b")
PAN_REGEX = re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]{1}\b")

CRITICAL_CATEGORY_CODES: Set[str] = {
    "sexual_offenses_harassment",
    "domestic_violence_family",
    "offenses_against_minors",
}

WARD_CENTROID_CATEGORIES: Set[str] = {
    "financial_fraud_cyber",
}


def load_taxonomy_policies() -> Dict[str, Dict[str, str]]:
    """Loads authoritative sensitivity tiers and spatial policies from packages/shared/taxonomy.json."""
    candidates = [
        Path(__file__).resolve().parents[6] / "packages" / "shared" / "taxonomy.json",
        Path("packages/shared/taxonomy.json"),
    ]
    for path in candidates:
        if path.exists():
            with open(path, "r", encoding="utf-8") as handle:
                data = json.load(handle)
                return {
                    cat["code"]: {
                        "sensitivity_tier": cat["sensitivity_tier"],
                        "spatial_policy": cat["spatial_policy"],
                    }
                    for cat in data.get("categories", [])
                }
    return {}


def sanitize_narrative(text: Optional[str]) -> Optional[str]:
    """Redact direct personal identifiers (phone numbers, emails, national IDs)."""
    if not text:
        return text

    sanitized = PHONE_REGEX.sub("[PHONE REDACTED]", text)
    sanitized = LANDLINE_REGEX.sub("[PHONE REDACTED]", sanitized)
    sanitized = EMAIL_REGEX.sub("[EMAIL REDACTED]", sanitized)
    sanitized = AADHAAR_REGEX.sub("[ID REDACTED]", sanitized)
    sanitized = PAN_REGEX.sub("[ID REDACTED]", sanitized)
    return sanitized


def contains_pii(text: Optional[str]) -> bool:
    """Detects whether raw text contains identifiable personal contact or ID tokens."""
    if not text:
        return False
    return bool(
        PHONE_REGEX.search(text)
        or LANDLINE_REGEX.search(text)
        or EMAIL_REGEX.search(text)
        or AADHAAR_REGEX.search(text)
        or PAN_REGEX.search(text)
    )


def compute_display_geometry(
    category_code: str,
    sensitivity_tier: str,
    canonical_lat: Optional[float],
    canonical_lon: Optional[float],
    area_center_lat: float,
    area_center_lon: float,
    spatial_policy: Optional[str] = None,
) -> Tuple[Optional[float], Optional[float], str]:
    """
    Computes public-safe display coordinates based on category and sensitivity tier.
    - Critical sensitivity or critical category codes (sexual offenses, POCSO, domestic violence):
      Coordinates are strictly suppressed (None, None, 'exact_suppressed').
    - Ward-centroid policy (e.g. cyber/financial fraud) or missing coordinates:
      Generalized to rounded ward/district centroid.
    - Standard/High sensitivity:
      Generalized to ~500m grid cell center (3 decimal places).
    """
    if sensitivity_tier == "critical" or category_code in CRITICAL_CATEGORY_CODES or spatial_policy == "strict_suppression":
        return None, None, "exact_suppressed"

    if (
        spatial_policy == "ward_centroid"
        or category_code in WARD_CENTROID_CATEGORIES
        or canonical_lat is None
        or canonical_lon is None
    ):
        return round(area_center_lat, 4), round(area_center_lon, 4), "ward_centroid"

    display_lat = round(canonical_lat, 3)
    display_lon = round(canonical_lon, 3)
    return display_lat, display_lon, "hex_500m"


def apply_small_cell_suppression(count: int, threshold: int = 5) -> Tuple[Any, bool]:
    """
    Enforces k-anonymity for spatial cells and aggregate groupings.
    If count < threshold, returns ('<5', True), else returns (count, False).
    """
    if count < threshold:
        return f"<{threshold}", True
    return count, False
