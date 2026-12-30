"""Draw the pictures behind sign-in: the blog's transmission line in each colour theme.

Usage: python3 scripts/build-sign-in-scene.py BUILD_SCENES_PY daylight|midnight|workshop OUTPUT.svg
BUILD_SCENES_PY is the blog's wordpress/tools/build_scenes.py. The towers, wires and trees come from it,
so every picture shows the same place; only the colours and the sky change. High Contrast has no picture.
Then render each SVG at 1920x1080 in a browser and save it for all four apps:
  portal/src/main/resources/static/sign-in-scene[-THEME].webp (no -THEME for daylight),
  android-client/app/src/main/res/drawable-nodpi/sign_in_scene[_THEME].webp,
  windows-client-preview/SignInScene[Theme].jpg and
  ios-client/ElectricalWorkbench/Assets.xcassets/SignInScene[Theme].imageset/SignInScene[Theme].jpg.
Words sit straight on the picture, so keep it pale in the light themes and dark in Midnight.
"""
import importlib.util
import random
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("build_scenes", sys.argv[1])
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

SHORE = 838
THEMES = {
    "daylight": dict(
        sky=[(0, "#dfeaf4", 1), (.4, "#eef4fa", 1), (.66, "#fbfcfd", 1), (.76, "#fff1d6", 1), (.8, "#ffe6b8", 1)],
        glow=[("#ffdf9f", .8), ("#ffffff", 1)], clouds=[("#ffffff", .95), ("#ffe2b0", .6)], stars=0,
        land=("#dbe6ee", "#c9d9e4", "#b4c9d7", "#9db7c8"), water="#e6eef5",
        steel=("#b3c6d3", "#a6bccb", "#94aebf", "#7d9bb0", "#6486a0")),
    "midnight": dict(
        sky=[(0, "#060e1a", 1), (.35, "#0c1f33", 1), (.6, "#15344d", 1), (.74, "#26495c", 1), (.8, "#3a5560", 1)],
        glow=[("#8a7a52", .5), ("#b59a62", .4)], clouds=[("#07121f", .7), ("#5b5a4e", .4)], stars=260,
        land=("#1d3a4b", "#15303f", "#0d2230", "#07131f"), water="#0b1d2c",
        steel=("#35566a", "#3c6076", "#456c84", "#527c96", "#6391ac")),
    "workshop": dict(
        sky=[(0, "#f3e4cf", 1), (.4, "#f9eedf", 1), (.66, "#fdf6ea", 1), (.76, "#ffe6bd", 1), (.8, "#ffd596", 1)],
        glow=[("#ffcf85", .8), ("#fffaf0", 1)], clouds=[("#fffaf2", .9), ("#f6c58c", .55)], stars=0,
        land=("#ecdcc5", "#dfcab0", "#cfb596", "#b7987a"), water="#f3e6d4",
        steel=("#c9b298", "#bca185", "#ab8c6d", "#977453", "#805a39")),
}
t = THEMES[sys.argv[2]]
FAR, MID, NEAR, FRONT = t["land"]
STEEL = dict(zip((82, 124, 196, 330, 640), t["steel"]))
(sun, sun_alpha), (core, core_alpha) = t["glow"]
(high, high_alpha), (low, low_alpha) = t["clouds"]

rng = random.Random(11)
sky = b.gradient("s", t["sky"]) + b.full("s")
if t["stars"]:
    sky += b.stars(random.Random(7), t["stars"], 470)
sky += b.glow(700, 742, 760, sun, sun_alpha, 330) + b.glow(700, 735, 170, core, core_alpha)
sky += b.clouds("c1", "0.0016 0.011", 8, high, 60, 560, high_alpha) + b.clouds("c2", "0.0016 0.011", 21, low, 380, 730, low_alpha)
far = b.ridge(rng, 715, 46, .8)
mid = b.ridge(rng, 752, 44, 1.2)
near = [(x, min(y, SHORE - 6)) for x, y in b.ridge(rng, 800, 40, 1.5)]
scene = sky + b.land(far, FAR) + b.forest(rng, far, 5, 12, FAR, 7) + b.land(mid, MID) + b.forest(rng, mid, 12, 26, MID, 9)
for x, y, h in b.HERO_TOWERS[::-1]:
    scene += b.lattice(x, y, h, STEEL[h], .9)[0]
for i, r in enumerate(b.hero_wires()):
    for k in range(5):
        scene += b.line(r[k * 32:k * 32 + 33], STEEL[640] if k < 2 else STEEL[196], (2.3, 1.7, 1.1, .8, .6)[k] * (.6 if i == 6 else 1))
scene += b.land(near, NEAR) + b.forest(rng, near, 26, 62, NEAR, 13)
water = b.rect(0, SHORE, b.W, b.H - SHORE, t["water"]) + b.reflect(SHORE, scene, "w", .7, 26)
front = b.ridge(rng, 1048, 52, 2)
rock = b.land(front, FRONT) + b.forest(rng, front, 60, 120, FRONT, 30, -20, 420) + b.forest(rng, front, 40, 90, FRONT, 34, 1330)
Path(sys.argv[3]).write_text(b.wrap(scene + water + rock), encoding="utf-8")
