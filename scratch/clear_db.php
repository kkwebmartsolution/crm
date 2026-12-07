<?php
require_once __DIR__ . '/../config/db.php';

try {
    $db = Database::getConnection();
    $db->exec('SET FOREIGN_KEY_CHECKS = 0');

    $stmt = $db->query("SHOW TABLES");
    $tables = $stmt->fetchAll(PDO::FETCH_COLUMN);

    $keepTables = ['financial_years', 'users', 'businesses', 'business_users'];

    foreach ($tables as $table) {
        if (!in_array($table, $keepTables)) {
            $db->exec("TRUNCATE TABLE `$table`");
            echo "Truncated $table\n";
        }
    }

    $db->exec('SET FOREIGN_KEY_CHECKS = 1');
    echo "SUCCESS: Database reset completed!\n";
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
