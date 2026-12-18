"""Explicit read-only APS diagnostic and offline activity/bundle preparation.
No credentials printed, no network mutation or work item submission.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent
HOST = "https://developer.api.autodesk.com"
ENGINE = "Autodesk.Revit+2025"
BUNDLE = "EwbRoute"
ACTIVITY = "EwbRoutePdf"

class ProbeError(Exception):
    pass

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def request_json(path, headers, body=None):
    # Call only the fixed APS host; no redirects, raw bodies or credential logging.
    req = urllib.request.Request(HOST + path, data=body, headers=headers)
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=30) as res:
            data = res.read(2_000_001)
            if len(data) > 2_000_000:
                raise ProbeError("APS response too large.")
            return json.loads(data)
    except urllib.error.HTTPError as exc:
        raise ProbeError(f"APS {path.split('?')[0]}: HTTP {exc.code}") from None
    except (urllib.error.URLError, TimeoutError, ValueError):
        raise ProbeError("APS connection or response error.") from None

def discover(env=os.environ, send=request_json):
    ident, secret = env.get("APS_CLIENT_ID",""), env.get("APS_CLIENT_SECRET","")
    if not ident.strip() or not secret.strip():
        raise ProbeError("APS_CLIENT_ID and APS_CLIENT_SECRET must be set in the runtime.")
    basic = base64.b64encode(f"{ident}:{secret}".encode()).decode()
    token = send("/authentication/v2/token", {
        "Authorization": "Basic " + basic,
        "Content-Type": "application/x-www-form-urlencoded",
    }, b"grant_type=client_credentials&scope=code%3Aall").get("access_token")
    if not isinstance(token,str) or not token.strip():
        raise ProbeError("OAuth succeeded without an access token.")
    engines, seen = set(), set()
    path = "/da/us-east/v3/engines"
    for _ in range(40):
        result = send(path, {"Authorization": "Bearer " + token})
        records = result.get("data")
        if not isinstance(records, list) or not all(isinstance(x,str) for x in records):
            raise ProbeError("Unexpected engines response.")
        engines.update(x for x in records if re.fullmatch(r"Autodesk\.Revit\+[A-Za-z0-9_.-]+",x))
        cursor = result.get("paginationToken")
        if not cursor:
            return {"oauth": "ok", "engineDiscovery": "ok", "revitEngines": sorted(engines),
                    "prototypeEngine": ENGINE, "prototypeEngineAvailable": ENGINE in engines}
        if not isinstance(cursor,str) or cursor in seen:
            raise ProbeError("Invalid engine pagination.")
        seen.add(cursor)
        path = "/da/us-east/v3/engines?" + urllib.parse.urlencode({"page":cursor})
    raise ProbeError("Too many engine pages.")

def activity(owner, alias, native=False, connected=False):
    if any(not re.fullmatch(r"[A-Za-z0-9_-]{1,128}",v) for v in (owner,alias)):
        raise ProbeError("Provide a valid APS owner and alias.")
    if native and connected:
        raise ProbeError("Choose one native trial mode.")
    if connected:
        bundle, activity_id = "EwbConnectedRoute", "EwbConnectedRouteZip"
    else:
        bundle = "EwbNativeRoute" if native else BUNDLE
        activity_id = "EwbNativeRouteZip" if native else ACTIVITY
    native = native or connected
    output_key = "outputZip" if native else "outputPdf"
    output_name = "electrical-route-native.zip" if native else "electrical-route-concept.pdf"
    return {"id": activity_id, "engine": ENGINE, "appbundles": [f"{owner}.{bundle}+{alias}"],
            "commandLine": [rf'$(engine.path)\revitcoreconsole.exe /al "$(appbundles[{bundle}].path)"'],
            "parameters": {
                "inputJson": {"localName":"ewb-route.json","verb":"get","required":True,"zip":False},
                output_key: {"localName":output_name,"verb":"put","required":True,"zip":False},
            }, "description":"Electrical Workbench synthetic 2D proposal"}

def package(build, output):
    build, output = Path(build), Path(output)
    dll = build / "EwbCloudRoute.dll"
    if not dll.is_file():
        raise ProbeError("Compile CloudRoute.csproj before packaging.")
    if output.exists():
        raise ProbeError("Choose a new ZIP output path.")
    bundle = ROOT / "appbundle" / "EwbRoute.bundle"
    # The Revit core engine supplies its own RevitAPI assemblies. Never package them.
    allowed = {"EwbCloudRoute.dll", "DesignAutomationBridge.dll", "EwbCloudRoute.deps.json"}
    with zipfile.ZipFile(output, "x", compression=zipfile.ZIP_DEFLATED) as z:
        for path in sorted(bundle.rglob("*")):
            if path.is_file():
                z.write(path, path.relative_to(bundle.parent))
        for path in sorted(build.iterdir()):
            if path.name in allowed and path.is_file():
                z.write(path, "EwbRoute.bundle/Contents/" + path.name)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("doctor", help="Authenticate and list Revit engines; no work items.")
    a = sub.add_parser("activity", help="Print offline activity definition.")
    a.add_argument("--owner", required=True)
    a.add_argument("--alias", default="dev")
    a.add_argument("--native", action="store_true", help="Use isolated native model ZIP activity.")
    a.add_argument("--connected", action="store_true", help="Use the isolated connected-elbow test activity.")
    b = sub.add_parser("bundle", help="Package a previously built add-in.")
    b.add_argument("--build", required=True)
    b.add_argument("--output", required=True)
    args = parser.parse_args()
    try:
        if args.action == "doctor":
            result = discover()
            print(json.dumps(result,indent=2))
            return 0 if result["prototypeEngineAvailable"] else 2
        if args.action == "activity":
            print(json.dumps(activity(args.owner,args.alias,args.native,args.connected),indent=2))
        if args.action == "bundle":
            package(args.build,args.output)
            print("Bundle packaged (compilation and execution status not verified).")
        return 0
    except (ProbeError, OSError):
        # Only the controlled diagnostic or a generic file error may be logged.
        exc = sys.exc_info()[1]
        print(str(exc) if isinstance(exc,ProbeError) else "Local file operation failed.",file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
