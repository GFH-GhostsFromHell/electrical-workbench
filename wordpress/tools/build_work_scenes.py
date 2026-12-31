"""Draw the blog's twelve workplace scenes as SVG: the places the trade works, each in its own light.

They are companions to the transmission line in build_scenes.py and use its towers, trees, clouds and water.
Nothing is traced or taken from a photo, no real site is copied and no maker's name or logo is drawn.
Usage: python3 build_work_scenes.py OUTPUT_DIR [NAME ...]   then render as described in build_scenes.py.
"""
from math import cos, exp, pi, sin
from pathlib import Path
import random
import sys

from article_parts import DEFS, circ, d, ell, grad, put, rr, text
from build_scenes import (H, W, at, bushing, clouds, f, forest, gantry, glow, gradient, land, lattice, line, path, poly,
                          rect, reflect, ridge, sag, stars, tower_block, transformer)

INK, HAT, VEST = "#0a1a28", "#ffc531", "#f0702a"


def sky(*stops):
    return rect(0, 0, W, H, grad(*stops))


def fade(top, bottom, colour, alpha, name):
    """Darken towards the bottom edge, so the picture sits down like the transmission line does."""
    return gradient(name, [(0, colour, 0), (1, colour, alpha)]) + rect(0, top, W, bottom - top, f"url(#{name})")


# Joints as (across, up) in body heights. Order: back leg, front leg, back arm, front arm, hip, shoulder, head.
POSES = {
    "stand": (((-.05, .25), (-.07, 0)), ((.05, .25), (.08, 0)), ((-.1, .64), (-.06, .49)), ((.11, .64), (.09, .48)), (0, .49), (0, .79), (.01, .92)),
    "walk": (((-.07, .26), (-.18, .02)), ((.11, .27), (.13, 0)), ((-.12, .66), (-.14, .5)), ((.09, .65), (.17, .55)), (0, .49), (.02, .79), (.04, .92)),
    "work": (((-.05, .25), (-.09, 0)), ((.06, .25), (.08, 0)), ((.09, .67), (.24, .7)), ((.12, .64), (.25, .61)), (-.01, .49), (.01, .79), (.05, .92)),
    "up": (((-.05, .25), (-.07, 0)), ((.05, .25), (.07, 0)), ((.09, .92), (.1, 1.1)), ((.15, .85), (.2, 1.04)), (-.01, .49), (0, .79), (.03, .925)),
    "ladder": (((-.04, .25), (-.035, 0)), ((.05, .25), (.045, 0)), ((.09, .92), (.1, 1.1)), ((.15, .85), (.2, 1.04)), (-.01, .49), (0, .79), (.03, .925)),
    "climb": (((-.02, .25), (-.03, 0)), ((.13, .36), (.07, .15)), ((.1, .9), (.13, 1.08)), ((.13, .69), (.24, .78)), (-.03, .5), (.01, .79), (.05, .92)),
    "kneel": (((-.03, .03), (-.24, .03)), ((.18, .28), (.17, 0)), ((.16, .44), (.3, .38)), ((.19, .42), (.31, .3)), (-.03, .27), (.05, .56), (.11, .685)),
    "sit": (((.17, .29), (.17, .03)), ((.2, .28), (.21, 0)), ((.06, .42), (.17, .36)), ((.08, .4), (.19, .36)), (0, .28), (-.02, .57), (.01, .7)),
}


def person(x, y, h, pose="stand", face=1, cloth="#16283a", vest=VEST, hat=HAT, rim="#ffd79a", lamp=False, light=-1, shield=False):
    """A worker in a hard hat and reflective vest. y is the ground under the feet; light is the side the sun is on."""
    bl, fl, ba, fa, hip, sh, head = POSES[pose]
    pt = lambda p: (p[0] * h * face, -p[1] * h)
    limb = lambda a, js, w, c: f'<path d="{path([pt(a)] + [pt(j) for j in js])}" fill="none" stroke="{c}" stroke-width="{f(w * h)}" stroke-linecap="round" stroke-linejoin="round"/>'
    skin, boot = "#b9835f", "#0b131b"

    def foot(js):
        px, py = pt(js[1])
        return rr(px - (.028 if face > 0 else .07) * h, py - .03 * h, .098 * h, .036 * h, .015 * h, boot)

    def figure(c, v, flat=False):
        sx, sy = pt(sh)
        hx, hy = pt(hip)
        o = limb(sh, ba, .056, c) + ("" if flat else circ(*pt(ba[1]), .024 * h, skin))
        o += limb(hip, bl, .082, c) + limb(hip, fl, .086, c) + foot(bl) + foot(fl)
        torso = [(sx - .078 * h, sy - .005 * h), (sx + .078 * h, sy - .005 * h), (hx + .062 * h, hy + .02 * h), (hx - .062 * h, hy + .02 * h)]
        o += f'<path d="{path(torso, True)}" fill="{v}" stroke="{v}" stroke-width="{f(.034 * h)}" stroke-linejoin="round"/>'
        if not flat:
            m = lambda t, k: (sx + (hx - sx) * t + k * h, sy + (hy - sy) * t)
            for k in (-.045, .045):
                o += line([m(.02, k), m(.62, k)], "#fff3b8", .015 * h)
            o += line([m(.66, -.082), m(.66, .082)], "#fff3b8", .021 * h)
            o += line([m(1.02, -.082), m(1.02, .082)], "#4a2f1a", .032 * h) + rr(*m(.98, .05 * face - .022), .044 * h, .075 * h, .008 * h, "#5d3b20")
        px, py = pt(head)
        o += line([(sx, sy), (px, py)], c if flat else skin, .052 * h) + ell(px, py, .05 * h, .06 * h, c if flat else skin)
        if hat:
            top = py - .016 * h
            o += f'<path d="M{f(px - .062 * h)} {f(top)}A{f(.062 * h)} {f(.06 * h)} 0 0 1 {f(px + .062 * h)} {f(top)}Z" fill="{c if flat else hat}"/>'
            o += line([(px - .066 * h - (.018 * h if face < 0 else 0), top), (px + .066 * h + (.018 * h if face > 0 else 0), top)], c if flat else hat, .015 * h, 'stroke-linecap="round"')
        else:
            o += f'<path d="M{f(px - .054 * h)} {f(py)}A{f(.054 * h)} {f(.062 * h)} 0 0 1 {f(px + .054 * h)} {f(py)}Q{f(px)} {f(py - .05 * h)} {f(px - .054 * h)} {f(py)}Z" fill="{c if flat else "#d8dde0"}"/>'
        return o + limb(sh, fa, .06, c) + ("" if flat else circ(*pt(fa[1]), .026 * h, skin))
    shift = light * max(1.2, .009 * h)
    o = put(figure(rim, rim, True), x + shift, y - abs(shift) * .5) + put(figure(cloth, vest), x, y)
    if shield:
        px, py = pt(head)
        o += rr(x + px + (.006 if face > 0 else -.07) * h, y + py - .012 * h, .064 * h, .092 * h, .014 * h, "#8fd0b0", 'opacity=".62" stroke="#e6fff2" stroke-width="1.5"')
    if lamp:
        px, py = pt(head)
        o += glow(x + px + face * .06 * h, y + py - .035 * h, .3 * h, "#fff6d8", .95) + circ(x + px + face * .06 * h, y + py - .035 * h, .014 * h, "#fff")
    return o


def beam(x0, y0, x1, y1, spread, colour, alpha):
    n = f"b{len(DEFS)}"
    DEFS.append(f'<linearGradient id="{n}" gradientUnits="userSpaceOnUse" x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}"><stop offset="0" stop-color="{colour}" stop-opacity="{alpha}"/><stop offset="1" stop-color="{colour}" stop-opacity="0"/></linearGradient>')
    dx, dy = x1 - x0, y1 - y0
    k = spread / (dx * dx + dy * dy) ** .5
    return poly([(x0, y0), (x1 - dy * k, y1 + dx * k), (x1 + dy * k, y1 - dx * k)], f"url(#{n})")


def ladder(x, y, h, w, colour, lean=0, rungs=None):
    n = rungs or int(h / 26)
    o = "".join(line([(x + s * w / 2, y), (x + s * w / 2 + lean, y - h)], colour, w * .11) for s in (-1, 1))
    return o + "".join(line([(x - w / 2 + lean * k / n, y - h * k / n), (x + w / 2 + lean * k / n, y - h * k / n)], colour, w * .1) for k in range(1, n))


def stepladder(x, y, h, colour, back):
    """Seen from the side: treads on the left, brace on the right."""
    s = h * .24
    o = line([(x + s, y), (x + 6, y - h)], back, h * .018) + line([(x - s, y), (x - 4, y - h)], colour, h * .026)
    n = 7
    for k in range(1, n):
        px, py = x - s + (s - 4) * k / n, y - h * k / n
        o += rect(px - h * .012, py, h * .085, h * .017, colour)
    return o + line([(x - s * .5, y - h * .46), (x + s * .55, y - h * .46)], back, h * .011) + rr(x - h * .055, y - h - h * .022, h * .12, h * .032, 3, "#f0a028")


def lamp_post(x, y, h, colour, reach=.12, light="#ffe2a3", side=1):
    return line([(x, y), (x, y - h), (x + side * h * reach, y - h - 6)], colour, max(3, h * .017)) + glow(x + side * h * (reach + .01), y - h, h * .55, light, .8) + ell(x + side * h * (reach + .01), y - h, h * .028, h * .012, "#fffbe9")


def windows(x, y, cols, rows, w, h, gx, gy, rng, lit, colours=("#ffd98d", "#ffe7b4", "#ffc868"), off="#1c3148", frame=None):
    o = ""
    for r in range(rows):
        for c in range(cols):
            px, py = x + c * gx, y + r * gy
            o += rect(px, py, w, h, rng.choice(colours) if rng.random() < lit else off)
            if frame:
                o += rect(px + w / 2 - 1, py, 2, h, frame) + rect(px, py + h * .42, w, 1.6, frame)
    return o


def leafy(rng, x, y, h, colours, trunk="#2a1d1a", n=90):
    """A round broadleaf tree, darker underneath and lit from the left."""
    o = line([(x, y + 4), (x, y - h * .5)], trunk, h * .05) + line([(x, y - h * .3), (x - h * .15, y - h * .55)], trunk, h * .025) + line([(x, y - h * .34), (x + h * .16, y - h * .6)], trunk, h * .025)
    blobs = []
    for _ in range(n):
        a, r = rng.uniform(0, 2 * pi), rng.random() ** .5
        blobs.append((x + cos(a) * r * h * .33, y - h * .64 + sin(a) * r * h * .31, h * rng.uniform(.045, .1)))
    for px, py, r in sorted(blobs, key=lambda b: b[0] * -.3 - b[1]):
        k = ((x - px) / h + (y - h * .64 - py) / h) / .55 + .5 + rng.uniform(-.16, .16)
        o += circ(px, py, r, colours[min(len(colours) - 1, max(0, int(k * len(colours))))])
    return o


def cylinder(x, top, w, base, light, mid, dark, dome=0):
    g = grad((0, light), (.4, mid), (1, dark), x=1, y=0)
    o = rect(x, top, w, base - top, g)
    return o + (f'<path d="M{f(x)} {f(top + 1)}A{f(w / 2)} {f(dome)} 0 0 1 {f(x + w)} {f(top + 1)}Z" fill="{g}"/>' if dome else "")


# ---------------------------------------------------------------- the twelve

