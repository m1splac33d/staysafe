# Bengal Safety Map

A production-oriented, privacy-preserving civic-tech platform and installable Progressive Web App (PWA) designed to provide transparent, source-backed public safety incident visualization, night-time pattern analysis, and institutional case-status tracking across **West Bengal, India**, with a configurable pilot area centered on the **Greater Kolkata Metropolitan Area**.

---

## Emergency Notice

> **IN IMMEDIATE DANGER:** This civic transparency tool is **not** an emergency dispatch service. If you are in immediate danger or witnessing a crime in progress, contact local official emergency services immediately via the **National Emergency Helpline: `112`** (toll-free, 24/7 across West Bengal).

---

## Primary Distribution: Installable Progressive Web App (PWA)

The **primary public access channel** for Bengal Safety Map is the installable **Next.js 15 PWA** (`apps/web`):
- **Universal Access:** Works on Android, iOS, and Desktop browsers with zero Play Store or Google Play Services dependencies, and remains immune to third-party Android APK verification blocks.
- **Standalone Offline-First Execution:** Includes a built-in `synthetic_demo_v1` offline bundle, split app-shell/data Service Worker (`sw.js`), IndexedDB + CacheStorage persistence, WebCrypto SHA-256 verification, and offline MapLibre GL JS Greater Kolkata GeoJSON layers with an Accessible Table View fallback.
- **Installability:** Ships with PNG `any` + `maskable` icons (`192x192`, `512x512`), `180x180` Apple touch icon, shortcuts, and an in-app install prompt where supported.

---

## Secondary Client: Compliant Native Android App (`org.civictech.bengalsafetymap`)

Normal Android users do **not** need Docker, Node.js, Python, or API keys. The native Android client preserves full SQLite persistence and offline demo mode out of the box:

