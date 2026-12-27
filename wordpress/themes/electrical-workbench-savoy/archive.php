<?php
/** Topic, format, field work and document listings with their real name as the page heading. */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
if ( function_exists( 'nm_blog_get_ajax_content' ) ) {
    nm_blog_get_ajax_content(); // The parent theme's own loading of further results.
}
get_header();
?>
<div class="nm-blog-wrap">
    <div class="nm-blog-heading"><div class="nm-row"><div class="col-xs-12">
        <h1><?php echo esc_html( wp_strip_all_tags( get_the_archive_title() ) ); ?></h1>
        <?php the_archive_description( '<div class="ewb-archive-description">', '</div>' ); ?>
    </div></div></div>
    <?php get_template_part( 'template-parts/blog/content' ); ?>
</div>
<?php
get_footer();
