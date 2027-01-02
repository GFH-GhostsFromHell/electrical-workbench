<?php
/**
 * Import the text of one document the owner downloaded from Google Drive as .docx.
 * It always produces a draft. The file itself is read once and not kept.
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

const EWB_DOCX_MAX_BYTES = 10485760;
const EWB_DOCX_MAX_XML   = 20971520;

function ewb_docx_part( ZipArchive $zip, $name ) {
    $stat = $zip->statName( $name );
    if ( ! $stat || $stat['size'] > EWB_DOCX_MAX_XML ) {
        return null;
    }
    $xml = $zip->getFromName( $name, EWB_DOCX_MAX_XML );
    // Word and Google never write a DTD. Refuse one instead of parsing entities.
    if ( ! is_string( $xml ) || false !== stripos( $xml, '<!DOCTYPE' ) ) {
        return null;
    }
    $dom = new DOMDocument();
    return @$dom->loadXML( $xml, LIBXML_NONET ) ? $dom : null;
}

function ewb_docx_runs( DOMXPath $x, DOMNode $node ) {
    $html = '';
    foreach ( $x->query( './/w:r[not(ancestor::w:del)]', $node ) as $run ) {
        $text = '';
        foreach ( $x->query( './w:t|./w:tab|./w:br|./w:noBreakHyphen', $run ) as $piece ) {
            $text .= 't' === $piece->localName ? esc_html( $piece->textContent ) : ( 'br' === $piece->localName ? '<br>' : ( 'tab' === $piece->localName ? ' ' : '-' ) );
        }
        if ( '' === $text ) {
            continue;
        }
        $on = static function ( $tag ) use ( $x, $run ) {
            return $x->evaluate( "boolean(./w:rPr/w:{$tag}[not(@w:val) or not(@w:val='0' or @w:val='false' or @w:val='none')])", $run );
        };
        $align = $x->evaluate( 'string(./w:rPr/w:vertAlign/@w:val)', $run );
        if ( 'subscript' === $align ) { $text = "<sub>$text</sub>"; }
        if ( 'superscript' === $align ) { $text = "<sup>$text</sup>"; }
        if ( $on( 'i' ) ) { $text = "<em>$text</em>"; }
        if ( $on( 'b' ) ) { $text = "<strong>$text</strong>"; }
        $html .= $text;
    }
    return str_replace( array( '</strong><strong>', '</em><em>' ), '', $html );
}

/** @return array|WP_Error title, content (blocks), sha256, skipped image and equation counts */
function ewb_read_docx( $path ) {
    $bad = new WP_Error( 'ewb_docx_invalid', 'This is not a readable .docx file. In Google Docs choose File, Download, Microsoft Word.' );
    if ( ! class_exists( 'ZipArchive' ) || ! is_file( $path ) || filesize( $path ) > EWB_DOCX_MAX_BYTES ) {
        return $bad;
    }
    $zip = new ZipArchive();
    if ( true !== $zip->open( $path, ZipArchive::RDONLY ) ) {
        return $bad;
    }
    $dom = ewb_docx_part( $zip, 'word/document.xml' );
    $numbering = ewb_docx_part( $zip, 'word/numbering.xml' );
    $zip->close();
    if ( ! $dom ) {
        return $bad;
    }
    $ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    $x = new DOMXPath( $dom );
    $x->registerNamespace( 'w', $ns );
    $x->registerNamespace( 'm', 'http://schemas.openxmlformats.org/officeDocument/2006/math' );
    $ordered = array();
    if ( $numbering ) {
        $n = new DOMXPath( $numbering );
        $n->registerNamespace( 'w', $ns );
        foreach ( $n->query( '//w:num' ) as $num ) {
            $abstract = $n->evaluate( 'string(./w:abstractNumId/@w:val)', $num );
            if ( ctype_digit( $abstract ) ) {
                $format = $n->evaluate( "string(//w:abstractNum[@w:abstractNumId='$abstract']/w:lvl[@w:ilvl='0']/w:numFmt/@w:val)" );
                $ordered[ $num->getAttributeNS( $ns, 'numId' ) ] = '' !== $format && ! in_array( $format, array( 'bullet', 'none' ), true );
            }
        }
    }
    $title = '';
    $content = '';
    $list = array();
    $list_ordered = false;
    $list_id = null;
    $flush = static function () use ( &$list, &$list_ordered, &$content ) {
        if ( $list ) {
            $tag = $list_ordered ? 'ol' : 'ul';
            $content .= '<!-- wp:list' . ( $list_ordered ? ' {"ordered":true}' : '' ) . " --><$tag class=\"wp-block-list\">";
            foreach ( $list as $item ) {
                $content .= "<!-- wp:list-item --><li>$item</li><!-- /wp:list-item -->";
            }
            $content .= "</$tag><!-- /wp:list -->\n";
            $list = array();
        }
    };
    foreach ( $x->query( '/w:document/w:body/w:p|/w:document/w:body/w:tbl|/w:document/w:body/w:sdt/w:sdtContent/w:p' ) as $node ) {
        if ( 'tbl' === $node->localName ) {
            $flush();
            $rows = '';
            foreach ( $x->query( './w:tr', $node ) as $row ) {
                $rows .= '<tr>';
                foreach ( $x->query( './w:tc', $row ) as $cell ) {
                    $parts = array();
                    foreach ( $x->query( './w:p', $cell ) as $p ) {
                        $parts[] = ewb_docx_runs( $x, $p );
                    }
                    $rows .= '<td>' . implode( '<br>', array_filter( $parts, 'strlen' ) ) . '</td>';
                }
                $rows .= '</tr>';
            }
            if ( $rows ) {
                $content .= "<!-- wp:table --><figure class=\"wp-block-table\"><table><tbody>$rows</tbody></table></figure><!-- /wp:table -->\n";
            }
            continue;
        }
        $html = trim( ewb_docx_runs( $x, $node ) );
        if ( '' === $html ) {
            continue;
        }
        $style = strtolower( $x->evaluate( 'string(./w:pPr/w:pStyle/@w:val)', $node ) );
        $num = $x->evaluate( 'string(./w:pPr/w:numPr/w:numId/@w:val)', $node );
        if ( 'title' === $style && '' === $title ) {
            $title = wp_strip_all_tags( $html );
            continue;
        }
        if ( preg_match( '/^heading([1-6])$/', $style, $m ) ) {
            $flush();
            // The post title is the only level 1 heading on the page.
            $level = min( 6, max( 2, (int) $m[1] + ( '' === $title ? 0 : 1 ) ) );
            $content .= '<!-- wp:heading' . ( 2 === $level ? '' : ' {"level":' . $level . '}' ) . " --><h$level class=\"wp-block-heading\">" . wp_strip_all_tags( $html ) . "</h$level><!-- /wp:heading -->\n";
        } elseif ( ( '' !== $num && '0' !== $num ) || ( '' === $num && preg_match( '/^list(number|bullet)/', $style ) ) ) {
            // Word can number a paragraph through its style alone.
            $by_style = '' === $num;
            $num = $by_style ? preg_replace( '/[^a-z].*$/', '', $style ) : $num;
            if ( $list && $list_id !== $num ) {
                $flush();
            }
            $list_id = $num;
            $list_ordered = $by_style ? 'listnumber' === $num : ! empty( $ordered[ $num ] );
            $list[] = $html;
        } else {
            $flush();
            $content .= "<!-- wp:paragraph --><p>$html</p><!-- /wp:paragraph -->\n";
        }
    }
    $flush();
    if ( '' === trim( $content ) ) {
        return new WP_Error( 'ewb_docx_empty', 'No text was found in this document.' );
    }
    return array(
        'title' => $title, 'content' => wp_kses_post( $content ), 'sha256' => hash_file( 'sha256', $path ),
        'images' => $x->query( '//w:drawing|//w:pict' )->length, 'equations' => $x->query( '//m:oMath' )->length,
    );
}

