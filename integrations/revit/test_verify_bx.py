import copy
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from verify_bx_package import verify
class BxVerifierTest(unittest.TestCase):
    def setUp(self):
        self.fixture=Path(__file__).parent/"examples/native-bx-schematic-synthetic.json"
        self.r=dict(schemaVersion=1,source="Revit committed native Wire elements",conceptOnly=True,notToScale=True,
            connectedElectricalSystems=False,physicalBxModeled=False,fireAlarmConnections=0,alarmSymbols=3,viewCount=3,
            alarmReviewPathCount=1,alarmReviewSegmentCount=3,wireCount=6,
            wires=[dict(circuit=c,layer=layer,elementId=42+i,vertexCount=n,wireType="Test")
                   for i,(c,layer,n) in enumerate([("2","power",5),("4","power",12),("6","power",6),
                   ("8","power",6),("10","lighting",7),("12","lighting",8)])])
    def check(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"mock.zip"
            with zipfile.ZipFile(p,"w") as z:
                z.writestr("bx-schematic-evidence.json",json.dumps(self.r))
                z.writestr("bx-schematic.pdf",b"%PDF-mock")
                z.writestr("bx-schematic.rvt",b"mock"*3000)
            return verify(p,self.fixture)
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
