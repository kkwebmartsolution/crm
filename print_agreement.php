<?php
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/Auth.php';
Auth::guardStaffDocument();
require_once __DIR__ . '/includes/Helpers.php';

$db = Database::getConnection();
$token = trim($_GET['token'] ?? '');
$id = (int)($_GET['id'] ?? 0);

if (!empty($token)) {
    $tokStmt = $db->prepare("SELECT id, business_id FROM agreements WHERE sign_token = ?");
    $tokStmt->execute([$token]);
    $agrRow = $tokStmt->fetch();
    if ($agrRow) {
        $id = (int)$agrRow['id'];
        $businessId = (int)$agrRow['business_id'];
    } else {
        die("Invalid or expired agreement link.");
    }
} else {
    Auth::requireLogin();
    $businessId = Auth::getCurrentBusinessId();
    if ($id <= 0) {
        $latestStmt = $db->prepare("SELECT id FROM agreements WHERE business_id = ? ORDER BY id DESC LIMIT 1");
        $latestStmt->execute([$businessId]);
        $latest = $latestStmt->fetch();
        if ($latest) {
            $id = (int)$latest['id'];
        } else {
            die("Invalid Agreement ID or no agreements found.");
        }
    }
}

// Fetch Business Details
$bStmt = $db->prepare("SELECT * FROM businesses WHERE id = ?");
$bStmt->execute([$businessId]);
$business = $bStmt->fetch();

