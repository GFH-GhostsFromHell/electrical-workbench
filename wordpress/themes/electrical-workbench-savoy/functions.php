<?php
/**
 * Electrical Workbench editorial presentation; Savoy continues to own layout and shop.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'wp_enqueue_scripts', function () {
    wp_enqueue_style( 'ewb-savoy-editorial', get_stylesheet_uri(), array( 'nm-core' ), wp_get_theme()->get( 'Version' ) );
}, 1000 );

add_action( 'after_setup_theme', function () {
    add_theme_support( 'editor-styles' );
    add_editor_style( 'style.css' );
} );

add_action( 'init', function () {
    register_block_pattern_category( 'ewb-editorial', array( 'label' => __( 'Electrical Workbench', 'ewb-savoy' ) ) );
    $patterns = array(
        'technical-article' => array( 'Technical article', 'Technical overview', 'Assumptions and applicable standards', 'Worked example', 'Results and limitations', 'References and revisions' ),
        'field-story' => array( 'Field installation story', 'Project overview', 'Installation photos', 'Equipment and materials', 'Installation method and challenges', 'Lessons learned and safety considerations' ),
        'document-notes' => array( 'Technical document notes', 'Educational context', 'Applicable code edition and limitations', 'Source and revision', 'Related field work and calculators' ),
    );
    foreach ( $patterns as $slug => $sections ) {
        $title = array_shift( $sections );
        $content = '<!-- wp:group {"className":"ewb-editorial","layout":{"type":"constrained"}} --><div class="wp-block-group ewb-editorial">';
        foreach ( $sections as $heading ) {
            $content .= '<!-- wp:heading --><h2 class="wp-block-heading">' . esc_html( $heading ) . '</h2><!-- /wp:heading -->';
            $content .= '<!-- wp:paragraph --><p></p><!-- /wp:paragraph -->';
            if ( 'Installation photos' === $heading ) {
                $content .= '<!-- wp:gallery {"linkTo":"none"} --><figure class="wp-block-gallery has-nested-images columns-default is-cropped"></figure><!-- /wp:gallery -->';
            }
        }
        $content .= '</div><!-- /wp:group -->';
        register_block_pattern( 'ewb/' . $slug, array(
            'title' => $title, 'categories' => array( 'ewb-editorial' ), 'content' => $content,
        ) );
    }
    register_block_pattern( 'ewb/editorial-home', array(
        'title' => __( 'Technical blog homepage', 'ewb-savoy' ),
        'categories' => array( 'ewb-editorial' ),
        'content' => '<!-- wp:group {"className":"ewb-editorial","layout":{"type":"constrained"}} --><div class="wp-block-group ewb-editorial"><!-- wp:heading {"level":2} --><h2 class="wp-block-heading">Electrical knowledge in practice</h2><!-- /wp:heading --><!-- wp:paragraph --><p>Technical articles, electrical installation field stories and permission-reviewed technical documents.</p><!-- /wp:paragraph --><!-- wp:buttons --><div class="wp-block-buttons"><!-- wp:button --><div class="wp-block-button"><a class="wp-block-button__link wp-element-button" href="https://electricalworkbench.ca/">Open the calculator workbench</a></div><!-- /wp:button --></div><!-- /wp:buttons --><!-- wp:shortcode -->[ewb_library]<!-- /wp:shortcode --></div><!-- /wp:group -->',
    ) );
    // Existing portal calculator sections, not a second calculator implementation.
    // A route may require a Workbench sign-in and entitlement.
    $calculator_sections = array(
        's4' => 'Conductors and busbars',
        's8' => 'Service and demand calculations',
        's12' => 'Wiring methods',
        's14' => 'Circuit protection and tap conductors',
        's26' => 'Transformers and capacitors',
        's28' => 'Motors and refrigeration',
        's32' => 'Fire alarm and fire pumps',
        's42' => 'Welders',
    );
    $links = '<!-- wp:group {"className":"ewb-editorial ewb-note"} --><div class="wp-block-group ewb-editorial ewb-note"><!-- wp:heading {"level":3} --><h3 class="wp-block-heading">Related Workbench calculators</h3><!-- /wp:heading --><!-- wp:paragraph --><p>Sign in to Electrical Workbench to use the relevant calculator. Access to some tools depends on your account.</p><!-- /wp:paragraph --><!-- wp:list --><ul class="wp-block-list">';
    foreach ( $calculator_sections as $section => $label ) {
        $url = 'https://electricalworkbench.ca/calculators.html?section=' . rawurlencode( $section );
        $links .= '<!-- wp:list-item --><li><a href="' . esc_url( $url ) . '">' . esc_html( $label ) . '</a></li><!-- /wp:list-item -->';
    }
    $links .= '</ul><!-- /wp:list --></div><!-- /wp:group -->';
    register_block_pattern( 'ewb/related-calculators', array(
        'title' => __( 'Related CEC calculator links', 'ewb-savoy' ),
        'categories' => array( 'ewb-editorial' ),
        'content' => $links,
    ) );
    register_block_pattern( 'ewb/calculator-link', array(
        'title' => __( 'Electrical Workbench calculator link', 'ewb-savoy' ),
        'categories' => array( 'ewb-editorial' ),
        'content' => '<!-- wp:group {"className":"ewb-editorial ewb-note"} --><div class="wp-block-group ewb-editorial ewb-note"><!-- wp:paragraph --><p>Use the Electrical Workbench application to check your calculations and assumptions.</p><!-- /wp:paragraph --><!-- wp:buttons --><div class="wp-block-buttons"><!-- wp:button --><div class="wp-block-button"><a class="wp-block-button__link wp-element-button" href="https://electricalworkbench.ca/">Open Electrical Workbench</a></div><!-- /wp:button --></div><!-- /wp:buttons --></div><!-- /wp:group -->',
    ) );
} );
