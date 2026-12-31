"""Draw twelve workplaces in the same country, light and colours as the blog's transmission line, with its moving light.

Every picture uses the sky, lake, hills, spruce, towers and steel blues of line_lake() in build_scenes.py. A power line
crosses the lake country to each place (or leaves it), and light runs along the wires. Nothing is traced or taken from a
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


# ---------------------------------------------------------------- the shared country

def country(seed, back, x0, x1, sun=700, shore=838, fore="", mid_extra="", level=808, trees=(26, 62), c=(8, 21)):
    """The transmission line's lake at first light. `back` stands on the near shore between x0 and x1; `fore` on the front rock."""
    rng = random.Random(seed)
    sky = gradient("s", [(0, "#0c1f33", 1), (.3, "#14436a", 1), (.52, "#2f7396", 1), (.66, "#8fa9a6", 1), (.74, "#f3bf6a", 1), (.8, "#ffa92b", 1)]) + rect(0, 0, W, H, "url(#s)")
    sky += stars(rng, 260, 430) + glow(sun, 742, 760, "#ffd37a", .95, 330) + glow(sun, 735, 170, "#fff3cf", 1)
    sky += clouds("c1", "0.0016 0.011", c[0], "#ffb35c", 330, 730, .85) + clouds("c2", "0.0012 0.008", c[1], "#0f2f4a", 60, 520, .75)
    far, mid = ridge(rng, 715, 46, .8), ridge(rng, 752, 44, 1.2)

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
        y = at(front, 830) + 8
        return worker(790, y, 118, "work", 1, FRONT) + worker(878, y, 116, "stand", -1, FRONT) + poly([(818, y - 82), (866, y - 88), (868, y - 70), (820, y - 64)], "#c9d5d0")
    return country(11, line_ + b, 950, W, sun=480, fore=shore_crew)


def highrise():
    """A tower going up. Light climbs the risers and runs out along each floor."""
    rng = random.Random(2)
    x0, fw, st, n = 1230, 460, 56, 11
    b = ""
    for x, w, h in ((1040, 84, 150), (1120, 70, 236), (1716, 96, 262), (1806, 120, 176), (985, 60, 96)):
        b += block(x, G - h, w, G, grad((0, "#24506a"), (1, "#17384e"))) + panes(rng, x + 9, G - h + 14, int((w - 12) / 14), int((h - 30) / 19), 7, 9, 14, 19, .38, None, 1)
    for i in range(n):
        y = G - i * st
        if i < 8:
            b += rect(x0 + 8, y - st + 8, fw - 16, st - 8, "#2a5870", 'opacity=".5"') + "".join(glow(x0 + 50 + k * 72, y - st + 20, 46, "#ffd27a", .85) + circ(x0 + 50 + k * 72, y - st + 18, 2.6, "#fff6da") for k in range(6) if rng.random() < .72)
        b += "".join(rect(x0 + k * (fw - 10) / 6, y - st, 10, st, HERO) for k in range(7)) + rect(x0 - 12, y - st - 1, fw + 24, 9, HERO) + rect(x0 - 12, y - st - 2, fw + 24, 1.6, "#f3bf6a", 'opacity=".5"')
        if i < 8:
            for q in range(2):
                b += line([(x0 + 30 + q * 7, y), (x0 + 30 + q * 7, y - st)], "#8fa9a6", 1.8, 'opacity=".75"')
            b += line([(x0 + 30, y - st + 14), (x0 + fw - 24, y - st + 14), (x0 + fw - 24, y - 16)], "#8fa9a6", 1.8, 'opacity=".75"')
            if i % 2 == 1:
                pulse([(x0 + 30, G), (x0 + 30, y - st + 14), (x0 + fw - 24, y - st + 14), (x0 + fw - 24, y - 16)], 5)
    top = G - n * st
    b += "".join(line([(x0 + 4 + k * 21, top), (x0 + 4 + k * 21, top - rng.uniform(16, 34))], HERO, 2.4) for k in range(22))
    b += worker(x0 + 250, G - 5 * st, 44, "up", 1) + worker(x0 + 118, G - 3 * st, 44, "work", 1) + worker(x0 + 330, G - 7 * st, 44, "work", -1) + worker(x0 + 180, top - 1, 44, "stand", 1) + worker(x0 + 400, G - st, 44, "stand", -1)
    cx, jib = 1136, 122
    b += truss(cx, G, cx, jib, 12, 12, HERO, 25, 4.4) + line([(cx - 210, jib), (cx + 690, jib)], HERO, 5) + line([(cx - 40, jib - 24), (cx + 650, jib - 18), (cx + 690, jib)], HERO, 3) + "".join(line([(cx + k * 20, jib - (0 if k % 2 else 23)), (cx + k * 20 + 20, jib - (23 if k % 2 else 0))], HERO, 1.7) for k in range(-2, 33))
    b += line([(cx - 190, jib), (cx, jib - 66), (cx + 480, jib - 20)], HERO, 2.4) + line([(cx - 12, jib), (cx, jib - 66), (cx + 12, jib)], HERO, 5) + rect(cx - 208, jib, 64, 48, HERO) + rect(cx + 14, jib + 5, 32, 40, HERO) + rect(cx + 23, jib + 11, 17, 15, "#ffe3a8")
    hx = cx + 596
    b += line([(hx, jib), (hx, jib + 130)], HERO, 2) + line([(hx - 40, jib + 158), (hx, jib + 130), (hx + 40, jib + 158)], HERO, 2) + "".join(rect(hx - 60, jib + 158 + k * 6, 120, 3.6, HERO) for k in range(4))
    beacon(cx, jib - 70, 6), beacon(cx + 690, jib - 4, 5)
    return country(12, supply(POLES[:4], [(x0 + 30, G - 60), (x0 + 37, G - 66)], kind=wood_pole, taps=5) + b, 1010, W, sun=700, c=(18, 27))


