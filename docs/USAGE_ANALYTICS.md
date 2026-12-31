# Usage statistics and search engines

## Usage statistics

Off until a person says yes, on every platform. One Google Analytics property, **Electrical Workbench**, web ID `G-4KB6RN9T6E`, in the owner's Analytics account.

| Platform | How it reports | Where the choice is |
| --- | --- | --- |
| Website | `usage.js` loads Google's script only after a yes | Question on the public and home pages; switch on the privacy page |
| Android | `UsageReports.kt` → our server | Question after sign-in; Profile & Settings |
| iPhone, iPad | `UsageReports.swift` → our server | Question after sign-in; Account |
| Windows | `UsageReports.cs` → our server | Question after sign-in; Profile & Settings |

The apps contain no Google SDK or key, and Firebase is not used. `POST /api/public/usage` accepts fixed values only: event (`workbench_open`, `tool_open`), platform, version number, random ID, session number, tool ID. `UsageAnalyticsService` passes them on without the device's internet address, so app reports have no location. Nothing is queued: an offline count is dropped.

Never add an account name, calculation, project name, search text or a full address with its query. Tests on each side check this.

### Settings in Render (owner)

| Name | Value |
| --- | --- |
| `GA_MEASUREMENT_ID` | `G-4KB6RN9T6E`. Unset turns everything off |
| `GA_API_SECRET` | From Analytics: Admin → Data streams → Website → Measurement Protocol API secrets. Needed for the apps only. **Never commit it** |

In Analytics, register `app_platform`, `app_version` and `tool_id` as event-scoped custom dimensions, or reports cannot be split by them.

### Before a store release that contains this

- **Google Play, Data safety:** app interactions and a device or other ID; collected, optional, for analytics; not linked to the account.
- **App Store, App Privacy:** Usage Data (Product Interaction) and Identifiers (Device ID); analytics; not linked to the person; not used for tracking.

These are the owner's declarations. Submit them with the release, not before.

## Search engines

The calculators need a sign-in, so search engines list the pages about them instead: `/tools` and 12 pages under it, with `/`, `/downloads`, `/support`, `/privacy` and `/terms` (`PublicSite.java`).

To change or add one, edit `scripts/generate-public-tool-pages.cjs`, run it, and add the address to `PublicSite.PAGES`. Every number in an example must come from the tool or be arithmetic a reader can repeat; `public-tool-pages.test.cjs` repeats it. Show no Code table, in words or in a picture. Move `PublicSite.UPDATED` to the day the pages changed; the sitemap gives it to search engines. After a release, run **Submit public pages to search engines**.

- `/robots.txt` and `/sitemap.xml`: `SearchEngineController`
- One address per page, also at the Render address: `SearchEngineHeaders`
- Google ownership: `/google9a69fff20bf05fc6.html`, from `SearchEngineController`. Bing ownership: the `msvalidate.01` tag in `index.html`. Keep both, or ownership lapses
- IndexNow (Bing, Yandex, Seznam, Naver): run **Submit public pages to search engines** after public pages change

- Listing: the title, description, picture (`/tools/share.png`) and site name for the home page are in `index.html`; the calculator pages get theirs, and their place under Calculators, from the generator. No app rating markup: Google wants real ratings with it

Search Console's "Page with redirect" is normal for `http://electricalworkbench.ca/` (goes to https) and `/calculators.html` (goes to sign-in). It is not an error and needs no fix. The buttons that open a calculator carry `nofollow`, so fewer sign-in addresses are reported. On 2026-12-30 the 404, 5xx and robots.txt entries were all WordPress addresses on the blog that are not pages.

### Blog

`blog.electricalworkbench.ca` is public since 2026-12-27, allows search engines and has its own `/wp-sitemap.xml`. It has no articles yet, so there is little to list. A Google DNS record at GoDaddy (TXT on `@`) verifies the site and the blog together in Search Console; keep it. Still to do: add the blog to Bing. The blog has no usage statistics; add the same consent question before any.
