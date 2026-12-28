"""Drawing parts for the article pictures: rooms, machines, instruments and control gear, as original SVG.

Every part is drawn at its own origin (bottom centre unless it says otherwise) and placed with put().
Nothing is traced, and no maker's name or logo is drawn.
"""
from itertools import count
from math import cos, exp, pi, sin
import random

from build_scenes import H, W, clouds, f, glow, line, path, poly, rect, ridge, stars, land, forest

DEFS, IDS = [], count()
AMBER, BLUE, GREEN, RED, COPPER = "#ffb84a", "#6cc7ff", "#5fe3a1", "#ff6b5e", "#d98545"


def grad(*stops, x=0, y=1):
    name = f"p{next(IDS)}"
    body = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
    DEFS.append(f'<linearGradient id="{name}" x1="0" y1="0" x2="{x}" y2="{y}">{body}</linearGradient>')
    return f"url(#{name})"


def put(content, x, y, s=1.0, r=0):
    return f'<g transform="translate({f(x)} {f(y)}) scale({s}){f" rotate({r})" if r else ""}">{content}</g>'


def rr(x, y, w, h, r, fill, extra=""):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{f(r)}" fill="{fill}" {extra}/>'


def circ(x, y, r, fill, extra=""):
    return f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{fill}" {extra}/>'


def ell(x, y, a, b, fill, extra=""):
    return f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(a)}" ry="{f(b)}" fill="{fill}" {extra}/>'


def text(x, y, s, size=24, fill="#dcecf7", anchor="middle", weight=600):
    s = s.replace("&", "&amp;")
    return f'<text x="{f(x)}" y="{f(y)}" font-family="DejaVu Sans, Arial, sans-serif" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{s}</text>'


def d(p, colour, w, extra=""):
    return f'<path d="{p}" fill="none" stroke="{colour}" stroke-width="{f(w)}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def wire(p, colour, w=9):
    """A round insulated wire with a dark edge and a highlight."""
    return d(p, "#06121d", w + 4, 'opacity=".55"') + d(p, colour, w) + d(p, "#fff", w * .22, 'opacity=".4" transform="translate(-1.5 -1.5)"')


def hang(x1, y1, x2, y2, drop=120):
    return f"M{f(x1)} {f(y1)}C{f(x1)} {f(y1 + drop)} {f(x2)} {f(y2 + drop)} {f(x2)} {f(y2)}"


def curve(fn, x, y, w, h, n=160):
    """Path of fn(t) for t 0..1, value 0..1 going up, inside the box."""
    return "M" + "L".join(f"{f(x + w * i / n)} {f(y + h - h * fn(i / n))}" for i in range(n + 1))


# ---------------------------------------------------------------- rooms

WALLS = {
    "blue": ("#0d2136", "#1b4665", "#2f6f92", AMBER), "teal": ("#0a2230", "#14505a", "#2b8583", "#ffc46b"),
    "violet": ("#171d3a", "#36396a", "#6a5a8e", "#ff9d6b"), "slate": ("#121d2b", "#2b3f55", "#506a80", "#ffd38a"),
    "ember": ("#1c1e31", "#4c3a4f", "#96604f", "#ffb05c"), "green": ("#0c211f", "#1d4a40", "#3d7d63", "#ffd07a"),
}


def room(wall="blue", back="window", seed=1, bench=842):
    """A workshop at dusk with a bench along the bottom. Returns the background and the bench height."""
    rng = random.Random(seed)
    a, b, c, lamp = WALLS[wall]
    o = rect(0, 0, W, H, grad((0, a), (.62, b), (1, a)))
    o += glow(1240, 420, 980, c, .85, 620)
    if back == "window":
        for wx in (170, 800, 1430):
            o += rect(wx, 70, 500, 560, grad((0, "#16324f"), (.6, "#7c7b98"), (.85, "#ef9f6c"), (1, "#ffc873")), 'opacity=".55"')
            x = wx
            while x < wx + 500:
                w = rng.uniform(34, 90)
                hh = rng.uniform(60, 250)
                ww = min(w, wx + 500 - x)
                o += rect(x, 630 - hh, ww, hh, a, 'opacity=".62"')
                for _ in range(int(hh / 26)):
                    if ww > 30:
                        o += rect(x + rng.uniform(6, ww - 14), 630 - rng.uniform(12, hh - 6), 6, 8, lamp, 'opacity=".6"')
                x += w
            o += "".join(rect(wx + k, 70, 9, 560, a) for k in (-9, 246, 500)) + rect(wx - 9, 60, 518, 12, a) + rect(wx - 24, 628, 548, 18, a) + rect(wx, 320, 500, 7, a)
    elif back == "shelf":
        for y in (250, 500):
            x = 40
            while x < 1860:
                w, h = rng.uniform(46, 170), rng.uniform(56, 170)
                kind = rng.random()
                if kind < .3:
                    o += rr(x, y - h * .8, w * .6, h * .8, 14, a, 'opacity=".6"')
                    x += w * .6
                else:
                    o += rr(x, y - h, w, h, 5, a, 'opacity=".55"')
                    o += rect(x + w * .2, y - h * .6, w * .6, 8, c, 'opacity=".35"') + circ(x + w * .5, y - h * .28, 5, lamp, 'opacity=".45"')
                    x += w
                x += rng.uniform(8, 60)
            o += rect(0, y, W, 16, a) + rect(0, y + 16, W, 26, "#000", 'opacity=".14"')
    elif back == "leads":
        for i in range(30):
            x = 60 + i * 63
            for j in range(9):
                o += circ(x, 70 + j * 66, 4, a, 'opacity=".5"')
        o += rect(0, 118, W, 12, a, 'opacity=".9"')
        x = 70
        while x < 1880:
            ln = rng.uniform(190, 430)
            col = rng.choice(("#a43c3c", "#1c2632", "#2e6aa0", "#b48a2c", "#2f7f56"))
            o += d(f"M{f(x)} 126C{f(x - 14)} {f(126 + ln)} {f(x + 38)} {f(126 + ln)} {f(x + 24)} 126", col, 7, 'opacity=".62"')
            x += rng.uniform(34, 74)
    elif back == "racks":
        for i in range(7):
            x = 30 + i * 272
            o += rr(x, 60, 246, 740, 8, a, 'opacity=".72"') + rr(x + 14, 78, 218, 700, 5, b, 'opacity=".35"')
            for j in range(9):
                y = 100 + j * 72
                o += rr(x + 26, y, 194, 52, 4, a, 'opacity=".7"')
                for k in range(5):
                    o += circ(x + 44 + k * 16, y + 16, 3.4, rng.choice((lamp, GREEN, BLUE, a)), 'opacity=".8"')
                o += rect(x + 140, y + 12, 66, 26, c, f'opacity="{rng.uniform(.12, .45):.2f}"')
    elif back == "bokeh":
        for _ in range(46):
            r = rng.uniform(14, 74)
            o += circ(rng.uniform(0, W), rng.uniform(40, 700), r, rng.choice((lamp, c, BLUE)), f'opacity="{rng.uniform(.05, .2):.2f}"')
    o += rect(0, 0, W, bench, grad((0, "#050d16"), (1, "#050d16")), 'opacity=".2"')
    o += glow(1220, 40, 800, lamp, .36, 620)
    o += rect(0, bench - 60, W, H, grad((0, "#26394a"), (.14, "#1a2a3a"), (1, "#0a141f")))
    o += rect(0, bench - 60, W, 5, lamp, 'opacity=".5"') + glow(1180, bench + 10, 900, lamp, .35, 74)
    return o


