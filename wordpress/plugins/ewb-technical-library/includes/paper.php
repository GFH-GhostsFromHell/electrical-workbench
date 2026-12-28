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

// Only the Render image (with its Apache deny rule) enables new protected imports.
function ewb_paper_storage_dir() {
    return WP_CONTENT_DIR . '/ewb-private-papers';
}

function ewb_paper_is_protected( $id ) {
    return metadata_exists( 'post', $id, '_ewb_private_paper_parent' );
}

function ewb_paper_file( $id ) {
    $file = get_attached_file( $id, true );
    $dir = realpath( ewb_paper_storage_dir() );
    $real = is_string( $file ) ? realpath( $file ) : false;
    if ( ! $dir || ! $real || ! is_file( $real ) || ! is_readable( $real ) ||
        dirname( $real ) !== $dir || ! preg_match( '/^[a-f0-9]{32}[.]pdf$/D', basename( $real ) ) ) {
        return null;
    }
    return $real;
}

function ewb_paper_can_read( $id ) {
    if ( ! ewb_paper_is_protected( $id ) || 'attachment' !== get_post_type( $id ) ||
        'application/pdf' !== get_post_mime_type( $id ) || ! ewb_paper_file( $id ) ) {
        return false;
    }
    $parent = get_post( (int) get_post_meta( $id, '_ewb_private_paper_parent', true ) );
    if ( ! $parent || ! in_array( $parent->post_type, array( 'post', 'ewb_field_story', 'ewb_document' ), true ) ||
        (int) get_post_field( 'post_parent', $id ) !== $parent->ID || 'trash' === $parent->post_status ) {
        return false;
    }
    if ( current_user_can( 'manage_options' ) && current_user_can( 'edit_post', $parent->ID ) ) {
        return true;
    }
    if ( 'publish' !== $parent->post_status || '' !== $parent->post_password || ! is_post_publicly_viewable( $parent ) ) {
        return false;
    }
    // Publishing an unrelated article or removing this shortcode cannot expose the file.
    preg_match_all( '/' . get_shortcode_regex( array( 'ewb_paper' ) ) . '/s', $parent->post_content, $matches, PREG_SET_ORDER );
    foreach ( $matches as $match ) {
        $atts = shortcode_parse_atts( $match[3] );
        if ( '[' !== $match[1] && ']' !== $match[6] && is_array( $atts ) && (string) $id === ( $atts['id'] ?? null ) ) {
            return true;
        }
    }
    return false;
}

// Media links, including the REST source URL, must never reveal a protected disk path.
add_filter( 'wp_get_attachment_url', function ( $url, $id ) {
    return ewb_paper_is_protected( $id ) ? home_url( '/?ewb_paper_file=' . (int) $id ) : $url;
}, 10, 2 );

// Public and editor previews use the same access-controlled route. Never cache a draft,
// nor cache a published file past a later unpublish, password change or shortcode removal.
add_action( 'template_redirect', function () {
    if ( ! array_key_exists( 'ewb_paper_file', $_GET ) ) {
        return;
    }
    $raw = $_GET['ewb_paper_file'];
    $id = is_string( $raw ) && preg_match( '/^[1-9][0-9]{0,18}$/D', $raw ) ? (int) $raw : 0;
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    nocache_headers();
    header( 'Cache-Control: private, no-store, max-age=0' );
    if ( ! in_array( $method, array( 'GET', 'HEAD' ), true ) || ! $id || ! ewb_paper_can_read( $id ) ) {
        status_header( 404 );
        exit;
    }
    $file = ewb_paper_file( $id );
    if ( ! $file || false === ( $handle = fopen( $file, 'rb' ) ) ) {
        status_header( 404 );
        exit;
    }
    status_header( 200 );
    header( 'Content-Type: application/pdf' );
    header( 'Content-Disposition: inline; filename="paper.pdf"' );
    header( 'X-Content-Type-Options: nosniff' );
    header( 'Accept-Ranges: none' );
    header( 'Content-Length: ' . filesize( $file ) );
    if ( 'GET' === $method ) {
        fpassthru( $handle );
    }
    fclose( $handle );
    exit;
}, 0 );

