"""Draw twelve workplaces in the same country, light and colours as the blog's transmission line, with its moving light.

Every picture uses the sky, lake, hills, spruce, towers and steel blues of line_lake() in build_scenes.py. A power line
reaches some of the places (or leaves them), with light running along the wires. The highrise, hospital, school and
care home have no power line (owner, 2026-12-31): their windows light in patterns instead. Nothing is traced or taken from a
photo, no real site is copied and no maker's name or logo is drawn.
Usage: python3 build_work_scenes.py OUTPUT_DIR [NAME ...]   then render as described in build_scenes.py. Running it for all
twelve also writes the moving parts, which lie over the pictures, to work-motion.php for the theme's inc/ folder.
"""
from math import cos, exp, pi, sin
from pathlib import Path
import random
import sys

from article_parts import DEFS, circ, d, ell, grad, put, rr, text
from build_scenes import (H, W, at, bushing, clouds, f, forest, gantry, glow, gradient, land, lattice, line, path, poly,
                          rect, reflect, ridge, sag, stars, transformer, wood_pole)

HERO, STEEL, FAINT, FRONT = "#0b2033", "#17344a", "#26495d", "#081827"
BODY, FACE, EDGE = "#102a3f", "#1a3f57", "#2b5a74"
WARM = ("#ffd27a", "#ffe3a8", "#ffbd4a", "#ffd98d")
MOTION = []
PEOPLE = True  # build_site_scenes_wide.py turns this off


# ---------------------------------------------------------------- moving parts

def pulse(points, slow=0):
    p = path(points)
    n = sum(1 for m in MOTION if "ewb-halo" in m)
    MOTION.append(f'<g style="--n:{n}{f";--t:{slow}s" if slow else ""}"><path class="ewb-halo" pathLength="1000" d="{p}"/><path class="ewb-pulse" pathLength="1000" d="{p}"/></g>')


def beacon(x, y, r=5):
    MOTION.append(f'<circle class="ewb-beacon" cx="{f(x)}" cy="{f(y)}" r="{f(r)}"/>')


def spin(x, y, content, seconds):
    MOTION.append(f'<g class="ewb-spin" style="transform-origin:{f(x)}px {f(y)}px;--t:{seconds}s">{content}</g>')


def twinkle(rng, x, y, w, h, colour="#fff1c4"):
    MOTION.append(f'<rect class="ewb-twinkle" style="--d:-{rng.uniform(0, 9):.1f}s" x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="{colour}"/>')


def bulb(rng, x, y, r):
    MOTION.append(f'<circle class="ewb-twinkle" style="--d:-{rng.uniform(0, 9):.1f}s" cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="#fff6da"/>')


FRAMES = 24


def quarters(x, y, w, h, bar=4):
    """A window as its four panes, so the bars between them stay dark."""
    a, c = (w - bar) / 2, (h - bar) / 2
    return [(x + i * (a + bar), y + j * (c + bar), a, c) for i in (0, 1) for j in (0, 1)]


def show(rooms, lit):
    """A light show in the windows. `rooms` is a list of lists of panes; lit(k, i) says whether room i is on in frame k."""
    draw_ = lambda ids: "".join(f"M{f(x)} {f(y)}h{f(w)}v{f(h)}h-{f(w)}z" for i in ids for x, y, w, h in rooms[i])
    frames = "".join(f'<path class="ewb-frame" style="--i:{k}" d="{draw_(ids)}"/>' for k in range(FRAMES) if (ids := [i for i in range(len(rooms)) if lit(k, i)]))
    MOTION.insert(0, f'<g class="ewb-show"><path fill="#12293c" stroke="#12293c" stroke-width="2.4" d="{draw_(range(len(rooms)))}"/>{frames}</g>')


def dawn(rng, sun, c, k=1.0):
    """The hydro line's sky and its two far ridges, with the horizon at k of its usual height."""
    air = gradient("s", [(0, "#0c1f33", 1), (.3, "#14436a", 1), (.52, "#2f7396", 1), (.66, "#8fa9a6", 1), (.74, "#f3bf6a", 1), (.8, "#ffa92b", 1)]) + rect(0, 0, W, H, "url(#s)")
    light = glow(sun, 742, 760, "#ffd37a", .95, 330) + glow(sun, 735, 170, "#fff3cf", 1)
    light += clouds("c1", "0.0016 0.011", c[0], "#ffb35c", 330, 730, .85) + clouds("c2", "0.0012 0.008", c[1], "#0f2f4a", 60, 520, .75)
    if k == 1:
        sky = air + stars(rng, 260, 430) + light
    else:
        sky = f'<g transform="scale(1 {k})">{air}</g>' + stars(rng, 260, 430 * k) + f'<g transform="scale(1 {k})">{light}</g>'
    return sky, ridge(rng, 715 * k, 46, .8), ridge(rng, 752 * k, 44, 1.2)


# ---------------------------------------------------------------- the shared country

def country(seed, back, x0, x1, sun=700, shore=838, fore="", mid_extra="", level=808, trees=(26, 62), c=(8, 21)):
    """The transmission line's lake at first light. `back` stands on the near shore between x0 and x1; `fore` on the front rock."""
    rng = random.Random(seed)
    sky, far, mid = dawn(rng, sun, c)

    def blend(x):  # 1 where the place stands, easing to 0 beside it
        return max(0, min(1, (x - x0 + 90) / 90)) * max(0, min(1, (x1 + 90 - x) / 90))
    near = [(x, min(y + (level + rng.uniform(-1, 1) - y) * blend(x), shore - 6)) for x, y in ridge(rng, 800, 40, 1.5)]
    scene = sky + land(far, "#5d7c86") + forest(rng, far, 5, 12, "#5d7c86", 7) + land(mid, "#2f5468") + forest(rng, mid, 12, 26, "#2f5468", 9)
    scene += mid_extra + back + land(near, "#12303f")
    if x0 > 30:
        scene += forest(rng, near, *trees, "#12303f", 13, -20, x0 - 10)
    if x1 < W - 30:
        scene += forest(rng, near, *trees, "#12303f", 13, x1 + 10)
    water = rect(0, shore, W, H - shore, "#0d2a40") + reflect(shore, scene, "w", .8, 26)
    water += gradient("wd", [(0, "#0c2236", 0), (1, "#0a1c2e", .82)]) + rect(0, shore, W, H - shore, "url(#wd)")
    front = ridge(rng, 1048, 52, 2)
    if callable(fore):
        fore = fore(front)
    rock = land(front, FRONT) + forest(rng, front, 60, 120, FRONT, 30, -20, 420) + fore + forest(rng, front, 40, 90, FRONT, 34, 1560)
    return scene + water + rock


def shade(h):
    return "#476b7a" if h < 100 else "#365c6e" if h < 160 else FAINT if h < 260 else STEEL if h < 480 else HERO


def supply(towers, ends, out=False, kind=lattice, taps=6, drop=.24, move=True):
    """A line of towers from far to near, wired on to `ends`. Light runs along it, towards the horizon when out is true."""
    drawn, sets = "", []
    for x, y, h in towers:
        o, e = kind(x, y, h, shade(h), .9) if kind is lattice else kind(x, y, h, shade(h))
        drawn += o
        sets.append(e[:taps])
    if ends:
        sets.append([ends[i % len(ends)] for i in range(len(sets[-1]))])
    hs = [h for _, _, h in towers] + [towers[-1][2]] * 2
    for i in range(len(sets[0])):
        route = []
        for k, (a, b) in enumerate(zip(sets, sets[1:])):
            seg = sag(a[i], b[i], hs[k + 1] * drop * (.45 if k == len(towers) - 1 else 1))
            drawn += line(seg, shade(hs[k + 1]), max(.7, hs[k + 1] * .0042))
            route += seg[::4] if not route else seg[4::4]
        if move:
            pulse(route[::-1] if out else route)
    if kind is lattice:
        for (x, y, h) in towers[-2:]:
            beacon(x, y - h - 2, max(2.4, h * .011))
    return drawn


# Joints as (across, up) in body heights: back leg, front leg, back arm, front arm, hip, shoulder, head.
POSES = {
    "stand": (((-.05, .25), (-.07, 0)), ((.05, .25), (.08, 0)), ((-.1, .64), (-.06, .49)), ((.11, .64), (.09, .48)), (0, .49), (0, .79), (.01, .92)),
    "work": (((-.05, .25), (-.09, 0)), ((.06, .25), (.08, 0)), ((.09, .67), (.24, .7)), ((.12, .64), (.25, .61)), (-.01, .49), (.01, .79), (.05, .92)),
    "up": (((-.05, .25), (-.07, 0)), ((.05, .25), (.07, 0)), ((.09, .92), (.1, 1.1)), ((.15, .85), (.2, 1.04)), (-.01, .49), (0, .79), (.03, .925)),
    "climb": (((-.02, .25), (-.03, 0)), ((.13, .36), (.07, .15)), ((.1, .9), (.13, 1.08)), ((.13, .69), (.24, .78)), (-.03, .5), (.01, .79), (.05, .92)),
    "sit": (((.17, .29), (.17, .03)), ((.2, .28), (.21, 0)), ((.06, .42), (.17, .36)), ((.08, .4), (.19, .36)), (0, .28), (-.02, .57), (.01, .7)),
}


