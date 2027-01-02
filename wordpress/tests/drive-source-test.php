<?php
require __DIR__ . '/../plugins/ewb-technical-library/includes/drive-source.php';
$id = 'testFile_123456789';
$cases = array(
    "https://drive.google.com/file/d/$id/view?usp=sharing" => "https://drive.google.com/file/d/$id/preview",
    "https://docs.google.com/document/d/$id/edit" => "https://docs.google.com/document/d/$id/preview",
    "https://docs.google.com/spreadsheets/d/$id/edit?usp=drive_link" => "https://docs.google.com/spreadsheets/d/$id/preview",
    "https://docs.google.com/presentation/d/$id/edit" => "https://docs.google.com/presentation/d/$id/preview",
    "https://drive.google.com/file/d/$id/preview" => "https://drive.google.com/file/d/$id/preview",
    "https://drive.google.com.evil.test/file/d/$id/view" => null,
    "https://evil.test/file/d/$id/view" => null,
    "http://drive.google.com/file/d/$id/view" => null,
    "//drive.google.com/file/d/$id/view" => null,
    "https://google.example@drive.google.com/file/d/$id/view" => null,
    "https://drive.google.com:443/file/d/$id/view" => null,
    "https://drive.google.com/file/d/$id/view?resourcekey=private" => null,
    "https://drive.google.com/file/d/$id/view#private" => null,
    "https://drive.google.com/drive/folders/$id" => null,
    "https://docs.google.com/document/d/e/$id/pub" => null,
    "https://drive.google.com/file/d/123/view" => null,
    "https://drive.google.com/file/d/$id/view/extra" => null,
    "https://drive.google.com/file/d/%22$id/view" => null,
    "https://drive.google.com/file/d/$id/view\nanything" => null,
    "javascript:alert(1)" => null,
    "" => null,
);
foreach ( $cases as $input => $expected ) {
    if ( ewb_drive_source( $input ) !== $expected ) {
        throw new RuntimeException( 'URL policy mismatch: ' . $input );
    }
}
if ( ewb_drive_source( array() ) !== null ) {
    throw new RuntimeException( 'Non-string input accepted' );
}
echo count( $cases ) + 1 . " URL policy cases passed.\n";