/** Create a draft, or replace the text of an existing draft. Never writes to a published entry. */
function ewb_import_docx( $path, array $fields ) {
    if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_posts' ) ) {
        return new WP_Error( 'ewb_import_forbidden', 'An administrator must import documents.' );
    }
    if ( ! is_string( $fields['ewb_docx_nonce'] ?? null ) || ! wp_verify_nonce( $fields['ewb_docx_nonce'], 'ewb_import_docx' ) ) {
        return new WP_Error( 'ewb_import_nonce', 'The form expired. Reopen the import page and try again.' );
    }
    if ( '1' !== ( $fields['confirm_rights'] ?? null ) ) {
        return new WP_Error( 'ewb_import_rights', 'Confirm that you may use this document.' );
    }
    $doc = ewb_read_docx( $path );
    if ( is_wp_error( $doc ) ) {
        return $doc;
    }
    $label = is_string( $fields['revision'] ?? null ) ? substr( sanitize_text_field( $fields['revision'] ), 0, 80 ) : '';
    $target = absint( $fields['target'] ?? 0 );
    if ( $target ) {
        $post = get_post( $target );
        if ( ! $post || 'post' !== $post->post_type || ! current_user_can( 'edit_post', $target ) ) {
            return new WP_Error( 'ewb_import_target', 'Choose an existing article draft.' );
        }
        if ( ! in_array( $post->post_status, array( 'draft', 'pending', 'auto-draft' ), true ) ) {
            return new WP_Error( 'ewb_import_published', 'This article is published or scheduled. Return it to draft before importing a new revision.' );
        }
        $history = get_post_meta( $target, '_ewb_import_revision', false );
        $last = $history ? end( $history ) : null;
        if ( $last && $last['sha256'] === $doc['sha256'] ) {
            return new WP_Error( 'ewb_import_same', 'This file is identical to the last one imported. Nothing was changed.' );
        }
        $id = wp_update_post( wp_slash( array( 'ID' => $target, 'post_status' => 'draft', 'post_content' => $doc['content'] ) ), true );
    } else {
        $title = is_string( $fields['title'] ?? null ) ? sanitize_text_field( $fields['title'] ) : '';
        $id = wp_insert_post( wp_slash( array(
            'post_type' => 'post', 'post_status' => 'draft', 'post_author' => get_current_user_id(),
            'post_title' => $title ?: ( $doc['title'] ?: 'Imported document' ), 'post_content' => $doc['content'],
        ) ), true );
    }
    if ( is_wp_error( $id ) ) {
        return $id;
    }
    add_post_meta( $id, '_ewb_import_revision', wp_slash( array(
        'at' => gmdate( 'Y-m-d H:i' ), 'actor' => get_current_user_id(), 'sha256' => $doc['sha256'],
        'label' => $label, 'images' => $doc['images'], 'equations' => $doc['equations'],
    ) ) );
    return $id;
}

