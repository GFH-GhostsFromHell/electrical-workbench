#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
suffix="${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
net="ewb-render-$suffix"
db="ewb-render-db-$suffix"
wp="ewb-render-wp-$suffix"
open="ewb-render-open-$suffix"
image="ewb-render-test:$suffix"
cleanup() {
  docker rm -fv "$open" "$wp" "$db" >/dev/null 2>&1 || true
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

# Complete the installation, then prove that a backup can be restored.
gate="blog-maintainer:$EWB_STAGE_PASSWORD"
wp_eval() { docker exec -w /var/www/html "$wp" php -r "define('WP_INSTALLING', ${2:-false}); \$_SERVER['HTTP_HOST']='localhost'; require 'wp-load.php'; $1"; }
wp_eval "require 'wp-admin/includes/upgrade.php'; wp_install('Fixture','fixture','f@example.invalid',true,'',bin2hex(random_bytes(20)));" true >/dev/null
wp_eval "update_option('blogdescription','before backup');"
docker exec "$wp" sh -c 'echo keep > /var/www/html/wp-content/uploads-marker.txt'
backup="$(mktemp)"
docker exec "$wp" ewb-backup > "$backup"
wp_eval "update_option('blogdescription','after backup');"
docker exec "$wp" rm /var/www/html/wp-content/uploads-marker.txt
if head -c 2000 "$backup" | docker exec -i "$wp" ewb-restore --replace-this-site 2>/dev/null; then echo 'A cut-off backup was accepted' >&2; exit 1; fi
[ "$(wp_eval "echo get_option('blogdescription');")" = 'after backup' ]
docker exec -i "$wp" ewb-restore --replace-this-site < "$backup"
[ "$(wp_eval "echo get_option('blogdescription');")" = 'before backup' ]
docker exec "$wp" grep -q keep /var/www/html/wp-content/uploads-marker.txt
kept="$(docker exec "$wp" sh -c 'cd /var/www/html && ls -d wp-content.before-restore-*')"
expect_status 403 "files kept by a restore" --user "$gate" "$origin/$kept/wp-content/index.php"
rm -f "$backup"

# A restart brings the original packages back to the deployed version and leaves the rest alone.
docker exec "$wp" sh -c 'cd /var/www/html/wp-content && echo stale > plugins/ewb-technical-library/stale.php && echo keep > plugins/owner.txt'
docker restart "$wp" >/dev/null
origin="http://$(docker port "$wp" 80/tcp)"
for attempt in $(seq 1 30); do
  if [ "$(status "$origin/healthz" 2>/dev/null || true)" = 200 ]; then break; fi
  sleep 2
done
docker exec "$wp" test ! -e /var/www/html/wp-content/plugins/ewb-technical-library/stale.php
docker exec "$wp" test -f /var/www/html/wp-content/plugins/ewb-technical-library/ewb-technical-library.php
docker exec "$wp" grep -q keep /var/www/html/wp-content/plugins/owner.txt

# Public mode: readers get in, administration keeps the extra password.
if docker run --rm --env EWB_STAGE_PASSWORD --env WORDPRESS_DB_PASSWORD --env WORDPRESS_DB_HOST="$db" --env WORDPRESS_DB_NAME=x \
  --env WORDPRESS_DB_USER=x --env EWB_BLOG_PUBLIC=yes "$image" 2>/dev/null; then echo 'Public mode started without its address' >&2; exit 1; fi
docker run -d --name "$open" --network "$net" --volumes-from "$wp" --publish 127.0.0.1::80 \
  --env EWB_STAGE_PASSWORD --env WORDPRESS_DB_PASSWORD --env WORDPRESS_DB_HOST="$db" --env WORDPRESS_DB_NAME=ewb_editorial \
  --env WORDPRESS_DB_USER=ewb_editorial --env EWB_BLOG_PUBLIC=yes --env EWB_PUBLIC_ORIGIN=https://blog.electricalworkbench.ca "$image"
public="http://$(docker port "$open" 80/tcp)"
as_blog=(--header 'Host: blog.electricalworkbench.ca' --header 'X-Forwarded-Proto: https')
for attempt in $(seq 1 30); do
  if [ "$(status "$public/healthz" 2>/dev/null || true)" = 200 ]; then break; fi
  sleep 2
done
expect_status 200 "public homepage" "${as_blog[@]}" "$public/"
expect_status 401 "public sign-in page" "${as_blog[@]}" "$public/wp-login.php"
expect_status 401 "public sign-in page, doubled slash" "${as_blog[@]}" "$public//wp-login.php"
expect_status 401 "public administration" "${as_blog[@]}" "$public/wp-admin/"
expect_status 200 "sign-in page with the extra password" "${as_blog[@]}" --user "$gate" "$public/wp-login.php"
expect_status 403 "xmlrpc" "${as_blog[@]}" "$public/xmlrpc.php"
expect_status 403 "files kept by a restore, public" "${as_blog[@]}" "$public/$kept/wp-content/index.php"
if curl -sSI "${as_blog[@]}" "$public/" | grep -i '^x-robots-tag'; then echo 'The public site is hidden from search engines' >&2; exit 1; fi

docker stop "$db" >/dev/null
expect_status 503 "readiness after database stop" "$origin/healthz"
echo 'Render staging image passed authentication, installer, original packages, backup and restore, public mode and database readiness checks.'
