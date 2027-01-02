#!/usr/bin/env bash
# Run ONLY on an ephemeral CI runner. Never against an owner's existing local stack.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || {
  echo 'This destructive fixture test requires a GitHub-hosted CI runner.' >&2
  exit 1
}

root="$(cd "$(dirname "$0")/../.." && pwd)"
project="ewb-blog-ci-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
temp="$(mktemp -d)"
export EWB_WP_DB_PASSWORD="$(openssl rand -hex 24)"
export EWB_DB_ROOT_PASSWORD="$(openssl rand -hex 24)"
compose() { docker compose -p "$project" -f "$root/wordpress/staging/compose.yaml" "$@"; }
cleanup() {
  compose down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$temp"
}
trap cleanup EXIT
compose config --quiet
compose up -d --wait --wait-timeout 180

# Install original plugin in the disposable instance; no purchased themes or school files.
curl -fsSL --retry 3 https://github.com/wp-cli/wp-cli/releases/download/v2.12.0/wp-cli-2.12.0.phar -o "$temp/wp-cli.phar"
chmod 644 "$temp/wp-cli.phar"
compose cp "$temp/wp-cli.phar" wordpress:/tmp/wp-cli.phar
wp() { compose exec -T --user www-data wordpress php /tmp/wp-cli.phar --path=/var/www/html/blog --url=http://127.0.0.1:8088/blog "$@"; }
wp core version
wp core verify-checksums
admin_password="$(openssl rand -hex 24)"
wp core install --url=http://127.0.0.1:8088/blog --title='Disposable HTTP fixture' --admin_user=fixture-admin --admin_email=fixture@example.invalid --admin_password="$admin_password" --skip-email
wp option update blog_public 0
compose exec -T --user www-data wordpress sh -c 'printf "apache_modules:\n  - mod_rewrite\n" > wp-cli.yml'
wp rewrite structure '/%postname%/' --hard
python3 "$root/wordpress/tools/package_editorial.py" --output "$temp/packages"
compose cp "$temp/packages/ewb-technical-library.zip" wordpress:/tmp/ewb-technical-library.zip
wp plugin install /tmp/ewb-technical-library.zip --activate
page="$(wp post create --post_type=page --post_title='Technical Library' --post_name=technical-library --post_content='[ewb_library]' --post_status=publish --porcelain)"
wp option update show_on_front page
wp option update page_on_front "$page"
wp post create --post_type=post --post_title='Synthetic public conduit fixture' --post_content='Synthetic content' --post_status=draft --porcelain > /dev/null
wp eval '$p = get_page_by_path("synthetic-public-conduit-fixture", OBJECT, "post") ?: get_posts(array("post_status"=>"draft","title"=>"Synthetic public conduit fixture"))[0]; update_post_meta($p->ID, "_ewb_article_review", array("at"=>gmdate("Y-m-d H:i"),"actor"=>1,"note"=>"","fingerprint"=>ewb_post_fingerprint($p))); wp_update_post(array("ID"=>$p->ID,"post_status"=>"publish")); if ("publish" !== get_post_status($p->ID)) { exit(1); }'
wp post create --post_type=ewb_document --post_title='Private unreviewed fixture' --post_status=draft --porcelain

base=http://127.0.0.1:8088
status() { curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$@"; }
[[ "$(status "$base/")" == 404 ]]
[[ "$(status "$base/api/health")" == 404 ]]
[[ "$(status "$base/login")" == 404 ]]
[[ "$(status "$base/blogger/")" == 404 ]]
[[ "$(status "$base/blog" )" == 308 ]]
[[ "$(status -H 'Host: unexpected.invalid' "$base/blog/")" == 421 ]]
curl -fsS -D "$temp/headers" "$base/blog/" -o "$temp/home.html"
grep -qi '^cache-control: no-store' "$temp/headers"
grep -qi '^x-robots-tag: noindex' "$temp/headers"
grep -q 'Browse the technical library' "$temp/home.html"
grep -q 'Synthetic public conduit fixture' "$temp/home.html"
if grep -q 'Private unreviewed fixture' "$temp/home.html"; then
  echo 'Draft leaked in public library.' >&2
  exit 1
fi
curl -fsS "$base/blog/?ewb_q=conduit&ewb_view=list" -o "$temp/results.html"
grep -q 'ewb-library-list' "$temp/results.html"
grep -q 'Synthetic public conduit fixture' "$temp/results.html"
curl -fsS "$base/blog/synthetic-public-conduit-fixture/" -o "$temp/article.html"
grep -q 'Synthetic public conduit fixture' "$temp/article.html"
curl -fsS "$base/blog/wp-json/wp/v2/ewb_document" -o "$temp/rest.json"
python3 - "$temp/rest.json" <<'PY'
import json, sys
with open(sys.argv[1]) as stream:
    assert json.load(stream) == [], 'An unreviewed draft must not be returned by public REST'
PY
curl -fsS "$base/blog/wp-includes/css/dashicons.min.css" -o "$temp/style.css"
test -s "$temp/style.css"
curl -fsS -D "$temp/login-headers" "$base/blog/wp-login.php" -o "$temp/login.html"
grep -q 'user_login' "$temp/login.html"
grep -qi '^set-cookie: wordpress_test_cookie=.*path=/blog/' "$temp/login-headers"
# Sign into only the throwaway fixture and verify session-cookie path and admin access.
curl -fsS -c "$temp/cookies" "$base/blog/wp-login.php" -o /dev/null
curl -fsS -b "$temp/cookies" -c "$temp/cookies" -D "$temp/auth-headers" \
  --data-urlencode 'log=fixture-admin' --data-urlencode "pwd=$admin_password" \
  --data-urlencode "redirect_to=$base/blog/wp-admin/" --data-urlencode 'testcookie=1' \
  "$base/blog/wp-login.php" -o /dev/null
grep -qi '^set-cookie: wordpress_logged_in_.*path=/blog/' "$temp/auth-headers"
curl -fsS -b "$temp/cookies" "$base/blog/wp-admin/" -o "$temp/admin.html"
grep -q 'wp-admin-bar-logout' "$temp/admin.html"
echo 'Disposable /blog HTTP routing, scoped login cookies, static assets, filtering, pretty permalinks and public REST passed.'
