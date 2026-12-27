<?php
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

// One protected post-meta record per editorial event. Never store old share links,
// file contents, Google accounts or tokens in history. This is a local record,
// not a Google revision or permission check, and not a tamper-proof audit log.
function ewb_source_fingerprint( $source ) {
    $canonical = ewb_drive_source( $source );
    return $canonical && $canonical === $source ? hash( 'sha256', $canonical ) : '';
}

function ewb_record_source_event( $id, $event, $before, $after, $was_approved, $is_approved ) {
    add_post_meta( $id, '_ewb_source_event', array(
        'event'       => $event,
        'at'          => gmdate( 'c' ),
        'actor'       => get_current_user_id(),
        'before'      => ewb_source_fingerprint( $before ),
        'after'       => ewb_source_fingerprint( $after ),
        'approved_before' => (bool) $was_approved,
        'approved_after'  => (bool) $is_approved,
    ) );
}

function ewb_render_source_history( $post ) {
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
        return;
    }
    $events = get_post_meta( $post->ID, '_ewb_source_event', false );
    echo '<p>Private editorial history. Google files can change without their share links changing. Recheck the file and its public access before reconfirming a review. These fingerprints identify links, not file revisions.</p>';
    if ( ! $events ) {
        echo '<p>No recorded events yet. Older entries may have a review that predates this history.</p>';
        return;
    }
    $labels = array(
        'imported' => 'Link imported as draft',
        'source_added' => 'Source added',
        'source_changed' => 'Source replaced',
        'source_removed' => 'Source removed',
        'approved' => 'Publication review approved',
        'reconfirmed' => 'Publication review reconfirmed',
        'revoked' => 'Publication review revoked',
    );
    echo '<p>Showing the newest ' . esc_html( (string) min( 20, count( $events ) ) ) . ' of ' . esc_html( (string) count( $events ) ) . ' recorded events.</p>';
    echo '<table class="widefat striped"><thead><tr><th scope="col">Event</th><th scope="col">UTC / editor ID</th><th scope="col">Link fingerprint</th><th scope="col">Approval</th></tr></thead><tbody>';
    foreach ( array_reverse( array_slice( $events, -20 ) ) as $event ) {
        if ( ! is_array( $event ) || ! isset( $labels[ $event['event'] ?? '' ] ) ) {
            continue;
        }
        $before = ! empty( $event['before'] ) ? substr( (string) $event['before'], 0, 12 ) : '—';
        $after = ! empty( $event['after'] ) ? substr( (string) $event['after'], 0, 12 ) : '—';
        $approval = ( ! empty( $event['approved_before'] ) ? 'Approved' : 'Unapproved' ) . ' → ' . ( ! empty( $event['approved_after'] ) ? 'Approved' : 'Unapproved' );
        echo '<tr><th scope="row">' . esc_html( $labels[ $event['event'] ] ) . '</th><td>' .
            esc_html( (string) ( $event['at'] ?? '' ) ) . '<br>Editor ' . esc_html( (string) (int) ( $event['actor'] ?? 0 ) ) .
            '</td><td>' . esc_html( $before . ' → ' . $after ) . '</td><td>' . esc_html( $approval ) . '</td></tr>';
    }
    echo '</tbody></table>';
}
