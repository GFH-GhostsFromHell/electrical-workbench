#!/bin/sh
set -eu

: "${EWB_STAGE_PASSWORD:?Missing staging password}"
: "${WORDPRESS_DB_HOST:?Missing database hostname}"
: "${WORDPRESS_DB_NAME:?Missing database name}"
: "${WORDPRESS_DB_USER:?Missing database user}"
: "${WORDPRESS_DB_PASSWORD:?Missing database password}"

# Render supplies a 44-character base64 password. The owner may set a shorter one, 16 at least. Reject weak values and characters
# that could be interpreted as a second line by htpasswd.
case "$EWB_STAGE_PASSWORD" in
    *[!A-Za-z0-9+/=_-]*) echo 'Invalid staging password format' >&2; exit 1 ;;
esac
if [ "${#EWB_STAGE_PASSWORD}" -lt 16 ] || [ "${#EWB_STAGE_PASSWORD}" -gt 72 ]; then
    echo 'Invalid staging password length' >&2
    exit 1
fi

umask 077
printf '%s\n' "$EWB_STAGE_PASSWORD" | htpasswd -iBc /run/ewb-staging.htpasswd blog-maintainer
chown root:www-data /run/ewb-staging.htpasswd
chmod 0640 /run/ewb-staging.htpasswd
# Changing the staging password also ends every maintenance session.
printf 'ewb-gate:%s' "$EWB_STAGE_PASSWORD" | sha256sum | cut -d' ' -f1 > /run/ewb-gate.key
chown root:www-data /run/ewb-gate.key
chmod 0640 /run/ewb-gate.key
unset EWB_STAGE_PASSWORD
umask 022

# The site is private unless the owner sets EWB_BLOG_PUBLIC to exactly "yes".
case "${EWB_BLOG_PUBLIC:-no}" in
    yes)
        if [ "${EWB_PUBLIC_ORIGIN:-}" != 'https://blog.electricalworkbench.ca' ]; then
            echo 'Set EWB_PUBLIC_ORIGIN before opening the blog' >&2
            exit 1
        fi
        [ "${1:-}" = apache2-foreground ] && set -- "$@" -DEWB_PUBLIC
        ;;
    no|'') ;;
    *) echo 'EWB_BLOG_PUBLIC must be yes or no' >&2; exit 1 ;;
esac

# The official image handles the reverse proxy's HTTPS indication. Force a
# canonical, operator-controlled origin so incoming Host cannot set site URLs.
WORDPRESS_CONFIG_EXTRA='
$ewb_origin = getenv("EWB_PUBLIC_ORIGIN") ?: getenv("RENDER_EXTERNAL_URL");
if (is_string($ewb_origin) && preg_match("~^https://(?:[a-z0-9-]+[.]onrender[.]com|blog[.]electricalworkbench[.]ca)$~D", $ewb_origin)) {
    define("WP_HOME", $ewb_origin);
    define("WP_SITEURL", $ewb_origin);
}
define("WP_ENVIRONMENT_TYPE", getenv("EWB_BLOG_PUBLIC") === "yes" ? "production" : "staging");
define("DISALLOW_FILE_EDIT", true);
define("WP_POST_REVISIONS", 50);
'
export WORDPRESS_CONFIG_EXTRA
# Imports are enabled only under the image with the protected-path Apache rule.
export EWB_PROTECTED_PAPER_STORAGE=1

# WordPress lives on the persistent disk, and the official image fills only an empty one.
# Keep the two original packages equal to the deployed commit. Nothing else is touched.
for package in themes/electrical-workbench-savoy plugins/ewb-technical-library; do
    source="/usr/src/wordpress/wp-content/$package"
    target="/var/www/html/wp-content/$package"
    if [ -d "$source" ] && [ -d "$(dirname "$target")" ]; then
        rm -rf "$target.new"
        cp -a "$source" "$target.new"
        rm -rf "$target"
        mv "$target.new" "$target"
    fi
done
exec /usr/local/bin/docker-entrypoint.sh "$@"
