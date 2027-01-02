<?php
/**
 * Technical review for articles and field stories.
 *
 * An administrator records a review of the saved draft. Publishing or scheduling is refused
 * unless that review matches the exact text being published. An administrator can instead release an original
 * paper (original-report.php) or one article (unreviewed-release.php) as unreviewed, which readers are told about. This is a record of what a person
 * confirmed. It does not check electrical correctness, code compliance or copyright by itself.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function ewb_reviewed_types() {
    return array( 'post', 'ewb_field_story' );
}

function ewb_review_statements() {
    return array(
        'references' => 'I checked every code reference in this article against my own licensed copy of the edition named above, or the article has none.',
        'copyright'  => 'It has no complete code tables and no copied code text, photos or manufacturer pages that I do not have permission to publish.',
        'numbers'    => 'I checked the calculations and units independently, or the article has none.',
        'private'    => 'It has no customer, employer, school or location information that should stay private.',
    );
}

function ewb_article_fingerprint( $title, $content, $excerpt ) {
    return hash( 'sha256', wp_json_encode( array( (string) $title, (string) $content, (string) $excerpt ) ) );
}

function ewb_post_fingerprint( $post ) {
    return ewb_article_fingerprint( $post->post_title, $post->post_content, $post->post_excerpt );
}

function ewb_latest_review( $id ) {
    $review = get_post_meta( $id, '_ewb_article_review', true );
    return is_array( $review ) && ! empty( $review['fingerprint'] ) && ! empty( $review['at'] ) ? $review : null;
}

function ewb_all_statements_confirmed( $confirm ) {
    foreach ( array_keys( ewb_review_statements() ) as $key ) {
        if ( ! is_array( $confirm ) || '1' !== ( $confirm[ $key ] ?? null ) ) {
            return false;
        }
    }
    return true;
}

/** Callers must first confirm the user is allowed to review and ticked every statement. */
function ewb_record_article_review( $post, $note ) {
    $review = array(
        'at' => gmdate( 'Y-m-d H:i' ), 'actor' => get_current_user_id(),
        'fingerprint' => ewb_post_fingerprint( $post ), 'note' => $note,
    );
    update_post_meta( $post->ID, '_ewb_article_review', wp_slash( $review ) );
    add_post_meta( $post->ID, '_ewb_article_event', wp_slash( $review ) );
}

/** List what a reviewer has to look up. Finding a reference here does not mean it is correct. */
function ewb_find_code_references( $content ) {
    $text = html_entity_decode( wp_strip_all_tags( $content ), ENT_QUOTES, 'UTF-8' );
    preg_match_all( '~\b(?:Rules?|Subrules?|Sections?|Tables?|Appendix|Clauses?|Diagrams?)\s+(?:[A-Z]\b|[A-Z]?\d+[A-Z]?(?:[-–.]\d+)*(?:\s?\([0-9a-z]+\))*)~u', $text, $found );
    $refs = array_values( array_unique( array_map( 'trim', $found[0] ) ) );
    return array_slice( $refs, 0, 100 );
}

function ewb_longest_table( $content ) {
    $longest = 0;
    if ( preg_match_all( '~<table\b.*?</table>~is', $content, $tables ) ) {
        foreach ( $tables[0] as $table ) {
            $longest = max( $longest, preg_match_all( '~<tr\b~i', $table ) );
        }
    }
    return $longest;
}

add_action( 'add_meta_boxes', function ( $type ) {
    if ( in_array( $type, ewb_reviewed_types(), true ) && current_user_can( 'manage_options' ) ) {
        add_meta_box( 'ewb_article_review', 'Technical review before publishing', 'ewb_article_review_box', $type, 'normal', 'high' );
    }
} );

