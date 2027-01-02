"""Seven workplaces seen from close to the electrical work, as cartoons, each in three lights: night, day and workshop.

The owner sent seven reference pictures on 2026-12-31 (hospital, school, mine, nuclear, satellite, highrise, substation) and
asked for scenes like them in the blog's own drawn style, with lighter versions for the lighter themes. Only the kind of view
is followed; everything is drawn here from simple shapes in one-point perspective, and no real site is copied.
The other five places come from build_work_scenes.py and are recoloured by relight().
Usage: python3 build_site_scenes.py OUTPUT_DIR [NAME ...]   writes NAME-night.svg, NAME-day.svg, NAME-workshop.svg and NAME.motion.svg
"""
from math import cos, exp, hypot, pi, sin
from pathlib import Path
import random
import re
import sys

import build_work_scenes as work
from article_parts import DEFS, circ, d, ell, grad, put, rr, text
from build_scenes import H, W, clouds, f, forest, lattice, line, path, poly, rect, ridge, sag, stars, land
from build_scenes import glow as raw_glow

NIGHT = dict(
    sky=["#0a192c", "#133a60", "#2a6088", "#7d8b9a", "#eba56c", "#ffc56e"], sun=("#ffc98a", .8), cloud=("#ffb07a", .6, "#0d2440", .8), stars=230,
    hill="#48667b", trees="#1b3546", trees2="#0d2130", wall="#565c69", wall_d="#323d4e", wall_l="#7b736b", brick="#6a5a52", brick_d="#4a4344",
    metal="#8d959a", metal_d="#4f5b66", metal_l="#cfc8b8", steel="#22384c", steel_l="#7b8c97", glass="#234f69", win="#ffd994", win2="#ffc164", lamp=1.0,
    concrete="#86837c", concrete_d="#4d5259", road="#1c2c3b", path="#98928a", grass="#23423a", grass_l="#3d5e46", gravel="#3f4a54", gravel_d="#27323d",
    yellow="#f2b21f", orange="#ea6a2b", pipe="#8f9da7", pipe_l="#f0e8d4", pipe_d="#4a5965", rock=("#141c27", "#2d333d", "#54504f", "#a07a52"), water=("#2a5a7c", "#0c2236"),
    ink="#0a1826", leaf=("#7c4a1e", "#c47a28", "#f0a63c", "#ffc75a"), dish=("#e4eaee", "#8fa6b8", "#5b7388"), snow="#8fa9bf", porcelain="#7a4a34", floor="#5c5650", ceil="#4a4644")
DAY = dict(
    sky=["#2f86c9", "#5aa8dc", "#8fcbea", "#c2e4f3", "#e6f4f6", "#fdf6e3"], sun=("#fffbe6", .95), cloud=("#ffffff", .95, "#ffffff", .5), stars=0,
    hill="#a9c9cf", trees="#5d8f78", trees2="#3f7460", wall="#c3cbd1", wall_d="#93a1ad", wall_l="#ded8cc", brick="#c9a184", brick_d="#a47c64",
    metal="#d5dbdd", metal_d="#98a5ad", metal_l="#f3f3ee", steel="#5f7a8f", steel_l="#a9bcc8", glass="#7fb6d2", win="#d4edf7", win2="#b4dcee", lamp=.0,
    concrete="#d2cfc6", concrete_d="#a5a69f", road="#76838c", path="#ebe5d8", grass="#7fb35a", grass_l="#a3cd74", gravel="#c4bfb3", gravel_d="#a19d93",
    yellow="#ffc52e", orange="#f27a35", pipe="#b6c3cb", pipe_l="#ffffff", pipe_d="#7f909b", rock=("#59636e", "#828b92", "#aca79f", "#dcc19a"), water=("#8fcfe6", "#3f94bd"),
    ink="#27435a", leaf=("#b5581f", "#df7f2a", "#f7a83a", "#ffd062"), dish=("#ffffff", "#d3e0e8", "#9fb4c2"), snow="#ffffff", porcelain="#a8663f", floor="#cbc4b6", ceil="#aeaaa2")
SHOP = dict(
    sky=["#d9a878", "#e8c193", "#f3d8b1", "#f9e8cb", "#fff0cf", "#ffe0a3"], sun=("#fff3cf", .95), cloud=("#fffaf0", .85, "#e9b98a", .5), stars=0,
    hill="#d9bf9e", trees="#a98560", trees2="#855f41", wall="#d8c0a0", wall_d="#a98a69", wall_l="#ecdcc0", brick="#c98d62", brick_d="#a06a45",
    metal="#dccdb4", metal_d="#a48c6e", metal_l="#f9efdc", steel="#80604a", steel_l="#bfa284", glass="#c19d74", win="#fff1cf", win2="#ffdf9f", lamp=.35,
    concrete="#dccbb0", concrete_d="#b39d80", road="#a58c72", path="#f2e5cd", grass="#b5a868", grass_l="#cfc184", gravel="#cdb696", gravel_d="#ab9272",
    yellow="#f5ac1c", orange="#df6426", pipe="#c4ad8f", pipe_l="#fff8e8", pipe_d="#8d7358", rock=("#5f4735", "#8a6a4e", "#b48f69", "#e6bf88"), water=("#e8cfa6", "#b98f62"),
    ink="#4a3222", leaf=("#a34c1a", "#cf7224", "#ee9b35", "#ffc65c"), dish=("#fffaf0", "#e2cfb2", "#b79a78"), snow="#fff8ea", porcelain="#965432", floor="#d3bd9b", ceil="#b89d7d")
THEMES = {"night": NIGHT, "day": DAY, "workshop": SHOP}
T = dict(NIGHT)
MOTION = work.MOTION
CAM = {}


def camera(cx, horizon, eye=1.8, zoom=1000, shift=0):
    CAM.update(x=cx, y=horizon, e=eye, f=zoom, s=shift)


def P(x, y, z):
    return CAM["x"] + CAM["f"] * (x + CAM["s"]) / z, CAM["y"] + CAM["f"] * (CAM["e"] - y) / z


def mix(a, b, t):
    a, b = ([int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in (a, b))
    return "#" + "".join(f"{round(p + (q - p) * max(0, min(1, t))):02x}" for p, q in zip(a, b))


def face(pts, fill, extra=""):
    return poly([P(*p) for p in pts], fill, extra)


def side(x, z0, z1, y0, y1, fill, extra=""):
    return face([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], fill, extra)


def front(z, x0, x1, y0, y1, fill, extra=""):
    return face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], fill, extra)


def flat(y, x0, x1, z0, z1, fill, extra=""):
    return face([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], fill, extra)


def box(x0, x1, y0, y1, z0, z1, near, flank, top):
    """Near face, the face turned to the middle of the picture, and the top or underside when it can be seen."""
    o = flat(y1, x0, x1, z0, z1, top) if y1 < CAM["e"] else flat(y0, x0, x1, z0, z1, top) if y0 > CAM["e"] else ""
    o += side(x0, z0, z1, y0, y1, flank) if x0 + CAM["s"] > 0 else side(x1, z0, z1, y0, y1, flank) if x1 + CAM["s"] < 0 else ""
    return o + front(z0, x0, x1, y0, y1, near)


def seg(a, b, colour, w, extra=""):
    """A straight member in space, thinner as it goes away."""
    (xa, ya), (xb, yb) = P(*a), P(*b)
    n = hypot(xb - xa, yb - ya) or 1
    ux, uy = -(yb - ya) / n, (xb - xa) / n
    ra, rb = CAM["f"] * w / 2 / a[2], CAM["f"] * w / 2 / b[2]
    return poly([(xa + ux * ra, ya + uy * ra), (xb + ux * rb, yb + uy * rb), (xb - ux * rb, yb - uy * rb), (xa - ux * ra, ya - uy * ra)], colour, extra)


def bend(pts, r):
    """Round the corners of a run, the way conduit is bent."""
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        la, lc = (sum((p - q) ** 2 for p, q in zip(b, k)) ** .5 for k in (a, c))
        s = [b[i] + (a[i] - b[i]) * min(.5, r / la) for i in range(3)]
        e = [b[i] + (c[i] - b[i]) * min(.5, r / lc) for i in range(3)]
        out += [tuple(s[i] * (1 - t) ** 2 + 2 * b[i] * t * (1 - t) + e[i] * t * t for i in range(3)) for t in (0, .2, .4, .6, .8, 1)]
    return out + [pts[-1]]


def tube(pts, w, colour=None, hi=None, lo=None):
    """Conduit or cable: a dark edge, the body and a highlight."""
    colour, hi, lo = colour or T["pipe"], hi or T["pipe_l"], lo or T["pipe_d"]
    o = ""
    for c, k, off in ((lo, 1.22, 0), (colour, 1, 0), (hi, .26, .26)):
        for a, b in zip(pts, pts[1:]):
            (xa, ya), (xb, yb) = P(*a), P(*b)
            n = hypot(xb - xa, yb - ya) or 1
            ux, uy = -(yb - ya) / n, (xb - xa) / n
            if uy > 0 or (uy == 0 and ux > 0):
                ux, uy = -ux, -uy
            ra, rb = CAM["f"] * w / 2 / a[2], CAM["f"] * w / 2 / b[2]
            sa, sb = (xa + ux * ra * off * 1.5, ya + uy * ra * off * 1.5), (xb + ux * rb * off * 1.5, yb + uy * rb * off * 1.5)
            o += poly([(sa[0] + ux * ra * k, sa[1] + uy * ra * k), (sb[0] + ux * rb * k, sb[1] + uy * rb * k), (sb[0] - ux * rb * k, sb[1] - uy * rb * k), (sa[0] - ux * ra * k, sa[1] - uy * ra * k)], c)
            if off == 0:
                o += circ(sb[0], sb[1], rb * k, c)
    return o


def run(pts, slow=6):
    """Light travelling along a run in space."""
    work.pulse([P(*p) for p in pts], slow)


def glow(x, y, r, a=1.0, ry=None, colour="#ffc56a"):
    return raw_glow(x, y, r, colour, a * T["lamp"], ry) if T["lamp"] else ""


def wallpack(x, y, z, reach=1.6):
    """A light on a side wall, with its pool on the wall below."""
    px, py = P(x, y, z)
    s = CAM["f"] / z
    return glow(px - s * .1, py + s * reach * .45, s * reach * .95, 1, s * reach) + box(x - .22, x, y, y + .13, z - .22, z + .22, T["steel"], T["steel"], T["steel"]) + flat(y, x - .2, x - .02, z - .2, z + .2, "#fff3cf") + glow(px - s * .1, py, s * .42, 1)


def sky(horizon, sun, seed=(8, 21)):
    st = T["sky"]
    k = horizon / 1080
    o = rect(0, 0, W, H, grad(*[(p * k, c) for p, c in zip((0, .34, .6, .78, .92, 1), st)]))
    rng = random.Random(seed[0])
    if T["stars"]:
        o += stars(rng, T["stars"], horizon * .6)
    c1, a1, c2, a2 = T["cloud"]
    o += raw_glow(sun, horizon, 760, T["sun"][0], T["sun"][1], 300) + raw_glow(sun, horizon - 6, 160, "#fffaf0", T["sun"][1])
    return o + clouds("c1", "0.0016 0.0105", seed[0], c1, horizon * .4, horizon * 1.02, a1) + clouds("c2", "0.0012 0.008", seed[1], c2, 0, horizon * .74, a2)


