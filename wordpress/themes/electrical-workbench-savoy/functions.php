<?php
/**
 * Electrical Workbench editorial presentation; Savoy continues to own layout and shop.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'wp_enqueue_scripts', function () {
    wp_enqueue_style( 'ewb-savoy-editorial', get_stylesheet_uri(), wp_style_is( 'nm-core', 'registered' ) ? array( 'nm-core' ) : array(), wp_get_theme()->get( 'Version' ) );
}, 1000 );

// Shows through any theme that supports the standard wp_body_open hook, including the parent.
add_action( 'wp_body_open', function () {
    $links = array( '/calculators.html' => 'Calculators', '/downloads.html' => 'Apps', '/support.html' => 'Support' );
    echo '<a class="ewb-skip" href="#ewb-content">Skip to content</a>';
    echo '<nav class="ewb-bar" aria-label="Electrical Workbench"><div class="ewb-bar-inner">';
    echo '<a class="ewb-bar-home" href="https://electricalworkbench.ca/"><svg viewBox="20 125 470 295" width="50" height="32" aria-hidden="true" focusable="false"><path fill="#fff" d="M110 143H261L235 192H151L139 219H212L188 265H117L105 296H178L159 343H33Z"/><path fill="#fa0" d="M322 143H369L378 246L427 143H477L397 343H344L329 247L292 343H230L275 246Z"/><path fill="#15cdeb" d="M275 139L208 263H256L185 404L286 246H275Z"/></svg><span>Electrical Workbench</span></a><span class="ewb-bar-links">';
    foreach ( $links as $path => $label ) {
        echo '<a href="' . esc_url( 'https://electricalworkbench.ca' . $path ) . '">' . esc_html( $label ) . '</a>';
    }
    echo '</span></div></nav><span id="ewb-content" tabindex="-1"></span>';
}, 5 );

add_action( 'wp_footer', function () {
    echo '<div class="ewb-foot"><p>Educational information. It does not replace the adopted electrical code, manufacturer instructions, engineering design or inspection. CSA Group did not produce or approve this site.</p><p>';
    foreach ( array( '/' => 'Open Electrical Workbench', '/privacy.html' => 'Privacy policy', '/terms.html' => 'Terms', '/support.html' => 'Report an error' ) as $path => $label ) {
        echo '<a href="' . esc_url( 'https://electricalworkbench.ca' . $path ) . '">' . esc_html( $label ) . '</a> ';
    }
    echo '</p></div>';
}, 5 );

add_action( 'after_setup_theme', function () {
    add_theme_support( 'editor-styles' );
    add_editor_style( 'style.css' );
} );

add_action( 'init', function () {
    register_block_pattern_category( 'ewb-editorial', array( 'label' => __( 'Electrical Workbench', 'ewb-savoy' ) ) );
    // Each article format has one fixed order of sections, so readers always find the same thing in the same place.
    $patterns = array(
        'calculation-explained' => array( 'Format: calculation explained', 'What this calculation answers', 'When it applies', 'Inputs and units', 'Method and formula', 'Worked numbers', 'Checks and limits', 'References', 'Revision notes' ),
        'worked-example' => array( 'Format: worked example', 'The problem', 'Given values', 'Assumptions', 'Solution, step by step', 'Result with units', 'Independent check', 'Limits of this example', 'References', 'Revision notes' ),
        'installation-method' => array( 'Format: installation method', 'What you are installing', 'Before you start: isolation, permits and PPE', 'Tools and materials', 'Steps', 'Installation photos', 'Tests and verification', 'Common mistakes', 'References and manufacturer instructions', 'Revision notes' ),
        'workbench-tutorial' => array( 'Format: Electrical Workbench tutorial', 'What you will do', 'Which app and version', 'Steps', 'Reading the result', 'What the tool does not check', 'Open the tool', 'Revision notes' ),
        'field-story' => array( 'Field installation story', 'Project overview', 'Installation photos', 'Equipment and materials', 'Installation method and challenges', 'Lessons learned and safety considerations' ),
        'document-notes' => array( 'Technical document notes', 'Educational context', 'Applicable code edition and limitations', 'Source and revision', 'Related field work and calculators' ),
    );
    $prompts = array(
        'References' => 'Give the document, edition and rule number for each reference you have checked. Describe the requirement in your own words. Do not paste code text or tables. Write "None" if there are none.',
        'References and manufacturer instructions' => 'Give the document, edition and rule number for each reference you have checked, and link to the manufacturer instructions. Do not paste code text or tables.',
        'Inputs and units' => 'List every input with its symbol and unit.',
        'Given values' => 'List every value with its unit and where it came from.',
        'Independent check' => 'Check the answer by a second method or with the Electrical Workbench tool, and say which.',
        'Revision notes' => 'Date and what changed.',
    );
    foreach ( $patterns as $slug => $sections ) {
        $title = array_shift( $sections );
        $content = '<!-- wp:group {"className":"ewb-editorial","layout":{"type":"constrained"}} --><div class="wp-block-group ewb-editorial">';
        foreach ( $sections as $heading ) {
            $content .= '<!-- wp:heading --><h2 class="wp-block-heading">' . esc_html( $heading ) . '</h2><!-- /wp:heading -->';
            $content .= '<!-- wp:paragraph ' . wp_json_encode( array( 'placeholder' => $prompts[ $heading ] ?? 'Write this section.' ) ) . ' --><p></p><!-- /wp:paragraph -->';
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
