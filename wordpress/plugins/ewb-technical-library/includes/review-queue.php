<?php
/**
 * Review page: read one waiting draft at a time, confirm the statements, publish it, move to the next.
 *
 * Every article needs its own confirmation. There is deliberately no way to approve several at once.
 * Original reports can be published together, but only as unreviewed (original-report.php).
 * A written article can be published without a review one at a time (unreviewed-release.php).
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'admin_menu', function () {
    add_posts_page( 'Review articles', 'Review articles', 'manage_options', 'ewb-review', 'ewb_review_queue_page' );
} );

function ewb_review_queue_url( $id = 0, $extra = array() ) {
    return add_query_arg( array_filter( array( 'page' => 'ewb-review', 'article' => $id ) ) + $extra, admin_url( 'edit.php' ) );
}

/** Waiting drafts, oldest first. */
function ewb_review_queue_ids() {
    return array_map( 'intval', get_posts( array(
        'post_type' => ewb_reviewed_types(), 'post_status' => array( 'draft', 'pending' ), 'posts_per_page' => -1,
        'orderby' => 'ID', 'order' => 'ASC', 'fields' => 'ids',
    ) ) );
}

/** The article after this one, going back to the start at the end. 0 when nothing else is waiting. */
function ewb_review_queue_next( $id ) {
    $others = array_values( array_diff( ewb_review_queue_ids(), array( (int) $id ) ) );
    foreach ( $others as $other ) {
        if ( $other > $id ) {
            return $other;
        }
    }
    return $others[0] ?? 0;
}

/** Record one review and publish that article. Returns true or a WP_Error. */
function ewb_review_and_publish( $id, $fields ) {
    $post = get_post( $id );
    if ( ! $post || ! in_array( $post->post_type, ewb_reviewed_types(), true ) || ! in_array( $post->post_status, array( 'draft', 'pending' ), true ) ) {
        return new WP_Error( 'missing', 'That article is not waiting for review.' );
    }
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'publish_post', $id ) || ! is_string( $fields['ewb_queue_nonce'] ?? null ) ||
        ! wp_verify_nonce( $fields['ewb_queue_nonce'], 'ewb_review_queue_' . $id ) ) {
        return new WP_Error( 'forbidden', 'The page expired. Reload it and try again.' );
    }
    if ( ! is_string( $fields['fingerprint'] ?? null ) || ! hash_equals( ewb_post_fingerprint( $post ), $fields['fingerprint'] ) ) {
        return new WP_Error( 'changed', 'The article changed after you opened it. Read the current text, then confirm it again.' );
    }
    if ( ! ewb_all_statements_confirmed( $fields['ewb_confirm'] ?? null ) ) {
        return new WP_Error( 'unconfirmed', 'Tick all four statements before publishing.' );
    }
    $edition = is_string( $fields['ewb_edition'] ?? null ) ? sanitize_text_field( $fields['ewb_edition'] ) : '';
    update_post_meta( $id, '_ewb_edition', wp_slash( function_exists( 'mb_substr' ) ? mb_substr( $edition, 0, 160 ) : substr( $edition, 0, 160 ) ) );
    ewb_record_article_review( $post, '' );
    wp_update_post( array( 'ID' => $id, 'post_status' => 'publish' ) );
    return 'publish' === get_post_status( $id ) ? true : new WP_Error( 'refused', 'WordPress did not publish this article. Open it in the editor to see why.' );
}

add_action( 'admin_post_ewb_review_publish', function () {
    $id = isset( $_POST['article'] ) && is_scalar( $_POST['article'] ) ? absint( $_POST['article'] ) : 0;
    $done = ewb_review_and_publish( $id, wp_unslash( $_POST ) );
    wp_safe_redirect( is_wp_error( $done )
        ? ewb_review_queue_url( $id, array( 'problem' => $done->get_error_code() ) )
        : ewb_review_queue_url( ewb_review_queue_next( $id ), array( 'published' => $id ) ) );
    exit;
} );