def on_bench(content, y=842):
    """Soft reflection of what stands on the bench, then the objects themselves."""
    n = f"r{next(IDS)}"
    DEFS.append(f'<linearGradient id="{n}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
                f'<mask id="{n}m" maskUnits="userSpaceOnUse" x="0" y="{y}" width="{W}" height="190"><rect x="0" y="{y}" width="{W}" height="190" fill="url(#{n}g)"/></mask>')
    return f'<g mask="url(#{n}m)"><g transform="translate(0 {2 * y}) scale(1 -1)">{content}</g></g>{content}'


def shadow(w):
    return glow(0, 2, w, "#02070c", .95, 20)


def backplate(seed=1, tone="slate"):
    """Inside of a control cabinet, close up: steel plate, wiring duct and mounting rails."""
    a, b, c, lamp = WALLS[tone]
    o = rect(0, 0, W, H, grad((0, "#7d93a4"), (.5, "#a9bbc6"), (1, "#5b7183"))) + rect(0, 0, W, H, b, 'opacity=".5"')
    o += glow(1240, 300, 1000, "#fff1d0", .62, 640)
    for y in (0, 880):
        o += rect(0, y, W, 118, grad((0, "#4e6171"), (1, "#33434f")))
        o += "".join(rect(x, y + (62 if y == 0 else 0), 13, 56, "#1c2832") for x in range(6, W, 32))
    for y in (300, 660):
        o += rect(0, y, W, 74, grad((0, "#dfe8ec"), (.2, "#8fa1ac"), (.5, "#c3cfd6"), (.8, "#8697a2"), (1, "#5d6d78")))
        o += "".join(rr(x, y + 28, 44, 16, 8, "#42525d") for x in range(18, W, 92))
    o += rect(0, 998, W, 82, "#101b25")
    return o + rect(0, 0, W, H, grad((0, a), (1, a)), 'opacity=".26"')


def dusk(seed=1, tone="gold", ground=900, trees=True):
    rng = random.Random(seed)
    skies = {
        "gold": (("#0f2540", "#2d5d86", "#8fa3a8", "#f7b765"), "#ffd58a", "#ff9d6b"),
        "rose": (("#171f40", "#4a4a7c", "#b0758a", "#ffb184"), "#ffc79c", "#ff8a8a"),
        "teal": (("#08202c", "#14566a", "#5fa3a0", "#f5d08a"), "#ffe6ae", "#9fd8cf"),
        "storm": (("#0b1422", "#22344e", "#43597a", "#9c8f82"), "#ffd9a0", "#7f93b2"),
        "night": (("#060f1d", "#0f2744", "#22507c", "#4f7f9f"), "#a9d4ff", "#456f9b"),
    }
    s, sun, cloud = skies[tone]
    o = rect(0, 0, W, H, grad((0, s[0]), (.4, s[1]), (.66, s[2]), (.83, s[3]))) + stars(rng, 170, 380, .8)
    o += glow(1330, ground - 40, 980, sun, .85, 380) + clouds(f"c{next(IDS)}", "0.0018 0.011", seed + 3, cloud, 200, ground - 80, .8) + clouds(f"c{next(IDS)}", "0.0013 0.009", seed + 11, s[0], 0, 520, .8)
    far = ridge(rng, ground - 40, 34, 1)
    o += land(far, s[1]) + (forest(rng, far, 8, 22, s[1], 9) if trees else "")
    return o + rect(0, ground, W, H, grad((0, "#1a2b36"), (.3, "#0f1d28"), (1, "#070f18")))


# ---------------------------------------------------------------- instruments

def grid(w, h, nx=10, ny=8):
    g = "".join(line([(w * i / nx, 0), (w * i / nx, h)], "#8fd0e8", 1.2, 'opacity=".22"') for i in range(1, nx))
    g += "".join(line([(0, h * j / ny), (w, h * j / ny)], "#8fd0e8", 1.2, 'opacity=".22"') for j in range(1, ny))
    return g + line([(w / 2, 0), (w / 2, h)], "#8fd0e8", 1.6, 'opacity=".4"') + line([(0, h / 2), (w, h / 2)], "#8fd0e8", 1.6, 'opacity=".4"')


def trace(p, colour, w=5):
    return d(p, colour, w * 3.4, 'opacity=".22"') + d(p, colour, w)


def wave(w, h, cycles=2, amp=.36, phase=0.0, mid=.5, n=260, shape=sin):
    return "M" + "L".join(f"{f(w * i / n)} {f(h * (mid - amp * shape(2 * pi * cycles * i / n + phase)))}" for i in range(n + 1))


