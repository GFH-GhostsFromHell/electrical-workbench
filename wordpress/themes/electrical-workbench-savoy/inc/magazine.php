<?php
/**
 * Magazine layout: which scene belongs to which article, article cards and the moving power line.
 * The scenes are original drawings made by wordpress/tools/build_scenes.py and build_site_scenes.py. Articles also have their own
 * drawings in articles/, named after the article's address and made by wordpress/tools/build_article_pictures.py.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** Pick the drawing for a post from its topic, then its format, then its type. */
function ewb_scene_name( $post ) {
    $topics = array(
        'conductors-and-cables' => 'line', 'services-and-demand' => 'city', 'raceways-and-boxes' => 'construction',
        'conduit-bending' => 'highrise', 'circuit-protection' => 'storm', 'grounding-and-bonding' => 'storm',
        'motors-and-control' => 'factory', 'transformers' => 'switchyard', 'fire-alarm-and-life-safety' => 'hospital',
        'power-quality' => 'substation', 'commissioning-and-testing' => 'aurora',
    );
    foreach ( array( 'ewb_topic' => $topics, 'ewb_format' => ewb_format_scenes() ) as $taxonomy => $map ) {
        $terms = get_the_terms( $post, $taxonomy );
        foreach ( is_array( $terms ) ? $terms : array() as $term ) {
            if ( isset( $map[ $term->slug ] ) ) {
                return $map[ $term->slug ];
            }
        }
    }
    return 'ewb_field_story' === get_post_type( $post ) ? 'construction' : 'line';
}

function ewb_format_scenes() {
    return array( 'lab-report' => 'dam', 'calculation-explained' => 'city', 'worked-example' => 'substation', 'installation-method' => 'construction', 'workbench-tutorial' => 'aurora' );
}

/** The places the trade works, in the order the homepage shows them: name => title and what the picture shows. */
function ewb_work_scenes() {
    return array(
        'nuclear'    => array( 'Nuclear power', 'A generating station across the water.' ),
        'highrise'   => array( 'Highrise', 'Conduit rack and cable tray on an upper floor.' ),
        'hospital'   => array( 'Hospitals', 'Standby generator and the feeders beside it.' ),
        'school'     => array( 'Schools', 'Gym, classrooms and path lighting.' ),
        'care'       => array( 'Long term care', 'Service equipment, garden and entrance lighting.' ),
        'switchyard' => array( 'Substations', 'Transformer, bushings and steel behind the fence.' ),
        'mine'       => array( 'Mines', 'Cable racks and an enclosure underground.' ),
        'satellite'  => array( 'Satellite installations', 'Dishes and conduit at a northern site.' ),
        'winery'     => array( 'Wineries', 'Tanks, controls and patio lighting.' ),
        'solar'      => array( 'Solar and wind', 'String inverters along the near row.' ),
        'water'      => array( 'Water treatment', 'Pumps, valves and their control panels.' ),
        'factory'    => array( 'Industrial plants', 'Motor control centre, bus duct and robot cells.' ),
    );
}

/** The moving parts of a workplace picture: light in the conduit, beacons, turbines, exhaust, leaves. */
function ewb_work_motion( $name ) {
    static $parts = null;
    $parts = $parts ?? require __DIR__ . '/work-motion.php';
    return isset( $parts[ $name ] ) ? '<svg class="ewb-flow" viewBox="0 0 1920 1080" aria-hidden="true" focusable="false">' . $parts[ $name ] . '</svg>' : '';
}

function ewb_scene_img( $name, $sizes = '100vw', $eager = false ) {
    $base = get_stylesheet_directory_uri() . '/scenes/' . $name;
    $version = '?v=' . wp_get_theme()->get( 'Version' );
    return sprintf(
        '<img class="ewb-scene-img" src="%1$s" srcset="%1$s 960w, %2$s 1920w" sizes="%3$s" width="1920" height="1080" alt="" decoding="async" %4$s>',
        esc_url( $base . '-960.webp' . $version ), esc_url( $base . '.webp' . $version ), esc_attr( $sizes ), $eager ? 'fetchpriority="high"' : 'loading="lazy"'
    );
}

