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
    'ewb_drive_source' => $source, 'ewb_public_approval' => '1',
);
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( null === ewb_approved_preview( $doc ), 'First save cannot approve a new link' );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( $source === ewb_approved_preview( $doc ), 'Second save must approve the unchanged link' );
ewb_check( (int) get_post_meta( $doc, '_ewb_reviewed_by', true ) === $admin->ID, 'Reviewer must be recorded' );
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
foreach ( array( 'Private hidden installation', 'Password hidden article', 'Hidden unreviewed draft', $source ) as $secret ) {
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
ewb_check( false === strpos( wp_json_encode( $public_rest->get_data() ), 'SyntheticFixture123456' ), 'REST must not expose private source identifier' );
$draft_rest = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/ewb_document/' . $draft ) );
ewb_check( $draft_rest->get_status() >= 400, 'Draft REST request must not be public' );

// Simulate a lost approval and verify the dedicated public listing fails closed.
delete_post_meta( $doc, '_ewb_drive_approval' );
ewb_check( false === strpos( do_shortcode( '[ewb_library]' ), 'Conduit approved document fixture' ), 'Revoked source must disappear from public finder' );
wp_set_current_user( $admin->ID );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
$_POST = array( 'ewb_document_nonce' => wp_create_nonce( 'ewb_document_source_' . $doc ), 'ewb_drive_source' => $source );
wp_update_post( array( 'ID' => $doc, 'post_status' => 'draft' ) );
ewb_check( ! get_post_meta( $doc, '_ewb_reviewed_at', true ) && ! get_post_meta( $doc, '_ewb_reviewed_by', true ), 'Revocation removes reviewer metadata' );
$_POST = array();
echo "Installed WordPress publication, review metadata, library filtering and REST cases passed.\n";