def nuclear():
    """First light on a lakeside generating station."""
    rng, shore = random.Random(301), 812
    b = sky((0, "#16294b"), (.3, "#3c5488"), (.5, "#9a7198"), (.63, "#ef9d86"), (.73, "#ffdc9f"))
    b += stars(rng, 90, 260, .6) + glow(470, 770, 860, "#ffe0a2", .95, 330) + glow(470, 765, 130, "#fff6da", 1)
    b += clouds("c1", "0.0017 0.012", 12, "#ff9f8d", 250, 700, .85) + clouds("c2", "0.0013 0.009", 44, "#1d3158", 0, 420, .75)
    far = ridge(rng, 775, 34, .8)
    b += land(far, "#8a7690") + forest(rng, far, 5, 13, "#8a7690", 7)
    prev = None
    for x, h in ((1330, 120), (1500, 190), (1735, 300), (2110, 470)):
        t, ends = lattice(x, 800, h, "#4c4f72" if h < 250 else "#343c5e", .9)
        b += t + ("".join(line(sag(p, q, 22), "#40466a", 1.3) for p, q in zip(prev, ends)) if prev else "")
        prev = ends
    # turbine hall, four reactor buildings, the big vacuum building and the vent stack
    b += rect(790, 618, 800, 200, grad((0, "#77749a"), (1, "#3c456c"))) + rect(782, 610, 816, 11, "#30385c")
    b += "".join(rect(790 + i * 40, 621, 2, 190, "#4b5279", 'opacity=".7"') for i in range(20))
    b += windows(806, 640, 39, 1, 13, 26, 20, 40, rng, .8, off="#565d86")
    b += "".join(rr(830 + i * 128, 590, 46, 21, 3, "#4d5479") for i in range(6))
    b += line([(1185, 612), (1185, 330)], "#e9c6b5", 11) + "".join(line([(1185, y), (1185, y + 26)], "#b9474a", 11) for y in range(336, 590, 58)) + glow(1185, 326, 30, "#ff5a4a", 1) + circ(1185, 328, 4, "#ffd3c9")
    for i in range(4):
        x = 822 + i * 190
        b += cylinder(x, 560, 132, 818, "#f3c3ae", "#a28ba6", "#3e4a73", 62)
        b += "".join(line([(x + k, 561), (x + k, 812)], "#6d6a8e", 1.2, 'opacity=".45"') for k in (22, 46, 70, 94, 114)) + rect(x - 5, 575, 142, 7, "#535c84") + rect(x - 5, 690, 142, 5, "#535c84", 'opacity=".7"')
        b += rect(x + 136, 706, 48, 112, "#474f78") + windows(x + 142, 720, 2, 4, 13, 11, 20, 22, rng, .7)
        b += circ(x + 66, 498, 3.5, "#ff7a62") + glow(x + 66, 498, 20, "#ff5a4a", .9)
    b += cylinder(1602, 520, 226, 818, "#e9b7a8", "#8f7f9e", "#333f68", 34) + rect(1594, 530, 242, 9, "#4b547d")
    b += "".join(line([(1602 + k, 540), (1602 + k, 812)], "#5f6088", 2.4, 'opacity=".6"') for k in range(22, 226, 26))
    b += rect(700, 742, 100, 76, "#3b4369") + windows(712, 756, 4, 2, 12, 14, 22, 26, rng, .8) + rect(0, 802, W, 14, "#2a3152")
    b += "".join(glow(x, 800, 26, "#ffe2a3", .95) + circ(x, 798, 2.4, "#fff6dd") for x in range(716, W, 58))
    near = [(x, min(y, shore - 3)) for x, y in ridge(rng, 806, 16, 1, 8, 0, 690)]
    b += land(near, "#323a5c", shore + 3) + forest(rng, near, 18, 48, "#323a5c", 12, -20, 690)
    b += rect(0, shore, W, H - shore, "#27375c") + reflect(shore, b, "w", .82, 24) + fade(shore, H, "#0b1730", .8, "wd")
    front = [(x, y + 60 * exp(-((x - 1250) / 420) ** 2)) for x, y in ridge(rng, 1016, 36, 2)]
    b += land(front, "#0b1730") + forest(rng, front, 50, 116, "#0b1730", 30, -20, 330)
    for x, pose, face, v in ((1590, "work", 1, VEST), (1716, "stand", -1, "#d8e34a")):
        b += person(x, at(front, x) + 6, 176, pose, face, "#1b2745", v, rim="#ffcf9f")
    y = at(front, 1636)
    b += poly([(1626, y - 118), (1700, y - 132), (1704, y - 106), (1630, y - 92)], "#e8eef3") + "".join(line([(1636, y - 112 + k * 6), (1694, y - 123 + k * 6)], "#5d7fa8", 1.2) for k in range(4))
    return b + rr(1500, at(front, 1530) - 26, 54, 32, 5, "#c23a2e") + line([(1512, at(front, 1530) - 26), (1512, at(front, 1530) - 38), (1542, at(front, 1530) - 38), (1542, at(front, 1530) - 26)], "#c23a2e", 4)


def highrise():
    """Sunset from an unfinished floor, roughing in overhead."""
    rng, floor, soffit = random.Random(302), 930, 172
    b = sky((0, "#1c2b5c"), (.3, "#5b4a86"), (.5, "#c8637f"), (.66, "#ff9a5c"), (.78, "#ffd07a"))
    b += glow(560, 640, 900, "#ffe19a", .95, 380) + glow(560, 632, 96, "#fff7dc", 1)
    b += clouds("c1", "0.0018 0.012", 72, "#ffb067", 200, 680, .9) + clouds("c2", "0.0014 0.009", 18, "#3a2f66", 60, 480, .7)
    for low, high, c, lit, cell, seed in ((60, 210, "#a7667f", .08, (9, 12), 1), (40, 190, "#6b4a77", .2, (10, 13), 2), (10, 150, "#3a3260", .34, (12, 16), 3)):
        r2, x = random.Random(seed), -20
        while x < W:
            w = r2.uniform(54, 128)
            top = 850 - r2.uniform(low, high) - (150 if low == 40 else 60) * exp(-((x - 980) / 300) ** 2)
            b += tower_block(r2, x, w, top, floor, c, lit, cell)
            if r2.random() < .25:
                b += line([(x + w / 2, top), (x + w / 2, top - 46)], c, 3)
            x += w * r2.uniform(.9, 1.15)
    dark, edge = "#141b34", "#ffb27a"
    b += "".join(line([(x, floor - 206), (x, floor)], dark, 9) for x in range(60, W, 290))
    b += "".join(line([(0, floor - y), (W, floor - y)], dark, 7) + line([(0, floor - y - 4), (W, floor - y - 4)], edge, 1.6, 'opacity=".8"') for y in (204, 108)) + rect(0, floor - 26, W, 26, "#2a2444")
    b += rect(0, 0, W, soffit - 40, "#0d142a") + rect(0, soffit - 42, W, 42, grad((0, "#1a2040"), (1, "#4a3355"))) + rect(0, soffit - 3, W, 3, edge, 'opacity=".75"')
    b += rect(0, floor, W, H, grad((0, "#4a3552"), (.12, "#241f3f"), (1, "#0a0f22"))) + rect(0, floor, W, 3, edge, 'opacity=".8"') + glow(560, floor + 10, 760, "#ffb469", .5, 60)
    for x in (846, 1772):
        b += rect(x, soffit, 82, floor - soffit + 40, grad((0, "#8a5a68"), (.18, "#2b2747"), (1, "#0e142b"), x=1, y=0)) + rect(x - 12, soffit, 106, 20, "#171d3a")
    # trapeze hangers, four conduits and a tray
    pipes = (212, 226, 240, 254)
    for x in range(150, W, 240):
        b += line([(x, soffit), (x, 262)], "#0d142a", 4) + line([(x + 92, soffit), (x + 92, 262)], "#0d142a", 4) + rect(x - 10, 260, 112, 9, "#0d142a")
    b += "".join(line([(0, y), (1330 if i < 2 else W, y)], "#0b1126", 11) + line([(0, y - 2), (1330 if i < 2 else W, y - 2)], ("#ffc79a", "#e7a48c", "#c98a8e", "#a5768c")[i], 5) for i, y in enumerate(pipes))
    b += rr(1326, 196, 74, 58, 5, "#26335a", 'stroke="#ffc79a" stroke-width="2.5"') + d("M1400 226C1450 226 1470 240 1476 300V330", "#0b1126", 12) + d("M1400 226C1450 226 1470 240 1476 300V330", "#ffc531", 6)
    b += d("M0 330C130 372 250 372 372 296C500 372 620 372 740 296C790 330 820 340 846 344", "#0b1126", 4)
    for x, y in ((186, 362), (556, 354), (1160, 330), (1610, 336)):
        if x > 900:
            b += line([(x, soffit), (x, y)], "#0b1126", 3)
        b += rr(x - 7, y - 2, 14, 16, 3, "#0b1126") + circ(x, y + 24, 12, "#fff4cf") + glow(x, y + 24, 210, "#ffd98d", .75)
    b += stepladder(1398, floor + 62, 430, "#e07a26", "#7c4a2a")
    b += person(1358, floor + 62 - 246, 420, "ladder", 1, "#1d2647", VEST, light=-1)
    b += person(1010, floor + 86, 400, "work", 1, "#1d2647", "#d8e34a", light=-1)
    b += d(f"M1092 {floor + 92}C1130 {floor + 92} 1150 {floor + 70} 1150 {floor + 40}L1106 {floor - 190}", "#0b1126", 15) + d(f"M1092 {floor + 92}C1130 {floor + 92} 1150 {floor + 70} 1150 {floor + 40}L1106 {floor - 190}", "#dfe7ea", 8)
    b += d(f"M1106 {floor + 96}A48 48 0 0 0 1160 {floor + 52}", "#2f6fb0", 17) + circ(1106, floor - 190, 8, "#dfe7ea")
    b += "".join(line([(1470, floor + 128 - k * 13), (1890, floor + 118 - k * 13)], "#0b1126", 13) + line([(1470, floor + 125 - k * 13), (1890, floor + 115 - k * 13)], "#c9a3a0", 4) for k in range(3))
    return b + fade(floor + 40, H, "#070b1b", .75, "v")


