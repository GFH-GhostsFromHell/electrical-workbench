# electricalworkbench.ca

The site stays one Render service (`remote-javafx-portal`, `srv-dbj3eoc9v7es73916h1g`) with one database.

| Address | What answers |
| --- | --- |
| `https://electricalworkbench.ca` | The portal |
| `https://www.electricalworkbench.ca` | Render redirects it to the main address |
| `/downloads`, `/privacy`, `/terms`, `/support` | Public pages. The `.html` addresses keep working |
| `https://remote-javafx-portal.onrender.com` | The same portal. **Do not disable it or redirect it** |

`api.electricalworkbench.ca` is not used. The API and AI Assist run in the same service as the pages, and the browser session is a same-origin cookie. A second name would need cross-origin sign-in and uses another custom domain. Add it only if the API is hosted separately.

## Why the Render address must stay on

- Installed Android, Windows, iPhone and retired JavaFX apps have it built in.
- Browsers store unsynchronized worksheets per address. A redirect would hide work saved at the old address.
- The live Stripe webhook is registered there.

## Where each address is set

| Part | Setting |
| --- | --- |
| Server | `ProductionOrigins.java`. `APP_BASE_URL` in Render overrides it for one deployment |
| Android | `productionPortalOrigin` in `android-client/app/build.gradle.kts` |
| iPhone and iPad | `PortalEndpoint` in `PortalBrowser.swift` |
| Windows | `OnlinePolicy.cs` |
| Saved-work copy | `site-move.js` |

`site-move.test.cjs` fails if these disagree or if another source file spells out a production address. The Windows updater does not use the portal: it reads GitHub releases and checks size and SHA-256 (`PreviewUpdates.cs`), so the address change cannot break it.

## Work saved on a device

Browsers keep saved work per address. One-line drawings, drafts and calibration notes that do not sync would otherwise look lost at the new address. The apps copy it before the first page opens: one try, then a second with more time, then again at the next launch.

- **Website:** the old address offers **Copy my work**, which opens `/move-work.html` at the new address and copies it there.
- **Android direct download, iPhone online pages, Windows online pages:** the app copies it once by itself, on the device, without a connection.
- **Google Play edition and worksheets packaged in the Windows and iPhone apps:** they have their own address and are not affected. The App Store edition names each account's worksheet storage after the former address (`AppStorePolicy.worksheetStoreKey`). Keep that name: a new one would hide every saved worksheet.

The copy only adds. Drawings and record lists from both addresses are joined, the copy at the new address wins, and nothing at the old address is removed. Drawing files kept by Plan takeoff are not copied; add the file again.

## Changeover status (2026-12-27)

| Step | Status |
| --- | --- |
| GoDaddy DNS: `A @ 216.24.57.1`, `CNAME www remote-javafx-portal.onrender.com`, no `AAAA` or `CAA` | Done, checked in public DNS |
| Render custom domain and certificate | Working. `www` and `http` go to the main address |
| Server accepts the domain for live billing | Live |
| Android 0.1.759 and later, Windows 0.8.32 and later use the domain | Published, checked inside the APK and both installers |
| iPhone | `main` and `release/ios-remaining-tools` use the domain. TestFlight builds up to 2026-12-27 use the Render address, which works |

## Settings that need the owner

1. **Render environment:** `APP_BASE_URL` should be `https://electricalworkbench.ca` or unset. It decides where Stripe returns people. If `OPENAI_CHATGPT_REDIRECT_URI` is set, it should be `https://electricalworkbench.ca/api/chatgpt/callback` or unset.
2. **Google sign-in** was turned on by the owner on 2026-12-30 (Google Cloud project CEC Workbench, client "Electrical Workbench website", both callback addresses). A complete sign-in has not been confirmed yet. See [the Google guide](GOOGLE_SIGNIN_SETUP.md).
3. **Stripe:** leave the live webhook on the Render address. The Customer Portal's own links (privacy, terms, default return) are set in the Stripe dashboard and should use the new address.
4. **Google Play Console, App Store Connect:** website, privacy, support and account-deletion links should use the new address. The old links keep working.
5. **Google Play purchases** are verified only in the separate sandbox. They are not live, so there is nothing to move. Real-time notifications for the sandbox stay on the sandbox's address.
6. **iPhone:** upload a TestFlight build from the release branch when ready.

## Checks

- `node scripts/verify-live-portal.cjs` reads the live site: exact commit, public pages, certificate life, `www`, the former address, email and checkout settings. It runs every six hours and after each release.
- `Verify production addresses` runs registration, email verification, sign-in, recovery, sync, plans, Stripe signatures, the Google and ChatGPT return addresses and deletion requests at both addresses, against the packaged server with disposable accounts.
- Neither one makes a real purchase or signs in with Google. Those need a person with a sandbox payment method or a test Google account.

## Going back

Nothing here changes the database, accounts, plans or records, so there is no data to restore.

- **Website release:** in Render, open the service's Events or Deploys and roll back to the last good deploy, or revert the merge on `main`. Turn automatic deploys on again after a rollback.
- **Stripe return address only:** set `APP_BASE_URL=https://remote-javafx-portal.onrender.com`.
- **Domain, DNS or certificate failure:** people can use the Render address at once. Installed apps that use the new address keep their offline tools, but online features wait until the domain answers. Restore the DNS records above first.
- **An app release:** publish a higher version built from the previous good source. Do not delete a release: Windows and Android never install a lower version.

Never disable or redirect the Render address while apps from before the change are in use.

## Blog address

`/blog` and everything under it redirects to `https://blog.electricalworkbench.ca`, which has been public since 2026-12-27. The sign-in page links to it. To switch both off, set `EWB_BLOG_URL` to an empty value in the app's Render environment: `/blog` then leads to the home page. A mistyped value also switches them off and is logged.

## Email (later)

Planned: `support@`, `info@`, `billing@`, `noreply@`. Choose a mail provider first; it supplies the `MX`, SPF and DKIM records. The domain already has a GoDaddy DMARC record with `p=quarantine`, so mail sent as `noreply@electricalworkbench.ca` without matching SPF or DKIM can land in spam. Then set `MAIL_FROM`, and replace the support address in `MailDeliveryService`, `support.html`, `privacy.html` and `account-deletion.html`.
