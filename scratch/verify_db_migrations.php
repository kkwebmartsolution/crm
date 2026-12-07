<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();

echo "=== AGREEMENTS COLUMNS ===\n";
$stmt = $db->query("DESCRIBE agreements");
print_r($stmt->fetchAll(PDO::FETCH_COLUMN));

echo "\n=== BUSINESSES COLUMNS ===\n";
$stmt = $db->query("DESCRIBE businesses");
$cols = $stmt->fetchAll(PDO::FETCH_COLUMN);
echo "Has agreement_sms_template_id: " . (in_array('agreement_sms_template_id', $cols) ? 'YES' : 'NO') . "\n";

echo "\n=== AGREEMENT E-SIGN TEMPLATE ===\n";
$tpl = $db->query("SELECT id, title, type, dlt_header, dlt_template_id, fast2sms_message_id, sms_content FROM communication_templates WHERE title LIKE '%Agreement%'")->fetchAll(PDO::FETCH_ASSOC);
print_r($tpl);
