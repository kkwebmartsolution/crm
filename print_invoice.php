<?php
/**
 * Printable GST Tax Invoice Template (A4 & Thermal)
 */

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/Helpers.php';
require_once __DIR__ . '/includes/Auth.php';
Auth::guardStaffDocument();

$id = (int)($_GET['id'] ?? 0);
$type = $_GET['format'] ?? 'a4'; // 'a4' or 'thermal'

if ($id <= 0) {
    die("Invalid Invoice ID.");
}

$db = Database::getConnection();

// Fetch Invoice (Public Accessible via SMS/WhatsApp direct link)
$invStmt = $db->prepare("
    SELECT si.*, 
           COALESCE(c.name, 'Valued Client') as customer_name, 
           c.company_name, c.mobile as customer_mobile, c.email as customer_email, 
           c.billing_address, c.gstin as customer_gstin, c.state as customer_state 
    FROM sales_invoices si 
    LEFT JOIN customers c ON si.customer_id = c.id 
    WHERE si.id = ?
");
$invStmt->execute([$id]);
$invoice = $invStmt->fetch();

if (!$invoice) {
    die("Invoice not found or invalid link.");
}

$businessId = (int)$invoice['business_id'];

// Fetch Business Profile
$busStmt = $db->prepare("SELECT * FROM businesses WHERE id = ?");
$busStmt->execute([$businessId]);
$business = $busStmt->fetch();

// Fetch Invoice Items
$itemsStmt = $db->prepare("
    SELECT sii.*, p.name as product_name 
    FROM sales_invoice_items sii 
    JOIN products p ON sii.product_id = p.id 
    WHERE sii.sales_invoice_id = ?
");
$itemsStmt->execute([$id]);
$items = $itemsStmt->fetchAll();

$amountInWords = Helpers::numberToWords($invoice['grand_total']);
$upiQrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=" . urlencode("upi://pay?pa=" . ($business['upi_id'] ?? 'demo@upi') . "&pn=" . urlencode($business['business_name']) . "&am=" . $invoice['grand_total'] . "&cu=INR");
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Tax Invoice - <?= Helpers::sanitize($invoice['invoice_no']) ?></title>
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
        .badge { background: #dbeafe; color: #1e40af; padding: 4px 10px; border-radius: 4px; font-size: 11px; font-weight: 700; display: inline-block; }
        .details-grid { display: flex; justify-content: space-between; margin: 24px 0; gap: 20px; }
        .col { flex: 1; }
        .table-responsive { width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; margin: 20px 0; }
        .table { width: 100%; border-collapse: collapse; min-width: 540px; }
        .table th, .table td { border: 1px solid #cbd5e1; padding: 9px 10px; text-align: left; }
        .table th { background: #f8fafc; font-weight: 700; color: #334155; }
        .text-right { text-align: right; }
        .totals-table { width: 340px; margin-left: auto; border-collapse: collapse; }
        .totals-table td { padding: 6px 12px; border-bottom: 1px solid #e2e8f0; }
        .grand-total { font-size: 16px; font-weight: bold; background: #eff6ff; color: #1d4ed8; }
        .footer { margin-top: 32px; border-top: 2px solid #e2e8f0; padding-top: 20px; display: flex; justify-content: space-between; gap: 20px; }
        .qr-box { text-align: center; }

        /* Mobile specific responsiveness */
        @media (max-width: 680px) {
            body { padding: 12px 8px; }
            .invoice-box { padding: 20px 14px; border-radius: 8px; }
            .header { flex-direction: column; gap: 14px; }
            .invoice-title { text-align: left; font-size: 19px; }
            .header > div:last-child { text-align: left !important; }
            .header > div:last-child div { text-align: left !important; }
            .details-grid { flex-direction: column; gap: 16px; margin: 16px 0; }
            .details-grid .col { text-align: left !important; }
            .footer { flex-direction: column; gap: 24px; }
            .footer > div:last-child { text-align: left !important; margin-top: 0 !important; }
            .btn-print { width: 100%; justify-content: center; }
        }

        @media print {
            .no-print { display: none !important; }
            body { background: #fff !important; padding: 0 !important; }
            .invoice-box { box-shadow: none !important; padding: 0 !important; max-width: 100% !important; border-radius: 0 !important; }
            .table-responsive { overflow: visible !important; }
            .table { min-width: 100% !important; }
        }
    </style>
</head>
<body>
    <div class="no-print print-bar">
        <button onclick="window.print()" class="btn-print"><i class="fa-solid fa-print"></i> Print / Download Invoice</button>
    </div>

    <div class="invoice-box">
        <div class="header">
            <div>
                <?php if (!empty($business['business_logo'])): ?>
                    <img src="<?= Helpers::sanitize($business['business_logo']) ?>" alt="Logo" style="max-height: 50px; margin-bottom: 8px;"><br>
                <?php endif; ?>
                <div class="logo"><?= Helpers::sanitize($business['business_name']) ?></div>
                <div><?= Helpers::sanitize($business['address']) ?></div>
                <div><strong>GSTIN:</strong> <?= Helpers::sanitize($business['gstin']) ?> | <strong>State:</strong> <?= Helpers::sanitize($business['state']) ?> (<?= Helpers::sanitize($business['state_code']) ?>)</div>
                <div><strong>Phone:</strong> <?= Helpers::sanitize($business['phone']) ?> | <strong>Email:</strong> <?= Helpers::sanitize($business['email']) ?></div>
            </div>
            <div>
                <div class="invoice-title"><?= (isset($invoice['is_gst']) && $invoice['is_gst'] == 0) ? 'COMMERCIAL INVOICE' : 'TAX INVOICE' ?></div>
                <div style="text-align: right; margin-top: 6px;">
                    <?php if (isset($invoice['is_gst']) && $invoice['is_gst'] == 0): ?>
                        <span class="badge" style="background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1;">Without GST</span>
                    <?php else: ?>
                        <span class="badge"><?= Helpers::sanitize($invoice['invoice_type']) ?></span>
                    <?php endif; ?>
                </div>
                <div style="text-align: right; margin-top: 10px;">
                    <strong>Invoice #:</strong> <?= Helpers::sanitize($invoice['invoice_no']) ?><br>
                    <strong>Date:</strong> <?= Helpers::formatDate($invoice['invoice_date']) ?><br>
                    <strong>Place of Supply:</strong> <?= Helpers::sanitize($invoice['place_of_supply']) ?> (<?= Helpers::sanitize($invoice['place_of_supply_code']) ?>)
                </div>
            </div>
        </div>

        <div class="details-grid">
            <div class="col">
                <strong>BILL TO / BUYER:</strong><br>
                <span style="font-size: 15px; font-weight: bold; color: #1e293b;"><?= Helpers::sanitize($invoice['customer_name']) ?></span><br>
                <?= !empty($invoice['company_name']) ? '<strong>Company:</strong> ' . Helpers::sanitize($invoice['company_name']) . '<br>' : '' ?>
                <?= Helpers::sanitize($invoice['billing_address']) ?><br>
                <strong>GSTIN:</strong> <?= !empty($invoice['customer_gstin']) ? Helpers::sanitize($invoice['customer_gstin']) : 'URP (Unregistered Person)' ?><br>
                <strong>Mobile:</strong> <?= Helpers::sanitize($invoice['customer_mobile']) ?>
            </div>
            <div class="col" style="text-align: right;">
                <strong>PAYMENT DETAILS:</strong><br>
                <strong>Bank:</strong> <?= Helpers::sanitize($business['bank_name'] ?? 'N/A') ?><br>
                <strong>Account No:</strong> <?= Helpers::sanitize($business['account_no'] ?? 'N/A') ?><br>
                <strong>IFSC Code:</strong> <?= Helpers::sanitize($business['ifsc_code'] ?? 'N/A') ?><br>
                <strong>UPI ID:</strong> <?= Helpers::sanitize($business['upi_id'] ?? 'N/A') ?>
            </div>
        </div>

        <?php $isGstInv = !isset($invoice['is_gst']) || $invoice['is_gst'] != 0; ?>
        <div class="table-responsive">
            <table class="table">
                <thead>
                    <tr>
                        <th style="width: 5%;">#</th>
                        <th style="<?= $isGstInv ? 'width: 32%;' : 'width: 55%;' ?>">Service Description</th>
                        <?php if ($isGstInv): ?>
                            <th style="width: 11%;">SAC Code</th>
                            <th class="text-right" style="width: 8%;">Qty</th>
                            <th class="text-right" style="width: 12%;">Rate</th>
                            <th class="text-right" style="width: 12%;">Taxable</th>
                            <?php if ($invoice['is_interstate']): ?>
                                <th class="text-right" style="width: 10%;">IGST</th>
                            <?php else: ?>
                                <th class="text-right" style="width: 10%;">CGST</th>
                                <th class="text-right" style="width: 10%;">SGST</th>
                            <?php endif; ?>
                        <?php else: ?>
                            <th class="text-right" style="width: 15%;">Qty</th>
                            <th class="text-right" style="width: 25%;">Rate</th>
                        <?php endif; ?>
                        <th class="text-right" style="<?= $isGstInv ? 'width: 10%;' : 'width: 20%;' ?>">Total</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($items as $idx => $it): ?>
                    <tr>
                        <td><?= $idx + 1 ?></td>
                        <td><strong><?= Helpers::sanitize($it['product_name']) ?></strong></td>
                        <?php if ($isGstInv): ?>
                            <td><?= Helpers::sanitize($it['hsn_sac']) ?></td>
                            <td class="text-right"><?= number_format($it['quantity'], $it['quantity'] == floor($it['quantity']) ? 0 : 2) ?></td>
                            <td class="text-right"><?= Helpers::formatCurrency($it['rate']) ?></td>
                            <td class="text-right"><?= Helpers::formatCurrency($it['taxable_value']) ?></td>
                            <?php if ($invoice['is_interstate']): ?>
                                <td class="text-right"><?= Helpers::formatCurrency($it['igst_amount']) ?> (<?= $it['igst_rate'] ?>%)</td>
                            <?php else: ?>
                                <td class="text-right"><?= Helpers::formatCurrency($it['cgst_amount']) ?> (<?= $it['cgst_rate'] ?>%)</td>
                                <td class="text-right"><?= Helpers::formatCurrency($it['sgst_amount']) ?> (<?= $it['sgst_rate'] ?>%)</td>
                            <?php endif; ?>
                        <?php else: ?>
                            <td class="text-right"><?= number_format($it['quantity'], $it['quantity'] == floor($it['quantity']) ? 0 : 2) ?></td>
                            <td class="text-right"><?= Helpers::formatCurrency($it['rate']) ?></td>
                        <?php endif; ?>
                        <td class="text-right"><strong><?= Helpers::formatCurrency($it['total_amount']) ?></strong></td>
                    </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>

        <div class="totals-section" style="display: flex; justify-content: space-between; gap: 20px;">
            <div style="flex: 1;">
                <strong>Amount in Words:</strong><br>
                <em><?= $amountInWords ?></em><br><br>
                <strong>Terms & Conditions:</strong><br>
                <small><?= nl2br(Helpers::sanitize($business['terms_and_conditions'] ?? "1. Goods once sold will not be taken back.\n2. Interest @ 18% p.a. will be charged if payment is delayed.")) ?></small>
            </div>
            <div>
                <table class="totals-table">
                    <tr>
                        <td>Subtotal:</td>
                        <td class="text-right"><?= Helpers::formatCurrency($invoice['subtotal']) ?></td>
                    </tr>
                    <?php if ($isGstInv): ?>
                        <tr>
                            <td>Taxable Value:</td>
                            <td class="text-right"><?= Helpers::formatCurrency($invoice['taxable_value']) ?></td>
                        </tr>
                        <?php if ($invoice['is_interstate']): ?>
                            <tr>
                                <td>Total IGST:</td>
                                <td class="text-right"><?= Helpers::formatCurrency($invoice['igst_amount']) ?></td>
                            </tr>
                        <?php else: ?>
                            <tr>
                                <td>Total CGST:</td>
                                <td class="text-right"><?= Helpers::formatCurrency($invoice['cgst_amount']) ?></td>
                            </tr>
                            <tr>
                                <td>Total SGST:</td>
                                <td class="text-right"><?= Helpers::formatCurrency($invoice['sgst_amount']) ?></td>
                            </tr>
                        <?php endif; ?>
                    <?php endif; ?>
                    <?php if ($invoice['round_off'] != 0): ?>
                        <tr>
                            <td>Round Off:</td>
                            <td class="text-right"><?= Helpers::formatCurrency($invoice['round_off']) ?></td>
                        </tr>
                    <?php endif; ?>
                    <tr class="grand-total">
                        <td>Grand Total:</td>
                        <td class="text-right"><?= Helpers::formatCurrency($invoice['grand_total']) ?></td>
                    </tr>
                </table>
            </div>
        </div>

        <div class="footer">
            <div class="qr-box">
                <img src="<?= $upiQrUrl ?>" alt="UPI QR Code" width="100" height="100"><br>
                <small>Scan to pay via UPI</small>
            </div>
            <div style="text-align: right; margin-top: 30px;">
                <strong>For <?= Helpers::sanitize($business['business_name']) ?></strong><br>
                <?php if (!empty($business['signature_image'])): ?>
                    <img src="<?= Helpers::sanitize($business['signature_image']) ?>" alt="Signature" style="max-height: 60px; margin: 6px 0;"><br>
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