def worker(x, y, h, pose="stand", face=1, colour=HERO, hat=True, lamp=False):
    """A person in silhouette, like the towers. A hard hat unless told otherwise."""
    if not PEOPLE:
        return ""
    bl, fl, ba, fa, hip, sh, head = POSES[pose]
    pt = lambda p: (x + p[0] * h * face, y - p[1] * h)
    limb = lambda a, js, w: line([pt(a)] + [pt(j) for j in js], colour, w * h, 'stroke-linecap="round" stroke-linejoin="round"')
    (sx, sy), (hx, hy), (px, py) = pt(sh), pt(hip), pt(head)
    o = limb(sh, ba, .056) + limb(sh, fa, .058) + limb(hip, bl, .084) + limb(hip, fl, .086)
    o += "".join(rr(pt(j[1])[0] - (.028 if face > 0 else .07) * h, y - j[1][1] * h - .03 * h, .098 * h, .036 * h, .014 * h, colour) for j in (bl, fl))
    o += poly([(sx - .085 * h, sy), (sx + .085 * h, sy), (hx + .07 * h, hy), (hx - .07 * h, hy)], colour, f'stroke="{colour}" stroke-width="{f(.03 * h)}" stroke-linejoin="round"')
    o += line([(sx, sy), (px, py)], colour, .05 * h) + ell(px, py, .05 * h, .06 * h, colour)
    if hat:
        top = py - .016 * h
        o += f'<path d="M{f(px - .062 * h)} {f(top)}A{f(.062 * h)} {f(.06 * h)} 0 0 1 {f(px + .062 * h)} {f(top)}Z" fill="{colour}"/>' + line([(px - .07 * h, top), (px + .07 * h + .02 * h * face, top)], colour, .016 * h)
    if lamp:
        o += glow(px + face * .06 * h, py - .035 * h, .34 * h, "#fff0c0", .95) + circ(px + face * .06 * h, py - .035 * h, .018 * h, "#fff")
    return o


def panes(rng, x, y, cols, rows, w, h, gx, gy, lit, off=None, live=3):
    """Windows, some lit. A few of the lit ones go on and off in the moving layer."""
    o, on = "", []
    for r in range(rows):
        for c in range(cols):
            px, py = x + c * gx, y + r * gy
            if rng.random() < lit:
                o += rect(px, py, w, h, rng.choice(WARM), f'opacity="{rng.uniform(.62, 1):.2f}"')
            else:
                o += rect(px, py, w, h, off) if off else ""
                on.append((px, py))
    for px, py in rng.sample(on, min(live, len(on))):
        twinkle(rng, px, py, w, h)
    return o


def block(x, y, w, base, fill=None, rim=True):
    """A plain volume in dusk, with the sunrise on its left edge."""
    o = rect(x, y, w, base - y, fill or grad((0, FACE), (1, BODY)))
    return o + (rect(x, y, 3, base - y, "#f3bf6a", 'opacity=".5"') + rect(x, y, w, 2, "#8fa9a6", 'opacity=".45"') if rim else "")


def drum(x, top, w, base, dome=0):
    g = grad((0, "#5b7880"), (.12, "#2f5a70"), (.5, "#1a3f57"), (1, "#0d2539"), x=1, y=0)
    o = rect(x, top, w, base - top, g)
    return o + (f'<path d="M{f(x)} {f(top + 1)}A{f(w / 2)} {f(dome)} 0 0 1 {f(x + w)} {f(top + 1)}Z" fill="{g}"/>' if dome else "")


def lamp_post(x, y, h, side=1, colour=HERO):
    lx = x + side * h * .13
    return line([(x, y), (x, y - h), (lx, y - h - 4)], colour, max(2.5, h * .022)) + glow(lx, y - h, h * .7, "#ffe2a3", .8) + ell(lx, y - h, h * .035, h * .016, "#fff6da")


def truss(x0, y0, x1, y1, w0, w1, colour, n, lw):
    """A braced mast between two points, standing or leaning."""
    o = line([(x0 - w0, y0), (x1 - w1, y1)], colour, lw) + line([(x0 + w0, y0), (x1 + w1, y1)], colour, lw)
    for k in range(n):
        a, b = k / n, (k + 1) / n
        p = lambda t, s: (x0 + (x1 - x0) * t + s * (w0 + (w1 - w0) * t), y0 + (y1 - y0) * t)
        o += line([p(a, -1), p(b, 1)], colour, lw * .5) + line([p(a, 1), p(b, -1)], colour, lw * .5) + line([p(b, -1), p(b, 1)], colour, lw * .55)
    return o


FARLINE = [(775, 709, 82), (855, 716, 124), (985, 728, 196)]
POLES = [(770, 742, 60), (812, 750, 84), (880, 764, 122), (985, 782, 180), (1130, 806, 262)]
G = 812  # where the places stand


# ---------------------------------------------------------------- the twelve places

def nuclear():
    """A lakeside station. Its power leaves for the horizon."""
    rng = random.Random(1)
    b = block(1090, 560, 770, G) + rect(1080, 551, 790, 11, HERO) + "".join(rect(1090 + k * 38, 566, 2, 240, HERO, 'opacity=".5"') for k in range(1, 20))
    b += panes(rng, 1104, 584, 38, 1, 11, 22, 20, 40, .7, HERO, 3) + "".join(rr(1130 + k * 118, 533, 50, 20, 3, BODY) for k in range(6))
    b += line([(1462, 560), (1462, 236)], HERO, 13) + line([(1457.5, 560), (1457.5, 236)], "#f3bf6a", 2, 'opacity=".55"') + "".join(rect(1450, y, 24, 5, HERO) for y in (262, 360, 458))
    beacon(1462, 230, 7), beacon(1462, 362, 5)
    for i in range(4):
        x = 1112 + i * 176
        b += drum(x, 510, 138, G, 70) + rect(x - 5, 524, 148, 8, HERO) + rect(x - 4, 660, 146, 5, HERO, 'opacity=".7"') + "".join(line([(x + k, 532), (x + k, 806)], HERO, 1.4, 'opacity=".35"') for k in (26, 50, 74, 98, 120))
        b += rect(x + 60, 432, 18, 10, HERO) + block(x + 134, 690, 46, G) + panes(rng, x + 141, 704, 2, 4, 12, 11, 19, 22, .75, HERO, 1)
        beacon(x + 69, 430, 4)
    b += drum(1816, 470, 190, G, 26) + rect(1808, 482, 206, 9, HERO)
    b += block(985, 700, 110, G) + panes(rng, 996, 716, 4, 3, 13, 14, 24, 28, .8, HERO, 1) + "".join(lamp_post(x, G, 64, s) for x, s in ((1100, 1), (1290, 1), (1466, 1), (1642, 1), (1800, -1)))
    line_ = supply([(560, 709, 82), (632, 716, 124), (745, 728, 196), (912, 760, 330)], [(1100, 556), (1128, 556), (1156, 556)], out=True)

    def shore_crew(front):
        if not PEOPLE:
            return ""
        y = at(front, 830) + 8
        return worker(790, y, 118, "work", 1, FRONT) + worker(878, y, 116, "stand", -1, FRONT) + poly([(818, y - 82), (866, y - 88), (868, y - 70), (820, y - 64)], "#c9d5d0")
    return country(11, line_ + b, 950, W, sun=480, fore=shore_crew)


def highrise():
    """A tower going up in the city. The finished floors light in patterns: floor by floor, a bolt, then a wave."""
    rng = random.Random(2)
    x0, fw, st, n, cols = 1240, 440, 36, 14, 10
    b = ""
    for x, w, h in ((985, 60, 96), (1040, 84, 170), (1120, 70, 256), (1716, 96, 282), (1806, 120, 196)):
        b += block(x, G - h, w, G, grad((0, "#24506a"), (1, "#17384e"))) + panes(rng, x + 9, G - h + 14, int((w - 12) / 14), int((h - 30) / 19), 7, 9, 14, 19, .38, None, 1)
    top = G - 14 - n * st
    b += block(x0, top, fw, G)
    rooms = [(r, c, [(x0 + 11 + c * 43, top + 9 + r * st, 31, 21)]) for r in range(n) for c in range(cols)]
    for r, c, [(x, y, w, h)] in rooms:
        b += rect(x, y, w, h, *((rng.choice(WARM), f'opacity="{rng.uniform(.6, 1):.2f}"') if rng.random() < .5 else (HERO,)))
    b += "".join(rect(x0, top + r * st, fw, 3, HERO) for r in range(n + 1))
    shape = [(.62, 0), (.12, .56), (.45, .56), (.3, 1), (.88, .38), (.55, .38), (.8, 0)]

    def inside(u, v):
        hit = False
        for (xa, ya), (xb, yb) in zip(shape, shape[1:] + shape[:1]):
            if (ya > v) != (yb > v) and u < (xb - xa) * (v - ya) / (yb - ya) + xa:
                hit = not hit
        return hit

    def lit(k, i):
        r, c, _ = rooms[i]
        if k < 7:
            return n - 1 - r < (k + 1) * 2
        if k < 9:
            return True
        if k < 15:
            return inside((c + .5) / cols, (r + .5) / n) != (k == 12)
        return (r + c - (k - 15)) % 6 < 3
    show([q for _, _, q in rooms], lit)
    # three open floors still going up
    for i in range(3):
        y = top - i * 46
        b += "".join(rect(x0 + k * (fw - 10) / 6, y - 46, 10, 46, HERO) for k in range(7)) + rect(x0 - 10, y - 47, fw + 20, 8, HERO) + rect(x0 - 10, y - 48, fw + 20, 1.6, "#f3bf6a", 'opacity=".5"')
        b += "".join(glow(x0 + 46 + k * 70, y - 28, 40, "#ffd27a", .85) + circ(x0 + 46 + k * 70, y - 30, 2.6, "#fff6da") for k in range(6) if (i + k) % 2 == 0 and i < 2)
    top -= 138
    b += "".join(line([(x0 + 4 + k * 20.5, top), (x0 + 4 + k * 20.5, top - rng.uniform(12, 24))], HERO, 2.4) for k in range(22))
    b += worker(x0 + 250, top + 138, 38, "up", 1) + worker(x0 + 118, top + 138, 38, "work", 1) + worker(x0 + 330, top + 92, 38, "work", -1) + worker(x0 + 180, top - 1, 40, "stand", 1)
    cx, jib = 1150, 92
    b += truss(cx, G, cx, jib, 12, 12, HERO, 26, 4.4) + line([(cx - 210, jib), (cx + 690, jib)], HERO, 5) + line([(cx - 40, jib - 24), (cx + 650, jib - 18), (cx + 690, jib)], HERO, 3) + "".join(line([(cx + k * 20, jib - (0 if k % 2 else 23)), (cx + k * 20 + 20, jib - (23 if k % 2 else 0))], HERO, 1.7) for k in range(-2, 33))
    b += line([(cx - 190, jib), (cx, jib - 60), (cx + 480, jib - 20)], HERO, 2.4) + line([(cx - 12, jib), (cx, jib - 60), (cx + 12, jib)], HERO, 5) + rect(cx - 208, jib, 64, 48, HERO) + rect(cx + 14, jib + 5, 32, 40, HERO) + rect(cx + 23, jib + 11, 17, 15, "#ffe3a8")
    hx = cx + 604
    b += line([(hx, jib), (hx, jib + 130)], HERO, 2) + line([(hx - 40, jib + 158), (hx, jib + 130), (hx + 40, jib + 158)], HERO, 2) + "".join(rect(hx - 60, jib + 158 + k * 6, 120, 3.6, HERO) for k in range(4))
    beacon(cx, jib - 64, 6), beacon(cx + 690, jib - 4, 5)
    return country(12, b, 960, W, sun=700, c=(18, 27))


