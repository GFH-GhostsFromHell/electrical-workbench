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
data() { curl -s -o "$work/body" -w '%{http_code}' "$@"; }
page() { curl -s -o "$work/body" -w '%{http_code}' -H 'Accept: text/html' "$@"; }
person=(-u "$CLIENT_USERNAME:$CLIENT_PASSWORD"); admin=(-u "$ADMIN_USERNAME:$ADMIN_PASSWORD")
clear_words() { if grep -qi whitelabel "$work/body"; then fail "$1 shows the raw server error page"; fi; grep -q "$2" "$work/body" || fail "$1 does not explain itself"; }
code=$(page "${person[@]}" "$base/installation-route.html"); [ "$code" = 403 ] || fail "Tier 1 should be refused, got $code"; clear_words "A refused planner" 'Your account cannot open this page'
code=$(page "${person[@]}" "$base/no-such-page.html"); [ "$code" = 404 ] || fail "A missing page gave $code"; clear_words "A missing page" 'This page is not available'
for closed in enterprise-system-designer.html api/enterprise/field/designer-access api/enterprise/field/csrf "api/enterprise/field/design-revision?project=QA&design=Main&revision=1"; do code=$(data "${person[@]}" "$base/$closed"); [ "$code" = 403 ] || fail "Tier 1 should be refused $closed, got $code"; done
code=$(curl -s -o "$work/body" -w '%{http_code}' "${admin[@]}" -X PUT -H 'Content-Type: application/json' -d '{"subscriptionTier":"TIER_4"}' "$base/api/admin/users/$CLIENT_USERNAME/tier"); [ "$code" = 200 ] || fail "Could not set the test account to Tier 4: $code"
for again in 2 3; do code=$(data "${admin[@]}" "$base/api/admin/users"); [ "$code" = 200 ] || fail "Admin sign-in number $again was refused: $code"; done
code=$(data -u "$ADMIN_USERNAME:wrong" "$base/api/admin/users"); [ "$code" = 401 ] || fail "A wrong admin password gave $code"
code=$(data "${person[@]}" "$base/api/admin/users"); [ "$code" != 200 ] || fail "A customer account opened the admin list"
code=$(page "${person[@]}" "$base/installation-route.html"); [ "$code" = 200 ] || fail "Tier 4 could not open the planner: $code"; grep -q 'Plan a Conduit Run' "$work/body" || fail "The planner page is wrong"; grep -q 'data-revit-sample="disabled"' "$work/body" || fail "The Autodesk sample must stay off"
for file in installation-route.js installation-route.css installation-route/pdfjs/pdf.mjs; do code=$(curl -s -o "$work/body" -w '%{http_code}' "${person[@]}" "$base/$file"); [ "$code" = 200 ] || fail "$file gave $code"; done
request='{"geometry":{"columns":40,"rows":40,"stepM":0.25,"start":{"x":4,"y":10},"end":{"x":24,"y":10},"obstacles":[],"clearanceM":0.05,"racewayWidthM":0.01,"kind":"CONDUIT"},"walls":[],"conduits":[{"label":"Example","quantity":2,"outsideDiameterM":0.025,"stockLengthM":3.048,"maxSupportSpacingM":1.5,"maxEndDistanceM":0.3}],"edgeGapM":0.025,"dimensionsConfirmed":true}'
code=$(curl -s -o "$work/body" -w '%{http_code}' "${person[@]}" -H 'Content-Type: application/json' -d "$request" "$base/api/installation-route/revit-draft"); [ "$code" = 200 ] || fail "Planning a route gave $code"; grep -q '"options":\[{' "$work/body" || fail "No route came back"
# The system designer: Tier 4 only, saves and reopens a design. Crew and field records stay on the separate beta list.
jar_cookies="$work/cookies"
code=$(page "${person[@]}" "$base/enterprise-system-designer.html"); [ "$code" = 200 ] || fail "Tier 4 could not open the system designer: $code"; grep -q 'Electrical System Designer' "$work/body" || fail "The system designer page is wrong"
code=$(data "${person[@]}" "$base/api/enterprise/field/designer-access"); [ "$code" = 200 ] || fail "Designer access gave $code"; grep -q '"fieldOperations":false' "$work/body" || fail "Field Operations should still be on its beta list"
for closed in field-operations.html api/enterprise/field/context api/enterprise/field/tasks "api/enterprise/field/exchange?project=QA"; do code=$(data "${person[@]}" "$base/$closed"); [ "$code" = 403 ] || fail "$closed should stay closed, got $code"; done
design='{"project":"QA","design":"Main","baseRevision":0,"note":"First","model":{"schema":1,"nodes":[{"id":"s","parent":null,"type":"source","label":"Supply","voltage":600,"phase":3}]}}'
code=$(curl -s -o "$work/body" -w '%{http_code}' "${person[@]}" -H 'Content-Type: application/json' -d "$design" "$base/api/enterprise/field/design-revisions"); case "$code" in 401|403) ;; *) fail "Saving without the safety token should be refused, got $code";; esac # The next save only works if nothing was stored here.
code=$(curl -s -c "$jar_cookies" -o "$work/body" -w '%{http_code}' "${person[@]}" "$base/api/enterprise/field/csrf"); [ "$code" = 200 ] || fail "The safety token gave $code"
token=$(sed -n 's/.*"token":"\([^"]*\)".*/\1/p' "$work/body"); header=$(sed -n 's/.*"header":"\([^"]*\)".*/\1/p' "$work/body")
code=$(curl -s -b "$jar_cookies" -o "$work/body" -w '%{http_code}' "${person[@]}" -H 'Content-Type: application/json' -H "$header: $token" -d "$design" "$base/api/enterprise/field/design-revisions"); [ "$code" = 200 ] || fail "Saving a design gave $code"
code=$(data "${person[@]}" "$base/api/enterprise/field/design-revision?project=QA&design=Main&revision=1"); [ "$code" = 200 ] || fail "Opening a saved design gave $code"; grep -q '"label":"Supply"' "$work/body" || fail "The saved design came back wrong"
code=$(curl -s -b "$jar_cookies" -o "$work/body" -w '%{http_code}' "${person[@]}" -H 'Content-Type: application/json' -H "$header: $token" -d '{"project":"QA","design":"Main"}' "$base/api/enterprise/field/design-delete"); [ "$code" = 200 ] || fail "Deleting a design gave $code"
code=$(data "${person[@]}" "$base/api/enterprise/field/design-revisions?project=QA&design=Main"); [ "$code" = 200 ] && grep -qx '\[\]' "$work/body" || fail "The deleted design is still listed: $code"
echo "System designer checks passed: opens, saves, reopens and deletes on Tier 4, refused on Tier 1, field records still closed."
echo "Planner checks passed: refused below Tier 4 in plain words, opens and plans a route on Tier 4, Autodesk sample off."
