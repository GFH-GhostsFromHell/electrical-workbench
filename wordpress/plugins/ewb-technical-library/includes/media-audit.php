<?php
/** Read-only attachment inventory for an administrator; never fetch, serve or move a file. */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function ewb_media_audit_allowed() {
    return current_user_can( 'manage_options' ) && current_user_can( 'upload_files' );
}

add_action( 'admin_menu', function () {
    add_management_page( 'Media privacy audit', 'Media privacy audit', 'manage_options', 'ewb-media-audit', 'ewb_media_audit_page' );
} );

/** Classify storage and the recorded parent, not actual exposure or copyright permission. */
function ewb_media_audit_row( $id ) {
    if ( ! ewb_media_audit_allowed() || ! current_user_can( 'edit_post', $id ) ) {
        return null;
    }
    $attachment = get_post( $id );
    if ( ! $attachment || 'attachment' !== $attachment->post_type ) {
        return null;
    }
    $parent = $attachment->post_parent ? get_post( $attachment->post_parent ) : null;
    $public_parent = $parent && 'publish' === $parent->post_status &&
        '' === $parent->post_password && is_post_publicly_viewable( $parent );
    $state = $public_parent ? 'ordinary_public_parent' : 'ordinary_review';
    if ( ewb_paper_is_protected( $id ) ) {
        $valid = 'application/pdf' === $attachment->post_mime_type &&
            '1' === getenv( 'EWB_PROTECTED_PAPER_STORAGE' ) &&
            $parent && in_array( $parent->post_type, array( 'post', 'ewb_field_story', 'ewb_document' ), true ) &&
            'trash' !== $parent->post_status &&
            $parent->ID === (int) get_post_meta( $id, '_ewb_private_paper_parent', true ) &&
            ewb_paper_file( $id );
        $state = $valid ? 'protected_record' : 'protected_attention';
    }
    // Do not expose parent details to a custom administrator role without edit rights.
    $can_edit_parent = $parent && current_user_can( 'edit_post', $parent->ID );
    return array(
        'id' => (int) $id,
        'title' => $attachment->post_title,
        'mime' => $attachment->post_mime_type,
        'state' => $state,
        'parent_id' => $can_edit_parent ? $parent->ID : 0,
        'parent_title' => $can_edit_parent ? $parent->post_title : '',
        'parent_status' => $can_edit_parent ? ( $public_parent ? 'Published (no password)' : ( $parent->post_password ? 'Password-protected' : $parent->post_status ) ) :
            ( $attachment->post_parent ? 'Missing or restricted parent' : 'Unattached' ),
    );
}

/** Bounded pages; PDF-only by default, with an explicit all-media view. */
function ewb_media_audit_data( $scope = 'pdf', $page = 1 ) {
    if ( ! ewb_media_audit_allowed() ) {
        return new WP_Error( 'ewb_media_audit_forbidden', 'Administrator media access required.' );
    }
    $scope = 'all' === $scope ? 'all' : 'pdf';
    $page = is_scalar( $page ) ? max( 1, min( 100000, absint( $page ) ) ) : 1;
    $args = array(
        'post_type' => 'attachment',
        'post_status' => array_values( get_post_stati() ),
        'posts_per_page' => 30,
        'paged' => $page,
        'orderby' => 'ID',
        'order' => 'DESC',
        'fields' => 'ids',
        'suppress_filters' => true,
    );
    if ( 'pdf' === $scope ) {
        $args['post_mime_type'] = 'application/pdf';
    }
    $query = new WP_Query( $args );
    $rows = array();
    foreach ( $query->posts as $id ) {
        $row = ewb_media_audit_row( $id );
        if ( $row ) {
            $rows[] = $row;
        }
    }
    return array( 'scope' => $scope, 'page' => $page, 'pages' => (int) $query->max_num_pages, 'rows' => $rows );
}

