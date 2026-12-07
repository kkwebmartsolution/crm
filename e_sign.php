<?php
/**
 * Public Client Digital Signature (E-Sign) Portal
 * Allows clients to review, electronically sign, and execute their School ERP Agreement
 */

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/Helpers.php';

$token = trim($_GET['token'] ?? '');
$db = Database::getConnection();

if (empty($token)) {
    die("<h3>Invalid Access</h3><p>Digital signature token is missing. Please check your link or contact support.</p>");
}

// Fetch Agreement by secure sign_token
$stmt = $db->prepare("
    SELECT a.*, 
           COALESCE(c.name, 'Client Representative') as customer_name,
           c.company_name, c.mobile as customer_mobile, c.email as customer_email,
           c.billing_address, c.gstin as customer_gstin, c.state as customer_state
    FROM agreements a
    LEFT JOIN customers c ON a.customer_id = c.id
    WHERE a.sign_token = ?
    LIMIT 1
");
$stmt->execute([$token]);
$agreement = $stmt->fetch();

if (!$agreement) {
    die("<h3>Agreement Not Found</h3><p>This signature link is invalid, expired, or has already been fulfilled.</p>");
}

// Fetch Business Details
$bStmt = $db->prepare("SELECT * FROM businesses WHERE id = ?");
$bStmt->execute([$agreement['business_id']]);
$business = $bStmt->fetch();

$clientDisplayName = !empty($agreement['company_name']) ? $agreement['company_name'] : $agreement['customer_name'];
$isAlreadySigned = ($agreement['status'] === 'Signed' || !empty($agreement['signed_at']));
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>E-Sign Agreement: <?= Helpers::sanitize($agreement['agreement_title']) ?> (<?= Helpers::sanitize($agreement['agreement_no']) ?>)</title>
    <!-- Modern Typography -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <style>
        :root {
            --primary: #1e3a8a;
            --primary-accent: #2563eb;
            --success: #166534;
            --text-dark: #0f172a;
            --text-muted: #475569;
            --bg-page: #f1f5f9;
        }

        * { box-sizing: border-box; }

        body {
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
            background: var(--bg-page);
            color: var(--text-dark);
            margin: 0;
            padding: 20px 14px;
            font-size: 14px;
            line-height: 1.65;
        }

        .container {
            max-width: 920px;
            margin: 0 auto;
        }

        /* Top Header */
        .portal-header {
            background: #ffffff;
            border-radius: 14px;
            padding: 20px 26px;
            margin-bottom: 20px;
            box-shadow: 0 4px 16px rgba(0,0,0,0.06);
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 14px;
            border: 1px solid #e2e8f0;
        }

        .portal-brand {
            display: flex;
            align-items: center;
            gap: 14px;
        }

        .portal-brand img {
            max-height: 52px;
            max-width: 120px;
            object-fit: contain;
        }

        .portal-brand h1 {
            font-size: 1.15rem;
            margin: 0;
            color: #0f172a;
            font-weight: 800;
        }

        .portal-brand p {
            margin: 2px 0 0 0;
            font-size: 0.8rem;
            color: var(--text-muted);
        }

        .badge-secure {
            background: #ecfdf5;
            color: #065f46;
            border: 1px solid #a7f3d0;
            padding: 6px 14px;
            border-radius: 9999px;
            font-size: 0.8rem;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }

        /* Main Document Card */
        .doc-card {
            background: #ffffff;
            border-radius: 14px;
            padding: 36px 42px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.06);
            border: 1px solid #e2e8f0;
            margin-bottom: 24px;
            position: relative;
        }

        .doc-header-banner {
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 20px;
            margin-bottom: 24px;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            flex-wrap: wrap;
            gap: 12px;
        }

        .doc-title {
            font-size: 1.5rem;
            font-weight: 800;
            color: #0f172a;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            margin: 0 0 6px 0;
        }

        .doc-meta-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 10px;
            padding: 16px 20px;
            margin-bottom: 24px;
        }

        .doc-content h2 {
            font-size: 1.15rem;
            color: var(--primary);
            border-bottom: 1.5px solid #cbd5e1;
            padding-bottom: 6px;
            margin-top: 24px;
        }

        .doc-content h3 {
            font-size: 1rem;
            color: #0f172a;
            background: #f1f5f9;
            padding: 8px 14px;
            border-radius: 6px;
            border-left: 4px solid var(--primary-accent);
            margin-top: 22px;
            margin-bottom: 12px;
            font-weight: 700;
        }

        .doc-content ul {
            padding-left: 20px;
            margin-bottom: 16px;
        }

        .doc-content li {
            margin-bottom: 8px;
        }

        .doc-content strong {
            color: #0f172a;
        }

        /* Digital Signature Panel */
        .signing-box {
            background: linear-gradient(135deg, #ffffff 0%, #f8fafc 100%);
            border: 2px solid #2563eb;
            border-radius: 14px;
            padding: 28px 32px;
            margin-top: 30px;
            box-shadow: 0 8px 24px rgba(37,99,235,0.08);
        }

        .signing-box h3 {
            margin: 0 0 6px 0;
            color: #0f172a;
            font-size: 1.25rem;
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .signing-desc {
            color: #475569;
            font-size: 0.9rem;
            margin: 0 0 20px 0;
        }

        .canvas-wrapper {
            background: #ffffff;
            border: 2px dashed #94a3b8;
            border-radius: 10px;
            position: relative;
            margin-bottom: 16px;
            touch-action: none;
            overflow: hidden;
            box-shadow: inset 0 2px 4px rgba(0,0,0,0.03);
        }

        canvas {
            display: block;
            width: 100%;
            height: 180px;
            cursor: crosshair;
        }

        .canvas-placeholder {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            color: #94a3b8;
            font-size: 0.9rem;
            font-weight: 500;
            pointer-events: none;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .canvas-toolbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 20px;
        }

        .btn-clear {
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            color: #475569;
            padding: 6px 14px;
            border-radius: 6px;
            cursor: pointer;
            font-size: 0.85rem;
            font-weight: 600;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            transition: all 0.2s;
        }

        .btn-clear:hover {
            background: #e2e8f0;
            color: #0f172a;
        }

        .form-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
            margin-bottom: 18px;
        }

        .form-group label {
            display: block;
            font-weight: 600;
            font-size: 0.88rem;
            margin-bottom: 6px;
            color: #1e293b;
        }

        .form-control {
            width: 100%;
            padding: 10px 14px;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            font-size: 0.95rem;
            font-family: inherit;
            color: #0f172a;
            transition: border-color 0.2s;
        }

        .form-control:focus {
            outline: none;
            border-color: #2563eb;
            box-shadow: 0 0 0 3px rgba(37,99,235,0.15);
        }

        .consent-box {
            background: #f8fafc;
            border: 1px solid #cbd5e1;
            padding: 14px 18px;
            border-radius: 8px;
            margin-bottom: 24px;
            display: flex;
            align-items: flex-start;
            gap: 12px;
            font-size: 0.88rem;
            color: #334155;
        }

        .consent-box input[type="checkbox"] {
            margin-top: 3px;
            width: 18px;
            height: 18px;
            cursor: pointer;
        }

        .btn-submit-sign {
            background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
            color: #ffffff;
            border: none;
            padding: 14px 36px;
            border-radius: 10px;
            font-size: 1.05rem;
            font-weight: 700;
            cursor: pointer;
            width: 100%;
            box-shadow: 0 4px 16px rgba(37,99,235,0.3);
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
            transition: all 0.2s;
        }

        .btn-submit-sign:hover {
            opacity: 0.95;
            transform: translateY(-1px);
        }

        @keyframes pulse {
            0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.4); }
            70% { transform: scale(1.02); box-shadow: 0 0 0 8px rgba(22, 163, 74, 0); }
            100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(22, 163, 74, 0); }
        }

        .btn-submit-sign:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(37,99,235,0.4);
        }

        .btn-submit-sign:disabled {
            opacity: 0.6;
            cursor: not-allowed;
            transform: none;
        }

        /* 2-Step Stepper Styles */
        .esign-stepper {
            display: flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 24px;
            padding-bottom: 18px;
            border-bottom: 1px solid #e2e8f0;
        }

        .step-item {
            display: flex;
            align-items: center;
            gap: 10px;
            cursor: default;
            user-select: none;
        }

        .step-item.clickable {
            cursor: pointer;
        }

        .step-circle {
            width: 38px;
            height: 38px;
            border-radius: 50%;
            background: #f1f5f9;
            color: #64748b;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 800;
            font-size: 0.95rem;
            border: 2px solid #cbd5e1;
            transition: all 0.3s;
        }

        .step-item.active .step-circle {
            background: #2563eb;
            color: #ffffff;
            border-color: #2563eb;
            box-shadow: 0 0 0 4px rgba(37,99,235,0.18);
        }

        .step-item.completed .step-circle {
            background: #16a34a;
            color: #ffffff;
            border-color: #16a34a;
        }

        .step-label {
            font-size: 0.92rem;
            font-weight: 700;
            color: #64748b;
        }

        .step-item.active .step-label {
            color: #1e3a8a;
        }

        .step-item.completed .step-label {
            color: #166534;
        }

        .step-divider {
            flex: 1;
            max-width: 90px;
            height: 3px;
            background: #e2e8f0;
            margin: 0 16px;
            border-radius: 2px;
            transition: background 0.3s;
        }

        .step-divider.active {
            background: #16a34a;
        }

        /* Success & Already Signed View */
        .signed-cert-card {
            background: #ffffff;
            border-radius: 14px;
            padding: 40px;
            text-align: center;
            border: 2px solid #22c55e;
            box-shadow: 0 6px 24px rgba(34,197,94,0.15);
            margin-bottom: 24px;
        }

        .signed-icon {
            width: 70px;
            height: 70px;
            border-radius: 50%;
            background: #dcfce7;
            color: #166534;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 2rem;
            margin-bottom: 16px;
        }

        .signed-details {
            max-width: 500px;
            margin: 20px auto;
            text-align: left;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 16px 20px;
            font-size: 0.9rem;
        }

        .sig-preview-img {
            max-height: 70px;
            display: block;
            margin: 10px 0;
            border-bottom: 1px dashed #cbd5e1;
            padding-bottom: 6px;
        }

        .btn-view-pdf {
            background: #0f172a;
            color: #ffffff;
            text-decoration: none;
            padding: 12px 28px;
            border-radius: 8px;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            margin-top: 16px;
        }

        @media (max-width: 640px) {
            .doc-card { padding: 24px 18px; }
            .doc-meta-grid { grid-template-columns: 1fr; }
            .form-grid { grid-template-columns: 1fr; }
            .signing-box { padding: 20px 16px; }
        }
    </style>