def hospital():
    """The hospital stays lit before dawn, with the standby set on the shore side."""
    rng = random.Random(3)
    b = block(1090, 560, 250, G) + rect(1082, 551, 266, 10, HERO) + panes(rng, 1106, 580, 9, 3, 15, 19, 25, 42, .55, HERO, 2)
    b += block(1330, 268, 270, G) + rect(1320, 258, 290, 11, HERO) + panes(rng, 1346, 292, 4, 11, 16, 20, 24, 44, .62, HERO, 3) + panes(rng, 1500, 292, 4, 11, 16, 20, 24, 44, .62, HERO, 3)
    b += rect(1448, 270, 38, 540, HERO) + "".join(rect(1453, 282 + k * 44, 28, 34, "#8fc0cc", 'opacity=".6"') for k in range(11))
    b += block(1600, 470, 290, G) + rect(1592, 460, 306, 11, HERO) + panes(rng, 1618, 492, 11, 6, 15, 19, 24, 44, .5, HERO, 4)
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
    return country(13, supply(FARLINE[:2] + [(975, 755, 270)], [(1140, 706), (1150, 706), (1160, 706)]) + b, 1050, W, sun=640, c=(31, 21))


def school():
    """A brick school by the lake, before the bell."""
    rng = random.Random(4)
    b = block(1090, 640, 330, G) + block(1560, 640, 330, G) + rect(1080, 630, 350, 12, HERO) + rect(1550, 630, 350, 12, HERO)
    b += panes(rng, 1108, 660, 6, 2, 34, 50, 52, 74, .66, HERO, 2) + panes(rng, 1582, 660, 6, 2, 34, 50, 52, 74, .66, HERO, 0)
    b += "".join(rect(x + c * 52 + 16, 660 + r * 74, 2.4, 50, HERO) + rect(x + c * 52, 682 + r * 74, 34, 2.4, HERO) for x in (1108, 1582) for c in range(6) for r in (0, 1))
    b += block(1410, 560, 170, G) + poly([(1392, 566), (1495, 486), (1598, 566)], HERO) + line([(1392, 566), (1495, 486)], "#f3bf6a", 2.4, 'opacity=".6"')
    b += block(1457, 400, 76, 540) + poly([(1444, 404), (1495, 318), (1546, 404)], HERO) + line([(1444, 404), (1495, 318)], "#f3bf6a", 2.4, 'opacity=".6"') + line([(1495, 320), (1495, 276)], HERO, 4) + circ(1495, 450, 25, "#ffe3a8", f'stroke="{HERO}" stroke-width="5"') + glow(1495, 450, 90, "#ffd27a", .6) + line([(1495, 450), (1495, 434)], HERO, 4) + line([(1495, 450), (1507, 456)], HERO, 4)
    beacon(1495, 272, 4)
    b += rect(1452, 712, 86, 100, "#ffe3a8") + rect(1492, 712, 5, 100, HERO) + rect(1452, 748, 86, 5, HERO) + glow(1495, 770, 180, "#ffd27a", .75, 90) + rect(1440, 702, 110, 11, HERO) + "".join(rect(1432 + k * 46, 590, 32, 60, rng.choice(WARM), 'opacity=".85"') for k in range(3))
    b += line([(1322, 640), (1322, 372)], HERO, 5) + '<path d="M1324 376C1352 366 1376 388 1420 376V428C1376 440 1352 418 1324 428Z" fill="#7d4640"/><path d="M1348 372C1364 372 1380 379 1396 380V432C1380 431 1364 424 1348 424Z" fill="#c9c2b0"/>'
    leaf = [(0, -22), (4, -13), (10, -16), (8, -4), (17, -10), (19, -4), (26, -3), (22, 3), (12, 10), (13, 14), (2, 12), (2, 22)]
    b += put(poly(leaf + [(-x, y) for x, y in leaf[::-1]], "#7d4640"), 1372, 402, .74, 4)
    bus = rr(0, -96, 250, 80, 9, HERO) + poly([(246, -60), (290, -55), (296, -16), (246, -16)], HERO) + "".join(rr(12 + k * 33, -86, 26, 27, 3, "#ffd98d", f'opacity="{.65 + .08 * (k % 4)}"') for k in range(7)) + "".join(circ(x, -13, 17, FRONT) for x in (54, 244)) + circ(292, -34, 4, "#fff6da") + glow(300, -34, 60, "#ffe3a8", .8)
    b += put(bus, 800, G + 4, .9)
    beacon(807, G - 86, 4), beacon(1022, G - 86, 4)
    # scissor lift at a parking lot light
    px, hi = 1700, 520
    b += line([(px + 66, G), (px + 66, 372)], HERO, 8) + line([(px + 68, 375), (px - 4, 370)], HERO, 6) + rr(px - 46, 363, 52, 13, 4, HERO) + rect(px - 40, 376, 40, 4, "#fff6da") + glow(px - 20, 380, 150, "#ffe2a3", .85)
    b += rr(px - 82, G - 34, 122, 28, 4, HERO) + "".join(line([(px - 68, G - 34 - (G - 34 - hi) * k / 6), (px + 26, G - 34 - (G - 34 - hi) * (k + 1) / 6)], HERO, 5) + line([(px + 26, G - 34 - (G - 34 - hi) * k / 6), (px - 68, G - 34 - (G - 34 - hi) * (k + 1) / 6)], HERO, 5) for k in range(6))
    b += rect(px - 86, hi - 8, 130, 10, HERO) + "".join(line([(x, hi - 6), (x, hi - 66)], HERO, 3.4) for x in (px - 84, px - 21, px + 42)) + "".join(line([(px - 84, hi - y), (px + 42, hi - y)], HERO, 3.4) for y in (66, 38)) + worker(px - 34, hi - 8, 132, "up", 1)
    return country(14, supply(POLES[:4], [(1092, 646), (1096, 652)], kind=wood_pole, taps=5) + b, 800, W, sun=600, c=(44, 21))


