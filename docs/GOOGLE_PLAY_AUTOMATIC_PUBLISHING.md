# Google Play automatic internal testing releases

Package: `com.gfh.electricalworkbench`. This workflow reuses the existing candidate build and version-code sequence. No publishing from pull requests, sandbox builds or non-main branches. Only the internal track is writable by this script.

## One-time owner setup

1. In Google Cloud Console create/select the publishing project; enable Google Play Android Developer API (androidpublisher.googleapis.com).
2. Create a dedicated service account, e.g. ewb-play-publisher. No project-wide Owner or Editor permissions are needed.
3. In Google Play Console > Users and permissions invite that service account email. Limit app access to Electrical Workbench; grant View app information and Release apps to testing tracks. Do NOT grant production releases, financial data, orders, admin or account-wide access.
4. In GitHub repository Settings > Environments create google-play-internal. Restrict deployment branches to main. In environment secrets add PLAY_PUBLISHER_CREDENTIALS_JSON with the service account JSON key. Do not paste it into chat, issues, repository files or logs. Rotate/revoke if compromised. Prefer a future keyless Workload Identity Federation setup if key creation is prohibited or for long-term hardening.
5. After merging the verified release PR, create repository Actions variable PLAY_AUTO_PUBLISH_INTERNAL with value true. Leave absent/false until ready. Under Actions > Build Google Play candidate > Run workflow select main and publish_internal; leave billing_sandbox unchecked. For ongoing releases, main pushes matching the workflow paths build/test automatically and upload normal signed AABs only after portal, unit and emulator checks pass.
6. Confirm the new version in Play Console > Internal testing. Google may still require review or publishing actions. Never bypass review errors. If a draft or newer version is present, resolve manually and run a fresh build. Do not run manual Play Console edits while automatic upload is committing.
7. For closed testing and production, promote only reviewed versions manually. Existing testers and tracks are unchanged. Turn off automatic internal uploads by setting PLAY_AUTO_PUBLISH_INTERNAL=false.

The key is for publishing only, not the existing billing verification service. No new version has been uploaded by this implementation until the owner configures credentials and a live API run succeeds. Local policy/transaction tests use mock responses, not Google's servers.
