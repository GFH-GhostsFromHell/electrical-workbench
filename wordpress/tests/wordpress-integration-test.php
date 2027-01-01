<?php
/** Run only via wp eval-file on a disposable, synthetic WordPress installation. */
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || ! defined( 'EWB_DISPOSABLE_FIXTURE' ) || ! EWB_DISPOSABLE_FIXTURE ||
    'ewb_fixture' !== DB_NAME || 'http://127.0.0.1/blog' !== untrailingslashit( get_option( 'home' ) ) ) {
    throw new RuntimeException( 'Requires a disposable loopback WordPress fixture.' );
}

function ewb_check( $condition, $message ) {
    if ( ! $condition ) {
        throw new RuntimeException( $message );
    }
}
// Record a review of the saved draft exactly as the editor form does.
function ewb_review_fixture( $id, $changes = array() ) {
    $_POST = array_replace( array(
        'ewb_article_nonce' => wp_create_nonce( 'ewb_article_review_' . $id ), 'ewb_edition' => 'Synthetic edition',
        'ewb_revision_note' => 'First issue', 'ewb_confirm' => array_fill_keys( array_keys( ewb_review_statements() ), '1' ),
    ), $changes );
    wp_update_post( array( 'ID' => $id, 'post_status' => 'draft' ) );
    $_POST = array();
}
function ewb_fixture( $type, $title, $status = 'publish', $extra = array() ) {
    if ( 'publish' === $status && in_array( $type, ewb_reviewed_types(), true ) ) {
        $id = ewb_fixture( $type, $title, 'draft', $extra );
        ewb_review_fixture( $id );
        wp_update_post( array( 'ID' => $id, 'post_status' => 'publish' ) );
        ewb_check( 'publish' === get_post_status( $id ), 'A reviewed entry must publish' );
        return $id;
    }
    $id = wp_insert_post( array_merge( array(
        'post_type' => $type, 'post_title' => $title, 'post_status' => $status,
        'post_content' => 'Synthetic test fixture', 'post_excerpt' => 'Synthetic public summary',
    ), $extra ), true );
    ewb_check( ! is_wp_error( $id ) && $id > 0, 'Could not create fixture' );
    return $id;
}

$admin = get_user_by( 'login', 'ewb-fixture-admin' );
ewb_check( $admin && function_exists( 'ewb_render_library' ), 'Fixture admin/plugin missing' );
wp_set_current_user( $admin->ID );
// The importer stores only a selected link and creates an unapproved draft.
$import_form = array(
    'title' => "Synthetic imported owner's document",
    'source' => 'https://docs.google.com/spreadsheets/d/SyntheticImported123456/edit?usp=sharing',
    'confirm_draft' => '1',
    'ewb_import_nonce' => wp_create_nonce( 'ewb_import_drive_draft' ),
    'post_status' => 'publish',
    'meta_input' => array( '_ewb_drive_approval' => 'forged' ),
);
$bad_nonce = ewb_create_drive_draft( array_replace( $import_form, array( 'ewb_import_nonce' => 'invalid' ) ) );
ewb_check( is_wp_error( $bad_nonce ) && 'ewb_import_nonce' === $bad_nonce->get_error_code(), 'Import must reject unauthorized form actions' );
foreach ( array(
    array( 'confirm_draft' => '' ),
    array( 'source' => 'https://example.invalid/file/d/SyntheticImported123456/view' ),
    array( 'source' => array( 'unexpected' ) ),
) as $bad_fields ) {
    $invalid = ewb_create_drive_draft( array_replace( $import_form, $bad_fields ) );
    ewb_check( is_wp_error( $invalid ) && 'ewb_import_invalid' === $invalid->get_error_code(), 'Import must reject missing consent and unsupported links' );
}
wp_set_current_user( 0 );
$forbidden = ewb_create_drive_draft( $import_form );
ewb_check( is_wp_error( $forbidden ) && 'ewb_import_forbidden' === $forbidden->get_error_code(), 'Import must require administrator access' );
wp_set_current_user( $admin->ID );
$imported = ewb_create_drive_draft( $import_form );
ewb_check( ! is_wp_error( $imported ) && 'draft' === get_post_status( $imported ), 'Import must always create a draft' );
ewb_check( get_post( $imported )->post_title === $import_form['title'], 'Import must preserve the editable title' );
ewb_check( 'https://docs.google.com/spreadsheets/d/SyntheticImported123456/preview' === get_post_meta( $imported, '_ewb_drive_preview', true ), 'Import must store a canonical link' );
ewb_check( (int) get_post_meta( $imported, '_ewb_imported_by', true ) === $admin->ID && get_post_meta( $imported, '_ewb_imported_at', true ), 'Import audit metadata must be stored' );
$import_events = get_post_meta( $imported, '_ewb_source_event', false );
ewb_check( 1 === count( $import_events ) && 'imported' === $import_events[0]['event'] && (int) $import_events[0]['actor'] === $admin->ID && false === $import_events[0]['approved_after'], 'Import records a private unapproved event' );
ewb_check( false === strpos( wp_json_encode( $import_events ), 'SyntheticImported123456' ), 'Import event contains no raw Drive identifier' );
ewb_check( null === ewb_approved_preview( $imported ) && ! get_post_meta( $imported, '_ewb_drive_approval', true ), 'Import must discard request fields that could grant approval' );
wp_update_post( array( 'ID' => $imported, 'post_status' => 'publish' ) );
ewb_check( 'draft' === get_post_status( $imported ), 'An imported draft still needs a separate source review' );

