"""Eight workplaces in a wide, realistic view: highrise, hospital, water treatment, school, winery, long term care, solar and plant.

The owner asked on 2026-12-31 for these again: no people, building lights that stay on, and a better drawing. They use the
palettes and perspective tools of build_site_scenes.py. Nothing is traced and no real site is copied.
"""
from math import cos, pi, sin
import random

import build_site_scenes as s
from article_parts import DEFS, circ, d, ell, grad, put, rr, text
from build_scenes import H, W, f, forest, lattice, line, path, poly, rect, sag
from build_scenes import glow as raw_glow
from build_site_scenes import (P, T, bend, box, camera, courses, face, flat, front, glow, mix, seg, side, sky, treeline, tube)

work, MOTION = s.work, s.MOTION


# ---------------------------------------------------------------- finishing tools

def shadow(x, y, rx, ry, a=.5):
    return raw_glow(x, y, rx, mix(T["ink"], "#000000", .3), a * (.95 if T["lamp"] == 1 else .5), ry)


def grade():
    """Settle the corners, so the eye goes to the light."""
    n, a = f"v{len(DEFS)}", {1.0: .62, 0.0: .1, .35: .2}[T["lamp"]]
    DEFS.append(f'<radialGradient id="{n}" cx=".56" cy=".5" r=".78"><stop offset=".55" stop-color="{T["ink"]}" stop-opacity="0"/><stop offset="1" stop-color="{T["ink"]}" stop-opacity="{a}"/></radialGradient>')
    return rect(0, 0, W, H, f"url(#{n})")


def wet(content, shore, region, alpha, blur=5):
    """Mirror what stands on a wet floor or road, softened, inside `region`."""
    n = f"m{len(DEFS)}"
    DEFS.append(f'<filter id="{n}f" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.12" numOctaves="2" seed="9"/><feDisplacementMap in="SourceGraphic" scale="26" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="{blur} {blur * 2.6}"/></filter><clipPath id="{n}c"><path d="{path(region, True)}"/></clipPath>')
    return f'<g clip-path="url(#{n}c)"><g filter="url(#{n}f)" opacity="{alpha}"><g transform="translate(0 {2 * shore}) scale(1 -1)">{content}</g></g></g>'


def clip(points, content):
    n = f"k{len(DEFS)}"
    DEFS.append(f'<clipPath id="{n}"><path d="{path(points, True)}"/></clipPath>')
    return f'<g clip-path="url(#{n})">{content}</g>'


