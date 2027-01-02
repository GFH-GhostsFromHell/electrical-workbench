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
# A misconfigured maintenance secret must fail before WordPress starts, without printing it.
if invalid_gate="$(docker run --rm --env EWB_STAGE_PASSWORD=fixture-short --env WORDPRESS_DB_PASSWORD=fixture \
  --env WORDPRESS_DB_HOST=fixture --env WORDPRESS_DB_NAME=fixture --env WORDPRESS_DB_USER=fixture "$image" 2>&1)"; then
  echo 'An invalid maintenance secret was accepted' >&2; exit 1
fi
[[ "$invalid_gate" == *"Invalid staging password length"* ]] || { echo 'Expected maintenance secret length guard' >&2; exit 1; }
[[ "$invalid_gate" != *"fixture-short"* ]] || { echo 'The maintenance secret must not appear in diagnostics' >&2; exit 1; }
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
  expect_status 302 "anonymous $path" "$origin$path"
  expect_status 302 "forged session $path" --header 'Cookie: ewb_gate=user=blog-maintainer' "$origin$path"
done
# Print the session cookie that a sign-in returns, or nothing. curl will not resend a Secure cookie over local HTTP.
sign_in() {
  curl -sSi --max-time 10 --data-urlencode httpd_username=blog-maintainer --data-urlencode "httpd_password=$1" "$2/ewb-gate/login" |
    tr -d '\r' | sed -n 's/^[Ss]et-[Cc]ookie: \(ewb_gate=[^;]\{20,\}\);.*HttpOnly;Secure;SameSite=Lax.*/\1/p' | head -1
}
expect_status 200 "maintenance sign-in page" "$origin/ewb-gate/"
[ -z "$(sign_in wrong "$origin")" ] || { echo 'A wrong password was accepted' >&2; exit 1; }
gate="$(sign_in "$EWB_STAGE_PASSWORD" "$origin")"
[ -n "$gate" ] || { echo 'The maintenance password was refused' >&2; exit 1; }
expect_status 200 "authenticated installer" --header "Cookie: $gate" "$origin/wp-admin/install.php?step=1"
curl -fsS --max-time 10 --header "Cookie: $gate" \
  "$origin/wp-admin/install.php?step=1" | grep -E 'id="weblog_title"|name="weblog_title"' >/dev/null ||
  { echo 'Authenticated WordPress installer did not show the site-title form.' >&2; exit 1; }
docker exec "$wp" test -f /var/www/html/wp-content/themes/electrical-workbench-savoy/style.css
docker exec "$wp" test -f /var/www/html/wp-content/plugins/ewb-technical-library/ewb-technical-library.php

# Complete the installation, then prove that a backup can be restored.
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
expect_status 403 "files kept by a restore" --header "Cookie: $gate" "$origin/$kept/wp-content/index.php"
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

# A maintenance password that is too short, or has other symbols, stops the start with a clear reason.
for bad in "$(printf 'a%.0s' $(seq 15)):length" 'four random words!:format'; do
  if said="$(docker run --rm --env EWB_STAGE_PASSWORD="${bad%:*}" --env WORDPRESS_DB_PASSWORD --env WORDPRESS_DB_HOST="$db" \
    --env WORDPRESS_DB_NAME=x --env WORDPRESS_DB_USER=x "$image" 2>&1)"; then echo 'A bad maintenance password was accepted' >&2; exit 1; fi
  grep -q "Invalid staging password ${bad##*:}" <<< "$said"
done
# The shortest one allowed works.
docker run --rm --env EWB_STAGE_PASSWORD=abcd-efgh-ijkl-m --env WORDPRESS_DB_PASSWORD --env WORDPRESS_DB_HOST="$db" \
  --env WORDPRESS_DB_NAME=x --env WORDPRESS_DB_USER=x "$image" true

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
expect_status 302 "public sign-in page" "${as_blog[@]}" "$public/wp-login.php"
expect_status 302 "public sign-in page, doubled slash" "${as_blog[@]}" "$public//wp-login.php"
expect_status 302 "public administration" "${as_blog[@]}" "$public/wp-admin/"
expect_status 200 "sign-in page with the extra password" "${as_blog[@]}" --header "Cookie: $gate" "$public/wp-login.php"
expect_status 403 "xmlrpc" "${as_blog[@]}" "$public/xmlrpc.php"
expect_status 403 "files kept by a restore, public" "${as_blog[@]}" "$public/$kept/wp-content/index.php"
if curl -sSI "${as_blog[@]}" "$public/" | grep -i '^x-robots-tag'; then echo 'The public site is hidden from search engines' >&2; exit 1; fi


