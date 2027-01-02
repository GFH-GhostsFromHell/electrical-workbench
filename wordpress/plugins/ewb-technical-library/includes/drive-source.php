<?php
/**
 * Pure helper: canonical Google Drive preview URLs only. No network access or permission changes.
 */
function ewb_drive_source( $raw ) {
    if ( ! is_string( $raw ) || strlen( $raw ) > 2048 || preg_match( '/[\x00-\x20\x7f\\\\]/', trim( $raw ) ) ) {
        return null;
    }
    $parts = parse_url( trim( $raw ) );
    if ( ! is_array( $parts ) || 'https' !== ( $parts['scheme'] ?? '' ) ||
        isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['port'] ) || isset( $parts['fragment'] ) ) {
        return null;
    }
    // Deliberately reject resource keys, publication tokens and arbitrary query parameters.
    if ( isset( $parts['query'] ) && ! in_array( $parts['query'], array( 'usp=sharing', 'usp=drive_link' ), true ) ) {
        return null;
    }
    $host = strtolower( $parts['host'] ?? '' );
    $path = $parts['path'] ?? '';
    if ( 'drive.google.com' === $host && preg_match( '~^/file/d/([A-Za-z0-9_-]{10,200})(?:/(?:view|preview|edit))?/?$~D', $path, $m ) ) {
        return 'https://drive.google.com/file/d/' . $m[1] . '/preview';
    }
    if ( 'docs.google.com' === $host && preg_match( '~^/(document|spreadsheets|presentation)/d/([A-Za-z0-9_-]{10,200})(?:/(?:view|preview|edit))?/?$~D', $path, $m ) ) {
        return 'https://docs.google.com/' . $m[1] . '/d/' . $m[2] . '/preview';
    }
    return null;
}
