# Google Play privacy and deletion release review (draft; not a published policy)

## Findings and provisional Data safety inventory
Do not submit these as final declarations until actual production configuration, every supported Android route, third-party SDK and processor, retention periods and backup handling are verified.

| Data | Source / use to verify | Candidate assessment |
|---|---|---|
| Email, display name, username, password hash and identity provider identifiers | ClientAccountStore; authentication, recovery, account provisioning | Collected for account management; password transmitted over HTTPS and stored as a server hash. Confirm local credential storage and backup behavior. |
| Profile avatar | client_account avatar_data | Existing web account may contain it; confirm whether Play edition can upload, read or synchronize. |
| User-created records, calculation inputs, work logs, inspections, projects and notes | MobileAccountSync, AccountSyncResource, FieldOperationsService | Cloud synchronization and account features; inspect actual fields, attachments and access. |
| Enterprise membership, tasks, messages, field evidence, access events and credentials | EnterpriseAccountService, FieldOperationsService, TradeCredentialResource, CredentialVault | May include personal information and shared organizational records; verify scope in Play variant and retention obligations. |
| Subscription state / provider identifiers | TierCheckoutService, Stripe | Play candidate has no purchase UI; existing account entitlement may reflect Stripe transactions. Audit data actually received/transmitted by this variant. |
| Device/app diagnostics and server logs | Hosting and network configuration | Verify logging, IP address retention, telemetry and actual SDKs. |
| Account deletion requests | account_deletion_request | Canonical username and request timestamp, admin-only queue. |

Processors to verify: Render (hosting/database), actual configured email delivery provider, Stripe (web billing), Google identity provider where used, other integrations accessed by Play routes. Do not assert no sharing, no ads, or complete encryption/retention guarantees before verification.

## Deletion request implementation
Android Profile & Settings includes explicit request confirmation; authenticated POST /api/profile/account-deletion-request records one request for the signed-in enabled customer. The external web entry is /account-deletion.html (public page; requires sign-in before submission). Admin queue GET /api/admin/account-deletion-requests is restricted by the existing admin route rule. The web and mobile interfaces report request recorded, NOT deletion complete. No live customer records have been removed.

## Operational completion — mandatory before submission
1. Assign a verified support contact and administrator to review the queue on a defined schedule; verify account ownership and communicate acknowledgement, expected processing timeline and completion. Provide a way to recover access without reinstalling the app.
2. Inventory all user-linked rows and files, OAuth credentials, verification codes, workspace sync records, profile and backups, enterprise ownership and membership, field tasks, shared records, evidence, credential vault and payment identifiers. Inspect live schema and ownership relationships without exporting personal records.
3. Cancel active subscriptions when requested and authorized; resolve enterprise/shared records appropriately; revoke sessions, credentials and account access; delete account and associated personal data rather than merely disable the account. Define and disclose legally required retention exceptions and backup expiry.
4. Implement and test a least-privilege deletion transaction/runbook against disposable test data, including Stripe cancellation and retries, failure recovery, shared-record ownership, case-insensitive identity, and preventing stale sessions or sync from recreating deleted records. Never execute against real users in a test.
5. Test authenticated request from native app and browser, unauthorized access, duplicate submissions, admin-only queue, completion and customer communication. Confirm support contact and retention schedule with owner.
6. Publish a reviewed public privacy policy and verify it and the deletion URL without authentication (request itself may require authentication). Do not mark account deletion or policy compliance complete until actual processing is available.
7. Complete Play Console Data safety form and reviewer access using the verified findings; do not submit draft assumptions.

Official references: https://support.google.com/googleplay/android-developer/answer/13327111 and https://support.google.com/googleplay/android-developer/answer/10144311 .

### Source and deployment findings, December 7, 2026

The Android remembered session includes a username, password and cached entitlement information encrypted with AES-GCM using an Android Keystore key. The ciphertext is written under noBackupFilesDir. Worksheet histories and native project data have separate local storage. The Play manifest disables platform backup and excludes app storage from device transfers. Explicit sign-out clears remembered authentication. Verify revocation on reconnect and account separation for every per-device store.

The optional ChatGPT connection stores provider tokens encrypted on Android and the portal has a separate connection table. Verify enabled integrations and provider revocation before completing Data safety. Registration and recovery use an SMTP provider. Credential audit code purges events older than 180 days, which does not establish a retention duration for other records or backups.

