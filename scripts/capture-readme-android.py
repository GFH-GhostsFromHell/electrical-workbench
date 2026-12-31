"""The Android pictures in README.md: the real app on an emulator, signed in to a throwaway local server.

Needs an emulator, the playQa build and the server that .github/workflows/capture-readme-screenshots.yml starts.
A screen that cannot be reached is reported and the others are still taken.
"""
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.gfh.electricalworkbench.playqa"
ACTIVITY = PACKAGE + "/com.gfh.electricalworkbench.UpdateGateActivity"
OUT = Path("docs/screenshots/android")
OUT.mkdir(parents=True, exist_ok=True)


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=60)


def nodes():
    for attempt in range(10):
        try:
            adb("shell", "rm", "-f", "/sdcard/readme.xml")
            adb("shell", "uiautomator", "dump", "/sdcard/readme.xml")
            return [n for n in ET.fromstring(adb("exec-out", "cat", "/sdcard/readme.xml")).iter("node") if n.get("package") == PACKAGE]
        except (ET.ParseError, subprocess.CalledProcessError):
            time.sleep(1)
    raise RuntimeError("Android described no window")


def find(label, attempts=25):
    for _ in range(attempts):
        for node in nodes():
            if label in ((node.get("text") or ""), (node.get("content-desc") or "")):
                return node
        time.sleep(1)
    raise RuntimeError("Not on screen: " + label)  # never print the whole screen: it can hold the password


def tap(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def back():
    adb("shell", "input", "keyevent", "4")


def capture(name):
    time.sleep(2)
    data = adb("exec-out", "screencap", "-p")
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RuntimeError("Not a PNG")
    (OUT / (name + ".png")).write_bytes(data)
    print("Saved", name)


def demo(command, **extra):
    adb("shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", command,
        *[part for key, value in extra.items() for part in ("-e", key, value)])


def launch():
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "am", "start", "-W", "-n", ACTIVITY)


adb("shell", "wm", "size", "1080x1920")
adb("shell", "wm", "density", "420")
adb("shell", "settings", "put", "global", "sysui_demo_allowed", "1")
demo("enter")
demo("clock", hhmm="0900")
demo("battery", level="100", plugged="false")
demo("notifications", visible="false")

launch()
tap(find("Sign in"))
find("Password")
capture("sign-in")
tap([n for n in nodes() if n.get("class") == "android.widget.EditText"][0])
adb("shell", "input", "text", os.environ["SAMPLE_USER"])
back()
time.sleep(1)
tap(next(n for n in nodes() if n.get("class") == "android.widget.EditText" and n.get("password") == "true"))
adb("shell", "input", "text", os.environ["SAMPLE_PASSWORD"])
back()
time.sleep(1)
tap(find("Sign in to Workbench"))
find("Share which tools you use?")
tap(find("No"))
find("Ready for the job?")

failed = []


def screen(name, steps):
    try:
        launch()
        find("Ready for the job?")
        steps()
        capture(name)
    except Exception as error:  # noqa: BLE001 - say which one, then take the rest
        failed.append(name)
        print("::warning::Android picture", name, "was not taken:", error)


def scroll_tap(start):
    """Tap the first thing on screen whose words begin like this, scrolling down to it above the bottom bar. Pages also list what is off screen."""
    for _ in range(12):
        for node in nodes():
            words = (node.get("text") or "") + (node.get("content-desc") or "")
            x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
            if words.startswith(start) and x2 > x1 and y2 - y1 > 20 and 250 < (y1 + y2) // 2 < 1540:
                return tap(node)
        adb("shell", "input", "swipe", "540", "1300", "540", "800", "500")
        time.sleep(1)
    raise RuntimeError("Not found by scrolling: " + start)


def bend():
    scroll_tap("Bend conduit")
    find("What are you bending?")
    scroll_tap("Obstruction offset · far bend critical")
    time.sleep(3)


def opened(label, wait=6):
    scroll_tap(label)
    time.sleep(wait)


screen("home", lambda: None)
screen("tools", lambda: (tap(find("Tools")), find("Quick tools")))
screen("conduit-bending", bend)
screen("circuit", lambda: opened("Size a circuit"))
screen("conduit-fill", lambda: opened("Conduit fill"))
screen("troubleshooting", lambda: opened("Troubleshoot equipment"))
screen("safety", lambda: (tap(find("Safety")), time.sleep(3)))
demo("exit")
sys.exit(1 if len(failed) > 3 else 0)
