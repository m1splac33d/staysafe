# Android Developer Verification & 2027 Distribution Readiness Guide

**Target Package ID:** `org.civictech.bengalsafetymap`  
**Policy Reference:** [developer.android.com/developer-verification](https://developer.android.com/developer-verification) & [developer.android.com/developer-verification/guides](https://developer.android.com/developer-verification/guides)

---

## 1. Distinction Between Distribution Channels & Policies

| Channel / Mechanism | Verification & Registration Requirements | Fees | Geography & Timeline | Impact on Bengal Safety Map |
|---|---|---|---|---|
| **Progressive Web App (Primary Public Channel)** | HTTPS hosting, `manifest.json` with PNG icons (`192x192`, `512x512` `any` + `maskable`), and Service Worker offline fetch handler. | **$0** | Immediate, global, works on GMS-certified Android, AOSP/GMS-free Android, iOS, and Desktop. | **Primary public distribution path.** Immune to Android third-party APK verifier blocks and Play Store target-SDK gates. *(Note: wrapping a PWA in a native TWA APK requires Android verification + `.well-known/assetlinks.json`.)* |
| **Direct APK Sideloading (Secondary Native Channel)** | Developer identity verified in **Android Developer Console** (or existing Play Console), package `org.civictech.bengalsafetymap` registered with its release signing key **SHA-256 fingerprint**. | **$25 USD** one-time full distribution fee | **Sep 30, 2026:** Store pilot in Brazil, Indonesia, Singapore, Thailand.<br>**Jan 2027+:** Global expansion across all countries and installation sources (**India included in 2027 global rollout**; exact India cutover month TBD by Google). | Preserves GitHub Releases / civic website APK distribution on certified Android 8+ (API 26+) devices without forcing citizens into the manual **Advanced Flow**. |
| **Google Play Store (`.aab`)** | Google Play Console account (Organization with D-U-N-S + verified domain recommended for civic/NGO apps; Personal accounts require 12 opted-in testers for 14 continuous days). Must target **API 36 (Android 16)** as of Aug 31, 2026. | **$25 USD** one-time | Global | Auto-registers ~99% of Play apps for Android Developer Verification. Expo SDK 52 defaults to API 34/35 (`compileSdkVersion: 35`); upgrade to Expo SDK 54+ (or validate API 36 edge-to-edge) before Play `.aab` production submission. |
| **Limited-Distribution Accounts** | Google Account with 2-Step Verification; no government ID or D-U-N-S required. | **$0 (Free)** | Launched Aug 2026 | Hard limit of **50 explicitly authorized devices** via consent handshake. Suitable for internal QA/pilot testers only, **not** public distribution. |
| **ADB / Advanced Flow** | Local `adb install` or user opt-in one-time Advanced Flow risk acknowledgement in device settings. | **$0** | Permanent developer/power-user path | Unchanged for local development (`adb`); never rely on Advanced Flow for general civic users. |

---

## 2. Persistent Keystore & CI Secret Setup (Mandatory Before Publishing APKs)

**Never generate an ephemeral keystore per CI run.** Android Developer Verification permanently binds `org.civictech.bengalsafetymap` to your registered release signing certificate SHA-256 fingerprint, and Android rejects in-place APK upgrades signed with a different key.

### Step 1: Generate a Canonical Release Keystore Locally (Once)
```bash
keytool -genkeypair -v \
  -keystore bsm-release.jks \
  -alias bengalsafety \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```
Store `bsm-release.jks` in an offline encrypted vault / password manager. **Never commit `.jks` or `.keystore` files to Git.**

### Step 2: Extract Your SHA-256 Certificate Fingerprint
```bash
keytool -list -v -keystore bsm-release.jks -alias bengalsafety
# Or from a signed APK:
apksigner verify --print-certs bengal-safety-map-universal.apk
```
Record the `SHA256:` fingerprint (e.g. `AA:BB:CC:...`) and update:
1. GitHub Actions Secrets (`EXPECTED_ANDROID_CERT_SHA256`);
2. `apps/web/public/.well-known/assetlinks.json` (only if linking Android App Links / TWA).

### Step 3: Encode & Store GitHub Actions Secrets
```bash
# Linux/macOS:
base64 -w 0 bsm-release.jks > keystore.b64
# Windows PowerShell:
[Convert]::ToBase64String([IO.File]::ReadAllBytes("bsm-release.jks")) | Set-Content keystore.b64
```
Configure these GitHub Repository Secrets:
- `ANDROID_KEYSTORE_BASE64` — Base64 contents of `bsm-release.jks`
- `ANDROID_KEYSTORE_PASSWORD` — Keystore password
- `ANDROID_KEY_ALIAS` — `bengalsafety`
- `ANDROID_KEY_PASSWORD` — Key password
- `EXPECTED_ANDROID_CERT_SHA256` — Colon-separated SHA-256 certificate fingerprint (CI fails automatically if a build signs with any other key)

---

## 3. Android Developer Console Registration Workflow

1. Sign in to **Android Developer Console** (or existing **Google Play Console** if distributing on Play too).
2. Complete identity verification:
   - **Organization (recommended for civic bodies/NGOs):** Legal registration documents, **D-U-N-S number**, and domain verification via Google Search Console.
   - **Individual:** Government-issued photo ID and address verification.
3. Navigate to **Packages -> Register package name** and enter `org.civictech.bengalsafetymap`.
4. Select **Add key**, paste your **SHA-256 certificate fingerprint**, and complete the signed-APK ownership challenge if prompted.
5. Verify package status transitions from **In review** to **Registered**.
6. Consider generating and registering a **second offline backup signing key** inside the console for key rotation resilience (Android Developer Console allows multiple registered keys per package).
7. *(Optional CI Automation)* Use Google's **Android Developer Console API** / **Android Developer ID Status API** to verify package status programmatically during releases.

---

## 4. Android Verification Readiness Checklist

- [ ] Persistent release keystore generated offline and stored securely outside the repository.
- [ ] `ANDROID_KEYSTORE_BASE64`, passwords, alias, and `EXPECTED_ANDROID_CERT_SHA256` configured in GitHub Secrets.
- [ ] `android.package` (`org.civictech.bengalsafetymap`) preserved across all releases; `versionCode` incremented per release.
- [ ] `scripts/verify_android_signing.py` passes on every release APK (`apksigner verify --print-certs`) and produces `SHA256SUMS.txt`.
- [ ] Developer identity verified ($25 full distribution account) and `org.civictech.bengalsafetymap` + SHA-256 fingerprint status is `Registered` before 2027 India enforcement begins.
- [ ] Zero Google Play Services (`com.google.android.gms`) dependencies in `apps/mobile/package.json`.
- [ ] Web PWA (`apps/web`) deployed over HTTPS as the primary universal zero-install distribution channel.
