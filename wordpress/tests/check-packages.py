"""Check source package structure without downloading commercial inputs."""
from pathlib import Path
import re
import zipfile
import tempfile

root = Path(__file__).resolve().parents[1]
theme = root / "themes" / "electrical-workbench-savoy"
plugin = root / "plugins" / "ewb-technical-library"
assert re.search(r"^Template:\s*savoy\s*$", (theme / "style.css").read_text(), re.M)
assert "Plugin Name: Electrical Workbench Technical Library" in (plugin / "ewb-technical-library.php").read_text()
for directory, allowed in ((theme, {"style.css", "functions.php"}), (plugin, {"ewb-technical-library.php", "includes/drive-source.php", "includes/library-view.php"})):
    paths = [p for p in directory.rglob("*") if p.is_file()]
    actual = {p.relative_to(directory).as_posix() for p in paths}
    assert actual == allowed, (directory.name, actual)
    with tempfile.TemporaryDirectory() as temp:
        archive = Path(temp) / (directory.name + ".zip")
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
            for p in paths:
                z.write(p, (Path(directory.name) / p.relative_to(directory)).as_posix())
        with zipfile.ZipFile(archive) as z:
            assert z.testzip() is None
            assert set(z.namelist()) == {directory.name + "/" + p for p in allowed}
print("Both original-only installable archive layouts passed.")