def care():
    """A long-term care home with the porch light on, and two people out early on the shore."""
    rng = random.Random(5)
    b = block(1080, 600, 760, G) + poly([(1048, 606), (1130, 470), (1790, 470), (1872, 606)], HERO) + line([(1048, 606), (1130, 470)], "#f3bf6a", 2.6, 'opacity=".6"') + "".join(line([(1048 + k * 14, 606 - k * 23), (1872 - k * 14, 606 - k * 23)], FACE, 1.4, 'opacity=".55"') for k in range(1, 6))
    for x in (1190, 1460, 1730):
        b += block(x - 60, 500, 120, 606) + poly([(x - 84, 512), (x, 408), (x + 84, 512)], HERO) + line([(x - 84, 512), (x, 408)], "#f3bf6a", 2.6, 'opacity=".6"') + rect(x - 24, 518, 48, 56, "#ffe3a8") + rect(x - 2, 518, 4, 56, HERO) + rect(x - 24, 543, 48, 4, HERO) + glow(x, 546, 90, "#ffd27a", .55)
    b += rect(1610, 404, 30, 70, HERO) + rect(1604, 398, 42, 9, HERO)
    for x in (1100, 1166, 1690, 1764):
        b += rect(x, 648, 46, 66, rng.choice(WARM)) + rect(x + 21, 648, 4, 66, HERO) + rect(x, 678, 46, 4, HERO) + glow(x + 23, 680, 80, "#ffd27a", .4)
    twinkle(rng, 1764, 648, 21, 30, "#0b2033"), twinkle(rng, 1100, 648, 21, 30, "#0b2033")
    b += rect(1240, 660, 436, 152, STEEL) + glow(1460, 740, 320, "#ffd27a", .9, 130) + "".join(rect(x, 700, 58, 76, "#ffe3a8") + rect(x + 27, 700, 4, 76, HERO) for x in (1266, 1342, 1590)) + rect(1424, 690, 78, 122, HERO) + rect(1430, 698, 31, 60, "#ffe3a8") + rect(1466, 698, 31, 60, "#ffe3a8")
    b += poly([(1214, 666), (1252, 622), (1664, 622), (1702, 666)], HERO) + rect(1210, 662, 496, 10, HERO) + "".join(rect(x - 5, 670, 11, 142, HERO) for x in (1232, 1390, 1534, 1684)) + "".join(line([(a, y), (z, y)], HERO, 4) for a, z in ((1232, 1390), (1534, 1684)) for y in (764, 798)) + "".join(line([(x, 764), (x, 798)], HERO, 2.2) for a, z in ((1232, 1390), (1534, 1684)) for x in range(a + 12, z, 12))
    b += line([(1560, 670), (1560, 684)], HERO, 4) + rr(1549, 682, 22, 27, 3, "#fff6da", f'stroke="{HERO}" stroke-width="4"') + glow(1560, 696, 150, "#ffe2a3", .95) + line([(1518, G), (1534, 742), (1550, G)], HERO, 4) + "".join(line([(1524 + k * 3, 794 - k * 17), (1544 - k * 3, 794 - k * 17)], HERO, 3) for k in range(3)) + worker(1532, 778, 88, "up", 1)
    bulb(rng, 1560, 696, 9)
    for x, h in ((1890, 300),):  # broadleaf trees
        b += line([(x, G + 4), (x, G - h * .5)], HERO, h * .05) + "".join(circ(x + cos(a) * r * h * .3, G - h * .66 + sin(a) * r * h * .3, h * rng.uniform(.06, .11), rng.choice((HERO, BODY, STEEL))) for a, r in ((rng.uniform(0, 6.28), rng.random() ** .5) for _ in range(90)))
    for x in range(1070, 1860, 66):
        if not 1400 < x < 1530:
            b += glow(x, G - 10, 40, "#ffe2a3", .85)
            bulb(rng, x, G - 10, 3)

    def shore_walk(front):
        x = 1010
        y = at(front, x + 60) + 6
        o = worker(x, y, 124, "work", 1, FRONT, hat=False) + worker(x + 50, y - 8, 118, "sit", 1, FRONT, hat=False)
        o += circ(x + 48, y - 21, 22, "none", f'stroke="{FRONT}" stroke-width="4.5"') + "".join(line([(x + 48, y - 21), (x + 48 + 21 * cos(a), y - 21 + 21 * sin(a))], FRONT, 1.4) for a in [k * pi / 4 for k in range(8)]) + circ(x + 82, y - 8, 7, "none", f'stroke="{FRONT}" stroke-width="4"')
        return o + line([(x + 28, y - 78), (x + 34, y - 36), (x + 72, y - 32), (x + 82, y - 9)], FRONT, 4.5)
    return country(15, supply(POLES[:4], [(1086, 616), (1090, 622)], kind=wood_pole, taps=5) + b, 1040, W, sun=560, fore=shore_walk, c=(52, 21))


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
    """The headframe at first light. The sheave wheels turn."""
    rng = random.Random(7)
    hx, top = 1430, 216
    b = truss(hx, G, hx, top, 96, 48, HERO, 9, 13) + truss(hx + 330, G, hx + 62, top + 20, 11, 9, HERO, 16, 5) + "".join(line([(hx + 60, y), (hx + 330 - (G - y) * .46, y)], HERO, 6) for y in (420, 580, 700))
    b += rect(hx - 78, top - 14, 160, 16, HERO) + poly([(hx - 104, top - 112), (hx, top - 152), (hx + 108, top - 112)], HERO) + "".join(line([(hx + s, top - 112), (hx + s, top - 10)], HERO, 7) for s in (-88, 92)) + rect(hx - 92, top - 60, 188, 4, HERO) + line([(hx - 104, top - 112), (hx, top - 152)], "#f3bf6a", 2.4, 'opacity=".6"')
    for s in (-32, 36):
        wheel = circ(hx + s, top - 54, 36, "none", f'stroke="{HERO}" stroke-width="8"') + circ(hx + s, top - 54, 8, HERO) + "".join(line([(hx + s - 34 * cos(a), top - 54 - 34 * sin(a)), (hx + s + 34 * cos(a), top - 54 + 34 * sin(a))], HERO, 3.4) for a in (0, pi / 3, 2 * pi / 3))
        spin(hx + s, top - 54, wheel, 6)
    b += line([(hx + 60, top - 82), (1792, 652)], HERO, 2.4) + line([(hx - 8, top - 88), (1792, 644)], HERO, 2.4) + line([(hx - 60, top - 40), (hx - 60, G)], HERO, 2) + line([(hx + 8, top - 40), (hx + 8, G)], HERO, 2)
    b += block(1742, 640, 200, G) + poly([(1722, 646), (1832, 590), (1942, 646)], HERO) + line([(1722, 646), (1832, 590)], "#f3bf6a", 2.4, 'opacity=".6"') + panes(rng, 1760, 676, 6, 2, 20, 30, 32, 58, .75, HERO, 2) + glow(1840, 710, 150, "#ffd27a", .4)
    b += block(hx - 64, 640, 132, G, HERO, False) + panes(rng, hx - 50, 664, 4, 2, 18, 22, 28, 50, .7, FACE, 1) + rect(hx - 22, 752, 46, 60, "#ffe3a8") + glow(hx, 780, 130, "#ffd27a", .8)
    b += line([(hx - 60, 470), (1130, 700)], HERO, 20) + line([(hx - 60, 459), (1130, 689)], "#f3bf6a", 2, 'opacity=".55"') + "".join(truss(x, G, x, 470 + (hx - 60 - x) * .911 + 8, 13, 9, HERO, 6, 4) for x in (1290, 1190)) + poly([(996, G + 4), (1126, 716), (1262, G + 4)], BODY) + line([(996, G + 4), (1126, 716)], "#f3bf6a", 2, 'opacity=".45"')
    pulse([(1130, 690), (hx - 60, 459)][::-1], 6)
    beacon(hx, top - 158, 7), beacon(hx - 100, top - 14, 4), beacon(hx + 100, top - 14, 4)
    b += "".join(lamp_post(x, G, 110, s) for x, s in ((1290, -1), (1560, 1), (1700, 1))) + worker(1610, G, 72, "work", 1, HERO, lamp=True) + rr(1628, G - 74, 50, 74, 3, HERO) + rect(1636, G - 64, 20, 12, "#8fe3c0")
    return country(17, supply(FARLINE[:2] + [(975, 742, 240)], [(hx - 62, 648), (hx - 58, 652), (hx - 54, 656)]) + b, 990, W, sun=560, c=(23, 21))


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
    """Vines down to the water, and the patio lights strung for harvest."""
    rng = random.Random(9)
    b = block(1230, 560, 330, G) + poly([(1198, 566), (1395, 424), (1592, 566)], HERO) + line([(1198, 566), (1395, 424)], "#f3bf6a", 2.6, 'opacity=".65"') + circ(1395, 520, 22, "#ffe3a8", f'stroke="{HERO}" stroke-width="5"')
    b += "".join(rect(1236 + (r % 2) * 17 + k * 36, 574 + r * 15, 30, 10, EDGE, f'opacity="{rng.uniform(.08, .34):.2f}"') for r in range(16) for k in range(9) if 1236 + (r % 2) * 17 + k * 36 < 1528)
    b += f'<path d="M1330 {G}V676A65 65 0 0 1 1460 676V{G}Z" fill="#ffd98d"/>' + glow(1395, 730, 220, "#ffd27a", .85, 170) + "".join(circ(1362 + k * 33, y, 15, STEEL, f'stroke="{HERO}" stroke-width="4"') for y in (794, 766, 738) for k in range(3))
    for x in (1262, 1490):
        b += f'<path d="M{x} 700V646A19 20 0 0 1 {x + 38} 646V700Z" fill="#ffe3a8"/>' + glow(x + 19, 670, 80, "#ffd27a", .5)
    for x in (1610, 1694, 1778, 1862):
        b += drum(x, 540, 70, 790, 20) + "".join(rect(x, y, 70, 3, HERO, 'opacity=".6"') for y in (580, 660, 740)) + "".join(line([(x + k, 788), (x + k, G)], HERO, 5) for k in (10, 60)) + rr(x + 22, 700, 26, 34, 12, HERO)
    b += line([(1600, 520), (W, 520)], HERO, 4.5) + line([(1600, 502), (W, 502)], HERO, 3) + "".join(line([(x, 502), (x, 540)], HERO, 3) for x in range(1604, W, 42))
    poles = ((1090, 560), (1600, 560), (1916, 560))
    b += "".join(line([(x, G + 4), (x, y)], HERO, 9) for x, y in poles)
    for a, z, drop in (((1090, 566), (1600, 566), 96), ((1600, 566), (1916, 566), 64)):
        w = sag(a, z, drop)
        b += line(w, HERO, 3)
        pulse(w[::4], 5)
        for p in w[2:-1:2]:
            b += line([p, (p[0], p[1] + 9)], HERO, 2.4) + glow(p[0], p[1] + 15, 42, "#ffd98d", .95) + circ(p[0], p[1] + 15, 5, "#ffe3a8")
            bulb(rng, p[0], p[1] + 15, 6)
    b += "".join(line([(x, G + 2), (x + 34, 610)], HERO, 4) for x in (1026, 1052)) + "".join(line([(1026 + k * 3, G - k * 18), (1052 + k * 3, G - k * 18)], HERO, 3) for k in range(1, 11)) + worker(1050, 720, 132, "climb", 1)
    b += "".join(rr(x, y - 38, 62, 38, 14, HERO) for x, y in ((1640, G), (1706, G), (1673, G - 36)))
    # the vineyard: trellised rows on the bank in front, following the slope down to the lake
    rows = ""
    for k, (y0, h) in enumerate(((748, 26), (774, 36), (806, 50))):
        base = [(x, y0 + 7 * sin(x / 210 + k) + (x / 1000) * 6) for x in range(-10, 1001, 10)]
        c = ("#234a5c", "#1a3d50", "#0f2a3c")[k]
        rows += land(base, c, 860) + "".join(line([(x, y), (x, y - h)], c, 3) for x, y in base[::3])
        for x, y in base:
            rows += "".join(circ(x + rng.uniform(-6, 6), y - h * rng.uniform(.5, 1), h * rng.uniform(.17, .3), c) for _ in range(4))
        rows += line([(x, y - h * 1.02) for x, y in base], "#f3bf6a", 1.4, 'opacity=".28"')

    def keeper(front):
        y = at(front, 1130) + 6
        return worker(1120, y, 118, "stand", 1, FRONT, hat=False) + "".join(rr(x, y - 40, 66, 42, 15, FRONT) for x in (1180, 1250))
    return country(19, supply(POLES[:4], [(1094, 566), (1094, 572)], kind=wood_pole, taps=5) + b + rows, 0, W, sun=640, c=(58, 21), fore=keeper)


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
    """A water plant drawing from the lake: tower, digesters, pump house and the intake pier."""
    rng = random.Random(11)
    b = ""
    x, t = 1660, 250
    b += "".join(line([(x + k, G), (x + k * .62, t + 150)], HERO, 9) for k in (-112, -40, 40, 112)) + "".join(line([(x - 112 + 42 * u, G - (G - t - 150) * u), (x + 112 - 42 * v, G - (G - t - 150) * v)], HERO, 3) for u, v in ((0, .33), (.33, 0), (.33, .66), (.66, .33), (.66, 1), (1, .66))) + "".join(line([(x - 112 + 42 * u, G - (G - t - 150) * u), (x + 112 - 42 * u, G - (G - t - 150) * u)], HERO, 4) for u in (.33, .66))
    b += rect(x - 9, t + 150, 18, G - t - 150, HERO) + f'<path d="M{x - 140} {t + 70}C{x - 140} {t - 34} {x + 140} {t - 34} {x + 140} {t + 70}C{x + 140} {t + 150} {x + 70} {t + 168} {x} {t + 170}C{x - 70} {t + 168} {x - 140} {t + 150} {x - 140} {t + 70}Z" fill="{grad((0, "#8a9c92"), (.13, "#2f5a70"), (.5, "#17384e"), (1, "#0b2033"), x=1, y=0)}"/>' + rect(x - 148, t + 78, 296, 7, HERO) + "".join(line([(x - 146 + k * 24.4, t + 78), (x - 146 + k * 24.4, t + 56)], HERO, 2.4) for k in range(13)) + line([(x - 146, t + 56), (x + 146, t + 56)], HERO, 3) + line([(x, t - 6), (x, t - 40)], HERO, 4) + worker(x - 108, t + 78, 62, "stand", 1)
    beacon(x, t - 44, 7), beacon(x - 146, t + 52, 4), beacon(x + 146, t + 52, 4)
    for dx in (1060, 1228):
        b += drum(dx, 640, 148, G, 52) + rect(dx - 5, 636, 158, 8, HERO) + line([(dx + 74, 592), (dx + 74, 566)], HERO, 6)
    b += line([(1134, 568), (1440, 568), (1440, 650)], HERO, 7) + block(1392, 650, 190, G) + rect(1382, 640, 210, 11, HERO) + panes(rng, 1406, 672, 5, 2, 23, 34, 34, 62, .85, HERO, 2) + glow(1487, 720, 150, "#ffd27a", .4) + block(1770, 690, 160, G) + rect(1760, 680, 180, 11, HERO) + panes(rng, 1784, 710, 5, 2, 17, 24, 28, 44, .7, HERO, 1)
    b += "".join(lamp_post(k, G, 100, s) for k, s in ((1040, 1), (1390, -1), (1600, 1))) + worker(1610, G, 70, "work", 1, HERO, lamp=True)

    def pier(front):
        """The intake house on its pier, standing in the lake."""
        y = 944
        o = "".join(line([(k, y), (k, y + 66)], FRONT, 7) for k in range(1060, 1420, 44)) + rect(1030, y - 8, 420, 11, FRONT) + "".join(line([(k, y - 8), (k, y - 44)], FRONT, 2.6) for k in range(1250, 1450, 22)) + line([(1250, y - 44), (1448, y - 44)], FRONT, 3)
        o += rect(1070, y - 104, 150, 98, FRONT) + poly([(1056, y - 100), (1145, y - 142), (1234, y - 100)], FRONT) + rect(1088, y - 82, 34, 34, "#ffe3a8") + rect(1168, y - 82, 34, 74, "#ffd98d") + glow(1150, y - 50, 170, "#ffd27a", .7, 90) + worker(1300, y - 8, 84, "work", 1, FRONT, lamp=True) + rr(1326, y - 68, 20, 60, 3, FRONT) + line([(1448, y - 4), (1560, 838)], FRONT, 6)
        pulse([(1560, 838), (1448, y - 4), (1346, y - 4), (1336, y - 60)], 4)
        for k in range(4):
            MOTION.append(f'<ellipse class="ewb-ripple" style="--k:{k};transform-origin:1140px 1006px" cx="1140" cy="1006" rx="210" ry="20"/>')
        return o
    return country(21, supply(FARLINE[:2] + [(965, 738, 230)], [(1396, 646), (1404, 646), (1412, 646)]) + b, 1000, W, sun=560, c=(41, 21), fore=pier)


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
