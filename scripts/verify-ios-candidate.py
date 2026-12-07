#!/usr/bin/env python3
"""Fail-closed verification of App Store and sandbox build markers."""
import argparse
import plistlib
from pathlib import Path

def verify(app, sandbox):
    with (app / "Info.plist").open("rb") as f:
        info = plistlib.load(f)
    def boolean(key, expected):
        value = info.get(key)
        allowed = ("yes", "true", "1") if expected else ("no", "false", "0")
        if not isinstance(value, (bool, str, int)) or str(value).lower() not in allowed:
            raise SystemExit("Missing or incorrect build flag: " + key)
    boolean("WorkbenchAppStore", True)
    boolean("WorkbenchAppleBillingSandbox", sandbox)
    if info.get("CFBundleIdentifier") != "ca.gfh.electricalworkbench":
        raise SystemExit("Incorrect bundle identifier")
    if info.get("CFBundleDisplayName") != ("Electrical Workbench TEST" if sandbox else "Electrical Workbench"):
        raise SystemExit("Incorrect display name")
    with (app / "PrivacyInfo.xcprivacy").open("rb") as f:
        privacy = plistlib.load(f)
    if privacy.get("NSPrivacyTracking") is not False:
        raise SystemExit("Privacy manifest missing no-tracking declaration")
    if not (app / "Assets.car").is_file():
        raise SystemExit("Compiled app asset catalog missing")
    for worksheet in ("electrician-calculator.html", "circuit-visual.html", "pull-box-calcs.html", "conduit-fill.html", "bend-calcs.html", "bender-calibration.html"):
        if not (app / worksheet).is_file():
            raise SystemExit("Bundled worksheet missing: " + worksheet)
    print("iOS candidate resources verified, billing sandbox:", sandbox)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("app", type=Path)
    parser.add_argument("--sandbox", action="store_true")
    args = parser.parse_args()
    verify(args.app, args.sandbox)
