# Play subscription integration — staged, NOT activated

The current release remains consumption-only. Existing Stripe entitlement logic is untouched. Proposed Play products: ewb_tier2_monthly (CAD 9.99), ewb_tier3_monthly (CAD 19.99); base plan monthly. Confirm these identifiers and regional prices in Play Console before integration. Google determines displayed localized prices.

Implemented: read-only server Publisher API v2 verification client; pure validation for account binding, exact supported product/base plan, known state, expiry, acknowledgement state and test-vs-production purchases. Unit tests exercise rejection and entitlement eligibility. The verifier is not exposed by any controller and does not grant access, store tokens, acknowledge purchases or initiate charges.

Mandatory before activation:
- Create Play products and authorized service identity in Console. Use a scoped service account credential from protected deployment configuration; never commit it. Establish sandbox/test mode separation.
- Generate and persist per-account random 256-bit opaque identifiers (do not send raw usernames or emails); bind each token to exactly one owner using a uniqueness constraint. Encrypt tokens at rest and redact them from logs. Resolve linked tokens and replacements.
- Introduce a single transactional billing-provider reservation shared by Stripe checkout and Play purchase initiation. Handle abandoned checkouts, pending purchases, recovery and competing subscriptions; reject duplicate charges safely. Do not implement provider switching by overwriting subscription_tier.
- Store verified purchase entitlement before acknowledgment; acknowledge via Publisher API and reconcile failures. Add verified RTDN delivery (authenticated Pub/Sub push), replay protection, expiry/renewal/cancel/refund/revocation reconciliation, restoration, and audit records. Ensure Stripe webhook updates cannot revoke unrelated Play or enterprise entitlements.
- Integrate current supported Play Billing Library into Play-only Android variant. Query real product details and offers, set obfuscated account identifier, handle purchase callbacks and pending state, restore purchases and refresh entitlements. No price or purchase UI until backend is ready.
- Integrate Play subscriptions into deletion processing, verify test purchases, cross-device entitlements, and no production charges during QA.
- Recheck actual production privacy and Data safety declarations before enabling Play purchases.

References:
https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2
https://developer.android.com/google/play/billing/integrate
https://developer.android.com/google/play/billing/security

## Account binding and provider reservation foundation
`PlayBillingAccountStore` now implements transaction-scoped, account-row-locked generation of stable opaque 256-bit account identifiers, and one new-purchase reservation per account. An identical attempt can be retried, competing attempts are rejected, and existing paid/enterprise entitlements or unresolved Stripe checkout state fail closed. H2 tests cover account separation, concurrency, retries and cascading deletion of the staged records. The class is deliberately not registered as a runtime bean; neither Stripe nor Play calls it yet. It is not a live duplicate-payment prevention guarantee. Release/expiration of reservations requires trusted provider reconciliation and is not implemented. Never activate until both provider entry points use the same transactional protocol, test databases pass, and token storage/entitlement reconciliation are complete.
