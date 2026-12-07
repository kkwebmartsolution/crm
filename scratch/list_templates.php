<?php
require_once __DIR__ . '/../config/db.php';
$db = Database::getConnection();
$exists = $db->query("SELECT COUNT(*) FROM communication_templates WHERE trigger_event = 'payment_received' AND channel = 'email'")->fetchColumn();
echo "Email template exists: " . ($exists ? 'YES' : 'NO') . "\n";
if (!$exists) {
    $db->prepare("
        INSERT INTO communication_templates (business_id, channel, trigger_event, title, type, email_subject, email_content, is_active)
        VALUES (1, 'email', 'payment_received', 'Payment Received Confirmation Receipt', 'Email', 
                'Payment Received: Rs.{amount} Confirmation - {business_name}',
                '<p>Dear <strong>{client_name}</strong>,</p><p>Thank you! We have successfully received your payment of <strong>Rs.{amount}</strong> against Invoice <strong>#{invoice_no}</strong>.</p><p>Official Receipt No: <strong>#{receipt_no}</strong></p><p>You can view and print your official payment receipt online anytime.</p><p>Warm regards,<br><strong>{business_name}</strong></p>',
                1)
    ")->execute();
    echo "Inserted default email template for payment_received!\n";
}
