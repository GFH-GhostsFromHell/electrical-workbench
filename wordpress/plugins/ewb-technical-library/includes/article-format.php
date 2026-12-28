<?php
/** Shared vocabulary: article formats and electrical topics. No code references are supplied here. */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function ewb_article_formats() {
    return array(
        'lab-report'            => 'Lab report',
        'calculation-explained' => 'Calculation explained',
        'worked-example'        => 'Worked example',
        'installation-method'   => 'Installation method',
        'workbench-tutorial'    => 'Workbench tutorial',
    );
}

function ewb_default_topics() {
    return array(
        'conductors-and-cables'    => 'Conductors and cables',
        'services-and-demand'      => 'Services and demand',
        'raceways-and-boxes'       => 'Raceways and boxes',
        'conduit-bending'          => 'Conduit bending',
        'circuit-protection'       => 'Circuit protection',
        'grounding-and-bonding'    => 'Grounding and bonding',
        'motors-and-control'       => 'Motors and control',
        'transformers'             => 'Transformers',
        'fire-alarm-and-life-safety' => 'Fire alarm and life safety',
        'power-quality'            => 'Power quality',
        'commissioning-and-testing' => 'Commissioning and testing',
    );
}

function ewb_register_article_format() {
    register_taxonomy( 'ewb_format', array( 'post' ), array(
        'labels' => array( 'name' => 'Article Formats', 'singular_name' => 'Article Format' ),
        'public' => true, 'hierarchical' => true, 'show_in_rest' => true, 'show_admin_column' => true,
        'rewrite' => array( 'slug' => 'article-format', 'with_front' => false ),
    ) );
}
add_action( 'init', 'ewb_register_article_format' );

/** Add missing terms only. Renamed or deleted terms are not touched after the first setup. */
function ewb_seed_terms() {
    $added = 0;
    foreach ( array( 'ewb_format' => ewb_article_formats(), 'ewb_topic' => ewb_default_topics() ) as $taxonomy => $terms ) {
        foreach ( $terms as $slug => $name ) {
            if ( ! term_exists( $slug, $taxonomy ) && ! is_wp_error( wp_insert_term( $name, $taxonomy, array( 'slug' => $slug ) ) ) ) {
                ++$added;
            }
        }
    }
    return $added;
}