// Article review: nothing publishes without a complete review of the exact saved text.
$gated = ewb_fixture( 'post', 'Gated article', 'draft', array( 'post_content' => "Rule 8-104 and Table 2 and Rule 14-100(b). It's a \\\\ test." ) );
foreach ( array( 'publish', 'future' ) as $wanted ) {
    wp_update_post( array( 'ID' => $gated, 'post_status' => $wanted, 'post_date' => '2099-01-01 00:00:00', 'post_date_gmt' => '2099-01-01 00:00:00', 'edit_date' => true ) );
    ewb_check( 'draft' === get_post_status( $gated ), "Unreviewed article must not become $wanted" );
}
$direct = wp_insert_post( array( 'post_type' => 'post', 'post_title' => 'Direct', 'post_content' => 'x', 'post_status' => 'publish' ) );
ewb_check( 'draft' === get_post_status( $direct ), 'A new article must not publish directly' );
$request = new WP_REST_Request( 'POST', '/wp/v2/posts/' . $gated );
$request->set_param( 'status', 'publish' );
rest_do_request( $request );
ewb_check( 'draft' === get_post_status( $gated ), 'The block editor route must not bypass review' );
$partial = array_fill_keys( array_keys( ewb_review_statements() ), '1' );
unset( $partial['copyright'] );
ewb_review_fixture( $gated, array( 'ewb_confirm' => $partial ) );
ewb_check( null === ewb_latest_review( $gated ), 'All statements are required' );
ewb_review_fixture( $gated, array( 'ewb_article_nonce' => 'invalid' ) );
ewb_check( null === ewb_latest_review( $gated ), 'A forged form is refused' );
ewb_review_fixture( $gated );
ewb_check( null !== ewb_latest_review( $gated ), 'A complete review is recorded' );
wp_update_post( wp_slash( array( 'ID' => $gated, 'post_content' => 'Changed after review', 'post_status' => 'publish' ) ) );
ewb_check( 'draft' === get_post_status( $gated ), 'Text changed after review must not publish' );
ewb_review_fixture( $gated );
$request = new WP_REST_Request( 'POST', '/wp/v2/posts/' . $gated );
$request->set_param( 'status', 'publish' );
$request->set_param( 'date', '2020-01-01T00:00:00' );
rest_do_request( $request );
ewb_check( 'publish' === get_post_status( $gated ), 'A reviewed article publishes from the block editor' );
wp_update_post( array( 'ID' => $gated, 'post_content' => 'A later correction' ) );
ewb_check( 'publish' === get_post_status( $gated ), 'Editing a live article must not take it offline' );
ewb_check( ! hash_equals( ewb_latest_review( $gated )['fingerprint'], ewb_post_fingerprint( get_post( $gated ) ) ), 'A live edit is recognised as unreviewed' );
wp_delete_post( $gated, true );
$quoted = ewb_fixture( 'post', "Owner's \\\\ quoted", 'publish', array( 'post_content' => "It's \\\\ \"quoted\"" ) );
wp_delete_post( $quoted, true );
ewb_check( array( 'Rule 8-104', 'Table 2', 'Rule 14-100(b)' ) === ewb_find_code_references( '<p>Rule 8-104, <b>Table 2</b> and Rule 14-100(b). The table is round.</p>' ), 'Code references are listed for the reviewer' );
ewb_check( 3 === ewb_longest_table( '<table><tr><td>1</td></tr></table><table><tr></tr><tr></tr><tr></tr></table>' ), 'The longest table is measured' );

// Review page: one article, one confirmation, and only for the text that was shown.
$queued = ewb_fixture( 'post', "Queue's \\\\ article", 'draft', array( 'post_content' => "It's \\\\ \"queued\" with a classmate" ) );
$later = ewb_fixture( 'post', 'Queue later', 'draft' );
$form = array(
    'ewb_queue_nonce' => wp_create_nonce( 'ewb_review_queue_' . $queued ), 'fingerprint' => ewb_post_fingerprint( get_post( $queued ) ),
    'ewb_confirm' => array_fill_keys( array_keys( ewb_review_statements() ), '1' ),
);
foreach ( array(
    'forbidden' => array( 'ewb_queue_nonce' => wp_create_nonce( 'ewb_review_queue_' . $later ) ),
    'changed' => array( 'fingerprint' => str_repeat( '0', 64 ) ), 'unconfirmed' => array( 'ewb_confirm' => array( 'numbers' => '1' ) ),
) as $code => $bad ) {
    $result = ewb_review_and_publish( $queued, array_replace( $form, $bad ) );
    ewb_check( is_wp_error( $result ) && $code === $result->get_error_code() && 'draft' === get_post_status( $queued ) && null === ewb_latest_review( $queued ), "Review page must refuse: $code" );
}
$_GET = array( 'article' => (string) $queued );
ob_start();
ewb_review_queue_page();
$queue_html = ob_get_clean();
$_GET = array();
ewb_check( 4 === substr_count( $queue_html, 'type="checkbox" required' ) && ! preg_match( '~<input[^>]* checked~', $queue_html ) && false !== strpos( $queue_html, 'check they agree' ), 'Review page shows four unticked statements and the co-author prompt' );
ewb_check( $later === ewb_review_queue_next( $queued ) && $later !== ewb_review_queue_next( $later ), 'Skip moves to another waiting article' );
ewb_check( true === ewb_review_and_publish( $queued, $form ) && 'publish' === get_post_status( $queued ), 'A confirmed article publishes' );
ewb_check( hash_equals( ewb_latest_review( $queued )['fingerprint'], ewb_post_fingerprint( get_post( $queued ) ) ) && 1 === count( get_post_meta( $queued, '_ewb_article_event', false ) ), 'Publishing keeps the reviewed text and records one review' );
ewb_check( 'draft' === get_post_status( $later ) && ! in_array( $queued, ewb_review_queue_ids(), true ) && is_wp_error( ewb_review_and_publish( $queued, $form ) ), 'Only that article publishes, once' );
wp_set_current_user( 0 );
ewb_check( is_wp_error( ewb_review_and_publish( $later, $form ) ), 'Visitors cannot use the review page' );
wp_set_current_user( $admin->ID );
// An attached document is shown to the reviewer, and unfiltered markup still is not.
add_shortcode( 'embeddoc', static function () { return '<iframe title="attached"></iframe>'; } );
wp_update_post( array( 'ID' => $later, 'post_content' => 'Text [embeddoc url="https://drive.google.com/file/d/SyntheticAttached123/preview"]<iframe title="raw"></iframe>' ) );
$_GET = array( 'article' => (string) $later );
ob_start();
ewb_review_queue_page();
$queue_html = ob_get_clean();
$_GET = array();
remove_shortcode( 'embeddoc' );
ewb_check( false !== strpos( $queue_html, 'title="attached"' ) && false === strpos( $queue_html, 'title="raw"' ) && false !== strpos( $queue_html, 'read all of its pages' ), 'Review page shows the attached document' );
wp_delete_post( $queued, true );
wp_delete_post( $later, true );

