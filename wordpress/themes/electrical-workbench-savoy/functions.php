<?php
/**
 * Electrical Workbench editorial presentation; Savoy continues to own layout and shop.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

require_once __DIR__ . '/inc/magazine.php';

add_action( 'wp_enqueue_scripts', function () {
    wp_enqueue_style( 'ewb-savoy-editorial', get_stylesheet_uri(), wp_style_is( 'nm-core', 'registered' ) ? array( 'nm-core' ) : array(), wp_get_theme()->get( 'Version' ) );
    if ( is_front_page() ) {
        wp_enqueue_script( 'ewb-magazine', get_theme_file_uri( 'magazine.js' ), array(), wp_get_theme()->get( 'Version' ), array( 'in_footer' => true, 'strategy' => 'defer' ) );
    }
}, 1000 );

// The parent turns off pinch zoom. Readers need it for tables and drawings.
add_filter( 'nm_head_meta_viewport', function ( $parts ) {
    return array_values( array_filter( (array) $parts, static function ( $part ) {
        return ! preg_match( '/^(maximum-scale|user-scalable)/', $part );
    } ) );
} );

// Use the Workbench logo until the owner picks one in the Customizer.
add_filter( 'nm_logo', function ( $logo ) {
    if ( empty( $logo['id'] ) ) {
        $logo = array( 'id' => '', 'url' => get_stylesheet_directory_uri() . '/logo-light.svg', 'width' => '1030', 'height' => '320' );
    }
    return $logo;
} );

/**
 * Apply the Workbench look through Savoy's own options, once, from the blog setup page.
 * Later changes in the Customizer are kept, because this never runs a second time.
 */
function ewb_apply_savoy_look() {
    $options = get_option( 'nm_theme_options' );
    if ( get_option( 'ewb_savoy_look' ) || ! is_array( $options ) ) {
        return;
    }
    $navy = '#132a3c';
    $text = '#14283e';
    $muted = '#4a5d70';
    $accent = '#145a7f';
    $look = array(
        'header_layout' => 'default', 'header_fixed' => 0, 'header_spacing_top' => 8, 'header_spacing_bottom' => 8,
        'logo_height' => 52, 'logo_height_tablet' => 48, 'logo_height_mobile' => 44, 'menu_login' => 0, 'menu_cart' => '0',
        'main_font_color' => $text, 'font_contrast_color' => $text, 'font_subtle_color' => $muted, 'highlight_color' => $accent,
        'heading_1_color' => $navy, 'heading_2_color' => $navy, 'heading_3_color' => $navy, 'heading_456_color' => $navy,
        'main_background_color' => '#f2f6fb', 'borders_color' => '#d0dbe5', 'dividers_color' => '#d0dbe5',
        'header_navigation_color' => $text, 'header_navigation_highlight_color' => $accent,
        'slide_menu_font_color' => $text, 'slide_menu_font_highlight_color' => $accent, 'slide_menu_border_color' => '#d0dbe5',
        'button_background_color' => $accent, 'footer_bar_background_color' => $navy, 'footer_bar_font_color' => '#ffffff',
        'footer_widgets_font_color' => $text, 'footer_widgets_title_font_color' => $navy, 'footer_widgets_highlight_font_color' => $accent,
        'blog_layout' => 'list', 'blog_categories' => '0', 'single_post_related' => 0,
    );
    $options = array_replace( $options, array_intersect_key( $look, $options ) );
    // Savoy 3.2.5 reads this colour but leaves it out of its own defaults, which logs a warning.
    $options += array( 'font_strong_color' => $navy );
    update_option( 'nm_theme_options', $options );
    update_option( 'ewb_savoy_look', 1 );
    $GLOBALS['nm_theme_options'] = $options;
    if ( function_exists( 'nm_custom_styles_generate' ) ) {
        nm_custom_styles_generate();
    }
}
add_action( 'ewb_blog_setup', 'ewb_apply_savoy_look' );

// Shows through any theme that supports the standard wp_body_open hook, including the parent.
add_action( 'wp_body_open', function () {
    $links = array( '/calculators.html' => 'Calculators', '/downloads.html' => 'Apps', '/support.html' => 'Support' );
    echo '<a class="ewb-skip" href="#ewb-content">Skip to content</a>';
    echo '<nav class="ewb-bar" aria-label="Electrical Workbench"><div class="ewb-bar-inner">';
    echo '<a class="ewb-bar-home" href="https://electricalworkbench.ca/"><span aria-hidden="true">&larr;</span><span>Electrical Workbench</span></a><span class="ewb-bar-links">';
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

// Savoy's editor script adds its own class to every heading and list. The editor then reports the
// article formats and imported documents as damaged. This theme styles lists itself instead.
add_action( 'enqueue_block_editor_assets', function () {
    wp_dequeue_script( 'nm-block-editor' );
}, 100 );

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