// Fetch Agreement Details
$aStmt = $db->prepare("
    SELECT a.*, 
           COALESCE(c.name, 'Client Representative') as customer_name, 
           c.company_name, c.mobile as customer_mobile, c.email as customer_email, 
           c.billing_address, c.gstin as customer_gstin, c.state as customer_state 
    FROM agreements a 
    LEFT JOIN customers c ON a.customer_id = c.id 
    WHERE a.id = ? AND a.business_id = ?
");
$aStmt->execute([$id, $businessId]);
$agreement = $aStmt->fetch();

if (!$agreement) {
    die("Agreement #{$id} not found or access denied.");
}

$clientDisplayName = !empty($agreement['company_name']) ? $agreement['company_name'] : $agreement['customer_name'];
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= Helpers::sanitize($agreement['agreement_title']) ?> - <?= Helpers::sanitize($agreement['agreement_no']) ?></title>
    <!-- Google Fonts for Modern Typography -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400&family=Cinzel:wght@700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <style>
        :root {
            --primary: #1e3a8a;
            --primary-light: #eff6ff;
            --primary-border: #bfdbfe;
            --text-dark: #0f172a;
            --text-muted: #475569;
            --border-color: #cbd5e1;
            --card-bg: #f8fafc;
        }

        * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
        }

        body { 
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
            background: #e2e8f0; 
            color: var(--text-dark); 
            margin: 0; 
            padding: 24px; 
            font-size: 13.5px; 
            line-height: 1.65; 
        }

        /* Top Bar for Screen Viewing */
        .top-action-bar {
            max-width: 900px;
            margin: 0 auto 20px auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: #ffffff;
            padding: 12px 24px;
            border-radius: 12px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.08);
            border: 1px solid #cbd5e1;
        }

        .btn {
            background: #2563eb;
            color: #ffffff;
            border: none;
            padding: 9px 20px;
            font-size: 13.5px;
            border-radius: 8px;
            cursor: pointer;
            font-weight: 600;
            text-decoration: none;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s ease;
            box-shadow: 0 2px 6px rgba(37,99,235,0.25);
        }

        .btn:hover {
            background: #1d4ed8;
            transform: translateY(-1px);
        }

        .btn-outline {
            background: #f8fafc;
            color: #334155;
            border: 1px solid #cbd5e1;
            box-shadow: none;
        }

        .btn-outline:hover {
            background: #f1f5f9;
            color: #0f172a;
        }

        .status-badge {
            display: inline-block;
            padding: 4px 12px;
            font-size: 12px;
            font-weight: 700;
            border-radius: 9999px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        .status-Draft { background: #fef3c7; color: #92400e; }
        .status-Sent { background: #e0f2fe; color: #0369a1; }
        .status-Signed { background: #dcfce7; color: #166534; }
        .status-Cancelled { background: #fee2e2; color: #991b1b; }

        /* Main Printable Paper Container */
        .agreement-box { 
            max-width: 900px; 
            margin: auto; 
            background: #ffffff; 
            padding: 50px 55px; 
            border-radius: 12px; 
            box-shadow: 0 10px 30px rgba(0,0,0,0.08); 
            position: relative; 
            border: 1px solid #e2e8f0;
        }

        /* Subtle Security Watermark */
        .watermark { 
            position: absolute; 
            top: 45%; 
            left: 50%; 
            transform: translate(-50%, -50%); 
            width: 380px; 
            opacity: 0.035; 
            pointer-events: none; 
            filter: grayscale(100%);
            z-index: 0;
        }

        /* Corporate Letterhead Banner */
        .corporate-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 20px;
            margin-bottom: 24px;
            position: relative;
            z-index: 1;
        }

        .brand-info {
            display: flex;
            align-items: center;
            gap: 16px;
        }

        .brand-logo {
            max-height: 60px;
            max-width: 140px;
            object-fit: contain;
        }

        .brand-text h1 {
            font-size: 20px;
            font-weight: 800;
            color: #0f172a;
            margin: 0 0 4px 0;
            letter-spacing: -0.3px;
        }

        .brand-text p {
            font-size: 11.5px;
            color: var(--text-muted);
            margin: 0;
            line-height: 1.4;
        }

        .agreement-ref-box {
            text-align: right;
        }

        .agreement-ref-badge {
            display: inline-block;
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 11.5px;
            font-weight: 700;
            color: #334155;
            margin-bottom: 6px;
        }

        .agreement-date-text {
            font-size: 12px;
            color: var(--text-muted);
            font-weight: 500;
        }

        /* Agreement Main Title */
        .doc-title-container {
            text-align: center;
            margin-bottom: 26px;
            position: relative;
            z-index: 1;
        }

        .doc-title { 
            font-size: 23px; 
            font-weight: 800; 
            color: #0f172a; 
            text-transform: uppercase; 
            letter-spacing: 0.5px;
            margin: 0 0 6px 0;
        }

        .doc-subtitle-bar {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
        }

        .doc-subtitle-line {
            height: 2px;
            width: 50px;
            background: #2563eb;
            display: inline-block;
        }

        .doc-subtitle-text {
            font-size: 11.5px;
            font-weight: 700;
            color: #2563eb;
            text-transform: uppercase;
            letter-spacing: 1px;
        }

        /* Parties Identification Grid */
        .parties-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
            margin-bottom: 20px;
            position: relative;
            z-index: 1;
        }

        .party-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 14px 18px;
            position: relative;
        }

        .party-card-provider {
            border-left: 4px solid #1e3a8a;
        }

        .party-card-client {
            border-left: 4px solid #2563eb;
        }

        .party-tag {
            font-size: 10.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            margin-bottom: 4px;
        }

        .party-tag-provider { color: #1e3a8a; }
        .party-tag-client { color: #2563eb; }

        .party-name {
            font-size: 14px;
            font-weight: 700;
            color: #0f172a;
            margin-bottom: 6px;
        }

        .party-meta {
            font-size: 12px;
            color: #475569;
            line-height: 1.5;
        }

        /* Formal Legal Preamble */
        .preamble-box { 
            background: #f8fafc; 
            border: 1px solid #e2e8f0; 
            padding: 14px 18px; 
            border-radius: 8px; 
            font-size: 13px;
            color: #1e293b;
            margin-bottom: 24px;
            position: relative;
            z-index: 1;
        }

        /* Document Body Content */
        .content-body { 
            position: relative;
            z-index: 1;
            margin-bottom: 30px; 
            color: #1e293b;
        }

        .content-body h2 { 
            font-size: 18px; 
            color: #0f172a; 
            margin-top: 24px; 
            border-bottom: 1.5px solid #cbd5e1; 
            padding-bottom: 6px; 
            font-weight: 700;
        }

        .content-body h3 { 
            font-size: 15px; 
            color: #0f172a; 
            margin-top: 22px; 
            margin-bottom: 10px;
            background: #f1f5f9;
            padding: 7px 14px;
            border-radius: 6px;
            border-left: 4px solid #2563eb;
            font-weight: 700;
            page-break-after: avoid;
        }

        .content-body p {
            margin: 0 0 10px 0;
            text-align: justify;
        }

        .content-body ul { 
            padding-left: 20px; 
            margin-top: 8px;
            margin-bottom: 16px;
        }

        .content-body li { 
            margin-bottom: 8px; 
            page-break-inside: avoid;
        }

        .content-body strong {
            color: #0f172a;
        }

        /* Acceptance Section & Signatures Table */
        .acceptance-section {
            page-break-inside: avoid;
            margin-top: 30px;
            position: relative;
            z-index: 1;
        }

        .acceptance-heading {
            font-size: 15px;
            font-weight: 700;
            color: #0f172a;
            background: #f1f5f9;
            padding: 7px 14px;
            border-radius: 6px;
            border-left: 4px solid #2563eb;
            margin-bottom: 8px;
            page-break-after: avoid;
        }

        .acceptance-table { 
            width: 100%; 
            border-collapse: collapse; 
            margin-top: 14px; 
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            overflow: hidden;
            page-break-inside: avoid;
        }

        .acceptance-table th, .acceptance-table td { 
            border: 1px solid #cbd5e1; 
            padding: 10px 14px; 
            text-align: left; 
            vertical-align: top; 
            font-size: 12.5px;
        }

        .acceptance-table th { 
            background: #f1f5f9; 
            font-weight: 700; 
            color: #1e293b; 
            font-size: 13px;
        }

        .sig-cell { 
            min-height: 110px; 
            height: 110px;
            position: relative; 
            vertical-align: bottom !important;
            padding-bottom: 12px !important;
        }

        .sig-container {
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
            min-height: 85px;
        }

        .sig-img { 
            max-height: 60px; 
            max-width: 160px;
            display: block; 
            margin-bottom: 4px;
            object-fit: contain;
        }

        .sig-line {
            border-top: 1px dashed #94a3b8;
            margin-top: 6px;
            padding-top: 4px;
            font-size: 11px;
            color: #64748b;
            font-weight: 600;
        }

        /* Document Security & Integrity Footer */
        .doc-footer {
            margin-top: 35px;
            border-top: 1px solid #e2e8f0;
            padding-top: 14px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            font-size: 11px;
            color: #64748b;
            position: relative;
            z-index: 1;
        }

        /* Print Media Styles */
        @page {
            size: A4 portrait;
            margin: 14mm 15mm 15mm 15mm;
        }

        @media print {
            .no-print { 
                display: none !important; 
            }
            body { 
                background: #ffffff !important; 
                padding: 0 !important; 
                font-size: 12.5px;
            }
            .agreement-box { 
                box-shadow: none !important; 
                padding: 0 !important; 
                width: 100% !important; 
                max-width: 100% !important;
                border: none !important;
            }
            .content-body h3 {
                background: #f1f5f9 !important;
                border-left: 4px solid #2563eb !important;
            }
            .acceptance-table th {
                background: #f1f5f9 !important;
            }
        }
    </style>
</head>
<body>

    <!-- On-Screen Action Bar -->
    <div class="no-print top-action-bar">
        <div style="display: flex; align-items: center; gap: 14px;">
            <a href="index.php" class="btn btn-outline" style="padding: 7px 14px;">
                <i class="fa-solid fa-arrow-left"></i> Back to Dashboard
            </a>
            <div>
                <strong style="font-size: 1.05rem; color: #0f172a;">Agreement #<?= Helpers::sanitize($agreement['agreement_no']) ?></strong>
                <span class="status-badge status-<?= Helpers::sanitize($agreement['status'] ?? 'Draft') ?>" style="margin-left: 8px;">
                    <?= Helpers::sanitize($agreement['status'] ?? 'Draft') ?>
                </span>
            </div>
        </div>
        <div style="display: flex; gap: 10px;">
            <button onclick="window.print()" class="btn">
                <i class="fa-solid fa-print"></i> Print / Download PDF
            </button>
        </div>
    </div>

    <!-- Main Printable Agreement Container -->
    <div class="agreement-box">
        <?php if (!empty($business['business_logo'])): ?>
            <img src="<?= Helpers::sanitize($business['business_logo']) ?>" class="watermark" alt="Security Watermark">
        <?php endif; ?>

        <!-- Corporate Letterhead Header -->
        <div class="corporate-header">
            <div class="brand-info">
                <?php if (!empty($business['business_logo'])): ?>
                    <img src="<?= Helpers::sanitize($business['business_logo']) ?>" class="brand-logo" alt="<?= Helpers::sanitize($business['business_name']) ?>">
                <?php endif; ?>
                <div class="brand-text">
                    <h1><?= Helpers::sanitize($business['business_name']) ?></h1>
                    <p>
                        <?= Helpers::sanitize($business['address'] ?? '') ?>
                        <?php if (!empty($business['gstin'])): ?> | <strong>GSTIN:</strong> <?= Helpers::sanitize($business['gstin']) ?><?php endif; ?><br>
                        <strong>Phone:</strong> <?= Helpers::sanitize($business['phone'] ?? '') ?> | <strong>Email:</strong> <?= Helpers::sanitize($business['email'] ?? '') ?>
                    </p>
                </div>
            </div>

            <div class="agreement-ref-box">
                <div class="agreement-ref-badge">
                    <i class="fa-solid fa-file-contract" style="color: #2563eb; margin-right: 4px;"></i>
                    <?= Helpers::sanitize($agreement['agreement_no']) ?>
                </div>
                <div class="agreement-date-text">
                    <strong>Date:</strong> <?= date('F d, Y', strtotime($agreement['agreement_date'])) ?>
                </div>
                <div style="margin-top: 4px;">
                    <span class="status-badge status-<?= Helpers::sanitize($agreement['status'] ?? 'Draft') ?>">
                        <?= Helpers::sanitize($agreement['status'] ?? 'Draft') ?>
                    </span>
                </div>
            </div>
        </div>

        <!-- Document Main Title -->
        <div class="doc-title-container">
            <div class="doc-title">
                <?= Helpers::sanitize($agreement['agreement_title']) ?>
            </div>
            <div class="doc-subtitle-bar">
                <span class="doc-subtitle-line"></span>
                <span class="doc-subtitle-text">Official Service Agreement & Contract Terms</span>
                <span class="doc-subtitle-line"></span>
            </div>
        </div>

        <!-- Parties Identification Cards -->
        <div class="parties-grid">
            <div class="party-card party-card-provider">
                <div class="party-tag party-tag-provider">
                    <i class="fa-solid fa-building-shield"></i> Service Provider
                </div>
                <div class="party-name"><?= Helpers::sanitize($business['business_name']) ?></div>
                <div class="party-meta">
                    <?= Helpers::sanitize($business['address'] ?? '') ?><br>
                    <strong>Rep:</strong> <?= Helpers::sanitize(!empty($business['authorized_person']) ? $business['authorized_person'] : 'Koushik Deka') ?> (Founder/CTO)<br>
                    <strong>Contact:</strong> <?= Helpers::sanitize($business['phone'] ?? '') ?> | <?= Helpers::sanitize($business['email'] ?? '') ?>
                </div>
            </div>

            <div class="party-card party-card-client">
                <div class="party-tag party-tag-client">
                    <i class="fa-solid fa-school"></i> Client / Institution
                </div>
                <div class="party-name"><?= Helpers::sanitize($clientDisplayName) ?></div>
                <div class="party-meta">
                    <?= !empty($agreement['billing_address']) ? Helpers::sanitize($agreement['billing_address']) : 'Institutional Campus' ?><br>
                    <strong>Rep:</strong> <?= Helpers::sanitize($agreement['customer_name']) ?> (Management)<br>
                    <strong>Contact:</strong> <?= Helpers::sanitize($agreement['customer_mobile'] ?? 'N/A') ?> | <?= Helpers::sanitize($agreement['customer_email'] ?? 'N/A') ?>
                </div>
            </div>
        </div>

        <!-- Formal Preamble Text -->
        <div class="preamble-box">
            This <?= Helpers::sanitize($agreement['agreement_title']) ?> (the <strong>"Agreement"</strong>) is executed and entered into on this <strong><?= date('F d, Y', strtotime($agreement['agreement_date'])) ?></strong>, by and between <strong><?= Helpers::sanitize($business['business_name']) ?></strong> (hereinafter referred to as the <strong>"Service Provider"</strong>), and <strong><?= Helpers::sanitize($clientDisplayName) ?></strong><?php if (!empty($agreement['billing_address'])): ?>, located at <strong><?= Helpers::sanitize($agreement['billing_address']) ?></strong><?php endif; ?> (hereinafter referred to as the <strong>"Client"</strong>).
        </div>

        <!-- Agreement Document Body -->
        <div class="content-body">
            <?= $agreement['content'] ?>
        </div>

        <!-- Section 6: Agreement and Acceptance (Rendered if not already duplicated in content body) -->
        <?php if (stripos($agreement['content'], 'Agreement and Acceptance') === false && stripos($agreement['content'], 'acceptance-table') === false): ?>
        <div class="acceptance-section">
            <div class="acceptance-heading">
                6. Agreement and Acceptance
            </div>
            <p style="margin: 0 0 10px 0; font-size: 13px; color: #334155;">
                By signing below, both parties acknowledge that they have read, fully understood, and unconditionally agreed to be bound by the terms, commercial commitments, and specifications outlined in this Agreement.
            </p>

            <table class="acceptance-table">
                <thead>
                    <tr>
                        <th style="width: 50%;">
                            <i class="fa-solid fa-signature" style="color: #1e3a8a; margin-right: 5px;"></i>
                            For <?= Helpers::sanitize($business['business_name']) ?> (Service Provider)
                        </th>
                        <th style="width: 50%;">
                            <i class="fa-solid fa-pen-nib" style="color: #2563eb; margin-right: 5px;"></i>
                            For <?= Helpers::sanitize($clientDisplayName) ?> (Client)
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td><strong>Authorized Name:</strong> <?= Helpers::sanitize(!empty($business['authorized_person']) ? $business['authorized_person'] : 'Koushik Deka') ?></td>
                        <td><strong>Authorized Name:</strong> <?= Helpers::sanitize(!empty($agreement['signed_by_name']) ? $agreement['signed_by_name'] : $agreement['customer_name']) ?></td>
                    </tr>
                    <tr>
                        <td><strong>Phone:</strong> <?= Helpers::sanitize(!empty($business['phone']) ? $business['phone'] : '7575952432') ?></td>
                        <td><strong>Phone:</strong> <?= Helpers::sanitize($agreement['customer_mobile'] ?? 'N/A') ?></td>
                    </tr>
                    <tr>
                        <td><strong>Designation:</strong> Founder/CTO</td>
                        <td><strong>Designation:</strong> <?= Helpers::sanitize(!empty($agreement['signed_by_designation']) ? $agreement['signed_by_designation'] : 'Management / Authorized Signatory') ?></td>
                    </tr>
                    <tr>
                        <td><strong>Email:</strong> <?= Helpers::sanitize(!empty($business['email']) ? $business['email'] : 'support@kkwebmart.com') ?></td>
                        <td><strong>Email:</strong> <?= Helpers::sanitize($agreement['customer_email'] ?? 'N/A') ?></td>
                    </tr>
                    <tr>
                        <td><strong>DLT Sender Header:</strong> <?= Helpers::sanitize(!empty($business['sms_header']) ? $business['sms_header'] : 'KKWMRT') ?></td>
                        <td><strong>Aadhaar KYC:</strong> <?= ($agreement['aadhaar_status'] === 'Verified') ? '<span style="color:#166534; font-weight:700;">✓ Verified (' . Helpers::sanitize($agreement['aadhaar_number']) . ')</span>' : '<span style="color:#64748b;">Pending Aadhaar Verification</span>' ?></td>
                    </tr>
                    <tr>
                        <td class="sig-cell">
                            <div class="sig-container">
                                <?php if (!empty($business['signature_image'])): ?>
                                    <img src="<?= Helpers::sanitize($business['signature_image']) ?>" class="sig-img" alt="Authorized Signature">
                                <?php endif; ?>
                                <div class="sig-line">Authorized Signatory & Official Stamp</div>
                            </div>
                        </td>
                        <td class="sig-cell">
                            <div class="sig-container">
                                <?php if (!empty($agreement['client_signature_image']) && $agreement['aadhaar_status'] === 'Verified'): ?>
                                    <div style="margin-bottom: 4px;">
                                        <img src="<?= Helpers::sanitize($agreement['client_signature_image']) ?>" class="sig-img" alt="Client Digital Signature" style="max-height: 55px;">
                                        <div style="font-size: 10px; color: #166534; font-weight: 700; display: flex; align-items: center; gap: 4px; margin-top: 2px;">
                                            <i class="fa-solid fa-shield-check"></i> Aadhaar Verified & Digitally Signed
                                        </div>
                                        <div style="font-size: 9px; color: #047857; font-weight: 600; margin-top: 1px;">
                                            Aadhaar: <?= Helpers::sanitize($agreement['aadhaar_number']) ?> (UIDAI Aadhaar Verified)
                                        </div>
                                        <?php if (!empty($agreement['aadhaar_ref_id'])): ?>
                                            <div style="font-size: 8.5px; color: #475569; font-family: monospace;">
                                                Ref ID: <?= Helpers::sanitize($agreement['aadhaar_ref_id']) ?>
                                            </div>
                                        <?php endif; ?>
                                        <div style="font-size: 9px; color: #64748b; margin-top: 1px;">
                                            <?= !empty($agreement['signed_at']) ? date('d/m/Y h:i A', strtotime($agreement['signed_at'])) : '' ?>
                                            <?= !empty($agreement['signed_by_ip']) ? ' • IP: ' . Helpers::sanitize($agreement['signed_by_ip']) : '' ?>
                                        </div>
                                    </div>
                                <?php elseif (!empty($agreement['client_signature_image'])): ?>
                                    <div style="margin-bottom: 4px;">
                                        <img src="<?= Helpers::sanitize($agreement['client_signature_image']) ?>" class="sig-img" alt="Client Digital Signature" style="max-height: 50px; opacity: 0.7;">
                                        <div style="font-size: 9.5px; color: #b45309; font-weight: 700; display: flex; align-items: center; gap: 4px; margin-top: 2px;">
                                            <i class="fa-solid fa-triangle-exclamation"></i> Signature Pending Aadhaar Verification
                                        </div>
                                    </div>
                                <?php else: ?>
                                    <div style="height: 50px;"></div>
                                <?php endif; ?>
                                <div class="sig-line">Authorized Signatory & Official Stamp</div>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td><strong>Date:</strong> <?= date('d/m/Y', strtotime($agreement['agreement_date'])) ?></td>
                        <td><strong>Date:</strong> <?= !empty($agreement['signed_at']) ? date('d/m/Y', strtotime($agreement['signed_at'])) : '____ / ____ / ________' ?></td>
                    </tr>
                </tbody>
            </table>
        </div>
        <?php endif; ?>

        <!-- Document Security Footer -->
        <div class="doc-footer">
            <div>
                <i class="fa-solid fa-shield-halved" style="color: #2563eb; margin-right: 4px;"></i>
                Confidential & Proprietary • <?= Helpers::sanitize($agreement['agreement_title']) ?>
            </div>
            <div>
                <?= Helpers::sanitize($business['business_name']) ?>
            </div>
            <div>
                Ref: <strong><?= Helpers::sanitize($agreement['agreement_no']) ?></strong>
            </div>
        </div>
    </div>

</body>
</html>
