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
OUT = Path("play-store-screens")
OUT.mkdir(exist_ok=True)


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=45)


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/playqa.xml")
    return list(ET.fromstring(adb("exec-out", "cat", "/sdcard/playqa.xml")).iter("node"))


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
time.sleep(1)
capture("01-sign-in")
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
tap(scroll_to("Sign in to Electrical Workbench"))
find("Ready for the job?")
capture("02-dashboard")

def home():
    launch()
    find("Ready for the job?")
    time.sleep(1)

def visible(label, attempts=3):
    for _ in range(attempts):
        for n in nodes():
            if n.get("package") != PACKAGE: continue
            text = (n.get("text") or "") + " " + (n.get("content-desc") or "")
            if label.lower() not in text.lower(): continue
            bounds = list(map(int, re.findall(r"\\d+", n.get("bounds") or "")))
            if len(bounds)==4 and bounds[2]>bounds[0] and bounds[3]>bounds[1] and 100 < (bounds[1]+bounds[3])/2 < 1810:
                return n
        time.sleep(0.5)
    raise RuntimeError("No visible matching label: "+label)

def seek(label, limit=18):
    for _ in range(limit):
        try: return visible(label,1)
        except RuntimeError:
            adb("shell","input","swipe","520","1480","520","600","450")
            time.sleep(0.5)
    raise RuntimeError("Could not reach "+label)

def open_tool(query,label):
    home()
    tap(seek("Find any electrical tool"))
    field=seek("Search tools by job or calculation")
    tap(field)
    adb("shell","input","text",query.replace(" ","%s"))
    adb("shell","input","keyevent","4")
    time.sleep(1)
    tap(seek(label))
    time.sleep(2)

def capture_bender():
    home()
    tap(seek("Bend conduit"))
    time.sleep(2)
    tap(seek("Advanced · multiple bends"))
    tap(seek("Try offset + 90° example"))
    tap(seek("3D · rotate conduit"))
    time.sleep(2)
    capture("04-bender-3d")
    seek("Floor-bend setup")
    time.sleep(1)
    capture("05-bender-shoe")

def capture_directory():
    home()
    tap(seek("Find any electrical tool"))
    time.sleep(1)
    capture("03-tool-finder")

def capture_circuit():
    home()
    tap(seek("Size a circuit"))
    time.sleep(2)
    capture("06-circuit-sizing")

def capture_pullbox():
    open_tool("Pull Box","Pull Box Dimensions")
    capture("07-pull-box")
    try:
        tap(seek("3D",8))
        time.sleep(2)
        capture("08-pull-box-3d")
    except RuntimeError: pass

def capture_study():
    home()
    tap(seek("Study"))
    time.sleep(2)
    capture("09-study")

for title,task in [("directory",capture_directory),("bender",capture_bender),("circuit",capture_circuit),("pullbox",capture_pullbox),("study",capture_study)]:
    try: task()
    except Exception as exc: print("Capture skipped:",title,type(exc).__name__,str(exc))
print("Captured",len(list(OUT.glob("*.png"))),"screenshots of the isolated Android QA app.")