def hospital():
    """Night shift: the hospital stays lit while the standby set is tested."""
    rng, g = random.Random(303), 846
    b = sky((0, "#050d1f"), (.4, "#0e2547"), (.66, "#1f4a72"), (.8, "#3f7690")) + stars(rng, 330, 600, .95)
    b += glow(330, 210, 300, "#cfe4ff", .55) + circ(330, 210, 40, "#f2f7ff") + "".join(circ(330 + x, 210 + y, r, "#d3dfef") for x, y, r in ((-12, -8, 9), (10, 12, 12), (14, -14, 6)))
    b += clouds("c1", "0.0016 0.011", 9, "#35648c", 160, 640, .7) + clouds("c2", "0.0013 0.009", 28, "#081630", 0, 400, .7)
    far = ridge(rng, 812, 26, .8)
    b += land(far, "#2a5570") + forest(rng, far, 6, 16, "#2a5570", 8)
    cool = ("#dff1ff", "#ffe7b4", "#ffd98d", "#bfe3f5")
    b += rect(760, 590, 330, 260, grad((0, "#2d4d6d"), (1, "#1b3450"))) + rect(752, 582, 346, 10, "#14283f") + windows(780, 612, 10, 5, 19, 24, 31, 46, rng, .6, cool, "#13293f")
    b += rect(1090, 340, 400, 510, grad((0, "#3b6284"), (1, "#23425f"))) + rect(1082, 330, 416, 12, "#14283f") + windows(1112, 366, 12, 10, 21, 26, 30.5, 46, rng, .66, cool, "#163049")
    b += rect(1262, 342, 56, 508, "#1b3853") + "".join(rect(1268, 356 + k * 46, 44, 36, "#a7d8ee", 'opacity=".75"') for k in range(10))
    b += rect(1490, 520, 340, 330, grad((0, "#2d4d6d"), (1, "#1b3450"))) + rect(1482, 510, 356, 12, "#14283f") + windows(1512, 544, 10, 6, 20, 24, 31, 48, rng, .55, cool, "#13293f")
    b += rr(1112, 262, 100, 70, 8, "#1d66c4") + glow(1162, 297, 190, "#4f9dff", .7) + text(1162, 319, "H", 62, "#ffffff", weight=800)
    # helicopter coming in to the roof pad
    b += rect(1520, 498, 170, 12, "#5f7f98") + "".join(circ(x, 497, 4, "#8dffb0") + glow(x, 497, 26, "#5fe3a1", .8) for x in range(1526, 1700, 40))
    b += beam(1600, 330, 1606, 498, 74, "#eaf6ff", .55)
    heli = f'<path d="M-70 6C-72 -22 -40 -38 -4 -38C34 -38 48 -18 62 -12L172 -20L176 -8L64 16C40 28 -58 30 -70 6Z" fill="#d43c34"/>' + '<path d="M-66 2C-66 -18 -42 -30 -22 -30L-20 0Z" fill="#bfe3f5"/>' + rect(-12, -28, 36, 24, "#f3f6f8")
    heli += line([(-6, -38), (-6, -54)], "#0a1626", 6) + line([(-150, -56), (138, -56)], "#c9d9e6", 3, 'opacity=".75"') + poly([(166, -20), (178, -52), (190, -52), (180, -8)], "#a82d28") + line([(-52, 44), (46, 44)], "#0a1626", 5) + line([(-34, 24), (-40, 44)], "#0a1626", 4) + line([(24, 24), (30, 44)], "#0a1626", 4)
    b += put(heli, 1600, 300, .86, -3) + glow(1748, 284, 30, "#ff5a4a", 1)
    b += rr(1120, 742, 330, 26, 4, "#c9302c") + glow(1285, 764, 300, "#ff6b5e", .45, 90) + text(1285, 762, "EMERGENCY", 21, "#ffffff", weight=800)
    b += "".join(rect(x, 768, 9, 82, "#16304a") for x in (1132, 1430)) + rect(1190, 776, 200, 74, "#e6f5ff") + "".join(rect(1190 + k * 50, 776, 4, 74, "#6d93ad") for k in range(5)) + glow(1290, 820, 320, "#dff1ff", .55, 90)
    trees = [(x, g) for x in range(0, W + 1, 40)]
    b += forest(rng, trees, 50, 128, "#0c2237", 26, -20, 740) + rect(0, g - 4, W, 12, "#0d2035")
    b += "".join(lamp_post(x, g, 190, "#0c1c2e", side=s) for x, s in ((640, 1), (1046, -1), (1880, -1)))
    amb = rr(0, -76, 168, 66, 6, "#f3f6f8") + poly([(168, -56), (196, -52), (214, -30), (214, -10), (168, -10)], "#f3f6f8") + poly([(172, -50), (192, -47), (204, -30), (172, -30)], "#26435c") + rect(0, -40, 214, 9, "#e2502f") + "".join(circ(x, -8, 14, "#0a1420") + circ(x, -8, 6, "#8da1b0") for x in (38, 176)) + rr(150, -84, 24, 9, 3, "#ff4a3d")
    b += put(amb, 1470, g + 6, .92) + glow(1620, g - 70, 90, "#ff4a3d", .9)
    b += rect(0, g, W, H - g, "#0d2138") + rect(0, g, W, H - g, "#101f30") + reflect(g, b, "w", .24, 34) + "".join(poly([(x, g + 40), (x + 9, g + 40), (x - 60, H), (x - 78, H)], "#c9d5db", 'opacity=".32"') for x in range(1240, 2100, 150)) + fade(g, H, "#050d1b", .75, "wd")
    # standby generator with the doors open
    gx, gy = 640, 1024
    b += rect(gx - 30, gy, 520, 20, "#1b2c3c") + rr(gx, gy - 196, 460, 196, 6, grad((0, "#3f6a57"), (1, "#1e3b33"))) + rect(gx - 8, gy - 206, 476, 14, "#15291f") + rect(gx + 372, gy - 256, 22, 56, "#4a5a60") + rect(gx + 366, gy - 264, 34, 10, "#5f7178")
    b += rect(gx + 30, gy - 172, 250, 152, "#2a1c10") + glow(gx + 155, gy - 96, 230, "#ffc868", .85, 130)
    b += rr(gx + 46, gy - 112, 150, 76, 6, "#d89a2a") + "".join(rect(gx + 58 + k * 22, gy - 132, 14, 22, "#7a5a26") for k in range(6)) + circ(gx + 222, gy - 72, 38, "#5d6d78") + circ(gx + 222, gy - 72, 22, "#2b3942") + "".join(line([(gx + 222, gy - 72), (gx + 222 + 34 * cos(a), gy - 72 + 34 * sin(a))], "#9fb2bd", 4) for a in (0, 1.05, 2.1, 3.14, 4.2, 5.25))
    b += rr(gx + 304, gy - 168, 74, 96, 4, "#0f1f29") + rect(gx + 314, gy - 158, 54, 30, "#5fe3a1") + "".join(circ(gx + 322 + k * 19, gy - 108, 6, c) for k, c in enumerate(("#ff6b5e", "#ffb84a", "#5fe3a1"))) + "".join(rect(gx + 396, gy - 170 + k * 14, 50, 6, "#142a22") for k in range(11))
    return b + person(gx + 520, gy + 24, 250, "work", -1, "#17283a", VEST, rim="#ffd79a", lamp=True) + rr(gx + 424, gy - 150, 38, 54, 5, "#ffc531") + rect(gx + 431, gy - 143, 24, 18, "#1c2b22")


def school():
    """A clear fall morning, before the bell."""
    rng, g = random.Random(304), 842
    b = sky((0, "#1b5d92"), (.35, "#4f98c2"), (.6, "#a9d2d8"), (.77, "#ffe9b8")) + glow(300, 700, 900, "#fff0c4", .95, 430) + glow(300, 690, 120, "#fffdf0", 1)
    b += clouds("c1", "0.0019 0.011", 51, "#ffffff", 80, 600, .85) + clouds("c2", "0.0014 0.01", 7, "#fff0cf", 380, 760, .7)
    far = ridge(rng, 792, 40, 1)
    b += land(far, "#8fb0a8") + "".join(circ(x, at(far, min(max(x, 0), W)) + 6, rng.uniform(9, 20), rng.choice(("#b9a478", "#c58d5c", "#93a884", "#c9ab62"))) for x in range(-10, W, 13))
    fall = [("#7c2f1c", "#a8431f", "#cf6424", "#ee8f2e", "#ffb84a"), ("#6d2420", "#962f22", "#c04a2a", "#df6f37", "#f59a4c"), ("#8a5a16", "#b57a1c", "#dba02a", "#f4c244", "#ffdd74")]
    for i, (x, h) in enumerate(((716, 280), (1846, 330), (1500, 250), (1240, 240))):
        b += leafy(rng, x, g + 4, h, fall[i % 3], n=110)
    brick, dark = grad((0, "#c46c4a"), (1, "#8e4433")), "#6f3329"
    for x, w, top in ((820, 330, 640), (1390, 400, 640), (1130, 280, 560)):
        b += rect(x, top, w, g - top, brick) + "".join(line([(x, y), (x + w, y)], dark, 1, 'opacity=".28"') for y in range(top + 8, g, 9)) + rect(x - 8, top - 12, w + 16, 14, "#efe2c8")
    pane = ("#cfe9ef", "#e9f5f1", "#a5cfdb")
    for x, n in ((842, 6), (1420, 7)):
        b += "".join(rect(x - 3 + c * 52, 662 + r * 88, 42, 58, "#efe2c8") for c in range(n) for r in (0, 1)) + windows(x, 665, n, 2, 36, 52, 52, 88, rng, 1, pane, frame="#efe2c8")
    b += poly([(1116, 562), (1270, 478), (1424, 562)], "#efe2c8") + poly([(1150, 556), (1270, 491), (1390, 556)], "#a85640") + circ(1270, 530, 20, "#fffaf0", 'stroke="#3b2a22" stroke-width="3"') + line([(1270, 530), (1270, 517)], "#1d1613", 3) + line([(1270, 530), (1279, 535)], "#1d1613", 3)
    b += rect(1158, 582, 224, 32, "#5a2a22") + text(1270, 606, "PUBLIC SCHOOL", 21, "#ffe9c4") + "".join(rect(1158 + k * 76, 634, 68, 62, "#efe2c8") + rect(1163 + k * 76, 639, 58, 52, pane[k]) for k in range(3))
    b += rect(1200, 722, 140, 122, "#efe2c8") + rect(1208, 730, 60, 112, "#2b5a78") + rect(1272, 730, 60, 112, "#2b5a78") + rect(1216, 740, 44, 58, "#a5cfdb") + rect(1280, 740, 44, 58, "#cfe9ef") + rect(1184, 836, 172, 12, "#d8d2c2")
    b += rect(0, g, W, H - g, grad((0, "#8aa04e"), (.35, "#5b7a3c"), (1, "#2c4a2c"))) + poly([(1196, g + 6), (1344, g + 6), (1600, H), (980, H)], "#cfc7b2") + poly([(0, g + 26), (1140, g + 26), (1060, g + 88), (0, g + 88)], "#5a646a") + "".join(rect(x, g + 55, 60, 5, "#f4c244") for x in range(10, 1040, 116))
    b += line([(1010, g + 4), (1010, 400)], "#e9eef0", 6) + circ(1010, 398, 6, "#ffc531")
    b += f'<path d="M1013 408C1050 396 1080 422 1140 408V478C1080 492 1050 466 1013 478Z" fill="#ffffff"/><path d="M1013 408C1026 404 1036 404 1046 406V474C1036 472 1026 474 1013 478Z" fill="#d52b1e"/><path d="M1108 413C1118 412 1128 411 1140 408V478C1128 481 1118 482 1108 483Z" fill="#d52b1e"/>'
    leaf = [(0, -22), (4, -13), (10, -16), (8, -4), (17, -10), (19, -4), (26, -3), (22, 3), (12, 10), (13, 14), (2, 12), (2, 22)]
    b += put(poly(leaf + [(-x, y) for x, y in leaf[::-1]], "#d52b1e"), 1077, 445, .98)
    bus = rr(0, -124, 330, 104, 12, "#f7b51c") + poly([(326, -78), (384, -72), (392, -20), (326, -20)], "#f7b51c") + rect(0, -58, 390, 6, INK) + rect(0, -36, 390, 5, INK) + "".join(rr(14 + k * 43, -110, 36, 38, 4, "#2b4a5c") + poly([(18 + k * 43, -106), (34 + k * 43, -106), (20 + k * 43, -78)], "#8fc0d0", 'opacity=".7"') for k in range(7)) + poly([(318, -112), (330, -108), (330, -72), (318, -72)], "#2b4a5c") + text(160, -39, "SCHOOL BUS", 15, INK, weight=800) + "".join(circ(x, -16, 23, "#141c22") + circ(x, -16, 10, "#b9c4ca") for x in (70, 330)) + circ(388, -44, 6, "#fff6d0")
    b += put(bus, 330, g + 74, 1)
    for _ in range(420):
        t = rng.random()
        b += ell(rng.uniform(0, W), g + 96 + (H - g - 90) * t, 3 + 6 * t, 2 + 3 * t, rng.choice(("#ffb84a", "#df6f37", "#c04a2a", "#ffdd74")), f'opacity="{rng.uniform(.5, 1):.2f}"')
    # scissor lift at the parking lot light
    px, base = 1700, 1016
    b += line([(px + 92, base + 10), (px + 92, 470)], "#33434d", 11) + line([(px + 92, 474), (px - 10, 466)], "#33434d", 8) + rr(px - 66, 456, 70, 18, 5, "#26343d") + rect(px - 60, 473, 56, 5, "#fff6d0")
    b += rr(px - 118, base - 46, 176, 40, 6, "#2f6fb0") + "".join(circ(px - 90 + k * 118, base - 2, 19, "#141c22") + circ(px - 90 + k * 118, base - 2, 8, "#8da1b0") for k in (0, 1))
    n, lo, hi = 5, base - 48, 706
    for k in range(n):
        ya, yb = lo - (lo - hi) * k / n, lo - (lo - hi) * (k + 1) / n
        b += line([(px - 98, ya), (px + 38, yb)], "#1d4c7c", 8) + line([(px + 38, ya), (px - 98, yb)], "#3f86c8", 8)
    b += person(px - 48, hi - 8, 216, "up", 1, "#22384a", VEST, light=-1)
    b += rect(px - 122, hi - 12, 184, 14, "#2f6fb0") + "".join(line([(x, hi - 12), (x, hi - 100)], "#ffc531", 5) for x in (px - 118, px - 30, px + 58)) + "".join(line([(px - 120, hi - y), (px + 60, hi - y)], "#ffc531", 5) for y in (100, 56))
    return b + "".join(poly([(x - 15, base + 18), (x + 15, base + 18), (x + 3, base - 32), (x - 3, base - 32)], "#f0702a") + rect(x - 9, base - 12, 18, 8, "#fff") for x in (1500, 1880)) + fade(940, H, "#173021", .55, "v")


