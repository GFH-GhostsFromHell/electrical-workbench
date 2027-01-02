# Electrical Workbench technical blog — staging foundation

This folder contains original additions only. The Savoy theme and Embed Any Document Plus plugin are owner-provided commercial packages and are not distributed here.

## Local-only staging

See [local staging instructions](staging/README.md) for the loopback-only Compose stack at `http://127.0.0.1:8088/blog/`. It deliberately has no production configuration and uses its own storage. Original-only ZIPs can be generated with `python wordpress/tools/package_editorial.py --output <new-local-directory>` or downloaded from the editorial CI artifact. The purchased packages must be installed individually on trusted private staging, not uploaded to CI.

## Install in an approved private WordPress staging site

1. Back up staging. Use current supported WordPress/PHP; verify installed versions with Savoy 3.2.5 and Embed Any Document Plus 2.8.9 first. If WooCommerce is required, install a compatible release on staging; do not import its demo content.
2. From the owner's Savoy package, install the parent `Theme Files/savoy.zip`. Do not activate it in production.
3. Install `embed-any-document-plus-wordpress-plugin.zip` from the owner and activate the plugin. Do not enable third-party cloud credentials or API scopes until reviewed.
4. Zip only the `themes/electrical-workbench-savoy` folder (its name should be the single archive root) and install as a child theme. Activate it in staging.
5. Zip only `plugins/ewb-technical-library` in the same manner and install/activate. The plugin retains content if the theme is changed.
6. Create draft articles, Field Work stories and Technical Documents. In the block inserter choose a pattern in Electrical Workbench, then edit it. Use the shared Electrical Topics taxonomy. For galleries, use owned photos or permission-cleared images and remove personal/GPS/employer details before upload.
7. In a new Technical Document, add only a synthetic authorized Google Drive/Docs/Sheets/Slides preview URL, save draft, verify signed-out permissions separately, choose the explicit Approve or reconfirm action and save again. Then publish in staging. New or changed URLs always require a separate review. Existing published/scheduled items must return to draft before changing/revoking their sources. Check public visibility from a separate logged-out window. If a preview fails, use the direct link. Link formats with resource keys, published tokens or non-Google hosts are not accepted in this initial implementation.

The source review is an attestation, not an API-based permission verification; it never changes Google sharing. Document viewers are displayed only on approved public singular pages; the normal WordPress editor should not be used to bypass approval by manually inserting unreviewed files into post content. Do not upload confidential media into public WordPress Media Library. No automatically populated Drive file IDs or school/employer content is included.

## Import a single Google document link

In WordPress admin, open **Technical Documents → Import a Google link**. Paste the share link for one file you selected in Drive, Docs, Sheets, or Slides, give it a draft title, and confirm. The importer stores the canonical preview link and records the importing account and time as private metadata. It performs no Google API calls and downloads no file content. Use the separate publication review on the resulting draft if you intend to publish the embed. Check access from a signed-out browser and confirm your right to publish before approving.

## Source review and change history

The **Google Drive publication review** box defaults to **Keep current review**. Saving a title, excerpt or other ordinary draft edit does not refresh the review timestamp. Choose **Approve or reconfirm** only after checking the exact file's current contents, publishing rights and signed-out access. Choose **Revoke publication approval** to clear the current review before further editing. Changing or removing a link clears its approval even if approval was requested in that save. A separate draft save and publication action are required.

The administrator-only **Private source review history** box displays the latest 20 events (including imports, source changes/removals, approval, reconfirmation and revocation). Each event records the editor account ID, UTC time, previous/current canonical-link fingerprints and previous/current local approval status, without retaining old raw links. Existing reviews remain valid when upgrading; events begin with this version and cannot reconstruct earlier reviews. The protected post metadata remains outside public REST, archives and the finder. History is a local editorial record, not an immutable compliance log or proof of permission: a Google file can change while the link stays constant. No remote permission checks, file revision snapshots, Google API access or sharing changes have been implemented. WordPress database administrators can alter/delete the records, and permanently deleting a post deletes its associated history.

## Build the homepage and finder

Create a page in Gutenberg and insert the **Technical blog homepage** pattern. Set it as the static homepage in the private WordPress staging instance, or use the `[ewb_library]` shortcode on a separate library page. It supports text search, article/story/document type, shared electrical topic, grid/list and page navigation. Add a short public excerpt to each approved entry; the finder does not execute content shortcodes or expose Drive preview metadata. Only public, non-password-protected entries are listed, and documents require a still-valid local review. Review metadata records the most recent review time and account ID privately; it does not confirm actual Google permissions or store Drive revision history.

Insert **Related CEC calculator links** in an article to add editable links to the existing portal calculator categories; remove unrelated items. The portal remains responsible for sign-in and entitlement. CI checks the linked sections against the canonical portal source.

## Article formats, review and Word import

Version 0.5.0 of the plugin adds four article formats, starting electrical topics, a required technical review before an article or field story can publish, `.docx` import with revision records, and Tools, Workbench blog setup. Instructions are in [BLOG_OPERATIONS.md](../docs/BLOG_OPERATIONS.md).

## Local checks

```sh
find wordpress -name '*.php' -print0 | xargs -0 -n1 php -l
php wordpress/tests/drive-source-test.php
php wordpress/tests/publication-policy-test.php
python3 wordpress/tests/check-packages.py
python3 wordpress/tests/check-calculator-links.py
```

These policy tests are isolated PHP tests with mock WP hooks, not substitutes for installed WordPress, Gutenberg, plugin, and full browser/security tests. The separate WordPress integration CI job installs verified WordPress core and an ephemeral database to test synthetic draft/review/REST/finder cases. It never uses commercial packages or the production database. The workflow can be run on PRs; the true Savoy and EAD plugin still require private staging acceptance. See [development roadmap](../docs/WORDPRESS_DEVELOPMENT_ROADMAP.md).
