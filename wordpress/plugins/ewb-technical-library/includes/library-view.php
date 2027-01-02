<?php
/** Public, read-only editorial finder. No document metadata or shortcode content is emitted. */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function ewb_library_input( $key ) {
    return isset( $_GET[ $key ] ) && is_string( $_GET[ $key ] )
        ? sanitize_text_field( wp_unslash( $_GET[ $key ] ) ) : '';
}

function ewb_render_library() {
    $types = array( 'post' => 'Technical articles', 'ewb_field_story' => 'Field work', 'ewb_document' => 'Technical documents' );
    $search = substr( ewb_library_input( 'ewb_q' ), 0, 160 );
    $kind = ewb_library_input( 'ewb_kind' );
    $kind = isset( $types[ $kind ] ) ? $kind : '';
    $topic = absint( ewb_library_input( 'ewb_filter_topic' ) );
    $format = absint( ewb_library_input( 'ewb_filter_format' ) );
    $view = 'list' === ewb_library_input( 'ewb_view' ) ? 'list' : 'grid';
    $page = max( 1, min( 10000, absint( ewb_library_input( 'ewb_page' ) ) ) );
    $page_id = get_queried_object_id() ?: get_the_ID();
    $url = $page_id ? get_permalink( $page_id ) : home_url( '/' );
    // Do not carry arbitrary request variables or private document source data into links.
    $url = $url ?: home_url( '/' );
    $query_args = array(
        'post_type' => $kind ? array( $kind ) : array_keys( $types ),
        'post_status' => 'publish', 'has_password' => false,
        'ignore_sticky_posts' => true, 'posts_per_page' => 12,
        'paged' => $page, 'orderby' => array( 'date' => 'DESC', 'ID' => 'DESC' ),
        's' => $search,
    );
    // Two entries in tax_query are combined with AND.
    foreach ( array( 'ewb_topic' => $topic, 'ewb_format' => $format ) as $taxonomy => $term_id ) {
        if ( $term_id ) {
            $query_args['tax_query'][] = array( 'taxonomy' => $taxonomy, 'field' => 'term_id', 'terms' => array( $term_id ) );
        }
    }
    // A theme may leave out articles it already shows above the library.
    $query_args = apply_filters( 'ewb_library_query_args', $query_args );
    $items = new WP_Query( $query_args );
    $topics = get_terms( array( 'taxonomy' => 'ewb_topic', 'hide_empty' => true ) );
    $formats = get_terms( array( 'taxonomy' => 'ewb_format', 'hide_empty' => true ) );
    $params = array_filter( array( 'ewb_q' => $search, 'ewb_kind' => $kind, 'ewb_filter_topic' => $topic, 'ewb_filter_format' => $format, 'ewb_view' => $view ) );
    $base = add_query_arg( $params, $url );
    $id = wp_unique_id( 'ewb-library-' );
    ob_start();
    ?>
    <section class="ewb-library ewb-editorial" aria-labelledby="<?php echo esc_attr( $id ); ?>">
      <h2 id="<?php echo esc_attr( $id ); ?>">Browse the technical library</h2>
      <form method="get" action="<?php echo esc_url( $url ); ?>" class="ewb-library-filters">
        <?php if ( ! get_option( 'permalink_structure' ) && $page_id ) : ?>
          <input type="hidden" name="<?php echo 'page' === get_post_type( $page_id ) ? 'page_id' : 'p'; ?>" value="<?php echo esc_attr( $page_id ); ?>">
        <?php endif; ?>
        <label>Search<input type="search" name="ewb_q" value="<?php echo esc_attr( $search ); ?>" maxlength="160"></label>
        <button type="submit">Search</button>
        <details class="ewb-library-more"<?php echo ( $kind || $topic || $format || 'list' === $view ) ? ' open' : ''; ?>><summary>Filter by type, topic or format</summary><div>
        <label>Content type<select name="ewb_kind"><option value="">All content</option>
          <?php foreach ( $types as $key => $label ) : ?>
            <option value="<?php echo esc_attr( $key ); ?>" <?php selected( $kind, $key ); ?>><?php echo esc_html( $label ); ?></option>
          <?php endforeach; ?>
        </select></label>
        <label>Electrical topic<select name="ewb_filter_topic"><option value="0">All topics</option>
          <?php if ( ! is_wp_error( $topics ) ) : foreach ( $topics as $term ) : ?>
            <option value="<?php echo esc_attr( $term->term_id ); ?>" <?php selected( $topic, $term->term_id ); ?>><?php echo esc_html( $term->name ); ?></option>
          <?php endforeach; endif; ?>
        </select></label>
        <label>Article format<select name="ewb_filter_format"><option value="0">All formats</option>
          <?php if ( ! is_wp_error( $formats ) ) : foreach ( $formats as $term ) : ?>
            <option value="<?php echo esc_attr( $term->term_id ); ?>" <?php selected( $format, $term->term_id ); ?>><?php echo esc_html( $term->name ); ?></option>
          <?php endforeach; endif; ?>
        </select></label>
        <label>View<select name="ewb_view"><option value="grid" <?php selected( $view, 'grid' ); ?>>Grid</option><option value="list" <?php selected( $view, 'list' ); ?>>List</option></select></label>
        <button type="submit">Apply filters</button>
        </div></details>
        <a href="<?php echo esc_url( $url ); ?>">Clear filters</a>
      </form>
      <ul class="ewb-library-results ewb-library-<?php echo esc_attr( $view ); ?>">
      <?php $shown = 0; foreach ( $items->posts as $item ) :
          // Fail closed even if a third-party update has invalidated an already published source.
          if ( 'ewb_document' === $item->post_type && ! ewb_approved_preview( $item->ID ) ) {
              continue;
          }
          if ( ! isset( $types[ $item->post_type ] ) || 'publish' !== $item->post_status || $item->post_password ) {
              continue;
          }
          ++$shown;
          // Use the authored public excerpt only, never execute blocks, shortcodes or embeds.
          $excerpt = wp_trim_words( wp_strip_all_tags( strip_shortcodes( $item->post_excerpt ) ), 30 );
          ?>
          <li><article class="ewb-library-card">
            <?php $image = apply_filters( 'ewb_library_card_image', '', $item ); if ( $image ) : ?><div class="ewb-card-pic"><?php echo $image; ?></div><?php endif; ?>
            <span class="ewb-library-kind"><?php
              $labels = get_the_terms( $item, 'ewb_format' );
              echo esc_html( is_array( $labels ) && $labels ? $labels[0]->name : $types[ $item->post_type ] );
            ?></span>
            <h3><a href="<?php echo esc_url( get_permalink( $item ) ); ?>"><?php echo esc_html( get_the_title( $item ) ); ?></a></h3>
            <?php if ( $excerpt ) : ?><p><?php echo esc_html( $excerpt ); ?></p><?php endif; ?>
            <time datetime="<?php echo esc_attr( get_the_modified_date( DATE_W3C, $item ) ); ?>">Updated <?php echo esc_html( get_the_modified_date( '', $item ) ); ?></time>
          </article></li>
      <?php endforeach; ?>
      </ul>
      <?php if ( ! $shown ) : ?><p><?php echo ( $search || $kind || $topic || $format || $page > 1 ) ? 'No matching articles. Try fewer filters or another word.' : ( empty( $query_args['post__not_in'] ) ? 'The first articles are on their way. Please check back soon.' : 'More articles are on their way.' ); ?></p><?php endif; ?>
      <?php if ( $page > 1 || $page < $items->max_num_pages ) : ?>
        <nav class="ewb-library-pagination" aria-label="Library pages">
          <?php if ( $page > 1 ) : ?><a href="<?php echo esc_url( add_query_arg( 'ewb_page', $page - 1, $base ) ); ?>">Previous page</a><?php endif; ?>
          <?php if ( $page < $items->max_num_pages && $page < 10000 ) : ?><a href="<?php echo esc_url( add_query_arg( 'ewb_page', $page + 1, $base ) ); ?>">Next page</a><?php endif; ?>
        </nav>
      <?php endif; ?>
    </section>
    <?php
    return ob_get_clean();
}

add_action( 'init', function () {
    add_shortcode( 'ewb_library', 'ewb_render_library' );
} );