function ewb_article_review_box( $post ) {
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
        return;
    }
    wp_nonce_field( 'ewb_article_review_' . $post->ID, 'ewb_article_nonce' );
    $review = ewb_latest_review( $post->ID );
    $current = $review && hash_equals( $review['fingerprint'], ewb_post_fingerprint( $post ) );
    if ( $current ) {
        $state = 'Reviewed ' . $review['at'] . ' (UTC). The saved text has not changed since.';
    } elseif ( $review ) {
        $state = 'Changed since the review on ' . $review['at'] . ' (UTC). Review it again.';
    } else {
        $state = 'Not reviewed. Review it here, or use Posts > Review articles.';
    }
    echo '<p><strong>' . esc_html( $state ) . '</strong></p>';
    echo '<p>1. Save the draft and reload this page. 2. Complete this review and save the draft again. 3. Publish.</p>';
    echo '<p><label for="ewb_edition">Code edition and jurisdiction this article applies to (leave blank if none)</label><br>';
    echo '<input class="regular-text" id="ewb_edition" name="ewb_edition" maxlength="160" value="' . esc_attr( get_post_meta( $post->ID, '_ewb_edition', true ) ) . '"></p>';
    echo '<p><label for="ewb_revision_note">What changed in this revision (shown to readers)</label><br>';
    echo '<input class="large-text" id="ewb_revision_note" name="ewb_revision_note" maxlength="300" value=""></p>';
    $refs = ewb_find_code_references( $post->post_content );
    if ( $refs ) {
        echo '<p>References found in the saved text. Look up each one yourself:</p><ul style="list-style:disc;margin-left:1.5em">';
        foreach ( $refs as $ref ) {
            echo '<li>' . esc_html( $ref ) . '</li>';
        }
        echo '</ul>';
    }
    $rows = ewb_longest_table( $post->post_content );
    if ( $rows > 8 ) {
        echo '<p><strong>The longest table here has ' . esc_html( (string) $rows ) . ' rows. Confirm it is your own work and not a copy of a code table.</strong></p>';
    }
    echo '<fieldset><legend>All four are needed to record a review</legend>';
    foreach ( ewb_review_statements() as $key => $statement ) {
        echo '<p><label><input type="checkbox" name="ewb_confirm[' . esc_attr( $key ) . ']" value="1"> ' . esc_html( $statement ) . '</label></p>';
    }
    echo '</fieldset>';
    $log = array_reverse( array_slice( get_post_meta( $post->ID, '_ewb_article_event', false ), -10 ) );
    if ( $log ) {
        echo '<p>Recent reviews</p><ul style="list-style:disc;margin-left:1.5em">';
        foreach ( $log as $event ) {
            if ( is_array( $event ) ) {
                echo '<li>' . esc_html( ( $event['at'] ?? '' ) . ' · editor ' . (int) ( $event['actor'] ?? 0 ) . ( empty( $event['note'] ) ? '' : ' · ' . $event['note'] ) ) . '</li>';
            }
        }
        echo '</ul>';
    }
}

function ewb_article_review_authorized( $id ) {
    return current_user_can( 'manage_options' ) && current_user_can( 'edit_post', $id ) &&
        isset( $_POST['ewb_article_nonce'] ) && is_string( $_POST['ewb_article_nonce'] ) &&
        wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['ewb_article_nonce'] ) ), 'ewb_article_review_' . $id );
}

add_action( 'save_post', function ( $id, $post ) {
    if ( ! in_array( $post->post_type, ewb_reviewed_types(), true ) || wp_is_post_revision( $id ) ||
        wp_is_post_autosave( $id ) || ! ewb_article_review_authorized( $id ) ) {
        return;
    }
    $text = static function ( $key, $length ) {
        $value = isset( $_POST[ $key ] ) && is_string( $_POST[ $key ] ) ? sanitize_text_field( wp_unslash( $_POST[ $key ] ) ) : '';
        return function_exists( 'mb_substr' ) ? mb_substr( $value, 0, $length ) : substr( $value, 0, $length );
    };
    if ( isset( $_POST['ewb_edition'] ) ) {
        update_post_meta( $id, '_ewb_edition', wp_slash( $text( 'ewb_edition', 160 ) ) );
    }
    if ( ewb_all_statements_confirmed( $_POST['ewb_confirm'] ?? null ) ) {
        ewb_record_article_review( $post, $text( 'ewb_revision_note', 300 ) );
    }
}, 10, 2 );

