import copy
import json
import math
from pathlib import Path
import tempfile
import unittest
import zipfile
from verify_riser_package import verify

class RiserVerifierTest(unittest.TestCase):
    def setUp(self):
        # Mock report only: this is not a Revit output or runtime simulation.
        self.report=dict(source="Revit committed native elements",schemaVersion=1,syntheticOnly=True,
            conceptOnly=True,requireElbows=False,viewCount=7,pipeCount=10,segmentCount=30,
            elbowCount=0,openCorners=20,levels=[dict(elementId=i+1,elevationM=i*3.2) for i in range(6)],
            runs=[],totalStraightLengthM=161)
        for lane in range(1,11):
            floor=2+(lane-1)//2
            y=.11+(lane-1)*.205
            z=.3+(floor-1)*3.2
            points=[(0,y,.3),(4,y,.3),(4,y,z),(6.5,y,z)]
            seg=[dict(elementId=100+lane*3+i,nominalDiameterMm=25.4,startM=a,endM=b,lengthM=math.dist(a,b))
                for i,(a,b) in enumerate(zip(points,points[1:]))]
            self.report["runs"].append(dict(destinationFloor=floor,lane=lane,segments=seg,
                straightLengthM=sum(x["lengthM"] for x in seg),openEnds=6,elbows=[]))
    def check(self,report,strict=False):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"mock.zip"
            with zipfile.ZipFile(path,"w") as z:
                z.writestr("electrical-riser-native.rvt",b"mock"*3000)
                z.writestr("electrical-riser-model.pdf",b"%PDF-mock")
                z.writestr("riser-native-quantities.json",json.dumps(report))
            fixture=Path(__file__).parent/"examples"/("native-six-floor-condo.json" if strict else "native-six-floor-condo-straight.json")
            return verify(path,fixture)
    def test_valid_straight(self):
        self.check(self.report)
    def test_straight_cannot_pass_strict(self):
        with self.assertRaises(AssertionError): self.check(self.report,True)
    def test_corrupt_elevation(self):
        self.report["levels"][3]["elevationM"]=6.4
        with self.assertRaises(AssertionError): self.check(self.report)
    def test_duplicate_id(self):
        self.report["runs"][1]["segments"][0]["elementId"]=self.report["runs"][0]["segments"][0]["elementId"]
        with self.assertRaises(AssertionError): self.check(self.report)
    def test_wrong_route_axis(self):
        self.report["runs"][0]["segments"][1]["startM"]=(3,.11,.3)
        with self.assertRaises(AssertionError): self.check(self.report)
    def test_connected_variant(self):
        r=copy.deepcopy(self.report)
        r.update(requireElbows=True,elbowCount=20,openCorners=0)
        for i,run in enumerate(r["runs"]):
            run.update(openEnds=2,elbows=[dict(elementId=500+i*2),dict(elementId=501+i*2)])
        self.check(r,True)
        r["runs"][0]["openEnds"]=3
        with self.assertRaises(AssertionError): self.check(r,True)