The seeded customer can be recreated at portal startup by ClientAccountStore if its row is missing. Google OIDC can create accounts on first sign-in. AccountSyncResource keys writes by authenticated principal and does not itself check that the customer row still exists. An erasure implementation must account for bootstrap, stale sessions, pending verification records and synchronized writes, including writes concurrent with deletion. A database row deletion alone cannot fulfil an erasure request.

### Operator processing for standalone personal accounts

The support mailbox is brynflewelling91@gmail.com. Verify control of the registered address and the authenticated queue entry, record the user's confirmation in the restricted support case and check for any legal hold. Tell the customer which device-local copies require their action. Handle linked providers, paid accounts, enterprise data, other people's work and pending retention decisions through individual review.

For a verified standalone Tier 1 password account with no shared or provider obligations, the PostgreSQL maintenance operation is in `portal/operations/erase-personal-account.sql`. Use a maintenance window with all portal instances stopped and drained. The script rejects concurrent database clients, the configured seed and admin names, ambiguous case collisions, absent requests and known shared or provider relationships. Verify the actual database, schema, deployment seed username and administrator name. Supply credentials through the operator's protected database configuration.

    psql -X -v ON_ERROR_STOP=1 -v username="$CONFIRMED_USERNAME" \
      -v seed_username="$DEPLOYED_SEED_USERNAME" -v admin_username="$DEPLOYED_ADMIN_USERNAME" \
      -f portal/operations/erase-personal-account.sql

The transaction removes the account, authentication/profile data, owned cloud records, recovery codes, device records, uploaded credentials and request. The resulting receipt holds a random identifier, completion timestamp and a digest of the retired username. Database guards prevent reinsertion of the old username or synchronized records under it. The digest is pseudonymous personal data. Define its retention and protect it when reconciling restores. Record the receipt only after a successful commit. Restore service, check authentication rejection, notify the verified requester of completion, and document any remaining backup or provider exceptions in the support case. A support operator must perform the notification.

A disposable PostgreSQL 16.2 database and a local portal instance exercised authenticated HTTP request intake, refusal while the live portal held connections, a subscription hold with rollback, private-account erasure, isolation of another user's project, receipt creation and rejection of a stale case-variant sync insert. The operation has not been run on customer data. Confirm operational retention, backup reconciliation and recovery, and procedures for paid and shared records before enabling routine production processing.

### Deletion review tracking
The pending queue now exposes a restricted administrator UI and status stages for customer ownership verification, billing/provider review and shared-record review. The external deletion page can retrieve the authenticated customer's own pending request status. Stages never mark deletion complete; the operator must still perform the verified deletion and notify the customer. Paid, linked-provider and enterprise cases remain manual review holds until cancellation, provider obligations, retention and ownership are resolved. No production customer data is accessed or deleted by this change.

### Paid and shared-account operator review
Use `portal/operations/account-deletion-preflight.sql` with the verified exact username in a read-only PostgreSQL transaction; it produces counts of shared records and provider holds without exposing contents or payment identifiers. Preserve the count report in the authorized support case, confirm account ownership and retention obligations, and do not erase another organization's records. A former standalone Stripe subscriber can use the existing guarded erasure operation with the additional `-v provider_approval=VERIFIED_TERMINAL_STRIPE` only after an operator independently verifies terminal subscriptions, no open/pending checkout, correct final base tier and any payment-record retention requirements with Stripe. The operation still refuses nonterminal Stripe subscriptions, linked identity providers, unresolved Play reservations/ledger rows, shared records, reserved identities and ambiguous usernames. Default free-account behavior is unchanged. Enterprise account owners or members require an authorized ownership transfer/reassignment or documented retention/anonymization procedure before any erasure. Do not modify shared records in bulk or clear provider fields to circumvent these holds. No customer erasure or subscription cancellation was executed. Full Play-provider cancellation/reconciliation and enterprise erasure workflows remain unverified and incomplete.

### Guarded terminal Play deletion
A previously paid standalone password account with fully reconciled Play history may be processed using `provider_approval=VERIFIED_TERMINAL_PLAY` (or `VERIFIED_TERMINAL_STRIPE_AND_PLAY` if both providers were used), only after independently verifying cancellation, no unresolved purchase attempt or payment obligation, and required record retention. The SQL checks that all nonsuperseded Play tokens are in fresh terminal states and that no Play grant remains; unknown, active, abandoned and stale purchase evidence is refused. Billing records cascade with the account, so retain required financial records separately under the applicable retention policy before erasing. The new disposable PostgreSQL workflow tests these guards using simulated provider evidence, not actual payment activity. Shared enterprise data and linked identity accounts still require case-specific transfer, consent and retention procedures; the script refuses them rather than deleting others' records.
