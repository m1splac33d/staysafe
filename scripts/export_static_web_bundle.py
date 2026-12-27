#!/usr/bin/env python3
"""
Generate a self-contained, SHA-256 verified static offline JSON envelope for the Web PWA
using an isolated SQLite database and the backend ETL pipeline + OfflinePackager.
"""
import argparse
import copy
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
API_SRC = REPO_ROOT / "apps" / "api" / "src"
if str(API_SRC) not in sys.path:
    sys.path.insert(0, str(API_SRC))

DEFAULT_OUT = REPO_ROOT / "apps" / "web" / "public" / "data" / "kolkata_metro_demo.json"


def build_static_envelope(output_path: Path) -> dict:
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = Path(tmpdir) / "static_export.db"
        os.environ["DATABASE_URL"] = f"sqlite:///{db_file.as_posix()}"

        from bengal_safety_map.api.v1.routes.metadata import get_metadata
        from bengal_safety_map.core.database import Base, SessionLocal, engine
        from bengal_safety_map.services.etl.pipeline import ETLPipeline
        from bengal_safety_map.services.packaging.offline_packager import (
            OfflinePackager,
            _sign_es256_payload,
        )

        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            ETLPipeline(db).run_synthetic_demo_pipeline(force=True)
            pkg = OfflinePackager(db).generate_pilot_package(area_code="kolkata_metro")
            bundle = copy.deepcopy(pkg.package_payload_json)
        finally:
            db.close()
            engine.dispose()

        meta_model = get_metadata().model_dump()
        meta_model["data_cutoff"] = bundle["data_cutoff"]
        meta_model["active_release_version"] = bundle["release_version"]
        bundle["metadata"] = meta_model

        # Privacy & k-anonymity assertions before writing public static artifact
        incidents = [f["properties"] for f in bundle["incidents"]["features"]]
        for inc in incidents:
            if inc["sensitivity_tier"] == "critical" or inc["category_code"] in {
                "sexual_offenses_harassment",
                "domestic_violence_family",
                "offenses_against_minors",
            }:
                assert inc["latitude"] is None and inc["longitude"] is None, (
                    f"Critical incident {inc['public_id']} must not have coordinates"
                )
                assert inc["spatial_precision"] == "exact_suppressed"

        assert bundle["is_synthetic"] is True
        assert bundle["area_summaries"]["ward_kmc_central"]["is_suppressed"] is True
        assert bundle["area_summaries"]["ward_kmc_central"]["total_records"] == "<5"
        assert bundle["area_summaries"]["dist_kolkata"]["is_suppressed"] is False

        # Compute canonical compact UTF-8 JSON checksum matching browser JSON.stringify(sortKeysDeep(...))
        compact_bytes = json.dumps(
            bundle, sort_keys=True, separators=(",", ":"), ensure_ascii=False
        ).encode("utf-8")
        sha256_checksum = hashlib.sha256(compact_bytes).hexdigest()
        sig = _sign_es256_payload(compact_bytes)

        package_meta = {
            "package_id": pkg.id,
            "area_code": pkg.area_code,
            "area_name": pkg.area_name,
            "release_version": pkg.release_version,
            "data_cutoff": bundle["data_cutoff"],
            "record_count": len(incidents),
            "file_size_bytes": len(compact_bytes),
            "sha256_checksum": sha256_checksum,
            "created_at": bundle["created_at"],
            "expires_at": bundle["expires_at"],
            "is_stale": False,
            "is_synthetic": True,
            "download_url": "/data/kolkata_metro_demo.json",
        }
        if sig:
            package_meta["signature_es256"] = sig

        envelope = {
            "package_meta": package_meta,
            "bundle": bundle,
        }

        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(json.dumps(envelope, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        return envelope


def main() -> int:
    parser = argparse.ArgumentParser(description="Export verified static offline JSON bundle for Web PWA.")
    parser.add_argument("--output", default=str(DEFAULT_OUT), help="Destination JSON file path")
    args = parser.parse_args()

    out = Path(args.output)
    envelope = build_static_envelope(out)
    meta = envelope["package_meta"]
    print(
        f"Exported static PWA bundle {meta['package_id']} "
        f"({meta['record_count']} records, sha256={meta['sha256_checksum']}) -> {out}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
