"""Capture real emulator screens from a locally installed Play bundle."""
from pathlib import Path
import re
import subprocess
import time
import xml.etree.ElementTree as ET


def adb(*args):
    return subprocess.check_output(["adb", *args])


def text_bounds():
    adb("shell", "uiautomator", "dump", "/sdcard/window.xml")
    tree = ET.fromstring(adb("exec-out", "cat", "/sdcard/window.xml"))
    return {
        node.get("text"): [int(n) for n in re.findall(r"\d+", node.get("bounds"))]
        for node in tree.iter("node")
        if node.get("package") == "com.gfh.electricalworkbench" and node.get("text")
    }


def find_text(label):
    for _ in range(12):
        bounds = text_bounds()
        if label in bounds:
            return bounds[label]
        time.sleep(1)
    raise RuntimeError(f"Expected on-screen text {label!r}")


def check_compact_login(size):
    """All actions must fit simultaneously; swiping must not shift the sign-in form."""
    required = {
        "Electrical Workbench", "Built for the Canadian Electrical Code",
        "Username", "Password", "Sign in", "Sign in to Workbench", "Continue with Google", "Create account", "Verify email",
        "Reset password", "Find username",
        "Sign in once online for offline access. Sign out on shared devices.",
    }
    width, height = (int(n) for n in size.split("x"))
    for _ in range(12):
        before = text_bounds()
        if required <= before.keys():
            break
        time.sleep(1)
    else:
        raise RuntimeError(f"Login content missing at {size}: {required - before.keys()}")
    for label in required:
        x1, y1, x2, y2 = before[label]
        assert 0 <= x1 < x2 <= width and 0 <= y1 < y2 <= height, (size, label, before[label])
    assert any(label.startswith("Cloud ") or label == "Checking cloud…" for label in before), (size, "missing cloud status")
    adb("shell", "input", "swipe", str(width // 2), str(height * 3 // 4),
        str(width // 2), str(height // 4), "450")
    time.sleep(1)
    after = text_bounds()
    for label in required:
        assert after.get(label) == before[label], (size, "login scrolled", label, before[label], after.get(label))



def capture(path):
    data = adb("exec-out", "screencap", "-p")
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RuntimeError("Emulator did not return a PNG")
    path.write_bytes(data)


out = Path("play-screens")
out.mkdir(exist_ok=True)
package = "com.gfh.electricalworkbench"
# Keep the original phone/tablet evidence and check common phone widths as well.
# At 320 dpi, these four portrait geometries correspond to 320, 360, 390 and 430 dp.
for device, size, density in [
    ("phone", "1080x1920", "420"),
    ("phone-320dp", "640x1280", "320"),
    ("phone-360dp", "720x1600", "320"),
    ("phone-390dp", "780x1688", "320"),
    ("phone-430dp", "860x1864", "320"),
    ("tablet", "1600x2560", "280"),
]:
    adb("shell", "am", "force-stop", package)
    adb("shell", "wm", "size", size)
    adb("shell", "wm", "density", density)
    adb("shell", "am", "start", "-W", "-n", package + "/.UpdateGateActivity")
    bounds = find_text("Sign in")
    capture(out / f"{device}-account-access.png")
    x1, y1, x2, y2 = bounds
    adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))
    find_text("Password")
    check_compact_login(size)
    capture(out / f"{device}-sign-in.png")
