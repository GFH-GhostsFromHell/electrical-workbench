<?php
/**
 * Put a written article above an original report, with the report kept below it as the reference.
 *
 * The texts are in articles/ADDRESS.html, where ADDRESS is the last part of the article's link. Nothing changes
 * until an administrator opens Posts > Rewritten articles, reads one and applies it. The link and the stored PDF
 * stay the same, and WordPress keeps the earlier version as a revision. No review is recorded: readers see
 * "Not technically reviewed" until an administrator reviews the article.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** Title, excerpt, paper note and body lines of one supplied text, or null. */
function ewb_rewrite_source( $slug ) {
    $file = dirname( __DIR__ ) . '/articles/' . $slug . '.html';
    if ( ! is_string( $slug ) || ! preg_match( '/^[a-z0-9-]+$/D', $slug ) || ! is_file( $file ) ) {
        return null;
    }
    list( $head, $body ) = explode( "\n\n", str_replace( "\r", '', file_get_contents( $file ) ), 2 ) + array( '', '' );
    $source = array( 'lines' => array_values( array_filter( array_map( 'trim', explode( "\n", $body ) ) ) ) );
    foreach ( array( 'title', 'excerpt', 'paper' ) as $key ) {
        if ( ! preg_match( '/^' . $key . ': (.+)$/m', $head, $found ) ) {
            return null;
        }
        $source[ $key ] = trim( $found[1] );
    }
    return $source['lines'] ? $source : null;
}

function ewb_rewrite_slugs() {
    return array_map( static function ( $file ) {
        return basename( $file, '.html' );
    }, glob( dirname( __DIR__ ) . '/articles/*.html' ) ?: array() );
}

/** Each line is one element. Turn it into the editor's own block, so the article can be edited normally. */
function ewb_rewrite_block( $line ) {
    if ( preg_match( '~^<h([23])>(.*)</h\1>$~', $line, $m ) ) {
        return '<!-- wp:heading' . ( '3' === $m[1] ? ' {"level":3}' : '' ) . " -->\n<h{$m[1]} class=\"wp-block-heading\">{$m[2]}</h{$m[1]}>\n<!-- /wp:heading -->";
    }
    if ( preg_match( '~^<(ul|ol)>(.*)</\1>$~', $line, $m ) ) {
        $items = str_replace( array( '<li>', '</li>' ), array( "<!-- wp:list-item -->\n<li>", "</li>\n<!-- /wp:list-item -->" ), $m[2] );
        return '<!-- wp:list' . ( 'ol' === $m[1] ? ' {"ordered":true}' : '' ) . " -->\n<{$m[1]} class=\"wp-block-list\">{$items}</{$m[1]}>\n<!-- /wp:list -->";
    }
    if ( 0 === strpos( $line, '<table>' ) ) {
        return "<!-- wp:table -->\n<figure class=\"wp-block-table\">{$line}</figure>\n<!-- /wp:table -->";
    }
    if ( preg_match( '~^<figure src="([a-z0-9-]+\.(?:svg|webp))" alt="([^"]+)">(.+)</figure>$~', $line, $m ) ) {
        // The pictures ship with the plugin, so a deploy can replace one without touching the article.
        // WordPress 7.2 saves the description before the address, so write it that way: the saved text must match.
        $url = esc_url( plugins_url( 'figures/' . $m[1], __DIR__ ) );
        return "<!-- wp:image {\"sizeSlug\":\"full\"} -->\n<figure class=\"wp-block-image size-full\"><img alt=\"{$m[2]}\" src=\"{$url}\"><figcaption class=\"wp-element-caption\">{$m[3]}</figcaption></figure>\n<!-- /wp:image -->";
    }
    return "<!-- wp:paragraph -->\n{$line}\n<!-- /wp:paragraph -->";
}

function ewb_rewrite_content( $source, $paper ) {
    $lines = array_merge( $source['lines'], array(
        '<h2>The original paper</h2>',
        '<p>' . esc_html( $source['paper'] ) . ' It is shown as written and kept for reference. Where it disagrees with the article above, use the article.</p>',
    ) );
    return implode( "\n\n", array_map( 'ewb_rewrite_block', $lines ) ) . "\n\n<!-- wp:shortcode -->\n[ewb_paper id=\"" . (int) $paper . "\"]\n<!-- /wp:shortcode -->";
}

