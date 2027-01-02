<?php
/**
 * Publish one written article without a technical review, at an administrator's explicit choice.
 *
 * No review is recorded and no statement is confirmed. Readers see a notice above the article until an
 * administrator reviews it. Articles are released one at a time. Original papers have their own route
 * (original-report.php).
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** True when an administrator released exactly this text without a review. */
function ewb_is_unreviewed_release( $id, $fingerprint ) {
    $release = $id ? get_post_meta( $id, '_ewb_unreviewed_release', true ) : null;
    return is_array( $release ) && is_string( $release['fingerprint'] ?? null ) && hash_equals( $release['fingerprint'], $fingerprint );
}

/** Publish one waiting article as unreviewed. Returns true or a WP_Error. */
function ewb_publish_unreviewed( $id, $fields ) {
    $post = get_post( $id );
    if ( ! $post || 'post' !== $post->post_type || ! in_array( $post->post_status, array( 'draft', 'pending' ), true ) || ewb_is_original_report( $post->post_content ) ) {
        return new WP_Error( 'missing', 'That article is not waiting for review.' );
    }
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'publish_post', $id ) || ! is_string( $fields['ewb_unreviewed_nonce'] ?? null ) ||
        ! wp_verify_nonce( $fields['ewb_unreviewed_nonce'], 'ewb_unreviewed_' . $id ) ) {
        return new WP_Error( 'forbidden', 'The page expired. Reload it and try again.' );
    }
    $fingerprint = ewb_post_fingerprint( $post );
    if ( ! is_string( $fields['fingerprint'] ?? null ) || ! hash_equals( $fingerprint, $fields['fingerprint'] ) ) {
        return new WP_Error( 'changed', 'The article changed after you opened it.' );
    }
    update_post_meta( $id, '_ewb_unreviewed_release', array( 'at' => gmdate( 'Y-m-d H:i' ), 'actor' => get_current_user_id(), 'fingerprint' => $fingerprint ) );
    wp_update_post( array( 'ID' => $id, 'post_status' => 'publish' ) );
    return 'publish' === get_post_status( $id ) ? true : new WP_Error( 'refused', 'WordPress did not publish this article.' );
}

add_action( 'admin_post_ewb_publish_unreviewed', function () {
    $id = isset( $_POST['article'] ) && is_scalar( $_POST['article'] ) ? absint( $_POST['article'] ) : 0;
    $done = ewb_publish_unreviewed( $id, wp_unslash( $_POST ) );
    wp_safe_redirect( is_wp_error( $done )
        ? ewb_review_queue_url( $id, array( 'problem' => $done->get_error_code() ) )
        : ewb_review_queue_url( ewb_review_queue_next( $id ), array( 'published' => $id ) ) );
    exit;
} );

function ewb_unreviewed_form( $post ) {
    if ( 'post' !== $post->post_type || ewb_is_original_report( $post->post_content ) ) {
        return;
    }
    echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><hr>';
    wp_nonce_field( 'ewb_unreviewed_' . $post->ID, 'ewb_unreviewed_nonce' );
    echo '<input type="hidden" name="action" value="ewb_publish_unreviewed"><input type="hidden" name="article" value="' . esc_attr( (string) $post->ID ) . '">';
    echo '<input type="hidden" name="fingerprint" value="' . esc_attr( ewb_post_fingerprint( $post ) ) . '">';
    echo '<p>Or publish it without a review. Readers will see a notice saying that nobody has technically reviewed it.</p>';
    echo '<p><button class="button">Publish without review</button></p></form>';
}

// The notice follows the release, not the exact text, so a later edit cannot remove it. Only a review does.
add_filter( 'the_content', function ( $content ) {
    $post = get_post();
    if ( is_admin() || ! $post || 'post' !== $post->post_type || post_password_required() || ! get_post_meta( $post->ID, '_ewb_unreviewed_release', true ) ||
        ewb_latest_review( $post->ID ) || ( ! is_feed() && ( ! is_singular( 'post' ) || ! in_the_loop() || ! is_main_query() ) ) ) {
        return $content;
    }
    return '<p class="ewb-original-notice"><strong>Not technically reviewed.</strong> Nobody has signed off on this article yet, and it may contain mistakes. Check the numbers and the current code yourself before you rely on them.</p>' . $content;
}, 14 );
