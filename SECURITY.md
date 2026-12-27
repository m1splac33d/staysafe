# Security, Privacy & Takedown Policy

## Scope

Bengal Safety Map is a civic transparency and decision-support platform designed around strict privacy minimization:
- Zero personally identifiable information (PII) in public schemas, API responses, or offline bundles.
- Strict coordinate suppression (`exact_suppressed`) for sexual offenses, offenses against minors / POCSO, and domestic violence.
- Small-cell $k$-anonymity suppression ($N < 5$) on aggregate wards and cells.
- Append-only case timelines with statutory presumption of innocence and no predictive scoring.
- Clear `synthetic_demo_v1` labeling until official public sources pass legal and privacy review.

---

## Reporting a Security Vulnerability or Privacy / PII Issue

Please **do not** open public GitHub issues with:
- Exploits against backend authentication (`X-Admin-Token`), rate limiting, or signing infrastructure;
- Any real-world personal names, phone numbers, Aadhaar/ID numbers, residential addresses, or survivor-identifying details;
- Unverified accusations or rumors.

Instead, report vulnerabilities and urgent privacy takedown requests via **GitHub Security Advisories** (`Security -> Advisories -> Report a private vulnerability` on the repository) or your deployment operator's published governance contact.

When reporting a vulnerability or privacy issue, include:
1. Affected file path, API endpoint, offline package ID, or release tag.
2. Reproduction steps or redaction pattern gap (using **only synthetic or anonymized examples**, never real PII).
3. Potential impact on $k$-anonymity, coordinate suppression, authentication, or APK/bundle signature integrity.

---

## Secret & Key Hygiene Policy

- Never commit `.env`, `.jks`, `.keystore`, `.p8`, `.p12`, `.pem` private keys, or API tokens to Git history.
- Production deployments must set `ADMIN_API_TOKEN`, `PACKAGE_SIGNING_PRIVATE_KEY_PEM`, `ANDROID_KEYSTORE_BASE64`, and release passwords strictly via environment variables or GitHub Actions Secrets.
- Verify Android APK artifacts against published `SHA256SUMS.txt` and certificate fingerprints using `scripts/verify_android_signing.py`.

---

## Operational Governance Channel Note

The application's `POST /api/v1/feedback` endpoint ("Report Correction") is an internal review queue strictly for broken links, source corrections, and privacy/takedown requests. Submissions are never published directly to the public map.
