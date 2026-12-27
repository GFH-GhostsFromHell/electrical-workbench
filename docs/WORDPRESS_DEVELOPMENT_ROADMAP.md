# Electrical Workbench editorial site — development roadmap

Target: https://electricalworkbench.ca/blog (not yet live; do not change DNS or production without owner approval).
Authoritative app repository: this repository. Keep WordPress sources under `wordpress/` and release commercial dependencies privately.

## Baseline audit — 2026-12-27

Main inspected at `c5fb16ffb47eaaebc9187e0ae52df995abb96804`, including merged panel branch designer PR #215. The previous domain work is already present in Android Gradle (`productionPortalOrigin`), iOS `PortalEndpoint.production`, Windows `OnlinePolicy.Host`; do not duplicate it. Old Render origin is intentionally retained for installed older apps and the Stripe webhook. See [CUSTOM_DOMAIN.md](CUSTOM_DOMAIN.md).

| Platform | Evidence | Remaining |
|---|---|---|
| Web | [Production verification](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52072074311) passed on audited main, targeting the custom domain. | Independent signed-out and old-origin checks; approved test-account authentication, AI Assist, checkout and sync. |
| Android | [Build](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52071963286) and [Play candidate/internal workflow](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52071963265) passed; published APK tag `android-v0.1.763` source defaults to the new host. | Verify actual Play version/device installation and authenticated flows; no new store publication authorized. |
| iOS | [Simulator build](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52071963254) passed; source default updated. | Confirm signed TestFlight/App Store build incorporates the change; no submission authorized. |
| Windows | [x64/ARM64 and updater CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52071218854) passed on PR #215 head, including disposable-account portal sign-in and sync. Published `windows-v0.8.31` targets commit `0c399af37e736bdde661fb106a356024643908d9` whose `OnlinePolicy.Host` is still the old Render host. Main source has migrated. | Prepare distinct version and CI candidate; validate real upgrade and existing signing policy before approved release. |
| Retired JavaFX | Not a parity target; its existing CI failure is unrelated to the editorial work. | Preserve compatibility for installed copies; do not rebuild or publish. |

The existing CI runs were inspected, not initiated by this work. Successful CI does not establish actual store availability or that every remote account flow was tested. No electrical math changed.

## Package inventory (private)

- Owner-provided Savoy 3.2.5: CRC checks passed for outer and internal Savoy and sample child ZIPs; parent directory `savoy`, stylesheet handle `nm-core`. Existing WordPress/WooCommerce parent templates retained.
- Owner-provided Embed Any Document Plus 2.8.9: CRC check passed; root `embed-any-document-plus`; provides `embeddoc` shortcode, Gutenberg document block, and Drive viewer. For a canonical preview URL use `viewer="drive"` and `url="https://drive.google.com/file/d/.../preview"`. Native Google document previews need browser validation.
- Neither purchased package, credential, purchase code nor personal school file may be committed. Runtime compatibility and license applicability must be confirmed in staging. The current source repo is public.

## Milestone checklist

- [x] Audit current repository, production domain sources and recent CI; identify stale published Windows installer.
- [x] Inspect purchased archives without modifying them or redistributing proprietary assets.
- [x] Create original Savoy child theme stylesheet plus editor patterns for technical articles, field stories, document notes and calculator entry link.
- [x] Create companion plugin with public field story/document post types and shared electrical topic taxonomy; WordPress archives use parent theme.
- [x] Implement admin-only, nonce-checked, canonical Google preview link review/storage, draft-first publication gating and approved full-page EAD viewer with direct link fallback.
- [x] Add original-only package structure check and PHP URL/approval tests for CI.
- [ ] Complete PHP lint and policy tests on CI; runtime WordPress staging installation and test approved/revoked documents and draft visibility, including REST, search, archive, cron and caching.
- [ ] Test Savoy and EAD Plus with selected WordPress, PHP, WooCommerce versions; verify exact provider licensing and updates.
- [ ] Establish isolated staging with independent database, authentication, backups; test `/blog` routing before any public activation. See below.
- [ ] Build editable home page, responsive topic library grid/list and filters, revision/source metadata, actual galleries with authorized photographs, typography and logo assets.
- [ ] Implement selected-file Google Picker/API metadata and import into unpublished drafts (least privilege); support safe fixed snapshots, broken embed detection and revision tracking without changing Drive permissions.
- [ ] Add calculator-specific verified deep links; use existing canonical app routes, never duplicate electrical logic or invent inputs.
- [ ] Verify small-screen, tablet, desktop, keyboard navigation, alt text, mobile document viewer and actual theme screenshots. Test approved synthetic files only.
- [ ] Prepare installable private packages, publishing instructions and rollback evidence; request explicit production deployment approval.

## Routing decision (proposal, not provisioned)

Existing portal owns the apex domain, APIs, sign-in and sessions. WordPress should use independent WordPress storage and credentials; it must never share the portal database. A separate internal WordPress service behind an explicitly scoped reverse-proxy route for `/blog` is a candidate. DNS alone cannot route a URL path. Do not redirect global API/login/download paths, and never route the whole apex to WordPress. Check portal security headers, cookie boundaries and service-to-service TLS; forward only required WordPress cookies under `/blog` and ensure WP auth cookies remain scoped to that prefix. Do not forward portal auth/CSRF cookies or tokens to WordPress. Verify WordPress home/site URLs, canonical redirects, static assets and uploads, admin login, REST routes and permalinks behind the prefix. Disable proxy caching for previews/admin/auth content; validate no private documents are public or cached. If safe isolation cannot be established within already-approved resources, stop before provisioning and ask the owner for hosting approval.

The first milestone is intentionally source-only. No WordPress host, DNS, public site, licensed upload or new release is authorized by this branch.
