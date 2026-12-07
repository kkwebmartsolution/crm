<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$db->exec("UPDATE businesses SET finpay_api_key = '8d8fd1-efeaa9-928494-24a4fd-0c7dd1' WHERE id = 1");
echo "Restored key: " . $db->query("SELECT finpay_api_key FROM businesses WHERE id = 1")->fetchColumn() . "\n";
