# Technical blog: hosting, publishing, backup and updates

Status on 2026-12-27: **live**. `https://blog.electricalworkbench.ca` is open to everyone, and `https://electricalworkbench.ca/blog` redirects to it (#232, merged as `eccfb8ea`). It has no articles yet. Search engines may still be asked not to list it: check Settings, Reading in WordPress after the first article is published.

`ewb-backup` was run on the server and produced a complete archive. A restore was tested in CI only.

## Layout and pictures

Deployed 2026-12-27 from commit `28017e7b`. The Blueprint sync reports "already up to date" when only code changed; use **Manual Deploy, Deploy latest commit** on the web service instead.

Child theme 0.5.0 has a magazine layout. Its pictures are original drawings made by `wordpress/tools/build_scenes.py`, so they need no photo licence.

- **Words on the homepage picture:** edit the main heading and first paragraph of the Library page in WordPress. Blocks after them appear lower down.
- **Article pictures (theme 0.7.0):** each article shows the first of these that exists: its featured image, the drawing made for it, the scene for its topic. Set a featured image to use your own photo instead. Only use photos you have the right to publish.
- **Drawings for articles:** `articles/ADDRESS.webp` and `articles/ADDRESS-800.webp` in the theme, where ADDRESS is the last part of the article's link. Changing that address in WordPress drops the article back to its topic scene. To add one, write it in `wordpress/tools/build_article_pictures.py`, then run `python3 render_article_pictures.py ADDRESS` in `wordpress/tools`. Instrument readings in them are decoration, not results from the reports.
- **Latest:** the newest three articles or field stories. The library below leaves them out until someone searches or filters.
- **Workplaces (theme 0.8.0):** the homepage has an On the job section with twelve drawings, one for each kind of place, each with a night and a day version. They follow the reader's clock (day from 7:00 to 18:00) until the reader uses the button. Owner's rules, 2026-12-31: cartoon style in the transmission line's colours, wide views with the electrical work up close, no people, building lights stay on, and lighter versions for lighter themes. `wordpress/tools/build_site_scenes.py` draws them, with `build_site_scenes_wide.py` for eight of them; it also makes a workshop version, for the apps, and the moving parts in `inc/work-motion.php`. `site-motion.css` is the source of the motion styles. Titles and captions are in `ewb_work_scenes()` in `inc/magazine.php`. Some topics without an article drawing use the night version, without motion. They are drawings, not photos of real sites, so do not name a real employer or site beside one.
- **Moving light:** stops with the button on the picture or beside the On the job heading, and never plays for readers who ask their device for less motion.

## Hosting

| Part | Choice | Reason |
| --- | --- | --- |
| Blog | WordPress container and private MariaDB on Render, separate from the app | The app's service and database are never shared with WordPress |
| Address | `https://blog.electricalworkbench.ca` | Scripts from a WordPress theme or plugin cannot use a visitor's signed-in app session, because the address is a different origin |
| `/blog` | The app redirects `/blog` and everything under it to the blog address | DNS cannot route one path of a domain |

A proxy that keeps `/blog` in the address bar would put WordPress on the same origin as app accounts, billing and saved work. A fault in any theme or plugin could then act as the signed-in user. Do not choose that without a separate security review.

### Cost, checked 2026-12-27 on render.com/pricing

| Item | US$ per month |
| --- | --- |
| WordPress, 512 MB | 7.00 |
| MariaDB, 512 MB | 7.00 |
| Disks, 7 GB at 0.25 | 1.75 |
| **Total before tax and usage** | **15.75** |

Extra traffic is 0.15 per GB and an extra custom domain is 0.25, once the workspace plan's allowance is used. The Pro plan includes 25 GB and 15 domains, so the blog address should not add a charge there.

**Approval.** The staging services were created before the owner had approved this cost. On 2026-12-27 the owner confirmed keeping both services at US$15.75 per month before tax and usage. Any larger plan, disk or new service needs a new approval.

## Open the blog

Each step needs the owner. Stop if one fails.

1. Monthly cost: approved 2026-12-27.
2. Deploy the reviewed commit to the staging service. Each start copies the child theme and Technical Library from the image to the disk, so they always match the deployed commit.
3. Finish the WordPress installer with a unique administrator account. Never reuse an app password.
4. Install the parent `savoy.zip` from inside the purchased download, then activate the child theme. Install Embed Any Document Plus if document previews are wanted. Activate Electrical Workbench Technical Library.
5. Open Tools, Workbench blog setup, and run it once the child theme is active. It also applies the Workbench colours, logo and header through Savoy's own options, one time only. Later changes are kept. To change Savoy's own colours and layout, first install **Savoy Theme - Settings Panel** from Appearance, Install Plugins. It comes with the theme. The shop, page-builder and portfolio plugins that Savoy recommends are not needed.

   Install the parent before looking at the theme list: WordPress shows a child theme without its parent as broken and offers to delete it. If the child theme is ever missing, restart the Render service to restore it.
6. Take a backup and restore it (below).
7. The address is listed under `domains` in `wordpress/render/render.yaml`, and GoDaddy has `CNAME blog` pointing to `ewb-editorial-mptg.onrender.com` (added 2026-12-27). Sync the Blueprint in Render and wait for the certificate.
8. `EWB_PUBLIC_ORIGIN` is set in the Blueprint. WordPress uses the blog address, and menu links follow it. Check the site while it still asks for the staging password.
9. `EWB_BLOG_PUBLIC` is `yes` in the Blueprint, at the owner's request on 2026-12-27. Readers no longer need a password. Sign-in and administration still ask for the maintenance password first, on its own page at `/ewb-gate/`. That session lasts eight hours. Changing `EWB_STAGE_PASSWORD` ends every session.
10. In WordPress, Settings, Reading: allow search engines.
11. The app sends `/blog` to the blog by default. Set `EWB_BLOG_URL` to an empty value on the app service to switch that off.
12. Open `https://electricalworkbench.ca/blog` signed out, on a phone and a computer. Only then describe the blog as live.

To close the blog again, set `EWB_BLOG_URL` to an empty value on the app service, then set `EWB_BLOG_PUBLIC` to `"no"` in the Blueprint and sync.

## Publish an article

1. Start from one of the four **Format** patterns, or use Posts, Import a document, with a `.docx` downloaded from Google Docs.
2. Set the article format, electrical topic and excerpt. Save the draft and reload.
3. Open Meta Boxes, complete **Technical review before publishing**, and save the draft again.
4. Publish.

**Many drafts waiting:** open **Posts > Review articles**. It shows one saved draft at a time beside the same four statements, and **Approve and publish** publishes only that article and opens the next. Published articles leave the list. There is no bulk approval, on purpose.

**Attached papers:** an article can show its original report under the summary, as part of the page. Every page of the PDF is drawn one after the other, with no viewer box and no link. The shortcode is `[ewb_paper id="123"]`, where 123 is a PDF in the media library. PDF.js 6.5.438 (Apache 2.0, in `vendor/pdfjs`) draws the pages in the reader's browser. To add one, upload a PDF in Media, or have an administrator send a shared Google link to `POST /wp-json/ewb/v1/paper` (`source`, `title`, `post`, and starting in 0.9.2 `confirm_rights`), which copies the PDF to the blog. A later change in Google Drive does not change the blog's copy. Remove student numbers and classmates' names first. On 2026-12-28 the owner confirmed that he may use the manual, textbook and handout pictures in his 38 college reports, so those pictures are shown. This does not cover CSA code tables. The review page shows the paper too.

**Protected report imports (0.9.2 candidate).** The REST paper importer now requires an existing draft ID (`post`) and an explicit `confirm_rights: true`, in addition to `source` and `title`. It will not import directly into a published entry. The Render image denies static requests to the dedicated protected paper directory. The PHP viewer permits WordPress administrators with edit rights to preview; anonymous readers receive the file only when its original parent is publicly published, not password-protected, and contains the matching paper shortcode. The file endpoint is not cached. Returning that parent to draft or removing the shortcode stops subsequent anonymous requests, although it cannot recall a previously downloaded copy. Unsupported hosts fail closed on new protected imports. No changes are made to external Google permissions.

Existing PDFs and ordinary WordPress Media uploads remain under their original URLs; they are **not** retroactively protected by this update. Do not upload a private draft PDF to ordinary Media. Review old media and plan a backed-up migration separately.

**Media privacy audit (0.9.3).** In WordPress, open **Tools > Media privacy audit** with an administrator account. Start with PDF reports; the All media view also inventories photos and other attachments. Check ordinary media without a public parent first, then ordinary media attached to public posts and protected records marked for attention. The page is read-only and paginated; it provides edit links, not file links, and does not fetch or alter files. For a PDF, choose **Find shortcode references** (0.9.5 candidate) to scan stored ewb_paper shortcodes in current posts, pages, stories and technical documents, 50 candidate entries per page. A blank candidate page does not prove there are no references on later pages. It is not a full references search: direct links, blocks, widgets, templates, revisions and metadata require separate checks. Neither a public parent nor a protected record proves authorization or actual access control. Before relocating or deleting any older attachment, verify a private off-host backup, all embedded uses and rights; preserve public links where authorized. No automated migration is performed.

A draft cannot be published or scheduled unless an administrator's review matches its exact text. There are two exceptions. First, an entry that is only an original paper, with at most a short note, can be released from Posts > Review articles with **Publish original reports**. That records no review, and readers see a notice above the paper saying it is published as written and has not been technically reviewed. The notice goes away after a normal review. At the owner's request on 2026-12-28, an administrator can also publish one written article at a time with **Publish without review** on its review page. That records no review and confirms no statement. Readers see "Not technically reviewed" above the article, also in the feed, until it is reviewed. Editing the article does not remove the notice. An edit to a live article stays online, and readers see "Edited since that review" until it is reviewed again. The review records what a person confirmed. It does not prove that a calculation or code reference is right.

**Rewritten articles (0.9.6).** At the owner's request on 2026-12-31, each original report gets a written article above it with a new title, and the report stays below as the reference. The texts are in `wordpress/plugins/ewb-technical-library/articles/ADDRESS.html`: three header lines (title, excerpt, paper), a blank line, then one HTML element per line. Add the address to `REWRITES` in `wordpress/tools/package_editorial.py`. After a deploy, open **Posts > Rewritten articles**, read one and press **Use this article**. The link, the picture and the stored PDF stay the same. WordPress keeps the earlier version as a revision. No review is recorded, so readers see "Not technically reviewed" until someone reviews it. An article edited by hand is left alone. Recalculate every number from the report's raw readings, and list what the report got wrong.

**Pictures in those articles (0.9.8).** Write `<figure src="NAME.svg" alt="What it shows">Caption</figure>` on its own line. Files live in the plugin's `figures/` folder. `python3 wordpress/tools/build_figures.py` draws the charts. The `.webp` files are the owner's own photos, screen captures and drawings taken from the reports. Crop out title blocks, because they hold a face photo and a student number. Check each photo against the report's table: one showed 287 rpm where the table said 197.

**Courses.** Each post category is a college course, and the course code goes in the category description. The menu item with the CSS class `ewb-course-menu` lists every course that has published work, and the homepage lists them under Browse by course. Give a new report its course category and it appears in both.

**CSA copyright.** Give the document, edition and rule number, and describe the requirement in your own words. Do not paste code text or a complete table without written permission. The review form lists the references it finds and warns about long tables. It cannot recognise copied text.

**Google Drive.** Two routes exist, and neither gives the site access to a Google account:

| Route | Use for | Revision record |
| --- | --- | --- |
| Import a document (`.docx`) | Text that becomes an article | File fingerprint, revision label, date, editor, and earlier text in WordPress revisions |
| Import a Google link | A document shown in a viewer | Link and approval history. Google can change the file without the link changing |

In the proposed 0.9.1 plugin, the Technical Documents list has a private Source review column. When approving or reconfirming a Google link in its draft, you may enter the revision/date label you observed when checking the file. The latest label and history are private; ordinary saves do not pretend to re-review the file. A review becomes due after 90 days. That is a reminder, not automatic permission validation or unpublication. For an inaccessible or changed document, return it to draft and revoke its approval until you have checked it again.

Automatic import and actual source revision/permission checks from Drive need a Google Cloud project and an approved consent screen. They are not built.

## Back up

Run weekly, before every update, and after publishing something important. Set up [Render SSH](https://render.com/docs/ssh) first, and use the SSH address that Render shows for `ewb-editorial`.

```sh
ssh SERVICE_SSH_ADDRESS ewb-backup > ewb-blog-2026-12-27.tar.gz
```

Keep at least the last four weekly copies and three monthly copies, away from Render. The file contains accounts, drafts and the licensed theme. Never put it in this repository, a public link or CI.

Render also takes daily disk snapshots and keeps them for seven days. Render warns against using a disk snapshot to recover a database, so the snapshot does not replace this backup.

## Restore

```sh
ssh SERVICE_SSH_ADDRESS "ewb-restore --replace-this-site" < ewb-blog-2026-12-27.tar.gz
```

A damaged or cut-off file is refused before anything changes. The replaced files stay in `wp-content.before-restore-…` until you delete them. The replaced database is not kept, so take a fresh backup first. Use the same WordPress version that `version.txt` in the backup names. Test a restore every three months on a separate instance.

## Update

Monthly, and at once for a security release:

1. Back up and confirm the file is not empty.
2. Update plugins, then WordPress, in the WordPress dashboard. WordPress core lives on the disk, so rebuilding the image does not update it.
3. Update Savoy from a new ThemeForest download. Changes belong in the child theme, so the parent can be replaced.
4. Do not edit or upload the child theme or Technical Library in WordPress. The next start replaces them with the deployed commit's copies.
5. Redeploy a reviewed commit to update those two and to get PHP and Apache fixes. The site is offline briefly. If Render logs report **Invalid staging password length**, stop retrying the same configuration. The existing guard requires a secret of 32–72 characters using the approved base64-style alphabet; use a securely generated strong value in the Render dashboard. Do not weaken the guard or expose the value in logs, code, or chat. Password rotation ends existing maintenance sessions. Keep the last live deployment until the configuration is corrected.
6. Check the homepage, one article, a search, a filter, one document and sign-in, on a phone and a computer.
7. If something fails, restore.

MariaDB stays on 11.4. A major database version needs its own tested plan.

## Tested and not tested

| Tested | How |
| --- | --- |
| Review rule, `.docx` import, setup, filters, draft privacy | WordPress 7.2 integration test |
| Import, refused publish, review and publish in the block editor | Chromium |
| 320, 360, 390, 430, 768 and 1280 px layouts | Chromium with Savoy 3.2.5, plus 1000 px: home, article, search and topic pages. The phone menu also opens |
| Document page with Embed Any Document Plus 2.8.9 | The viewer is placed at full width with the approved link. Google itself was not reachable from the test, so the preview content was not seen |
| Private and public access rules, 18 addresses in each mode | Local Apache with the image's configuration |
| Backup, damaged backup, restore | Local WordPress and MariaDB. CI repeats it in the Render image |

Savoy and Embed Any Document Plus were tested without WooCommerce, which the blog does not need.

Not tested: a real Google preview, the Render deployment of this version, the `blog` address and its certificate, and real devices.
