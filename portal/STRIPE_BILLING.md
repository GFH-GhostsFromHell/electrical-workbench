# Electrical Workbench Stripe billing

| Plan | Price |
| --- | --- |
| Tier 1 | Free |
| Tier 2 | CAD $9.99 per month |
| Tier 3 | CAD $19.99 per month |

## Production web checkout

Live billing requires an activated Stripe account and separate live prices, signing secret and API key. Create the recurring CAD prices and set up the live Customer Portal before enabling checkout. Register the live webhook at `https://remote-javafx-portal.onrender.com/api/public/stripe/webhook` for the subscription events listed below. Store live credentials and price IDs in the production Render service environment. Use the production origin in `APP_BASE_URL` (`https://electricalworkbench.ca` or the Render address; see [the domain guide](../docs/CUSTOM_DOMAIN.md)) and set `STRIPE_SANDBOX_ENABLED=false`. Set `STRIPE_LIVE_ENABLED=true` only when the live settings are ready. The production service accepts live credentials and live events only, and the sandbox service accepts test credentials and test events only. Set `STRIPE_LIVE_ENABLED=false` to disable billing endpoints in production. If live subscriptions already exist, coordinate any webhook pause so changes are reconciled before reopening checkout.

## Isolation and configuration

Use a separate application origin and an empty PostgreSQL schema named `electrical_workbench_sandbox`, with a database role restricted to that schema. Set PostgreSQL's search path to that schema only, for example with the JDBC `currentSchema` parameter. Use synthetic accounts and keep production account data, mail, OAuth configuration and secrets out of this environment. The production Render service and its public hostname are explicitly blocked from running sandbox billing. A local sandbox plus Stripe CLI forwarding can exercise the flow without another paid Render service.

In Stripe Sandbox, create or reuse two active CAD prices with interval `month`, interval count 1 and unit amounts 999 and 1999. In the same sandbox, configure a Customer Portal with invoice history, payment method updates, end-of-period cancellation and switching between the two prices. The configured sandbox portal uses immediate upgrades with prorated charges invoiced immediately, end-of-period downgrades and end-of-period cancellations. Checkout uses the dashboard default portal configuration unless an explicit sandbox configuration ID is supplied.

Set these variables on the isolated deployment only. Enter secrets in Render's environment settings or a local secret store.

| Variable | Value |
| --- | --- |
| `STRIPE_SANDBOX_ENABLED` | `true` |
| `APP_BASE_URL` | Sandbox application origin |
| `STRIPE_SECRET_KEY` | Sandbox API credential |
| `STRIPE_WEBHOOK_SECRET` | Sandbox endpoint or Stripe CLI signing secret |
| `TIER_2_STRIPE_PRICE_ID` | Sandbox CAD 999 monthly price |
| `TIER_3_STRIPE_PRICE_ID` | Sandbox CAD 1999 monthly price |
| `STRIPE_PORTAL_CONFIGURATION_ID` | Optional override for the dashboard default Customer Portal configuration |
| `STRIPE_AUTOMATIC_TAX` | Defaults to `false` |

## Webhook and verification

Use the sandbox origin with `POST /api/public/stripe/webhook`. Subscribe to `customer.subscription.created`, `customer.subscription.updated` and `customer.subscription.deleted`. The webhook verifies the Stripe signature and sandbox mode, then reads the subscription from Stripe and maps its configured price to a tier. A Checkout return URL cannot grant access. Active and trialing subscriptions with a recognized price grant access. Other states, including past due, fall back to Tier 1. A subscription with cancellation scheduled remains active until Stripe ends it.

| Scenario | Expected result |
| --- | --- |
| Successful Tier 2 checkout | Signed subscription event grants Tier 2 after processing |
| Declined initial payment | Account stays Tier 1 |
| Renewal using Stripe test clocks | Successful renewal retains access. Failed renewal removes access when Stripe changes the subscription status |
| End-of-period cancellation | Access lasts until the subscription ends, then reverts to Tier 1 |
| Tier 2 → Tier 3 and Tier 3 → Tier 2 | Entitlement follows the effective Stripe price after the update |
| Retry and out-of-order delivery | A duplicate is acknowledged. An older event does not roll back current Stripe state |
| Invalid signature or live-mode event | Webhook rejects the event |
| Production route and account | Sandbox checkout stays disabled and sandbox accounts cannot affect production entitlements |

Refresh the account in web, Android, iOS and Windows after each tier change. Test both the visible controls and the protected server operations, then verify sign-out, offline behavior and reconnect. Use synthetic credentials on each client. Mobile debug sandbox builds use separate app identifiers and require a trusted HTTPS sandbox origin. Production mobile builds use the production origin.

| Client | Sandbox setup |
| --- | --- |
| Web | Open the sandbox origin and sign in as the synthetic test customer. |
| Android | Run Gradle `assembleDebug -PsandboxPortalOrigin=https://sandbox.example.com` and install the debug APK with the `.sandbox` application ID. |
| iOS | Build Debug with an identifier ending in `.sandbox` and set `WORKBENCH_SANDBOX_HOST` to the HTTPS host (without the scheme) in the build settings or the Xcode scheme's launch environment. |
| Windows | Set `PORTAL_URL` to the isolated application origin before launching the desktop app. Use a separate Windows profile if testing with remembered credentials. |

## Local smoke testing

Sign in to Stripe CLI with access to the correct sandbox. Run:

```sh
stripe listen --events customer.subscription.created,customer.subscription.updated,customer.subscription.deleted \
  --forward-to http://localhost:8080/api/public/stripe/webhook
```

Use the listener's signing secret and the sandbox API key in your local environment, along with the two Price IDs and new sandbox admin/customer passwords. Run `bash scripts/run-stripe-sandbox.sh` with Java 21 and Maven installed. It starts a loopback-only portal with an in-memory database, separate from any configured production datasource. Sign in as `stripe-sandbox-tester` with the supplied sandbox customer password. The local database resets after the process exits. Use a single local run for each sequence of Checkout and portal tests. Mobile device testing also needs a reachable trusted HTTPS origin.

## Store distribution

Google Play generally requires Play Billing for in-app sales of digital features. A consumption-only build can recognize qualifying external purchases if it removes in-app purchasing and links that lead to prohibited payment methods. Apple generally requires StoreKit in-app purchase for digital feature unlocks. Check Rule 3.1.3(b) for multiplatform access and Rule 3.1.3(f) for the free stand-alone companion exception. External purchase options depend on storefront and applicable program. The Android and iOS builds currently link to shared web account pages. Review or remove purchase paths from those pages in store builds before enabling any external checkout, or implement the applicable store billing flow. This sandbox work does not add StoreKit or Play Billing.