function ewb_media_audit_url( $scope, $page = 1 ) {
    return add_query_arg( array( 'page' => 'ewb-media-audit', 'scope' => $scope, 'audit_page' => $page ), admin_url( 'tools.php' ) );
}

function ewb_media_audit_page() {
    $result = ewb_media_audit_data( $_GET['scope'] ?? 'pdf', $_GET['audit_page'] ?? 1 );
    if ( is_wp_error( $result ) ) {
        wp_die( esc_html( $result->get_error_message() ), '', array( 'response' => 403 ) );
    }
    $labels = array(
        'ordinary_review' => 'Review promptly — ordinary media, no public parent',
        'ordinary_public_parent' => 'Ordinary media — public parent, verify rights',
        'protected_record' => 'Protected storage record found',
        'protected_attention' => 'Review promptly — protected storage mismatch',
    );
    echo '<div class="wrap"><h1>Media privacy audit</h1>';
    echo '<p>Read-only inventory. Ordinary WordPress uploads may be directly accessible even when a parent is private or a draft. A public parent does not prove permission to publish. The recorded parent is not a complete list of every use of a file.</p>';
    echo '<p>Protected records are checked locally for a matching parent and file, not by making a public request. This screen does not verify external sharing, backups, cached copies, permissions to publish or server-level access controls. No files are moved or deleted, and no attachment download links are shown.</p>';
    echo '<p><a href="' . esc_url( ewb_media_audit_url( 'pdf' ) ) . '"' . ( 'pdf' === $result['scope'] ? ' aria-current="page"' : '' ) . '>PDF reports</a> | <a href="' . esc_url( ewb_media_audit_url( 'all' ) ) . '"' . ( 'all' === $result['scope'] ? ' aria-current="page"' : '' ) . '>All media</a></p>';
    echo '<table class="widefat striped"><thead><tr><th scope="col">Attachment</th><th scope="col">Type</th><th scope="col">Recorded parent</th><th scope="col">Review status</th></tr></thead><tbody>';
    foreach ( $result['rows'] as $row ) {
        $edit = get_edit_post_link( $row['id'], 'raw' );
        $name = '#' . $row['id'] . ' ' . ( $row['title'] ?: '(untitled)' );
        $parent_link = $row['parent_id'] ? get_edit_post_link( $row['parent_id'], 'raw' ) : '';
        echo '<tr><td>' . ( $edit ? '<a href="' . esc_url( $edit ) . '">' . esc_html( $name ) . '</a>' : esc_html( $name ) ) . '</td><td>' . esc_html( $row['mime'] ) . '</td><td>';
        if ( $parent_link ) {
            echo '<a href="' . esc_url( $parent_link ) . '">' . esc_html( '#' . $row['parent_id'] . ' ' . $row['parent_title'] ) . '</a><br>';
        }
        echo esc_html( $row['parent_status'] ) . '</td><td>' . esc_html( $labels[ $row['state'] ] ) . '</td></tr>';
    }
    if ( ! $result['rows'] ) {
        echo '<tr><td colspan="4">No accessible attachments on this page.</td></tr>';
    }
    echo '</tbody></table><p>';
    if ( $result['page'] > 1 ) {
        echo '<a href="' . esc_url( ewb_media_audit_url( $result['scope'], 1 ) ) . '">First page</a> · <a href="' . esc_url( ewb_media_audit_url( $result['scope'], $result['page'] - 1 ) ) . '">Previous page</a> · ';
    }
    echo esc_html( 'Page ' . $result['page'] . ' of ' . max( 1, $result['pages'] ) );
    if ( $result['page'] < $result['pages'] ) {
        echo ' · <a href="' . esc_url( ewb_media_audit_url( $result['scope'], $result['page'] + 1 ) ) . '">Next page</a>';
    }
    echo '</p><p>Before changing an existing attachment, take and check a private off-host backup and review every embedded use. Moving a public file may break existing links.</p></div>';
}
