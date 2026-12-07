<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();

$count = $db->query("SELECT COUNT(*) FROM agreements")->fetchColumn();
echo "Total agreements count: $count\n";

$rows = $db->query("SELECT * FROM agreements ORDER BY id DESC");
print_r($rows->fetchAll(PDO::FETCH_ASSOC));