/** The drawing made for this article, or an empty string when there is none. */
function ewb_article_img( $post, $sizes = '100vw', $eager = false ) {
    $slug = get_post_field( 'post_name', $post );
    if ( ! is_string( $slug ) || ! preg_match( '/^[a-z0-9-]+$/D', $slug ) || ! is_file( get_stylesheet_directory() . "/articles/$slug.webp" ) ) {
        return '';
    }
    $base = get_stylesheet_directory_uri() . '/articles/' . $slug;
    $version = '?v=' . wp_get_theme()->get( 'Version' );
    return sprintf(
        '<img class="ewb-scene-img ewb-own-picture" src="%1$s" srcset="%1$s 800w, %2$s 1600w" sizes="%3$s" width="1600" height="900" alt="" decoding="async" %4$s>',
        esc_url( $base . '-800.webp' . $version ), esc_url( $base . '.webp' . $version ), esc_attr( $sizes ), $eager ? 'fetchpriority="high"' : 'loading="lazy"'
    );
}

/** The article's own featured image when it has one, then the drawing made for it, then the scene for its topic. */
function ewb_post_image( $post, $sizes = '100vw', $eager = false ) {
    if ( has_post_thumbnail( $post ) ) {
        return get_the_post_thumbnail( $post, 'full', array( 'class' => 'ewb-scene-img', 'alt' => '', 'sizes' => $sizes, 'loading' => $eager ? 'eager' : 'lazy' ) );
    }
    return ewb_article_img( $post, $sizes, $eager ) ?: ewb_scene_img( ewb_scene_name( $post ), $sizes, $eager );
}

function ewb_post_kind( $post ) {
    $terms = get_the_terms( $post, 'ewb_format' );
    if ( is_array( $terms ) && $terms ) {
        return $terms[0]->name;
    }
    $kinds = array( 'ewb_field_story' => 'Field work', 'ewb_document' => 'Technical document' );
    return $kinds[ get_post_type( $post ) ] ?? 'Technical article';
}

/** One article card. $style is 'lead' for the large one with its title on the picture. */
function ewb_card( $post, $style = '', $level = 3, $sizes = '(min-width: 1000px) 400px, 100vw' ) {
    $excerpt = post_password_required( $post ) ? '' : wp_trim_words( wp_strip_all_tags( strip_shortcodes( $post->post_excerpt ) ), 30 );
    printf(
        '<article class="ewb-card %1$s"><div class="ewb-card-pic">%2$s</div><div class="ewb-card-text"><span class="ewb-card-kind">%3$s</span><h%4$d><a href="%5$s">%6$s</a></h%4$d>%7$s<time datetime="%8$s">%9$s</time></div></article>',
        esc_attr( $style ? 'ewb-card-' . $style : '' ), ewb_post_image( $post, $sizes ), esc_html( ewb_post_kind( $post ) ), (int) $level,
        esc_url( get_permalink( $post ) ), esc_html( get_the_title( $post ) ), $excerpt ? '<p>' . esc_html( $excerpt ) . '</p>' : '',
        esc_attr( get_the_date( DATE_W3C, $post ) ), esc_html( get_the_date( '', $post ) )
    );
}

/** Newest public articles and field stories. Documents stay in the library, which checks their source approval. */
function ewb_recent( $count, $exclude = array() ) {
    return get_posts( array(
        'post_type' => array( 'post', 'ewb_field_story' ), 'post_status' => 'publish', 'has_password' => false,
        'posts_per_page' => $count, 'post__not_in' => $exclude, 'orderby' => array( 'date' => 'DESC', 'ID' => 'DESC' ),
    ) );
}

