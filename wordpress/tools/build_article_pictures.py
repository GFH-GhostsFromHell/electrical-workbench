"""Draw one original picture for each article, named after the article's address (its WordPress slug).

Usage: python3 build_article_pictures.py OUTPUT_DIR [SLUG ...]
Writes SLUG.svg for each picture. render_article_pictures.py turns them into the theme's articles/ folder.

To add an article: write a function that returns the drawing and register it with @picture("its-slug").
Readings on instruments are only decoration. They are not results from the reports.
"""
from math import cos, exp, pi, sin, tanh
from pathlib import Path
import random
import sys

from article_parts import *  # noqa: F401,F403  (a drawing vocabulary, only used here)
from article_parts import DEFS
from build_scenes import H, W, bolt, glow, lattice, line, poly, rect, sag, wood_pole

PICTURES = {}
B = 842  # bench height


def picture(slug):
    def add(fn):
        if slug in PICTURES:
            raise ValueError(slug)
        PICTURES[slug] = fn
        return fn
    return add


def draw(slug):
    DEFS.clear()
    body = PICTURES[slug]()
    vignette = '<radialGradient id="vg" cx=".58" cy=".46" r=".8"><stop offset=".45" stop-color="#04090f" stop-opacity="0"/><stop offset="1" stop-color="#04090f" stop-opacity=".62"/></radialGradient>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs>{"".join(DEFS)}{vignette}</defs>'
            f'{body}<rect width="{W}" height="{H}" fill="url(#vg)"/></svg>')


def bench(wall, back, seed, *things):
    return room(wall, back, seed) + on_bench("".join(things))


def three(amp=.32, cycles=2, colours=(RED, AMBER, BLUE)):
    return lambda w, h: "".join(trace(wave(w, h, cycles, amp, -k * 2 * pi / 3), c, 4.5) for k, c in enumerate(colours))


# ================================================================ AC circuit fundamentals

@picture("oscilloscope-voltage-and-frequency-measurements")
def _():
    def screen(w, h):
        o = trace(wave(w, h, 2.5, .33), AMBER, 5)
        for x in (.1, .5):
            o += line([(w * x, 0), (w * x, h)], "#fff", 2.4, 'stroke-dasharray="9 7" opacity=".85"')
        o += line([(w * .1, h * .9), (w * .5, h * .9)], "#fff", 2.4) + text(w * .3, h * .985, "1 / f", 26)
        return o
    lead = wire("M1448 774C1448 1010 900 960 760 880C680 834 600 830 555 844", "#26333d", 11)
    probe = put(rr(-90, -16, 180, 32, 14, "#39454e") + rr(80, -9, 60, 18, 7, "#cf3f35") + line([(140, 0), (172, 0)], "#e5ebec", 5), 470, 826, 1, -168)
    return bench("blue", "window", 4, put(scope(screen), 1170, B, 1.5)) + lead + probe


@picture("peak-and-rms-ac-voltages")
def _():
    def screen(w, h):
        o = trace(wave(w, h, 1.5, .4), BLUE, 5)
        for y, c, t in ((.1, RED, "Vp"), (.5 - .4 * .707, AMBER, "Vrms")):
            o += line([(0, h * y), (w, h * y)], c, 3.4, 'stroke-dasharray="14 8"') + text(w * .5, h * y + 32, t, 30, c)
        return o
    return bench("violet", "leads", 5, put(scope(screen), 1290, B, 1.36), put(meter("V~", reading="120.0", s2="RMS"), 700, B, 1.22)) \
        + wire("M700 790C700 960 930 950 1010 870C1050 830 1110 850 1140 800", "#c43c34", 10)


def loop(parts, seed, wall, back, src="", w=1120, h=640, cx=1110):
    """Series circuit on the trainer panel. parts: list of (drawing, label)."""
    L, R, T, Bt = cx - w / 2 + 150, cx + w / 2 - 110, B - h + 170, B - 130
    o = put(board(w, h), cx, B)
    o += wire(f"M{L} {(T + Bt) / 2}V{T}H{R}V{Bt}H{L}Z", COPPER, 11)
    n = len(parts)
    span = R - L
    for i, (p, label) in enumerate(parts):
        x = L + span * (i + .5 + .12) / (n + .12)
        o += put(p, x, T) + text(x, T + 130, label, 34)
    o += circ(L, (T + Bt) / 2, 70, "#122c3d") + put(acsource(62, src), L, (T + Bt) / 2)
    o += node(L, T) + node(R, T) + node(L, Bt) + node(R, Bt)
    return room(wall, back, seed) + on_bench(o)


@picture("the-series-rl-circuit")
def _():
    return loop([(resistor(), "R"), (coil(), "L")], 6, "teal", "shelf")


@picture("the-series-rc-circuit")
def _():
    return loop([(resistor(bands=("#c23a30", "#c9a24a", "#2f7f56", "#c9a24a")), "R"), (put(capacitor(100, 170), 0, 0, 1, 90), "C")], 7, "ember", "window")


@picture("the-series-rlc-circuit")
def _():
    return loop([(resistor(190, 70), "R"), (coil(190, 100, 9), "L"), (put(capacitor(92, 160, "#3aa06b"), 0, 0, 1, 90), "C")], 8, "blue", "leads", w=1240, cx=1090)


@picture("resonance-of-a-series-rlc-circuit")
def _():
    peak = lambda t: .08 + .84 / (1 + ((t - .5) / .085) ** 2) ** .5
    def screen(w, h):
        return plot((peak, AMBER), labels=("frequency", "current"), m=52)(w, h) + line([(w * .5 + 16, 30), (w * .5 + 16, h - 52)], "#fff", 2.4, 'stroke-dasharray="8 7"') + text(w * .5 + 48, h - 66, "fr", 26)
    left = put(coil(190, 110, 9), 560, B - 58) + put(capacitor(104, 200), 760, B - 100)
    return bench("violet", "bokeh", 9, put(scope(screen), 1270, B, 1.42), left) + wire("M465 790C400 940 640 960 700 900S800 860 800 830", COPPER, 9)


@picture("capacitive-and-inductive-reactance")
def _():
    def screen(w, h):
        return trace(wave(w, h, 2, .34), AMBER, 5) + trace(wave(w, h, 2, .24, pi / 2), BLUE, 5)
    return bench("teal", "window", 10, put(capacitor(170, 330), 620, B - 165), put(scope(screen, 600, 390), 1090, B, 1.12), put(coil(300, 190, 10), 1610, B - 96)) \
        + wire("M690 810C740 980 1290 990 1294 790", "#c43c34", 9) + wire("M1470 800C1450 900 1365 900 1361 790", "#2e6aa0", 9)


@picture("series-and-parallel-inductors")
def _():
    o = put(board(1240, 660), 1080, B)
    y1, y2, y3 = 330, 560, 720
    o += wire(f"M560 {y1}H1600", COPPER, 11) + put(coil(250, 104), 850, y1) + put(coil(250, 104), 1300, y1)
    o += wire(f"M560 {(y2 + y3) / 2}H760M760 {y2}V{y3}M760 {y2}H1400M760 {y3}H1400M1400 {y2}V{y3}M1400 {(y2 + y3) / 2}H1600", COPPER, 11)
    o += put(coil(250, 96), 1080, y2) + put(coil(250, 96), 1080, y3)
    o += "".join(node(*p) for p in ((560, y1), (1600, y1), (560, 640), (1600, 640), (760, 640), (1400, 640)))
    return room("green", "shelf", 11) + on_bench(o)


@picture("superposition")
def _():
    o = put(board(860, 610), 1090, B)
    o += wire("M720 400H1460V700H720Z", COPPER, 11) + wire("M1090 400V700", COPPER, 11)
    o += put(resistor(200, 70), 900, 400) + put(resistor(200, 70, ("#2f7f56", "#2e6aa0", "#c23a30", "#c9a24a")), 1280, 400) + put(resistor(180, 70), 1090, 550, 1, 90)
    o += "".join(node(*p) for p in ((720, 400), (1460, 400), (1090, 400), (1090, 700), (720, 700), (1460, 700)))
    for x, y, r, c in ((960, 560, 0, AMBER), (1220, 560, 180, BLUE)):
        o += put(d("M-52 0H40M14 -24L42 0L14 24", c, 11), x, y, 1, r)
    things = put(psu("E1", colour="#6d5a35"), 440, B) + put(psu("E2", colour="#2d5f80"), 1730, B) + wire("M340 778C330 640 560 420 720 400", "#c43c34", 9) + wire("M400 778C410 700 560 700 720 700", "#1b252d", 9) + wire("M1630 778C1600 560 1560 420 1460 400", "#c43c34", 9) + wire("M1690 778C1690 700 1560 700 1460 700", "#1b252d", 9)
    return room("slate", "leads", 12) + on_bench(o + things)


# ================================================================ electrical machines

@picture("synchronizing-alternators")
def _():
    o = room("blue", "racks", 13)
    p = rr(660, 90, 920, 420, 18, grad((0, "#8fa3af"), (1, "#4c5e6b"))) + rr(676, 106, 888, 388, 12, grad((0, "#5d7280"), (1, "#30424f")))
    p += put(synchroscope(126), 1120, 270) + put(gauge("Hz", 0, 78), 800, 250) + put(gauge("V", 0, 78), 1440, 250)
    p += "".join(put(bulb(27, on), x, 420) for x, on in ((1040, .22), (1120, .22), (1200, .22)))
    p += rect(860, 508, 26, 300, "#22333f") + rect(1354, 508, 26, 300, "#22333f")
    m = put(motor(("#8fc0d6", "#2c607c", "#0d2636")), 640, B, 1.05) + put(f'<g transform="scale(-1 1)">{motor(("#d8a87c", "#7a4b38", "#2a1720"))}</g>', 1580, B, 1.05)
    return o + p + on_bench(m)


@picture("shunt-field-current-and-terminal-voltage-polarity-of-a-dc-generator")
def _():
    m = put(dcmachine(), 760, B, 1.3)
    g = rr(1220, 300, 460, B - 300, 16, grad((0, "#cfd8db"), (1, "#81919b"))) + rr(1236, 316, 428, B - 340, 10, grad((0, "#4a5d6b"), (1, "#22303b")))
    g += put(gauge("V", -34, 150, "−", "+"), 1450, 500) + circ(1340, 742, 24, "#18222a") + circ(1560, 742, 24, RED) + text(1340, 706, "−", 34) + text(1560, 706, "+", 34)
    return bench("ember", "shelf", 14, m, g) + wire("M640 380C640 250 1100 420 1120 640S1240 760 1340 742", "#1b252d", 11) + wire("M773 380C780 180 1080 300 1160 560S1420 830 1560 742", "#c43c34", 11)


@picture("hysteresis-and-magnetic-saturation-of-a-dc-generator")
def _():
    def screen(w, h):
        cx, cy, a, b = w / 2, h / 2, w * .4, h * .38
        up = "M" + "L".join(f"{f(cx + a * t / 50)} {f(cy - b * tanh(2.5 * (t / 50 - .24)) / .96)}" for t in range(-50, 51))
        dn = "M" + "L".join(f"{f(cx + a * t / 50)} {f(cy - b * tanh(2.5 * (t / 50 + .24)) / .96)}" for t in range(-50, 51))
        return d(f"M40 {f(cy)}H{w - 40}M{f(cx)} 26V{h - 26}", "#cfe6f2", 3) + trace(dn, AMBER, 6) + trace(up, "#ff8a5c", 6) + text(w - 60, cy + 44, "If", 30) + text(cx + 42, 58, "E", 30)
    return bench("violet", "racks", 15, put(dcmachine(), 610, B, 1.06), put(monitor(screen, 820, 540), 1330, B))


def dc_load(curves, labels, wall, back, seed, series=False, tone=("#c08a6a", "#6d3f35", "#2a1720"), motoring=False):
    body = put(dcmachine(tone, series), 0, 0)
    other = motor() if not motoring else motor(("#d9b36a", "#7a5a24", "#2b1e0c"), box=False)
    pair = put(set_of(dcmachine(tone, series), other), 1060, B, .92)
    scr = put(monitor(plot(*curves, labels=labels, m=54), 600, 330), 1060, 442)
    shelf = rect(700, 442, 720, 18, "#c9d5db") + rect(700, 460, 720, 10, "#0a141c", 'opacity=".5"')
    return room(wall, back, seed) + shelf + scr + on_bench(pair)


@picture("load-characteristics-of-self-and-separately-excited-dc-shunt-generators")
def _():
    return dc_load([(lambda t: .88 - .16 * t, BLUE), (lambda t: .88 - .12 * t - .42 * t ** 2.4, AMBER)], ("load current", "volts"), "blue", "shelf", 16)


@picture("load-characteristics-of-dc-compound-generators")
def _():
    return dc_load([(lambda t: .6 + .5 * t - .22 * t * t, GREEN), (lambda t: .6 + .24 * t - .24 * t * t, AMBER), (lambda t: .6 - .5 * t * t, RED)], ("load current", "volts"), "green", "racks", 17, True, ("#8fb3a0", "#2d5a4a", "#0f261f"))


@picture("load-characteristics-of-a-dc-compound-motor")
def _():
    return dc_load([(lambda t: .9 - .46 * t ** .7, AMBER), (lambda t: .05 + .8 * t ** 1.2, BLUE)], ("load current", "speed, torque"), "ember", "leads", 18, True, ("#a9a3c9", "#4b4674", "#191733"), True)


@picture("load-characteristics-of-a-dc-shunt-motor")
def _():
    def screen(w, h):
        return plot((lambda t: .86 - .12 * t, AMBER), (lambda t: .04 + .74 * t, BLUE), labels=("load", "speed, torque"), m=60)(w, h)
    dial = put(gauge("N·m", 22, 120, "0", ""), 1440, 330)
    m = put(dcmachine(("#8fb8c9", "#2f5a6e", "#10242f")), 1130, B, 1.24)
    brake = put(circ(0, 0, 118, grad((0, "#b7c4cb"), (1, "#3c4c58"))) + circ(0, 0, 92, "#17232d") + circ(0, 0, 40, "#8fa1ac"), 700, B - 198) + rect(676, B - 90, 48, 90, "#26343f")
    return bench("teal", "window", 19, brake, m) + put(monitor(screen, 560, 330), 660, 520, .86) + rect(400, 512, 520, 16, "#c9d5db") + dial


@picture("synchronous-impedance-of-an-alternator-stator")
def _():
    s = rect(1010, B - 60, 340, 60, "#22333f") + put(stator(300), 1180, B - 330)
    return bench("blue", "leads", 20, s, put(meter("Ω", reading="Zs"), 1680, B, 1.12), put(coil(180, 100, 9), 640, B - 54)) + wire("M1640 800C1600 960 1480 940 1400 760", "#c43c34", 10) + wire("M1680 800C1680 990 1420 990 1330 800", "#1b252d", 10)


@picture("three-phase-alternator-at-no-load")
def _():
    return room("teal", "racks", 21) + on_bench(put(motor(("#8fc0d6", "#2c607c", "#0d2636")), 660, B, 1.18)) + wire("M640 440C650 300 900 330 1000 420S1100 560 1140 620", "#c43c34", 10) + wire("M660 440C670 250 960 300 1040 400S1110 520 1140 560", AMBER, 10) + wire("M680 440C690 200 1010 270 1070 380S1120 470 1140 500", "#2e6aa0", 10) + on_bench(put(scope(three()), 1380, B, 1.36))


@picture("synchronous-alternator-under-balanced-load")
def _():
    o = put(motor(("#8fc0d6", "#2c607c", "#0d2636")), 660, B, 1.16)
    p = put(board(720, 620), 1400, B)
    for i, c in enumerate((RED, AMBER, BLUE)):
        x = 1180 + i * 220
        p += wire(f"M{x} 760V330", c, 9) + put(bulb(62), x, 400) + put(gauge("A", 14, 58), x, 640)
    return bench("violet", "window", 22, o, p)


@picture("electrical-braking-of-dc-motors-with-high-inertia-load")
def _():
    m = put(dcmachine(), 1300, B, 1.28)
    fly = rect(690, B - 120, 60, 120, "#26343f") + rect(720, B - 226, 230, 44, grad((0, "#8c9ba4"), (.25, "#f1f5f6"), (1, "#40505b"))) + put(flywheel(290), 720, B - 300)
    grid_ = put(rr(-120, -190, 240, 150, 8, "#26343f") + "".join(d(f"M{-96 + i * 27} -170V-60", "#ff8a3c", 9) for i in range(8)) + glow(0, -115, 230, "#ff7a2c", .5), 1720, 480)
    return room("ember", "racks", 23) + grid_ + on_bench(fly + m)


# ================================================================ electrical systems and control

def panel(seed, tone, *things):
    return backplate(seed, tone) + "".join(things)


def drops(xs, y1, y2, colours=("#c43c34", "#1b252d", "#2e6aa0")):
    return "".join(wire(f"M{f(x)} {y1}V{y2}", c, 11) for x, c in zip(xs, colours))


def cx(x, w=220, k=1.0):
    """Screw positions of a contactor whose left edge is at x."""
    return [x + w * k * (.18 + .213 * i) for i in range(4)]


@picture("reversing-a-three-phase-motor-with-a-manual-switch")
def _():
    sw = put(drum(-46, 170), 1010, 370)
    m = put(motor(), 1540, B, 1.06)
    return room("blue", "leads", 24) + on_bench(m) + "".join(wire(f"M{950 + i * 60} 600C{950 + i * 60} {760 - i * 40} {1210 + i * 30} {760 - i * 40} {1230 + i * 30} 560S{1500 + i * 16} 320 {1520 + i * 16} 470", c, 12) for i, c in enumerate(("#c43c34", "#1b252d", "#2e6aa0"))) + sw


@picture("reversing-a-three-phase-motor")
def _():
    a, b, k = 640, 1010, 1.25
    xa, xb = cx(a, k=k), cx(b, k=k)
    o = drops(xa, 90, 330) + drops(xb, 90, 330)
    o += "".join(wire(f"M{f(x)} 560V{f(690 + 34 * i)}H{f(xb[2 - i])}V560", c, 11) for i, (x, c) in enumerate(zip(xa, ("#c43c34", "#1b252d", "#2e6aa0"))))
    o += put(contactor(True, "FWD"), a, 240, k) + put(contactor(False, "REV"), b, 240, k) + rr(a + 275, 380, 95, 60, 8, "#d9b36a") + text(a + 322, 420, "⇄", 40, "#1a2630")
    return panel(25, "slate", o, put(station([("push", GREEN, "FWD"), ("push", "#2b3540", "REV"), ("mush", RED, "STOP")]), 1460, 230, 1.25))


