"""Offline control-flow tests. No actual APS or storage calls."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import shutil
import subprocess
import unittest

ROOT = Path(__file__).parent
MOCK_CURL = r'''#!/usr/bin/env python3
import json, pathlib, sys, os, zipfile, math
a = sys.argv[1:]
out = pathlib.Path(a[a.index("-o")+1])
url = a[-1]
native = os.environ.get("EWB_NATIVE_SMOKE")=="1"
bundle = "EwbNativeRoute" if native else "EwbRoute"
activity = "EwbNativeRouteZip" if native else "EwbRoutePdf"
output = "outputZip" if native else "outputPdf"
body = {}
if "--data-binary" in a:
    body = json.loads(pathlib.Path(a[a.index("--data-binary")+1][1:]).read_text())
if url.endswith("/authentication/v2/token"):
    response = {"access_token":"MOCK_SECRET_TOKEN"}
elif url.endswith("/appbundles"):
    assert body["engine"]=="Autodesk.Revit+2025"
    response = {"id":"test."+bundle,"version":1,"uploadParameters":{"endpointURL":"https://test.s3.amazonaws.com","formData":{"key":"example","policy":"MOCK_SECRET_POLICY"}}}
elif url.endswith("/activities"):
    assert body["appbundles"]==["test."+bundle+"+dev"]
    assert ('"$(appbundles['+bundle+'].path)"') in body["commandLine"][0]
    response = {"id":"test."+activity,"version":1}
elif url.endswith("/aliases"):
    assert body=={"id":"dev","version":1}
    response = {"id":"dev","version":1}
elif url.endswith("/oss/v2/buckets"):
    assert body["policyKey"]=="transient"
    response = body
elif url.endswith("/workitems"):
    assert body["limitProcessingTimeSec"]==180
    assert body["activityId"]=="test."+activity+"+dev"
    assert body["arguments"][output]["headers"]["Authorization"]=="Bearer MOCK_SECRET_TOKEN"
    assert body["arguments"]["inputJson"]["url"].startswith("data:application/json,")
    response = {"id":"fake-job","status":"pending"}
elif url.endswith("/workitems/fake-job"):
    response = {"status":"success"}
elif url.endswith("/signeds3download"):
    response = {"url":"https://test.s3.amazonaws.com/test.pdf"}
elif "-F" in a:
    response = {}
elif "download.cfg" in a[a.index("--config")+1]:
    if native:
        fixture = json.loads((pathlib.Path(os.environ["EWB_SMOKE_DIR"])/"native-input.json").read_text())
        rows = []
        i = 1
        for p in fixture["nativeModel"]["pipes"]:
            segments=[]
            for a,b in zip(p["points"],p["points"][1:]):
                segments.append({"elementId":i,"nominalDiameterMm":p["nominalDiameterMm"],"lengthM":math.dist(a,b)})
                i+=1
            rows.append({"number":p["number"],"label":p["label"],"segments":segments,"elbows":[],"openCorners":len(segments)-1,"straightLengthM":sum(s["lengthM"] for s in segments)})
        report={"schemaVersion":1,"source":"Revit committed native elements","syntheticOnly":True,"conceptOnly":True,"requireElbows":False,"pipeCount":len(rows),"segmentCount":i-1,"elbowCount":0,"openCorners":sum(r["openCorners"] for r in rows),"totalStraightLengthM":sum(r["straightLengthM"] for r in rows),"pipes":rows}
        with zipfile.ZipFile(out,"w") as z:
            z.writestr("electrical-route-native.rvt",b"mock-not-a-real-model"*100)
            z.writestr("electrical-route-concept.pdf",b"%PDF-1.7 fake test only")
            z.writestr("native-quantities.json",json.dumps(report))
    else:
        out.write_bytes(b"%PDF-1.7 fake test only")
    sys.stdout.write("200")
    sys.exit()
else:
    raise AssertionError("Unexpected mock call")
out.write_text(json.dumps(response))
sys.stdout.write("200")
'''
@unittest.skipUnless(shutil.which("jq"),"jq required")
class OperatorSmokeTests(unittest.TestCase):
    def test_guarded_sequence(self):
        self.run_sequence(False)

    def test_native_sequence(self):
        self.run_sequence(True)

    def run_sequence(self,native):
        with TemporaryDirectory() as temp:
            root=Path(temp); work=root/"private"; work.mkdir(mode=0o700)
            bin_dir=root/"bin"; bin_dir.mkdir()
            mock=bin_dir/"curl"; mock.write_text(MOCK_CURL); mock.chmod(0o755)
            env={**os.environ,"PATH":str(bin_dir)+":"+os.environ["PATH"],"EWB_SMOKE_DIR":str(work),
                 "APS_CLIENT_ID":"mock-id","APS_CLIENT_SECRET":"mock-secret","EWB_NATIVE_SMOKE":"1" if native else "0"}
            def run(*args):
                res=subprocess.run(["bash",str(ROOT/"aps_smoke.sh"),*args],env=env,text=True,capture_output=True)
                self.assertNotIn("MOCK_SECRET",res.stdout+res.stderr)
                return res
            bundle=root/"bundle.zip"; bundle.write_bytes(b"fake bundle")
            res=run("register",str(bundle)); self.assertEqual(res.returncode,0,res.stdout+res.stderr)
            self.assertEqual((work/"activity-id").read_text().strip(),
                             "test.EwbNativeRouteZip+dev" if native else "test.EwbRoutePdf+dev")
            fixture=ROOT/("examples/native-hallway-route.json" if native else "examples/hallway-route.json")
            self.assertNotEqual(run("submit","--wrong",str(fixture)).returncode,0)
            self.assertFalse((work/"job-id").exists())
            res=run("submit","--confirmed-free-only",str(fixture))
            self.assertEqual(res.returncode,0,res.stdout+res.stderr)
            self.assertNotEqual(run("submit","--confirmed-free-only",str(fixture)).returncode,0)
            res=run("status"); self.assertEqual(res.returncode,0,res.stdout+res.stderr)
            if native:
                self.assertIn("nativeSegments",res.stdout)
                self.assertTrue((work/"electrical-route-native.zip").read_bytes().startswith(b"PK"))
            else:
                self.assertTrue((work/"electrical-route-concept.pdf").read_bytes().startswith(b"%PDF-"))
            self.assertFalse(any(work.glob("private.*")))
if __name__=="__main__": unittest.main()