// Papers inside an article: only stored PDFs, only shared Google links, only administrators.
ewb_check( 'https://docs.google.com/document/d/SyntheticPaper123456/export?format=pdf' === ewb_paper_download_url( 'https://docs.google.com/document/d/SyntheticPaper123456/edit' ), 'A Google document is fetched as a PDF' );
ewb_check( 'https://docs.google.com/presentation/d/SyntheticPaper123456/export/pdf' === ewb_paper_download_url( 'https://docs.google.com/presentation/d/SyntheticPaper123456/edit' ), 'A slide deck is fetched as a PDF' );
ewb_check( null === ewb_paper_download_url( 'https://example.invalid/file/d/SyntheticPaper123456/view' ) && null === ewb_paper_download_url( 'http://127.0.0.1/' ), 'Other addresses are refused' );
$paper_body = '%PDF-1.4 synthetic';
$paper_reply = static function () use ( &$paper_body ) {
    return array( 'response' => array( 'code' => 200 ), 'headers' => array(), 'cookies' => array(), 'filename' => null, 'body' => $paper_body );
};
add_filter( 'pre_http_request', $paper_reply );
$original = ewb_fixture( 'post', 'Original report', 'draft' );
$already_public = ewb_fixture( 'post', 'Not an import draft' );
$paper_source = 'https://drive.google.com/file/d/SyntheticPaper123456/view';
ewb_check( is_wp_error( ewb_store_paper( $paper_source, 'No parent' ) ), 'Paper needs a draft and explicit rights confirmation' );
ewb_check( is_wp_error( ewb_store_paper( $paper_source, 'No consent', $original ) ), 'Paper needs explicit rights confirmation' );
ewb_check( is_wp_error( ewb_store_paper( $paper_source, 'Published parent', $already_public, true ) ), 'Paper cannot be added directly to a published entry' );
putenv( 'EWB_PROTECTED_PAPER_STORAGE' );
ewb_check( is_wp_error( ewb_store_paper( $paper_source, 'No protection', $original, true ) ), 'Import fails closed if the host guard is not enabled' );
putenv( 'EWB_PROTECTED_PAPER_STORAGE=1' );
$paper = ewb_store_paper( $paper_source, "Owner's paper", $original, true );
$paper_body = '<html>Sign in</html>';
$refused = ewb_store_paper( $paper_source, 'Sign-in page', $original, true );
remove_filter( 'pre_http_request', $paper_reply );
ewb_check( is_int( $paper ) && 'application/pdf' === get_post_mime_type( $paper ) && is_wp_error( $refused ), 'Only a real PDF is stored' );
$protected_path = get_attached_file( $paper, true );
ewb_check( dirname( $protected_path ) === ewb_paper_storage_dir() && is_file( $protected_path ), 'New file stays outside public uploads' );
ewb_check( ewb_paper_can_read( $paper ), 'Administrator can preview the draft' );
wp_set_current_user( 0 );
ewb_check( ! ewb_paper_can_read( $paper ) && '' === do_shortcode( '[ewb_paper id="' . $paper . '"]' ), 'Anonymous cannot preview the draft' );
wp_set_current_user( $admin->ID );
$shown = do_shortcode( '[ewb_paper id="' . $paper . '"]' );
ewb_check( false !== strpos( $shown, 'class="ewb-paper"' ) && false === strpos( $shown, 'google' ) && false === strpos( $shown, '<iframe' ) && false !== strpos( $shown, 'ewb_paper_file=' ) && false === strpos( $shown, basename( $protected_path ) ), 'The paper is part of the page' );
// Original reports: published as unreviewed, only when the entry is a paper and at most a short note.
wp_update_post( array( 'ID' => $original, 'post_content' => '<!-- wp:shortcode -->[ewb_paper id="' . $paper . '"]<!-- /wp:shortcode -->' ) );
$written = ewb_fixture( 'post', 'Written article', 'draft', array( 'post_content' => str_repeat( 'Technical claims. ', 60 ) . '[ewb_paper id="' . $paper . '"]' ) );
wp_update_post( array( 'ID' => $original, 'post_status' => 'publish' ) );
ewb_check( 'draft' === get_post_status( $original ), 'An original report is not published by itself' );
wp_set_current_user( 0 );
ewb_check( array() === ewb_publish_original_reports() && 'draft' === get_post_status( $original ), 'Visitors cannot release reports' );
wp_set_current_user( $admin->ID );
ewb_check( array( $original ) === ewb_publish_original_reports() && 'draft' === get_post_status( $written ), 'Only the original report is released' );
ewb_check( null === ewb_latest_review( $original ), 'Releasing a report never records a review' );
// Written articles: an administrator can publish one at a time without a review, and readers are told.
$plain = ewb_fixture( 'post', 'Unreviewed article', 'draft', array( 'post_content' => 'Unreviewed claims.' ) );
$release = array( 'fingerprint' => ewb_post_fingerprint( get_post( $plain ) ), 'ewb_unreviewed_nonce' => wp_create_nonce( 'ewb_unreviewed_' . $plain ) );
ewb_check( is_wp_error( ewb_publish_unreviewed( $plain, array( 'fingerprint' => $release['fingerprint'] ) ) ), 'Unreviewed release needs its own form' );
ewb_check( is_wp_error( ewb_publish_unreviewed( $plain, array( 'fingerprint' => 'old' ) + $release ) ), 'Unreviewed release needs the current text' );
ewb_check( is_wp_error( ewb_publish_unreviewed( $original, $release ) ), 'Original papers keep their own route' );
wp_set_current_user( 0 );
ewb_check( is_wp_error( ewb_publish_unreviewed( $plain, $release ) ) && 'draft' === get_post_status( $plain ), 'Visitors cannot release articles' );
wp_set_current_user( $admin->ID );
ewb_check( true === ewb_publish_unreviewed( $plain, $release ) && 'publish' === get_post_status( $plain ), 'An administrator can release one article' );
ewb_check( null === ewb_latest_review( $plain ), 'An unreviewed release never records a review' );
$read = static function ( $id ) {
    global $wp_query, $wp_the_query, $post;
    $keep = array( $wp_query, $wp_the_query, $post );
    $wp_query = $wp_the_query = new WP_Query( array( 'p' => $id ) );
    the_post();
    $html = apply_filters( 'the_content', get_the_content() );
    list( $wp_query, $wp_the_query, $post ) = $keep;
    return $html;
};
ewb_check( false !== strpos( $read( $plain ), 'Not technically reviewed.' ), 'Readers are told the article is unreviewed' );
wp_update_post( array( 'ID' => $plain, 'post_content' => 'Edited claims.' ) );
ewb_check( false !== strpos( $read( $plain ), 'Not technically reviewed.' ), 'An edit does not remove the notice' );
ewb_record_article_review( get_post( $plain ), '' );
ewb_check( false === strpos( $read( $plain ), 'Not technically reviewed.' ), 'A review removes the notice' );
wp_delete_post( $plain, true );
// Rewritten articles: the text goes above the paper, the link and paper stay, and readers are told it is unreviewed.
$slug = 'orifice-plates';
ewb_check( in_array( $slug, ewb_rewrite_slugs(), true ), 'The supplied texts are found' );
foreach ( ewb_rewrite_slugs() as $name ) {
    $text = ewb_rewrite_source( $name );
    ewb_check( $text && strlen( wp_strip_all_tags( implode( ' ', $text['lines'] ) ) ) > 600, 'Each text is complete: ' . $name );
    $built = ewb_rewrite_content( $text, $paper );
    ewb_check( count( parse_blocks( $built ) ) > 5, 'Each text is made of editor blocks: ' . $name );
    $kept = explode( "\n", wp_kses_post( $built ) );
    foreach ( explode( "\n", $built ) as $number => $row ) {
        ewb_check( $row === ( $kept[ $number ] ?? null ), 'WordPress would change this line in ' . $name . ': ' . $row . ' => ' . ( $kept[ $number ] ?? '(missing)' ) );
    }
    ewb_check( array() === ewb_find_code_references( $built ), 'No text cites a code rule: ' . $name );
    preg_match_all( '~<img alt="([^"]*)" src="([^"]+)"~', $built, $shown, PREG_SET_ORDER );
    ewb_check( count( $shown ) >= 1 && count( $shown ) === substr_count( $built, '<!-- wp:image' ) && false === strpos( $built, '<figure src' ), 'Each text has pictures: ' . $name );
    foreach ( $shown as $picture ) {
        ewb_check( strlen( $picture[1] ) > 20 && is_file( WP_PLUGIN_DIR . '/ewb-technical-library/figures/' . basename( $picture[2] ) ), 'Each picture exists and is described: ' . $picture[2] );
    }
}
ewb_check( null === ewb_rewrite_source( '../ewb-technical-library' ), 'Only supplied texts can be named' );
ewb_check( 'missing' === ewb_rewrite_state( $slug )['state'], 'Nothing to change without a published report' );
wp_update_post( array( 'ID' => $original, 'post_name' => $slug ) );
$paper_only = get_post( $original )->post_content;
$item = ewb_rewrite_state( $slug );
ewb_check( 'waiting' === $item['state'] && $original === $item['post']->ID, 'A published report is ready for its text' );
$apply = array( 'fingerprint' => ewb_post_fingerprint( get_post( $original ) ), 'ewb_rewrite_nonce' => wp_create_nonce( 'ewb_rewrite_' . $slug ) );
ewb_check( is_wp_error( ewb_apply_rewrite( $slug, array( 'fingerprint' => $apply['fingerprint'] ) ) ), 'Applying a text needs its own form' );
ewb_check( is_wp_error( ewb_apply_rewrite( $slug, array( 'fingerprint' => 'old' ) + $apply ) ), 'Applying a text needs the current article' );
wp_set_current_user( 0 );
ewb_check( is_wp_error( ewb_apply_rewrite( $slug, $apply ) ) && $paper_only === get_post( $original )->post_content, 'Visitors cannot change articles' );
wp_set_current_user( $admin->ID );
ewb_check( $original === ewb_apply_rewrite( $slug, $apply ), 'An administrator can apply one text' );
$live = get_post( $original );
ewb_check( 'publish' === $live->post_status && $slug === $live->post_name && $item['source']['title'] === $live->post_title, 'It stays published at the same address under its new title' );
ewb_check( 1 === substr_count( $live->post_content, '[ewb_paper id="' . $paper . '"]' ) && strpos( $live->post_content, 'The original paper' ) < strpos( $live->post_content, '[ewb_paper' ), 'The original paper is kept below the article' );
ewb_check( false !== strpos( $read( $original ), 'Not technically reviewed.' ) && null === ewb_latest_review( $original ), 'Readers are told that the new text is unreviewed' );
ewb_check( 'applied' === ewb_rewrite_state( $slug )['state'] && is_wp_error( ewb_apply_rewrite( $slug, $apply ) ), 'A text is applied once' );
ewb_check( in_array( $paper_only, wp_list_pluck( wp_get_post_revisions( $original ), 'post_content' ), true ), 'The earlier version can be restored' );
wp_update_post( array( 'ID' => $original, 'post_content' => wp_slash( $live->post_content . '<p>' . str_repeat( 'Edited by hand. ', 60 ) . '</p>' ) ) );
ewb_check( 'edited' === ewb_rewrite_state( $slug )['state'], 'Text edited by hand is never written over' );
wp_update_post( array( 'ID' => $original, 'post_content' => wp_slash( $live->post_content ) ) );
wp_set_current_user( 0 );
ewb_check( ewb_paper_can_read( $paper ), 'A published parent referencing its paper permits the public viewer' );
wp_set_current_user( $admin->ID );
wp_update_post( array( 'ID' => $original, 'post_content' => 'Removed paper' ) );
wp_set_current_user( 0 );
ewb_check( ! ewb_paper_can_read( $paper ), 'Remove the shortcode to revoke public access' );
wp_set_current_user( $admin->ID );
wp_update_post( array( 'ID' => $original, 'post_content' => '[ewb_paper id="' . $paper . '"]', 'post_password' => 'private-fixture' ) );
wp_set_current_user( 0 );
ewb_check( ! ewb_paper_can_read( $paper ), 'Password-protected parent must not expose a file' );
wp_set_current_user( $admin->ID );
wp_update_post( array( 'ID' => $original, 'post_password' => '', 'post_status' => 'draft' ) );
wp_set_current_user( 0 );
ewb_check( ! ewb_paper_can_read( $paper ), 'Unpublishing denies an old viewer URL' );
wp_set_current_user( $admin->ID );

