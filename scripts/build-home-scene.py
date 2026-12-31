"""Make the wide Home picture from the sign-in pictures, for every theme. Run it after scripts/build-sign-in-scene.py.

Usage: python3 scripts/build-home-scene.py   (needs Pillow)
Home is much wider than it is tall. The quiet left quarter of the sign-in picture is mirrored twice, so the towers are not
stretched or cropped, and the empty sky above them is cut. Output: portal/src/main/resources/static/home-scene[-THEME].webp
and windows-client-preview/HomeScene[Theme].jpg
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
STATIC, WINDOWS = ROOT / "portal/src/main/resources/static", ROOT / "windows-client-preview"
EDGE, TOP = 480, 90
for theme in ("", "-midnight", "-workshop"):
    scene = Image.open(STATIC / f"sign-in-scene{theme}.webp").convert("RGB")
    edge = scene.crop((0, 0, EDGE, scene.height))
    wide = Image.new("RGB", (scene.width + 2 * EDGE, scene.height))
    wide.paste(edge, (0, 0))
    wide.paste(ImageOps.mirror(edge), (EDGE, 0))
    wide.paste(scene, (2 * EDGE, 0))
    wide = wide.crop((0, TOP, wide.width, wide.height))
    wide.save(STATIC / f"home-scene{theme}.webp", quality=82, method=6)
    wide.save(WINDOWS / f"HomeScene{theme[1:].title()}.jpg", quality=84, optimize=True)
