# Google Play first-release preparation

Status: **candidate only; not authorized for production upload until gates below pass.**
Package: com.gfh.electricalworkbench. Free download, Tools category (proposed). API target 36, minimum 26.

## Build
Use the Build Google Play candidate workflow on the release preparation branch. It runs Android unit tests and bundles the dedicated playRelease build type. The artifact is explicitly named signed or unsigned; an unsigned artifact cannot be uploaded. The direct APK workflow is unchanged. Do not distribute this candidate as a replacement for the direct APK until signing compatibility is checked.
The Play build disables the startup/periodic APK updater and removes REQUEST_INSTALL_PACKAGES using a manifest overlay. Verify the final bundle manifest using bundletool, test cold launch, returning/offline users, and settings on a real device. Confirm no other APK installation path exists.
The workflow uses existing Android signing secrets if configured. Confirm the chosen upload key and Play App Signing certificate before first upload; decide whether to import the existing app-signing key or use Google's generated key (which may prevent in-place migration of sideloaded installations). Use increasing version codes for subsequent Play releases. Never commit the keystore or passwords.

## Payment policy — release blocker
Existing app account WebViews can expose Stripe registration and paid upgrade flows. Do not upload as a production-ready build. Implement either Play Billing with server-validated purchase tokens, subscription lifecycle/RTDN, account entitlement synchronization, restore and cancellation handling; or a consumption-only Play edition with no external payment links, purchasing or steering in any native, embedded, redirected or offline content. Verify every navigation route, signup and account management flow and existing subscriber access. Preserve Stripe web billing and direct APK behavior. Do not claim Play Billing implemented until end-to-end tests pass.
Official policy: https://support.google.com/googleplay/android-developer/answer/9858738
FAQ: https://support.google.com/googleplay/android-developer/answer/10281818

## Draft listing
Name: Electrical Workbench
Short description: Electrical calculators, conduit bending, field tools and project worksheets.
Full description:
Electrical Workbench brings practical electrical calculation and installation worksheets together in one place for electricians, apprentices and electrical technologists. Review conduit bend markings, pull-box sizing, voltage drop, motor and transformer calculations, industrial field arithmetic and troubleshooting references. Save supported worksheets and project records, and access selected native calculators offline. Some features require an account and internet access; feature coverage varies by account and platform.
Designed around Canadian electrical practice, the app is an informational tool, not a substitute for the official electrical code, equipment instructions, qualified design, inspection or safe work procedures. Results and assumptions must be independently checked. Not officially code-certified or endorsed by a regulator.

## Play Console requirements (verify actual account)
- Create app, default language English (Canada) if offered, free download, app category Tools (proposed).
- Prepare actual Android screenshots and original 512 x 512 store icon and 1024 x 500 feature graphic. Do not use desktop screenshots as Android screenshots.
- Confirm verified support contact, privacy policy URL and an accessible account deletion URL; ensure both in-app and web deletion routes satisfy policy.
- Complete Data safety from an actual data-flow audit including authentication, email, stored project records, uploads, diagnostics, backups, security and retention/deletion; do not guess declarations. Complete ads, audience, content rating and app access declarations. Provide a non-production review account without personal or customer data.
- Confirm app signing, upload a signed AAB to internal testing only after validating build and compliance. Test on supported Android devices.
- If personal developer account was created after 13 November 2023, run a closed test with at least 12 testers continuously opted in for 14 days before applying for production access.
- Review Play policy, app quality, testing results and safety limitations before submitting production release.
Testing policy: https://support.google.com/googleplay/android-developer/answer/14151465
Release guide: https://support.google.com/googleplay/android-developer/answer/9859348

No store listing, signing enrollment, test-track submission, or production approval is asserted by this document.

## Consumption-only candidate progress (2026-12-07)
The initial bundle CI run 47868529821 passed unit tests and produced a signed candidate artifact. Subsequent changes add a bundled password-account creation/recovery UI that always requests Tier 1, ignores checkout responses and allows only the six account API routes. Main workspace Play WebViews are limited to six bundled calculator pages; unreviewed hosted worksheets and the profile/billing portal are temporarily unavailable in this candidate. Existing native sign-in and server-provided entitlements are retained. This is a restricted test candidate, not full feature parity or a verified policy-compliant release. Review other native activities, API redirects, error text, account flows and external intents; restore cloud functionality using audited payment-free routes. No Google Play Billing implementation is claimed. Direct APK and web Stripe flows are unchanged.
A Play-specific launcher icon has been added. Actual Android screenshots, privacy policy/data inventory, account deletion pathway, reviewer credentials, signing enrollment and Play Console declarations remain outstanding. A new CI run must pass after these changes; do not upload the earlier candidate (it contains the previous account flow).

