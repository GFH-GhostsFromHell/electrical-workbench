<?php
/** One repeatable setup action for a new blog: vocabulary, homepage, menu and safe defaults. */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

function ewb_workbench_url( $path = '/' ) {
    return 'https://electricalworkbench.ca' . $path;
}

function ewb_run_blog_setup() {
    if ( ! current_user_can( 'manage_options' ) ) {
        return new WP_Error( 'ewb_setup_forbidden', 'An administrator must run the setup.' );
    }
    $done = array( ewb_seed_terms() . ' topics and formats added' );
    $home = (int) get_option( 'ewb_home_page' );
    if ( ! $home || 'page' !== get_post_type( $home ) || 'trash' === get_post_status( $home ) ) {
        $home = wp_insert_post( array(
            'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Electrical knowledge in practice', 'post_name' => 'library',
            'post_content' => '<!-- wp:heading {"level":1} --><h1 class="wp-block-heading">Electrical knowledge in practice</h1><!-- /wp:heading --><!-- wp:paragraph --><p>Calculations explained, worked examples, installation methods and Electrical Workbench tutorials.</p><!-- /wp:paragraph --><!-- wp:shortcode -->[ewb_library]<!-- /wp:shortcode -->',
        ), true );
        if ( is_wp_error( $home ) ) {
            return $home;
        }
        update_option( 'ewb_home_page', $home );
        update_option( 'show_on_front', 'page' );
        update_option( 'page_on_front', $home );
        $done[] = 'homepage created';
    }
    // Put WordPress's own sample entries in the trash, only on the first run.
    if ( ! get_option( 'ewb_samples_checked' ) ) {
        foreach ( array( 'hello-world' => 'post', 'sample-page' => 'page' ) as $slug => $type ) {
            $sample = get_page_by_path( $slug, OBJECT, $type );
            if ( $sample && $sample->post_date === $sample->post_modified ) {
                wp_trash_post( $sample->ID );
            }
        }
        update_option( 'ewb_samples_checked', 1 );
    }
    if ( ! wp_get_nav_menu_object( 'Electrical Workbench' ) ) {
        $menu = wp_create_nav_menu( 'Electrical Workbench' );
        if ( is_wp_error( $menu ) ) {
            return $menu;
        }
        $links = array( 'All articles' => home_url( '/' ) );
        $plurals = array(
            'lab-report' => 'Lab reports',
            'calculation-explained' => 'Calculations explained', 'worked-example' => 'Worked examples',
            'installation-method' => 'Installation methods', 'workbench-tutorial' => 'Workbench tutorials',
        );
        foreach ( $plurals as $slug => $label ) {
            $term = get_term_by( 'slug', $slug, 'ewb_format' );
            if ( $term ) {
                $links[ $label ] = add_query_arg( 'ewb_filter_format', $term->term_id, home_url( '/' ) );
            }
        }
        foreach ( $links as $label => $url ) {
            wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => $label, 'menu-item-url' => $url, 'menu-item-status' => 'publish' ) );
        }
        // Fill only empty header locations, so a menu the owner chose is never replaced.
        $locations = get_theme_mod( 'nav_menu_locations', array() );
        foreach ( array_keys( get_registered_nav_menus() ) as $slot ) {
            if ( empty( $locations[ $slot ] ) && in_array( $slot, array( 'main-menu', 'mobile-menu', 'primary' ), true ) ) {
                $locations[ $slot ] = $menu;
            }
        }
        set_theme_mod( 'nav_menu_locations', $locations );
        $done[] = 'menu created';
    }
    if ( '/%postname%/' !== get_option( 'permalink_structure' ) ) {
        $GLOBALS['wp_rewrite']->set_permalink_structure( '/%postname%/' );
        $done[] = 'readable addresses turned on';
    }
    update_option( 'default_comment_status', 'closed' );
    update_option( 'default_ping_status', 'closed' );
    update_option( 'users_can_register', 0 );
    // The active theme can add its own first-time settings here.
    do_action( 'ewb_blog_setup' );
    flush_rewrite_rules();
    return $done;
}

add_action( 'admin_menu', function () {
    add_management_page( 'Workbench blog setup', 'Workbench blog setup', 'manage_options', 'ewb-setup', function () {
        echo '<div class="wrap"><h1>Workbench blog setup</h1>';
        if ( isset( $_GET['ewb_done'] ) ) {
            echo '<div class="notice notice-success"><p>Setup is complete.</p></div>';
        }
        echo '<p>Adds the electrical topics, article formats, homepage and menu. It also closes comments and public registration. Running it again adds only what is missing.</p>';
        echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="ewb_setup">';
        wp_nonce_field( 'ewb_setup' );
        submit_button( 'Set up the blog' );
        echo '</form></div>';
    } );
} );

add_action( 'admin_post_ewb_setup', function () {
    check_admin_referer( 'ewb_setup' );
    $result = ewb_run_blog_setup();
    if ( is_wp_error( $result ) ) {
        wp_die( esc_html( $result->get_error_message() ), '', array( 'response' => 403, 'back_link' => true ) );
    }
    wp_safe_redirect( admin_url( 'tools.php?page=ewb-setup&ewb_done=1' ), 303 );
    exit;
} );

/**
 * WordPress stores full addresses in menu links. When the blog moves from its private Render
 * address to its own, point those links at the new one. Other links are left alone.
 */
function ewb_follow_address_change() {
    $home = home_url();
    $was = (string) get_option( 'ewb_menu_origin', '' );
    if ( $was === $home ) {
        return;
    }
    $menu = wp_get_nav_menu_object( 'Electrical Workbench' );
    foreach ( $menu ? (array) wp_get_nav_menu_items( $menu->term_id, array( 'post_status' => 'any' ) ) : array() as $item ) {
        $url = (string) get_post_meta( $item->ID, '_menu_item_url', true );
        $old = $was && preg_match( '~^' . preg_quote( $was, '~' ) . '(?=[/?#]|$)~', $url ) ? $was
            : ( preg_match( '~^https://ewb-editorial-[a-z0-9]+[.]onrender[.]com(?=[/?#]|$)~', $url, $m ) ? $m[0] : '' );
        if ( $old ) {
            update_post_meta( $item->ID, '_menu_item_url', wp_slash( $home . substr( $url, strlen( $old ) ) ) );
        }
    }
    update_option( 'ewb_menu_origin', $home );
}
add_action( 'init', 'ewb_follow_address_change', 99 );
