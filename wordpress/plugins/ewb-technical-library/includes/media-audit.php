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
    if ( isset( $_GET['reference_id'] ) ) {
        $raw = $_GET['reference_id'];
        $id = is_string( $raw ) && preg_match( '/^[1-9][0-9]{0,18}$/D', $raw ) ? (int) $raw : 0;
        ewb_media_audit_reference_page( $id, $_GET['reference_page'] ?? 1 );
        return;
    }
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
        echo '<tr><td>' . ( $edit ? '<a href="' . esc_url( $edit ) . '">' . esc_html( $name ) . '</a>' : esc_html( $name ) );
        if ( 'application/pdf' === $row['mime'] ) {
            echo '<br><a href="' . esc_url( ewb_media_audit_reference_url( $row['id'] ) ) . '">Find shortcode references</a>';
        }
        echo '</td><td>' . esc_html( $row['mime'] ) . '</td><td>';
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

// Scan one selected PDF at a time; do not infer that the recorded parent lists every use.
function ewb_media_audit_reference_data( $id, $page = 1 ) {
    if ( ! ewb_media_audit_allowed() || ! is_int( $id ) || $id < 1 ||
        ! current_user_can( 'edit_post', $id ) || 'attachment' !== get_post_type( $id ) ||
        'application/pdf' !== get_post_mime_type( $id ) ) {
        return new WP_Error( 'ewb_media_audit_reference_forbidden', 'Choose an accessible PDF attachment.' );
    }
    $page = is_scalar( $page ) ? max( 1, min( 100000, absint( $page ) ) ) : 1;
    // Search only stored article/page bodies with the shortcode prefix, in bounded pages.
    // This is not an exhaustive URL, block, widget, metadata, or revision search.
    $query = new WP_Query( array(
        'post_type' => array( 'post', 'page', 'ewb_field_story', 'ewb_document' ),
        'post_status' => array( 'publish', 'future', 'draft', 'pending', 'private', 'trash' ),
        's' => '[ewb_paper',
        'search_columns' => array( 'post_content' ),
        'sentence' => true,
        'posts_per_page' => 50,
        'paged' => $page,
        'orderby' => 'ID',
        'order' => 'DESC',
        'suppress_filters' => true,
        'update_post_meta_cache' => false,
        'update_post_term_cache' => false,
    ) );
    $rows = array();
    foreach ( $query->posts as $post ) {
        if ( ! current_user_can( 'edit_post', $post->ID ) ) {
            continue;
        }
        $count = 0;
        // Match the same shortcode syntax as WordPress. Count only unescaped occurrences.
        preg_match_all( '/' . get_shortcode_regex( array( 'ewb_paper' ) ) . '/s', $post->post_content, $matches, PREG_SET_ORDER );
        foreach ( $matches as $match ) {
            $atts = shortcode_parse_atts( $match[3] );
            // The ordinary viewer uses absint; include non-canonical numerical IDs too,
            // conservatively, so a migration review does not miss a possible use.
            if ( '[' !== $match[1] && ']' !== $match[6] && is_array( $atts ) &&
                isset( $atts['id'] ) && $id === absint( $atts['id'] ) ) {
                ++$count;
            }
        }
        if ( ! $count ) {
            continue;
        }
        $public = 'publish' === $post->post_status && '' === $post->post_password &&
            is_post_publicly_viewable( $post );
        $rows[] = array(
            'id' => $post->ID,
            'title' => $post->post_title,
            'status' => $public ? 'Published (no password)' : ( $post->post_password ? 'Password-protected' : $post->post_status ),
            'count' => $count,
        );
    }
    return array(
        'rows' => $rows, 'page' => $page, 'pages' => (int) $query->max_num_pages,
        'scanned' => (int) $query->post_count, 'attachment_id' => $id,
    );
}

function ewb_media_audit_reference_url( $id, $page = 1 ) {
    return add_query_arg( array( 'page' => 'ewb-media-audit', 'reference_id' => $id, 'reference_page' => $page ), admin_url( 'tools.php' ) );
}

function ewb_media_audit_reference_page( $id, $page ) {
    $result = ewb_media_audit_reference_data( $id, $page );
    if ( is_wp_error( $result ) ) {
        wp_die( esc_html( $result->get_error_message() ), '', array( 'response' => 403 ) );
    }
    echo '<div class="wrap"><h1>PDF shortcode references</h1><p><a href="' . esc_url( ewb_media_audit_url( 'pdf' ) ) . '">Back to media privacy audit</a></p>';
    echo '<p>Attachment #' . esc_html( (string) $id ) . '. This read-only scan finds stored [ewb_paper] shortcodes in current posts, pages, stories and technical documents, including drafts, scheduled and trashed items. It does not prove a file is actually rendered, public or permitted to be published.</p>';
    echo '<p>Direct links, blocks that store attachment IDs, widgets, templates, revisions, external links and custom metadata are not scanned. Check those separately before relocating a PDF. No file URLs, content bodies or file paths are shown.</p>';
    echo '<table class="widefat striped"><thead><tr><th scope="col">Entry</th><th scope="col">Status</th><th scope="col">Shortcode occurrences</th></tr></thead><tbody>';
    foreach ( $result['rows'] as $row ) {
        $link = get_edit_post_link( $row['id'], 'raw' );
        $label = '#' . $row['id'] . ' ' . ( $row['title'] ?: '(untitled)' );
        echo '<tr><td>' . ( $link ? '<a href="' . esc_url( $link ) . '">' . esc_html( $label ) . '</a>' : esc_html( $label ) ) .
            '</td><td>' . esc_html( $row['status'] ) . '</td><td>' . esc_html( (string) $row['count'] ) . '</td></tr>';
    }
    if ( ! $result['rows'] ) {
        echo '<tr><td colspan="3">No matching references in this candidate page. Check the remaining pages before concluding that none exist.</td></tr>';
    }
    echo '</tbody></table><p>' . esc_html( 'Scanned ' . $result['scanned'] . ' candidate entries on this page.' ) . '</p><p>';
    if ( $result['page'] > 1 ) {
        echo '<a href="' . esc_url( ewb_media_audit_reference_url( $id, 1 ) ) . '">First page</a> · <a href="' . esc_url( ewb_media_audit_reference_url( $id, $result['page'] - 1 ) ) . '">Previous page</a> · ';
    }
    echo esc_html( 'Candidate page ' . $result['page'] . ' of ' . max( 1, $result['pages'] ) );
    if ( $result['page'] < $result['pages'] ) {
        echo ' · <a href="' . esc_url( ewb_media_audit_reference_url( $id, $result['page'] + 1 ) ) . '">Next page</a>';
    }
    echo '</p></div>';
}