# Import only synthetic bytes into an existing draft; serve through WP, never the static path.
# docker exec does not inherit WORDPRESS_CONFIG_EXTRA exported by the entrypoint.
# Match the public Apache request's canonical origin so WordPress uses the same cookie hash.
open_eval() { docker exec -u www-data -w /var/www/html "$open" php -r "\$_SERVER['HTTP_HOST']='blog.electricalworkbench.ca'; \$_SERVER['HTTPS']='on'; define('WP_HOME','https://blog.electricalworkbench.ca'); define('WP_SITEURL','https://blog.electricalworkbench.ca'); require 'wp-load.php'; $1"; }
open_eval "require_once 'wp-admin/includes/plugin.php'; activate_plugin('ewb-technical-library/ewb-technical-library.php');" >/dev/null
paper_info="$(open_eval "putenv('EWB_PROTECTED_PAPER_STORAGE=1'); wp_set_current_user(1); \$parent=wp_insert_post(array('post_type'=>'post','post_status'=>'draft','post_title'=>'Synthetic protected paper')); add_filter('pre_http_request',static function(){return array('response'=>array('code'=>200),'headers'=>array(),'cookies'=>array(),'filename'=>null,'body'=>'%PDF-1.4 SYNTHETIC');}); \$id=ewb_store_paper('https://drive.google.com/file/d/SyntheticPaper123456/view','Synthetic protected paper',\$parent,true); if(is_wp_error(\$id)){fwrite(STDERR,\$id->get_error_message());exit(1);} wp_update_post(array('ID'=>\$parent,'post_content'=>'[ewb_paper id=\"'.\$id.'\"]')); echo \$parent.' '.\$id.' '.basename(get_attached_file(\$id,true));")"
read -r parent paper filename <<< "$paper_info"
[[ "$parent" =~ ^[0-9]+$ && "$paper" =~ ^[0-9]+$ && "$filename" =~ ^[a-f0-9]{32}\.pdf$ ]]
viewer="$public/?ewb_paper_file=$paper"
raw="$public/wp-content/ewb-private-papers/$filename"
expect_status 403 "raw protected PDF, anonymous" "${as_blog[@]}" "$raw"
expect_status 403 "raw protected PDF, maintenance gate" "${as_blog[@]}" --header "Cookie: $gate" "$raw"
expect_status 404 "draft paper, anonymous" "${as_blog[@]}" "$viewer"
expect_status 404 "draft paper, maintenance gate only" "${as_blog[@]}" --header "Cookie: $gate" "$viewer"
login_cookie="$(open_eval "echo LOGGED_IN_COOKIE.'='.rawurlencode(wp_generate_auth_cookie(1,time()+3600,'logged_in'));")"
expect_status 200 "draft paper, WordPress administrator" "${as_blog[@]}" --header "Cookie: $login_cookie" "$viewer"
[[ "$(curl -fsS --max-time 5 "${as_blog[@]}" --header "Cookie: $login_cookie" "$viewer")" = '%PDF-1.4 SYNTHETIC' ]]
open_eval "wp_set_current_user(1); ewb_publish_original_reports();" >/dev/null
expect_status 200 "published paper, anonymous" "${as_blog[@]}" "$viewer"
curl -fsSI --max-time 5 "${as_blog[@]}" "$viewer" | grep -i '^cache-control:.*no-store' >/dev/null
[[ "$(curl -fsS --max-time 5 "${as_blog[@]}" "$viewer")" = '%PDF-1.4 SYNTHETIC' ]]
expect_status 403 "published PDF still blocked statically" "${as_blog[@]}" "$raw"
open_eval "wp_set_current_user(1); wp_update_post(array('ID'=>$parent,'post_status'=>'draft'));" >/dev/null
expect_status 404 "unpublished paper, anonymous" "${as_blog[@]}" "$viewer"
open_eval "wp_set_current_user(1); wp_delete_attachment($paper,true);" >/dev/null
docker exec "$open" test ! -e "/var/www/html/wp-content/ewb-private-papers/$filename"

docker stop "$db" >/dev/null
expect_status 503 "readiness after database stop" "$origin/healthz"
echo 'Render staging image passed authentication, installer, original packages, backup and restore, public mode and database readiness checks.'
