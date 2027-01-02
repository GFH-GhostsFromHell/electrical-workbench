<?php
/**
 * Magazine homepage. The main heading and first paragraph of the page being edited in WordPress
 * become the words on the picture. Everything after them, including the library, follows below.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
$title = '';
$intro = '';
$rest = array();
the_post();
foreach ( parse_blocks( get_post()->post_content ) as $block ) {
    if ( '' === $title && 'core/heading' === $block['blockName'] && 1 === (int) ( $block['attrs']['level'] ?? 2 ) ) {
        $title = wp_strip_all_tags( $block['innerHTML'] );
    } elseif ( '' === $intro && ! $rest && 'core/paragraph' === $block['blockName'] ) {
        $intro = wp_strip_all_tags( $block['innerHTML'] );
    } elseif ( null !== $block['blockName'] || '' !== trim( $block['innerHTML'] ) ) {
        $rest[] = $block;
    }
}
$title = trim( $title ) ?: get_bloginfo( 'name' );
$filtered = ewb_home_filtered();
$top = $filtered ? array() : ewb_recent( 3 );
if ( $top ) {
    add_filter( 'ewb_library_query_args', static function ( $args ) use ( $top ) {
        $args['post__not_in'] = wp_list_pluck( $top, 'ID' );
        return $args;
    } );
}
get_header();
?>
<section class="ewb-hero <?php echo $filtered ? 'ewb-hero-short' : 'ewb-hero-home'; ?>">
  <div class="ewb-scene"><?php echo ewb_scene_img( 'line', '(max-aspect-ratio: 16/9) 180vh, 100vw', true ) . ( $filtered ? '' : ewb_power_flow() ); ?></div>
  <div class="ewb-wrap ewb-hero-text">
    <h1><?php echo esc_html( $title ); ?></h1>
    <?php if ( ! $filtered ) : ?>
      <?php if ( $intro ) : ?><p><?php echo esc_html( html_entity_decode( $intro, ENT_QUOTES, 'UTF-8' ) ); ?></p><?php endif; ?>
      <p class="ewb-hero-actions"><a class="ewb-btn" href="#ewb-library">Browse articles</a><a class="ewb-btn ewb-btn-line" href="https://electricalworkbench.ca/calculators.html">Open the calculators</a></p>
    <?php endif; ?>
  </div>
  <?php if ( ! $filtered ) : ?><button type="button" class="ewb-motion" hidden>Pause motion</button><?php endif; ?>
</section>
<?php if ( $top ) : ?>
<section class="ewb-wrap ewb-latest" aria-labelledby="ewb-latest">
  <h2 id="ewb-latest">Latest</h2>
  <div class="ewb-latest-grid ewb-latest-<?php echo count( $top ); ?>">
    <?php foreach ( $top as $i => $item ) { ewb_card( $item, $i ? '' : 'lead', 3, $i ? '(min-width: 1000px) 400px, 100vw' : '(min-width: 1000px) 1200px, 100vw' ); } ?>
  </div>
</section>
<?php endif; ?>
<?php $courses = $filtered ? array() : ewb_courses(); if ( $courses ) : ?>
<section id="ewb-courses" class="ewb-wrap ewb-courses" aria-labelledby="ewb-courses-title">
  <h2 id="ewb-courses-title">Browse by course</h2>
  <ul><?php foreach ( $courses as $course ) : ?>
    <li><a href="<?php echo esc_url( get_term_link( $course ) ); ?>"><?php echo esc_html( $course->name ); ?></a>
      <span><?php echo esc_html( ( $course->description ? wp_strip_all_tags( $course->description ) . ', ' : '' ) . sprintf( _n( '%d document', '%d documents', $course->count, 'ewb-savoy' ), $course->count ) ); ?></span></li>
  <?php endforeach; ?></ul>
</section>
<?php endif; ?>
<?php if ( ! $filtered ) : ?>
<section class="ewb-formats" aria-labelledby="ewb-formats">
  <h2 id="ewb-formats" class="ewb-wrap">What you will find here</h2>
  <ul>
  <?php
  $about = array(
      'lab-report' => 'Original college reports, shown in full.',
      'calculation-explained' => 'The formula, what goes into it and where it stops working.',
      'worked-example' => 'One real problem, solved step by step with units.',
      'installation-method' => 'Tools, steps, tests and common mistakes on site.',
      'workbench-tutorial' => 'How to use the Electrical Workbench tools.',
  );
  foreach ( ewb_format_scenes() as $slug => $scene ) :
      $term = get_term_by( 'slug', $slug, 'ewb_format' );
      if ( ! $term ) {
          continue;
      }
      $count = (int) $term->count;
      ?>
    <li class="ewb-format"><?php echo ewb_scene_img( $scene, '(min-width: 1000px) 640px, 100vw' ); ?><div>
      <h3><?php if ( $count ) : ?><a href="<?php echo esc_url( add_query_arg( 'ewb_filter_format', $term->term_id, home_url( '/' ) ) ); ?>"><?php echo esc_html( $term->name ); ?></a><?php else : echo esc_html( $term->name ); endif; ?></h3>
      <p><?php echo esc_html( $about[ $slug ] ); ?></p>
      <p class="ewb-format-count"><?php echo $count ? esc_html( sprintf( _n( '%d article', '%d articles', $count, 'ewb-savoy' ), $count ) ) : 'First one coming soon'; ?></p>
    </div></li>
  <?php endforeach; ?>
  </ul>
</section>
<?php endif; ?>
<?php if ( ! $filtered ) : ?>
<section class="ewb-wrap ewb-jobs" data-light="night" aria-labelledby="ewb-jobs">
  <div class="ewb-jobs-head"><h2 id="ewb-jobs">On the job</h2><div class="ewb-jobs-buttons"><button type="button" class="ewb-light" hidden>Show daylight</button><button type="button" class="ewb-motion" hidden>Pause motion</button></div></div>
  <ul><?php foreach ( ewb_work_scenes() as $scene => $words ) : ?>
    <li><div class="ewb-work"><?php echo ewb_scene_img( $scene, '(min-width: 1240px) 590px, (min-width: 700px) 50vw, 100vw' ) . ewb_work_motion( $scene ); ?></div>
      <h3><?php echo esc_html( $words[0] ); ?></h3><p><?php echo esc_html( $words[1] ); ?></p></li>
  <?php endforeach; ?></ul>
</section>
<?php endif; ?>
<div id="ewb-library" class="ewb-wrap ewb-home-rest entry-content"><?php echo apply_filters( 'the_content', serialize_blocks( $rest ) ); ?></div>
<?php
get_footer();
