"""Draw the blog's original background scenes as SVG. Nothing is traced or taken from a photo.

Usage: python3 build_scenes.py OUTPUT_DIR
Then render each SVG at 1920x1080 in a browser and save it in the theme's scenes/ folder as NAME.webp
(1920 wide) and NAME-960.webp. line-wires.txt holds the conductor routes used in inc/magazine.php.
"""
from itertools import count
from math import cosh, exp, hypot, pi, sin
from pathlib import Path
import random
import sys

W, H = 1920, 1080
SERIAL = count()


def f(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def path(points, close=False):
    return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in points) + ("Z" if close else "")


def line(points, colour, width, extra=""):
    return f'<path d="{path(points)}" fill="none" stroke="{colour}" stroke-width="{f(width)}" {extra}/>'


def poly(points, fill, extra=""):
    return f'<path d="{path(points, True)}" fill="{fill}" {extra}/>'


def rect(x, y, w, h, fill, extra=""):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="{fill}" {extra}/>'


def gradient(name, stops, x2=0, y2=1):
    s = "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops)
    return f'<linearGradient id="{name}" x1="0" y1="0" x2="{x2}" y2="{y2}">{s}</linearGradient>'


def glow(cx, cy, r, colour, alpha=1.0, ry=None):
    n = f"g{next(SERIAL)}"
    return (f'<radialGradient id="{n}"><stop offset="0" stop-color="{colour}" stop-opacity="{alpha}"/>'
            f'<stop offset=".35" stop-color="{colour}" stop-opacity="{alpha * .35:.3f}"/>'
            f'<stop offset="1" stop-color="{colour}" stop-opacity="0"/></radialGradient>'
            f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(r)}" ry="{f(ry or r)}" fill="url(#{n})"/>')


def clouds(name, freq, seed, colour, top, bottom, alpha, gain=3.2, cut=-1.45, octaves=5):
    """A band of cloud from fractal noise, faded at its top and bottom edges."""
    r, g, b = (int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return (f'<filter id="{name}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">'
            f'<feTurbulence type="fractalNoise" baseFrequency="{freq}" numOctaves="{octaves}" seed="{seed}"/>'
            f'<feColorMatrix values="0 0 0 0 {r:.3f} 0 0 0 0 {g:.3f} 0 0 0 0 {b:.3f} {gain} 0 0 0 {cut}"/></filter>'
            + gradient(name + "f", [(0, "#fff", 0), (.45, "#fff", 1), (1, "#fff", 0)])
            + f'<mask id="{name}m"><rect x="0" y="{top}" width="{W}" height="{bottom - top}" fill="url(#{name}f)"/></mask>'
            f'<g mask="url(#{name}m)" opacity="{alpha}"><rect x="0" y="{top}" width="{W}" height="{bottom - top}" filter="url(#{name})"/></g>')


def stars(rng, count, bottom, alpha=.9):
    out = []
    for _ in range(count):
        y = bottom * rng.random() ** 1.5
        r = .5 + 1.3 * rng.random() ** 4
        out.append(f'<circle cx="{f(rng.random() * W)}" cy="{f(y)}" r="{f(r)}" fill="#fff" opacity="{alpha * (1 - y / bottom) * (.35 + .65 * rng.random()):.2f}"/>')
    return "".join(out)


def ridge(rng, base, height, rough, step=8, x0=0, x1=W):
    waves = [(rng.uniform(.4, 1.1) * height / k ** 1.05, k * rng.uniform(.8, 1.2), rng.uniform(0, 2 * pi)) for k in range(1, 9)]
    pts, x = [], x0
    while x <= x1:
        y = sum(a * sin(2 * pi * k * x / W + p) for a, k, p in waves) * .45
        pts.append((x, base - y + rng.uniform(-rough, rough)))
        x += step
    return pts


def at(pts, x):
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        if xa <= x <= xb:
            return ya + (yb - ya) * (x - xa) / (xb - xa)
    return pts[-1][1]


def land(pts, fill, bottom=H):
    return poly(pts + [(pts[-1][0], bottom), (pts[0][0], bottom)], fill)


def spruce(rng, x, y, h, fill):
    tiers, w = max(5, int(h / 9)), h * rng.uniform(.15, .21)
    left, right = [], []
    for i in range(tiers):
        t = (i + 1) / tiers
        half = w * t ** .85 * rng.uniform(.72, 1.12)
        yy = y - h + h * .97 * t
        left += [(x - half, yy + h * .02), (x - half * .42, yy - h * .008)]
        right += [(x + half * rng.uniform(.85, 1.1), yy + h * .02), (x + half * .42, yy - h * .008)]
    return poly([(x, y - h)] + right + [(x + w * .1, y + 4), (x - w * .1, y + 4)] + left[::-1], fill)


def forest(rng, ground, low, high, fill, gap, x0=-20, x1=W + 20):
    out, x = [], x0
    while x < x1:
        h = rng.uniform(low, high) * (1.35 if rng.random() < .1 else 1)
        out.append(spruce(rng, x, at(ground, min(max(x, ground[0][0]), ground[-1][0])) + 3, h, fill))
        x += gap * rng.uniform(.45, 1.35)
    return "".join(out)


def sag(a, b, drop):
    c, pts = 1.6, []
    for i in range(33):
        t = i / 32
        k = (cosh(c) - cosh(c * (2 * t - 1))) / (cosh(c) - 1)
        pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + drop * k))
    return pts


