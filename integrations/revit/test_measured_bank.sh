#!/usr/bin/env bash
# Local dependency-free regression test. No APS calls or customer data.
set -euo pipefail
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
java -cp "$scratch" com.example.remoteportal.service.RevitRouteDraftPlannerSelfTest "$scratch/automatic-hallway-route.json"
java -cp "$scratch" com.example.remoteportal.service.RevitRouteDraftPlannerSelfTest --native-example "$scratch/native-hallway-route.json"
cmp "$scratch/automatic-hallway-route.json" "$root/integrations/revit/examples/automatic-hallway-route.json"
cmp "$scratch/native-hallway-route.json" "$root/integrations/revit/examples/native-hallway-route.json"
echo "Both Revit fixtures match regenerated measured-grid output."