// Read-only media privacy inventory: no download URL, no file mutation, no false promise of privacy.
$legacy_upload = wp_upload_bits( 'synthetic-legacy-audit.pdf', null, '%PDF-1.4 legacy audit fixture' );
ewb_check( empty( $legacy_upload['error'] ), 'Create synthetic public upload for audit' );
$legacy = wp_insert_attachment( array( 'post_title' => 'Legacy draft paper', 'post_mime_type' => 'application/pdf', 'post_status' => 'inherit' ), $legacy_upload['file'], $original, true );
$public_legacy = wp_insert_attachment( array( 'post_title' => 'Legacy public paper', 'post_mime_type' => 'application/pdf', 'post_status' => 'inherit' ), '', $already_public, true );
$image_record = wp_insert_attachment( array( 'post_title' => 'Unattached image fixture', 'post_mime_type' => 'image/png', 'post_status' => 'inherit' ), '', 0, true );
ewb_check( is_int( $legacy ) && is_int( $public_legacy ) && is_int( $image_record ), 'Create synthetic attachment inventory records' );
ewb_check( 'ordinary_review' === ewb_media_audit_row( $legacy )['state'] && 'ordinary_public_parent' === ewb_media_audit_row( $public_legacy )['state'], 'Ordinary media distinguishes recorded parent status, not file permissions' );
ewb_check( 'ordinary_review' === ewb_media_audit_row( $image_record )['state'] && 'Unattached' === ewb_media_audit_row( $image_record )['parent_status'], 'Unattached media is identified' );
ewb_check( 'protected_record' === ewb_media_audit_row( $paper )['state'], 'Protected record has a consistent file and parent' );
update_post_meta( $paper, '_ewb_private_paper_parent', $already_public );
ewb_check( 'protected_attention' === ewb_media_audit_row( $paper )['state'], 'Mismatched protected parent is flagged' );
update_post_meta( $paper, '_ewb_private_paper_parent', $original );
putenv( 'EWB_PROTECTED_PAPER_STORAGE' );
ewb_check( 'protected_attention' === ewb_media_audit_row( $paper )['state'], 'Disabled protection marker is flagged' );
putenv( 'EWB_PROTECTED_PAPER_STORAGE=1' );
$legacy_hash = hash_file( 'sha256', $legacy_upload['file'] );
$protected_hash = hash_file( 'sha256', $protected_path );
ob_start();
ewb_media_audit_page();
$audit_html = ob_get_clean();
ewb_check( false !== strpos( $audit_html, 'Legacy draft paper' ) && false !== strpos( $audit_html, 'Review promptly' ) &&
    false === strpos( $audit_html, 'Unattached image fixture' ) && false === strpos( $audit_html, $legacy_upload['url'] ) &&
    false === strpos( $audit_html, basename( $protected_path ) ), 'PDF audit lists status without direct file URLs or disk paths' );