def lattice(x, y, h, colour, depth=1.0):
    """Double-circuit steel tower. Returns the drawing and six conductor points, left then right."""
    w, out, lw = h * .115, [], max(.8, h * .0062)

    def half(t):  # t = 0 at the ground, 1 at the peak
        return w * (1 - t / .56 * .7) if t < .56 else w * .3 * (1 - (t - .56) / .44 * .55)
    levels = [0, .15, .28, .39, .48, .56, .63, .7, .77, .84, .91, 1]
    for a, b in zip(levels, levels[1:]):
        ya, yb, ha, hb = y - h * a, y - h * b, half(a), half(b)
        for s in (-1, 1):
            out.append(line([(x + s * ha, ya), (x + s * hb, yb)], colour, lw * 1.5))
            out.append(line([(x + s * ha, ya), (x - s * hb, yb)], colour, lw * .75))
        out.append(line([(x - hb, yb), (x + hb, yb)], colour, lw * .8))
    ends = []
    for t, reach in ((.63, .17), (.77, .205), (.91, .155)):
        yy = y - h * t
        for s in (-1, 1):
            tip = x + s * h * reach * depth
            inner = x + s * half(t)
            out.append(line([(inner, yy), (tip, yy - h * .004), (inner, yy - h * .05)], colour, lw))
            for k in (.35, .7):
                xx = inner + (tip - inner) * k
                out.append(line([(xx, yy), (xx - (tip - inner) * .15, yy - h * .05 * (1 - k + .1))], colour, lw * .6))
            out.append(line([(tip, yy), (tip, yy + h * .036)], colour, lw * 1.7, 'stroke-dasharray="2.2 1"'))
            ends.append((tip, yy + h * .036))
    ends.append((x, y - h))
    return "".join(out), ends


def wood_pole(x, y, h, colour):
    lw = max(1.2, h * .017)
    out = [line([(x, y + 6), (x, y - h)], colour, lw)]
    ends = []
    for t, reach in ((.93, .15), (.83, .12)):
        yy = y - h * t
        out.append(line([(x - h * reach, yy), (x + h * reach, yy)], colour, lw * .7))
        out.append(line([(x - h * reach * .6, yy), (x, yy + h * .05), (x + h * reach * .6, yy)], colour, lw * .3))
        for k in (-.92, .92) if t < .9 else (-.92, .45, .92):
            out.append(line([(x + h * reach * k, yy), (x + h * reach * k, yy - h * .028)], colour, lw * .6))
            ends.append((x + h * reach * k, yy - h * .028))
    return "".join(out), ends


def reflect(shore, content, name, alpha=.62, wave=16, squash=1.0):
    """Mirror a drawing in still water below the line y=shore."""
    return (f'<filter id="{name}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.09" numOctaves="3" seed="4"/>'
            f'<feDisplacementMap in="SourceGraphic" scale="{wave}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="1.6 1"/></filter>'
            f'<clipPath id="{name}c"><rect x="0" y="{shore}" width="{W}" height="{H - shore}"/></clipPath>'
            f'<g clip-path="url(#{name}c)"><g filter="url(#{name})" opacity="{alpha}"><g transform="translate(0 {f(shore * (1 + squash))}) scale(1 {-squash})">{content}</g></g></g>')


