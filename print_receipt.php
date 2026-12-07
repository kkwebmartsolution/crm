<?php
/**
 * Printable Payment Received Receipt Template (A4 & Thermal)
 * KKWebmart Billing System
 */

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/Helpers.php';
require_once __DIR__ . '/includes/Auth.php';
Auth::guardStaffDocument();

$id = (int)($_GET['id'] ?? 0);
$invoiceId = (int)($_GET['invoice_id'] ?? 0);
$db = Database::getConnection();

// Fetch Payment Details (Public Accessible via SMS/WhatsApp direct link)
if ($id > 0) {
    $pStmt = $db->prepare("
        SELECT p.*, 
               COALESCE(c.name, s.name, 'Valued Client') as party_name,
               c.company_name, 
               COALESCE(c.mobile, s.mobile, '') as party_mobile, 
               COALESCE(c.email, s.email, '') as party_email, 
               c.billing_address, c.gstin as party_gstin, c.state as party_state
        FROM payments p
        LEFT JOIN customers c ON (p.party_type = 'CUSTOMER' AND p.party_id = c.id)
        LEFT JOIN suppliers s ON (p.party_type = 'SUPPLIER' AND p.party_id = s.id)
        WHERE p.id = ?
    ");
    $pStmt->execute([$id]);
    $payment = $pStmt->fetch();
} elseif ($invoiceId > 0) {
    // Lookup by invoice ID via payment_allocations
    $pStmt = $db->prepare("
        SELECT p.*, 
               COALESCE(c.name, 'Valued Client') as party_name,
               c.company_name, c.mobile as party_mobile, c.email as party_email, 
               c.billing_address, c.gstin as party_gstin, c.state as party_state
        FROM payment_allocations pa
        JOIN payments p ON pa.payment_id = p.id
        LEFT JOIN customers c ON (p.party_type = 'CUSTOMER' AND p.party_id = c.id)
        WHERE pa.invoice_id = ? AND pa.invoice_type = 'SALES'
        ORDER BY p.id DESC LIMIT 1
    ");
    $pStmt->execute([$invoiceId]);
    $payment = $pStmt->fetch();
} else {
    die("Invalid Payment ID or Invoice ID.");
}

if (!$payment) {
    die("Payment Receipt not found or invalid link.");
}

$paymentId = (int)$payment['id'];
$businessId = (int)$payment['business_id'];

// Fetch Business Profile
$busStmt = $db->prepare("SELECT * FROM businesses WHERE id = ?");
$busStmt->execute([$businessId]);
$business = $busStmt->fetch();

// Fetch Allocated Invoices
$allocStmt = $db->prepare("
    SELECT pa.*, si.invoice_no, si.invoice_date, si.grand_total, si.paid_amount, si.due_amount, si.payment_status
    FROM payment_allocations pa
    LEFT JOIN sales_invoices si ON (pa.invoice_id = si.id AND pa.invoice_type = 'SALES')
    WHERE pa.payment_id = ?
");
$allocStmt->execute([$paymentId]);
$allocations = $allocStmt->fetchAll();

$amountInWords = Helpers::numberToWords((float)$payment['amount']);

// Build Receipt URL for QR verification
$protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' || ($_SERVER['SERVER_PORT'] ?? '') == 443) ? "https://" : "http://";
$host = $_SERVER['HTTP_HOST'] ?? 'localhost';
$baseDir = rtrim(dirname($_SERVER['PHP_SELF']), '/\\');
$receiptUrl = "{$protocol}{$host}{$baseDir}/print_receipt.php?id={$paymentId}";
$qrCodeUrl = "https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=" . urlencode($receiptUrl);

// WhatsApp Share URL
$waShareText = "Payment Receipt #{$payment['receipt_no']} for Rs." . number_format($payment['amount'], 2) . " received. View details: {$receiptUrl}";
$cleanPhone = preg_replace('/[^0-9]/', '', (string)$payment['party_mobile']);
$tenDigitPhone = (strlen($cleanPhone) >= 10) ? substr($cleanPhone, -10) : $cleanPhone;
$waDirectUrl = "https://api.whatsapp.com/send?phone=91{$tenDigitPhone}&text=" . urlencode($waShareText);
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Payment Receipt - <?= Helpers::sanitize($payment['receipt_no']) ?></title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <style>
        * { box-sizing: border-box; }
        body { 
            font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif; 
            background: #f1f5f9; 
            color: #1e293b; 
            margin: 0; 
            padding: 24px 16px; 
            font-size: 13px; 
            line-height: 1.5;
        }
        .print-bar {
            max-width: 820px;
            margin: 0 auto 20px auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;
        }
        .btn-action {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 10px 20px;
            font-size: 14px;
            font-weight: 600;
            border-radius: 8px;
            cursor: pointer;
            text-decoration: none;
            transition: all 0.2s ease;
            border: none;
        }
        .btn-print {
            background: linear-gradient(135deg, #16a34a 0%, #15803d 100%);
            color: #ffffff;
            box-shadow: 0 4px 14px rgba(22, 163, 74, 0.35);
        }
        .btn-print:hover {
            background: linear-gradient(135deg, #15803d 0%, #166534 100%);
            transform: translateY(-1px);
        }
        .btn-whatsapp {
            background: #25d366;
            color: #ffffff;
            box-shadow: 0 4px 14px rgba(37, 211, 102, 0.35);
        }
        .btn-whatsapp:hover {
            background: #20ba59;
            transform: translateY(-1px);
        }
        .receipt-box { 
            max-width: 820px; 
            margin: auto; 
            background: #ffffff; 
            padding: 36px 40px; 
            border-radius: 12px; 
            box-shadow: 0 6px 24px rgba(0,0,0,0.06); 
            border: 1px solid #e2e8f0;
            position: relative;
        }
        .receipt-watermark {
            position: absolute;
            top: 45%;
            left: 50%;
            transform: translate(-50%, -50%) rotate(-25deg);
            font-size: 72px;
            font-weight: 900;
            color: rgba(22, 163, 74, 0.04);
            letter-spacing: 8px;
            pointer-events: none;
            text-transform: uppercase;
            user-select: none;
        }
        .header { 
            display: flex; 
            justify-content: space-between; 
            border-bottom: 2px solid #16a34a; 
            padding-bottom: 20px; 
            gap: 20px;
        }
        .logo { font-size: 24px; font-weight: 800; color: #1e293b; }
        .receipt-title-box { text-align: right; }
        .receipt-title { 
            font-size: 22px; 
            font-weight: 800; 
            color: #16a34a; 
            text-transform: uppercase; 
            letter-spacing: 0.5px; 
            margin: 0;
        }
        .badge-confirmed { 
            background: #dcfce7; 
            color: #15803d; 
            padding: 4px 12px; 
            border-radius: 20px; 
            font-size: 11px; 
            font-weight: 700; 
            display: inline-flex;
            align-items: center;
            gap: 5px;
            margin-top: 6px;
            border: 1px solid #bbf7d0;
        }
        .details-grid { 
            display: flex; 
            justify-content: space-between; 
            margin: 24px 0 16px 0; 
            gap: 20px; 
        }
        .col { flex: 1; }
        .info-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 16px 18px;
            height: 100%;
        }
        .info-card-title {
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            color: #64748b;
            letter-spacing: 0.5px;
            margin-bottom: 8px;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 4px;
        }
        .amount-highlight-box {
            background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
            border: 2px solid #86efac;
            border-radius: 10px;
            padding: 18px 24px;
            margin: 20px 0;
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 12px;
        }
        .amount-big {
            font-size: 28px;
            font-weight: 800;
            color: #15803d;
        }
        .amount-words {
            font-size: 13px;
            color: #166534;
            font-style: italic;
            margin-top: 4px;
        }
        .table-responsive { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 20px 0; }
        .table { width: 100%; border-collapse: collapse; min-width: 540px; }
        .table th, .table td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
        .table th { background: #f8fafc; font-weight: 700; color: #334155; font-size: 12px; text-transform: uppercase; }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
        .footer { 
            margin-top: 28px; 
            border-top: 2px solid #e2e8f0; 
            padding-top: 20px; 
            display: flex; 
            justify-content: space-between; 
            align-items: flex-end;
            gap: 20px; 
        }
        .sign-box {
            text-align: center;
            width: 220px;
            border-top: 1px dashed #94a3b8;
            padding-top: 8px;
            font-size: 12px;
            color: #475569;
        }

        /* Responsive */
        @media (max-width: 680px) {
            body { padding: 12px 8px; }
            .receipt-box { padding: 20px 14px; border-radius: 8px; }
            .header { flex-direction: column; gap: 14px; }
            .receipt-title-box { text-align: left; }
            .details-grid { flex-direction: column; gap: 14px; }
            .amount-highlight-box { flex-direction: column; align-items: flex-start; }
            .footer { flex-direction: column; align-items: flex-start; gap: 20px; }
            .sign-box { width: 100%; }
            .print-bar { flex-direction: column; }
            .btn-action { width: 100%; justify-content: center; }
        }

        @media print {
            .no-print { display: none !important; }
            body { background: #fff !important; padding: 0 !important; }
            .receipt-box { box-shadow: none !important; padding: 0 !important; max-width: 100% !important; border: none !important; }
            .table-responsive { overflow: visible !important; }
            .table { min-width: 100% !important; }
        }
    </style>
</head>
<body>
    <div class="no-print print-bar">
        <div>
            <button onclick="window.print()" class="btn-action btn-print">
                <i class="fa-solid fa-print"></i> Print / Download Receipt
            </button>
            <?php if (!empty($tenDigitPhone)): ?>
            <a href="<?= $waDirectUrl ?>" target="_blank" class="btn-action btn-whatsapp" style="margin-left: 8px;">
                <i class="fa-brands fa-whatsapp"></i> Share on WhatsApp
            </a>
            <?php endif; ?>
        </div>
        <div>
            <button onclick="window.close()" class="btn-action" style="background:#e2e8f0; color:#334155;">
                <i class="fa-solid fa-xmark"></i> Close
            </button>
        </div>
    </div>

    <div class="receipt-box">
        <div class="receipt-watermark">PAID</div>

        <!-- HEADER -->
        <div class="header">
            <div>
                <div class="logo"><?= Helpers::sanitize($business['business_name'] ?? 'GST Enterprise') ?></div>
                <div style="font-size: 12px; color: #475569; margin-top: 4px; line-height: 1.5;">
                    <?= nl2br(Helpers::sanitize($business['address'] ?? '')) ?><br>
                    <strong>State:</strong> <?= Helpers::sanitize($business['state'] ?? 'Assam') ?> (<?= Helpers::sanitize($business['state_code'] ?? '18') ?>)<br>
                    <strong>GSTIN:</strong> <?= Helpers::sanitize(!empty($business['gstin']) ? $business['gstin'] : 'URP') ?> &bull; <strong>PAN:</strong> <?= Helpers::sanitize($business['pan'] ?? '-') ?><br>
                    <strong>Email:</strong> <?= Helpers::sanitize($business['email'] ?? '-') ?> &bull; <strong>Phone:</strong> <?= Helpers::sanitize($business['phone'] ?? '-') ?>
                </div>
            </div>
            <div class="receipt-title-box">
                <h1 class="receipt-title">Payment Receipt</h1>
                <div class="badge-confirmed"><i class="fa-solid fa-circle-check"></i> PAYMENT CONFIRMED</div>
                <div style="margin-top: 10px; font-size: 13px; color: #334155;">
                    <div><strong>Receipt No:</strong> <span style="color: #15803d; font-weight: 700;"><?= Helpers::sanitize($payment['receipt_no']) ?></span></div>
                    <div><strong>Receipt Date:</strong> <?= Helpers::formatDate($payment['payment_date']) ?></div>
                    <div><strong>Payment Mode:</strong> <span style="background: #e2e8f0; padding: 2px 8px; border-radius: 4px; font-weight: 600; font-size: 12px;"><?= Helpers::sanitize($payment['mode']) ?></span></div>
                    <?php if (!empty($payment['reference_no'])): ?>
                    <div><strong>Ref / UTR ID:</strong> <span style="font-family: monospace;"><?= Helpers::sanitize($payment['reference_no']) ?></span></div>
                    <?php endif; ?>
                </div>
            </div>
        </div>

        <!-- RECEIVED FROM CARD -->
        <div class="details-grid">
            <div class="col">
                <div class="info-card">
                    <div class="info-card-title">Received With Thanks From</div>
                    <div style="font-size: 15px; font-weight: 800; color: #0f172a;"><?= Helpers::sanitize($payment['party_name']) ?></div>
                    <?php if (!empty($payment['company_name'])): ?>
                        <div style="font-weight: 600; color: #334155; font-size: 13px;"><?= Helpers::sanitize($payment['company_name']) ?></div>
                    <?php endif; ?>
                    <div style="font-size: 12px; color: #475569; margin-top: 6px; line-height: 1.4;">
                        <?php if (!empty($payment['billing_address'])): ?>
                            <?= nl2br(Helpers::sanitize($payment['billing_address'])) ?><br>
                        <?php endif; ?>
                        <strong>Mobile:</strong> <?= Helpers::sanitize($payment['party_mobile'] ?: 'N/A') ?><br>
                        <strong>Email:</strong> <?= Helpers::sanitize($payment['party_email'] ?: 'N/A') ?><br>
                        <?php if (!empty($payment['party_gstin'])): ?>
                            <strong>GSTIN:</strong> <?= Helpers::sanitize($payment['party_gstin']) ?><br>
                        <?php endif; ?>
                    </div>
                </div>
            </div>

            <div class="col">
                <div class="info-card">
                    <div class="info-card-title">Settlement Summary</div>
                    <table style="width: 100%; font-size: 12px; border-collapse: collapse;">
                        <tr>
                            <td style="padding: 4px 0; color: #64748b;">Receipt Reference:</td>
                            <td style="padding: 4px 0; text-align: right; font-weight: 600;"><?= Helpers::sanitize($payment['receipt_no']) ?></td>
                        </tr>
                        <tr>
                            <td style="padding: 4px 0; color: #64748b;">Payment Date:</td>
                            <td style="padding: 4px 0; text-align: right; font-weight: 600;"><?= Helpers::formatDate($payment['payment_date']) ?></td>
                        </tr>
                        <tr>
                            <td style="padding: 4px 0; color: #64748b;">Payment Method:</td>
                            <td style="padding: 4px 0; text-align: right; font-weight: 600;"><?= Helpers::sanitize($payment['mode']) ?></td>
                        </tr>
                        <tr>
                            <td style="padding: 4px 0; color: #64748b;">Status:</td>
                            <td style="padding: 4px 0; text-align: right; font-weight: 700; color: #15803d;">COMPLETED</td>
                        </tr>
                    </table>
                </div>
            </div>
        </div>

        <!-- HIGHLIGHT AMOUNT RECEIVED -->
        <div class="amount-highlight-box">
            <div>
                <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; color: #166534; letter-spacing: 0.5px;">Total Amount Received</div>
                <div class="amount-big">₹ <?= number_format((float)$payment['amount'], 2) ?></div>
                <div class="amount-words">Amount in Words: <strong><?= $amountInWords ?></strong></div>
            </div>
            <div style="text-align: right;">
                <span style="display: inline-block; background: #ffffff; color: #15803d; border: 1px solid #86efac; border-radius: 6px; padding: 6px 14px; font-weight: 700; font-size: 12px;">
                    <i class="fa-solid fa-check"></i> Credited & Accounted
                </span>
            </div>
        </div>

        <!-- ALLOCATED INVOICES TABLE -->
        <div style="margin-top: 24px;">
            <div style="font-size: 13px; font-weight: 700; color: #1e293b; margin-bottom: 8px;">
                <i class="fa-solid fa-file-invoice" style="color: #16a34a; margin-right: 6px;"></i> Invoice Settlement Breakdown
            </div>
            <div class="table-responsive">
                <table class="table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Invoice Number</th>
                            <th>Invoice Date</th>
                            <th class="text-right">Original Total (₹)</th>
                            <th class="text-right">Settled Amount (₹)</th>
                            <th class="text-right">Remaining Due (₹)</th>
                            <th class="text-center">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php if (!empty($allocations)): ?>
                            <?php foreach ($allocations as $idx => $alloc): ?>
                                <tr>
                                    <td><?= $idx + 1 ?></td>
                                    <td>
                                        <strong><?= Helpers::sanitize($alloc['invoice_no'] ?: 'INV-REF') ?></strong>
                                    </td>
                                    <td><?= !empty($alloc['invoice_date']) ? Helpers::formatDate($alloc['invoice_date']) : '-' ?></td>
                                    <td class="text-right">₹ <?= number_format((float)($alloc['grand_total'] ?? $alloc['allocated_amount']), 2) ?></td>
                                    <td class="text-right" style="color: #15803d; font-weight: 700;">₹ <?= number_format((float)$alloc['allocated_amount'], 2) ?></td>
                                    <td class="text-right">₹ <?= number_format((float)($alloc['due_amount'] ?? 0), 2) ?></td>
                                    <td class="text-center">
                                        <span style="background: <?= ($alloc['payment_status'] ?? 'Paid') === 'Paid' ? '#dcfce7' : '#fef3c7' ?>; color: <?= ($alloc['payment_status'] ?? 'Paid') === 'Paid' ? '#166534' : '#92400e' ?>; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">
                                            <?= Helpers::sanitize($alloc['payment_status'] ?? 'Paid') ?>
                                        </span>
                                    </td>
                                </tr>
                            <?php endforeach; ?>
                        <?php else: ?>
                            <tr>
                                <td>1</td>
                                <td><strong>Direct Payment Received</strong></td>
                                <td><?= Helpers::formatDate($payment['payment_date']) ?></td>
                                <td class="text-right">₹ <?= number_format((float)$payment['amount'], 2) ?></td>
                                <td class="text-right" style="color: #15803d; font-weight: 700;">₹ <?= number_format((float)$payment['amount'], 2) ?></td>
                                <td class="text-right">₹ 0.00</td>
                                <td class="text-center">
                                    <span style="background: #dcfce7; color: #166534; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Paid</span>
                                </td>
                            </tr>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <?php if (!empty($payment['notes'])): ?>
            <div style="background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px 14px; border-radius: 6px; font-size: 12px; margin-top: 10px;">
                <strong>Receipt Notes:</strong> <?= Helpers::formatNote($payment['notes']) ?>
            </div>
        <?php endif; ?>

        <!-- FOOTER & SIGNATURE -->
        <div class="footer">
            <div style="display: flex; gap: 16px; align-items: center;">
                <div style="background: #ffffff; padding: 6px; border: 1px solid #cbd5e1; border-radius: 6px;">
                    <img src="<?= $qrCodeUrl ?>" alt="Verification QR" style="width: 84px; height: 84px; display: block;">
                </div>
                <div style="font-size: 11px; color: #64748b; line-height: 1.4;">
                    <strong style="color: #334155;">Digital Verification QR</strong><br>
                    Scan to verify this payment receipt online.<br>
                    This is a computer generated confirmation.<br>
                    Generated on <?= date('d-m-Y H:i') ?>
                </div>
            </div>

            <div class="sign-box">
                <div style="font-weight: 700; color: #0f172a; margin-bottom: 40px;">For <?= Helpers::sanitize($business['business_name'] ?? 'GST Enterprise') ?></div>
                <div>Authorized Signatory</div>
            </div>
        </div>
    </div>
</body>
</html>
