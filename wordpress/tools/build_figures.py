"""Draw the charts and diagrams used inside the rewritten articles, as SVG files in the plugin's figures/ folder.

Usage: python3 build_figures.py      Every number comes from the original report or from the article's own calculation.
Type is large on purpose: a phone shows these at about half size. Blue and amber pass the colour-blind check on white.
"""
from html import escape
from math import cos, log10, pi, radians, sin
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "plugins" / "ewb-technical-library" / "figures"
BLUE, AMBER, PURPLE = "#1f78a8", "#d97800", "#7a4fb0"
INK, SOFT, GRID = "#14283e", "#4a5d70", "#dde4eb"
W = 720


def t(x, y, s, size=24, anchor="start", fill=INK, weight=400):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" fill="{fill}" font-weight="{weight}">{escape(str(s))}</text>'


def line(x1, y1, x2, y2, c=INK, w=2, extra=""):
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{c}" stroke-width="{w}" {extra}/>'


def svg(name, h, body, title):
    OUT.mkdir(exist_ok=True)
    (OUT / f"{name}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W * 2}" height="{h * 2}" role="img" '
        f'font-family="system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif"><title>{escape(title)}</title>'
        f'<rect width="{W}" height="{h}" fill="#fff"/>{"".join(body)}</svg>\n')


def legend(items, y=72):
    out, x = [], 24
    for label, c in items:
        out += [f'<circle cx="{x + 8}" cy="{y - 8}" r="8" fill="{c}"/>', t(x + 24, y, label, 22, fill=SOFT)]
        x += 24 + len(label) * 11.6 + 30
    return out


def bars(name, title, rows, unit="", color=BLUE, top=None, digits=None, ref=None, label_w=230, key=None):
    """Horizontal bars. rows: (label, value) or (label, value, colour)."""
    top = top or max(r[1] for r in rows)
    x0, room, y = label_w, W - label_w - 120, 104 if key else 76
    y_top = y
    body = [t(24, 40, title, 27, weight=700)] + (legend(key) if key else [])
    h = y + len(rows) * 56 + 16 + (34 if ref else 0)
    if ref:
        rx = x0 + room * ref[0] / top
        body += [line(rx, y - 4, rx, h - 40, SOFT, 1.5, 'stroke-dasharray="6 4"'), t(rx, h - 14, ref[1], 21, "middle", SOFT)]
    for r in rows:
        w = max(2, room * r[1] / top)
        c = r[2] if len(r) > 2 else color
        k = min(4, w / 2)
        body += [t(x0 - 14, y + 29, r[0], 22, "end"),
                 f'<path d="M{x0} {y + 9}h{w - k:.1f}q{k} 0 {k} {k}v{24 - 2 * k}q0 {k} -{k} {k}h-{w - k:.1f}z" fill="{c}"/>',
                 t(x0 + w + 10, y + 29, (f"{r[1]:,.{digits}f}" if digits is not None else f"{r[1]:,}").replace(",", " ") + unit, 23, weight=600)]
        y += 56
    body.append(line(x0, y_top, x0, y, SOFT, 1))
    svg(name, h, body, title)


def chart(name, title, series, xl, yl, xt, yt, h=470, legend_on=True, notes=(), refs=(), dots=True, xfmt=str, right=30):
    """Lines. series: (label, colour, [(x, y)], dashed?). xt and yt are the tick values."""
    x0, x1, y0, y1 = 92, W - right, h - 86, 128 if legend_on else 96
    X = lambda v: x0 + (x1 - x0) * (v - xt[0]) / (xt[-1] - xt[0])
    Y = lambda v: y0 - (y0 - y1) * (v - yt[0]) / (yt[-1] - yt[0])
    b = [t(24, 40, title, 27, weight=700)]
    if legend_on:
        b += legend([(s[0], s[1]) for s in series])
    b.append(t(24, y1 - 20, yl, 20, fill=SOFT))
    for v in yt:
        b += [line(x0, Y(v), x1, Y(v), GRID if v != yt[0] else SOFT, 1), t(x0 - 12, Y(v) + 7, f"{v:g}", 21, "end", SOFT)]
    for v in xt:
        b.append(t(X(v), y0 + 30, xfmt(v) if xfmt is not str else f"{v:g}", 21, "middle", SOFT))
    b.append(t((x0 + x1) / 2, h - 18, xl, 21, "middle", SOFT))
    for v, lab in refs:
        b += [line(x0, Y(v), x1, Y(v), SOFT, 1.5, 'stroke-dasharray="6 4"'), t(x1, Y(v) - 9, lab, 20, "end", SOFT)]
    for s in series:
        pts = " ".join(f"{X(a):.1f},{Y(c):.1f}" for a, c in s[2])
        dash = ' stroke-dasharray="9 6"' if len(s) > 3 and s[3] else ""
        b.append(f'<polyline points="{pts}" fill="none" stroke="{s[1]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"{dash}/>')
        if dots and not (len(s) > 3 and s[3]):
            b += [f'<circle cx="{X(a):.1f}" cy="{Y(c):.1f}" r="6" fill="{s[1]}" stroke="#fff" stroke-width="2"/>' for a, c in s[2]]
    for a, c, lab, anchor, dx, dy in notes:
        b.append(t(X(a) + dx, Y(c) + dy, lab, 21, anchor, weight=600))
    svg(name, h, b, title)


def insulation():
    rows = [("High side to ground", 65.7e9, 112e3, 812e3), ("Low side to ground", 42.2e9, 209e3, 142e6), ("Low to high side", 34.9e9, 182e3, 16.7e6), ("High to low side", 30.9e9, 200e3, 14.3e6)]
    h, x0, x1 = 500, 40, W - 40
    X = lambda v: x0 + (x1 - x0) * (log10(v) - 5) / 6
    b = [t(24, 40, "Drying helped every path, but not equally", 27, weight=700)] + legend([("Wet", AMBER), ("After drying", PURPLE), ("Before", BLUE)])
    for v, lab in ((1e5, "0.1 MΩ"), (1e7, "10 MΩ"), (1e9, "1 GΩ"), (1e11, "100 GΩ")):
        b += [line(X(v), 96, X(v), h - 66, GRID, 1), t(min(max(X(v), 62), W - 62), h - 34, lab, 21, "middle", SOFT)]
    for i, (lab, new, wet, dry) in enumerate(rows):
        y = 150 + i * 82
        b += [t(x0, y - 20, lab, 22), line(X(wet), y, X(new), y, GRID, 4)]
        b += [f'<circle cx="{X(v):.1f}" cy="{y}" r="10" fill="{c}" stroke="#fff" stroke-width="2"/>' for v, c in ((new, BLUE), (wet, AMBER), (dry, PURPLE))]
    svg("insulation-wet-dry", h, b, "Insulation resistance before, wet and after drying, on a scale where each line is 100 times the last")


def probes():
    b = [t(24, 40, "Four probes, equal spacing", 27, weight=700), '<rect x="0" y="250" width="720" height="170" fill="#efe4d3"/>', line(0, 250, W, 250, "#8a6a3c", 3)]
    xs = [90, 270, 450, 630]
    b += [f'<rect x="250" y="92" width="220" height="62" rx="8" fill="{BLUE}"/>', t(360, 131, "Ground tester", 24, "middle", "#fff", 600)]
    for i, x in enumerate(xs):
        c = AMBER if i in (0, 3) else BLUE
        tx = [262, 320, 400, 458][i]
        b += [f'<path d="M{tx} 154V{180 if i in (1, 2) else 200}H{x}V228" fill="none" stroke="{c}" stroke-width="3"/>', f'<rect x="{x - 6}" y="224" width="12" height="56" rx="3" fill="{c}"/>']
        if i < 3:
            b += [line(x + 12, 302, xs[i + 1] - 12, 302, INK, 1.5), t((x + xs[i + 1]) / 2, 330, "spacing", 21, "middle")]
    b += [f'<path d="M90 284C150 420 570 420 630 284" fill="none" stroke="{AMBER}" stroke-width="3" stroke-dasharray="9 7"/>']
    b += legend([("Current in and out", AMBER), ("Voltage measured", BLUE)], 456)
    svg("four-probe-test", 476, b, "Current flows between the two outer probes and voltage is measured between the two inner probes")


def sine():
    x0, x1, m = 70, 690, 250
    Y = lambda v: m - v * 0.95
    pts = " ".join(f"{x0 + (x1 - x0) * i / 200:.1f},{Y(169.7 * sin(4 * pi * i / 200)):.1f}" for i in range(201))
    b = [t(24, 40, "A 120 V supply peaks at 170 V", 27, weight=700), line(x0, m, x1, m, SOFT, 1)]
    b += [f'<polyline points="{pts}" fill="none" stroke="{BLUE}" stroke-width="4"/>']
    for v, lab, c in ((169.7, "Peak 170 V", BLUE), (120, "RMS 120 V", AMBER), (-169.7, "−170 V", BLUE)):
        b += [line(x0, Y(v), x1, Y(v), c, 2, 'stroke-dasharray="8 6"'), f'<rect x="{299 - 73 - (140 if v < 0 else 0)}" y="{Y(v) - 15:.0f}" width="146" height="30" fill="#fff"/>', t(299 - (140 if v < 0 else 0), Y(v) + 8, lab, 23, "middle", weight=600)]
    b += [t(380, 462, "Two cycles, 1/30 of a second", 21, "middle", SOFT)]
    svg("peak-and-rms-wave", 480, b, "Sine wave with a peak of 170 volts and an RMS value of 120 volts")


def ct():
    data = [("CT 1", [("X1-X2", 199.35), ("X1-X3", -.06), ("X1-X4", -.16), ("X1-X5", -.16)]), ("CT 2", [("X1-X2", 199.32), ("X1-X3", 36.14), ("X1-X4", -.16), ("X1-X5", -.16)]), ("CT 3", [("X1-X2", -79.93), ("X1-X3", -11.93), ("X1-X4", -12.15), ("X1-X5", -19.88)])]
    b, y, z, k = [t(24, 40, "Ratio error on each tap", 27, weight=700)], 66, 350, 1.15
    b += legend([("Within 0.3%", BLUE), ("Outside 0.3%", AMBER)], 78)
    top = 98
    y = top
    for name, rows in data:
        b.append(t(24, y + 26, name, 24, weight=700))
        for lab, v in rows:
            w = max(3, abs(v) * k)
            x = z if v > 0 else z - w
            b += [t(216, y + 25, lab, 22, "end", SOFT), f'<rect x="{x:.1f}" y="{y + 6}" width="{w:.1f}" height="22" rx="3" fill="{BLUE if abs(v) <= .3 else AMBER}"/>',
                  t(z + w + 10 if v > 0 else z + 12, y + 25, f"{v:+.2f}%".replace("-", "−"), 21, weight=600)]
            y += 36
        y += 20
    b.append(line(z, top, z, y - 16, SOFT, 1.5))
    svg("ct-ratio-error", y + 4, b, "CT 1 is good on three taps, CT 2 on two, and CT 3 on none")


def phasors():
    import cmath
    o, s = (110, 130), 100
    p = lambda v, a: cmath.rect(v, radians(a))
    a, c = p(.997, 31.9), p(4.89, -43.8)
    P = lambda z: (o[0] + z.real * s, o[1] - z.imag * s)
    def arrow(z0, z1, col, dash=""):
        (x1, y1), (x2, y2) = P(z0), P(z1)
        ang = cmath.phase(complex(x2 - x1, y2 - y1)); L = 18
        h = " ".join(f"{x2 - L * cos(ang + d):.1f},{y2 - L * sin(ang + d):.1f}" for d in (.4, -.4))
        return line(x1, y1, x2, y2, col, 4, dash) + f'<polygon points="{x2:.1f},{y2:.1f} {h}" fill="{col}"/>'
    b = [t(24, 40, "Arrows add tip to tail", 27, weight=700), line(o[0], o[1], 640, o[1], GRID, 2)]
    b += [arrow(0, c, BLUE), arrow(c, c + a, AMBER), arrow(0, c + a, PURPLE)]
    b += [t(110, 410, "Source 2: 4.89 V", 23, weight=600), t(500, 470, "Source 1: 1.00 V", 23, weight=600), t(392, 262, "Both: 5.23 V", 23, weight=600)]
    svg("phasor-sum", 500, b, "4.89 volts and 1.00 volt add to 5.23 volts because they point in different directions")


