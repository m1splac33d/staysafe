# Contributing to Bengal Safety Map

Thank you for helping improve transparency and civic safety infrastructure across West Bengal.

---

## Non-Negotiable Civic Safety & Privacy Rules

All contributions (code, fixtures, documentation, or UI changes) must preserve these core boundaries:
1. **Zero PII in Public Schemas:** Never expose individual names, phone numbers, addresses, or raw witness text in public API responses, Web views, or mobile SQLite exports.
2. **Coordinate Suppression:** Never relax coordinate suppression (`latitude = null`, `longitude = null`, `spatial_precision = "exact_suppressed"`) for `sexual_offenses_harassment`, `domestic_violence_family`, or `offenses_against_minors`.
3. **K-Anonymity Threshold:** Never lower `MIN_AGGREGATE_COUNT = 5` or bypass `<5` sub-count masking.
4. **No Predictive Danger Scores:** Do not add neighborhood "safety scores," heat-risk grades, or predictive models.
5. **No Guilt Inference:** Maintain append-only legal case timelines that distinguish allegations, FIRs, chargesheets, acquittals, and convictions.
6. **Synthetic Data Separation:** Keep `synthetic_demo_v1` clearly labeled and never inject unverified social media rumors or unreviewed real-world incident records.
7. **Key & Secret Hygiene:** Never commit private signing keys, `.keystore`/`.jks` files, `.env` secrets, or API keys.

---

## Style Conventions

- Keep UI copy, documentation, and source files free of emojis; use `lucide-react` / `lucide-react-native` icons in UI components where visual indicators are needed.
- Maintain WCAG 2.2 AA contrast (`>= 4.5:1` text) and keep the Accessible Table View fully functional alongside maps.
- Follow existing architecture and write deterministic unit tests for every privacy, offline, or UI change.

---

## Required Verification Before Opening a Pull Request

```bash
# Backend tests
PYTHONPATH=apps/api/src pytest tests/test_api_and_pipeline.py -v

# Web PWA checks & static export verification
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web test
npm --prefix apps/web run build:static

# Mobile checks
npm --prefix apps/mobile run typecheck
npm --prefix apps/mobile test
```

See [`docs/source-onboarding.md`](docs/source-onboarding.md) and [`docs/source-review-checklist.md`](docs/source-review-checklist.md) before proposing any prospective official data source adapter.
