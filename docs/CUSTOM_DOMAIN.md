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

## Changeover order

1. Merge the server change. Live billing accepts only known production addresses, so **changing `APP_BASE_URL` before this is live turns paid checkout off**.
2. Render, service Settings, Custom Domains: add `electricalworkbench.ca`. Render adds `www` itself.
3. GoDaddy DNS: use the values Render shows. Replace the parked `A @` record, point `CNAME www` at `remote-javafx-portal.onrender.com`, and leave `NS`, `SOA`, `_domainconnect` and `_dmarc` alone. Add no `AAAA` record.
4. Verify in Render and wait for the certificate.
5. Only if Google sign-in is on (`/api/public/auth-options` reports `google: true`; it was off on 2026-12-27). Google Cloud, OAuth client: **add** `https://electricalworkbench.ca/login/oauth2/code/google`. Keep the Render one. Until this is added, Google sign-in fails at the new address.
6. Render environment: set `APP_BASE_URL=https://electricalworkbench.ca`. This is where Stripe returns people after checkout.
7. Check it: `node scripts/verify-live-portal.cjs --base=https://electricalworkbench.ca --attempts=1`, then password sign-in, Google sign-in, and that billing options still load.
8. Only then release the apps that use the new address.

Stripe needs no webhook change. If "Ask ChatGPT" sign-in is in use, register the new callback with OpenAI and set `OPENAI_CHATGPT_REDIRECT_URI=https://electricalworkbench.ca/api/chatgpt/callback`.

To go back, set `APP_BASE_URL` to the Render address. The Render address never stops working.

## Blog address

`/blog` and everything under it redirects to `https://blog.electricalworkbench.ca` when the app's `EWB_BLOG_URL` is set to that address. Leave it unset until that site is live: `/blog` then leads to the home page. Any other value is ignored and logged.

## Email (later)

Planned: `support@`, `info@`, `billing@`, `noreply@`. Choose a mail provider first; it supplies the `MX`, SPF and DKIM records. The domain already has a GoDaddy DMARC record with `p=quarantine`, so mail sent as `noreply@electricalworkbench.ca` without matching SPF or DKIM can land in spam. Then set `MAIL_FROM`, and replace the support address in `MailDeliveryService`, `support.html`, `privacy.html` and `account-deletion.html`.