/** The published report a text belongs to, and whether it can be applied: waiting, applied, newer, edited or missing. */
function ewb_rewrite_state( $slug ) {
    $source = ewb_rewrite_source( $slug );
    $found = $source ? get_posts( array( 'name' => $slug, 'post_type' => 'post', 'post_status' => 'publish', 'posts_per_page' => 1 ) ) : array();
    $post = $found[0] ?? null;
    if ( ! $post || 1 !== preg_match_all( '~\[ewb_paper id="(\d+)"\]~', $post->post_content, $papers ) ) {
        return array( 'state' => 'missing', 'post' => $post, 'source' => $source );
    }
    $content = ewb_rewrite_content( $source, $papers[1][0] );
    $now = ewb_post_fingerprint( $post );
    $applied = get_post_meta( $post->ID, '_ewb_rewrite', true );
    if ( hash_equals( ewb_article_fingerprint( $source['title'], $content, $source['excerpt'] ), $now ) ) {
        $state = 'applied';
    } elseif ( is_string( $applied ) && hash_equals( $applied, $now ) ) {
        $state = 'newer';
    } else {
        // Never write over text that somebody added or edited by hand.
        $state = ewb_is_original_report( $post->post_content ) ? 'waiting' : 'edited';
    }
    return array( 'state' => $state, 'post' => $post, 'source' => $source, 'content' => $content );
}

/** Apply one text. Returns the post ID or a WP_Error. */
function ewb_apply_rewrite( $slug, $fields ) {
    $item = ewb_rewrite_state( $slug );
    if ( ! in_array( $item['state'], array( 'waiting', 'newer' ), true ) ) {
        return new WP_Error( 'missing', 'That article cannot be changed from here.' );
    }
    $id = $item['post']->ID;
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_post', $id ) || ! is_string( $fields['ewb_rewrite_nonce'] ?? null ) ||
        ! wp_verify_nonce( $fields['ewb_rewrite_nonce'], 'ewb_rewrite_' . $slug ) ) {
        return new WP_Error( 'forbidden', 'The page expired. Reload it and try again.' );
    }
    if ( ! is_string( $fields['fingerprint'] ?? null ) || ! hash_equals( ewb_post_fingerprint( $item['post'] ), $fields['fingerprint'] ) ) {
        return new WP_Error( 'changed', 'The article changed after you opened it.' );
    }
    // The notice is recorded first, so the new text is never online without it.
    $before = get_post_meta( $id, '_ewb_unreviewed_release', true );
    update_post_meta( $id, '_ewb_unreviewed_release', array(
        'at' => gmdate( 'Y-m-d H:i' ), 'actor' => get_current_user_id(),
        'fingerprint' => ewb_article_fingerprint( $item['source']['title'], $item['content'], $item['source']['excerpt'] ),
    ) );
    // The address is passed on unchanged, so links and the article's picture keep working.
    $saved = wp_update_post( wp_slash( array(
        'ID' => $id, 'post_name' => $slug, 'post_title' => $item['source']['title'],
        'post_excerpt' => $item['source']['excerpt'], 'post_content' => $item['content'],
    ) ), true );
    if ( is_wp_error( $saved ) ) {
        if ( $before ) {
            update_post_meta( $id, '_ewb_unreviewed_release', $before );
        } else {
            delete_post_meta( $id, '_ewb_unreviewed_release' );
        }
        return $saved;
    }
    update_post_meta( $id, '_ewb_rewrite', ewb_post_fingerprint( get_post( $id ) ) );
    return $id;
}

add_action( 'admin_menu', function () {
    add_posts_page( 'Rewritten articles', 'Rewritten articles', 'manage_options', 'ewb-rewrites', 'ewb_rewrites_page' );
} );

function ewb_rewrites_url( $extra = array() ) {
    return add_query_arg( array( 'page' => 'ewb-rewrites' ) + $extra, admin_url( 'edit.php' ) );
}

