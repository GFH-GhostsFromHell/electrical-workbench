"""Draw the daylight picture behind sign-in: the blog's transmission line in the white theme.

Usage: python3 scripts/build-sign-in-scene.py BUILD_SCENES_PY OUTPUT.svg
BUILD_SCENES_PY is the blog's wordpress/tools/build_scenes.py. The towers, wires and trees come from it,
so both pictures show the same place; only the colours and the sky are different here.
Then render the SVG at 1920x1080 in a browser and save it as
  portal/src/main/resources/static/sign-in-scene.webp (website),
  windows-client-preview/SignInScene.jpg and
  ios-client/ElectricalWorkbench/Assets.xcassets/SignInScene.imageset/SignInScene.jpg.
"""
import importlib.util
import random
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("build_scenes", sys.argv[1])
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

SHORE = 838
FAR, MID, NEAR, FRONT = "#dbe6ee", "#c9d9e4", "#b4c9d7", "#9db7c8"
STEEL = {82: "#b3c6d3", 124: "#a6bccb", 196: "#94aebf", 330: "#7d9bb0", 640: "#6486a0"}

rng = random.Random(11)
sky = b.gradient("s", [(0, "#dfeaf4", 1), (.4, "#eef4fa", 1), (.66, "#fbfcfd", 1), (.76, "#fff1d6", 1), (.8, "#ffe6b8", 1)]) + b.full("s")
sky += b.glow(700, 742, 760, "#ffdf9f", .8, 330) + b.glow(700, 735, 170, "#ffffff", 1)
sky += b.clouds("c1", "0.0016 0.011", 8, "#ffffff", 60, 560, .95) + b.clouds("c2", "0.0016 0.011", 21, "#ffe2b0", 380, 730, .6)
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
water = b.rect(0, SHORE, b.W, b.H - SHORE, "#e6eef5") + b.reflect(SHORE, scene, "w", .7, 26)
front = b.ridge(rng, 1048, 52, 2)
rock = b.land(front, FRONT) + b.forest(rng, front, 60, 120, FRONT, 30, -20, 420) + b.forest(rng, front, 40, 90, FRONT, 34, 1330)
Path(sys.argv[2]).write_text(b.wrap(scene + water + rock), encoding="utf-8")
