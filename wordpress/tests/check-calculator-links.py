"""Validate editorial links against the canonical calculator workspace in this repository."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[2]
theme = (root / "wordpress/themes/electrical-workbench-savoy/functions.php").read_text()
portal = (root / "portal/src/main/resources/static/calculators.html").read_text()
source = re.search(r"const sections=\[(.*?)\];", portal, re.S)
links = re.search(r"\$calculator_sections = array\((.*?)\);", theme, re.S)
assert source is not None and links is not None, "Cannot locate section maps"
available = set(re.findall(r"\['(s\d+)'", source.group(1)))
requested = re.findall(r"'(s\d+)'\s*=>", links.group(1))
assert len(requested) == len(set(requested)) >= 6, requested
assert set(requested) <= available, set(requested) - available
assert "https://electricalworkbench.ca/calculators.html?section=" in theme
assert "params.get('section')" in portal
print(f"Verified {len(requested)} editorial links against existing web calculator sections.")