function ewb_home_filtered() {
    foreach ( array( 'ewb_q', 'ewb_kind', 'ewb_filter_topic', 'ewb_filter_format', 'ewb_view', 'ewb_page' ) as $key ) {
        if ( ! empty( $_GET[ $key ] ) ) {
            return true;
        }
    }
    return false;
}

/** Light moving along the conductors of the 'line' scene, plus its tower beacons. */
function ewb_power_flow() {
    $routes = array(
        'M2302.1 281.8L2207.1 373.5L2112.1 437.3L2017.1 480.4L1922.1 506.8L1827.1 517.9L1732.1 512.3L1637.1 486L1542.1 431.8L1494.3 485.3L1446.4 524.2L1398.6 552.4L1350.8 571.9L1303 583.4L1255.2 586.3L1207.3 578.4L1159.5 556L1133.9 579.5L1108.4 596.6L1082.8 609.1L1057.3 617.8L1031.7 623L1006.1 624.4L980.6 621.2L955 611.6L940.1 623.7L925.3 632.6L910.4 639.2L895.5 644L880.6 646.9L865.8 648L850.9 646.8L836 642.3L826.8 649L817.6 653.9L808.4 657.6L799.2 660.3L790 662.1L780.8 662.9L771.7 662.4L762.5 660.3L762.5 660.3',
        'M2497.9 281.8L2402.9 373.5L2307.9 437.3L2212.9 480.4L2117.9 506.8L2022.9 517.9L1927.9 512.3L1832.9 486L1737.9 431.8L1678.2 485.3L1618.6 524.2L1558.9 552.4L1499.2 571.9L1439.5 583.4L1379.8 586.3L1320.2 578.4L1260.5 556L1229.8 579.5L1199.1 596.6L1168.4 609.1L1137.7 617.8L1107.1 623L1076.4 624.4L1045.7 621.2L1015 611.6L997.4 623.7L979.7 632.6L962.1 639.2L944.5 644L926.9 646.9L909.2 648L891.6 646.8L874 642.3L863.2 649L852.4 653.9L841.6 657.6L830.8 660.3L820 662.1L809.2 662.9L798.3 662.4L787.5 660.3L787.5 660.3',
        'M2281.9 192.2L2186.9 283.9L2091.9 347.7L1996.9 390.8L1901.9 417.2L1806.9 428.3L1711.9 422.7L1616.9 396.4L1521.9 342.2L1475.3 401.1L1428.7 445.4L1382.1 479.1L1335.5 504L1288.9 520.9L1242.3 529.2L1195.7 526.8L1149.1 509.8L1124.1 535.6L1099 555.1L1074 569.9L1049 581L1023.9 588.5L998.9 592.3L973.9 591.4L948.8 584.1L934.2 597.5L919.7 607.7L905.1 615.6L890.5 621.6L875.9 625.8L861.3 628.1L846.7 628.1L832.1 625L823.1 632.3L814.1 638L805 642.5L796 645.9L787 648.4L777.9 649.9L768.9 650.2L759.9 648.8L759.9 648.8',
        'M2518.1 192.2L2423.1 283.9L2328.1 347.7L2233.1 390.8L2138.1 417.2L2043.1 428.3L1948.1 422.7L1853.1 396.4L1758.1 342.2L1697.2 401.1L1636.3 445.4L1575.4 479.1L1514.5 504L1453.6 520.9L1392.7 529.2L1331.8 526.8L1270.9 509.8L1239.7 535.6L1208.5 555.1L1177.2 569.9L1146 581L1114.8 588.5L1083.6 592.3L1052.4 591.4L1021.2 584.1L1003.3 597.5L985.3 607.7L967.4 615.6L949.5 621.6L931.6 625.8L913.7 628.1L895.8 628.1L877.9 625L866.9 632.3L855.9 638L845 642.5L834 645.9L823 648.4L812.1 649.9L801.1 650.2L790.1 648.8L790.1 648.8',
        'M2310.7 102.6L2215.7 194.3L2120.7 258.1L2025.7 301.2L1930.7 327.6L1835.7 338.7L1740.7 333.1L1645.7 306.8L1550.7 252.6L1502.4 316.9L1454 366.7L1405.7 405.7L1357.3 436.1L1309 458.5L1260.7 472.2L1212.3 475.1L1164 463.6L1138.2 491.7L1112.4 513.6L1086.6 530.8L1060.8 544.1L1035 554L1009.2 560.1L983.4 561.6L957.7 556.7L942.7 571.3L927.7 582.8L912.7 591.9L897.7 599.2L882.7 604.7L867.7 608.3L852.7 609.5L837.7 607.6L828.4 615.7L819.2 622.1L809.9 627.3L800.6 631.5L791.4 634.7L782.1 637L772.8 638L763.6 637.3L763.6 637.3',
        'M2489.3 102.6L2394.3 194.3L2299.3 258.1L2204.3 301.2L2109.3 327.6L2014.3 338.7L1919.3 333.1L1824.3 306.8L1729.3 252.6L1670.1 316.9L1611 366.7L1551.8 405.7L1492.7 436.1L1433.5 458.5L1374.3 472.2L1315.2 475.1L1256 463.6L1225.6 491.7L1195.1 513.6L1164.7 530.8L1134.2 544.1L1103.7 554L1073.3 560.1L1042.8 561.6L1012.3 556.7L994.8 571.3L977.3 582.8L959.8 591.9L942.3 599.2L924.8 604.7L907.3 608.3L889.8 609.5L872.3 607.6L861.6 615.7L850.8 622.1L840.1 627.3L829.4 631.5L818.6 634.7L807.9 637L797.2 638L786.4 637.3L786.4 637.3',
    );
    $out = '<svg class="ewb-flow" viewBox="0 0 1920 1080" aria-hidden="true" focusable="false"><defs><linearGradient id="ewb-far" gradientUnits="userSpaceOnUse" x1="780" x2="1500" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="ewb-depth" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080"><rect width="1920" height="1080" fill="url(#ewb-far)"/></mask></defs><g mask="url(#ewb-depth)" fill="none" stroke-linecap="round">';
    foreach ( $routes as $i => $route ) {
        $out .= sprintf( '<g style="--n:%d"><path class="ewb-halo" pathLength="1000" d="%s"/><path class="ewb-pulse" pathLength="1000" d="%2$s"/></g>', $i, esc_attr( $route ) );
    }
    $out .= '</g>';
    foreach ( array( array( 1640, 170, 6 ), array( 1210, 420, 3.6 ), array( 985, 531, 2.4 ) ) as $i => $lamp ) {
        $out .= vsprintf( '<circle class="ewb-beacon" cx="%d" cy="%d" r="%s"/>', $lamp );
    }
    return $out . '</svg>';
}

