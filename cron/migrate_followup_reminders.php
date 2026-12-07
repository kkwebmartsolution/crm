<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__.'/../config/db.php';
$db = Database::getConnection();
$db->exec(file_get_contents(__DIR__.'/../database/pipeline.sql'));
require_once __DIR__.'/../includes/FollowupReminders.php';
FollowupReminders::migrate($db);
echo "Follow-up reminder migration complete. Reminders default to disabled.\n";
