#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
suffix="${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
net="ewb-render-$suffix"
db="ewb-render-db-$suffix"
wp="ewb-render-wp-$suffix"
image="ewb-render-test:$suffix"
cleanup() {
  docker rm -fv "$wp" "$db" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker build --file "$root/render/Dockerfile" --tag "$image" "$root"
docker network create "$net"
export MARIADB_PASSWORD="$(openssl rand -hex 24)"
export MARIADB_ROOT_PASSWORD="$(openssl rand -hex 24)"
export EWB_STAGE_PASSWORD="$(openssl rand -hex 24)"
export WORDPRESS_DB_PASSWORD="$MARIADB_PASSWORD"
docker run -d --name "$db" --network "$net" --env MARIADB_PASSWORD --env MARIADB_ROOT_PASSWORD \
  --env MARIADB_ROOT_HOST=localhost --env MARIADB_USER=ewb_editorial --env MARIADB_DATABASE=ewb_editorial mariadb:11.4
docker run -d --name "$wp" --network "$net" --publish 127.0.0.1::80 \
  --env EWB_STAGE_PASSWORD --env WORDPRESS_DB_PASSWORD --env WORDPRESS_DB_HOST="$db" \
  --env WORDPRESS_DB_NAME=ewb_editorial --env WORDPRESS_DB_USER=ewb_editorial "$image"
origin="http://$(docker port "$wp" 80/tcp)"
status() { curl -sS --max-time 5 --output /dev/null --write-out '%{http_code}' "$@"; }
expect_status() {
  local expected="$1" label="$2" got
  shift 2
  got="$(status "$@")"
  if [ "$got" != "$expected" ]; then
    printf '%s returned HTTP %s, expected %s\n' "$label" "$got" "$expected" >&2
    return 1
  fi
}
for attempt in $(seq 1 30); do
  if [ "$(status "$origin/healthz" 2>/dev/null || true)" = 200 ]; then break; fi
  sleep 2
done
expect_status 200 readiness "$origin/healthz"
for path in / /wp-admin/install.php /wp-login.php /wp-json/ /healthz/; do
  expect_status 401 "anonymous $path" "$origin$path"
done
expect_status 401 "wrong credentials" --user blog-maintainer:wrong "$origin/wp-admin/install.php"
expect_status 200 "authenticated installer" --user "blog-maintainer:$EWB_STAGE_PASSWORD" "$origin/wp-admin/install.php?step=1"
curl -fsS --max-time 10 --user "blog-maintainer:$EWB_STAGE_PASSWORD" \
  "$origin/wp-admin/install.php?step=1" | grep -E 'id="weblog_title"|name="weblog_title"' >/dev/null ||
  { echo 'Authenticated WordPress installer did not show the site-title form.' >&2; exit 1; }
docker exec "$wp" test -f /var/www/html/wp-content/themes/electrical-workbench-savoy/style.css
docker exec "$wp" test -f /var/www/html/wp-content/plugins/ewb-technical-library/ewb-technical-library.php
docker stop "$db" >/dev/null
expect_status 503 "readiness after database stop" "$origin/healthz"
echo 'Render staging image passed authentication, installer, original packages and database readiness checks.'
