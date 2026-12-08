#!/usr/bin/env python3
"""Capture actual app views on clean Apple simulators, without customer credentials."""
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
IOS = ROOT / "ios-client"
OUT = ROOT / "ios-store-screenshots"
BUNDLE = "ca.gfh.electricalworkbench"
SCREENS = ("login", "home", "bender", "circuit", "panel", "industrial")
PHONE_NAMES = ("iPhone 17 Pro", "iPhone 17", "iPhone 16 Pro", "iPhone 16", "iPhone 15 Pro", "iPhone 15", "iPhone 14 Pro")
PHONE_SIZES = {(1179, 2556), (1206, 2622)}
PAD_SIZES = {(2064, 2752), (2048, 2732)}

def run(*args, cwd=ROOT, capture=False, check=True):
    return subprocess.run(args, cwd=cwd, check=check, text=True,
                          stdout=subprocess.PIPE if capture else None)

def sim(*args, **kw):
    return run("xcrun", "simctl", *args, **kw)

def device_data():
    return json.loads(sim("list", "devices", "available", "-j", capture=True).stdout)["devices"]

def device(kind):
    devices = device_data()
    for runtime in sorted(devices, key=lambda x: tuple(map(int, re.findall(r"\d+", x))), reverse=True):
        for d in devices[runtime]:
            if not d.get("isAvailable", False):
                continue
            name = d["name"]
            if (kind == "iphone" and name in PHONE_NAMES) or (
                    kind == "ipad" and (("13-inch" in name or "13 inch" in name or "12.9-inch" in name)
                    and ("iPad Pro" in name or "iPad Air" in name))):
                return d["udid"], name
    raise SystemExit("No eligible simulator for " + kind + "; available: " + str(devices))

def png_size(path):
    with path.open("rb") as f:
        data = f.read(33)
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        raise SystemExit("Invalid PNG: " + str(path))
    return struct.unpack(">II", data[16:24])

def snap(udid, folder, screen, sizes):
    raw = folder / ("raw-" + screen + ".png")
    final = folder / (screen + ".png")
    sim("io", udid, "screenshot", str(raw))
    # App Store rejects alpha channels. sips writes an opaque JPEG without changing dimensions.
    final = final.with_suffix(".jpg")
    run("sips", "-s", "format", "jpeg", "-s", "formatOptions", "best", str(raw), "--out", str(final))
    size = png_size(raw)
    if size not in sizes:
        raise SystemExit(f"Unexpected screenshot dimensions {size} for {screen}; do not resize.")
    raw.unlink()
    return {"file": str(final.relative_to(OUT)), "width": size[0], "height": size[1]}

def main():
    app = Path(sys.argv[1]).resolve()
    if not (app / "Info.plist").is_file():
        raise SystemExit("Simulator app missing")
    OUT.mkdir(exist_ok=True)
    manifest = []
    for kind, sizes in (("iphone", PHONE_SIZES), ("ipad", PAD_SIZES)):
        udid, name = device(kind)
        folder = OUT / kind
        folder.mkdir(exist_ok=True)
        sim("shutdown", udid, check=False)
        sim("erase", udid)
        sim("boot", udid)
        try:
            sim("bootstatus", udid, "-b")
            sim("status_bar", udid, "override", "--time", "9:41", "--dataNetwork", "wifi",
                "--wifiMode", "active", "--wifiBars", "3", "--cellularMode", "active",
                "--cellularBars", "4", "--batteryState", "discharging", "--batteryLevel", "100")
            sim("install", udid, str(app))
            for screen in SCREENS:
                sim("terminate", udid, BUNDLE, check=False)
                sim("launch", udid, BUNDLE, "--ewb-capture", screen)
                time.sleep(8 if screen in ("bender", "panel", "industrial") else 4)
                # First-boot Apple Intelligence notifications appeared during the final worksheet.
                if screen == "industrial":
                    time.sleep(30)
                # Screen content still needs visual review before store upload.
                entry = snap(udid, folder, screen, sizes)
                entry.update(device=name, screen=screen)
                manifest.append(entry)
        finally:
            sim("shutdown", udid, check=False)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("Captured", len(manifest), "screenshots; inspect each before uploading.")

if __name__ == "__main__":
    main()
