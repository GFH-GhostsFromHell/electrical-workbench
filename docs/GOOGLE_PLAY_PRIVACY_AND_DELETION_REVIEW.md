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
