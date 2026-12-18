"""Validate the synthetic APS model package without extracting untrusted ZIP paths.
Not a Revit integrity test or an electrical inspection.
"""
import json
import math
import sys
from pathlib import Path
from zipfile import ZipFile

def verify(path, fixture):
    model = json.loads(Path(fixture).read_text())["nativeModel"]
    with ZipFile(path) as z:
        expected = {"electrical-route-native.rvt", "native-quantities.json", "electrical-route-concept.pdf"}
        assert len(z.infolist()) == 3 and set(z.namelist()) == expected, "Unexpected archive members"
        assert all(0 < x.file_size <= 100_000_000 for x in z.infolist()), "Invalid output size"
        assert z.getinfo("native-quantities.json").file_size <= 1_000_000
        assert z.getinfo("electrical-route-native.rvt").file_size > 1000, "RVT output missing"
        with z.open("electrical-route-concept.pdf") as pdf:
            assert pdf.read(5) == b"%PDF-", "Missing PDF signature"
        report = json.loads(z.read("native-quantities.json"))
    assert report["schemaVersion"] == 1 and report["source"] == "Revit committed native elements"
    assert report["syntheticOnly"] is True and report["conceptOnly"] is True
    assert report["requireElbows"] is model["requireElbows"]
    assert report["pipeCount"] == len(model["pipes"]) == len(report["pipes"])
    segments = elbows = corners = 0
    total = 0.0
    ids = set()
    for pipe, row in zip(model["pipes"], report["pipes"]):
        n = len(pipe["points"])-1
        assert row["number"] == pipe["number"] and row["label"] == pipe["label"]
        assert len(row["segments"]) == n
        assert len(row["elbows"]) == (n-1 if model["requireElbows"] else 0)
        assert row["openCorners"] == (0 if model["requireElbows"] else n-1)
        length = 0.0
        for i, s in enumerate(row["segments"]):
            assert s["elementId"] not in ids and s["elementId"] > 0
            ids.add(s["elementId"])
            assert abs(s["nominalDiameterMm"]-pipe["nominalDiameterMm"]) <= .1
            assert math.isfinite(s["lengthM"]) and s["lengthM"] > 0
            sharp = math.dist(pipe["points"][i],pipe["points"][i+1])
            if not model["requireElbows"]:
                assert abs(s["lengthM"]-sharp) < .001
            else:
                # Revit trims straights at native fittings. No extension or fictitious length.
                assert s["lengthM"] <= sharp + .001
            length += s["lengthM"]
        for i, e in enumerate(row["elbows"]):
            assert e["elementId"] not in ids and e["elementId"] > 0
            ids.add(e["elementId"])
            assert set(e["connectedSegmentIds"]) == {row["segments"][i]["elementId"],row["segments"][i+1]["elementId"]}
            assert len(e["connectedSegmentIds"]) == 2
            assert isinstance(e["familyName"],str) and e["familyName"]
            assert math.isfinite(e["connectorChordM"]) and e["connectorChordM"] > 0
        if model["requireElbows"]:
            assert row["openConnectorEnds"] == 2
            if n > 1:
                assert length < sum(math.dist(a,b) for a,b in zip(pipe["points"],pipe["points"][1:]))
        assert abs(length-row["straightLengthM"]) < .001
        total += length
        segments += n
        elbows += len(row["elbows"])
        corners += row["openCorners"]
    assert (segments, elbows, corners) == (report["segmentCount"],report["elbowCount"],report["openCorners"])
    assert abs(total-report["totalStraightLengthM"]) < .001
    return {"pipes":len(model["pipes"]),"nativeSegments":segments,"elbows":elbows,"openCorners":corners,"straightM":round(total,3)}

if __name__ == "__main__":
    if not __debug__:
        sys.exit("Verification requires assertions enabled.")
    try:
        print(json.dumps(verify(sys.argv[1],sys.argv[2])))
    except Exception:
        sys.exit("Native output package failed verification.")
