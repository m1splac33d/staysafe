# Mobile App Release & Distribution Guide

This document details how to develop, test, build, verify, and distribute the **Bengal Safety Map** Android application (`org.civictech.bengalsafetymap`) using Expo SDK 52, React Native 0.76.6, and GitHub Actions.

> **Primary Distribution Channel:** For universal device access without Play Store or sideloading friction, use the **Bengal Safety Map Progressive Web App (`apps/web`)** over HTTPS. The native Android APK remains fully supported as a secondary offline-first client with full SQLite persistence and zero Google Play Services dependencies.
>
> For 2027 **Android Developer Verification** compliance requirements, see [`docs/android-developer-verification.md`](android-developer-verification.md).

---

## Mobile Architecture & Stack

- **Framework:** Expo SDK 52 (React Native 0.76.6, New Architecture enabled, `minSdkVersion: 24`, `compileSdkVersion: 35`, `targetSdkVersion: 35`)
- **Package ID:** `org.civictech.bengalsafetymap`
- **Routing:** Expo Router v4 (`index` Explore Map, `night` Night Lens, `summary` Area Summary, `sources` Sources, `offline` Offline, `settings` Settings, and `case/[id]` modal)
- **State & Cache:** Zustand (`useAppStore`) + TanStack React Query v5
- **Local SQLite & Bundle Storage:** Real `expo-sqlite` tables (`incidents`, `area_summaries`, `cases`, `sources`, `offline_bundles`, `metadata`, `sync_meta`) with Hermes-compatible pure-JS SHA-256 bundle verification and automatic memory fallback for Jest/Web
- **Play Services:** Zero `com.google.android.gms` dependencies (compatible with de-Googled / AOSP devices)

---

## Dual Operating Modes

### 1. Built-in Offline Demo Mode (Default)
- Preloaded into local SQLite (`bengal_safety_map.db`) on first launch with 18 synthetic demonstration records (`synthetic_demo_v1`), 7 pilot ward summaries + district summaries, aggregate cells, and 4 append-only case timelines.
- Works completely offline with zero backend, server, or API keys.
- Persistent banner labels synthetic demo data honestly.

### 2. Connected Data Mode
- Activated when an operator configures an HTTPS API host in **Settings** and taps **Test & Sync**.
- Syncs verified remote data directly into SQLite (`localDatabase.updateWithRemoteData`) so offline fallbacks persist across app restarts.
- Regional packages downloaded in the **Offline** tab are verified via SHA-256 before persistence in SQLite.

---

## Running & Testing Locally

```bash
cd apps/mobile
npm install --legacy-peer-deps

# TypeScript static check
npm run typecheck

# Jest unit, SQLite, SHA-256, and privacy boundary tests
npm test

# Export Android JS bundle
npx expo export --platform android --output-dir dist-android

# Start Expo dev server / emulator
npx expo start
npx expo run:android
```

---

## Building Signed Android Release Artifacts (`.apk` & `.aab`)

### 1. Automated GitHub Actions (Recommended)

Workflow: `.github/workflows/android-release.yml`

- **Required Secrets for Signed Releases (`v*.*.*` tags or release dispatch):**
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`
  - `EXPECTED_ANDROID_CERT_SHA256`
- **How Builds Work:**
  - `assembleRelease` passes `-PenableAbiSplits=true` to generate `bengal-safety-map-arm64.apk` and `bengal-safety-map-universal.apk` (`bengal-safety-map.apk`).
  - `bundleRelease` omits ABI splits to compile `bengal-safety-map.aab` cleanly under AGP 8.x.
  - `scripts/verify_android_signing.py` verifies `apksigner verify --print-certs`, checks certificate fingerprint continuity against `EXPECTED_ANDROID_CERT_SHA256`, and writes `SHA256SUMS.txt`.
  - Ephemeral keystore generation is intentionally disabled so APK upgrades and 2027 Android Developer Verification key bindings never break.

*(Note: Google Play Store production `.aab` updates require targeting **API 36 / Android 16** as of August 31, 2026. Upgrade to Expo SDK 54+ before submitting `.aab` builds to Google Play; non-Play APK verification via Android Developer Console works with API 35.)*

### 2. Local Native Debug Build (Gradle)

```bash
npx --prefix apps/mobile expo prebuild --platform android --no-install
python3 scripts/configure_android_release.py
cd apps/mobile/android
./gradlew assembleDebug
```

---

## Release Verification Checklist

- [ ] Backend `pytest tests/test_api_and_pipeline.py -v` passes.
- [ ] Web PWA `npm --prefix apps/web run typecheck && npm --prefix apps/web run lint && npm --prefix apps/web test && npm --prefix apps/web run build` passes.
- [ ] Mobile `npm --prefix apps/mobile run typecheck && npm --prefix apps/mobile test` passes.
- [ ] `EmergencyBanner` displays toll-free `112` helpline on every screen.
- [ ] Synthetic demo banner remains visible in demo mode.
- [ ] Zero PII or sensitive exact coordinates present in responses or cached bundles.
- [ ] `version` and `versionCode` incremented in `apps/mobile/app.json` and `apps/mobile/package.json`.
- [ ] Signed APK SHA-256 certificate fingerprint verified via `scripts/verify_android_signing.py`.
