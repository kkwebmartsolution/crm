<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$stmt = $db->query('SHOW COLUMNS FROM agreements');
$cols = $stmt->fetchAll(PDO::FETCH_COLUMN);
$aadhaarCols = array_intersect(['aadhaar_number', 'aadhaar_ref_id', 'aadhaar_status', 'aadhaar_verified_at', 'aadhaar_data'], $cols);
echo "Aadhaar columns present:\n";
print_r($aadhaarCols);
