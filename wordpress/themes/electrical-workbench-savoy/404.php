<?php
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
get_header();
?>
<section class="ewb-hero ewb-hero-article">
  <div class="ewb-scene"><?php echo ewb_scene_img( 'storm', '100vw', true ); ?></div>
  <div class="ewb-wrap ewb-hero-text"><h1>Page not found</h1>
    <p>The address may be mistyped, or the article may have moved.</p>
    <p class="ewb-hero-actions"><a class="ewb-btn" href="<?php echo esc_url( home_url( '/' ) ); ?>">See all articles</a></p></div>
</section>
<?php
get_footer();