def lerp(q, u, v):
    """A point in a four-sided pane: u along, v up. Corners run low near, low far, high far, high near."""
    (a, b, c, e) = q
    lo = (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
    hi = (e[0] + (c[0] - e[0]) * u, e[1] + (c[1] - e[1]) * u)
    return lo[0] + (hi[0] - lo[0]) * v, lo[1] + (hi[1] - lo[1]) * v


def part(q, u0, u1, v0, v1, fill, extra=""):
    return poly([lerp(q, u0, v0), lerp(q, u1, v0), lerp(q, u1, v1), lerp(q, u0, v1)], fill, extra)


def room(q, rng, kind="ward", bars=2, dark=False):
    """A lit room behind glass: ceiling, light strips, back wall, furniture, blinds and the bars in front."""
    day = T["lamp"] == 0
    warm = T["win"] if rng.random() < .75 else T["win2"]
    base = mix(warm, T["wall_l"], .15)
    o = poly(q, grad((0, mix(base, "#ffffff", .3)), (.35, base), (1, mix(base, T["brick"], .28)))) if not dark else poly(q, mix(T["glass"], T["ink"], .25))
    size = abs(q[0][1] - q[3][1])
    if not dark:
        o += part(q, 0, 1, .84, 1, mix(base, T["wall_d"], .22))
        if size > 26:
            k = rng.uniform(.1, .25)
            o += "".join(part(q, a, a + .2, .86, .93, "#fffdf4") for a in (k, k + .42))
        if size > 16:
            tone = mix(T["brick_d"], base, .35)
            if kind == "class":
                o += "".join(part(q, a, a + .1, 0, rng.uniform(.16, .24), tone) for a in (.05, .22, .4, .58, .78)) + part(q, 0, 1, .12, .15, tone, 'opacity=".6"')
                if rng.random() < .5:
                    o += part(q, .5, .92, .4, .66, mix(T["glass"], base, .3))
            else:
                a = rng.uniform(.05, .5)
                o += part(q, a, a + rng.uniform(.16, .34), 0, rng.uniform(.2, .36), tone)
                if rng.random() < .45:
                    x = rng.uniform(.1, .8)
                    o += part(q, x, x + .05, 0, .5, tone)
                if rng.random() < .35:
                    o += part(q, 0, 1, rng.uniform(.55, .8), 1, mix(base, "#ffffff", .4), 'opacity=".75"')
    o += poly([lerp(q, .08, 0), lerp(q, .3, 0), lerp(q, .72, 1), lerp(q, .5, 1)], "#ffffff", f'opacity="{.3 if day else .1}"')
    if day:
        o += poly(q, T["glass"], 'opacity=".34"')
    w = max(1.2, size * .035)
    o += "".join(line([lerp(q, k / bars, 0), lerp(q, k / bars, 1)], T["steel"], w) for k in range(1, bars))
    return o + poly(q, "none", f'stroke="{T["steel"]}" stroke-width="{f(w * 1.3)}"')


def band(x, z0, z1, n, y0, y1, gap=.04):
    st = (z1 - z0) / n
    return [[P(x, y0, z0 + st * (k + gap)), P(x, y0, z0 + st * (k + 1 - gap)), P(x, y1, z0 + st * (k + 1 - gap)), P(x, y1, z0 + st * (k + gap))] for k in range(n)][::-1]


def bay(z, x0, x1, n, y0, y1, gap=.04):
    st = (x1 - x0) / n
    return [[P(x0 + st * (k + gap), y0, z), P(x0 + st * (k + 1 - gap), y0, z), P(x0 + st * (k + 1 - gap), y1, z), P(x0 + st * (k + gap), y1, z)] for k in range(n)]


def sconce(x, y, z, reach=3.2):
    """A wall light that washes the wall below it."""
    px, py = P(x, y, z)
    k = 1000 / z
    o = ""
    if T["lamp"]:
        n = f"c{len(DEFS)}"
        a = .8 * T["lamp"]
        DEFS.append(f'<linearGradient id="{n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd591" stop-opacity="{a}"/><stop offset=".45" stop-color="#ffb861" stop-opacity="{a * .42:.2f}"/><stop offset="1" stop-color="#ffb861" stop-opacity="0"/></linearGradient>')
        DEFS.append(f'<filter id="{n}b" x="-40%" y="-20%" width="180%" height="140%"><feGaussianBlur stdDeviation="{f(k * .16)} {f(k * .05)}"/></filter>')
        o += face([(x, y, z - .25), (x, y, z + .3), (x, y - reach, z + 1.7), (x, y - reach, z - 1.2)], f"url(#{n})", f'filter="url(#{n}b)"')
        o += glow(px, py + k * .9, k * 1.7, .5, k * 1.8) + glow(px, py + k * .2, k * .7, .9)
    return o + box(x - .34, x, y, y + .2, z - .26, z + .26, T["steel"], T["steel"], T["steel"]) + flat(y, x - .31, x - .03, z - .22, z + .22, "#fff7df")


def shrub(rng, x, y, r, tones):
    o = ""
    for t, k, n in ((0, 1, 16), (1, .8, 16), (2, .58, 13)):
        o += "".join(circ(x + rng.uniform(-1, 1) * r * k - t * r * .1, y - r * .42 + rng.uniform(-.5, .42) * r * k - t * r * .13, r * rng.uniform(.16, .3) * (1 - t * .16), tones[t]) for _ in range(n))
    return o


def maple(rng, x, y, h, tones=None):
    """A young street tree with a full crown."""
    c = tones or T["leaf"]
    o = line([(x, y), (x + h * .01, y - h * .5)], mix(T["ink"], T["brick_d"], .35), max(2, h * .026)) + "".join(line([(x, y - h * a), (x + b * h, y - h * e)], mix(T["ink"], T["brick_d"], .35), max(1, h * .012)) for a, b, e in ((.34, -.13, .56), (.38, .14, .6), (.46, -.06, .74), (.48, .08, .78)))
    for t, n, k in ((0, 80, 1), (1, 90, .92), (2, 80, .76), (3, 46, .56)):
        for _ in range(n):
            v = rng.random()
            wide = h * .235 * (sin(pi * min(1, v * .86 + .14)) ** .7) * k
            o += circ(x + rng.uniform(-1, 1) * wide - t * h * .018, y - h * (.32 + .66 * v) - t * h * .006, h * rng.uniform(.014, .033) * (1 - t * .1), c[t])
    return o


def blades(rng, x, y, h, colours, n=16):
    """A clump of ornamental grass."""
    o = ""
    for _ in range(n):
        lean = rng.uniform(-.55, .55)
        t = h * rng.uniform(.6, 1.05)
        o += f'<path d="M{f(x + rng.uniform(-.08, .08) * h)} {f(y)}Q{f(x + lean * h * .2)} {f(y - t * .7)} {f(x + lean * h)} {f(y - t)}" fill="none" stroke="{rng.choice(colours)}" stroke-width="{f(max(1.2, h * .026))}" stroke-linecap="round"/>'
    return o


def run(pts, slow=7):
    s.run(pts, slow)


def steam(x, y, r):
    """A slow plume, in the moving layer."""
    for k in range(4):
        MOTION.append(f'<circle class="ewb-steam" style="--k:{k}" cx="{f(x)}" cy="{f(y)}" r="{f(r)}"/>')


def cabinet(x0, x1, y0, y1, z0, z1, doors=2, screen=True):
    """A steel enclosure with proper doors, hinges and a shadow line."""
    o = side(x1, z0 - .05, z1 + .35, y0 - .2, y1 - .02, mix(T["ink"], "#000000", .2), 'opacity=".28"')
    o += box(x0, x1, y0, y1, z0, z1, grad((0, T["metal_d"]), (1, mix(T["metal_d"], T["ink"], .3))), grad((0, T["metal_l"]), (1, T["metal"])), T["metal_l"])
    st = (z1 - z0) / doors
    for k in range(doors):
        a, b = z0 + st * (k + .05), z0 + st * (k + .95)
        o += side(x0, a, b, y0 + (y1 - y0) * .04, y0 + (y1 - y0) * .96, "none", f'stroke="{T["metal_d"]}" stroke-width="2"') + side(x0, a + st * .06, a + st * .12, (y0 + y1) / 2 - .1, (y0 + y1) / 2 + .1, T["ink"])
        o += side(x0, a + st * .3, a + st * .62, y0 + (y1 - y0) * .72, y0 + (y1 - y0) * .84, "#6fe0ae" if screen and k == 0 else T["yellow"])
    return o


# ---------------------------------------------------------------- the five views

def hospital():
    """The hospital at last light, with the standby generator and its conduit beside the service wing."""
    rng = random.Random(21)
    camera(335, 763, 1.7)
    b = sky(763, 120, (31, 21)) + treeline(rng, 763, -20, 700, (26, 76), 8)
    m = ""
    # the tower
    X, Z = 20, 20.4
    m += side(X, Z, 78, 0, 16.8, grad((0, T["wall_d"]), (.5, mix(T["wall_d"], T["wall"], .6)), (1, T["wall"]), x=1, y=0)) + front(Z, X, 60, 0, 16.8, grad((0, mix(T["wall_d"], T["steel"], .35)), (1, mix(T["wall_d"], T["ink"], .25))))
    m += "".join(line([P(X, y, Z), P(60, y, Z)], T["steel"], 1.3, 'opacity=".5"') for y in [2 + k * .95 for k in range(16)]) + "".join(line([P(x, 0, Z), P(x, 16.8, Z)], T["steel"], 1.3, 'opacity=".4"') for x in (27.5, 30, 32.5, 35))
    for y in (4.6, 8.2, 11.8):
        m += side(X, 30, 77, y - 1.15, y + 2.35, grad((0, T["glass"]), (1, mix(T["glass"], T["steel"], .45))))
        m += "".join(room(q, rng, "ward", 2) for q in band(X, 30.4, 76, 17, y, y + 1.75))
    m += side(X, 52, 78, 14.2, 17.4, mix(T["wall_d"], T["steel"], .3)) + side(X, Z, 78, 16.5, 17.1, T["metal_d"]) + front(Z, X, 60, 16.5, 17.1, T["steel"])
    # stair tower and the glazed corner
    m += box(18.9, 20.2, 0, 18, 27.4, 30, mix(T["wall_d"], T["ink"], .25), grad((0, mix(T["wall_d"], T["steel"], .25)), (1, T["wall_d"]), x=1, y=0), T["steel"])
    m += side(X - .02, Z, 27.4, .6, 16.2, mix(T["glass"], T["steel"], .3)) + front(Z - .01, X, 25.2, .6, 16.2, T["glass"])
    for y in (1.4, 5, 8.6, 12.2):
        m += "".join(room(q, rng, "ward", 1) for q in band(X - .03, Z + .15, 27.2, 4, y, y + 2.75, .03)) + "".join(room(q, rng, "ward", 1) for q in bay(Z - .02, X + .1, 25.1, 4, y, y + 2.75, .03))
        cx, cy = P(22.4, y + 2.35, Z)
        m += ell(cx, cy, 46, 8, "none", f'stroke="#fffaf0" stroke-width="5" opacity="{.9 if T["lamp"] else .5}"')
    m += "".join(room(q, rng, "ward", 2) for y in (8.8, 12.4) for q in bay(Z - .01, 29.2, 38, 5, y, y + 1.5, .1))
    m += glow(1300, 420, 420, .42)
    # lower block, lobby and canopy
    m += box(9.6, 18, 0, 8.2, 34, 60, mix(T["wall_l"], T["concrete"], .4), T["wall"], T["concrete"]) + "".join(line([P(9.6, y, 34), P(18, y, 34)], T["concrete_d"], 1.2, 'opacity=".6"') for y in [.8 * k for k in range(1, 11)]) + front(33.9, 15.2, 17.8, .8, 8, T["glass"]) + "".join(room(q, rng, "ward", 2) for y in (1, 4.6) for q in bay(33.88, 15.3, 17.7, 2, y, y + 2.6))
    m += box(4.6, 9.7, 0, 11.5, 46, 70, T["glass"], mix(T["glass"], T["steel"], .3), T["steel"]) + "".join(room(q, rng, "ward", 2) for y in (4.6, 8) for q in bay(45.9, 4.8, 9.6, 5, y, y + 2.4))
    lobby = bay(36, 1.8, 9.6, 9, .15, 3.7, .02)
    m += "".join(room(q, rng, "lobby", 1) for q in lobby) + glow(*P(5, 1.8, 36), 230, .9, 110)
    for x, z in ((.2, 35), (.2, 28), (2.6, 27)):
        m += tube([(x, 0, z), (x, 3.8, z)], .62, T["concrete"], mix(T["concrete"], "#ffffff", .5), T["concrete_d"]) + (glow(*P(x + .3, 1.6, z), 46, .9, 80))
    m += flat(3.95, -1.7, 11, 26, 37, grad((0, mix(T["win2"], T["brick"], .3)), (1, mix(T["win2"], T["brick"], .62)))) + "".join(ell(*P(x, 3.94, z), 150 / z, 46 / z, "#fff8e2") for x in (-.4, 1.9, 4.2, 6.5, 8.8) for z in (27.5, 30.5, 34)) + side(-1.7, 26, 37, 3.95, 5, T["metal_d"]) + front(26, -1.7, 11, 3.95, 5, grad((0, T["metal_l"]), (1, T["metal"])))
    # road, wet, with the building in it
    road = [(-20, 822), (300, 806), (720, 812), (860, 822), (640, 868), (520, 930), (456, 985), (474, 1030), (560, 1100), (-20, 1100)]
    b += rect(0, 772, W, H, grad((0, T["grass"]), (1, mix(T["grass"], T["ink"], .45)))) + m + poly(road, grad((0, mix(T["road"], T["concrete_d"], .15)), (.35, T["road"]), (1, mix(T["road"], T["ink"], .5))))
    b += wet(m, 812, road, .62 if T["lamp"] == 1 else .2)
    for x, y, w in ((150, 880, 60), (430, 850, 110), (330, 930, 80)):
        b += glow(x, y, w, .5, 130)
    b += poly([(0, 796), (330, 784), (610, 788), (900, 806), (880, 822), (300, 800), (0, 818)], T["concrete"]) + poly([(0, 818), (300, 800), (880, 822), (878, 828), (300, 806), (0, 826)], T["concrete_d"])
    # lamp posts
    for x, h, y in ((96, 236, 818), (52, 150, 812), (232, 112, 802)):
        b += line([(x, y), (x, y - h), (x + h * .13, y - h - 2)], T["steel"], max(3, h * .022)) + glow(x + h * .13, y - h, h * .62) + rr(x + h * .06, y - h - 5, h * .15, 6, 2, "#fff4d4") + (rect(x - 13, y - 24, 26, 26, T["concrete"]) if h > 200 else "")
    # service wing
    S, z0, z1, top = 12.5, 8.3, 19.5, 5.4
    b += side(S, z0, z1, 0, top, grad((0, mix(T["wall_d"], T["ink"], .15)), (1, mix(T["wall_l"], T["wall_d"], .3)), x=1, y=0)) + "".join(line([P(S, y, z0), P(S, y, z1)], T["steel"], 1.4, 'opacity=".45"') for y in (3.7, 4.6)) + "".join(line([P(S, 2.7, z), P(S, top, z)], T["steel"], 1.4, 'opacity=".45"') for z in (9.8, 11.6, 13.6, 16))
    b += side(S, z0, z1, 0, 2.7, grad((0, mix(T["brick_d"], T["ink"], .1)), (1, T["brick"]), x=1, y=0)) + courses(S, z0, z1, 0, 2.7, .225, T["brick_d"], .75, .5) + side(S, z0, z1, 2.66, 2.8, T["concrete"]) + side(S, z0, z1, top - .22, top + .06, T["metal_d"]) + side(S, z0, z1, top + .02, top + .08, T["metal_l"])
    for z in (12.6, 10.2):  # roof fans
        px, py = P(S + 1.4, top, z)
        k = 1000 / z
        b += rect(px - k * .42, py - k * .72, k * .84, k * .72, grad((0, T["metal_l"]), (.5, T["metal"]), (1, T["metal_d"]), x=1, y=0)) + ell(px, py - k * .72, k * .48, k * .1, T["metal_l"])
    b += side(S - .03, 12.3, 15.6, 3.05, 4.5, mix(T["ink"], T["steel"], .4)) + "".join(line([P(S - .05, 3.12 + k * .115, 12.35), P(S - .05, 3.12 + k * .115, 15.55)], T["metal"], 2.6) for k in range(12)) + side(S - .04, 13.9, 14, 3.05, 4.5, T["metal_d"])
    b += sconce(S, 3.35, 17.1) + sconce(S, 3.9, 11.4, 2.6)
    # conduit: up out of the panels, along the wall and down behind the set
    runs = [bend([(S - .1, 1.8, 8.95 + k * .1), (S - .1, 3.95 + k * .13, 8.95 + k * .1), (S - .1, 3.95 + k * .13, 11.9 - k * .1), (S - .1, 1.2, 11.9 - k * .1)], .5) for k in range(5)]
    b += "".join(tube([(p[0] + .02, p[1] - .07, p[2] + .03) for p in r], .1, mix(T["ink"], T["brick_d"], .4), mix(T["ink"], T["brick_d"], .4), mix(T["ink"], T["brick_d"], .4)) for r in runs)
    for r in runs:
        b += tube(r, .085)
    b += "".join(seg((S - .16, 3.82, z), (S - .16, 4.62, z), T["metal_d"], .07) for z in (9.9, 10.9)) + "".join(tube([(S - .1, 1.2, 12.2 + k * .16), (S - .1, 3.9, 12.2 + k * .16)], .08) for k in range(2))
    # brick end pier
    b += front(8.3, S, 16, 0, 8, grad((0, T["brick_d"]), (1, T["brick"])))
    b += "".join(line([P(S, .225 * k, 8.3), P(16, .225 * k, 8.3)], T["brick_d"], 1.4, 'opacity=".7"') for k in range(1, 36)) + sconce(S, 4.1, 8.75, 3.2)
    b += cabinet(S - .42, S, 1.0, 2.2, 8.85, 9.62) + "".join(tube([(S - .2, 1.0, 8.95 + k * .16), (S - .2, .06, 8.95 + k * .16)], .085) for k in range(4))
    # paving, pad and generator
    b += poly([P(3.6, 0, 16.5), P(S, 0, 19.5), P(S, 0, 8.3), P(16, 0, 8.3), P(16, 0, 7), P(8.2, 0, 7.3), P(6, 0, 9)], grad((0, T["concrete_d"]), (1, T["concrete"])))
    b += glow(*P(10.6, 0, 9.6), 420, .5, 60)
    gx0, gx1, gz0, gz1 = 8.7, 11.1, 8.7, 13.2
    b += shadow(*P(9.7, 0, 9.6), 420, 60, .7) + box(gx0 - .45, gx1 + .3, 0, .42, gz0 - .4, gz1 + .4, T["concrete_d"], T["concrete"], mix(T["concrete"], "#ffffff", .2))
    b += box(gx0 + .08, gx1 - .08, .42, .62, gz0 + .06, gz1, T["ink"], T["ink"], T["ink"])
    body = mix(T["metal_l"], T["wall_l"], .25)
    b += box(gx0, gx1, .62, 2.85, gz0, gz1, grad((0, body), (1, mix(body, T["metal_d"], .4))), grad((0, mix(body, T["metal_d"], .45)), (1, mix(body, T["metal_d"], .12)), x=1, y=0), mix(body, "#ffffff", .3)) + side(gx0, gz0, gz1, 2.72, 2.85, T["metal_l"]) + front(gz0, gx0, gx1, 2.72, 2.85, T["metal_l"])
    b += "".join(side(gx0 - .01, a, c, .78, 2.62, "none", f'stroke="{T["metal_d"]}" stroke-width="2"') for a, c in ((11.95, 13), (10.85, 11.85))) + "".join(side(gx0 - .02, z, z + .07, 1.6, 1.85, T["ink"]) for z in (12.05, 11.68)) + side(gx0 - .01, 8.98, 10.7, .85, 2.6, mix(T["ink"], T["steel"], .5)) + "".join(line([P(gx0 - .02, .9 + k * .106, 9), P(gx0 - .02, .9 + k * .106, 10.68)], T["metal"], 3) for k in range(17)) + side(gx0 - .02, 9.82, 9.86, .85, 2.6, T["metal_d"])
    b += front(gz0 - .01, gx0 + .75, gx1 - .22, .8, 2.62, "none", f'stroke="{T["metal_d"]}" stroke-width="2.6"') + front(gz0 - .02, gx0 + .2, gx0 + .52, 1.9, 2.25, T["ink"]) + front(gz0 - .03, gx0 + .24, gx0 + .42, 2.02, 2.19, "#6fe0ae") + front(gz0 - .03, gx0 + .2, gx0 + .5, 2.36, 2.52, T["yellow"]) + front(gz0 - .02, gx0 + .84, gx0 + .9, 1.5, 1.75, T["ink"]) + front(gz0 - .02, gx0 + .2, gx0 + .3, 1.1, 1.2, T["orange"])
    px, py = P(9.9, 2.85, 11.6)
    b += rect(px - 9, py - 40, 18, 42, grad((0, T["metal_l"]), (1, T["metal_d"]), x=1, y=0)) + ell(px, py - 40, 9, 3, T["ink"])
    b += "".join(shadow(*P(x + .3, 0, z), 40, 8, .7) + tube([(x, 0, z), (x, 1.15, z)], .2, T["yellow"], "#fff3bd", mix(T["yellow"], T["ink"], .5)) + ell(*P(x, 1.15, z), 100 / z, 40 / z, mix(T["yellow"], "#ffffff", .3)) for x, z in ((8.1, 14.2), (7.75, 12.0), (7.7, 10.1), (7.95, 8.0), (10.1, 7.7), (12.1, 7.75), (13.2, 7.7)))
    # planted island in front
    isl = [(470, 1030), (456, 985), (520, 930), (640, 878), (790, 850), (1010, 862), (1130, 912), (1330, 960), (1920, 975), (1920, 1090), (560, 1090)]
    b += poly(isl, T["concrete"]) + poly([(x + (14 if x < 900 else 0), y + 9) for x, y in isl], grad((0, mix(T["gravel_d"], T["brick_d"], .3)), (1, mix(T["gravel_d"], T["ink"], .35)))) + "".join(circ(rng.uniform(500, 1900), rng.uniform(900, 1075), rng.uniform(1, 3.6), rng.choice((T["gravel"], T["concrete_d"], T["gravel_d"])), 'opacity=".55"') for _ in range(20))
    b += poly([(840, 1090), (930, 1030), (1240, 992), (1920, 1002), (1920, 1090)], grad((0, T["grass_l"]), (.3, T["grass"]), (1, mix(T["grass"], T["ink"], .4))))
    b += maple(rng, 845, 868, 176) + maple(rng, 470, 812, 74) + maple(rng, 520, 814, 60)
    g3 = (mix(T["trees2"], T["leaf"][0], .3), mix(T["trees"], T["leaf"][1], .35), mix(T["grass_l"], T["leaf"][2], .4))
    b += "".join(shrub(rng, x, y, r, g3 if k % 3 else (T["leaf"][0], mix(T["leaf"][0], T["leaf"][1], .5), T["leaf"][1])) for k, (x, y, r) in enumerate(((640, 916, 26), (720, 940, 46), (770, 892, 22), (905, 902, 26), (980, 946, 38), (590, 950, 24))))
    b += "".join(blades(rng, x, y, h, (T["grass_l"], T["leaf"][2], T["leaf"][3], T["grass"])) for x, y, h in ((560, 962, 44), (655, 975, 60), (845, 955, 78), (1090, 985, 74), (1155, 1000, 84), (1030, 996, 44), (1250, 1012, 34)))
    for r in runs[::2]:
        run([p for p in r if p[2] < 11.5], 6)
    steam(px, py - 48, 12)
    return b + grade()


def school():
    """The school with its gym lit up, and the path lights on."""
    rng = random.Random(22)
    camera(0, 745, 1.7)
    b = sky(745, 60, (44, 9)) + treeline(rng, 745, -20, 620, (40, 104), 8)
    X = 21.3
    m = side(X, 46.8, 66, 0, 4.2, mix(T["wall_d"], T["brick"], .3)) + side(X, 46.8, 66, 4, 4.4, T["metal_d"]) + "".join(room(q, rng, "class", 2) for q in band(X, 58, 64, 2, 1.1, 3)) + sconce(X, 3.5, 50)
    m += box(X + 1.5, X + 7, 7.7, 9.6, 24, 29, T["metal"], T["metal_d"], T["metal_l"])
    m += side(X, 18.6, 46.8, 0, 7.7, grad((0, mix(T["brick_d"], T["wall_d"], .5)), (1, mix(T["brick"], T["wall_d"], .45)), x=1, y=0)) + courses(X, 18.6, 46.8, 0, 7.6, .4, T["brick_d"], .35) + side(X, 18.6, 46.8, 3.5, 4.4, mix(T["steel"], T["wall_d"], .3)) + side(X, 18.6, 46.8, 7.3, 7.8, T["steel"]) + side(X, 18.6, 46.8, 7.72, 7.84, T["metal_l"]) + side(X, 18.6, 46.8, 0, .7, T["concrete_d"])
    for z0, z1, n in ((26, 31.4, 3), (32.6, 37, 3), (38, 45.6, 5)):
        m += side(X, z0, z1, 4.4, 6.9, T["glass"]) + "".join(room(q, rng, "class", 3) for q in band(X - .01, z0, z1, n, 4.6, 6.7)) + side(X, z0, z1, .9, 3.4, T["glass"]) + "".join(room(q, rng, "class", 3) for q in band(X - .01, z0, z1, n, 1.05, 3.2))
    m += side(X, 19, 24.6, 4.4, 7, T["glass"]) + "".join(room(q, rng, "class", 2) for q in band(X - .01, 19.1, 24.5, 4, 4.6, 6.8))
    # entrance
    m += "".join(room(q, rng, "lobby", 1) for q in band(X, 19, 25, 7, .1, 3.5, .02)) + "".join(side(X - .03, z, z + .06, .1, 2.6, T["steel"]) for z in (20.2, 21, 21.8, 22.6)) + glow(*P(20, 1.6, 21), 200, .9, 130)
    m += flat(3.75, 16, X, 18.9, 24.8, mix(T["win2"], T["wall_l"], .35)) + "".join(ell(*P(x, 3.74, z), 7, 2.4, "#fffbe9") for x in (17, 18.6, 20.2) for z in (19.6, 21.4, 23.4)) + front(18.9, 16, X, 3.75, 4.45, grad((0, T["metal_l"]), (1, T["metal"]))) + side(16, 18.9, 24.8, 3.75, 4.45, T["metal_d"]) + "".join(tube([(16.6, 0, z), (16.6, 3.75, z)], .3, T["metal"], T["metal_l"], T["metal_d"]) for z in (24.2, 19.4))
    # gym: brick end
    m += side(X - .02, 15.1, 18.6, 0, 9, grad((0, T["brick_d"]), (1, T["brick"]), x=1, y=0)) + courses(X - .03, 15.1, 18.6, 0, 9, .16, T["brick_d"], .7, .42)
    # gym: the room behind the glass, drawn in the same perspective
    glass = [P(X, 1.25, 10.6), P(X, 1.25, 15.1), P(X, 7.7, 15.1), P(X, 7.7, 10.6)]
    lit, Zb = T["win"], 19
    cream = mix(lit, "#ffffff", .3)
    g = rect(1000, 0, 1000, 900, grad((0, mix(cream, T["wall_l"], .3)), (1, cream)))
    g += front(Zb, 18, 60, 0, 9, grad((0, mix(cream, T["wall_l"], .25)), (1, mix(lit, "#ffffff", .15)))) + flat(8.4, 18, 60, 8, Zb, grad((0, mix(cream, T["wall"], .35)), (1, mix(cream, T["wall"], .15))))
    g += flat(0, 18, 60, 6, Zb, mix(T["brick"], lit, .4)) + front(Zb - .02, 18, 60, 0, 2.3, mix(T["brick"], lit, .45)) + "".join(line([P(18, y, Zb), P(60, y, Zb)], mix(T["brick"], T["ink"], .2), 2, 'opacity=".5"') for y in (.5, 1, 1.5, 2))
    for z in (17.6, 15.6, 13.6, 11.8, 10.2):
        w = 90 / z
        tone = mix(T["metal"], cream, .35)
        g += line([P(18, 8.2, z), P(60, 8.2, z)], tone, w) + line([P(18, 7.1, z), P(60, 7.1, z)], tone, w) + "".join(line([P(18 + k * 1.1, 8.2 if k % 2 else 7.1, z), P(19.1 + k * 1.1, 7.1 if k % 2 else 8.2, z)], tone, w * .6) for k in range(38))
    g += "".join(flat(7.05, x, x + 1.9, z, z + .5, "#fffef8") + (glow(*P(x + 1, 7, z), 70, .5) if T["lamp"] else "") for x in (22.5, 27.5, 32.5) for z in (16.8, 14.6, 12.6, 10.9))
    hx, hz = 27.6, 16.4
    q = lambda dx, y: P(hx + dx, y, hz)
    g += line([q(-1.4, 7.1), q(-.3, 4.1)], T["steel"], 5) + line([q(1.4, 7.1), q(.3, 4.1)], T["steel"], 5) + line([q(0, 7.1), q(0, 4.1)], T["steel"], 4) + poly([q(-1, 3.0), q(1, 3.0), q(1, 4.25), q(-1, 4.25)], "#ffffff", f'stroke="{T["steel"]}" stroke-width="4" fill-opacity=".85"') + poly([q(-.32, 3.15), q(.32, 3.15), q(.32, 3.65), q(-.32, 3.65)], "none", f'stroke="{T["orange"]}" stroke-width="3.4"') + ell(*q(0, 3.02), 17, 4, "none", f'stroke="{T["orange"]}" stroke-width="4.4"') + "".join(line([(q(0, 0)[0] - 14 + k * 5.6, q(0, 3)[1]), (q(0, 0)[0] - 8 + k * 3.4, q(0, 3)[1] + 24)], "#ffffff", 1.5) for k in range(6))
    g += "".join(front(18.4 - k * .5, 22, 25.6, 0, 1.75 - k * .4, mix(T["brick_d"], lit, .35 + k * .08)) for k in range(4))
    if T["lamp"] == 0:
        g += rect(1000, 0, 1000, 900, T["glass"], 'opacity=".38"') + poly([(1430, 0), (1560, 0), (1500, 900), (1370, 900)], "#ffffff", 'opacity=".22"') + poly([(1700, 0), (1860, 0), (1800, 900), (1640, 900)], "#ffffff", 'opacity=".18"')
    m += side(X - .02, 10.6, 15.1, 0, 9.4, grad((0, T["steel"]), (1, mix(T["steel"], T["ink"], .25)))) + "".join(line([P(X - .03, 7.7, z), P(X - .03, 9.4, z)], T["ink"], 1.6, 'opacity=".4"') for z in [10.8 + k * .42 for k in range(11)]) + side(X - .03, 10.6, 15.1, 0, 1.25, T["brick"]) + courses(X - .04, 10.6, 15.1, 0, 1.2, .16, T["brick_d"], .7, .42) + clip(glass, g)
    m += "".join(seg((X - .06, 1.2, z), (X - .06, 7.75, z), T["steel"], .13) for z in (11.1, 11.95, 12.75, 13.55, 14.35, 15.08)) + "".join(seg((X - .06, y, 10.6), (X - .06, y, 15.1), T["steel"], .12) for y in (1.25, 2.55, 3.85, 5.15, 6.45, 7.72)) + side(X - .04, 10.6, 18.6, 9, 9.35, T["metal_d"]) + side(X - .05, 10.6, 18.6, 9.3, 9.42, T["metal_l"])
    m += sconce(X - .05, 6.7, 16.7, 4.2)
    m += glow(1660, 560, 560, .3)
    # ground
    b += rect(0, 756, W, H, grad((0, T["grass_l"]), (.2, T["grass"]), (1, mix(T["grass"], T["ink"], .5)))) + m
    walk = [(-20, 806), (520, 792), (1010, 806), (1190, 826), (1150, 846), (1290, 874), (1560, 930), (1920, 1012), (1920, 1090), (1420, 1090), (1100, 1000), (760, 906), (420, 836), (-20, 814)]
    b += poly(walk, grad((0, mix(T["path"], T["concrete_d"], .45)), (1, T["path"]))) + wet(m, 808, walk, .34 if T["lamp"] == 1 else .08, 9) + "".join(line(p, T["concrete_d"], 1.8, 'opacity=".55"') for p in ([(420, 836), (640, 796)], [(590, 868), (860, 803)], [(760, 906), (1130, 836)], [(930, 952), (1300, 876)], [(1100, 1000), (1480, 914)], [(1290, 1056), (1700, 962)]))
    b += "".join(line([(x, y), (x + rng.uniform(-3, 3), y - rng.uniform(5, 13) * (y / 1080))], rng.choice((T["grass_l"], T["grass"], mix(T["grass"], T["ink"], .3))), 2) for x, y in ((rng.uniform(0, 1300), rng.uniform(860, 1078)) for _ in range(1300)) if y > 836 + max(0, x - 420) * .29)
    bed = [(1200, 830), (1330, 818), (1920, 822), (1920, 1000), (1560, 922), (1290, 866), (1160, 846)]
    b += poly(bed, grad((0, mix(T["brick_d"], T["ink"], .3)), (1, mix(T["brick_d"], T["ink"], .1))))
    b += maple(rng, 214, 800, 116) + maple(rng, 392, 804, 172) + maple(rng, 482, 806, 214) + maple(rng, 1208, 852, 300)
    green = (mix(T["trees2"], T["leaf"][0], .25), mix(T["trees"], T["grass"], .5), mix(T["grass_l"], T["leaf"][1], .3))
    b += "".join(shrub(rng, x, 846 + (x - 1240) * .02, r, green) for x, r in ((1250, 24), (1320, 28), (1430, 32), (1530, 30), (1640, 38), (1760, 36), (1870, 42)))
    b += "".join(blades(rng, x, y, h, (T["grass_l"], T["grass"], T["leaf"][1], T["leaf"][2])) for x, y, h in ((1290, 862, 48), (1390, 876, 60), (1470, 886, 54), (1580, 900, 70), (1700, 926, 84), (1850, 962, 110), (1905, 975, 90), (1125, 838, 30)))
    for x, y, w, h in ((968, 852, 112, 32), (1096, 884, 124, 34), (1224, 880, 108, 26), (1472, 944, 224, 78)):  # stone seats
        b += shadow(x + w / 2, y + 2, w * .62, h * .3, .7) + poly([(x, y), (x + 4, y - h * .74), (x + w * .1, y - h), (x + w * .92, y - h * .96), (x + w, y - h * .66), (x + w * .98, y + h * .05), (x + w * .5, y + h * .08)], grad((0, mix(T["concrete"], "#ffffff", .2)), (1, T["concrete_d"]))) + poly([(x + 4, y - h * .74), (x + w * .1, y - h), (x + w * .92, y - h * .96), (x + w, y - h * .66), (x + w * .5, y - h * .62)], mix(T["concrete"], "#ffffff", .38))
    for x, y, h in ((92, 806, 26), (130, 806, 28), (174, 808, 31), (218, 811, 35), (274, 815, 40), (386, 832, 54), (576, 856, 78), (850, 908, 118), (1098, 846, 70), (1740, 990, 178)):
        b += glow(x, y + 2, h * 1.7, 1, h * .34) + shadow(x, y, h * .3, h * .05, .6) + rect(x - h * .085, y - h * .7, h * .17, h * .7, grad((0, mix(T["steel"], T["metal"], .35)), (.4, T["steel"]), (1, T["ink"]), x=1, y=0)) + rect(x - h * .08, y - h * .94, h * .16, h * .26, grad((0, "#ffe9b8"), (.5, "#fffdf2"), (1, "#ffe0a0"))) + rect(x - h * .095, y - h, h * .19, h * .07, T["steel"]) + "".join(rect(x + k * h * .07 - 1, y - h * .94, 2, h * .26, T["steel"]) for k in (-1, 1)) + glow(x, y - h * .8, h * .6, .9)
    for k, (x, y) in enumerate(((1190, 640), (1236, 600), (470, 690), (1160, 690), (386, 710))):  # leaves coming down
        MOTION.append(f'<ellipse class="ewb-fall" style="--k:{k};transform-origin:{x}px {y}px" cx="{x}" cy="{y}" rx="7" ry="4.4" fill="{T["leaf"][2]}"/>')
    MOTION.append('<g class="ewb-sway" style="transform-origin:1208px 852px">' + "".join(circ(1208 + dx, 852 - dy, r, T["leaf"][3]) for dx, dy, r in ((-40, 190, 7), (-16, 236, 8), (24, 214, 7), (44, 170, 6), (4, 270, 6))) + "</g>")
    return b + grade()


def highrise():
    """An upper floor of a tower going up: conduit rack, cable tray and the city at last light."""
    rng = random.Random(23)
    camera(1231, 746, 1.7)
    b = sky(800, 260, (18, 27))
    # the city
    for low, high, c, seed, lit in ((40, 110, mix(T["hill"], T["steel"], .25), 3, .12), (70, 232, mix(T["steel"], T["hill"], .3), 11, .42), (34, 92, mix(T["steel"], T["trees2"], .35), 6, .36)):
        r2, x = random.Random(seed), -14
        while x < 900:
            w = r2.uniform(28, 58)
            h = r2.uniform(low, high) * (1 if x < 560 else .55)
            y = 872 - h
            b += rect(x, y, w, h + 60, grad((0, mix(c, T["wall"], .12)), (1, c))) + rect(x, y, 2.4, h, mix(c, "#ffffff", .22)) + (rect(x + w * .25, y - 9, w * .5, 10, c) if r2.random() < .5 else "") + "".join(rect(x + 5 + i * 7, y + 9 + j * 9, 4, 4.6, r2.choice((T["win"], T["win2"])), f'opacity="{r2.uniform(.45, 1):.2f}"') for i in range(int((w - 8) / 7)) for j in range(int(h / 9)) if r2.random() < lit)
            x += w * r2.uniform(.9, 1.3)
    b += rect(0, 868, 1240, 240, grad((0, mix(T["trees2"], T["steel"], .25)), (1, T["ink"])) if T["lamp"] == 1 else grad((0, mix(T["trees"], T["hill"], .6)), (1, mix(T["trees"], T["trees2"], .4)))) + "".join(circ(rng.uniform(0, 760), 872 + 190 * rng.random() ** 1.4, rng.uniform(1, 2.8), rng.choice((T["win2"], T["win"], T["orange"])), f'opacity="{rng.uniform(.25, .95):.2f}"') for _ in range(420)) + "".join(line([(x, 872), (x - 260 - (760 - x) * .4, 1090)], T["win2"], 2, 'opacity=".22"') for x in range(120, 760, 90))
    # neighbouring tower: slabs, columns, warm work lights and guard netting
    tx, tw = 612, 300
    for k in range(8):
        y = 1010 - k * 62
        b += rect(tx, y - 62, tw, 62, grad((0, mix(T["ink"], T["brick_d"], .5)), (1, mix(T["ink"], T["win2"], .18 + .1 * T["lamp"]))))
        for j in range(3):
            lx = tx + 50 + j * 98 + rng.uniform(-10, 10)
            b += glow(lx, y - 42, 74, .95, 50) + circ(lx, y - 48, 3.6, "#fff6da")
        b += "".join(rect(tx + j * 94, y - 62, 15, 62, grad((0, T["concrete"]), (1, T["concrete_d"]), x=1, y=0)) for j in range(4)) + poly([(tx - 14, y - 64), (tx + tw + 6, y - 64), (tx + tw + 6, y - 52), (tx - 14, y - 50)], grad((0, mix(T["concrete"], "#ffffff", .2)), (1, T["concrete_d"]))) + "".join(line([(tx - 12, y - 68 - q), (tx + tw, y - 68 - q)], T["orange"], 1.6, 'opacity=".7"') for q in (0, 8, 16)) + "".join(line([(tx - 12 + j * 39, y - 64), (tx - 12 + j * 39, y - 86)], T["orange"], 1.8, 'opacity=".8"') for j in range(9))
    cx0 = 872
    b += rect(cx0, 262, 176, 760, grad((0, T["concrete"]), (.55, mix(T["concrete"], T["concrete_d"], .5)), (1, T["concrete_d"]), x=1, y=0)) + "".join(line([(cx0, y), (cx0 + 176, y)], T["concrete_d"], 2) for y in range(306, 1010, 58)) + "".join(circ(cx0 + 22 + i * 44, y, 2, T["concrete_d"]) for y in range(290, 1000, 58) for i in range(4)) + "".join(rect(cx0 + 4, y, 40, 44, mix(T["win2"], T["brick_d"], .3)) + glow(cx0 + 24, y + 20, 56, .7) for y in range(316, 990, 116)) + rect(cx0 - 10, 246, 200, 18, T["brick"]) + "".join(line([(cx0 - 6 + k * 24, 246), (cx0 - 6 + k * 24, 214)], T["orange"], 2.4) for k in range(9)) + line([(cx0 - 6, 216), (cx0 + 186, 216)], T["orange"], 2.4)
    cx = 764
    b += work.truss(cx, 512, cx, 128, 19, 17, mix(T["steel"], T["metal"], .15), 17, 5) + line([(cx - 168, 176), (cx + 190, 66)], T["orange"], 6) + line([(cx - 168, 160), (cx + 190, 44)], T["orange"], 4) + "".join(line([(cx - 160 + k * 16, 173 - k * 5 - (0 if k % 2 else 15)), (cx - 144 + k * 16, 168 - k * 5 - (15 if k % 2 else 0))], T["orange"], 2.4) for k in range(21)) + line([(cx - 150, 164), (cx, 58), (cx + 160, 60)], T["steel"], 2.6) + line([(cx - 9, 120), (cx, 56), (cx + 9, 120)], T["steel"], 5) + rect(cx - 182, 172, 52, 34, T["concrete_d"]) + rr(cx + 10, 112, 36, 32, 4, T["orange"]) + rect(cx + 16, 117, 22, 16, T["glass"]) + line([(cx + 108, 92), (cx + 108, 176)], T["ink"], 2) + rr(cx + 100, 174, 16, 12, 3, T["yellow"])
    work.beacon(cx, 52, 5), work.beacon(cx - 172, 154, 4)
    # our floor
    E, CEIL, R = -.89, 3.6, -2.7
    fl = [P(R, 0, 24), P(40, 0, 24), P(14, 0, 1.6), P(R, 0, 1.6)]
    inside = front(24, E, 40, 0, CEIL, grad((0, mix(T["concrete_d"], T["ink"], .3)), (1, mix(T["concrete_d"], T["win2"], .22 * T["lamp"]))))
    inside += "".join(line([P(x, 0, 24), P(x, CEIL, 24)], T["concrete_d"], 2, 'opacity=".5"') for x in range(1, 20, 3))
    b += poly(fl, grad((0, mix(T["floor"], T["win2"], .22 * T["lamp"])), (.45, T["floor"]), (1, mix(T["floor"], T["ink"], .25))))
    b += poly([P(E, CEIL, 24), P(40, CEIL, 24), P(16, CEIL, 1.3), P(E, CEIL, 1.3)], grad((0, mix(T["ceil"], T["ink"], .45)), (.6, mix(T["ceil"], T["ink"], .12)), (1, mix(T["ceil"], T["win2"], .16 * T["lamp"]))))
    b += "".join(line([P(E, CEIL, z), P(16, CEIL, z)], mix(T["ceil"], T["ink"], .5), 2, 'opacity=".5"') for z in (1.8, 2.5, 3.5, 5, 7.4, 11)) + "".join(line([P(x, CEIL, 1.4), P(x, CEIL, 24)], mix(T["ceil"], T["ink"], .5), 1.6, 'opacity=".4"') for x in (.9, 2.4, 3.9, 5.6, 8)) + face([(E, CEIL, 1.3), (E, CEIL, 24), (E, CEIL + .32, 24), (E, CEIL + .32, 1.3)], mix(T["concrete_d"], T["ink"], .2))
    def studs(z, x0, n, st=.42):
        return "".join(front(z, x0 + k * st, x0 + k * st + .09, 0, CEIL, grad((0, T["metal_l"]), (1, T["metal"]), x=1, y=0) if k % 2 == 0 else T["metal_d"]) for k in range(n)) + front(z - .01, x0, x0 + n * st, 0, .1, T["metal_d"]) + front(z - .01, x0, x0 + n * st, CEIL - .12, CEIL, T["metal_d"])
    inside += studs(20, .6, 12) + studs(15, 4.2, 9) + studs(8.4, 3.5, 5) + "".join(seg((3.5, 0, z), (3.5, CEIL, z), T["metal"], .09) for z in (13.5, 12, 10.6, 9.4))
    bulbs = [(2.45, 2.72, z) for z in (4.2, 6.6, 10.6, 17)]
    for x, y, z in bulbs[::-1]:
        px, py = P(x, y, z)
        k = 1000 / z
        inside += glow(px, py, k * 2.6, .75, k * 1.7) + glow(*P(x, CEIL, z), k * 1.5, .75, k * .34)
    b += inside
    b += wet(inside, 746 + 1700 / 24, fl, .3, 6)
    for x, y, z in bulbs[::-1]:
        b += glow(*P(x, 0, z), 1000 / z * 1.7, .8, 1000 / z * .42)
    # column
    b += box(-1.05, -.4, 0, CEIL, 15.4, 16, T["concrete_d"], T["concrete_d"], T["concrete"])
    b += shadow(*P(-.6, 0, 7.5), 130, 22, .8) + box(-1.1, -.3, 0, CEIL, 7.6, 8.4, grad((0, mix(T["concrete"], T["concrete_d"], .5)), (1, T["concrete"]), x=1, y=0), T["concrete_d"], T["concrete"]) + "".join(line([P(-1.1 + .27 * k, 0, 7.59), P(-1.1 + .27 * k, CEIL, 7.59)], T["concrete_d"], 1.4, 'opacity=".5"') for k in (1, 2))
    # materials on the floor
    for x0, x1, z0, z1, h, rows in ((1.7, 3.0, 11.2, 12.4, .55, 4), (2.75, 4.9, 5.2, 6.6, .5, 4)):
        b += shadow(*P((x0 + x1) / 2, 0, z0), 640 / z0 * 1.6, 90 / z0 * 1.6, .8) + "".join(box(a, a + .16, 0, .13, z0, z1, T["brick"], T["brick_d"], T["brick"]) for a in (x0 + .08, (x0 + x1) / 2, x1 - .24)) + box(x0, x1, .13, .13 + h, z0, z1, T["metal"], T["metal_l"], mix(T["metal_l"], "#ffffff", .2))
        n = int((x1 - x0) / .13)
        b += "".join(front(z0 - .01, x0 + .02 + i * .13, x0 + .11 + i * .13, .16 + j * h / rows, .13 + (j + .82) * h / rows, T["steel"]) for i in range(n) for j in range(rows)) + "".join(front(z0 - .02, a, a + .05, .13, .13 + h, T["orange"]) for a in (x0 + .3, x1 - .35))
    # overhead: tray, then the conduit rack
    zs = (17, 12.5, 9.4, 7.2, 5.7, 4.6, 3.75, 3.1, 2.6, 2.2, 1.85)
    tz = [1.45, 1.8, 2.2, 2.8, 3.6, 4.8, 6.5, 9, 13, 20]
    for z in zs:
        b += "".join(seg((x, CEIL, z), (x, 3.06, z), T["metal_d"], .02) for x in (1.14, 1.92)) + front(z, 1.08, 1.98, 3.03, 3.08, T["metal"])
    b += poly([P(1.2, 3.1, 1.45), P(1.86, 3.1, 1.45), P(1.86, 3.1, 20), P(1.2, 3.1, 20)], mix(T["ink"], "#000000", .2))
    for k in range(10):
        col = ("#24324a", "#2f55a8", "#24324a", "#3b63b8", "#24324a", "#2f55a8", "#1d2838", "#3b63b8", "#24324a", "#2f55a8")[k]
        b += tube([(1.235 + k * .065, 3.13 + .012 * sin(k * 2 + z), z) for z in tz], .058, col, mix(col, "#ffffff", .5), mix(col, "#000000", .4))
    for z in [1.5 * 1.115 ** k for k in range(23)]:
        b += flat(3.075, 1.18, 1.88, z, z + .05, T["metal_l"])
    for x in (1.16, 1.9):
        b += face([(x, 3.05, 1.45), (x, 3.05, 20), (x, 3.24, 20), (x, 3.24, 1.45)], grad((0, T["metal_l"]), (1, T["metal"]))) + "".join(circ(*P(x, 3.145, z), 17 / z, T["metal_d"]) for z in [1.55 * 1.07 ** k for k in range(34)])
    pipes = [bend([(-.2 + k * .125, 3.36, 1.4), (-.2 + k * .125, 3.36, 9.2 + k * .22), (1.05, 3.36, 9.4 + k * .22)], .8) for k in range(7)]
    for r in pipes:
        b += tube(r, .078)
    for z in (8, 6.1, 4.7, 3.7, 2.95, 2.4, 1.95):
        b += "".join(seg((x, CEIL, z), (x, 3.28, z), T["metal_d"], .02) for x in (-.3, .66)) + front(z, -.34, .7, 3.25, 3.33, T["metal"]) + front(z - .005, -.34, .7, 3.3, 3.33, T["metal_l"]) + "".join(front(z - .01, -.245 + k * .125, -.155 + k * .125, 3.33, 3.4, T["metal_d"]) for k in range(7))
    b += tube(bend([(.62, 3.36, 2.95), (.62, 3.36, 3.35), (.86, 3.3, 3.35)], .16), .07) + box(.8, 1.1, 2.98, 3.42, 2.75, 3.3, grad((0, T["metal_l"]), (1, T["metal"])), T["metal_d"], T["metal_l"]) + "".join(circ(*P(x, y, 2.74), 3.4, T["metal_d"]) for x in (.83, 1.07) for y in (3.01, 3.39))
    for x, y, z in bulbs[::-1]:
        px, py = P(x, y, z)
        k = 1000 / z
        b += line([P(x, CEIL, z), (px, py)], T["ink"], max(1.6, k * .012)) + rr(px - k * .04, py - k * .1, k * .08, k * .11, 2, T["ink"]) + circ(px, py + k * .07, k * .07, "#fff9e6") + raw_glow(px, py + k * .07, k * .34, "#ffe2a3", .95) + "".join(ell(px, py + k * .065, k * .105 * q, k * .12, "none", f'stroke="{T["orange"]}" stroke-width="{f(max(1.2, k * .009))}"') for q in (.3, .75, 1)) + "".join(line([(px - k * .1, py + k * v), (px + k * .1, py + k * v)], T["orange"], max(1, k * .008)) for v in (.03, .1))
    b += "".join(line([P(2.45, 3.5, a), P(2.45, 3.5, c)], T["ink"], 2.4) for a, c in zip((1.8, 4.2, 6.6, 10.6), (4.2, 6.6, 10.6, 17)))
    # timber guardrail with netting
    rz = [2.0, 2.75, 3.7, 5, 6.9, 9.8, 14.5, 24]
    wood, wd = mix(T["brick"], T["yellow"], .22), mix(T["brick_d"], T["ink"], .15)
    b += "".join(line([P(R, y, 2), P(R, y, 24)], T["orange"], 1.2, 'opacity=".6"') for y in [.14 + k * .09 for k in range(11)]) + "".join(line([P(R, .1, z), P(R, 1.05, z)], T["orange"], 1.1, 'opacity=".55"') for z in [2.02 * 1.035 ** k for k in range(70)])
    for y, w in ((1.09, .13), (.58, .09), (.07, .16)):
        b += seg((R, y - .012, 1.9), (R, y - .012, 24), wd, w) + seg((R, y + .02, 1.9), (R, y + .02, 24), wood, w * .7)
    b += "".join(seg((R, 0, z), (R, 1.16, z), wd, .12) + seg((R - .015, 0, z), (R - .015, 1.16, z), wood, .07) for z in rz[1:-1])
    for r in pipes[::2]:
        run(r[::-1], 7)
    run([(1.5, 3.14, z) for z in tz][::-1], 8)
    return b + grade()


def winery():
    """The winery at harvest: stone cellar, tanks and their controls, patio lights and rows running to the sunset."""
    rng = random.Random(24)
    camera(420, 730, 1.7)
    b = sky(730, 330, (58, 21)) + treeline(rng, 730, -20, 1000, (8, 22), 2)
    b += rect(0, 738, W, H, grad((0, mix(T["grass_l"], T["leaf"][2], .3)), (.3, T["grass"]), (1, mix(T["grass"], T["ink"], .45)))) + glow(330, 744, 520, .7, 40)
    # vine rows running away
    vine = (mix(T["trees2"], T["grass"], .3), mix(T["trees"], T["grass"], .55), mix(T["grass_l"], T["leaf"][1], .25), mix(T["leaf"][2], T["grass_l"], .35), T["leaf"][3])
    leaves = []
    for xr in (-20, -16.6, -13.4, -10.4, -7.6, -5, -2.6, -.4):
        for z in [5.2 * 1.046 ** k for k in range(64)]:
            leaves.append((z, xr))
    for z, xr in sorted(leaves, reverse=True):
        x, y = P(xr, 0, z)
        k = 1000 / z
        if x < -k * .8:
            continue
        if z > 60:
            b += ell(x, y - k * 1, k * .5, k * .75, vine[1])
            continue
        b += (line([(x, y), (x, y - k * 1.75)], mix(T["brick_d"], T["ink"], .3), k * .06)) if int(z * 10) % 5 == 0 else ""
        fog = min(1, z / 70)
        r0 = min(k * .15, 6 + k * .045)
        for u_, v_ in sorted(((rng.uniform(-.4, .4), .55 + 1.2 * rng.random() ** .8) for _ in range(int(min(120, 7 + (k / r0) ** 2 * .6)))), key=lambda q: rng.random() + (q[1] - q[0]) * .5):
            tone = vine[min(4, max(0, int((v_ - .5) * 2.1 + (u_ + .3) * 1.7 + rng.uniform(-.9, .9))))]
            r = r0 * rng.uniform(.55, 1.15)
            cx, cy = x + u_ * k * (1.1 - .25 * abs(v_ - 1.1)), y - v_ * k
            tilt = rng.uniform(0, 180)
            b += f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(r)}" ry="{f(r * .68)}" transform="rotate({tilt:.0f} {f(cx)} {f(cy)})" fill="{mix(tone, T["hill"], fog * .35)}"/>'
        if z < 22 and rng.random() < .8:
            gx, gy = x + rng.uniform(-.1, .35) * k, y - rng.uniform(.6, .85) * k
            q = min(5.6, k * .034)
            b += "".join(circ(gx + a * q * 1.2, gy + c * q * 1.5, q, rng.choice(("#5a2a66", "#7a3f86", "#43204f"))) for a, c in ((-1, 0), (0, 0), (1, 0), (-.5, 1), (.5, 1), (0, 2)))
    # stone cellar
    X, z0, z1, top = 11, 9.4, 27, 5.2
    m = side(X, z0, z1, 0, top, grad((0, mix(T["brick_d"], T["wall_l"], .35)), (1, mix(T["brick"], T["wall_l"], .5)), x=1, y=0))
    y = 0
    while y < top:
        h, z = rng.uniform(.26, .42), z0
        while z < z1:
            w = rng.uniform(.4, .95)
            m += side(X - .01, z + .03, min(z1, z + w - .03), y + .03, min(top, y + h - .03), mix(mix(T["brick"], T["wall_l"], rng.uniform(.25, .75)), T["ink"], rng.uniform(0, .2)))
            z += w
        y += h
    gable = [(X, 0, z0), (X + 12, 0, z0), (X + 12, top + .3, z0), (X + 5.6, top + 5, z0), (X, top + .5, z0)]
    m += face(gable, grad((0, mix(T["brick"], T["wall_d"], .45)), (1, mix(T["brick_d"], T["ink"], .15)))) + clip([P(*q) for q in gable], "".join(front(z0 - .01, X + .03 + j * .8 - (r % 2) * .4, X + .77 + j * .8 - (r % 2) * .4, .03 + r * .36, .33 + r * .36, mix(mix(T["brick"], T["wall_d"], rng.uniform(.25, .7)), T["ink"], rng.uniform(.05, .28))) for r in range(27) for j in range(16)))
    m += face([(X - 1.1, top - .35, z0), (X - 1.1, top - .35, z1), (X + 5, top + 4.6, z1), (X + 5, top + 4.6, z0)], grad((0, mix(T["brick_d"], T["steel"], .5)), (1, mix(T["brick_d"], T["ink"], .3)))) + "".join(line([P(X - 1.1 + 6.1 * k / 11, top - .35 + 4.95 * k / 11, z0), P(X - 1.1 + 6.1 * k / 11, top - .35 + 4.95 * k / 11, z1)], T["ink"], 2, 'opacity=".45"') for k in range(1, 11)) + seg((X - 1.15, top - .42, z0 - .02), (X + 5.6, top + 4.95, z0 - .02), T["brick_d"], .3) + face([(X - 1.1, top - .55, z0), (X - 1.1, top - .55, z1), (X - 1.1, top - .3, z1), (X - 1.1, top - .3, z0)], T["brick_d"]) + "".join(seg((X - 1.05, top - .5, z), (X, top - .3, z), T["brick_d"], .16) for z in [z0 + 2.4 + k * 1.05 for k in range(14)])
    def arch(z_a, z_b, y0, y1, content, frame=.12):
        mid, r = (z_a + z_b) / 2, (z_b - z_a) / 2
        pts = lambda g: [P(X - .02, y0, z_a - g), *[P(X - .02, y1 + (r + g) * .75 * sin(a), mid - (r + g) * cos(a)) for a in [k * pi / 12 for k in range(13)]], P(X - .02, y0, z_b + g)]
        return poly(pts(frame), mix(T["wall_l"], T["concrete"], .4)) + clip(pts(0), content)
    for za in (24, 21.6, 14.2):
        q = [P(X, 1.2, za), P(X, 1.2, za + 1.2), P(X, 3.6, za + 1.2), P(X, 3.6, za)]
        m += arch(za, za + 1.2, 1.3, 2.7, room(q, rng, "lobby", 2) + line([lerp(q, 0, .5), lerp(q, 1, .5)], T["steel"], 3)) + glow(*P(X - .3, 2.2, za + .6), 1000 / za * 1.6, .6)
    door = rect(0, 0, W, H, grad((.4, mix(T["win"], "#ffffff", .15)), (.75, T["win2"])))
    for j in range(3):
        for k in range(5 - j):
            px, py = P(X, .42 + j * .72, 17.0 + k * .8 + j * .4)
            r = 1000 / (17.4 + k * .8) * .36
            door += ell(px, py, r * .86, r, mix(T["brick"], T["ink"], .12), f'stroke="{T["ink"]}" stroke-width="2.4"') + ell(px, py, r * .5, r * .62, "none", f'stroke="{T["brick_d"]}" stroke-width="2"')
    m += arch(16.6, 20.4, 0, 2.5, door, .2) + glow(*P(X - .6, 1.5, 18.4), 210, .95, 190)
    m += sconce(X, 3.5, 15.9, 2.6) + sconce(X, 3.5, 21.05, 2.6) + sconce(X, 3.6, 12.6, 2.8)
    # paving with the light on it
    yard = [P(1.6, 0, 60), P(X, 0, 60), P(X, 0, 9.4), P(30, 0, 9.4), P(30, 0, 4), P(3.4, 0, 4), P(2.6, 0, 9), P(2, 0, 20)]
    b += poly(yard, grad((0, mix(T["path"], T["brick"], .3)), (1, mix(T["path"], T["brick_d"], .45)))) + m + wet(m, 730 + 62, yard, .3 if T["lamp"] == 1 else .05, 8)
    for z in [4.4 * 1.16 ** k for k in range(17)]:
        b += line([P(2 + 8 / z, 0, z), P(X if z > 9.4 else 24, 0, z)], T["brick_d"], 1.6, 'opacity=".4"')
    b += "".join(line([P(x, 0, 4.2), P(x, 0, 50)], T["brick_d"], 1.3, 'opacity=".3"') for x in (4, 5.4, 6.8, 8.2, 9.6))
    b += glow(*P(9.6, 0, 18), 330, .9, 46)
    # barrels along the wall
    for z, n in ((14.6, 1), (13.4, 2), (12.3, 1)):
        px, py = P(X - .7, 0, z)
        k = 1000 / z
        b += shadow(px, py, k * .6, k * .12, .7)
        for j in range(n):
            yb = py - j * k * .95
            b += f'<path d="M{f(px - k * .3)} {f(yb)}Q{f(px - k * .42)} {f(yb - k * .47)} {f(px - k * .3)} {f(yb - k * .94)}H{f(px + k * .3)}Q{f(px + k * .42)} {f(yb - k * .47)} {f(px + k * .3)} {f(yb)}Z" fill="{grad((0, mix(T["brick"], T["yellow"], .2)), (.5, T["brick"]), (1, T["brick_d"]), x=1, y=0)}"/>' + "".join(rect(px - k * w, yb - k * v, k * w * 2, k * .055, T["steel"]) for v, w in ((.14, .33), (.32, .37), (.68, .37), (.86, .33))) + ell(px, yb - k * .94, k * .3, k * .07, mix(T["brick"], T["wall_l"], .4))
    # tanks at the near end, with catwalk, controls and conduit
    tanks = ((12.7, 11.4, 1.2, 6.4), (13.9, 9.0, 1.2, 6.2))
    for x, z, r, h in tanks:
        k = 1000 / z
        px, base = P(x, .7, z)
        tp = P(x, h, z)[1]
        w = k * r
        g = grad((0, mix(T["metal"], T["win2"], .35 * T["lamp"])), (.16, mix(T["metal_l"], "#ffffff", .4)), (.36, T["metal"]), (.62, T["metal_d"]), (.85, T["metal"]), (1, T["metal_d"]), x=1, y=0)
        b += shadow(px, P(x, 0, z)[1], w * 1.2, k * .22, .8) + "".join(rect(px + q * w - k * .06, base - 4, k * .12, k * .74, T["metal_d"]) for q in (-.8, -.25, .3, .8)) + f'<path d="M{f(px - w)} {f(base)}L{f(px - w * .2)} {f(base + k * .3)}H{f(px + w * .2)}L{f(px + w)} {f(base)}Z" fill="{g}"/>' + rect(px - w, tp, w * 2, base - tp, g) + ell(px, tp, w, w * .2, T["metal_l"]) + "".join(rect(px - w, tp + (base - tp) * v, w * 2, k * .05, T["metal_d"], 'opacity=".7"') for v in (.18, .5, .82)) + "".join(rect(px - w, tp + (base - tp) * v, w * 2, k * .5, T["metal_d"], 'opacity=".18"') for v in (.26, .58))
        b += rr(px - w * .5, base - k * 1.0, k * .56, k * .72, k * .26, T["metal_l"], f'stroke="{T["metal_d"]}" stroke-width="4"') + circ(px - w * .5 + k * .28, base - k * .64, k * .07, T["metal_d"]) + circ(px + w * .25, base - k * 1.7, k * .13, "#ffffff", f'stroke="{T["steel"]}" stroke-width="4"') + line([(px + w * .25, base - k * 1.7), (px + w * .25 + k * .07, base - k * 1.76)], T["orange"], 3)
    cp = [(9.6, 0, 8.3), (9.6, 0, 7.4)]
    b += "".join(seg((9.75, 0, z), (9.75, 1.1, z), T["metal_d"], .1) for z in (7.42, 8.28)) + shadow(*P(9.9, 0, 7.6), 120, 18, .8) + cabinet(9.6, 10.05, 1.0, 2.35, 7.3, 8.4) + "".join(tube([(9.8, 1.0, 7.45 + k * .22), (9.8, .1, 7.45 + k * .22)], .08) for k in range(4))
    pr = [bend([(9.85, 2.35, 7.5 + k * .16), (9.85, 3.0 + k * .13, 7.5 + k * .16), (11.8, 3.0 + k * .13, 7.5 + k * .16)], .34) for k in range(4)]
    for r in pr:
        b += tube(r, .085)
    # patio poles and lights
    poles = ((3.2, 7.2), (3.2, 13), (3.2, 22))
    wires = []
    for x, z in poles[::-1]:
        b += shadow(*P(x, 0, z), 300 / z, 40 / z, .8) + tube([(x, 0, z), (x, 4.1, z)], .13, T["brick_d"], T["brick"], T["ink"])
    for (x, z), (xe, ze) in (((3.2, 22), (X - 1, 23.5)), ((3.2, 13), (X - 1, 21)), ((3.2, 13), (X - 1, 15)), ((3.2, 7.2), (X - 1, 13.4)), ((3.2, 7.2), (X - 1.0, 10.2))):
        pts = []
        for t in [k / 24 for k in range(25)]:
            pts.append((x + (xe - x) * t, 4.0 + .75 * t - 3.0 * t * (1 - t) * .62, z + (ze - z) * t))
        wires.append(pts)
    for (x0_, za), (x1_, zb) in zip(poles, poles[1:]):
        wires.append([(3.2, 4.0 - 2.6 * t * (1 - t) * .6, za + (zb - za) * t) for t in [k / 24 for k in range(25)]])
    for pts in wires:
        b += line([P(*p) for p in pts], T["ink"], 2.4)
        for p in pts[1:-1:2]:
            px, py = P(*p)
            k = 1000 / p[2]
            b += glow(px, py + k * .12, k * .42, .62) + line([(px, py), (px, py + k * .07)], T["ink"], max(1.4, k * .02)) + ell(px, py + k * .13, k * .055, k * .072, "#fff6dc" if T["lamp"] else mix(T["yellow"], "#ffffff", .5))
    for r in pr:
        run(r, 5)
    # table, barrel tops and planting in front
    for x, z in ((5.6, 9), (6.6, 13.5)):
        px, py = P(x, 0, z)
        k = 1000 / z
        b += shadow(px, py, k * .7, k * .13, .8) + rect(px - k * .03, py - k * .74, k * .06, k * .74, T["steel"]) + ell(px, py, k * .26, k * .05, T["steel"]) + ell(px, py - k * .74, k * .52, k * .1, mix(T["brick"], T["yellow"], .15)) + ell(px, py - k * .76, k * .52, k * .1, mix(T["brick"], T["wall_l"], .3))
        b += rr(px - k * .16, py - k * 1.1, k * .09, k * .3, 3, mix(T["trees2"], T["ink"], .2)) + rect(px - k * .135, py - k * 1.2, k * .04, k * .12, mix(T["trees2"], T["ink"], .2)) + rect(px - k * .16, py - k * .98, k * .09, k * .1, T["wall_l"]) + "".join(f'<path d="M{f(px + k * q)} {f(py - k * .98)}q{f(k * .055)} {f(k * .16)} {f(k * .055)} {f(k * .03)}" fill="none"/>' + ell(px + k * q, py - k * .94, k * .05, k * .065, "#7a2540") + ell(px + k * q, py - k * .975, k * .05, k * .02, "#ffffff", 'opacity=".6"') + line([(px + k * q, py - k * .88), (px + k * q, py - k * .77)], "#ffffff", max(1.4, k * .012), 'opacity=".8"') for q in (.08, .24))
        for sx in (-1, 1):  # stools
            qx = px + sx * k * .82
            b += shadow(qx, py + k * .03, k * .28, k * .06, .7) + "".join(line([(qx + a * k * .15, py + k * .03), (qx + a * k * .08, py - k * .44)], T["steel"], max(2, k * .03)) for a in (-1, 1)) + ell(qx, py - k * .45, k * .19, k * .05, T["brick"])
    b += "".join(blades(rng, x, y, h, (T["grass_l"], T["leaf"][2], T["grass"], mix(T["leaf"][0], "#7a3f86", .5))) for x, y, h in ((1080, 1078, 80), (1180, 1086, 96), (1300, 1084, 74), (1720, 1088, 90), (1840, 1086, 110)))
    return b + grade()


