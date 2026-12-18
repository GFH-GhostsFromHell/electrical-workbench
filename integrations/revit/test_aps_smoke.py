"""Offline control-flow tests. No actual APS or storage calls."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import shutil
import subprocess
import unittest

ROOT = Path(__file__).parent
MOCK_CURL = r'''#!/usr/bin/env python3
import json, pathlib, sys
a = sys.argv[1:]
out = pathlib.Path(a[a.index("-o")+1])
url = a[-1]
body = {}
if "--data-binary" in a:
    body = json.loads(pathlib.Path(a[a.index("--data-binary")+1][1:]).read_text())
if url.endswith("/authentication/v2/token"):
    response = {"access_token":"MOCK_SECRET_TOKEN"}
elif url.endswith("/appbundles"):
    assert body["engine"]=="Autodesk.Revit+2025"
    response = {"id":"test.EwbRoute","version":1,"uploadParameters":{"endpointURL":"https://test.s3.amazonaws.com","formData":{"key":"example","policy":"MOCK_SECRET_POLICY"}}}
elif url.endswith("/activities"):
    assert body["appbundles"]==["test.EwbRoute+dev"]
    assert '"$(appbundles[EwbRoute].path)"' in body["commandLine"][0]
    response = {"id":"test.EwbRoutePdf","version":1}
elif url.endswith("/aliases"):
    assert body=={"id":"dev","version":1}
    response = {"id":"dev","version":1}
elif url.endswith("/oss/v2/buckets"):
    assert body["policyKey"]=="transient"
    response = body
elif url.endswith("/workitems"):
    assert body["limitProcessingTimeSec"]==180
    assert body["activityId"]=="test.EwbRoutePdf+dev"
    assert body["arguments"]["outputPdf"]["headers"]["Authorization"]=="Bearer MOCK_SECRET_TOKEN"
    assert body["arguments"]["inputJson"]["url"].startswith("data:application/json,")
    response = {"id":"fake-job","status":"pending"}
elif url.endswith("/workitems/fake-job"):
    response = {"status":"success"}
elif url.endswith("/signeds3download"):
    response = {"url":"https://test.s3.amazonaws.com/test.pdf"}
elif "-F" in a:
    response = {}
elif "download.cfg" in a[a.index("--config")+1]:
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
        with TemporaryDirectory() as temp:
            root=Path(temp); work=root/"private"; work.mkdir(mode=0o700)
            bin_dir=root/"bin"; bin_dir.mkdir()
            mock=bin_dir/"curl"; mock.write_text(MOCK_CURL); mock.chmod(0o755)
            env={**os.environ,"PATH":str(bin_dir)+":"+os.environ["PATH"],"EWB_SMOKE_DIR":str(work),
                 "APS_CLIENT_ID":"mock-id","APS_CLIENT_SECRET":"mock-secret"}
            def run(*args):
                res=subprocess.run(["bash",str(ROOT/"aps_smoke.sh"),*args],env=env,text=True,capture_output=True)
                self.assertNotIn("MOCK_SECRET",res.stdout+res.stderr)
                return res
            bundle=root/"bundle.zip"; bundle.write_bytes(b"fake bundle")
            res=run("register",str(bundle)); self.assertEqual(res.returncode,0,res.stdout+res.stderr)
            self.assertEqual((work/"activity-id").read_text().strip(),"test.EwbRoutePdf+dev")
            self.assertNotEqual(run("submit","--wrong",str(ROOT/"examples/hallway-route.json")).returncode,0)
            self.assertFalse((work/"job-id").exists())
            res=run("submit","--confirmed-free-only",str(ROOT/"examples/hallway-route.json"))
            self.assertEqual(res.returncode,0,res.stdout+res.stderr)
            self.assertNotEqual(run("submit","--confirmed-free-only",str(ROOT/"examples/hallway-route.json")).returncode,0)
            res=run("status"); self.assertEqual(res.returncode,0,res.stdout+res.stderr)
            self.assertTrue((work/"electrical-route-concept.pdf").read_bytes().startswith(b"%PDF-"))
            self.assertFalse(any(work.glob("private.*")))
if __name__=="__main__": unittest.main()