def hospital():
    """The hospital stays lit before dawn, with the standby set on the shore side."""
    rng = random.Random(3)
    b = block(1090, 560, 250, G) + rect(1082, 551, 266, 10, HERO) + panes(rng, 1106, 600, 9, 3, 15, 19, 25, 44, .55, HERO, 0)
    b += block(1330, 268, 270, G) + rect(1320, 258, 290, 11, HERO) + panes(rng, 1346, 292, 4, 11, 16, 20, 24, 44, .62, HERO, 0) + panes(rng, 1500, 292, 4, 11, 16, 20, 24, 44, .62, HERO, 0)
    b += rect(1448, 270, 38, 540, HERO) + "".join(rect(1453, 282 + k * 44, 28, 34, "#8fc0cc", 'opacity=".6"') for k in range(11))
    b += block(1600, 470, 290, G) + rect(1592, 460, 306, 11, HERO) + panes(rng, 1618, 512, 11, 5, 15, 19, 24, 44, .5, HERO, 0)
    b += rr(1344, 184, 84, 74, 8, STEEL, 'stroke="#ffe3a8" stroke-width="3"') + glow(1386, 220, 170, "#ffe3a8", .45) + text(1386, 242, "H", 58, "#fff1cc", weight=800) + "".join(line([(x, 258), (x, 250)], HERO, 6) for x in (1360, 1412))
    # helipad and helicopter, whose rotor turns
    b += rect(1650, 446, 170, 9, HERO) + "".join(line([(x, 455), (x, 462)], HERO, 5) for x in (1670, 1800))
    heli = '<path d="M-70 6C-72 -22 -40 -38 -4 -38C34 -38 48 -18 62 -12L172 -20L176 -8L64 16C40 28 -58 30 -70 6Z"/><path d="M166 -20L178 -52H190L180 -8Z"/><path d="M-4 -36H-9V-54H-4ZM-52 42H46V47H-52ZM-36 24L-42 44H-37L-31 24ZM22 24L28 44H33L27 24Z"/>'
    b += put(f'<g fill="{HERO}">{heli}</g><path d="M-62 -2C-60 -18 -42 -29 -24 -30L-22 -2Z" fill="#ffe3a8" opacity=".85"/>', 1730, 300, .8, -3)
    MOTION.append(f'<ellipse class="ewb-rotor" cx="1726" cy="257" rx="118" ry="5" fill="{HERO}" opacity=".55"/>')
    beacon(1876, 262, 5), beacon(1660, 443, 3.5), beacon(1735, 443, 3.5), beacon(1812, 443, 3.5), beacon(1465, 252, 4)
    b += rect(1350, 742, 230, 14, HERO) + glow(1465, 780, 200, "#ffd27a", .85, 70) + rect(1396, 758, 138, 54, "#ffe3a8") + "".join(rect(1396 + k * 34, 758, 4, 54, HERO) for k in range(5)) + rect(1356, 756, 7, 56, HERO) + rect(1567, 756, 7, 56, HERO)
    amb = rr(0, -60, 132, 52, 5, HERO) + poly([(130, -46), (152, -42), (168, -26), (168, -8), (130, -8)], HERO) + poly([(134, -41), (149, -38), (159, -25), (134, -25)], "#ffe3a8") + "".join(circ(x, -6, 11, FRONT) for x in (30, 138))
    b += put(amb, 1610, G - 2)
    beacon(1722, G - 66, 6)
    b += "".join(lamp_post(x, G, 120, s) for x, s in ((1066, 1), (1330, -1), (1900, -1)))
    # standby generator with a technician
    b += block(1118, 716, 170, G, HERO, False) + rect(1110, 706, 186, 11, "#17344a") + rect(1262, 672, 10, 40, HERO) + rect(1132, 730, 92, 58, "#ffbd4a", 'opacity=".9"') + "".join(rect(1132 + k * 15, 730, 5, 58, HERO) for k in range(1, 6)) + glow(1178, 760, 130, "#ffd27a", .75) + rect(1236, 734, 26, 20, "#8fe3c0")
    b += worker(1318, G - 2, 74, "work", -1, HERO, lamp=True)
    # the windows draw a heartbeat across the whole building, then a beating heart on the tower
    rooms = [(c, r) for c in range(9) for r in (7, 8, 9)] + [(9 + c, r) for c in range(8) for r in range(11)] + [(17 + c, r) for c in range(11) for r in range(5, 10)]
    trace = [8, 8, 8, 8, 7, 8, 8, 8, 8, 9, 6, 3, 0, 3, 7, 10, 8, 8, 8, 7, 6, 7, 8, 8, 8, 8, 8, 8]
    left = lambda c: 1106 + c * 25 if c < 9 else 1346 + (c - 9) * 24 if c < 13 else 1500 + (c - 13) * 24 if c < 17 else 1618 + (c - 17) * 24
    big = (".XX..XX.", "XXXXXXXX", "XXXXXXXX", "XXXXXXXX", ".XXXXXX.", "..XXXX..", "...XX...")
    small = ("........", ".XX..XX.", ".XXXXXX.", ".XXXXXX.", "..XXXX..", "...XX...", "........")

    def lit(k, i):
        c, r = rooms[i]
        if k < 16:
            was = trace[c - 1] if c else 8
            low, high = sorted((trace[c], was + (1 if trace[c] > was else -1 if trace[c] < was else 0)))
            return c < (k + 1) * 2 and low <= r <= high
        return 9 <= c < 17 and 2 <= r < 9 and (big if k % 2 else small)[r - 2][c - 9] == "X"
    show([[(left(c), 292 + r * 44, 16 if 9 <= c < 17 else 15, 20 if 9 <= c < 17 else 19)] for c, r in rooms], lit)
    return country(13, b, 1050, W, sun=640, c=(31, 21))