@picture("sensors")
def _():
    prox = rr(-150, -36, 260, 72, 10, grad((0, "#e8eef0"), (.4, "#93a4ae"), (1, "#43535f"))) + "".join(rect(-140 + i * 11, -36, 4, 72, "#33434f", 'opacity=".45"') for i in range(17)) + rr(100, -36, 46, 72, 14, "#d9743a") + "".join(rr(x, -54, 30, 108, 5, "#b7c4cb") for x in (-90, 30)) + circ(-162, 0, 8, AMBER)
    photo = rr(-60, -80, 120, 160, 12, grad((0, "#35719a"), (1, "#143146"))) + circ(-30, -24, 22, "#e0504a") + circ(-30, 34, 22, "#58191b") + circ(26, -60, 8, GREEN)
    limit = rr(-52, -30, 104, 170, 10, grad((0, "#c9a23f"), (1, "#6b5116"))) + circ(0, 10, 24, "#26343f") + put(rr(-9, -150, 18, 150, 8, "#c9d5db") + circ(0, -150, 28, "#26343f") + circ(0, -150, 10, "#c9d5db"), 0, 10, 1, 24)
    belt = rr(560, 690, 1300, 66, 33, "#0d161d") + "".join(circ(600 + i * 122, 723, 25, "#7f909b") + circ(600 + i * 122, 723, 9, "#1a2630") for i in range(11)) + rect(640, 756, 34, 90, "#33434f") + rect(1660, 756, 34, 90, "#33434f")
    boxes = "".join(rr(x, 690 - h, w, h, 5, grad((0, c), (1, c2))) + rect(x + w / 2 - 9, 690 - h, 18, h, "#fff", 'opacity=".16"') for x, w, h, c, c2 in ((1060, 170, 150, "#d7a46a", "#8a5c2e"), (1420, 150, 120, "#b9c6cd", "#5b6d78")))
    beam = poly([(1040, 306), (1330, 548), (1350, 520)], "#ff5a50", 'opacity=".5"') + glow(1330, 540, 60, "#ff5a50", .8)
    return bench("slate", "racks", 26, belt, boxes) + put(prox, 790, 600, 1.05) + glow(950, 600, 60, AMBER, .5) + beam + put(photo, 1080, 300, 1.2) + put(limit, 1640, 300, 1.25) + wire("M1010 260C940 120 820 160 760 60", "#26333d", 11) + wire("M622 600C540 600 560 420 500 380", "#26333d", 11)


@picture("timing-relay-circuit")
def _():
    k = 1.4
    xc = cx(1080, k=k)
    o = drops(xc, 90, 300) + put(timer(angle=70), 700, 206, 1.45) + put(contactor(True, "M"), 1080, 206, k)
    o += wire("M762 580C762 760 980 760 1000 640S1080 150 1330 246", AMBER, 9) + wire("M820 580C820 800 1330 800 1330 560", "#c43c34", 9)
    clock = circ(1640, 400, 142, grad((0, "#c3d0d7"), (1, "#5b6d78"))) + circ(1640, 400, 122, "#0f1c27") + f'<path d="M1640 400V290A110 110 0 0 1 1735.3 455Z" fill="{AMBER}" opacity=".85"/>' + "".join(line([(1640 + 112 * cos(j * pi / 6), 400 + 112 * sin(j * pi / 6)), (1640 + 98 * cos(j * pi / 6), 400 + 98 * sin(j * pi / 6))], "#dfe8ec", 5) for j in range(12)) + circ(1640, 400, 10, "#fff")
    return panel(27, "teal", o, clock)


@picture("magnetic-starting-and-jogging-circuits")
def _():
    k = 1.32
    xc = cx(700, k=k)
    o = drops(xc, 90, 320) + put(contactor(True, "M"), 700, 150, k) + drops([700 + 290 * (.24 + .26 * i) for i in range(3)], 520, 830) + put(overload(), 700, 540, k)
    o += wire("M940 210C1050 210 1080 430 1200 430", AMBER, 9) + wire("M940 500C1060 500 1080 640 1200 640", "#c43c34", 9)
    return panel(28, "slate", o, put(station([("push", GREEN, "START"), ("push", AMBER, "JOG"), ("mush", RED, "STOP")]), 1190, 190, 1.4), put(station([("lamp", GREEN, "RUN")]), 1520, 330, 1.2))


@picture("two-and-three-wire-control")
def _():
    o = room("green", "shelf", 29)
    a = put(station([("select", "", "HAND-OFF-AUTO")], 220, ""), 640, 330, 1.2)
    b = put(station([("push", GREEN, "START"), ("push", RED, "STOP")], 190), 1240, 250, 1.35)
    o += "".join(wire(f"M{700 + i * 120} 820C{700 + i * 120} 660 {720 + i * 90} 640 {720 + i * 90} 530", c, 13) for i, c in enumerate(("#c43c34", "#2e6aa0")))
    o += "".join(wire(f"M{1220 + i * 150} 820C{1220 + i * 150} 740 {1300 + i * 66} 740 {1300 + i * 66} 640", c, 13) for i, c in enumerate(("#c43c34", AMBER, "#2e6aa0")))
    t = rr(560, 760, 420, 82, 8, "#33434f") + rr(1120, 760, 500, 82, 8, "#33434f") + text(770, 814, "2 WIRE", 38) + text(1370, 814, "3 WIRE", 38)
    return o + a + b + on_bench(t)


@picture("manual-motor-starter-and-automatic-control")
def _():
    tank = rr(1330, 330, 380, 480, 20, grad((0, "#7f95a3"), (.3, "#c7d4da"), (1, "#3d505d"), x=1, y=0)) + rr(1370, 380, 300, 400, 8, "#0c1b27") + rect(1370, 560, 300, 220, grad((0, "#3fa3d1"), (1, "#0f4666"))) + rect(1370, 556, 300, 8, "#bfe9fb")
    flt = line([(1330, 420), (1500, 540)], "#c9d5db", 9) + circ(1520, 556, 42, grad((0, "#ffb27a"), (1, "#b2452b"))) + rr(1270, 370, 110, 100, 12, grad((0, "#c9a23f"), (1, "#6b5116")))
    return bench("blue", "window", 30, tank, flt) + wire("M760 180C760 60 1240 60 1310 372", AMBER, 11) + put(toggle_starter(True, ("AUTO", "OFF")), 650, 170, 1.35) + wire("M810 650C810 790 900 780 960 790", "#1b252d", 14)


@picture("full-voltage-manual-motor-starter")
def _():
    lines = "".join(wire(f"M{690 + i * 58} 0V240", c, 12) + wire(f"M{690 + i * 58} 610C{690 + i * 58} 800 {1240 + i * 20} 300 {1330 + i * 16} 430", c, 12) for i, c in enumerate(("#c43c34", "#1b252d", "#2e6aa0")))
    return room("slate", "leads", 31) + lines + on_bench(put(motor(("#9ab8a6", "#345a4a", "#10261e")), 1370, B, 1.24)) + put(toggle_starter(True), 580, 150, 1.45)


@picture("manual-motor-starter-forward-and-reverse")
def _():
    arrows = "".join(put(d("M-70 0A70 70 0 1 1 20 66", c, 13) + poly([(6, 38), (46, 72), (-6, 94)], c), x, 210, 1) if s > 0 else f'<g transform="translate({x} 210) scale(-1 1)">{d("M-70 0A70 70 0 1 1 20 66", c, 13)}{poly([(6, 38), (46, 72), (-6, 94)], c)}</g>' for x, s, c in ((1270, 1, GREEN), (1560, -1, AMBER)))
    m = put(motor(("#c9a58f", "#70443a", "#281a1c")), 1420, B, 1.16)
    return room("teal", "racks", 32) + wire("M620 620C620 760 960 760 1080 620S1380 340 1410 440", "#c43c34", 12) + wire("M890 620C890 700 1000 700 1130 600S1390 380 1430 440", "#2e6aa0", 12) + arrows + on_bench(m) + put(toggle_starter(True, ("FWD", "OFF")), 500, 200, 1.18) + put(toggle_starter(False, ("REV", "OFF")), 790, 200, 1.18)


@picture("zen-and-the-art-of-plc-programming")
def _():
    st = [(ell(0, -44, 150, 48, grad((0, "#b7c2c8"), (1, "#4c5a64"))), 0), (ell(0, -122, 112, 40, grad((0, "#a3aba6"), (1, "#454f4c"))), 10), (ell(0, -186, 80, 30, grad((0, "#c9bfb0"), (1, "#5d5348"))), -6), (ell(0, -234, 50, 22, grad((0, "#b7c2c8"), (1, "#4c5a64"))), 4)]
    stones = shadow(190) + "".join(put(s, x, 0) for s, x in st)
    sand = "".join(d(f"M60 {900 + i * 26}C500 {880 + i * 30} 900 {930 + i * 24} 1880 {896 + i * 28}", "#d8c49a", 3, 'opacity=".28"') for i in range(7))
    enso = d("M560 210A190 190 0 1 0 640 330", "#e9d9b0", 26, 'opacity=".5"')
    return room("green", "bokeh", 33) + enso + sand + on_bench(put(stones, 500, B, 1.35) + rect(860, 806, 860, 36, "#22333f") + put(plc(6, 4), 880, 460, 1.02))


# ================================================================ electronic motor control

def drv(seed, wall, back, curves, labels, display="60.0", unit="Hz", tone=("#4d606e", "#17232d"), mt=("#79a7bf", "#28566f", "#0d2636"), dc=False, inner=None):
    scr = put(monitor(inner or plot(*curves, labels=labels, m=56), 760, 420), 1390, 560, .92)
    shelf = rect(1010, 556, 760, 18, "#c9d5db") + rect(1010, 574, 760, 10, "#0a141c", 'opacity=".5"')
    m = put(dcmachine() if dc else motor(mt), 1370, B, .8)
    return room(wall, back, seed) + shelf + scr + wire("M790 760C800 900 1040 900 1100 760S1300 540 1350 590", "#26333d", 16) + on_bench(m) + put(drive(display, unit, tone=tone), 610, 140, 1.36)


def pwm(w, h, cycles=1.5, n=46):
    pts, y0 = [], h / 2
    for i in range(n):
        x0, x1 = w * i / n, w * (i + 1) / n
        s = sin(2 * pi * cycles * (i + .5) / n)
        on = (x1 - x0) * min(.92, abs(s) * .95)
        y = y0 - (h * .34 if s > 0 else -h * .34)
        pts += [(x0, y0), (x0, y), (x0 + on, y), (x0 + on, y0), (x1, y0)]
    return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in pts)


@picture("ac-motor-drives")
def _():
    return drv(34, "blue", "racks", None, None, inner=lambda w, h: grid(w, h) + d(pwm(w, h), BLUE, 3.4) + trace(wave(w, h, 1.5, .34), AMBER, 6))


@picture("ac-motor-drives-acceleration-and-deceleration")
def _():
    trap = lambda t: .06 + .8 * (min(1, t / .3) if t < .62 else max(0, 1 - (t - .62) / .32))
    return drv(35, "teal", "window", [(trap, AMBER)], ("time", "speed"), "45.0", mt=("#9ab8a6", "#345a4a", "#10261e"))


@picture("ab-powerflex-drives")
def _():
    o = backplate(36, "slate")
    for i, (disp, x) in enumerate((("30.0", 600), ("60.0", 1010), ("0.0", 1420))):
        o += drops([x + 60 + j * 60 for j in range(3)], 90, 260) + drops([x + 60 + j * 60 for j in range(3)], 700, 880) + put(drive(disp, "Hz", run=i < 2, tone=("#5b6e7c", "#1a2731")), x, 190, 1.16)
    return o


@picture("ab-powerflex-drives-ramp-settings")
def _():
    r = lambda a: (lambda t: .05 + .82 * min(1, t / a))
    s = lambda t: .05 + .82 * (.5 - .5 * cos(pi * min(1, t / .8)))
    return drv(37, "violet", "leads", [(r(.25), GREEN), (r(.55), AMBER), (s, BLUE)], ("ramp time", "Hz"), "10.0", "s", mt=("#a9a3c9", "#4b4674", "#191733"))


@picture("ab-powerflex-drives-dc-injection-braking")
def _():
    speed = lambda t: .82 if t < .4 else max(.04, .82 * (1 - (t - .4) / .2))
    dc = lambda t: .04 if t < .4 else (.55 if t < .74 else .04)
    return drv(38, "ember", "racks", [(dc, RED), (speed, AMBER)], ("time", "speed, DC"), "STOP", "", mt=("#d8a87c", "#7a4b38", "#2a1720"))


@picture("dc-motor-drives")
def _():
    def rect_(w, h):
        p = "M" + "L".join(f"{f(w * i / 400)} {f(h * .78 - h * .56 * abs(sin(3 * pi * i / 400)))}" for i in range(401))
        q = "M" + "L".join(f"{f(w * i / 400)} {f(h * .78 - (h * .56 * abs(sin(3 * pi * i / 400)) if (3 * i / 400) % 1 > .42 else 0))}" for i in range(401))
        return grid(w, h) + d(p, BLUE, 3, 'opacity=".5"') + trace(q, AMBER, 5)
    return drv(39, "slate", "window", None, None, "90", "V DC", ("#6a5a48", "#241c14"), dc=True, inner=rect_)


@picture("dc-motor-drives-speed-and-timing")
def _():
    step = lambda t: .1 + .2 * min(3.6, sum(min(1, max(0, (t - a) / .06)) for a in (.1, .32, .54, .76)))
    return drv(40, "green", "shelf", [(step, GREEN)], ("time", "speed"), "1750", "r/min", ("#6a5a48", "#241c14"), dc=True)


@picture("dc-motor-drives-current-limiting")
def _():
    free = lambda t: .1 + .95 * exp(-((t - .3) / .13) ** 2) + .22 * min(1, t * 4)
    lim = lambda t: min(.56, free(t))
    def inner(w, h):
        y = h - 56 - .56 * (h - 1.6 * 56)
        return plot((lim, AMBER), labels=("time", "current"), m=56)(w, h) + d(curve(lambda t: min(1, free(t)), 56, 34, w - 90, h - 90), "#fff", 3, 'stroke-dasharray="9 8" opacity=".55"') + line([(56, y - 8), (w - 34, y - 8)], RED, 4, 'stroke-dasharray="16 9"') + text(w - 44, y - 24, "LIMIT", 28, RED, "end")
    return drv(41, "ember", "leads", None, None, "LIM", "A", ("#6a5a48", "#241c14"), dc=True, inner=inner)