function ewb_review_queue_page() {
    if ( ! current_user_can( 'manage_options' ) ) {
        return;
    }
    $number = static function ( $key ) {
        return isset( $_GET[ $key ] ) && is_scalar( $_GET[ $key ] ) ? absint( $_GET[ $key ] ) : 0;
    };
    $ids = ewb_review_queue_ids();
    $id = $number( 'article' );
    $problems = array(
        'missing' => 'That article is not waiting for review.', 'forbidden' => 'The page expired. Try again.',
        'changed' => 'The article changed after you opened it. Read the current text, then confirm it again.',
        'unconfirmed' => 'Tick all four statements before publishing.',
        'refused' => 'WordPress did not publish this article. Open it in the editor to see why.',
    );
    $problem = isset( $_GET['problem'] ) && is_string( $_GET['problem'] ) ? ( $problems[ $_GET['problem'] ] ?? '' ) : '';
    echo '<div class="wrap ewb-queue"><h1>Review articles</h1>';
    ewb_review_queue_styles();
    if ( $problem ) {
        echo '<div class="notice notice-error"><p>' . esc_html( $problem ) . '</p></div>';
    }
    $published = $number( 'published' );
    if ( $published && 'publish' === get_post_status( $published ) ) {
        echo '<div class="notice notice-success"><p>Published: <a href="' . esc_url( get_permalink( $published ) ) . '">' . esc_html( get_the_title( $published ) ) . '</a></p></div>';
    }
    if ( $number( 'originals' ) ) {
        echo '<div class="notice notice-success"><p>' . esc_html( sprintf( '%d original reports are now live.', $number( 'originals' ) ) ) . '</p></div>';
    }
    if ( $id && in_array( $id, $ids, true ) ) {
        ewb_review_queue_article( get_post( $id ), $ids );
    } elseif ( $ids ) {
        ewb_original_reports_form();
        echo '<p>' . esc_html( sprintf( '%d waiting. Published articles leave this list, so you can stop and come back at any time.', count( $ids ) ) ) . '</p>';
        echo '<table class="widefat striped"><thead><tr><th scope="col">Article</th><th scope="col">Category</th><th scope="col">Look out for</th></tr></thead><tbody>';
        foreach ( $ids as $item ) {
            $post = get_post( $item );
            $names = wp_get_post_terms( $item, 'category', array( 'fields' => 'names' ) );
            echo '<tr><td><a class="row-title" href="' . esc_url( ewb_review_queue_url( $item ) ) . '">' . esc_html( get_the_title( $item ) ?: '(no title)' ) . '</a></td><td>' .
                esc_html( is_wp_error( $names ) ? '' : html_entity_decode( implode( ', ', $names ), ENT_QUOTES, 'UTF-8' ) ) . '</td><td>' . esc_html( implode( '. ', ewb_review_queue_flags( $post ) ) ) . '</td></tr>';
        }
        echo '</tbody></table>';
    } else {
        echo '<p>Nothing is waiting for review.</p>';
    }
    echo '</div>';
}

/** Simple prompts for the reviewer. An empty list does not mean the article is correct. */
function ewb_review_queue_flags( $post ) {
    $flags = array();
    $text = wp_strip_all_tags( $post->post_content . ' ' . $post->post_excerpt );
    if ( ewb_find_code_references( $post->post_content ) || preg_match( '~electrical code~i', $text ) ) {
        $flags[] = 'Mentions the code';
    }
    if ( preg_match( '~\bwith (?:a|two|three) (?:classmates?|lab partners?)\b~i', $text ) ) {
        $flags[] = 'Written with a classmate: check they agree';
    }
    if ( has_shortcode( $post->post_content, 'ewb_paper' ) || has_shortcode( $post->post_content, 'embeddoc' ) ) {
        $flags[] = 'Original paper: read all of its pages';
    }
    if ( ewb_longest_table( $post->post_content ) > 8 ) {
        $flags[] = 'Long table: confirm it is your own';
    }
    return $flags;
}