// Pages that open with a picture let the site header sit on top of it.
add_filter( 'body_class', function ( $classes ) {
    if ( is_front_page() || is_singular( array( 'post', 'ewb_field_story', 'ewb_document' ) ) || is_404() || ewb_is_listing() ) {
        $classes[] = 'ewb-scenic';
    }
    return $classes;
} );

function ewb_is_listing() {
    return ! ( function_exists( 'is_woocommerce' ) && is_woocommerce() ) && ( is_home() || is_archive() || is_search() );
}

// The parent has separate files for author, category, tag and search pages. Use one listing for all of them.
add_filter( 'template_include', function ( $template ) {
    return ewb_is_listing() && ! is_front_page() ? get_theme_file_path( 'archive.php' ) : $template;
}, 20 );

// Pictures for the library plugin's cards.
add_filter( 'ewb_library_card_image', function ( $html, $post ) {
    return ewb_post_image( $post, '(min-width: 700px) 400px, 100vw' );
}, 10, 2 );

// Mark the menu entry whose format is being shown. WordPress ignores the query part of a link.
add_filter( 'nav_menu_link_attributes', function ( $atts ) {
    parse_str( (string) wp_parse_url( $atts['href'] ?? '', PHP_URL_QUERY ), $query );
    $format = absint( $query['ewb_filter_format'] ?? 0 );
    $current = isset( $_GET['ewb_filter_format'] ) && is_scalar( $_GET['ewb_filter_format'] ) ? absint( $_GET['ewb_filter_format'] ) : 0;
    if ( is_front_page() ) {
        unset( $atts['aria-current'] );
        $home = untrailingslashit( home_url() ) === untrailingslashit( strtok( (string) ( $atts['href'] ?? '' ), '?' ) );
        if ( $home && $format === $current ) {
            $atts['aria-current'] = 'page';
        }
    }
    return $atts;
}, 20 );

