"""Checks a plan-route package from Revit against the input it was made from. Makes no APS calls.
It checks the report and the files, not how the PDF looks: a person still has to look at it."""
import json
import math
import sys
import zipfile
from pathlib import Path

FILES = ["plan-routes-report.json", "plan-routes.pdf", "plan-routes.rvt"]
ELBOW = 1.0  # an elbow can shorten a straight part by up to this at each end, in metres


def need(ok, why):
    if not ok:
        raise ValueError(why)


def verify(package, fixture):
    plan = json.loads(Path(fixture).read_text())["planModel"]
    with zipfile.ZipFile(package) as z:
        need(sorted(z.namelist()) == FILES, "unexpected files")
        need(z.testzip() is None, "damaged package")
        need(z.read("plan-routes.pdf").startswith(b"%PDF-"), "not a PDF")
        need(z.read("plan-routes.rvt")[:8] == bytes.fromhex("d0cf11e0a1b11ae1"), "not a Revit file")
        r = json.loads(z.read("plan-routes-report.json"))
    need(r["source"] == "Revit committed native elements" and r["schemaVersion"] == 1 and r["conceptOnly"] is True, "wrong report")
    levels = sorted(plan["levels"], key=lambda v: v["elevationM"])
    need(len(r["levels"]) == len(levels) and r["viewCount"] == len(levels) + 1, "floors or views are missing")
    for got, want in zip(r["levels"], levels):
        need(got["plan"] == want["name"] and math.isclose(got["elevationM"], want["elevationM"], abs_tol=.001), "a floor moved")
    need(len(r["runs"]) == len(plan["runs"]), "a run is missing")
    ids = set()

    def element(e):
        n = e["elementId"]
        need(isinstance(n, int) and n > 0 and n not in ids, "element ids repeat")
        ids.add(n)

    for level in r["levels"]:
        element(level)
    for got, want in zip(r["runs"], plan["runs"]):
        need([got[k] for k in ("route", "number", "system", "kind")] == [want[k] for k in ("route", "number", "system", "kind")], "runs differ")
        tray, corners = want["kind"] == "tray", len(want["points"]) - 2
        need(len(got["parts"]) == corners + 1 and len(got["elbows"]) == (0 if tray else corners), "parts or elbows are missing")
        need(got["openCorners"] == (corners if tray else 0) and (tray or got["openEnds"] == 2), "open corners")
        for e in got["elbows"]:
            element(e)
        path, slack = [(x, -y, z) for x, y, z in want["points"]], .002 if tray else ELBOW
        for part, a, b in zip(got["parts"], path, path[1:]):
            element(part)
            need(math.isclose(part["sizeMm"], want["widthMm" if tray else "nominalMm"], abs_tol=.1), "a size changed")
            axis = max(range(3), key=lambda i: abs(a[i] - b[i]))
            for end, corner in ((part["startM"], a), (part["endM"], b)):
                need(all(abs(end[i] - corner[i]) < (slack if i == axis else .002) for i in range(3)), "a part moved")
            need(math.isclose(part["lengthM"], math.dist(part["startM"], part["endM"]), abs_tol=.001), "a length is wrong")
            need((part["endM"][axis] - part["startM"][axis]) * (b[axis] - a[axis]) > 0, "a part runs backwards")
        need(math.isclose(got["straightLengthM"], sum(p["lengthM"] for p in got["parts"]), abs_tol=.01), "a total is wrong")
    return r


if __name__ == "__main__":
    result = verify(*sys.argv[1:])
    print(f"Verified: {len(result['runs'])} runs on {len(result['levels'])} floors, {sum(len(x['elbows']) for x in result['runs'])} elbows. Look at the PDF before using it.")
