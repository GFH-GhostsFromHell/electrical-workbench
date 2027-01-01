<?php
/**
 * Plugin Name: Electrical Workbench Technical Library
 * Description: Editorial content types and explicitly approved Google Drive document previews.
 * Version: 0.9.10
 * Requires at least: 6.4
 * Requires PHP: 8.0
 * Text Domain: ewb-library
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
require_once __DIR__ . '/includes/drive-source.php';
require_once __DIR__ . '/includes/source-history.php';
require_once __DIR__ . '/includes/library-view.php';
require_once __DIR__ . '/includes/drive-draft-import.php';
require_once __DIR__ . '/includes/article-format.php';
require_once __DIR__ . '/includes/article-review.php';
require_once __DIR__ . '/includes/paper.php';
require_once __DIR__ . '/includes/media-audit.php';
require_once __DIR__ . '/includes/review-queue.php';
require_once __DIR__ . '/includes/original-report.php';
require_once __DIR__ . '/includes/unreviewed-release.php';
require_once __DIR__ . '/includes/rewritten-articles.php';
require_once __DIR__ . '/includes/docx-import.php';
require_once __DIR__ . '/includes/blog-setup.php';

function ewb_register_content_types() {
    foreach ( array( 'ewb_field_story' => array( 'Field Work', 'Field Work Story', 'field-work' ), 'ewb_document' => array( 'Technical Documents', 'Technical Document', 'technical-documents' ) ) as $type => $names ) {
        register_post_type( $type, array(
            'labels' => array( 'name' => $names[0], 'singular_name' => $names[1] ),
            'public' => true, 'show_in_rest' => true, 'has_archive' => true,
            'rewrite' => array( 'slug' => $names[2], 'with_front' => false ),
            'supports' => array( 'title', 'editor', 'excerpt', 'thumbnail', 'author', 'revisions' ),
            'menu_icon' => 'ewb_document' === $type ? 'dashicons-media-document' : 'dashicons-format-gallery',
            'map_meta_cap' => true,
        ) );
    }
    register_taxonomy( 'ewb_topic', array( 'post', 'ewb_document', 'ewb_field_story' ), array(
        'labels' => array( 'name' => 'Electrical Topics', 'singular_name' => 'Electrical Topic' ),
        'public' => true, 'hierarchical' => true, 'show_in_rest' => true,
        'rewrite' => array( 'slug' => 'electrical-topic', 'with_front' => false ),
    ) );
}
add_action( 'init', 'ewb_register_content_types' );
register_activation_hook( __FILE__, function () {
    ewb_register_content_types();
    ewb_register_article_format();
    flush_rewrite_rules();
} );
register_deactivation_hook( __FILE__, function () {
    unregister_post_type( 'ewb_field_story' );
    unregister_post_type( 'ewb_document' );
    unregister_taxonomy( 'ewb_topic' );
    unregister_taxonomy( 'ewb_format' );
    flush_rewrite_rules();
} );

// Signed-out visitors get no list of editor accounts.
add_filter( 'rest_endpoints', function ( $endpoints ) {
    if ( ! is_user_logged_in() ) {
        foreach ( array_keys( $endpoints ) as $route ) {
            if ( 0 === strpos( $route, '/wp/v2/users' ) ) {
                unset( $endpoints[ $route ] );
            }
        }
    }
    return $endpoints;
} );

// Private metadata: deliberately not exposed to REST or ordinary custom fields.
function ewb_approved_preview( $id ) {
    $source = get_post_meta( $id, '_ewb_drive_preview', true );
    $canonical = ewb_drive_source( $source );
    $approval = get_post_meta( $id, '_ewb_drive_approval', true );
    return $canonical && $canonical === $source && is_string( $approval ) &&
        hash_equals( hash( 'sha256', $canonical ), $approval ) ? $canonical : null;
}

add_action( 'add_meta_boxes_ewb_document', function () {
    if ( current_user_can( 'manage_options' ) ) {
        add_meta_box( 'ewb_document_source', 'Google Drive publication review', 'ewb_document_source_box', 'ewb_document', 'normal', 'high' );
        add_meta_box( 'ewb_source_history', 'Private source review history', 'ewb_render_source_history', 'ewb_document', 'normal', 'default' );
    }
} );

function ewb_document_source_box( $post ) {
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
        return;
    }
    wp_nonce_field( 'ewb_document_source_' . $post->ID, 'ewb_document_nonce' );
    $source = get_post_meta( $post->ID, '_ewb_drive_preview', true );
    echo '<p><strong>' . esc_html( ewb_source_review_status_label( $post->ID ) ) . '</strong></p>';
    if ( ewb_approved_preview( $post->ID ) ) {
        $last_revision = get_post_meta( $post->ID, '_ewb_reviewed_revision', true );
        echo '<p>Last observed revision label: ' . esc_html( $last_revision ?: 'Not recorded' ) . '</p>';
    }
    echo '<p>Review dates and revision labels are local editorial records, not proof of current Google permissions. A link can stay the same even when its file changes.</p>';
    $locked = in_array( $post->post_status, array( 'publish', 'future' ), true );
    if ( $locked ) {
        echo '<p>Source is locked while published or scheduled. Return this entry to draft before changing its source or revoking approval.</p>';
        echo '<p>' . ( ewb_approved_preview( $post->ID ) ? 'Source approved.' : 'No approved source.' ) . '</p>';
        return;
    }
    echo '<p><label for="ewb_drive_source">Google Drive or native Google document share link</label></p>';
    echo '<input type="url" class="widefat" id="ewb_drive_source" name="ewb_drive_source" value="' . esc_attr( $source ) . '">';
    echo '<p>Only approved HTTPS Google Drive and Docs links are supported. Test the file in a signed-out browser yourself. This site never changes Drive sharing.</p>';
    echo '<p><strong>' . ( ewb_approved_preview( $post->ID ) ? 'Source approved.' : 'Source not approved.' ) . '</strong></p>';
    echo '<fieldset><legend>Publication review action</legend>';
    echo '<p><label><input type="radio" name="ewb_review_action" value="keep" checked> Keep current review (an ordinary draft save)</label></p>';
    echo '<p><label><input type="radio" name="ewb_review_action" value="approve"> Approve or reconfirm: I own or have permission to publish this file, reviewed it for confidential information, and verified the intended public access.</label></p>';
    echo '<p><label><input type="radio" name="ewb_review_action" value="revoke"> Revoke publication approval</label></p></fieldset>';
    echo '<p><label for="ewb-observed-revision">Observed revision label (optional, only on explicit approval or reconfirmation)</label></p>';
    echo '<input type="text" id="ewb-observed-revision" name="ewb_observed_revision" class="regular-text" maxlength="64" pattern="[A-Za-z0-9][A-Za-z0-9 ._\-]{0,63}" placeholder="e.g. Rev 3 or 2026-12-28">';
    echo '<p>Use a date or version label observed when reviewing the file. Leave empty if unknown. Do not enter links, access codes or personal information. An invalid label will not record a review.</p>';
    $reviewed_at = get_post_meta( $post->ID, '_ewb_reviewed_at', true );
    if ( $reviewed_at && ewb_approved_preview( $post->ID ) ) {
        echo '<p>Last source review (UTC): ' . esc_html( $reviewed_at ) . '</p>';
    }
    echo '<p>Save a new or changed link as a draft first, then verify that exact link, choose Approve or reconfirm, and save the draft again. Publish separately. A changed or removed link always revokes its previous approval.</p>';
}

function ewb_document_source_submission( $post_id ) {
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post_id ) ||
        ! isset( $_POST['ewb_document_nonce'], $_POST['ewb_drive_source'] ) ||
        ! is_string( $_POST['ewb_document_nonce'] ) || ! is_string( $_POST['ewb_drive_source'] ) ||
        ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['ewb_document_nonce'] ) ), 'ewb_document_source_' . $post_id ) ) {
        return null;
    }
    $source = ewb_drive_source( wp_unslash( $_POST['ewb_drive_source'] ) );
    $action = $_POST['ewb_review_action'] ?? 'keep';
    // An invalid action must never grant approval.
    $action = in_array( $action, array( 'keep', 'approve', 'revoke' ), true ) ? $action : 'revoke';
    return array( 'source' => $source, 'action' => $action, 'revision' => ewb_source_revision_label( wp_unslash( $_POST['ewb_observed_revision'] ?? '' ) ) );
}

// Publication is a separate action after an approved draft save; fail closed on REST, quick edit and bulk edits too.
add_filter( 'wp_insert_post_data', function ( $data, $postarr ) {
    if ( 'ewb_document' !== ( $data['post_type'] ?? '' ) || ! in_array( $data['post_status'], array( 'publish', 'future' ), true ) ) {
        return $data;
    }
    $id = (int) ( $postarr['ID'] ?? 0 );
    $approved = $id ? ewb_approved_preview( $id ) : null;
    $submission = $id ? ewb_document_source_submission( $id ) : null;
    if ( ! $approved || ( null !== $submission && ( 'keep' !== $submission['action'] || $approved !== $submission['source'] ) ) ) {
        $data['post_status'] = 'draft';
    }
    return $data;
}, 10, 2 );

add_action( 'save_post_ewb_document', function ( $id, $post ) {
    if ( wp_is_post_revision( $id ) || wp_is_post_autosave( $id ) ||
        in_array( $post->post_status, array( 'publish', 'future' ), true ) ) {
        return;
    }
    $submission = ewb_document_source_submission( $id );
    if ( null === $submission ) {
        return;
    }
    $previous_source = get_post_meta( $id, '_ewb_drive_preview', true );
    $was_approved = (bool) ewb_approved_preview( $id );
    $source = $submission['source'] ?? '';
    $changed = $previous_source !== $source;
    // Even an explicit approval cannot approve a changed link on its first save.
    if ( $changed || 'revoke' === $submission['action'] ) {
        delete_post_meta( $id, '_ewb_drive_approval' );
        delete_post_meta( $id, '_ewb_reviewed_at' );
        delete_post_meta( $id, '_ewb_reviewed_by' );
        delete_post_meta( $id, '_ewb_reviewed_revision' );
    }
    if ( $changed ) {
        if ( $source ) {
            update_post_meta( $id, '_ewb_drive_preview', $source );
        } else {
            delete_post_meta( $id, '_ewb_drive_preview' );
        }
        $event = ! $source ? 'source_removed' : ( $previous_source ? 'source_changed' : 'source_added' );
        ewb_record_source_event( $id, $event, $previous_source, $source, $was_approved, false );
    } elseif ( 'revoke' === $submission['action'] && $was_approved ) {
        ewb_record_source_event( $id, 'revoked', $source, $source, true, false );
    } elseif ( $source && 'approve' === $submission['action'] && null !== $submission['revision'] ) {
        update_post_meta( $id, '_ewb_drive_approval', hash( 'sha256', $source ) );
        update_post_meta( $id, '_ewb_reviewed_at', gmdate( 'c' ) );
        update_post_meta( $id, '_ewb_reviewed_by', get_current_user_id() );
        update_post_meta( $id, '_ewb_reviewed_revision', $submission['revision'] );
        ewb_record_source_event( $id, $was_approved ? 'reconfirmed' : 'approved', $source, $source, $was_approved, true, $submission['revision'] );
    }
    // A normal save must not reset review metadata or fabricate a new review event.
}, 10, 2 );

// The approved viewer is rendered only on the full public document page. Never add it to feeds,
// excerpts, REST responses, archives or drafts. Google remains responsible for file access.
add_filter( 'the_content', function ( $content ) {
    if ( is_admin() || is_feed() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ||
        ! is_singular( 'ewb_document' ) || ! in_the_loop() || ! is_main_query() ||
        'publish' !== get_post_status() || post_password_required() ) {
        return $content;
    }
    $url = ewb_approved_preview( get_the_ID() );
    if ( ! $url ) {
        return $content;
    }
    // EAD Plus 2.8.9 accepts a direct canonical preview URL with viewer=drive.
    // An explicit link is a fallback when the plugin or embedded Google viewer is unavailable.
    $viewer = shortcode_exists( 'embeddoc' ) ? do_shortcode( '[embeddoc viewer="drive" url="' . esc_url_raw( $url ) . '" width="100%" height="640px" download="none"]' ) : '';
    return $content . '<section class="ewb-document-viewer" aria-label="Approved technical document">' . $viewer .
        '<p><a href="' . esc_url( $url ) . '" target="_blank" rel="noopener noreferrer">Open document in a new tab</a></p></section>';
}, 20 );