def wrap(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{body}</svg>'


def full(name):
    return rect(0, 0, W, H, f"url(#{name})")


# ---------------------------------------------------------------- scenes

HERO_TOWERS = [(1640, 812, 640), (1210, 752, 330), (985, 728, 196), (855, 716, 124), (775, 709, 82)]


def hero_wires():
    """Conductor routes, also used by the theme to move light along the line."""
    sets = [lattice(x, y, h, "#000", .9)[1] for x, y, h in HERO_TOWERS]
    first = [(px + 760, py - 150) for px, py in sets[0]]
    routes = []
    for i in range(7):
        pts = []
        for a, b, drop in zip([first] + sets, sets, (150, 78, 34, 17, 9)):
            seg = sag(a[i], b[i], drop)
            pts += seg if not pts else seg[1:]
        routes.append(pts)
    return routes


def line_lake():
    rng = random.Random(11)
    shore = 838
    sky = gradient("s", [(0, "#0c1f33", 1), (.3, "#14436a", 1), (.52, "#2f7396", 1), (.66, "#8fa9a6", 1), (.74, "#f3bf6a", 1), (.8, "#ffa92b", 1)]) + full("s")
    sky += stars(rng, 260, 430) + glow(700, 742, 760, "#ffd37a", .95, 330) + glow(700, 735, 170, "#fff3cf", 1)
    sky += clouds("c1", "0.0016 0.011", 8, "#ffb35c", 330, 730, .85) + clouds("c2", "0.0012 0.008", 21, "#0f2f4a", 60, 520, .75)
    far = ridge(rng, 715, 46, .8)
    mid = ridge(rng, 752, 44, 1.2)
    near = [(x, min(y, shore - 6)) for x, y in ridge(rng, 800, 40, 1.5)]
    scene = sky + land(far, "#5d7c86") + forest(rng, far, 5, 12, "#5d7c86", 7) + land(mid, "#2f5468") + forest(rng, mid, 12, 26, "#2f5468", 9)
    towers = ""
    for x, y, h in HERO_TOWERS[::-1]:
        shade = {82: "#476b7a", 124: "#365c6e", 196: "#26495d", 330: "#17344a", 640: "#0b2033"}[h]
        towers += lattice(x, y, h, shade, .9)[0]
    wires = ""
    for i, r in enumerate(hero_wires()):
        for k in range(5):
            wires += line(r[k * 32:k * 32 + 33], "#0b2033" if k < 2 else "#26495d", (2.3, 1.7, 1.1, .8, .6)[k] * (.6 if i == 6 else 1))
    scene += towers + wires + land(near, "#12303f") + forest(rng, near, 26, 62, "#12303f", 13)
    water = rect(0, shore, W, H - shore, "#0d2a40") + reflect(shore, scene, "w", .8, 26)
    water += gradient("wd", [(0, "#0c2236", 0), (1, "#0a1c2e", .82)]) + rect(0, shore, W, H - shore, "url(#wd)")
    front = [(x, y) for x, y in ridge(rng, 1048, 52, 2)]
    rock = land(front, "#081827") + forest(rng, front, 60, 120, "#081827", 30, -20, 420) + forest(rng, front, 40, 90, "#081827", 34, 1330)
    return wrap(scene + water + rock)


def bushing(x, y, h, colour):
    n = int(h / 6)
    return line([(x, y), (x, y - h)], colour, 5) + "".join(line([(x - 7 + i * 2 / n, y - h * i / n * .85), (x + 7 - i * 2 / n, y - h * i / n * .85)], colour, 3) for i in range(1, n + 1))


def transformer(x, y, s, body, edge):
    out = rect(x - 130 * s, y - 150 * s, 260 * s, 150 * s, body)
    out += rect(x - 142 * s, y - 160 * s, 284 * s, 12 * s, edge) + rect(x - 150 * s, y - 10 * s, 300 * s, 14 * s, edge)
    for i in range(9):
        out += rect(x + (142 + i * 9) * s, y - 138 * s, 5 * s, 112 * s, edge)
        out += rect(x - (147 + i * 9) * s, y - 138 * s, 5 * s, 112 * s, edge)
    for i in range(1, 6):
        out += rect(x + (-130 + i * 43) * s, y - 148 * s, 3 * s, 138 * s, edge)
    out += f'<rect x="{f(x - 60 * s)}" y="{f(y - 236 * s)}" width="{f(170 * s)}" height="{f(38 * s)}" rx="{f(19 * s)}" fill="{edge}"/>'
    out += line([(x + 80 * s, y - 200 * s), (x + 80 * s, y - 155 * s)], edge, 6 * s) + line([(x - 30 * s, y - 200 * s), (x - 30 * s, y - 155 * s)], edge, 6 * s)
    tops = []
    for k in (-100, -10, 60):
        out += bushing(x + k * s, y - 158 * s, 118 * s, body if k else edge)
        tops.append((x + k * s, y - 276 * s))
    return out, tops


def gantry(x, y, w, h, colour, bays=2):
    out, hang = [], []
    for i in range(bays + 1):
        px = x + w * i / bays
        for s in (-9, 9):
            out.append(line([(px + s * 1.7, y), (px + s * .6, y - h)], colour, 3))
        n = int(h / 26)
        for k in range(n):
            s = 1 if k % 2 else -1
            out.append(line([(px - s * 12, y - h * k / n), (px + s * 12, y - h * (k + 1) / n)], colour, 1.6))
        out.append(line([(px, y - h), (px, y - h - 70)], colour, 3))
    out.append(line([(x, y - h), (x + w, y - h)], colour, 3) + line([(x, y - h + 22), (x + w, y - h + 22)], colour, 3))
    n = int(w / 22)
    for k in range(n):
        out.append(line([(x + w * k / n, y - h + (22 if k % 2 else 0)), (x + w * (k + 1) / n, y - h + (0 if k % 2 else 22))], colour, 1.5))
    for i in range(bays):
        for k in (.22, .5, .78):
            px = x + w * (i + k) / bays
            out.append(line([(px, y - h + 22), (px, y - h + 74)], colour, 7, 'stroke-dasharray="4 2.5"'))
            hang.append((px, y - h + 76))
    return "".join(out), hang


def substation():
    rng = random.Random(5)
    ground = 880
    b = gradient("s", [(0, "#10243b", 1), (.34, "#274d74", 1), (.58, "#7b7f9a", 1), (.72, "#e79a72", 1), (.82, "#ffc46b", 1)]) + full("s")
    b += stars(rng, 120, 330, .7) + glow(1330, 850, 900, "#ffcf7d", .9, 360)
    b += clouds("c1", "0.002 0.012", 3, "#ff9d6b", 260, 780, .9) + clouds("c2", "0.0014 0.01", 9, "#152c48", 0, 470, .85)
    far = ridge(rng, 850, 30, 1)
    b += land(far, "#6b6b80") + forest(rng, far, 8, 20, "#6b6b80", 8)
    for x, y, h, c in ((1800, 868, 300, "#4b566f"), (1560, 862, 210, "#5a627a")):
        b += lattice(x, y, h, c, .9)[0]
    g2, h2 = gantry(760, ground, 1060, 330, "#35455f", 4)
    b += g2
    for a, c in zip(h2, h2[1:]):
        b += line(sag(a, c, 9), "#35455f", 1.6)
    g1, h1 = gantry(-60, ground + 26, 1180, 520, "#12263b", 3)
    b += g1
    t1, p1 = transformer(560, ground + 34, 1.35, "#1b344d", "#10243a")
    t2, p2 = transformer(1370, ground + 20, .82, "#2b435d", "#1f364f")
    for p, h in zip(p1, h1[3:6]):
        b += line(sag(h, p, -14), "#12263b", 2.4)
    for p, h in zip(p2, h2[6:9]):
        b += line(sag(h, p, -8), "#24394f", 1.8)
    for i in range(3):
        b += line(sag((-80, 260 + i * 44), h1[i], 40), "#12263b", 2)
    b += t2 + t1
    for x, y, h in ((960, ground + 30, 300), (1690, ground + 20, 230), (150, ground + 40, 360)):
        b += line([(x, y), (x, y - h), (x + h * .1, y - h - 6)], "#0e2034", 5) + glow(x + h * .12, y - h, h * .62, "#ffe2a3", .85) + glow(x + h * .12, y - h, 26, "#fffbe9", 1)
    b += gradient("gr", [(0, "#20303f", 1), (1, "#0a1826", 1)]) + rect(0, ground + 20, W, H, "url(#gr)")
    b += glow(1010, 960, 420, "#ffd38a", .4, 60) + glow(1720, 940, 300, "#ffd38a", .35, 40) + glow(200, 975, 420, "#ffd38a", .35, 60)
    fence = "".join(line([(x, 1010), (x, 900)], "#07131f", 4) for x in range(20, W, 118))
    mesh = "".join(line([(x, 1010), (x + 96, 914)], "#07131f", .8) + line([(x + 96, 1010), (x, 914)], "#07131f", .8) for x in range(-90, W, 16))
    b += f'<g opacity=".75">{mesh}{fence}</g>' + line([(0, 914), (W, 914)], "#07131f", 3)
    return wrap(b + rect(0, 1006, W, 80, "#07131f"))


def bolt(rng, a, b, rough, depth=7):
    pts = [a, b]
    for _ in range(depth):
        new = [pts[0]]
        for p, q in zip(pts, pts[1:]):
            d = hypot(q[0] - p[0], q[1] - p[1])
            new += [((p[0] + q[0]) / 2 + rng.uniform(-1, 1) * rough * d, (p[1] + q[1]) / 2 + rng.uniform(-.3, .3) * rough * d), q]
        pts = new
    return pts


def storm():
    rng = random.Random(23)
    hz = 760
    b = gradient("s", [(0, "#101a2b", 1), (.4, "#24395a", 1), (.6, "#4c6b88", 1), (.7, "#c9b48a", 1)]) + full("s")
    b += glow(1300, 740, 900, "#ffd892", .75, 190)
    b += clouds("c1", "0.0022 0.006", 14, "#0d1728", -200, 760, 1, 4.2, -1.5, 7) + clouds("c2", "0.003 0.009", 31, "#5d7b9d", 60, 660, .6, 3.4, -1.7, 6)
    b += glow(560, 300, 620, "#a9d4ff", .75, 420)
    main = bolt(rng, (540, 190), (640, hz - 4), .2)
    strokes = [(main, 5)]
    for i in (34, 58, 80, 96):
        p = main[i]
        strokes.append((bolt(rng, p, (p[0] + rng.choice((-1, 1)) * rng.uniform(110, 260), p[1] + rng.uniform(110, 230)), .24, 6), 2))
    b += '<filter id="bl"><feGaussianBlur stdDeviation="9"/></filter><g filter="url(#bl)" opacity=".9">' + "".join(line(p, "#8cc4ff", w * 3.2) for p, w in strokes) + "</g>"
    b += "".join(line(p, "#f5fbff", w) for p, w in strokes)
    b += "".join(line([(x, y), (x - 34, y + 210)], "#aac3dc", 1, f'opacity="{rng.uniform(.05, .2):.2f}"') for x, y in ((rng.uniform(900, 1950), rng.uniform(330, 560)) for _ in range(420)))
    b += rect(0, hz - 10, W, 14, "#22384a")
    b += gradient("fd", [(0, "#c98a17", 1), (.25, "#e3a01c", 1), (1, "#5a3b0c", 1)]) + rect(0, hz, W, H - hz, "url(#fd)") + glow(640, hz, 520, "#fff0c2", .8, 70)
    for i in range(-46, 60):  # crop rows meeting at the horizon
        b += line([(1180 + i * 9, hz), (1180 + i * 190, H + 20)], "#4a2f08", 2.2, 'opacity=".28"')
    for _ in range(2600):
        t = rng.random() ** 1.6
        y = hz + (H - hz) * t
        b += f'<circle cx="{f(rng.random() * W)}" cy="{f(y)}" r="{f(.7 + 3.6 * t)}" fill="{rng.choice(("#ffc53d", "#ffb81f", "#a86c0f"))}" opacity="{.3 + .5 * t:.2f}"/>'
    prev = None
    spans = ""
    for x, y, h in ((1100, hz + 6, 44), (1082, hz + 9, 66), (1050, hz + 14, 104), (990, hz + 24, 172), (860, hz + 48, 300), (560, 880, 560)):
        pole, ends = wood_pole(x, y, h, "#0b1520")
        spans += pole
        if prev:
            spans += "".join(line(sag(a, c, h * .05), "#0b1520", max(.6, h * .004)) for a, c in zip(prev, ends))
        prev = ends
    spans += "".join(line(sag(a, (a[0] - 900, a[1] - 330), 60), "#0b1520", 2.6) for a in prev)
    return wrap(b + spans + gradient("v", [(0, "#0b1520", 0), (1, "#0b1520", .6)]) + rect(0, 860, W, 220, "url(#v)"))


def aurora():
    rng = random.Random(8)
    b = gradient("s", [(0, "#081a30", 1), (.45, "#0f3550", 1), (.7, "#1d6071", 1), (.8, "#3b8c8a", 1)]) + full("s") + stars(rng, 620, 720, 1)
    b += ('<filter id="au" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.007 0.0006" numOctaves="4" seed="12" result="n"/>'
          '<feDisplacementMap in="SourceGraphic" in2="n" scale="190" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="7 12"/></filter>')
    b += gradient("a1", [(0, "#6f5bd6", 0), (.35, "#4aa7d8", .35), (.8, "#57f0b4", .9), (.94, "#c9ffe2", .95), (1, "#57f0b4", 0)])
    for x0, y0, span, amp, hgt, op in ((-100, 520, 2200, 110, 430, .85), (-160, 330, 2300, 80, 330, .5), (-200, 640, 2400, 60, 230, .4)):
        band = ""
        for i in range(0, span, 13):
            t = i / span
            yy = y0 + amp * sin(t * 7.5) + amp * .5 * sin(t * 17 + 1)
            hh = hgt * (.55 + .45 * sin(t * 23) ** 2) * (.6 + .4 * rng.random())
            band += rect(x0 + i, yy - hh, 14, hh, "url(#a1)", f'opacity="{.45 + .55 * rng.random():.2f}"')
        b += f'<g filter="url(#au)" opacity="{op}" style="mix-blend-mode:screen">{band}</g>'
    far = ridge(rng, 800, 70, 1)
    b += land(far, "#1a4a5e") + forest(rng, far, 10, 26, "#153f53", 9)
    snow = ridge(rng, 880, 46, .5, 16)
    b += forest(rng, snow, 40, 120, "#0a2436", 22, -20, 780) + forest(rng, snow, 36, 90, "#0a2436", 24, 1240)
    b += gradient("sn", [(0, "#a5dcd9", 1), (.3, "#5f9fb0", 1), (1, "#17405a", 1)]) + land(snow, "url(#sn)")
    prev = None
    for x, h in ((1130, 120), (1225, 178), (1385, 270), (1680, 430), (2230, 760)):
        y = at(snow, min(x, W)) + h * .1
        pole, ends = wood_pole(x, y, h, "#071a28")
        b += pole
        if prev:
            b += "".join(line(sag(a, c, h * .07), "#071a28", max(1, h * .005)) for a, c in zip(prev, ends))
        prev = ends
    x, y = 960, at(snow, 960) + 22
    b += glow(x, y - 20, 330, "#ffc45c", .6, 120)
    b += poly([(x - 92, y), (x - 92, y - 62), (x + 92, y - 62), (x + 92, y)], "#0c1f2c") + poly([(x - 112, y - 58), (x - 62, y - 118), (x + 62, y - 118), (x + 112, y - 58)], "#d5f1ee")
    b += rect(x + 40, y - 146, 18, 40, "#0c1f2c") + rect(x - 66, y - 46, 36, 28, "#ffd987") + rect(x + 34, y - 46, 36, 28, "#ffd987") + rect(x - 14, y - 50, 28, 50, "#5a3a16")
    for k in (-48, 52):
        b += rect(x + k - 1, y - 46, 3, 28, "#0c1f2c")
    drift = ridge(rng, 1000, 50, .4, 16)
    b += gradient("dr", [(0, "#3f8397", 1), (1, "#0c2a40", 1)]) + land(drift, "url(#dr)")
    return wrap(b)


def tower_block(rng, x, w, top, base, fill, lit, cell=(11, 15)):
    out = rect(x, top, w, base - top, fill)
    cw, ch = cell
    for r in range(int((base - top - 12) / ch)):
        row = rng.random()
        for c in range(int((w - 8) / cw)):
            if rng.random() < lit * (1.7 if row > .8 else .8):
                out += rect(x + 6 + c * cw, top + 10 + r * ch, cw * .58, ch * .5, rng.choice(("#ffd27a", "#ffe3a8", "#ffbd4a", "#bfe3f5")), f'opacity="{rng.uniform(.5, 1):.2f}"')
    return out


def city():
    rng = random.Random(77)
    shore = 800
    b = gradient("s", [(0, "#0a1a33", 1), (.4, "#1b3f6e", 1), (.62, "#5c5f95", 1), (.75, "#d07c7a", 1)]) + full("s") + stars(rng, 200, 420, .8)
    b += glow(900, 790, 1100, "#ffb469", .8, 330) + clouds("c1", "0.0018 0.012", 5, "#e88a7c", 300, 760, .75) + clouds("c2", "0.0013 0.009", 17, "#12284a", 0, 480, .8)
    x = -20
    while x < W:
        w = rng.uniform(46, 110)
        b += tower_block(rng, x, w, shore - rng.uniform(80, 300) * (.6 + .7 * exp(-((x - 980) / 420) ** 2)), shore, "#3b4672", .16, (9, 12))
        x += w * rng.uniform(.8, 1.1)
    x = -30
    while x < W:
        w = rng.uniform(64, 138)
        hh = rng.uniform(70, 200) + 420 * exp(-((x - 1080) / 300) ** 2) * rng.uniform(.65, 1)
        c = rng.choice(("#172a4c", "#1b3056", "#142543"))
        b += tower_block(rng, x, w, shore - hh, shore, c, .34)
        if hh > 330:
            step = w * .22
            b += rect(x + step, shore - hh - 26, w - 2 * step, 27, c)
            b += line([(x + w / 2, shore - hh - 20), (x + w / 2, shore - hh - 110)], c, 4) + glow(x + w / 2, shore - hh - 110, 26, "#ff5a4a", 1)
        x += w * rng.uniform(.92, 1.2)
    quay = rect(0, shore - 8, W, 10, "#0b1730") + "".join(glow(x, shore - 16, 20, "#ffe0a0", 1) for x in range(30, W, 74))
    b += quay
    body = b
    b += rect(0, shore, W, H, "#0b1b33") + reflect(shore, body, "w", .75, 40)
    return wrap(b + gradient("wd", [(0, "#0a1a33", .05), (1, "#081428", .85)]) + rect(0, shore, W, H - shore, "url(#wd)"))


def construction():
    rng = random.Random(41)
    g = 930
    b = gradient("s", [(0, "#1a4a73", 1), (.4, "#4f8db0", 1), (.64, "#b9c4b4", 1), (.78, "#ffc56a", 1), (.88, "#ff9f45", 1)]) + full("s")
    b += glow(420, 860, 900, "#ffe4a6", .95, 430) + glow(420, 846, 110, "#fffbe8", 1)
    b += clouds("c1", "0.0018 0.01", 40, "#ffe0ae", 180, 800, .8) + clouds("c2", "0.0015 0.009", 2, "#2b6188", 0, 420, .6)
    x = -20
    while x < W:
        w = rng.uniform(50, 130)
        b += rect(x, g - rng.uniform(40, 170), w, 200, "#8c9aa0")
        x += w * rng.uniform(.8, 1.3)
    dark, mid = "#142c40", "#24455c"
    fx, fw, storey, floors = 960, 700, 86, 8
    for i in range(floors):
        y = g - i * storey
        if i < 5:
            b += rect(fx + 10, y - storey + 8, fw - 20, storey - 14, "#3a5a6b", 'opacity=".55"')
            for k in range(6):
                if rng.random() < .75:
                    b += glow(fx + 70 + k * 112, y - storey + 26, 64, "#ffd98d", .85)
        for k in range(8):
            px = fx + 6 + k * (fw - 22) / 7
            b += rect(px, y - storey, 11, storey, dark if k % 2 == 0 else mid)
        b += rect(fx - 14, y - storey - 1, fw + 28, 12, dark)
        if i < 6:  # conduit runs below the slab
            for q in range(3):
                b += line([(fx + 20, y - storey + 17 + q * 5), (fx + fw - 90 - q * 46, y - storey + 17 + q * 5), (fx + fw - 90 - q * 46, y - 12)], "#d9e3e6", 1.8, 'opacity=".8"')
    top = g - floors * storey
    for k in range(22):
        px = fx + 12 + k * (fw - 24) / 21
        b += line([(px, top), (px, top - rng.uniform(26, 48))], dark, 2.5)
    cx, ct = 800, 150  # crane
    for s in (-13, 13):
        b += line([(cx + s, g), (cx + s, ct + 26)], dark, 5)
    for k in range(int((g - ct) / 27)):
        s = 1 if k % 2 else -1
        b += line([(cx - s * 13, g - k * 27), (cx + s * 13, g - (k + 1) * 27)], dark, 2.4)
    jib = ct + 26
    for a, z in ((cx - 250, cx + 760),):
        b += line([(a, jib), (z, jib)], dark, 5) + line([(cx - 60, jib - 26), (z - 40, jib - 20), (z, jib)], dark, 3)
        for k in range(-3, 38):
            b += line([(cx + k * 20, jib - (0 if k % 2 else 25)), (cx + (k + 1) * 20, jib - (25 if k % 2 else 0))], dark, 1.8)
    b += line([(cx - 230, jib), (cx, ct - 62), (cx + 560, jib - 22)], dark, 2.6) + line([(cx - 13, jib), (cx, ct - 62), (cx + 13, jib)], dark, 5)
    b += rect(cx - 250, jib, 74, 58, dark) + rect(cx + 14, jib + 4, 36, 44, dark) + rect(cx + 24, jib + 10, 20, 18, "#ffd98d")
    hx = cx + 520
    b += line([(hx, jib), (hx, jib + 118)], dark, 2) + line([(hx - 44, jib + 150), (hx, jib + 118), (hx + 44, jib + 150)], dark, 2) + rect(hx - 60, jib + 150, 120, 9, "#c4641a") + rect(hx - 60, jib + 159, 120, 7, dark)
    b += rect(0, g, W, H, "#102536")
    for x in range(-10, 940, 96):
        b += rect(x, g - 58, 92, 66, "#1a3a50") + rect(x, g - 58, 92, 8, "#ffaa00")
    # Reel and pipe rack in front.
    b += '<g fill="none" stroke="#081a29">' + "".join(f'<circle cx="300" cy="{g + 8}" r="{r}" stroke-width="{w}"/>' for r, w in ((78, 9), (30, 6), (52, 26))) + "</g>"
    b += "".join(line([(300, g + 8), (300 + 74 * sin(a * pi / 4), g + 8 - 74 * sin(a * pi / 4 + pi / 2))], "#081a29", 5) for a in range(8))
    for r in range(4):
        b += line([(470, g + 66 - r * 15), (880, g + 66 - r * 15)], "#0a1f30", 11) + line([(470, g + 62 - r * 15), (880, g + 62 - r * 15)], "#93b0bd", 1.6)
    b += line([(520, g + 90), (520, g)], "#081a29", 7) + line([(830, g + 90), (830, g)], "#081a29", 7)
    return wrap(b + gradient("v", [(0, "#071623", 0), (1, "#071623", .85)]) + rect(0, g - 10, W, 180, "url(#v)"))


def dam():
    rng = random.Random(63)
    b = gradient("s", [(0, "#123250", 1), (.35, "#2e6c91", 1), (.55, "#8fb6bd", 1), (.68, "#ffd79a", 1)]) + full("s") + stars(rng, 90, 260, .6)
    b += glow(1500, 560, 760, "#ffe3a8", .85, 280) + clouds("c1", "0.0018 0.011", 27, "#ffc98d", 150, 580, .85) + clouds("c2", "0.0013 0.009", 6, "#1b4a6c", 0, 340, .7)
    far, mid = ridge(rng, 500, 150, 2), ridge(rng, 570, 90, 1.5)
    b += land(far, "#7ea0a8") + land(mid, "#4e7a87") + forest(rng, mid, 12, 26, "#4e7a87", 9)
    top, foot, x0, x1 = 560, 880, 330, 1600
    b += rect(0, top + 12, W, 60, "#a9c3bd")
    b += gradient("cn", [(0, "#c7cfc7", 1), (.5, "#8fa2a5", 1), (1, "#4d6975", 1)]) + poly([(x0, top), (x1, top), (x1 - 40, foot), (x0 + 60, foot)], "url(#cn)")
    b += rect(x0 - 20, top - 14, x1 - x0 + 40, 16, "#3f5d6a")
    n = 9
    for i in range(n):
        xa = x0 + 60 + i * 86
        b += rect(xa - 11, top - 58, 14, 330, "#5f7a83") + rect(xa - 16, top - 62, 24, 10, "#2f4d5b")
        if i < n - 1:
            b += gradient(f"sp{i}", [(0, "#eaf6f4", .95), (.6, "#ffffff", .95), (1, "#ffffff", .8)]) + rect(xa + 4, top + 26, 70, foot - top - 20, f"url(#sp{i})")
            for _ in range(26):
                xx = xa + 6 + rng.random() * 66
                ya = top + 30 + rng.random() * 200
                b += line([(xx, ya), (xx + rng.uniform(-2, 2), ya + rng.uniform(40, 110))], "#7fa9b5", rng.uniform(.8, 2.4), 'opacity=".5"')
    b += line([(x0 + 40, top - 58), (x0 + 760, top - 58)], "#2f4d5b", 7)
    px = 1130  # powerhouse
    b += rect(px, foot - 170, 430, 180, "#24485a") + rect(px - 12, foot - 182, 454, 16, "#16313f")
    for k in range(8):
        b += rect(px + 22 + k * 50, foot - 140, 30, 72, "#ffd98d") + rect(px + 36 + k * 50, foot - 140, 2.5, 72, "#24485a") + rect(px + 22 + k * 50, foot - 106, 30, 2.5, "#24485a")
    b += glow(px + 210, foot - 100, 380, "#ffcf7a", .5, 150)
    prev = None
    for x, y, h in ((1210, foot - 176, 150), (1450, 560, 210), (1660, 520, 170), (1830, 470, 120)):
        t, ends = lattice(x, y, h, "#1b3b4c", .9)
        b += t
        if prev:
            b += "".join(line(sag(a, c, 22), "#1b3b4c", 1.4) for a, c in zip(prev, ends))
        prev = ends
    left = [(0, 470), (120, 500), (230, 540), (330, 600), (380, 700), (420, 830), (470, 930), (470, H), (0, H)]
    right = [(W, 520), (1800, 545), (1700, 580), (1610, 640), (1590, 760), (1560, 900), (1530, 960), (1530, H), (W, H)]
    b += gradient("wt", [(0, "#cfe6e6", 1), (.2, "#5b98a8", 1), (1, "#123c52", 1)]) + rect(0, foot, W, H - foot, "url(#wt)")
    b += clouds("mist", "0.006 0.012", 15, "#ffffff", foot - 130, foot + 120, .95, 3.4, -1.2)
    for _ in range(170):
        xx, yy = rng.uniform(430, 1560), foot + 200 * rng.random() ** 1.3
        b += line([(xx, yy), (xx + rng.uniform(20, 110), yy + rng.uniform(-2, 2))], "#e6f5f4", rng.uniform(.8, 2.6), f'opacity="{rng.uniform(.15, .55):.2f}"')
    b += poly(left, "#15394a") + poly(right, "#15394a")
    lp = [(0, 470), (120, 500), (230, 540), (330, 600), (380, 700), (420, 830), (470, 930)]
    rp = [(1530, 960), (1560, 900), (1590, 760), (1610, 640), (1700, 580), (1800, 545), (W, 520)]
    b += forest(rng, lp, 44, 96, "#0f2d3d", 17, -10, 440) + forest(rng, rp, 40, 90, "#0f2d3d", 17, 1556)
    front = ridge(rng, 1040, 40, 2)
    return wrap(b + land(front, "#091f2d") + forest(rng, front, 50, 120, "#091f2d", 26, -20, 460) + forest(rng, front, 50, 110, "#091f2d", 28, 1480))


SCENES = {"line": line_lake, "substation": substation, "storm": storm, "aurora": aurora, "city": city, "construction": construction, "dam": dam}

if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, draw in SCENES.items():
        (out / f"{name}.svg").write_text(draw(), encoding="utf-8")
    (out / "line-wires.txt").write_text("\n".join(path(r[::4] + [r[-1]]) for r in hero_wires()), encoding="utf-8")
    print("Wrote", ", ".join(SCENES))
