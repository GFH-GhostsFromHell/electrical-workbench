"""Check source package structure without downloading commercial inputs."""
from pathlib import Path
import re
import sys
import zipfile
import tempfile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tools"))
from package_editorial import PACKAGES, build_packages

theme, plugin = (p[0] for p in PACKAGES)
assert re.search(r"^Template:\s*savoy\s*$", (theme / "style.css").read_text(), re.M)
assert "Plugin Name: Electrical Workbench Technical Library" in (plugin / "ewb-technical-library.php").read_text()
with tempfile.TemporaryDirectory() as temp:
    archives = build_packages(Path(temp))
    for (directory, allowed), archive in zip(PACKAGES, archives):
        with zipfile.ZipFile(archive) as z:
            assert z.testzip() is None
            assert set(z.namelist()) == {directory.name + "/" + p for p in allowed}
    try:
        build_packages(Path(temp))
    except FileExistsError:
        pass
    else:
        raise AssertionError("Packaging must refuse to overwrite an existing archive")
print("Both original-only installable archive layouts passed.")