def school():
    """A brick school by the lake, before the bell."""
    rng = random.Random(4)
    b = block(1090, 640, 330, G) + block(1560, 640, 330, G) + rect(1080, 630, 350, 12, HERO) + rect(1550, 630, 350, 12, HERO)
    b += panes(rng, 1108, 660, 6, 2, 34, 50, 52, 74, .66, HERO, 0) + panes(rng, 1582, 660, 6, 2, 34, 50, 52, 74, .66, HERO, 0)
    b += "".join(rect(x + c * 52 + 16, 660 + r * 74, 2.4, 50, HERO) + rect(x + c * 52, 682 + r * 74, 34, 2.4, HERO) for x in (1108, 1582) for c in range(6) for r in (0, 1))
    b += block(1410, 560, 170, G) + poly([(1392, 566), (1495, 486), (1598, 566)], HERO) + line([(1392, 566), (1495, 486)], "#f3bf6a", 2.4, 'opacity=".6"')
    b += block(1457, 400, 76, 540) + poly([(1444, 404), (1495, 318), (1546, 404)], HERO) + line([(1444, 404), (1495, 318)], "#f3bf6a", 2.4, 'opacity=".6"') + line([(1495, 320), (1495, 276)], HERO, 4) + circ(1495, 450, 25, "#ffe3a8", f'stroke="{HERO}" stroke-width="5"') + glow(1495, 450, 90, "#ffd27a", .6) + line([(1495, 450), (1495, 434)], HERO, 4) + line([(1495, 450), (1507, 456)], HERO, 4)
    beacon(1495, 272, 4)
    b += rect(1452, 712, 86, 100, "#ffe3a8") + rect(1492, 712, 5, 100, HERO) + rect(1452, 748, 86, 5, HERO) + glow(1495, 770, 180, "#ffd27a", .75, 90) + rect(1440, 702, 110, 11, HERO) + "".join(rect(1432 + k * 46, 590, 32, 60, rng.choice(WARM), 'opacity=".85"') for k in range(3))
    b += line([(1322, 640), (1322, 372)], HERO, 5) + '<path d="M1324 376C1352 366 1376 388 1420 376V428C1376 440 1352 418 1324 428Z" fill="#7d4640"/><path d="M1348 372C1364 372 1380 379 1396 380V432C1380 431 1364 424 1348 424Z" fill="#c9c2b0"/>'
    leaf = [(0, -22), (4, -13), (10, -16), (8, -4), (17, -10), (19, -4), (26, -3), (22, 3), (12, 10), (13, 14), (2, 12), (2, 22)]
    b += put(poly(leaf + [(-x, y) for x, y in leaf[::-1]], "#7d4640"), 1372, 402, .74, 4)
    bus = rr(0, -96, 250, 80, 9, HERO) + poly([(246, -60), (290, -55), (296, -16), (246, -16)], HERO) + "".join(rr(12 + k * 33, -86, 26, 27, 3, "#ffd98d", f'opacity="{.65 + .08 * (k % 4)}"') for k in range(7)) + "".join(circ(x, -13, 17, FRONT) for x in (54, 244)) + circ(292, -34, 4, "#fff6da") + glow(300, -34, 60, "#ffe3a8", .8)
    b += put(bus, 610, G + 4, .9)
    beacon(617, G - 86, 4), beacon(832, G - 86, 4)
    # scissor lift at a parking lot light
    px, hi = 980, 540
    b += line([(px + 66, G), (px + 66, 392)], HERO, 8) + line([(px + 68, 395), (px - 4, 390)], HERO, 6) + rr(px - 46, 383, 52, 13, 4, HERO) + rect(px - 40, 396, 40, 4, "#fff6da") + glow(px - 20, 400, 150, "#ffe2a3", .85)
    b += rr(px - 82, G - 34, 122, 28, 4, HERO) + "".join(line([(px - 68, G - 34 - (G - 34 - hi) * k / 6), (px + 26, G - 34 - (G - 34 - hi) * (k + 1) / 6)], HERO, 5) + line([(px + 26, G - 34 - (G - 34 - hi) * k / 6), (px - 68, G - 34 - (G - 34 - hi) * (k + 1) / 6)], HERO, 5) for k in range(6))
    b += rect(px - 86, hi - 8, 130, 10, HERO) + "".join(line([(x, hi - 6), (x, hi - 66)], HERO, 3.4) for x in (px - 84, px - 21, px + 42)) + "".join(line([(px - 84, hi - y), (px + 42, hi - y)], HERO, 3.4) for y in (66, 38)) + worker(px - 34, hi - 8, 132, "up", 1)
    # the classrooms: a chase, a checkerboard, then the lights open out from the middle
    rooms = [(c, r, quarters((1108 if c < 6 else 1582) + (c % 6) * 52, 660 + r * 74, 34, 50, 2.4)) for c in range(12) for r in (0, 1)] + [(5.1 + k * .4, -1, [(1432 + k * 46, 590, 32, 60)]) for k in range(3)]
    ring = [i for i in range(0, 24, 2)] + [i for i in range(23, 0, -2)]

    def lit(k, i):
        c, r, _ = rooms[i]
        if k < 8:
            return i in [ring[(k * 3 + j + m) % 24] for j in range(3) for m in (0, 12)]
        if k < 12:
            return (int(c) + r + k // 1) % 2 == 0
        if k < 18:
            return abs(c - 5.5) < k - 11
        return k < 21 or abs(c - 5.5) < (24 - k) * 1.6
    show([q for _, _, q in rooms], lit)
    return country(14, b, 580, W, sun=600, c=(44, 21))


def care():
    """A long-term care home with the porch light on, and two people out early on the shore."""
    rng = random.Random(5)
    b = block(1080, 600, 760, G) + poly([(1048, 606), (1130, 470), (1790, 470), (1872, 606)], HERO) + line([(1048, 606), (1130, 470)], "#f3bf6a", 2.6, 'opacity=".6"') + "".join(line([(1048 + k * 14, 606 - k * 23), (1872 - k * 14, 606 - k * 23)], FACE, 1.4, 'opacity=".55"') for k in range(1, 6))
    for x in (1190, 1460, 1730):
        b += block(x - 60, 500, 120, 606) + poly([(x - 84, 512), (x, 408), (x + 84, 512)], HERO) + line([(x - 84, 512), (x, 408)], "#f3bf6a", 2.6, 'opacity=".6"') + rect(x - 24, 518, 48, 56, "#ffe3a8") + rect(x - 2, 518, 4, 56, HERO) + rect(x - 24, 543, 48, 4, HERO) + glow(x, 546, 90, "#ffd27a", .55)
    b += rect(1610, 404, 30, 70, HERO) + rect(1604, 398, 42, 9, HERO)
    for x in (1100, 1166, 1690, 1764):
        b += rect(x, 648, 46, 66, rng.choice(WARM)) + rect(x + 21, 648, 4, 66, HERO) + rect(x, 678, 46, 4, HERO) + glow(x + 23, 680, 80, "#ffd27a", .4)
    b += rect(1240, 660, 436, 152, STEEL) + glow(1460, 740, 320, "#ffd27a", .9, 130) + "".join(rect(x, 700, 58, 62, "#ffe3a8") + rect(x + 27, 700, 4, 62, HERO) for x in (1266, 1342, 1590)) + rect(1424, 690, 78, 122, HERO) + rect(1430, 698, 31, 60, "#ffe3a8") + rect(1466, 698, 31, 60, "#ffe3a8")
    b += poly([(1214, 666), (1252, 622), (1664, 622), (1702, 666)], HERO) + rect(1210, 662, 496, 10, HERO) + "".join(rect(x - 5, 670, 11, 142, HERO) for x in (1232, 1390, 1534, 1684)) + "".join(line([(a, y), (z, y)], HERO, 4) for a, z in ((1232, 1390), (1534, 1684)) for y in (764, 798)) + "".join(line([(x, 764), (x, 798)], HERO, 2.2) for a, z in ((1232, 1390), (1534, 1684)) for x in range(a + 12, z, 12))
    b += line([(1560, 670), (1560, 684)], HERO, 4) + rr(1549, 682, 22, 27, 3, "#fff6da", f'stroke="{HERO}" stroke-width="4"') + glow(1560, 696, 150, "#ffe2a3", .95) + line([(1518, G), (1534, 742), (1550, G)], HERO, 4) + "".join(line([(1524 + k * 3, 794 - k * 17), (1544 - k * 3, 794 - k * 17)], HERO, 3) for k in range(3)) + worker(1532, 778, 88, "up", 1)
    bulb(rng, 1560, 696, 9)
    for x, h in ((1940, 300),):  # broadleaf trees
        b += line([(x, G + 4), (x, G - h * .5)], HERO, h * .05) + "".join(circ(x + cos(a) * r * h * .3, G - h * .66 + sin(a) * r * h * .3, h * rng.uniform(.06, .11), rng.choice((HERO, BODY, STEEL))) for a, r in ((rng.uniform(0, 6.28), rng.random() ** .5) for _ in range(90)))
    for x in range(1070, 1860, 66):
        if not 1400 < x < 1530:
            b += glow(x, G - 10, 40, "#ffe2a3", .85)
            bulb(rng, x, G - 10, 3)

    def shore_walk(front):
        if not PEOPLE:
            return ""
        x = 1010
        y = at(front, x + 60) + 6
        o = worker(x, y, 124, "work", 1, FRONT, hat=False) + worker(x + 50, y - 8, 118, "sit", 1, FRONT, hat=False)
        o += circ(x + 48, y - 21, 22, "none", f'stroke="{FRONT}" stroke-width="4.5"') + "".join(line([(x + 48, y - 21), (x + 48 + 21 * cos(a), y - 21 + 21 * sin(a))], FRONT, 1.4) for a in [k * pi / 4 for k in range(8)]) + circ(x + 82, y - 8, 7, "none", f'stroke="{FRONT}" stroke-width="4"')
        return o + line([(x + 28, y - 78), (x + 34, y - 36), (x + 72, y - 32), (x + 82, y - 9)], FRONT, 4.5)
    # rooms come on one at a time, trade places, then settle down again
    rooms = [quarters(x, 648, 46, 66) for x in (1100, 1166)] + [quarters(1166, 518, 48, 56)] + [[(1266, 700, 27, 62), (1297, 700, 27, 62)], [(1342, 700, 27, 62), (1373, 700, 10, 62)]] + [quarters(1436, 518, 48, 56), [(1430, 698, 31, 60), (1466, 698, 31, 60)]] + [[(1590, 700, 27, 62), (1621, 700, 27, 62)], quarters(1706, 518, 48, 56)] + [quarters(x, 648, 46, 66) for x in (1690, 1764)]

    def lit(k, i):
        if k < 11:
            return i <= k
        if k < 13:
            return True
        if k < 19:
            return (i + (k - 13) // 2) % 2 == 0
        return abs(i - 5) <= (k < 21) * 3 + (k < 22) * 1 + 1
    show(rooms, lit)
    return country(15, b, 1040, W, sun=560, fore=shore_walk, c=(52, 21))


def breaker(x, y, s, colour):
    o = rr(x - 74 * s, y - 118 * s, 148 * s, 44 * s, 20 * s, colour) + "".join(line([(x + k * s, y - 80 * s), (x + k * 1.15 * s, y)], colour, 7 * s) for k in (-48, 48)) + rect(x - 24 * s, y - 74 * s, 48 * s, 60 * s, colour) + rect(x - 14 * s, y - 62 * s, 11 * s, 9 * s, "#8fe3c0")
    tops = []
    for k in (-1, 1):
        o += put(bushing(0, 0, 104 * s, colour), x + k * 44 * s, y - 112 * s, 1, k * 20)
        tops.append((x + k * (44 + 104 * sin(.349)) * s, y - (112 + 104 * cos(.349)) * s))
    return o, tops


def switchyard():
    """The line drops into a substation: gantry, transformer, breakers and out again."""
    g2, h2 = gantry(1010, G, 900, 300, FAINT, 3)
    g1, h1 = gantry(1090, G + 6, 900, 470, HERO, 2)
    b = g2 + "".join(line(sag(p, q, 9), FAINT, 1.5) for p, q in zip(h2, h2[1:])) + g1
    t1, p1 = transformer(1290, G + 6, 1.2, BODY, HERO)
    b += t1 + rect(1290 - 156, G - 174, 3, 170, "#f3bf6a", 'opacity=".5"') + rect(1290 - 156, G - 175, 312, 2, "#f3bf6a", 'opacity=".5"')
    tops = []
    for x in (1590, 1722, 1854):
        o, t = breaker(x, G + 6, .84, HERO)
        b += o
        tops.append(t)
    for i in range(3):
        a, z = sag(h1[i], p1[i], -14), sag(h1[3 + i], tops[i][0], -14)
        b += line(a, HERO, 2.4) + line(z, HERO, 2.4) + line(sag(tops[i][1], (tops[i][1][0] + 40, 366), 8), HERO, 2)
        pulse(z[::-1][::4][::-1], 3.5)
        MOTION[-1] = MOTION[-1].replace('"ewb-halo"', '"ewb-halo ewb-short"').replace('"ewb-pulse"', '"ewb-pulse ewb-short"')
    bus = sag(h1[2], h1[3], 26)
    b += line(bus, HERO, 2.4)
    feed = supply(FARLINE[:2] + [(945, 730, 210)], h1[:3], move=False)
    # light runs along the line, down the drop and into the transformer
    sets = [lattice(x, y, h, HERO, .9)[1] for x, y, h in FARLINE[:2] + [(945, 730, 210)]]
    for i in range(6):
        r = []
        for k, (p, q) in enumerate(zip(sets, sets[1:])):
            r += sag(p[i], q[i], (124, 210)[k] * .24)[::4]
        r += sag(sets[-1][i], h1[i % 3], 210 * .24 * .45)[4::4] + sag(h1[i % 3], p1[i % 3], -14)[4::4]
        pulse(r)
    b += "".join(lamp_post(x, G + 4, 150, s) for x, s in ((1500, -1), (1900, -1)))
    for x in (1090, 1540, 1990):
        beacon(min(x, 1912), G + 6 - 542, 5)
    # bucket truck with a worker at the steel
    x, y = 1000, G + 2
    b += rr(x - 40, y - 62, 130, 40, 4, HERO) + poly([(x - 40, y - 92), (x - 80, y - 92), (x - 98, y - 60), (x - 112, y - 56), (x - 112, y - 22), (x - 40, y - 22)], HERO) + poly([(x - 48, y - 85), (x - 77, y - 85), (x - 90, y - 60), (x - 48, y - 60)], "#ffd98d", 'opacity=".85"') + "".join(circ(k, y - 14, 17, FRONT) for k in (x - 80, x + 24, x + 62))
    b += line([(x + 50, y - 66), (x - 24, y - 236)], HERO, 13) + line([(x - 24, y - 236), (x + 94, y - 400)], HERO, 9) + circ(x - 24, y - 236, 10, HERO) + worker(x + 112, y - 388, 104, "up", 1) + rr(x + 88, y - 438, 48, 54, 5, HERO)
    fence = "".join(line([(k, G + 4), (k, G - 42)], FRONT, 3) for k in range(1130, W, 70)) + line([(1130, G - 42), (W, G - 42)], FRONT, 2.4) + "".join(line([(k, G + 4), (k + 44, G - 42)], FRONT, .7) + line([(k + 44, G + 4), (k, G - 42)], FRONT, .7) for k in range(1130, W, 11))
    return country(16, feed + b + f'<g opacity=".7">{fence}</g>', 880, W, sun=640, c=(3, 9))


def mine():
    """The headframe at first light with the ground cut away. The cage runs, the train hauls and power goes down the shaft."""
    rng = random.Random(7)
    g, hx, top = 452, 1330, 152
    sky, far, mid = dawn(rng, 560, (23, 21), .57)
    b = sky + land(far, "#5d7c86", g + 40) + forest(rng, far, 5, 12, "#5d7c86", 7) + land(mid, "#2f5468", g + 40) + forest(rng, mid, 10, 22, "#2f5468", 9)
    b += supply([(520, 420, 56), (590, 425, 84), (700, 432, 130), (880, 444, 214)], [(1112, 366), (1118, 366), (1124, 366)])
    # surface plant
    b += truss(hx, g + 4, hx, top, 70, 40, HERO, 8, 9) + truss(hx + 236, g + 4, hx + 50, top + 14, 8, 7, HERO, 13, 4) + "".join(line([(hx + 46, y), (hx + 236 - (g - y) * .64, y)], HERO, 5) for y in (270, 360))
    b += rect(hx - 62, top - 10, 126, 12, HERO) + poly([(hx - 80, top - 84), (hx, top - 116), (hx + 84, top - 84)], HERO) + line([(hx - 80, top - 84), (hx, top - 116)], "#f3bf6a", 2.4, 'opacity=".6"') + "".join(line([(hx + k, top - 84), (hx + k, top - 6)], HERO, 6) for k in (-68, 72))
    for k in (-26, 28):
        spin(hx + k, top - 42, circ(hx + k, top - 42, 27, "none", f'stroke="{HERO}" stroke-width="6.5"') + circ(hx + k, top - 42, 6, HERO) + "".join(line([(hx + k - 26 * cos(a), top - 42 - 26 * sin(a)), (hx + k + 26 * cos(a), top - 42 + 26 * sin(a))], HERO, 2.8) for a in (0, pi / 3, 2 * pi / 3)), 5)
    beacon(hx, top - 121, 6), beacon(hx + 242, g - 8, 3)
    b += line([(hx + 46, top - 62), (1690, 344)], HERO, 2.2) + line([(hx - 4, top - 66), (1690, 338)], HERO, 2.2)
    b += block(1640, 334, 220, g + 6) + poly([(1622, 338), (1750, 288), (1878, 338)], HERO) + line([(1622, 338), (1750, 288)], "#f3bf6a", 2.4, 'opacity=".6"') + panes(rng, 1658, 362, 6, 2, 20, 22, 32, 42, .75, HERO, 2)
    b += line([(hx - 46, 256), (1000, 392)], HERO, 15) + line([(hx - 46, 248), (1000, 384)], "#f3bf6a", 2, 'opacity=".55"') + "".join(line([(x, g), (x, 262 + (hx - 46 - x) * .48)], HERO, 6) for x in (1210,)) + poly([(890, g + 4), (996, 400), (1098, g + 4)], BODY)
    b += block(1106, 372, 60, g + 4, HERO, False) + rect(1118, 388, 18, 11, "#8fe3c0") + "".join(lamp_post(x, g + 4, 74, k) for x, k in ((1190, 1), (1600, -1)))
    # the ground, cut away
    ground = [(x, g + rng.uniform(-2, 3)) for x in range(0, W + 1, 10)]
    b += forest(rng, ground, 22, 58, "#12303f", 13, -20, 870) + forest(rng, ground, 22, 50, "#12303f", 13, 1880)
    b += land(ground, grad((0, "#17394a"), (.22, "#102c3d"), (.6, "#0b2030"), (1, "#071521")))
    for k in range(7):
        y0 = 520 + k * 84
        seam = [(x, y0 + 20 * sin(x / 310 + k * 1.7) + 7 * sin(x / 87 + k) - x * .02) for x in range(0, W + 1, 24)]
        b += line(seam, "#2f5a70", 2.2, 'opacity=".4"') + line([(x, y + 9) for x, y in seam], "#1d4256", 1.4, 'opacity=".5"')
    for _ in range(170):
        x, y, r = rng.uniform(0, W), rng.uniform(g + 26, H), rng.uniform(8, 34)
        b += poly([(x + r * cos(a) * rng.uniform(.7, 1), y + r * .5 * sin(a) * rng.uniform(.7, 1)) for a in [q * pi / 3 for q in range(6)]], rng.choice(("#1d4256", "#0a1c2b")), f'opacity="{rng.uniform(.2, .5):.2f}"')
    ore = [(x, 640 + 46 * sin(x / 330 + 1) - x * .03) for x in range(0, W + 1, 20)]
    b += "".join(circ(x + rng.uniform(-9, 9), y + rng.gauss(0, 7), rng.uniform(1.2, 3.6), "#ffbd4a", f'opacity="{rng.uniform(.35, .9):.2f}"') for x, y in ore for _ in range(4))

    def level(x0, x1, roof, floor, gap):
        """A drift: rough rock around lit air, with lamps, roof bolts and cable."""
        up = [(x, roof + rng.uniform(-6, 6)) for x in range(x0, x1 + 1, 20)]
        dn = [(x, floor + rng.uniform(-2, 2)) for x in range(x0, x1 + 1, 20)]
        o = poly(up + dn[::-1], grad((0, "#2b5668"), (1, "#1b3f52")), 'stroke="#061420" stroke-width="7" stroke-linejoin="round"')
        o += "".join(glow(x, roof + 22, (floor - roof) * 1.15, "#ffc868", .95, (floor - roof) * .8) + rect(x - 14, roof + 10, 28, 5, "#fff3cf") + line([(x, roof), (x, roof + 10)], HERO, 3) for x in range(x0 + gap // 2, x1 - 20, gap))
        return o + "".join(d(f"M{x} {roof + 8}Q{x + 40} {roof + 24} {x + 80} {roof + 8}", HERO, 4) for x in range(x0 + 8, x1 - 84, 80)) + rect(x0 + 4, floor - 3, x1 - x0 - 8, 8, "#061420")
    b += level(560, 1290, 548, 634, 150) + level(1372, W + 40, 676, 768, 150) + level(300, W + 40, 838, 990, 210)
    b += rect(hx - 44, g, 88, H - g, "#0a1c2b") + "".join(rect(hx - 44, y, 88, 4, "#234a5c") for y in range(g + 30, H, 48)) + "".join(line([(hx + k, g), (hx + k, H)], "#2f5a70", 4) for k in (-42, 42)) + line([(hx - 4, g), (hx - 4, H)], "#5d7c86", 1.6)
    # crews and machines
    b += worker(720, 632, 62, "up", 1, HERO, lamp=True) + rr(690, 598, 10, 34, 2, HERO) + rect(900, 588, 92, 34, HERO) + poly([(990, 592), (1072, 562), (1076, 568), (992, 604)], HERO) + "".join(circ(x, 624, 9, FRONT) for x in (918, 974)) + rect(912, 572, 32, 18, HERO) + worker(870, 632, 60, "work", 1, HERO, lamp=True)
    b += rr(1500, 704, 86, 62, 3, HERO) + rect(1510, 714, 20, 11, "#8fe3c0") + rect(1538, 714, 34, 7, FACE) + rect(1538, 728, 34, 7, FACE) + worker(1476, 766, 66, "work", 1, HERO, lamp=True) + worker(1720, 766, 66, "stand", -1, HERO, lamp=True)
    b += rr(560, 872, 176, 114, 4, HERO) + "".join(rr(570 + k * 54, 882, 48, 94, 3, STEEL) for k in range(3)) + "".join(rect(579 + k * 54, 894, 30, 15, c) for k, c in enumerate(("#8fe3c0", "#8fe3c0", "#ffbd4a"))) + "".join(rect(579 + k * 54, 922 + j * 12, 30, 5, EDGE) for k in range(3) for j in range(3))
    b += worker(772, 988, 112, "work", -1, HERO, lamp=True) + worker(520, 988, 112, "work", 1, HERO, lamp=True)
    fx, fy = 1130, 888  # ventilation fan
    b += circ(fx, fy, 37, HERO) + circ(fx, fy, 30, "#1b3f52") + line([(fx, fy - 50), (fx, fy - 30)], HERO, 5)
    spin(fx, fy, "".join(poly([(fx, fy), (fx + 28 * cos(a), fy + 28 * sin(a)), (fx + 28 * cos(a + .6), fy + 28 * sin(a + .6))], HERO) for a in [q * pi / 2.5 for q in range(5)]), 1.6)
    # moving: the cage, and a battery loco with ore cars on the main level
    MOTION.append(f'<g class="ewb-move" style="--y:470px;--t:12s">{rr(hx - 32, 500, 64, 84, 3, "#c98a4a")}{rect(hx - 27, 508, 54, 64, "#ffd98d")}{worker(hx - 9, 574, 52, "stand", 1)}{worker(hx + 13, 574, 50, "stand", -1)}{"".join(rect(hx - 27 + k * 13, 508, 2, 64, "#8a5a2c") for k in range(1, 4))}</g>')
    car = lambda x: poly([(x, 934), (x + 84, 934), (x + 72, 976), (x + 12, 976)], HERO) + f'<path d="M{x + 5} 935Q{x + 42} 908 {x + 79} 935Z" fill="#c98a3a"/>' + circ(x + 24, 980, 7, "#061420") + circ(x + 60, 980, 7, "#061420")
    loco = rr(1690, 930, 96, 46, 5, HERO) + rr(1698, 902, 40, 32, 4, HERO) + rect(1704, 908, 22, 16, "#ffd98d") + circ(1712, 980, 8, "#061420") + circ(1766, 980, 8, "#061420") + circ(1692, 946, 5, "#fff6da") + poly([(1688, 946), (1560, 918), (1560, 984)], "#ffe3a8", 'opacity=".22"')
    MOTION.append(f'<g class="ewb-move" style="--x:-170px;--t:8s">{loco}{car(1796)}{car(1890)}{car(1984)}</g>')
    # power: down the shaft and out along each level
    for y, far_x in ((556, 905), (686, 1540), (850, 650), (850, 1900)):
        pulse([(1140, 440), (1140, g + 18), (hx - 38 if far_x < hx else hx + 38, g + 18), (hx - 38 if far_x < hx else hx + 38, y), (far_x, y), (far_x, y + (34 if y < 700 else 24))], 6)
        b += line([(1140, 440), (1140, g + 18), (hx - 38 if far_x < hx else hx + 38, g + 18), (hx - 38 if far_x < hx else hx + 38, y), (far_x, y), (far_x, y + (34 if y < 700 else 24))], "#061420", 5)
    return b


def dish(r, colour, inner):
    """Reflector pointing straight up, drawn about the middle of its rim."""
    e = r * .3
    o = f'<path d="M{f(-r)} 0C{f(-r * .72)} {f(r * .62)} {f(r * .72)} {f(r * .62)} {f(r)} 0Z" fill="{colour}"/>' + rr(-r * .2, r * .4, r * .4, r * .16, 5, colour)
    o += ell(0, 0, r, e, inner, f'stroke="{colour}" stroke-width="{f(r * .02)}"') + "".join(line([(0, 0), (r * cos(a), e * sin(a))], colour, r * .006, 'opacity=".65"') for a in [k * pi / 9 for k in range(18)]) + "".join(ell(0, 0, r * k, e * k, "none", f'stroke="{colour}" stroke-width="{f(r * .006)}" opacity=".65"') for k in (.35, .68))
    tip = -r * .74
    return o + "".join(line([(r * .86 * cos(a), e * .86 * sin(a)), (0, tip)], colour, r * .018) for a in (.35, 2.5, 4.5)) + rr(-r * .055, tip - r * .1, r * .11, r * .17, r * .02, colour)


def satellite():
    """Earth station on the shore, sending as the stars fade."""
    b, turn = "", -34
    inner = grad((0, "#7d9a9c"), (.45, "#3f6c80"), (1, "#17384e"), x=1, y=.3)

    def station(x, y, r, colour):
        cx, cy = x - r * .19, y - r * 1.45
        o = poly([(x - r * .25, y), (x - r * .14, y - r * .74), (x + r * .14, y - r * .74), (x + r * .25, y)], colour) + rr(x - r * .22, y - r * .9, r * .44, r * .18, 5, colour) + put(dish(r, colour, inner), cx, cy, 1, turn)
        a = turn * pi / 180
        tip = lambda k: (cx + k * r * sin(a), cy - k * r * cos(a))
        beacon(*tip(.88), max(3, r * .017))
        for k in range(3):  # signal rings leaving the feed
            px, py = tip(1.12 + k * .26)
            w = r * (.2 + .12 * k)
            MOTION.append(f'<path class="ewb-signal" style="--k:{k}" transform="rotate({turn} {f(px)} {f(py)})" d="M{f(px - w)} {f(py + w * .34)}Q{f(px)} {f(py - w * .5)} {f(px + w)} {f(py + w * .34)}" stroke-width="{f(max(2.5, r * .018))}"/>')
        return o
    b += station(1075, G, 92, STEEL) + station(1240, G, 138, "#12304a") + station(1590, G + 4, 312, HERO)
    X = 1590
    b += rect(X + 40, 586, 176, 8, HERO) + "".join(line([(x, 588), (x, 530)], HERO, 3.4) for x in (X + 82, X + 148, X + 214)) + "".join(line([(X + 82, y), (X + 214, y)], HERO, 3.4) for y in (531, 558)) + "".join(line([(x, 588), (x, G)], HERO, 4) for x in (X + 178, X + 208)) + "".join(line([(X + 178, y), (X + 208, y)], HERO, 3) for y in range(606, G, 18)) + worker(X + 140, 587, 118, "work", -1, HERO, lamp=True)
    b += rect(X - 26, 720, 50, 92, STEEL) + block(1822, 706, 130, G) + rect(1812, 696, 150, 11, HERO) + rect(1842, 736, 40, 76, "#ffe3a8") + glow(1862, 770, 160, "#ffd27a", .85) + "".join(rect(1896, 740 + k * 9, 40, 4, HERO) for k in range(4))
    b += "".join(lamp_post(x, G, 90, s) for x, s in ((1380, -1), (1770, 1)))
    return country(18, supply(POLES[:4], [(1060, G - 40), (1064, G - 34)], kind=wood_pole, taps=5) + b, 1010, W, sun=600, c=(61, 21))


def winery():
    """Vine rows running down to the sunrise. Light runs along the trellis wires and the patio strings."""
    rng = random.Random(9)
    vx, vy, g = 640, 634, 770
    sky, far, mid = dawn(rng, vx, (58, 21), .87)
    b = sky + land(far, "#5d7c86") + forest(rng, far, 5, 12, "#5d7c86", 7) + land(mid, "#2f5468") + "".join(circ(x, at(mid, min(max(x, 0), W)) + 2, rng.uniform(4, 9), "#2f5468") for x in range(-10, W, 9))
    b += rect(0, 656, W, H, grad((0, "#2c5263"), (.2, "#1b4053"), (.55, "#102c3d"), (1, "#081827"))) + glow(vx, 660, 620, "#ffc868", .75, 70)
    b += "".join(poly([(vx, 652), (vx + (i + .02) * 300 - 60, H), (vx + (i + .02) * 300 + 60, H)], "#ffc868", 'opacity=".09"') for i in range(-6, 7))
    # the winery: stone hall, tower, long wing and tanks
    b += block(1110, 560, 300, g + 8) + poly([(1080, 566), (1260, 434), (1440, 566)], HERO) + line([(1080, 566), (1260, 434)], "#f3bf6a", 2.6, 'opacity=".65"') + circ(1260, 520, 20, "#ffe3a8", f'stroke="{HERO}" stroke-width="5"')
    b += "".join(rect(1116 + (r % 2) * 17 + k * 36, 574 + r * 15, 30, 10, EDGE, f'opacity="{rng.uniform(.08, .34):.2f}"') for r in range(13) for k in range(8) if 1116 + (r % 2) * 17 + k * 36 < 1378)
    b += f'<path d="M1196 {g + 8}V654A64 62 0 0 1 1324 654V{g + 8}Z" fill="#ffd98d"/>' + glow(1260, 700, 220, "#ffd27a", .85, 160) + "".join(circ(1228 + k * 32, y, 15, STEEL, f'stroke="{HERO}" stroke-width="4"') for y in (760, 732, 704) for k in range(3))
    for x in (1134, 1348):
        b += f'<path d="M{x} 676V624A19 20 0 0 1 {x + 38} 624V676Z" fill="#ffe3a8"/>' + glow(x + 19, 650, 80, "#ffd27a", .5)
    b += block(1406, 380, 96, g + 8) + poly([(1390, 386), (1454, 268), (1518, 386)], HERO) + line([(1390, 386), (1454, 268)], "#f3bf6a", 2.6, 'opacity=".65"') + line([(1454, 270), (1454, 232)], HERO, 4)
    for y in (412, 510, 608):
        b += f'<path d="M1439 {y + 46}V{y + 12}A15 16 0 0 1 1469 {y + 12}V{y + 46}Z" fill="#ffe3a8"/>' + glow(1454, y + 24, 70, "#ffd27a", .5)
    beacon(1454, 228, 4)
    b += block(1500, 620, 200, g + 8) + poly([(1492, 626), (1520, 572), (1690, 572), (1712, 626)], HERO)
    for x in (1526, 1584, 1642):
        b += f'<path d="M{x} 716V664A17 18 0 0 1 {x + 34} 664V716Z" fill="#ffd98d"/>' + glow(x + 17, 690, 70, "#ffd27a", .5)
    for x in (1722, 1798, 1874):
        b += drum(x, 520, 66, 752, 19) + "".join(rect(x, y, 66, 3, HERO, 'opacity=".6"') for y in (570, 640, 710)) + "".join(line([(x + k, 750), (x + k, g + 8)], HERO, 5) for k in (10, 56)) + rr(x + 21, 672, 24, 32, 11, HERO)
    b += line([(1712, 500), (W, 500)], HERO, 4.5) + line([(1712, 484), (W, 484)], HERO, 3) + "".join(line([(x, 484), (x, 520)], HERO, 3) for x in range(1716, W, 40))
    b += gradient("yd", [(0, "#143546", 0), (.22, "#143546", 1), (1, "#143546", 1)], 1, 0) + gradient("ye", [(0, "#143546", 1), (1, "#143546", 0)]) + poly([(930, g), (W, g), (W, 850), (930, 850)], "url(#yd)") + poly([(1130, 849), (W, 849), (W, 960), (1130, 960)], "url(#ye)", 'opacity=".9"')
    # rows of vines, far to near
    marks = []
    for i in range(-10, 13):
        for k in range(64):
            t = (k / 63) ** 2.5
            y = 658 + (H + 90 - 658) * t
            q = (y - vy) / (H - vy)
            x = vx + (i + .5) * 300 * q
            if -110 < x < W + 110 and not (x > 990 and y < 872 + (x - 990) * .06):
                marks.append((y, x, q, k))
    tone = ("#2a5061", "#1f4657", "#173b4d", "#102f41", "#0b2535", "#081a29")
    for y, x, q, k in sorted(marks):
        c = tone[min(5, int(q * 6.5))]
        if k % 3 == 0:
            b += rect(x - 3.4 * q, y - 122 * q, 6.8 * q, 126 * q, c)
        for _ in range(9 if q > .22 else 4):
            px, py = x + rng.uniform(-48, 48) * q, y - rng.uniform(40, 112) * q
            r = rng.uniform(11, 21) * q
            b += circ(px, py, r, c)
            if (vx - px) * (px - x) > 0 and py < y - 66 * q and rng.random() < .6:
                b += circ(px + (r * .3 if px < vx else -r * .3), py - r * .3, r * .52, "#f3bf6a", f'opacity="{.34 - .2 * min(1, q):.2f}"')
    for i in range(-3, 3):
        top_ = [(vx + (i + .5) * 300 * q, vy + (H - vy) * q - 118 * q) for q in (1.12, .9, .72, .56, .43, .33, .25, .19, .14, .1, .07, .055)]
        b += line(top_, "#f3bf6a", 1.3, 'opacity=".3"')
        pulse(top_, 6)
    # patio strings, the electrician and the table
    poles = ((1040, 548), (1430, 560), (1890, 566))
    b += line([(1040, 846), (1040, 548)], HERO, 9) + line([(1716, 846), (1716, 560)], HERO, 9)
    for a, z, drop in (((1040, 554), (1406, 540), 92), ((1502, 540), (1716, 566), 46), ((1716, 566), (1990, 540), 66)):
        w = sag(a, z, drop)
        b += line(w, HERO, 3)
        pulse(w[::4], 4)
        for p in w[2:-1:2]:
            b += line([p, (p[0], p[1] + 9)], HERO, 2.4) + glow(p[0], p[1] + 15, 42, "#ffd98d", .95) + circ(p[0], p[1] + 15, 5, "#ffe3a8")
            bulb(rng, p[0], p[1] + 15, 6)
    b += "".join(line([(x, 846), (x + 32, 590)], HERO, 4) for x in (982, 1008)) + "".join(line([(982 + k * 2.3, 846 - k * 18), (1008 + k * 2.3, 846 - k * 18)], HERO, 3) for k in range(1, 14)) + worker(1002, 712, 142, "climb", 1)
    b += "".join(rr(x, y - 42, 68, 42, 15, HERO) for x, y in ((1770, 838), (1842, 838), (1806, 798))) + rect(1520, 794, 150, 7, HERO) + "".join(rect(x, 800, 6, 40, HERO) for x in (1534, 1650)) + "".join(rect(x, 776, 7, 18, HERO) for x in (1570, 1612)) + worker(1500, 842, 112, "stand", 1, HERO, hat=False) + worker(1694, 842, 116, "stand", -1, HERO, hat=False)
    return b + gradient("vd", [(0, "#071521", 0), (1, "#071521", .75)]) + rect(0, 940, W, H - 940, "url(#vd)")


def solar():
    """Turbines turning over the arrays, and the collector line out."""
    rng = random.Random(10)
    b = ""
    for x, y, h, a, t, c in ((1120, 770, 250, .5, 7, FAINT), (1300, 782, 340, 1.3, 9, STEEL), (1900, 776, 300, .2, 8, STEEL), (1600, 800, 560, .1, 13, HERO)):
        b += poly([(x - h * .02, y + 10), (x + h * .02, y + 10), (x + h * .009, y - h), (x - h * .009, y - h)], c) + rr(x - h * .02, y - h - h * .013, h * .06, h * .026, h * .01, c)
        blades = ""
        for k in range(3):
            q = a + k * 2 * pi / 3
            p = lambda along, across: (x + h * along * cos(q) - h * across * sin(q), y - h + h * along * sin(q) + h * across * cos(q))
            blades += poly([p(0, -.011), p(.1, -.026), p(.52, -.004), p(.54, .002), p(.1, .012), p(0, .011)], c)
        spin(x, y - h, blades + circ(x, y - h, h * .02, c), t)
        beacon(x + h * .02, y - h - h * .03, max(3, h * .009))
    # rows of tilted panels catching the sunrise
    rise = [(x, 800 - 104 * (1 / (1 + exp((1060 - x) / 34))) + 5 * sin(x / 90)) for x in range(900, W + 1, 12)]
    b += land(rise, "#1b4256")
    for y, s in ((696, .5), (742, .78), (806, 1.12)):
        x = 1010 + rng.uniform(0, 20)
        while x < W + 40:
            w, hh, lean = 150 * s, 74 * s, 26 * s
            q = lambda u, v: (x + w * u + lean * v, y - 10 * s - hh * v)
            b += line([q(.25, .1), (x + w * .25, y + 12)], HERO, 5 * s) + line([q(.8, .1), (x + w * .8, y + 12)], HERO, 5 * s)
            b += poly([q(0, 0), q(1, 0), q(1, 1), q(0, 1)], grad((0, "#e0b06a"), (.3, "#4b7587"), (1, "#123247"), x=.7), f'stroke="{HERO}" stroke-width="{f(3.4 * s)}"') + "".join(line([q(u / 6, 0), q(u / 6, 1)], HERO, 1.5 * s) for u in range(1, 6)) + "".join(line([q(0, v / 4), q(1, v / 4)], HERO, 1.2 * s) for v in range(1, 4))
            x += w + 6 * s
    b += rr(1420, 688, 150, 124, 4, HERO) + "".join(rr(1429 + k * 46, 710, 40, 94, 3, STEEL) for k in range(3)) + rect(1437, 722, 22, 13, "#8fe3c0") + glow(1450, 730, 90, "#ffd27a", .4) + worker(1398, G, 92, "work", 1, HERO, lamp=True)
    return country(20, supply([(560, 709, 82), (632, 716, 124), (745, 728, 196), (912, 764, 330)], [(1424, 704), (1436, 704), (1448, 704)], out=True) + b, 960, W, sun=480, c=(88, 21))


def water():
    """The pump hall lit up, with the clarifiers turning in front and water running through the headers."""
    rng = random.Random(11)
    g = 744
    sky, far, mid = dawn(rng, 520, (41, 21), .86)
    b = sky + land(far, "#5d7c86") + forest(rng, far, 5, 12, "#5d7c86", 7) + land(mid, "#2f5468") + forest(rng, mid, 12, 26, "#2f5468", 9)
    b += supply([(560, 610, 70), (622, 616, 106), (720, 626, 170), (870, 650, 290)], [(1060, 474), (1070, 474), (1080, 474)])
    # pump hall, with the pumps standing in its windows
    b += block(1050, 480, 800, g + 6) + rect(1036, 466, 828, 16, HERO) + rect(1036, 464, 828, 2, "#f3bf6a", 'opacity=".5"') + block(1330, 420, 240, 480) + rect(1320, 410, 260, 12, HERO) + "".join(rect(1348 + k * 42, 436, 28, 26, rng.choice(WARM)) for k in range(5))
    for k in range(5):
        x = 1078 + k * 154
        b += f'<path d="M{x} {g - 8}V566A62 52 0 0 1 {x + 124} 566V{g - 8}Z" fill="{grad((0, "#ffe3a8"), (1, "#ffbd4a"))}"/>' + glow(x + 62, 650, 130, "#ffd27a", .55, 150)
        if k != 2:  # a vertical motor on its pump
            c = x + 62
            b += rr(c - 25, 588, 50, 62, 7, HERO) + rect(c - 19, 578, 38, 12, HERO) + "".join(rect(c - 25, 598 + j * 9, 50, 2.6, FACE) for j in range(5)) + rect(c - 10, 650, 20, 26, HERO) + rect(c - 32, 674, 64, 9, HERO) + f'<path d="M{c - 40} {g - 8}V712Q{c - 40} 682 {c} 682Q{c + 40} 682 {c + 40} 712V{g - 8}Z" fill="{HERO}"/>'
            spin(c, 712, circ(c, 712, 17, "#2f5a70") + "".join(line([(c, 712), (c + 16 * cos(a), 712 + 16 * sin(a))], "#ffd98d", 4) for a in (0, 2.094, 4.189)), 1.8 + k * .25)
        else:
            b += rr(x + 70, 618, 42, g - 626, 3, HERO) + rect(x + 77, 628, 18, 12, "#8fe3c0") + "".join(circ(x + 82 + j * 10, 654, 3.4, c) for j, c in enumerate(("#8fe3c0", "#ffbd4a", "#ff5a3c"))) + worker(x + 42, g - 8, 112, "work", 1)
        b += "".join(rect(x + j, 516, 4, g - 524, HERO) for j in (40, 82) if k == 9) + rect(x, 562, 124, 4, HERO)
    beacon(1450, 404, 5), beacon(1330, 408, 3.5), beacon(1570, 408, 3.5)
    for x in (884, 968):
        b += drum(x, 600, 74, g + 6, 26) + rect(x - 4, 598, 82, 6, HERO)
    near = [(x, g + 3 * sin(x / 160) + rng.uniform(-1, 1)) for x in range(0, W + 1, 8)]
    b += forest(rng, near, 24, 60, "#12303f", 13, -20, 850) + forest(rng, near, 24, 54, "#12303f", 13, 1868) + land(near, grad((0, "#17394a"), (.35, "#102c3d"), (1, "#071521")))
    b += "".join(lamp_post(x, g + 8, 104, k) for x, k in ((1020, -1), (1880, -1)))

    def basin(cx, cy, r, turn):
        """A round clarifier seen from the walkway. Its bridge sweeps round in the moving layer."""
        e, wall = .2, r * .1
        o = ell(cx, cy + wall + 6, r * 1.05, r * e * 1.06, "#050f1a", 'opacity=".55"') + f'<path d="M{f(cx - r)} {f(cy)}V{f(cy + wall)}A{f(r)} {f(r * e)} 0 0 0 {f(cx + r)} {f(cy + wall)}V{f(cy)}Z" fill="{grad((0, "#5d7c86"), (.35, "#2b5668"), (1, "#0f2a3c"), x=1, y=0)}"/>'
        o += ell(cx, cy, r, r * e, "#7d989c") + ell(cx, cy, r * .96, r * e * .95, "#0f2a3c") + ell(cx, cy + r * .012, r * .94, r * e * .92, grad((0, "#ffd98d"), (.3, "#b9a878"), (.62, "#2f7396"), (1, "#0f3350"), x=1, y=.4)) + ell(cx, cy + r * .012, r * .8, r * e * .78, "none", f'stroke="{HERO}" stroke-width="{f(r * .008)}" opacity=".55"')
        o += "".join(line([(cx + r * .97 * cos(a), cy + r * e * .96 * sin(a)), (cx + r * .97 * cos(a), cy + r * e * .96 * sin(a) - r * .075)], HERO, r * .007) for a in [q * pi / 16 for q in range(32)]) + ell(cx, cy - r * .075, r * .97, r * e * .96, "none", f'stroke="{HERO}" stroke-width="{f(r * .008)}"')
        rings = "".join(f'<circle class="ewb-ripple" style="--k:{q}" cx="0" cy="0" r="{f(r * .62)}"/>' for q in range(4))
        arm = rect(-r * .9, -r * .035, r * 1.8, r * .07, HERO) + "".join(rect(q * r * .15 - 1, -r * .035, r * .01, r * .07, "#8fa9a6") for q in range(-6, 7)) + circ(r * .8, 0, r * .035, "#fff3cf") + circ(-r * .8, 0, r * .035, "#fff3cf")
        MOTION.append(f'<g transform="translate({f(cx)} {f(cy - r * .01)}) scale(1 {e})">{rings}<g class="ewb-spin" style="transform-origin:0px 0px;--t:{turn}s">{arm}</g><circle r="{f(r * .09)}" fill="{HERO}"/></g>')
        MOTION.append(rr(cx - r * .035, cy - r * .12, r * .07, r * .12, 3, HERO) + rect(cx - r * .05, cy - r * .13, r * .1, r * .02, HERO))
        return o

    def header(points, w):
        """A big pipe with water running through it."""
        MOTION.append(f'<path class="ewb-water" d="{path(points)}" stroke-width="{f(w * .3)}"/>')
        return line(points, "#061420", w + 5, 'stroke-linejoin="round"') + line(points, "#2b5a74", w, 'stroke-linejoin="round"') + line([(x - w * .2, y - w * .24) for x, y in points], "#8fa9a6", w * .14, 'opacity=".7" stroke-linejoin="round"')
    b += header([(1300, g - 14), (1300, 786), (640, 786), (640, 812)], 20) + basin(330, 806, 270, 34) + basin(1660, 838, 250, 28) + header([(1606, g - 14), (1606, 800)], 20)
    b += header([(1454, g - 14), (1454, 846), (1262, 846), (1262, 876)], 26) + "".join(rect(x, 832, 8, 28, HERO) for x in (1376, 1418))
    b += basin(880, 912, 440, 40)
    spin(1454, 806, circ(1454, 806, 21, "none", 'stroke="#c96a3c" stroke-width="5.5"') + "".join(line([(1454 - 20 * cos(a), 806 - 20 * sin(a)), (1454 + 20 * cos(a), 806 + 20 * sin(a))], "#c96a3c", 3) for a in (0, 1.047, 2.094)), 16)
    # the walkway in front
    b += rect(0, 1052, W, 40, FRONT) + "".join(line([(x, 1054), (x, 984)], FRONT, 6) for x in range(1440, W + 40, 74)) + "".join(line([(1440, y), (W, y)], FRONT, 5) for y in (986, 1018))
    b += glow(1660, 960, 330, "#ffd27a", .6, 150) + rr(1586, 930, 74, 124, 4, FRONT) + rect(1598, 944, 32, 20, "#8fe3c0") + glow(1614, 954, 60, "#8fe3c0", .5) + "".join(circ(1603 + k * 14, 984, 4, c) for k, c in enumerate(("#ffbd4a", "#8fe3c0", "#ff5a3c"))) + worker(1546, 1054, 168, "work", 1, FRONT, lamp=True) + worker(1770, 1054, 164, "stand", -1, FRONT)
    return b


def factory():
    """An industrial plant on first shift, with a weld going in the open bay."""
    rng = random.Random(12)
    b = "".join(poly([(x - 20, G), (x + 20, G), (x + 13, t), (x - 13, t)], c) + rect(x - 17, t - 3, 34, 9, c) + line([(x - 16, G), (x - 11, t)], "#f3bf6a", 2, 'opacity=".5"') for x, t, c in ((1760, 196, HERO), (1836, 262, HERO), (1686, 330, STEEL)))
    beacon(1760, 188, 7), beacon(1836, 254, 5), beacon(1686, 322, 4)
    b += block(1110, 600, 520, G)
    for k in range(5):  # saw-tooth roof with lit north lights
        x = 1110 + k * 104
        b += poly([(x, 604), (x, 520), (x + 104, 604)], HERO) + poly([(x + 4, 598), (x + 4, 536), (x + 16, 546), (x + 16, 598)], "#ffd98d") + line([(x, 520), (x + 104, 604)], "#8fa9a6", 1.8, 'opacity=".5"')
        twinkle(rng, x + 4, 548, 12, 50)
    b += block(1630, 660, 300, G) + rect(1622, 650, 316, 11, HERO) + panes(rng, 1648, 684, 9, 2, 20, 28, 31, 58, .7, HERO, 3)
    b += panes(rng, 1126, 630, 6, 2, 22, 24, 34, 52, .7, HERO, 2)
    # the bay, with a robot at the weld and bus duct above
    b += rect(1350, 624, 250, 188, "#ffbd4a") + rect(1350, 624, 250, 188, grad((0, "#ffd98d"), (1, "#c98a4a"))) + glow(1475, 740, 260, "#ffd27a", .8, 130) + rect(1340, 614, 270, 12, HERO) + rect(1350, 646, 250, 7, HERO) + "".join(line([(k, 653), (k, 690)], HERO, 3) for k in (1392, 1476, 1560))
    robot = [(1420, 790), (1398, 716), (1456, 690), (1480, 738)]
    b += rect(1396, 786, 48, 26, HERO) + "".join(line([p, q], HERO, w, 'stroke-linecap="round"') for p, q, w in zip(robot, robot[1:], (17, 13, 8))) + "".join(circ(*p, r, HERO) for p, r in zip(robot, (12, 11, 9, 5))) + rect(1462, 762, 74, 7, HERO) + rect(1470, 768, 6, 44, HERO) + rect(1524, 768, 6, 44, HERO) + rr(1470, 744, 58, 19, 5, HERO)
    MOTION.append('<g class="ewb-arc"><circle cx="1482" cy="744" r="62" fill="#9fd4ff" opacity=".32"/><circle cx="1482" cy="744" r="26" fill="#dff1ff" opacity=".6"/><circle cx="1482" cy="744" r="8" fill="#fff"/>' + "".join(line([(1482 + 12 * cos(a), 744 + 12 * sin(a)), (1482 + r * cos(a), 744 + r * sin(a) + r * .14)], "#fff1c4", 2.2) for a, r in ((rng.uniform(-3.3, .2), rng.uniform(34, 84)) for _ in range(18))) + "</g>")
    b += rr(1556, 716, 36, 96, 3, HERO) + rect(1563, 726, 14, 9, "#8fe3c0") + worker(1540, G, 84, "work", 1)
    # silos, pipe bridge and substation
    for x in (1010, 1058):
        b += drum(x, 560, 44, G, 14)
    b += line([(1032, 640), (1110, 640)], HERO, 8) + line([(1080, 540), (1080, 556)], HERO, 4) + rect(1006, 542, 100, 6, HERO) + "".join(lamp_post(x, G, 100, s) for x, s in ((1130, 1), (1620, -1), (1906, -1)))
    pulse([(1116, 620), (1340, 620), (1350, 649), (1574, 649), (1574, 716)], 4)
    b += line([(1116, 620), (1345, 620)], HERO, 6)
    return country(22, supply(FARLINE[:2] + [(945, 738, 230)], [(1114, 612), (1114, 618), (1114, 624)]) + b, 960, W, sun=600, c=(75, 21))


WORK = {"nuclear": nuclear, "highrise": highrise, "hospital": hospital, "school": school, "care": care, "switchyard": switchyard,
        "mine": mine, "satellite": satellite, "winery": winery, "solar": solar, "water": water, "factory": factory}


def draw(name):
    """The still picture and the moving parts that lie over it."""
    DEFS.clear()
    MOTION.clear()
    body = WORK[name]()
    still = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{"".join(DEFS)}</defs>{body}</svg>'
    return still, "".join(sorted(MOTION, key=lambda m: "ewb-halo" in m))


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    moving = {}
    for scene in sys.argv[2:] or WORK:
        still, moving[scene] = draw(scene)
        (out / f"{scene}.svg").write_text(still, encoding="utf-8")
        (out / f"{scene}.motion.svg").write_text(moving[scene], encoding="utf-8")
    if len(moving) == len(WORK):
        rows = "".join(f"    '{k}' => '{v}',\n" for k, v in moving.items())
        assert "'" not in "".join(moving.values()) and "\\" not in "".join(moving.values())
        (out / "work-motion.php").write_text("<?php\n/** Moving parts of the workplace pictures. Made by wordpress/tools/build_work_scenes.py: do not edit by hand. */\nif ( ! defined( 'ABSPATH' ) ) {\n    exit;\n}\nreturn array(\n" + rows + ");\n", encoding="utf-8")
    print("Wrote", ", ".join(moving))
