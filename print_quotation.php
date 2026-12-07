<?php
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/Auth.php';
Auth::guardStaffDocument();
require_once __DIR__ . '/includes/Helpers.php';

$db = Database::getConnection();
$id = (int)($_GET['id'] ?? 0);

if ($id <= 0) {
    if (Auth::isLoggedIn()) {
        $businessId = Auth::getCurrentBusinessId();
        // Fallback to latest quotation for the current business
        $latestStmt = $db->prepare("SELECT id FROM quotations WHERE business_id = ? ORDER BY id DESC LIMIT 1");
        $latestStmt->execute([$businessId]);
        $latest = $latestStmt->fetch();
        if ($latest) {
            $id = (int)$latest['id'];
        } else {
            die("Invalid Quotation ID or no quotations found.");
        }
    } else {
        die("Invalid Quotation ID. Please specify a valid quotation link.");
    }
}

// Fetch Quotation (Public Accessible via SMS/WhatsApp direct link)
$qStmt = $db->prepare("
    SELECT q.*, 
           COALESCE(c.name, 'Client / Customer') as customer_name, 
           c.company_name, c.mobile as customer_mobile, c.email as customer_email, 
           c.billing_address, c.gstin as customer_gstin, c.state as customer_state 
    FROM quotations q 
    LEFT JOIN customers c ON q.customer_id = c.id 
    WHERE q.id = ?
");
$qStmt->execute([$id]);
$quotation = $qStmt->fetch();

if (!$quotation) {
    die("Quotation not found or invalid link.");
}

$businessId = (int)$quotation['business_id'];

// Fetch Business Details
$bStmt = $db->prepare("SELECT * FROM businesses WHERE id = ?");
$bStmt->execute([$businessId]);
$business = $bStmt->fetch();

// Fetch Quotation Items
$itemsStmt = $db->prepare("
    SELECT qi.*, COALESCE(p.name, 'Service Description') as product_name 
    FROM quotation_items qi 
    LEFT JOIN products p ON qi.product_id = p.id 
    WHERE qi.quotation_id = ?
");
$itemsStmt->execute([$id]);
$items = $itemsStmt->fetchAll();

$amountInWords = Helpers::numberToWords($quotation['grand_total']);
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Estimate / Quotation - <?= Helpers::sanitize($quotation['quotation_no']) ?></title>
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
            max-width: 850px;
            margin: 0 auto 20px auto;
            display: flex;
            justify-content: center;
            align-items: center;
            text-align: center;
        }
        .btn-print {
            background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
            color: #ffffff;
            border: none;
            padding: 12px 32px;
            font-size: 15px;
            font-weight: 600;
            border-radius: 8px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 10px;
            box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35);
            transition: all 0.2s ease;
            text-decoration: none;
        }
        .btn-print:hover {
            background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%);
            transform: translateY(-1px);
            box-shadow: 0 6px 18px rgba(37, 99, 235, 0.45);
        }
        .invoice-box { 
            max-width: 850px; 
            margin: auto; 
            background: #ffffff; 
            padding: 36px 40px; 
            border-radius: 12px; 
            box-shadow: 0 6px 24px rgba(0,0,0,0.06); 
        }
        .header { 
            display: flex; 
            justify-content: space-between; 
            border-bottom: 2px solid #e2e8f0; 
            padding-bottom: 20px; 
            gap: 20px;
        }
        .logo { font-size: 24px; font-weight: bold; color: #2563eb; }
        .invoice-title { font-size: 22px; font-weight: 800; color: #0f172a; text-transform: uppercase; text-align: right; letter-spacing: 0.5px; }
        .badge { background: #e0e7ff; color: #3730a3; padding: 4px 10px; border-radius: 4px; font-size: 11px; font-weight: 700; display: inline-block; }
        .details-grid { display: flex; justify-content: space-between; margin: 24px 0; gap: 20px; }
        .col { flex: 1; }
        .table-responsive { width: 100%; overflow-x: visible; margin: 20px 0; }
        .table { width: 100%; border-collapse: collapse; min-width: 0; }
        .table th, .table td { border: 1px solid #cbd5e1; padding: 10px 12px; text-align: left; }
        .table th { background: #f8fafc; font-weight: 700; color: #334155; }
        .text-right { text-align: right; }
        .totals-section { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 20px; gap: 20px; }
        .amount-words-col { flex: 1; }
        .totals-table { width: 340px; border-collapse: collapse; }
        .totals-table td { padding: 7px 12px; border-bottom: 1px solid #e2e8f0; }
        .grand-total { font-size: 16px; font-weight: bold; background: #eff6ff; color: #1d4ed8; }
        .footer { margin-top: 32px; border-top: 2px solid #e2e8f0; padding-top: 20px; display: flex; justify-content: space-between; gap: 20px; }
        .mobile-hsn { display: none; }
        
        /* Mobile specific responsiveness - ZERO HORIZONTAL SLIDING */
        @media (max-width: 680px) {
            html, body { 
                overflow-x: hidden !important; 
                width: 100% !important; 
                max-width: 100% !important;
            }
            body { padding: 8px 4px !important; font-size: 12px; }
            .print-bar { margin-bottom: 14px; width: 100%; padding: 0 4px; }
            .invoice-box { 
                padding: 16px 10px !important; 
                border-radius: 6px !important; 
                width: 100% !important; 
                max-width: 100% !important; 
                box-shadow: none !important; 
                border: 1px solid #e2e8f0; 
                overflow: hidden !important;
            }
            .header { flex-direction: column; gap: 12px; padding-bottom: 14px; }
            .logo { font-size: 20px; }
            .invoice-title { text-align: left; font-size: 18px; }
            .header > div:last-child { text-align: left !important; }
            .header > div:last-child div { text-align: left !important; }
            .details-grid { flex-direction: column; gap: 12px; margin: 14px 0; }
            .table-responsive { 
                width: 100% !important; 
                overflow-x: visible !important; 
                margin: 14px 0; 
            }
            .table { 
                width: 100% !important; 
                min-width: 0 !important; 
                font-size: 11px !important; 
                table-layout: fixed !important;
            }
            .table th, .table td { 
                padding: 6px 4px !important; 
                word-break: break-word !important; 
            }
            .col-hsn { display: none !important; }
            .mobile-hsn { display: block !important; }
            .col-num { width: 22px !important; }
            .totals-section { flex-direction: column; gap: 16px; margin-top: 14px; }
            .totals-table { width: 100% !important; font-size: 12px; }
            .totals-table td { padding: 6px 8px !important; }
            .footer { flex-direction: column; gap: 20px; margin-top: 20px; }
            .footer > div { width: 100% !important; }
            .footer > div:last-child { text-align: left !important; }
            .btn-print { width: 100% !important; justify-content: center; padding: 11px 20px; font-size: 14px; }
        }

        @media print {
            .no-print { display: none !important; }
            body { background: #fff !important; padding: 0 !important; }
            .invoice-box { box-shadow: none !important; padding: 0 !important; max-width: 100% !important; border-radius: 0 !important; border: none !important; }
            .table-responsive { overflow: visible !important; }
            .table { min-width: 100% !important; }
            .col-hsn { display: table-cell !important; }
            .mobile-hsn { display: none !important; }
        }
    </style>
</head>
<body>
    <div class="no-print print-bar">
        <button onclick="window.print()" class="btn-print"><i class="fa-solid fa-print"></i> Print / Download Quotation</button>
    </div>

    <div class="invoice-box">
        <div class="header">
            <div>
                <?php if (!empty($business['business_logo'])): ?>
                    <img src="<?= Helpers::sanitize($business['business_logo']) ?>" alt="Logo" style="max-height: 50px; margin-bottom: 8px;"><br>
                <?php endif; ?>
                <div class="logo"><?= Helpers::sanitize($business['business_name']) ?></div>
                <div><?= Helpers::sanitize($business['address']) ?></div>
                <div><strong>GSTIN:</strong> <?= Helpers::sanitize($business['gstin']) ?> | <strong>Phone:</strong> <?= Helpers::sanitize($business['phone']) ?></div>
            </div>
            <div>
                <div class="invoice-title">ESTIMATE / QUOTATION</div>
                <div style="text-align: right; margin-top: 6px;">
                    <?php if (isset($quotation['is_gst']) && $quotation['is_gst'] == 0): ?>
                        <span class="badge" style="background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1;">Without GST</span>
                    <?php else: ?>
                        <span class="badge"><?= Helpers::sanitize($quotation['status']) ?></span>
                    <?php endif; ?>
                </div>
                <div style="text-align: right; margin-top: 10px;">
                    <strong>Quotation #:</strong> <?= Helpers::sanitize($quotation['quotation_no']) ?><br>
                    <strong>Date:</strong> <?= Helpers::formatDate($quotation['quotation_date']) ?><br>
                    <strong>Valid Until:</strong> <?= Helpers::formatDate($quotation['valid_until']) ?>
                </div>
            </div>
        </div>

        <div class="details-grid">
            <div class="col">
                <strong style="color: #2563eb;">ESTIMATE PREPARED FOR:</strong><br>
                <div style="font-size: 15px; font-weight: bold; margin-top: 4px;"><?= Helpers::sanitize($quotation['customer_name']) ?></div>
                <div><?= Helpers::sanitize($quotation['company_name']) ?></div>
                <div><?= Helpers::sanitize($quotation['billing_address']) ?></div>
                <div><strong>Phone:</strong> <?= Helpers::sanitize($quotation['customer_mobile']) ?></div>
                <div><strong>GSTIN:</strong> <?= Helpers::sanitize($quotation['customer_gstin'] ?: 'Unregistered') ?></div>
            </div>
        </div>

        <?php $isGstQuote = !isset($quotation['is_gst']) || $quotation['is_gst'] != 0; ?>
        <div class="table-responsive">
            <table class="table">
                <thead>
                    <tr>
                        <th class="col-num" style="width: 6%;">#</th>
                        <th style="<?= $isGstQuote ? 'width: 44%;' : 'width: 54%;' ?>">Item Description</th>
                        <?php if ($isGstQuote): ?>
                            <th class="col-hsn" style="width: 14%;">SAC / HSN</th>
                            <th class="text-right" style="width: 10%;">Qty</th>
                            <th class="text-right" style="width: 12%;">Rate (₹)</th>
                        <?php else: ?>
                            <th class="text-right" style="width: 16%;">Qty</th>
                            <th class="text-right" style="width: 24%;">Rate (₹)</th>
                        <?php endif; ?>
                        <th class="text-right" style="<?= $isGstQuote ? 'width: 14%;' : 'width: 16%;' ?>">Total (₹)</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($items as $index => $item): ?>
                        <tr>
                            <td class="col-num"><?= $index + 1 ?></td>
                            <td>
                                <strong><?= Helpers::sanitize($item['product_name']) ?></strong>
                                <?php if ($isGstQuote && !empty($item['hsn_sac'])): ?>
                                    <span class="mobile-hsn" style="font-size: 10px; color: #64748b; font-weight: normal; margin-top: 2px;">SAC: <?= Helpers::sanitize($item['hsn_sac']) ?></span>
                                <?php endif; ?>
                            </td>
                            <?php if ($isGstQuote): ?>
                                <td class="col-hsn"><?= Helpers::sanitize($item['hsn_sac'] ?: '9983') ?></td>
                                <td class="text-right"><?= number_format($item['quantity'], 0) ?></td>
                                <td class="text-right"><?= number_format($item['rate'], 2) ?></td>
                            <?php else: ?>
                                <td class="text-right"><?= number_format($item['quantity'], 0) ?></td>
                                <td class="text-right"><?= number_format($item['rate'], 2) ?></td>
                            <?php endif; ?>
                            <td class="text-right"><strong><?= number_format($item['taxable_amount'], 2) ?></strong></td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>

        <div class="totals-section">
            <div class="amount-words-col">
                <strong>Amount in Words:</strong><br>
                <em style="color: #475569;"><?= $amountInWords ?> Rupees Only</em>
            </div>
            <table class="totals-table">
                <tr>
                    <td>Sub Total:</td>
                    <td class="text-right">₹ <?= number_format($quotation['subtotal'], 2) ?></td>
                </tr>
                <?php if ($isGstQuote): ?>
                    <tr>
                        <td>Estimated Tax (GST):</td>
                        <td class="text-right">₹ <?= number_format($quotation['tax_amount'], 2) ?></td>
                    </tr>
                <?php endif; ?>
                <tr class="grand-total">
                    <td>Estimated Total:</td>
                    <td class="text-right">₹ <?= number_format($quotation['grand_total'], 2) ?></td>
                </tr>
            </table>
        </div>

        <div class="footer">
            <div style="width: 60%;">
                <strong>Terms & Conditions:</strong>
                <div style="color: #64748b; font-size: 11px; margin-top: 4px; margin-bottom: 0;">
                    <?= !empty($quotation['terms']) ? Helpers::formatNote($quotation['terms']) : (!empty($business['terms_and_conditions']) ? Helpers::formatNote($business['terms_and_conditions']) : '1. Estimate valid for 30 days. 2. Subject to final agreement.') ?>
                </div>

                <?php if (!empty($quotation['notes'])): ?>
                    <div style="margin-top: 12px;">
                        <strong>Note:</strong>
                        <div style="color: #475569; font-size: 11px; margin-top: 4px; margin-bottom: 0; line-height: 1.5;">
                            <?= Helpers::formatNote($quotation['notes']) ?>
                        </div>
                    </div>
                <?php endif; ?>
            </div>
            <div style="text-align: right;">
                <strong>For <?= Helpers::sanitize($business['business_name']) ?></strong><br>
                <?php if (!empty($business['signature_image'])): ?>
                    <img src="<?= Helpers::sanitize($business['signature_image']) ?>" alt="Signature" style="max-height: 50px; margin: 6px 0;"><br>
                <?php else: ?>
                    <br><br>
                <?php endif; ?>
                <span><strong><?= !empty($business['authorized_person']) ? Helpers::sanitize($business['authorized_person']) : 'Authorized Signatory' ?></strong></span><br>
                <small>Authorized Signatory</small>
            </div>
        </div>
    </div>
    <?php if (!empty($_GET['auto_print'])): ?>
    <script>
        window.onload = function() {
            window.focus();
            window.print();
        };
    </script>
    <?php endif; ?>
</body>
</html>