</head>
<body>

<div class="container">

    <!-- Top Portal Header -->
    <div class="portal-header">
        <div class="portal-brand">
            <?php if (!empty($business['business_logo'])): ?>
                <img src="<?= Helpers::sanitize($business['business_logo']) ?>" alt="<?= Helpers::sanitize($business['business_name']) ?>">
            <?php endif; ?>
            <div>
                <h1><?= Helpers::sanitize($business['business_name']) ?></h1>
                <p>Digital E-Signature Portal & Client Execution System</p>
            </div>
        </div>

        <div class="badge-secure">
            <i class="fa-solid fa-lock"></i> 256-Bit Encrypted E-Sign Link
        </div>
    </div>

    <!-- If Agreement Already Signed Banner -->
    <?php if ($isAlreadySigned): ?>
    <div class="signed-cert-card">
        <div class="signed-icon">
            <i class="fa-solid fa-circle-check"></i>
        </div>
        <h2 style="margin: 0 0 8px 0; color: #166534;">✓ Agreement Digitally Signed & Aadhaar Verified!</h2>
        <p style="color: #475569; margin: 0 0 16px 0;">This agreement has been legally executed via verified electronic signature and real-time Aadhaar e-KYC.</p>

        <div class="signed-details">
            <div style="margin-bottom: 6px;"><strong>Agreement #:</strong> <?= Helpers::sanitize($agreement['agreement_no']) ?></div>
            <div style="margin-bottom: 6px;"><strong>Signer Name:</strong> <?= Helpers::sanitize(!empty($agreement['signed_by_name']) ? $agreement['signed_by_name'] : $clientDisplayName) ?> (<?= Helpers::sanitize(!empty($agreement['signed_by_designation']) ? $agreement['signed_by_designation'] : 'Authorized Signatory') ?>)</div>
            <div style="margin-bottom: 6px;"><strong>Aadhaar KYC:</strong> <span style="color: #166534; font-weight: 700;">✓ Verified via UIDAI Aadhaar e-KYC</span> (<?= Helpers::sanitize(!empty($agreement['aadhaar_number']) ? $agreement['aadhaar_number'] : 'XXXX-XXXX-XXXX') ?>)</div>
            <?php if (!empty($agreement['aadhaar_ref_id'])): ?>
                <div style="margin-bottom: 6px;"><strong>UIDAI Transaction Ref:</strong> <span style="font-family: monospace; font-size: 0.84rem; background: #e2e8f0; padding: 2px 6px; border-radius: 4px;"><?= Helpers::sanitize($agreement['aadhaar_ref_id']) ?></span></div>
            <?php endif; ?>
            <div style="margin-bottom: 6px;"><strong>Execution Timestamp:</strong> <?= !empty($agreement['signed_at']) ? date('d/m/Y h:i A', strtotime($agreement['signed_at'])) : 'Completed' ?></div>
            <?php if (!empty($agreement['signed_by_ip'])): ?>
                <div style="margin-bottom: 8px;"><strong>Verified Signer IP:</strong> <?= Helpers::sanitize($agreement['signed_by_ip']) ?></div>
            <?php endif; ?>
            <?php if (!empty($agreement['client_signature_image'])): ?>
                <div><strong>Digital Signature Record:</strong></div>
                <img src="<?= Helpers::sanitize($agreement['client_signature_image']) ?>" class="sig-preview-img" alt="Digital Signature">
            <?php endif; ?>
        </div>

        <a href="print_agreement.php?id=<?= $agreement['id'] ?>&token=<?= urlencode($agreement['sign_token']) ?>" target="_blank" class="btn-view-pdf">
            <i class="fa-solid fa-file-pdf"></i> View & Print Signed Agreement (PDF)
        </a>
    </div>
    <?php endif; ?>

    <!-- Document Content Card -->
    <div class="doc-card">
        <div class="doc-header-banner">
            <div>
                <div class="doc-title"><?= Helpers::sanitize($agreement['agreement_title']) ?></div>
                <div style="color: #64748b; font-size: 0.9rem;">Ref: <strong><?= Helpers::sanitize($agreement['agreement_no']) ?></strong> &bull; Date: <strong><?= date('F d, Y', strtotime($agreement['agreement_date'])) ?></strong></div>
            </div>
            <div>
                <span style="background: <?= $isAlreadySigned ? '#dcfce7' : '#eff6ff' ?>; color: <?= $isAlreadySigned ? '#166534' : '#1e40af' ?>; padding: 6px 14px; border-radius: 20px; font-weight: 700; font-size: 0.85rem; border: 1px solid <?= $isAlreadySigned ? '#86efac' : '#bfdbfe' ?>;">
                    <i class="fa-solid <?= $isAlreadySigned ? 'fa-check-double' : 'fa-pen' ?>"></i> Status: <?= Helpers::sanitize($agreement['status']) ?>
                </span>
            </div>
        </div>

        <div class="doc-meta-grid">
            <div>
                <span style="font-size: 0.75rem; font-weight: 800; color: #2563eb; text-transform: uppercase;">Service Provider</span><br>
                <strong style="font-size: 1rem; color: #0f172a;"><?= Helpers::sanitize($business['business_name']) ?></strong><br>
                <span style="font-size: 0.85rem; color: #475569;">
                    <?= Helpers::sanitize($business['address'] ?? '') ?><br>
                    Phone: <?= Helpers::sanitize($business['phone'] ?? '') ?>
                </span>
            </div>
            <div>
                <span style="font-size: 0.75rem; font-weight: 800; color: #166534; text-transform: uppercase;">Client / Institution</span><br>
                <strong style="font-size: 1rem; color: #0f172a;"><?= Helpers::sanitize($clientDisplayName) ?></strong><br>
                <span style="font-size: 0.85rem; color: #475569;">
                    <?= !empty($agreement['billing_address']) ? Helpers::sanitize($agreement['billing_address']) : 'Institution Campus' ?><br>
                    Authorized Rep: <?= Helpers::sanitize($agreement['customer_name']) ?>
                </span>
            </div>
        </div>

        <!-- Agreement Body -->
        <div class="doc-content">
            <?= $agreement['content'] ?>
        </div>

        <!-- Section 6: Interactive 2-Step Digital Signature & Aadhaar Verification -->
        <?php if (!$isAlreadySigned): ?>
        <div class="signing-box" id="sign-section">
            
            <!-- 2-Step Stepper Navigation -->
            <div class="esign-stepper">
                <div class="step-item active clickable" id="step-nav-1" onclick="goToStep(1)">
                    <div class="step-circle" id="step-num-1">1</div>
                    <div class="step-label">Digital Signature</div>
                </div>
                <div class="step-divider" id="step-nav-divider"></div>
                <div class="step-item" id="step-nav-2" onclick="goToStep(2)">
                    <div class="step-circle" id="step-num-2">2</div>
                    <div class="step-label">Aadhaar Verification</div>
                </div>
            </div>

            <!-- STEP 1: Draw Signature Form -->
            <div id="step-container-1">
                <h3 style="margin-top: 0;"><i class="fa-solid fa-signature" style="color: #2563eb;"></i> Step 1: Draw Digital Signature</h3>
                <p class="signing-desc">
                    Enter your legal signer details and draw your electronic signature in the box below.
                </p>

                <div class="form-grid">
                    <div class="form-group">
                        <label>Signer Full Legal Name *</label>
                        <input type="text" id="signer-name" class="form-control" value="<?= Helpers::sanitize($agreement['customer_name']) ?>" required placeholder="Enter your full legal name">
                    </div>
                    <div class="form-group">
                        <label>Title / Designation *</label>
                        <input type="text" id="signer-designation" class="form-control" value="Management / Director" required placeholder="e.g. Principal, Director, Chairman">
                    </div>
                </div>

                <label style="display: block; font-weight: 600; font-size: 0.88rem; margin-bottom: 6px; color: #1e293b;">
                    Draw Signature * <span style="font-weight: 400; color: #64748b; font-size: 0.8rem;">(Draw with your finger on mobile/tablet or mouse on computer)</span>
                </label>

                <div class="canvas-wrapper">
                    <canvas id="sig-canvas"></canvas>
                    <div class="canvas-placeholder" id="canvas-hint">
                        <i class="fa-solid fa-pen-nib"></i> Sign Here with Finger or Mouse
                    </div>
                </div>

                <div class="canvas-toolbar">
                    <button type="button" class="btn-clear" onclick="clearSignature()">
                        <i class="fa-solid fa-rotate-left"></i> Clear & Redraw
                    </button>
                    <span style="font-size: 0.8rem; color: #64748b;">
                        <i class="fa-solid fa-shield"></i> Legally binding electronic signature under IT Act, 2000
                    </span>
                </div>

                <div class="consent-box">
                    <input type="checkbox" id="consent-check" required>
                    <label for="consent-check" style="cursor: pointer;">
                        I confirm that I am authorized to execute contracts on behalf of <strong><?= Helpers::sanitize($clientDisplayName) ?></strong> and agree that my electronic signature constitutes a legally binding acceptance of this Agreement.
                    </label>
                </div>

                <div id="status-alert-1" style="display: none; padding: 14px 18px; border-radius: 8px; margin-bottom: 18px; font-weight: 600; line-height: 1.45;"></div>

                <button type="button" class="btn-submit-sign" onclick="validateStep1AndProceed()">
                    Next: Verify by Aadhaar <i class="fa-solid fa-arrow-right" style="margin-left: 6px;"></i>
                </button>
            </div>

            <!-- STEP 2: Aadhaar OTP Verification -->
            <div id="step-container-2" style="display: none;">
                <h3 style="margin-top: 0;"><i class="fa-solid fa-id-card" style="color: #16a34a;"></i> Step 2: Aadhaar Identity Verification</h3>
                <p class="signing-desc">
                    Under Information Technology Act 2000 & UIDAI guidelines, enter your 12-digit Aadhaar number to receive and verify the OTP.
                </p>

                <!-- Signature summary review card -->
                <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 14px 18px; margin-bottom: 22px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
                    <div style="display: flex; align-items: center; gap: 14px;">
                        <img id="sig-preview-thumb" src="" alt="Signature Preview" style="height: 48px; max-width: 150px; object-fit: contain; background: white; border: 1px solid #cbd5e1; border-radius: 6px; padding: 2px;">
                        <div>
                            <span style="font-size: 0.75rem; color: #16a34a; font-weight: 800; text-transform: uppercase;">
                                <i class="fa-solid fa-circle-check"></i> Signature Captured
                            </span><br>
                            <strong id="preview-signer-info" style="font-size: 0.95rem; color: #0f172a;"></strong>
                        </div>
                    </div>
                    <button type="button" onclick="goToStep(1)" class="btn-clear" style="padding: 8px 14px; font-size: 0.82rem;">
                        <i class="fa-solid fa-pen"></i> Edit Signature
                    </button>
                </div>

                <!-- Aadhaar Card Box -->
                <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 14px; padding: 22px; margin-bottom: 24px; box-shadow: 0 4px 12px rgba(22, 101, 52, 0.05);">
                    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
                        <label style="margin: 0; font-weight: 700; color: #166534; font-size: 0.98rem; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-id-card" style="font-size: 1.2rem; color: #15803d;"></i>
                            Signer Aadhaar Number *
                        </label>
                        <span style="font-size: 0.75rem; background: #16a34a; color: white; padding: 4px 12px; border-radius: 20px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px;">
                            <i class="fa-solid fa-shield-halved"></i> UIDAI Verified OTP
                        </span>
                    </div>

                    <!-- Aadhaar Input & Send OTP Action Row -->
                    <div style="display: flex; gap: 10px; align-items: stretch; flex-wrap: wrap; max-width: 600px;">
                        <div style="position: relative; flex: 1; min-width: 240px;">
                            <input type="text" id="signer-aadhaar" class="form-control" 
                                   placeholder="XXXX XXXX XXXX" 
                                   maxlength="14" 
                                   style="font-family: monospace; font-size: 1.25rem; letter-spacing: 2px; font-weight: 700; color: #0f172a; background: #ffffff; padding: 12px 16px; height: 50px;"
                                   oninput="formatAadhaarInput(this)">
                        </div>
                        <button type="button" id="btn-send-otp" onclick="requestAadhaarOtp()" style="background: #16a34a; color: white; border: none; padding: 0 22px; border-radius: 8px; font-weight: 700; font-size: 0.92rem; display: inline-flex; align-items: center; gap: 8px; cursor: pointer; transition: all 0.2s; height: 50px; white-space: nowrap; box-shadow: 0 2px 6px rgba(22, 163, 74, 0.25);">
                            <i class="fa-solid fa-paper-plane"></i> Send Aadhaar OTP
                        </button>
                        <button type="button" id="btn-change-aadhaar" onclick="resetAadhaarInput()" style="display: none; background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; padding: 0 14px; border-radius: 8px; font-weight: 600; font-size: 0.85rem; cursor: pointer; height: 50px;">
                            <i class="fa-solid fa-pen-to-square"></i> Change
                        </button>
                    </div>

                    <!-- OTP Input Box (Revealed when OTP is dispatched) -->
                    <div id="otp-container" style="display: none; margin-top: 18px; background: #ffffff; border: 1.5px solid #22c55e; border-radius: 10px; padding: 18px; box-shadow: 0 4px 14px rgba(34, 197, 94, 0.12);">
                        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
                            <label style="display: block; font-weight: 700; font-size: 0.92rem; color: #166534; margin: 0;">
                                <i class="fa-solid fa-key" style="color: #16a34a;"></i> Enter 6-Digit OTP sent to your registered mobile:
                            </label>
                            <span id="otp-timer" style="font-size: 0.82rem; font-weight: 700; color: #ea580c; background: #fff7ed; padding: 3px 10px; border-radius: 6px; border: 1px solid #fed7aa;"></span>
                        </div>
                        <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap;">
                            <input type="text" id="signer-otp" class="form-control" placeholder="______" maxlength="6" 
                                   style="font-family: monospace; font-size: 1.4rem; letter-spacing: 6px; font-weight: 800; max-width: 190px; text-align: center; height: 48px; border: 2px solid #86efac; color: #0f172a; background: #f0fdf4;"
                                   oninput="this.value = this.value.replace(/\D/g, '').substring(0, 6)">
                            <button type="button" id="btn-resend-otp" onclick="requestAadhaarOtp(true)" disabled style="background: #f1f5f9; color: #94a3b8; border: 1px solid #cbd5e1; padding: 0 16px; border-radius: 8px; font-weight: 600; font-size: 0.85rem; height: 48px; cursor: not-allowed; transition: all 0.2s;">
                                <i class="fa-solid fa-rotate-right"></i> Resend OTP
                            </button>
                        </div>
                        <small style="color: #475569; font-size: 0.82rem; display: block; margin-top: 8px;">
                            <i class="fa-solid fa-circle-check" style="color: #16a34a;"></i> OTP was dispatched by UIDAI to the mobile phone linked with your Aadhaar number.
                        </small>
                    </div>

                    <small style="display: block; margin-top: 12px; color: #15803d; font-size: 0.82rem; line-height: 1.45;">
                        <i class="fa-solid fa-circle-info"></i> <strong>Legal Compliance Notice:</strong> Under IT Act 2000 & UIDAI regulations, digital signature execution requires real-time identity verification. The digital signature is certified and recorded upon successful Aadhaar OTP verification.
                    </small>
                </div>

                <div id="status-alert-2" style="display: none; padding: 14px 18px; border-radius: 8px; margin-bottom: 18px; font-weight: 600; line-height: 1.45;"></div>

                <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap;">
                    <button type="button" onclick="goToStep(1)" class="btn-clear" style="padding: 14px 20px; font-size: 0.95rem; font-weight: 700; height: 50px;">
                        <i class="fa-solid fa-arrow-left"></i> Back to Signature
                    </button>
                    <button type="button" id="btn-submit" onclick="submitEsign()" class="btn-submit-sign" style="flex: 1; min-width: 220px; background: #16a34a; box-shadow: 0 4px 16px rgba(22, 163, 74, 0.3);">
                        <i class="fa-solid fa-shield-check"></i> Verify by Aadhaar
                    </button>
                </div>
            </div>
        </div>
        <?php endif; ?>

    </div>

