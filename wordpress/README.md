# Electrical Workbench technical blog — staging foundation

This folder contains original additions only. The Savoy theme and Embed Any Document Plus plugin are owner-provided commercial packages and are not distributed here.

## Install in an approved private WordPress staging site

1. Back up staging. Use current supported WordPress/PHP; verify installed versions with Savoy 3.2.5 and Embed Any Document Plus 2.8.9 first. If WooCommerce is required, install a compatible release on staging; do not import its demo content.
2. From the owner's Savoy package, install the parent `Theme Files/savoy.zip`. Do not activate it in production.
3. Install `embed-any-document-plus-wordpress-plugin.zip` from the owner and activate the plugin. Do not enable third-party cloud credentials or API scopes until reviewed.
4. Zip only the `themes/electrical-workbench-savoy` folder (its name should be the single archive root) and install as a child theme. Activate it in staging.
5. Zip only `plugins/ewb-technical-library` in the same manner and install/activate. The plugin retains content if the theme is changed.
6. Create draft articles, Field Work stories and Technical Documents. In the block inserter choose a pattern in Electrical Workbench, then edit it. Use the shared Electrical Topics taxonomy. For galleries, use owned photos or permission-cleared images and remove personal/GPS/employer details before upload.
7. In a new Technical Document, add only a synthetic authorized Google Drive/Docs/Sheets/Slides preview URL, save draft, verify signed-out permissions separately, check the explicit review box and save again. Then publish in staging. New or changed URLs always require a separate review. Existing published/scheduled items must return to draft before changing/revoking their sources. Check public visibility from a separate logged-out window. If a preview fails, use the direct link. Link formats with resource keys, published tokens or non-Google hosts are not accepted in this initial implementation.

The source review is an attestation, not an API-based permission verification; it never changes Google sharing. Document viewers are displayed only on approved public singular pages; the normal WordPress editor should not be used to bypass approval by manually inserting unreviewed files into post content. Do not upload confidential media into public WordPress Media Library. No automatically populated Drive file IDs or school/employer content is included.

## Local checks

```sh
find wordpress -name '*.php' -print0 | xargs -0 -n1 php -l
php wordpress/tests/drive-source-test.php
php wordpress/tests/publication-policy-test.php
python3 wordpress/tests/check-packages.py
```

These policy tests are isolated PHP tests with mock WP hooks, not substitutes for installed WordPress, Gutenberg, plugin, and full browser/security tests. The PHP runtime and a real WordPress stack were unavailable in the first development container; run the new PR CI and then a staging acceptance pass before using this with real documents. See [development roadmap](../docs/WORDPRESS_DEVELOPMENT_ROADMAP.md).
