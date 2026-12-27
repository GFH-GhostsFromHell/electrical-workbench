<?php
// Render health checks get only a readiness result. Omit details on failures.
header('Content-Type: text/plain; charset=utf-8');
mysqli_report(MYSQLI_REPORT_OFF);
try {
    $db = mysqli_init();
    if ($db && $db->options(MYSQLI_OPT_CONNECT_TIMEOUT, 2) &&
        @$db->real_connect(getenv('WORDPRESS_DB_HOST'), getenv('WORDPRESS_DB_USER'),
            getenv('WORDPRESS_DB_PASSWORD'), getenv('WORDPRESS_DB_NAME'), 3306)) {
        $db->close();
        echo "ok\n";
        return;
    }
} catch (Throwable $failure) {
    // Do not send connection errors or credentials to public callers.
}
http_response_code(503);
echo "unavailable\n";
