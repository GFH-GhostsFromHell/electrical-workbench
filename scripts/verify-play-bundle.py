"""Verify the final bundle manifest and the local resources used by Play worksheets."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
import zipfile


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script" and "src" in attrs:
            self.paths.add(attrs["src"])
        if tag == "link" and "stylesheet" in attrs.get("rel", "").split():
            self.paths.add(attrs["href"])


def verify(bundle, manifest, version_code, sandbox=False):
    android = "{http://schemas.android.com/apk/res/android}"
    root = ET.parse(manifest).getroot()
    assert root.get("package") == "com.gfh.electricalworkbench", "Wrong package"
    assert root.get(android + "versionCode") == version_code, "Unexpected version code"
    assert int(root.find("uses-sdk").get(android + "targetSdkVersion")) >= 36
    app = root.find("application")
    assert app.get(android + "allowBackup") == "false", "Play backup enabled"
    markers = [n for n in app.findall("meta-data") if n.get(android + "name") == "com.gfh.electricalworkbench.PLAY_BILLING_SANDBOX"]
    assert len(markers) == 1, "Missing billing environment marker"
    assert markers[0].get(android + "value") == ("true" if sandbox else "false"), "Wrong billing environment"
    assert app.get(android + "label") == ("Electrical Workbench TEST" if sandbox else "Electrical Workbench"), "Wrong application label"
    for element in root:
        if element.tag.startswith("uses-permission"):
            assert element.get(android + "name") not in {
                "android.permission.REQUEST_INSTALL_PACKAGES", "android.permission.INSTALL_PACKAGES"
            }, "Installer permission in Play bundle"

    activity = Path(__file__).resolve().parents[1] / "android-client/app/src/main/java/com/gfh/electricalworkbench/MobileWorkbenchActivity.kt"
    paths = re.search(r'val PLAY_LOCAL_WEB_PATHS = setOf\(([^)]+)\)', activity.read_text())
    pages = re.findall(r'"/([^"]+\.html)"', paths.group(1))
    assert pages, "No Play worksheets found"
    with zipfile.ZipFile(bundle) as archive:
        assert "base/assets/app-output.js" in archive.namelist(), "Worksheet save and print file missing"
        for page in pages:
            parser = Resources()
            parser.feed(archive.read("base/assets/" + page).decode("utf-8"))
            for reference in parser.paths:
                url = urlsplit(reference)
                assert not url.netloc and not url.scheme, f"{page}: remote dependency {reference}"
                assert "base/assets/" + url.path.lstrip("/") in archive.namelist(), f"{page}: missing {reference}"
    print(f"Verified package, version code, target, permissions and local resources for {len(pages)} worksheets.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("bundle")
    parser.add_argument("manifest")
    parser.add_argument("version_code")
    parser.add_argument("--sandbox", action="store_true")
    args = parser.parse_args()
    verify(args.bundle, args.manifest, args.version_code, args.sandbox)