def signals():
    f = [500 + i * 250 for i in range(39)]
    xl = [(x / 1000, 2 * pi * x * 25e-3) for x in f]
    xc = [(x / 1000, 1 / (2 * pi * x * .047e-6)) for x in f if x >= 1000]
    chart("series-resonance", "Where the two curves cross is resonance", [("Coil", BLUE, xl), ("Capacitor", AMBER, xc), ("Total impedance", PURPLE, [(x / 1000, (1e6 + (2 * pi * x * 25e-3 - 1 / (2 * pi * x * .047e-6)) ** 2) ** .5) for x in f if x >= 1000])],
          "Frequency (kHz)", "Ohms", [0, 2, 4, 6, 8, 10], [0, 1000, 2000, 3000, 4000], dots=False, notes=[(4.64, 1000, "4.64 kHz: 1000 Ω", "middle", 30, -22)])


def gap(x, y, w=22):
    return f'<rect x="{x - w}" y="{y - 4}" width="{2 * w}" height="8" fill="#fff"/>'


def part(kind, x, y, lab="", c=INK):
    """One ladder symbol centred on a wire already drawn at height y."""
    up = [t(x, y - 32, lab, 21, "middle", c, 600)] if lab else []
    dot = lambda a: f'<circle cx="{a}" cy="{y}" r="5" fill="#fff" stroke="{c}" stroke-width="2.5"/>'
    if kind in ("no", "nc"):
        o = [gap(x, y, 8), line(x - 8, y - 17, x - 8, y + 17, c, 3), line(x + 8, y - 17, x + 8, y + 17, c, 3)]
        return o + ([line(x - 17, y + 17, x + 17, y - 17, c, 3)] if kind == "nc" else []) + up
    if kind == "pbo":
        return [gap(x, y), dot(x - 22), dot(x + 22), line(x - 26, y - 13, x + 26, y - 13, c, 3), line(x, y - 13, x, y - 26, c, 3)] + ([t(x, y - 36, lab, 21, "middle", c, 600)] if lab else [])
    if kind == "pbc":
        return [gap(x, y), dot(x - 22), dot(x + 22), line(x - 26, y + 8, x + 26, y + 8, c, 3), line(x, y + 8, x, y - 22, c, 3)] + ([t(x, y - 32, lab, 21, "middle", c, 600)] if lab else [])
    if kind in ("sw", "lsc", "temp"):
        o = [gap(x, y), dot(x - 22), dot(x + 22)]
        o += [line(x - 22, y, x + 24, y + 7, c, 3), f'<path d="M{x - 2} {y + 5}l10 14l8 -12" fill="none" stroke="{c}" stroke-width="2.5"/>'] if kind == "lsc" else [line(x - 20, y - 2, x + 20, y - 17, c, 3)]
        return o + ([f'<path d="M{x} {y - 9}v16h9v9h-9v8" fill="none" stroke="{c}" stroke-width="2.5"/>'] if kind == "temp" else []) + up
    if kind in ("coil", "motor", "light"):
        r = 26
        o = [f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="{c}" stroke-width="3"/>', t(x, y + 8, lab, 22, "middle", c, 700)]
        if kind == "light":
            o += [line(x + a * 19, y + b * 19, x + a * 32, y + b * 32, c, 3) for a in (-1, 1) for b in (-1, 1)]
        return o
    raise ValueError(kind)


def dots(*pts):
    return [f'<circle cx="{x}" cy="{y}" r="5" fill="{INK}"/>' for x, y in pts]


def rails(h, left="+", right="\u2212", mid="24 V DC", top=100):
    return [line(40, top, 40, h - 40, INK, 3), line(680, top, 680, h - 40, INK, 3), t(40, top - 12, left, 25, "middle", weight=700), t(680, top - 12, right, 25, "middle", weight=700), t(360, top - 12, mid, 21, "middle", SOFT)]


def control():
    """Ladder diagrams and timing charts for the motor control articles."""
    # heater ranges, read from the chart inside the starter cover
    X = lambda v: 150 + 530 * (v - 5.8) / 1.8
    b = [t(24, 40, "Motor is 6.2 A. The heater fits 6.80 to 7.57 A.", 27, weight=700)] + legend([("Right heater", BLUE), ("Installed", AMBER)])
    for i, (n, lo, hi, c) in enumerate((("A8.38", 5.86, 6.41, BLUE), ("A9.25", 6.42, 6.79, "#9fb0c0"), ("A9.85", 6.80, 7.57, AMBER))):
        y = 128 + i * 58
        b += [t(132, y + 26, n, 23, "end", weight=600), f'<rect x="{X(lo):.1f}" y="{y}" width="{X(hi) - X(lo):.1f}" height="36" rx="4" fill="{c}"/>', t(X(hi) + 10, y + 26, f"{lo:.2f}\u2013{hi:.2f} A", 21) if i < 2 else t((X(lo) + X(hi)) / 2, y + 26, f"{lo:.2f}\u2013{hi:.2f} A", 21, "middle", "#fff", 600)]
    b += [line(X(6.2), 100, X(6.2), 312, INK, 2.5, 'stroke-dasharray="7 5"'), t(X(6.2), 340, "6.2 A motor", 22, "middle", weight=600)]
    svg("heater-selection", 366, b, "The 6.2 amp motor belongs in the A8.38 range. The installed A9.85 is two sizes larger.")

    # hand-off-auto
    h = 560
    b = [t(24, 40, "Hand-off-auto with a light for each", 27, weight=700)] + rails(h, "T1", "N", "120 V from the manual starter")
    for y in (160, 250, 400, 490):
        b.append(line(40, y, 680, y, INK, 2.5))
    b += [f'<rect x="452" y="246" width="240" height="8" fill="#fff"/>', line(680, 230, 680, 270, INK, 3), line(450, 160, 450, 250, INK, 2.5)]
    b += part("sw", 170, 160, "HAND", BLUE) + part("sw", 170, 250, "AUTO", AMBER) + part("temp", 320, 250, "Thermostat") + part("motor", 560, 160, "M") + dots((450, 160))
    b += part("sw", 170, 400, "HAND", BLUE) + part("light", 560, 400, "H", BLUE) + part("sw", 170, 490, "AUTO", AMBER) + part("light", 560, 490, "A", AMBER)
    b += [t(360, 330, "Same selector switch, second set of contacts", 21, "middle", SOFT)]
    svg("hand-off-auto", h, b, "In hand the selector feeds the motor directly. In auto it feeds the motor through a thermostat. A second set of contacts lights one pilot light for each position.")

    # drum switch: what it joins. terminals 1/2, 3/4, 5/6
    def drum(name, title, caps, feeds, loads, note, alt):
        b = [t(24, 40, title, 27, weight=700)]
        for k, (head, links, c) in enumerate((("Reverse", ((1, 2), (3, 4), (5, 6)), AMBER), ("Forward", ((1, 3), (2, 4), (5, 6)), BLUE))):
            ox = 70 + k * 350
            P = {1: (ox + 60, 150), 2: (ox + 200, 150), 3: (ox + 60, 230), 4: (ox + 200, 230), 5: (ox + 60, 310), 6: (ox + 200, 310)}
            b.append(t(ox + 130, 96, head, 25, "middle", c, 700))
            b += [line(*P[p], *P[q], c, 8, 'stroke-linecap="round"') for p, q in links]
            for n, (x, y) in P.items():
                b += [f'<circle cx="{x}" cy="{y}" r="15" fill="#fff" stroke="{INK}" stroke-width="2.5"/>', t(x, y + 7, n, 20, "middle", weight=700)]
            for n, lab in {**feeds, **loads}.items():
                x, y = P[n]
                b.append(t(x - 24 if n % 2 else x + 24, y + 7, lab, 21, "end" if n % 2 else "start", SOFT, 600))
            b += [t(ox + 130, 366, caps[k][0], 22, "middle", weight=600), t(ox + 130, 396, caps[k][1], 22, "middle", weight=600)]
        b += [line(360, 76, 360, 400, GRID, 2), t(360, 440, note, 21, "middle", SOFT)]
        svg(name, 462, b, alt)
    drum("drum-switch-three-phase", "What our drum switch joins", (("Motor lead 1 gets T1", "Motor lead 2 gets T2"), ("Motor lead 1 gets T2", "Motor lead 2 gets T1")),
         {2: "T1", 3: "T2", 6: "T3"}, {1: "M1", 4: "M2", 5: "M3"}, "T = from the starter. M = to the motor. T3 never moves.", "In reverse terminals 1-2, 3-4 and 5-6 join. In forward 1-3, 2-4 and 5-6 join, which swaps the first two motor leads.")
    drum("drum-switch-single-phase", "Only the run winding is flipped", (("Run end 1: hot", "Run end 2: neutral"), ("Run end 1: neutral", "Run end 2: hot")),
         {2: "Hot", 3: "N", 6: "N"}, {1: "R1", 4: "R2", 5: "S"}, "R = run winding. S = start winding, the same both ways.", "The run winding ends change between hot and neutral. The start winding connection is the same in both directions.")

    # two-wire and three-wire
    h = 240
    b = [t(24, 40, "Two-wire control", 27, weight=700)] + rails(h) + [line(40, 170, 680, 170, INK, 2.5)]
    b += part("sw", 200, 170, "Selector", AMBER) + part("coil", 490, 170, "M", BLUE) + part("nc", 600, 170, "OL")
    svg("two-wire-control", h, b, "A maintained selector switch feeds the contactor coil M through the overload contact")
    h = 330
    b = [t(24, 40, "Three-wire control", 27, weight=700)] + rails(h) + [line(40, 170, 680, 170, INK, 2.5), line(210, 170, 210, 260, INK, 2.5), line(210, 260, 390, 260, INK, 2.5), line(390, 260, 390, 170, INK, 2.5)]
    b += part("pbc", 125, 170, "STOP") + part("pbo", 300, 170, "START") + part("no", 300, 260, "M", BLUE) + part("coil", 490, 170, "M", BLUE) + part("nc", 600, 170, "OL") + dots((210, 170), (390, 170))
    b.append(t(420, 268, "holds itself in", 21, "start", SOFT))
    svg("three-wire-control", h, b, "Stop, then start with a holding contact M in parallel, then the contactor coil M and the overload contact")

    # jogging with a control relay
    h = 470
    b = [t(24, 40, "Jogging with a control relay", 27, weight=700)] + rails(h)
    b += [line(40, 170, 680, 170, INK, 2.5), line(190, 170, 190, 390, INK, 2.5), line(190, 280, 430, 280, INK, 2.5), line(190, 390, 680, 390, INK, 2.5), line(430, 170, 430, 390, INK, 2.5)]
    b += part("pbc", 115, 170, "STOP") + part("pbo", 300, 170, "START") + part("coil", 560, 170, "CR1", PURPLE) + part("pbo", 300, 280, "JOG", AMBER)
    b += [f'<rect x="426" y="205" width="8" height="18" fill="#fff"/>', line(412, 204, 448, 204, PURPLE, 3), line(412, 222, 448, 222, PURPLE, 3), t(460, 221, "CR1", 21, "start", PURPLE, 600)]
    b += part("no", 260, 390, "CR1", PURPLE) + part("no", 350, 390, "M1", BLUE) + part("coil", 530, 390, "M1", BLUE) + part("nc", 620, 390, "OL") + dots((190, 170), (190, 280), (430, 170), (430, 280), (430, 390))
    svg("jog-relay-circuit", h, b, "Start energizes CR1, which feeds and seals M1. Jog feeds M1 directly and leaves CR1 off, so nothing seals.")

    # reversing control
    h = 470
    b = [t(24, 40, "Forward and reverse with interlocks", 27, weight=700)] + rails(h)
    for y, n, o, c in ((170, "F", "R", BLUE), (340, "R", "F", AMBER)):
        b += [line(40 if y == 170 else 175, y, 680, y, INK, 2.5), line(175, y, 175, y + 82, INK, 2.5), line(175, y + 82, 330, y + 82, INK, 2.5), line(330, y + 82, 330, y, INK, 2.5)]
        b += part("pbo", 252, y, "FWD" if n == "F" else "REV") + part("no", 252, y + 82, "", c) + [t(284, y + 76, n, 21, "start", c, 600)] + part("nc", 410, y, o, AMBER if o == "R" else BLUE) + part("coil", 520, y, n, c) + dots((175, y), (330, y))
    b += [line(175, 252, 175, 340, INK, 2.5), f'<rect x="570" y="336" width="114" height="8" fill="#fff"/>', line(680, 300, 680, 430, INK, 3), line(546, 340, 590, 340, INK, 2.5), line(590, 170, 590, 340, INK, 2.5)]
    b += part("pbc", 108, 170, "STOP") + part("nc", 635, 170, "OL") + dots((590, 170)) + [line(520, 198, 520, 312, SOFT, 2, 'stroke-dasharray="6 5"'), t(508, 262, "mechanical", 20, "end", SOFT)]
    svg("reversing-interlock", h, b, "Each coil is fed through a normally closed contact of the other contactor, and a mechanical interlock joins the two")

    # timers
    b = [t(24, 40, "On-delay waits to start, off-delay waits to stop", 26, weight=700)]
    def trace(y, lab, on, off, c):
        return [t(24, y - 12, lab, 22), f'<path d="M190 {y}H{on}V{y - 40}H{off}V{y}H690" fill="none" stroke="{c}" stroke-width="4" stroke-linejoin="round"/>']
    b += trace(130, "Input", 270, 500, INK) + trace(220, "On-delay", 370, 500, BLUE) + trace(310, "Off-delay", 270, 600, AMBER)
    b += [line(x, 76, x, 322, SOFT, 1.5, 'stroke-dasharray="6 5"') for x in (270, 500)]
    b += [line(276, 236, 364, 236, BLUE, 2), t(320, 260, "delay", 20, "middle", BLUE, 600), line(506, 326, 594, 326, AMBER, 2), t(550, 350, "delay", 20, "middle", AMBER, 600)]
    svg("timer-on-off-delay", 372, b, "An on-delay output turns on after the input has been on for the set time. An off-delay output stays on for the set time after the input turns off.")

    # sensor outputs
    b = [t(24, 40, "PNP feeds the load, NPN grounds it", 27, weight=700)]
    for k, (n, c, sub) in enumerate((("PNP", BLUE, "sends out +24 V"), ("NPN", AMBER, "pulls down to 0 V"))):
        ox = 24 + k * 350
        b += [t(ox + 155, 92, n, 25, "middle", c, 700), line(ox, 130, ox + 320, 130, INK, 3), line(ox, 370, ox + 320, 370, INK, 3), t(ox, 120, "+24 V", 20, fill=SOFT), t(ox, 394, "0 V", 20, fill=SOFT)]
        b += [line(ox + 90, 130, ox + 90, 370, INK, 2.5), f'<rect x="{ox + 35}" y="205" width="110" height="90" rx="8" fill="{c}"/>', t(ox + 90, 246, "Sensor", 22, "middle", "#fff", 600), t(ox + 90, 274, n, 22, "middle", "#fff", 600)]
        b += [t(ox + 98, 168, "brown", 19, fill=SOFT), t(ox + 98, 340, "blue", 19, fill=SOFT), line(ox + 145, 250, ox + 255, 250, c, 3), t(ox + 190, 240, "black", 19, "middle", SOFT)]
        b += [line(ox + 255, 250, ox + 255, 370 if k == 0 else 130, c, 3)] + part("coil", ox + 255, 310 if k == 0 else 190, "load")
        b.append(t(ox + 155, 430, sub, 21, "middle"))
    svg("npn-pnp-wiring", 452, b, "With PNP the load connects between the black wire and zero volts. With NPN it connects between plus 24 volts and the black wire.")
    bars("sensor-output-limits", "Coil current against sensor limits", [("Contactor coil", 225, AMBER), ("Photo sensor limit", 100), ("Proximity limit", 200)], " mA", label_w=250)


def drives():
    """Soft starter and PowerFlex articles. Numbers are read from the DAC screens in the reports."""
    bars("soft-start-voltage", "Voltage the soft starter lets through", [("Starting", 126.2, AMBER), ("Soft stopping", 176.4), ("Full speed", 212.4)], " V", label_w=190)
    bars("soft-start-distortion", "Harmonics in the line current", [("Starting", 57.2, AMBER), ("Soft stopping", 19.0), ("Full speed", 7.2)], "%", digits=1, label_w=190)
    bars("drive-overload-setting", "The overload was set far too high", [("Motor nameplate", 1.14), ("Meter reading", 2.67, PURPLE), ("Overload setting", 5.0, AMBER)], " A", digits=2, label_w=220)
    bars("dc-brake-currents", "Brake current against motor current", [("Motor nameplate", 1.14), ("Brake setting", 2.0, AMBER), ("Brake measured", 2.24, AMBER), ("Drive maximum", 4.5, PURPLE)], " A", digits=2, label_w=220)
    smooth = lambda u: 3 * u * u - 2 * u ** 3
    chart("drive-ramp-shapes", "Three ways to reach 60 Hz", [("5 s", AMBER, [(0, 0), (5, 60), (12, 60)]), ("10 s", BLUE, [(0, 0), (10, 60), (12, 60)]), ("10 s, S-curve", PURPLE, [(i / 4, 60 * smooth(i / 40)) for i in range(41)] + [(12, 60)])],
          "Seconds", "Output frequency (Hz)", [0, 2, 4, 6, 8, 10, 12], [0, 20, 40, 60], dots=False)
    b = [t(24, 40, "Three-wire remote control, SRC setting", 27, weight=700), f'<rect x="440" y="80" width="256" height="330" rx="10" fill="#eef3f7" stroke="{INK}" stroke-width="2.5"/>', t(568, 116, "Drive terminals", 23, "middle", weight=700)]
    rows = ((170, "11", "+24 V out", INK), (240, "01", "Stop", AMBER), (310, "02", "Start", BLUE), (380, "03", "Direction", PURPLE))
    for y, n, lab, c in rows:
        b += [f'<circle cx="468" cy="{y}" r="17" fill="#fff" stroke="{c}" stroke-width="3"/>', t(468, y + 7, n, 19, "middle", c, 700), t(498, y + 8, lab, 22)]
    b += [line(60, 170, 451, 170, INK, 3), line(60, 170, 60, 380, INK, 3)]
    for y, n, lab, c in rows[1:]:
        b.append(line(60, y, 451, y, c, 3))
    b += part("pbc", 250, 240, "STOP", AMBER) + part("pbo", 250, 310, "START", BLUE) + part("sw", 250, 380, "REVERSE", PURPLE)
    b += [line(272, 240, 274, 240, AMBER, 3)] + dots((60, 240), (60, 310)) + [t(360, 448, "Take out the factory jumper between 01 and 11 first.", 22, "middle", weight=600)]
    svg("drive-remote-wiring", 470, b, "Terminal 11 supplies 24 volts to a normally closed stop button on terminal 1, a normally open start button on terminal 2 and a direction switch on terminal 3")


def coil(x, y, c=INK, n=3, label=""):
    """A winding drawn downward from (x, y); 20 high per turn."""
    return [f'<path d="M{x} {y}' + "".join("a10 10 0 0 1 0 20" for _ in range(n)) + f'" fill="none" stroke="{c}" stroke-width="4"/>'] + ([t(x + 20, y + 10 * n + 7, label, 20, "start", c, 600)] if label else [])


def dcmotors():
    """DC motor and DC drive articles."""
    tq = list(range(12))
    sh_n, sh_i = (1790, 1749, 1709, 1672, 1646, 1619, 1591, 1565, 1542, 1520, 1493, 1455), (.676, .891, 1.10, 1.33, 1.46, 1.63, 1.83, 2.03, 2.23, 2.39, 2.59, 2.877)
    co_n = (1800, 1701, 1625, 1564, 1505, 1459, 1409, 1361, 1331, 1290, 1257, 1226, 1189, 1163, 1131, 1104)
    co_i = (.703, .893, 1.05, 1.19, 1.33, 1.46, 1.6, 1.73, 1.85, 2.0, 2.12, 2.22, 2.4, 2.5, 2.6, 2.74)
    chart("dc-motor-speed-torque", "The compound motor slows down more", [("Shunt", BLUE, list(zip(tq, sh_n))), ("Compound", AMBER, list(enumerate(co_n)))], "Load (lb-in)", "rpm", [0, 3, 6, 9, 12, 15], [1000, 1200, 1400, 1600, 1800])
    chart("dc-motor-current-torque", "But it needs less current for the same pull", [("Shunt", BLUE, list(zip(tq, sh_i))), ("Compound", AMBER, list(enumerate(co_i)))], "Load (lb-in)", "Armature amps", [0, 3, 6, 9, 12, 15], [0, 1, 2, 3])
    chart("shunt-motor-efficiency", "Efficiency climbs, then levels off", [("Measured", BLUE, list(zip(tq, (0, 15.5, 25.5, 32.6, 39.1, 43.8, 46.7, 48.8, 50.7, 53.0, 53.9, 52.7))))], "Load (lb-in)", "Percent", [0, 2, 4, 6, 8, 10, 12], [0, 20, 40, 60], h=420, legend_on=False)
    bars("dc-motor-inrush", "First rush of current", [("No starter (calculated)", 15.2, AMBER), ("With starter (measured)", 3.2), ("Nameplate", 2.8)], " A", digits=1, label_w=290)
    bars("compound-motor-losses", "Where 135 W went at 14 lb-in", [("Armature winding", 53.4, AMBER), ("Series winding", 12.8), ("Shunt winding", 5.3), ("Friction, iron, brushes", 63.6, PURPLE)], " W", digits=1, label_w=270)
    b = [t(24, 40, "Shunt and long shunt compound", 27, weight=700)]
    for k, name in enumerate(("Shunt", "Compound")):
        ox = 40 + k * 350
        b += [t(ox + 130, 90, name, 25, "middle", (BLUE, AMBER)[k], 700), line(ox, 120, ox + 250, 120, INK, 3), line(ox, 380, ox + 250, 380, INK, 3), t(ox - 4, 126, "+", 26, "end", weight=700), t(ox - 4, 386, "\u2212", 26, "end", weight=700)]
        b += [line(ox + 50, 120, ox + 50, 215, INK, 3)] + coil(ox + 50, 215, BLUE, 4) + [line(ox + 50, 295, ox + 50, 380, INK, 3), t(ox + 68, 262, "shunt field", 20, fill=BLUE, weight=600)]
        x = ox + 200
        if k:
            b += [line(x, 120, x, 145, INK, 3)] + coil(x, 145, AMBER, 3) + [line(x, 205, x, 380, INK, 3), t(x + 18, 182, "series", 20, fill=AMBER, weight=600)]
        else:
            b.append(line(x, 120, x, 380, INK, 3))
        b += [f'<circle cx="{x}" cy="290" r="34" fill="#fff" stroke="{INK}" stroke-width="3"/>', t(x, 298, "arm.", 21, "middle", weight=700)]
    svg("dc-motor-connections", 410, b, "In the shunt motor the field is across the line beside the armature. The compound motor adds a second winding in series with the armature.")
    chart("dc-drive-speed-volts", "Speed follows armature voltage", [("Measured", BLUE, [(14.14, 100), (51.45, 602), (100.6, 1201)])], "Armature volts", "rpm, no load", [0, 20, 40, 60, 80, 100, 120], [0, 400, 800, 1200], h=420, legend_on=False)
    bars("dc-meter-overload", "Power out of the drive, % of power in", [("5 lb-in", 96.9), ("10 lb-in", 96.7), ("15 lb-in", 101.4, AMBER), ("20 lb-in", 102.3, AMBER)], "%", digits=1, label_w=130)
    bars("dc-drive-distortion", "Harmonics in the line current", [("Field only", 45.2), ("604 rpm", 85.4, AMBER), ("1209 rpm", 58.7)], "%", digits=1, label_w=160)
    rate = [(i / 4, 36 * (i / 40) * (1 - i / 40)) for i in range(41)]
    chart("ramp-acceleration-rate", "How hard the motor is pushed", [("Linear", BLUE, [(0, 6), (10, 6)]), ("S-curve", PURPLE, rate)], "Seconds into a 10 s ramp", "Hz gained per second", [0, 2, 4, 6, 8, 10], [0, 3, 6, 9], h=440, dots=False)


def generators():
    """DC generator and small transformer articles."""
    GREY = "#66788a"
    ma = [178, 197, 217, 237, 257, 277, 297, 317, 337, 357, 377, 397, 417, 437, 457]
    up = [58.3, 63.2, 68.0, 72.7, 77.2, 81.1, 84.6, 87.4, 90.6, 93.4, 96.4, 98.1, 100, 102, 104]
    dn = [62.8, 67.8, 72.9, 76.4, 80.5, 84.2, 87.1, 90.3, 92.7, 95.2, 97.0, 99.1, 101, 102, 104]
    chart("dc-generator-hysteresis", "Coming back down, the voltage stays higher", [("Turning up", BLUE, list(zip(ma, up))), ("Turning down", AMBER, list(zip(ma, dn)))], "Field current (mA)", "Volts at 1200 rpm", [150, 200, 250, 300, 350, 400, 450, 500], [50, 60, 70, 80, 90, 100, 110])
    bars("dc-generator-field-gain", "Volts gained from the next 20 mA", [("From 178 mA", 4.9), ("From 297 mA", 2.8), ("From 437 mA", 2.0, AMBER)], " V", digits=1, label_w=170)
    b = [t(24, 40, "Flip one and it reverses. Flip both and it doesn\u2019t.", 25, weight=700)]
    for j, (row, cells) in enumerate((("Clockwise", (("\u2212106.8 V", AMBER), ("+101.6 V", BLUE))), ("Counter-clockwise", (("+125.7 V", BLUE), ("\u2212126.6 V", AMBER))))):
        y = 140 + j * 130
        b.append(t(206, y + 62, row, 21, "end"))
        for i, (v, c) in enumerate(cells):
            x = 226 + i * 240
            b += [f'<rect x="{x}" y="{y}" width="224" height="110" rx="10" fill="{c}"/>', t(x + 112, y + 67, v, 33, "middle", "#fff", 700)]
    b += [t(338, 118, "Field one way", 22, "middle", weight=600), t(578, 118, "Field reversed", 22, "middle", weight=600)]
    svg("dc-generator-polarity", 408, b, "Clockwise: minus 106.8 volts, or plus 101.6 with the field reversed. Counter-clockwise: plus 125.7 volts, or minus 126.6 with the field reversed.")
    chart("dc-generator-field-volts", "More field gives more volts, but less each time", [("Measured", BLUE, [(225, 93.4), (256, 100.8), (285, 107.1), (300, 112.1), (315, 114), (345, 120.6), (375, 127.1)]), ("If it were a straight line", GREY, [(225, 93.4), (375, 155.7)], True)], "Field current (mA) at 1800 rpm", "Volts", [200, 250, 300, 350, 400], [80, 100, 120, 140, 160])
    chart("dc-generator-speed-volts", "More speed gives more volts", [("Measured", BLUE, [(900, 67.09), (1020, 75.7), (1140, 83.6), (1200, 87.2), (1260, 90.7), (1380, 98.1), (1500, 105.0)]), ("If it were a straight line", GREY, [(900, 67.09), (1500, 111.8)], True)], "rpm with the field at 350 mA", "Volts", [800, 1000, 1200, 1400, 1600], [60, 80, 100, 120])
    chart("compound-generator-voltage", "How each connection holds its voltage", [("Short shunt", AMBER, [(2, 130.3), (107, 127.2), (207, 124.8), (305, 122.7), (429, 124.1), (527, 123.3), (619, 122.2), (710, 121.8)]), ("Long shunt", BLUE, [(2, 130.9), (108, 127.8), (208, 125.5), (305, 122.8), (413, 119.9), (502, 117.6), (585, 115.6), (669, 113.6)]), ("Opposing", PURPLE, [(2, 131), (104, 123), (190, 114), (265, 107), (323, 93.3), (339, 79.3), (346, 68.0), (319, 54.1)])], "Load current (mA)", "Volts at 1800 rpm", [0, 200, 400, 600, 800], [40, 60, 80, 100, 120, 140])
    bars("dc-generator-regulation", "Voltage lost under load, by connection", [("Self-excited", 33.2, GREY), ("Separately excited", 18.8, GREY), ("Compound, long shunt", 15.2), ("Compound, half field", 9.8), ("Compound, short shunt", 7.0)], "%", digits=1, label_w=260)
    # what a 2:1 transformer does
    b = [t(24, 40, "A 2 to 1 transformer, test 3", 27, weight=700), line(30, 110, 285, 110, INK, 3), line(30, 290, 285, 290, INK, 3)]
    b += [f'<path d="M285 110' + "a13 15 0 0 1 0 30" * 6 + f'" fill="none" stroke="{BLUE}" stroke-width="4"/>', line(317, 100, 317, 300, INK, 4), line(329, 100, 329, 300, INK, 4)]
    b += [f'<path d="M361 155' + "a13 15 0 0 0 0 30" * 3 + f'" fill="none" stroke="{AMBER}" stroke-width="4"/>', line(361, 155, 620, 155, INK, 3), line(361, 245, 620, 245, INK, 3), f'<rect x="604" y="165" width="32" height="70" fill="#fff" stroke="{INK}" stroke-width="3"/>', line(620, 155, 620, 165, INK, 3), line(620, 235, 620, 245, INK, 3)]
    b += [t(150, 190, "120 V", 30, "middle", BLUE, 700), t(150, 228, "0.20 A", 25, "middle", BLUE, 600), t(478, 192, "59 V", 30, "middle", AMBER, 700), t(478, 228, "0.34 A", 25, "middle", AMBER, 600), t(648, 208, "171 \u03a9", 22)]
    b += [t(150, 335, "looks like 589 \u03a9", 23, "middle", weight=600), t(478, 335, "half the volts, more amps", 23, "middle", weight=600)]
    svg("transformer-two-to-one", 360, b, "A winding of 240 volts feeds a winding of 120 volts. 120 volts and 0.20 amps go in. 59 volts and 0.34 amps reach a 171 ohm load, which looks like 589 ohms from the supply.")
    bars("transformer-test-efficiency", "Power out as a share of power in", [("1. 120 to 120 V", 83.7), ("2. 120 to 88 V", 75.1), ("3. 120 to 60 V", 83.4), ("4. 62 to 31 V", 81.7), ("5. 120 to 240 V", 88.6, AMBER)], "%", digits=1, label_w=210)
    k = 88 / 120
    t1 = [(10.1, 28), (20.1, 38), (30, 47), (40, 55), (50, 64), (59.9, 74), (69.9, 86), (79.9, 102), (90.2, 127), (99.9, 160), (110, 207), (120, 266)]
    t2 = [(13.6, 39), (27.2, 57), (40.6, 74), (54.1, 92), (67.7, 113), (81.7, 142), (94.9, 192), (109, 270), (122, 379), (136, 550), (149, 934)]
    chart("transformer-saturation-combined", "Two tests, one curve", [("120 V winding", BLUE, t1), ("88 V winding, converted", AMBER, [(a, round(c * k)) for a, c in t2])], "Volts on the 120 V winding", "Magnetizing current (mA)", [0, 40, 80, 120, 160], [0, 200, 400, 600, 800])
    pc = [0, 19.6, 39.1, 57.2, 78.3]
    chart("transformer-voltage-load", "The supply sagged too", [("Primary", GREY, list(zip(pc, (120.2, 119.9, 119.4, 118.8, 118.3)))), ("Secondary", BLUE, list(zip(pc, (120, 118.7, 117.2, 115.8, 113.9))))], "Load, % of full current", "Volts", [0, 20, 40, 60, 80], [112, 114, 116, 118, 120, 122])
    chart("transformer-efficiency-load", "Best near full load", [("Efficiency", BLUE, list(zip(pc, (0, 80.4, 87.6, 90.0, 90.7))))], "Load, % of full current", "Percent", [0, 20, 40, 60, 80], [0, 25, 50, 75, 100], h=420, legend_on=False)
    chart("transformer-load-types", "The resistor pulls the voltage down most", [("Resistor", AMBER, [(0, 122.6), (20, 121), (40, 119.2), (58.4, 117.9), (80, 116)]), ("Inductor", PURPLE, [(0, 122.6), (39.7, 121.7), (59.6, 121.4), (82.4, 121)]), ("Capacitor", BLUE, [(0, 122.4), (21, 122.5), (25.2, 122.4), (46.1, 122.5), (87.6, 122.9)])], "Load, % of full current", "Secondary volts", [0, 20, 40, 60, 80, 100], [114, 116, 118, 120, 122, 124])
    bars("transformer-load-losses", "Watts lost inside, near full current", [("Resistor", 22.0), ("Inductor", 26.1), ("Capacitor", 23.2)], " W", digits=1, label_w=150)


def triangle(name, title, vr, vx, kind, total, angle, alt, part_name=None):
    """Voltage triangle: resistor along, reactance up (L) or down (C)."""
    k = 78
    x0, y0 = 110, 360 if kind == "L" else 110
    x1, y1 = x0 + vr * k, y0 - vx * k * (1 if kind == "L" else -1)
    below = 1 if kind == "L" else -1
    b = [t(24, 40, title, 27, weight=700), line(x0, y0, x1, y0, AMBER, 6, 'stroke-linecap="round"'), line(x1, y0, x1, y1, PURPLE, 6, 'stroke-linecap="round"'), line(x0, y0, x1, y1, BLUE, 6, 'stroke-linecap="round"')]
    b += [t((x0 + x1) / 2, y0 + (34 if below == 1 else -16), f"Resistor {vr:.2f} V", 23, "middle", AMBER, 700), t(x1 + 16, (y0 + y1) / 2 + 8, part_name or ("Coil" if kind == "L" else "Capacitor"), 23, "start", PURPLE, 700), t(x1 + 16, (y0 + y1) / 2 + 38, f"{vx:.2f} V", 23, "start", PURPLE, 700)]
    b += [t((x0 + x1) / 2 - 14, (y0 + y1) / 2 + (-18 if kind == "L" else 36), f"Supply {total} V", 23, "end", BLUE, 700), t(x0 + 88, y0 - 16 * below + (0 if below == 1 else 16), angle, 22, "start", weight=600)]
    svg(name, round(max(y0, y1)) + 56, b, alt)


def waves(name, title, lag, alt):
    import math
    deg = range(0, 361, 5)
    chart(name, title, [("Supply voltage", BLUE, [(d, math.sin(math.radians(d))) for d in deg]), ("Current", AMBER, [(d, 0.7 * math.sin(math.radians(d - lag))) for d in deg])], "Degrees of one cycle", "", [0, 90, 180, 270, 360], [-1, 0, 1], h=400, dots=False)


def zigzag(x, y, c=INK, horizontal=False):
    d = f"M{x} {y}" + ("l6 -10l12 20l12 -20l12 20l12 -20l6 10" if horizontal else "l-10 6l20 12l-20 12l20 12l-20 12l10 6")
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="3.5" stroke-linejoin="round"/>'


def circuits():
    """AC circuit labs and the three-phase transformer labs."""
    import math
    f = [1, 2, 3, 4, 5, 6, 7, 8]
    chart("reactance-frequency", "One falls, the other climbs", [("0.047 \u00b5F capacitor", BLUE, list(zip(f, (3376, 1688, 1125, 844, 675.2, 562.4, 482.2, 422)))), ("25 mH coil", AMBER, list(zip(f[:5], (157.6, 315.1, 472.8, 631.6, 788.5))))], "Frequency (kHz)", "Ohms", [0, 2, 4, 6, 8], [0, 1000, 2000, 3000, 4000])
    bars("inductor-dc-ac", "The same 100 mH coil", [("On DC", 81.3), ("On AC at 3 kHz", 2063, AMBER)], " \u03a9", digits=0, label_w=190)
    triangle("rc-voltage-triangle", "The volts add at a right angle", 3.96, 2.95, "C", "5.0", "37\u00b0", "Resistor 3.96 volts across, capacitor 2.95 volts down, and the supply of 5.0 volts along the slope at 37 degrees")
    waves("rc-phase-lead", "The current gets there first", -37, "Current leads voltage by 37 degrees")
    triangle("rl-voltage-triangle", "The volts add at a right angle", 3.25, 3.79, "L", "5.0", "49\u00b0", "Resistor 3.25 volts across, coil 3.79 volts up, and the supply of 5.0 volts along the slope at 49 degrees")
    waves("rl-phase-lag", "The current arrives late", 49, "Current lags voltage by 49 degrees")
    bars("rlc-voltages", "7 volts from a 5 volt supply", [("Supply", 5.0, BLUE), ("Resistor", 4.61), ("Coil", 4.96), ("Capacitor", 7.0, AMBER)], " V", digits=2, label_w=150)
    triangle("rlc-voltage-triangle", "Coil and capacitor mostly cancel", 4.61, 2.04, "C", "5.0", "24\u00b0", "Resistor 4.61 volts across, the difference between capacitor and coil of 2.04 volts down, and the supply of 5.04 volts along the slope", "Left over")
    bars("inductor-networks", "Measured against the formula", [("Series, formula", 175), ("Series, measured", 179.5, AMBER), ("Parallel, formula", 14.3), ("Parallel, measured", 18.4, AMBER), ("Design, formula", 58.3), ("Design, measured", 73.5, AMBER)], " mH", digits=1, label_w=220)
    b = [t(24, 40, "Our 58 mH design", 27, weight=700), f'<circle cx="90" cy="210" r="30" fill="#fff" stroke="{INK}" stroke-width="3"/>', f'<path d="M74 210q8 -16 16 0t16 0" fill="none" stroke="{INK}" stroke-width="3"/>', line(90, 180, 90, 110, INK, 3), line(90, 110, 200, 110, INK, 3), f'<path d="M200 110' + "a11 11 0 0 1 22 0" * 4 + f'" fill="none" stroke="{BLUE}" stroke-width="4"/>', line(288, 110, 560, 110, INK, 3), line(90, 240, 90, 310, INK, 3), line(90, 310, 560, 310, INK, 3)]
    for x, lab in ((400, "50 mH"), (560, "100 mH")):
        b += [line(x, 110, x, 165, INK, 3)] + coil(x, 165, AMBER, 4) + [line(x, 245, x, 310, INK, 3), t(x + 22, 213, lab, 22, "start", AMBER, 600)]
    b += [t(244, 86, "25 mH", 22, "middle", BLUE, 600)] + dots((400, 110), (400, 310))
    svg("inductor-design-circuit", 346, b, "A 25 millihenry coil in series with a 50 and a 100 millihenry coil in parallel")
    # oscilloscope screen: 4 div per cycle, 3.3 div high
    gx, gy, c = 60, 70, 60
    b = [t(24, 40, "Count the squares", 27, weight=700), f'<rect x="{gx}" y="{gy}" width="{10 * c}" height="{6 * c}" fill="#10242f"/>']
    b += [line(gx + i * c, gy, gx + i * c, gy + 6 * c, "#35505e", 1.2) for i in range(11)] + [line(gx, gy + i * c, gx + 10 * c, gy + i * c, "#35505e", 1.2) for i in range(7)]
    pts = " ".join(f"{gx + i * 5:.0f},{gy + 3 * c - 1.65 * c * math.sin(2 * math.pi * (i * 5 / c - 1) / 4):.1f}" for i in range(121))
    b += [f'<polyline points="{pts}" fill="none" stroke="#7fd4ff" stroke-width="4"/>']
    yb = gy + 5.3 * c
    b += [line(gx + c, yb, gx + 5 * c, yb, "#ffb347", 3), line(gx + c, yb - 9, gx + c, yb + 9, "#ffb347", 3), line(gx + 5 * c, yb - 9, gx + 5 * c, yb + 9, "#ffb347", 3), t(gx + 3 * c, yb + 30, "4 squares = one cycle", 22, "middle", "#ffb347", 600)]
    xb = gx + 8.4 * c
    b += [line(xb, gy + 1.35 * c, xb, gy + 4.65 * c, "#ffb347", 3), line(xb - 9, gy + 1.35 * c, xb + 9, gy + 1.35 * c, "#ffb347", 3), line(xb - 9, gy + 4.65 * c, xb + 9, gy + 4.65 * c, "#ffb347", 3), t(xb + 14, gy + 2.55 * c, "3.3", 22, "start", "#ffb347", 600), t(xb + 14, gy + 2.55 * c + 26, "high", 22, "start", "#ffb347", 600)]
    svg("oscilloscope-squares", gy + 6 * c + 24, b, "An oscilloscope screen with a wave 3.3 squares high and 4 squares per cycle")
    bars("series-rlc-power-factor", "Power factor of the load", [("1. Resistor", 1.00), ("2. Add coil", 0.61, AMBER), ("3. Small capacitor", 0.92), ("4. Matched", 1.00), ("5. Too much", 0.99)], "", digits=2, label_w=230)
    bars("series-rlc-load-volts", "Volts left for the resistor", [("1. Resistor", 118.8), ("2. Add coil", 61.2, AMBER), ("3. Small capacitor", 99.0), ("4. Matched", 107.0), ("5. Too much", 106.0)], " V", digits=0, label_w=230)
    chart("parallel-capacitor-vars", "How much capacitor is enough?", [("At the load", BLUE, [(0, 68.8), (47, 21.3), (70, -2.1), (82, -13.9)]), ("At the supply", AMBER, [(0, 96.4), (47, 48.5), (70, 24.8), (82, 13.1)])], "Capacitor added (VAR)", "VAR left over", [0, 20, 40, 60, 80, 100], [-20, 0, 20, 40, 60, 80, 100])
    bars("parallel-capacitor-amps", "Current from the supply, same load", [("No capacitor", 1.12, AMBER), ("47 VAR", 0.874), ("70 VAR", 0.805), ("82 VAR", 0.791)], " A", digits=2, label_w=180)
    bars("lost-neutral-voltages", "After the neutral was lost", [("With a neutral", 87.4, "#66788a"), ("Phase A, 171 \u03a9", 77.1), ("Phase B, 200 \u03a9", 84.9), ("Phase C, 300 \u03a9", 102.0, AMBER)], " V", digits=1, label_w=210)
    b = [t(24, 40, "The neutral held the middle in place", 27, weight=700)]
    for i, (lab, r, c2) in enumerate((("A", "171 \u03a9", BLUE), ("B", "200 \u03a9", BLUE), ("C", "300 \u03a9", AMBER))):
        y = 110 + i * 80
        b += [t(36, y + 8, lab, 25, "middle", weight=700), line(60, y, 300, y, INK, 3), zigzag(300, y, c2, True), line(360, y, 520, y, INK, 3), t(330, y - 22, r, 22, "middle", c2, 600)]
    b += [line(520, 110, 520, 350, INK, 3), t(36, 358, "N", 25, "middle", weight=700), line(60, 350, 260, 350, INK, 3), line(330, 350, 520, 350, INK, 3), line(276, 334, 312, 366, "#c0392b", 5), line(312, 334, 276, 366, "#c0392b", 5), t(294, 398, "broken", 22, "middle", "#c0392b", 700), t(540, 222, "this point", 22, "start", weight=600), t(540, 250, "drifts", 22, "start", weight=600)]
    b += [f'<circle cx="520" cy="190" r="6" fill="{INK}"/>']
    svg("lost-neutral-circuit", 424, b, "Three phases feed unequal resistors that meet at one point. The neutral wire from that point is broken.")
    # delta and wye windings
    b = [t(24, 40, "Delta in, wye out", 27, weight=700)]
    A, B, C = (170, 110), (60, 300), (280, 300)
    b += [line(*A, *B, BLUE, 5), line(*B, *C, AMBER, 5), line(*C, *A, PURPLE, 5)] + dots(A, B, C) + [t(170, 94, "L1", 23, "middle", weight=700), t(44, 328, "L2", 23, "middle", weight=700), t(298, 328, "L3", 23, "middle", weight=700), t(170, 364, "208 V across each winding", 21, "middle")]
    n = (530, 232)
    for (x, y), c2, lab, lx, ly in (((530, 104), BLUE, "X1", 530, 92), ((420, 300), AMBER, "X2", 402, 328), ((640, 300), PURPLE, "X3", 658, 328)):
        b += [line(*n, x, y, c2, 5), t(lx, ly, lab, 23, "middle", weight=700)] + dots((x, y))
    b += dots(n) + [t(548, 224, "N", 24, "start", weight=700), t(530, 364, "120 V to N, 208 V line to line", 21, "middle")]
    svg("delta-wye-windings", 390, b, "Primary windings in a triangle between the lines. Secondary windings from each line to a shared neutral point.")
    bars("delta-wye-power", "Power in and out, balanced load", [("In (volt-amps)", 294, AMBER), ("Out (watts)", 245)], "", digits=0, label_w=200)
    bars("open-delta-capacity", "What is left with one transformer gone", [("Three, closed delta", 900), ("Two, added up", 600, "#66788a"), ("Two, in open delta", 520, AMBER)], " VA", digits=0, label_w=240)
    bars("broken-delta-voltage", "Volts at the open corner", [("All phases equal", 0), ("Phase R at 86.7 V", 38.1), ("Phase R at 10.9 V", 113.6, AMBER)], " V", digits=1, label_w=230)
    bars("unbalanced-bank-volts", "Secondary voltage at full load", [("No load", 119.6, "#66788a"), ("A: 60 VA unit", 81.1, AMBER), ("B: 250 VA unit", 111.2), ("C: 250 VA unit", 111.4)], " V", digits=1, label_w=200)
    bars("unbalanced-bank-loading", "How hard each one is working", [("A: 60 VA unit", 284, AMBER), ("B: 250 VA unit", 94), ("C: 250 VA unit", 94)], "%", digits=0, label_w=200)


def box(x, y, w, h, label, sub="", c=BLUE):
    b = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="#fff" stroke="{c}" stroke-width="4"/>', t(x + w / 2, y + h / 2 + (-2 if sub else 8), label, 22, "middle", weight=700)]
    return b + ([t(x + w / 2, y + h / 2 + 26, sub, 20, "middle")] if sub else [])


def power_quality():
    """Power quality, testing and synchronizing."""
    import math
    rad = math.radians
    bars("insulation-readings", "Measured against the minimum", [("Minimum for 7.2 kV", 8.2, "#66788a"), ("Low side to ground", 350), ("High side to low", 2700), ("High side to ground", 2890)], " M\u03a9", digits=0, label_w=225)
    b = [t(24, 40, "Measuring insulation with a voltmeter", 27, weight=700)] + box(40, 90, 150, 90, "100 V DC", "supply", "#66788a") + box(270, 90, 170, 90, "Voltmeter", "about 11 M\u03a9") + box(520, 90, 170, 90, "Insulation", "about 2200 M\u03a9", AMBER)
    b += [line(190, 120, 270, 120, INK, 3), line(440, 120, 520, 120, INK, 3), line(605, 180, 605, 230, INK, 3), line(605, 230, 115, 230, INK, 3), line(115, 230, 115, 180, INK, 3), t(355, 76, "reads 0.5 V", 22, "middle", BLUE, 700), t(605, 76, "has 99.5 V", 22, "middle", AMBER, 700)]
    svg("voltmeter-insulation-method", 256, b, "A 100 volt supply, a voltmeter and the insulation in series. The meter reads 0.5 volts and the insulation has 99.5.")
    chart("relay-trip-curves", "Same current, different trip time", [("Electronic (MCGG)", BLUE, [(4.5, 3.7), (5.5, 2.4), (6.5, 1.6), (7.5, 1.35), (8.5, 1.1), (9, 1.0)]), ("Electromechanical (CDG)", AMBER, [(6, 10.4), (6.5, 8), (7, 5.7), (7.5, 3.7), (8, 2.2), (8.5, 1.1), (9, 0.6), (9.5, 0.3), (10.5, 0.2), (12, 0.2)])], "Test current (A)", "Seconds to trip", [4, 6, 8, 10, 12], [0, 2, 4, 6, 8, 10, 12])
    chart("sync-lamp-voltage", "Volts across a lamp", [("", BLUE, [(d, 240 * math.sin(rad(d / 2))) for d in range(0, 181, 10)])], "Degrees apart", "Volts", [0, 30, 60, 90, 120, 150, 180], [0, 60, 120, 180, 240], dots=False, legend_on=False)
    b = [t(24, 40, "What the three lamps tell you", 27, weight=700)]
    for r, (lab, rows) in enumerate((("Right rotation: all together", ((1, 1, 1), (.5, .5, .5), (0, 0, 0))), ("Wrong rotation: one after another", ((1, .3, .3), (.3, 1, .3), (.3, .3, 1))))):
        y = 92 + r * 150
        b += [t(24, y, lab, 23, weight=600)]
        for k, lv in enumerate(rows):
            for i, v in enumerate(lv):
                cx = 62 + k * 230 + i * 58
                b += [f'<circle cx="{cx}" cy="{y + 52}" r="23" fill="{"#ffc233" if v else "#2b3942"}" fill-opacity="{v if v else 1}" stroke="{INK}" stroke-width="3"/>']
            if k < 2: b += [t(62 + k * 230 + 172, y + 61, "\u2192", 30, "middle", "#66788a", 700)]
    svg("sync-lamp-patterns", 332, b, "With the right rotation all three lamps brighten and dim together. With the wrong rotation they light one after another.")
    b = [t(24, 40, "Almost all of it is reactance", 27, weight=700), line(150, 350, 205, 350, AMBER, 7), line(205, 350, 205, 80, PURPLE, 7), line(150, 350, 205, 80, BLUE, 7), t(178, 386, "Resistance 19 \u03a9", 23, "middle", AMBER, 700), t(226, 220, "Reactance 118 \u03a9", 23, "start", PURPLE, 700), t(150, 190, "Total", 23, "end", BLUE, 700), t(150, 218, "120 \u03a9", 23, "end", BLUE, 700)]
    svg("alternator-impedance-triangle", 410, b, "Tall thin triangle: resistance 19 ohms across, reactance 118 ohms up, total 120 ohms on the slope")
    bars("unbalanced-neutral-current", "0.4 A on every phase", [("Each phase", 0.40), ("Neutral, as connected", 0.29), ("Neutral, two swapped", 1.09, AMBER)], " A", digits=2, label_w=270)
    bars("two-wattmeter-readings", "Two meters, one total", [("Resistor: meter 1", 54.9), ("Resistor: meter 2", 54.5), ("Resistor + coil: 1", 13.0, AMBER), ("Resistor + coil: 2", 40.8, AMBER)], " W", digits=1, label_w=220)
    b = [t(24, 40, "The whole system on one base", 27, weight=700)] + box(24, 100, 130, 84, "Source", "1.00", "#66788a") + box(208, 100, 130, 84, "Line", "j0.139", AMBER) + box(384, 100, 156, 84, "Transformer", "j0.04", PURPLE) + box(586, 100, 110, 84, "Load", "0.69")
    b += [line(154, 142, 208, 142, INK, 4), line(338, 142, 384, 142, INK, 4), line(540, 142, 586, 142, INK, 4), t(360, 226, "208 V side and 120 V side, and no turns ratio anywhere", 21, "middle")]
    svg("per-unit-one-line", 250, b, "Source 1.00, line j0.139, transformer j0.04 and load 0.69, all in per unit, connected in a row")
    bars("per-unit-voltages", "Where the voltage went", [("Source", 1.00, "#66788a"), ("After the line", 0.889), ("At the load", 0.842, AMBER), ("Lowest allowed", 0.95, "#66788a")], " pu", digits=2, label_w=190)
    b = [t(24, 40, "The neutral is a wire, so it drops volts too", 27, weight=700)] + box(24, 90, 120, 190, "", "", "#66788a") + box(560, 90, 136, 190, "", "", "#66788a") + [t(84, 128, "Panel", 22, "middle", weight=700), t(628, 128, "Outlet", 22, "middle", weight=700)]
    for y, lab, c in ((120, "Hot", INK), (185, "Neutral: carries the load", BLUE), (250, "Ground: carries nothing", "#2f8f4e")):
        b += [line(144, y, 560, y, c, 5), t(352, y - 12, lab, 22, "middle", c, 600)]
    b += [line(84, 185, 144, 185, BLUE, 5), line(84, 250, 144, 250, "#2f8f4e", 5), line(84, 183, 84, 300, INK, 4), t(84, 328, "bonded here", 21, "middle", weight=600), line(560, 185, 602, 185, BLUE, 5), line(560, 250, 642, 250, "#2f8f4e", 5), line(600, 185, 600, 330, "#c0392b", 3), line(640, 250, 640, 330, "#c0392b", 3), f'<circle cx="620" cy="346" r="22" fill="#fff" stroke="#c0392b" stroke-width="4"/>', t(620, 354, "V", 23, "middle", "#c0392b", 700), t(584, 354, "1 to 2 V is normal", 21, "end", "#c0392b", 600)]
    svg("neutral-to-ground-circuit", 386, b, "Hot, neutral and ground wires run from panel to outlet. Neutral and ground are bonded at the panel. A meter between them at the outlet reads the drop in the neutral.")
    bars("neutral-ground-by-load", "Neutral to ground at the outlet", [("Nothing on", 0.0), ("3 A", 0.3), ("8 A", 0.8), ("12 A", 1.2), ("12 A, 3 times as far", 3.7, AMBER)], " V", digits=1, label_w=220)
    N = range(0, 361, 3)
    pulse = lambda d: (math.sin(math.pi * ((d % 180) - 67.5) / 45) if 67.5 <= d % 180 <= 112.5 else 0) * (1 if d < 180 else -1)
    chart("pulsed-current", "Current into an electronic load", [("Voltage", BLUE, [(d, math.sin(rad(d))) for d in N]), ("Current", AMBER, [(d, 0.9 * pulse(d)) for d in N])], "Degrees of one cycle", "", [0, 90, 180, 270, 360], [-1, 0, 1], h=400, dots=False)
    bars("average-meter-error", "What each meter reads at 10 A", [("Smooth, either meter", 10), ("Pulsed, true RMS", 10), ("Pulsed, average type", 5, AMBER)], " A", digits=0, label_w=260)
    b = [t(24, 40, "Hot and neutral together", 27, weight=700), line(30, 130, 690, 130, INK, 6), line(30, 190, 690, 190, BLUE, 6), t(36, 114, "Hot: 5.000 A out", 22, "start", weight=600), t(36, 226, "Neutral: 4.970 A back", 22, "start", BLUE, 600), f'<ellipse cx="430" cy="160" rx="48" ry="86" fill="none" stroke="{AMBER}" stroke-width="16"/>'] + [f'<rect x="384" y="250" width="92" height="74" rx="10" fill="{AMBER}"/>', f'<rect x="394" y="262" width="72" height="36" rx="4" fill="#fff"/>', t(430, 288, "30 mA", 21, "middle", weight=700), t(496, 282, "the part that", 21, "start"), t(496, 308, "went somewhere else", 21, "start")]
    svg("leakage-clamp", 346, b, "A clamp meter around both the hot and neutral wires. 5.000 amps goes out, 4.970 comes back, and the meter reads the 30 milliamp difference.")
    waves("power-factor-angle", "Current 29.5\u00b0 behind", 29.5, "")
    bars("true-and-displacement-pf", "Two power factors", [("From the angle", 0.87), ("On the meter", 0.85, AMBER)], "", digits=2, label_w=190)
    M = [i * 0.1 for i in range(0, 334)]
    def cap(ms):
        v = 170 * math.sin(rad(ms * 21.6)); d = ms - 4.2
        return v if d < 0 else v - 170 * math.exp(-d / 2.2) * math.cos(2 * math.pi * d / 1.6)
    chart("capacitor-switching-transient", "A capacitor bank switches on", [("", BLUE, [(m, cap(m)) for m in M])], "Milliseconds", "Volts", [0, 5, 10, 15, 20, 25, 30, 35], [-200, -100, 0, 100, 200, 300, 400], dots=False, legend_on=False)
    b = [t(24, 40, "Delta-wye turns the voltages 30\u00b0", 27, weight=700)]
    cx, cy = 300, 240
    for base, col, r in ((0, BLUE, 150), (30, AMBER, 150)):
        for k in (0, -120, 120):
            a = rad(base + k); x, y = cx + r * math.cos(a), cy - r * math.sin(a)
            b += [line(cx, cy, x, y, col, 6, 'stroke-linecap="round"'), f'<circle cx="{x:.1f}" cy="{y:.1f}" r="8" fill="{col}"/>']
    b += [t(520, 190, "Primary", 23, "start", BLUE, 700), t(520, 250, "Secondary", 23, "start", AMBER, 700), t(520, 280, "30\u00b0 ahead", 22, "start"), t(cx + 84, cy - 14, "30\u00b0", 21, "start", weight=600)]
    svg("delta-wye-phase-shift", 410, b, "Three primary voltage arrows 120 degrees apart, and three secondary arrows each 30 degrees ahead of them")
    bars("paralleling-switch-volts", "Across the open switch, 208 V system", [("Same shift", 0), ("30\u00b0 apart", 108, AMBER), ("60\u00b0 apart", 208, AMBER)], " V", digits=0, label_w=160)
    bars("line-receiving-voltage", "120 V sent. This is what arrived", [("No load", 122.5), ("Resistor", 77.5), ("Coil", 59.3), ("Resistor + coil", 75.2), ("Resistor + capacitor", 149.6, AMBER), ("Capacitor", 176.2, AMBER)], " V", digits=0, label_w=245)


def protection():
    """ETAP studies, protection and instruments."""
    import math
    G = "#66788a"
    bars("tie-breaker-duty", "Fault current the breaker must stop", [("Breaker rating", 33.5, G), ("Tie open", 32.4), ("Tie closed", 43.2, AMBER)], " kA", digits=1, label_w=190)
    bars("fault-by-type", "Fault current at the same bus", [("Three phase", 34.7), ("Two phases", 29.2), ("Two and ground", 29.2), ("One and ground", 0.0, AMBER)], " kA", digits=1, label_w=200)
    bars("model-against-hand", "Same system, two answers", [("By hand", 30.1), ("ETAP", 34.7, AMBER), ("By hand, no line", 32.9, G)], " kA", digits=1, label_w=200)
    bars("line-out-fault-current", "Three-phase fault at bus 2", [("Both lines in", 2.89), ("One line out", 1.35, AMBER)], " kA", digits=2, label_w=170)
    b = [t(24, 40, "Two lines feed bus 2", 27, weight=700), line(80, 110, 290, 110, INK, 7), line(430, 110, 640, 110, INK, 7), line(230, 310, 490, 310, "#c0392b", 7), t(185, 92, "Bus 5", 22, "middle", weight=600), t(535, 92, "Bus 4", 22, "middle", weight=600), t(360, 346, "Bus 2: the fault", 23, "middle", "#c0392b", 700)]
    b += [line(260, 110, 260, 178, G, 4), line(260, 222, 260, 310, G, 4), line(460, 110, 460, 310, BLUE, 5), f'<rect x="246" y="178" width="28" height="44" fill="#fff" stroke="#c0392b" stroke-width="4"/>', t(230, 196, "breaker", 21, "end", "#c0392b", 600), t(230, 222, "open", 21, "end", "#c0392b", 600), t(478, 210, "the long way", 21, "start", BLUE, 600), t(478, 236, "is all that is left", 21, "start", BLUE, 600), line(290, 110, 430, 110, BLUE, 4)]
    svg("five-bus-line-out", 370, b, "Bus 2 is fed from bus 5 and bus 4. The breaker on the line from bus 5 is open, so the longer line from bus 4 is the only path left.")
    bars("transformer-out-voltage", "Voltage at the load", [("Both transformers", 93.2), ("One transformer", 89.4, AMBER)], "%", digits=1, label_w=210)
    bars("ground-fault-higher", "Fault current at the load bus", [("One phase to ground", 11.8, AMBER), ("Three phase", 8.7), ("Two phases", 7.5)], " kA", digits=1, label_w=250)
    bars("load-flow-steps", "Voltage at each step", [("Generator", 100.0, G), ("After transformer 1", 94.5), ("After the line", 92.1), ("At the load", 90.0, AMBER)], "%", digits=1, label_w=230)
    chart("fault-current-by-distance", "Fault current falls with distance", [("Three phase", BLUE, [(0, 2.20), (1, 1.37), (2, 0.88)]), ("Phase to phase", AMBER, [(0, 1.90), (1, 1.18), (2, 0.76)]), ("To ground", PURPLE, [(0, 1.71), (1, 1.01), (2, 0.65)])], "Line sections away from the source", "Amps", [0, 1, 2], [0, 0.5, 1, 1.5, 2, 2.5])
    bars("pickup-against-fault", "What the phase relay sees", [("Normal load", 0.84, G), ("Trip setting", 1.67, "#c0392b"), ("Ground fault, far end", 1.63, AMBER), ("Phase fault, far end", 1.90)], " A", digits=2, label_w=240)
    # impedance circles
    k, ox, oy = 1.05, 200, 400
    b = [t(24, 40, "What a distance relay sees", 27, weight=700), line(ox, 64, ox, 440, G, 2), line(40, oy, 690, oy, G, 2), t(ox - 10, 82, "Coil ohms", 20, "end", G), t(690, oy + 28, "Resistor ohms", 20, "end", G)]
    for d, c, lab, ly in ((207, AMBER, "Zone 2: trips after a delay", 130), (153, BLUE, "Zone 1: trips at once", 290)):
        a = math.radians(82); cx, cy = ox + k * d / 2 * math.cos(a), oy - k * d / 2 * math.sin(a)
        b += [f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{k * d / 2:.1f}" fill="{c}" fill-opacity=".1" stroke="{c}" stroke-width="4"/>']
    for z, ang, lab in ((60.6, 81.4, "1. Middle"), (181.8, 82.3, "2. Far end")):
        a = math.radians(ang); b += [f'<circle cx="{ox + k * z * math.cos(a):.1f}" cy="{oy - k * z * math.sin(a):.1f}" r="8" fill="#c0392b"/>']
    b += [t(ox + 24, oy - 54, "1", 23, "start", "#c0392b", 700), t(ox + 40, oy - 178, "2", 23, "start", "#c0392b", 700), t(350, 250, "Zone 2: after a delay", 22, "start", AMBER, 700), t(350, 340, "Zone 1: at once", 22, "start", BLUE, 700), line(345, 244, 316, 268, AMBER, 2.5), line(345, 334, 284, 334, BLUE, 2.5)]
    a = math.radians(45.7); b += [f'<circle cx="{ox + k * 400 * math.cos(a):.1f}" cy="{oy - k * 400 * math.sin(a):.1f}" r="9" fill="#2f8f4e"/>', t(ox + k * 400 * math.cos(a) - 18, oy - k * 400 * math.sin(a) - 4, "Normal load", 21, "end", "#2f8f4e", 700)]
    svg("distance-relay-zones", 452, b, "Two circles from the origin. Fault 1 is inside the small circle, zone 1. Fault 2 is only inside the larger circle, zone 2. Normal load is far outside both.")
    f4 = lambda m, d: d * (0.02434 + 5.64 / (m * m - 1))
    ms = (1.8, 2, 2.25, 2.5, 3, 3.5, 4, 5, 6)
    chart("recloser-curve", "Same curve, two settings", [("Recloser, dial 0.5", BLUE, [(m, f4(m, .5)) for m in ms]), ("Feeder breaker, dial 1.0", AMBER, [(m, f4(m, 1)) for m in ms])], "Times pickup", "Seconds", [1, 2, 3, 4, 5, 6], [0, 0.5, 1, 1.5, 2, 2.5, 3], dots=False)
    b = [t(24, 40, "One fast try, then a slow one", 27, weight=700), line(40, 210, 690, 210, INK, 3)]
    for x, w, c, l1, l2 in ((60, 60, "#c0392b", "Fast trip", "0.05 s"), (420, 170, "#c0392b", "Slow trip", "0.26 s")):
        b += [f'<rect x="{x}" y="130" width="{w}" height="80" fill="{c}" fill-opacity=".85"/>', t(x + w / 2, 92, l1, 23, "middle", weight=700), t(x + w / 2, 118, l2, 21, "middle")]
    b += [t(270, 160, "Open, about 1 second", 22, "middle", weight=600), t(270, 188, "time for a branch to fall clear", 20, "middle"), t(644, 176, "open", 22, "middle", weight=600), t(40, 244, "Not to scale", 19, "start", G)]
    svg("recloser-sequence", 262, b, "A fast trip of 0.05 seconds, about a second open, then a slow trip of 0.26 seconds.")
    b = [t(24, 40, "Level is pressure at the bottom", 27, weight=700), f'<rect x="90" y="80" width="170" height="280" fill="#fff" stroke="{INK}" stroke-width="4"/>', f'<rect x="92" y="130" width="166" height="228" fill="{BLUE}" fill-opacity=".25"/>', line(92, 130, 258, 130, BLUE, 4), line(92, 320, 258, 320, AMBER, 3, 'stroke-dasharray="8 6"')]
    b += [t(276, 138, "22 in: 5 V", 22, "start", BLUE, 700), t(276, 314, "4 in: 0 V", 22, "start", AMBER, 700), line(260, 344, 430, 344, INK, 4), f'<circle cx="466" cy="344" r="36" fill="#fff" stroke="{INK}" stroke-width="4"/>', t(466, 352, "LT", 24, "middle", weight=700), line(502, 344, 590, 344, INK, 3, 'stroke-dasharray="8 6"'), t(604, 351, "0 to 5 V", 22, "start", weight=600), t(466, 290, "pressure sensor", 21, "middle")]
    svg("level-from-pressure", 396, b, "A tank of water with a pressure sensor at the bottom. 4 inches gives 0 volts and 22 inches gives 5 volts.")
    chart("level-transmitter-error", "How far off, in inches of water", [("", AMBER, [(4, .27), (6, .40), (8, .36), (10, .34), (12, .35), (14, .33), (16, .28), (18, .32), (20, .24), (22, .58)])], "Real level (inches)", "Inches too high", [4, 8, 12, 16, 20, 24], [0, 0.2, 0.4, 0.6, 0.8], legend_on=False)
    T = (3, 5.1, 10.1, 15.1, 20, 25.2, 30.1, 35.1, 40.3, 45.1, 50.1, 55, 60.1, 65.1, 70, 75, 80, 85.1, 90, 95.2, 99.3)
    TC = (.368, .888, .959, 1.549, 2.161, 2.607, 3.099, 3.58, 4.05, 4.56, 5.03, 5.54, 6.1, 6.6, 7.09, 7.62, 8.14, 8.7, 9.16, 9.7, 10.15)
    RT = (.24, .223, .413, 1.213, 1.798, 2.333, 2.908, 3.393, 3.857, 4.38, 4.86, 5.35, 5.84, 6.33, 6.82, 7.32, 7.83, 8.35, 8.85, 9.37, 9.88)
    chart("temperature-sensor-error", "How far off, in degrees", [("Thermocouple", AMBER, [(a, v * 10 - a) for a, v in zip(T, TC)]), ("RTD", BLUE, [(a, v * 10 - a) for a, v in zip(T, RT)])], "Thermometer (\u00b0C)", "\u00b0C off", [0, 20, 40, 60, 80, 100], [-8, -6, -4, -2, 0, 2, 4, 6])


def arrow(x1, y1, x2, y2, c=INK):
    import math
    a = math.atan2(y2 - y1, x2 - x1)
    pts = [(x2, y2)] + [(x2 - 15 * math.cos(a + d), y2 - 15 * math.sin(a + d)) for d in (.45, -.45)]
    return line(x1, y1, x2, y2, c, 4) + '<polygon points="' + " ".join(f"{x:.1f},{y:.1f}" for x, y in pts) + f'" fill="{c}"/>'


def projects():
    """House survey, processor, elevator, plating, radar, network and map posts."""
    G = "#66788a"
    bars("house-breaker-total", "Breakers against the main", [("Breakers on leg A", 595), ("Breakers on leg B", 560), ("Main breaker", 200, AMBER), ("25 kVA transformer", 104, G)], " A", digits=0, label_w=230)
    b = [t(24, 40, "A processor you can follow with a finger", 27, weight=700)] + box(20, 90, 172, 84, "4 inputs", "registers 1 to 4", G) + box(250, 90, 190, 84, "2 selectors", "pick any register") + box(504, 90, 196, 84, "2 CPU registers", "hold A and B") + box(516, 250, 180, 84, "ALU", "does the math", AMBER) + box(250, 250, 190, 84, "Router", "picks the output", PURPLE) + box(20, 250, 172, 84, "4 outputs", "registers 5 to 8", G)
    b += [arrow(192, 132, 248, 132), arrow(440, 132, 502, 132), arrow(606, 174, 606, 248), arrow(516, 292, 442, 292), arrow(250, 292, 194, 292), arrow(150, 250, 300, 178, G), t(290, 226, "results can go around again", 20, "start", G)]
    svg("four-bit-processor", 364, b, "Inputs go to two selectors, then two CPU registers, then the ALU, then a router and the output registers. Results can loop back to the selectors.")
    bars("elevator-order", "Floors travelled for the same calls", [("In order of request", 4, AMBER), ("In one sweep", 3)], "", digits=0, label_w=220)
    bars("plating-temperature", "Bath temperature in each plating test", [("Test 5: failed", 11, AMBER), ("Test 6: failed", 24, AMBER), ("Test 7: failed", 27, AMBER), ("Test 8: failed", 61, AMBER), ("Test 9: good", 64), ("Test 10: good", 69)], " \u00b0C", digits=0, label_w=200)
    b = [t(24, 40, "Time the echo, and you have the distance", 27, weight=700)] + box(30, 120, 130, 90, "Radar", "", "#66788a") + box(570, 120, 120, 90, "Target", "", AMBER)
    b += [arrow(164, 142, 564, 142, BLUE), arrow(566, 190, 168, 190, AMBER), t(365, 128, "out: 34 \u00b5s", 23, "middle", BLUE, 700), t(365, 222, "echo back: 34 \u00b5s", 23, "middle", AMBER, 700), t(365, 266, "68.5 \u00b5s in total, so 10.3 km away", 23, "middle", weight=600)]
    svg("radar-echo", 292, b, "A pulse takes 34 microseconds to reach a target and its echo takes 34 to return. That is 10.3 kilometres.")
    bars("radar-power-range", "To double the range", [("Power needed now", 1), ("Power for twice as far", 16, AMBER)], " times", digits=0, label_w=265)
    b = [t(24, 40, "Two paths to every station", 27, weight=700)] + box(270, 70, 180, 74, "Control room", "", G) + box(90, 200, 180, 74, "North hub") + box(450, 200, 180, 74, "South hub")
    b += [line(320, 144, 180, 200, BLUE, 5), line(400, 144, 540, 200, BLUE, 5), line(340, 144, 220, 200, AMBER, 4, 'stroke-dasharray="9 7"'), line(380, 144, 500, 200, AMBER, 4, 'stroke-dasharray="9 7"')]
    for x, hub in ((70, 180), (210, 180), (400, 540), (540, 540), (680, 540)):
        b += [line(hub, 274, x if x < 680 else 660, 330, INK, 3), f'<rect x="{(x if x < 680 else 660) - 48}" y="330" width="96" height="56" rx="8" fill="#fff" stroke="{INK}" stroke-width="3"/>', t(x if x < 680 else 660, 365, "Station", 20, "middle", weight=600)]
    b += [line(40, 420, 90, 420, BLUE, 5), t(100, 427, "Radio", 21, "start"), line(220, 420, 270, 420, AMBER, 4, 'stroke-dasharray="9 7"'), t(280, 427, "Cellular backup. A firewall at every box.", 21, "start")]
    svg("substation-network", 448, b, "A control room reaches a north hub and a south hub by radio, with a cellular backup. The hubs connect to two and three stations.")
    b = [t(24, 40, "What a PLC does, over and over", 27, weight=700)] + box(30, 96, 180, 90, "1. Read", "every input") + box(270, 96, 180, 90, "2. Think", "run the program", AMBER) + box(510, 96, 180, 90, "3. Write", "every output", PURPLE)
    b += [arrow(210, 141, 268, 141), arrow(450, 141, 508, 141), line(600, 186, 600, 236, INK, 4), line(600, 236, 120, 236, INK, 4), arrow(120, 236, 120, 190), t(360, 268, "then start again, many times a second", 21, "middle")]
    svg("plc-scan", 292, b, "Three steps in a loop: read every input, run the program, write every output, and start again")
    b = [t(24, 40, "One map, many layers", 27, weight=700)]
    for i, (lab, c) in enumerate((("Outages and customers", "#c0392b"), ("Poles, wires and transformers", AMBER), ("Houses and lots", PURPLE), ("Roads", BLUE), ("The ground", "#2f8f4e"))):
        y = 76 + i * 62
        b += [f'<polygon points="90,{y + 44} 150,{y} 350,{y} 290,{y + 44}" fill="{c}" fill-opacity=".28" stroke="{c}" stroke-width="3"/>', t(376, y + 30, lab, 23, "start", weight=600)]
    svg("gis-layers", 402, b, "Five stacked layers: outages and customers, poles and wires, houses and lots, roads, and the ground")


def main():
    projects()
    protection()
    power_quality()
    circuits()
    generators()
    dcmotors()
    drives()
    control()
    insulation(); probes(); sine(); ct(); phasors(); signals()
    chart("insulation-current-time", "Test current over ten minutes", [("Wet", AMBER, list(zip(range(1, 11), (100, 95, 90, 85, 80, 75, 70, 65, 60, 55)))), ("After drying", PURPLE, list(zip(range(1, 11), (160, 155, 150, 145, 140, 130, 125, 110, 80, 55))))],
          "Reading number, one a minute", "Microamperes at 33 V", list(range(1, 11)), [0, 50, 100, 150, 200])
    bars("transformer-losses-2019", "Predicted and measured loss agree", [("Core loss", 13.2), ("Copper loss", 3.5), ("Predicted total", 16.7), ("Measured total", 17.0, AMBER)], " W", digits=1)
    flow = [(2, .1174), (3, .3008), (4, .5752), (5, .9133), (6, 1.3258), (7, 1.8974), (8, 2.5901), (9, 3.5177), (10, 4.4012), (11, 5.1274)]
    chart("orifice-raw-signal", "Raw signal: a curve", [("Transmitter voltage", BLUE, flow)], "Flow (L/min)", "Volts", [0, 2, 4, 6, 8, 10, 12], [0, 2, 4, 6], h=420, legend_on=False)
    chart("orifice-square-root", "Square root of the signal: a straight line", [("Measured", BLUE, [(q, v ** .5) for q, v in flow]), ("Best straight line", AMBER, [(1, .101), (11.6, 2.412)], True)], "Flow (L/min)", "Square root of volts", [0, 2, 4, 6, 8, 10, 12], [0, 1, 2, 3], h=440)
    s = (1, 2, 4, 8, 16)
    chart("soil-resistivity", "Resistivity rises with depth", [("North-south", BLUE, list(zip(s, (38.6, 46.1, 56.3, 56.3, 64.3)))), ("East-west", AMBER, list(zip(s, (46.8, 40.7, 40.2, 57.8, 73.4))))], "Probe spacing (m)", "Ohm-metres", [0, 4, 8, 12, 16], [0, 20, 40, 60, 80])
    bars("autotransformer-losses", "Power lost at about the same load", [("Autotransformer", 15.7), ("Two winding", 30.4, AMBER)], " W", digits=1)
    bars("unbalanced-phase-power", "Real power on each phase", [("Red, 0.72 A", 85.5), ("White, 0.88 A", 79.4), ("Blue, 0.83 A", 56.7)], " W", digits=1)
    n = ("2", "3", "4", "5", "6", "7", "8", "9")
    low, hi = (96.1, 95.8, 95.5, 95.8, 95.8, 95.2, 95.1, 96.3), (98.9, 98.7, 99.0, 98.6, 98.7, 98.8, 98.7, 100.1)
    h, x0, x1 = 560, 120, W - 40
    X = lambda v: x0 + (x1 - x0) * (v - 94) / 8
    b = [t(24, 40, "Bus voltage at full load", 27, weight=700)] + legend([("Before the tap change", AMBER), ("After", BLUE)])
    b.append(f'<rect x="{X(98):.1f}" y="92" width="{X(102) - X(98):.1f}" height="396" fill="#e8f1f7"/>')
    for v in (94, 96, 98, 100, 102):
        b += [line(X(v), 92, X(v), 488, GRID, 1), t(X(v), 516, f"{v}%", 21, "middle", SOFT)]
    b.append(t((X(98) + X(102)) / 2, 546, "target range", 21, "middle", SOFT))
    for i, k in enumerate(n):
        y = 120 + i * 48
        b += [t(x0 - 24, y + 8, f"Bus {k}", 22, "end"), line(X(low[i]), y, X(hi[i]), y, "#b9c6d2", 3)]
        b += [f'<circle cx="{X(v):.1f}" cy="{y}" r="9" fill="{c}" stroke="#fff" stroke-width="2"/>' for v, c in ((low[i], AMBER), (hi[i], BLUE))]
    svg("bus-voltage-tap-change", h, b, "Every bus moves from about 95 or 96 percent into the 98 to 102 percent range")
    bars("capacitor-payback", "Ten years of savings against the cost", [("Cost to install ($)", 17200, AMBER), ("Saving in 10 years ($)", 237)], "", label_w=270)
    chart("vfd-speed", "Motor speed follows frequency", [("Measured speed", BLUE, list(zip((10, 20, 30, 40, 50, 60), (287, 584, 882, 1180, 1479, 1778)))), ("Synchronous speed", AMBER, [(0, 0), (60, 1800)], True)], "Drive frequency (Hz)", "rpm", [0, 10, 20, 30, 40, 50, 60], [0, 600, 1200, 1800])
    chart("generator-voltage-load", "Voltage drops faster when self-excited", [("Separately excited", BLUE, list(zip((.003, .104, .203, .297, .404, .490, .572, .648), (130, 127, 123, 120, 117, 114, 112, 109.4)))), ("Self-excited", AMBER, list(zip((.001, .102, .198, .286, .381, .455, .521, .580), (130, 125, 120, 116, 111, 106, 102, 97.6))))],
          "Load current (A)", "Volts", [0, .2, .4, .6, .8], [80, 100, 120, 140])
    bars("dc-braking-time", "Time to stop", [("Coasting", 7.33), ("600 Ω", 6.50), ("300 Ω", 5.22), ("171 Ω", 4.36), ("57 Ω", 2.69, AMBER)], " s", digits=2, label_w=160)
    bars("six-twelve-pulse-harmonics", "Harmonic current, % of 60 Hz current", [(f"{n}th", round(100 / n, 1), AMBER if n in (5, 7, 17, 19) else BLUE) for n in (5, 7, 11, 13, 17, 19)], "%", digits=1, label_w=110, top=22, key=[("Cancelled by 12 pulse", AMBER), ("Remains", BLUE)])
    chart("dc-drive-voltages", "Armature voltage follows the knob", [("Armature", BLUE, [(0, 0), (3, 21.46), (7, 85.38), (10, 100.6)]), ("Field", AMBER, [(0, 106.5), (3, 106.2), (7, 106), (10, 106)])], "Speed knob position", "Volts DC", [0, 2, 4, 6, 8, 10], [0, 40, 80, 120])
    chart("alternator-load-types", "Three kinds of load, three results", [("Capacitive", PURPLE, list(zip((0, .108, .222, .341, .464, .590, .720, .845), (120.3, 125.6, 129.7, 134.5, 138.9, 142.4, 146.1, 148.5)))), ("Resistive", BLUE, list(zip((0, .2, .279, .357, .442, .508, .672, .731), (120, 113.5, 108.2, 103.7, 98.83, 95.5, 92.3, 89.5)))), ("Inductive", AMBER, list(zip((0, .095, .184, .340, .401, .458, .508), (120, 114.9, 109.4, 99.1, 94.2, 89.6, 85.42))))],
          "Load current (A)", "Volts per phase", [0, .2, .4, .6, .8, 1], [60, 80, 100, 120, 140, 160])
    chart("alternator-saturation", "More field current, less and less gain", [("Phase voltage", BLUE, list(zip((.457, .491, .544, .685, .702, .818), (101.2, 104.6, 109.8, 121.4, 123, 129.3))))], "Field current (A)", "Volts per phase", [.4, .5, .6, .7, .8, .9], [90, 100, 110, 120, 130, 140], h=430, legend_on=False)


if __name__ == "__main__":
    main()
    print("Drew", len(list(OUT.glob("*.svg"))))
