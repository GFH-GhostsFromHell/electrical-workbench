#!/usr/bin/env bash
# Starts the packaged server with the settings in Dockerfile.portal and a throwaway database, then opens the conduit planner
# as each kind of account. Catches a planner that is listed in the apps but switched off, and raw server error pages.
set -euo pipefail
jar="$(realpath "$1")"; docker="$(cd "$(dirname "$0")/.." && pwd)/Dockerfile.portal"; work="$(mktemp -d)"; base=http://127.0.0.1:18081
while IFS= read -r setting; do export "${setting?}"; echo "Live setting: $setting"; done < <(sed -n 's/^ENV \(EWB_[A-Z_]*=.*\)$/\1/p' "$docker")
export SERVER_ADDRESS=127.0.0.1 SERVER_PORT=18081 SPRING_DATASOURCE_URL="jdbc:h2:mem:planner;DB_CLOSE_DELAY=-1;MODE=PostgreSQL" CLIENT_USERNAME=plannerqa ADMIN_USERNAME=planneradmin
CLIENT_PASSWORD="$(openssl rand -hex 16)"; ADMIN_PASSWORD="$(openssl rand -hex 16)"; export CLIENT_PASSWORD ADMIN_PASSWORD
cd "$work"; java -jar "$jar" > server.log 2>&1 & server=$!; trap 'kill $server 2>/dev/null || true' EXIT
for _ in $(seq 1 90); do curl -fs "$base/actuator/health" >/dev/null 2>&1 && break; kill -0 $server 2>/dev/null || { tail -40 "$work/server.log"; echo "::error::The server did not start"; exit 1; }; sleep 1; done
fail() { echo "::error::$1"; head -c 600 "$work/body" || true; exit 1; }
page() { curl -s -o "$work/body" -w '%{http_code}' -H 'Accept: text/html' "$@"; }
person=(-u "$CLIENT_USERNAME:$CLIENT_PASSWORD"); admin=(-u "$ADMIN_USERNAME:$ADMIN_PASSWORD")
clear_words() { if grep -qi whitelabel "$work/body"; then fail "$1 shows the raw server error page"; fi; grep -q "$2" "$work/body" || fail "$1 does not explain itself"; }
code=$(page "${person[@]}" "$base/installation-route.html"); [ "$code" = 403 ] || fail "Tier 1 should be refused, got $code"; clear_words "A refused planner" 'Your account cannot open this page'
code=$(page "${person[@]}" "$base/no-such-page.html"); [ "$code" = 404 ] || fail "A missing page gave $code"; clear_words "A missing page" 'This page is not available'
code=$(curl -s -o "$work/body" -w '%{http_code}' "${admin[@]}" -X PUT -H 'Content-Type: application/json' -d '{"subscriptionTier":"TIER_4"}' "$base/api/admin/users/$CLIENT_USERNAME/tier"); [ "$code" = 200 ] || fail "Could not set the test account to Tier 4: $code"
code=$(page "${person[@]}" "$base/installation-route.html"); [ "$code" = 200 ] || fail "Tier 4 could not open the planner: $code"; grep -q 'Plan a Conduit Run' "$work/body" || fail "The planner page is wrong"; grep -q 'data-revit-sample="disabled"' "$work/body" || fail "The Autodesk sample must stay off"
for file in installation-route.js installation-route.css installation-route/pdfjs/pdf.mjs; do code=$(curl -s -o "$work/body" -w '%{http_code}' "${person[@]}" "$base/$file"); [ "$code" = 200 ] || fail "$file gave $code"; done
request='{"geometry":{"columns":40,"rows":40,"stepM":0.25,"start":{"x":4,"y":10},"end":{"x":24,"y":10},"obstacles":[],"clearanceM":0.05,"racewayWidthM":0.01,"kind":"CONDUIT"},"walls":[],"conduits":[{"label":"Example","quantity":2,"outsideDiameterM":0.025,"stockLengthM":3.048,"maxSupportSpacingM":1.5,"maxEndDistanceM":0.3}],"edgeGapM":0.025,"dimensionsConfirmed":true}'
code=$(curl -s -o "$work/body" -w '%{http_code}' "${person[@]}" -H 'Content-Type: application/json' -d "$request" "$base/api/installation-route/revit-draft"); [ "$code" = 200 ] || fail "Planning a route gave $code"; grep -q '"options":\[{' "$work/body" || fail "No route came back"
echo "Planner checks passed: refused below Tier 4 in plain words, opens and plans a route on Tier 4, Autodesk sample off."
