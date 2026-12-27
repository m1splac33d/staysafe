#!/usr/bin/env python3
"""Idempotent Android Gradle configuration for persistent release signing and APK/AAB builds."""
import os
import re
from pathlib import Path


def _resolve_android_dir() -> Path:
    override = os.environ.get("ANDROID_PROJECT_DIR", "").strip()
    if override:
        return Path(override)
    return Path(__file__).resolve().parents[1] / "apps" / "mobile" / "android"


def configure_app_gradle():
    app_gradle = _resolve_android_dir() / "app" / "build.gradle"
    if not app_gradle.exists():
        print(f"Warning: {app_gradle} not found")
        return

    content = app_gradle.read_text(encoding="utf-8")

    # 1. Persistent release signing config backed strictly by environment variables (zero committed secrets)
    signing_block = """
        release {
            if (System.getenv("BSM_UPLOAD_STORE_FILE")) {
                storeFile file(System.getenv("BSM_UPLOAD_STORE_FILE"))
                storePassword System.getenv("BSM_UPLOAD_STORE_PASSWORD")
                keyAlias System.getenv("BSM_UPLOAD_KEY_ALIAS")
                keyPassword System.getenv("BSM_UPLOAD_KEY_PASSWORD")
            }
        }
"""
    if "signingConfigs {" in content and "BSM_UPLOAD_STORE_FILE" not in content:
        content = content.replace("signingConfigs {", "signingConfigs {\n" + signing_block, 1)

    # Point only the release buildType to release signingConfig when keystore env is provided, leaving debug intact
    release_section_pattern = re.compile(r"(release\s*\{[^}]*?)signingConfig\s+signingConfigs\.debug", re.DOTALL)
    replacement = (
        r"\1signingConfig System.getenv('BSM_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug"
    )
    if "BSM_UPLOAD_STORE_FILE" in content:
        content = release_section_pattern.sub(replacement, content, count=1)

    # 2. Conditional ABI splits: enabled ONLY for APK builds (-PenableAbiSplits=true), never AAB bundleRelease
    splits_block = """
    if (project.hasProperty('enableAbiSplits')) {
        splits {
            abi {
                enable true
                reset()
                include 'arm64-v8a'
                universalApk true
            }
        }
    }
"""
    if "enableAbiSplits" not in content and "android {" in content:
        content = content.replace("android {", "android {\n" + splits_block, 1)

    app_gradle.write_text(content, encoding="utf-8")
    print(f"Successfully configured {app_gradle}")


def configure_root_gradle():
    root_gradle = _resolve_android_dir() / "build.gradle"
    if not root_gradle.exists():
        print(f"Warning: {root_gradle} not found")
        return

    content = root_gradle.read_text(encoding="utf-8")

    content = content.replace(
        "classpath('org.jetbrains.kotlin:kotlin-gradle-plugin')",
        "classpath('org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.25')",
    )
    content = content.replace(
        'classpath("org.jetbrains.kotlin:kotlin-gradle-plugin")',
        "classpath('org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.25')",
    )
    if "rootProject.ext.set('kotlinVersion', '1.9.25')" not in content and "rootProject.ext.kotlinVersion" not in content:
        content = "rootProject.ext.set('kotlinVersion', '1.9.25')\n" + content

    root_gradle.write_text(content, encoding="utf-8")
    print(f"Successfully configured {root_gradle}")


def configure_gradle_properties():
    props_path = _resolve_android_dir() / "gradle.properties"
    if not props_path.exists():
        print(f"Warning: {props_path} not found")
        return

    content = props_path.read_text(encoding="utf-8")

    content = content.replace("-Xmx2048m", "-Xmx4096m")
    content = content.replace("-XX:MaxMetaspaceSize=512m", "-XX:MaxMetaspaceSize=1024m")

    desired = {
        "kotlinVersion": "1.9.25",
        "android.kotlinVersion": "1.9.25",
        "android.suppressKotlinVersionCompatibilityCheck": "true",
        "kotlin.suppressKotlinVersionCompatibilityCheck": "true",
    }
    for key, val in desired.items():
        if not re.search(rf"(?m)^{re.escape(key)}=", content):
            if not content.endswith("\n"):
                content += "\n"
            content += f"{key}={val}\n"

    props_path.write_text(content, encoding="utf-8")
    print(f"Successfully configured {props_path}")


if __name__ == "__main__":
    configure_app_gradle()
    configure_root_gradle()
    configure_gradle_properties()
