#!/usr/bin/env python3
"""Inventory encryption-related source and linked libraries; not a legal certification."""
from pathlib import Path
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
paths = list((root / "ios-client/ElectricalWorkbench").rglob("*.swift"))
paths += list((root / "ios-client/GeneratedWorksheets").glob("*.js"))
paths += list((root / "ios-client/GeneratedWorksheets").glob("*.html"))
pattern = re.compile(r"\b(?:CryptoKit|CommonCrypto|Security|SecItem\w+|SecKey\w+|URLSession\w*|WKWebView|StoreKit|CryptoJS|OpenSSL|BoringSSL|libsodium|AES(?:GCM|CBC)?|RSA|ChaCha\w*|SHA(?:256|512)?|HMAC|PBKDF2|encrypt\w*|decrypt\w*|crypto\.subtle|subtle\.|WebCrypto|base64EncodedString|https://)\b", re.I)
imports = set()
print("Source inventory:", len(paths), "Swift and bundled worksheet files")
for path in sorted(paths):
    for i, line in enumerate(path.read_text(errors="replace").splitlines(), 1):
        match = re.match(r"^\s*import\s+(\w+)", line)
        if match:
            imports.add(match[1])
        terms = sorted(set(m.group() for m in pattern.finditer(line)))
        if terms:
            print(f"{path.relative_to(root)}:{i}: {', '.join(terms)}")
print("\nSwift imports:", ", ".join(sorted(imports)))
for path in (root / "ios-client").rglob("Package.resolved"):
    print("Swift dependency lock:", path.relative_to(root))
    print(path.read_text(errors="replace"))
print("\nProject specification:")
project = root / "ios-client/project.yml"
print(project.read_text())
if len(sys.argv) > 1:
    executable = Path(sys.argv[1]) / "ElectricalWorkbench"
    print("\nLinked libraries of simulator executable (not final device IPA):", flush=True)
    subprocess.run(["otool", "-L", str(executable)], check=True)
print("\nManual review required: distinguish operating-system crypto, server-side code, encoding, math and non-exempt app encryption. This inventory cannot certify export compliance.")