## Release verification update, December 7, 2026

The Play Console showed the BAF Consulting personal account's first-app form. Google reported the package name available. English (Canada), App and Free were available. The app creation form requires a developer-policy declaration, Play App Signing terms and a US export certification. No app or testing track has been created.

The Play candidate packages fourteen local worksheet pages and their static dependencies, including burial depth, strut racks, motor and drive selection, overhead layouts, termination torque, receptacle planning, existing residential service capacity and industrial commissioning. Local WebView storage is scoped by signed-in username. The hosted engineering worksheet has a separate route that enforces the existing account feature and removes links to the web portal. Deploy and test the route before including it in a Play release. Project saves that require the hosted API still require integration and verification in local worksheets.

The workflow verifies the actual AAB's package, version code, target SDK, installer permissions and worksheet scripts and styles. Its version code is 377 plus its workflow run number. Compare the direct APK version code and both signing certificates again at each release. The pipeline also exercises cold start and sign-in navigation on an emulator and exports actual images when that job succeeds. Exercise authenticated tools, offline access, restore and synchronization on physical devices and verify screenshots before listing publication.

### English (Canada) listing copy

**Short description**
Electrical calculators, conduit bending, field tools and project worksheets.

**Full description**
Plan conduit bends, lay out pull boxes and work through electrical calculations on the job. Electrical Workbench brings field worksheets together for electricians, apprentices and electrical technologists working in Canadian electrical practice.

Use bend marks and 3D views to plan conduit offsets. Review voltage drop, transformer loading and motor starter options. Explore burial layouts, strut racks and receptacle layouts. Selected worksheets work offline after sign-in. Cloud features require internet access and depend on your account.

Review inputs, equipment ratings and assumptions before using a result. Code references are starting points for checking the applicable code edition and provincial amendments. Confirm installation decisions against the official code, manufacturer instructions and applicable inspection requirements. Calculator verification varies by worksheet.

**Release notes for internal testing**
Test the Play-managed Android build, offline field worksheets, engineering workspace access and account registration and recovery. Existing account entitlements apply. In-app subscription purchases are unavailable in this candidate.

### Outstanding evidence for production

- Confirm actual public support address, processors, data retention, backup expiry, enterprise shared-record treatment and code-content licensing. The production service returned HTTP 401 to signed-out requests to /privacy.html and /account-deletion.html on December 7.
- Complete deletion processing and notifications, session invalidation and stale sync tests. The request queue covers intake only.
- For subscriptions, the Play candidate uses existing entitlements. Play products, token verification, acknowledgement, RTDN, restoration, subscription transitions and protection against simultaneous Stripe and Play purchases still require implementation and end-to-end provider tests.
- Verify all native, WebView and external navigation, server and offline tier gates, authenticated project synchronization, cloud credentials, bulletin feed, offline operation, cross-platform entitlement refresh, accessibility, orientation and screen sizes.
- Reconcile calculator limitations with the CEC verification register and confirm rights to distribute reference content. No regulator certification is claimed.
- Verify agreement and export declarations, signing certificate choice, upload certificate, support, Data safety, app access, ads, target audience, content rating, territories, reviewer account, internal track and pre-launch results. Verify account-specific production access, any closed testing obligations and actual tester participation before submission.

### Verified portal deployment and signing

PR #69 deployed the privacy policy, public deletion request instructions and entitlement-checked engineering route. On December 7, the production build endpoint returned commit 37365c856d9c57d97f9e88fe5b8f6ab4af8c6a2e. Both /privacy.html and /account-deletion.html returned HTTP 200 without authentication and displayed the owner-confirmed support email. The operator erasure procedure and its remaining limits are recorded in the privacy and deletion review.

The Play upload certificate from the signed build for commit 510d08e8 and the certificate verified on direct Android release 0.1.377 both have SHA-256 fingerprint 4405e31c41447fc7d24c0abcf9981b8b739010bc53f0747109750f617f195044. Google has not yet enrolled an app-signing key for this app. Recheck the actual Play app-signing certificate and test an in-place upgrade before promising migration.

The existing icon is a 512 × 512 PNG and the feature graphic is a 1024 × 500 PNG. Emulator screenshots show the actual account-access and sign-in screens at phone and tablet sizes. Authenticated field-work screenshots remain outstanding.