/** Give each main heading an address and return the list for the contents column. */
function ewb_with_contents( $html ) {
    $items = array();
    $html = preg_replace_callback( '#<h2\b([^>]*)>(.*?)</h2>#is', static function ( $m ) use ( &$items ) {
        $label = trim( html_entity_decode( wp_strip_all_tags( $m[2] ), ENT_QUOTES, 'UTF-8' ) );
        if ( '' === $label ) {
            return $m[0];
        }
        if ( preg_match( '/\sid=(["\'])(.+?)\1/', $m[1], $id ) ) {
            $items[ $id[2] ] = $label;
            return $m[0];
        }
        $slug = $base = 'section-' . ( sanitize_title( $label ) ?: 'part' );
        for ( $n = 2; isset( $items[ $slug ] ); $n++ ) {
            $slug = $base . '-' . $n;
        }
        $items[ $slug ] = $label;
        return '<h2 id="' . esc_attr( $slug ) . '"' . $m[1] . '>' . $m[2] . '</h2>';
    }, $html );
    return array( $html, $items );
}

/** Courses are the post categories that have published work. */
function ewb_courses() {
    $terms = get_terms( array( 'taxonomy' => 'category', 'hide_empty' => true, 'orderby' => 'name', 'exclude' => array( (int) get_option( 'default_category' ) ) ) );
    return is_array( $terms ) ? $terms : array();
}

// A course page lists its work by name, on one page where possible.
add_action( 'pre_get_posts', function ( $query ) {
    if ( ! is_admin() && $query->is_main_query() && $query->is_category() ) {
        $query->set( 'posts_per_page', 48 );
        $query->set( 'orderby', 'title' );
        $query->set( 'order', 'ASC' );
    }
} );

// The Courses menu item always lists the courses that have published work.
add_filter( 'wp_nav_menu_objects', function ( $items ) {
    foreach ( $items as $item ) {
        if ( ! in_array( 'ewb-course-menu', (array) $item->classes, true ) ) {
            continue;
        }
        $item->classes[] = 'menu-item-has-children';
        $order = count( $items );
        foreach ( ewb_courses() as $course ) {
            $id = 1000000000 + $course->term_id;
            $child = (object) array(
                'ID' => $id, 'db_id' => $id, 'menu_item_parent' => (string) $item->ID, 'object_id' => (string) $course->term_id, 'object' => 'category',
                'type' => 'taxonomy', 'type_label' => 'Course', 'title' => $course->name, 'url' => get_term_link( $course ), 'target' => '', 'attr_title' => '',
                'description' => '', 'classes' => array( 'menu-item' ), 'xfn' => '', 'current' => is_category( $course->term_id ), 'current_item_ancestor' => false,
                'current_item_parent' => false, 'menu_order' => ++$order, 'post_parent' => 0, 'post_title' => $course->name, 'post_type' => 'nav_menu_item', 'post_status' => 'publish',
            );
            $items[] = $child;
        }
        break;
    }
    return $items;
} );
