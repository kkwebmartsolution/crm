<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$stmt = $db->query("SELECT id, business_name, finpay_api_key FROM businesses");
print_r($stmt->fetchAll());
