<?php
/** Articles, field stories and documents: picture and title first, contents beside the text, more to read after it. */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
get_header();
while ( have_posts() ) :
    the_post();
    $formats = get_the_terms( get_the_ID(), 'ewb_format' );
    $format = is_array( $formats ) && $formats ? $formats[0] : null;
    list( $body, $contents ) = ewb_with_contents( apply_filters( 'the_content', get_the_content() ) );
    $body = str_replace( ']]>', ']]&gt;', $body );
    ?>
<header class="ewb-hero ewb-hero-article">
  <div class="ewb-scene"><?php echo ewb_post_image( get_post(), '(max-aspect-ratio: 16/9) 120vh, 100vw', true ); ?></div>
  <div class="ewb-wrap ewb-hero-text">
    <p class="ewb-hero-kind"><?php if ( $format ) : ?><a href="<?php echo esc_url( get_term_link( $format ) ); ?>"><?php echo esc_html( $format->name ); ?></a><?php else : echo esc_html( ewb_post_kind( get_post() ) ); endif; ?></p>
    <h1><?php the_title(); ?></h1>
    <?php if ( has_excerpt() && ! post_password_required() ) : ?><p class="ewb-hero-intro"><?php echo esc_html( wp_strip_all_tags( get_post()->post_excerpt ) ); ?></p><?php endif; ?>
    <p class="ewb-hero-by">By <?php the_author_posts_link(); ?>, <time datetime="<?php echo esc_attr( get_the_date( DATE_W3C ) ); ?>"><?php echo esc_html( get_the_date() ); ?></time></p>
  </div>
</header>
<div class="ewb-wrap ewb-article <?php echo count( $contents ) > 2 ? 'ewb-has-contents' : ''; ?>">
  <?php if ( count( $contents ) > 2 ) : ?>
  <nav class="ewb-contents" aria-label="In this article"><h2>In this article</h2><ul>
    <?php foreach ( $contents as $id => $label ) : ?><li><a href="#<?php echo esc_attr( $id ); ?>"><?php echo esc_html( $label ); ?></a></li><?php endforeach; ?>
  </ul></nav>
  <?php endif; ?>
  <article id="post-<?php the_ID(); ?>" <?php post_class(); ?>>
    <div class="nm-post-content entry-content clear"><?php echo $body; ?><?php wp_link_pages(); ?></div>
    <?php do_action( 'nm_after_post' ); ?>
  </article>
</div>
    <?php if ( comments_open() || get_comments_number() ) : ?>
<div id="comments" class="nm-comments"><div class="nm-row"><div class="nm-post-col"><?php comments_template(); ?></div></div></div>
    <?php endif; ?>
    <?php $more = ewb_recent( 3, array( get_the_ID() ) ); if ( $more ) : ?>
<section class="ewb-more" aria-labelledby="ewb-more"><div class="ewb-wrap"><h2 id="ewb-more">Keep reading</h2><div class="ewb-cards">
    <?php foreach ( $more as $item ) { ewb_card( $item ); } ?>
</div></div></section>
    <?php endif; ?>
    <?php
endwhile;
get_footer();
