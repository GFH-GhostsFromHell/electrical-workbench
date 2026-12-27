"""Publish only a verified Electrical Workbench normal AAB to Google's internal track.
No production/closed track mutation, no automatic retries of edits.commit.
"""
import hashlib
import json
import os
from pathlib import Path
import sys

PACKAGE = "com.gfh.electricalworkbench"
TRACK = "internal"
BASE = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" + PACKAGE
UPLOAD = "https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/" + PACKAGE
SCOPE = "https://www.googleapis.com/auth/androidpublisher"


def checked(response, operation):
    # Never print request headers, URLs, identifiers or raw provider response bodies.
    if not 200 <= response.status_code < 300:
        allowed = {"SERVICE_DISABLED", "API_DISABLED", "ACCESS_TOKEN_SCOPE_INSUFFICIENT",
                   "IAM_PERMISSION_DENIED", "PERMISSION_DENIED", "USER_PROJECT_DENIED",
                   "CONSUMER_INVALID", "permissionDenied", "forbidden", "accessNotConfigured",
                   "insufficientPermissions", "quotaExceeded", "dailyLimitExceeded"}
        reasons = set()
        try:
            error = response.json().get("error", {})
            for item in error.get("errors", []) + error.get("details", []):
                reason = item.get("reason")
                if isinstance(reason, str) and reason in allowed:
                    reasons.add(reason)
        except (ValueError, TypeError, AttributeError):
            pass
        hint = ", ".join(sorted(reasons)) or "no recognized reason"
        raise RuntimeError(f"Google Play API rejected {operation} (HTTP {response.status_code}; {hint}). Check API access and Publishing overview.")
    return response.json() if response.content else {}


def check_tracks(tracks, version):
    internal = next((t for t in tracks if t.get("track") == TRACK), None)
    if internal is None:
        raise RuntimeError("Internal track missing. Create first release manually.")
    releases = internal.get("releases", [])
    if any(r.get("status") != "completed" for r in releases):
        raise RuntimeError("Internal track has a draft or unfinished release; resolve it in Play Console.")
    versions = {int(v) for t in tracks for r in t.get("releases", []) for v in r.get("versionCodes", [])}
    internal_versions = {int(v) for r in releases for v in r.get("versionCodes", [])}
    if version in internal_versions:
        return False
    if versions and version <= max(versions):
        raise RuntimeError("Candidate version code is not newer than existing track releases.")
    return True


def confirm_live(session, version):
    """Read the track back in a fresh edit. An accepted commit alone does not show what testers are offered."""
    edit = checked(session.post(BASE + "/edits", json={}, timeout=30), "create read-back edit")["id"]
    url = BASE + "/edits/" + edit
    try:
        internal = checked(session.get(url + "/tracks/" + TRACK, timeout=30), "read internal track")
    finally:
        # Never committed: this edit only reads.
        try:
            session.delete(url, timeout=30)
        except Exception:
            print("Could not discard the read-back edit; it expires by itself.")
    if not any(r.get("status") == "completed" and str(version) in map(str, r.get("versionCodes", []))
               for r in internal.get("releases", [])):
        raise RuntimeError(f"Version {version} was committed, but the internal track does not list it as completed. Check Play Console before retrying.")


def publish(session, bundle, version):
    if not 0 < version <= 2100000000 or bundle.name != "ElectricalWorkbench-Play-candidate-signed.aab":
        raise RuntimeError("Refusing unexpected bundle or version.")
    edit = checked(session.post(BASE + "/edits", json={}, timeout=30), "create edit")["id"]
    url = BASE + "/edits/" + edit
    committing = False
    committed = False
    try:
        tracks = checked(session.get(url + "/tracks", timeout=30), "list tracks").get("tracks", [])
        if not check_tracks(tracks, version):
            print(f"Version {version} is already on internal testing; no change.")
            return
        digest = hashlib.sha256(bundle.read_bytes()).hexdigest()
        with bundle.open("rb") as f:
            uploaded = checked(session.post(
                UPLOAD + "/edits/" + edit + "/bundles",
                params={"uploadType": "media"}, data=f,
                headers={"Content-Type": "application/octet-stream"}, timeout=300), "upload bundle")
        if int(uploaded["versionCode"]) != version or uploaded.get("sha256", "").lower() != digest:
            raise RuntimeError("Google returned an unexpected version or bundle checksum.")
        release = {"track": TRACK, "releases": [{
            "name": f"Electrical Workbench {version}", "versionCodes": [str(version)],
            "status": "completed", "releaseNotes": [{"language": "en-CA",
            "text": "Internal testing update. Please report any issues with calculations, usability or performance."}]
        }]}
        checked(session.put(url + "/tracks/" + TRACK, json=release, timeout=30), "update internal track")
        checked(session.post(url + ":validate", timeout=30), "validate edit")
        committing = True
        checked(session.post(url + ":commit", timeout=60), "commit edit")
        committed = True
        print(f"Google Play accepted version {version} on internal testing.")
        confirm_live(session, version)
        print(f"Read back from Google Play: internal testing lists version {version} as completed. Delivery to a tester's phone is not checked here.")
        summary = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary:
            with open(summary, "a", encoding="utf-8") as f:
                f.write(f"\nGoogle Play accepted internal version {version}. No production or closed track changes.\n")
    finally:
        if not committing:
            # Discard uncommitted edits, including failed uploads and no-op runs.
            try:
                session.delete(url, timeout=30)
            except Exception:
                print("Could not discard uncommitted edit; check Play Console.")
        elif not committed:
            print("Commit result uncertain or rejected. Inspect Play Console before retrying.")


def main():
    from google.oauth2.service_account import Credentials
    from google.auth.transport.requests import AuthorizedSession
    raw = os.environ.pop("PLAY_PUBLISHER_CREDENTIALS_JSON", "")
    if not raw:
        raise RuntimeError("Configure PLAY_PUBLISHER_CREDENTIALS_JSON in the google-play-internal GitHub environment.")
    credentials = Credentials.from_service_account_info(json.loads(raw), scopes=[SCOPE])
    with AuthorizedSession(credentials) as session:
        publish(session, Path(sys.argv[1]), int(sys.argv[2]))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # No provider payloads or secrets in logs, including parsing exceptions.
        print("Publishing failed:", str(exc) if type(exc) is RuntimeError else type(exc).__name__, file=sys.stderr)
        sys.exit(1)