def treeline(rng, horizon, x0=-20, x1=W + 20, h=(24, 70), base=10, hill=True):
    o = ""
    if hill:
        far = ridge(rng, horizon - 6, 40, .8)
        o += land(far, T["hill"]) + forest(rng, far, 5, 13, T["hill"], 7)
    line_ = [(x, horizon + base + rng.uniform(-3, 3)) for x in range(0, W + 1, 20)]
    return o + forest(rng, line_, h[0] * .7, h[1] * .7, T["trees"], 12, x0, x1) + forest(rng, line_, *h, T["trees2"], 17, x0, x1) + land(line_, T["trees2"], horizon + base + 40)


def tree(rng, x, y, h, n=80):
    """A small autumn tree."""
    c = T["leaf"]
    o = line([(x, y), (x, y - h * .62)], T["ink"], max(2, h * .028)) + "".join(line([(x, y - h * k), (x + s * h * .2, y - h * (k + .26))], T["ink"], max(1, h * .014)) for k, s in ((.3, -1), (.36, 1), (.46, -.7), (.5, .8)))
    for _ in range(n):
        t = rng.random()
        half = h * .27 * (1 - t) ** .7 * (.5 + min(1, t * 6) * .5)
        k = rng.uniform(-1, 1)
        o += circ(x + k * half, y - h * (.3 + .7 * t), h * rng.uniform(.018, .042), c[min(3, max(0, int(1.6 - k * 1.4 + rng.uniform(-.7, 1.2))))])
    return o


def tufts(rng, spots, colours, tall):
    o = ""
    for x, y, s in spots:
        o += "".join(line([(x + rng.uniform(-5, 5) * s, y), (x + rng.uniform(-16, 16) * s, y - tall * s * rng.uniform(.5, 1.1))], rng.choice(colours), 2.6 * s, 'stroke-linecap="round"') for _ in range(11))
    return o


def courses(x, z0, z1, y0, y1, step, colour, alpha=.4, joint=0):
    """Mortar lines on a side wall."""
    o, k, y = "", 0, y0
    while y <= y1:
        o += line([P(x, y, z0), P(x, y, z1)], colour, 1.4, f'opacity="{alpha}"')
        if joint:
            z = z0 + (k % 2) * joint / 2
            while z < z1:
                o += line([P(x, y, z), P(x, min(y1, y + step), z)], colour, 1.1, f'opacity="{alpha * .8:.2f}"')
                z += joint
        y += step
        k += 1
    return o


def cabinet(x0, x1, y0, y1, z0, z1, doors=1, lamp=False):
    """An enclosure whose doors face the middle of the picture."""
    o = box(x0, x1, y0, y1, z0, z1, T["metal_d"], T["metal"], T["metal_l"])
    for k in range(doors):
        a, b = z0 + (z1 - z0) * (k + .06) / doors, z0 + (z1 - z0) * (k + .94) / doors
        o += side(x0, a, b, y0 + .05, y1 - .05, "none", f'stroke="{T["metal_d"]}" stroke-width="2.4"') + side(x0, a + (b - a) * .06, a + (b - a) * .14, (y0 + y1) / 2 - .09, (y0 + y1) / 2 + .09, T["ink"])
    if lamp:
        o += side(x0, z0 + (z1 - z0) * .4, z0 + (z1 - z0) * .75, y1 - .32, y1 - .16, "#6fe0ae") + side(x0, z0 + (z1 - z0) * .2, z0 + (z1 - z0) * .3, y1 - .28, y1 - .2, T["orange"])
    return o


def worker(x, z, pose="work", size=1.78, up=0, face_=1, lamp=True):
    if not work.PEOPLE:
        return ""
    px, py = P(x, up, z)
    h = CAM["f"] * size / z
    o = work.worker(px, py, h, pose, face_, T["ink"])
    vest = "".join(line([(px + k * h * .05, py - h * .78), (px + k * h * .045, py - h * .56)], T["yellow"], h * .022) for k in (-1, 1)) + line([(px - h * .085, py - h * .6), (px + h * .08, py - h * .6)], T["yellow"], h * .026)
    nx, ny = px + (.045 if pose in ("work", "climb") else .02) * h * face_, py - h * .915
    o += line([(px + .01 * h * face_, py - h * .79), (nx, ny)], T["ink"], .075 * h) + ell(nx, ny, .058 * h, .066 * h, T["ink"])
    hx, hy = px + (.045 if pose in ("work", "climb") else .02) * h * face_, py - h * .936
    hat = f'<path d="M{f(hx - .064 * h)} {f(hy)}A{f(.064 * h)} {f(.062 * h)} 0 0 1 {f(hx + .064 * h)} {f(hy)}Z" fill="{T["yellow"]}"/>' + line([(hx - .07 * h, hy), (hx + .07 * h + .02 * h * face_, hy)], T["yellow"], .017 * h)
    return o + vest + hat + (glow(hx + face_ * .06 * h, hy, h * .3, .9, colour="#fff0c0") if lamp else "")


FRAMES = work.FRAMES


def show(polys, lit, clear=lambda x0, x1, y0, y1: True):
    """Light patterns in windows drawn in perspective. `clear` drops any window with something standing in front of it."""
    seen = {i for i, q in enumerate(polys) if clear(min(x for x, _ in q), max(x for x, _ in q), min(y for _, y in q), max(y for _, y in q))}
    p = lambda ids: "".join(path(polys[i], True) for i in ids if i in seen)
    frames = "".join(f'<path class="ewb-frame" style="--i:{k}" d="{p(ids)}"/>' for k in range(FRAMES) if (ids := [i for i in range(len(polys)) if lit(k, i)]))
    MOTION.insert(0, f'<g class="ewb-show"><path class="ewb-panes" d="{p(range(len(polys)))}"/>{frames}</g>')


def wall_windows(x, z0, z1, n, y0, y1, gap=.1):
    """Panes along a side wall. Even steps in space, so they close up with distance."""
    s = (z1 - z0) / n
    return [[P(x, y0, z0 + s * (k + gap)), P(x, y0, z0 + s * (k + 1 - gap)), P(x, y1, z0 + s * (k + 1 - gap)), P(x, y1, z0 + s * (k + gap))] for k in range(n)]


def panes(polys, rng):
    return "".join(poly(p, rng.choice((T["win"], T["win"], T["win2"]))) + poly([p[1], p[2], ((p[2][0] * .55 + p[3][0] * .45), (p[2][1] * .55 + p[3][1] * .45)), ((p[1][0] * .85 + p[0][0] * .15), (p[1][1] * .85 + p[0][1] * .15))], "#ffffff", 'opacity=".22"') for p in polys)


# ---------------------------------------------------------------- the seven views