def care():
    """Golden evening at a long-term care home; the porch light goes back on before dark."""
    rng, g = random.Random(305), 850
    b = sky((0, "#2f3f72"), (.32, "#7a6a9c"), (.55, "#dd9a9a"), (.72, "#ffcf97"), (.8, "#ffe7bd")) + stars(rng, 40, 200, .5)
    b += glow(240, 760, 900, "#ffedbe", .95, 380) + glow(240, 756, 110, "#fffbe8", 1) + clouds("c1", "0.0017 0.011", 35, "#ffc0a4", 200, 720, .85) + clouds("c2", "0.0013 0.009", 4, "#4a4a80", 0, 380, .6)
    far = ridge(rng, 800, 44, .8)
    b += land(far, "#b58a94") + "".join(circ(x, at(far, min(max(x, 0), W)) + 4, rng.uniform(8, 18), "#a97f8c") for x in range(-10, W, 12))
    green = ("#2a3d3c", "#3a5244", "#5b6d46", "#8b8748", "#c9a659")
    for x, h in ((610, 330), (1880, 400), (60, 260)):
        b += leafy(rng, x, g + 6, h, green, n=120)
    wall, roof, trim = grad((0, "#e9c9a4"), (1, "#b98d78")), "#4b3d5a", "#fff1dc"
    b += rect(740, 560, 1080, g - 560, wall) + "".join(line([(740, y), (1820, y)], "#93695e", 1, 'opacity=".3"') for y in range(572, g, 11))
    b += poly([(706, 566), (786, 440), (1774, 440), (1854, 566)], roof) + "".join(line([(706 + k * 13, 566 - k * 20.6), (1854 - k * 13, 566 - k * 20.6)], "#3a2f49", 1.6, 'opacity=".6"') for k in range(1, 6)) + rect(700, 562, 1160, 9, trim)
    for x in (860, 1240, 1620):  # gables
        b += rect(x - 72, 470, 144, 100, wall) + poly([(x - 100, 486), (x, 378), (x + 100, 486)], roof) + line([(x - 100, 488), (x, 380), (x + 100, 488)], trim, 6) + rect(x - 33, 488, 66, 66, trim) + rect(x - 28, 493, 56, 56, "#ffe1a0") + rect(x - 2, 493, 4, 56, trim) + glow(x, 520, 100, "#ffd38a", .55)
    b += rect(1500, 388, 34, 62, "#8f5a50") + rect(1494, 382, 46, 10, "#6b4240")
    for x in (770, 850, 1642, 1732):
        b += rect(x - 5, 602, 64, 82, trim) + rect(x, 607, 54, 72, rng.choice(("#ffe1a0", "#ffd38a"))) + rect(x + 25, 607, 4, 72, trim) + rect(x, 641, 54, 4, trim) + glow(x + 27, 640, 100, "#ffd38a", .5) + rect(x - 8, 684, 70, 12, "#6d8a52") + "".join(circ(x - 4 + k * 9, 683, 6, rng.choice(("#e9607a", "#ffd0dc", "#f6b04a"))) for k in range(8))
    # covered porch
    b += rect(930, 640, 660, g - 640, grad((0, "#a97763"), (1, "#7d5752"))) + glow(1260, 740, 420, "#ffcf7a", .75, 150)
    b += "".join(rect(x - 5, 690, 84, 98, trim) + rect(x, 695, 74, 88, "#ffe7b4") + rect(x + 35, 695, 4, 88, trim) for x in (966, 1080, 1420)) + rect(1210, 680, 124, 162, trim) + rect(1218, 688, 52, 154, "#7a4a3c") + rect(1274, 688, 52, 154, "#7a4a3c") + rect(1226, 700, 36, 66, "#ffe7b4") + rect(1282, 700, 36, 66, "#ffe7b4")
    b += poly([(900, 650), (944, 600), (1576, 600), (1620, 650)], "#594866") + rect(896, 646, 728, 13, trim)
    b += rr(1178, 660, 190, 22, 4, "#3c5a4a") + text(1273, 677, "LONG TERM CARE", 17, "#fff1dc")
    b += rect(0, g, W, H - g, grad((0, "#8f9455"), (.3, "#5f7345"), (1, "#22362f"))) + rect(906, g - 12, 708, 26, "#c9ab92") + rect(906, g + 12, 708, 6, "#6d5149")
    b += poly([(1200, g + 18), (1350, g + 18), (1500, H), (900, H)], "#d9c2a4") + glow(1260, g + 60, 420, "#ffd38a", .5, 80)
    b += "".join(rect(x - 8, 658, 16, g - 666, trim) + rect(x - 13, 656, 26, 9, trim) + rect(x - 13, g - 24, 26, 12, trim) for x in (922, 1162, 1382, 1598))
    b += "".join(line([(a, g - y), (z, g - y)], trim, 5) for a, z in ((922, 1162), (1382, 1598)) for y in (72, 26)) + "".join(line([(x, g - 72), (x, g - 24)], trim, 2.6) for a, z in ((922, 1162), (1382, 1598)) for x in range(a + 14, z, 15))
    # hedge, flowers and path lights
    for x in range(700, 1860, 15):
        if not 1170 < x < 1376:
            b += circ(x, g + 24 + rng.uniform(-4, 4), rng.uniform(14, 21), rng.choice(("#3a5244", "#456149", "#567048")))
    b += "".join(circ(rng.choice((rng.uniform(700, 1150), rng.uniform(1396, 1850))), g + rng.uniform(26, 50), rng.uniform(3, 6), rng.choice(("#e9607a", "#ffd0dc", "#f6b04a", "#ffffff", "#b58ae0"))) for _ in range(240))
    for t in (.16, .5, .95):
        for s in (-1, 1):
            x = (1275 - 75 * t) + s * (92 + 225 * t)
            y = g + 30 + 165 * t
            b += line([(x, y), (x, y - 30 - 34 * t)], "#1d2433", 4) + glow(x, y - 32 - 34 * t, 60 + 60 * t, "#ffe2a3", .95) + rr(x - 6 - 4 * t, y - 38 - 38 * t, 12 + 8 * t, 9, 3, "#1d2433")
    # a resident and a nurse in the garden
    wx, wy = 652, g + 126
    b += person(wx - 76, wy + 4, 208, "work", 1, "#3a7f93", "#4fa3b5", None, "#ffe0b0")
    b += person(wx + 6, wy - 14, 200, "sit", 1, "#5b4a78", "#8c6bb0", None, "#ffe0b0")
    b += circ(wx + 2, wy - 34, 36, "none", 'stroke="#141b28" stroke-width="6"') + circ(wx + 2, wy - 34, 5, "#141b28") + "".join(line([(wx + 2, wy - 34), (wx + 2 + 34 * cos(a), wy - 34 + 34 * sin(a))], "#5a6476", 1.6) for a in [k * pi / 5 for k in range(10)]) + circ(wx + 58, wy - 12, 12, "none", 'stroke="#141b28" stroke-width="5"')
    b += line([(wx - 30, wy - 132), (wx - 18, wy - 60), (wx + 38, wy - 56), (wx + 60, wy - 16)], "#26304a", 6) + line([(wx - 30, wy - 132), (wx - 46, wy - 136)], "#26304a", 6)
    # the electrician at the porch lantern
    b += stepladder(1482, g + 74, 128, "#e07a26", "#7c4a2a") + person(1468, g + 74 - 55, 200, "ladder", 1, "#2b3650", VEST, light=-1)
    b += line([(1504, 658), (1504, 668)], "#1d2433", 5) + rr(1490, 666, 28, 34, 4, "#1d2433") + rect(1495, 671, 18, 24, "#fff6d0") + glow(1504, 684, 200, "#ffe2a3", .95)
    return b + fade(930, H, "#131f2c", .6, "v")


def breaker(x, y, s, body, edge):
    o = rr(x - 74 * s, y - 118 * s, 148 * s, 44 * s, 20 * s, body) + "".join(line([(x + k * s, y - 80 * s), (x + k * 1.15 * s, y)], edge, 7 * s) for k in (-48, 48)) + rect(x - 24 * s, y - 74 * s, 48 * s, 60 * s, edge) + rect(x - 16 * s, y - 64 * s, 12 * s, 10 * s, "#5fe3a1")
    tops = []
    for k in (-1, 1):
        bx = x + k * 44 * s
        o += put(bushing(0, 0, 104 * s, edge), bx, y - 112 * s, 1, k * 20)
        tops.append((bx + k * sin(20 * pi / 180) * 104 * s, y - 112 * s - cos(20 * pi / 180) * 104 * s))
    return o, tops


def switchyard():
    """Cold blue morning and fresh snow in the switchyard."""
    rng, g = random.Random(306), 860
    b = sky((0, "#2b4f78"), (.35, "#6590b4"), (.6, "#b4cede"), (.78, "#f7e3dc")) + glow(420, 790, 820, "#fff3e2", .95, 300) + glow(420, 780, 90, "#ffffff", 1)
    b += clouds("c1", "0.0016 0.009", 66, "#e9f1f7", 60, 640, .85) + clouds("c2", "0.002 0.012", 13, "#456c92", 0, 360, .6)
    far = ridge(rng, 818, 46, .8)
    b += land(far, "#9db8ca") + forest(rng, far, 8, 24, "#8dabbf", 8)
    prev = None
    for x, h in ((240, 130), (420, 200), (690, 320)):
        t, ends = lattice(x, 846, h, "#7f9db3" if h < 300 else "#64859e", .9)
        b += t + ("".join(line(sag(p, q, 20), "#7f9db3", 1.3) for p, q in zip(prev, ends)) if prev else "")
        prev = ends
    g2, h2 = gantry(860, g, 1130, 340, "#5d7c94", 4)
    b += "".join(line(sag(p, q, 26), "#5d7c94", 1.5) for p, q in zip(prev, h2)) + g2 + "".join(line(sag(p, q, 9), "#5d7c94", 1.6) for p, q in zip(h2, h2[1:]))
    g1, h1 = gantry(1000, g + 30, 1100, 560, "#23405a", 2)
    b += g1
    top = g + 30 - 560
    b += line([(1000, top - 4), (W, top - 4)], "#f6fbff", 5) + rect(0, g + 6, W, H, grad((0, "#e4eef5"), (.4, "#a9c3d6"), (1, "#456583")))
    t1, p1 = transformer(1180, g + 60, 1.12, "#345674", "#213f5a")
    b += "".join(line(sag(h, p, -12), "#23405a", 2.4) for h, p in zip(h1[:3], p1)) + t1
    b += rect(1180 - 160, g + 60 - 186, 320, 9, "#f6fbff") + rr(1112, g + 60 - 268, 192, 9, 4, "#f6fbff")
    tops = []
    for x in (1500, 1648, 1796):
        o, t = breaker(x, g + 74, .92, "#4a6f8d", "#213f5a")
        b += o + rr(x - 62, g + 74 - 115, 124, 8, 4, "#f6fbff")
        tops.append(t)
    b += "".join(line(sag(h1[3 + i], t[0], -16), "#23405a", 2.2) + line(sag(t[1], (t[1][0] + 46, top + 22), 10), "#23405a", 2) for i, t in enumerate(tops))
    b += "".join(line(sag(q, p[0], 16), "#23405a", 2.2) for q, p in zip([p1[2]], tops))
    # bucket truck: outriggers, boom and a worker at the bus
    tx, ty = 640, g + 130
    b += ell(tx + 150, ty + 8, 300, 18, "#38577a", 'opacity=".4"') + rr(tx, ty - 96, 250, 62, 6, "#f2f6f8") + rect(tx, ty - 60, 250, 9, "#f0702a") + poly([(tx + 250, ty - 150), (tx + 322, ty - 150), (tx + 352, ty - 98), (tx + 372, ty - 92), (tx + 372, ty - 34), (tx + 250, ty - 34)], "#f2f6f8") + poly([(tx + 262, ty - 140), (tx + 316, ty - 140), (tx + 338, ty - 98), (tx + 262, ty - 98)], "#2b4a63") + rect(tx - 10, ty - 38, 386, 12, "#1d2f40")
    b += "".join(circ(x, ty - 16, 29, "#121c26") + circ(x, ty - 16, 13, "#aebdc8") for x in (tx + 56, tx + 122, tx + 318)) + "".join(line([(x, ty - 40), (x, ty + 8)], "#e0a021", 9) + rect(x - 20, ty + 6, 40, 7, "#1d2f40") for x in (tx - 4, tx + 214)) + "".join(rect(tx + 10 + k * 60, ty - 90, 52, 26, "#d9e3e9") for k in range(4))
    j0, j1, j2 = (tx + 150, ty - 112), (tx + 40, ty - 370), (tx + 356, ty - 470)
    b += rr(tx + 118, ty - 122, 64, 28, 5, "#e0a021") + line([j0, j1], "#c98a17", 25) + line([j0, j1], "#f2b533", 15) + line([j1, j2], "#c98a17", 19) + line([j1, j2], "#f7c65a", 10) + circ(*j1, 17, "#1d2f40") + line([(j2[0] - 96, j2[1] + 31), j2], "#f6fbff", 13)
    b += person(j2[0] + 30, j2[1] + 48, 170, "up", 1, "#2b4258", VEST, light=-1, rim="#fff3e2") + rr(j2[0] - 8, j2[1] - 36, 80, 92, 8, "#f7c65a") + rect(j2[0] - 8, j2[1] + 6, 80, 8, "#c98a17")
    b += person(1080, g + 156, 182, "stand", -1, "#2b4258", "#d8e34a", light=-1, rim="#fff3e2")
    b += "".join(line([(x, g + 168), (x, g + 120)], "#f0702a", 5) for x in range(1370, W + 60, 130)) + "".join(d(f"M{x} {g + 126}Q{x + 65} {g + 146} {x + 130} {g + 126}", "#ffc531", 4, 'stroke-dasharray="16 9"') for x in range(1370, W + 60, 130))
    drift = ridge(rng, 1030, 40, .4, 16)
    b += land(drift, grad((0, "#dfeaf3"), (1, "#6f91ae"))) + forest(rng, drift, 40, 92, "#3a5a76", 34, -20, 330)
    for _ in range(620):
        r = 1 + 3.6 * rng.random() ** 3
        b += circ(rng.uniform(0, W), rng.uniform(0, H), r, "#fff", f'opacity="{rng.uniform(.35, .95):.2f}"')
    return b + fade(980, H, "#23405a", .5, "v")


