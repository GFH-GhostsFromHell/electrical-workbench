#!/usr/bin/env python3
"""Works out every answer in shared-calculation-cases.txt again, without using any app code.

Where it can, it takes a different route to the answer than the app does: conductor resistance in ohms per kilometre
instead of K over circular mils, power instead of current, and ohms instead of fault current. So one mistake cannot sit in both.
"""
import math, pathlib, sys

FILE = pathlib.Path(__file__).resolve().parent.parent / "portal/src/test/resources/shared-calculation-cases.txt"
MM2_PER_CMIL = math.pi / 4 * 0.0254 ** 2  # a circular mil is a circle 0.001 in across


def ohms_per_km(k, cmil):
    # K is the resistance of a wire one circular mil in area and one foot (0.3048 m) long.
    resistivity = k * MM2_PER_CMIL / 0.3048  # ohm mm2 per metre
    return resistivity * 1000 / (cmil * MM2_PER_CMIL)


def drop(q):
    if min(q["amps"], q["metres"], q["k"], q["cmil"]) <= 0 or q["phases"] not in (1, 3):
        return None
    lost = q["amps"] * ohms_per_km(q["k"], q["cmil"]) * q["metres"] / 1000  # in one wire
    v = lost + lost if q["phases"] == 1 else 2 * lost * math.sin(math.pi / 3)
    return {"drop": v, "percent": 100 * v / q["volts"]}


def corrected(q):
    if q["insulation"] < q["terminal"] or max(q["ambient"], q["grouping"]) > 1:
        return None
    return {"amps": math.exp(math.log(q["base"]) + math.log(q["ambient"]) + math.log(q["grouping"]))}


def full_load(q):
    per_phase_va, to_neutral = (q["kva"] * 1000 / 3, q["volts"] / (2 * math.sin(math.pi / 3))) if q["phases"] == 3 else (q["kva"] * 1000, q["volts"])
    return {"amps": per_phase_va / to_neutral}


def fault(q):
    volts = q["volts"] / math.sqrt(3) if q["phases"] == 3 else q["volts"]
    ohms = q["z"] / 100 * volts / full_load(q)["amps"] + (volts / q["upstream"] if q["upstream"] else 0)
    return {"amps": volts / ohms}


def circuit(q):
    d = drop({"amps": q["load"], "metres": q["metres"], "k": q["k"], "cmil": q["cmil"], "phases": q["phases"], "volts": q["volts"]})
    breaker = q["load"] * q["factor"]
    design = q["load"] / (0.7 if q["factor"] == 1.25 else 0.85) if q["free"] else breaker
    ampacity = corrected(q)["amps"]
    return {**d, "design": design, "ampacity": ampacity, "longest": q["metres"] * q["limit"] / d["percent"], "smallest": q["cmil"] * d["percent"] / q["limit"],
            "wire": int(design <= ampacity + 1e-9), "vd": int(d["percent"] <= q["limit"] + 1e-9), "breaker": int(breaker <= q["device"] + 1e-9 and q["device"] <= ampacity + 1e-9)}


def pull_box(q):
    walls = {}
    for part in q["entries"].split(","):
        wall, size = part.split(":")
        walls.setdefault(wall, []).append(int(size))
    need = {"x": [], "y": [], "z": []}
    axis = lambda w: "x" if w in ("Left", "Right") else "y"
    if q["type"] in ("Straight", "Mixed"):
        for a, b in (("Left", "Right"), ("Top", "Bottom")):
            if a in walls and b in walls:
                need[axis(a)].append(8 * max(walls[a] + walls[b]))
    if q["type"] in ("Angle", "U", "Mixed"):
        for w, s in walls.items():
            if w != "Back":
                need[axis(w)].append(5 * max(s) + sum(s))  # 6 x largest + the rest
    if q["type"] == "U":
        for w, s in walls.items():
            if w != "Back" and len(s) > 1:
                big, second = sorted(s)[-1], sorted(s)[-2]
                need["y" if axis(w) == "x" else "x"].append(7 * big + second)
    if "Back" in walls:
        need["z"].append(max(walls["Back"]) + 6 * q["od"])
    return {k: max(v) if v else None for k, v in need.items()}


def flat_bar(q):
    if q["thickness"] > 6.35:
        return None
    return {"amps": min(1200.0, q["density"] / 645 * q["width"] * q["thickness"])}


WORK = {"voltageDrop": drop, "correctedAmpacity": corrected, "transformerCurrent": full_load, "transformerFault": fault, "circuit": circuit, "pullBox": pull_box, "flatBar": flat_bar}


def main():
    bad = count = 0
    for line in FILE.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        kind, name, given, expected = (x.strip() for x in line.split(" | "))
        q = {k: v if k in ("type", "entries") else float(v) for k, v in (x.split("=") for x in given.split())}
        answer, count = WORK[kind](q), count + 1
        if expected == "refused":
            ok = answer is None
        else:
            want = {k: None if v == "none" else float(v) for k, v in (x.split("=") for x in expected.split())}
            ok = answer is not None and set(want) == set(answer) and all((want[k] is None) == (answer[k] is None) and (want[k] is None or abs(want[k] - answer[k]) <= max(5e-4, 1e-4 * abs(want[k]))) for k in want)
        if not ok:
            bad += 1
            print("DIFFERENT:", kind, "|", name, "\n  file:", expected, "\n  here:", answer)
    print(f"{count} shared cases, {bad} different")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
