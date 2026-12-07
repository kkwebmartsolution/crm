<?php
require_once __DIR__ . '/../config/db.php';

try {
    $db = Database::getConnection();
    $db->exec('SET FOREIGN_KEY_CHECKS = 0');

    // Tables to preserve completely
    $preserveTables = [
        'businesses',
        'users',
        'business_users',
        'financial_years',
        'communication_templates',
        'income_categories',
        'expense_categories',
        'bank_accounts'
    ];

    $allTables = $db->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);

    echo "=== 1. TRUNCATING TRANSACTIONAL & ENTRY TABLES ===\n";
    foreach ($allTables as $table) {
        if (!in_array($table, $preserveTables)) {
            $db->exec("TRUNCATE TABLE `$table`");
            echo "  ✔ Cleared table: $table\n";
        }
    }

    echo "\n=== 2. RESETTING BANK ACCOUNTS OPENING BALANCES TO 0.00 ===\n";
    $db->exec("UPDATE `bank_accounts` SET `opening_balance` = 0.00");
    echo "  ✔ All bank accounts opening balances set to ₹ 0.00\n";

    echo "\n=== 3. RESETTING ACTIVE FINANCIAL YEAR TO CURRENT 2026-2027 ===\n";
    $curFyId = (int) $db->query("SELECT id FROM financial_years WHERE name = '2026-2027' LIMIT 1")->fetchColumn();
    if ($curFyId > 0) {
        $db->exec("UPDATE `businesses` SET `current_financial_year_id` = {$curFyId} WHERE id = 1");
        echo "  ✔ Active business financial year set to ID {$curFyId} (FY 2026-2027)\n";
    }

    $db->exec('SET FOREIGN_KEY_CHECKS = 1');

    echo "\n=== 4. POST-RESET ROW COUNTS VERIFICATION ===\n";
    foreach ($allTables as $t) {
        $cnt = $db->query("SELECT COUNT(*) FROM `$t`")->fetchColumn();
        echo sprintf("  %-25s : %d rows\n", $t, $cnt);
    }

    echo "\n=== 5. BANK ACCOUNTS VERIFICATION ===\n";
    $accs = $db->query("SELECT id, account_name, account_type, bank_name, opening_balance, is_default, account_category, partner_share_pct FROM bank_accounts")->fetchAll(PDO::FETCH_ASSOC);
    foreach ($accs as $a) {
        echo sprintf("  ID %d: %-32s | Type: %-5s | Bal: ₹ %0.2f | Default: %d | Category: %s\n", 
            $a['id'], $a['account_name'], $a['account_type'], $a['opening_balance'], $a['is_default'], $a['account_category']);
    }

    echo "\n>>> COMPLETE DATABASE RESET SUCCESSFUL: READY FOR FRESH DATA ENTRY! <<<\n";
} catch (Exception $e) {
    echo "FATAL ERROR during reset: " . $e->getMessage() . "\n";
}
