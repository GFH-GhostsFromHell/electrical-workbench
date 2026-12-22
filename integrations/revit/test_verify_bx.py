import copy
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from verify_bx_package import verify,wall_trace_intersections
class BxVerifierTest(unittest.TestCase):
    def setUp(self):
        self.fixture=Path(__file__).parent/"examples/native-bx-schematic-synthetic.json"
        self.r=dict(schemaVersion=1,source="Revit committed native Wire elements",conceptOnly=True,notToScale=True,
            connectedElectricalSystems=False,physicalBxModeled=False,fireAlarmConnections=0,alarmSymbols=3,viewCount=3,
            alarmReviewPathCount=1,alarmReviewSegmentCount=3,wireCount=6,
            wires=[dict(circuit=c,layer=layer,elementId=42+i,vertexCount=n,wireType="Test")
                   for i,(c,layer,n) in enumerate([("2","power",5),("4","power",12),("6","power",6),
                   ("8","power",6),("10","lighting",7),("12","lighting",8)])])
    def check(self,strict=False):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"mock.zip"
            with zipfile.ZipFile(p,"w") as z:
                z.writestr("bx-schematic-evidence.json",json.dumps(self.r))
                z.writestr("bx-schematic.pdf",b"%PDF-mock")
                z.writestr("bx-schematic.rvt",b"mock"*3000)
            return verify(p,self.fixture,require_presentation_v2=strict)
    def test_mock_ok(self): self.check()
    def test_wrong_vertices(self):
        self.r["wires"][0]["vertexCount"]=2
        with self.assertRaises(AssertionError): self.check()
    def test_reject_missing_alarm_path(self):
        self.r["alarmReviewSegmentCount"]=0
        with self.assertRaises(AssertionError): self.check()
    def test_reject_inferred_alarm_connections(self):
        self.r["fireAlarmConnections"]=1
        with self.assertRaises(AssertionError): self.check()
    def test_reject_physical_cable_claim(self):
        self.r["physicalBxModeled"]=True
        with self.assertRaises(AssertionError): self.check()
    def set_v2(self):
        f=json.loads(self.fixture.read_text())["bxSchematic"]
        self.r.update(presentationVersion=2,nativeWiresHiddenInPresentation=True,
            architectureBackground="normalized wall trace only",
            presentation="exact input polyline segments with graphic device symbols",
            powerMarkers=sum(len(r["deviceLocations"]) for r in f["power"]),
            lightingMarkers=len(f["observedFixtures"]),unplacedLabels=0)
        expected={(layer,r["circuit"]):wall_trace_intersections(r["proposedPath"],f["walls"])
                  for layer in ("power","lighting") for r in f[layer]}
        for w in self.r["wires"]:
            w["wallTraceIntersections"]=expected[w["layer"],w["circuit"]]
    def test_v2_strict_ok(self):
        self.set_v2()
        self.check(True)
    def test_strict_rejects_old_report(self):
        with self.assertRaises((KeyError,AssertionError)): self.check(True)
    def test_v2_rejects_missing_device(self):
        self.set_v2()
        self.r["powerMarkers"]-=1
        with self.assertRaises(AssertionError): self.check(True)
    def test_v2_rejects_incorrect_crossings(self):
        self.set_v2()
        self.r["wires"][0]["wallTraceIntersections"]+=1
        with self.assertRaises(AssertionError): self.check(True)
    def test_v2_rejects_visible_original_wire(self):
        self.set_v2()
        self.r["nativeWiresHiddenInPresentation"]=False
        with self.assertRaises(AssertionError): self.check(True)
    def reference_check(self,qty,ids,background):
        self.set_v2()
        self.r.update(architectureBackground=background,referenceImageCount=qty,referenceImageElementIds=ids)
        f=json.loads(self.fixture.read_text())
        f["bxSchematic"]["architectureReference"]={"registrationReviewed":True,"topLeft":[0,0],
            "bottomRight":[100,100],"mediaType":"image/png","dataBase64":"unused by output verifier"}
        with tempfile.TemporaryDirectory() as d:
            self.fixture=Path(d)/"fixture.json"
            self.fixture.write_text(json.dumps(f))
            self.check(True)
    def test_reference_image_evidence(self):
        self.reference_check(3,[123,124,125],"registered imported source image")
    def test_reference_image_reject_trace_fallback(self):
        with self.assertRaises(AssertionError): self.reference_check(0,[],"normalized wall trace only")
    def test_reference_image_reject_reused_element(self):
        with self.assertRaises(AssertionError): self.reference_check(3,[123,123,125],"registered imported source image")
    def test_wall_crossings_not_touches_or_collinear(self):
        self.assertEqual(wall_trace_intersections([[0,0],[10,0]], [[[5,-2],[5,2]]]),1)
        self.assertEqual(wall_trace_intersections([[0,0],[10,0]], [[[5,0],[5,2]],[[3,0],[7,0]]]),0)
