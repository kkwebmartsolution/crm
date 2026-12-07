<?php
// Optional direct Meta-compatible webhook. The WABA gateway must preserve this signature
// and payload, otherwise leave this integration disabled until a documented adapter exists.
require_once __DIR__.'/../includes/ReminderWebhook.php';
$secret=getenv('CRM_WABA_WEBHOOK_APP_SECRET') ?: '';
$verify=getenv('CRM_WABA_WEBHOOK_VERIFY_TOKEN') ?: '';
if (!$secret || !$verify) { http_response_code(503); exit; }
if ($_SERVER['REQUEST_METHOD']==='GET') {
    if (($_GET['hub_mode']??'')==='subscribe' && hash_equals($verify,(string)($_GET['hub_verify_token']??''))) {
        header('Content-Type: text/plain'); echo $_GET['hub_challenge']??''; exit;
    }
    http_response_code(403); exit;
}
if ($_SERVER['REQUEST_METHOD']!=='POST') { http_response_code(405); exit; }
$raw=file_get_contents('php://input',false,null,0,1048577);
if (strlen($raw)>1048576) { http_response_code(413); exit; }
if (!ReminderWebhook::verify($raw,$_SERVER['HTTP_X_HUB_SIGNATURE_256']??'',$secret)) { http_response_code(403); exit; }
try {
    $payload=json_decode($raw,true,512,JSON_THROW_ON_ERROR);
    require_once __DIR__.'/../config/db.php';
    require_once __DIR__.'/../includes/FollowupReminders.php';
    ReminderWebhook::apply(new FollowupReminders(Database::getConnection()),$payload);
    http_response_code(200); echo 'OK';
} catch (Throwable $e) { http_response_code(500); }