def water():
    """A water plant from the walkway: blue headers and pumps, their controls, and the open basins beyond."""
    rng = random.Random(25)
    camera(420, 690, 1.7)
    b = sky(690, 250, (41, 21)) + treeline(rng, 690, -20, 1100, (24, 74), 6)
    # far structures: domed digesters and a tower
    for cx, w, tp, cap in ((520, 190, 566, 46), (724, 226, 542, 54)):
        g = grad((0, mix(T["concrete"], T["win2"], .2)), (.35, T["concrete"]), (1, T["concrete_d"]), x=1, y=0)
        b += rect(cx - w / 2, tp, w, 170, g) + f'<path d="M{cx - w / 2} {tp + 1}Q{cx - w * .3} {tp - cap} {cx} {tp - cap}Q{cx + w * .3} {tp - cap} {cx + w / 2} {tp + 1}Z" fill="{grad((0, T["metal_l"]), (1, T["metal_d"]))}"/>' + rect(cx - w / 2 - 4, tp - 3, w + 8, 10, T["metal_d"]) + "".join(line([(cx - w / 2 + w * k, tp + 8), (cx - w / 2 + w * k, tp + 170)], T["concrete_d"], 1.8, 'opacity=".5"') for k in (.12, .3, .5, .7, .88)) + line([(cx, tp - cap), (cx, tp - cap - 20)], T["steel"], 4)
        work.beacon(cx, tp - cap - 23, 4)
    b += line([(520, 512), (520, 500), (724, 500), (724, 482)], T["pipe_d"], 8)
    tx = 214
    b += "".join(line([(tx + k, 700), (tx + k * .6, 470)], T["steel"], 6) for k in (-52, -18, 18, 52)) + "".join(line([(tx - 52 + 21 * u, 700 - 230 * u), (tx + 52 - 21 * v, 700 - 230 * v)], T["steel"], 2.4) for u, v in ((0, .33), (.33, 0), (.33, .66), (.66, .33), (.66, 1), (1, .66))) + f'<path d="M{tx - 74} 430C{tx - 74} 372 {tx + 74} 372 {tx + 74} 430C{tx + 74} 470 {tx + 40} 484 {tx} 484C{tx - 40} 484 {tx - 74} 470 {tx - 74} 430Z" fill="{grad((0, mix(T["metal_l"], T["win2"], .25)), (.4, T["metal"]), (1, T["metal_d"]), x=1, y=0)}"/>' + line([(tx - 78, 438), (tx + 78, 438)], T["steel"], 4)
    work.beacon(tx, 380, 5)
    b += rect(0, 698, W, H, grad((0, T["grass"]), (1, mix(T["grass"], T["ink"], .4))))
    # the building
    X, z0, z1, top = 11.6, 7.6, 40, 6.4
    m = side(X, z0, z1, 0, top, grad((0, mix(T["wall_d"], T["brick_d"], .35)), (1, mix(T["wall"], T["brick"], .3)), x=1, y=0)) + side(X, z0, z1, 0, 2.2, grad((0, T["brick_d"]), (1, T["brick"]), x=1, y=0)) + courses(X, z0, z1, 0, 2.2, .22, T["brick_d"], .6, .5) + side(X, z0, z1, 2.16, 2.32, T["concrete"]) + "".join(line([P(X, 2.3, z), P(X, top, z)], T["steel"], 1.4, 'opacity=".5"') for z in [z0 * 1.045 ** k for k in range(38)]) + side(X, z0, z1, top - .3, top + .1, T["steel"]) + side(X, z0, z1, top + .02, top + .12, T["metal_l"])
    for za, zb in ((12.6, 16.8), (18, 23), (24.6, 31), (32.6, 39)):
        m += side(X - .02, za, zb, 2.75, 5.3, T["steel"])
        for q in band(X - .03, za + .1, zb - .1, 4, 2.85, 5.2, .03):
            m += room(q, rng, "lobby", 1) + "".join(line([lerp(q, 0, v), lerp(q, 1, v)], T["steel"], 2) for v in (.33, .66))
    m += sconce(X, 5.65, 17.4, 4.6) + sconce(X, 5.65, 24, 4.6) + sconce(X, 5.4, 11.2, 4.2) + sconce(X, 5.65, 31.8, 4.6)
    b += m
    # basins: concrete walls, water below the walkway level, then rails
    x0, x1, lvl = -30, 3.2, -.55
    b += poly([P(-60, 0, 60), P(X, 0, 60), P(X, 0, 2.6), P(-6, 0, 2.6)], grad((0, T["concrete_d"]), (.5, T["concrete"]), (1, mix(T["concrete"], T["concrete_d"], .4))))
    for za, zb in ((17.4, 34), (4.4, 15.6)):
        wtr = [P(x0, lvl, za), P(x1, lvl, za), P(x1, lvl, zb), P(x0, lvl, zb)]
        hole = [P(x0, 0, za), P(x1, 0, za), P(x1, 0, zb), P(x0, 0, zb)]
        wtr2 = [P(x0, lvl, max(2.4, za - 1)), P(x1, lvl, max(2.4, za - 1)), P(x1, lvl, zb), P(x0, lvl, zb)]
        inner = poly(hole, mix(T["concrete_d"], T["ink"], .3)) + front(zb, x0, x1, lvl, 0, mix(T["concrete_d"], T["ink"], .12)) + poly([P(x0, lvl, max(2.4, za - 1)), P(x1, lvl, max(2.4, za - 1)), P(x1, lvl, zb), P(x0, lvl, zb)], grad((0, mix(T["water"][0], T["sky"][5], .55)), (.4, T["water"][0]), (1, T["water"][1])))
        y0_ = P(0, lvl, zb)[1]
        inner += clip(wtr2, "".join(line([(x, y), (x + rng.uniform(30, 190) * (y - 660) / 160, y)], rng.choice(("#ffffff", T["sky"][4], T["sky"][5])), rng.uniform(1.2, 3), f'opacity="{rng.uniform(.12, .42):.2f}"') for x, y in ((rng.uniform(-100, 1150), y0_ + (1080 - y0_) * rng.random() ** 1.3) for _ in range(150))))
        inner += "".join(glow(x, y0_ + 60, 26, .8, 120) for x in (470, 640, 800, 930))
        inner += "".join(front(zb - .8 - k * 2.6, x0, x1, lvl, lvl + .16, mix(T["metal"], T["concrete"], .4)) + line([P(x0, lvl + .16, zb - .8 - k * 2.6), P(x1, lvl + .16, zb - .8 - k * 2.6)], T["metal_l"], 2.4) for k in range(5) if zb - .8 - k * 2.6 > za)
        b += clip(hole, inner) + line([P(x0, 0, zb), P(x1, 0, zb), P(x1, 0, za)], mix(T["concrete"], "#ffffff", .4), 3)
        if za < 10:
            for k in range(3):
                cxr, cyr = P(-1.6 + k * 1.9, lvl, 8.4 + k * 2.2)
                for j in range(3):
                    MOTION.append(f'<ellipse class="ewb-ring" style="--k:{j + k * .4:.1f};transform-origin:{f(cxr)}px {f(cyr)}px" cx="{f(cxr)}" cy="{f(cyr)}" rx="{150 - k * 34}" ry="{26 - k * 7}"/>')
    b += "".join(line([P(3.6, 0, z), P(X, 0, z)], T["concrete_d"], 1.8, 'opacity=".5"') for z in (5, 6.6, 9, 12.5, 18))
    # rails round the basins
    def rail(p, n):
        o = ""
        for (xa, za), (xb, zb) in p:
            for y, w in ((1.07, .06), (.56, .045), (.08, .09)):
                o += seg((xa, y, za), (xb, y, zb), mix(T["yellow"], T["ink"], .4), w * 1.25) + seg((xa, y + .008, za), (xb, y + .008, zb), T["yellow"], w)
            for k in range(n + 1):
                t = k / n
                # even steps on the picture, not in space
                z = 1 / (1 / za + (1 / zb - 1 / za) * t) if za != zb else za
                x = xa + (xb - xa) * ((z - za) / (zb - za) if za != zb else t)
                o += seg((x, 0, z), (x, 1.07, z), T["yellow"], .055)
        return o
    b += rail((((3.45, 34), (3.45, 17.4)),), 6) + rail((((-9, 16.5), (3.45, 16.5)),), 9)
    # headers, valves and pumps on plinths
    blue, bl, bd = {1.0: ("#2e6aa3", "#8cc0ea", "#16385a"), 0.0: ("#3f8fd6", "#d2ebff", "#215d94"), .35: ("#6d7f86", "#dfe6e2", "#46545a")}[T["lamp"]]
    pipe = lambda pts, w: tube(pts, w, blue, bl, bd)
    b += glow(*P(8, 0, 12), 520, .5, 70)
    def flange(x, y, z, w, axis="z"):
        px, py = P(x, y, z)
        k = 1000 / z
        return (ell(px, py, k * w * .72, k * w * .72, bd) + ell(px - k * .015, py, k * w * .66, k * w * .66, blue) + "".join(circ(px + k * w * .56 * cos(a), py + k * w * .56 * sin(a), k * .022, T["metal_l"]) for a in [q * pi / 4 for q in range(8)])) if axis == "z" else rect(px - k * w * .68, py - k * .06, k * w * 1.36, k * .12, bd) + rect(px - k * w * .64, py - k * .045, k * w * 1.28, k * .05, bl)
    hx, hy, hw = 9.3, 1.15, .72
    b += "".join(shadow(*P(x, 0, z), 900 / z, 120 / z, .7) for x, z in ((hx, 24), (hx, 18), (hx, 13), (hx, 10)))
    b += "".join(box(hx - .3, hx + .3, 0, hy - .3, z, z + .4, T["concrete_d"], T["concrete"], T["concrete"]) for z in (30, 22, 16, 11.8, 9.2))
    for za, zb in zip((38, 27, 19, 14, 10.4), (27, 19, 14, 10.4, 8.4)):
        b += pipe([(hx, hy, za), (hx, hy, zb)], hw) + flange(hx, hy, zb, hw * 1.12)
    for z in (24, 17.2, 12.4):  # risers into the building, each with a valve wheel
        b += pipe(bend([(hx, hy, z), (hx, 3.35, z), (X - .1, 3.35, z)], .6), .46) + face([(X - .04, 3.35 + .4 * cos(a), z + .4 * sin(a)) for a in [q * pi / 10 for q in range(20)]], bd) + face([(X - .06, 3.35 + .34 * cos(a), z + .34 * sin(a)) for a in [q * pi / 10 for q in range(20)]], blue) + face([(X - .07, 3.35 + .34 * cos(a), z + .34 * sin(a)) for a in [q * pi / 10 for q in range(10, 20)]], bl, 'opacity=".35"') + flange(hx, 1.95, z, .5, "y") + flange(hx, 2.4, z, .5, "y")
        px, py = P(hx - .32, 2.18, z)
        k = 1000 / z
        b += line([P(hx, 2.18, z), (px - k * .1, py)], T["metal_d"], k * .07)
        b += ell(px - k * .14, py, k * .13, k * .27, "none", f'stroke="{mix(T["orange"], T["ink"], .25)}" stroke-width="{f(k * .055)}"') + ell(px - k * .155, py, k * .13, k * .27, "none", f'stroke="{T["orange"]}" stroke-width="{f(k * .035)}"') + "".join(line([(px - k * .14 - k * .12 * cos(a), py - k * .26 * sin(a)), (px - k * .14 + k * .12 * cos(a), py + k * .26 * sin(a))], T["orange"], k * .025) for a in (.4, 1.45, 2.5))
    for z in (20.4, 14.6, 10.2):  # pump sets
        k = 1000 / z
        px, py = P(6.6, 0, z)
        b += shadow(px + k * .1, py, k * 1.3, k * .2, .85) + box(5.5, 7.9, 0, .34, z - .45, z + .7, T["concrete_d"], T["concrete"], mix(T["concrete"], "#ffffff", .25))
        b += pipe([(7.3, .95, z + .1), (hx, .95, z + .1)], .4)
        q = P(5.75, 1.42, z)
        b += rr(q[0], q[1], k * 1.0, k * .82, k * .1, grad((0, bl), (.3, blue), (1, bd))) + "".join(rect(q[0] + k * (.12 + j * .1), q[1] + k * .04, k * .035, k * .74, bd, 'opacity=".75"') for j in range(8)) + rr(q[0] - k * .12, q[1] + k * .08, k * .2, k * .66, k * .08, bd) + rr(q[0] + k * .32, q[1] - k * .2, k * .34, k * .24, 3, T["metal"], f'stroke="{T["metal_d"]}" stroke-width="2"') + rect(q[0] + k * .08, q[1] + k * .8, k * .84, k * .28, bd)
        c = P(7.3, .98, z)
        b += rect(q[0] + k * 1.0, c[1] - k * .08, k * .3, k * .16, T["metal"]) + rr(q[0] + k * 1.0, c[1] - k * .26, k * .24, k * .52, 4, T["orange"]) + circ(c[0], c[1], k * .5, bd) + circ(c[0] - k * .02, c[1] - k * .01, k * .46, grad((0, bl), (.35, blue), (1, bd))) + circ(c[0] - k * .02, c[1], k * .22, bd) + circ(c[0] - k * .03, c[1], k * .18, blue) + "".join(circ(c[0] - k * .02 + k * .35 * cos(a), c[1] + k * .35 * sin(a), k * .035, T["metal_l"]) for a in [j * pi / 4 for j in range(8)]) + rect(c[0] - k * .34, c[1] + k * .4, k * .68, k * .26, bd)
    # controls on the near wall, with conduit to each pump
    runs = [bend([(X - .12, 2.6, 8.3 + k * .17), (X - .12, 4.35 + k * .14, 8.3 + k * .17), (X - .12, 4.35 + k * .14, 11.5 + k * .3)], .5) for k in range(5)]
    b += "".join(tube([(p[0] + .02, p[1] - .07, p[2] + .02) for p in r], .1, mix(T["ink"], T["wall_d"], .35), mix(T["ink"], T["wall_d"], .35), mix(T["ink"], T["wall_d"], .35)) for r in runs)
    b += "".join(tube(r, .088) for r in runs) + "".join(seg((X - .2, 4.2, z), (X - .2, 5.05, z), T["metal_d"], .07) for z in (9.6, 10.8)) + cabinet(X - .5, X, .85, 2.75, 8.0, 9.7, 3) + "".join(tube([(X - .25, .85, 8.15 + k * .3), (X - .25, 0, 8.15 + k * .3)], .09) for k in range(5))
    b += front(7.6, X, 18, 0, top, grad((0, T["brick_d"]), (1, T["brick"]))) + "".join(line([P(X, .22 * k, 7.6), P(18, .22 * k, 7.6)], T["brick_d"], 1.4, 'opacity=".7"') for k in range(1, 30)) + front(7.6, X, 18, top - .3, top + .1, T["steel"])
    # near rail beside the walkway
    b += rail((((3.45, 15.8), (3.45, 3.1)),), 9)
    for r in runs[::2]:
        run(r[::-1], 5)
    return b + grade()