add_action( 'admin_menu', function () {
    add_submenu_page( 'edit.php', 'Import a document', 'Import a document', 'manage_options', 'ewb-import-docx', 'ewb_render_docx_import' );
} );

function ewb_render_docx_import() {
    if ( ! current_user_can( 'manage_options' ) ) {
        return;
    }
    $drafts = get_posts( array( 'post_type' => 'post', 'post_status' => array( 'draft', 'pending' ), 'numberposts' => 100, 'orderby' => 'modified' ) );
    ?>
    <div class="wrap">
        <h1>Import a document</h1>
        <p>In Google Docs choose File, Download, Microsoft Word (.docx). Then choose that file here. The text becomes a draft article. Pictures and equations are not imported.</p>
        <form method="post" enctype="multipart/form-data" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
            <input type="hidden" name="action" value="ewb_import_docx">
            <?php wp_nonce_field( 'ewb_import_docx', 'ewb_docx_nonce' ); ?>
            <p><label for="ewb-docx-file">Word file, up to 10 MB</label><br><input id="ewb-docx-file" type="file" name="docx" accept=".docx" required></p>
            <p><label for="ewb-docx-target">Import into</label><br><select id="ewb-docx-target" name="target"><option value="0">A new draft</option>
            <?php foreach ( $drafts as $draft ) : ?>
                <option value="<?php echo esc_attr( $draft->ID ); ?>"><?php echo esc_html( 'New revision of: ' . get_the_title( $draft ) ); ?></option>
            <?php endforeach; ?></select></p>
            <p><label for="ewb-docx-title">Title for a new draft (blank uses the document's title)</label><br><input id="ewb-docx-title" class="regular-text" name="title" maxlength="200"></p>
            <p><label for="ewb-docx-revision">Document revision, such as Rev B or a date</label><br><input id="ewb-docx-revision" class="regular-text" name="revision" maxlength="80"></p>
            <p><label><input type="checkbox" name="confirm_rights" value="1" required> I wrote this document or have permission to publish it.</label></p>
            <?php submit_button( 'Import as a draft' ); ?>
        </form>
    </div>
    <?php
}

add_action( 'admin_post_ewb_import_docx', function () {
    $file = $_FILES['docx'] ?? null;
    if ( 'POST' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) || ! is_array( $file ) || ! is_string( $file['tmp_name'] ?? null ) ||
        UPLOAD_ERR_OK !== ( $file['error'] ?? null ) || ! is_uploaded_file( $file['tmp_name'] ) ) {
        wp_die( 'The file did not upload. Choose a .docx file up to 10 MB.', '', array( 'response' => 400, 'back_link' => true ) );
    }
    $id = ewb_import_docx( $file['tmp_name'], wp_unslash( $_POST ) );
    if ( is_wp_error( $id ) ) {
        wp_die( esc_html( $id->get_error_message() ), '', array( 'response' => 400, 'back_link' => true ) );
    }
    wp_safe_redirect( admin_url( 'post.php?action=edit&post=' . (int) $id ), 303 );
    exit;
} );

add_action( 'add_meta_boxes_post', function ( $post ) {
    if ( current_user_can( 'manage_options' ) && get_post_meta( $post->ID, '_ewb_import_revision', false ) ) {
        add_meta_box( 'ewb_import_history', 'Imported document revisions', function ( $post ) {
            echo '<table class="widefat striped"><thead><tr><th>Imported (UTC)</th><th>Revision</th><th>File fingerprint</th><th>Left out</th></tr></thead><tbody>';
            foreach ( array_reverse( get_post_meta( $post->ID, '_ewb_import_revision', false ) ) as $r ) {
                echo '<tr><td>' . esc_html( $r['at'] ) . '</td><td>' . esc_html( $r['label'] ?: 'Not given' ) . '</td><td>' . esc_html( substr( $r['sha256'], 0, 12 ) ) .
                    '</td><td>' . esc_html( (int) $r['images'] . ' pictures, ' . (int) $r['equations'] . ' equations' ) . '</td></tr>';
            }
            echo '</tbody></table><p>Earlier text is kept in the WordPress revisions of this article.</p>';
        }, 'post', 'normal', 'default' );
    }
} );
