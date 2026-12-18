# Revit Automation — 2D route concept (draft)

This branch is a synthetic-data-only engineering prototype. It is not a released
portal feature, a clash detector, or an approved installation plan. No APS
work items or cloud resources are created automatically.

## Read-only connection check

Run in the existing credential-bearing server environment, not in a public web
endpoint. No secrets are accepted as arguments or printed. If Python 3 is
available and APS_CLIENT_ID / APS_CLIENT_SECRET are configured:

```sh
python3 integrations/revit/aps_probe.py doctor
```

The probe authenticates with client credentials and enumerates Revit engines
across pages. A nonzero result signals failure or that the pinned prototype
engine is absent; it does not indicate whether a work item is within a free
quota. The original Java APS client remains a separate server-side foundation.

## Build the headless bundle

Pinning Revit 2025 for the first build avoids guessing API compatibility. Verify
engine availability first; if absent select a supported year, update the
matching SDK, bridge version, manifest series and CLI engine together. A Windows
builder with the .NET 8 SDK, legally installed matching Revit 2025 API assemblies
and official Autodesk bridge NuGet access is required.

```powershell
dotnet build integrations/revit/CloudRoute.csproj -c Release -p:RevitApiDir="C:\Program Files\Autodesk\Revit 2025" -o ewb-revit-build
python integrations/revit/aps_probe.py bundle --build ewb-revit-build --output EwbRoute.zip
python integrations/revit/aps_probe.py activity --owner YOUR_APS_OWNER --alias dev
```

The ZIP includes the DBApplication entry point, shared drafting generator,
manifest and selected build files, not Revit's proprietary API DLLs. The
headless entry creates an ephemeral metric document (no RVT input required for
the synthetic trial), consumes a small JSON file named ewb-route.json, exports
electrical-route-concept.pdf and closes without saving the model. The desktop
command uses the same drafting generator but requires Revit UI assemblies.

`examples/hallway-route.json` is a hand-authored 16 m x 10 m fictional layout
with a corridor route, HVAC keep-out marker, suite avoidance and a proposed
box. The blue route is a **single bank centreline**, not 10 fitted pipes; size,
spacing, support positions, bend radius, elevation and wall penetrations require
field verification. The 2025 add-in, blank-project drafting view and PDF export
have not been compiled or executed in Revit.

## Cloud work item steps still to verify/execute

1. Verify OAuth, engine availability, subscription and remaining free quota.
2. Build and register the ZIP as EwbRoute, create a version/alias, create an
   activity from the offline JSON, and create its matching alias.
3. Use short-lived authorized HTTPS storage URLs for the synthetic JSON input
   and private PDF output, mapping arguments inputJson (GET) and outputPdf
   (PUT) to the activity. Never provide actual customer data to this test.
4. With explicit execution authorization, submit one standard work item, poll
   status, inspect the report and download/verify the PDF. An HTTP success
   response to a submission is not proof of a completed job.
5. Integrate the measured-grid planner from PR #47 after reviewing changes:
   hallway preference, explicit keep-outs, multiple run sizes, field-confirmed
   dimensions, and requested above-ceiling/in-wall constraints. Review
   permissions, pricing, storage deletion and customer consent before portal
   integration. No public endpoints, automatic jobs or consent bypass.

Revit API references: Autodesk's
[plugin tutorial](https://get-started.aps.autodesk.com/tutorials/design-automation/prepare-plugin),
[activity tutorial](https://get-started.aps.autodesk.com/tutorials/design-automation/define-activity),
[engine listing reference](https://aps.autodesk.com/en/docs/design-automation/v3/reference/http/engines-GET/),
and [Revit PDF export sample](https://aps.autodesk.com/blog/export-pdf-revit-design-automation-sample).

Local test: `cd integrations/revit; python3 -m unittest -v test_aps_probe.py`.
These mock the remote API; successful tests do not verify OAuth, Revit
compilation, electrical safety or a working cloud job. Web server integration,
Android, iOS and the Workbench desktop client are pending.

## Live build proof / operator smoke test

The Revit 2025 cloud assembly was compiled with .NET SDK 8.0.428 on Linux,
using the 2025 API package referenced by the same compile-only approach in
Autodesk's official cloud sample (Revit_All_Main_Versions_API_x64, 2025.0.0,
reference input only). The build succeeded: zero errors, one MSB3277
WindowsBase ref-version warning; only a real Revit run can establish runtime
compatibility. The prototype smoke ZIP in `smoke-artifacts/` contains our
compiled assembly, dependency metadata, and manifests only; Autodesk API
assemblies and bridge runtime are not redistributed. This is a test artifact
on the draft branch, not a release or a general package repository.

`aps_smoke.sh` is a manually invoked operator-only workflow, intended for
a private temporary directory on the credential-bearing server, with bash,
curl and jq. It does not install anything, start on deployment, retry an
ambiguous request or alter portal data. Register once, then submit once only
after confirming APS Free-only (no paid offering) and the remaining allowance.
The job input is the fictional layout; output lives in a uniquely named
private transient OSS bucket (objects expire after 24 hours). A 180-second
processing limit protects against runaway work. The job's result must be
visually inspected; successful download alone is not an electrical approval.

```bash
export EWB_SMOKE_DIR="$(mktemp -d)"
bash aps_smoke.sh register smoke-artifacts/EwbRoute.zip
# Only after explicit free-only confirmation:
bash aps_smoke.sh submit --confirmed-free-only examples/hallway-route.json
bash aps_smoke.sh status
```

Do not retry registration or submission blindly on a transport error. Check
APS state first. Do not run with shell tracing or print the private scratch
files. Use only the generated synthetic fixture. No live portal deployment is
needed for this proof.
