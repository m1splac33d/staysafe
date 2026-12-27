#!/usr/bin/env python3
"""
Verify Android APK signatures, extract SHA-256 certificate fingerprints,
and enforce key continuity against EXPECTED_ANDROID_CERT_SHA256 when configured.
"""
import argparse
import hashlib
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


def normalize_fingerprint(fp: str) -> str:
    return re.sub(r"[^0-9A-Fa-f]", "", fp).upper()


def format_colon_hex(hex_str: str) -> str:
    clean = normalize_fingerprint(hex_str)
    return ":".join(clean[i : i + 2] for i in range(0, len(clean), 2))


def find_apksigner() -> str | None:
    on_path = shutil.which("apksigner")
    if on_path:
        return on_path
    android_home = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if android_home:
        build_tools = Path(android_home) / "build-tools"
        if build_tools.exists():
            versions = sorted(build_tools.iterdir(), reverse=True)
            for v in versions:
                for candidate in ("apksigner", "apksigner.bat"):
                    p = v / candidate
                    if p.exists():
                        return str(p)
    return None


def extract_cert_sha256(apk_path: Path) -> str:
    apksigner = find_apksigner()
    if apksigner:
        proc = subprocess.run(
            [apksigner, "verify", "--print-certs", str(apk_path)],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"apksigner verify failed for {apk_path}:\n{proc.stderr}\n{proc.stdout}")
        match = re.search(r"Signer #1 certificate SHA-256 digest:\s*([0-9a-fA-F:]+)", proc.stdout)
        if not match:
            raise RuntimeError(f"Could not locate SHA-256 digest in apksigner output:\n{proc.stdout}")
        return format_colon_hex(match.group(1))

    keytool = shutil.which("keytool")
    if keytool:
        proc = subprocess.run(
            [keytool, "-printcert", "-jarfile", str(apk_path)],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"keytool -printcert failed for {apk_path}:\n{proc.stderr}")
        match = re.search(r"SHA256:\s*([0-9a-fA-F:]+)", proc.stdout)
        if not match:
            raise RuntimeError(f"Could not locate SHA256 in keytool output:\n{proc.stdout}")
        return format_colon_hex(match.group(1))

    raise RuntimeError("Neither apksigner nor keytool was found to verify APK signing certificate.")


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify Android signing certificates and artifact hashes.")
    parser.add_argument("artifacts", nargs="+", help="APK or AAB artifact paths")
    parser.add_argument("--checksums-out", default="SHA256SUMS.txt", help="Output file for SHA-256 file checksums")
    args = parser.parse_args()

    expected_fp = os.environ.get("EXPECTED_ANDROID_CERT_SHA256", "").strip()
    expected_norm = normalize_fingerprint(expected_fp) if expected_fp else ""

    lines = []
    for raw in args.artifacts:
        p = Path(raw)
        if not p.exists():
            print(f"ERROR: Artifact not found: {p}", file=sys.stderr)
            return 1

        digest = file_sha256(p)
        lines.append(f"{digest}  {p.name}")
        print(f"Artifact: {p.name} | File SHA-256: {digest}")

        if p.suffix.lower() == ".apk":
            cert_fp = extract_cert_sha256(p)
            print(f"  Signer #1 Certificate SHA-256: {cert_fp}")
            if expected_norm and normalize_fingerprint(cert_fp) != expected_norm:
                print(
                    f"ERROR: Certificate mismatch for {p.name}! Expected {format_colon_hex(expected_norm)}, got {cert_fp}",
                    file=sys.stderr,
                )
                return 1

    with open(args.checksums_out, "w", encoding="utf-8") as out:
        out.write("\n".join(lines) + "\n")
    print(f"Wrote checksums to {args.checksums_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
