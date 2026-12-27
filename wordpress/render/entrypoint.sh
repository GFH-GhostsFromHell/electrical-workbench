#!/bin/sh
set -eu

: "${EWB_STAGE_PASSWORD:?Missing staging password}"
: "${WORDPRESS_DB_HOST:?Missing database hostname}"
: "${WORDPRESS_DB_NAME:?Missing database name}"
: "${WORDPRESS_DB_USER:?Missing database user}"
: "${WORDPRESS_DB_PASSWORD:?Missing database password}"

# Render supplies a 44-character base64 password. Reject weak values and characters
# that could be interpreted as a second line by htpasswd.
case "$EWB_STAGE_PASSWORD" in
    *[!A-Za-z0-9+/=_-]*) echo 'Invalid staging password format' >&2; exit 1 ;;
esac
if [ "${#EWB_STAGE_PASSWORD}" -lt 32 ] || [ "${#EWB_STAGE_PASSWORD}" -gt 72 ]; then
    echo 'Invalid staging password length' >&2
    exit 1
fi

umask 077
printf '%s\n' "$EWB_STAGE_PASSWORD" | htpasswd -iBc /run/ewb-staging.htpasswd blog-maintainer
chown root:www-data /run/ewb-staging.htpasswd
chmod 0640 /run/ewb-staging.htpasswd
unset EWB_STAGE_PASSWORD
umask 022

# The official image handles the reverse proxy's HTTPS indication. Force a
# canonical, operator-controlled origin so incoming Host cannot set site URLs.
WORDPRESS_CONFIG_EXTRA='
$ewb_origin = getenv("RENDER_EXTERNAL_URL");
if (is_string($ewb_origin) && preg_match("~^https://[a-z0-9-]+[.]onrender[.]com$~D", $ewb_origin)) {
    define("WP_HOME", $ewb_origin);
    define("WP_SITEURL", $ewb_origin);
}
define("WP_ENVIRONMENT_TYPE", "staging");
define("DISALLOW_FILE_EDIT", true);
'
export WORDPRESS_CONFIG_EXTRA
exec /usr/local/bin/docker-entrypoint.sh "$@"