</div>

<script>
const canvas = document.getElementById('sig-canvas');
const hint = document.getElementById('canvas-hint');
let ctx = null;
let isDrawing = false;
let hasDrawn = false;
let otpSent = false;
let currentStep = 1;
let currentOrderId = '<?= !empty($agreement['aadhaar_data']) ? (json_decode($agreement['aadhaar_data'], true)['orderid'] ?? '') : '' ?>';
let currentReqId = '<?= Helpers::sanitize($agreement['aadhaar_ref_id'] ?? '') ?>';
let capturedSigData = '';
let countdownTimer = null;
let countdownSeconds = 60;

function formatAadhaarInput(el) {
    let val = el.value.replace(/\D/g, '').substring(0, 12);
    let parts = [];
    for (let i = 0; i < val.length; i += 4) {
        parts.push(val.substring(i, i + 4));
    }
    el.value = parts.join(' ');
}

if (canvas) {
    ctx = canvas.getContext('2d');

    function resizeCanvas() {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#0f172a';
    }

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    function getCoords(e) {
        const rect = canvas.getBoundingClientRect();
        if (e.touches && e.touches.length > 0) {
            return {
                x: e.touches[0].clientX - rect.left,
                y: e.touches[0].clientY - rect.top
            };
        }
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
    }

    function startDrawing(e) {
        isDrawing = true;
        hasDrawn = true;
        if (hint) hint.style.display = 'none';
        const coords = getCoords(e);
        ctx.beginPath();
        ctx.moveTo(coords.x, coords.y);
    }

    function draw(e) {
        if (!isDrawing) return;
        e.preventDefault();
        const coords = getCoords(e);
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
    }

    function stopDrawing() {
        isDrawing = false;
    }

    // Mouse events
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    window.addEventListener('mouseup', stopDrawing);

    // Touch events for smartphone/tablet
    canvas.addEventListener('touchstart', startDrawing, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    window.addEventListener('touchend', stopDrawing);
}

function clearSignature() {
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasDrawn = false;
    capturedSigData = '';
    if (hint) hint.style.display = 'flex';
}

// 2-Step Navigation
function goToStep(step) {
    if (step === 2) {
        if (!validateStep1()) return;
    }
    currentStep = step;

    const step1El = document.getElementById('step-container-1');
    const step2El = document.getElementById('step-container-2');
    const nav1 = document.getElementById('step-nav-1');
    const nav2 = document.getElementById('step-nav-2');
    const divider = document.getElementById('step-nav-divider');

    if (step === 1) {
        if (step1El) step1El.style.display = 'block';
        if (step2El) step2El.style.display = 'none';
        if (nav1) nav1.className = 'step-item active clickable';
        if (nav2) nav2.className = 'step-item clickable';
        if (divider) divider.className = 'step-divider';
    } else {
        if (step1El) step1El.style.display = 'none';
        if (step2El) step2El.style.display = 'block';
        if (nav1) nav1.className = 'step-item completed clickable';
        if (nav2) nav2.className = 'step-item active clickable';
        if (divider) divider.className = 'step-divider active';

        // Update signature review badge
        const thumb = document.getElementById('sig-preview-thumb');
        if (thumb && capturedSigData) thumb.src = capturedSigData;
        const info = document.getElementById('preview-signer-info');
        const signerName = document.getElementById('signer-name')?.value.trim() || '';
        const signerDesig = document.getElementById('signer-designation')?.value.trim() || '';
        if (info) info.textContent = `${signerName} (${signerDesig})`;

        // Focus Aadhaar input
        const aadhaarInput = document.getElementById('signer-aadhaar');
        if (aadhaarInput && !aadhaarInput.value) {
            setTimeout(() => aadhaarInput.focus(), 100);
        }
    }
    window.scrollTo({ top: document.getElementById('sign-section')?.offsetTop - 40, behavior: 'smooth' });
}

function validateStep1() {
    const signerName = document.getElementById('signer-name')?.value.trim();
    const signerDesignation = document.getElementById('signer-designation')?.value.trim();
    const consent = document.getElementById('consent-check')?.checked;

    if (!signerName) {
        showAlert('Please enter your full legal name.', 'error', 1);
        document.getElementById('signer-name')?.focus();
        return false;
    }
    if (!signerDesignation) {
        showAlert('Please enter your title / designation.', 'error', 1);
        document.getElementById('signer-designation')?.focus();
        return false;
    }
    if (!hasDrawn) {
        showAlert('Please draw your digital signature on the signature pad.', 'error', 1);
        return false;
    }
    if (!consent) {
        showAlert('Please check the authorization and agreement consent checkbox.', 'error', 1);
        return false;
    }

    capturedSigData = canvas.toDataURL('image/png');
    clearAlert(1);
    return true;
}

function validateStep1AndProceed() {
    if (validateStep1()) {
        goToStep(2);
    }
}

// Step 2: Request Aadhaar OTP via UIDAI Gateway
async function requestAadhaarOtp(isResend = false) {
    const aadhaarInput = document.getElementById('signer-aadhaar');
    const aadhaarVal = aadhaarInput ? aadhaarInput.value.replace(/\D/g, '') : '';
    const sendBtn = document.getElementById('btn-send-otp');
    const resendBtn = document.getElementById('btn-resend-otp');
    const changeBtn = document.getElementById('btn-change-aadhaar');
    const otpContainer = document.getElementById('otp-container');

    if (!aadhaarVal || aadhaarVal.length !== 12) {
        showAlert('Please enter your complete 12-digit Aadhaar Number to receive OTP.', 'error', 2);
        if (aadhaarInput) aadhaarInput.focus();
        return;
    }

    const activeBtn = isResend ? resendBtn : sendBtn;
    if (activeBtn) {
        activeBtn.disabled = true;
        activeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ' + (isResend ? 'Resending...' : 'Sending OTP...');
    }

    try {
        const fd = new FormData();
        fd.append('token', '<?= $token ?>');
        fd.append('aadhaar_number', aadhaarVal);

        const res = await fetch('api/api.php?action=send_aadhaar_esign_otp', {
            method: 'POST',
            body: fd
        });

        const data = await res.json();

        if (data.success) {
            otpSent = true;
            currentOrderId = data.data?.orderid || currentOrderId;
            const gw = data.data?.gateway_response || {};
            currentReqId = data.data?.req_id || 
                           gw.ReqId || gw.reqId || gw.req_id || gw.REFID || gw.RefId || gw.ref_id || gw.request_id || gw.reference_id || gw.client_id || 
                           (gw.data ? (gw.data.ReqId || gw.data.reqId || gw.data.req_id || gw.data.REFID || gw.data.ref_id || gw.data.request_id || gw.data.reference_id || gw.data.client_id) : '') || 
                           currentOrderId;
            
            // Lock Aadhaar input
            if (aadhaarInput) aadhaarInput.readOnly = true;
            if (sendBtn) sendBtn.style.display = 'none';
            if (changeBtn) changeBtn.style.display = 'inline-flex';
            if (otpContainer) otpContainer.style.display = 'block';

            showAlert('✓ ' + (data.message || 'Aadhaar OTP sent successfully. Please enter the 6-digit OTP below.'), 'success', 2);
            
            // Focus OTP input
            const otpInput = document.getElementById('signer-otp');
            if (otpInput) {
                otpInput.focus();
                otpInput.value = '';
            }

            // Start countdown timer
            startOtpCountdown();
        } else {
            showAlert('❌ ' + (data.message || 'Failed to send Aadhaar OTP.'), 'error', 2);
            if (activeBtn) {
                activeBtn.disabled = false;
                activeBtn.innerHTML = isResend ? '<i class="fa-solid fa-rotate-right"></i> Resend OTP' : '<i class="fa-solid fa-paper-plane"></i> Send Aadhaar OTP';
            }
        }
    } catch (err) {
        showAlert('Network or Server error while sending OTP: ' + err.message, 'error', 2);
        if (activeBtn) {
            activeBtn.disabled = false;
            activeBtn.innerHTML = isResend ? '<i class="fa-solid fa-rotate-right"></i> Resend OTP' : '<i class="fa-solid fa-paper-plane"></i> Send Aadhaar OTP';
        }
    }
}

function startOtpCountdown() {
    if (countdownTimer) clearInterval(countdownTimer);
    countdownSeconds = 60;

    const timerEl = document.getElementById('otp-timer');
    const resendBtn = document.getElementById('btn-resend-otp');

    if (resendBtn) {
        resendBtn.disabled = true;
        resendBtn.style.cursor = 'not-allowed';
        resendBtn.style.background = '#f1f5f9';
        resendBtn.style.color = '#94a3b8';
        resendBtn.style.borderColor = '#cbd5e1';
        resendBtn.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Resend OTP';
    }

    if (timerEl) {
        timerEl.style.display = 'inline-block';
        timerEl.innerHTML = '⏱️ Resend OTP in ' + countdownSeconds + 's';
    }

    countdownTimer = setInterval(() => {
        countdownSeconds--;
        if (countdownSeconds <= 0) {
            clearInterval(countdownTimer);
            if (timerEl) timerEl.style.display = 'none';
            if (resendBtn) {
                resendBtn.disabled = false;
                resendBtn.style.cursor = 'pointer';
                resendBtn.style.background = '#eff6ff';
                resendBtn.style.color = '#1d4ed8';
                resendBtn.style.borderColor = '#93c5fd';
            }
        } else {
            if (timerEl) {
                timerEl.innerHTML = '⏱️ Resend OTP in ' + countdownSeconds + 's';
            }
        }
    }, 1000);
}

function resetAadhaarInput() {
    if (countdownTimer) clearInterval(countdownTimer);
    const aadhaarInput = document.getElementById('signer-aadhaar');
    const sendBtn = document.getElementById('btn-send-otp');
    const changeBtn = document.getElementById('btn-change-aadhaar');
    const otpContainer = document.getElementById('otp-container');
    const otpInput = document.getElementById('signer-otp');

    if (aadhaarInput) {
        aadhaarInput.readOnly = false;
        aadhaarInput.focus();
    }
    if (sendBtn) {
        sendBtn.style.display = 'inline-flex';
        sendBtn.disabled = false;
        sendBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Aadhaar OTP';
    }
    if (changeBtn) changeBtn.style.display = 'none';
    if (otpContainer) otpContainer.style.display = 'none';
    if (otpInput) otpInput.value = '';

    otpSent = false;
    currentOrderId = '';
    currentReqId = '';
}

// Step 2 Execution: Verify Aadhaar OTP & Seal Digital Signature
async function submitEsign() {
    const signerName = document.getElementById('signer-name')?.value.trim();
    const signerDesignation = document.getElementById('signer-designation')?.value.trim();
    const aadhaarVal = document.getElementById('signer-aadhaar')?.value.replace(/\D/g, '') || '';
    const consent = document.getElementById('consent-check')?.checked;
    const submitBtn = document.getElementById('btn-submit');
    const otpVal = document.getElementById('signer-otp')?.value.trim() || '';

    if (!signerName || !hasDrawn) {
        showAlert('Signature details are missing. Please complete Step 1.', 'error', 2);
        goToStep(1);
        return;
    }
    if (!aadhaarVal || aadhaarVal.length !== 12) {
        showAlert('Please enter your 12-digit Aadhaar Number.', 'error', 2);
        document.getElementById('signer-aadhaar')?.focus();
        return;
    }
    if (!otpSent) {
        showAlert('Please click "Send Aadhaar OTP" first to receive your verification code.', 'error', 2);
        requestAadhaarOtp();
        return;
    }
    if (!otpVal || otpVal.length !== 6) {
        showAlert('Please enter the complete 6-digit Aadhaar OTP received on your mobile.', 'error', 2);
        document.getElementById('signer-otp')?.focus();
        return;
    }

    const sigData = capturedSigData || (canvas ? canvas.toDataURL('image/png') : '');

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying Aadhaar OTP...';

    try {
        const fd = new FormData();
        fd.append('token', '<?= $token ?>');
        fd.append('signer_name', signerName);
        fd.append('signer_designation', signerDesignation);
        fd.append('signature_data', sigData);
        fd.append('aadhaar_number', aadhaarVal);
        fd.append('consent', '1');
        fd.append('otp', otpVal);
        fd.append('orderid', currentOrderId || '');
        fd.append('req_id', currentReqId || currentOrderId || '');
        fd.append('ReqId', currentReqId || currentOrderId || '');

        const res = await fetch('api/api.php?action=submit_client_esign', {
            method: 'POST',
            body: fd
        });

        const data = await res.json();

        if (data.success) {
            showAlert('✓ ' + data.message, 'success', 2);
            submitBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Verified & Signed Successfully!';
            submitBtn.style.background = '#16a34a';
            setTimeout(() => {
                window.location.reload();
            }, 1500);
        } else {
            showAlert('❌ ' + data.message, 'error', 2);
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fa-solid fa-shield-check"></i> Verify by Aadhaar';
            
            // If session expired or reference lost, enable Resend OTP button immediately
            if (data.data?.can_resend || (data.message && (data.message.includes('Resend OTP') || data.message.includes('Request Id')))) {
                const resendBtn = document.getElementById('btn-resend-otp');
                if (resendBtn) {
                    resendBtn.disabled = false;
                    resendBtn.style.cursor = 'pointer';
                    resendBtn.style.background = '#eff6ff';
                    resendBtn.style.color = '#1d4ed8';
                    resendBtn.style.borderColor = '#93c5fd';
                }
            }
        }
    } catch (err) {
        showAlert('Network or Server error: ' + err.message, 'error', 2);
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fa-solid fa-shield-check"></i> Verify by Aadhaar';
    }
}

function showAlert(msg, type, stepNum = 1) {
    const alertBox = document.getElementById('status-alert-' + stepNum) || document.getElementById('status-alert-2');
    if (!alertBox) return;
    alertBox.style.display = 'block';
    if (type === 'success') {
        alertBox.style.background = '#dcfce7';
        alertBox.style.color = '#166534';
        alertBox.style.border = '1.5px solid #86efac';
    } else {
        alertBox.style.background = '#fee2e2';
        alertBox.style.color = '#991b1b';
        alertBox.style.border = '1.5px solid #fca5a5';
    }
    alertBox.innerHTML = msg;
    alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearAlert(stepNum = 1) {
    const alertBox = document.getElementById('status-alert-' + stepNum);
    if (alertBox) {
        alertBox.style.display = 'none';
        alertBox.innerHTML = '';
    }
}
</script>

</body>
</html>
