"""Credential-free tests of internal-only publishing policy and transaction gates."""
import hashlib
import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("publish", Path(__file__).with_name("publish-play-internal.py"))
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)

def track(name, code, status="completed"):
    return {"track": name, "releases": [{"versionCodes": [str(code)], "status": status}]}

class Response:
    def __init__(self, body=None, status=200):
        self.body = body or {}
        self.status_code = status
        self.content = b"{}"
    def json(self): return self.body

class FakeSession:
    def __init__(self, bundle, code=401, fail_validate=False, live=("401", "completed")):
        self.bundle, self.code, self.fail_validate, self.live = bundle, code, fail_validate, live
        self.calls = []
    def post(self, url, **kwargs):
        self.calls.append(("POST", url))
        if url.endswith("/edits"): return Response({"id": "test-edit"})
        if url.endswith("/bundles"): return Response({"versionCode": self.code, "sha256": hashlib.sha256(self.bundle.read_bytes()).hexdigest()})
        if url.endswith(":validate") and self.fail_validate: return Response(status=400)
        return Response()
    def get(self, url, **kwargs):
        self.calls.append(("GET", url))
        if url.endswith("/tracks/internal"): return Response(track("internal", *self.live))
        return Response({"tracks": [track("internal",400), track("production",399)]})
    def put(self, url, **kwargs):
        self.calls.append(("PUT",url))
        self.body = kwargs["json"]
        return Response()
    def delete(self, url, **kwargs):
        self.calls.append(("DELETE",url))
        return Response()

class Gates(unittest.TestCase):
    def test_versions(self):
        self.assertTrue(p.check_tracks([track("internal",400)],401))
        self.assertFalse(p.check_tracks([track("internal",400)],400))
        for tracks in [[],[track("internal",400,"draft")],[track("internal",400),track("production",402)]]:
            with self.assertRaises(RuntimeError): p.check_tracks(tracks,401)

    def test_publish_and_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            bundle = Path(tmp)/"ElectricalWorkbench-Play-candidate-signed.aab"
            bundle.write_bytes(b"fixture")
            good = FakeSession(bundle)
            p.publish(good,bundle,401)
            self.assertEqual(good.body["track"],"internal")
            self.assertEqual(good.body["releases"][0]["status"],"completed")
            self.assertTrue(any(u.endswith(":commit") for _,u in good.calls))
            self.assertTrue(all("/tracks/production" not in u for _,u in good.calls))
            for bad in [FakeSession(bundle,code=402),FakeSession(bundle,fail_validate=True)]:
                with self.assertRaises(RuntimeError): p.publish(bad,bundle,401)
                self.assertFalse(any(u.endswith(":commit") for _,u in bad.calls))
                self.assertTrue(any(m=="DELETE" for m,_ in bad.calls))

    def test_commit_is_read_back(self):
        with tempfile.TemporaryDirectory() as tmp:
            bundle = Path(tmp)/"ElectricalWorkbench-Play-candidate-signed.aab"
            bundle.write_bytes(b"fixture")
            good = FakeSession(bundle)
            p.publish(good,bundle,401)
            self.assertEqual(sum(u.endswith(":commit") for _,u in good.calls), 1)
            self.assertEqual(good.calls[-1][0], "DELETE")
            for live in [("400","completed"),("401","inProgress")]:
                with self.assertRaisesRegex(RuntimeError, "was committed"): p.publish(FakeSession(bundle,live=live),bundle,401)

if __name__ == "__main__":
    unittest.main()
