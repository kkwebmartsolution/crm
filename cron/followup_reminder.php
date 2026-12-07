<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
date_default_timezone_set('UTC');
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../includes/FollowupReminders.php';
try {
    $service=new FollowupReminders(Database::getConnection());
    $result=$service->run();
    echo gmdate('c').' '.json_encode($result).PHP_EOL;
} catch (Throwable $e) {
    // Never log DB connection strings, gateway payloads or access tokens.
    fwrite(STDERR,gmdate('c')." Reminder worker failed; check migration, database and server configuration.\n");
    exit(1);
}
