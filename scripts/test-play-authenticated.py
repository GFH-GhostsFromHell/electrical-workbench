"""Exercise Play UI against a disposable local portal, never customer accounts."""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import time
import urllib.request
import xml.etree.ElementTree as ET

PACKAGE = "com.gfh.electricalworkbench.playqa"
ACTIVITY = PACKAGE + "/com.gfh.electricalworkbench.UpdateGateActivity"
OUT = Path("play-qa-evidence")
OUT.mkdir(exist_ok=True)


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=45)


def nodes():
    # Between two screens Android has no window to describe, and the dump holds no XML. Ask again, then fail.
    for attempt in range(10):
        adb("shell", "rm", "-f", "/sdcard/playqa.xml")
        adb("shell", "uiautomator", "dump", "/sdcard/playqa.xml")
        try:
            return list(ET.fromstring(adb("exec-out", "cat", "/sdcard/playqa.xml")).iter("node"))
        except (ET.ParseError, subprocess.CalledProcessError):
            if attempt == 9:
                raise
            time.sleep(1)


def find(label, attempts=30):
    for _ in range(attempts):
        for node in nodes():
            if node.get("package") != PACKAGE:
                continue
            if any((node.get(k) or "") == label for k in ("text", "content-desc")):
                return node
        time.sleep(1)
    # Do not print UI hierarchies: they may contain the disposable credentials.
    raise RuntimeError("Missing expected UI: " + label)


def tap(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))


def capture(name):
    data = adb("exec-out", "screencap", "-p")
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RuntimeError("Screenshot is not PNG")
    (OUT / (name + ".png")).write_bytes(data)


def scroll_to(label):
    for _ in range(8):
        try:
            return find(label, attempts=1)
        except RuntimeError:
            adb("shell", "input", "swipe", "500", "1550", "500", "360", "450")
            time.sleep(0.6)
    raise RuntimeError("Could not scroll to " + label)


def launch():
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)


adb("shell", "wm", "size", "1080x1920")
adb("shell", "wm", "density", "420")
launch()
tap(find("Sign in"))
find("Password")
fields = [n for n in nodes() if n.get("package") == PACKAGE
          and n.get("class") == "android.widget.EditText"]
if len(fields) != 2:
    raise RuntimeError("Expected exactly two native sign-in fields")
tap(fields[0])
adb("shell", "input", "text", os.environ["PLAY_QA_USER"])
# The keyboard resizes the scrollable Compose login form, sometimes hiding
# Password from UIAutomator. Dismiss it and locate a fresh editable node.
adb("shell", "input", "keyevent", "4")
time.sleep(1)
for _ in range(12):
    password_fields = [n for n in nodes() if n.get("package") == PACKAGE
                       and n.get("class") == "android.widget.EditText"
                       and n.get("password") == "true"]
    if len(password_fields) == 1:
        break
    adb("shell", "input", "swipe", "520", "1380", "520", "570", "350")
    time.sleep(0.5)
else:
    raise RuntimeError("Password input not visible after dismissing keyboard")
tap(password_fields[0])
adb("shell", "input", "text", os.environ["PLAY_QA_PASSWORD"])
adb("shell", "input", "keyevent", "4")
time.sleep(1)
# The submit label is distinct from the page heading and must already be visible.
tap(find("Sign in to Workbench"))
# Asked once, after the first sign-in. Every later launch below must go straight to the home screen.
find("Share which tools you use?")
capture("00-usage-question")
tap(find("No"))
find("Ready for the job?")
capture("authenticated-home")
tap(find("AI Assist"))
find("Electrical Assistant (rules-based preview)")
capture("ai-assist-hub")
tap(find("Ask ChatGPT"))
scroll_to("Continue with ChatGPT")
capture("ai-assist-chatgpt-authorization")
# Never launch real provider sign-in or issue a model request in CI.
adb("shell", "input", "keyevent", "4")
find("Electrical Assistant (rules-based preview)")
tap(find("Back to Quick Tools"))
find("Ready for the job?")