ewb_check( in_array( $image_record, array_column( ewb_media_audit_data( 'all' )['rows'], 'id' ), true ), 'All-media view includes images' );
ewb_check( 'pdf' === ewb_media_audit_data( array(), array() )['scope'] && 1 === ewb_media_audit_data( 'pdf', array() )['page'], 'Malformed audit filters fall back' );

// Reference finder includes distinct draft/public/hidden uses; no raw URLs or bodies.
$ref_public = ewb_fixture( 'post', 'Public PDF reference fixture', 'publish', array(
    'post_content' => '[ewb_paper id="' . $legacy . '"] and [ewb_paper id=' . $legacy . ']',
) );
$ref_draft = ewb_fixture( 'ewb_field_story', 'Draft PDF reference fixture', 'draft', array(
    'post_content' => '[ewb_paper id="' . $legacy . '"]',
) );
$ref_private = ewb_fixture( 'page', 'Private PDF reference fixture', 'private', array(
    'post_content' => 'Sensitive synthetic body marker [ewb_paper id="' . $legacy . '"]',
) );
$ref_escaped = ewb_fixture( 'page', 'Escaped PDF reference fixture', 'draft', array(
    'post_content' => '[[ewb_paper id="' . $legacy . '"]] [ewb_paper id="' . $legacy . '0"]',
) );
$refs = ewb_media_audit_reference_data( $legacy );
$by_id = array_column( $refs['rows'], null, 'id' );
ewb_check( ! is_wp_error( $refs ) && 2 === $by_id[$ref_public]['count'] &&
    'Published (no password)' === $by_id[$ref_public]['status'] && 'draft' === $by_id[$ref_draft]['status'] &&
    'private' === $by_id[$ref_private]['status'] && ! isset( $by_id[$ref_escaped] ), 'Exact unescaped references are counted across allowed post statuses' );
ewb_check( is_wp_error( ewb_media_audit_reference_data( $image_record ) ) &&
    is_wp_error( ewb_media_audit_reference_data( 'invalid' ) ), 'Reference scan requires an accessible PDF' );
ewb_check( 1 === ewb_media_audit_reference_data( $legacy, array() )['page'], 'Malformed reference page falls back' );
$_GET = array( 'reference_id' => (string) $legacy );
ob_start();
ewb_media_audit_page();
$ref_html = ob_get_clean();
$_GET = array();
ewb_check( false !== strpos( $ref_html, 'Public PDF reference fixture' ) &&
    false === strpos( $ref_html, 'Sensitive synthetic body marker' ) && false === strpos( $ref_html, $legacy_upload['url'] ) &&
    false === strpos( $ref_html, 'Escaped PDF reference fixture' ), 'Reference view reveals only editable entries, not bodies or file URLs' );
ewb_check( false !== strpos( $audit_html, 'Find shortcode references' ), 'PDF audit links to the selected reference scan' );
$ref_candidates = array();
for ( $i = 0; $i < 51; $i++ ) {
    $ref_candidates[] = ewb_fixture( 'page', 'Synthetic unrelated PDF candidate', 'draft', array(
        'post_content' => '[ewb_paper id="' . $public_legacy . '"]',
    ) );
}
$ref_first = ewb_media_audit_reference_data( $legacy, 1 );
$ref_second = ewb_media_audit_reference_data( $legacy, 2 );
ewb_check( 50 === $ref_first['scanned'] && 2 <= $ref_first['pages'] && empty( $ref_first['rows'] ) &&
    in_array( $ref_public, array_column( $ref_second['rows'], 'id' ), true ), 'Candidate scan is bounded; a blank page does not hide later matches' );
wp_set_current_user( 0 );
ewb_check( is_wp_error( ewb_media_audit_reference_data( $legacy ) ), 'Anonymous visitors cannot scan attachment references' );
wp_set_current_user( $admin->ID );
foreach ( array_merge( $ref_candidates, array( $ref_public, $ref_draft, $ref_private, $ref_escaped ) ) as $ref_post ) {
    wp_delete_post( $ref_post, true );
}

$pagination_records = array();
for ( $index = 0; $index < 31; $index++ ) {
    $record = wp_insert_attachment( array( 'post_title' => 'Synthetic pagination PDF', 'post_mime_type' => 'application/pdf', 'post_status' => 'inherit' ), '', 0, true );
    ewb_check( is_int( $record ), 'Create pagination fixture' );
    $pagination_records[] = $record;
}
$page1 = ewb_media_audit_data( 'pdf', 1 );
$page2 = ewb_media_audit_data( 'pdf', 2 );
ewb_check( 30 === count( $page1['rows'] ) && 2 <= $page1['pages'] && ! array_intersect( array_column( $page1['rows'], 'id' ), array_column( $page2['rows'], 'id' ) ), 'Audit is paginated with distinct records' );
wp_set_current_user( 0 );
ewb_check( is_wp_error( ewb_media_audit_data() ) && null === ewb_media_audit_row( $legacy ), 'Anonymous visitors cannot query the inventory' );
wp_set_current_user( $admin->ID );
ewb_check( $legacy_hash === hash_file( 'sha256', $legacy_upload['file'] ) && $protected_hash === hash_file( 'sha256', $protected_path ) &&
    $original === (int) get_post_field( 'post_parent', $legacy ), 'Inventory never modifies existing files or attachment relationships' );