def mine():
    """Last sun on the headframe, work lights on the level below."""
    rng, g = random.Random(307), 452
    b = sky((0, "#2a1f45"), (.14, "#6d3553"), (.28, "#d0583f"), (.38, "#ff9f45"), (.43, "#ffd07a")) + stars(rng, 60, 120, .6)
    b += glow(560, 440, 900, "#ffd98d", .95, 220) + glow(560, 434, 84, "#fff4cf", 1) + clouds("c1", "0.0018 0.014", 23, "#ff7a4a", 60, 420, .9) + clouds("c2", "0.0014 0.012", 5, "#3b2448", 0, 250, .8)
    far = ridge(rng, 428, 34, .8)
    b += land(far, "#8a4a52", g + 20) + forest(rng, far, 6, 16, "#7c424d", 8)
    dk, hx = "#24172c", 1330
    # headframe with its sheave wheels, hoist ropes, hoist house and conveyor
    b += "".join(line([(hx + s * 62, g + 4), (hx + s * 34, 120)], dk, 11) for s in (-1, 1))
    for k in range(7):
        ya, yb = g - (g - 120) * k / 7, g - (g - 120) * (k + 1) / 7
        wa, wb = 62 - 28 * k / 7, 62 - 28 * (k + 1) / 7
        b += line([(hx - wa, ya), (hx + wb, yb)], dk, 4.5) + line([(hx + wa, ya), (hx - wb, yb)], dk, 4.5) + line([(hx - wb, yb), (hx + wb, yb)], dk, 5)
    b += line([(hx + 34, 130), (hx + 220, g)], dk, 12) + line([(hx + 90, 210), (hx + 52, 210)], dk, 6) + line([(hx + 150, 316), (hx + 50, 316)], dk, 6)
    b += rect(hx - 60, 108, 122, 14, dk) + "".join(circ(hx + s, 84, 30, "none", f'stroke="{dk}" stroke-width="7"') + "".join(line([(hx + s - 28 * cos(a), 84 - 28 * sin(a)), (hx + s + 28 * cos(a), 84 + 28 * sin(a))], dk, 2.6) for a in (0, .8, 1.57, 2.36)) for s in (-24, 26)) + rect(hx - 74, 44, 150, 9, dk) + poly([(hx - 82, 46), (hx, 18), (hx + 84, 46)], dk) + "".join(line([(x, 48), (x, 110)], dk, 5) for x in (hx - 68, hx + 70))
    b += glow(hx, 16, 40, "#ff5a4a", 1) + circ(hx, 16, 4, "#ffd3c9") + line([(hx + 40, 66), (hx + 318, 372)], dk, 2.4) + line([(hx - 10, 60), (hx + 318, 366)], dk, 2.4)
    b += rect(hx + 270, 350, 210, g - 340, dk) + poly([(hx + 256, 354), (hx + 375, 306), (hx + 494, 354)], "#1a1022") + windows(hx + 290, 378, 6, 1, 20, 26, 30, 40, rng, 1) + glow(hx + 375, 392, 170, "#ffc868", .6, 60)
    b += line([(hx - 40, 262), (hx - 330, 424)], dk, 17) + "".join(line([(x, g), (x, 262 + (hx - 40 - x) * .56)], dk, 6) for x in (hx - 130, hx - 230)) + poly([(hx - 470, g + 4), (hx - 336, 400), (hx - 214, g + 4)], "#3a2433")
    b += "".join(lamp_post(x, g + 4, 90, dk, side=s) for x, s in ((820, 1), (1130, -1)))
    # rock
    rock = [(x, g + rng.uniform(-3, 5)) for x in range(0, W + 1, 12)]
    b += land(rock, grad((0, "#3d2a30"), (.18, "#2b2430"), (1, "#0d1019")))
    for _ in range(520):
        x, y, s = rng.uniform(0, W), rng.uniform(g + 24, H), rng.uniform(16, 74)
        b += poly([(x + s * cos(a) * rng.uniform(.6, 1), y + s * .42 * sin(a) * rng.uniform(.6, 1)) for a in [k * pi / 3 for k in range(6)]], rng.choice(("#46323a", "#1a1a26", "#3a3340", "#54393a")), f'opacity="{rng.uniform(.12, .4):.2f}"')
    for y0 in (560, 640):
        vein = [(x, y0 + 34 * sin(x / 260 + y0) + rng.uniform(-5, 5) - x * .03) for x in range(0, W + 1, 26)]
        b += line(vein, "#c98a3a", 3.2, 'opacity=".45"') + line([(x, y + 7) for x, y in vein], "#8c5a34", 2, 'opacity=".4"')

    def drift(top, base, x0, x1):
        roof = [(x, top + rng.uniform(-9, 9)) for x in range(x0, x1 + 1, 26)]
        floor = [(x, base + rng.uniform(-3, 4)) for x in range(x0, x1 + 1, 26)]
        return poly(roof + floor[::-1], grad((0, "#5b4334"), (.5, "#7a5a3f"), (1, "#3a2c28")), 'stroke="#15121b" stroke-width="7"')
    b += rect(hx - 48, g - 4, 96, H - g, "#120f18") + "".join(rect(hx - 48, y, 96, 6, "#4a3a3a") for y in range(g + 30, H, 54)) + "".join(line([(hx + s, g), (hx + s, H)], "#6d5a55", 4) for s in (-45, 45))
    b += drift(562, 640, 1450, W + 30) + "".join(glow(x, 580, 90, "#ffd38a", .8, 46) + circ(x, 574, 4, "#fff4cf") for x in range(1500, W, 130)) + person(1700, 640, 62, "walk", -1, lamp=True) + person(1746, 640, 62, "walk", -1, vest="#d8e34a", lamp=True)
    T, B = 716, 1010
    b += drift(T, B, 300, W + 30)
    b += "".join(line([(x, T + 2), (x, T + 16)], "#c9c2b8", 3.4) + rect(x - 8, T + 5, 16, 5, "#9c948a") for x in range(340, W, 74))  # rock bolts
    for off, c, w in ((36, "#0c0d14", 13), (54, "#c23a2e", 9), (70, "#ffc531", 6)):
        b += "".join(d(f"M{x} {T + off}Q{x + 74} {T + off + 26} {x + 148} {T + off}", c, w) for x in range(310, W, 148))
    for x in range(384, W, 296):
        b += rr(x - 26, T + 12, 52, 12, 4, "#1b1a22") + rect(x - 20, T + 23, 40, 5, "#fff6d8") + beam(x, T + 24, x, B, 130, "#ffd98d", .5) + glow(x, T + 32, 240, "#ffd38a", .8, 130)
    b += rect(hx - 48, T - 20, 96, B - T + 30, "#17131c") + rr(hx - 42, B - 208, 84, 206, 4, "#8a7a4a") + "".join(line([(hx - 36 + k * 12, B - 198), (hx - 36 + k * 12, B - 8)], "#4a4028", 3) for k in range(7)) + line([(hx, B - 208), (hx, g - 300)], "#8d8078", 3)
    # power centre and the crew
    b += rr(836, B - 186, 262, 186, 6, "#2f5f8a", 'stroke="#12283c" stroke-width="5"') + "".join(rr(850 + k * 82, B - 170, 70, 136, 4, "#3f7cb0" if k != 2 else "#0f1a24") for k in range(3)) + "".join(rect(862 + k * 82, B - 154, 46, 24, "#0f1f29") + rect(867 + k * 82, B - 149, 26, 13, "#5fe3a1") for k in range(2)) + rr(858, B - 98, 54, 36, 3, "#ffc531") + poly([(884, B - 94), (874, B - 78), (884, B - 78), (880, B - 65), (896, B - 83), (886, B - 83), (891, B - 94)], INK) + rect(826, B - 8, 282, 12, "#14161f")
    b += "".join(rect(1022, B - 160 + k * 24, 52, 16, "#5a6a76") + rect(1062, B - 156 + k * 24, 8, 8, ("#5fe3a1", "#ffb84a", "#5fe3a1", "#5fe3a1", "#ff6b5e")[k]) for k in range(5)) + rr(1098, B - 172, 12, 140, 3, "#3f7cb0")
    b += d(f"M846 {B - 6}C760 {B + 6} 700 {B - 20} 640 {B - 2}S480 {B - 14} 300 {B - 4}", "#0c0d14", 12) + d(f"M846 {B - 6}C760 {B + 6} 700 {B - 20} 640 {B - 2}S480 {B - 14} 300 {B - 4}", "#d9572f", 6)
    b += person(1160, B, 190, "work", -1, "#2a2f44", VEST, lamp=True, rim="#ffd98d", light=1) + person(756, B + 2, 190, "kneel", 1, "#2a2f44", "#d8e34a", lamp=True, rim="#ffd98d")
    # load-haul-dump machine
    m = poly([(0, -30), (0, -96), (60, -118), (178, -118), (196, -78), (196, -30)], "#e0a021") + rect(64, -150, 74, 36, "#1b2028") + rect(58, -156, 88, 9, "#c98a17") + poly([(196, -92), (268, -70), (300, -86), (392, -20), (296, -10), (270, -34), (196, -44)], "#c98a17") + poly([(300, -88), (404, -60), (410, -6), (296, -6)], "#7d6a5a") + "".join(circ(x, -34, 38, "#12131a") + circ(x, -34, 17, "#c98a17") for x in (52, 236)) + rect(6, -86, 40, 6, "#8c5f12") + rect(6, -72, 40, 6, "#8c5f12")
    b += put(m, 1470, B + 4, 1.02) + glow(1690, B - 86, 60, "#fff6d8", 1) + beam(1694, B - 86, 1960, B - 60, 90, "#fff1c4", .55)
    return b + fade(1000, H, "#07080f", .85, "v")