function ewb_review_queue_article( $post, $ids ) {
    $id = $post->ID;
    $next = ewb_review_queue_next( $id );
    echo '<p><a href="' . esc_url( ewb_review_queue_url() ) . '">All waiting articles</a> (' . esc_html( (string) count( $ids ) ) . ' left)</p>';
    echo '<div class="ewb-queue-grid"><article class="ewb-queue-text"><h2>' . esc_html( get_the_title( $id ) ) . '</h2>';
    if ( $post->post_excerpt ) {
        echo '<p class="ewb-queue-summary">' . esc_html( $post->post_excerpt ) . '</p>';
    }
    // Expand shortcodes after filtering, so an attached document appears as readers will see it.
    echo do_shortcode( wp_kses_post( do_blocks( $post->post_content ) ) ) . '</article>';
    echo '<div class="ewb-queue-form"><form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
    wp_nonce_field( 'ewb_review_queue_' . $id, 'ewb_queue_nonce' );
    echo '<input type="hidden" name="action" value="ewb_review_publish"><input type="hidden" name="article" value="' . esc_attr( (string) $id ) . '">';
    echo '<input type="hidden" name="fingerprint" value="' . esc_attr( ewb_post_fingerprint( $post ) ) . '">';
    echo '<h2>Your review</h2><p>Read the article first. These statements are saved under your name.</p>';
    $flags = ewb_review_queue_flags( $post );
    $refs = ewb_find_code_references( $post->post_content );
    if ( $flags || $refs ) {
        echo '<ul class="ewb-queue-flags">';
        foreach ( array_merge( $flags, $refs ? array( 'Look up: ' . implode( ', ', $refs ) ) : array() ) as $flag ) {
            echo '<li>' . esc_html( $flag ) . '</li>';
        }
        echo '</ul>';
    }
    echo '<p><label for="ewb_edition">Code edition, if any</label><br><input class="widefat" id="ewb_edition" name="ewb_edition" maxlength="160" value="' . esc_attr( get_post_meta( $id, '_ewb_edition', true ) ) . '"></p>';
    foreach ( ewb_review_statements() as $key => $statement ) {
        echo '<p><label class="ewb-queue-check"><input type="checkbox" required name="ewb_confirm[' . esc_attr( $key ) . ']" value="1"><span>' . esc_html( $statement ) . '</span></label></p>';
    }
    echo '<p><button class="button button-primary button-large">Approve and publish</button></p>';
    echo '<p><a href="' . esc_url( get_edit_post_link( $id, 'raw' ) ) . '">Edit this article</a>';
    if ( $next ) {
        echo ' <a class="ewb-queue-skip" href="' . esc_url( ewb_review_queue_url( $next ) ) . '">Skip for now</a>';
    }
    echo '</p></form>';
    ewb_unreviewed_form( $post );
    echo '</div></div>';
}

function ewb_review_queue_styles() {
    echo '<style>.ewb-queue-grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px;align-items:start}
.ewb-queue-text,.ewb-queue-form{background:#fff;border:1px solid #c3c4c7;padding:20px 28px;box-sizing:border-box;min-width:0}
.ewb-queue-text{font-size:16px;line-height:1.6}.ewb-queue-text>*{max-width:46rem}.ewb-queue-text p,.ewb-queue-text li{font-size:16px;line-height:1.6}
.ewb-queue-text h2{font-size:22px;line-height:1.3;margin:1.4em 0 .5em}.ewb-queue-text>h2:first-child{font-size:28px;margin-top:0}.ewb-queue-text h3{font-size:18px}
.ewb-queue-text ul{list-style:disc;margin-left:1.5em}.ewb-queue-text ol{margin-left:1.8em}.ewb-queue-summary{color:#50575e}
.ewb-queue-text>.ewb-paper{max-width:none}.ewb-queue-text iframe{width:100%;max-width:100%}.ewb-queue-text figure{margin:1em 0;overflow-x:auto}.ewb-queue-text table{border-collapse:collapse}.ewb-queue-text th,.ewb-queue-text td{border:1px solid #c3c4c7;padding:6px 12px;text-align:left}
.ewb-queue-form{position:sticky;top:48px;padding:16px 20px}.ewb-queue-form h2{margin-top:0}.ewb-queue-check{display:flex;gap:8px;align-items:flex-start}.ewb-queue-check input{margin-top:2px;flex:none}
.ewb-queue-flags{background:#fcf9e8;border:1px solid #dba617;padding:8px 8px 8px 28px;list-style:disc}.ewb-queue-skip{margin-left:16px}
@media(max-width:1100px){.ewb-queue-grid{grid-template-columns:minmax(0,1fr)}.ewb-queue-form{position:static}.ewb-queue-text{padding:16px}}</style>';
}
