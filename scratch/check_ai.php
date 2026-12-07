<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$stmt = $db->query("SELECT id, agreement_no, agreement_title, agreement_date, total_amount, status FROM agreements");
print_r($stmt->fetchAll(PDO::FETCH_ASSOC));