def care():
    """A long term care home at last light: rooms lit, garden path, and the service entrance on the near wall."""
    rng = random.Random(26)
    camera(300, 740, 1.7)
    b = sky(740, 150, (52, 21)) + treeline(rng, 740, -20, 900, (26, 84), 6)
    b += rect(0, 748, W, H, grad((0, T["grass_l"]), (.25, T["grass"]), (1, mix(T["grass"], T["ink"], .45))))
    X, z0, z1, top = 11.4, 8.6, 40, 5.7
    siding, sd = mix(T["wall_l"], T["concrete"], .25), mix(T["wall_l"], T["wall_d"], .6)
    roof, rd = mix(T["steel"], T["brick_d"], .3), mix(T["steel"], T["ink"], .35)

    def wall(x, a, c):
        o = side(x, a, c, 0, top, grad((0, sd), (1, siding), x=1, y=0)) + "".join(line([P(x, y, a), P(x, y, c)], T["wall_d"], 1.3, 'opacity=".5"') for y in [3 + k * .18 for k in range(15)])
        return o + side(x, a, c, 0, 2.85, grad((0, T["brick_d"]), (1, T["brick"]), x=1, y=0)) + courses(x, a, c, 0, 2.85, .2, T["brick_d"], .6, .45) + side(x, a, c, 2.8, 3.0, T["concrete"])

    def window(x, a, c, y0, y1):
        o = side(x - .02, a - .12, c + .12, y0 - .14, y1 + .14, mix(T["wall_l"], "#ffffff", .4))
        q = band(x - .03, a, c, 1, y0, y1, 0)[0]
        o += room(q, rng, "ward", 2)
        cur = mix(T["win"], "#ffffff", .45)
        return o + part(q, 0, .13, 0, 1, cur, 'opacity=".9"') + part(q, .87, 1, 0, 1, cur, 'opacity=".9"') + line([lerp(q, 0, .68), lerp(q, 1, .68)], T["steel"], 2)
    m = wall(X, z0, z1)
    # roof with its ridge, then the gabled bays in front of it
    m += face([(X - .7, top - .15, z0), (X - .7, top - .15, z1), (X + 5, top + 3.6, z1), (X + 5, top + 3.6, z0)], grad((0, roof), (1, rd))) + "".join(line([P(X - .7 + 5.7 * k / 12, top - .15 + 3.75 * k / 12, z0), P(X - .7 + 5.7 * k / 12, top - .15 + 3.75 * k / 12, z1)], T["ink"], 1.8, 'opacity=".4"') for k in range(1, 12)) + side(X - .7, z0, z1, top - .4, top - .1, T["wall_l"])
    for a in (10.2, 12.6, 20.2, 22.2, 30.4, 33.2, 36):
        m += window(X, a, a + 1.25, 3.7, 5.05) + (window(X, a, a + 1.25, .95, 2.35) if a not in (20.2, 22.2) else "")
    # entrance between the bays
    lob = band(X - .04, 19.4, 24, 5, .1, 2.7, .02)
    m += "".join(room(q, rng, "lobby", 1) for q in lob) + glow(*P(X - 1.5, 1.4, 21.6), 210, .95, 130)
    for a in (28.6, 14.6):
        B, c, mid = X - 1.5, a + 3.6, a + 1.8
        m += front(a, B, X, 0, top, grad((0, mix(sd, T["ink"], .15)), (1, mix(sd, T["ink"], .3)))) + front(a, B, X, 0, 2.85, mix(T["brick_d"], T["ink"], .15)) + wall(B, a, c)
        m += face([(B - .37, top - .32, c + .38), (B - .37, top + 2.05, mid), (B, top + 1.9, mid), (B, top - .2, c)], sd)
        m += face([(B, top, a), (B, top, c), (B, top + 1.9, mid)], siding) + "".join(line([P(B, top + k * .2, a + 1.8 * k * .2 / 1.9), P(B, top + k * .2, c - 1.8 * k * .2 / 1.9)], T["wall_d"], 1.2, 'opacity=".5"') for k in range(1, 9))
        m += face([(B - .35, top - .3, a - .35), (B - .35, top + 2.05, mid), (X + 2.6, top + 2.05, mid), (X + .4, top - .3, a - .35)], grad((0, roof), (1, rd))) + seg((B - .37, top - .32, a - .38), (B - .37, top + 2.05, mid), mix(T["wall_l"], "#ffffff", .35), .2) + seg((B - .37, top + 2.05, mid), (B - .37, top - .32, c + .38), mix(T["wall_l"], "#ffffff", .35), .2)
        q = [P(B - .02, top + .5 + .3 * cos(k), mid + .3 * sin(k)) for k in [j * pi / 8 for j in range(16)]]
        m += poly(q, T["win"], f'stroke="{T["steel"]}" stroke-width="3"')
        for y0, y1 in ((.95, 2.4), (3.6, 5)):
            m += window(B, a + .45, a + 1.6, y0, y1) + window(B, a + 2, a + 3.15, y0, y1)
        m += "".join(circ(*P(B - .2, .8 + rng.uniform(-.06, .1), a + .45 + rng.uniform(0, 2.7)), 1000 / a * .055, rng.choice(("#e9607a", "#ffd0dc", "#f6b04a", T["grass_l"], T["grass"]))) for _ in range(46))
    # covered entrance on timber posts
    m += flat(3.05, 6.2, X, 19, 24.6, mix(T["win2"], T["brick"], .35)) + "".join(ell(*P(x, 3.04, z), 6.5, 2.2, "#fffbe9") for x in (7.2, 8.8, 10.4) for z in (20, 21.8, 23.6)) + front(19, 6.2, X, 3.05, 3.5, mix(T["wall_l"], "#ffffff", .3)) + side(6.2, 19, 24.6, 3.05, 3.5, T["wall_l"]) + face([(6, 3.48, 18.8), (X, 3.48, 18.8), (X, 5.3, 21.8), (6, 5.3, 21.8)], grad((0, roof), (1, rd))) + face([(6, 3.48, 18.8), (6, 5.3, 21.8), (6, 3.48, 24.8)], siding)
    for z in (24.2, 19.4):
        for x in (6.5, 9):
            m += box(x - .22, x + .22, 0, .85, z, z + .44, T["concrete_d"], T["concrete"], T["concrete"]) + seg((x, .85, z), (x, 3.05, z), T["brick"], .26) + seg((x - .06, .85, z), (x - .06, 3.05, z), mix(T["brick"], T["yellow"], .3), .08)
    m += sconce(X, 3.35, 11.95, 2.6) + sconce(X, 3.35, 26.4, 2.4) + sconce(X, 3.35, 9.2 + .5, 2.6)
    # gable end facing us
    gable = [(X, 0, z0), (X + 11, 0, z0), (X + 11, top, z0), (X + 5, top + 3.7, z0), (X, top + .35, z0)]
    m += face(gable, grad((0, mix(sd, T["ink"], .12)), (1, mix(sd, T["ink"], .32)))) + front(z0 - .01, X, 24, 0, 2.85, grad((0, mix(T["brick"], T["ink"], .1)), (1, T["brick_d"]))) + "".join(line([P(X, .2 * k, z0), P(24, .2 * k, z0)], T["brick_d"], 1.3, 'opacity=".6"') for k in range(1, 15)) + front(z0 - .02, X, 24, 2.8, 3, T["concrete"]) + clip([P(*q) for q in gable], "".join(line([P(X, 3 + .18 * k, z0), P(24, 3 + .18 * k, z0)], T["wall_d"], 1.3, 'opacity=".45"') for k in range(1, 40))) + seg((X - .75, top - .3, z0 - .03), (X + 5, top + 3.75, z0 - .03), mix(T["wall_l"], "#ffffff", .3), .26)
    b += m
    # walks and garden
    walk = [P(1.2, 0, 60), P(6.2, 0, 40), P(9.6, 0, 25), P(9.6, 0, 18.6), P(7.4, 0, 13), P(6.9, 0, 9), P(7.3, 0, 6), P(7.3, 0, 4), P(3.1, 0, 4), P(3, 0, 7), P(3.6, 0, 11), P(4, 0, 17), P(2.6, 0, 30)]
    b += poly(walk, grad((0, mix(T["path"], T["concrete_d"], .4)), (1, T["path"]))) + wet(m, 800, walk, .26 if T["lamp"] == 1 else .05, 9) + "".join(line([P(x0, 0, z), P(x1, 0, z)], T["concrete_d"], 1.7, 'opacity=".5"') for x0, x1, z in ((3.1, 7.3, 5), (3, 7.2, 6.4), (3.2, 6.9, 8.2), (3.5, 7, 10.6), (3.8, 7.8, 14), (3.9, 9.3, 18.5)))
    b += "".join(line([(x, y), (x + rng.uniform(-3, 3), y - rng.uniform(5, 13) * (y / 1080))], rng.choice((T["grass_l"], T["grass"], mix(T["grass"], T["ink"], .3))), 2) for x, y in ((rng.uniform(0, 700), rng.uniform(830, 1078)) for _ in range(900)) if x < 300 + 3 * 1700 / (y - 740) - 14)
    green = (mix(T["trees2"], T["grass"], .3), mix(T["trees"], T["grass"], .5), mix(T["grass_l"], T["leaf"][1], .22))
    for z in (27, 23.8, 13.8, 12.6, 11.5, 10.5):
        px, py = P(X - (1.9 if z < 14 or z > 26 else .7), 0, z)
        b += shrub(rng, px, py + 6, 1000 / z * .42, green)
    flowers = ("#e9607a", "#ffd0dc", "#f6b04a", "#ffffff", "#b58ae0")
    for x0, x1, a, c in ((8.2, 9.9, 9.7, 12.6),):  # raised bed at a height you can reach from a chair
        b += shadow(*P(x0 + .3, 0, a), 190, 26, .7) + box(x0, x1, 0, .72, a, c, mix(T["brick"], T["yellow"], .12), mix(T["brick"], T["yellow"], .25), mix(T["brick_d"], T["ink"], .4)) + "".join(line([P(x0, y, a), P(x0, y, c)], T["brick_d"], 2) for y in (.24, .48)) + "".join(line([P(x0, y, a), P(x1, y, a)], T["brick_d"], 2) for y in (.24, .48))
        for z in [c - .15 - k * .2 for k in range(14)]:
            for x in [x0 + .2 + j * .22 for j in range(7)]:
                px, py = P(x + rng.uniform(-.08, .08), .72, z)
                k = 1000 / z
                b += "".join(circ(px + rng.uniform(-.1, .1) * k, py - rng.uniform(0, .26) * k, k * rng.uniform(.03, .06), rng.choice(green)) for _ in range(4)) + circ(px + rng.uniform(-.08, .08) * k, py - rng.uniform(.18, .36) * k, k * rng.uniform(.026, .042), rng.choice(flowers))
    # bench
    for z in (15.2,):
        k = 1000 / z
        px, py = P(1.3, 0, z)
        b += shadow(px + k, py, k * 1.1, k * .13, .7) + "".join(rect(px + q * k, py - k * .46, k * .07, k * .46, T["steel"]) for q in (.1, 1.8)) + "".join(rect(px, py - k * v, k * 2, k * .07, mix(T["brick"], T["yellow"], .2)) for v in (.5, .72, .86, 1.0))
    b += maple(rng, 112, 806, 236) + maple(rng, 318, 796, 150) + maple(rng, 560, 806, 176)
    # handrail beside the walk
    rz = [30, 19, 13.4, 10, 7.8, 6.2, 5.1]
    xr = lambda z: 3.0 + .06 * max(0, z - 7)
    for za, zb in zip(rz, rz[1:]):
        for y in (.95, .62):
            b += seg((xr(za), y, za), (xr(zb), y, zb), T["metal_d"], .075) + seg((xr(za), y + .015, za), (xr(zb), y + .015, zb), T["metal_l"], .035)
    b += "".join(seg((xr(z), 0, z), (xr(z), .97, z), T["metal_d"], .07) for z in rz[1:])
    for x, z in ((3.9, 26), (3.6, 18), (6.75, 11.8), (6.7, 8.6), (2.5, 11), (2.3, 7.6)):  # path lights
        px, py = P(x, 0, z)
        h = 1000 / z * .85
        b += glow(px, py + 2, h * 1.6, 1, h * .34) + rect(px - h * .07, py - h * .7, h * .14, h * .7, grad((0, mix(T["steel"], T["metal"], .3)), (1, T["ink"]), x=1, y=0)) + rect(px - h * .08, py - h * .94, h * .16, h * .26, "#fff3cf") + rect(px - h * .1, py - h, h * .2, h * .07, T["steel"]) + glow(px, py - h * .8, h * .55, .85)
    # service entrance: pad transformer, splitter, meter and conduit to the attic
    pz0, pz1 = 6.7, 8.1
    b += poly([P(8.1, 0, 8.6), P(20, 0, 8.6), P(20, 0, 5.4), P(7.8, 0, 5.4)], grad((0, T["concrete_d"]), (1, mix(T["concrete"], T["concrete_d"], .4))))
    gz = z0 - .08
    fr = [bend([(11.8 + k * .17, 2.3, gz), (11.8 + k * .17, 3.45 + (3 - k) * .15, gz), (17, 3.45 + (3 - k) * .15, gz)], .3) for k in range(4)]
    for r in fr:
        b += tube([(p_[0] + .03, p_[1] - .06, p_[2] + .02) for p_ in r], .1, mix(T["ink"], T["brick_d"], .4), mix(T["ink"], T["brick_d"], .4), mix(T["ink"], T["brick_d"], .4)) + tube(r, .085)
    b += "".join(front(gz - .03, x, x + .06, 3.35, 4.05, T["metal_d"]) for x in (12.8, 14.2))
    b += front(z0 - .02, 11.7, 12.86, .72, 2.16, mix(T["ink"], "#000000", .2), 'opacity=".3"') + box(11.65, 12.7, .85, 2.3, 8.15, 8.55, grad((0, T["metal_l"]), (1, T["metal"])), T["metal_d"], T["metal_l"]) + front(8.14, 11.71, 12.64, .92, 2.23, "none", f'stroke="{T["metal_d"]}" stroke-width="2.4"') + front(8.13, 11.79, 12.05, 1.95, 2.1, T["yellow"]) + front(8.13, 12.51, 12.56, 1.5, 1.7, T["ink"])
    b += "".join(tube([(11.81 + k * .24, .85, 8.3), (11.81 + k * .24, .02, 8.3)], .085) for k in range(4))
    for k in range(2):  # meters
        mx, my = P(13.0 + k * .46, 1.62, 8.4)
        b += rr(mx - 24, my - 44, 48, 92, 4, grad((0, T["metal_l"]), (1, T["metal_d"]))) + circ(mx, my - 12, 21, T["metal_d"]) + circ(mx, my - 12, 17, mix(T["glass"], "#ffffff", .6)) + rect(mx - 10, my - 18, 20, 9, T["ink"])
    green_box = {1.0: ("#3f6b57", "#2b4d40", "#5d8a73"), 0.0: ("#5f9c7c", "#447a60", "#8fc3a4"), .35: ("#8a8f5e", "#6b6f45", "#b0b483")}[T["lamp"]]
    b += shadow(*P(9.25, 0, pz0), 260, 38, .8) + box(8.15, 10.25, 0, .16, pz0 - .2, pz1 + .2, T["concrete_d"], T["concrete"], mix(T["concrete"], "#ffffff", .2)) + box(8.35, 10.05, .16, 1.55, pz0, pz1, grad((0, green_box[0]), (1, green_box[1])), grad((0, green_box[1]), (1, green_box[0]), x=1, y=0), green_box[2]) + front(pz0 - .01, 8.41, 9.17, .26, 1.45, "none", f'stroke="{green_box[1]}" stroke-width="3"') + front(pz0 - .01, 9.23, 9.99, .26, 1.45, "none", f'stroke="{green_box[1]}" stroke-width="3"') + front(pz0 - .02, 9.09, 9.15, .78, .98, T["ink"]) + front(pz0 - .02, 8.55, 8.87, 1.1, 1.34, T["yellow"]) + front(pz0 - .02, 9.45, 9.75, 1.16, 1.32, "#ffffff")
    b += "".join(blades(rng, x, y, h, (T["grass_l"], T["leaf"][2], T["grass"], T["leaf"][3])) for x, y, h in ((1210, 1060, 60), (1270, 1072, 84), (1830, 1070, 90), (1890, 1078, 100)))
    for r in fr[::2]:
        run(r, 5)
    for k, (x, y) in enumerate(((560, 680), (112, 640), (590, 700), (330, 700))):
        MOTION.append(f'<ellipse class="ewb-fall" style="--k:{k};transform-origin:{x}px {y}px" cx="{x}" cy="{y}" rx="6" ry="4" fill="{T["leaf"][2]}"/>')
    return b + grade()


