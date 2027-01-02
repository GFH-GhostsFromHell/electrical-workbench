<?php
// A small isolated hook test; does not pretend to be an installed WordPress integration test.
define( 'ABSPATH', __DIR__ );
$filters = $actions = $meta = array();
$authorized = true;
function add_action( $name, $fn, ...$ignored ) { $GLOBALS['actions'][$name] = $fn; }
function add_filter( $name, $fn, ...$ignored ) { $GLOBALS['filters'][$name] = $fn; }
function register_activation_hook( ...$ignored ) {}
function register_deactivation_hook( ...$ignored ) {}
function current_user_can( ...$ignored ) { return $GLOBALS['authorized']; }
function wp_verify_nonce( $nonce, $action ) { return 'test-nonce' === $nonce && 'ewb_document_source_7' === $action; }
function sanitize_text_field( $v ) { return $v; }
function get_current_user_id() { return 42; }
function wp_unslash( $v ) { return $v; }
function wp_is_post_revision( $id ) { return false; }
function wp_is_post_autosave( $id ) { return false; }
function get_post_meta( $id, $key, $single ) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function add_post_meta( $id, $key, $val ) { $GLOBALS['meta'][$id][$key][] = $val; return true; }
function update_post_meta( $id, $key, $val ) { $GLOBALS['meta'][$id][$key] = $val; }
function delete_post_meta( $id, $key ) { unset( $GLOBALS['meta'][$id][$key] ); }
require __DIR__ . '/../plugins/ewb-technical-library/ewb-technical-library.php';
function check( $condition, $msg ) {
    if ( ! $condition ) { throw new RuntimeException( $msg ); }
}
$now = strtotime( '2026-12-28T00:00:00+00:00' );
check( 'recent' === ewb_source_review_age( gmdate( 'c', $now - 90 * 86400 + 1 ), $now ), 'Review less than 90 days old is recent' );
check( 'due' === ewb_source_review_age( gmdate( 'c', $now - 90 * 86400 ), $now ), 'Review exactly 90 days old is due' );
foreach ( array( '', '2026-02-30T00:00:00+00:00', 'bad', gmdate( 'c', $now + 1 ), array(), "2026-12-28T00:00:00+00:00\0" ) as $bad_date ) {
    check( 'unknown' === ewb_source_review_age( $bad_date, $now ), 'Missing, invalid or future review date is unknown' );
}
foreach ( array( array(), 'https://example.invalid', '<script>', str_repeat( 'X', 65 ) ) as $bad_label ) {
    check( null === ewb_source_revision_label( $bad_label ), 'Unsafe revision label rejected' );
}
check( 'Rev 2.1 - 2026-12-28' === ewb_source_revision_label( 'Rev 2.1 - 2026-12-28' ), 'Revision label accepted' );
check( '' === ewb_source_revision_label( '' ), 'Unknown revision may be left blank' );
$source = 'https://drive.google.com/file/d/testFile_123456789/preview';
$_POST = array();
$publish = array( 'post_type' => 'ewb_document', 'post_status' => 'publish' );
$future = array( 'post_type' => 'ewb_document', 'post_status' => 'future' );
$filter = $filters['wp_insert_post_data'];
$save = $actions['save_post_ewb_document'];
$draft = (object) array( 'post_status' => 'draft' );
check( 'draft' === $filter( $publish, array() )['post_status'], 'New document cannot publish' );
check( 'draft' === $filter( $future, array( 'ID' => 7 ) )['post_status'], 'Unapproved document cannot schedule' );
$_POST = array( 'ewb_document_nonce' => 'test-nonce', 'ewb_drive_source' => $source, 'ewb_review_action' => 'approve', 'ewb_observed_revision' => 'Rev 1' );
$save( 7, $draft );
check( ewb_approved_preview( 7 ) === null, 'New URL must be reviewed on separate save' );
check( empty( $meta[7]['_ewb_reviewed_revision'] ), 'New source does not record a revision on its first save' );
$_POST['ewb_observed_revision'] = array( 'forged' );
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ), 'Malformed label cannot approve' );
$_POST['ewb_observed_revision'] = 'Rev 1';
$save( 7, $draft );
check( ewb_approved_preview( 7 ) === $source, 'Reviewed unchanged URL approved' );
check( 'Rev 1' === $meta[7]['_ewb_reviewed_revision'] && 'Rev 1' === end( $meta[7]['_ewb_source_event'] )['revision_label'], 'Explicit review stores observed revision and event' );
check( 42 === $meta[7]['_ewb_reviewed_by'] && ! empty( $meta[7]['_ewb_reviewed_at'] ), 'Review recorded privately' );
check( 'draft' === $filter( $publish, array( 'ID' => 7 ) )['post_status'], 'Explicit review requires a separate draft save' );
$_POST['ewb_review_action'] = 'keep';
$_POST['ewb_observed_revision'] = 'Rev 2';
$reviewed_at = $meta[7]['_ewb_reviewed_at'] = '2020-01-01T00:00:00+00:00';
$save( 7, $draft );
check( $reviewed_at === $meta[7]['_ewb_reviewed_at'] && 2 === count( $meta[7]['_ewb_source_event'] ), 'Ordinary save preserves review and history' );
check( 'Rev 1' === $meta[7]['_ewb_reviewed_revision'] && 'due' === ewb_source_review_status( 7, $now ), 'Ordinary save preserves observed revision and old review is due' );
check( 'publish' === $filter( $publish, array( 'ID' => 7 ) )['post_status'], 'Approved document can publish' );
check( 'future' === $filter( $future, array( 'ID' => 7 ) )['post_status'], 'Approved document can schedule' );
$_POST['ewb_review_action'] = 'approve';
$_POST['ewb_drive_source'] = 'https://docs.google.com/document/d/anotherFile_123456/preview';
check( 'draft' === $filter( $publish, array( 'ID' => 7 ) )['post_status'], 'Changed source cannot publish' );
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ) && empty( $meta[7]['_ewb_reviewed_revision'] ), 'Changed source revokes old approval and current revision' );
$authorized = false;
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ), 'Unauthorized author cannot approve' );
$authorized = true;
$_POST['ewb_document_nonce'] = 'invalid';
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ), 'Invalid nonce cannot approve' );
$_POST['ewb_document_nonce'] = 'test-nonce';
$save( 7, $draft );
check( null !== ewb_approved_preview( 7 ), 'Valid future review approves' );
$save( 7, $draft );
check( 'reconfirmed' === end( $meta[7]['_ewb_source_event'] )['event'], 'Explicit unchanged review is recorded' );
$_POST['ewb_review_action'] = 'revoke';
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ), 'Explicit revocation removes approval' );
check( empty( $meta[7]['_ewb_reviewed_at'] ) && empty( $meta[7]['_ewb_reviewed_by'] ) && empty( $meta[7]['_ewb_reviewed_revision'] ), 'Revocation removes latest review metadata' );
$history = $meta[7]['_ewb_source_event'];
check( array( 'source_added', 'approved', 'source_changed', 'approved', 'reconfirmed', 'revoked' ) === array_column( $history, 'event' ), 'History has exactly the expected events' );
check( 'Rev 1' === $history[1]['revision_label'] && 'Rev 2' === $history[4]['revision_label'], 'History preserves manually observed revision labels' );
check( true === $history[2]['approved_before'] && false === $history[2]['approved_after'], 'Changing a source records approval loss' );
check( hash( 'sha256', $source ) === $history[2]['before'] && hash( 'sha256', $_POST['ewb_drive_source'] ) === $history[2]['after'], 'Changes retain fingerprints for both sources' );
check( false === strpos( json_encode( $history ), 'https://' ), 'Old source URLs are not stored in history' );
$_POST['ewb_review_action'] = array( 'approve' );
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ), 'Malformed review action cannot approve' );
$_POST['ewb_drive_source'] = '';
$save( 7, $draft );
check( 'source_removed' === end( $meta[7]['_ewb_source_event'] )['event'], 'Source removal recorded' );
echo "Publication approval and history cases passed.\n";
