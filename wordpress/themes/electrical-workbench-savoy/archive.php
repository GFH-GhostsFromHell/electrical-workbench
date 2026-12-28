<?php
/** Every listing: topic, format, field work, documents, author, category, tag and search. */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
$scene = have_posts() ? ewb_scene_name( $GLOBALS['wp_query']->posts[0] ) : 'line';
add_filter( 'get_the_archive_title_prefix', static function () {
    return is_author() ? 'Articles by' : '';
} );
$heading = is_search() ? 'Search results for “' . get_search_query( false ) . '”' : ( is_home() ? 'All articles' : wp_strip_all_tags( get_the_archive_title() ) );
get_header();
?>
<header class="ewb-hero ewb-hero-short">
  <div class="ewb-scene"><?php echo ewb_scene_img( $scene, '100vw', true ); ?></div>
  <div class="ewb-wrap ewb-hero-text"><h1><?php echo esc_html( html_entity_decode( $heading, ENT_QUOTES, 'UTF-8' ) ); ?></h1>
  <?php is_search() || the_archive_description( '<div class="ewb-archive-description">', '</div>' ); ?></div>
</header>
<div class="ewb-wrap ewb-listing">
<?php if ( have_posts() ) : ?>
  <div class="ewb-cards"><?php while ( have_posts() ) { the_post(); ewb_card( get_post(), '', 2 ); } ?></div>
  <?php the_posts_pagination( array( 'prev_text' => 'Previous page', 'next_text' => 'Next page' ) ); ?>
<?php else : ?>
  <p>Nothing here yet. <a href="<?php echo esc_url( home_url( '/' ) ); ?>">See all articles</a></p>
<?php endif; ?>
</div>
<?php
get_footer();