def hospital():
    """The hospital with its standby generator and conduit in front."""
    rng = random.Random(1)
    camera(330, 690)
    b = sky(690, 130, (31, 21)) + treeline(rng, 690, -20, 700, (26, 74))
    b += rect(0, 700, W, H, grad((0, T["road"]), (1, mix(T["road"], T["ink"], .45))))
    # main building
    X, Z = 9, 21
    b += side(X, Z, 62, 0, 13.6, grad((0, T["wall_d"]), (1, T["wall"]), x=1, y=0)) + front(Z, X, 60, 0, 13.6, grad((0, mix(T["wall"], T["wall_d"], .35)), (1, T["wall_d"])))
    b += side(X, Z, 62, 13.4, 13.9, T["steel"]) + front(Z, X, 60, 13.4, 13.9, T["steel"]) + "".join(line([P(X, y, Z), P(60, y, Z)], T["steel"], 1.4, 'opacity=".4"') for y in (3, 5, 7, 9, 11))
    bands, corner = [], []
    for y in (4.1, 7.1, 10.1):
        b += side(X, 27, 60, y - .5, y + 2.2, T["glass"])
        bands += wall_windows(X, 27.5, 59, 14, y, y + 1.8)
    b += front(Z, X, 16.5, .5, 13, T["glass"]) + side(X, Z, 25.5, .5, 13, mix(T["glass"], T["steel"], .3))
    for y in (1.2, 4.1, 7.1, 10.1):
        corner += [[P(9.2 + k * 1.2, y, Z), P(10.25 + k * 1.2, y, Z), P(10.25 + k * 1.2, y + 2.1, Z), P(9.2 + k * 1.2, y + 2.1, Z)] for k in range(6)] + wall_windows(X, Z + .2, 25.3, 3, y, y + 2.1)
    right = [[P(18.5 + k * 1.5, y, Z), P(19.7 + k * 1.5, y, Z), P(19.7 + k * 1.5, y + 1.2, Z), P(18.5 + k * 1.5, y + 1.2, Z)] for y in (5.6, 9.2) for k in range(9)]
    lit = bands + corner + right
    b += panes(lit, rng) + glow(880, 420, 330, .4)
    b += "".join(line([P(9 + k * 1.2, .5, Z), P(9 + k * 1.2, 13, Z)], T["steel"], 3) for k in range(7))
    # entrance canopy
    b += side(8.9, 26, 40, 0, 3.4, T["win2"]) + "".join(seg((8.9, 0, z), (8.9, 3.4, z), T["steel"], .12) for z in range(26, 41, 2)) + glow(560, 690, 260, .9, 90)
    b += flat(3.7, 2, 9, 20, 36, mix(T["win2"], T["brick"], .45)) + front(20, 2, 9, 3.7, 4.4, T["wall_l"]) + side(2, 20, 36, 3.7, 4.4, T["wall_d"])
    b += "".join(seg((x, 0, z), (x, 3.7, z), T["concrete"], .5) for x, z in ((2.7, 34), (2.7, 22), (6.6, 21))) + "".join(circ(*P(x, 3.68, z), 26 / z * 2, "#fff6da") for x in (3.4, 5, 6.6, 8.2) for z in (21, 25, 30))
    b += "".join(glow(x, 800, 130, .32, 200) for x in (150, 420, 560))
    b += seg((-3.4, 0, 14), (-3.4, 4.2, 14), T["ink"], .1) + seg((-3.4, 4.2, 14), (-2.6, 4.25, 14), T["ink"], .1) + glow(*P(-2.6, 4.2, 14), 150) + ell(*P(-2.6, 4.18, 14), 13, 4, "#fff6da")
    # planted island and lawn
    b += poly([P(1.1, .12, 9.5), P(2.4, .12, 14), P(8, .12, 14), P(12, .12, 3), P(1.3, .12, 3), P(.75, .12, 4.4), P(.75, .12, 6.4)], T["concrete"]) + poly([P(1.25, .13, 9.2), P(2.5, .13, 13.4), P(8, .13, 13), P(12, .13, 3), P(1.5, .13, 3), P(.92, .13, 4.4), P(.92, .13, 6.4)], grad((0, T["grass"]), (1, mix(T["grass"], T["ink"], .3))))
    b += tree(rng, *P(3.2, .1, 11.5), 175) + tree(rng, *P(2.5, .1, 16), 110)
    # service wing
    S, z0, z1 = 5.6, 3.3, 13.6
    b += side(S, z0, z1, 0, 4.1, grad((0, T["wall_d"]), (1, T["wall"]), x=1, y=0)) + side(S, z0, z1, 0, 2.15, grad((0, T["brick_d"]), (1, T["brick"]), x=1, y=0)) + courses(S, z0, z1, 0, 2.15, .24, T["brick_d"], .5, .6) + side(S, z0, z1, 3.95, 4.2, T["metal_d"])
    b += side(S, 7.4, 9.3, 2.5, 3.6, T["ink"]) + "".join(line([P(S, 2.56 + k * .1, 7.4), P(S, 2.56 + k * .1, 9.3)], T["metal"], 3) for k in range(11))
    b += wallpack(S, 3.05, 4.05) + wallpack(S, 2.95, 10.6)
    ys = [2.86 + k * .13 for k in range(5)]
    runs = [bend([(S - .07, 1.9, 4.05 + k * .13), (S - .07, ys[k], 4.05 + k * .13), (S - .07, ys[k], 6.4 - k * .12), (S - .07, 1.5, 6.4 - k * .12)], .32) for k in range(5)]
    for r in runs:
        b += tube(r, .075)
    b += "".join(side(S - .1, z, z + .05, 2.78, 3.5, T["metal_d"]) for z in (5, 5.6))
    b += cabinet(S - .34, S, .95, 1.95, 3.98, 4.72, 2, True) + "".join(tube([(S - .1, .95, 4.08 + k * .16), (S - .1, .1, 4.08 + k * .16)], .075) for k in range(4))
    # the generator on its pad
    b += box(3.05, 5.2, 0, .3, 5.0, 9.7, T["concrete_d"], T["concrete"], T["concrete"])
    b += box(3.25, 5.0, .42, 2.5, 5.2, 9.4, grad((0, T["metal_l"]), (1, T["metal"])), grad((0, T["metal_d"]), (1, T["metal"]), x=1, y=0), T["metal_l"]) + box(3.25, 5.0, .3, .44, 5.2, 9.4, T["ink"], T["ink"], T["ink"])
    b += "".join(side(3.25, a, a + .82, .6, 2.36, "none", f'stroke="{T["metal_d"]}" stroke-width="2.4"') for a in (5.4, 6.35, 7.3, 8.3)) + side(3.25, 6.4, 7.12, .75, 2.2, T["steel"]) + "".join(line([P(3.25, .82 + k * .13, 6.4), P(3.25, .82 + k * .13, 7.12)], T["metal_l"], 2.4) for k in range(11))
    b += front(5.2, 3.42, 4.12, .62, 2.3, "none", f'stroke="{T["metal_d"]}" stroke-width="3"') + front(5.2, 4.24, 4.86, .62, 2.3, T["steel"]) + "".join(line([P(4.24, .72 + k * .13, 5.2), P(4.86, .72 + k * .13, 5.2)], T["metal"], 3) for k in range(12)) + front(5.2, 3.52, 3.98, 1.72, 2.12, T["ink"]) + front(5.2, 3.57, 3.8, 1.84, 2.05, "#6fe0ae") + front(5.2, 3.84, 3.92, 1.9, 1.99, T["orange"]) + front(5.2, 3.5, 3.56, 1.2, 1.42, T["ink"])
    b += tube([(4.6, 2.5, 8.6), (4.6, 3.05, 8.6)], .16, T["steel"], T["steel_l"], T["ink"])
    b += worker(3.12, 4.75, "work", face_=1)
    b += "".join(tube([(x, .1, z), (x, 1.12, z)], .17, T["yellow"], "#fff1b0", mix(T["yellow"], T["ink"], .45)) for x, z in ((2.55, 8.8), (2.55, 6.6), (2.6, 4.9), (4.05, 4.2), (4.9, 4.05)))
    b += tufts(rng, [(*P(rng.uniform(1.2, 2.5), .1, z), 5 / z) for z in (11, 9, 8, 7, 6.2, 5.6, 5, 4.6)], (T["grass_l"], T["leaf"][1], T["leaf"][2]), 62)
    for r in runs[::2]:
        run([p for p in r if p[2] < 5.5 or p[1] > 2.75], 5)
    trace = [1, 1, 2, 0, 1, 1, 1, 2, 1, 1, 0, 2, 1, 1]
    nb, nc = len(bands), len(corner)

    def lit_(k, i):
        if i < nb:
            r, c = i // 14, 13 - i % 14
            return (k < 14 and c <= k and trace[c] == r) or (k >= 14 and (c + k) % 4 < 2)
        if i < nb + nc:
            return ((i - nb) // 9 + k // 2) % 4 != 0
        return (i + k // 3) % 3 != 0

    def clear(x0, x1, y0, y1):  # above the service wing's roof and the canopy
        return (x1 < 740 or y1 < 690 - 2.45 * (x1 - 330) / S) and not (x1 > 420 and x0 < 790 and y1 > 552)
    show(lit, lit_, clear)
    return b


def school():
    """The school with its gym lit up and the path lights on."""
    rng = random.Random(2)
    camera(250, 670)
    b = sky(670, 60, (44, 9)) + treeline(rng, 670, -20, 620, (40, 96))
    b += rect(0, 684, W, H, grad((0, T["grass_l"]), (.25, T["grass"]), (1, mix(T["grass"], T["ink"], .35))))
    b += poly([P(-6, 0, 40), P(5.6, 0, 40), P(5.6, 0, 6), P(4.6, 0, 2.6), P(1.9, 0, 2.6), P(.95, 0, 6), P(.2, 0, 12), P(-6, 0, 26)], grad((0, mix(T["path"], T["concrete_d"], .4)), (1, T["path"])))
    b += "".join(line([P(max(-1, 1.3 - z * .12), 0, z), P(5.6, 0, z)], T["concrete_d"], 1.6, 'opacity=".6"') for z in (3.2, 3.9, 4.8, 6, 7.6, 10, 14, 20))
    X = 5.6
    # classroom wing
    b += box(X + .8, X + 4, 4.6, 5.9, 13, 17, T["metal"], T["metal_d"], T["metal_l"])
    b += side(X, 7.2, 34, 0, 4.5, grad((0, T["wall_d"]), (1, T["wall"]), x=1, y=0)) + side(X, 7.2, 34, 4.2, 4.6, T["steel"]) + side(X, 7.2, 34, 0, .6, T["brick_d"])
    lows, highs = wall_windows(X, 11.6, 33, 15, .8, 2, .08), wall_windows(X, 7.6, 33, 18, 2.65, 3.95, .08)
    b += panes(lows + highs, rng)
    b += side(X, 7.6, 11.2, 0, 2.4, T["win2"]) + "".join(seg((X, 0, z), (X, 2.4, z), T["steel"], .07) for z in (7.6, 8.3, 9, 9.7, 10.4, 11.2)) + glow(870, 740, 260, .8, 110)
    b += flat(2.45, 3.5, X, 7.3, 11.4, mix(T["win2"], T["wall_l"], .5)) + front(7.3, 3.5, X, 2.45, 2.78, T["wall_l"]) + side(3.5, 7.3, 11.4, 2.45, 2.78, T["steel"]) + "".join(seg((3.7, 0, z), (3.7, 2.45, z), T["concrete"], .16) for z in (11, 7.6)) + "".join(ell(*P(x, 2.44, z), 7, 2.6, "#fff6da") for x in (4.1, 4.9) for z in (7.8, 9.2, 10.6))
    # brick end and the gym
    G = 5.2
    b += side(G, 5.3, 7.3, 0, 4.7, grad((0, T["brick_d"]), (1, T["brick"]), x=1, y=0)) + courses(G, 5.3, 7.3, 0, 4.7, .16, T["brick_d"], .55, .42) + side(G, 7.3, 7.31, 0, 4.7, T["ink"])
    b += side(G, 2.2, 5.3, 0, 5.1, grad((0, T["wall_d"]), (1, T["wall"]), x=1, y=0)) + side(G, 2.2, 5.3, 0, .55, T["brick"]) + courses(G, 2.2, 5.3, 0, .55, .16, T["brick_d"], .6, .42)
    glass = [P(G, .6, 2.2), P(G, .6, 5.2), P(G, 4.15, 5.2), P(G, 4.15, 2.2)]
    DEFS.append(f'<clipPath id="gym"><path d="{path(glass, True)}"/></clipPath>')
    inside = poly(glass, grad((0, mix(T["wall_l"], T["win"], .5)), (.45, T["win"]), (1, T["win2"])))
    inside += rect(1160, 820, 800, 260, mix(T["brick"], T["win2"], .45)) + "".join(line([(1160, y), (1960, y + 18)], mix(T["brick"], T["ink"], .25), 3, 'opacity=".5"') for y in (840, 862, 886))
    for k in range(6):  # roof trusses and high-bay lights
        y = 300 + k * 46
        x0, x1 = 1150 + k * 22, 1960
        inside += line([(x0, y), (x1, y - 80 + k * 12)], T["wall_d"], 5 - k * .5) + line([(x0, y + 24), (x1, y - 50 + k * 12)], T["wall_d"], 4 - k * .4) + "".join(line([(x0 + j * 46, y + (24 if j % 2 else 0) - j * 4), (x0 + j * 46 + 46, y + (0 if j % 2 else 24) - j * 4)], T["wall_d"], 2.4) for j in range(18))
        inside += "".join(poly([(x, y + 34 - (x - 1150) * .06), (x + 70 - k * 6, y + 30 - (x - 1150) * .06), (x + 84 - k * 6, y + 40 - (x - 1150) * .06), (x + 14, y + 44 - (x - 1150) * .06)], "#fffdf2") for x in range(1230 + k * 40, 1900, 210 - k * 14))
    hx, hy = 1610, 640
    inside += line([(hx - 40, 470), (hx + 10, hy - 60)], T["steel"], 6) + line([(hx + 60, 470), (hx + 10, hy - 60)], T["steel"], 6) + rr(hx - 42, hy - 66, 104, 74, 4, "#ffffff", f'stroke="{T["steel"]}" stroke-width="5"') + rect(hx - 10, hy - 34, 40, 30, "none", f'stroke="{T["orange"]}" stroke-width="4"') + ell(hx + 10, hy + 8, 24, 6, "none", f'stroke="{T["orange"]}" stroke-width="5"') + "".join(line([(hx - 13 + j * 9, hy + 10), (hx - 6 + j * 6, hy + 40)], "#ffffff", 2) for j in range(6))
    b += f'<g clip-path="url(#gym)">{inside}</g>'
    b += "".join(seg((G - .02, .55, z), (G - .02, 4.2, z), T["steel"], .06) for z in (2.7, 3.02, 3.36, 3.74, 4.16, 4.64, 5.2)) + "".join(seg((G - .02, y, 2.2), (G - .02, y, 5.25), T["steel"], .06) for y in (.58, 1.3, 2, 2.72, 3.44, 4.16))
    b += glow(1560, 620, 520, .38) + wallpack(G, 3.1, 6.2, 1.7)
    # a ladder at the wall light
    zl = 5.75
    b += "".join(seg((G - .95 + 0, .05, z), (G - .1, 2.75, z), T["yellow"], .055) for z in (zl, zl + .42)) + "".join(seg((G - .95 + .85 * k / 10, .05 + 2.7 * k / 10, zl), (G - .95 + .85 * k / 10, .05 + 2.7 * k / 10, zl + .42), T["yellow"], .04) for k in range(1, 10))
    b += worker(G - .72, 5.7, "climb", up=1.15, face_=1)
    # planting, stones and path lights
    b += poly([P(4.15, .02, 7.2), P(5.2, .02, 7.2), P(5.2, .02, 2.4), P(3.35, .02, 2.4), P(3.5, .02, 4.2)], mix(T["brick_d"], T["ink"], .25))
    b += tree(rng, *P(4.75, 0, 6.9), 300, 120) + tree(rng, *P(1.2, 0, 16), 190) + tree(rng, *P(3.2, 0, 14.5), 220, 90)
    spots = [(*P(rng.uniform(3.9, 5.1), 0, z), 4.2 / z) for z in (6.8, 6.2, 5.6, 5.2, 4.8, 4.4, 4.1, 3.8, 3.5, 3.2)]
    b += tufts(rng, spots, (T["grass_l"], T["grass"], T["leaf"][1]), 70)
    for x, z, w in ((3.75, 5.4, .8), (3.6, 4.0, .75), (3.0, 8.6, .8)):
        a, c = P(x, 0, z), P(x + w, .42, z)
        b += poly([(a[0], a[1]), (a[0] + 6, c[1] + 8), (a[0] + 30, c[1]), (c[0] - 14, c[1] - 5), (c[0], c[1] + 14), (c[0] + 5, a[1])], T["concrete"]) + poly([(a[0] + 6, c[1] + 8), (a[0] + 30, c[1]), (c[0] - 14, c[1] - 5), (c[0], c[1] + 14), (c[0] - 40, c[1] + 18)], mix(T["concrete"], "#ffffff", .35))
    for x, z in ((-1.7, 26), (-1.3, 20), (-.9, 15.5), (-.4, 12), (.1, 9.2), (.55, 7), (1.1, 5.1), (3.15, 3.0)):
        px, py = P(x, .92, z)
        s = 1000 / z
        b += glow(px, P(x, 0, z)[1], s * 1.1, .9, s * .3) + tube([(x, 0, z), (x, .74, z)], .13, T["steel"], T["steel_l"], T["ink"]) + rect(px - s * .065, py, s * .13, s * .18, "#fff3cf") + rect(px - s * .075, py - s * .05, s * .15, s * .06, T["steel"]) + glow(px, py + s * .08, s * .5)
    n = len(lows)
    show(lows + highs, lambda k, i: (((i if i < n else i - n) - k) % 6 < 3) if k < 12 else ((i + k // 2) % 2 == 0) if k < 18 else (i if i < n else i - n) <= (k - 17) * 3,
         lambda x0, x1, y0, y1: x1 < 952 and not any(x0 < b_ and x1 > a_ for a_, b_ in ((436, 508),)) and not (y1 > 600 and x1 > 570))
    for z in (5.1, 7, 9.2, 12, 15.5):
        x = {5.1: 1.1, 7: .55, 9.2: .1, 12: -.4, 15.5: -.9}[z]
        work.bulb(rng, *P(x, .83, z), 60 / z)
    return b


def mine():
    """An underground drift with its cable racks and a junction enclosure."""
    rng = random.Random(3)
    camera(560, 560, 1.7, 900)
    c = T["rock"]
    b = rect(0, 0, W, H, c[0])
    lamps = [(3.05, 3.15, z) for z in (3.1, 6.6, 10.5, 15, 21, 28, 36)]

    def ring(a, z):
        r = 1 + .05 * sin(a * 9 + z * 1.7) + .04 * sin(a * 17 + z * 3.1)
        return (-4.1 * cos(a) * r * (1 if a < pi / 2 else .93), max(0, 4.6 * sin(a) ** .8 * r), z)
    zs = [48, 40, 33, 27.5, 23, 19.5, 16.5, 14, 12, 10.3, 8.9, 7.7, 6.7, 5.8, 5.1, 4.5, 3.95, 3.5, 3.1, 2.75, 2.45, 2.15, 1.85, 1.55]
    n = 26
    jit = {(i, j): (rng.uniform(-.05, .05), rng.uniform(-.12, .12)) for i in range(n + 1) for j in range(len(zs))}

    def pt(i, j):
        a = pi * i / n + (jit[i, j][0] if 0 < i < n else 0)
        x, y, z = ring(max(0, min(pi, a)), zs[j] * (1 + jit[i, j][1] * .25))
        return x, y, z
    for j in range(len(zs) - 1):
        for i in range(n):
            q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
            m = [sum(p[k] for p in q) / 4 for k in range(3)]
            lit = sum(1.5 / (1 + (m[0] - lx) ** 2 * .7 + (m[1] - ly) ** 2 * .55 + (m[2] - lz) ** 2 * .5) for lx, ly, lz in lamps)
            v = min(1, lit) * .95 + .16 + rng.uniform(-.1, .12)
            colour = mix(c[0], c[1], v * 3) if v < .33 else mix(c[1], c[2], (v - .33) * 3) if v < .66 else mix(c[2], c[3], (v - .66) * 2.6)
            for tri in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                shade = mix(colour, c[0] if rng.random() < .5 else c[3], rng.uniform(0, .16))
                b += face(tri, shade, f'stroke="{shade}" stroke-width="1"')
    b += poly([P(-4.2, 0, 48), P(4, 0, 48), P(4, 0, 1.5), P(-4.2, 0, 1.5)], grad((0, mix(c[1], c[2], .4)), (.4, c[1]), (1, mix(c[1], c[0], .5))))
    for _ in range(150):
        z = rng.uniform(1.9, 26)
        x, y = P(rng.uniform(-3.6, 3), 0, z)
        b += ell(x, y, 60 / z * rng.uniform(.6, 2.4), 9 / z * rng.uniform(.5, 1.6), rng.choice((c[0], c[2], c[1])), 'opacity=".5"')
    for lx, ly, lz in lamps[1:]:
        px, py = P(1.2, 0, lz)
        b += glow(px, py + 20, 640 / lz, .55, 230 / lz) + ell(px, py + 10, 300 / lz, 30 / lz, "#ffd592", f'opacity="{.4 * max(.35, T["lamp"])}"')
    b += raw_glow(*P(0, 1.4, 40), 90, "#fff0cf", .7)
    # loader coming up the drift
    x, y = P(-1.7, 0, 11)
    s = 900 / 11 / 100
    b += put(rr(-88, -150, 176, 104, 10, T["yellow"]) + rr(-58, -232, 116, 88, 8, mix(T["yellow"], T["ink"], .25)) + rr(-46, -222, 92, 56, 5, T["glass"]) + rect(-66, -240, 132, 11, T["yellow"]) + rect(-70, -76, 140, 26, T["ink"]) + "".join(rect(-50 + k * 20, -128, 11, 40, mix(T["yellow"], T["ink"], .4)) for k in range(6)) + "".join(rr(k, -96, 44, 98, 14, T["ink"]) + rr(k + 12, -70, 20, 46, 8, T["metal_d"]) for k in (-116, 72)) + "".join(circ(k, -146, 13, "#fffbe6") for k in (-66, 66)), x, y, s * 1.35)
    b += "".join(raw_glow(x + k * s * 1.35, y - 146 * s * 1.35, 120, "#fff3cf", .95) for k in (-66, 66))
    MOTION.append(f'<circle class="ewb-twinkle" style="--d:-2s" cx="{f(x - 40)}" cy="{f(y - 240 * s * 1.35 - 6)}" r="7" fill="#ffb52e"/>')
    # racks and cable along the right wall
    Xr = 3.0
    cab = [(.30, T["orange"], .085), (.12, T["orange"], .085), (-.03, T["ink"], .06), (.44, T["ink"], .06)]
    path_ = [1.5, 2.1, 2.8, 3.6, 4.6, 6, 8, 10.5, 14, 19, 26, 36]
    racks = (24, 17, 12.5, 9.6, 7.6, 6.1, 5, 4.1, 3.35, 2.7, 2.15)
    for z in racks:
        b += box(Xr - .02, Xr + .34, 2.4, 2.46, z, z + .1, T["metal"], T["metal_d"], T["metal_l"])
    for off, col, w in cab:
        pts = [(Xr + .1 - off * .1, 2.53 + off + .035 * sin(z * 2.3), z) for z in path_]
        b += tube(pts, w, col, mix(col, "#ffffff", .55), mix(col, T["ink"], .5))
    for z in racks:
        b += seg((Xr - .02, 2.36, z), (Xr - .02, 3.16, z), T["metal"], .07) + seg((Xr - .03, 2.4, z), (Xr - .03, 3.12, z), T["metal_l"], .018)
    for lx, ly, lz in lamps[::-1]:
        px, py = P(lx - .25, ly, lz)
        q = 900 / lz
        b += glow(px, py + q * .3, q * 1.5, .9, q * 1.1) + box(lx - .5, lx - .12, ly, ly + .11, lz - .2, lz + .25, T["metal_d"], T["metal"], T["metal"]) + flat(ly, lx - .48, lx - .14, lz - .18, lz + .22, "#fffbe9") + raw_glow(px, py, q * .5, "#ffd592", .7)
    # frame, enclosure and flexible conduit
    zc0, zc1 = 2.62, 3.55
    for z in (2.42, 3.75):
        b += seg((2.9, .1, z), (2.9, 2.9, z), T["metal_d"], .11) + seg((2.88, .1, z), (2.88, 2.9, z), T["metal"], .05)
    for y in (.62, 1.0, 1.9):
        b += side(2.88, 2.3, 3.85, y, y + .07, T["metal_d"])
    flex = [bend([(2.66, 1.12, 2.78 + k * .13), (2.66, .66 - k * .1, 2.78 + k * .13), (2.72, .66 - k * .1, 1.5)], .3) for k in range(5)]
    for r in flex:
        b += tube(r, .062)
        for a_, b_ in zip(r, r[1:]):
            for t in [q / 7 for q in range(7)]:
                p = [a_[k] + (b_[k] - a_[k]) * t for k in range(3)]
                px, py = P(*p)
                b += circ(px, py, 900 * .034 / p[2], "none", f'stroke="{T["pipe_d"]}" stroke-width="1.6" opacity=".55"')
        run(r[::-1], 5)
    b += cabinet(2.5, 2.88, 1.1, 2.18, zc0, zc1, 2, True) + glow(*P(2.5, 1.9, 3.1), 330, .35)
    for off in (.3, .12):
        run([(Xr + .1 - off * .1, 2.53 + off + .035 * sin(z * 2.3), z) for z in path_][::-1], 7)
    b += "".join(poly([(px + r * cos(a) * rng.uniform(.7, 1.1), py + r * .55 * sin(a) * rng.uniform(.7, 1.1)) for a in [q * pi / 3 for q in range(6)]], rng.choice(c[1:])) for px, py, r in ((*P(rng.uniform(2.4, 3.2), 0, z), rng.uniform(30, 90) / z) for z in [rng.uniform(2, 11) for _ in range(90)]))
    b += worker(1.72, 3.35, "work", face_=1)
    return b


def nuclear():
    """A generating station across the water at last light."""
    rng = random.Random(4)
    camera(250, 640, 2.2)
    b = sky(640, 60, (12, 21)) + treeline(rng, 640, -20, 560, (12, 34), 6)
    wires = [lattice(x, y, h, "#000", .9)[1][:6] for x, y, h in ((92, 648, 96), (190, 650, 172), (342, 654, 300))]
    for (x, y, h), c in zip(((92, 648, 96), (190, 650, 172), (342, 654, 300)), (mix(T["steel"], T["hill"], .5), mix(T["steel"], T["hill"], .25), T["steel"])):
        b += lattice(x, y, h, c, .9)[0]
    end = [(566 + k * 8, 572 - k) for k in range(6)]
    for i in range(6):
        r = []
        for p, q, s in ((wires[0], wires[1], 14), (wires[1], wires[2], 24)):
            sg = sag(p[i], q[i], s)
            b += line(sg, T["steel"], 1.3)
            r += sg[::4]
        sg = sag(wires[2][i], end[i], 18)
        b += line(sg, T["steel"], 1.6)
        work.pulse((r + sg[::4])[::-1])
    for k in range(5):  # switchyard
        x = 378 + k * 46
        b += line([(x, 656), (x, 566)], T["steel"], 4) + line([(x - 6, 566), (x + 52, 566)], T["steel"], 4) + "".join(line([(x + 10 + j * 14, 566), (x + 10 + j * 14, 590)], T["porcelain"], 4) for j in range(3)) + rect(x + 6, 626, 30, 30, T["metal_d"]) + glow(x + 22, 640, 60, .8)

    def dome(cx, w, top, base, cap):
        g = grad((0, T["concrete"]), (.3, mix(T["concrete"], T["concrete_d"], .25)), (1, mix(T["concrete_d"], T["ink"], .25)), x=1, y=0)
        o = rect(cx - w / 2, top, w, base - top, g) + f'<path d="M{cx - w / 2} {top + 1}Q{cx - w * .3} {top - cap} {cx} {top - cap}Q{cx + w * .3} {top - cap} {cx + w / 2} {top + 1}Z" fill="{g}"/>' + rect(cx - w / 2 - 4, top - 3, w + 8, 20, mix(T["concrete"], "#ffffff", .15))
        o += "".join(line([(cx - w / 2 + w * k, top + 18), (cx - w / 2 + w * k, base)], T["concrete_d"], 2.4, 'opacity=".55"') for k in (.08, .22, .42, .62, .8, .93)) + "".join(line([(cx - w / 2, y), (cx + w / 2, y)], T["concrete_d"], 1.4, 'opacity=".4"') for y in range(int(top) + 50, int(base), 34))
        o += line([(cx, top - cap), (cx, top - cap - 38)], T["steel"], 4)
        work.beacon(cx, top - cap - 40, 6)
        return o
    b += dome(930, 270, 425, 640, 44) + dome(1455, 450, 262, 640, 64)
    X, Z = 12.2, 15.5
    TOP = 4.7
    b += side(X, Z, 58, 0, TOP, grad((0, T["wall"]), (1, T["wall_d"]), x=1, y=0)) + "".join(line([P(X, 0, z), P(X, TOP, z)], T["steel"], 1.4, 'opacity=".45"') for z in [Z * 1.035 ** k for k in range(38)]) + side(X, Z, 58, TOP - .25, TOP + .15, T["metal_d"])
    b += front(Z, X, 22, 0, TOP, T["wall_d"]) + "".join(line([P(x, 0, Z), P(x, TOP, Z)], T["steel"], 1.4, 'opacity=".45"') for x in [12.2 + k * .5 for k in range(20)])
    win = wall_windows(X, Z + .4, 54, 26, 2.35, 3.05, .06)
    b += panes(win, rng)
    b += rect(1290, 520, 640, 130, grad((0, mix(T["concrete"], T["concrete_d"], .4)), (1, T["concrete_d"]))) + rect(1284, 512, 650, 12, T["metal_d"]) + rect(1700, 372, 230, 290, mix(T["concrete_d"], T["concrete"], .3)) + rect(1694, 364, 236, 12, T["metal_d"])
    side_ = [[(x, y), (x + 62, y), (x + 62, y + 30), (x, y + 30)] for y in (402, 452, 532) for x in (1722, 1800)] + [[(1330 + k * 46, 536), (1366 + k * 46, 536), (1366 + k * 46, 560), (1330 + k * 46, 560)] for k in range(7)]
    b += panes(side_, rng) + rect(1130, 580, 330, 72, T["metal"]) + rect(1124, 573, 342, 10, T["metal_l"]) + "".join(line([(1130 + k * 22, 584), (1130 + k * 22, 652)], T["metal_d"], 2, 'opacity=".6"') for k in range(15))
    for k in range(2):  # steam lines
        r = 26
        p = [(1590 + k * 34, 520), (1590 + k * 34, 430), (1624 + k * 34, 412)]
        b += line(p, T["pipe_d"], r, 'stroke-linejoin="round"') + line(p, T["pipe"], r - 7, 'stroke-linejoin="round"') + line([(x - 5, y) for x, y in p[:2]], T["pipe_l"], 4)
    b += rect(655, 536, 20, 40, T["metal_d"]) + raw_glow(690, 440, 90, "#ffffff", .32, 80) + raw_glow(720, 380, 100, "#ffffff", .22, 90)
    for x in (700, 830, 962, 1090, 1250, 1500, 1680, 1860):
        y = 588
        b += line([(x, 654), (x, y)], T["steel"], 4) + glow(x, y, 120) + glow(x, 650, 130, .6, 40) + circ(x, y, 5, "#fff6da")
    b += rect(0, 654, W, 18, mix(T["concrete_d"], T["ink"], .35)) + "".join(poly([(x, 684), (x + 8, 662 + rng.uniform(-3, 4)), (x + 26, 658 + rng.uniform(-3, 4)), (x + 38, 684)], rng.choice((T["concrete_d"], mix(T["concrete_d"], T["ink"], .3), T["concrete"]))) for x in range(-10, W, 22))
    b += rect(0, 682, W, H - 682, grad((0, T["water"][0]), (1, T["water"][1])))
    for x in (240, 320, 410, 470, 560, 700, 830, 962, 1090, 1250):
        b += glow(x, 800, 26, .9, 130) + glow(x, 740, 60, .4, 50)
        for _ in range(12):
            y = rng.uniform(690, 930)
            b += line([(x - rng.uniform(6, 24), y), (x + rng.uniform(6, 24), y)], "#ffdf9f", 2.4, f'opacity="{.55 * max(.12, T["lamp"]):.2f}"')
    b += "".join(line([(x, y), (x + rng.uniform(30, 120), y)], "#ffffff", 1.6, f'opacity="{rng.uniform(.06, .2):.2f}"') for x, y in ((rng.uniform(0, W), 690 + 390 * rng.random() ** 1.5) for _ in range(120)))
    # boulders in front
    for k in range(88):
        t = (k / 88) ** 1.1
        y = 760 + 340 * t
        x = rng.uniform(1300 - 640 * t ** .8, W + 60)
        s = 34 + 96 * t
        pts = [(x + s * cos(a) * rng.uniform(.85, 1.15), y + s * .52 * sin(a) * rng.uniform(.85, 1.1)) for a in [q * pi / 4 for q in range(8)]]
        g = rng.uniform(-.1, .25)
        b += poly(pts, mix(T["concrete_d"], T["ink"], .3 + g)) + poly([pts[4], pts[5], pts[6], pts[7], (x + s * .3, y - s * .1), (x - s * .4, y - s * .06)], mix(T["concrete"], T["concrete_d"], .35 + g))
    b += tufts(rng, [(rng.uniform(1480, 1920), rng.uniform(760, 850), 1.2) for _ in range(30)], (T["trees2"], T["grass"], T["grass_l"], T["trees"]), 52)
    show(win + side_, lambda k, i: (i - k) % 8 < 5 if i < len(win) else (i + k // 4) % 3 != 0,
         lambda x0, x1, y0, y1: not any(x0 - 4 < x < x1 + 4 for x in (700, 830, 962)) or y1 < 580)
    x = 1010
    for dx, pose, fc in ((0, "work", 1), (78, "stand", -1)) if work.PEOPLE else ():
        h = 128
        b += put(work.worker(0, 0, h, pose, fc, T["ink"]), x + dx, 892 if dx == 0 else 890) + f'<path d="M{x + dx - 8 + 5 * fc} {892 - h * .936}a8 8 0 0 1 16 0z" fill="{T["yellow"]}"/>' + line([(x + dx - 10, 892 - h * .6), (x + dx + 10, 892 - h * .6)], T["yellow"], 4)
    return b


def dish(r):
    face_, rim, back = T["dish"]
    e = r * .36
    o = f'<path d="M{f(-r)} 0C{f(-r * .74)} {f(r * .66)} {f(r * .74)} {f(r * .66)} {f(r)} 0Z" fill="{back}"/>'
    ribs = [(-1 + .2 * k) for k in range(11)]
    under = lambda k, s: (r * k * (1 - .12 * s), e * .9 * (1 - k * k) ** .5 + r * (.17 * (1 - k * k)) * s)
    o += "".join(line([under(k, 0), under(k * .9, 1)], rim, r * .016) for k in ribs) + "".join(line([under(a, s), under(c_, 1 - s)], rim, r * .01) for a, c_ in zip(ribs, ribs[1:]) for s in (0, 1)) + line([under(k * .9, 1) for k in ribs], rim, r * .016)
    o += rr(-r * .2, r * .3, r * .4, r * .2, 6, rim)
    o += ell(0, 0, r, e, grad((0, face_), (.55, mix(face_, rim, .35)), (1, rim), x=1, y=.4), f'stroke="{face_}" stroke-width="{f(r * .022)}"') + "".join(line([(r * .16 * cos(a), e * .16 * sin(a) + e * .08), (r * cos(a), e * sin(a))], back, r * .004, 'opacity=".45"') for a in [k * pi / 10 for k in range(20)]) + ell(0, e * .04, r * .6, e * .6, "none", f'stroke="{back}" stroke-width="{f(r * .005)}" opacity=".45"')
    tip = -r * .72
    o += rr(-r * .05, -r * .06, r * .1, r * .1, 4, rim) + line([(0, 0), (0, tip)], rim, r * .035) + "".join(line([(r * .84 * cos(a), e * .84 * sin(a)), (0, tip)], face_, r * .026) for a in (.3, 2.6, 4.6)) + rr(-r * .075, tip - r * .13, r * .15, r * .19, r * .03, face_) + rect(-r * .075, tip - r * .01, r * .15, r * .03, back)
    return o


def satellite():
    """An earth station in the north, with its conduit racks along the shelter."""
    rng = random.Random(5)
    camera(330, 772, 1.7)
    b = sky(772, 130, (61, 21)) + treeline(rng, 772, -20, W + 20, (46, 150))
    b += rect(0, 784, W, H, grad((0, T["gravel"]), (1, T["gravel_d"]))) + "".join(circ(rng.uniform(0, W), y, 1 + 4 * (y - 784) / 296, rng.choice((T["gravel_d"], T["concrete"], T["gravel"])), 'opacity=".7"') for y in [790 + 290 * rng.random() ** .8 for _ in range(900)])
    b += "".join(f'<path d="M{x} {y}Q{x + w * .3} {y - h} {x + w * .6} {y - h * .5}T{x + w} {y}Q{x + w * .5} {y + h} {x} {y}Z" fill="{T["snow"]}"/>' for x, y, w, h in ((-80, 830, 560, 30), (-60, 900, 330, 34), (330, 806, 420, 10), (380, 960, 190, 14), (-40, 1000, 260, 30), (900, 812, 300, 8)))
    turn = -36

    def station(x, y, r, k):
        cx, cy = x - r * .24, y - r * 1.45
        a = turn * pi / 180
        g = grad((0, T["dish"][0]), (.5, mix(T["dish"][0], T["dish"][1], .6)), (1, T["dish"][2]), x=1, y=0)
        o = ell(x, y + r * .02, r * .72, r * .07, T["ink"], 'opacity=".35"') + poly([(x - r * .52, y), (x + r * .5, y), (x + r * .5, y - r * .1), (x - r * .52, y - r * .1)], T["concrete"]) + rect(x - r * .52, y - r * .1, r * 1.02, r * .02, mix(T["concrete"], "#ffffff", .4))
        o += rect(x - r * .2, y - r * .78, r * .4, r * .68, g) + rect(x - r * .27, y - r * .2, r * .54, r * .1, g) + rect(x - r * .24, y - r * .56, r * .48, r * .03, T["dish"][2]) + rr(x - r * .27, y - r * 1.0, r * .54, r * .24, 6, g) + rr(x - r * .44, y - r * .52, r * .2, r * .3, 4, T["metal"]) + rect(x - r * .4, y - r * .47, r * .05, r * .04, "#6fe0ae")
        o += put(dish(r), cx, cy, 1, turn)
        tip = lambda q: (cx + q * r * sin(a), cy - q * r * cos(a))
        work.beacon(*tip(.9), max(3, r * .016))
        for j in range(3):
            px, py = tip(1.12 + j * .24)
            w = r * (.18 + .1 * j)
            MOTION.append(f'<path class="ewb-signal" style="--k:{j}" transform="rotate({turn} {f(px)} {f(py)})" d="M{f(px - w)} {f(py + w * .34)}Q{f(px)} {f(py - w * .5)} {f(px + w)} {f(py + w * .34)}" stroke-width="{f(max(2.5, r * .016))}"/>')
        return o + glow(x, y - r * .4, r * .8, .5)
    b += station(690, 800, 92, 0) + station(850, 818, 150, 1)
    X, z0, z1 = 5.4, 3.3, 7.6
    b += side(X, z0, z1, 0, 3.0, grad((0, T["wall_d"]), (.4, T["wall_l"]), (1, T["wall"]), x=1, y=0)) + "".join(line([P(X, 0, z), P(X, 3, z)], T["metal_d"], 2, 'opacity=".5"') for z in [z0 + k * .16 for k in range(27)]) + side(X, z0, z1, 2.92, 3.12, T["steel"]) + side(X, z0, z1, 0, .12, T["concrete_d"])
    b += wallpack(X, 2.35, 4.1) + wallpack(X, 2.3, 6.3, 1.3)
    b += "".join(seg((3.2 - .001, 0, z), (3.2, 1.0, z), T["metal_d"], .06) for z in (9.5, 11)) + "".join(tube([(X - .1, .35 + k * .1, 6.9), (3.0, .35 + k * .1, 9.6)], .06) for k in range(3))
    runs = [bend([(X - .1, 1.75 + k * .11, 7.2), (X - .1, 1.75 + k * .11, 5.2 - k * .14), (X - .1, .45 + k * .11, 5.2 - k * .14), (X - .1, .45 + k * .11, 7.0)], .26) for k in range(4)]
    runs += [bend([(X - .1, 1.6, 4.3 + k * .14), (X - .1, 2.05 + k * .12, 4.3 + k * .14), (X - .1, 2.05 + k * .12, 5.9)], .24) for k in range(3)]
    for r in runs:
        b += tube(r, .07)
    b += cabinet(X - .3, X, .75, 1.6, 4.45, 4.85, 1, True) + cabinet(X - .36, X, .7, 1.7, 3.68, 4.38, 2) + "".join(tube([(X - .12, .7, 3.76 + k * .16), (X - .12, .05, 3.76 + k * .16)], .06) for k in range(4))
    b += station(1290, 958, 372, 2) + worker(4.35, 5.5, "work", face_=1)
    front_ = [(x, 1040 + 14 * sin(x / 70)) for x in range(-20, 260, 20)]
    b += forest(rng, front_, 60, 170, T["trees2"], 48, -30, 200)
    for r in runs[4:]:
        run([p for p in r if p[2] < 5.1][::-1], 5)
    return b


def highrise():
    """On an upper floor at last light: conduit racks, cable tray and the city beyond."""
    rng = random.Random(6)
    camera(880, 700, 1.6, 1000, -1.25)
    b = sky(760, 150, (18, 27))
    for low, high, c, seed, lit in ((30, 90, mix(T["hill"], T["steel"], .2), 3, .1), (50, 190, mix(T["steel"], T["hill"], .35), 5, .4)):
        r2, x = random.Random(seed), -10
        while x < 760:
            w = r2.uniform(26, 62)
            h = r2.uniform(low, high)
            b += rect(x, 800 - h, w, h + 60, c) + "".join(rect(x + 5 + i * 8, 808 - h + j * 11, 4.4, 5, T["win2"], f'opacity="{r2.uniform(.5, 1):.2f}"') for i in range(int((w - 8) / 8)) for j in range(int(h / 11)) if r2.random() < lit)
            x += w * r2.uniform(.85, 1.2)
    b += line([(372, 800), (372, 560)], T["steel"], 9) + line([(372, 560), (372, 500)], T["steel"], 3.4) + ell(372, 600, 19, 11, T["steel"]) + ell(372, 597, 19, 4, T["win"])  # a broadcast tower
    work.beacon(372, 498, 4)
    b += rect(0, 800, 900, 300, grad((0, T["trees2"]), (1, T["ink"]))) + "".join(circ(rng.uniform(0, 800), rng.uniform(808, 1000), rng.uniform(1, 2.6), T["win2"], f'opacity="{rng.uniform(.2, .9):.2f}"') for _ in range(260))
    # the next tower, still going up
    tx, fl = 430, []
    for k in range(7):
        y = 860 - k * 62
        b += rect(tx, y - 62, 268, 62, mix(T["concrete_d"], T["ink"], .45)) + "".join(rect(tx + 14 + j * 62, y - 62, 11, 62, T["concrete_d"]) for j in range(5)) + rect(tx - 8, y - 66, 286, 11, T["concrete"]) + line([(tx - 8, y - 78), (tx + 278, y - 78)], T["orange"], 2, 'opacity=".8"')
        for j in range(4):
            fl.append([(tx + 28 + j * 62, y - 52), (tx + 72 + j * 62, y - 52), (tx + 72 + j * 62, y - 4), (tx + 28 + j * 62, y - 4)])
            if rng.random() < .8:
                b += glow(tx + 50 + j * 62, y - 40, 60, .9) + circ(tx + 50 + j * 62, y - 46, 3.4, "#fff6da")
    b += rect(tx + 200, 290, 86, 600, grad((0, T["concrete"]), (1, T["concrete_d"]), x=1, y=0)) + "".join(line([(tx + 200, y), (tx + 286, y)], T["concrete_d"], 2) for y in range(320, 860, 48))
    cx = 520
    b += work.truss(cx, 430, cx, 130, 10, 10, T["steel"], 15, 3.8) + line([(cx - 150, 134), (cx + 330, 62)], T["orange"], 7) + line([(cx - 150, 120), (cx + 330, 48)], T["orange"], 3) + "".join(line([(cx - 150 + k * 20, 134 - k * 3), (cx - 140 + k * 20, 118 - k * 3)], T["orange"], 2) for k in range(24)) + line([(cx - 140, 126), (cx, 62), (cx + 230, 76)], T["steel"], 2.4) + line([(cx, 126), (cx, 62)], T["steel"], 5) + rect(cx - 154, 134, 40, 34, T["concrete_d"]) + rect(cx + 8, 112, 26, 28, T["yellow"]) + line([(cx + 180, 88), (cx + 180, 190)], T["ink"], 2)
    work.beacon(cx, 56, 5), work.beacon(cx - 150, 116, 4)
    # our floor: slab, soffit, columns
    E, CEIL = .3, 3.35
    b += poly([P(E, 0, 26), P(45, 0, 26), P(14, 0, 1.4), P(E, 0, 1.4)], grad((0, mix(T["floor"], T["win2"], .3 * T["lamp"])), (.5, T["floor"]), (1, mix(T["floor"], T["ink"], .3))))
    b += front(26, E, 45, 0, CEIL, mix(T["concrete_d"], T["ink"], .25)) + poly([P(E, CEIL, 26), P(45, CEIL, 26), P(16, CEIL, 1.4), P(E, CEIL, 1.4)], grad((0, mix(T["ceil"], T["ink"], .35)), (.6, T["ceil"]), (1, mix(T["ceil"], T["win2"], .2 * T["lamp"]))))
    b += "".join(line([P(E, CEIL, z), P(16, CEIL, z)], mix(T["ceil"], T["ink"], .4), 2, 'opacity=".5"') for z in (2, 2.8, 4, 6, 9, 14)) + "".join(line([P(x, CEIL, 1.5), P(x, CEIL, 26)], mix(T["ceil"], T["ink"], .4), 1.6, 'opacity=".35"') for x in (2.2, 4.4, 6.6, 9))
    for x0, z in ((7.4, 13), (6.4, 8)):  # stud walls
        b += "".join(seg((x0 + k * .42, 0, z), (x0 + k * .42, CEIL, z), T["metal"] if k % 2 else T["metal_l"], .07) for k in range(12)) + front(z, x0, x0 + 5, 0, .08, T["metal_d"]) + front(z, x0, x0 + 5, CEIL - .1, CEIL, T["metal_d"])
    bulbs = [(5.7, 2.75, z) for z in (4.2, 6.4, 9.6, 14.5)]
    for x, y, z in bulbs[::-1]:
        px, py = P(x, y, z)
        q = 1000 / z
        b += glow(px, py, q * 1.9, .85, q * 1.3) + glow(*P(x, 0, z), q * 1.8, .5, q * .4) + line([P(x, CEIL, z), (px, py)], T["ink"], 2) + rect(px - q * .04, py - q * .08, q * .08, q * .1, T["ink"]) + circ(px, py + q * .09, q * .085, "#fff3cf") + raw_glow(px, py + q * .09, q * .3, "#ffe2a3", .9) + "".join(ell(px, py + q * .09, q * .1 * k, q * .11, "none", f'stroke="{T["orange"]}" stroke-width="{f(max(1.4, q * .008))}"') for k in (.25, .75, 1))
        work.bulb(rng, px, py + q * .09, q * .07)
    # cable tray and conduit rack overhead
    for z in (22, 16, 12, 9, 7, 5.6, 4.5, 3.6, 2.9, 2.35, 1.95):
        b += "".join(seg((x, CEIL, z), (x, 2.98, z), T["metal_d"], .022) for x in (3.85, 4.9)) + front(z, 3.8, 4.95, 2.94, 2.99, T["metal"])
    tray = [1.5, 1.9, 2.4, 3.1, 4, 5.4, 7.5, 11, 16, 24]
    for k in range(9):
        col = (T["ink"], "#2c4f9e", T["ink"], "#2c4f9e", "#2c4f9e", T["ink"], T["ink"], "#2c4f9e", T["ink"])[k]
        b += tube([(3.98 + k * .1, 3.05 + .02 * sin(k * 3 + z), z) for z in tray], .075, col, mix(col, "#ffffff", .4), mix(col, "#000000", .3))
    for z in [1.6 * 1.13 ** k for k in range(22)]:
        b += front(z, 3.85, 4.92, 2.985, 3.03, T["metal_l"])
    b += "".join(face([(x, y, 1.5) for y in (2.98, 3.14)] + [(x, y, 24) for y in (3.14, 2.98)], T["metal"]) for x in (3.85, 4.92))
    pipes = [bend([(1.72 + k * .16, 3.12, 1.45), (1.72 + k * .16, 3.12, 9.5 + k * .25), (3.7, 3.12, 9.5 + k * .25 + .2)], .7) for k in range(7)]
    for r in pipes:
        b += tube(r, .082)
    for z in (7.4, 5.4, 4, 3, 2.25):
        b += front(z, 1.6, 2.8, 2.98, 3.06, T["metal_d"]) + front(z, 1.6, 2.8, 3.035, 3.06, T["metal_l"]) + "".join(seg((x, CEIL, z), (x, 3, z), T["metal_d"], .022) for x in (1.62, 2.78))
    b += box(3.05, 3.55, 2.7, 3.1, 3.05, 3.6, T["metal"], T["metal_l"], T["metal_d"]) + tube(bend([(2.84, 3.12, 2.6), (2.84, 3.12, 3.3), (3.1, 2.95, 3.3)], .2), .07)
    b += box(.5, 1.15, 0, CEIL, 7.6, 8.3, T["concrete"], T["concrete_d"], T["concrete"]) + box(.5, 1.1, 0, CEIL, 14.6, 15.2, T["concrete"], T["concrete_d"], T["concrete"])
    # guardrail along the open edge
    rail = [1.5, 2, 2.7, 3.7, 5.2, 7.6, 12, 26]
    ex = lambda z: E
    b += "".join(line([P(ex(z0), y, z0), P(ex(z1), y, z1)], T["orange"], 1.5, 'opacity=".75"') for z0, z1 in zip(rail, rail[1:]) for y in (.2, .35, .5, .65, .8, .95)) + "".join(seg((ex(z0), y, z0), (ex(z1), y, z1), T["brick"], w) for z0, z1 in zip(rail, rail[1:]) for y, w in ((1.07, .1), (.55, .07), (.06, .12)))
    b += "".join(seg((ex(z), 0, z), (ex(z), 1.12, z), T["brick_d"], .09) for z in rail[1:-1])
    b += box(5.2, 6.7, .12, .55, 4.3, 5.6, T["metal"], T["metal_l"], T["metal_l"]) + "".join(front(4.3, 5.25 + i * .18, 5.38 + i * .18, .15 + j * .13, .25 + j * .13, T["steel"]) for i in range(8) for j in range(3)) + "".join(box(x, x + .15, 0, .12, 4.3, 5.6, T["brick"], T["brick_d"], T["brick"]) for x in (5.3, 5.9, 6.45))
    # electrician at the pull box
    lx, lz = 2.95, 3.65
    b += "".join(seg((lx - .42 + s * .0, 0, lz + dz), (lx + .02, 1.75, lz + dz), T["yellow"], .055) for s, dz in ((0, 0), (0, .4))) + seg((lx + .5, 0, lz + .2), (lx + .06, 1.75, lz + .2), T["orange"], .045) + "".join(seg((lx - .42 + .44 * k / 6, 1.75 * k / 6, lz), (lx - .42 + .44 * k / 6, 1.75 * k / 6, lz + .4), T["yellow"], .06) for k in range(1, 7))
    b += worker(lx - .12, 3.62, "up", up=.95, face_=1)
    for r in pipes[::2]:
        run(r[::-1], 6)
    run([(4.4, 3.06, z) for z in tray][::-1], 7)
    show(fl, lambda k, i: i // 4 <= k // 2 if k < 14 else (i // 4 + i % 4 + k) % 4 < 2,
         lambda x0, x1, y0, y1: x1 < tx + 200 and y1 < 800)
    return b


def substation():
    """The substation behind its fence, lit for the night."""
    rng = random.Random(7)
    b = sky(690, 330, (3, 9)) + treeline(rng, 690, -20, W + 20, (34, 96))
    b += rect(0, 704, W, H, grad((0, T["gravel"]), (1, T["gravel_d"]))) + "".join(circ(rng.uniform(0, W), y, 1 + 3.4 * (y - 704) / 376, rng.choice((T["gravel_d"], T["concrete"], T["gravel"])), 'opacity=".6"') for y in [712 + 368 * rng.random() for _ in range(900)])

    def mast(x, y, h, w, lw, c, hi):
        """A lattice column, lit on its left."""
        n = max(5, int(h / (w * 1.5)))
        o = ""
        for k in range(n):
            a, z = y - h * k / n, y - h * (k + 1) / n
            wa, wz = w / 2 * (1 - .28 * k / n), w / 2 * (1 - .28 * (k + 1) / n)
            o += line([(x - wa, a), (x + wz, z)], c, lw * .7) + line([(x + wa, a), (x - wz, z)], c, lw * .7) + line([(x - wz, z), (x + wz, z)], c, lw * .7)
        return o + line([(x + w / 2, y), (x + w * .36, y - h)], c, lw * 1.5) + line([(x - w / 2, y), (x - w * .36, y - h)], hi, lw * 1.6) + poly([(x - w * .36, y - h), (x + w * .36, y - h), (x, y - h - w * 1.7)], "none", f'stroke="{c}" stroke-width="{f(lw)}"') + rect(x - w * .8, y - 4, w * 1.6, w * .42, T["concrete"])

    def beam(x0, y0, x1, y1, dp, lw, c, hi):
        n = max(6, int(hypot(x1 - x0, y1 - y0) / dp))
        q = lambda t, s: (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + s * dp)
        return "".join(line([q(k / n, k % 2), q((k + 1) / n, 1 - k % 2)], c, lw * .7) for k in range(n)) + line([q(0, 1), q(1, 1)], c, lw * 1.4) + line([q(0, 0), q(1, 0)], hi, lw * 1.4)

    def insulator(x, y, n, w, colour=None):
        c = colour or T["porcelain"]
        return line([(x, y), (x, y + n * w * .42)], c, w * .4) + "".join(ell(x, y + (k + .5) * w * .42, w * .5, w * .16, mix(c, "#ffffff", .12 if k % 2 else 0)) for k in range(n)), (x, y + n * w * .42)
    far, hi_far = mix(T["steel"], T["hill"], .25), mix(T["steel_l"], T["hill"], .25)
    b += mast(400, 716, 230, 22, 2, far, hi_far) + mast(505, 716, 222, 22, 2, far, hi_far) + beam(400, 486, 820, 516, 15, 2, far, hi_far)
    for x in (560, 610, 660, 710, 760):
        o, e = insulator(x, 512, 7, 9)
        b += o + line([(x, e[1]), (x + 24, 560)], far, 1.6)
    b += "".join(rect(x, 548, 100, 8, T["metal"]) + mast(x + 20, 712, 150, 16, 1.7, far, hi_far) + mast(x + 80, 712, 150, 16, 1.7, far, hi_far) for x in (570, 1010, 1130)) + glow(760, 690, 420, .7, 90)
    steel, hi = T["steel"], T["steel_l"]
    b += mast(800, 728, 370, 34, 3, steel, hi) + mast(1130, 726, 360, 32, 3, steel, hi) + mast(985, 722, 330, 26, 2.6, far, hi_far) + beam(800, 392, 1130, 432, 24, 3, steel, hi) + beam(800, 350, 1300, 268, 14, 2.4, steel, hi)
    # instrument transformers
    tops = []
    for x in (905, 1002, 1088):
        b += rect(x - 32, 716, 64, 42, T["concrete"]) + rect(x - 40, 756, 80, 10, T["concrete_d"]) + rect(x - 14, 680, 28, 40, T["metal_d"]) + rr(x - 40, 632, 80, 52, 4, grad((0, T["metal_l"]), (1, T["metal_d"]), x=1, y=0)) + rr(x - 20, 556, 40, 78, 8, T["metal"]) + "".join(ell(x, 566 + k * 13, 24, 5, T["metal_l"]) for k in range(6))
        o, _ = insulator(x, 462, 13, 32)
        b += o + rr(x - 13, 448, 26, 16, 5, T["metal_l"])
        tops.append((x, 446))
    for x, y in tops:
        w = sag((x, y), (x + 60, 446 - 20), -14)
        b += line(w, T["ink"], 2.6)
    b += "".join(line([(x0, y0), (x1, y1)], T["pipe_d"], 9) + line([(x0, y0 - 2), (x1, y1 - 2)], T["pipe"], 5) for x0, y0, x1, y1 in ((880, 386, 1420, 288), (900, 420, 1500, 330)))
    for x, y in ((760, 512), (1905, 402)):
        b += line([(x, 730), (x, y)], T["metal"], 6) + glow(x, y, 230) + "".join(ell(x + k, y, 14, 5, "#fff6da") for k in (-16, 16))
        b += glow(x, 740, 380, .6, 70)
    # big gantry at the right
    b += mast(1372, 862, 768, 84, 6, steel, hi) + mast(1815, 760, 520, 58, 4.4, steel, hi) + beam(1372, 176, 1850, 302, 40, 5, steel, hi) + beam(1330, 96, 1960, -30, 34, 5, steel, hi)
    drops = []
    for x in (1452, 1540, 1615, 1700):
        o, e = insulator(x, 214 + (x - 1372) * .264, 9, 26)
        b += o
        drops.append(e)
    for x in (1500, 1660, 1790):
        o, e = insulator(x, 62 - (x - 1500) * .2 + 36, 9, 26)
        b += o + line(sag(e, (1990, e[1] + 10), 40), T["ink"], 3.4)
    # transformer
    tx, ty = 1660, 862
    b += rect(tx - 230, ty - 24, 520, 34, T["concrete"]) + rect(tx - 230, ty + 8, 520, 16, T["concrete_d"]) + ell(tx, ty - 18, 250, 14, T["ink"], 'opacity=".35"')
    b += rect(tx - 176, ty - 300, 392, 276, grad((0, T["metal_l"]), (.35, T["metal"]), (1, T["metal_d"]), x=1, y=0)) + rect(tx - 190, ty - 314, 420, 18, T["metal"]) + rect(tx - 190, ty - 314, 420, 5, T["metal_l"])
    for x0, n in ((tx - 200, 13), (tx + 120, 13)):
        b += rect(x0 - 4, ty - 268, n * 12 + 4, 226, T["metal_d"]) + "".join(rect(x0 + k * 12, ty - 272, 8, 232, grad((0, T["metal"]), (1, T["metal_d"]))) + rect(x0 + k * 12, ty - 272, 2, 232, T["metal_l"]) for k in range(n)) + rect(x0 - 8, ty - 278, n * 12 + 12, 10, T["metal_l"]) + rect(x0 - 8, ty - 44, n * 12 + 12, 9, T["metal_d"])
    b += cabinet_front(tx - 24, ty - 164, 96, 116) + "".join(rect(tx - 10 + k * 22, ty - 48, 9, 26, T["pipe"]) for k in range(4))
    ends = []
    for k, x in enumerate((tx - 130, tx - 58, tx + 10)):
        b += rr(x - 20, ty - 336, 40, 26, 5, T["metal"])
        o, _ = insulator(x, ty - 432, 9, 38 - k)
        b += o + rr(x - 9, ty - 448, 18, 18, 4, T["metal_l"])
        ends.append((x, ty - 448))
    b += "".join(line([(x, ty - 312), (x, ty - 380)], T["metal_d"], 9) for x in (tx + 76, tx + 176)) + rr(tx + 40, ty - 452, 178, 80, 38, grad((0, T["metal_l"]), (.5, T["metal"]), (1, T["metal_d"]))) + ell(tx + 60, ty - 412, 20, 39, T["metal_l"]) + rect(tx + 116, ty - 474, 34, 26, T["metal"])
    for e, d_ in zip(ends, drops):
        w = sag(d_, e, -26)
        b += line(w, T["ink"], 4)
        run_ = [(p[0], p[1]) for p in w[::4]]
        work.pulse(sag((900, 422), (1420, 334), 0)[::8] + [d_] + run_, 6)
    lampx, lampy = 1318, 196
    b += line([(1340, 150), (1318, 168)], T["steel"], 7) + rr(1286, 168, 62, 24, 8, T["steel"]) + ell(lampx, lampy - 2, 28, 8, "#fff6da") + glow(lampx, lampy, 200, .9) + glow(lampx, lampy + 330, 420, .22, 480)
    work.beacon(1372, -60, 1), work.beacon(800, 296, 5), work.beacon(1130, 304, 5), work.beacon(400, 446, 3.4)
    camera(420, 690)
    # crew inside the fence
    h = 178
    for x, y, pose, fc in ((1552, 884, "work", 1), (1230, 838, "stand", 1)) if work.PEOPLE else ():
        b += put(work.worker(0, 0, h, pose, fc, T["ink"]), x, y) + "".join(line([(x + k * 9, y - h * .78), (x + k * 8, y - h * .56)], T["yellow"], 4) for k in (-1, 1)) + line([(x - 15, y - h * .6), (x + 14, y - h * .6)], T["yellow"], 4.6) + f'<path d="M{x - 11 + 5 * fc} {f(y - h * .936)}a11 11 0 0 1 23 0z" fill="{T["yellow"]}"/>'
    # chain-link fence and grass
    top = lambda x: 752 + x * .012
    mesh = "".join(line([(x, top(x) + 4), (x + 210, 976)], T["metal"], 1) + line([(x + 210, top(x) + 4), (x, 976)], T["metal"], 1) for x in range(-220, W, 15))
    b += f'<g opacity=".42">{mesh}</g>' + line([(0, top(0)), (W, top(W))], T["metal_l"], 5) + "".join(line([(x, 984), (x, top(x) - 4)], T["metal_d"], 9) + line([(x - 2, 984), (x - 2, top(x) - 4)], T["metal_l"], 3) + line([(x, top(x) - 4), (x - 22, top(x) - 34)], T["metal"], 4) for x in range(40, W, 188)) + "".join(line([(0, top(0) - y), (W, top(W) - y)], T["metal"], 1.5, 'opacity=".7"') for y in (14, 24, 34))
    b += rect(0, 976, W, 110, grad((0, T["grass"]), (1, mix(T["grass"], T["ink"], .5)))) + tufts(rng, [(rng.uniform(0, W), rng.uniform(984, 1070), rng.uniform(.7, 1.2)) for _ in range(170)], (T["grass_l"], T["grass"], T["grass_l"], mix(T["leaf"][1], T["grass"], .45)), 58)
    return b


def cabinet_front(x, y, w, h):
    return rr(x, y, w, h, 4, grad((0, T["metal_l"]), (1, T["metal"])), f'stroke="{T["metal_d"]}" stroke-width="3"') + rect(x + 14, y + 16, w * .4, 18, "#6fe0ae") + circ(x + w * .74, y + 25, 7, T["orange"]) + rect(x + w - 16, y + h * .5, 6, 20, T["ink"]) + rect(x + 14, y + 50, w * .5, 5, T["metal_d"]) + rect(x + 14, y + 62, w * .5, 5, T["metal_d"])


SITE = {"nuclear": nuclear, "highrise": highrise, "hospital": hospital, "school": school, "switchyard": substation, "mine": mine, "satellite": satellite}

# ---------------------------------------------------------------- lighter versions of the other five
RELIGHT = {
    "day": {"#0c1f33": "#2f86c9", "#14436a": "#5aa8dc", "#2f7396": "#8fcbea", "#8fa9a6": "#cfe8f0", "#f3bf6a": "#fdf3d8", "#ffa92b": "#fff0c4",
            "#0f2f4a": "#ffffff", "#ffb35c": "#ffffff", "#ffd37a": "#fff6d8", "#5d7c86": "#b3d0d2", "#2f5468": "#8fb8a6", "#12303f": "#5f9a6c", "#0d2a40": "#6db7d6", "#0c2236": "#4b9cc4", "#0a1c2e": "#3a86b0",
            "#081827": "#3f6f52", "#0b2033": "#456780", "#17344a": "#6f90a6", "#26495d": "#8daabb", "#102a3f": "#94b0c0", "#1a3f57": "#bcd0da", "#2b5a74": "#d9e4e9", "#0d2539": "#7393a8", "#2f5a70": "#cfdde4", "#5b7880": "#eef4f5",
            "#476b7a": "#a5bcc8", "#365c6e": "#8ea9b8", "#24506a": "#b6cbd6", "#17384e": "#93afc0", "#123247": "#3f78a8", "#4b7587": "#7fb6d8", "#e0b06a": "#d6eefa",
            "#2c5263": "#a9c882", "#1b4053": "#86b268", "#102c3d": "#6a9c55", "#143546": "#d9cda9", "#071521": "#4d7a45", "#2a5061": "#8fb870", "#1f4657": "#7aa95f", "#173b4d": "#689a53", "#102f41": "#578947", "#0b2535": "#48793d", "#081a29": "#3b6a35",
            "#17394a": "#9cc47c", "#1b4256": "#9cc47c", "#0f2a3c": "#8aa9b8", "#2b5668": "#c7d3d2", "#7d989c": "#eef2ef", "#0f3350": "#3d8db8", "#050f1a": "#5c8250", "#061420": "#5b7686", "#2b5a74": "#a5c0cd"},
    "workshop": {"#0c1f33": "#d9a878", "#14436a": "#e8c193", "#2f7396": "#f3d8b1", "#8fa9a6": "#f8e6c8", "#f3bf6a": "#fff0cf", "#ffa92b": "#ffdf9f",
                 "#0f2f4a": "#e2ae7c", "#ffb35c": "#fffaf0", "#ffd37a": "#fff3cf", "#5d7c86": "#dcc5a6", "#2f5468": "#c8a881", "#12303f": "#a58359", "#0d2a40": "#e6cda6", "#0c2236": "#d3b185", "#0a1c2e": "#b98f62",
                 "#081827": "#7a573a", "#0b2033": "#7d5a40", "#17344a": "#9a7656", "#26495d": "#b0906f", "#102a3f": "#b7946f", "#1a3f57": "#d8bd98", "#2b5a74": "#e9d6b8", "#0d2539": "#a07c5a", "#2f5a70": "#e4cfae", "#5b7880": "#fbf1de",
                 "#476b7a": "#c4a98a", "#365c6e": "#b3946f", "#24506a": "#d2b48e", "#17384e": "#b08d68", "#123247": "#8c6a4c", "#4b7587": "#d9b98e", "#e0b06a": "#fff3d6",
                 "#2c5263": "#d9c48c", "#1b4053": "#c0a56e", "#102c3d": "#a58757", "#143546": "#ead6b2", "#071521": "#7a5a3a", "#2a5061": "#c9b077", "#1f4657": "#b69960", "#173b4d": "#a3844e", "#102f41": "#8f7040", "#0b2535": "#7b5d34", "#081a29": "#684c2a",
                 "#17394a": "#ccb27c", "#1b4256": "#ccb27c", "#0f2a3c": "#b08d68", "#2b5668": "#dcc6a4", "#7d989c": "#f8ecd6", "#0f3350": "#b98a58", "#050f1a": "#86643f", "#061420": "#8a6848"}}
LAMPS = ("#ffd27a", "#ffe2a3", "#ffd98d", "#ffc868", "#fff0c0", "#ffe3a8")


def relight(svg, theme):
    """The same drawing in a lighter theme: other colours, no stars, and lamps turned down."""
    if theme == "night":
        return svg
    k = THEMES[theme]["lamp"] * .8

    def dim(m):
        return m[0] if m[1] not in LAMPS else re.sub(r'stop-opacity="([\d.]+)"', lambda a: f'stop-opacity="{float(a[1]) * k:.3f}"', m[0])
    svg = re.sub(r'<radialGradient id="[^"]+"><stop offset="0" stop-color="(#\w+)".*?</radialGradient>', dim, svg)
    svg = re.sub(r'<circle [^>]*r="[012]?(?:\.\d+)?" fill="#fff" opacity="[\d.]+"/>', "", svg)
    glass = {"day": ("#d4edf7", "#c2e4f2"), "workshop": ("#fff1cf", "#ffe3ac")}[theme]
    svg = svg.replace('fill="#ffbd4a"', f'fill="{glass[1]}"').replace('fill="#ffd27a"', f'fill="{glass[0]}"').replace('fill="#ffe3a8"', f'fill="{glass[0]}"').replace('fill="#ffd98d"', f'fill="{glass[1]}"')
    water = {"day": ("#eaf7f6", "#a9dbe8"), "workshop": ("#fff6e2", "#e6cfa8")}[theme]
    svg = svg.replace('stop-color="#ffd98d"/><stop offset="0.3" stop-color="#b9a878"', f'stop-color="{water[0]}"/><stop offset="0.3" stop-color="{water[1]}"')
    for old, new in (("#ffb35c", RELIGHT[theme]["#ffb35c"]), ("#0f2f4a", RELIGHT[theme]["#0f2f4a"])):  # cloud filters hold their colour as numbers
        m = lambda c: " ".join(f"0 0 0 0 {int(c[i:i + 2], 16) / 255:.3f}" for i in (1, 3, 5))
        svg = svg.replace(m(old), m(new))
    return re.sub(r"#[0-9a-f]{6}", lambda m: RELIGHT[theme].get(m[0], m[0]), svg)


def variables():
    """The CSS that gives the moving parts their colours in the lighter themes."""
    return "".join(f'[data-light="{t}"] .ewb-flow {{ ' + " ".join(f"--c{k[1:]}: {v};" for k, v in RELIGHT[t].items()) + " }\n" for t in RELIGHT)


def draw(name, theme):
    DEFS.clear()
    MOTION.clear()
    if name not in SITE:
        still, motion = work.draw(name)
        return relight(still, theme), motion
    T.clear()
    T.update(THEMES[theme])
    body = SITE[name]()
    motion = "".join(sorted(MOTION, key=lambda m: "ewb-halo" in m))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{"".join(DEFS)}</defs>{body}</svg>', motion


def themed(motion):
    """Moving parts carry their colours as variables, so each theme can set its own."""
    known = set(RELIGHT["day"])
    motion = motion.replace('fill="#12293c" stroke="#12293c"', 'class="ewb-panes"')
    return re.sub(r'\b(fill|stroke)="(#[0-9a-f]{6})"', lambda m: f'{m[1]}="var(--c{m[2][1:]},{m[2]})"' if m[2] in known else m[0], motion)


if __name__ == "__main__":
    sys.modules["build_site_scenes"] = sys.modules["__main__"]
    import build_site_scenes_wide  # noqa: F401  replaces five of the views
    show = build_site_scenes_wide.s.show
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    names = sys.argv[2:] or list(work.WORK)
    for name in names:
        for theme in THEMES:
            still, motion = draw(name, theme)
            (out / f"{name}-{theme}.svg").write_text(still, encoding="utf-8")
            if theme == "night":
                (out / f"{name}.motion.svg").write_text(themed(motion), encoding="utf-8")
    (out / "motion-themes.css").write_text(variables(), encoding="utf-8")
    print("Wrote", ", ".join(names))
