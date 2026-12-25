#!/usr/bin/env bash
# Reproducible synthetic field example using the actual measured-bank engine.
# No credentials, remote calls, customer files, or external dependencies.
set -euo pipefail
if [[ $# -ne 1 ]]; then
    echo "Usage: $0 <output.json>" >&2
    exit 2
fi
root="$(cd "$(dirname "$0")/../.." && pwd)"
scratch="$(mktemp -d)"
trap 'rm -rf -- "$scratch"' EXIT
service="$root/portal/src/main/java/com/example/remoteportal/service"
test_dir="$root/portal/src/test/java/com/example/remoteportal/service"
if command -v javac >/dev/null; then
    compiler=(javac)
else
    compiler=(java -m jdk.compiler/com.sun.tools.javac.Main)
fi
"${compiler[@]}" -d "$scratch" "$service/InstallationRoutePlanner.java" "$service/BankRouteSearch.java" \
    "$service/RevitRouteDraftPlanner.java" "$test_dir/RevitRouteDraftPlannerSelfTest.java"
java -cp "$scratch" com.example.remoteportal.service.RevitRouteDraftPlannerSelfTest --walkdown-example "$1"