foreach ( array_merge( $pagination_records, array( $legacy, $public_legacy, $image_record ) ) as $record ) {
    wp_delete_attachment( $record, true );
}

wp_delete_attachment( $paper, true );
ewb_check( ! file_exists( $protected_path ), 'Deleting an attachment removes the protected file' );
wp_delete_post( $already_public, true );
wp_delete_post( $original, true );
wp_delete_post( $written, true );
ewb_check( '' === do_shortcode( '[ewb_paper id="999999"]' ), 'A missing paper shows nothing' );
wp_set_current_user( 0 );
$request = new WP_REST_Request( 'POST', '/ewb/v1/paper' );
$request->set_body_params( array( 'source' => 'https://drive.google.com/file/d/SyntheticPaper123456/view', 'title' => 'x', 'post' => $original, 'confirm_rights' => true ) );
ewb_check( 401 === rest_do_request( $request )->get_status(), 'Visitors cannot store papers' );
wp_set_current_user( $admin->ID );
putenv( 'EWB_PROTECTED_PAPER_STORAGE' );

// Word import: original synthetic document, with hostile and unsupported parts.
function ewb_docx_fixture( $body, $doctype = '' ) {
    $path = tempnam( sys_get_temp_dir(), 'ewb' );
    $zip = new ZipArchive();
    $zip->open( $path, ZipArchive::OVERWRITE );
    $w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    $zip->addFromString( 'word/document.xml', '<?xml version="1.0"?>' . $doctype . "<w:document $w><w:body>$body</w:body></w:document>" );
    $zip->addFromString( 'word/numbering.xml', "<?xml version=\"1.0\"?><w:numbering $w><w:abstractNum w:abstractNumId=\"0\"><w:lvl w:ilvl=\"0\"><w:numFmt w:val=\"decimal\"/></w:lvl></w:abstractNum><w:num w:numId=\"1\"><w:abstractNumId w:val=\"0\"/></w:num></w:numbering>" );
    $zip->close();
    return $path;
}
$body = '<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Imported title</w:t></w:r></w:p>' .
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Method</w:t></w:r></w:p>' .
    '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>I</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="subscript"/></w:rPr><w:t>L</w:t></w:r><w:r><w:t> &lt;script&gt;alert(1)&lt;/script&gt; O\'Brien \\ end</w:t></w:r><w:del><w:r><w:t>deleted</w:t></w:r></w:del><w:r><w:drawing/></w:r></w:p>' .
    '<w:p><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Isolate</w:t></w:r></w:p>' .
    '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Volts</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>600</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
$file = ewb_docx_fixture( $body );
$fields = array( 'ewb_docx_nonce' => wp_create_nonce( 'ewb_import_docx' ), 'confirm_rights' => '1', 'revision' => 'Rev A' );
ewb_check( is_wp_error( ewb_import_docx( $file, array_diff_key( $fields, array( 'confirm_rights' => 1 ) ) ) ), 'Import needs the rights confirmation' );
$doc_id = ewb_import_docx( $file, $fields );
ewb_check( ! is_wp_error( $doc_id ) && 'draft' === get_post_status( $doc_id ), 'Import creates a draft' );
$post = get_post( $doc_id );
ewb_check( 'Imported title' === $post->post_title, 'Import uses the document title' );
foreach ( array( '<h2 class="wp-block-heading">Method</h2>', '<strong>I</strong><sub>L</sub>', '&lt;script&gt;', "O'Brien \\ end", '<ol class="wp-block-list">', '<td>600</td>' ) as $expected ) {
    ewb_check( false !== strpos( html_entity_decode( $post->post_content, ENT_QUOTES ), html_entity_decode( $expected, ENT_QUOTES ) ), 'Imported content is missing: ' . $expected );
}
ewb_check( false === strpos( $post->post_content, '<script' ) && false === strpos( $post->post_content, 'deleted' ), 'Import keeps out scripts and deleted text' );
$blocks = array_values( array_filter( array_column( parse_blocks( $post->post_content ), 'blockName' ) ) );
ewb_check( array( 'core/heading', 'core/paragraph', 'core/list', 'core/table' ) === $blocks, 'Import produces editor blocks' );
ewb_check( 1 === get_post_meta( $doc_id, '_ewb_import_revision', true )['images'], 'Left-out pictures are counted' );
$same = ewb_import_docx( $file, $fields + array( 'target' => $doc_id ) );
ewb_check( is_wp_error( $same ) && 'ewb_import_same' === $same->get_error_code(), 'An identical file is recognised' );
$file_b = ewb_docx_fixture( str_replace( '600', '208', $body ) );
ewb_check( $doc_id === ewb_import_docx( $file_b, array_replace( $fields, array( 'target' => $doc_id, 'revision' => 'Rev B' ) ) ), 'A new revision updates the same draft' );
ewb_check( array( 'Rev A', 'Rev B' ) === array_column( get_post_meta( $doc_id, '_ewb_import_revision', false ), 'label' ), 'Both document revisions are recorded' );
ewb_check( count( wp_get_post_revisions( $doc_id ) ) >= 1, 'Earlier text stays in WordPress revisions' );
ewb_review_fixture( $doc_id );
wp_update_post( array( 'ID' => $doc_id, 'post_status' => 'publish' ) );
ewb_check( 'publish' === get_post_status( $doc_id ), 'Reviewed import publishes' );
$locked = ewb_import_docx( $file, $fields + array( 'target' => $doc_id ) );
ewb_check( is_wp_error( $locked ) && 'ewb_import_published' === $locked->get_error_code(), 'Import cannot overwrite a published article' );
$xxe = ewb_docx_fixture( '<w:p><w:r><w:t>&x;</w:t></w:r></w:p>', '<!DOCTYPE d [<!ENTITY x SYSTEM "file:///etc/hostname">]>' );
ewb_check( is_wp_error( ewb_read_docx( $xxe ) ) && is_wp_error( ewb_read_docx( __FILE__ ) ), 'Unsafe and unrelated files are refused' );
wp_delete_post( $doc_id, true );
foreach ( array( $file, $file_b, $xxe ) as $temporary ) { unlink( $temporary ); }

$styled = ewb_docx_fixture( str_repeat( '<w:p><w:pPr><w:pStyle w:val="ListNumber"/></w:pPr><w:r><w:t>Step</w:t></w:r></w:p>', 2 ) );
ewb_check( 1 === substr_count( ewb_read_docx( $styled )['content'], '<ol' ), 'Style-numbered steps become one numbered list' );
unlink( $styled );

