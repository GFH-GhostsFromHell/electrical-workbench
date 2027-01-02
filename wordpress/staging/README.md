# Private local WordPress staging (not production)

The Compose stack is only for a trusted workstation with a working Docker/Compose installation. It uses an independent MariaDB volume, WordPress at an actual `/blog` subdirectory, and a loopback-only gateway. No production portal, DNS, Render service, Drive/API credentials or licensed ZIPs are used by the stack definition. Do not use a public tunnel or change the port binding to all interfaces. Use synthetic content only until permissions and installation compatibility are reviewed.

## Start the local stack

From `wordpress/staging`, create a private `.env` file containing **two different long randomly generated passwords**. On PowerShell, for example, from that directory:

```powershell
if (Test-Path .env) { throw "Existing .env; keep the existing passwords." }
@(
  "EWB_WP_DB_PASSWORD=$([guid]::NewGuid().ToString('N'))$([guid]::NewGuid().ToString('N'))"
  "EWB_DB_ROOT_PASSWORD=$([guid]::NewGuid().ToString('N'))$([guid]::NewGuid().ToString('N'))"
) | Set-Content -Encoding ascii .env
docker compose up -d --wait
```

On macOS/Linux, put equivalent independently generated values in `.env` before starting. Keep this file private and backed up. Never share or commit it. A local Docker install may require separate licensing/approval; use only an already-authorized installation.

Open **http://127.0.0.1:8088/blog/**, not `localhost`. Complete the initial WordPress setup with a unique local admin account and a non-production password. Enable the search-engine discouragement setting. The gateway also sets no-index and no-store headers. In Settings → Permalinks choose Post name, then save. The root, API, login and non-blog paths are not served by this gateway. The database and the WordPress backend have no published host ports.

## Install original and licensed packages privately

From the repository root, use a fresh output directory:

```powershell
python wordpress/tools/package_editorial.py --output "$env:TEMP/ewb-editorial-packages"
```

The script builds two original-only installable ZIPs. If the destination already contains those names, pick a new directory; do not overwrite unfamiliar files. The public CI artifact contains those original ZIPs only.

Use the owner's already-purchased Savoy and Embed Any Document Plus archives; extract the parent `savoy.zip` from the outer theme download. Upload the parent in Appearance → Themes, then install and activate the original child theme ZIP. Upload and activate the purchased Embed Any Document Plus plugin and original companion plugin using Plugins → Add New. Do not upload the outer ThemeForest archive, license codes, unrelated premium plugins or confidential school material to a public repository. The local PHP upload limit is 32 MiB for the theme package. Keep WooCommerce optional for this test; install its supported version only if the theme requires it and do not import demo content. Verify compatibility in the actual staging browser.

## Stop and preserve, back up, restore

```powershell
docker compose stop
```

Stopping leaves named volumes and the local database intact. Before upgrades, take a database export using the local DB credentials and a separate filesystem backup of the WordPress volume (including `wp-content`). Keep those backups off the repo and test restoration to an independent project before relying on them. Do not run `docker compose down --volumes` on your local stack; it deletes the local database and site files. The disposable CI script deletes only its uniquely named ephemeral runner project.

## Explicit limitations

This tests a path-prefix setup on a **different origin** from the Workbench app. It does not make same-origin production isolation safe: even narrow cookie forwarding at a proxy cannot stop same-origin WordPress scripts from calling portal endpoints in a user's browser. A production routing and threat-model review is required, including session/cookie separation, CSRF, CSP, separate storage, backups, HTTPS and authentication boundaries. A separate blog origin with a controlled `/blog` redirect may be safer if the owner approves it. Do not reuse this local HTTP/proxy configuration as a public deployment. Do not point it at any existing production database or share Drive items to make an embed work.

CI checks synthetic WordPress core/public REST, authentication and prefix routing without commercial ZIPs; it cannot establish the runtime compatibility of the actual Savoy parent or Embed Any Document Plus. A trusted private workstation and real browser acceptance remain necessary.
