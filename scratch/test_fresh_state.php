<?php
require_once __DIR__ . '/../config/db.php';

function testApi($action, $params = []) {
    $payload = json_encode(['get' => array_merge(['action' => $action], $params)]);
    $tmpFile = __DIR__ . '/_tmp_req.json';
    file_put_contents($tmpFile, $payload);
    $cmd = 'php ' . escapeshellarg(__DIR__ . '/run_api.php') . ' ' . escapeshellarg($tmpFile);
    $raw = shell_exec($cmd);
    @unlink($tmpFile);
    $start = strpos($raw, '{"success"');
    if ($start !== false) $raw = substr($raw, $start);
    return json_decode($raw, true);
}

echo "=== Testing Fresh get_bank_accounts ===\n";
$b = testApi('get_bank_accounts');
echo "Success: " . ($b['success'] ? 'true' : 'false') . "\n";
echo "Total Liquidity: " . $b['data']['stats']['total_liquidity'] . "\n";
echo "Total Accounts: " . count($b['data']['accounts']) . "\n";
echo "Total Partner Accounts: " . count($b['data']['partner_accounts']) . "\n";

echo "\n=== Testing Fresh get_partner_split_preview ===\n";
$p = testApi('get_partner_split_preview');
echo "Success: " . ($p['success'] ? 'true' : 'false') . "\n";
echo "Current Balance: " . $p['data']['current_balance'] . "\n";
echo "Net Income Base: " . $p['data']['net_income_base'] . "\n";
echo "Has Last Income: " . ($p['data']['last_income_info'] ? 'yes' : 'no (fresh state)') . "\n";

echo "\n=== Testing Fresh get_incomes ===\n";
$inc = testApi('get_incomes');
echo "Success: " . ($inc['success'] ? 'true' : 'false') . " (count: " . count($inc['data']['incomes']) . ")\n";

echo "\n=== Testing Fresh get_expenses ===\n";
$exp = testApi('get_expenses');
echo "Success: " . ($exp['success'] ? 'true' : 'false') . " (count: " . count($exp['data']['expenses']) . ")\n";

echo "\n=== Testing Fresh get_sales_invoices ===\n";
$inv = testApi('get_sales_invoices');
echo "Success: " . ($inv['success'] ? 'true' : 'false') . " (count: " . count($inv['data']) . ")\n";