// Setup can run twice without duplicates.
ewb_check( ! is_wp_error( ewb_run_blog_setup() ) && ! is_wp_error( ewb_run_blog_setup() ), 'Setup must run' );
ewb_check( 5 === (int) wp_count_terms( array( 'taxonomy' => 'ewb_format', 'hide_empty' => false ) ), 'Five article formats' );
ewb_check( 6 === count( wp_get_nav_menu_items( 'Electrical Workbench' ) ) && 'page' === get_option( 'show_on_front' ), 'One menu and a homepage' );

// Menu links follow the blog to its own address, and unrelated links stay as they are.
$items = wp_get_nav_menu_items( 'Electrical Workbench' );
$before = get_post_meta( $items[1]->ID, '_menu_item_url', true );
update_post_meta( $items[0]->ID, '_menu_item_url', 'https://ewb-editorial-abcd.onrender.com/?ewb_filter_format=3' );
update_post_meta( $items[2]->ID, '_menu_item_url', 'https://ewb-editorial-abcd.onrender.com.example.com/' );
delete_option( 'ewb_menu_origin' );
ewb_follow_address_change();
ewb_check( home_url() . '/?ewb_filter_format=3' === get_post_meta( $items[0]->ID, '_menu_item_url', true ), 'A private-address menu link follows the move' );
ewb_check( $before === get_post_meta( $items[1]->ID, '_menu_item_url', true ), 'A current menu link is unchanged' );
ewb_check( 'https://ewb-editorial-abcd.onrender.com.example.com/' === get_post_meta( $items[2]->ID, '_menu_item_url', true ), 'A look-alike address is not rewritten' );
update_option( 'ewb_menu_origin', 'https://old.example.com' );
update_post_meta( $items[0]->ID, '_menu_item_url', 'https://old.example.com/x' );
ewb_follow_address_change();
ewb_check( home_url( '/x' ) === get_post_meta( $items[0]->ID, '_menu_item_url', true ) && home_url() === get_option( 'ewb_menu_origin' ), 'A later move is followed too' );