def dish(size, face, back, edge, feed="#dfeaf2"):
    """Reflector pointing straight up, drawn about the middle of its rim. put() turns it."""
    r, e = size, size * .3
    o = f'<path d="M{f(-r)} 0C{f(-r * .72)} {f(r * .62)} {f(r * .72)} {f(r * .62)} {f(r)} 0Z" fill="{back}"/>'
    o += "".join(d(f"M{f(k * r)} 0Q{f(k * r * .55)} {f(r * .34)} {f(k * r * .16)} {f(r * .46)}", edge, r * .012, 'opacity=".7"') for k in (-.8, -.5, -.2, .2, .5, .8))
    o += rr(-r * .2, r * .4, r * .4, r * .16, 6, edge)
    o += ell(0, 0, r, e, face, f'stroke="{edge}" stroke-width="{f(r * .016)}"') + "".join(line([(0, e * .12), (r * cos(a), e * sin(a))], edge, r * .005, 'opacity=".5"') for a in [k * pi / 9 for k in range(18)]) + "".join(ell(0, e * .05 * (1 - k), r * k, e * k, "none", f'stroke="{edge}" stroke-width="{f(r * .005)}" opacity=".45"') for k in (.35, .68))
    tip = -r * .74
    o += "".join(line([(r * .86 * cos(a), e * .86 * sin(a)), (0, tip)], feed, r * .016) for a in (.35, 2.5, 4.5)) + rr(-r * .055, tip - r * .1, r * .11, r * .17, r * .02, feed) + ell(0, tip + r * .07, r * .09, r * .03, edge)
    return o


def satellite():
    """A clear night at the earth station, with the galaxy overhead."""
    rng, g = random.Random(308), 838
    b = sky((0, "#040a1c"), (.35, "#0b1f42"), (.6, "#164a68"), (.76, "#2f8a86"), (.8, "#8fd0a8"))
    b += put(clouds("mw", "0.004 0.012", 19, "#a9b6ff", 100, 620, .55, 3.4, -1.45, 6) + clouds("mw2", "0.006 0.02", 3, "#ffc9a8", 230, 500, .4, 3.4, -1.6, 6), -330, 560, 1.35, -27)
    b += stars(rng, 1300, 830, 1)
    for _ in range(620):  # denser along the galaxy
        t, s = rng.random(), rng.gauss(0, 74)
        b += circ(-60 + 1700 * t + s * .45, 850 - 860 * t + s, .4 + 1.3 * rng.random() ** 3, rng.choice(("#fff", "#cfdcff", "#ffe3c9")), f'opacity="{rng.uniform(.3, .95):.2f}"')
    b += line([(300, 150), (520, 236)], "#ffffff", 2, 'opacity=".8" stroke-linecap="round"') + glow(522, 237, 16, "#fff", 1)
    far = ridge(rng, 806, 60, 1)
    b += land(far, "#14444f") + forest(rng, far, 8, 24, "#10383f", 8) + rect(0, g, W, H - g, grad((0, "#1c4a4e"), (.4, "#0e2a35"), (1, "#050f19")))
    face, back, edge = grad((0, "#e9f3fa"), (.5, "#9fb9cc"), (1, "#46657f"), x=1, y=.3), grad((0, "#5f7f98"), (1, "#1a3148"), x=1, y=0), "#1d374e"
    for x, y, s in ((820, g + 4, 84), (1060, g + 14, 128)):
        b += poly([(x - s * .2, y), (x - s * .1, y - s * .95), (x + s * .1, y - s * .95), (x + s * .2, y)], "#2b4860") + put(dish(s, face, back, edge), x - s * .12, y - s * 1.5, 1, -34) + glow(x, y - s * .2, s * 1.2, "#ffd38a", .35, s * .4)
    # equipment shelter
    b += rect(1724, g - 86, 190, 126, grad((0, "#4b6c80"), (1, "#22394b"))) + rect(1714, g - 98, 206, 14, "#14283a") + rect(1746, g - 58, 50, 98, "#ffe2a3") + rect(1752, g - 50, 38, 90, "#2a2f38") + "".join(rect(1756, g - 46 + k * 11, 30, 7, "#152c3c") + circ(1782, g - 42 + k * 11, 1.8, rng.choice(("#5fe3a1", "#6cc7ff", "#ffb84a"))) for k in range(7)) + glow(1770, g, 260, "#ffd38a", .85, 130) + rr(1826, g - 52, 62, 40, 3, "#1b3042") + "".join(rect(1831, g - 47 + k * 7, 52, 3, "#4b6c80") for k in range(5))
    X, Y = 1400, g + 110
    b += ell(X, Y + 6, 230, 22, "#03090f", 'opacity=".6"') + rect(X - 130, Y - 20, 260, 26, "#7f8f96") + rect(X - 130, Y - 20, 260, 5, "#b9c7cd")
    b += poly([(X - 84, Y - 20), (X - 50, Y - 250), (X + 50, Y - 250), (X + 84, Y - 20)], grad((0, "#dfe9ef"), (.4, "#8fa7b8"), (1, "#2d4a61"), x=1, y=0)) + rr(X - 74, Y - 300, 148, 56, 8, "#3c5a72") + rect(X - 24, Y - 120, 48, 100, "#33506a") + circ(X + 14, Y - 68, 3, "#dfe9ef")
    b += put(dish(330, face, back, edge), X - 62, Y - 476, 1, -34)
    b += rect(X + 40, Y - 262, 190, 9, "#ffc531") + "".join(line([(x, Y - 262), (x, Y - 330)], "#ffc531", 4) for x in (X + 80, X + 154, X + 228)) + line([(X + 80, Y - 330), (X + 228, Y - 330)], "#ffc531", 4) + line([(X + 80, Y - 296), (X + 228, Y - 296)], "#ffc531", 3) + ladder(X + 206, Y + 2, 262, 32, "#ffc531") + line([(X + 214, Y - 254), (X + 70, Y - 170)], "#7f8f96", 5)
    b += person(X + 146, Y - 262, 150, "work", -1, "#1b2c3f", VEST, lamp=True, rim="#cfe4ff", light=1) + rr(X + 74, Y - 372, 36, 50, 4, "#5b7a90") + rect(X + 80, Y - 366, 24, 15, "#5fe3a1")
    b += person(X - 210, Y + 22, 176, "work", -1, "#1b2c3f", "#d8e34a", lamp=True, rim="#cfe4ff", light=1) + rr(X - 290, Y - 88, 48, 34, 3, "#0d1a26") + rect(X - 286, Y - 84, 40, 25, "#6cc7ff") + glow(X - 266, Y - 72, 80, "#6cc7ff", .7)
    b += d(f"M{X + 84} {Y - 6}C1560 {Y + 30} 1640 {Y - 40} 1740 {g + 36}", "#050d16", 9)
    front = ridge(rng, 1046, 46, 2)
    return b + land(front, "#040c15") + forest(rng, front, 50, 126, "#040c15", 28, -20, 520) + forest(rng, front, 30, 70, "#040c15", 30, 1560)


def winery():
    """Harvest sunset over the rows, with the patio lights going up."""
    rng, hz = random.Random(309), 640
    b = sky((0, "#3a2a5e"), (.25, "#8a4a78"), (.43, "#e87a5c"), (.56, "#ffbd62"), (.62, "#ffe5a0"))
    b += glow(640, 600, 900, "#fff0b8", .95, 360) + glow(640, 590, 100, "#fffbe4", 1) + clouds("c1", "0.0017 0.012", 58, "#ffa267", 120, 560, .9) + clouds("c2", "0.0013 0.009", 31, "#4a2f68", 0, 340, .75)
    for base, h, c in ((590, 74, "#c07a72"), (622, 56, "#96606a")):
        hill = ridge(rng, base, h, .5)
        b += land(hill, c) + "".join(circ(x, at(hill, min(max(x, 0), W)) + 3, rng.uniform(4, 10), c) for x in range(-10, W, 9))
    b += rect(0, hz, W, H - hz, grad((0, "#b98a4a"), (.3, "#7c6a3a"), (1, "#2c2c26"))) + glow(640, hz + 6, 700, "#ffe0a0", .7, 60)
    # vine rows run to a point under the sun, far to near
    vx, vy = 640, hz - 16
    green = ("#2d3a26", "#46562c", "#66702f", "#98893a", "#d6ab4a")
    marks = []
    for i in range(-9, 13):
        for k in range(46):
            t = (k / 45) ** 2.6
            y = hz + 4 + (H + 70 - hz) * t
            s = (y - vy) / (H - vy)
            x = vx + (i + .5) * 330 * s
            if -120 < x < W + 120 and s > .02:
                marks.append((y, x, s, i, k))
    for y, x, s, i, k in sorted(marks):
        if x > 1000 and y < 838:
            continue
        side = 1 if x < vx else -1
        if k % 3 == 0:
            b += rect(x - 4 * s, y - 128 * s, 8 * s, 132 * s, "#4a3426")
        for _ in range(9 if s > .25 else 4):
            px, py = x + rng.uniform(-62, 62) * s, y - rng.uniform(46, 128) * s
            lit = .5 + (px - x) / (124 * s) * side + (y - 84 * s - py) / (110 * s) + rng.uniform(-.2, .2)
            b += circ(px, py, rng.uniform(13, 24) * s, green[min(4, max(0, int(lit * 5)))])
        if s > .3 and rng.random() < .75:
            gx, gy = x + rng.uniform(-36, 36) * s, y - 58 * s
            b += "".join(circ(gx + a * 7 * s, gy + c * 8 * s, 5.4 * s, rng.choice(("#5a2a66", "#7a3a80", "#43204f"))) for a, c in ((-1, 0), (0, 0), (1, 0), (-.5, 1), (.5, 1), (0, 2)))
    # stone winery, tanks and crush pad
    g = 842
    b += poly([(1010, g - 6), (W, g - 6), (W, H), (1240, H), (1120, 930)], grad((0, "#d9b88c"), (1, "#6b543f")))
    stone = grad((0, "#d9a981"), (1, "#8f6554"))
    b += rect(1250, 560, 400, g - 560, stone)
    for r in range(17):
        x = 1250 - (r % 2) * 18
        while x < 1650:
            w = rng.uniform(26, 48)
            xa, xb = max(x, 1250), min(x + w - 3, 1650)
            if xb > xa:
                b += rect(xa, 562 + r * 16.4, xb - xa, 13.6, rng.choice(("#e3b88c", "#c4937a", "#a8786a", "#d09d79")), 'opacity=".55"')
            x += w
    b += poly([(1216, 566), (1450, 416), (1684, 566)], "#4b2f44") + poly([(1276, 566), (1450, 454), (1624, 566)], "#a06f5e") + line([(1216, 568), (1450, 418), (1684, 568)], "#ffdba0", 5, 'opacity=".8"') + circ(1450, 522, 25, "#ffe7b4", 'stroke="#4b2f44" stroke-width="6"')
    b += f'<path d="M1372 {g}V690A78 78 0 0 1 1528 690V{g}Z" fill="#ffdf9a"/><path d="M1372 {g}V690A78 78 0 0 1 1528 690V{g}" fill="none" stroke="#4b2f44" stroke-width="9"/>' + "".join(circ(1412 + k * 38, y, 18, "#7a4a2c", 'stroke="#3a2318" stroke-width="3"') for y, n in ((822, 3), (790, 3), (758, 3)) for k in range(n)) + glow(1450, 750, 260, "#ffd38a", .8, 190)
    for x in (1292, 1572):
        b += f'<path d="M{x} 720V654A22 24 0 0 1 {x + 44} 654V720Z" fill="#ffe1a0" stroke="#4b2f44" stroke-width="5"/>' + glow(x + 22, 680, 90, "#ffd38a", .55)
    for x, w, top in ((1682, 78, 566), (1770, 78, 566), (1858, 78, 566)):
        b += cylinder(x, top, w, 820, "#fff0dc", "#c9aca6", "#5a4a66", 20) + "".join(rect(x, y, w, 3, "#7a6678", 'opacity=".7"') for y in (610, 690, 770)) + rr(x + 24, 730, 30, 38, 14, "#8f7a86") + "".join(line([(x + k, 818), (x + k, g)], "#4b3a50", 6) for k in (12, w - 12))
    b += line([(1680, 548), (W, 548)], "#4b3a50", 5) + line([(1680, 526), (W, 526)], "#4b3a50", 3)
    # string lights between poles, and the electrician hanging the last one
    poles = ((1106, 966, 560), (1562, 990, 560))
    b += "".join(line([(x, y), (x, t)], "#3a2632", 13) + ell(x, y + 2, 26, 6, "#1b1218", 'opacity=".5"') for x, y, t in poles)
    for a, z, drop in (((1106, 574), (1562, 574), 70), ((1562, 574), (1990, 520), 60), ((1106, 574), (1262, 600), 26)):
        wire = sag(a, z, drop)
        b += line(wire, "#2b1b26", 3.4) + "".join(line([p, (p[0], p[1] + 9)], "#2b1b26", 3) + glow(p[0], p[1] + 16, 54, "#ffd98d", .95) + circ(p[0], p[1] + 16, 6.5, "#fff6d8") for p in wire[2:-1:3])
    b += ladder(1040, 978, 330, 44, "#e8c04a", 46) + person(1048, 978 - 172, 232, "climb", 1, "#3a2c44", VEST, light=-1, rim="#ffe0a0") + rr(1130, 940, 62, 36, 5, "#c23a2e") + d("M1142 940V926H1180V940", "#8c2820", 5)
    b += person(1690, 1000, 214, "stand", -1, "#4a3550", "#8c4a5c", None, "#ffe0a0") + "".join(rr(x, y - 58, 92, 58, 20, "#7a4a2c", 'stroke="#3a2318" stroke-width="3"') + "".join(rect(x + k, y - 58, 5, 58, "#3a2318") for k in (18, 66)) for x, y in ((1766, 1004), (1866, 1004), (1816, 946)))
    return b + fade(960, H, "#1a1218", .7, "v")