add_action( 'admin_post_ewb_apply_rewrite', function () {
    $slug = isset( $_POST['article'] ) && is_string( $_POST['article'] ) ? sanitize_title( wp_unslash( $_POST['article'] ) ) : '';
    $done = ewb_apply_rewrite( $slug, wp_unslash( $_POST ) );
    wp_safe_redirect( ewb_rewrites_url( is_wp_error( $done ) ? array( 'article' => $slug, 'problem' => 1 ) : array( 'done' => $done ) ) );
    exit;
} );

function ewb_rewrites_page() {
    if ( ! current_user_can( 'manage_options' ) ) {
        return;
    }
    $slug = isset( $_GET['article'] ) && is_string( $_GET['article'] ) ? sanitize_title( wp_unslash( $_GET['article'] ) ) : '';
    $done = isset( $_GET['done'] ) && is_scalar( $_GET['done'] ) ? absint( $_GET['done'] ) : 0;
    echo '<div class="wrap"><h1>Rewritten articles</h1>';
    if ( isset( $_GET['problem'] ) ) {
        echo '<div class="notice notice-error"><p>Nothing was changed. The page may have expired, or the article was edited. Open it again from the list.</p></div>';
    }
    if ( $done && 'publish' === get_post_status( $done ) ) {
        echo '<div class="notice notice-success"><p>Now live: <a href="' . esc_url( get_permalink( $done ) ) . '">' . esc_html( get_the_title( $done ) ) . '</a></p></div>';
    }
    $item = $slug ? ewb_rewrite_state( $slug ) : null;
    if ( $item && in_array( $item['state'], array( 'waiting', 'newer' ), true ) ) {
        echo '<p><a href="' . esc_url( ewb_rewrites_url() ) . '">All rewritten articles</a></p>';
        echo '<p>Current title: <strong>' . esc_html( get_the_title( $item['post'] ) ) . '</strong></p>';
        echo '<div style="background:#fff;border:1px solid #c3c4c7;padding:20px 28px;max-width:800px;font-size:16px;line-height:1.6"><h2>' . esc_html( $item['source']['title'] ) . '</h2><p><em>' . esc_html( $item['source']['excerpt'] ) . '</em></p>';
        echo do_shortcode( wp_kses_post( do_blocks( $item['content'] ) ) ) . '</div>';
        echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
        wp_nonce_field( 'ewb_rewrite_' . $slug, 'ewb_rewrite_nonce' );
        echo '<input type="hidden" name="action" value="ewb_apply_rewrite"><input type="hidden" name="article" value="' . esc_attr( $slug ) . '">';
        echo '<input type="hidden" name="fingerprint" value="' . esc_attr( ewb_post_fingerprint( $item['post'] ) ) . '">';
        echo '<p>This changes the live article at once. The link stays the same. Readers see "Not technically reviewed" until you review it.</p>';
        echo '<p><button class="button button-primary button-large">Use this article</button></p></form>';
    } else {
        $labels = array(
            'waiting' => 'Ready to read and apply', 'newer' => 'A newer text is ready', 'applied' => 'Live',
            'edited' => 'Left alone: the live article was edited by hand', 'missing' => 'No published report with one paper at this address',
        );
        echo '<p>Each text goes above its original paper. Nothing changes until you open one and apply it.</p>';
        echo '<table class="widefat striped"><thead><tr><th scope="col">New title</th><th scope="col">Address</th><th scope="col">State</th></tr></thead><tbody>';
        foreach ( ewb_rewrite_slugs() as $name ) {
            $row = ewb_rewrite_state( $name );
            $title = esc_html( $row['source']['title'] ?? $name );
            if ( in_array( $row['state'], array( 'waiting', 'newer' ), true ) ) {
                $title = '<a class="row-title" href="' . esc_url( ewb_rewrites_url( array( 'article' => $name ) ) ) . '">' . $title . '</a>';
            }
            echo '<tr><td>' . $title . '</td><td>' . esc_html( $name ) . '</td><td>' . esc_html( $labels[ $row['state'] ] ) . '</td></tr>';
        }
        echo '</tbody></table>';
    }
    echo '</div>';
}
