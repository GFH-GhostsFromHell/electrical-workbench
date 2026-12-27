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
function ewb_fixture( $type, $title, $status = 'publish', $extra = array() ) {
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
    'ewb_drive_source' => $source, 'ewb_review_action' => 'approve',
);
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( null === ewb_approved_preview( $doc ), 'First save cannot approve a new link' );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( $source === ewb_approved_preview( $doc ), 'Second save must approve the unchanged link' );
ewb_check( (int) get_post_meta( $doc, '_ewb_reviewed_by', true ) === $admin->ID, 'Reviewer must be recorded' );
// Saving unrelated draft changes does not claim a new review.
$_POST['ewb_review_action'] = 'keep';
update_post_meta( $doc, '_ewb_reviewed_at', '2020-01-01T00:00:00+00:00' );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft', 'post_excerpt' => 'Edited public summary' ) );
ewb_check( '2020-01-01T00:00:00+00:00' === get_post_meta( $doc, '_ewb_reviewed_at', true ), 'Ordinary save must not refresh review date' );
ewb_check( 2 === count( get_post_meta( $doc, '_ewb_source_event', false ) ), 'Ordinary save must not generate a review event' );
$_POST['ewb_review_action'] = 'approve';
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( '2020-01-01T00:00:00+00:00' !== get_post_meta( $doc, '_ewb_reviewed_at', true ), 'Explicit reconfirmation updates date' );
$events = get_post_meta( $doc, '_ewb_source_event', false );
ewb_check( array( 'source_added', 'approved', 'reconfirmed' ) === array_column( $events, 'event' ), 'Expected source/review history' );
ewb_check( (int) $events[2]['actor'] === $admin->ID && hash( 'sha256', $source ) === $events[2]['after'], 'Event records reviewer and fingerprint' );
ob_start();
ewb_render_source_history( get_post( $doc ) );
$history_html = ob_get_clean();
ewb_check( false !== strpos( $history_html, 'Publication review reconfirmed' ) && false === strpos( $history_html, $source ), 'Administrator history renders without raw links' );
$editor_id = wp_insert_user( array( 'user_login' => 'ewb-fixture-editor', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
ewb_check( ! is_wp_error( $editor_id ), 'Fixture editor created' );
wp_set_current_user( $editor_id );
ob_start();
ewb_render_source_history( get_post( $doc ) );
ewb_check( '' === ob_get_clean(), 'Non-administrator cannot render history' );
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
$_GET = array( 'ewb_q' => array( 'unexpected' ), 'ewb_kind' => 'attachment', 'ewb_view' => 'invalid' );
$html = do_shortcode( '[ewb_library]' );
ewb_check( false !== strpos( $html, 'ewb-library-grid' ), 'Malformed values should fall back safely' );
$_GET = array();

$public_rest = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/ewb_document/' . $doc ) );
ewb_check( 200 === $public_rest->get_status(), 'Published document should be readable in the REST API' );
$public_json = wp_json_encode( $public_rest->get_data() );
ewb_check( false === strpos( $public_json, 'SyntheticFixture123456' ), 'REST must not expose private source identifier' );
ewb_check( false === strpos( $public_json, '_ewb_source_event' ) && false === strpos( $public_json, hash( 'sha256', $source ) ), 'REST must not expose editorial history' );
$draft_rest = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/ewb_document/' . $draft ) );
ewb_check( $draft_rest->get_status() >= 400, 'Draft REST request must not be public' );

$import_rest = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/ewb_document/' . $imported ) );
ewb_check( $import_rest->get_status() >= 400, 'An imported draft must stay out of public REST' );

// Simulate a lost approval and verify the dedicated public listing fails closed.
delete_post_meta( $doc, '_ewb_drive_approval' );
ewb_check( false === strpos( do_shortcode( '[ewb_library]' ), 'Conduit approved document fixture' ), 'Revoked source must disappear from public finder' );
wp_set_current_user( $admin->ID );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
$_POST = array( 'ewb_document_nonce' => wp_create_nonce( 'ewb_document_source_' . $doc ), 'ewb_drive_source' => $source, 'ewb_review_action' => 'approve' );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
$_POST['ewb_review_action'] = 'revoke';
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( ! get_post_meta( $doc, '_ewb_reviewed_at', true ) && ! get_post_meta( $doc, '_ewb_reviewed_by', true ), 'Revocation removes reviewer metadata' );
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