// First publication and scheduling need a matching review, through every route that saves a post.
// An edit to a published article stays online. It is flagged in the admin list and to readers.
add_filter( 'wp_insert_post_data', function ( $data, $postarr ) {
    if ( ! in_array( $data['post_type'] ?? '', ewb_reviewed_types(), true ) ||
        ! in_array( $data['post_status'], array( 'publish', 'future' ), true ) ) {
        return $data;
    }
    $id = (int) ( $postarr['ID'] ?? 0 );
    if ( $id && 'publish' === get_post_status( $id ) && 'publish' === $data['post_status'] ) {
        return $data;
    }
    $review = $id ? ewb_latest_review( $id ) : null;
    $fingerprint = ewb_article_fingerprint( wp_unslash( $data['post_title'] ), wp_unslash( $data['post_content'] ), wp_unslash( $data['post_excerpt'] ) );
    if ( ( ! $review || ! hash_equals( $review['fingerprint'], $fingerprint ) ) &&
        ! ewb_is_released_report( $id, $fingerprint, wp_unslash( $data['post_content'] ) ) &&
        ! ewb_is_unreviewed_release( $id, $fingerprint ) ) {
        $data['post_status'] = 'draft';
    }
    return $data;
}, 20, 2 );

foreach ( array( 'post', 'ewb_field_story' ) as $ewb_type ) {
    add_filter( "manage_{$ewb_type}_posts_columns", function ( $columns ) {
        return $columns + array( 'ewb_review' => 'Technical review' );
    } );
    add_action( "manage_{$ewb_type}_posts_custom_column", function ( $column, $id ) {
        if ( 'ewb_review' !== $column ) {
            return;
        }
        $review = ewb_latest_review( $id );
        $match = $review && hash_equals( $review['fingerprint'], ewb_post_fingerprint( get_post( $id ) ) );
        echo esc_html( $match ? 'Current, ' . substr( $review['at'], 0, 10 ) : ( $review ? 'Changed since review' : ( get_post_meta( $id, '_ewb_original_release', true ) ? 'Original report, not reviewed' : 'Not reviewed' ) ) );
    }, 10, 2 );
}
unset( $ewb_type );

// Tell readers which edition applies and when the text was last reviewed.
add_filter( 'the_content', function ( $content ) {
    if ( is_admin() || is_feed() || ! is_singular( ewb_reviewed_types() ) || ! in_the_loop() || ! is_main_query() ||
        'publish' !== get_post_status() || post_password_required() ) {
        return $content;
    }
    $post = get_post();
    $review = ewb_latest_review( $post->ID );
    $edition = get_post_meta( $post->ID, '_ewb_edition', true );
    $lines = array();
    if ( $edition ) {
        $lines[] = 'Applies to: ' . $edition;
    }
    if ( $review ) {
        $lines[] = 'Last technical review: ' . substr( $review['at'], 0, 10 );
        if ( ! hash_equals( $review['fingerprint'], ewb_post_fingerprint( $post ) ) ) {
            $lines[] = 'Edited since that review';
        } elseif ( $review['note'] ) {
            $lines[] = 'Revision: ' . $review['note'];
        }
    }
    $html = '';
    foreach ( $lines as $line ) {
        $html .= '<li>' . esc_html( $line ) . '</li>';
    }
    $notice = '<p>Educational information only. Check the adopted code edition, equipment instructions and local authority requirements before doing the work.</p>';
    return $content . '<aside class="ewb-article-record" aria-label="Article record">' . ( $html ? '<ul>' . $html . '</ul>' : '' ) . $notice . '</aside>';
}, 15 );

// The review form can sit in a collapsed panel, so say why publishing will be refused.
add_action( 'enqueue_block_editor_assets', function () {
    $post = get_post();
    if ( ! $post || ! in_array( $post->post_type, ewb_reviewed_types(), true ) || 'publish' === $post->post_status ) {
        return;
    }
    $review = ewb_latest_review( $post->ID );
    if ( $review && hash_equals( $review['fingerprint'], ewb_post_fingerprint( $post ) ) ) {
        return;
    }
    $message = current_user_can( 'manage_options' )
        ? 'This draft needs a technical review before it can be published. Save it, reload, then open Meta Boxes at the bottom of the editor.'
        : 'An administrator must review this draft before it can be published.';
    wp_add_inline_script( 'wp-edit-post', 'wp.domReady(function(){wp.data.dispatch("core/notices").createWarningNotice(' .
        wp_json_encode( $message ) . ',{id:"ewb-review",isDismissible:true});});' );
} );
