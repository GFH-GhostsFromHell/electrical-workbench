<?php
/** Which picture an article gets: featured image, then its own drawing, then the scene for its topic. */
define( 'ABSPATH', __DIR__ );
$theme = dirname( __DIR__ ) . '/themes/electrical-workbench-savoy';
$featured = false;
function add_filter() {}
function add_action() {}
function get_post_field( $field, $post ) { return $post->post_name; }
function get_stylesheet_directory() { return $GLOBALS['theme']; }
function get_stylesheet_directory_uri() { return 'https://blog.example/theme'; }
function wp_get_theme() { return new class() { public function get() { return '1'; } }; }
function esc_url( $v ) { return $v; }
function esc_attr( $v ) { return $v; }
function get_the_terms() { return false; }
function get_post_type() { return 'post'; }
function has_post_thumbnail() { return $GLOBALS['featured']; }
function get_the_post_thumbnail() { return '<img src="featured">'; }
require $theme . '/inc/magazine.php';

function check( $ok, $message ) {
    if ( ! $ok ) {
        fwrite( STDERR, "FAILED: $message\n" );
        exit( 1 );
    }
}
$post = (object) array( 'post_name' => 'insulation-testing' );
check( false !== strpos( ewb_post_image( $post ), '/articles/insulation-testing-800.webp?v=1 800w' ), 'An article uses its own drawing' );
foreach ( ewb_work_scenes() as $scene => $words ) {
    check( is_file( "$theme/scenes/$scene.webp" ) && is_file( "$theme/scenes/$scene-960.webp" ) && 2 === count( array_filter( $words ) ), "The $scene workplace has both picture sizes and its words" );
}
foreach ( ewb_work_scenes() as $scene => $words ) {
    $motion = ewb_work_motion( $scene );
    check( ( substr_count( $motion, 'class="ewb-pulse' ) >= 3 || 20 <= substr_count( $motion, 'class="ewb-frame"' ) ) && preg_match( '/ewb-(beacon|twinkle)/', $motion ) && simplexml_load_string( $motion ), "The $scene picture moves" );
}
foreach ( array( 'highrise', 'hospital', 'school', 'care' ) as $scene ) {
    check( false === strpos( ewb_work_motion( $scene ), 'ewb-pulse' ), "The $scene has window patterns and no power line" );
}
check( '' === ewb_work_motion( 'line' ), 'Other scenes have no workplace motion' );
check( 12 === count( ewb_work_scenes() ), 'The homepage shows twelve workplaces' );
$featured = true;
check( '<img src="featured">' === ewb_post_image( $post ), 'A featured image comes first' );
$featured = false;
foreach ( array( 'no-drawing-for-this', '../scenes/dam', '', "insulation-testing\n" ) as $slug ) {
    check( false !== strpos( ewb_post_image( (object) array( 'post_name' => $slug ) ), '/scenes/line-960.webp' ), 'Anything else keeps the topic scene' );
}
foreach ( glob( $theme . '/articles/*.webp' ) as $file ) {
    $slug = preg_replace( '/(-800)?\.webp$/', '', basename( $file ) );
    check( is_file( "$theme/articles/$slug.webp" ) && is_file( "$theme/articles/$slug-800.webp" ), "Both sizes exist for $slug" );
}
echo "Article picture selection passed.\n";
