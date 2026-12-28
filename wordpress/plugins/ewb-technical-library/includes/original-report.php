<?php
/**
 * Publish an original report as it was written, without a technical review.
 *
 * This is only for entries that are a stored paper and at most a short note. No review is recorded.
 * Readers see a plain notice above the paper until an administrator reviews it.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function ewb_is_original_report( $content ) {
    $content = (string) $content;
    if ( 1 !== preg_match_all( '~\[ewb_paper id="(\d+)"\]~', $content, $found ) || 'application/pdf' !== get_post_mime_type( (int) $found[1][0] ) ) {
        return false;
    }
    $rest = trim( wp_strip_all_tags( str_replace( $found[0][0], '', $content ) ) );
    return strlen( $rest ) <= 600 && false === strpos( $rest, '[' ) && ! preg_match( '~<(?:img|iframe|table|script|video|object)\b~i', $content );
}

/** True when an administrator released exactly this text as an unreviewed original report. */
function ewb_is_released_report( $id, $fingerprint, $content ) {
    $release = $id ? get_post_meta( $id, '_ewb_original_release', true ) : null;
    return is_array( $release ) && is_string( $release['fingerprint'] ?? null ) && hash_equals( $release['fingerprint'], $fingerprint ) && ewb_is_original_report( $content );
}

function ewb_waiting_original_reports() {
    return array_values( array_filter( ewb_review_queue_ids(), static function ( $id ) {
        return 'post' === get_post_type( $id ) && ewb_is_original_report( get_post( $id )->post_content );
    } ) );
}

/** Publish the waiting original reports. Returns the IDs that are now live. */
function ewb_publish_original_reports() {
    $live = array();
    if ( ! current_user_can( 'manage_options' ) ) {
        return $live;
    }
    foreach ( ewb_waiting_original_reports() as $id ) {
        if ( ! current_user_can( 'publish_post', $id ) ) {
            continue;
        }
        update_post_meta( $id, '_ewb_original_release', array(
            'at' => gmdate( 'Y-m-d H:i' ), 'actor' => get_current_user_id(), 'fingerprint' => ewb_post_fingerprint( get_post( $id ) ),
        ) );
        wp_update_post( array( 'ID' => $id, 'post_status' => 'publish' ) );
        if ( 'publish' === get_post_status( $id ) ) {
            $live[] = $id;
        }
    }
    return $live;
}

add_action( 'admin_post_ewb_publish_originals', function () {
    check_admin_referer( 'ewb_publish_originals' );
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'You cannot publish these reports.', '', array( 'response' => 403 ) );
    }
    wp_safe_redirect( ewb_review_queue_url( 0, array( 'originals' => count( ewb_publish_original_reports() ) ) ) );
    exit;
} );

function ewb_original_reports_form() {
    $count = count( ewb_waiting_original_reports() );
    if ( ! $count ) {
        return;
    }
    echo '<div class="card"><h2>Original reports</h2><p>' . esc_html( sprintf( '%d of these are original papers with no added text. You can publish them as written. No technical review is recorded, and each one tells readers so.', $count ) ) . '</p>';
    echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
    wp_nonce_field( 'ewb_publish_originals' );
    echo '<input type="hidden" name="action" value="ewb_publish_originals"><p><button class="button button-primary">' . esc_html( sprintf( 'Publish %d original reports', $count ) ) . '</button></p></form></div>';
}

add_filter( 'the_content', function ( $content ) {
    $post = get_post();
    if ( is_admin() || is_feed() || ! $post || ! is_singular( 'post' ) || ! in_the_loop() || ! is_main_query() || post_password_required() ||
        ! ewb_is_original_report( $post->post_content ) || ewb_latest_review( $post->ID ) ) {
        return $content;
    }
    return '<p class="ewb-original-notice"><strong>Original college report, published as written.</strong> It has not been technically reviewed and may contain mistakes.</p>' . $content;
}, 14 );
