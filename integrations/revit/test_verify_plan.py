"""The verifier is tried on made-up reports. Nothing here comes from Revit or stands in for a Revit run."""
import copy
import json
import math
from pathlib import Path
import tempfile
import unittest
import zipfile

from verify_plan_package import verify

FIXTURE = Path(__file__).parent / "examples" / "plan-three-floor-condo.json"
OLE = bytes.fromhex("d0cf11e0a1b11ae1")


class PlanVerifierTest(unittest.TestCase):
    def setUp(self):
        plan, n = json.loads(FIXTURE.read_text())["planModel"], iter(range(1, 9999))
        self.report = dict(schemaVersion=1, source="Revit committed native elements", conceptOnly=True, viewCount=len(plan["levels"]) + 1, runs=[],
                           levels=[dict(elementId=next(n), plan=v["name"], elevationM=v["elevationM"]) for v in plan["levels"]])
        for run in plan["runs"]:
            path, tray, parts = [(x, -y, z) for x, y, z in run["points"]], run["kind"] == "tray", []
            for i, (a, b) in enumerate(zip(path, path[1:])):
                long, cut = math.dist(a, b), 0 if tray else .1
                s, e = cut if i else 0, cut if i < len(path) - 2 else 0
                if s + e >= long:
                    s = s and long * .3
                    e = e and long * .3
                at = lambda t: [p + (q - p) * t / long for p, q in zip(a, b)]
                parts.append(dict(elementId=next(n), sizeMm=run["widthMm"] if tray else run["nominalMm"], startM=at(s), endM=at(long - e), lengthM=long - s - e))
            self.report["runs"].append(dict(route=run["route"], number=run["number"], system=run["system"], kind=run["kind"], parts=parts,
                                            elbows=[] if tray else [dict(elementId=next(n)) for _ in path[2:]], openCorners=len(path) - 2 if tray else 0, openEnds=2, straightLengthM=sum(p["lengthM"] for p in parts)))

    def check(self, report=None, rvt=OLE + b"test only", extra=None):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "test.zip"
            with zipfile.ZipFile(path, "w") as z:
                z.writestr("plan-routes.rvt", rvt)
                z.writestr("plan-routes.pdf", b"%PDF-test only")
                z.writestr("plan-routes-report.json", json.dumps(report or self.report))
                if extra:
                    z.writestr(extra, "x")
            return verify(path, FIXTURE)

    def test_matching_report(self):
        self.assertEqual(len(self.check()["runs"]), 8)

    def test_refused(self):
        def change(f):
            r = copy.deepcopy(self.report)
            f(r)
            return r
        for why, f in {
            "simulated source": lambda r: r.update(source="Simulated"),
            "missing elbow": lambda r: r["runs"][0]["elbows"].pop(),
            "smaller conduit": lambda r: r["runs"][0]["parts"][0].update(sizeMm=25.4),
            "moved": lambda r: r["runs"][0]["parts"][1]["startM"].__setitem__(2, 9),
            "missing run": lambda r: r["runs"].pop(),
            "floor height": lambda r: r["levels"][1].update(elevationM=3),
            "repeated element": lambda r: r["runs"][0]["parts"][0].update(elementId=1),
            "left open": lambda r: r["runs"][0].update(openEnds=4),
        }.items():
            with self.subTest(why), self.assertRaises(ValueError):
                self.check(change(f))
        with self.assertRaises(ValueError):
            self.check(rvt=b"mock model")
        with self.assertRaises(ValueError):
            self.check(extra="other.txt")


if __name__ == "__main__":
    unittest.main()