def solar():
    """High summer light over the arrays, with turbines behind."""
    rng, hz = random.Random(310), 600
    b = sky((0, "#0f5c9c"), (.3, "#3c96c9"), (.5, "#a4dbe4"), (.56, "#e4f4e6")) + glow(1500, 150, 620, "#fffbe0", .95) + circ(1500, 150, 44, "#fffef2")
    b += clouds("c1", "0.0026 0.009", 88, "#ffffff", 190, 600, .95, 3.8, -1.75) + clouds("c2", "0.0016 0.01", 14, "#ffffff", 0, 330, .45)
    for base, h, c in ((584, 44, "#7fb3a8"), (602, 26, "#5f9a80")):
        hill = ridge(rng, base, h, .5)
        b += land(hill, c) + "".join(circ(x, at(hill, min(max(x, 0), W)) + 3, rng.uniform(4, 10), c) for x in range(-10, W, 9))
    for x, y, h, a in ((250, 602, 270, .4), (520, 598, 190, 1.2), (800, 596, 150, .1), (1010, 594, 122, .8), (1790, 600, 210, 1.7)):
        b += poly([(x - h * .02, y), (x + h * .02, y), (x + h * .011, y - h), (x - h * .011, y - h)], "#f4f9fa")
        for k in range(3):
            q = a + k * 2 * pi / 3
            b += poly([(x + h * .018 * cos(q + 1.57), y - h + h * .018 * sin(q + 1.57)), (x + h * .16 * cos(q) + h * .024 * cos(q + 1.57), y - h + h * .16 * sin(q) + h * .024 * sin(q + 1.57)), (x + h * .56 * cos(q), y - h + h * .56 * sin(q)), (x - h * .01 * cos(q + 1.57), y - h - h * .01 * sin(q + 1.57))], "#ffffff")
        b += circ(x, y - h, h * .025, "#cfdde2")
    b += rect(0, hz, W, H - hz, grad((0, "#9cc46a"), (.3, "#6ea04c"), (1, "#2f5a34")))
    # rows of tilted panels, far to near
    rows = [(hz + 14 + 410 * (k / 7) ** 1.7, .16 + .95 * (k / 7) ** 1.5) for k in range(8)]
    for n, (y, s) in enumerate(rows):
        x = -60 - rng.uniform(0, 120) * s
        stop = W + 60 if n < 6 else 1090 if n == 6 else 800
        b += poly([(x, y + 8 * s), (stop, y + 8 * s), (stop, y + 46 * s), (x - 30 * s, y + 46 * s)], "#1d3f2a", 'opacity=".45"')
        while x < stop:
            w, lean, hh = 236 * s, 34 * s, 122 * s
            b += line([(x + w * .25, y), (x + w * .25, y + 34 * s)], "#7c8d94", 7 * s) + line([(x + w * .8, y - 40 * s), (x + w * .8, y + 34 * s)], "#7c8d94", 7 * s)
            quad = lambda u, v: (x + w * u + lean * v, y + 6 * s - hh * v)
            b += poly([quad(0, 0), quad(1, 0), quad(1, 1), quad(0, 1)], grad((0, "#5fb0dc"), (.45, "#1d5a94"), (1, "#0d2f5c")), f'stroke="#e6eef2" stroke-width="{f(3.4 * s)}"')
            if s > .2:
                b += "".join(line([quad(u / 8, 0), quad(u / 8, 1)], "#cfe3ee", (2.6 if u % 4 == 0 else .9) * s, 'opacity=".8"') for u in range(1, 8)) + "".join(line([quad(0, v / 6), quad(1, v / 6)], "#cfe3ee", .9 * s, 'opacity=".6"') for v in range(1, 6))
                b += poly([quad(.12, 0), quad(.3, 0), quad(.62, 1), quad(.44, 1)], "#ffffff", 'opacity=".16"')
            x += w + 7 * s
    # inverter station and the crew
    X, Y = 1330, 986
    b += ell(X + 230, Y + 6, 330, 20, "#17351f", 'opacity=".55"') + rect(X - 20, Y - 14, 520, 20, "#c9cfc8") + rr(X, Y - 212, 290, 200, 5, grad((0, "#ffffff"), (1, "#b9c9cf"))) + rect(X - 6, Y - 222, 302, 13, "#8fa3ab")
    b += "".join(rr(X + 14 + k * 92, Y - 198, 82, 172, 4, "#e9f0f2", 'stroke="#9fb0b7" stroke-width="2"') + "".join(rect(X + 26 + k * 92, Y - 70 + j * 9, 58, 4, "#9fb0b7") for j in range(4)) for k in range(3)) + rect(X + 14, Y - 198, 82, 172, "#1b2a35") + "".join(rect(X + 24, Y - 186 + k * 26, 62, 17, "#4a6270") + circ(X + 78, Y - 177 + k * 26, 3.4, "#5fe3a1") for k in range(5)) + "".join(rect(X + 26 + k * 18, Y - 54, 9, 28, c) for k, c in enumerate(("#ff6b5e", "#ffc531", "#6cc7ff"))) + rect(X + 128, Y - 182, 52, 26, "#1b2a35") + text(X + 154, Y - 163, "MW", 17, "#5fe3a1")
    t, tops = transformer(X + 400, Y - 12, .56, "#5f8a6c", "#3f6a50")
    b += t + "".join(line(sag(p, (X + 330 + i * 14, Y - 300), 16), "#22303a", 3) for i, p in enumerate(tops))
    b += line([(X + 320, Y - 12), (X + 320, Y - 330)], "#6d5a48", 13) + line([(X + 270, Y - 306), (X + 390, Y - 306)], "#6d5a48", 9) + "".join(line(sag((X + 280 + k * 50, Y - 316), (2100, Y - 420 - k * 8), 30), "#22303a", 2.6) for k in range(3))
    b += person(X - 48, Y + 12, 226, "work", 1, "#25506e", VEST, light=1, rim="#ffffff", shield=True) + rr(X - 6, Y - 152, 34, 50, 5, "#ffc531") + rect(X, Y - 146, 22, 16, "#1c2b22")
    b += person(1010, 1010, 218, "kneel", -1, "#25506e", "#d8e34a", light=1, rim="#ffffff") + rr(1062, 978, 70, 36, 5, "#c23a2e") + d("M1076 978V964H1118V978", "#8c2820", 5)
    for _ in range(520):
        t = rng.random()
        x, y = rng.uniform(0, W), 1020 + 60 * t
        b += line([(x, y), (x + rng.uniform(-6, 6), y - rng.uniform(10, 26))], rng.choice(("#3f7a3c", "#4f8f45", "#2f5f34")), 2.4) + (circ(x, y - 20, 3.6, rng.choice(("#ffe27a", "#ffffff"))) if rng.random() < .14 else "")
    return b + fade(980, H, "#12301f", .55, "v")


def water():
    """Mist lifting off the clarifiers at a water treatment plant."""
    rng, g = random.Random(311), 640
    b = sky((0, "#1b4a5c"), (.3, "#4f8b95"), (.5, "#a9cdc4"), (.6, "#f6ecc4")) + glow(1420, 600, 820, "#fff4c9", .95, 330) + glow(1420, 590, 90, "#fffdf0", 1)
    b += clouds("c1", "0.0016 0.01", 41, "#eaf5ea", 120, 580, .8) + clouds("c2", "0.0013 0.009", 90, "#1f5262", 0, 330, .6)
    far = ridge(rng, 604, 48, .8)
    b += land(far, "#8fb5ad") + forest(rng, far, 8, 24, "#7fa8a2", 8)
    b += rect(0, g - 6, W, H, grad((0, "#7fa58c"), (.3, "#4f7a68"), (1, "#17363a")))
    # digesters, pump house and elevated tank
    for x, w in ((760, 170), (956, 170)):
        b += cylinder(x, 516, w, g + 6, "#8fb0ad", "#b9d0c4", "#e9ecd0", 46) + rect(x - 5, 512, w + 10, 8, "#4b6f73") + line([(x + 85, 474), (x + 85, 456)], "#4b6f73", 9)
    b += line([(845, 457), (1212, 457), (1212, 534)], "#4b6f73", 8) + rect(1170, 540, 300, 110, grad((0, "#a97f66"), (1, "#7d5b50"))) + rect(1160, 530, 320, 13, "#3d5a5f") + windows(1190, 566, 7, 1, 25, 36, 39, 40, rng, 1, frame="#5a4038") + glow(1320, 584, 240, "#ffd98d", .5, 70)
    b += "".join(line([(1730 + k, g + 4), (1730 + k * .55, 380)], "#5f8488", 8) for k in (-74, -26, 26, 74)) + "".join(line([(1730 - 74 * a, y), (1730 + 74 * b2, y2)], "#5f8488", 2.6) for a, y, b2, y2 in ((.93, 580, .72, 470), (.72, 470, .93, 580))) + f'<path d="M1630 330C1630 250 1830 250 1830 330C1830 392 1786 400 1730 402C1674 400 1630 392 1630 330Z" fill="{grad((0, "#6f959a"), (.6, "#c9dccb"), (1, "#f4f2d4"), x=1, y=0)}"/>' + text(1730, 344, "WATER", 34, "#2f5a60")
    prev = None
    for x, h in ((90, 210), (380, 150), (560, 116)):
        t, ends = lattice(x, g, h, "#6f9a9a", .9)
        b += t + ("".join(line(sag(p, q, 14), "#6f9a9a", 1.2) for p, q in zip(prev, ends)) if prev else "")
        prev = ends

    def clarifier(cx, cy, r, squash, swing):
        ry, wall = r * squash, r * .13
        o = f'<path d="M{f(cx - r)} {f(cy)}V{f(cy + wall)}A{f(r)} {f(ry)} 0 0 0 {f(cx + r)} {f(cy + wall)}V{f(cy)}Z" fill="{grad((0, "#5f7f80"), (.6, "#a9bdb0"), (1, "#d9dcc0"), x=1, y=0)}"/>'
        o += ell(cx, cy, r, ry, "#dfe6d2") + ell(cx, cy, r * .955, ry * .945, "#3c6668") + ell(cx, cy + wall * .22, r * .925, ry * .9, grad((0, "#f6efcb"), (.4, "#8fc0ba"), (1, "#2a6470")))
        o += "".join(ell(cx, cy + wall * .22, r * .925 * k, ry * .9 * k, "none", 'stroke="#eaf6ee" stroke-width="1.6" opacity=".4"') for k in (.3, .47, .64, .8)) + ell(cx, cy + 2, r * .14, ry * .16, "#4b6f73")
        ex, ey = cx + r * .98 * cos(swing), cy + ry * .98 * sin(swing)
        o += line([(cx, cy - 4), (ex, ey - 4)], "#35565c", r * .04) + "".join(line([(cx + (ex - cx) * k / 10, cy - 6 + (ey - cy) * k / 10), (cx + (ex - cx) * k / 10, cy - 6 - r * .085 + (ey - cy) * k / 10)], "#ffc531", r * .008) for k in range(11))
        return o + "".join(line([(cx, cy - 6 - r * h), (ex, ey - 6 - r * h)], "#ffc531", r * .01) for h in (.085, .045)) + rr(cx - r * .035, cy - r * .16, r * .07, r * .15, 3, "#3f7cb0")
    b += clarifier(330, 706, 250, .15, 2.6) + clarifier(1000, 712, 262, .15, .6) + clarifier(1660, 708, 250, .15, 2.4)
    b += clouds("m1", "0.0045 0.012", 15, "#ffffff", 610, 800, .85, 3.2, -1.25)
    b += clarifier(700, 880, 560, .17, .42) + clouds("m2", "0.004 0.012", 47, "#fdf8e2", 740, 960, .7, 3.2, -1.4)
    # walkway in front with pump, valve and control panel
    b += rect(0, 1010, W, 80, "#132c33") + rect(0, 1004, W, 9, "#8fa9a4")
    b += d("M1960 940H1690C1650 940 1650 1004 1650 1010", "#143a55", 48) + d("M1960 940H1690C1650 940 1650 1004 1650 1010", "#3f86c8", 38) + d("M1960 930H1690", "#a9d4ee", 6, 'opacity=".7"') + "".join(rect(x, 912, 14, 56, "#1d5a94") for x in (1712, 1840)) + line([(1780, 922), (1780, 880)], "#143a55", 9) + ell(1780, 876, 40, 9, "none", 'stroke="#c23a2e" stroke-width="8"')
    X = 1430
    b += rect(X + 14, 780, 10, 228, "#5a7378") + rect(X + 110, 780, 10, 228, "#5a7378") + rr(X, 756, 134, 180, 6, grad((0, "#dfe7e4"), (1, "#8fa5a4")), 'stroke="#35565c" stroke-width="3"') + rr(X + 14, 772, 106, 58, 4, "#0f2329") + d(f"M{X + 22} 812L{X + 40} 796L{X + 58} 806L{X + 78} 786L{X + 110} 798", "#5fe3a1", 4) + "".join(circ(X + 28 + k * 26, 854, 8, c) for k, c in enumerate(("#5fe3a1", "#ffb84a", "#ff6b5e", "#6cc7ff"))) + rr(X + 48, 882, 38, 38, 19, "#26343f") + line([(X + 67, 888), (X + 67, 902)], "#f4f6f7", 6) + d(f"M{X + 67} 936V1006", "#35565c", 9)
    b += person(X - 62, 1006, 256, "work", 1, "#1d3a4a", VEST, light=1, rim="#fff4c9") + person(1120, 1006, 248, "walk", -1, "#1d3a4a", "#d8e34a", light=1, rim="#fff4c9") + rr(1064, 896, 46, 34, 5, "#c23a2e") + line([(1076, 896), (1076, 882), (1098, 882), (1098, 896)], "#c23a2e", 4)
    b += "".join(line([(x, 1008), (x, 900)], "#ffc531", 6) for x in list(range(20, 1000, 160)))
    return b + "".join(line([(0, y), (980, y)], "#ffc531", 6) for y in (902, 952)) + fade(1000, H, "#081a20", .6, "v")


