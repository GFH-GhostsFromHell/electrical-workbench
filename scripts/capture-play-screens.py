"""Capture real emulator screens from a locally installed Play bundle."""
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET


def adb(*args):
    return subprocess.check_output(["adb", *args])


def find_text(label):
    for _ in range(12):
        adb("shell", "uiautomator", "dump", "/sdcard/window.xml")
        tree = ET.fromstring(adb("exec-out", "cat", "/sdcard/window.xml"))
        for node in tree.iter("node"):
            if node.get("package") == "com.gfh.electricalworkbench" and node.get("text") == label:
                return [int(n) for n in re.findall(r"\d+", node.get("bounds"))]
        time.sleep(1)
    raise RuntimeError(f"Expected on-screen text {label!r}")


def capture(path):
    data = adb("exec-out", "screencap", "-p")
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RuntimeError("Emulator did not return a PNG")
    path.write_bytes(data)


out = Path("play-screens")
out.mkdir(exist_ok=True)
package = "com.gfh.electricalworkbench"
for device, size, density in [("phone", "1080x1920", "420"), ("tablet", "1600x2560", "280")]:
    adb("shell", "am", "force-stop", package)
    adb("shell", "wm", "size", size)
    adb("shell", "wm", "density", density)
    adb("shell", "am", "start", "-W", "-n", package + "/.UpdateGateActivity")
    bounds = find_text("Sign in")
    capture(out / f"{device}-account-access.png")
    x1, y1, x2, y2 = bounds
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))
    find_text("Password")
    capture(out / f"{device}-sign-in.png")