1. **Download a verified APK from [GitHub Releases](https://github.com/m1splac33d/staysafe/releases):**
   - `bengal-safety-map-arm64.apk` — 64-bit ARM devices (most modern Android phones).
   - `bengal-safety-map.apk` — Universal APK (all supported Android architectures).
   - Verify artifact integrity against the published `SHA256SUMS.txt`.
2. **Allow installation if prompted:** When Android prompts for unknown-app permission from your browser or file manager, enable **Allow from this source** in Settings.
3. **2027 Android Developer Verification Readiness:** Persistent keystore signing (via GitHub Secrets), `apksigner` SHA-256 fingerprint verification, and Android Developer Console / Play Console registration workflows are documented in [`docs/android-developer-verification.md`](docs/android-developer-verification.md).

### Immediate Out-of-the-Box Experience:
- **No sign-in or account:** No login, registration, phone number, or permissions required.
- **Built-in Offline Demo Mode:** Preloaded with privacy-safe, clearly labelled synthetic demonstration data (`synthetic_demo_v1`) stored in local SQLite.
- **Full functionality with zero internet:** The **Explore Map**, **Night-Time Lens (20:00–05:00 IST)**, **Area Summaries**, **Case Timelines**, and **Sources & Methodology** work seamlessly with no network connection.
- **Never fails on unavailable backend:** The app operates locally and never presents blank or error-only screens.

---

## Product Mission & Core Boundaries

### Mission
- Make public safety data and historical incident reporting transparent and verifiable.
- Provide a rigorous **Night-Time Lens** (20:00 to 05:00 IST) based strictly on documented event occurrence times, exposing reporting latency and missingness.
- Preserve the critical institutional distinction between:
  - An initial allegation or media report;
  - A formal police First Information Report (FIR);
  - An investigative update or chargesheet;
  - A judicial court disposition (conviction or acquittal).
- Enforce **Privacy-by-Design**: strict coordinate suppression for high-risk categories (sexual offenses, POCSO, domestic violence) and $k$-anonymity small-cell suppression ($N < 5$).
- Support offline usage with verifiable, downloadable regional packages.

### Non-Goals & Absolute Boundaries
- **No Danger Predictions or Safety Scores:** The platform does not predict individual risk, label neighborhoods "safe" or "unsafe," or advise on travel routes.
- **No Accused/Victim Dossiers:** Zero personally identifiable information (PII) is stored or displayed. No individual names, phone numbers, or residential addresses exist in public schemas.
- **No Inferred Guilt:** An allegation, FIR, or charge is never presented as proof of guilt. Under Indian law, the accused is presumed innocent until proven guilty in a competent court.
- **No Fabricated Records:** The platform operates in a transparent **Synthetic Demo Mode** (`synthetic_demo_v1`) using fictional demonstration fixtures until prospective official sources are legally reviewed and authenticated.

---

## Pilot Area & Scalability

- **Configurable Pilot Region:** Greater Kolkata Metropolitan Area (Kolkata Municipal Corporation Wards, Bidhannagar / Salt Lake, Howrah, and New Town).
- **Expansion Architecture:** Hierarchical administrative geography model ready to scale across all 23 districts of West Bengal (Police Commissionerates, Districts, Police Stations / Thanas, Wards, and Gram Panchayats).

---

## Architecture & Technology Stack

- **Mobile App:** Expo SDK 52, React Native 0.76.6, Expo Router v4, Zustand, TanStack Query, Offline SQLite/Storage, Lucide Icons.
- **Web App & PWA:** Next.js 15, React 19, TypeScript, Tailwind CSS, Service Worker (`sw.js`), Web App Manifest (`manifest.json`), CacheStorage.
- **Mapping:** MapLibre GL JS & Spatial Cluster Canvas with accessible table/list alternatives for screen-reader and accessibility compliance.
- **Backend API:** FastAPI (Python 3.12+), Pydantic v2, SQLAlchemy 2.0, GeoAlchemy2 / PostGIS.
- **Database:** PostgreSQL 16 + PostGIS 3.4.
- **ETL Engine:** 14-stage idempotent pipeline with SHA-256 artifact hashing, PII redaction, spatial generalization (~500m cells), temporal normalization, conservative deduplication, and quarantine routing.

---

## Mobile App Screens & Capabilities

The mobile application (`apps/mobile`) includes 6 comprehensive tabs and modal routes:
1. **Explore Map (`/`):** Spatial cluster pins, ~500m grid display, accessible toggle between graphical canvas and table view, category and temporal filtering.
2. **Night Lens (`/night`):** Dedicated analytical lens for incidents occurring between 20:00 and 05:00 IST, calculating proportion of known occurrence times and exposing data missingness rates.
3. **Area Summary (`/summary`):** Zone selector (Kolkata Central, Heritage North, South, Port, Salt Lake Sector V, New Town, Howrah) displaying population normalization rates and official census caveats.
4. **Sources & Methodology (`/sources`):** Institutional data sources registry, verification tiers, and explicit policies prohibiting unvetted social media/rumor feeds.
5. **Offline Downloads (`/offline`):** Regional cryptographic bundle downloads, local SQLite/storage caching, and automatic stale package expiration warnings.
6. **Settings & Governance (`/settings`):** English / Bengali (বাংলা) interface toggles, configurable API host endpoints, and the Civic Ethics Charter.
7. **Legal Case Timeline (`/case/[id]`):** Append-only procedural history tracking (Reported -> FIR -> Investigation -> Chargesheet -> Trial -> Acquittal/Conviction) with statutory presumption of innocence disclaimers.

---

## Quickstart & Local Bootstrap

### Prerequisites
- Docker & Docker Compose **OR** Python 3.12+ and Node.js 20+

### Option A: One-Command Local Bootstrap (Recommended)

```bash
# 1. Clone repository
git clone <repo-url> && cd staysafe

# 2. Run bootstrap script (sets up DB, API, Web, and Mobile)
./scripts/bootstrap.sh
```

### Option B: Docker Compose

```bash
# 1. Copy environment template
cp .env.example .env

# 2. Start all services (PostGIS, Redis, API, Frontend)
docker compose -f infra/docker-compose.yml up -d

# 3. Initialize schema & seed synthetic demo data
docker compose -f infra/docker-compose.yml exec api python -m bengal_safety_map.cli db init
docker compose -f infra/docker-compose.yml exec api python -m bengal_safety_map.cli seed demo
docker compose -f infra/docker-compose.yml exec api python -m bengal_safety_map.cli package build
```

Once running:
- **Web App (PWA):** [http://localhost:3000](http://localhost:3000)
- **API Documentation (Swagger UI):** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Health Check:** [http://localhost:8000/health](http://localhost:8000/health)

### Running the Mobile App (Expo)

```bash
# Start Expo development server
cd apps/mobile
npx expo start

# Run on connected Android device or emulator:
npx expo run:android

# Run web preview:
npx expo start --web
```

---

## Android APK & AAB Release Builds

To generate installable Android APKs and Google Play AABs:

- **Automated GitHub Actions:** Trigger the workflow at `.github/workflows/android-release.yml` on demand or by tagging a release (`v1.0.0`). Download the generated APK directly from the GitHub Actions Artifacts or Releases tab.
- **Local Helper Script:**
  ```bash
  # Run typecheck and jest test suite:
  ./scripts/build-mobile.sh test

  # Export Android bundle:
  ./scripts/build-mobile.sh export

  # Prebuild and compile debug APK (requires Android SDK & Java 17):
  ./scripts/build-mobile.sh apk
  ```
- Detailed release and sideloading instructions are documented in [`docs/mobile-release.md`](docs/mobile-release.md).

---

## CLI Administrative Commands

The backend provides a management CLI:

```bash
source .venv/bin/activate
export PYTHONPATH=apps/api/src

# Initialize database schema tables
python -m bengal_safety_map.cli db init

# Seed synthetic demonstration dataset
python -m bengal_safety_map.cli seed demo

# Generate signed offline package for an area
python -m bengal_safety_map.cli package build --area kolkata_metro

# Inspect quarantined records
python -m bengal_safety_map.cli quarantine list
```

---

## Testing & Verification

Run the comprehensive automated test suite covering privacy safeguards, spatial suppression, append-only history, API data leakage prevention, and deduplication:

```bash
source .venv/bin/activate
PYTHONPATH=apps/api/src pytest tests/test_api_and_pipeline.py -v
```

Run the frontend production build, static server-free PWA build, and checks:

```bash
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web test
npm --prefix apps/web run build

# Server-free $0 static export for GitHub Pages / Cloudflare Pages (writes apps/web/out):
npm --prefix apps/web run build:static
# Refresh static offline JSON snapshot directly from Python ETL:
PYTHONPATH=apps/api/src python scripts/export_static_web_bundle.py
```

Automated GitHub Pages deployment is configured in [`.github/workflows/deploy-pwa-static.yml`](.github/workflows/deploy-pwa-static.yml).

---

## Documentation Index

Complete design, governance, and operational documents are available in `docs/` and repository root governance files:

- [`LICENSE`](LICENSE) — MIT software license & data separation notice.
- [`SECURITY.md`](SECURITY.md) — Privacy/PII takedown reporting & signing key hygiene.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Contribution guidelines & non-negotiable safety rules.
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) — Civic safety & contributor conduct standards.
- Public Web PWA policy routes: `/privacy/`, `/terms/`, and `/license/`.

1. [`docs/assumptions.md`](docs/assumptions.md) — Documented boundaries, pilot assumptions, and ethical non-goals.
2. [`docs/architecture.md`](docs/architecture.md) — High-level architecture, component diagrams, and data flows.
3. [`docs/data-governance.md`](docs/data-governance.md) — Lineage rules, source classification, and takedown procedures.
4. [`docs/privacy-and-redaction.md`](docs/privacy-and-redaction.md) — Spatial suppression, $k$-anonymity, and geometry separation.
5. [`docs/methodology.md`](docs/methodology.md) — Descriptive statistics, night-time calculation rules, and denominators.
6. [`docs/source-onboarding.md`](docs/source-onboarding.md) — Protocol for vetting and adding prospective official feeds.
7. [`docs/source-review-checklist.md`](docs/source-review-checklist.md) — Legal, privacy, and technical quality audit form.
8. [`docs/operations.md`](docs/operations.md) — Maintenance guide, idempotency, backup, and restore.
9. [`docs/threat-model.md`](docs/threat-model.md) — Re-identification, poisoning, and data leakage mitigations.
10. [`docs/api.md`](docs/api.md) — REST API endpoint specifications.
11. [`docs/pilot-configuration.md`](docs/pilot-configuration.md) — Pilot parameters and instructions for West Bengal expansion.
12. [`docs/mobile-release.md`](docs/mobile-release.md) — Mobile build, SQLite persistence, and release guide.
13. [`docs/android-developer-verification.md`](docs/android-developer-verification.md) — 2027 Android Developer Verification readiness & keystore management.
