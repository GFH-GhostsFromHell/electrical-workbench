#!/usr/bin/env bash
# Explicit operator-only prototype. No deploy, no startup hooks, no automated retries.
# Run with a private working directory, compiled bundle and jq on PATH.
set +x
set -euo pipefail
umask 077
: "${APS_CLIENT_ID:?APS client ID missing}"
: "${APS_CLIENT_SECRET:?APS client secret missing}"
command -v jq >/dev/null
command -v curl >/dev/null
command -v flock >/dev/null
ROOT="$(cd "$(dirname "$0")" && pwd)"
DIR="${EWB_SMOKE_DIR:?set a private existing smoke directory}"
[[ -d "$DIR" && ! -L "$DIR" ]] || exit 1
[[ "$(stat -c %a "$DIR")" = 700 ]] || { echo "Smoke directory must be mode 700"; exit 1; }
API=https://developer.api.autodesk.com
DA=/da/us-east/v3
BUNDLE=EwbRoute
ACTIVITY=EwbRoutePdf
ALIAS=dev
ENGINE=Autodesk.Revit+2025
OUT=electrical-route-concept.pdf
# Serialize operators sharing this private smoke directory. Never wait in a queue.
exec 9>"$DIR/aps.lock"
flock -n 9 || { echo "Another APS smoke invocation is active; no request sent." >&2; exit 1; }
if [[ -f "$DIR/aps-cooldown-until" ]]; then
  read -r until < "$DIR/aps-cooldown-until"
  [[ "$until" =~ ^[0-9]{1,12}$ ]] || { echo "Invalid cooldown file; stop." >&2; exit 1; }
  if (( $(date +%s) < 10#$until )); then
    echo "APS HTTP 429 cooldown active until $(date -u -d "@$until" +%FT%TZ); no request sent." >&2
    exit 1
  fi
fi
scratch=$(mktemp -d "$DIR/private.XXXXXX")
trap 'rm -rf -- "$scratch"' EXIT
die(){ printf '%s\n' "$*" >&2; exit 1; }
# Do not print raw bodies, headers or signed URLs. Persist conservative cooldown.
rate_limit(){
  local headers="$1" body="$2" retry now deadline requested
  retry=$(awk 'tolower($1)=="retry-after:" {sub(/^[^:]*:[[:space:]]*/, ""); sub(/\r$/, ""); value=$0} END {print value}' "$headers")
  now=$(date +%s)
  deadline=$((now + 3600))
  if [[ "$retry" =~ ^[0-9]{1,9}$ ]]; then
    requested=$((now + 10#$retry))
    echo "Retry-After: $retry seconds" >&2
  elif [[ "$retry" =~ ^[A-Za-z]{3},\ [0-9]{2}\ [A-Za-z]{3}\ [0-9]{4}\ [0-9]{2}:[0-9]{2}:[0-9]{2}\ GMT$ ]]; then
    requested=$(date -u -d "$retry" +%s 2>/dev/null || echo 0)
    echo "Retry-After: $retry" >&2
  else
    requested=0
    echo "Retry-After absent or unrecognized" >&2
  fi
  if (( requested > deadline )); then deadline=$requested; fi
  printf '%s\n' "$deadline" > "$scratch/cooldown"
  mv "$scratch/cooldown" "$DIR/aps-cooldown-until"
  if jq -e '.developerMessage == "Quota limit exceeded."' "$body" >/dev/null 2>&1; then
    echo "APS developerMessage: Quota limit exceeded." >&2
  fi
  die "HTTP 429: cooldown until $(date -u -d "@$deadline" +%FT%TZ); no automatic retry."
}
request(){
  local label="$1" method="$2" path="$3" target="$4" data="${5:-}" code
  local args=(-q --config - -sS --max-time 60 --proto '=https' -X "$method" -D "$scratch/headers" -o "$target" -w '%{http_code}')
  if [[ -n "$data" ]]; then args+=(-H 'Content-Type: application/json' --data-binary "@$data"); fi
  code=$(printf 'header = "Authorization: Bearer %s"\n' "$token" | curl "${args[@]}" "$API$path") || die "$label: transport failure; inspect server state before retrying."
  printf '%s HTTP %s\n' "$label" "$code"
  [[ "$code" != 429 ]] || rate_limit "$scratch/headers" "$target"
  [[ "$code" =~ ^2[0-9][0-9]$ ]] || die "$label failed; no automatic retry."
}
auth(){
  local basic code
  basic=$(printf '%s:%s' "$APS_CLIENT_ID" "$APS_CLIENT_SECRET" | base64 | tr -d '\n')
  code=$(printf 'header = "Authorization: Basic %s"\n' "$basic" | curl -q --config - -sS --max-time 30 --proto '=https' -H 'Content-Type: application/x-www-form-urlencoded' --data-urlencode grant_type=client_credentials --data-urlencode "scope=$1" -D "$scratch/headers" -o "$scratch/token.json" -w '%{http_code}' "$API/authentication/v2/token") || die "OAuth transport failure."
  printf 'OAuth HTTP %s\n' "$code"
  [[ "$code" != 429 ]] || rate_limit "$scratch/headers" "$scratch/token.json"
  [[ "$code" = 200 ]] || die "OAuth failed."
  token=$(jq -er '.access_token | select(type=="string" and length>0)' "$scratch/token.json") || die "Missing OAuth token."
  rm -f "$scratch/token.json"
}
safeid(){ [[ "$1" =~ ^[A-Za-z0-9_.+-]+$ ]] || die "Unexpected APS identifier."; }
s3_url(){ [[ "$1" =~ ^https://[A-Za-z0-9.-]+\.amazonaws\.com(/|\?|$) ]] || die "Unexpected S3 endpoint."; }

case "${1:-}" in
 probe)
  auth code:all
  request 'List app bundles (read-only probe)' GET "$DA/appbundles" "$scratch/probe.json"
  echo "Read-only probe succeeded. No work item submitted."
  ;;
 register|register-version)
  zipfile="${2:?path to compiled app bundle ZIP required}"
  [[ -f "$zipfile" && ! -e "$DIR/activity-id" ]] || die "Bundle missing or activity already recorded; no overwrite."
  auth code:all
  if [[ "$1" = register-version ]]; then
    # Only after inspecting remote state and confirming no activity or dev alias exists.
    jq -n --arg engine "$ENGINE" '{engine:$engine,description:"Electrical Workbench synthetic 2D route proof"}' > "$scratch/bundle.json"
    request 'Create add-in version' POST "$DA/appbundles/$BUNDLE/versions" "$scratch/created.json" "$scratch/bundle.json"
  else
    jq -n --arg id "$BUNDLE" --arg engine "$ENGINE" '{id:$id,engine:$engine,description:"Electrical Workbench synthetic 2D route proof"}' > "$scratch/bundle.json"
    request 'Create add-in' POST "$DA/appbundles" "$scratch/created.json" "$scratch/bundle.json"
  fi
  bundle_id=$(jq -er '.id' "$scratch/created.json"); safeid "$bundle_id"
  version=$(jq -er '.version | select(type=="number" and . >= 1)' "$scratch/created.json")
  endpoint=$(jq -er '.uploadParameters.endpointURL' "$scratch/created.json"); s3_url "$endpoint"
  # Signed AWS form fields stay in the private scratch directory and never in argv.
  jq -er '.uploadParameters.formData | to_entries[] | "form-string = " + ((.key + "=" + .value) | @json)' "$scratch/created.json" > "$scratch/upload.cfg"
  printf '%s' "$endpoint" | jq -Rrs '"url = " + (. | @json)'  >> "$scratch/upload.cfg"
  code=$(curl -q --config "$scratch/upload.cfg" -sS --max-time 60 --proto '=https' -F "file=@$zipfile;type=application/zip" -o "$scratch/upload-result" -w '%{http_code}') || die "Add-in upload transport failure."
  echo "Upload add-in HTTP $code"; [[ "$code" =~ ^2[0-9][0-9]$ ]] || die "Upload failed."
  jq -n --arg id "$ALIAS" --argjson version "$version" '{id:$id,version:$version}' > "$scratch/alias.json"
  request 'Create add-in alias' POST "$DA/appbundles/$BUNDLE/aliases" "$scratch/alias-result.json" "$scratch/alias.json"
  jq -n --arg id "$ACTIVITY" --arg engine "$ENGINE" --arg bundle "$bundle_id+$ALIAS" --arg command '$(engine.path)\revitcoreconsole.exe /al "$(appbundles[EwbRoute].path)"' '{id:$id,engine:$engine,appbundles:[$bundle],commandLine:[$command],parameters:{inputJson:{localName:"ewb-route.json",verb:"get",required:true,zip:false},outputPdf:{localName:"electrical-route-concept.pdf",verb:"put",required:true,zip:false}},description:"EWB synthetic 2D proposal"}' > "$scratch/activity.json"
  request 'Create activity' POST "$DA/activities" "$scratch/activity-result.json" "$scratch/activity.json"
  activity_id=$(jq -er '.id' "$scratch/activity-result.json"); safeid "$activity_id"
  version=$(jq -er '.version | select(type=="number" and . >= 1)' "$scratch/activity-result.json")
  jq -n --arg id "$ALIAS" --argjson version "$version" '{id:$id,version:$version}' > "$scratch/activity-alias.json"
  request 'Create activity alias' POST "$DA/activities/$ACTIVITY/aliases" "$scratch/activity-alias-result.json" "$scratch/activity-alias.json"
  printf '%s\n' "$activity_id+$ALIAS" > "$DIR/activity-id"
  echo "Registered private prototype add-in and activity. No work item submitted."
  ;;
 submit)
  [[ "${2:-}" = --confirmed-free-only ]] || die "Explicit APS Free-only confirmation required."
  [[ -f "$DIR/activity-id" && ! -e "$DIR/job-id" && ! -e "$DIR/submission-attempted" ]] || die "Registration required or submission already attempted."
  activity_id=$(cat "$DIR/activity-id"); safeid "$activity_id"
  fixture="${3:?synthetic hallway fixture required}"
  [[ -f "$fixture" && $(wc -c < "$fixture") -le 8000 ]] || die "Fixture missing or too large."
  jq -ce 'select(.units=="m" and (.lines|type)=="array")' "$fixture" > "$scratch/route.json"
  auth 'code:all bucket:create data:read data:write data:create'
  # Unique transient bucket: output expires after 24h; no other user data is read.
  bucket="ewb-route-smoke-$(date +%s)-$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')"
  jq -n --arg key "$bucket" '{bucketKey:$key,policyKey:"transient"}' > "$scratch/bucket.json"
  request 'Create transient output bucket' POST /oss/v2/buckets "$scratch/bucket-result.json" "$scratch/bucket.json"
  printf '%s\n' "$bucket" > "$DIR/bucket"
  # Work-item payload includes short-lived storage token, kept private and removed on exit.
  EWB_STORAGE_TOKEN="$token" jq -n --arg activity "$activity_id" --rawfile input "$scratch/route.json" --arg url "urn:adsk.objects:os.object:$bucket/$OUT" '{activityId:$activity,limitProcessingTimeSec:180,arguments:{inputJson:{verb:"get",localName:"ewb-route.json",url:("data:application/json,"+$input)},outputPdf:{verb:"put",localName:"electrical-route-concept.pdf",url:$url,headers:{Authorization:("Bearer "+env.EWB_STORAGE_TOKEN)}}}}' > "$scratch/workitem.json"
  # Mark before request: a transport failure may have created a job. Never auto-resubmit.
  touch "$DIR/submission-attempted"
  request 'Submit single standard work item' POST "$DA/workitems" "$scratch/job-result.json" "$scratch/workitem.json"
  job_id=$(jq -er '.id' "$scratch/job-result.json"); safeid "$job_id"
  printf '%s\n' "$job_id" > "$DIR/job-id"
  echo "Work item accepted. Check status separately."
  ;;
 status)
  [[ -f "$DIR/job-id" && -f "$DIR/bucket" ]] || die "No recorded work item."
  job_id=$(cat "$DIR/job-id"); safeid "$job_id"
  bucket=$(cat "$DIR/bucket"); safeid "$bucket"
  auth 'code:all data:read'
  request 'Get work item' GET "$DA/workitems/$job_id" "$scratch/status.json"
  status=$(jq -er '.status' "$scratch/status.json")
  [[ "$status" =~ ^[A-Za-z]+$ ]] || die "Unexpected work item status."
  echo "Revit job status: $status"
  if [[ "$status" = success ]]; then
    request 'Get private PDF download URL' GET "/oss/v2/buckets/$bucket/objects/$OUT/signeds3download" "$scratch/download.json"
    url=$(jq -er '.url' "$scratch/download.json"); s3_url "$url"
    printf '%s' "$url" | jq -Rrs '"url = " + (. | @json)'  > "$scratch/download.cfg"
    code=$(curl -q --config "$scratch/download.cfg" -sS --max-time 60 --proto '=https' -o "$scratch/result.pdf" -w '%{http_code}') || die "PDF download failed."
    echo "PDF download HTTP $code"; [[ "$code" = 200 ]] || die "PDF download failed."
    [[ "$(head -c 5 "$scratch/result.pdf")" = '%PDF-' ]] || die "Downloaded result is not a PDF."
    cp "$scratch/result.pdf" "$DIR/$OUT"
    printf 'Verified PDF magic; bytes: '; wc -c < "$DIR/$OUT"
    sha256sum "$DIR/$OUT" | cut -d ' ' -f 1
  else
    # Never print raw logs/signed URLs. Emit only our add-in's known diagnostic lines.
    if [[ "$status" != pending && "$status" != inprogress ]]; then
      report=$(jq -r '.reportUrl // empty' "$scratch/status.json")
      if [[ "$report" =~ ^https://[A-Za-z0-9.-]+\.amazonaws\.com(/|\?|$) ]]; then
        printf '%s' "$report" | jq -Rrs '"url = " + (. | @json)'  > "$scratch/report.cfg"
        curl -q --config "$scratch/report.cfg" -fsS --max-time 30 --proto '=https' -o "$scratch/report.txt" || true
        grep -oE 'EWB route generation failed: [A-Za-z0-9_]+|EWB scratch close failed: [A-Za-z0-9_]+|EWB concept PDF created\.' "$scratch/report.txt" 2>/dev/null || true
      fi
    fi
  fi
  ;;
 *) die 'Usage: aps_smoke.sh probe | register ZIP | register-version ZIP | submit --confirmed-free-only FIXTURE | status';;
esac
