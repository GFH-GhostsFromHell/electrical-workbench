"""Cut the twelve job-site pictures for Home, in every theme that has a picture.

Usage: python3 scripts/build-home-days.py RENDERS_DIR   (needs Pillow)
RENDERS_DIR holds NAME-day.png, NAME-night.png and NAME-workshop.png at 1920x1080, drawn by
wordpress/tools/build_site_scenes.py on the blog branch (feature/savoy-editorial-foundation).
Output: portal/src/main/resources/static/home-days/NAME-THEME.webp (website, Android and iPhone) and
windows-client-preview/HomeDays/NAME-THEME.jpg (Windows itself cannot be relied on to read WebP).
The order of the days is in home-day.js, HomeScene.kt, WorkbenchRoot.swift and HomeDays.cs; branding.test.cjs keeps them equal."""
from pathlib import Path
import sys
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WEB, WINDOWS = ROOT / "portal/src/main/resources/static/home-days", ROOT / "windows-client-preview/HomeDays"
# How far down each 1920x1080 picture the 1920x800 cut starts, so its subject is above the part that fades out.
TOP = {"nuclear": 150, "highrise": 90, "hospital": 250, "school": 170, "care": 250, "switchyard": 90,
       "mine": 170, "satellite": 130, "winery": 270, "solar": 280, "water": 280, "factory": 230}
THEMES = {"daylight": "day", "midnight": "night", "workshop": "workshop"}

for folder in (WEB, WINDOWS):
    folder.mkdir(exist_ok=True)
for name, top in TOP.items():
    for theme, light in THEMES.items():
        cut = Image.open(Path(sys.argv[1]) / f"{name}-{light}.png").convert("RGB").crop((0, top, 1920, top + 800))
        cut.save(WEB / f"{name}-{theme}.webp", quality=78, method=6)
        cut.resize((1600, 667), Image.LANCZOS).save(WINDOWS / f"{name}-{theme}.jpg", quality=80, optimize=True, progressive=True)
