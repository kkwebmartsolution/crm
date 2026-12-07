<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$db->exec("DELETE FROM agreements");
echo "Current agreements count: " . $db->query("SELECT COUNT(*) FROM agreements")->fetchColumn() . "\n";