def solar():
    """A solar and wind site: rows of arrays running to the horizon, with string inverters and conduit on the near row."""
    rng = random.Random(27)
    camera(500, 660, 1.75)
    b = sky(660, 250, (88, 21)) + treeline(rng, 660, -20, W + 20, (8, 26), 3)
    def turbine(x, y, h, a, t, c):
        g = grad((0, mix(c, "#ffffff", .35)), (1, c), x=1, y=0)
        o = poly([(x - h * .021, y), (x + h * .021, y), (x + h * .01, y - h), (x - h * .01, y - h)], g) + rr(x - h * .02, y - h - h * .017, h * .075, h * .032, h * .012, c)
        bl = ""
        for k in range(3):
            q = a + k * 2 * pi / 3
            p_ = lambda along, across: (x + h * along * cos(q) - h * across * sin(q), y - h + h * along * sin(q) + h * across * cos(q))
            bl += poly([p_(0, -.01), p_(.1, -.026), p_(.5, -.005), p_(.55, .002), p_(.1, .012), p_(0, .011)], f"var(--blade, {c})")
        work.spin(x, y - h, bl + circ(x, y - h, h * .022, f"var(--blade, {c})"), t)
        work.beacon(x + h * .03, y - h - h * .03, max(2.6, h * .008))
        return o
    tone = mix(T["dish"][1], T["hill"], .35)
    b += turbine(118, 668, 210, .3, 9, mix(tone, T["hill"], .4)) + turbine(330, 666, 150, 1.2, 8, mix(tone, T["hill"], .55)) + turbine(820, 668, 260, .7, 10, tone) + turbine(1230, 666, 180, .1, 9, mix(tone, T["hill"], .4)) + turbine(620, 676, 500, 1.6, 14, T["dish"][1] if T["lamp"] < 1 else mix(T["dish"][1], T["steel"], .25))
    b += rect(0, 668, W, H, grad((0, mix(T["grass_l"], T["hill"], .3)), (.25, T["grass_l"]), (.5, T["grass"]), (1, mix(T["grass"], T["ink"], .4))))
    # inverter and transformer station
    b += poly([P(-9, 0, 24), P(-2, 0, 24), P(-2, 0, 17), P(-9, 0, 17)], T["gravel"])
    b += shadow(*P(-5.4, 0, 18), 230, 20, .7) + box(-7.6, -3.4, 0, .3, 18, 21, T["concrete"], T["concrete_d"], T["concrete"]) + box(-7.4, -5, .3, 2.9, 18.1, 20.6, grad((0, T["metal_l"]), (1, T["metal"])), T["metal_d"], T["metal_l"]) + "".join(front(18.08, -7.3 + k * .8, -6.62 + k * .8, .45, 2.75, "none", f'stroke="{T["metal_d"]}" stroke-width="2"') for k in range(3)) + front(18.07, -7.2, -6.8, 2.2, 2.5, "#6fe0ae") + "".join(front(18.07, -6.42, -5.94, .7 + k * .14, .77 + k * .14, T["metal_d"]) for k in range(8)) + box(-4.7, -3.6, .3, 2.1, 18.2, 20, T["metal"], T["metal_d"], T["metal_l"]) + "".join(front(18.18, -4.65 + k * .1, -4.6 + k * .1, .5, 1.9, T["metal_d"]) for k in range(10)) + "".join(seg((-4.45 + k * .3, 2.1, 18.8), (-4.45 + k * .3, 2.75, 18.8), T["porcelain"], .11) for k in range(3))
    # service road and fence line
    road = [P(-1.5, 0, 70), P(1.4, 0, 70), P(1.3, 0, 3.6), P(-1.6, 0, 3.6)]
    b += poly(road, grad((0, T["gravel"]), (1, T["gravel_d"]))) + "".join(circ(*(lambda q: (q[0], q[1]))(P(rng.uniform(-1.4, 1.2), 0, z)), 10 / z * rng.uniform(.8, 2.4), rng.choice((T["gravel"], T["concrete"], T["gravel_d"])), 'opacity=".7"') for z in [3.9 * 1.022 ** k for k in range(170)] for _ in range(3))
    # arrays: tilted to the left, so the sunset lies along the glass
    glass_ = {1.0: ("#0e2e52", "#2c6796", "#f0b070"), 0.0: ("#1d5c9c", "#6fb6e4", "#eaf8ff"), .35: ("#5a5550", "#a88b6c", "#ffe9bd")}[T["lamp"]]
    LEAN, LOW, HIGH = 2.5, .75, 2.55
    rows = (39, 32.5, 26.6, 21.2, 16.2, 11.6, 7.2, 2.9)
    for xr in rows:
        near = max(3.4 if xr > 4 else 5.1, xr * 1.02 - 1)
        zs = [near + 1.12 * k for k in range(int((64 - near) / 1.12))]
        pt = lambda u, z, dy=0: (xr + LEAN * u, LOW + (HIGH - LOW) * u + dy, z)
        b += face([(xr + .3, 0, near), (xr + LEAN + .7, 0, near), (xr + LEAN + .7, 0, 64), (xr + .3, 0, 64)], T["ink"], 'opacity=".32"')
        for z in zs[::-4]:
            b += seg((xr + 1.9, 0, z + .4), (xr + 1.9, 2.15, z + .4), T["metal_d"], .11) + seg((xr + .55, 0, z + .4), (xr + .55, 1.1, z + .4), T["metal"], .11) + seg((xr + .55, .55, z + .4), (xr + 1.9, 1.7, z + .4), T["metal_d"], .06)
        b += face([pt(0, near), pt(0, 64), pt(1, 64), pt(1, near)], grad((0, glass_[2]), (.16, glass_[1]), (.55, mix(glass_[0], glass_[1], .35)), (1, glass_[0]), x=1, y=0))
        a0, c0 = P(*pt(0, near)), P(*pt(1, near))
        for k, z in enumerate(zs):
            if z < 34:
                b += line([P(*pt(0, z)), P(*pt(1, z))], T["metal_l"], max(1, 26 / z))
                if z < 15:
                    b += "".join(line([P(*pt(0, z + 1.12 * j / 6)), P(*pt(1, z + 1.12 * j / 6))], "#ffffff", 1, 'opacity=".2"') for j in range(1, 6))
        b += "".join(line([P(*pt(u, near)), P(*pt(u, 64))], T["metal_l"] if u in (0, .5, 1) else "#ffffff", 3 if u in (0, .5, 1) else 1, "" if u in (0, .5, 1) else 'opacity=".2"') for u in [j / 12 for j in range(13)])
        b += seg(pt(0, near, -.04), pt(1, near, -.04), T["metal_l"], .09) + seg(pt(0, near, -.04), pt(0, 64, -.04), T["metal"], .06)
        if xr < 4:
            for j, z in enumerate((9.4, 7.4, 5.7)):
                g = [pt(.06, z), pt(.06, z + .5), pt(.94, z + .1), pt(.94, z - .4)]
                b += face(g, "#ffffff", 'opacity=".12"')
    # near row electrics: trunk conduit, string inverters on struts, combiner
    xn = 2.62
    trunk = [(xn, .44, z) for z in (5.6, 7, 10, 15, 24, 44)]
    posts = (24, 17.5, 13, 10, 7.9, 6.4)
    b += "".join(seg((xn + .06, 0, z), (xn + .06, 1.62, z), T["metal_d"], .1) for z in posts)
    b += tube([(xn, .26, z) for z in (5.6, 7, 10, 15, 24, 44)], .1) + tube(trunk, .1) + tube(bend([(xn, .26, 5.62), (xn, .26, 5.3), (2.3, .26, 5.3), (2.3, .82, 5.3)], .14), .1) + tube(bend([(xn, .44, 5.62), (xn, .44, 5.12), (2.22, .44, 5.12), (2.22, .82, 5.12)], .14), .1)
    for z in posts[1:]:
        b += box(xn - .22, xn + .02, .82, 1.5, z, z + .62, T["metal_d"], grad((0, mix(T["metal_l"], "#ffffff", .25)), (1, T["metal"])), T["metal_l"]) + side(xn - .23, z + .1, z + .34, 1.26, 1.38, "#6fe0ae") + side(xn - .23, z + .08, z + .54, .88, 1.12, mix(T["metal"], T["metal_d"], .4)) + "".join(tube([(xn - .1, .82, z + .12 + j * .18), (xn - .1, .44, z + .12 + j * .18)], .05) for j in range(3))
    b += shadow(*P(2.3, 0, 4.7), 210, 26, .7) + "".join(seg((2.42, 0, z), (2.42, 2.0, z), T["metal"], .09) for z in (4.62, 5.42)) + side(2.4, 4.5, 5.55, .78, .86, T["metal_d"]) + side(2.4, 4.5, 5.55, 1.82, 1.9, T["metal_d"])
    b += box(2.08, 2.42, .8, 1.92, 4.66, 5.4, grad((0, T["metal_d"]), (1, mix(T["metal_d"], T["ink"], .3))), grad((0, T["metal_l"]), (1, T["metal"])), T["metal_l"]) + side(2.07, 4.7, 5.36, .86, 1.86, "none", f'stroke="{T["metal_d"]}" stroke-width="3"') + side(2.06, 4.78, 5.06, 1.6, 1.75, T["yellow"]) + side(2.06, 5.12, 5.26, 1.62, 1.73, T["orange"]) + side(2.06, 4.76, 4.82, 1.18, 1.42, T["ink"])
    b += "".join(tube([(2.2, .8, 4.74 + k * .13), (2.2, 0, 4.74 + k * .13)], .075) for k in range(2))
    b += "".join(blades(rng, *P(x, 0, z), 1000 / z * .22, (T["grass_l"], T["grass"], mix(T["grass_l"], T["leaf"][2], .35))) for x, z in [(rng.choice((rng.uniform(1.5, 2.2), rng.uniform(-6, -1.8))), 1 / rng.uniform(1 / 26, 1 / 3.9)) for _ in range(95)])
    for z in (16, 11.5, 8.4, 6.2):  # low service lights along the road
        px, py = P(-1.9, 0, z)
        h = 1000 / z * .8
        b += glow(px, py, h * 1.6, .9, h * .36) + rect(px - h * .05, py - h * .8, h * .1, h * .8, T["steel"]) + rect(px - h * .08, py - h, h * .16, h * .22, "#fff3cf") + rect(px - h * .1, py - h * 1.05, h * .2, h * .06, T["steel"]) + glow(px, py - h * .9, h * .5, .8)
    run([(xn, .42, z) for z in (24, 15, 10, 7, 5.6)], 6)
    run([(xn, .26, z) for z in (24, 15, 10, 7, 5.6)], 6)
    return b + grade()


