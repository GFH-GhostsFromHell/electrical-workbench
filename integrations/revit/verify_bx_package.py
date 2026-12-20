"""Offline output verification; does not claim physical cable or actual electrical connectivity."""
import json
import sys
import zipfile
from pathlib import Path

def verify(path,fixture):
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
    return r
if __name__=="__main__":
    result=verify(*sys.argv[1:])
    print("Verified native schematic wire report:",result["wireCount"],"wires;",result["alarmSymbols"],"alarm symbols, no alarm connections.")
