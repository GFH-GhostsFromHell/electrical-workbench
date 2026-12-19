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
            connectedElectricalSystems=False,physicalBxModeled=False,fireAlarmConnections=0,alarmSymbols=1,viewCount=3,
            wireCount=2,wires=[dict(circuit="2",layer="power",elementId=42,vertexCount=3,wireType="Test"),
            dict(circuit="4",layer="lighting",elementId=43,vertexCount=3,wireType="Test")])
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
    def test_reject_inferred_alarm_connections(self):
        self.r["fireAlarmConnections"]=1
        with self.assertRaises(AssertionError): self.check()
    def test_reject_physical_cable_claim(self):
        self.r["physicalBxModeled"]=True
        with self.assertRaises(AssertionError): self.check()
