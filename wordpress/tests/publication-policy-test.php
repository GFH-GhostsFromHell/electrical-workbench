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
function update_post_meta( $id, $key, $val ) { $GLOBALS['meta'][$id][$key] = $val; }
function delete_post_meta( $id, $key ) { unset( $GLOBALS['meta'][$id][$key] ); }
require __DIR__ . '/../plugins/ewb-technical-library/ewb-technical-library.php';
function check( $condition, $msg ) {
    if ( ! $condition ) { throw new RuntimeException( $msg ); }
}
$source = 'https://drive.google.com/file/d/testFile_123456789/preview';
$_POST = array();
$publish = array( 'post_type' => 'ewb_document', 'post_status' => 'publish' );
$future = array( 'post_type' => 'ewb_document', 'post_status' => 'future' );
$filter = $filters['wp_insert_post_data'];
$save = $actions['save_post_ewb_document'];
$draft = (object) array( 'post_status' => 'draft' );
check( 'draft' === $filter( $publish, array() )['post_status'], 'New document cannot publish' );
check( 'draft' === $filter( $future, array( 'ID' => 7 ) )['post_status'], 'Unapproved document cannot schedule' );
$_POST = array( 'ewb_document_nonce' => 'test-nonce', 'ewb_drive_source' => $source, 'ewb_public_approval' => '1' );
$save( 7, $draft );
check( ewb_approved_preview( 7 ) === null, 'New URL must be reviewed on separate save' );
$save( 7, $draft );
check( ewb_approved_preview( 7 ) === $source, 'Reviewed unchanged URL approved' );
check( 42 === $meta[7]['_ewb_reviewed_by'] && ! empty( $meta[7]['_ewb_reviewed_at'] ), 'Review recorded privately' );
check( 'publish' === $filter( $publish, array( 'ID' => 7 ) )['post_status'], 'Approved document can publish' );
check( 'future' === $filter( $future, array( 'ID' => 7 ) )['post_status'], 'Approved document can schedule' );
$_POST['ewb_drive_source'] = 'https://docs.google.com/document/d/anotherFile_123456/preview';
check( 'draft' === $filter( $publish, array( 'ID' => 7 ) )['post_status'], 'Changed source cannot publish' );
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ), 'Changed source revokes old approval' );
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
unset( $_POST['ewb_public_approval'] );
$save( 7, $draft );
check( null === ewb_approved_preview( 7 ), 'Explicit revocation removes approval' );
check( empty( $meta[7]['_ewb_reviewed_at'] ) && empty( $meta[7]['_ewb_reviewed_by'] ), 'Revocation removes latest review metadata' );
echo "Publication approval cases passed.\n";
