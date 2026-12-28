<?php
/**
 * Papers shown inside an article: every page of a stored PDF, one after the other, drawn on the page itself.
 *
 * Use [ewb_paper id="123"] where 123 is a PDF in the media library. Readers are never sent to another site.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'init', function () {
    wp_register_script_module( 'ewb-paper', plugins_url( 'paper.js', __DIR__ ), array(), '1' );
    add_shortcode( 'ewb_paper', 'ewb_paper_shortcode' );
} );

function ewb_paper_shortcode( $atts ) {
    $id = absint( $atts['id'] ?? 0 );
    if ( is_feed() || ! $id || 'application/pdf' !== get_post_mime_type( $id ) ) {
        return '';
    }
    $url = wp_get_attachment_url( $id );
    if ( ! $url ) {
        return '';
    }
    wp_enqueue_script_module( 'ewb-paper' );
    $title = get_the_title( $id );
    static $styled = false;
    $style = $styled ? '' : '<style>.ewb-paper{margin:1.5rem 0;max-width:100%}
.ewb-paper-page{position:relative;background:#fff;border:1px solid #c5ccd3;margin:0 0 1rem;overflow:hidden;width:100%;box-sizing:border-box}
.ewb-paper-page canvas{display:block;width:100%;height:100%}
.ewb-paper-text{position:absolute;inset:0;overflow:clip;line-height:1;text-align:initial;transform-origin:0 0;forced-color-adjust:none;z-index:1}
.ewb-paper-text :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0 0;margin:0;padding:0}
.ewb-paper-text>:not(.markedContent),.ewb-paper-text .markedContent span:not(.markedContent){z-index:1;font-size:calc(var(--text-scale-factor,1)*var(--font-height,0));transform:rotate(var(--rotate,0deg)) scaleX(var(--scale-x,1)) scale(var(--min-font-size-inv,1))}
.ewb-paper-text .markedContent{display:contents}
.ewb-paper-text{--min-font-size:1;--text-scale-factor:calc(var(--total-scale-factor)*var(--min-font-size));--min-font-size-inv:calc(1/var(--min-font-size))}
.ewb-paper-text ::selection{background:rgba(0,90,200,.3)}
@media print{.ewb-paper-page{border:0;break-inside:avoid}}</style>';
    $styled = true;
    return $style . '<section class="ewb-paper" aria-label="' . esc_attr( $title ) . '" data-src="' . esc_url( set_url_scheme( $url ) ) . '"><p class="ewb-paper-status" role="status">Loading the paper…</p>' .
        '<noscript><p>Turn on JavaScript to read this paper here, or <a href="' . esc_url( $url ) . '">open the PDF</a>.</p></noscript></section>';
}

/** Where to fetch a shared Drive file, Google document or slide deck as a PDF. Null for anything else. */
function ewb_paper_download_url( $source ) {
    $canonical = ewb_drive_source( $source );
    if ( $canonical && preg_match( '~^https://drive\.google\.com/file/d/([\w-]+)/~', $canonical, $m ) ) {
        return 'https://drive.google.com/uc?export=download&id=' . $m[1];
    }
    if ( $canonical && preg_match( '~^https://docs\.google\.com/document/d/([\w-]+)/~', $canonical, $m ) ) {
        return 'https://docs.google.com/document/d/' . $m[1] . '/export?format=pdf';
    }
    if ( $canonical && preg_match( '~^https://docs\.google\.com/presentation/d/([\w-]+)/~', $canonical, $m ) ) {
        return 'https://docs.google.com/presentation/d/' . $m[1] . '/export/pdf';
    }
    return null;
}

/** Copy one shared PDF into the media library. Returns the attachment ID or a WP_Error. */
function ewb_store_paper( $source, $title, $parent = 0 ) {
    $url = ewb_paper_download_url( $source );
    $title = is_string( $title ) ? sanitize_text_field( $title ) : '';
    if ( ! $url || ! $title ) {
        return new WP_Error( 'ewb_paper_invalid', 'Give a title and a shared Google Drive or Google Docs link.', array( 'status' => 400 ) );
    }
    $limit = 40 * MB_IN_BYTES;
    $response = wp_safe_remote_get( $url, array( 'timeout' => 90, 'limit_response_size' => $limit + 1 ) );
    if ( is_wp_error( $response ) ) {
        return $response;
    }
    $body = wp_remote_retrieve_body( $response );
    if ( 200 !== wp_remote_retrieve_response_code( $response ) || 0 !== strpos( $body, '%PDF-' ) || strlen( $body ) > $limit ) {
        return new WP_Error( 'ewb_paper_unreadable', 'That link did not return a PDF under 40 MB. Check that anyone with the link can view it.', array( 'status' => 422 ) );
    }
    $file = wp_upload_bits( sanitize_file_name( $title . '.pdf' ), null, $body );
    if ( ! empty( $file['error'] ) ) {
        return new WP_Error( 'ewb_paper_storage', $file['error'], array( 'status' => 500 ) );
    }
    return wp_insert_attachment( array( 'post_mime_type' => 'application/pdf', 'post_title' => $title, 'post_status' => 'inherit' ), $file['file'], $parent, true );
}

add_action( 'rest_api_init', function () {
    register_rest_route( 'ewb/v1', '/paper', array(
        'methods' => 'POST',
        'permission_callback' => static function () {
            return current_user_can( 'manage_options' ) && current_user_can( 'upload_files' );
        },
        'args' => array( 'source' => array( 'type' => 'string', 'required' => true ), 'title' => array( 'type' => 'string', 'required' => true ), 'post' => array( 'type' => 'integer', 'default' => 0 ) ),
        'callback' => static function ( $request ) {
            $id = ewb_store_paper( $request['source'], $request['title'], absint( $request['post'] ) );
            return is_wp_error( $id ) ? $id : array( 'id' => $id, 'bytes' => (int) filesize( get_attached_file( $id ) ) );
        },
    ) );
} );
