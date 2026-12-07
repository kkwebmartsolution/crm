<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$db->exec("DELETE FROM agreements WHERE agreement_no LIKE 'AGR-TEST%' OR agreement_no LIKE 'AGR-VERIF%'");
echo "Remaining agreements:\n";
print_r($db->query("SELECT id, agreement_no, agreement_title, status FROM agreements")->fetchAll(PDO::FETCH_ASSOC));