def factory():
    """Second shift on the plant floor: robots, bus duct and an open motor control centre."""
    rng, g = random.Random(312), 846
    b = rect(0, 0, W, H, grad((0, "#070f1e"), (.4, "#10253c"), (.78, "#1d3d57"), (1, "#0a1522")))
    b += rect(0, 300, W, g - 300, grad((0, "#132a42"), (1, "#28506b"))) + "".join(line([(x, 300), (x, g)], "#0d2034", 2, 'opacity=".6"') for x in range(0, W, 24))
    for x in range(30, W, 260):  # high windows with the last light outside
        b += rect(x, 330, 200, 96, grad((0, "#3f6fa6"), (1, "#f0a070"))) + "".join(rect(x + k * 50 - 2, 330, 5, 96, "#0d2034") for k in range(1, 4)) + rect(x, 376, 200, 5, "#0d2034") + rect(x - 6, 324, 212, 7, "#0d2034") + rect(x - 6, 426, 212, 7, "#0d2034")
    dk = "#081424"
    b += line([(0, 150), (W, 150)], dk, 15) + line([(0, 262), (W, 262)], dk, 12) + "".join(line([(x, 150), (x + 70, 262), (x + 140, 150)], dk, 7) for x in range(-40, W, 140))
    b += "".join(rect(x - 17, 150, 34, g - 146, dk) + line([(x - 15, 262), (x - 15, g)], "#3a6688", 3) for x in (150, 800, 1480))
    b += rect(0, 292, W, 24, "#8c3a2c") + rect(0, 292, W, 5, "#d9684a") + "".join(rr(x, 312, 46, 44, 4, "#6b2a22") + d(f"M{x + 23} 356V{y}", "#0b1726", 8) for x, y in ((560, 470), (1010, 470), (1300, 470)))
    b += rect(0, 208, W, 8, "#9fb2bd") + rect(0, 228, W, 8, "#9fb2bd") + "".join(line([(x, 208), (x, 236)], "#9fb2bd", 3) for x in range(0, W, 40)) + "".join(line([(0, 217 + k * 4), (W, 217 + k * 4)], c, 3) for k, c in enumerate(("#ffb84a", "#6cc7ff", "#e6eef2")))
    b += rect(0, g, W, H - g, grad((0, "#3a5d72"), (.25, "#23404f"), (1, "#0a1722")))
    for x in (330, 660, 980, 1310, 1660):
        b += line([(x, 262), (x, 338)], dk, 4) + poly([(x - 16, 338), (x + 16, 338), (x + 40, 376), (x - 40, 376)], "#26384a") + ell(x, 377, 40, 7, "#fffbe9") + beam(x, 372, x, g + 40, 210, "#ffe9b8", .32) + glow(x, 382, 170, "#ffe2a3", .85, 110) + glow(x, g + 50, 240, "#ffe2a3", .4, 34)
    # conveyor with car-like panels
    b += rect(400, g - 74, 700, 20, "#0c1a28") + rect(400, g - 78, 700, 6, "#ffc531") + "".join(circ(x, g - 64, 7, "#5a7382") for x in range(414, 1100, 28)) + "".join(rect(x, g - 56, 12, 66, "#0c1a28") for x in (440, 640, 860, 1060))
    for x in (450, 690, 930):
        b += f'<path d="M{x} {g - 80}V{g - 112}Q{x + 10} {g - 122} {x + 34} {g - 124}L{x + 58} {g - 160}H{x + 116}L{x + 142} {g - 122}Q{x + 164} {g - 118} {x + 164} {g - 80}Z" fill="#7f98a8" stroke="#dfeaf0" stroke-width="3"/><path d="M{x + 48} {g - 124}L{x + 64} {g - 150}H{x + 112}L{x + 130} {g - 124}Z" fill="#17303f"/>'

    def robot(x, y, s, j1, j2, j3):
        o = rr(x - 52 * s, y - 34 * s, 104 * s, 38 * s, 6, "#1b2a36") + poly([(x - 40 * s, y - 34 * s), (x + 40 * s, y - 34 * s), (x + 28 * s, y - 96 * s), (x - 28 * s, y - 96 * s)], "#c9691c")
        p = [(x, y - 96 * s), j1, j2, j3]
        for a, z, w in zip(p, p[1:], (44, 34, 20)):
            o += line([a, z], "#8c4412", w * s + 6, 'stroke-linecap="round"') + line([a, z], "#f58a2a", w * s, 'stroke-linecap="round"') + line([(a[0] - 5 * s, a[1] - 3 * s), (z[0] - 5 * s, z[1] - 3 * s)], "#ffc58a", w * s * .16, 'stroke-linecap="round"')
        return o + "".join(circ(*q, r * s, "#26343f") + circ(*q, r * s * .45, "#8da1b0") for q, r in zip(p, (30, 26, 19, 10)))
    b += robot(590, g + 26, 1, (528, g - 214), (640, g - 280), (690, g - 196)) + robot(880, g + 26, 1, (930, g - 224), (816, g - 286), (770, g - 196))
    sx, sy = 730, g - 160
    b += line([(690, g - 196), (sx - 8, sy - 6)], "#dfeaf0", 7) + line([(770, g - 196), (sx + 8, sy - 6)], "#dfeaf0", 7) + glow(sx, sy, 380, "#8cc4ff", .85) + glow(sx, sy, 90, "#ffffff", 1)
    for _ in range(120):
        a, v = rng.uniform(-2.9, -.2), rng.uniform(40, 200)
        pts = [(sx + v * cos(a) * t, sy + v * sin(a) * t + 150 * t * t) for t in (rng.uniform(.3, .6), rng.uniform(.65, 1))]
        b += line(pts, rng.choice(("#fff3c4", "#ffc868", "#ff9d45")), rng.uniform(1.2, 3), 'stroke-linecap="round"')
    b += "".join(line([(x, g + 44), (x, g - 60)], "#ffc531", 6) for x in range(340, 1180, 120)) + "".join(line([(340, g + y), (1180, g + y)], "#ffc531", 4) for y in (-58, -8, 40)) + "".join(line([(x, g + 40), (x, g - 58)], "#ffc531", 1, 'opacity=".45"') for x in range(340, 1180, 12))
    b += poly([(0, g + 96), (W, g + 96), (W, g + 108), (0, g + 108)], "#ffc531", 'opacity=".8"')
    # motor control centre
    X, T, B = 1400, g - 306, g + 72
    b += rect(X - 8, B, 450, 14, "#0a1420") + "".join(rr(X + k * 108, T, 104, B - T, 4, grad((0, "#a9bcc7"), (1, "#5f7788")), 'stroke="#16283a" stroke-width="3"') for k in range(4)) + rect(X - 4, T - 12, 440, 14, "#3f586a")
    for k in range(4):
        for j in range(4):
            x, y = X + 8 + k * 108, T + 12 + j * 90
            if (k, j) == (0, 1):
                b += rect(x, y, 88, 82, "#0f1a24") + "".join(rect(x + 10 + q * 24, y + 10, 18, 26, "#26343f") + rect(x + 14 + q * 24, y + 36, 9, 34, c) for q, c in enumerate(("#ff6b5e", "#dfeaf0", "#6cc7ff"))) + glow(x + 44, y + 40, 130, "#ffd38a", .6)
            else:
                b += rr(x, y, 88, 82, 3, "none", 'stroke="#3f586a" stroke-width="2.4"') + rr(x + 10, y + 12, 22, 36, 3, "#16283a") + rect(x + 18, y + (15 if (k + j) % 3 else 30), 6, 15, "#ff6b5e") + circ(x + 50, y + 22, 6, "#5fe3a1" if (k * 3 + j) % 4 else "#ff6b5e") + circ(x + 70, y + 22, 6, "#ffb84a") + rect(x + 42, y + 42, 36, 12, "#f4f6f7")
    b += rect(X + 202, 236, 28, T - 246, "#0b1726") + rect(X + 206, 236, 20, T - 246, "#5f7788") + rect(X + 194, T - 22, 44, 10, "#3f586a")
    b += person(X - 58, B + 34, 330, "work", 1, "#1d3044", VEST, light=1, rim="#ffe2a3", shield=True) + rr(X - 6, B - 214, 44, 66, 6, "#ffc531") + rect(X + 2, B - 206, 28, 20, "#1c2b22") + d(f"M{X + 8} {B - 148}C{X + 6} {B - 110} {X + 40} {B - 150} {X + 44} {B - 236}", "#c23a2e", 4) + d(f"M{X + 24} {B - 148}C{X + 30} {B - 118} {X + 62} {B - 150} {X + 68} {B - 226}", "#0b1726", 4)
    return b + fade(930, H, "#050b14", .7, "v")


WORK = {"nuclear": nuclear, "highrise": highrise, "hospital": hospital, "school": school, "care": care, "switchyard": switchyard,
        "mine": mine, "satellite": satellite, "winery": winery, "solar": solar, "water": water, "factory": factory}


def draw(name):
    DEFS.clear()
    body = WORK[name]()
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{"".join(DEFS)}</defs>{body}</svg>'


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for scene in sys.argv[2:] or WORK:
        (out / f"{scene}.svg").write_text(draw(scene), encoding="utf-8")
    print("Wrote", ", ".join(sys.argv[2:] or WORK))