def scope(inner, w=620, h=400):
    """Bench oscilloscope. inner(w, h) draws on the screen."""
    sw, sh = w * .66, h * .72
    o = shadow(w * .6) + rr(-w / 2, -h, w, h - 14, 22, grad((0, "#e6eaea"), (.1, "#c4cccf"), (1, "#7c8a93")))
    o += rr(-w / 2 + 16, -h + 16, w - 32, h - 46, 14, grad((0, "#44545f"), (1, "#27343e")))
    x, y = -w / 2 + 34, -h + 38
    o += rr(x - 8, y - 8, sw + 16, sh + 16, 12, "#0a141c") + rr(x, y, sw, sh, 6, grad((0, "#0a2c3b"), (1, "#062030")))
    n = f"s{next(IDS)}"
    DEFS.append(f'<clipPath id="{n}"><rect width="{f(sw)}" height="{f(sh)}" rx="6"/></clipPath>')
    o += f'<g transform="translate({f(x)} {f(y)})" clip-path="url(#{n})">{grid(sw, sh)}{inner(sw, sh)}{poly([(0, 0), (sw * .5, 0), (sw * .2, sh), (0, sh)], "#fff", "opacity=%s" % chr(34) + ".05" + chr(34))}</g>'
    kx = x + sw + 40
    for i in range(6):
        cx, cy = kx + (i % 2) * 70 + 8, y + 28 + (i // 2) * 78
        o += circ(cx, cy + 4, 25, "#0c151c") + circ(cx, cy, 23, grad((0, "#dfe6e8"), (1, "#77868f"))) + line([(cx, cy), (cx + 10, cy - 15)], "#27343e", 4)
    for i in range(4):
        o += circ(kx + i * 26, y + sh - 26, 8, (AMBER, BLUE, GREEN, RED)[i])
    for i, c in enumerate((AMBER, BLUE)):
        o += circ(kx + 12 + i * 60, -46, 15, "#c9b06a") + circ(kx + 12 + i * 60, -46, 8, "#14202a")
    return o + rect(-w / 2 + 50, -14, 70, 14, "#17222b") + rect(w / 2 - 120, -14, 70, 14, "#17222b")


def monitor(inner, w=860, h=520, dark=True):
    """Desktop monitor. inner(w, h) draws on the screen."""
    o = shadow(w * .34) + poly([(-60, -70), (60, -70), (78, -10), (-78, -10)], "#1b2833") + rr(-160, -16, 320, 16, 8, "#2c3d4a")
    y = -h - 62
    o += rr(-w / 2 - 14, y - 14, w + 28, h + 28, 16, grad((0, "#33434f"), (1, "#131d26")))
    n = f"s{next(IDS)}"
    DEFS.append(f'<clipPath id="{n}"><rect width="{w}" height="{h}" rx="4"/></clipPath>')
    face = rect(0, 0, w, h, grad((0, "#0e2e42"), (1, "#081c2b")) if dark else grad((0, "#f4f7f6"), (1, "#d5dfe2")))
    return glow(0, y + h / 2, w * .85, "#7fc6e8", .34, h * .95) + o + f'<g transform="translate({f(-w / 2)} {f(y)})" clip-path="url(#{n})">{face}{inner(w, h)}</g>'


def axes(w, h, m=64, colour="#cfe6f2"):
    return d(f"M{m} {f(m * .6)}V{f(h - m)}H{f(w - m * .6)}", colour, 4) + "".join(line([(m, h - m - k * (h - 1.6 * m) / 5), (w - m * .6, h - m - k * (h - 1.6 * m) / 5)], colour, 1, 'opacity=".2"') for k in range(1, 6))


def plot(*curves, labels=("", ""), m=64):
    """Screen content: axes and (function, colour) curves."""
    def inner(w, h):
        o = axes(w, h, m)
        for fn, colour in curves:
            o += trace(curve(fn, m, m * .6, w - 1.6 * m, h - 1.6 * m), colour, 6)
        return o + text(w / 2 + m * .2, h - m * .28, labels[0], 24) + (f'<g transform="translate({f(m * .55)} {f(h / 2)}) rotate(-90)">{text(0, 0, labels[1], 24)}</g>')
    return inner


def phasors(*vectors, r=.4, ring=True):
    """vectors: (angle in degrees, length 0..1, colour, label)"""
    def inner(w, h):
        cx, cy, k = w / 2, h / 2, min(w, h) * r
        o = "".join(circ(cx, cy, k * q, "none", 'stroke="#8fd0e8" stroke-width="1.6" opacity=".35"') for q in (.5, 1)) if ring else ""
        o += line([(cx - k * 1.12, cy), (cx + k * 1.12, cy)], "#8fd0e8", 1.4, 'opacity=".35"') + line([(cx, cy - k * 1.12), (cx, cy + k * 1.12)], "#8fd0e8", 1.4, 'opacity=".35"')
        for deg, ln, colour, label in vectors:
            a = -deg * pi / 180
            x, y = cx + k * ln * cos(a), cy + k * ln * sin(a)
            o += trace(f"M{f(cx)} {f(cy)}L{f(x)} {f(y)}", colour, 6)
            o += poly([(x + 13 * cos(a), y + 13 * sin(a)), (x + 15 * cos(a + 2.4), y + 15 * sin(a + 2.4)), (x + 15 * cos(a - 2.4), y + 15 * sin(a - 2.4))], colour)
            o += text(cx + (k * ln + 40) * cos(a), cy + (k * ln + 40) * sin(a) + 9, label, 26, colour)
        return o
    return inner


def meter(unit="V", colour="#e0a52c", reading="", s2=""):
    """Handheld multimeter, 190 x 380."""
    o = shadow(130) + rr(-98, -384, 196, 384, 30, grad((0, colour), (1, "#6b4a12") if colour == "#e0a52c" else (1, "#3c1512"))) + rr(-82, -370, 164, 354, 20, grad((0, "#33424d"), (1, "#1a252e")))
    o += rr(-68, -354, 136, 92, 8, "#0a1319") + rr(-62, -348, 124, 80, 5, grad((0, "#c9dcc6"), (1, "#93ab94")))
    o += text(52, -281, reading, min(42, int(106 / (.68 * max(1, len(reading))))), "#18241d", "end", 700) + text(52, -328, unit, 18, "#18241d", "end") + text(-54, -328, s2, 15, "#18241d", "start")
    for i in range(4):
        o += rr(-64 + i * 34, -250, 26, 14, 5, "#7f919d")
    o += circ(0, -160, 56, "#0d161d") + circ(0, -162, 50, grad((0, "#4a5b67"), (1, "#202c35")))
    o += "".join(circ(66 * cos(a), -160 + 66 * sin(a), 3.4, "#dfe8ec") for a in [pi * (.75 + k * .1875) for k in range(9)])
    o += rr(-7, -208, 14, 80, 7, "#c4d0d7")
    for x, c in ((-46, "#c9332c"), (0, "#10181f"), (46, "#c9332c")):
        o += circ(x, -44, 15, c) + circ(x, -44, 8, "#05090d")
    return o


def gauge(label="V", angle=0, r=95, lo="", hi="", centre=False):
    """Round panel meter, origin at its centre. angle in degrees from straight up."""
    o = circ(0, 5, r + 12, "#040a10", 'opacity=".6"') + circ(0, 0, r + 9, grad((0, "#51636f"), (1, "#17222b"))) + circ(0, 0, r, grad((0, "#fbfaf3"), (1, "#d3d7d2")))
    for k in range(-5, 6):
        a = (k * 11 - 90) * pi / 180
        o += line([(r * .84 * cos(a), r * .84 * sin(a)), (r * (.66 if k % 5 == 0 else .74) * cos(a), r * (.66 if k % 5 == 0 else .74) * sin(a))], "#1a2630", 4 if k % 5 == 0 else 2.4)
    a = (angle - 90) * pi / 180
    o += line([(-14 * cos(a), -14 * sin(a)), (r * .8 * cos(a), r * .8 * sin(a))], "#cf3b30", 5) + circ(0, 0, 10, "#1a2630")
    o += text(0, r * .56, label, int(r * .3), "#1a2630") + text(-r * .56, r * .12, lo, int(r * .22), "#1a2630") + text(r * .56, r * .12, hi, int(r * .22), "#1a2630")
    return o


def synchroscope(r=130):
    o = circ(0, 5, r + 14, "#040a10", 'opacity=".6"') + circ(0, 0, r + 11, grad((0, "#51636f"), (1, "#17222b"))) + circ(0, 0, r, grad((0, "#1a2a36"), (1, "#0d1822")))
    for k in range(24):
        a = k * pi / 12
        o += line([(r * .9 * cos(a), r * .9 * sin(a)), (r * .78 * cos(a), r * .78 * sin(a))], "#dfe8ec", 3)
    o += rect(-5, -r * .95, 10, r * .24, AMBER)
    o += text(-r * .42, -r * .25, "SLOW", int(r * .17)) + text(r * .42, -r * .25, "FAST", int(r * .17))
    a = (-12 - 90) * pi / 180
    return o + line([(-30 * cos(a), -30 * sin(a)), (r * .72 * cos(a), r * .72 * sin(a))], "#ff7a5c", 9) + circ(0, 0, 14, "#c9d5db")


def psu(display="V", dc=True, colour="#4a5d6b"):
    """Bench power supply, 330 x 230."""
    o = shadow(200) + rr(-165, -230, 330, 222, 14, grad((0, "#d3dadc"), (1, "#8a99a2"))) + rr(-150, -215, 300, 192, 8, grad((0, colour), (1, "#22303b")))
    o += rr(-130, -198, 150, 74, 6, "#07121a") + text(-55, -148, display, 40, AMBER)
    for x, r in ((70, 26), (122, 18)):
        o += circ(x, -160, r, grad((0, "#e2e8ea"), (1, "#75848d"))) + line([(x, -160), (x + r * .5, -160 - r * .65)], "#26333d", 4)
    for x, c in ((-100, RED), (-40, "#18222a"), (20, "#3aa06b")):
        o += circ(x, -64, 17, c) + circ(x, -64, 8, "#c9d5db")
    o += text(-100, -92, "+" if dc else "L", 22) + text(-40, -92, "−" if dc else "N", 22)
    return o + rr(96, -90, 32, 46, 5, "#10181f") + rr(100, -86, 24, 20, 3, GREEN)


# ---------------------------------------------------------------- machines

def steel(c1="#7fa0b5", c2="#24465d", c3="#0e2333"):
    return grad((0, c2), (.16, c1), (.42, c2), (.86, c3), (1, c2))


def motor(tone=("#79a7bf", "#28566f", "#0d2636"), box=True, shaft=True):
    """Enclosed fan-cooled induction motor from the side, 520 x 330, shaft to the left."""
    st = steel(*tone)
    o = shadow(300)
    for x in (-130, 90):
        o += poly([(x - 48, -10), (x + 48, -10), (x + 34, -62), (x - 34, -62)], tone[2]) + rr(x - 60, -14, 120, 14, 4, tone[1])
    if shaft:
        o += rect(-300, -178, 90, 36, grad((0, "#8c9ba4"), (.25, "#f1f5f6"), (.6, "#8c9ba4"), (1, "#40505b"))) + rect(-292, -174, 60, 9, "#5a6972")
    o += rr(-228, -272, 44, 224, 20, st) + rr(-200, -290, 40, 260, 12, st)
    o += rr(-166, -286, 316, 252, 8, st)
    for i in range(15):
        y = -276 + i * 16.6
        o += rect(-160, y, 304, 5.4, tone[0], f'opacity="{.75 - i * .042:.2f}"') + rect(-160, y + 5.4, 304, 5, "#04101a", 'opacity=".45"')
    o += rr(144, -290, 36, 260, 10, st) + rr(178, -282, 84, 244, 30, st)
    o += "".join(rect(204 + i * 13, -250, 5, 180, "#04101a", 'opacity=".6"') for i in range(4))
    o += rr(-64, -190, 128, 74, 5, grad((0, "#e5ebec"), (1, "#9aa9b0"))) + "".join(rect(-52, -176 + i * 14, 104 - (i % 2) * 30, 4, "#4a5b66") for i in range(4))
    if box:
        o += rr(-72, -346, 136, 66, 8, st) + rr(-80, -354, 152, 16, 6, tone[0]) + "".join(circ(x, -346, 4, tone[2]) for x in (-68, 60))
    return o + circ(110, -300, 16, "none", f'stroke="{tone[0]}" stroke-width="8"')


def dcmachine(tone=("#c08a6a", "#6d3f35", "#2a1720"), series=False):
    """DC machine from the side with the commutator showing, 520 x 320, shaft to the left."""
    st = steel(*tone)
    o = shadow(300)
    for x in (-120, 110):
        o += poly([(x - 48, -10), (x + 48, -10), (x + 32, -58), (x - 32, -58)], tone[2]) + rr(x - 60, -14, 120, 14, 4, tone[1])
    o += rect(-300, -178, 90, 36, grad((0, "#8c9ba4"), (.25, "#f1f5f6"), (.6, "#8c9ba4"), (1, "#40505b")))
    o += rr(-230, -262, 50, 204, 22, st) + rr(-190, -290, 280, 262, 14, st)
    for x in (-130, -50, 30):
        o += "".join(circ(x, y, 9, tone[0]) + circ(x, y, 4, tone[2]) for y in (-262, -56))
    o += rr(84, -276, 118, 236, 12, "#0b151d")
    o += rect(92, -222, 74, 130, grad((0, "#7a4220"), (.25, "#ffc488"), (.55, "#c4702f"), (1, "#5a2c14")))
    o += "".join(rect(92, -222 + i * 10, 74, 2.2, "#3c1d0c") for i in range(1, 13))
    for y in (-236, -98):
        o += rr(104, y, 48, 22, 4, "#39454e") + wire(f"M128 {y + (0 if y < -200 else 22)}C128 {y - 20 if y < -200 else y + 44} 170 {y - 14 if y < -200 else y + 38} 182 {y + 8}", COPPER, 5)
    o += rr(196, -268, 56, 218, 24, st)
    o += rr(-110, -186, 130, 74, 5, grad((0, "#e5ebec"), (1, "#9aa9b0"))) + "".join(rect(-98, -172 + i * 14, 104 - (i % 2) * 30, 4, "#4a5b66") for i in range(4))
    o += rr(-116, -338, 150, 56, 7, st)
    n = 4 if series else 3
    for i in range(n):
        x = -92 + i * (102 / (n - 1))
        o += rect(x - 4, -356, 8, 22, "#d9b36a") + circ(x, -358, 9, (RED, "#1b242c", BLUE, AMBER)[i])
    return o


def coupling():
    """Shaft coupling, origin on the shaft centre line."""
    g = grad((0, "#4a5964"), (.25, "#e2e9ec"), (.6, "#7f8e97"), (1, "#2c3942"))
    return rect(-90, -18, 180, 36, g) + rr(-34, -58, 28, 116, 5, g) + rr(6, -58, 28, 116, 5, g) + rect(-6, -44, 12, 88, "#d2662f")


def set_of(left, right, x=0):
    """Two machines on one base, joined shaft to shaft."""
    o = rr(-650, -34, 1300, 34, 6, grad((0, "#53687a"), (1, "#1b2a37")))
    return shadow(700) + o + put(f'<g transform="scale(-1 1)">{left}</g>', -340, -34) + put(right, 340, -34) + put(coupling(), 0, -34 - 160)


def flywheel(r=210):
    o = circ(0, 0, r, grad((0, "#90a5b2"), (.5, "#4a5f6e"), (1, "#1d2c38"))) + circ(0, 0, r * .8, "#0d1822")
    for k in range(5):
        a = k * 2 * pi / 5 + .3
        o += line([(0, 0), (r * .84 * cos(a), r * .84 * sin(a))], "#6f8696", r * .15)
    o += circ(0, 0, r * .24, grad((0, "#c3d0d7"), (1, "#546875"))) + circ(0, 0, r * .09, "#1a2630")
    for q, op in ((1.1, .5), (1.18, .3), (1.26, .16)):
        o += d(f"M{f(-r * q)} {f(-r * .2)}A{f(r * q)} {f(r * q)} 0 0 1 {f(r * .5 * q)} {f(-r * .866 * q)}", AMBER, 6, f'opacity="{op}"')
    return o


def stator(r=230, rotor=False):
    """Stator from the end, origin at its centre: slotted steel and three phases of copper."""
    o = circ(0, 0, r, grad((0, "#7d9aad"), (.5, "#395468"), (1, "#152836"))) + circ(0, 0, r * .9, "#22333f")
    for k in range(36):
        a = k * pi / 18
        c = ("#e08a45", "#b8542f", "#f0b061")[(k // 2) % 3]
        o += line([(r * .6 * cos(a), r * .6 * sin(a)), (r * .84 * cos(a), r * .84 * sin(a))], c, r * .075)
    for k in range(18):
        a, b = k * pi / 9, (k + 3) * pi / 9
        c = ("#e08a45", "#b8542f", "#f0b061")[k % 3]
        m = (a + b) / 2
        o += d(f"M{f(r * .84 * cos(a))} {f(r * .84 * sin(a))}Q{f(r * 1.0 * cos(m))} {f(r * 1.0 * sin(m))} {f(r * .84 * cos(b))} {f(r * .84 * sin(b))}", c, r * .045)
    o += circ(0, 0, r * .57, "#0a141c")
    if rotor:
        o += circ(0, 0, r * .53, grad((0, "#a9bbc6"), (1, "#3d505d"))) + "".join(circ(r * .44 * cos(k * pi / 14), r * .44 * sin(k * pi / 14), r * .026, "#1a2630") for k in range(28)) + circ(0, 0, r * .16, "#dfe7ea") + circ(0, 0, r * .07, "#5d6d78")
    return o


def coils(x, w, h, colour, turns):
    """Winding drawn as rounded turns, top left at (x, -h/2)."""
    t = h / turns
    g = grad((0, "#fff"), (.3, colour), (1, "#3a1c0c"))
    return rect(x + 6, -h / 2, w - 12, h, "#2a140a") + "".join(rr(x, -h / 2 + i * t + .6, w, t - 1.2, t / 2, g) for i in range(turns))


def ctrafo(c1="#e09250", c2="#c65a34", s1="", s2="", tap=False):
    """Small laboratory transformer with an open core, 340 x 330."""
    lam = grad((0, "#8c9ba5"), (1, "#3c4c58"))
    o = shadow(210) + rr(-176, -16, 352, 16, 4, "#1a2731")
    o += rr(-165, -316, 330, 300, 6, lam) + rect(-108, -262, 78, 192, "#0a141c") + rect(30, -262, 78, 192, "#0a141c")
    o += "".join(line([(-165, -316 + i * 7), (165, -316 + i * 7)], "#22313c", 1, 'opacity=".5"') for i in range(43))
    o += rect(-108, -262, 78, 192, "#0a141c") + rect(30, -262, 78, 192, "#0a141c")
    o += put(coils(-52, 104, 90, c1, 11), 0, -214) + put(coils(-60, 120, 88, c2, 8), 0, -118)
    o += "".join(circ(x, y, 9, "#c9d5db") + circ(x, y, 4, "#26333d") for x in (-146, 146) for y in (-298, -34))
    o += rr(-130, -352, 260, 38, 6, "#17222b")
    for i, x in enumerate((-100, -50, 50, 100)):
        o += circ(x, -334, 10, "#e2c06f") + line([(x - 6, -340), (x + 6, -328)], "#6a5320", 3)
    if tap:
        o += circ(0, -334, 10, "#e2c06f")
    return o + text(-75, -364, s1, 24) + text(75, -364, s2, 24)


def can(h=250, tone="#8ba3b0"):
    """Pole-mounted transformer, 170 wide, origin at the bottom centre."""
    g = grad((0, "#3a4e5b"), (.25, tone), (.6, "#5e7686"), (1, "#1f303c"), x=1, y=0)
    o = rr(-85, -h, 170, h, 16, g) + rr(-92, -h - 6, 184, 22, 8, tone)
    o += "".join(rect(-85, -h + 50 + i * (h - 90) / 2, 170, 5, "#1f303c", 'opacity=".5"') for i in range(3))
    o += "".join(ell(0, -h - 20 - i * 14, 26 - i * 2, 8, "#8d5a44") for i in range(5)) + rect(-4, -h - 98, 8, 22, "#d9b36a")
    for x in (-46, 0, 46):
        o += circ(x, -h * .62, 12, "#c9b8a0") + circ(x, -h * .62, 5, "#3a2c20")
    return o


# ---------------------------------------------------------------- control gear (origin at top left unless noted)

def screws(xs, y, r=11):
    return "".join(circ(x, y, r, grad((0, "#f0e2b8"), (1, "#95783a"))) + line([(x - r * .6, y - r * .5), (x + r * .6, y + r * .5)], "#4e3d17", 3) for x in xs)


def contactor(on=False, label="", tone="#33434f", w=220, h=290):
    o = rr(6, 10, w, h, 12, "#02070c", 'opacity=".45"') + rr(0, 0, w, h, 12, grad((0, "#5b6e7c"), (.2, tone), (1, "#131d26")))
    o += rr(10, 10, w - 20, 54, 6, "#101a22") + rr(10, h - 64, w - 20, 54, 6, "#101a22")
    xs = [w * (.18 + .213 * i) for i in range(4)]
    o += screws(xs, 38, 14) + screws(xs, h - 36, 14)
    o += "".join(rect(x, 14, 4, 46, "#3f505c") + rect(x, h - 60, 4, 46, "#3f505c") for x in [w * (.285 + .213 * i) for i in range(3)])
    o += rr(w * .16, 84, w * .68, h - 168, 8, grad((0, "#dfe5e6"), (1, "#a7b4ba"))) + rr(w * .36, 104, w * .28, 46, 5, AMBER if on else "#4a5b66")
    return o + text(w / 2, h - 100, label, 30, "#1a2630")


def overload(w=220, h=170):
    o = rr(6, 10, w, h, 10, "#02070c", 'opacity=".45"') + rr(0, 0, w, h, 10, grad((0, "#4c5e6b"), (1, "#141e27")))
    o += circ(62, 66, 30, grad((0, "#f3f5f4"), (1, "#a5b1b7"))) + line([(62, 66), (78, 48)], "#1a2630", 5)
    o += rr(116, 44, 36, 36, 5, BLUE) + rr(164, 44, 36, 36, 5, RED) + rr(10, h - 56, w - 20, 46, 6, "#0c151c")
    return o + screws([w * (.24 + .26 * i) for i in range(3)], h - 33, 13)


def timer(w=170, h=270, angle=40):
    o = rr(6, 10, w, h, 10, "#02070c", 'opacity=".45"') + rr(0, 0, w, h, 10, grad((0, "#eef1f0"), (1, "#a9b6bc")))
    o += rr(10, 10, w - 20, 40, 5, "#26343f") + screws([w * .25, w * .5, w * .75], 30, 11) + rr(10, h - 50, w - 20, 40, 5, "#26343f") + screws([w * .25, w * .5, w * .75], h - 30, 11)
    cy = h * .5
    for k in range(11):
        a = (135 + k * 27) * pi / 180
        o += line([(w / 2 + 52 * cos(a), cy + 52 * sin(a)), (w / 2 + 64 * cos(a), cy + 64 * sin(a))], "#26343f", 4)
    a = (angle - 90) * pi / 180
    o += circ(w / 2, cy, 45, grad((0, "#3b98c9"), (1, "#14506f"))) + line([(w / 2, cy), (w / 2 + 38 * cos(a), cy + 38 * sin(a))], "#fff", 7)
    return o + circ(26, 70, 8, GREEN) + circ(w - 26, 70, 8, AMBER)


def station(buttons, w=170, title=""):
    """Push-button station. buttons: (kind, colour, label); kind is push, mush, select or lamp."""
    h = 60 + 118 * len(buttons)
    o = rr(6, 12, w, h, 16, "#02070c", 'opacity=".5"') + rr(0, 0, w, h, 16, grad((0, "#c9d3d7"), (1, "#74858f"))) + rr(12, 12, w - 24, h - 24, 10, grad((0, "#eef1f0"), (1, "#b3bfc5")))
    for i, (kind, colour, label) in enumerate(buttons):
        x, y = w / 2, 68 + i * 118
        o += circ(x, y + 4, 42, "#1a2630", 'opacity=".5"') + circ(x, y, 40, grad((0, "#7f8f99"), (1, "#36454f")))
        if kind == "select":
            o += circ(x, y, 32, "#10181f") + f'<g transform="rotate(38 {f(x)} {f(y)})">{rr(x - 9, y - 34, 18, 68, 8, "#dfe6e8")}</g>'
        else:
            if kind == "lamp":
                o += glow(x, y, 110, colour, .8)
            o += circ(x, y, 46 if kind == "mush" else 31, colour) + ell(x - 8, y - 12, 14, 8, "#fff", 'opacity=".4"')
        o += text(x, y + 64, label, 19, "#1a2630")
    return o


def toggle_starter(on=True, positions=("ON", "OFF"), w=230, h=360):
    """Manual motor starter with a front handle."""
    o = rr(8, 14, w, h, 14, "#02070c", 'opacity=".5"') + rr(0, 0, w, h, 14, grad((0, "#b9c6cc"), (1, "#5b6d78"))) + rr(16, 16, w - 32, h - 32, 8, grad((0, "#445663"), (1, "#1c2933")))
    o += rr(w / 2 - 34, 90, 68, h - 180, 10, "#070f16")
    y = 104 if on else h - 204
    o += rr(w / 2 - 24, y, 48, 100, 9, grad((0, "#ff8a6e"), (1, "#a62c22")) if on else grad((0, "#dce4e7"), (1, "#7e8d96")))
    return o + text(w / 2, 68, positions[0], 32) + text(w / 2, h - 44, positions[1], 32)


def drum(deg=-40, r=130):
    """Drum switch: forward, off, reverse. Origin at the centre of its front."""
    o = rr(-r - 30, -r - 40, 2 * r + 60, 2 * r + 90, 20, "#02070c", 'opacity=".5" transform="translate(8 14)"')
    o += rr(-r - 30, -r - 40, 2 * r + 60, 2 * r + 90, 20, grad((0, "#aebdc5"), (1, "#4d606c"))) + circ(0, 0, r, grad((0, "#394a56"), (1, "#121c24")))
    o += text(-r * .62, -r * .52, "FWD", 26) + text(0, -r * .74, "OFF", 26) + text(r * .62, -r * .52, "REV", 26)
    return o + f'<g transform="rotate({deg})">{rr(-17, -r * .58, 34, r * 1.2, 15, grad((0, "#ff8f73"), (1, "#a62c22")))}{circ(0, 0, 27, "#26343f")}{circ(0, 0, 11, "#c9d5db")}</g>'


def drive(display="60.0", unit="Hz", w=300, h=470, tone=("#4d606e", "#17232d"), run=True):
    """Adjustable-speed drive with a keypad."""
    o = rr(10, 16, w, h, 14, "#02070c", 'opacity=".5"') + rr(0, 0, w, h, 14, grad((0, tone[0]), (1, tone[1])))
    o += "".join(rr(24 + i * (w - 48) / 9, 16, 14, 44, 5, "#060e15") for i in range(9))
    o += rr(28, 82, w - 56, 230, 10, grad((0, "#dbe2e4"), (1, "#97a6ae"))) + rr(44, 98, w - 88, 84, 6, "#0a141b") + text(w - 60, 170, display, 48, "#ff7d57", "end", 700) + text(56, 120, unit, 18, "#ff9d7d", "start")
    bx = (w - 88) / 4
    for i, c in enumerate(("#596a76", "#596a76", "#3aa06b", "#cf3f35")):
        o += rr(44 + i * bx + 4, 202, bx - 8, 38, 7, c)
    o += circ(w / 2, 276, 24, "#26343f") + line([(w / 2, 276), (w / 2 + 13, 260)], "#dfe7ea", 5) + circ(62, 276, 9, GREEN if run else "#2b3b47") + circ(w - 62, 276, 9, "#5a2620")
    o += rr(28, 330, w - 56, 52, 6, "#0b141c") + "".join(rect(44 + i * 20, 340, 10, 32, "#3f7f5c") for i in range(int((w - 80) / 20)))
    return o + rr(28, h - 74, w - 56, 56, 6, "#0b141c") + screws([28 + (w - 56) * (.1 + .16 * i) for i in range(6)], h - 46, 13)


def plc(modules=6, seed=3, w=120, h=330):
    rng = random.Random(seed)
    o = rr(10, 16, w * modules + 60, h, 10, "#02070c", 'opacity=".5"') + rr(0, 0, w * modules + 60, h, 10, "#1b2832")
    for i in range(modules):
        x = 10 + i * (w + 8)
        o += rr(x, 10, w, h - 20, 7, grad((0, "#5f7381"), (.3, "#3a4b57"), (1, "#1f2c36"))) + rr(x + 12, 22, w - 24, 74, 4, "#0a141b")
        for k in range(16):
            on = rng.random() < .5
            o += circ(x + 26 + (k % 4) * 22, 34 + (k // 4) * 17, 5.4, (GREEN if i else AMBER) if on else "#24343f")
        o += rr(x + 14, 112, w - 28, h - 144, 4, "#111b23") + "".join(rect(x + 24, 122 + j * 21, w - 62, 11, "#4f8a68" if i else "#7d8e99") + circ(x + w - 26, 127 + j * 21, 5.5, "#d9b36a") for j in range(int((h - 168) / 21)))
    return o


def relay_front(w=760, h=300, message=("PROTECTION", "READY"), trip=False):
    """Rack-mounted digital protective relay."""
    o = rr(10, 16, w, h, 8, "#02070c", 'opacity=".5"') + rr(0, 0, w, h, 8, grad((0, "#4d5f6c"), (1, "#1c2933"))) + rr(16, 16, w - 32, h - 32, 6, grad((0, "#2c3b46"), (1, "#141f28")))
    o += "".join(circ(x, y, 7, "#0a141b") for x in (9, w - 9) for y in (40, h - 40))
    o += rr(44, 44, 270, 96, 6, "#0a141b") + rr(52, 52, 254, 80, 4, grad((0, "#c6e08f"), (1, "#8db04e"))) + text(66, 86, message[0], 25, "#1c2a10", "start") + text(66, 118, message[1], 25, "#1c2a10", "start")
    for i in range(8):
        o += rr(48 + (i % 4) * 68, 164 + (i // 4) * 50, 54, 34, 7, "#6d808d" if i != 5 else "#cf3f35")
    for i in range(16):
        x, y = 360 + (i % 2) * 130, 54 + (i // 2) * 27
        c = GREEN if i == 0 else (RED if trip and i in (2, 5, 6) else "#33505a")
        o += (glow(x, y, 30, c, .7) if c in (GREEN, RED) else "") + circ(x, y, 8, c) + rect(x + 18, y - 4, 76, 7, "#8fa1ac", 'opacity=".55"')
    for i in range(4):
        o += rr(640, 50 + i * 54, 74, 38, 7, ("#3aa06b", "#cf3f35", "#596a76", "#596a76")[i])
    return o


# ---------------------------------------------------------------- circuit parts (origin at the centre)

def coil(w=230, h=110, turns=11, colour=COPPER):
    s = w / turns
    o = rr(-w / 2 - 8, -h * .3, w + 16, h * .6, 6, grad((0, "#7d8f9b"), (1, "#2a3944")))
    g = grad((0, "#6a3517"), (.22, "#ffd2a0"), (.5, colour), (1, "#5a2c14"))
    return o + "".join(rr(-w / 2 + i * s + .8, -h / 2, s - 1.6, h, s / 2, g) for i in range(turns))


def resistor(w=230, h=78, bands=("#8a4b2a", "#1a1a1a", "#c23a30", "#c9a24a")):
    g = grad((0, "#8f7a55"), (.25, "#f5e6c0"), (.6, "#cdb482"), (1, "#6b5835"))
    o = rr(-w / 2, -h / 2, w * .22, h, h * .4, g) + rr(w / 2 - w * .22, -h / 2, w * .22, h, h * .4, g) + rect(-w * .34, -h * .4, w * .68, h * .8, g)
    return o + "".join(rect(-w * .26 + i * w * .16, -h * .4, w * .055, h * .8, c) for i, c in enumerate(bands))


def capacitor(w=120, h=210, colour="#2f7fb0"):
    g = grad((0, "#0f2c42"), (.28, "#bfe4f7"), (.45, colour), (1, "#0d2234"), x=1, y=0)
    return rr(-w / 2, -h / 2, w, h, 12, g) + rr(-w / 2, -h / 2, w, 24, 10, "#c3ced4") + rect(w * .16, -h / 2 + 34, w * .2, h - 54, "#e9f2f6", 'opacity=".75"') + "".join(rect(w * .2, -h / 2 + 52 + i * 44, w * .12, 6, "#17303f") for i in range(int((h - 80) / 44)))


def bulb(r=46, on=1.0, colour="#ffcf6a"):
    o = glow(0, 0, r * 4.6, colour, .85 * on) if on > .05 else ""
    o += circ(0, 0, r, grad((0, "#fffbe6"), (1, colour)) if on > .4 else grad((0, "#8a7a62"), (1, "#4d4a48")), 'opacity=".96"') + d(f"M{f(-r * .3)} {f(r * .5)}L{f(-r * .2)} {f(-r * .1)}L0 {f(r * .15)}L{f(r * .2)} {f(-r * .1)}L{f(r * .3)} {f(r * .5)}", "#a2521a", 3.4)
    return o + rr(-r * .42, r * .82, r * .84, r * .62, 5, grad((0, "#c9d5db"), (1, "#5d6d78")))


def ct(r=130, phase=RED, bar=True):
    """Window current transformer with a cable through it, origin at the centre."""
    o = ell(10, 14, r + 12, r + 12, "#02070c", 'opacity=".5"') + circ(0, 0, r, grad((0, "#5b6e7c"), (.4, "#2b3945"), (1, "#101a22"))) + circ(0, 0, r * .93, "none", 'stroke="#8fa3b0" stroke-width="3" opacity=".5"')
    o += circ(0, 0, r * .52, "#050b11") + rr(-r * .42, -r * 1.24, r * .84, r * .34, 6, "#17232d") + screws((-r * .2, r * .2), -r * 1.07, 12)
    o += text(-r * .2, -r * 1.3, "X1", int(r * .17)) + text(r * .22, -r * 1.3, "X2", int(r * .17))
    if bar:
        o += circ(0, 0, r * .38, phase) + circ(0, 0, r * .27, "#c87941") + "".join(circ(r * .16 * cos(k * pi / 3), r * .16 * sin(k * pi / 3), r * .085, "#f0ad70") for k in range(6)) + circ(0, 0, r * .085, "#f0ad70")
    return o


def megger(needle=30, unit="MΩ"):
    """Insulation tester in its case, 400 x 300."""
    o = shadow(240) + rr(-200, -290, 400, 286, 24, grad((0, "#e0b23a"), (1, "#7d5a14"))) + rr(-182, -272, 364, 250, 14, grad((0, "#2c3a45"), (1, "#141e27")))
    o += rr(-160, -254, 214, 134, 8, "#f1f1e8")
    for k in range(-5, 6):
        a = (k * 11 - 90) * pi / 180
        o += line([(-53 + 100 * cos(a), -136 + 100 * sin(a)), (-53 + 86 * cos(a), -136 + 86 * sin(a))], "#1a2630", 3)
    a = (needle - 90) * pi / 180
    o += line([(-53, -136), (-53 + 92 * cos(a), -136 + 92 * sin(a))], "#cf3b30", 4) + circ(-53, -136, 8, "#1a2630") + text(-53, -158, unit, 24, "#1a2630")
    o += circ(118, -190, 44, "#0a141b") + circ(118, -192, 38, grad((0, "#4a5b67"), (1, "#202c35"))) + rr(113, -228, 10, 48, 5, "#dfe7ea")
    o += rr(76, -128, 84, 40, 9, "#cf3f35") + text(118, -101, "TEST", 20)
    for x, c, t in ((-130, RED, "+"), (-56, "#10181f", "−"), (18, "#3aa06b", "G")):
        o += circ(x, -58, 19, c) + circ(x, -58, 9, "#c9d5db") + text(x + 32, -51, t, 22)
    return o + d("M-90 -290C-90 -350 90 -350 90 -290", "#2c3a45", 18)


def board(w=1080, h=620):
    """Upright trainer panel that circuit parts are fixed to, bottom centre origin."""
    o = shadow(w * .55) + rr(-w / 2, -h, w, h - 10, 18, grad((0, "#d9e0e2"), (1, "#8f9fa8"))) + rr(-w / 2 + 16, -h + 16, w - 32, h - 42, 10, grad((0, "#22485c"), (1, "#122c3d")))
    for i in range(1, int((w - 60) / 54)):
        for j in range(1, int((h - 60) / 54)):
            o += circ(-w / 2 + 16 + i * 54, -h + 16 + j * 54, 3.4, "#0a1b28")
    return o + rect(-w / 2 + 80, -10, 90, 10, "#17222b") + rect(w / 2 - 170, -10, 90, 10, "#17222b")


def node(x, y):
    return circ(x, y, 15, "#0a1620") + circ(x, y, 11, "#e2c06f") + circ(x - 3, y - 3, 4, "#fff3cf")


def acsource(r=64, label=""):
    return circ(0, 0, r, "#0a1a26", f'stroke="{AMBER}" stroke-width="7"') + d(f"M{f(-r * .55)} 0C{f(-r * .3)} {f(-r * .8)} {f(-r * .1)} {f(-r * .5)} 0 0S{f(r * .3)} {f(r * .8)} {f(r * .55)} 0", AMBER, 7) + text(0, r + 40, label, 26)