@picture("soft-starters")
def _():
    def inner(w, h):
        p = "M" + "L".join(f"{f(w * i / 600)} {f(h * .5 - h * .4 * min(1, .22 + 1.05 * i / 600) * sin(22 * pi * i / 600))}" for i in range(601))
        return grid(w, h) + trace(p, AMBER, 4) + d(f"M0 {f(h * .41)}L{f(w * .75)} {f(h * .1)}H{w}", "#fff", 3, 'stroke-dasharray="12 8" opacity=".8"')
    soft = rr(10, 16, 320, 440, 12, "#02070c", 'opacity=".5"') + rr(0, 0, 320, 440, 12, grad((0, "#5b6e7c"), (1, "#1a2731"))) + rr(14, 14, 292, 60, 6, "#0c151c") + screws((66, 160, 254), 44, 17) + rr(14, 366, 292, 60, 6, "#0c151c") + screws((66, 160, 254), 396, 17)
    soft += rr(40, 96, 240, 250, 10, grad((0, "#e3e9ea"), (1, "#a3b1b8")))
    for i, (lab, a) in enumerate((("START", -50), ("RAMP", 20), ("STOP", -10))):
        x, y = 92 + (i % 2) * 130, 156 + (i // 2) * 110
        soft += circ(x, y, 30, "#26343f") + put(line([(0, 6), (0, -24)], "#fff", 6), x, y, 1, a) + text(x, y + 54, lab, 19, "#1a2630")
    soft += circ(222, 250, 10, GREEN) + circ(222, 286, 10, AMBER)
    scr = put(monitor(inner, 760, 420), 1390, 560, .92) + rect(1010, 556, 760, 18, "#c9d5db")
    return room("teal", "leads", 42) + scr + wire("M800 760C800 900 1040 900 1100 760S1300 540 1350 590", "#26333d", 16) + on_bench(put(motor(), 1370, B, .8)) + put(soft, 580, 130, 1.45)


# ================================================================ maintenance

@picture("insulation-testing")
def _():
    m = put(motor(("#9ab8a6", "#345a4a", "#10261e")), 1370, B, 1.26)
    clip = lambda c: rr(-14, -60, 28, 70, 8, c) + poly([(-14, 10), (14, 10), (7, 46), (-7, 46)], "#c9d5db")
    return bench("ember", "shelf", 43, put(megger(28), 680, B, 1.3), m) + wire("M520 760C440 920 900 960 1000 620S1290 250 1340 372", "#c43c34", 12) + wire("M700 760C720 960 1080 960 1120 850S1150 780 1190 800", "#2f7f56", 12) + put(clip("#c43c34"), 1344, 390, 1.1) + put(clip("#2f7f56"), 1206, 800, .9, -60)


@picture("dielectric-absorption-test")
def _():
    def screen(w, h):
        fn = lambda t: .06 + .8 * (1 - exp(-3.2 * t))
        o = plot((fn, GREEN), labels=("minutes", "MΩ"), m=62)(w, h)
        for t, s in ((.1, "1"), (.98, "10")):
            x, y = 62 + t * (w - 99), 37 + (h - 99) * (1 - fn(t))
            o += circ(x, y, 13, "#fff") + text(x + (26 if t < .5 else -4), h - 72, s, 28)
        return o
    return bench("teal", "racks", 44, put(monitor(screen, 700, 440), 1420, B), put(megger(12), 860, B, .94), put(ctrafo(), 430, B, .94)) + wire("M740 790C700 920 540 900 520 760S500 540 477 530", "#c43c34", 10) + wire("M808 790C760 1010 340 980 300 820S330 480 336 528", "#1b252d", 10)


@picture("current-transformer-testing")
def _():
    o = "".join(rect(x - 30, B - 90, 60, 90, "#26343f") + put(ct(150, c), x, B - 230) for x, c in ((650, RED), (1010, AMBER), (1370, BLUE)))
    return bench("blue", "racks", 45, o, put(meter("A~", reading="5.00"), 1700, B, 1.08)) + wire("M1350 430C1360 250 1560 260 1600 560S1640 760 1650 790", "#c43c34", 9) + wire("M1396 430C1420 330 1540 340 1580 640S1660 940 1700 800", "#1b252d", 9)


@picture("ac-motor-maintenance")
def _():
    cy = B - 260
    sh = rect(470, cy - 13, 1300, 26, grad((0, "#8c9ba4"), (.25, "#f1f5f6"), (.6, "#8c9ba4"), (1, "#40505b")))
    st = steel()
    bell = lambda s: put(poly([(0, -170), (46, -150), (70, -60), (70, 60), (46, 150), (0, 170)], st) + rect(-14, -182, 20, 364, "#79a7bf") + ell(72, 0, 14, 50, "#1a2630"), 0, 0) if s > 0 else f'<g transform="scale(-1 1)">{poly([(0, -170), (46, -150), (70, -60), (70, 60), (46, 150), (0, 170)], st)}{rect(-14, -182, 20, 364, "#79a7bf")}</g>'
    bear = lambda: ell(0, 0, 24, 64, grad((0, "#eef3f4"), (1, "#7b8b95"))) + ell(3, 0, 15, 42, "#1a2630") + ell(4, 0, 10, 26, "#c9d5db")
    rot = rr(-150, -96, 300, 192, 10, steel("#c3d0d7", "#6f828e", "#2c3a44")) + "".join(line([(-140 + i * 24, 92), (-128 + i * 24, -92)], "#26343f", 5) for i in range(12)) + rr(-172, -88, 24, 176, 6, "#e0b98f") + rr(148, -88, 24, 176, 6, "#e0b98f")
    fan = "".join(put(ell(0, -58, 18, 52, "#d9743a"), 0, 0, 1, a) for a in range(0, 360, 60)) + circ(0, 0, 24, "#26343f")
    o = sh + put(bell(-1), 560, cy) + put(bear(), 680, cy) + put(rot, 900, cy) + put(bear(), 1110, cy)
    body = rr(1170, cy - 178, 300, 356, 14, st) + "".join(rect(1180, cy - 166 + i * 23, 280, 7, "#79a7bf", f'opacity="{.7 - i * .035:.2f}"') for i in range(15)) + ell(1172, cy, 46, 176, "#17232d") + "".join(line([(1172 + 26 * cos(k * pi / 12), cy + 110 * sin(k * pi / 12)), (1172 + 40 * cos(k * pi / 12), cy + 158 * sin(k * pi / 12))], COPPER, 9) for k in range(24)) + ell(1172, cy, 24, 104, "#070f16")
    o += body + put(bell(1), 1560, cy) + put(fan, 1720, cy, 1.25)
    o += "".join(rr(x - 40, cy + 178, 80, B - cy - 178, 6, "#33434f") for x in (560, 900, 1320, 1560))
    return room("slate", "leads", 46) + on_bench(o)


@picture("overcurrent-relay-testing")
def _():
    def screen(w, h):
        o = axes(w, h, 58)
        for k, c in ((.5, BLUE), (1, AMBER), (1.9, RED)):
            t0 = .055 * k
            o += trace(curve(lambda t: .05 + .05 * k / (t0 + t * (1 - t0)), 58 + t0 * (w - 94), 36, (w - 94) * (1 - t0), h - 94), c, 5)
        return o + text(w / 2, h - 18, "current", 24) + f'<g transform="translate(30 {f(h / 2)}) rotate(-90)">{text(0, 0, "time", 24)}</g>'
    disc = rr(0, 0, 330, 480, 16, grad((0, "#26343f"), (1, "#0d161d"))) + rr(22, 22, 286, 436, 10, grad((0, "#4d6170"), (1, "#1a2833"))) + rr(60, 60, 210, 60, 5, "#c9b06a") + "".join(line([(76 + i * 18, 66), (76 + i * 18, 84 if i % 5 else 96)], "#26343f", 3) for i in range(11)) + ell(165, 270, 120, 28, grad((0, "#eef3f4"), (1, "#80909a"))) + ell(165, 262, 118, 25, "#c3ced4") + rect(159, 160, 12, 220, "#d9b36a") + rr(95, 320, 140, 90, 6, COPPER) + "".join(rect(97, 326 + i * 9, 136, 3, "#6a3517") for i in range(9)) + poly([(30, 30), (150, 30), (70, 450), (30, 450)], "#fff", 'opacity=".07"')
    return bench("violet", "racks", 47, put(disc, 560, B - 600, 1.25), put(monitor(screen, 760, 500), 1420, B))


@picture("transformer-acceptance-test-2019")
def _():
    return transformer_test(48, "blue", "window", False)


@picture("transformer-acceptance-test-2020")
def _():
    return transformer_test(49, "green", "racks", True)


def drybox(w=560, h=560, tone=("#a7b8bf", "#5d7480")):
    o = shadow(w * .6) + rr(-w / 2, -h, w, h - 14, 10, grad((0, tone[0]), (1, tone[1]))) + rect(-w / 2 + 24, -14, 90, 14, "#17222b") + rect(w / 2 - 114, -14, 90, 14, "#17222b")
    o += "".join(rr(-w / 2 + 40 + i * (w - 80) / 12, -h + 30, 24, 56, 5, "#16232d") + rr(-w / 2 + 40 + i * (w - 80) / 12, -92, 24, 48, 5, "#16232d") for i in range(12))
    return o


def transformer_test(seed, wall, back, opened):
    if opened:
        t = drybox(620, 600, ("#4d606c", "#22303a")) + rr(-280, -490, 560, 380, 8, "#0c161d") + "".join(put(rect(-20, -170, 40, 340, "#7d8f9b") + "".join(rr(-68, -150 + i * 20, 136, 17, 8, grad((0, "#ffd2a0"), (.4, COPPER), (1, "#5a2c14"))) for i in range(15)), x, -300) for x in (-180, 0, 180)) + rect(-250, -490, 500, 26, "#7d8f9b") + rect(-250, -134, 500, 24, "#7d8f9b")
        rest = put(megger(20), 1560, B, 1.05)
        leads = wire("M1420 790C1360 940 1240 900 1210 780S1190 600 1160 560", "#c43c34", 10) + wire("M1500 790C1500 980 1180 980 1160 836", "#2f7f56", 10)
    else:
        plate = rr(-130, -400, 260, 180, 6, grad((0, "#eef2f2"), (1, "#a9b6bc"))) + text(0, -362, "kVA   V   %Z", 25, "#26343f") + "".join(rect(-108, -342 + i * 22, 216 - (i % 3) * 40, 6, "#5d6d78") for i in range(5))
        t = drybox(620, 600) + plate
        clip = rr(-140, -400, 280, 400, 14, "#8a5c2e") + rr(-122, -372, 244, 352, 4, "#f3f1e6") + rr(-56, -414, 112, 40, 8, "#8fa1ac") + "".join(rr(-100, -340 + i * 54, 30, 30, 4, "#fff", 'stroke="#33434f" stroke-width="4"') + rect(-54, -330 + i * 54, 150 - (i % 2) * 34, 8, "#7c8a93") + (d(f"M-95 {-326 + i * 54}l10 12l20 -26", "#2f9a5c", 7) if i < 4 else "") for i in range(6))
        rest = put(clip, 1590, B, 1.12) + put(meter("Ω", reading="TTR"), 640, B, .9)
        leads = wire("M610 790C600 900 760 900 800 760S860 600 900 560", "#c43c34", 9)
    return bench(wall, back, seed, put(t, 1080 if not opened else 980, B, 1.06), rest) + leads


# ================================================================ transformers

@picture("single-phase-transformer")
def _():
    return bench("blue", "shelf", 50, put(ctrafo(), 1120, B, 1.85), text(985, 325, "H1   H2", 40, "#0d1822"), text(1255, 325, "X1   X2", 40, "#0d1822")) + wire("M940 240C900 120 700 160 620 300S480 700 420 838", "#c43c34", 12) + wire("M1028 240C1000 60 640 100 550 280S400 660 340 838", "#1b252d", 12) + wire("M1212 240C1240 60 1620 110 1700 290S1820 660 1870 838", "#1b252d", 12) + wire("M1305 240C1340 110 1560 180 1620 340S1740 700 1800 838", "#2e6aa0", 12)


@picture("transformer-polarity-and-autotransformer")
def _():
    a = put(ctrafo(s1="●", s2="●"), 740, B, 1.36)
    core = rr(-60, -520, 120, 500, 8, grad((0, "#8c9ba5"), (1, "#3c4c58")))
    w = "".join(rr(-104, -470 + i * 27, 208, 23, 11, grad((0, "#ffd2a0"), (.4, COPPER if i < 9 else "#c65a34"), (1, "#5a2c14"))) for i in range(15))
    b = put(shadow(200) + rr(-150, -22, 300, 22, 5, "#1a2731") + core + w, 1420, B, 1.1)
    taps = "".join(wire(f"M1530 {y}H1700", c, 11) + node(1700, y) for y, c in ((340, "#c43c34"), (600, AMBER), (780, "#1b252d")))
    return bench("violet", "window", 51, a, b, taps)


@picture("transformer-voltage-regulation")
def _():
    g = "".join(put(gauge("V", a, 120, "0", ""), x, 300) + text(x, 470, t, 30) for x, a, t in ((820, 26, "NO LOAD"), (1420, 14, "FULL LOAD")))
    lamps = "".join(put(bulb(44), 1500 + i * 130, B - 80) for i in range(3))
    return room("teal", "leads", 52) + rr(640, 140, 960, 370, 16, "#17232d", 'opacity=".85"') + g + on_bench(put(ctrafo(), 900, B, 1.0) + rr(1420, B - 34, 420, 34, 8, "#33434f") + lamps) + wire("M1000 520C1040 440 1240 640 1300 740S1400 830 1440 824", "#c43c34", 10) + wire("M950 520C980 400 1180 640 1250 760S1380 860 1440 836", "#1b252d", 10)


@picture("transformer-voltage-regulation-and-efficiency")
def _():
    eff = lambda t: .0 + .92 * (1 - exp(-7 * t)) - .1 * t * t
    return bench("ember", "racks", 53, put(ctrafo("#ffb070", "#d9743a"), 640, B, 1.36), put(monitor(plot((eff, GREEN), (lambda t: .74 - .18 * t, AMBER), labels=("load", "efficiency, volts")), 820, 520), 1360, B))


@picture("transformer-saturation-curve")
def _():
    sat = lambda t: .9 * tanh(2.6 * t) / tanh(2.6)
    def inner(w, h):
        x, y = 64 + .42 * (w - 102), 38 + (h - 102) * (1 - sat(.42))
        return plot((sat, AMBER), labels=("exciting current", "volts"))(w, h) + line([(64, h - 64), (64 + .42 * (w - 102), 60)], "#fff", 2.6, 'stroke-dasharray="9 8" opacity=".6"') + circ(x, y, 13, "#fff") + text(x + 86, y + 46, "knee", 28)
    return bench("blue", "bokeh", 54, put(monitor(inner, 880, 540), 1300, B), put(ctrafo(), 600, B, 1.3))


def lv(seed, wall, back, series):
    """Laboratory transformer feeding resistor, inductor and capacitor modules."""
    y = 470 if series else 330
    o = put(board(820, 640), 1370, B) + put(ctrafo(), 680, B, 1.2)
    if series:
        o += wire("M1030 420H1710V720H1030Z", COPPER, 11) + put(resistor(170, 64), 1160, 420) + put(coil(180, 96, 9), 1400, 420) + put(capacitor(90, 150), 1610, 420, 1, 90)
        ends = ((1030, 420), (1030, 720))
    else:
        o += wire("M1030 330H1660M1030 730H1660", COPPER, 11)
        for x, p in ((1140, put(resistor(200, 70), 0, 0, 1, 90)), (1390, put(coil(200, 104, 9), 0, 0, 1, 90)), (1640, capacitor(110, 200))):
            o += wire(f"M{x} 330V730", COPPER, 11) + put(p, x, 530) + node(x, 330) + node(x, 730)
        ends = ((1030, 330), (1030, 730))
    o += "".join(node(*p) for p in ends)
    o += wire(f"M740 442C770 330 900 {ends[0][1]} 1030 {ends[0][1]}", "#c43c34", 11) + wire(f"M800 442C860 420 860 {ends[1][1]} 1030 {ends[1][1]}", "#1b252d", 11)
    return room(wall, back, seed) + on_bench(o)


@picture("transformer-series-rlc")
def _():
    return lv(55, "violet", "shelf", True)


@picture("transformer-parallel-rlc")
def _():
    return lv(56, "green", "window", False)


@picture("phase-angle-effect-of-transformer-configurations")
def _():
    v = [(90, 1, RED, "A"), (-30, 1, AMBER, "B"), (210, 1, BLUE, "C"), (60, .72, "#ff9d95", "a"), (-60, .72, "#ffdf9e", "b"), (180, .72, "#b5e2ff", "c")]
    inner = lambda w, h: phasors(*v)(w, h) + d(f"M{f(w / 2)} {f(h / 2 - 92)}A92 92 0 0 1 {f(w / 2 + 46)} {f(h / 2 - 79.7)}", "#fff", 5) + text(w / 2 + 40, h / 2 - 112, "30°", 28, "#fff")
    return bench("slate", "racks", 57, put(monitor(inner, 860, 560), 1230, B), put(ctrafo(), 560, B, 1.05))


def bank(seed, tone, n=3, primary="", secondary=""):
    """Pole-mounted transformer bank against the sky, seen from below."""
    o = dusk(seed, tone, 960)
    px, col = 1120, grad((0, "#2a1d16"), (.3, "#7a5a42"), (1, "#2a1d16"), x=1, y=0)
    for x, y, h in ((260, 966, 330), (60, 975, 420)):
        o += wood_pole(x, y, h, "#152633")[0]
    o += rect(px - 38, 0, 76, H, col)
    o += rr(px - 640, 128, 1280, 40, 6, grad((0, "#9a7656"), (1, "#3e2b1e")))
    pins = [px - 560, px - 90, px + 560] if n == 3 else [px - 560, px + 100, px + 560]
    for i, x in enumerate(pins):
        o += rect(x - 6, 92, 12, 36, "#7f8e97") + "".join(ell(x, 88 - j * 13, 24 - j * 3, 8, "#8d5a44") for j in range(4))
        o += d(f"M-20 {64 + i * 5}C{f(x / 3)} {96 + i * 6} {f(x * .7)} {74 + i * 4} {x} 44C{f(x + 200)} {90} {f(W - 200)} {90 + i * 8} {W + 20} {52 + i * 8}", "#0a141c", 5)
    xs = (px - 330, px, px + 330) if n == 3 else (px - 215, px + 215)
    o += rr(px - 480, 560, 960, 34, 5, "#5d6d78") + rect(px - 480, 594, 960, 8, "#26343f")
    for i, x in enumerate(xs):
        o += wire(f"M{x} 232C{x} 150 {pins[i]} 220 {pins[i]} 130", "#1b252d", 7)
        o += put(can(270, ("#8ba3b0", "#9fb0a8", "#a9a3b0")[i]), x, 620, 1.16)
    for i, c in enumerate((RED, "#18222b", BLUE)):
        y = 722 + i * 40
        o += d(f"M{px - 620} {y + 20}C{px - 300} {y} {px + 300} {y} {px + 620} {y + 20}", "#0a141c", 11) + d(f"M{px - 620} {y + 20}C{px - 300} {y} {px + 300} {y} {px + 620} {y + 20}", c, 5, 'opacity=".75"')
        if i < len(xs):
            o += "".join(d(f"M{xs[i] + k} 470C{xs[i] + k * 1.8} 660 {xs[i] + k} {y - 40} {xs[i] + k * .6} {y + 6}", "#0a141c", 7) for k in (-54, 54))
    badge = lambda x, s: circ(x, 890, 82, "#0b1b2a", f'opacity=".88" stroke="{AMBER}" stroke-width="5"') + s
    shapes = {"Y": lambda x: d(f"M{x} 890V936M{x} 890L{x - 42} 858M{x} 890L{x + 42} 858", "#fff", 9), "D": lambda x: d(f"M{x} 846L{x + 46} 922H{x - 46}Z", "#fff", 9), "V": lambda x: d(f"M{x + 46} 922H{x - 46}L{x} 846", "#fff", 9)}
    return o + badge(px - 130, shapes[primary](px - 130)) + badge(px + 130, shapes[secondary](px + 130)) + d(f"M{px - 26} 890H{px + 22}M{px + 6} 872L{px + 26} 890L{px + 6} 908", AMBER, 8)


@picture("wye-wye-transformer")
def _():
    return bank(58, "gold", 3, "Y", "Y")


@picture("delta-wye-transformer")
def _():
    return bank(59, "rose", 3, "D", "Y")


@picture("open-delta-and-broken-delta-transformer")
def _():
    return bank(60, "teal", 2, "V", "V")


@picture("unbalanced-transformer")
def _():
    v = [(90, 1, RED, "A"), (-22, .8, AMBER, "B"), (214, .88, BLUE, "C")]
    return bench("ember", "leads", 61, put(ctrafo(s1="T1"), 520, B, .84), put(ctrafo(s1="T2"), 830, B, .84), put(ctrafo("#ffb070", "#d9743a", s1="T3"), 1210, B, 1.24)) + rect(1440, 556, 420, 16, "#c9d5db") + put(monitor(phasors(*v, r=.33), 430, 350), 1650, 560, .95)


@picture("three-phase-loads")
def _():
    o = put(board(1260, 660), 1090, B)
    ph = (RED, AMBER, BLUE)
    c, tips = (800, 540), ((800, 270), (580, 690), (1020, 690))
    for (x, y), col, r in zip(tips, ph, (90, -34, 34)):
        o += wire(f"M{c[0]} {c[1]}L{x} {y}", col, 11) + put(resistor(160, 62), (c[0] + x) / 2, (c[1] + y) / 2, 1, r) + node(x, y)
    o += node(*c) + text(800, 610, "N", 32)
    tri = ((1390, 270), (1160, 690), (1620, 690))
    for k, r in ((0, -61.3), (1, 0), (2, 61.3)):
        (x1, y1), (x2, y2) = tri[k], tri[(k + 1) % 3]
        o += wire(f"M{x1} {y1}L{x2} {y2}", COPPER, 11) + put(resistor(160, 62), (x1 + x2) / 2, (y1 + y2) / 2, 1, r)
    for (x, y), col, (dx, dy) in zip(tri, ph, ((0, -50), (-44, 46), (44, 46))):
        o += wire(f"M{x} {y}L{x + dx} {y + dy}", col, 11) + node(x, y)
    return room("blue", "racks", 62) + on_bench(o)


@picture("three-phase-metering")
def _():
    o = room("slate", "bokeh", 63)
    m = rr(930, 130, 460, 660, 18, grad((0, "#aebdc5"), (1, "#53656f"))) + circ(1160, 390, 212, "#26343f") + circ(1160, 390, 196, grad((0, "#d9e6ec"), (1, "#7d929e"))) + circ(1160, 390, 172, "#10202b")
    m += rr(1030, 296, 260, 88, 8, grad((0, "#c9dcc6"), (1, "#93ab94"))) + text(1160, 358, "08421", 56, "#18241d", weight=700) + text(1160, 424, "kWh  3Ø", 30) + ell(1160, 474, 110, 15, "#c9d5db") + rect(1100, 466, 26, 16, "#1a2630") + poly([(1010, 300), (1120, 210), (1040, 520), (990, 460)], "#fff", 'opacity=".1"')
    m += "".join(circ(1040 + i * 60, 700, 17, "#d9b36a") + circ(1040 + i * 60, 700, 7, "#4e3d17") for i in range(5))
    lines = ""
    for i, c in enumerate((RED, AMBER, BLUE)):
        y = 250 + i * 215
        lines += wire(f"M0 {y}H{W}", c, 40) + put(ct(98, c, False), 600, y) + rect(566, y - 20, 70, 40, c) + put(ct(98, c, False), 1700, y) + rect(1666, y - 20, 70, 40, c)
        lines += wire(f"M620 {y - 120}C680 {y - 190} 860 {y - 40} 940 {700 - i * 18}", "#1b252d", 8)
    return o + lines + m


@picture("per-unit-loads")
def _():
    def inner(w, h):
        o = grid(w, h, 16, 9)
        zones = ((0, .32, RED, "1.0 pu"), (.32, .68, AMBER, "1.0 pu"), (.68, 1, BLUE, "1.0 pu"))
        for a, b, c, t in zones:
            o += rect(w * a, 0, w * (b - a), h, c, 'opacity=".1"') + text(w * (a + b) / 2, 70, t, 38, c)
        y = h * .48
        o += d(f"M40 {y}H{w - 40}", "#e8f3f8", 7)
        for x in (.32, .68):
            o += rect(w * x - 46, y - 40, 92, 80, "#0c2536") + "".join(circ(w * x + s * 18, y, 30, "none", 'stroke="#e8f3f8" stroke-width="6"') for s in (-1, 1))
        for x in (.12, .5, .88):
            o += rect(w * x - 5, y - 60, 10, 120, "#e8f3f8")
        for x, c in ((.5, AMBER), (.88, BLUE)):
            o += d(f"M{f(w * x)} {y + 60}V{h * .8}", c, 6) + poly([(w * x - 20, h * .78), (w * x + 20, h * .78), (w * x, h * .87)], c)
        return o + circ(w * .045, y, 32, "#0c2536", 'stroke="#ffb84a" stroke-width="6"') + d(f"M{f(w * .045 - 17)} {y}c6 -22 13 -22 17 0s11 22 17 0", AMBER, 5)
    return bench("violet", "window", 64, put(monitor(inner, 1160, 600), 1110, B))


# ================================================================ ETAP power system studies (generic one-line drawings)

def oneline(w, h, fault=None, flows=False, buses=3, ink="#e8f3f8", tone=AMBER, vals=True, seed=2):
    """One-line diagram: source, transformer, main bus and feeders."""
    rng = random.Random(seed)
    o, cxx = grid(w, h, 20, 12) if ink == "#e8f3f8" else "", w * .5
    top, main, low = h * .1, h * .44, h * .76
    o += circ(cxx, top, h * .05, "none", f'stroke="{tone}" stroke-width="5"') + d(f"M{f(cxx - 14)} {f(top)}c5 -18 10 -18 14 0s9 18 14 0", tone, 4)
    o += d(f"M{f(cxx)} {f(top + h * .05)}V{f(h * .2)}M{f(cxx)} {f(h * .33)}V{f(main)}", ink, 5)
    o += "".join(circ(cxx, h * y, h * .042, "none", f'stroke="{ink}" stroke-width="5"') for y in (.24, .29))
    o += rr(cxx - 9, h * .37 - 9, 18, 18, 2, "#d8453b" if fault != "main" else "#fff")
    o += line([(w * .1, main), (w * .9, main)], tone, 10) + text(w * .1, main - 18, "Bus 1", 24, ink, "start")
    for i in range(buses):
        x = w * (.2 + .6 * i / max(1, buses - 1))
        o += d(f"M{f(x)} {f(main)}V{f(low)}", ink, 5) + rr(x - 9, main + 30, 18, 18, 2, "#d8453b")
        o += rect(x - 26, main + (low - main) * .42, 52, 58, "#0c2536" if ink == "#e8f3f8" else "#e9eeee") + "".join(circ(x, main + (low - main) * .42 + 18 + k * 22, 17, "none", f'stroke="{ink}" stroke-width="4"') for k in (0, 1))
        o += line([(x - w * .08, low), (x + w * .08, low)], tone, 8)
        if i % 2:
            o += d(f"M{f(x)} {f(low)}V{f(low + 34)}", ink, 5) + poly([(x - 15, low + 30), (x + 15, low + 30), (x, low + 56)], ink)
        else:
            o += d(f"M{f(x)} {f(low)}V{f(low + 20)}", ink, 5) + circ(x, low + 44, 24, "none", f'stroke="{ink}" stroke-width="5"') + text(x, low + 53, "M", 24, ink)
        if flows:
            for q in (.2, .84):
                y = main + (low - main) * q
                o += poly([(x - 13, y - 9), (x + 13, y - 9), (x, y + 15)], GREEN)
            if vals:
                o += text(x + 28, main + (low - main) * .3, "kW + jkvar", 19, GREEN, "start")
    if fault:
        fx, fy = (cxx, main) if fault == "main" else (w * .8, low)
        o += glow(fx, fy, 190, "#ff6b3c", .85) + poly([(fx + 14, fy - 100), (fx - 34, fy + 8), (fx - 4, fy + 8), (fx - 22, fy + 84), (fx + 36, fy - 26), (fx + 6, fy - 26)], "#fff1b8", 'stroke="#ff7a3c" stroke-width="4"')
    return o


@picture("etap-1-introduction-to-etap")
def _():
    def inner(w, h):
        o = rect(0, 0, w, 40, "#1d4a66") + "".join(rr(14 + i * 40, 8, 26, 24, 4, "#8fd0e8", 'opacity=".55"') for i in range(12)) + rect(w - 76, 40, 76, h, "#143547")
        o += "".join(circ(w - 38, 82 + i * 58, 17, "none", 'stroke="#8fd0e8" stroke-width="4"') if i % 2 else rr(w - 55, 66 + i * 58, 34, 32, 3, "none", 'stroke="#8fd0e8" stroke-width="4"') for i in range(8))
        return f'<g transform="translate(0 40)">{oneline(w - 76, h - 40, buses=2, seed=1)}</g>' + o + poly([(w * .62, h * .6), (w * .62, h * .6 + 44), (w * .62 + 11, h * .6 + 34), (w * .62 + 30, h * .6 + 34)], "#fff", 'stroke="#10202b" stroke-width="3"')
    return bench("blue", "window", 65, put(monitor(inner, 1080, 620), 1110, B))


@picture("etap-2-short-circuit-study")
def _():
    return bench("ember", "racks", 66, put(monitor(lambda w, h: oneline(w, h, "main"), 1100, 620), 1110, B))


@picture("etap-3-bus-fault-study")
def _():
    def inner(w, h):
        o = grid(w, h, 20, 12)
        P = [(w * .22, h * .3), (w * .78, h * .3), (w * .5, h * .76)]
        o += d(f"M{f(P[0][0])} {f(P[0][1])}H{f(P[1][0])}L{f(P[2][0])} {f(P[2][1])}Z", "#e8f3f8", 6)
        for i, (x, y) in enumerate(P):
            o += line([(x - 90, y), (x + 90, y)], AMBER, 13) + (text(x + 112, y + 10, "Bus 3", 28, "#e8f3f8", "start") if i == 2 else text(x - 90, y - 22, f"Bus {i + 1}", 28, "#e8f3f8", "start"))
            if i < 2:
                o += d(f"M{f(x)} {f(y)}V{f(y - 60)}", "#e8f3f8", 6) + circ(x, y - 88, 29, "#0c2536", f'stroke="{AMBER}" stroke-width="5"') + d(f"M{f(x - 14)} {f(y - 88)}c5 -18 10 -18 14 0s9 18 14 0", AMBER, 4)
        x, y = P[2]
        for a, b in ((P[0], P[2]), (P[1], P[2])):
            for t in (.4, .62):
                ax, ay = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                o += circ(ax, ay, 9, RED) + glow(ax, ay, 40, RED, .6)
        return o + glow(x, y, 220, "#ff6b3c", .9) + poly([(x + 16, y - 110), (x - 38, y + 8), (x - 4, y + 8), (x - 24, y + 96), (x + 42, y - 28), (x + 8, y - 28)], "#fff1b8", 'stroke="#ff7a3c" stroke-width="4"')
    return bench("violet", "bokeh", 67, put(monitor(inner, 1080, 620), 1110, B))


@picture("load-flow-analysis")
def _():
    return bench("green", "racks", 68, put(monitor(lambda w, h: oneline(w, h, flows=True), 1100, 620), 1110, B))


@picture("etap-project-power-flow-between-buses")
def _():
    def inner(w, h):
        o = grid(w, h, 20, 12)
        for x, t, a in ((.2, "Bus A", 18), (.8, "Bus B", -14)):
            o += line([(w * x, h * .26), (w * x, h * .74)], AMBER, 15) + text(w * x, h * .2, t, 34)
            o += put(d("M0 0H92M70 -13L94 0L70 13", BLUE, 6), w * x - 46, h * .9, 1, -a)
        for y in (.38, .5, .62):
            o += line([(w * .2, h * y), (w * .8, h * y)], "#e8f3f8", 6) + rr(w * .5 - 44, h * y - 14, 88, 28, 5, "#0c2536", 'stroke="#e8f3f8" stroke-width="5"')
            o += "".join(poly([(w * x, h * y - 15), (w * x, h * y + 15), (w * x + 26, h * y)], GREEN) for x in (.3, .37, .62, .69))
        return o + text(w * .5, h * .27, "P →", 40, GREEN) + text(w * .5, h * .8, "Q →", 40, BLUE)
    return bench("teal", "shelf", 69, put(monitor(inner, 1080, 600), 1110, B))


@picture("etap-project-load-flow-printout")
def _():
    def sheet(kind):
        o = rr(8, 12, 520, 680, 4, "#02070c", 'opacity=".45"') + rr(0, 0, 520, 680, 3, grad((0, "#fdfcf6"), (1, "#dcdfdc")))
        if kind:
            return o + f'<g transform="translate(20 30)">{oneline(480, 620, flows=True, ink="#2b3a45", tone="#b0621c", vals=False)}</g>'
        o += text(40, 62, "LOAD FLOW REPORT", 30, "#26343f", "start")
        for r in range(21):
            y = 96 + r * 26
            o += (rect(34, y - 5, 452, 26, "#c9dbe4", 'opacity=".5"') if r % 2 == 0 else "") + "".join(rect(x, y + 4, w0 - (r * 7 + x) % 17, 7, "#5d6d78") for x, w0 in ((44, 82), (156, 56), (242, 60), (328, 56), (416, 58)))
        return o
    lamp = poly([(980, 0), (1240, 0), (1900, 1080), (420, 1080)], "#ffe2a3", 'opacity=".07"')
    desk = rect(0, 0, W, H, grad((0, "#3a2a22"), (1, "#1a1210"))) + "".join(d(f"M0 {i * 74}C600 {i * 74 + 22} 1200 {i * 74 - 24} 1920 {i * 74 + 10}", "#0c0807", 3, 'opacity=".45"') for i in range(16)) + glow(1130, 420, 1100, "#ffcf8a", .5, 720)
    pen = put(rr(-150, -10, 270, 20, 9, "#1d4a66") + poly([(120, -10), (120, 10), (160, 0)], "#d9b36a"), 1640, 880, 1.2, -32)
    return desk + lamp + put(sheet(1), 1090, 170, 1.18, 7) + put(sheet(0), 560, 190, 1.18, -5) + pen


# ================================================================ power quality

@picture("power-quality-lab-1-neutral-to-ground-voltage")
def _():
    o = room("blue", "bokeh", 70)
    p = rr(1010, 130, 440, 640, 22, "#02070c", 'opacity=".4" transform="translate(12 18)"') + rr(1010, 130, 440, 640, 22, grad((0, "#fbfaf4"), (1, "#c3cbca")))
    for cy in (300, 600):
        p += rr(1080, cy - 128, 300, 250, 74, grad((0, "#eceeea"), (1, "#b7c0bf"))) + rr(1160, cy - 78, 22, 92, 5, "#1a2329") + rr(1282, cy - 66, 22, 76, 5, "#1a2329") + f'<path d="M1204 {cy + 70}a27 27 0 1 1 54 0v14h-54z" fill="#1a2329"/>'
    p += circ(1230, 450, 13, "#9aa9b0") + line([(1222, 442), (1238, 458)], "#4a5b66", 4)
    probe = lambda c: rr(-15, 0, 30, 190, 13, c) + rr(-22, 20, 44, 18, 8, c) + rect(-4, -52, 8, 54, "#dfe7ea")
    lead = wire("M998 399C840 480 900 960 720 780", "#c43c34", 12) + wire("M1085 827C1000 1010 690 1030 655 780", "#1b252d", 12)
    return o + p + on_bench(put(meter("V~", reading="N–G"), 655, B, 1.42)) + lead + put(probe("#c43c34"), 1166, 310, 1, 62) + put(probe("#26333d"), 1226, 700, 1, 48)


@picture("power-quality-lab-2-true-rms-meters-and-leakage-current")
def _():
    def screen(w, h):
        p = "M" + "L".join(f"{f(w * i / 400)} {f(h * .5 - h * .38 * (abs(sin(4 * pi * i / 400)) ** 9) * (1 if sin(4 * pi * i / 400) > 0 else -1))}" for i in range(401))
        return d(wave(w, h, 2, .38), "#fff", 2.6, 'opacity=".45" stroke-dasharray="8 7"') + trace(p, RED, 5)
    clamp = shadow(120) + d("M-34 -372A76 76 0 1 1 34 -372", "#c43c34", 36) + d("M-34 -372A76 76 0 1 1 34 -372", "#ff8a7a", 6) + rr(-76, -372, 152, 368, 28, grad((0, "#c43c34"), (1, "#5c1713"))) + rr(-56, -330, 112, 80, 7, "#0a1319") + rr(-50, -324, 100, 68, 4, "#b3c9b1") + text(40, -276, "mA", 34, "#18241d", "end") + circ(0, -170, 44, "#1c2933") + rr(-6, -208, 12, 60, 6, "#c4d0d7")
    cable = lambda: wire("M330 420C480 330 740 330 900 200", "#2f7f56", 20)
    DEFS.append('<clipPath id="near"><rect x="0" y="0" width="610" height="1080"/></clipPath>')
    return room("violet", "leads", 71) + cable() + on_bench("".join((put(clamp, 610, B, 1.24), put(scope(screen), 1180, B, 1.16), put(meter("A~", reading="RMS", s2="TRUE"), 1680, B, 1.14)))) + f'<g clip-path="url(#near)">{cable()}</g>'


@picture("power-quality-lab-3-three-phase-power-meter")
def _():
    v = [(90, 1, RED, "V1"), (-30, 1, AMBER, "V2"), (210, 1, BLUE, "V3"), (62, .62, "#ff9d95", "I1"), (-58, .62, "#ffdf9e", "I2"), (182, .62, "#b5e2ff", "I3")]
    face = rr(-420, -640, 840, 630, 24, grad((0, "#d8b04a"), (1, "#7a5716"))) + rr(-394, -614, 788, 578, 16, grad((0, "#33434f"), (1, "#17222b"))) + rr(-366, -588, 540, 440, 8, "#081c2b") + f'<g transform="translate(-366 -588)">{phasors(*v)(540, 440)}</g>'
    face += "".join(rr(206, -588 + i * 62, 158, 46, 7, "#0a1a26") + text(352, -556 + i * 62, t, 25, c, "end") for i, (t, c) in enumerate((("V", RED), ("A", AMBER), ("kW", GREEN), ("kvar", BLUE), ("kVA", "#dcecf7"), ("PF", AMBER), ("Hz", "#dcecf7"))))
    face += "".join(circ(-330 + i * 92, -88, 25, c) + circ(-330 + i * 92, -88, 12, "#c9d5db") for i, c in enumerate((RED, AMBER, BLUE, "#e8eef0", "#2f7f56")))
    leads = "".join(wire(f"M{812 + i * 92} {B - 84}C{800 + i * 60} 1000 {500 + i * 40} 1010 {360 - i * 40} {800 + i * 30}", c, 11) for i, c in enumerate(("#c43c34", AMBER, "#2e6aa0")))
    return bench("teal", "racks", 72, shadow(1) + put(face, 1140, B)) + leads


@picture("power-quality-lab-4-variable-speed-drives-and-harmonics")
def _():
    def inner(w, h):
        o = axes(w, h, 58)
        bars = {1: 1, 3: .06, 5: .62, 7: .42, 9: .04, 11: .24, 13: .18, 17: .12, 19: .09}
        for k, v in bars.items():
            x = 58 + (k - .2) * (w - 110) / 20
            bh = v * (h - 130)
            o += rr(x, h - 58 - bh, 26, bh, 4, BLUE if k == 1 else (AMBER if v > .08 else "#4f7186")) + (text(x + 13, h - 26, str(k), 23) if k in (1, 5, 7, 11, 13, 17, 19) else "")
        return o
    return drv(73, "blue", "leads", None, None, inner=inner, tone=("#5b6e7c", "#1a2731"))


@picture("earth-resistivity")
def _():
    o = dusk(74, "gold", 560)
    for x, h, a in ((1580, 330, 12), (1790, 210, 50)):
        o += poly([(x - 9, 566), (x + 9, 566), (x + 4, 566 - h), (x - 4, 566 - h)], "#e5ecee") + "".join(put(poly([(-7, 0), (7, 0), (2, -h * .55), (-1, -h * .56)], "#f3f6f7"), x, 566 - h, 1, a + k * 120) for k in range(3)) + circ(x, 566 - h, 10, "#c3ced4")
    soil = [(560, "#5a4330", "#3f2d20"), (720, "#6b4a30", "#4a3222"), (880, "#4d3a30", "#2b1f19")]
    rng = random.Random(74)
    for y, a, b in soil:
        o += rect(0, y, W, H - y, grad((0, a), (1, b)))
    for y in (720, 880):
        o += d("M0 %d" % y + "".join(f"Q{x + 60} {y + rng.uniform(-22, 22):.0f} {x + 120} {y}" for x in range(0, W, 120)), "#241811", 5, 'opacity=".5"')
    o += "".join(ell(rng.uniform(0, W), rng.uniform(600, 1070), rng.uniform(5, 26), rng.uniform(4, 15), rng.choice(("#8a6a4c", "#2f2119", "#7c7268")), 'opacity=".5"') for _ in range(150))
    o += rect(0, 548, W, 16, "#2c4a2c") + "".join(line([(x, 552), (x + rng.uniform(-6, 6), 552 - rng.uniform(8, 24))], "#3f6b3a", 3) for x in range(0, W, 9))
    xs = [560, 860, 1160, 1460]
    for k in range(5):
        r = 180 + k * 95
        o += f'<path d="M{1010 - r} 566A{r} {f(r * .82)} 0 0 0 {1010 + r} 566" fill="none" stroke="{AMBER}" stroke-width="4" stroke-dasharray="16 13" opacity="{.8 - k * .13:.2f}"/>'
    for x, c in zip(xs, ("#c43c34", AMBER, "#2f9a5c", "#2e6aa0")):
        o += rect(x - 7, 486, 14, 190, grad((0, "#eef3f4"), (.5, "#8c9ba4"), (1, "#c9d5db"), x=1, y=0)) + poly([(x - 7, 676), (x + 7, 676), (x, 704)], "#8c9ba4") + rect(x - 20, 484, 40, 10, "#c9d5db")
    box = put(megger(-6, "Ω"), 1010, 550, .74)
    o += "".join(wire(f"M{x} 506C{x} 430 {1010 + (i - 1.5) * 60} 580 {1010 + (i - 1.5) * 44} 512", c, 7) for i, (x, c) in enumerate(zip(xs, ("#c43c34", AMBER, "#2f9a5c", "#2e6aa0"))))
    return o + box


@picture("power-quality-lab-6-recording-transients")
def _():
    def screen(w, h):
        pts = []
        for i in range(601):
            t = i / 600
            v = .26 * sin(5 * pi * t)
            if t > .46:
                v += .62 * exp(-(t - .46) * 38) * cos((t - .46) * 210)
            pts.append(f"{f(w * t)} {f(h * (.58 - v))}")
        return trace("M" + "L".join(pts), AMBER, 5) + poly([(w * .46 - 13, 4), (w * .46 + 13, 4), (w * .46, 28)], RED)
    rng = random.Random(75)
    o = dusk(75, "storm", 900)
    main = bolt(rng, (420, -10), (300, 800), .2)
    o += "".join(line(p, c, w0, e) for p, c, w0, e in ((main, "#8cc4ff", 22, 'opacity=".25"'), (main, "#f5fbff", 5, ""))) + glow(360, 380, 520, "#a9d4ff", .6)
    o += rect(0, 0, 60, H, "#0a141c") + rect(0, 0, W, 44, "#0a141c") + rect(560, 0, 26, 842, "#0a141c") + rect(586, 0, W, H, grad((0, "#16242f"), (1, "#22384a"))) + glow(1250, 420, 800, "#3b6c8c", .7)
    o += rect(0, 782, W, H, grad((0, "#26394a"), (.14, "#1a2a3a"), (1, "#0a141f"))) + rect(0, 782, W, 5, "#9fc4dd", 'opacity=".5"')
    return o + on_bench(put(scope(screen), 1210, B, 1.62))


# ================================================================ transmission, protection and control

@picture("medium-transmission-line")
def _():
    o = dusk(76, "rose", 930)
    towers = [(1560, 960, 860), (1010, 936, 470), (740, 928, 280), (590, 922, 170)]
    ends = []
    drawn = ""
    for (x, y, h), c in list(zip(towers, ("#0a1826", "#152a40", "#2b3c58", "#46506e")))[::-1]:
        t, e = lattice(x, y, h, c, .9)
        drawn += t
        ends.insert(0, e)
    first = [(px + 820, py - 210) for px, py in ends[0]]
    for i in range(7):
        for a, b, drop, w0 in zip([first] + ends, ends, (150, 96, 44, 20), (4, 3, 1.9, 1.2)):
            drawn += line(sag(a[i], b[i], drop), "#0a1826", w0)
    return o + drawn + land(ridge(random.Random(5), 1010, 30, 2), "#07131e")


@picture("transmission-line-protection")
def _():
    rng = random.Random(77)
    o = dusk(77, "storm", 900)
    t1, e1 = lattice(620, 930, 640, "#0a1826", .9)
    t2, e2 = lattice(1660, 930, 640, "#0a1826", .9)
    wires = "".join(line(sag(a, b, 70), "#0a1826", 4) + line(sag((a[0] - 900, a[1]), a, 60), "#0a1826", 4) + line(sag(b, (b[0] + 900, b[1]), 60), "#0a1826", 4) for a, b in zip(e1, e2))
    hit = (1140, e1[4][1] + 70)
    b = bolt(rng, (1290, -20), hit, .18)
    o += t1 + t2 + wires + glow(*hit, 420, "#a9d4ff", .9) + line(b, "#8cc4ff", 26, 'opacity=".25"') + line(b, "#f5fbff", 6) + glow(*hit, 90, "#fff", 1)
    return o + put(relay_front(message=("ZONE 1", "TRIP"), trip=True), 750, 640, 1.06)


@picture("protection-and-control-fault-calculations")
def _():
    paper = rr(10, 16, 900, 690, 5, "#02070c", 'opacity=".45"') + rr(0, 0, 900, 690, 4, grad((0, "#fdfcf6"), (1, "#dfe3e0"))) + "".join(line([(0, 30 + i * 30), (900, 30 + i * 30)], "#7fb2cf", 1.4, 'opacity=".45"') for i in range(22)) + "".join(line([(30 + i * 30, 0), (30 + i * 30, 690)], "#7fb2cf", 1.4, 'opacity=".45"') for i in range(29))
    ink = "#26343f"
    paper += circ(96, 190, 40, "none", f'stroke="{ink}" stroke-width="6"') + d("M76 190c7 -28 14 -28 20 0s13 28 20 0M136 190H270M420 190H560M560 120V260", ink, 6) + "".join(circ(x, 190, 42, "none", f'stroke="{ink}" stroke-width="6"') for x in (312, 378)) + d("M600 100L560 190L590 190L556 286", "#cf3f35", 9)
    for y, t in ((390, "Z1"), (480, "Z2"), (570, "Z0")):
        paper += d(f"M120 {y}H230", ink, 5) + d(f"M230 {y}q10 -34 20 0q10 -34 20 0q10 -34 20 0q10 -34 20 0H440", ink, 5) + text(80, y + 10, t, 30, ink)
    paper += text(680, 400, "If = V / Z", 46, "#1f5d86") + text(680, 480, "Ia = I1 + I2 + I0", 36, "#1f5d86") + rect(520, 510, 330, 6, "#cf3f35")
    desk = rect(0, 0, W, H, grad((0, "#24303a"), (1, "#10181f"))) + glow(1140, 380, 1100, "#ffcf8a", .5, 760)
    calc = rr(10, 14, 250, 400, 20, "#02070c", 'opacity=".5"') + rr(0, 0, 250, 400, 20, grad((0, "#4a5b67"), (1, "#17222b"))) + rr(20, 22, 210, 78, 7, "#b3c9b1") + text(214, 80, "kA", 44, "#18241d", "end") + "".join(rr(22 + (i % 4) * 54, 124 + (i // 4) * 52, 44, 38, 7, "#7d8e99" if i % 4 < 3 else AMBER) for i in range(20))
    pen = put(rr(-170, -11, 300, 22, 10, "#cf3f35") + poly([(130, -11), (130, 11), (174, 0)], "#e8d3a0"), 1330, 860, 1.15, -148)
    return desk + put(paper, 520, 150, 1.08, -4) + put(calc, 1560, 330, 1.18, 9) + pen


@picture("sel-451-fault-protection-relays")
def _():
    o = room("blue", "racks", 78)
    o += rr(620, 40, 1080, 990, 10, grad((0, "#2c3b46"), (1, "#111b23"))) + rect(650, 40, 26, 990, "#5d6d78") + rect(1644, 40, 26, 990, "#5d6d78")
    o += put(relay_front(message=("FAULT", "A-G  50  51"), trip=True), 684, 90, 1.25) + put(relay_front(message=("BKR 52", "CLOSED")), 684, 500, 1.25)
    o += rr(684, 900, 950, 90, 6, "#1c2933") + "".join(circ(720 + i * 46, 945, 14, "#0a141b") + circ(720 + i * 46, 945, 6, "#d9b36a") for i in range(20))
    return o


# ================================================================ instrumentation

def pipe(y, r=92, x0=0, x1=W):
    return rect(x0, y - r, x1 - x0, 2 * r, grad((0, "#3d505d"), (.22, "#e2eaed"), (.5, "#8da0ac"), (1, "#22323d")))


@picture("orifice-plates")
def _():
    y, r, X = 640, 150, 1120
    o = room("teal", "racks", 79) + pipe(y, r + 22) + rect(480, y - r, 1280, 2 * r, grad((0, "#123f5c"), (.5, "#2f8fc0"), (1, "#0f3550")))
    for k in range(-5, 6):
        a, b = y + k * 25, y + k * 11
        o += d(f"M480 {a}C840 {a} 1000 {a} {X} {y + k * 14}S1240 {b} 1300 {b}S1560 {a} 1760 {a}", "#bfe9fb", 3.4, 'opacity=".75"')
    o += rect(X - 13, y - r - 90, 26, r + 90 - 72, grad((0, "#ffd9a0"), (1, COPPER))) + rect(X - 13, y + 72, 26, r + 90 - 72, grad((0, COPPER), (1, "#7a4220")))
    for x in (X - 66, X + 20):
        o += rr(x, y - r - 76, 46, 90, 5, "#93a4ae") + rr(x, y + r - 14, 46, 90, 5, "#5d6d78") + rr(x - 4, y - r - 60, 54, 22, 4, "#d9e2e6") + rr(x - 4, y + r + 40, 54, 22, 4, "#7d8e99")
    o += wire(f"M{X - 130} {y - r - 14}V330H{X - 60}", "#b7c4cb", 15) + wire(f"M{X + 130} {y - r - 14}V330H{X + 60}", "#b7c4cb", 15)
    return o + rr(X - 90, 240, 180, 170, 18, grad((0, "#3b98c9"), (1, "#12405c"))) + put(gauge("ΔP", 24, 74), X, 250) + text(X - 170, 440, "HI", 32) + text(X + 170, 440, "LO", 32)


def tx_head(reading="mA"):
    """Field transmitter head, origin at the centre."""
    return rr(-96, -86, 192, 172, 40, grad((0, "#4aa6d6"), (1, "#123f5c"))) + circ(0, 0, 80, "#17232d") + circ(0, 0, 66, "#b3c9b1") + text(0, 0, "4–20", 34, "#18241d") + text(0, 34, reading, 26, "#18241d") + rr(-126, -24, 34, 48, 7, "#8c9ba4") + rr(92, -24, 34, 48, 7, "#8c9ba4") + rr(-26, 84, 52, 50, 5, "#8c9ba4")


@picture("thermocouples-rtds-and-transmitters")
def _():
    bath = rr(960, 520, 560, 310, 22, grad((0, "#c3ced4"), (1, "#5d6d78"))) + rr(990, 550, 500, 250, 10, "#2a120c") + rect(990, 600, 500, 200, grad((0, "#ff9b4a"), (1, "#a32f1a"))) + rect(990, 598, 500, 7, "#ffe0a8") + glow(1240, 690, 420, "#ff8a3c", .55, 220)
    steam = "".join(d(f"M{x} 500C{x - 40} 430 {x + 40} 380 {x} 300", "#fff", 14, 'opacity=".1"') for x in (1100, 1180, 1330, 1400))
    rtd = rect(1116, 330, 20, 390, grad((0, "#eef3f4"), (.5, "#8c9ba4"), (1, "#dfe7ea"), x=1, y=0)) + put(tx_head("RTD"), 1126, 210)
    tc = wire("M1352 700V420C1352 300 1520 360 1600 250", "#c43c34", 9) + wire("M1372 700V430C1372 330 1530 390 1620 270", "#e6c33c", 9) + circ(1362, 706, 17, "#fff2c0") + glow(1362, 706, 70, "#ffe6a0", .9)
    return bench("slate", "leads", 80, bath) + steam + rtd + tc + put(tx_head("T/C"), 1680, 210) + on_bench(put(meter("°C", reading="100.0"), 700, B, 1.2))


@picture("differential-pressure-level-transmitter")
def _():
    tank = rr(700, 90, 560, 730, 60, grad((0, "#7f95a3"), (.25, "#e2eaed"), (.6, "#9db0bb"), (1, "#334550"), x=1, y=0)) + rr(770, 160, 420, 600, 26, "#0b1a26") + rect(770, 380, 420, 380, grad((0, "#4ab3e0"), (1, "#0f4666"))) + d("M770 382q35 -16 70 0t70 0t70 0t70 0t70 0t70 0", "#d5f2fd", 8)
    marks = "".join(line([(1190, 190 + i * 57), (1160 if i % 2 else 1140, 190 + i * 57)], "#dfe8ec", 5) for i in range(11))
    tubes = wire("M1260 720H1500V640", "#b7c4cb", 17) + wire("M1260 190H1700V640", "#b7c4cb", 17)
    dp = rr(1450, 620, 300, 84, 12, grad((0, "#c3ced4"), (1, "#5d6d78"))) + "".join(circ(x, 662, 13, "#33434f") for x in (1484, 1716)) + put(tx_head("mA"), 1600, 490, 1.08)
    return bench("green", "racks", 81, tank, marks, rect(740, 800, 60, 42, "#26343f"), rect(1160, 800, 60, 42, "#26343f"), tubes, dp) + text(1420, 700, "HI", 32) + text(1762, 610, "LO", 32)


# ================================================================ projects and other courses

@picture("intro-to-microprocessors-elevator-controller")
def _():
    o = room("violet", "window", 82)
    sh = rr(1330, 50, 400, 780, 8, "#0a141d") + "".join(rect(1330, 50 + i * 195, 400, 12, "#51636f") for i in range(5)) + line([(1530, 50), (1530, 470)], "#c9d5db", 6)
    sh += "".join(text(1376, 170 + i * 195, str(4 - i), 54, AMBER if i == 2 else "#5d7382") for i in range(4))
    sh += rr(1430, 462, 210, 168, 6, grad((0, "#ffe9b8"), (1, "#c98f3a"))) + line([(1535, 466), (1535, 626)], "#7a5a24", 4) + glow(1535, 546, 260, "#ffd58a", .55) + poly([(1674, 520), (1700, 520), (1687, 494)], GREEN) + poly([(1674, 560), (1700, 560), (1687, 586)], "#33505a")
    pcb = rr(-330, -430, 660, 420, 14, grad((0, "#1f7a55"), (1, "#0c3d2b")))
    rng = random.Random(4)
    for i in range(16):
        x, y = -300 + (i % 8) * 80, -400 if i < 8 else -40
        pcb += d(f"M{x} {y}V{y + (60 if i < 8 else -60)}L{x * .55:.0f} {-300 if i < 8 else -140}", "#5fd3a0", 4, 'opacity=".6"') + circ(x, y, 7, "#e2c06f")
    pcb += "".join(rect(-150 + i * 22, -312, 10, 24, "#dfe7ea") + rect(-150 + i * 22, -152, 10, 24, "#dfe7ea") for i in range(14)) + rr(-164, -290, 320, 140, 8, grad((0, "#33434f"), (1, "#0d161d"))) + circ(-134, -220, 10, "#0a141b") + text(8, -208, "CPU", 44, "#8fa1ac")
    pcb += rr(200, -330, 96, 124, 6, "#0a141b") + text(248, -240, "2", 92, "#ff5a4a") + "".join(circ(-272, -330 + i * 60, 19, "#26343f") + circ(-272, -330 + i * 60, 11, AMBER if i == 2 else "#c9d5db") for i in range(4)) + "".join(circ(222 + i * 30, -160, 8, c) for i, c in enumerate((RED, GREEN, AMBER)))
    return o + sh + on_bench(shadow(1) + put(pcb, 830, B, 1.25)) + wire("M1230 560C1290 560 1270 700 1336 700", "#c43c34", 10) + wire("M1230 600C1300 600 1270 740 1336 740", AMBER, 10)


def plating(cx0=1080, k=1.0):
    tank = rr(-430, -470, 860, 460, 16, "#bfe4f2", 'opacity=".2"') + rect(-412, -380, 824, 356, grad((0, "#2fa6d9"), (1, "#0f3f78")), 'opacity=".9"') + rect(-412, -382, 824, 8, "#c9f1ff") + rr(-430, -470, 860, 460, 16, "none", 'stroke="#d5eef7" stroke-width="7" opacity=".75"')
    rng = random.Random(8)
    tank += "".join(circ(rng.uniform(-390, 390), rng.uniform(-360, -50), rng.uniform(3, 10), "#d8f4ff", 'opacity=".4"') for _ in range(60))
    bars = "".join(rect(x, -506, w, 18, grad((0, c), (1, "#4c3a30"))) for x, w, c in ((-460, 250, "#ffd2a0"), (-160, 320, "#dfe7ea"), (210, 250, "#ffd2a0"))) + rect(-210, -503, 50, 12, "#1a2630") + rect(160, -503, 50, 12, "#1a2630") + wire("M-300 -506C-300 -640 300 -640 300 -506", "#c43c34", 9) + text(-400, -524, "+", 40) + text(-90, -524, "−", 40) + text(400, -524, "+", 40)
    an = "".join(rect(x - 8, -500, 16, 90, "#c9d5db") + rr(x - 52, -420, 104, 330, 6, grad((0, "#ffd2a0"), (.4, COPPER), (1, "#7a4220"), x=1, y=0)) for x in (-300, 300))
    pcb = rect(-8, -500, 16, 80, "#c9d5db") + rr(-130, -430, 260, 340, 6, grad((0, "#2a8f64"), (1, "#0d4a33"))) + "".join(d(f"M{-104 + i * 34} -404V{-330 + (i % 3) * 40}L{-84 + i * 28} {-240 + (i % 2) * 30}V-116", "#ffb878", 8) + circ(-104 + i * 34, -404, 10, "#ffcf9a") + circ(-84 + i * 28, -116, 10, "#ffcf9a") for i in range(7))
    return shadow(500) + an + pcb + tank.replace('opacity=".9"', 'opacity=".42"') + bars


@picture("electroplating-machine")
def _():
    o = put(plating(), 1010, B, 1.12) + put(psu("A"), 1700, B, 1.02)
    return bench("blue", "shelf", 83, o) + wire("M1598 776C1580 400 1500 200 1346 276", "#c43c34", 11) + wire("M1659 776C1640 60 1180 40 1060 276", "#1b252d", 11)


@picture("electroplating-machine-presentation")
def _():
    o = room("ember", "bokeh", 84)
    scr = rr(560, 60, 1180, 680, 8, "#0a141c") + rect(576, 76, 1148, 648, grad((0, "#f4f8f8"), (1, "#c9dbe2"))) + glow(1150, 400, 900, "#dff3fb", .45, 560)
    steps = ""
    for i, x in enumerate((760, 1150, 1540)):
        steps += put(rr(-130, -110, 260, 220, 8, ("#d9905a", "#2a8f64", "#1b7350")[i]) + ("" if i == 0 else "".join(d(f"M{-100 + j * 40} -84V{-30 + (j % 3) * 24}L{-84 + j * 34} 30V84", "#ffb878" if i == 1 else "#e2c06f", 8) + circ(-100 + j * 40, -84, 10, "#ffcf9a") + circ(-84 + j * 34, 84, 10, "#ffcf9a") for j in range(6))) + (rr(-58, -40, 116, 80, 5, "#17222b") + "".join(circ(x2, 62, 13, c) for x2, c in ((-80, RED), (80, AMBER))) if i == 2 else ""), x, 420)
        steps += circ(x, 610, 34, "#1f5d86") + text(x, 623, str(i + 1), 36)
    steps += "".join(d(f"M{x} 420H{x + 60}M{x + 38} 396L{x + 64} 420L{x + 38} 444", "#1f5d86", 10) for x in (922, 1312)) + text(1150, 190, "Copper sheet to circuit board", 48, "#1c3f58")
    rng = random.Random(3)
    heads = "".join(circ(x, 1000 + dy, 62, "#060d14") + rr(x - 112, 1050 + dy, 224, 160, 70, "#060d14") for x, dy in ((300, 10), (640, 40), (980, 0), (1320, 34), (1660, 6)))
    return o + scr + steps + rect(0, 940, W, 140, "#070f16", 'opacity=".5"') + heads


@picture("scada-networks")
def _():
    o = room("blue", "racks", 85)
    def wall(w, h):
        c, s = (w * .5, h * .5), grid(w, h, 24, 12)
        P = [(.12, .24), (.3, .8), (.16, .62), (.72, .82), (.88, .6), (.84, .2), (.36, .2), (.62, .2)]
        for i, (x, y) in enumerate(P):
            s += d(f"M{f(c[0])} {f(c[1])}L{f(w * x)} {f(h * y)}", BLUE if i != 4 else RED, 4, 'stroke-dasharray="14 10" opacity=".8"')
        for i, (x, y) in enumerate(P):
            k = RED if i == 4 else GREEN
            s += glow(w * x, h * y, 90, k, .5) + rr(w * x - 48, h * y - 32, 96, 64, 8, "#0c2536", f'stroke="{k}" stroke-width="5"') + "".join(circ(w * x + q * 14, h * y, 15, "none", 'stroke="#e8f3f8" stroke-width="4"') for q in (-1, 1))
        return s + glow(*c, 190, AMBER, .5) + rr(c[0] - 96, c[1] - 52, 192, 104, 10, "#0c2536", f'stroke="{AMBER}" stroke-width="6"') + text(c[0], c[1] + 14, "SCADA", 42, AMBER)
    big = put(monitor(wall, 1240, 540), 1110, 690)
    desk = "".join(put(monitor(lambda w, h, i=i: (f'<g transform="scale(.34)">{oneline(1000, 560, buses=2, vals=False)}</g>' if i == 1 else plot((lambda t: .5 + .25 * sin(9 * t + i), (GREEN, AMBER, BLUE)[i]), labels=("", ""), m=30)(w, h)), 340, 190), x, B + 90, .95) for i, x in enumerate((720, 1110, 1500)))
    return o + big + on_bench(desk, B + 90)


@picture("physical-science-of-radar-signals-processing")
def _():
    o = dusk(86, "night", 920)
    X, Y = 700, 640
    for k in range(6):
        r = 210 + k * 150
        o += d(f"M{f(X + r * cos(-.75))} {f(Y - 90 + r * sin(-.75))}A{r} {r} 0 0 1 {f(X + r * cos(.05))} {f(Y - 90 + r * sin(.05))}", BLUE, 9 - k, f'opacity="{.75 - k * .1:.2f}"')
    dish = rr(X - 34, Y + 20, 68, 270, 8, grad((0, "#8c9ba4"), (1, "#26343f"), x=1, y=0)) + poly([(X - 120, 922), (X + 120, 922), (X + 60, 870), (X - 60, 870)], "#17232d")
    dish += put(f'<path d="M-250 0A250 250 0 0 0 250 0C150 60 -150 60 -250 0Z" fill="{grad((0, "#dfe8ec"), (1, "#51636f"))}"/>' + ell(0, 0, 250, 42, grad((0, "#93a7b3"), (1, "#e7eef0"))) + d("M-150 10L0 -190L150 10", "#7f909b", 9) + circ(0, -194, 24, AMBER), X, Y - 40, 1, 62)
    plane = put(f'<path d="M-130 0C-100 -18 60 -20 118 -6Q136 0 118 6C60 20 -100 18 -130 0ZM-20 -10L-70 -96H-44L40 -10ZM-20 10L-70 96H-44L40 10ZM-112 -8L-136 -42H-118L-86 -8ZM-112 8L-136 42H-118L-86 8Z" fill="#e8eef0"/>', 1500, 250, .95, -14)
    def ppi():
        s = circ(0, 0, 214, "#0a141b") + circ(0, 0, 200, grad((0, "#0d3a2a"), (1, "#062018"))) + "".join(circ(0, 0, 50 * k, "none", 'stroke="#5fe3a1" stroke-width="2.4" opacity=".5"') for k in (1, 2, 3, 4)) + d("M-200 0H200M0 -200V200", GREEN, 2, 'opacity=".5"')
        s += f'<path d="M0 0L{f(200 * cos(-.9))} {f(200 * sin(-.9))}A200 200 0 0 0 {f(200 * cos(-1.6))} {f(200 * sin(-1.6))}Z" fill="{GREEN}" opacity=".22"/>' + line([(0, 0), (200 * cos(-.9), 200 * sin(-.9))], GREEN, 6)
        return s + "".join(glow(x, y, 34, GREEN, .9) + circ(x, y, 8, "#d8ffe9") for x, y in ((84, -96), (-62, 70), (-120, -40)))
    return o + dish + plane + put(ppi(), 1480, 720, 1.1)


@picture("gis-maps")
def _():
    rng = random.Random(87)
    def m(w, h):
        o = rect(0, 0, w, h, "#dfe9d8") + f'<path d="M0 {h * .62:.0f}C{w * .2:.0f} {h * .5:.0f} {w * .24:.0f} {h * .86:.0f} {w * .42:.0f} {h * .8:.0f}S{w * .6:.0f} {h}  {w * .62:.0f} {h}H0Z" fill="#8fc6df"/>'
        regions = ((.52, .28, 210, 140, "#f0b45c"), (.78, .56, 190, 170, "#e8705c"), (.28, .3, 200, 130, "#a9d08a"), (.86, .2, 150, 110, "#f5d987"))
        for x, y, a, b, c in regions:
            pts = [(w * x + a * (.8 + .3 * rng.random()) * cos(t * pi / 6), h * y + b * (.8 + .3 * rng.random()) * sin(t * pi / 6)) for t in range(12)]
            o += poly(pts, c, 'opacity=".72" stroke="#fff" stroke-width="4"')
        for p in (f"M0 {h * .4}L{w * .4} {h * .46}L{w} {h * .34}", f"M{w * .4} 0L{w * .46} {h * .5}L{w * .7} {h}", f"M{w * .7} 0L{w * .66} {h * .4}L{w} {h * .78}"):
            o += d(p, "#8f8f88", 13) + d(p, "#fff", 7)
        o += d(f"M{w * .04} {h * .14}L{w * .3} {h * .24}L{w * .56} {h * .52}L{w * .92} {h * .62}", "#26343f", 5, 'stroke-dasharray="18 9"')
        for x, y, c in ((.3, .24, "#1f5d86"), (.56, .52, "#1f5d86"), (.78, .54, "#cf3f35"), (.9, .22, "#1f5d86")):
            o += put(f'<path d="M0 0C-16 -34 -34 -46 -34 -70A34 34 0 1 1 34 -70C34 -46 16 -34 0 0Z" fill="{c}" stroke="#fff" stroke-width="4"/>' + poly([(5, -96), (-14, -64), (0, -64), (-5, -42), (15, -76), (1, -76)], "#fff"), w * x, h * y, 1.15)
        lg = rr(w - 250, h - 190, 226, 166, 8, "#fff", 'opacity=".93"') + "".join(rect(w - 232, h - 168 + i * 46, 34, 28, c) + rect(w - 184, h - 158 + i * 46, 130 - i * 22, 8, "#5d6d78") for i, c in enumerate(("#a9d08a", "#f0b45c", "#e8705c")))
        return o + lg
    return bench("teal", "shelf", 88, put(monitor(m, 1120, 620), 1110, B))


@picture("hydro-codes-home-renovation-inspection")
def _():
    o = rect(0, 0, W, H, grad((0, "#7a5a3e"), (1, "#3f2c1f"))) + glow(1150, 330, 1100, "#ffdca0", .75, 700)
    o += rect(0, 0, W, H, "#e9b98a", 'opacity=".12"')
    st = grad((0, "#b98a5c"), (.2, "#f0c793"), (.8, "#d9a870"), (1, "#8f6640"), x=1, y=0)
    for x in range(-60, W, 300):
        o += rect(x + 10, 0, 74, 930, "#1a100a", 'opacity=".35"') + rect(x, 0, 74, 930, st)
    o += rect(0, 0, W, 60, grad((0, "#d9a870"), (1, "#a87a4c"))) + rect(0, 930, W, 70, grad((0, "#f0c793"), (1, "#a87a4c"))) + rect(0, 1000, W, 80, "#2a1d14")
    cab = lambda p, c="#f3f0e6": d(p, "#2a1d14", 27, 'opacity=".5"') + d(p, c, 21) + d(p, "#fff", 4, 'opacity=".6"')
    o += cab("M1090 0V250") + cab("M1150 0V250") + cab("M1210 0V250", "#e6c33c") + cab("M1330 700C1480 700 1460 460 1560 460H1650")
    o += cab("M650 60V430")
    pan = rr(960, 200, 370, 620, 10, grad((0, "#a9b8bf"), (1, "#5b6d78"))) + rr(980, 220, 330, 580, 6, "#26343f")
    pan += "".join(rr(1000 + (i % 2) * 150, 310 + (i // 2) * 46, 140, 38, 4, "#0d161d") + rr(1000 + (i % 2) * 150 + (92 if i % 2 == 0 else 8), 318 + (i // 2) * 46, 40, 22, 4, "#dfe7ea") for i in range(20)) + rr(1080, 240, 130, 54, 6, "#0d161d") + rr(1122, 250, 46, 34, 4, RED)
    box = lambda: rr(-70, -90, 140, 180, 8, grad((0, "#3b98c9"), (1, "#14506f"))) + rr(-54, -74, 108, 148, 5, "#0d2634") + "".join(d(f"M{-24 + i * 24} -74C{-34 + i * 30} -20 {-20 + i * 14} 10 {-30 + i * 30} 44", c, 8) for i, c in enumerate(("#c43c34", "#f3f0e6", "#c98a4a")))
    clip = rr(-140, -210, 280, 420, 12, "#7a4b28") + rr(-122, -180, 244, 372, 4, "#fbfaf2") + rr(-52, -226, 104, 44, 8, "#8fa1ac") + "".join(rr(-100, -140 + i * 62, 36, 36, 4, "#fff", 'stroke="#33434f" stroke-width="4"') + rect(-48, -126 + i * 62, 140 - (i % 2) * 36, 9, "#7c8a93") + d(f"M-94 {-122 + i * 62}l12 14l24 -32", "#2f9a5c", 8) for i in range(5))
    return o + pan + put(box(), 650, 500, 1.1) + put(box(), 1700, 460, 1.1) + put(clip, 1610, 800, 1.05, 8)


@picture("cad-electrical-drawings")
def _():
    o = rect(0, 0, W, H, grad((0, "#2a3946"), (1, "#121b23"))) + glow(1120, 420, 1100, "#ffcf8a", .4, 760)
    s = rr(12, 18, 1240, 800, 4, "#02070c", 'opacity=".5"') + rect(0, 0, 1240, 800, grad((0, "#1d5f94"), (1, "#123f68")))
    s += "".join(line([(i * 31, 0), (i * 31, 800)], "#bfe0f5", 1, 'opacity=".16"') for i in range(41)) + "".join(line([(0, i * 31), (1240, i * 31)], "#bfe0f5", 1, 'opacity=".16"') for i in range(26))
    s += rect(26, 26, 1188, 748, "none", 'stroke="#e6f4fc" stroke-width="4"') + rect(884, 640, 330, 134, "none", 'stroke="#e6f4fc" stroke-width="4"') + line([(884, 684), (1214, 684)], "#e6f4fc", 3) + line([(1050, 684), (1050, 774)], "#e6f4fc", 3) + text(1048, 672, "CONTROL SCHEMATIC", 24, "#e6f4fc")
    k = "#e6f4fc"
    s += d("M120 90V730M800 90V730", k, 6)
    for i in range(6):
        y = 150 + i * 105
        s += d(f"M120 {y}H280M320 {y}H460M500 {y}H640M720 {y}H800", k, 5) + circ(680, y, 40, "none", f'stroke="{k}" stroke-width="5"') + text(680, y + 10, ("M", "TR", "R", "G", "CR", "M2")[i], 27, k)
        s += d(f"M280 {y - 24}V{y + 24}M320 {y - 24}V{y + 24}", k, 5) + (d(f"M278 {y + 26}L322 {y - 26}", k, 5) if i % 2 else "") + d(f"M460 {y - 24}V{y + 24}M500 {y - 24}V{y + 24}", k, 5) + text(90, y + 9, str(i + 1), 24, k)
    s += "".join(rr(900, 90 + i * 170, 130, 130, 5, "none", f'stroke="{k}" stroke-width="5"') + "".join(circ(925 + j * 40, 112 + i * 170, 9, "none", f'stroke="{k}" stroke-width="4"') + circ(925 + j * 40, 198 + i * 170, 9, "none", f'stroke="{k}" stroke-width="4"') for j in range(3)) for i in range(3)) + d("M1100 90V560M1080 90H1120M1080 560H1120", k, 4)
    tri = poly([(0, 0), (360, 0), (0, 360)], "#e8c25c", 'opacity=".55" stroke="#fff3cf" stroke-width="3"') + poly([(70, 60), (210, 60), (70, 200)], "#123f68", 'opacity=".6"')
    pencil = put(rect(-210, -14, 360, 28, grad((0, "#ffcf5a"), (1, "#c98a1c"))) + poly([(150, -14), (150, 14), (206, 0)], "#f0d6ac") + poly([(188, -5), (188, 5), (206, 0)], "#1a2630") + rect(-236, -14, 28, 28, "#e08a8a"), 1420, 930, 1.05, -158)
    return o + put(s, 430, 130, 1.04, -3) + put(tri, 1500, 640, .95, 14) + pencil


@picture("sorting-station-control-panel-drawings")
def _():
    o = room("slate", "racks", 89)
    pan = rr(560, 60, 520, 760, 10, grad((0, "#c3ced4"), (1, "#6f818c"))) + rr(584, 84, 472, 712, 6, grad((0, "#e2e8ea"), (1, "#a9b7be"))) + put(plc(4, 6, 104, 250), 596, 112, .92)
    pan += rect(600, 400, 440, 26, "#8fa1ac") + "".join(put(contactor(i == 0, "", w=120, h=170), 604 + i * 146, 386 + 44, 1) for i in range(3)) + rect(600, 640, 440, 26, "#8fa1ac") + "".join(rr(604 + i * 27, 652, 23, 92, 3, ("#7d8e99", "#e6c33c", "#3b98c9")[(i // 5) % 3]) + circ(615 + i * 27, 676, 6, "#26343f") + circ(615 + i * 27, 720, 6, "#26343f") for i in range(16))
    belt = rr(1130, 640, 800, 58, 29, "#0d161d") + "".join(circ(1164 + i * 108, 669, 22, "#7f909b") + circ(1164 + i * 108, 669, 8, "#1a2630") for i in range(8)) + "".join(rect(x, 698, 30, 144, "#33434f") for x in (1200, 1520, 1840))
    parts = "".join(rr(x, 560, 90, 80, 6, grad((0, a), (1, b))) for x, a, b in ((1180, "#ff8a6e", "#a62c22"), (1390, "#7cc6ea", "#1f5d86"), (1600, "#ff8a6e", "#a62c22"), (1790, "#7cc6ea", "#1f5d86")))
    ram = rr(1390, 300, 90, 150, 10, grad((0, "#e2e8ea"), (.4, "#93a4ae"), (1, "#43535f"), x=1, y=0)) + rect(1424, 450, 22, 70, "#dfe7ea") + rr(1396, 516, 78, 22, 5, "#26343f")
    eye = rr(1600, 380, 80, 100, 10, "#1f5d86") + circ(1640, 456, 14, RED) + poly([(1634, 466), (1646, 466), (1662, 560), (1628, 560)], RED, 'opacity=".45"')
    return o + rect(1130, 270, 760, 26, "#51636f") + rect(1424, 290, 22, 20, "#51636f") + rect(1629, 290, 22, 94, "#51636f") + on_bench(pan + belt + parts) + ram + eye + wire("M1040 760C1100 900 1180 880 1200 780", "#26333d", 15)


@picture("intro-to-microprocessors-project-1")
def _():
    """The report's own design: registers 1-4, two decoders and buses, CPU registers, ALU, demultiplexer, registers 5-8."""
    def inner(w, h):
        o = grid(w, h, 24, 13)
        def block(x, y, bw, bh, label, c, bits=""):
            b = rr(x - bw / 2, y - bh / 2, bw, bh, 8, "#0c2536", f'stroke="{c}" stroke-width="5"') + text(x, y + (-4 if bits else 9), label, 25, c)
            return b + "".join((glow(x - 39 + i * 26, y + 22, 24, c, .7) if v == "1" else "") + circ(x - 39 + i * 26, y + 22, 8, c if v == "1" else "#33505a") for i, v in enumerate(bits))
        X, ys = [w * k for k in (.09, .29, .47, .65, .8, .925)], [h * k for k in (.16, .39, .62, .85)]
        up, dn, mid = h * .28, h * .73, h * .5
        for i, y in enumerate(ys):
            o += d(f"M{f(X[0])} {f(y)}H{f(X[1])}", BLUE, 6) + d(f"M{f(X[4])} {f(mid)}V{f(y)}H{f(X[5])}", GREEN, 6)
        for y in (up, dn):
            o += d(f"M{f(X[1])} {f(y)}H{f(X[2])}H{f(X[3])}", AMBER, 7)
        o += d(f"M{f(X[3])} {f(mid)}H{f(X[4])}", GREEN, 8)
        o += rr(X[1] - 58, h * .08, 116, h * .85, 8, "#0c2536", f'stroke="{AMBER}" stroke-width="5"') + text(X[1], up + 9, "BUS A", 25, AMBER) + text(X[1], dn + 9, "BUS B", 25, AMBER) + text(X[1], mid + 8, "3–8", 24)
        o += "".join(block(X[0], y, 124, 86, f"R{i + 1}", BLUE, b) for i, (y, b) in enumerate(zip(ys, ("0110", "0011", "0000", "0000"))))
        o += block(X[2], up, 138, 92, "CPU 1", AMBER, "0110") + block(X[2], dn, 138, 92, "CPU 2", AMBER, "0011")
        o += poly([(X[3] - 72, h * .12), (X[3] + 66, h * .3), (X[3] + 66, h * .7), (X[3] - 72, h * .88), (X[3] - 72, h * .58), (X[3] - 34, mid), (X[3] - 72, h * .42)], "#12384a", 'stroke="#ff9d6b" stroke-width="6"') + text(X[3] + 20, mid + 12, "ALU", 34, "#ff9d6b")
        o += block(X[4], mid, 104, 78, "1–4", GREEN)
        return o + "".join(block(X[5], y, 124, 86, f"R{i + 5}", GREEN, b) for i, (y, b) in enumerate(zip(ys, ("1001", "0000", "0000", "0000"))))
    return bench("violet", "racks", 90, put(monitor(inner, 1280, 640), 1090, B))


@picture("residential-distribution-and-panel-survey")
def _():
    """A rural service: pole transformer, underground cable, meter on the wall and the panel in the basement."""
    G, px = 640, 560
    o = dusk(91, "gold", G)
    rng = random.Random(91)
    o += forest(rng, [(0, G - 4), (W, G - 4)], 60, 150, "#17303a", 30)
    o += rect(0, G, W, H, grad((0, "#5a4330"), (1, "#2b1f19"))) + rect(0, G - 10, W, 18, "#2c4a2c")
    o += "".join(ell(rng.uniform(0, W), rng.uniform(G + 40, 1070), rng.uniform(5, 24), rng.uniform(4, 13), rng.choice(("#8a6a4c", "#3a2a20", "#7c7268")), 'opacity=".45"') for _ in range(110))
    o += "".join(line([(x, G - 6), (x + rng.uniform(-5, 5), G - 6 - rng.uniform(6, 18))], "#3f6b3a", 3) for x in range(0, W, 10))
    # line, pole, fused cutout and single-bushing transformer
    o += d(f"M-20 96C180 128 400 118 {px} 74", "#0a141c", 6) + d(f"M-20 210C180 238 400 226 {px} 196", "#0a141c", 5)
    o += rect(px - 17, 60, 34, G + 40, grad((0, "#2a1d16"), (.35, "#7a5a42"), (1, "#2a1d16"), x=1, y=0)) + "".join(ell(px, 74 - j * 9, 17 - j * 2, 6, "#8d5a44") for j in range(3))
    o += rect(px, 128, 92, 12, "#5d6d78") + put(rr(-9, 0, 18, 78, 7, "#c9b8a0") + rect(-13, -6, 26, 10, "#c9d5db") + rect(-13, 74, 26, 10, "#c9d5db"), px + 88, 128, 1, -14)
    o += wire(f"M{px} 70C{px + 60} 60 {px + 86} 90 {px + 88} 122", "#1b252d", 5) + wire(f"M{px + 108} 210C{px + 120} 236 {px + 78} 214 {px + 74} 238", "#1b252d", 5)
    o += rect(px, 330, 40, 14, "#5d6d78") + put(can(206), px + 74, 420, .78)
    o += wire(f"M{px + 74} 294C{px + 74} 440 {px + 30} 440 {px + 24} 470", "#1b252d", 9) + rr(px + 14, 462, 20, G - 440, 5, "#8c9ba4")
    # house with the basement cut away
    L, R = 1060, 1760
    o += rect(L, 380, R - L, G - 380, grad((0, "#c9b79c"), (1, "#8f7a62"))) + "".join(line([(L, y), (R, y)], "#6b5a48", 2, 'opacity=".5"') for y in range(400, G, 20))
    o += poly([(L - 50, 388), (L + 150, 210), (R - 150, 210), (R + 50, 388)], grad((0, "#3d4d5c"), (1, "#1c2935")))
    for x, w in ((1190, 110), (1340, 110)):
        o += rr(x - 8, 432, w + 16, 126, 3, "#f3efe4") + rect(x, 440, w, 110, grad((0, "#ffe9b0"), (1, "#ffc15e"))) + rect(x + w / 2 - 3, 440, 6, 110, "#f3efe4") + rect(x, 492, w, 6, "#f3efe4") + glow(x + w / 2, 495, 190, "#ffd37a", .4)
    o += rr(1500, 450, 210, G - 450, 3, "#e4ddcc") + "".join(rect(1510, 462 + i * 44, 190, 34, "#cfc6b2") for i in range(4))
    o += rect(L - 22, G, R - L + 44, 380, "#8f9aa0") + rect(L, G + 14, R - L, 340, grad((0, "#22303b"), (1, "#141e27"))) + rect(L, G, R - L, 16, "#a87a4c") + glow(1390, 760, 420, "#ffd38a", .5, 260) + rect(L, 988, R - L, 12, "#6f7b83")
    # underground cable, meter, panel with its ground rod
    o += rr(px + 11, G + 10, 26, 90, 8, "#8c9ba4") + d(f"M{px + 24} {G + 60}C{px + 24} 830 {px + 120} 830 {px + 240} 830H960C1024 830 1024 780 1024 700V580", "#06121d", 24) + d(f"M{px + 24} {G + 60}C{px + 24} 830 {px + 120} 830 {px + 240} 830H960C1024 830 1024 780 1024 700V580", AMBER, 14)
    o += d(f"M{px + 24} {G + 60}C{px + 24} 830 {px + 120} 830 {px + 240} 830H960C1024 830 1024 780 1024 700V580", "#fff", 3, 'opacity=".6" stroke-dasharray="26 34"')
    o += wire("M1046 560H1110V760H1290", "#c9d5db", 13)
    o += rr(972, 436, 104, 152, 10, grad((0, "#c3ced4"), (1, "#6f818c"))) + circ(1024, 494, 46, "#26343f") + circ(1024, 494, 39, grad((0, "#e2edf2"), (1, "#8ea2ae"))) + rr(996, 476, 56, 28, 4, "#b3c9b1") + text(1024, 497, "kWh", 18, "#18241d")
    pan = rr(0, 0, 250, 300, 8, grad((0, "#a9b8bf"), (1, "#5b6d78"))) + rr(14, 14, 222, 272, 5, "#26343f") + rr(84, 24, 82, 38, 5, "#0d161d") + rr(110, 31, 30, 24, 3, RED)
    pan += "".join(rr(24 + (i % 2) * 104, 74 + (i // 2) * 25, 98, 21, 3, "#0d161d") + rr(24 + (i % 2) * 104 + (64 if i % 2 == 0 else 6), 78 + (i // 2) * 25, 28, 13, 3, GREEN if i in (3, 8, 13) else "#dfe7ea") for i in range(16))
    o += "".join(wire(f"M{1400 + i * 26} 690V{G + 16}", c, 8) for i, c in enumerate(("#f3f0e6", "#f3f0e6", "#e6c33c", "#f3f0e6")))
    o += wire("M1310 940C1230 960 1000 900 960 930", "#2f9a5c", 7) + rect(953, 924, 14, 130, "#c87941") + put(pan, 1290, 680)
    return o


def bell(z):
    return exp(-z * z / 2)


def robot(a=-58, b=62, c=70, tone=("#ffb04a", "#b85c14"), tool=""):
    """Six-axis robot arm, origin at the bottom centre. Angles are degrees from level, for each link in turn."""
    g = grad((0, tone[0]), (1, tone[1]))
    o = shadow(210) + rr(-120, -46, 240, 46, 8, grad((0, "#5d6d78"), (1, "#1c2933"))) + poly([(-86, -46), (86, -46), (62, -170), (-62, -170)], g)
    x, y, ang = 0, -190, a
    parts, joints = "", ""
    for ln, w in ((270, 74), (230, 58), (92, 40)):
        parts += put(rr(-w / 2, -w / 2, ln + w, w, w / 2, g) + rect(30, -w * .3, ln - 60, w * .16, "#fff", 'opacity=".3"'), x, y, 1, ang)
        joints += circ(x, y, w * .62, "#26343f") + circ(x, y, w * .4, "#8fa1ac") + circ(x, y, w * .16, "#26343f")
        x, y, ang = x + ln * cos(ang * pi / 180), y + ln * sin(ang * pi / 180), ang + (b if ln == 270 else c)
    return o + parts + joints + put(rr(-26, -10, 52, 44, 6, "#33434f") + tool, x, y)


GRIP = rect(-34, 32, 68, 14, "#8fa1ac") + rect(-34, 44, 12, 54, "#c3ced4") + rect(22, 44, 12, 54, "#c3ced4")


@picture("wireless-code-survey-design")
def _():
    o = dusk(101, "rose", 930)
    m = "".join(line([(1440 + s * (24 + 86 * t), 210 + 720 * t), (1440 - s * (24 + 86 * min(1, t + .1)), 210 + 720 * min(1, t + .1))], "#101c2a", 6) for t in [k / 10 for k in range(10)] for s in (-1, 1))
    m += line([(1416, 210), (1330, 930)], "#101c2a", 13) + line([(1464, 210), (1550, 930)], "#101c2a", 13) + rect(1434, 110, 12, 110, "#101c2a")
    m += "".join(rr(x, y, 26, 116, 6, grad((0, "#e2e8ea"), (1, "#74858f"))) for x, y in ((1362, 220), (1400, 208), (1454, 208), (1492, 220))) + glow(1440, 108, 60, RED, .9) + circ(1440, 108, 9, "#ffb0a6")
    m += "".join(d(f"M{1440 + s * r * .7:.0f} {170 - r * .5:.0f}A{r} {r} 0 0 {1 if s > 0 else 0} {1440 + s * r * .7:.0f} {170 + r * .5:.0f}", BLUE, 9, f'opacity="{.85 - r / 420:.2f}"') for r in (110, 180, 250) for s in (-1, 1))
    q = rr(14, 20, 470, 860, 56, "#02070c", 'opacity=".5"') + rr(0, 0, 470, 860, 56, grad((0, "#51636f"), (1, "#0d161d"))) + rr(16, 16, 438, 828, 42, "#f6f8f7") + rr(170, 30, 130, 22, 11, "#0d161d") + rr(16, 74, 438, 84, 0, "#1f5d86") + text(235, 130, "SURVEY", 38, "#fff")
    for i in range(5):
        y = 196 + i * 112
        q += rr(44, y, 50, 50, 8, "#fff", 'stroke="#33434f" stroke-width="5"') + rect(120, y + 6, 280 - (i % 3) * 44, 12, "#33434f") + rect(120, y + 32, 210 - (i % 2) * 50, 10, "#a5b1b7")
        if i in (0, 1, 3):
            q += d(f"M54 {y + 24}l14 16l30 -42", "#2f9a5c", 10)
    q += rr(112, 768, 246, 52, 26, "#2f9a5c") + text(235, 804, "NEXT", 28, "#fff")
    return o + m + put(q, 650, 120, .96, -5)


@picture("one-variable-and-bivariate-data")
def _():
    """The dots are the minutes played and points scored in the paper's own table; the line is their least-squares fit."""
    pts = [(23, 16), (11, 7), (19, 15), (14, 3), (28, 18), (26, 20), (8, 4), (10, 4), (5, 2)]
    n, mx, my = len(pts), sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    k = sum((x - mx) * (y - my) for x, y in pts) / sum((x - mx) ** 2 for x, _ in pts)
    def s(w, h):
        X, Y = lambda v: 70 + v / 31 * (w - 120), lambda v: h - 70 - v / 23 * (h - 120)
        o = axes(w, h, 70) + trace(f"M{f(X(4))} {f(Y(my + k * (4 - mx)))}L{f(X(30))} {f(Y(my + k * (30 - mx)))}", AMBER, 6)
        return o + "".join(glow(X(x), Y(y), 34, BLUE, .8) + circ(X(x), Y(y), 11, "#d8f0ff") for x, y in pts) + text(w / 2, h - 22, "MINUTES PLAYED", 24) + f'<g transform="translate(36 {h / 2}) rotate(-90)">{text(0, 0, "POINTS", 24)}</g>'
    r = 120
    ball = shadow(120) + put(circ(0, 0, r, grad((0, "#ffb266"), (.5, "#d9702a"), (1, "#7c3210"))) + d(f"M0 {-r}V{r}M{-r} 0H{r}M{-r * .72:.0f} {-r * .69:.0f}Q{-r * .12:.0f} 0 {-r * .72:.0f} {r * .69:.0f}M{r * .72:.0f} {-r * .69:.0f}Q{r * .12:.0f} 0 {r * .72:.0f} {r * .69:.0f}", "#2a1208", 6) + ell(-38, -56, 34, 20, "#fff", 'opacity=".28"'), 0, -r, 1, 18)
    return bench("violet", "bokeh", 102, put(monitor(s, 940, 560), 1060, B), put(ball, 1690, B + 10))


@picture("binomial-and-normal-distributions")
def _():
    from math import comb
    def s(w, h):
        o, N = axes(w, h, 60), 24
        pk = comb(N, N // 2)
        for i in range(2, N - 1):
            v = comb(N, i) / pk * (h - 170)
            x = 76 + (i - 2) * (w - 150) / (N - 3)
            o += rr(x, h - 62 - v, (w - 150) / (N - 3) - 7, v, 4, grad((0, "#7cc6ea"), (1, "#1f5d86")))
        c = 76 + (N / 2 - 2 + .43) * (w - 150) / (N - 3)
        sd = (N / 4) ** .5 * (w - 150) / (N - 3)
        return o + trace("M" + "L".join(f"{f(x)} {f(h - 62 - (h - 170) * bell((x - c) / sd))}" for x in range(70, w - 40, 6)), AMBER, 7)
    dice = lambda n: rr(-60, -120, 120, 120, 20, grad((0, "#fffdf4"), (1, "#c3ced4"))) + "".join(circ(x, y, 11, "#1a2630") for x, y in {2: ((-28, -88), (28, -32)), 5: ((-28, -88), (28, -88), (0, -60), (-28, -32), (28, -32))}[n])
    return bench("blue", "window", 103, put(monitor(s, 1000, 580), 1080, B), put(shadow(80) + dice(5), 1720, B + 12), put(dice(2), 1690, B - 108, .92, -8))


@picture("confidence-intervals-and-hypothesis-testing")
def _():
    def s(w, h):
        Y, X = lambda z: h - 90 - (h - 190) * bell(z), lambda z: w / 2 + z * w / 8.2
        def area(a, b, c, op):
            zs = [a + (b - a) * i / 40 for i in range(41)]
            return poly([(X(a), h - 90)] + [(X(z), Y(z)) for z in zs] + [(X(b), h - 90)], c, f'opacity="{op}"')
        o = area(-1.96, 1.96, BLUE, .35) + area(-3.7, -1.96, RED, .9) + area(1.96, 3.7, RED, .9) + line([(50, h - 90), (w - 50, h - 90)], "#cfe6f2", 4)
        o += trace("M" + "L".join(f"{f(X(-3.7 + 7.4 * i / 150))} {f(Y(-3.7 + 7.4 * i / 150))}" for i in range(151)), "#e8f6ff", 6)
        o += "".join(line([(X(z), h - 90), (X(z), h * .3)], AMBER, 4, 'stroke-dasharray="14 10"') for z in (-1.96, 1.96)) + text(w / 2, h * .62, "95%", 60, "#fff")
        return o + d(f"M{f(X(-1.96))} {h - 46}H{f(X(1.96))}M{f(X(-1.96))} {h - 62}V{h - 30}M{f(X(1.96))} {h - 62}V{h - 30}", AMBER, 6) + circ(w / 2, h - 46, 11, AMBER)
    sw = shadow(120) + rect(-16, -352, 32, 50, "#8fa1ac") + rr(-32, -376, 64, 34, 8, grad((0, "#ff8a6e"), (1, "#a62c22"))) + put(rr(-12, -20, 24, 40, 5, "#8fa1ac"), 104, -266, 1, 42) + circ(0, -150, 154, grad((0, "#dfe7ea"), (1, "#51636f"))) + circ(0, -150, 128, "#fbfaf2")
    sw += "".join(line([(116 * cos(t * pi / 30), -150 + 116 * sin(t * pi / 30)), ((94 if t % 5 == 0 else 106) * cos(t * pi / 30), -150 + (94 if t % 5 == 0 else 106) * sin(t * pi / 30))], "#1a2630", 5 if t % 5 == 0 else 2) for t in range(60)) + line([(0, -150), (70, -212)], "#cf3f35", 7) + circ(0, -150, 11, "#1a2630")
    return bench("teal", "shelf", 104, put(monitor(s, 960, 560), 1040, B), put(sw, 1700, B + 10))


@picture("hypothesis-tests-z-t-chi-squared-and-f")
def _():
    t = lambda x: (1 + x * x / 3) ** -2
    def pane(name, fn, a, b, crit, c, two):
        def s(w, h):
            pk = max(fn(a + (b - a) * i / 200) for i in range(1, 201))
            X, Y = lambda v: 30 + (v - a) / (b - a) * (w - 60), lambda v: h - 40 - fn(v) / pk * (h - 110)
            def tail(p, q):
                return poly([(X(p), h - 40)] + [(X(p + (q - p) * i / 30), Y(p + (q - p) * i / 30)) for i in range(31)] + [(X(q), h - 40)], RED, 'opacity=".85"')
            o = rr(6, 6, w - 12, h - 12, 10, "#0c2536", 'stroke="#2f5870" stroke-width="3"') + tail(crit, b) + (tail(a, -crit) if two else "") + line([(24, h - 40), (w - 24, h - 40)], "#cfe6f2", 4)
            return o + trace("M" + "L".join(f"{f(X(a + (b - a) * (i + .5) / 161))} {f(Y(a + (b - a) * (i + .5) / 161))}" for i in range(160)), c, 5) + text(w - 58, 68, name, 46, c)
        return s
    ps = [pane("Z", bell, -3.6, 3.6, 1.65, BLUE, True), pane("t", t, -4.4, 4.4, 2.35, AMBER, True), pane("χ²", lambda x: x ** 1.5 * exp(-x / 2) if x > 0 else 0, 0, 15, 11.07, GREEN, False), pane("F", lambda x: x / (1 + .5 * x) ** 5.5 if x > 0 else 0, 0, 6, 4, "#ff9d6b", False)]
    def s(w, h):
        return "".join(put(p(w / 2, h / 2), (i % 2) * w / 2, (i // 2) * h / 2) for i, p in enumerate(ps))
    return bench("slate", "window", 105, put(monitor(s, 1180, 620), 1090, B))


@picture("avr-machine-language-and-assembly")
def _():
    rng = random.Random(106)
    o = rect(0, 0, W, H, grad((0, "#0e4a3c"), (1, "#062a24"))) + glow(1100, 420, 1000, "#3fae86", .5, 700)
    for i in range(34):
        x, y = rng.choice((rng.uniform(0, 500), rng.uniform(1560, 1900))), 40 + i * 31
        o += d(f"M{f(x)} {y}h{f(rng.uniform(60, 180))}l30 30h{f(rng.uniform(40, 160))}", "#49a583", 7, 'opacity=".5"') + circ(x, y, 9, "#d9b36a")
    pin = grad((0, "#f1f5f6"), (.5, "#a5b4bc"), (1, "#5d6d78"))
    o += "".join(rect(520 + i * 86, 250, 34, 84, pin) + rect(520 + i * 86, 770, 34, 84, pin) + d(f"M{537 + i * 86} 250V{120 - (i % 3) * 30}M{537 + i * 86} 854V{960 + (i % 3) * 30}", "#49a583", 9) for i in range(13))
    o += rr(486, 344, 1130, 460, 16, "#02070c", 'opacity=".55"') + rr(470, 324, 1130, 460, 16, grad((0, "#3a4550"), (.12, "#1f2830"), (1, "#0d1319"))) + circ(470, 554, 34, "#0a1016") + circ(530, 726, 14, "#0a1016")
    o += rr(570, 392, 940, 320, 10, "#08222e", 'stroke="#2f5870" stroke-width="4"')
    rows = (("LDI", "1110 KKKK dddd KKKK"), ("ADC", "0001 11rd dddd rrrr"), ("NEG", "1001 010d dddd 0001"), ("CP", "0001 01rd dddd rrrr"))
    for i, (a, b) in enumerate(rows):
        y = 456 + i * 72
        o += text(610, y, a, 42, AMBER, "start", 700)
        for j, ch in enumerate(b):
            if ch != " ":
                o += text(780 + j * 37, y, ch, 38, GREEN if ch in "01" else BLUE)
    return o


@picture("estimating-k-factor-loads")
def _():
    dist = lambda x: sin(x) - .36 * sin(3 * x) + .22 * sin(5 * x) - .12 * sin(7 * x)
    def bars(w, h):
        o = axes(w, h, 54)
        for i, (n, v) in enumerate(((1, 1), (3, .62), (5, .44), (7, .28), (9, .19), (11, .13), (13, .09))):
            bh, x = v * (h - 150), 82 + i * (w - 140) / 7
            o += rr(x, h - 56 - bh, (w - 140) / 7 - 20, bh, 5, grad((0, "#ffd08a" if i else "#9fe0ff"), (1, "#c4502f" if i else "#1f5d86"))) + text(x + ((w - 140) / 7 - 20) / 2, h - 18, str(n), 26)
        return o
    return bench("ember", "racks", 107, put(ctrafo(s1="K-13"), 570, B, 1.12), put(scope(lambda w, h: trace(wave(w, h, 2, .3, shape=dist), AMBER, 6)), 1035, B, .78), put(monitor(bars, 500, 330), 1580, B))


@picture("instrumentation-and-measurement-terms")
def _():
    X, Y = 1290, 420
    o = room("teal", "leads", 108)
    t = circ(X + 10, Y + 14, 306, "#02070c", 'opacity=".45"') + "".join(circ(X, Y, r, c) for r, c in ((300, "#e8eef0"), (240, "#1f5d86"), (180, "#7cc6ea"), (120, "#cf3f35"), (60, "#ffd27a"))) + d(f"M{X - 320} {Y}H{X + 320}M{X} {Y - 320}V{Y + 320}", "#0d161d", 3, 'opacity=".45"')
    t += "".join(circ(X + a + 3, Y + b + 4, 15, "#02070c", 'opacity=".5"') + circ(X + a, Y + b, 14, "#0d161d") + circ(X + a - 4, Y + b - 4, 4, "#dfe7ea") for a, b in ((-20, -14), (14, -24), (22, 16), (-10, 22), (2, -2)))
    ruler = rr(0, 0, 720, 82, 6, grad((0, "#ffdf94"), (1, "#c99a3c"))) + "".join(line([(20 + i * 17, 0), (20 + i * 17, 44 if i % 10 == 0 else 32 if i % 5 == 0 else 20)], "#3a2a10", 3) for i in range(41)) + "".join(text(20 + i * 170, 70, str(i * 5), 24, "#3a2a10") for i in range(5))
    return o + t + on_bench(put(meter("V", reading="100.0", s2="AC"), 700, B, 1.45) + put(gauge("%", 0, 92, "−1", "+1", True), 1740, B - 105)) + wire("M650 780C560 960 900 1000 1000 930", RED, 11) + wire("M700 780C680 1010 1100 1040 1230 960", "#1b252d", 11) + put(ruler, 1010, 900, 1, -2)


@picture("per-unit-calculations")
def _():
    """The paper's first circuit: 300 V, 600 V and 240 V zones, all 1.0 per unit."""
    def s(w, h):
        o, y, k = grid(w, h, 24, 12), h * .5, "#e6f4fc"
        for i, (v, c) in enumerate((("300 V", BLUE), ("600 V", AMBER), ("240 V", GREEN))):
            x = i * w / 3
            o += rect(x + 8, 10, w / 3 - 16, h - 20, c, 'opacity=".12"') + text(x + w / 6, 84, f"ZONE {i + 1}", 30, c) + text(x + w / 6, h - 104, v, 46, c, weight=700) + text(x + w / 6, h - 44, "1.0 pu", 38, "#fff")
        o += d(f"M90 {y}H{w - 90}", k, 7) + put(circ(0, 0, 56, "#0c2536", f'stroke="{BLUE}" stroke-width="7"') + d("M-30 0C-16 -44 -6 -28 0 0S16 44 30 0", BLUE, 7), 100, y)
        for x in (w / 3, 2 * w / 3):
            o += circ(x - 24, y, 50, "#0c2536", f'stroke="{k}" stroke-width="8"') + circ(x + 24, y, 50, "none", f'stroke="{k}" stroke-width="8"')
        o += rect(w / 2 - 80, y - 32, 160, 64, "#0c2536") + d(f"M{w / 2 - 80} {y}" + "a20 24 0 0 1 40 0" * 4, AMBER, 9)
        x = w * .9
        return o + rr(x - 36, y - 70, 72, 140, 8, "#0c2536", f'stroke="{GREEN}" stroke-width="7"') + text(x, y + 14, "Z", 44, GREEN)
    return bench("blue", "racks", 109, put(monitor(s, 1240, 610), 1090, B))


@picture("symmetrical-components")
def _():
    def s(w, h):
        o = ""
        for i, (name, vs) in enumerate((("+", ((90, .9, RED), (-30, .9, "#f2f6f7"), (210, .9, BLUE))), ("−", ((60, .72, RED), (180, .72, "#f2f6f7"), (-60, .72, BLUE))), ("0", ((40, .6, RED), (40, .6, "#f2f6f7"), (40, .6, BLUE))))):
            cw, cx, cy, R = w / 3, w / 3 * (i + .5), h * .5, w / 6 - 34
            o += rr(i * cw + 10, 12, cw - 20, h - 24, 12, "#0c2536", 'stroke="#2f5870" stroke-width="3"') + circ(cx, cy, R, "none", 'stroke="#8fd0e8" stroke-width="2" opacity=".35"') + circ(cx, cy, R * .5, "none", 'stroke="#8fd0e8" stroke-width="2" opacity=".3"')
            for j, (deg, ln, c) in enumerate(vs):
                a, off = -deg * pi / 180, (j - 1) * 32 if name == "0" else 0
                sx, sy = cx - (R * .3 if name == "0" else 0) + off * sin(-a), cy + (R * .2 if name == "0" else 0) + off * cos(a)
                x, y = sx + R * ln * cos(a), sy + R * ln * sin(a)
                o += trace(f"M{f(sx)} {f(sy)}L{f(x)} {f(y)}", c, 8) + poly([(x + 18 * cos(a), y + 18 * sin(a)), (x + 20 * cos(a + 2.4), y + 20 * sin(a + 2.4)), (x + 20 * cos(a - 2.4), y + 20 * sin(a - 2.4))], c)
            o += text(cx, h - 40, name, 60, AMBER, weight=700)
        return o
    return bench("violet", "bokeh", 110, put(monitor(s, 1260, 600), 1090, B))


@picture("sequence-networks-and-ground-faults")
def _():
    """A single line to ground fault: the three sequence networks joined in series, beside the fault itself."""
    o = dusk(111, "storm", 900)
    cx = 1610
    o += rect(cx - 15, 170, 30, 740, grad((0, "#2a1d16"), (.35, "#7a5a42"), (1, "#2a1d16"), x=1, y=0)) + rect(cx - 210, 236, 420, 24, "#5a4030")
    for x in (-180, 0, 180):
        o += "".join(ell(cx + x, 232 - j * 10, 19 - j * 2, 7, "#8d5a44") for j in range(3))
    o += d(f"M1230 250C1300 236 1380 222 {cx - 180} 200M1230 230C1380 214 1500 206 {cx} 200M1230 210C1450 200 1660 196 {cx + 180} 200M{cx} 200C1720 210 1820 220 1940 214M{cx + 180} 200C1840 206 1880 206 1940 204", "#0a141c", 6)
    o += wire(f"M{cx - 180} 200C{cx - 190} 420 {cx - 250} 640 {cx - 262} 898", "#33434f", 8) + glow(cx - 262, 890, 230, "#9fd8ff", 1) + "".join(d(f"M{cx - 262} 896l{a} {b}l{c} {e}", "#e8f8ff", 7) for a, b, c, e in ((-60, -46, -36, 10), (54, -58, 40, 8), (-20, -84, 24, -34), (90, -14, 30, -26), (-96, -8, -30, -30)))
    def net(y, name, c, src):
        n = rr(0, y, 700, 190, 12, "#0c2536", f'stroke="{c}" stroke-width="5" opacity=".95"') + text(64, y + 112, name, 60, c, weight=700)
        n += d(f"M150 {y + 60}H700M150 {y + 140}H700", "#e6f4fc", 6) + (put(circ(0, 0, 36, "#0c2536", f'stroke="{c}" stroke-width="6"') + d("M-20 0C-10 -28 -4 -18 0 0S10 28 20 0", c, 5), 150, y + 100) if src else d(f"M150 {y + 60}V{y + 140}", "#e6f4fc", 6))
        return n + "".join(rect(x, y + 34, 120, 44, "#0c2536") + d(f"M{x} {y + 60}" + "a15 20 0 0 1 30 0" * 4, c, 7) for x in (240, 440))
    p = net(0, "+", BLUE, True) + net(226, "−", AMBER, False) + net(452, "0", GREEN, False)
    p += d("M700 140H742V286H700M700 366H742V512H700M700 60H790V592H700", RED, 9)
    return o + put(rr(-26, -26, 850, 694, 18, "#07121a", 'opacity=".72"') + p, 440, 190, 1.0)


@picture("transformer-reflected-impedance-calculations")
def _():
    lbl = lambda s, c: rr(-96, -36, 192, 62, 10, "#0c2536", f'stroke="{c}" stroke-width="5"') + text(0, 10, s, 34, c)
    things = [put(psu("27.6", False), 480, B, .95), put(ctrafo("#7cc6ea", "#c65a34", "A", "B"), 850, B, 1.02), put(ctrafo("#c65a34", "#5fc48a", "B", "C"), 1290, B, 1.02), put(shadow(120) + rr(-90, -230, 180, 230, 12, grad((0, "#5b6e7c"), (1, "#17222b"))) + put(resistor(150, 54), 0, -160) + text(0, -60, "Z", 60, GREEN), 1690, B)]
    o = room("ember", "window", 112) + on_bench("".join(things))
    for a, b, c, h in ((560, 750, RED, 500), (950, 1190, AMBER, 470), (1390, 1640, GREEN, 480)):
        o += wire(f"M{a} {h + 40 if a > 600 else 780}C{a + 20} {h - 60 if a > 600 else 640} {b - 20} {h - 60} {b} {h + 4 if b < 1500 else 616}", c, 10)
    arc = lambda x1, x2, y, c: d(f"M{x1} {y}C{x1 - 20} {y - 190} {x2 + 20} {y - 190} {x2} {y}", c, 10, 'stroke-dasharray="26 16"') + poly([(x2, y + 24), (x2 - 20, y - 12), (x2 + 22, y - 10)], c)
    return o + arc(1690, 1290, 310, GREEN) + arc(1270, 850, 310, AMBER) + put(lbl("a² × Z", GREEN), 1490, 166) + put(lbl("a² × Z", AMBER), 1060, 166)


@picture("transmission-line-models")
def _():
    """Towers at dusk with the medium-length (pi) line model drawn under them."""
    o = dusk(113, "gold", 700, True)
    xs = ((250, 560, .62), (760, 640, .8), (1420, 760, 1.0), (2140, 880, 1.1))
    c = "#0f1c2a"
    tw = lambda h: "".join(line(p, c, 7) for p in ([(-h * .13, 0), (-h * .03, -h * .62), (-h * .03, -h)], [(h * .13, 0), (h * .03, -h * .62), (h * .03, -h)])) + "".join(line([(s * h * (.13 - .1 * t), -h * .62 * t), (-s * h * (.13 - .1 * (t + .2)), -h * .62 * (t + .2))], c, 4) for t in (0, .2, .4, .6, .8) for s in (-1, 1)) + "".join(line([(-h * a, -h * y), (h * a, -h * y)], c, 8) + line([(-h * a, -h * y), (0, -h * y - h * .05), (h * a, -h * y)], c, 4) for a, y in ((.2, .66), (.24, .79), (.17, .92))) + poly([(-h * .03, -h), (h * .03, -h), (0, -h * 1.07)], c)
    for (x1, h1, _a), (x2, h2, _b) in zip(xs, xs[1:]):
        for a, y in ((.2, .66), (.24, .79), (.17, .92)):
            for s in (-1, 1):
                p, q = (x1 + s * h1 * a, 700 - h1 * y + 22), (x2 + s * h2 * a, 700 - h2 * y + 22)
                o += d(f"M{f(p[0])} {f(p[1])}Q{f((p[0] + q[0]) / 2)} {f((p[1] + q[1]) / 2 + 96)} {f(q[0])} {f(q[1])}", c, 4)
    o += "".join(put(tw(h), x, 706) for x, h, _s in xs)
    k = "#e6f4fc"
    m = rr(480, 752, 1240, 296, 18, "#07121a", 'opacity=".88"') + d("M560 820H1640M560 1000H1640", k, 7) + rect(900, 790, 170, 60, "#0b1822") + d("M900 820l14 -26l28 52l28 -52l28 52l28 -52l28 52l16 -26", AMBER, 8) + rect(1110, 780, 180, 66, "#0b1822") + d("M1110 820" + "a22 26 0 0 1 44 0" * 4, AMBER, 9)
    for x in (770, 1420):
        m += d(f"M{x} 820V894M{x} 924V1000", k, 7) + d(f"M{x - 46} 894H{x + 46}M{x - 46} 924H{x + 46}", BLUE, 10) + text(x + 92, 922, "Y/2", 34, BLUE)
    return o + m + text(1096, 900, "R + jX", 34, AMBER) + "".join(circ(x, y, 13, "#e2c06f") for x in (560, 1640) for y in (820, 1000)) + text(604, 924, "Vs", 40, k) + text(1602, 924, "Vr", 40, k)


@picture("relay-metering")
def _():
    o = room("slate", "racks", 114)
    v = [(1, .95, RED, "Vr"), (-118, .95, "#f2f6f7", "Vw"), (120, .95, BLUE, "Vb"), (-22, .56, "#ffa49a", "Ir"), (-142, .56, "#b9c6cc", "Iw"), (97, .56, "#9fd8ff", "Ib")]
    cts = "".join(put(ct(92, c), 640 + i * 230, B - 100) for i, c in enumerate((RED, "#e8eef0", BLUE)))
    return o + put(relay_front(message=("FEEDER", "METERING")), 440, 150, .98) + on_bench(put(monitor(phasors(*v, r=.42), 520, 520), 1570, B) + cts) + "".join(wire(f"M{622 + i * 230} 640C{622 + i * 230} 560 {560 + i * 130} 560 {560 + i * 130} 446", c, 8) for i, c in enumerate((RED, "#dfe7ea", BLUE)))


@picture("protection-coordination-study")
def _():
    def s(w, h):
        o = "".join(line([(70 + (w - 100) * (n + k) / 4, 24), (70 + (w - 100) * (n + k) / 4, h - 64)], "#8fd0e8", 1.6, f'opacity="{.42 if k == 0 else .17}"') for n in range(4) for k in (0, .301, .477, .602, .699, .778, .845, .903, .954))
        o += "".join(line([(70, 24 + (h - 88) * (n + 1 - k) / 4), (w - 30, 24 + (h - 88) * (n + 1 - k) / 4)], "#8fd0e8", 1.6, f'opacity="{.42 if k == 0 else .17}"') for n in range(4) for k in (0, .301, .477, .602, .699, .778, .845, .903, .954))
        for i, (c, x0) in enumerate(((GREEN, .09), (BLUE, .27), (AMBER, .45), (RED, .63))):
            pts = []
            for j in range(1, 120):
                u = x0 + j / 120 * (.985 - x0)
                m = 10 ** ((u - x0) * 4)
                y = .16 + i * .13 + .2 * (1 / max(.02, m ** .5 - 1)) ** .62
                if y < 1:
                    pts.append((70 + u * (w - 100), h - 64 - y * (h - 88)))
            o += trace("M" + "L".join(f"{f(x)} {f(y)}" for x, y in pts), c, 6)
        return o + text(w / 2 + 20, h - 20, "CURRENT", 24) + f'<g transform="translate(40 {h / 2}) rotate(-90)">{text(0, 0, "TIME", 24)}</g>'
    return bench("teal", "racks", 115, put(monitor(s, 860, 610), 920, B), put(relay_front(message=("51 PICKUP", "TRIPPED"), trip=True), 1400, B - 610, .62), put(can(250), 1640, B, 1.1))


@picture("robot-cell-safety-and-guarding")
def _():
    o = room("blue", "window", 116, 900)
    o += poly([(470, 900), (1700, 900), (1880, 1060), (330, 1060)], "#33434f") + "".join(poly([(350 + i * 152, 1040), (420 + i * 152, 1040), (396 + i * 152, 1064), (326 + i * 152, 1064)], "#ffcf3a") for i in range(11))
    o += put(robot(-66, 74, 66, tool=GRIP), 1010, 960, 1.12)
    mesh = "".join(line([(x, 300), (x, 930)], "#c3ced4", 2.4, 'opacity=".62"') for x in range(450, 760, 26)) + "".join(line([(450, y), (752, y)], "#c3ced4", 2.4, 'opacity=".62"') for y in range(300, 930, 26))
    mesh += "".join(rect(x, 270, 24, 690, "#ffcf3a") for x in (434, 742)) + rect(434, 270, 332, 22, "#ffcf3a") + rect(434, 926, 332, 22, "#ffcf3a")
    o += mesh
    for x in (1450, 1770):
        o += rr(x - 22, 330, 44, 630, 8, grad((0, "#ffdf6a"), (1, "#c98a1c"))) + rr(x - 9, 350, 18, 590, 4, "#0d161d")
    o += "".join(line([(1472, 376 + i * 36), (1748, 376 + i * 36)], RED, 12, 'opacity=".22"') + line([(1472, 376 + i * 36), (1748, 376 + i * 36)], "#ffb0a6", 3) for i in range(16))
    sign = poly([(0, -110), (118, 92), (-118, 92)], "#ffcf3a", 'stroke="#14202a" stroke-width="12" stroke-linejoin="round"') + rr(-10, -50, 20, 84, 8, "#14202a") + circ(0, 62, 13, "#14202a")
    return o + put(sign, 600, 560, .92) + put(station((("mush", RED, "STOP"), ("push", GREEN, "RESET")), 150), 800, 330, .8)


@picture("robot-cell-economics-flexible-and-fixed-automation")
def _():
    bin_ = lambda: poly([(-64, -150), (64, -150), (48, 0), (-48, 0)], grad((0, "#5fb8e8"), (.4, "#2f7fb0"), (1, "#123f5c"), x=1, y=0)) + "".join(line([(x, -140), (x * .76, -8)], "#9fdcff", 3, 'opacity=".5"') for x in (-40, -14, 14, 40)) + rr(-74, -164, 148, 20, 8, "#7cc6ea")
    press = shadow(260) + rr(-250, -400, 500, 400, 14, grad((0, "#c3ced4"), (1, "#51636f"))) + rr(-214, -346, 300, 220, 8, "#0d161d") + rr(-196, -330, 70, 188, 6, "#8fa1ac") + rr(-2, -330, 70, 188, 6, "#8fa1ac") + put(bin_(), -62, -158, .92) + rr(116, -340, 104, 130, 8, "#0a141b") + "".join(rect(130, -322 + i * 26, 76 - i * 12, 9, GREEN if i == 0 else BLUE) for i in range(4)) + poly([(-150, -400), (-60, -400), (-80, -480), (-130, -480)], "#8fa1ac") + rr(-190, -540, 170, 66, 8, "#51636f")
    belt = rr(-300, -70, 600, 46, 23, "#0d161d") + "".join(circ(-272 + i * 109, -47, 17, "#7f909b") for i in range(6)) + "".join(rect(x, -26, 22, 26, "#33434f") for x in (-230, 210)) + "".join(put(bin_(), -200 + i * 190, -70, .92) for i in range(3))
    def s(w, h):
        o = axes(w, h, 46)
        return o + rr(86, h - 48 - (h - 140) * .862, 90, (h - 140) * .862, 6, AMBER) + rr(230, h - 48 - (h - 140), 90, h - 140, 6, GREEN) + text(131, h - 12, "MANUAL", 22) + text(275, h - 12, "ROBOT", 22)
    return room("slate", "window", 117) + on_bench(put(press, 640, B, .98) + put(robot(-70, 66, 74, tool=GRIP), 1090, B, .98) + put(belt, 1560, B)) + put(monitor(s, 380, 260), 1640, 520, .92)


@picture("pick-and-place-robot-plc-program")
def _():
    cyl = lambda ln, rod: rr(0, -34, ln, 68, 10, grad((0, "#f1f5f6"), (.35, "#93a4ae"), (1, "#3d505d"))) + rr(-14, -42, 34, 84, 6, "#33434f") + rr(ln - 20, -42, 34, 84, 6, "#33434f") + rect(ln + 14, -9, rod, 18, "#e8eef0") + "".join(rr(x, -52, 40, 20, 4, "#0d161d") + circ(x + 30, -42, 5, c) for x, c in ((44, GREEN), (ln - 96, RED)))
    o = room("green", "shelf", 118)
    fr = rect(900, 180, 30, 660, "#8fa1ac") + rect(1780, 180, 30, 660, "#8fa1ac") + rect(880, 150, 950, 36, grad((0, "#dfe7ea"), (1, "#74858f")))
    fr += put(cyl(500, 180), 930, 260) + rr(1590, 200, 96, 130, 8, "#33434f") + put(put(cyl(190, 90), 0, 0, 1, 90), 1638, 330)
    fr += put(rr(-52, 0, 104, 40, 6, "#33434f") + rect(-50, 40, 16, 74, "#c3ced4") + rect(34, 40, 16, 74, "#c3ced4") + rr(-34, 56, 68, 68, 5, grad((0, "#ff9d6b"), (1, "#a62c22"))), 1638, 634)
    fr += rr(980, 620, 110, 222, 6, "none", 'stroke="#c3ced4" stroke-width="10"') + "".join(rr(1000, 764 - i * 72, 70, 66, 5, grad((0, "#ff9d6b"), (1, "#a62c22"))) for i in range(3)) + rect(1540, 806, 200, 36, "#33434f")
    o += on_bench(fr + put(plc(3, 7), 440, B - 336, .98))
    return o + "".join(wire(p, c, 9) for p, c in (("M640 520C640 380 880 120 980 206", BLUE), ("M700 520C700 420 1200 80 1340 206", BLUE), ("M590 520C590 300 900 60 1600 120C1720 130 1720 300 1692 380", "#3f7fd0")))


@picture("hydro-codes-industrial-service-sizing")
def _():
    """Utility, transformer, 600 V main switch, conduit and the motors it feeds."""
    o = room("ember", "window", 119)
    tx = shadow(200) + rr(-170, -330, 340, 330, 10, grad((0, "#7fae96"), (1, "#24453a"))) + "".join(rr(-140, -296 + i * 24, 280, 10, 4, "#14302a") for i in range(6)) + rr(-90, -130, 180, 74, 5, "#e8eef0") + text(0, -82, "750 kVA", 34, "#1a2630")
    sb = shadow(260) + rr(-230, -560, 460, 560, 10, grad((0, "#c3ced4"), (1, "#66788a"))) + rr(-206, -536, 412, 210, 8, "#33434f") + rr(-40, -510, 80, 150, 8, "#0d161d") + rr(-24, -500, 48, 78, 6, RED) + text(-120, -420, "800 A", 40, AMBER) + text(120, -420, "600 V", 40, AMBER)
    sb += "".join(rr(-206 + i * 142, -300, 128, 270, 6, "#33434f") + rr(-166 + i * 142, -270, 48, 84, 6, "#0d161d") + rr(-158 + i * 142, -262, 32, 44, 4, RED) + text(-142 + i * 142, -60, t, 30, "#dfe7ea") for i, t in enumerate(("300", "200", "175")))
    cd = "".join(d(p, "#06121d", 34, 'opacity=".5"') + d(p, "#a5b4bc", 28) + d(p, "#fff", 6, 'opacity=".55" transform="translate(0 -6)"') for p in ("M460 520V190H740V290", f"M900 290V120H1687V{B - 180}", f"M840 290V190H1347V{B - 300}"))
    o += cd + on_bench(put(tx, 460, B) + put(sb, 850, B) + put(motor(), 1350, B, .85) + put(motor(("#c08a6a", "#6d3f35", "#2a1720")), 1690, B + 40, .62))
    return o


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for slug in sys.argv[2:] or PICTURES:
        (out / f"{slug}.svg").write_text(draw(slug), encoding="utf-8")
    print(len(sys.argv[2:] or PICTURES), "drawings")
