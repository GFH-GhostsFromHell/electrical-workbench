#!/usr/bin/env python3
"""Fail-closed verification of App Store and sandbox build markers."""
import argparse
import plistlib
import json
from pathlib import Path

def verify(app, sandbox):
    with (app / "Info.plist").open("rb") as f:
        info = plistlib.load(f)
    # Worksheets take pictures of drawings and nameplates. iOS closes an app that opens the camera without this.
    if not info.get("NSCameraUsageDescription"):
        raise SystemExit("NSCameraUsageDescription is missing")
    def boolean(key, expected):
        value = info.get(key)
        allowed = ("yes", "true", "1") if expected else ("no", "false", "0")
        if not isinstance(value, (bool, str, int)) or str(value).lower() not in allowed:
            raise SystemExit("Missing or incorrect build flag: " + key)
    # Validate the actual exported plist (including device-specific overrides).
    required = {
        "UIInterfaceOrientationPortrait",
        "UIInterfaceOrientationPortraitUpsideDown",
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
    }
    key = "UISupportedInterfaceOrientations"
    for name, expected in (
        (key, required),
        (key + "~ipad", required),
        (key + "~iphone", required - {"UIInterfaceOrientationPortraitUpsideDown"}),
    ):
        values = info.get(name)
        if (not isinstance(values, list)
                or not all(isinstance(value, str) for value in values)
                or set(values) != expected or len(values) != len(expected)):
            raise SystemExit("Missing or incorrect supported orientations: " + name)
    boolean("WorkbenchAppStore", True)
    boolean("WorkbenchAppleBillingSandbox", sandbox)
    if info.get("CFBundleIdentifier") != "ca.gfh.electricalworkbench":
        raise SystemExit("Incorrect bundle identifier")
    if info.get("CFBundleDisplayName") != ("Electrical Workbench TEST" if sandbox else "Electrical Workbench"):
        raise SystemExit("Incorrect display name")
    orientations = {
        "UIInterfaceOrientationPortrait",
        "UIInterfaceOrientationPortraitUpsideDown",
        "UIInterfaceOrientationLandscapeLeft",
        "UIInterfaceOrientationLandscapeRight",
    }
    for key in ("UISupportedInterfaceOrientations", "UISupportedInterfaceOrientations~ipad"):
        value = info.get(key)
        if not isinstance(value, list) or len(value) != len(orientations) or not all(isinstance(item, str) for item in value) or set(value) != orientations:
            raise SystemExit("Missing or incorrect supported orientations: " + key)
    with (app / "PrivacyInfo.xcprivacy").open("rb") as f:
        privacy = plistlib.load(f)
    if privacy.get("NSPrivacyTracking") is not False:
        raise SystemExit("Privacy manifest missing no-tracking declaration")
    if not (app / "Assets.car").is_file():
        raise SystemExit("Compiled app asset catalog missing")
    manifest=json.loads((app / "offline-worksheet-manifest.json").read_text())
    # Validate the exact declared resources, not a hard-coded worksheet count.
    # Import the packaging contract without executing its main() routine.
    import importlib.util
    spec = importlib.util.spec_from_file_location(
        "ios_worksheet_contract", Path(__file__).with_name("prepare-ios-worksheets.py"))
    contract = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(contract)
    for key, expected in (("pages", contract.PAGES), ("assets", contract.ASSETS + contract.MADE)):
        actual = manifest.get(key)
        if not isinstance(actual, list) or actual != expected or len(set(actual)) != len(actual):
            raise SystemExit("Incorrect offline worksheet manifest: " + key)
    for name in manifest["pages"]+manifest["assets"]:
        if Path(name).name!=name or not (app / name).is_file():
            raise SystemExit("Bundled worksheet resource missing: "+name)
    # Home shows one of these each day: twelve places in three themes, packed so they work without a connection.
    packed = {p.name for p in (app / "home-days").glob("*.webp") if p.stat().st_size > 10_000}
    drawn = {p.name for p in (Path(__file__).resolve().parents[1] / "portal/src/main/resources/static/home-days").glob("*.webp")}
    if len(drawn) != 36 or packed != drawn:
        raise SystemExit("Home pictures missing from the app: " + ", ".join(sorted(drawn ^ packed)))
    print("iOS candidate resources verified, billing sandbox:", sandbox)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("app", type=Path)
    parser.add_argument("--sandbox", action="store_true")
    args = parser.parse_args()
    verify(args.app, args.sandbox)
