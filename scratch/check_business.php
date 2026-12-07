<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$cols = $db->query('SHOW COLUMNS FROM businesses')->fetchAll(PDO::FETCH_COLUMN);
print_r($cols);