// WordPress normally deletes only within its public uploads directory.
add_action( 'delete_attachment', function ( $id ) {
    if ( ewb_paper_is_protected( $id ) && ( $file = ewb_paper_file( $id ) ) ) {
        unlink( $file );
    }
} );

function ewb_paper_shortcode( $atts ) {
    $id = absint( $atts['id'] ?? 0 );
    if ( is_feed() || ! $id || 'application/pdf' !== get_post_mime_type( $id ) ) {
        return '';
    }
    if ( ewb_paper_is_protected( $id ) && ! ewb_paper_can_read( $id ) ) {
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

/** Copy one selected shared PDF into protected storage for an existing draft. */
function ewb_store_paper( $source, $title, $parent = 0, $confirm = false ) {
    $draft = $parent ? get_post( $parent ) : null;
    if ( ! $confirm || ! current_user_can( 'manage_options' ) || ! current_user_can( 'upload_files' ) ||
        ! $draft || 'draft' !== $draft->post_status || ! in_array( $draft->post_type, array( 'post', 'ewb_field_story', 'ewb_document' ), true ) ||
        ! current_user_can( 'edit_post', $draft->ID ) ) {
        return new WP_Error( 'ewb_paper_draft_required', 'Choose an existing draft and confirm permission to store this paper.', array( 'status' => 400 ) );
    }
    if ( '1' !== getenv( 'EWB_PROTECTED_PAPER_STORAGE' ) || realpath( WP_CONTENT_DIR ) !== realpath( ABSPATH . 'wp-content' ) ) {
        return new WP_Error( 'ewb_paper_protection_required', 'Protected paper storage is not configured on this host.', array( 'status' => 503 ) );
    }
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
    // This directory is denied by Apache even if the plugin is disabled. It lives on the
    // persistent wp-content disk and is included in the existing private backup.
    $dir = ewb_paper_storage_dir();
    if ( ! wp_mkdir_p( $dir ) || is_link( $dir ) || ! is_writable( $dir ) ) {
        return new WP_Error( 'ewb_paper_storage', 'Protected paper storage is unavailable.', array( 'status' => 500 ) );
    }
    $file = $dir . '/' . bin2hex( random_bytes( 16 ) ) . '.pdf';
    if ( strlen( $body ) !== file_put_contents( $file, $body, LOCK_EX ) || ! chmod( $file, 0600 ) ) {
        if ( is_file( $file ) ) { unlink( $file ); }
        return new WP_Error( 'ewb_paper_storage', 'Could not save the paper.', array( 'status' => 500 ) );
    }
    $id = wp_insert_attachment( array(
        'post_mime_type' => 'application/pdf', 'post_title' => $title, 'post_status' => 'inherit',
        'meta_input' => array( '_ewb_private_paper_parent' => $draft->ID ),
    ), $file, $draft->ID, true );
    if ( is_wp_error( $id ) || ! $id || ! ewb_paper_is_protected( $id ) ) {
        unlink( $file );
        if ( is_int( $id ) && $id ) { wp_delete_attachment( $id, true ); }
        return new WP_Error( 'ewb_paper_storage', 'Could not register the protected paper.', array( 'status' => 500 ) );
    }
    return $id;
}

add_action( 'rest_api_init', function () {
    register_rest_route( 'ewb/v1', '/paper', array(
        'methods' => 'POST',
        'permission_callback' => static function () {
            return current_user_can( 'manage_options' ) && current_user_can( 'upload_files' );
        },
        'args' => array( 'source' => array( 'type' => 'string', 'required' => true ), 'title' => array( 'type' => 'string', 'required' => true ), 'post' => array( 'type' => 'integer', 'required' => true ), 'confirm_rights' => array( 'type' => 'boolean', 'required' => true ) ),
        'callback' => static function ( $request ) {
            $id = ewb_store_paper( $request['source'], $request['title'], absint( $request['post'] ), true === $request['confirm_rights'] );
            return is_wp_error( $id ) ? $id : array( 'id' => $id, 'bytes' => (int) filesize( get_attached_file( $id ) ) );
        },
    ) );
} );
