"""Offline output verification; does not claim physical cable or actual electrical connectivity."""
import json
import sys
import zipfile
from pathlib import Path

def _cross(a,b,c):
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])

def _proper_intersection(a,b,c,d):
    e=1e-6
    p,q,r,s=_cross(a,b,c),_cross(a,b,d),_cross(c,d,a),_cross(c,d,b)
    opposite=lambda x,y: (x>e and y<-e) or (x<-e and y>e)
    return opposite(p,q) and opposite(r,s)

def wall_trace_intersections(route,walls):
    # Graphic crossings only, not penetrations or a physical routing compliance check.
    return sum(_proper_intersection(a,b,c,d)
               for a,b in zip(route,route[1:])
               for wall in walls for c,d in zip(wall,wall[1:]))

def verify(path,fixture,require_presentation_v2=False):
    f=json.loads(Path(fixture).read_text())["bxSchematic"]
    expected={(layer,r["circuit"]):len(r["proposedPath"]) for layer in ("power","lighting") for r in f[layer]}
    with zipfile.ZipFile(path) as z:
        assert sorted(z.namelist())==["bx-schematic-evidence.json","bx-schematic.pdf","bx-schematic.rvt"]
        assert z.testzip() is None
        assert z.read("bx-schematic.pdf").startswith(b"%PDF-")
        assert z.getinfo("bx-schematic.rvt").file_size>10000
        r=json.loads(z.read("bx-schematic-evidence.json"))
    assert r["source"]=="Revit committed native Wire elements" and r["schemaVersion"]==1
    assert r["notToScale"] is True and r["conceptOnly"] is True
    assert r["connectedElectricalSystems"] is False and r["physicalBxModeled"] is False
    assert r["fireAlarmConnections"]==0 and r["alarmSymbols"]==len(f["alarmSymbols"])
    assert r["alarmReviewPathCount"]==len(f.get("alarmReviewPaths",[]))
    assert r["alarmReviewSegmentCount"]==sum(len(path)-1 for path in f.get("alarmReviewPaths",[]))
    assert r["viewCount"]==3 and r["wireCount"]==len(expected)==len(r["wires"])
    assert {(x["layer"],x["circuit"]):x["vertexCount"] for x in r["wires"]}==expected
    assert len({x["elementId"] for x in r["wires"]})==len(expected)
    assert all(isinstance(x["elementId"],int) and x["elementId"]>0 and x["wireType"] for x in r["wires"])
    if require_presentation_v2 or "presentationVersion" in r or "architectureReference" in f:
        assert r["presentationVersion"]==2
        assert r["nativeWiresHiddenInPresentation"] is True
        if "architectureReference" in f:
            assert r["architectureBackground"]=="registered imported source image"
            ids=r["referenceImageElementIds"]
            assert r["referenceImageCount"]==r["viewCount"]==len(ids)==len(set(ids))
            assert all(type(i) is int and i>0 for i in ids)
        else:
            assert r["architectureBackground"]=="normalized wall trace only"
            assert r.get("referenceImageCount",0)==0 and r.get("referenceImageElementIds",[])==[]
        assert r["presentation"]=="exact input polyline segments with graphic device symbols"
        assert r["powerMarkers"]==sum(len(x["deviceLocations"]) for x in f["power"])
        assert r["lightingMarkers"]==len(f["observedFixtures"])
        assert type(r["unplacedLabels"]) is int and r["unplacedLabels"]>=0
        crossings={(layer,x["circuit"]):wall_trace_intersections(x["proposedPath"],f["walls"])
                   for layer in ("power","lighting") for x in f[layer]}
        assert {(x["layer"],x["circuit"]):x["wallTraceIntersections"] for x in r["wires"]}==crossings
    return r
if __name__=="__main__":
    args=sys.argv[1:]
    strict="--presentation-v2" in args
    args=[a for a in args if a!="--presentation-v2"]
    result=verify(*args,require_presentation_v2=strict)
    print("Verified native schematic wire report:",result["wireCount"],"wires;",result["alarmSymbols"],"alarm symbols, no alarm connections.")
