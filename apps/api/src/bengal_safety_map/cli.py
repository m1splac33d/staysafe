"""Command-Line Interface for Bengal Safety Map Administration."""
import argparse
import json
from bengal_safety_map.core.database import Base, SessionLocal, engine
from bengal_safety_map.models import AdministrativeArea, RawRecord, SourceRun
from bengal_safety_map.services.etl.pipeline import ETLPipeline
from bengal_safety_map.services.packaging.offline_packager import OfflinePackager


def cmd_db_init(args):
    """Initializes database schema tables."""
    print("Creating database schema tables...")
    Base.metadata.create_all(bind=engine)
    print("Database tables initialized successfully.")


def cmd_seed_demo(args):
    """Ingests synthetic demonstration dataset."""
    print("Executing synthetic demo ingestion pipeline...")
    db = SessionLocal()
    try:
        pipeline = ETLPipeline(db)
        result = pipeline.run_synthetic_demo_pipeline(fixture_path=args.fixture, force=args.force)
        print("Demo seed completed successfully:")
        print(f"  - Status: {result['status']}")
        print(f"  - Source Run ID: {result['run_id']}")
        print(f"  - Records Read: {result['records_read']}")
        print(f"  - Records Written: {result['records_written']}")
        print(f"  - Records Quarantined: {result['records_quarantined']}")
        print(f"  - Release ID: {result['release_id']}")
    finally:
        db.close()


def cmd_package_build(args):
    """Generates an offline downloadable bundle."""
    print(f"Generating offline package for area '{args.area}'...")
    db = SessionLocal()
    try:
        packager = OfflinePackager(db)
        pkg = packager.generate_pilot_package(area_code=args.area)
        print("Package generated successfully:")
        print(f"  - Package ID: {pkg.id}")
        print(f"  - Record Count: {pkg.record_count}")
        print(f"  - File Size: {pkg.file_size_bytes} bytes")
        print(f"  - SHA-256 Checksum: {pkg.sha256_checksum}")
        print(f"  - Expires: {pkg.expires_at}")
    finally:
        db.close()


def cmd_quarantine_list(args):
    """Lists quarantined records and rejection reasons."""
    db = SessionLocal()
    try:
        records = db.query(RawRecord).filter_by(parse_status="quarantined").all()
        print(f"Found {len(records)} quarantined records:")
        for r in records:
            print(f"  [{r.id}] Source: {r.source_id} | Reason: {r.quarantine_reason}")
    finally:
        db.close()


def cmd_pipeline_status(args):
    """Prints recent ingestion runs and statuses."""
    db = SessionLocal()
    try:
        runs = db.query(SourceRun).order_by(SourceRun.started_at.desc()).limit(10).all()
        print(f"Recent pipeline runs ({len(runs)}):")
        for run in runs:
            print(
                f"  [{run.id}] source={run.source_id} status={run.status} "
                f"read={run.records_read} written={run.records_written} quarantined={run.records_quarantined}"
            )
    finally:
        db.close()


def cmd_areas_import_geojson(args):
    """Imports administrative boundary polygons from a GeoJSON FeatureCollection."""
    with open(args.file, "r", encoding="utf-8") as handle:
        geojson = json.load(handle)
    features = geojson.get("features", [])
    db = SessionLocal()
    imported = 0
    try:
        for feat in features:
            props = feat.get("properties", {})
            geom = feat.get("geometry")
            area_id = props.get("id") or props.get("area_id")
            name = props.get("name")
            if not area_id or not name or not geom:
                continue
            area = db.query(AdministrativeArea).filter_by(id=area_id).first()
            if area:
                area.boundary_geojson = geom
                if props.get("population_2011") is not None:
                    area.population_2011 = props["population_2011"]
            else:
                area = AdministrativeArea(
                    id=area_id,
                    name=name,
                    parent_id=args.parent_id or props.get("parent_id"),
                    area_type=props.get("area_type", args.area_type),
                    center_lat=float(props.get("center_lat", 22.5726)),
                    center_lon=float(props.get("center_lon", 88.3639)),
                    boundary_geojson=geom,
                    population_2011=props.get("population_2011"),
                )
                db.add(area)
            imported += 1
        db.commit()
        print(f"Imported/updated {imported} administrative area boundaries.")
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Bengal Safety Map Management CLI")
    subparsers = parser.add_subparsers(dest="subcommand", required=True)

    p_db = subparsers.add_parser("db", help="Database management")
    p_db_subs = p_db.add_subparsers(dest="action", required=True)
    p_db_subs.add_parser("init", help="Initialize tables")

    p_seed = subparsers.add_parser("seed", help="Seed data")
    p_seed_subs = p_seed.add_subparsers(dest="action", required=True)
    p_seed_demo = p_seed_subs.add_parser("demo", help="Ingest synthetic pilot demo dataset")
    p_seed_demo.add_argument("--fixture", default="data/fixtures/demo_pilot_data.json", help="Path to demo fixture")
    p_seed_demo.add_argument("--force", action="store_true", help="Re-ingest even if hash matches")

    p_pkg = subparsers.add_parser("package", help="Offline package management")
    p_pkg_subs = p_pkg.add_subparsers(dest="action", required=True)
    p_pkg_build = p_pkg_subs.add_parser("build", help="Build offline package")
    p_pkg_build.add_argument("--area", default="kolkata_metro", help="Area code")

    p_quar = subparsers.add_parser("quarantine", help="Quarantine inspection")
    p_quar_subs = p_quar.add_subparsers(dest="action", required=True)
    p_quar_subs.add_parser("list", help="List quarantined records")

    p_pipe = subparsers.add_parser("pipeline", help="Pipeline inspection")
    p_pipe_subs = p_pipe.add_subparsers(dest="action", required=True)
    p_pipe_subs.add_parser("status", help="Show recent source runs")

    p_areas = subparsers.add_parser("areas", help="Administrative boundaries management")
    p_areas_subs = p_areas.add_subparsers(dest="action", required=True)
    p_areas_import = p_areas_subs.add_parser("import-geojson", help="Import GeoJSON administrative polygons")
    p_areas_import.add_argument("--file", required=True, help="Path to GeoJSON FeatureCollection")
    p_areas_import.add_argument("--parent-id", default=None, help="Parent administrative area ID")
    p_areas_import.add_argument("--area-type", default="ward", help="Default area_type if absent")

    args = parser.parse_args()

    if args.subcommand == "db" and args.action == "init":
        cmd_db_init(args)
    elif args.subcommand == "seed" and args.action == "demo":
        cmd_seed_demo(args)
    elif args.subcommand == "package" and args.action == "build":
        cmd_package_build(args)
    elif args.subcommand == "quarantine" and args.action == "list":
        cmd_quarantine_list(args)
    elif args.subcommand == "pipeline" and args.action == "status":
        cmd_pipeline_status(args)
    elif args.subcommand == "areas" and args.action == "import-geojson":
        cmd_areas_import_geojson(args)


if __name__ == "__main__":
    main()
