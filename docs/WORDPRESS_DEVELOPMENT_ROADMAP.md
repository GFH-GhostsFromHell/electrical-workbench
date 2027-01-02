# Electrical Workbench editorial site — development roadmap

Hosting, publishing, backup and update instructions are in [BLOG_OPERATIONS.md](BLOG_OPERATIONS.md). Where this history differs, that file is current.

Target: https://electricalworkbench.ca/blog (live redirect to the separate blog origin; do not change DNS or production without owner approval).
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

## Follow-up run

- [Windows 0.8.32 draft candidate #216](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/216): [CI run 52075103455](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52075103455) passed all five jobs. At the time of candidate testing, no tag or updater feed had changed. During the subsequent staging run, other repository activity merged PR #216 and published [Windows 0.8.32](https://github.com/GFH-GhostsFromHell/electrical-workbench/releases/tag/windows-v0.8.32) targeting `68b84d738658a164419c2d0f1e8ff93f6f589e85` with x64, ARM64 MSI and SHA256SUMS assets. The release notes disclose unsigned installers. This staging work did not initiate that merge or release. The installed-user update, authenticated production checkout, AI Assist and synchronization remain separately unverified.
- [Savoy editorial draft #217](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/217): [initial editorial CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52075105580) passed PHP lint, policy and package checks.
- Read-only browser smoke check: both the custom domain and old Render origin load the sign-in screen and report Cloud connected / API 0.5.0. The current `/blog` URL redirects to the portal homepage, so dedicated routing has not been enabled. No signed-in production session was used.
- Added an editable homepage pattern, public library finder and private latest-review metadata. The [WordPress core CI run 52078329458](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52078329458) passed both jobs after fixing native archive extraction and setting the isolated subdirectory fixture URL explicitly. It installed checksum-verified WordPress 7.2 and MariaDB, activated the original plugin, and exercised synthetic draft/review/REST/finder cases. No licensed assets or personal documents are sent to CI. The [latest original editorial CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52078555352) also passed both jobs, including all eight source-checked calculator links.

## Local-only staging implementation

- Added a loopback-bound Compose stack with independent MariaDB and WordPress named volumes, real `/blog` document root, prefix-only gateway, no-index/no-store responses and an unknown-host rejection. It never connects to the production portal.
- Added a reproducible original-only ZIP builder that refuses unexpected files, symlinks or existing archives. CI publishes only these original artifacts for private installation.
- Added a disposable HTTP test of exact path handling, WordPress installation, a synthetic article and unreviewed draft, public REST, pretty permalinks, static assets and local fixture login/cookie paths. Read its new CI result before marking HTTP test execution complete.
- Read [local staging instructions](../wordpress/staging/README.md). The owner-provided packages still need a real private installation and browser acceptance. The development container does not provide Docker. [CI run 52079606250](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52079606250) passed all three jobs (original package artifact, installed core integration, actual disposable HTTP staging). WordPress 7.2 verified against checksums; the HTTP case installed the plugin, verified path/host boundaries, scoped login cookies, admin access, static assets, filtering, public REST and pretty permalinks. The artifact contains the two original ZIPs only. This is not a running owner-accessible licensed staging site.

- Separate iOS panel-designer QA [PR #218](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/218) passed [WebKit/Chromium and unsigned Simulator CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52079035414). This branch did not modify the iOS implementation or submit an app to Apple.

## Render hosting preparation

Added [the separate Render Blueprint](../wordpress/render/render.yaml) for a password-protected WordPress service and a private MariaDB service, using 5 GB and 2 GB disks respectively. Both services use a single 512 MB instance in Ohio. The Blueprint targets the editorial branch, leaves the existing app Blueprint alone, and keeps custom domains out of the first sync. [All four CI jobs passed](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52107462803), including an authenticated installer request and a database shutdown check. The first attempt used an unreliable installer-screen assertion. The second checked the actual site-title form.

**Approval:** these services were created before the owner had approved the cost. The owner approved keeping them later on December 27, 2026.

On December 27, 2026, the [Render sync](https://dashboard.render.com/blueprint/exs-dcog3q5ckfvc738jpmcg/sync/exe-dcog4livcj2c738d70n0) created both services at the estimated US$15.75 per month before taxes and usage. Render recorded HTTP 200 for the database-backed health endpoint and HTTP 401 for the anonymous root request. The staging origin is https://ewb-editorial-mptg.onrender.com. The owner WordPress setup and licensed uploads require a signed-in Render dashboard session for secure access to the staging credential. Keep the gate on until those packages are tested privately.

The audited Android, iOS and Windows source configurations still point to the custom domain and recognize the former Render origin where applicable. [Isolated Android authentication QA](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52079728388) and [Windows sign-in, sync and updater CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52079728411) passed on the separate mobile sign-in branch. Production AI Assist, billing and device testing remain open.

## Source-review history follow-up

The companion plugin 0.4.0 introduces explicit keep/approve/reconfirm/revoke editorial actions and a private local event history. Ordinary saves preserve the latest review date. Link replacements or removals invalidate approval and retain only link fingerprints in historical events, with editor ID and UTC timestamp. The history starts at this version (older reviews are not reconstructed). It is not a tamper-proof log or evidence of Google's file revision/permissions. Google Picker/API, signed-out authorized test files, backup/restore and licensed staging remain separate acceptance milestones. Isolated and installed WordPress regression cases cover import history, approval, reconfirmation, ordinary saves, replacement, revocation, malformed submissions, unauthorized editors and public REST nondisclosure.

## Google document review follow-up (2026-12-28)

The 0.9.1 companion plugin adds an optional administrator-observed revision/date label on explicit Google link approval or reconfirmation. The latest label and the historic labels are private protected metadata, never returned in the public REST response. Normal saves preserve the existing label and review timestamp. Link changes and revocations clear the current label without deleting prior review events. The Technical Documents list and edit screen display a review reminder after 90 days (or on missing/invalid review dates). This is an advisory local record; it does not fetch Drive contents, identify actual Google revision IDs, check permissions automatically, or unpublish anything. Published or scheduled entries must still be returned to draft to change or revoke their review. No remote sharing changes are made.

- Reconciled PR #266 against Claude’s deployed 0.9.0 editorial commit `ae0e039ea3aa18a348f04b7366d5f93ed994e46b`. The only overlapping conflict was the plugin version; the 0.9.1 candidate retains the report formats, PDF/slide support, review queue and course navigation. [Combined CI run 52302101921](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52302101921) passed all four jobs (editorial, installed WordPress/MariaDB, staging HTTP, Render staging). The 0.9.1 review changes subsequently reached production in Claude’s article-picture deployment `cb5ef3dc96bedf35afcf2b1469fb1e61870659bd`.
- Current main audit: `d1940d119be51851db5f20a15ee1aacf8662f33b` still uses the apex production endpoint in Android, iOS and Windows with legacy compatibility. Android build, Play candidate and Field Edition jobs passed. No additional app releases requested. [PR #264](https://github.com/GFH-GhostsFromHell/electrical-workbench/pull/264) also merged the updated endpoint into the iOS release branch (`00205f405c9b02ea8b90692203b19a4f2679a866`); its [iOS build](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52252473373), [Windows build](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52252473321) and [mobile sign-in](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52251040942) checks passed. No new TestFlight upload or physical iPhone test was established. Real authenticated production AI Assist, billing, sync and updater installation remain separate acceptance checks.
- Remaining security acceptance: the Blog Operations guide documents that uploaded media has a directly accessible address even while its paper is a draft. Verify and design access controls for attached draft reports without altering currently approved public documents; never import private source material into the public media library.

## Protected paper import follow-up (2026-12-28)

The proposed 0.9.2 plugin stores newly selected Google PDF imports under the Render image's explicitly denied, persistent wp-content folder rather than ordinary public uploads. Require an existing draft and affirmative rights confirmation before fetching the source. The application file route checks the original parent, current status, matching shortcode and WordPress administrator access; anonymous requests are denied until the parent is publicly published. The route never returns raw disk URLs and sends no-store responses. Tests cover synthetic inputs, invalid status and missing permission, draft preview, publication, revocation, deletion and actual Apache direct-file protection. Prior uploads and ordinary Media are not migrated or protected automatically; test and back up before any owner-approved migration or live deployment.

## Media privacy inventory (2026-12-28)

Companion plugin 0.9.3 adds **Tools > Media privacy audit**. Administrators with media permissions can inspect 30 attachment records per page: recorded parent status, ordinary uploads (potential direct access), protected records and inconsistent protected records. No file URL, path, remote request, export, migration or write is made; only admin edit links are supplied. A public parent is not permission to publish, and the recorded parent does not enumerate reused files. The audit is deliberately not an automatic migration; the existing published site stays unchanged. Installed WordPress fixtures cover permissions, storage-state classification, pagination, malformed filters, and unchanged file hashes. CI and real administrator inventory review remain separate acceptance steps.

## Media-reference inventory and deployment incident (2026-12-28)

The 0.9.3 media audit was deployed in `fc4d4ff47b37ea790f629a412b3ed049c29adf2b` ([combined CI](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52407265084), [Render deploy](https://dashboard.render.com/web/srv-dcog5skipgvc73fcpjig/deploys/dep-dcpevdqjnfac73d26a7g)). Claude's subsequent 0.9.4 editorial update `f1aa2c67cf8a92476fe7792e8e73e1c36a6a9774` also reached production (deploy `dep-dcpf3q6k1f9s73ejeh60`). Three later manual redeployments of that same commit failed with the entrypoint's `Invalid staging password length` guard. Render recovered the previous live deployment and signed-out /blog, the blog home and health endpoint answered normally. Do not reduce the guard, change the existing password without secure owner coordination, or repeatedly retry an unchanged invalid configuration. Check the configured secret securely in Render first; any rotation ends maintenance sessions. No secret value was read.

The 0.9.5 candidate adds **Find shortcode references** to each PDF in the private media audit. For the selected PDF, scan up to 50 current candidate post bodies per page and count unescaped matching ewb_paper shortcodes, including uses in drafts, private, scheduled or trashed entries. Show only editable entry names/status/counts. No direct URLs, file contents, changes, remote requests or automatic migration. The scan is deliberately not an exhaustive media-reference index: links, blocks, widgets, revisions, templates and custom fields require separate review. Tests cover matching, escape/near-ID rejection, pagination, authorization and the entrypoint's existing invalid-password refusal.

## Milestone checklist

- [x] Audit current repository, production domain sources and recent CI; identify stale published Windows installer.
- [x] Inspect purchased archives without modifying them or redistributing proprietary assets.
- [x] Create original Savoy child theme stylesheet plus editor patterns for technical articles, field stories, document notes and calculator entry link.
- [x] Create companion plugin with public field story/document post types and shared electrical topic taxonomy; WordPress archives use parent theme.
- [x] Implement admin-only, nonce-checked, canonical Google preview link review/storage, draft-first publication gating and approved full-page EAD viewer with direct link fallback.
- [x] Add original-only package structure check and PHP URL/approval tests for CI.
- [x] Complete initial PHP lint and policy tests on CI.
- [x] Verify installed WordPress core tests for approval/revocation, REST draft visibility and library filtering.
- [x] Test actual HTTP subdirectory routing with disposable WordPress core.
- [ ] Test real Savoy/EAD installation, archive/feed/cron and production caching.
- [ ] Test Savoy and EAD Plus with selected WordPress, PHP, WooCommerce versions; verify exact provider licensing and updates.
- [x] Implement an isolated loopback-only staging stack with independent database and documented package/backup process.
- [x] Verify disposable HTTP CI routing and synthetic local fixture authentication.
- [x] Provision and verify the password-protected Render WordPress host and private MariaDB network connection.
- [ ] Complete the owner setup, licensed private staging, backup restoration and routing review before public activation. See below.
- [x] Implement editable homepage pattern and responsive topic/content-type/search library grid/list in source, with private latest source review time/reviewer.
- [ ] Verify actual home/library layout in Savoy and implement Drive revision history, authorized gallery photos, final typography and logo assets.
- [x] Add admin-only, opt-in draft import for one manually selected Google share link at a time. Store a canonical link and private import attribution. Existing publication review still applies.
- [x] Add a private administrator-only local source event history (import, source add/change/removal, explicit review/reconfirmation and revocation). Preserve previous review time on ordinary saves and record link fingerprints instead of historical URLs.
- [x] Record manually observed revision labels upon explicit source review, retain past labels privately, and flag reviews due after 90 days in the admin list (advisory, not an expiration policy).
- [x] Implement protected new selected-paper imports and a status-aware viewer in source.
- [x] [0.9.2 feature CI run 52356884555](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52356884555) passed all four jobs, including actual disposable Apache draft/public/revoke checks.
- [x] Verify combined CI and production deploy of the reconciled commit. [Combined CI run 52399750285](https://github.com/GFH-GhostsFromHell/electrical-workbench/actions/runs/52399750285) passed all four editorial jobs; Render [deploy dep-dcpe6l5ckfvc73bgcvi0](https://dashboard.render.com/web/srv-dcog5skipgvc73fcpjig/deploys/dep-dcpe6l5ckfvc73bgcvi0) was live on `6c7b5562fbee5b66e401553fbd464097bfbdbddd`. On Dec 28, `/blog` returned a 302 to the separate blog origin, the homepage returned 200, and `/healthz` returned `ok`. The owner authorized routine tested blog code updates without further approval on 2026-12-28. Preserve the existing service, databases and rollback commit; a fresh off-host production backup could not be verified with Render MCP. No destructive migrations or production content changes.
- [x] Implement a private read-only, paginated media privacy inventory (PDFs by default; all media optional). No file URLs, movement, remote access, publication or deletion.
- [x] Add per-PDF bounded shortcode-reference scan to the administrator inventory in source.
- [ ] Verify configured Render maintenance secret before another production deployment; preserve the live rollback and security policy.
- [ ] Run the inventory against production with an authorized administrator, review rights and every use, and separately plan any backed-up migration of older report files/ordinary Media; preserve authorized current public viewer access.
- [ ] Add Google Picker/API selected-file metadata (least privilege), snapshots, broken embed detection and Drive revision tracking. The link importer does not connect to Google or change sharing.
- [x] Implement editorial pattern linking eight existing calculator-section routes (source validation in CI).
- [ ] Verify signed-in navigation and sign-in return behavior for these links on staging.
- [ ] Verify small-screen, tablet, desktop, keyboard navigation, alt text, mobile document viewer and actual theme screenshots. Test approved synthetic files only.
- [ ] Prepare installable private packages, publishing instructions and rollback evidence; request explicit production deployment approval.

## Routing decision (proposal, not provisioned)

Existing portal owns the apex domain, APIs, sign-in and sessions. WordPress should use independent WordPress storage and credentials; it must never share the portal database. A separate internal WordPress service behind an explicitly scoped reverse-proxy route for `/blog` is a candidate. DNS alone cannot route a URL path. Do not redirect global API/login/download paths, and never route the whole apex to WordPress. Check portal security headers, cookie boundaries and service-to-service TLS; forward only required WordPress cookies under `/blog` and ensure WP auth cookies remain scoped to that prefix. Do not forward portal auth/CSRF cookies or tokens to WordPress. Verify WordPress home/site URLs, canonical redirects, static assets and uploads, admin login, REST routes and permalinks behind the prefix. Disable proxy caching for previews/admin/auth content; validate no private documents are public or cached. If safe isolation cannot be established within already-approved resources, stop before provisioning and ask the owner for hosting approval.

The localhost staging stack is not a production proxy. Same-origin browser scripts are another isolation risk even if cookies are filtered at the reverse proxy: assess CSRF, authentication and the security boundary; consider a separate blog origin and controlled redirect only with owner approval. No production WordPress host, DNS, public site, licensed upload or new release is authorized by this branch.

## Articles written from the original reports (2026-12-31)

Fifteen of about 80 paper-only posts have a written article waiting. Plugin 0.9.6 (#325) has the first six. Plugin 0.9.7 adds current transformer testing, transformer polarity, three phase metering, load flow, AC motor drives, self and separately excited generators, DC braking, series resonance and superposition. That is every report on the list of known errors. None is applied until the owner does it in **Posts > Rewritten articles**. The ten or so posts that were already written articles have no paper below them yet.

Open questions in the reports: the ratio entered for each CT tap was not recorded, and the two three-wire metering tests show about 1.7 times the power the listed load should draw. Next: the remaining reports by course.

Plugin 0.9.8 adds 37 charts, drawings and photos to the fifteen articles, at the owner's request on 2027-01-01. It also corrects two of them: the 10 Hz motor speed was 287 rpm, and the wet transformer's polarization index can be estimated from the report's own chart. Every new article needs pictures too.

Plugin 0.9.9 adds five more with pictures: drives and harmonics, DC motor drives, alternator under load, alternator at no load, and AC motor maintenance. That makes twenty of about 80. The Drive copies of some papers say "Picture not included"; the PDFs on the blog have the originals.

Plugin 0.9.10 adds the nine ELEC 1002 motor control labs: manual starter, hand-off-auto, single-phase reversing, two- and three-wire control, jogging, drum switch, push-button reversing, timer relay and sensors. That makes twenty-nine of about 80. The ladder diagrams are drawn by `part()` in `wordpress/tools/build_figures.py`.

Plugin 0.9.11 adds the soft starter and the three PowerFlex labs, for thirty-three of about 80. **The PDF on the Soft Starters post is the wrong file:** it is the remote control lab with a Lab 10 cover. The article uses the owner's own soft starter notes from Drive ("LAB #10 SOFTSTARTER") and says so. The owner needs to decide whether to replace that PDF.

Plugin 0.9.12 adds the DC shunt and compound motors, two DC drive labs and the Omron ramp lab, for thirty-eight of about 80. In the current limiting lab the "flat topping" was almost certainly the data acquisition unit clipping on its 4 A range, not the drive; the article explains why.

Plugin 0.9.13 adds three DC generator labs and four single-phase transformer labs, for forty-five of about 80. The polarity report prints its speed table twice; the missing field current table came from an earlier draft in Drive and is in the article.

Plugin 0.9.14 adds six AC circuit labs, two transformer RLC labs and four three-phase transformer labs, for fifty-seven of about 80. The inductor lab uses the handwritten data sheet at the end of the paper, because the typed table had the series current wrong.

Plugin 0.9.15 adds the remaining power quality labs, insulation and relay testing, two alternator labs and four transmission labs, for sixty-nine of about 80. Three power quality papers are pre-labs with no readings, and their articles say so.

Plugin 0.9.16 adds five ETAP studies, three protection papers and two instrument labs, for seventy-nine articles. The ETAP 2 article shows that the line was entered as 0.2 + j0 ohms, which explains most of its 15% gap.

Plugin 0.9.17 adds the last twelve: the house survey, home inspection, two microprocessor projects, the PLC lab, two drawing sets, two electroplating posts, SCADA, GIS and radar. All ninety-one college papers now have an article. Next: deploy, then apply them in WordPress.
