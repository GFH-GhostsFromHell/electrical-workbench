"""Verify the isolated six-floor APS synthetic trial output; no APS calls."""
import json
import math
import sys
import zipfile
from pathlib import Path

def verify(path, fixture):
    expected = json.loads(Path(fixture).read_text())["multiFloorModel"]["requireElbows"]
    with zipfile.ZipFile(path) as z:
        assert sorted(z.namelist()) == ["electrical-riser-model.pdf", "electrical-riser-native.rvt", "riser-native-quantities.json"]
        assert not z.testzip()
        assert z.read("electrical-riser-model.pdf").startswith(b"%PDF-")
        assert z.getinfo("electrical-riser-native.rvt").file_size > 10000
        r = json.loads(z.read("riser-native-quantities.json"))
    assert r["source"] == "Revit committed native elements"
    assert r["schemaVersion"] == 1 and r["syntheticOnly"] is True and r["conceptOnly"] is True
    assert r["requireElbows"] is expected
    assert r["viewCount"] == 7 and r["pipeCount"] == 10 and r["segmentCount"] == 30
    assert r["elbowCount"] == (20 if expected else 0)
    assert r["openCorners"] == (0 if expected else 20)
    assert len(r["levels"]) == 6
    ids = set()
    def element(e):
        n = e["elementId"]
        assert isinstance(n, int) and n > 0 and n not in ids
        ids.add(n)
    for i,l in enumerate(r["levels"]):
        element(l)
        assert math.isclose(l["elevationM"], i*3.2, abs_tol=.001)
    assert len(r["runs"]) == 10
    assert sorted((x["destinationFloor"],x["lane"]) for x in r["runs"]) == [(2+i//2,i+1) for i in range(10)]
    total = 0
    for run in r["runs"]:
        assert run["openEnds"] == (2 if expected else 6)
        assert len(run["segments"]) == 3 and len(run["elbows"]) == (2 if expected else 0)
        destination = run["destinationFloor"]
        y = .11+(run["lane"]-1)*.205
        z = .3+(destination-1)*3.2
        corners = [(0,y,.3),(4,y,.3),(4,y,z),(6.5,y,z)]
        length = 0
        for i,seg in enumerate(run["segments"]):
            element(seg)
            assert abs(seg["nominalDiameterMm"]-25.4)<.1
            a,b = seg["startM"],seg["endM"]
            assert len(a)==len(b)==3 and all(math.isfinite(v) for v in a+b)
            assert math.isclose(math.dist(a,b),seg["lengthM"],abs_tol=.001)
            # Elbows can shorten straight geometry. Endpoints must stay along the intended axis.
            ca,cb=corners[i],corners[i+1]
            axis=next(j for j in range(3) if ca[j]!=cb[j])
            for j in range(3):
                if j!=axis:
                    assert abs(a[j]-ca[j])<.002 and abs(b[j]-cb[j])<.002
            low,high=sorted((a[axis],b[axis]))
            assert low>=ca[axis]-.002 and high<=cb[axis]+.002 and high>low
            assert low-ca[axis]<(.5 if expected else .002) and cb[axis]-high<(.5 if expected else .002)
            length+=seg["lengthM"]
        for e in run["elbows"]: element(e)
        assert math.isclose(length,run["straightLengthM"],abs_tol=.001)
        total+=length
    assert math.isclose(total,r["totalStraightLengthM"],abs_tol=.001)
    assert (140<total<=161.01) if expected else math.isclose(total,161,abs_tol=.002)
    return r

if __name__ == "__main__":
    r=verify(*sys.argv[1:])
    print(f"Verified native report: {r['pipeCount']} runs, {r['segmentCount']} segments, {r['elbowCount']} elbows, {r['totalStraightLengthM']:.3f} m straight")
