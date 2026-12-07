<?php
session_start();
$_SESSION['user_id'] = 1;
$_SESSION['business_id'] = 1;

$arg = $argv[1] ?? '{}';
$raw = file_exists($arg) ? file_get_contents($arg) : $arg;
$input = json_decode($raw, true);
if (isset($input['session'])) {
    foreach ($input['session'] as $k => $v) {
        $_SESSION[$k] = $v;
    }
}
$_GET = $input['get'] ?? [];
$_POST = $input['post'] ?? [];

include __DIR__ . '/../api/api.php';
