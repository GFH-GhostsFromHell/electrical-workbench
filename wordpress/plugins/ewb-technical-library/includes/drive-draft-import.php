<?php
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

add_action( 'admin_menu', function () {
    add_submenu_page(
        'edit.php?post_type=ewb_document',
        'Import a Google document link',
        'Import a Google link',
        'manage_options',
        'ewb-import-document',
        'ewb_render_drive_draft_import'
    );
} );

function ewb_render_drive_draft_import() {
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_posts' ) ) {
        return;
    }
    ?>
    <div class="wrap">
        <h1>Import a Google document link</h1>
        <p>Choose one file in Google Drive and copy its link. WordPress creates an unpublished draft with the title and link you enter here.</p>
        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
            <input type="hidden" name="action" value="ewb_import_drive_draft">
            <?php wp_nonce_field( 'ewb_import_drive_draft', 'ewb_import_nonce' ); ?>
            <p><label for="ewb-import-title">Draft title</label><br>
            <input class="regular-text" id="ewb-import-title" name="title" type="text" required maxlength="200"></p>
            <p><label for="ewb-import-url">Google Drive, Docs, Sheets or Slides link</label><br>
            <input class="large-text" id="ewb-import-url" name="source" type="url" required maxlength="2048"></p>
            <p><label><input name="confirm_draft" type="checkbox" value="1" required>
                Save this link as a draft for private editorial review.</label></p>
            <?php submit_button( 'Create technical document draft' ); ?>
        </form>
    </div>
    <?php
}

/** Accept the unslashed POST fields. Never fetch the file or touch its sharing. */
function ewb_create_drive_draft( array $fields ) {
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_posts' ) ) {
        return new WP_Error( 'ewb_import_forbidden', 'An administrator must create this draft.', array( 'status' => 403 ) );
    }
    $nonce = $fields['ewb_import_nonce'] ?? null;
    if ( ! is_string( $nonce ) || ! wp_verify_nonce( $nonce, 'ewb_import_drive_draft' ) ) {
        return new WP_Error( 'ewb_import_nonce', 'The form expired. Reopen the import page and try again.', array( 'status' => 403 ) );
    }
    $raw_title = $fields['title'] ?? null;
    $title = is_string( $raw_title ) && strlen( $raw_title ) <= 800 ? sanitize_text_field( $raw_title ) : '';
    $source = ewb_drive_source( $fields['source'] ?? null );
    if ( '' === $title || ! $source || '1' !== ( $fields['confirm_draft'] ?? null ) ) {
        return new WP_Error(
            'ewb_import_invalid',
            'Enter a title, a supported single-file Google link, and confirm the draft.',
            array( 'status' => 400 )
        );
    }
    $id = wp_insert_post( wp_slash( array(
        'post_type'   => 'ewb_document',
        'post_status' => 'draft',
        'post_title'  => $title,
        'post_author' => get_current_user_id(),
        'meta_input'  => array(
            '_ewb_drive_preview' => $source,
            '_ewb_imported_at'   => gmdate( 'c' ),
            '_ewb_imported_by'   => get_current_user_id(),
        ),
    ) ), true );
    if ( ! is_wp_error( $id ) && $id ) {
        ewb_record_source_event( $id, 'imported', '', $source, false, false );
    }
    return $id;
}

add_action( 'admin_post_ewb_import_drive_draft', function () {
    if ( 'POST' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) {
        wp_die( 'Submit the import form to create a draft.', '', array( 'response' => 405 ) );
    }
    $id = ewb_create_drive_draft( wp_unslash( $_POST ) );
    if ( is_wp_error( $id ) ) {
        $status = $id->get_error_data()['status'] ?? 500;
        $message = 500 === $status ? 'WordPress could not create the draft.' : $id->get_error_message();
        wp_die( esc_html( $message ), '', array( 'response' => $status, 'back_link' => true ) );
    }
    wp_safe_redirect( admin_url( 'post.php?action=edit&post=' . (int) $id ), 303 );
    exit;
} );