def factory():
    """The plant floor: motor control centre, bus duct and tray on one side, robot cells and the line on the other."""
    rng = random.Random(28)
    camera(760, 600, 1.8)
    FAR, TOP_, L, R = 46, 8.6, -13, 6.4
    wl, wd = mix(T["wall"], T["steel"], .25), mix(T["wall_d"], T["steel"], .35)
    ins = front(FAR, L, R, 0, TOP_, grad((0, wd), (1, mix(wl, T["win2"], .2 * T["lamp"])))) + flat(TOP_, L, R, 2, FAR, grad((0, mix(wd, T["ink"], .5)), (1, mix(wd, T["ink"], .15))))
    ins += side(L, 5, FAR, 0, TOP_, grad((0, wd), (1, mix(wd, T["ink"], .25)), x=1, y=0)) + "".join(line([P(L, 0, z), P(L, TOP_, z)], T["steel"], 1.3, 'opacity=".4"') for z in [6 * 1.05 ** k for k in range(42)]) + side(R, 2, FAR, 0, TOP_, grad((0, wd), (1, mix(wl, wd, .4)), x=1, y=0)) + "".join(line([P(R, 0, z), P(R, TOP_, z)], T["steel"], 1.3, 'opacity=".4"') for z in [3 * 1.06 ** k for k in range(47)])
    # high windows with the sky in them
    skyg = grad((0, T["sky"][1]), (.5, T["sky"][3]), (1, T["sky"][5]))
    for z in [10.5 + k * 5.2 for k in range(7)]:
        q = [P(L, 5.4, z), P(L, 5.4, z + 4), P(L, 7.6, z + 4), P(L, 7.6, z)]
        ins += poly(q, skyg, f'stroke="{T["steel"]}" stroke-width="{f(60 / z)}"') + "".join(line([lerp(q, u, 0), lerp(q, u, 1)], T["steel"], 40 / z) for u in (.2, .4, .6, .8)) + line([lerp(q, 0, .5), lerp(q, 1, .5)], T["steel"], 40 / z)
    ins += front(FAR - .1, -9, -3, 0, 4.6, grad((0, T["sky"][3]), (1, T["sky"][5]))) + "".join(line([P(-9, y, FAR - .1), P(-3, y, FAR - .1)], T["steel"], 1.4) for y in (3.4, 3.9, 4.4)) + front(FAR - .12, -9, -3, 3.3, 4.6, mix(T["metal"], T["steel"], .3)) + glow(*P(-6, 1.6, FAR), 90, .9)
    # columns and roof steel, far to near
    steel, sl = mix(T["steel"], T["steel_l"], .3), T["steel_l"]
    for z in (40, 33, 27, 21.6, 17, 13, 9.6, 6.9):
        w = 1000 / z
        ins += line([P(L, 7.9, z), P(R, 7.9, z)], steel, w * .16) + line([P(L, 7, z), P(R, 7, z)], steel, w * .13) + line([P(L, 6.95, z), P(R, 6.95, z)], sl, max(1, w * .025)) + "".join(line([P(L + k * .97, 7.9 if k % 2 else 7, z), P(L + .97 + k * .97, 7 if k % 2 else 7.9, z)], steel, w * .06) for k in range(20))
        for x in (L + .2, -4.6, R - .5):
            ins += front(z, x, x + .4, 0, 7.9, grad((0, sl), (.25, steel), (1, mix(steel, T["ink"], .4)), x=1, y=0)) + front(z - .01, x, x + .4, 0, 1.2, T["yellow"]) + "".join(front(z - .02, x, x + .4, .16 + j * .34, .3 + j * .34, T["ink"]) for j in range(3))
        for x in (-9, -1.6, 2.4):
            px, py = P(x, 6.2, z - 1.6)
            k = 1000 / (z - 1.6)
            ins += line([P(x, 7, z - 1.6), (px, py - k * .3)], T["ink"], max(1, k * .03)) + poly([(px - k * .12, py - k * .34), (px + k * .12, py - k * .34), (px + k * .42, py), (px - k * .42, py)], grad((0, T["metal_d"]), (1, T["steel"]))) + ell(px, py, k * .42, k * .08, "#fffbea") + (glow(px, py + k * .1, k * 1.9, .62, k * 1.2) if T["lamp"] else "")
    b = rect(0, 0, W, H, T["ink"]) + ins
    fl = [P(L, 0, FAR), P(R, 0, FAR), P(R, 0, 2), P(L, 0, 2)]
    fcol = mix(T["concrete"], T["floor"], .5)
    b += poly(fl, grad((0, mix(fcol, T["win2"], .25 * T["lamp"])), (.4, mix(fcol, T["ink"], .22 if T["lamp"] == 1 else .02)), (1, mix(fcol, T["ink"], .5 if T["lamp"] == 1 else .16)))) + wet(ins, 600 + 1800 / FAR, fl, .42 if T["lamp"] == 1 else .2, 6)
    b += "".join(glow(*P(x, 0, z), 1500 / z, .5, 330 / z) for x in (-9, -1.6, 2.4) for z in (31, 20, 11.4, 8))
    for x in (-2.9, 2.6):  # aisle lines
        b += face([(x, 0, 2), (x, 0, FAR), (x + .16, 0, FAR), (x + .16, 0, 2)], T["yellow"])
    b += face([(2.76, 0, 2), (2.76, 0, FAR), (R, 0, FAR), (R, 0, 2)], mix(T["steel"], T["concrete_d"], .4), 'opacity=".45"')
    # conveyor with panels on it
    cx0, cx1 = -6.4, -4.9
    b += face([(cx0, .92, 4), (cx1, .92, 4), (cx1, .92, 38), (cx0, .92, 38)], mix(T["ink"], T["steel"], .5)) + "".join(line([P(cx0, .93, z), P(cx1, .93, z)], T["metal"], max(1, 34 / z)) for z in [4.2 * 1.045 ** k for k in range(50)]) + side(cx1, 4, 38, .68, .98, grad((0, T["metal"]), (1, T["metal_l"]), x=1, y=0)) + side(cx1, 4, 38, .93, .99, T["yellow"]) + "".join(seg((cx1 - .04, 0, z), (cx1 - .04, .7, z), T["metal_d"], .1) for z in (34, 27, 21, 16, 12, 9, 6.8, 5.1))
    for z in (30, 24, 19, 15, 11.6, 8.8, 6.4):
        b += box(cx0 + .2, cx1 - .2, .96, 1.5, z, z + 1.1, grad((0, T["metal_l"]), (1, T["metal"])), T["metal_d"], mix(T["metal_l"], "#ffffff", .3)) + side(cx1 - .19, z + .15, z + .95, 1.05, 1.42, "none", f'stroke="{T["metal_d"]}" stroke-width="1.6"') + front(z - .01, cx0 + .35, cx0 + .75, 1.12, 1.36, mix(T["orange"], T["brick"], .3))

    def robot(x, z, flip, reach):
        """A six-axis arm, about 2.6 m tall."""
        k = 1000 / z
        o_, od, oh = T["orange"], mix(T["orange"], T["ink"], .45), mix(T["orange"], "#ffffff", .5)
        px, py = P(x, 0, z)
        q = lambda dx, dy: (px + dx * k * flip, py - dy * k)
        base, sh, el, wr, tip = q(0, .75), q(0, .95), q(-.55, 2.1), q(reach, 2.35), q(reach + .28, 1.72)
        r = shadow(px, py, k * .8, k * .14, .8) + rect(px - k * .5, py - k * .16, k, k * .16, T["metal_d"]) + rr(px - k * .36, py - k * .82, k * .72, k * .7, k * .1, grad((0, oh), (.35, o_), (1, od), x=1, y=0)) + rr(px - k * .42, py - k * .3, k * .84, k * .16, 3, od)
        for a_, c_, w in ((sh, el, .4), (el, wr, .29), (wr, tip, .15)):
            r += line([a_, c_], od, k * w + 4, 'stroke-linecap="round"') + line([a_, c_], o_, k * w, 'stroke-linecap="round"') + line([(a_[0] - k * w * .2, a_[1] - k * w * .16), (c_[0] - k * w * .2, c_[1] - k * w * .16)], oh, k * w * .2, 'stroke-linecap="round" opacity=".8"')
        r += "".join(circ(*c_, k * w, T["steel"]) + circ(*c_, k * w * .62, T["metal"]) + circ(*c_, k * w * .25, T["steel"]) for c_, w in ((sh, .27), (el, .23), (wr, .16))) + d(f"M{f(sh[0])} {f(sh[1])}Q{f(el[0] - k * .5 * flip)} {f((sh[1] + el[1]) / 2)} {f(el[0])} {f(el[1] - k * .3)}T{f(wr[0])} {f(wr[1] - k * .12)}", T["ink"], k * .055)
        return r + rect(tip[0] - k * .1, tip[1], k * .2, k * .1, T["steel"]) + rect(tip[0] - k * .03, tip[1] + k * .1, k * .06, k * .14, T["metal"])
    def guard(x, a, c, n):
        o = ""
        zs = [1 / (1 / a + (1 / c - 1 / a) * j / n) for j in range(n + 1)]
        o += "".join(line([P(x, .2, z), P(x, 1.95, z)], T["yellow"], 1, 'opacity=".5"') for z in [1 / (1 / a + (1 / c - 1 / a) * j / (n * 9)) for j in range(n * 9 + 1)]) + "".join(line([P(x, y, a), P(x, y, c)], T["yellow"], 1, 'opacity=".5"') for y in [.2 + .22 * j for j in range(9)])
        return o + "".join(seg((x, y, a), (x, y, c), T["yellow"], .07) for y in (.2, 1.98)) + "".join(seg((x, 0, z), (x, 2.05, z), mix(T["yellow"], T["ink"], .12), .09) for z in zs)
    for z, fl_, rc in ((25, 1, .8), (18, 1, .7), (12.4, 1, .85), (8.7, 1, .75)):
        b += robot(-8.4 if z > 9 else -7.9, z, fl_, rc)
    b += guard(-4.2, 34, 14.6, 5) + guard(-4.2, 13.6, 5.2, 5)
    for z in (14.1, 34.6):  # stack lights
        px, py = P(-4.2, 2.05, z)
        k = 1000 / z
        b += rect(px - k * .05, py - k * .5, k * .1, k * .5, T["steel"]) + "".join(rect(px - k * .06, py - k * (.5 - j * .13), k * .12, k * .12, c_) for j, c_ in enumerate(("#ff6b5e", T["yellow"], "#5fe3a1")))
    # bus duct and cable tray overhead on the right
    b += box(3.3, 3.75, 5.0, 5.3, 2.2, 40, T["metal_l"], grad((0, mix(T["orange"], T["brick"], .35)), (1, mix(T["orange"], T["brick_d"], .5)), x=1, y=0), mix(T["brick_d"], T["ink"], .35)) + "".join(side(3.29, z, z + .12, 4.96, 5.34, T["metal"]) for z in [2.6 * 1.3 ** k for k in range(11)]) + "".join(seg((3.5, 5.3, z), (3.5, 7, z), T["metal_d"], .035) for z in (26, 19, 14, 10.4, 7.6, 5.6, 4.1))
    b += "".join(tube(bend([(5.1 + (k % 3) * .22, 2.5, z), (5.1 + (k % 3) * .22, 4.2, z)], .1), .1) for k, z in enumerate((16.2, 14.6, 13, 11.4, 9.9, 8.6, 7.4, 6.4, 5.5, 4.8)))
    tz = (2.3, 3, 4, 5.4, 7.4, 10, 14, 20, 30, 42)
    b += face([(4.9, 4.2, 2.3), (4.9, 4.2, 42), (5.8, 4.2, 42), (5.8, 4.2, 2.3)], mix(T["ink"], "#000000", .15)) + "".join(tube([(5.0 + k * .115, 4.25 + .015 * sin(k * 2 + z), z) for z in tz], .085, c_, mix(c_, "#ffffff", .45), mix(c_, "#000000", .4)) for k, c_ in enumerate(("#24324a", "#c4532a", "#24324a", "#2f55a8", "#24324a", "#2f55a8", "#1d2838"))) + "".join(flat(4.17, 4.86, 5.84, z, z + .06, T["metal_l"]) for z in [2.4 * 1.12 ** k for k in range(25)]) + face([(4.85, 4.14, 2.2), (4.85, 4.14, 42), (4.85, 4.4, 42), (4.85, 4.4, 2.2)], grad((0, T["metal_l"]), (1, T["metal"]))) + "".join(seg((x, 4.3, z), (x, 7, z), T["metal_d"], .035) for x in (4.86,) for z in (24, 17, 12.4, 9, 6.6, 4.9, 3.6))
    # motor control centre
    m0, m1, mx, mh = 4.3, 17.5, 4.75, 2.55
    b += glow(*P(4.3, 0, 7), 420, .5, 80) + shadow(*P(mx - .2, 0, 7), 330, 30, .5) + box(mx - .05, R, 0, .14, m0 - .1, m1 + .1, T["concrete_d"], T["concrete"], T["concrete"])
    b += box(mx, R - .3, .14, mh, m0, m1, grad((0, T["metal"]), (1, T["metal_d"])), grad((0, mix(T["metal"], T["metal_d"], .3)), (1, T["metal_l"]), x=1, y=0), T["metal_l"])
    n = 14
    st = (m1 - m0) / n
    for j in range(n):
        a, c = m0 + st * j, m0 + st * (j + 1)
        b += line([P(mx, .14, a), P(mx, mh, a)], T["metal_d"], max(1.6, 13 / a)) + side(mx - .01, a, c, 2.3, 2.5, mix(T["metal"], T["metal_d"], .5))
        cells = ((.2, .72), (.76, 1.24), (1.28, 1.76), (1.8, 2.26)) if j % 4 else ((.2, 1.24), (1.28, 2.26))
        for i, (y0, y1) in enumerate(cells):
            u = a + st * .05, c - st * .05
            b += side(mx - .015, *u, y0, y1, "none", f'stroke="{T["metal_d"]}" stroke-width="{f(max(1, 9 / a))}"') + side(mx - .02, a + st * .12, a + st * .27, (y0 + y1) / 2 - .13, (y0 + y1) / 2 + .13, T["ink"]) + side(mx - .025, a + st * .17, a + st * .22, (y0 + y1) / 2 - .02, (y0 + y1) / 2 + .11, T["orange"]) + side(mx - .02, a + st * .62, a + st * .9, y1 - .16, y1 - .08, "#ffffff")
            for q, c_ in enumerate(("#5fe3a1" if (j * 3 + i) % 5 else "#ff6b5e", T["yellow"])):
                px, py = P(mx - .03, (y0 + y1) / 2 + .02, a + st * (.5 + q * .2))
                b += circ(px, py, 30 / a, c_)
    tap = bend([(3.55, 5.0, 6.2), (3.55, 3.7, 6.2), (5.3, 3.7, 6.2), (5.3, mh, 6.2)], .35)
    b += box(3.25, 3.85, 4.5, 5.0, 5.8, 6.6, T["metal"], T["metal_l"], T["metal_d"]) + side(3.24, 5.95, 6.15, 4.66, 4.86, T["orange"]) + tube([(p_[0], min(p_[1], 4.5), p_[2]) for p_ in tap], .13)
    # near bench end: a meter and a drawing left on a cart
    k = 1000 / 5.6
    px, py = P(1.5, 0, 5.6)
    b += shadow(px + k * .5, py, k * .85, k * .11, .8) + "".join(rect(px + q * k, py - k * .86, k * .05, k * .82, T["steel"]) + circ(px + q * k + k * .025, py - k * .03, k * .055, T["ink"]) for q in (0, .95)) + rect(px - k * .04, py - k * .92, k * 1.1, k * .08, T["orange"]) + rect(px - k * .04, py - k * .92, k * 1.1, k * .02, mix(T["orange"], "#ffffff", .5)) + rect(px, py - k * .4, k * 1.0, k * .06, T["orange"]) + rr(px + k * .1, py - k * .66, k * .5, k * .26, 4, mix(T["steel"], T["metal_d"], .3)) + rect(px + k * .3, py - k * .7, k * .1, k * .05, T["ink"]) + poly([(px + k * .5, py - k * .93), (px + k * 1.0, py - k * .93), (px + k * .94, py - k * 1.0), (px + k * .46, py - k * 1.0)], "#eef4f6") + rr(px + k * .12, py - k * 1.2, k * .17, k * .28, 4, T["yellow"]) + rect(px + k * .145, py - k * 1.17, k * .12, k * .09, T["ink"])
    run([p_ for p_ in tap if p_[1] < 4.5], 4)
    run([(3.28, 5.15, z) for z in (40, 26, 16, 10, 6.6)], 5)
    work.beacon(*P(-4.2, 2.52, 14.1), 5)
    return b + grade()


# The owner asked for no people and for lights that stay on. That goes for every picture in this set.
work.PEOPLE = False
work.show = s.show = lambda *a, **k: None
work.twinkle = work.bulb = lambda *a, **k: None
s.SITE.update(hospital=hospital, school=school, highrise=highrise, winery=winery, water=water, care=care, solar=solar, factory=factory)