# The staging portal is an isolated loopback instance. Verify its authenticated
# deterministic endpoint without relaxing the Android production HTTPS check.
pair = os.environ["PLAY_QA_USER"] + ":" + os.environ["PLAY_QA_PASSWORD"]
header = "Basic " + base64.b64encode(pair.encode()).decode()
request = urllib.request.Request(
    "http://127.0.0.1:18080/api/chatgpt/assistant-preview",
    data=json.dumps({"task": "I need conduit box offset"}).encode(),
    headers={"Authorization": header, "Content-Type": "application/json", "Accept": "application/json"},
    method="POST",
)
with urllib.request.urlopen(request, timeout=20) as response:
    preview = json.load(response)
assert preview["mode"] == "rules-preview"
assert any(item["toolId"] == "conduit-marks" and item["path"] == "/bend-calcs.html"
           for item in preview["suggestions"]), "Missing allowed bender suggestion"
tap(find("Bend conduit"))
find("What are you bending?")
capture("conduit-worksheet")
adb("shell", "input", "keyevent", "4")
find("Ready for the job?")


def open_tool(word, title, headings, name, size=None, density="420"):
    """Search for a tool, open its packaged worksheet and keep a picture of the real screen."""
    if size:
        adb("shell", "wm", "size", size)
        adb("shell", "wm", "density", density)
        time.sleep(2)
        launch()
        find("Ready for the job?")
    tap(find("Tools"))
    find("Quick tools")
    tap(next(n for n in nodes() if n.get("package") == PACKAGE and n.get("class") == "android.widget.EditText"))
    adb("shell", "input", "text", word)
    adb("shell", "input", "keyevent", "4")
    time.sleep(1)
    tap(scroll_to(title))
    for _ in range(30):
        if any((n.get("text") or "") in headings for n in nodes()):
            break
        time.sleep(1)
    else:
        raise RuntimeError("Worksheet did not open: " + title)
    time.sleep(1)
    capture(name)
    launch()
    find("Ready for the job?")


open_tool("burial", "Underground Burial Depth \u00b7 LV & HV", ("Underground burial depth", "Underground Burial Depth"), "tool-burial-depth")
open_tool("softstarter", "Motor Starter & Drive Selector", ("Pick a motor starter or drive", "Pick the right motor starting method"), "tool-motor-starter")
open_tool("unistrut", "3D Strut Rack Builder", ("Strut rack for panels and disconnects",), "tool-strut-rack")
open_tool("generac", "Standby Generator & ATS", ("Standby Generator & ATS",), "tool-generator")
open_tool("burial", "Underground Burial Depth \u00b7 LV & HV", ("Underground burial depth", "Underground Burial Depth"), "tool-burial-depth-tablet", "1600x2560", "320")
adb("shell", "wm", "size", "1080x1920")
adb("shell", "wm", "density", "420")
time.sleep(2)
launch()
find("Ready for the job?")

# Remove the sole route to the disposable server; restart and exercise the
# locally stored session and worksheet without access to the account API.
adb("reverse", "--remove", "tcp:18080")
launch()
find("Ready for the job?")
tap(find("Bend conduit"))
find("What are you bending?")
capture("offline-worksheet")
adb("shell", "input", "keyevent", "4")
adb("reverse", "tcp:18080", "tcp:18080")
find("Ready for the job?")
tap(find("Profile"))
tap(scroll_to("Request account deletion"))
find("Request account deletion?")
tap(find("Submit request"))
find("Deletion request recorded. Processing is pending.")
capture("deletion-request-recorded")

# Verify actual persistence via the isolated admin endpoint. No customer
# credentials or provider tokens exist in this job.
pair = os.environ["PLAY_QA_ADMIN"] + ":" + os.environ["PLAY_QA_ADMIN_PASSWORD"]
header = "Basic " + base64.b64encode(pair.encode()).decode()
request = urllib.request.Request(
    "http://127.0.0.1:18080/api/admin/account-deletion-requests",
    headers={"Authorization": header, "Accept": "application/json"},
)
with urllib.request.urlopen(request, timeout=10) as response:
    rows = json.load(response)
if len(rows) != 1 or rows[0].get("username", rows[0].get("USERNAME")) != os.environ["PLAY_QA_USER"]:
    raise RuntimeError("Deletion request not persisted for disposable account")
tap(scroll_to("Sign out"))
find("Username")
find("Password")
print("Authenticated Play UI, bundled worksheet, offline restart, deletion intake and sign-out passed against disposable data.")