$topic = wp_insert_term( 'Conduit test topic', 'ewb_topic' );
ewb_check( ! is_wp_error( $topic ), 'Topic could not be created' );
$article = ewb_fixture( 'post', 'Conduit sample article' );
wp_set_object_terms( $article, array( (int) $topic['term_id'] ), 'ewb_topic' );
$story = ewb_fixture( 'ewb_field_story', 'Fixture installation story' );
$private = ewb_fixture( 'ewb_field_story', 'Private hidden installation', 'private' );
$protected = ewb_fixture( 'post', 'Password hidden article', 'publish', array( 'post_password' => 'test-secret' ) );
$doc = ewb_fixture( 'ewb_document', 'Conduit approved document fixture' );
ewb_check( 'draft' === get_post_status( $doc ), 'Unreviewed publication must remain a draft' );
$source = 'https://drive.google.com/file/d/SyntheticFixture123456/preview';
$_POST = array(
    'ewb_document_nonce' => wp_create_nonce( 'ewb_document_source_' . $doc ),
    'ewb_drive_source' => $source, 'ewb_review_action' => 'approve', 'ewb_observed_revision' => 'FixtureRev1',
);
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( null === ewb_approved_preview( $doc ), 'First save cannot approve a new link' );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( $source === ewb_approved_preview( $doc ), 'Second save must approve the unchanged link' );
ewb_check( (int) get_post_meta( $doc, '_ewb_reviewed_by', true ) === $admin->ID, 'Reviewer must be recorded' );
ewb_check( 'FixtureRev1' === get_post_meta( $doc, '_ewb_reviewed_revision', true ), 'Observed revision recorded on explicit approval' );
// Saving unrelated draft changes does not claim a new review.
$_POST['ewb_review_action'] = 'keep';
$_POST['ewb_observed_revision'] = 'FixtureRev2';
update_post_meta( $doc, '_ewb_reviewed_at', '2020-01-01T00:00:00+00:00' );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft', 'post_excerpt' => 'Edited public summary' ) );
ewb_check( '2020-01-01T00:00:00+00:00' === get_post_meta( $doc, '_ewb_reviewed_at', true ), 'Ordinary save must not refresh review date' );
ewb_check( 2 === count( get_post_meta( $doc, '_ewb_source_event', false ) ), 'Ordinary save must not generate a review event' );
ewb_check( 'FixtureRev1' === get_post_meta( $doc, '_ewb_reviewed_revision', true ) && 'due' === ewb_source_review_status( $doc ), 'Ordinary save preserves observed revision and due status' );
ob_start();
do_action( 'manage_ewb_document_posts_custom_column', 'ewb_source_review', $doc );
ewb_check( false !== strpos( ob_get_clean(), 'Review due' ), 'Admin list identifies overdue review' );
$_POST['ewb_review_action'] = 'approve';
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( '2020-01-01T00:00:00+00:00' !== get_post_meta( $doc, '_ewb_reviewed_at', true ), 'Explicit reconfirmation updates date' );
$events = get_post_meta( $doc, '_ewb_source_event', false );
ewb_check( array( 'source_added', 'approved', 'reconfirmed' ) === array_column( $events, 'event' ), 'Expected source/review history' );
ewb_check( 'FixtureRev1' === $events[1]['revision_label'] && 'FixtureRev2' === $events[2]['revision_label'] && 'recent' === ewb_source_review_status( $doc ), 'Review history stores separate observed labels' );
ewb_check( (int) $events[2]['actor'] === $admin->ID && hash( 'sha256', $source ) === $events[2]['after'], 'Event records reviewer and fingerprint' );
ob_start();
ewb_render_source_history( get_post( $doc ) );
$history_html = ob_get_clean();
ewb_check( false !== strpos( $history_html, 'Publication review reconfirmed' ) && false === strpos( $history_html, $source ), 'Administrator history renders without raw links' );
$editor_id = wp_insert_user( array( 'user_login' => 'ewb-fixture-editor', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
ewb_check( ! is_wp_error( $editor_id ), 'Fixture editor created' );
wp_set_current_user( $editor_id );
ewb_check( is_wp_error( ewb_media_audit_data() ) && is_wp_error( ewb_media_audit_reference_data( 1 ) ), 'An editor cannot query the media privacy inventory or reference scan' );
ob_start();
ewb_render_source_history( get_post( $doc ) );
ewb_check( '' === ob_get_clean(), 'Non-administrator cannot render history' );
ob_start();
do_action( 'manage_ewb_document_posts_custom_column', 'ewb_source_review', $doc );
ewb_check( '' === ob_get_clean() && ! isset( apply_filters( 'manage_ewb_document_posts_columns', array() )['ewb_source_review'] ), 'Editor cannot see private review column' );
$_POST['ewb_document_nonce'] = wp_create_nonce( 'ewb_document_source_' . $doc );
$_POST['ewb_review_action'] = 'revoke';
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( $source === ewb_approved_preview( $doc ) && $events === get_post_meta( $doc, '_ewb_source_event', false ), 'Non-administrator cannot revoke or append history' );
wp_set_current_user( $admin->ID );
$_POST = array();
wp_update_post( array( 'ID' => $doc, 'post_status' => 'publish' ) );
ewb_check( 'publish' === get_post_status( $doc ), 'Reviewed document must publish' );
wp_set_object_terms( $doc, array( (int) $topic['term_id'] ), 'ewb_topic' );
$draft = ewb_fixture( 'ewb_document', 'Hidden unreviewed draft' );
$library = ewb_fixture( 'page', 'Technical library', 'publish', array( 'post_content' => '[ewb_library]' ) );

// Signed out, public listings are read-only and do not contain sources or restricted entries.
wp_set_current_user( 0 );
$GLOBALS['post'] = get_post( $library );
$_GET = array();
$html = do_shortcode( '[ewb_library]' );
foreach ( array( 'Conduit sample article', 'Fixture installation story', 'Conduit approved document fixture' ) as $title ) {
    ewb_check( false !== strpos( $html, $title ), 'Missing public entry: ' . $title );
}
foreach ( array( 'Private hidden installation', 'Password hidden article', 'Hidden unreviewed draft', $import_form['title'], $source ) as $secret ) {
    ewb_check( false === strpos( $html, $secret ), 'Restricted material in library' );
}
$_GET = array( 'ewb_kind' => 'ewb_document', 'ewb_q' => 'Conduit', 'ewb_filter_topic' => (string) $topic['term_id'], 'ewb_view' => 'list' );
$html = do_shortcode( '[ewb_library]' );
ewb_check( false !== strpos( $html, 'Conduit approved document fixture' ) && false !== strpos( $html, 'ewb-library-list' ), 'Document/topic search and list view' );
ewb_check( false === strpos( $html, 'Conduit sample article' ), 'Content-type filter must exclude article' );
$worked = get_term_by( 'slug', 'worked-example', 'ewb_format' );
wp_set_object_terms( $article, array( $worked->term_id ), 'ewb_format' );
$_GET = array( 'ewb_filter_format' => (string) $worked->term_id, 'ewb_filter_topic' => (string) $topic['term_id'] );
$html = do_shortcode( '[ewb_library]' );
ewb_check( false !== strpos( $html, 'Conduit sample article' ) && false === strpos( $html, 'Conduit approved document fixture' ), 'Format and topic filters combine' );
$_GET = array( 'ewb_q' => array( 'unexpected' ), 'ewb_kind' => 'attachment', 'ewb_view' => 'invalid' );
$html = do_shortcode( '[ewb_library]' );
ewb_check( false !== strpos( $html, 'ewb-library-grid' ), 'Malformed values should fall back safely' );
$_GET = array();

$public_rest = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/ewb_document/' . $doc ) );
ewb_check( 200 === $public_rest->get_status(), 'Published document should be readable in the REST API' );
$public_json = wp_json_encode( $public_rest->get_data() );
ewb_check( false === strpos( $public_json, 'SyntheticFixture123456' ), 'REST must not expose private source identifier' );
ewb_check( false === strpos( $public_json, 'FixtureRev2' ) && false === strpos( $public_json, '_ewb_reviewed_revision' ), 'REST must not expose manual revision labels' );
ewb_check( false === strpos( $public_json, '_ewb_source_event' ) && false === strpos( $public_json, hash( 'sha256', $source ) ), 'REST must not expose editorial history' );
ewb_check( 404 === rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/users' ) )->get_status(), 'Editor accounts must not be listed publicly' );
$draft_rest = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/ewb_document/' . $draft ) );
ewb_check( $draft_rest->get_status() >= 400, 'Draft REST request must not be public' );

$import_rest = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/ewb_document/' . $imported ) );
ewb_check( $import_rest->get_status() >= 400, 'An imported draft must stay out of public REST' );

// A theme can leave out what it already shows and add a picture. It cannot bring a draft into the list.
$omit = static function ( $args ) use ( $doc ) {
    $args['post__not_in'] = array( $doc );
    $args['post_status'] = 'any';
    return $args;
};
$picture = static function () {
    return '<img alt="" src="scene.webp">';
};
add_filter( 'ewb_library_query_args', $omit );
add_filter( 'ewb_library_card_image', $picture );
$themed = do_shortcode( '[ewb_library]' );
remove_filter( 'ewb_library_query_args', $omit );
remove_filter( 'ewb_library_card_image', $picture );
ewb_check( false === strpos( $themed, 'Conduit approved document fixture' ) && false !== strpos( $themed, 'scene.webp' ), 'Theme omission and picture must reach the library' );
foreach ( get_posts( array( 'post_type' => 'any', 'post_status' => 'draft', 'numberposts' => -1 ) ) as $hidden ) {
    ewb_check( false === strpos( $themed, esc_html( get_the_title( $hidden ) ) . '</a>' ), 'Drafts must stay out of a themed library' );
}

// Simulate a lost approval and verify the dedicated public listing fails closed.
delete_post_meta( $doc, '_ewb_drive_approval' );
ewb_check( false === strpos( do_shortcode( '[ewb_library]' ), 'Conduit approved document fixture' ), 'Revoked source must disappear from public finder' );
wp_set_current_user( $admin->ID );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
$_POST = array( 'ewb_document_nonce' => wp_create_nonce( 'ewb_document_source_' . $doc ), 'ewb_drive_source' => $source, 'ewb_review_action' => 'approve' );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
$_POST['ewb_review_action'] = 'revoke';
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( ! get_post_meta( $doc, '_ewb_reviewed_at', true ) && ! get_post_meta( $doc, '_ewb_reviewed_by', true ) && ! get_post_meta( $doc, '_ewb_reviewed_revision', true ), 'Revocation removes current reviewer and revision metadata' );
$events = get_post_meta( $doc, '_ewb_source_event', false );
ewb_check( 'revoked' === end( $events )['event'] && false === end( $events )['approved_after'], 'Explicit revocation recorded without erasing prior history' );
$_POST['ewb_drive_source'] = 'https://docs.google.com/presentation/d/ReplacementSynthetic123456/preview';
$_POST['ewb_review_action'] = 'approve';
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
$events = get_post_meta( $doc, '_ewb_source_event', false );
ewb_check( null === ewb_approved_preview( $doc ) && 'source_changed' === end( $events )['event'], 'Replacement requires a separate approval and retains history' );
ewb_check( false === strpos( wp_json_encode( $events ), 'SyntheticFixture123456' ), 'No old raw links in stored history' );
$_POST = array();
echo "Installed WordPress import, publication, review history, library filtering and REST cases passed.\n";
