<?php
/**
 * Database Singleton Connection & PDO Helper
 */

define('DB_HOST', 'localhost');
define('DB_NAME', 'erp');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_CHARSET', 'utf8mb4');

class Database
{
    private static ?PDO $instance = null;

    public static function getConnection(): PDO
    {
        if (self::$instance === null) {
            try {
                $dsn = "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET;
                $options = [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES => false,
                ];
                self::$instance = new PDO($dsn, DB_USER, DB_PASS, $options);
            } catch (PDOException $e) {
                // If database does not exist, try to connect without dbname and create it
                try {
                    $dsnNoDb = "mysql:host=" . DB_HOST . ";charset=" . DB_CHARSET;
                    $pdo = new PDO($dsnNoDb, DB_USER, DB_PASS);
                    $pdo->exec("CREATE DATABASE IF NOT EXISTS `" . DB_NAME . "` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;");

                    // Reconnect with dbname
                    self::$instance = new PDO("mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET, DB_USER, DB_PASS, [
                        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                        PDO::ATTR_EMULATE_PREPARES => false,
                    ]);

                    // Auto import schema
                    $schemaFile = __DIR__ . '/../database/schema.sql';
                    if (file_exists($schemaFile)) {
                        $sql = file_get_contents($schemaFile);
                        self::$instance->exec($sql);
                    }
                } catch (PDOException $ex) {
                    die("Database Connection Error: " . $ex->getMessage());
                }
            }

            try {
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS gst_scheme ENUM('Regular', 'Composition') DEFAULT 'Regular'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS signature_image VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS smtp_host VARCHAR(150) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS smtp_port INT DEFAULT 587");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS smtp_encryption ENUM('ssl', 'tls', 'none') DEFAULT 'tls'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS smtp_username VARCHAR(150) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS smtp_password VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS smtp_from_email VARCHAR(150) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS smtp_from_name VARCHAR(150) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS gemini_api_key VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS openai_api_key VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS openai_model VARCHAR(50) DEFAULT 'gpt-5.4-mini'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS finpay_api_key VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_gst_registered TINYINT(1) DEFAULT 0");
                self::$instance->exec("ALTER TABLE customers ADD COLUMN IF NOT EXISTS gst_type VARCHAR(50) DEFAULT 'Regular'");
                self::$instance->exec("UPDATE businesses SET state = 'Assam', state_code = '18' WHERE state = 'Delhi' OR state IS NULL");

                self::$instance->exec("CREATE TABLE IF NOT EXISTS `agreements` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `customer_id` INT NOT NULL,
                    `agreement_no` VARCHAR(50) NOT NULL,
                    `agreement_title` VARCHAR(255) NOT NULL DEFAULT 'School Management Software (ERP) Agreement',
                    `agreement_date` DATE NOT NULL,
                    `total_amount` DECIMAL(15,2) DEFAULT 0.00,
                    `content` LONGTEXT NOT NULL,
                    `status` ENUM('Draft', 'Sent', 'Signed', 'Cancelled') DEFAULT 'Draft',
                    `created_by` INT NOT NULL,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                // Communication & SMS Auto Migrations
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS sms_dlt_entity_id VARCHAR(50) DEFAULT '1101524380000028741'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS sms_header VARCHAR(20) DEFAULT 'GSTENT'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS sms_gateway_provider VARCHAR(50) DEFAULT 'fast2sms'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS sms_api_key VARCHAR(255) DEFAULT ''");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS sms_gateway_url VARCHAR(255) DEFAULT ''");

                self::$instance->exec("CREATE TABLE IF NOT EXISTS `communication_templates` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `title` VARCHAR(150) NOT NULL,
                    `type` ENUM('SMS', 'Email', 'Both') NOT NULL DEFAULT 'Both',
                    `dlt_entity_id` VARCHAR(50) DEFAULT '1101524380000028741',
                    `dlt_header` VARCHAR(20) DEFAULT 'GSTENT',
                    `dlt_template_id` VARCHAR(50) DEFAULT NULL,
                    `sms_content` TEXT DEFAULT NULL,
                    `email_subject` VARCHAR(255) DEFAULT NULL,
                    `email_content` LONGTEXT DEFAULT NULL,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                self::$instance->exec("CREATE TABLE IF NOT EXISTS `communication_logs` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `customer_id` INT DEFAULT NULL,
                    `channel` ENUM('SMS', 'Email', 'Both') NOT NULL,
                    `recipient_mobile` VARCHAR(20) DEFAULT NULL,
                    `recipient_email` VARCHAR(150) DEFAULT NULL,
                    `sms_header` VARCHAR(20) DEFAULT NULL,
                    `dlt_entity_id` VARCHAR(50) DEFAULT NULL,
                    `dlt_template_id` VARCHAR(50) DEFAULT NULL,
                    `template_title` VARCHAR(150) DEFAULT NULL,
                    `sms_body` TEXT DEFAULT NULL,
                    `email_subject` VARCHAR(255) DEFAULT NULL,
                    `email_body` LONGTEXT DEFAULT NULL,
                    `sms_status` VARCHAR(50) DEFAULT 'Delivered',
                    `email_status` VARCHAR(50) DEFAULT 'Sent',
                    `response_log` TEXT DEFAULT NULL,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                self::$instance->exec("ALTER TABLE communication_templates ADD COLUMN IF NOT EXISTS fast2sms_message_id VARCHAR(50) DEFAULT NULL AFTER dlt_template_id");

                // Update default business SMS credentials with Fast2SMS details
                self::$instance->exec("UPDATE businesses SET sms_header = 'KKWMRT', sms_gateway_provider = 'fast2sms', sms_api_key = 'x6FSy3L0Rt8ADfE5QWKqlMiuN7zdgjHmpwIJobhZ1naOXVc2TB10zSnBDxcN4LH2Qv5jb9CtfEYVMhTK' WHERE id = 1 AND (sms_api_key IS NULL OR sms_api_key = '' OR sms_header = 'GSTENT')");

                // Admin Security OTP Protection Settings
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS admin_security_mobile VARCHAR(20) DEFAULT '6001263561'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS fast2sms_otp_id VARCHAR(50) DEFAULT 'd7c22117c4'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS security_otp_required TINYINT(1) DEFAULT 1");
                self::$instance->exec("UPDATE businesses SET admin_security_mobile = '6001263561', fast2sms_otp_id = 'd7c22117c4', security_otp_required = 1 WHERE id = 1 AND (admin_security_mobile IS NULL OR admin_security_mobile = '')");

                // Financial Years & Active Session Settings
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS current_financial_year_id INT DEFAULT 1");
                self::$instance->exec("ALTER TABLE incomes ADD COLUMN IF NOT EXISTS financial_year_id INT DEFAULT NULL");
                self::$instance->exec("ALTER TABLE expenses ADD COLUMN IF NOT EXISTS financial_year_id INT DEFAULT NULL");
                self::$instance->exec("ALTER TABLE account_transfers ADD COLUMN IF NOT EXISTS financial_year_id INT DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS financial_year_id INT DEFAULT NULL");

                // Auto Seed Standard Indian Financial Years if not present
                $stdFys = [
                    ['name' => '2024-2025', 'start_date' => '2024-04-01', 'end_date' => '2025-03-31'],
                    ['name' => '2025-2026', 'start_date' => '2025-04-01', 'end_date' => '2026-03-31'],
                    ['name' => '2026-2027', 'start_date' => '2026-04-01', 'end_date' => '2027-03-31'],
                    ['name' => '2027-2028', 'start_date' => '2027-04-01', 'end_date' => '2028-03-31']
                ];
                $chkFyStmt = self::$instance->prepare("SELECT id FROM financial_years WHERE name = ?");
                $insFyStmt = self::$instance->prepare("INSERT INTO financial_years (name, start_date, end_date, is_closed) VALUES (?, ?, ?, 0)");
                foreach ($stdFys as $sf) {
                    $chkFyStmt->execute([$sf['name']]);
                    if (!$chkFyStmt->fetch()) {
                        $insFyStmt->execute([$sf['name'], $sf['start_date'], $sf['end_date']]);
                    }
                }
                // Ensure current FY is set
                $curFyId = self::$instance->query("SELECT id FROM financial_years WHERE name = '2026-2027' LIMIT 1")->fetchColumn();
                if ($curFyId) {
                    self::$instance->exec("UPDATE businesses SET current_financial_year_id = {$curFyId} WHERE id = 1 AND (current_financial_year_id IS NULL OR current_financial_year_id = 0)");
                }

                self::$instance->exec("CREATE TABLE IF NOT EXISTS `admin_security_otps` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL DEFAULT 1,
                    `action_name` VARCHAR(150) NOT NULL,
                    `mobile` VARCHAR(20) NOT NULL,
                    `otp_code` VARCHAR(10) NOT NULL,
                    `fast2sms_request_id` VARCHAR(50) DEFAULT NULL,
                    `status` ENUM('PENDING', 'VERIFIED', 'EXPIRED', 'FAILED') DEFAULT 'PENDING',
                    `auth_token` VARCHAR(64) DEFAULT NULL,
                    `ip_address` VARCHAR(50) DEFAULT NULL,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                    `verified_at` DATETIME DEFAULT NULL,
                    INDEX (`auth_token`),
                    INDEX (`status`),
                    INDEX (`mobile`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                // Seed standard communication templates if none exist
                $chkCount = self::$instance->query("SELECT COUNT(*) FROM communication_templates")->fetchColumn();
                if ($chkCount == 0) {
                    $defTpls = [
                        [
                            'title' => 'Tax Invoice Notification & Payment Alert',
                            'type' => 'Both',
                            'dlt_entity_id' => '1701178919125969252',
                            'dlt_header' => 'KKWMRT',
                            'dlt_template_id' => '1107161524890012345',
                            'sms_content' => 'Dear {#var#}, tax invoice no {#var#} of Rs.{#var#} has been generated by {#var#}. Kindly clear the payment at earliest. Thank you!',
                            'email_subject' => 'Tax Invoice #{invoice_no} Generated - {business_name}',
                            'email_content' => '<p>Dear <strong>{client_name}</strong>,</p><p>We are pleased to share your latest Tax Invoice <strong>#{invoice_no}</strong> dated <strong>{date}</strong> for the total amount of <strong>Rs.{amount}</strong>.</p><p>You can make payment directly via UPI / Bank Transfer. Please find your tax invoice details attached.</p><p>Thank you for your valued business!</p><p>Warm regards,<br><strong>{business_name}</strong></p>'
                        ],
                        [
                            'title' => 'Payment Received Confirmation Receipt',
                            'type' => 'Both',
                            'dlt_entity_id' => '1701178919125969252',
                            'dlt_header' => 'KKWMRT',
                            'dlt_template_id' => '1107161524890012346',
                            'sms_content' => 'Dear {#var#}, we have successfully received payment of Rs.{#var#} against invoice {#var#}. Thank you for your business! - {#var#}',
                            'email_subject' => 'Payment Received: Rs.{amount} Confirmation - {business_name}',
                            'email_content' => '<p>Dear <strong>{client_name}</strong>,</p><p>Thank you! We have successfully received your payment of <strong>Rs.{amount}</strong> against Invoice/Reference <strong>#{invoice_no}</strong>.</p><p>Your updated outstanding balance is: <strong>Rs.{balance}</strong>.</p><p>We appreciate your prompt payment.</p><p>Warm regards,<br><strong>{business_name}</strong></p>'
                        ],
                        [
                            'title' => 'Pending Dues & Outstanding Balance Reminder',
                            'type' => 'Both',
                            'dlt_entity_id' => '1701178919125969252',
                            'dlt_header' => 'KKWMRT',
                            'dlt_template_id' => '1107161524890012347',
                            'sms_content' => 'Dear {#var#}, gentle reminder that your pending balance of Rs.{#var#} with {#var#} is due. Please clear at your earliest convenience.',
                            'email_subject' => 'Friendly Payment Reminder: Pending Dues Rs.{balance}',
                            'email_content' => '<p>Dear <strong>{client_name}</strong>,</p><p>This is a gentle payment reminder regarding your outstanding balance of <strong>Rs.{balance}</strong> with <strong>{business_name}</strong>.</p><p>Kindly arrange to process the payment to ensure smooth uninterrupted business services.</p><p>If you have already made the transfer, please disregard this notice.</p><p>Regards,<br><strong>Accounts Team, {business_name}</strong></p>'
                        ],
                        [
                            'title' => 'Quotation & Project Estimate Shared',
                            'type' => 'Both',
                            'dlt_entity_id' => '1701178919125969252',
                            'dlt_header' => 'KKWMRT',
                            'dlt_template_id' => '1107161524890012348',
                            'sms_content' => 'Dear {#var#}, new estimate/quotation {#var#} of Rs.{#var#} has been prepared for you by {#var#}. Kindly check your email for details.',
                            'email_subject' => 'New Quotation / Estimate Proposal #{quotation_no}',
                            'email_content' => '<p>Dear <strong>{client_name}</strong>,</p><p>We have prepared quotation <strong>#{quotation_no}</strong> for Rs.<strong>{amount}</strong> per our recent discussion.</p><p>Please review the proposal and let us know if you require any adjustments.</p><p>Looking forward to collaborating with you!</p><p>Warm regards,<br><strong>{business_name}</strong></p>'
                        ],
                        [
                            'title' => 'Monthly GST Return Filing Reminder',
                            'type' => 'Both',
                            'dlt_entity_id' => '1701178919125969252',
                            'dlt_header' => 'KKWMRT',
                            'dlt_template_id' => '1107161524890012349',
                            'sms_content' => 'Dear Client {#var#}, please submit your monthly sales and purchase invoices for GST return filing on or before {#var#}. - {#var#}',
                            'email_subject' => 'Important: Monthly GST Return Documents Submission Reminder',
                            'email_content' => '<p>Dear <strong>{client_name}</strong>,</p><p>This is an official compliance notice from <strong>{business_name}</strong>. Kindly submit all your sales and purchase invoices, bank statements, and credit/debit notes for the current GST return cycle on or before the due date.</p><p>Timely submission avoids late fees and interest penalties.</p><p>Regards,<br><strong>GST Compliance Desk, {business_name}</strong></p>'
                        ],
                        [
                            'title' => 'General Client Notice & Greetings',
                            'type' => 'Both',
                            'dlt_entity_id' => '1701178919125969252',
                            'dlt_header' => 'KKWMRT',
                            'dlt_template_id' => '1107161524890012350',
                            'sms_content' => 'Dear {#var#}, warm greetings from {#var#}. We value your association with us and wish you great success in your business endeavours!',
                            'email_subject' => 'Warm Greetings & Appreciation from {business_name}',
                            'email_content' => '<p>Dear <strong>{client_name}</strong>,</p><p>We take this opportunity to thank you for your ongoing trust and collaboration with <strong>{business_name}</strong>.</p><p>We remain dedicated to supporting your growth and operational success.</p><p>Warm regards,<br><strong>{business_name} Team</strong></p>'
                        ]
                    ];

                    $insStmt = self::$instance->prepare("INSERT INTO communication_templates (business_id, title, type, dlt_entity_id, dlt_header, dlt_template_id, sms_content, email_subject, email_content) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)");
                    foreach ($defTpls as $t) {
                        $insStmt->execute([
                            $t['title'],
                            $t['type'],
                            $t['dlt_entity_id'],
                            $t['dlt_header'],
                            $t['dlt_template_id'],
                            $t['sms_content'],
                            $t['email_subject'],
                            $t['email_content']
                        ]);
                    }
                }

                // Check and insert KKWEBMART Welcome Template if not exists
                $chkWelcome = self::$instance->query("SELECT COUNT(*) FROM communication_templates WHERE title = 'Welcome to KKWEBMART!' OR fast2sms_message_id = '225497'")->fetchColumn();
                if ($chkWelcome == 0) {
                    $wStmt = self::$instance->prepare("INSERT INTO communication_templates (business_id, title, type, dlt_entity_id, dlt_header, dlt_template_id, fast2sms_message_id, sms_content, email_subject, email_content) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                    $wStmt->execute([
                        'Welcome to KKWEBMART!',
                        'Both',
                        '1101524380000028741',
                        'KKWMRT',
                        '1777178939805918062',
                        '225497',
                        "Dear {#alp#}, thank you for choosing KKWEBMART. We’re excited to have you with us and look forward to providing you with the best service and support.\n\nThank you for joining us!\n— KKWEBMART",
                        'Welcome to KKWEBMART!',
                        '<p>Dear <strong>{client_name}</strong>,</p><p>Thank you for choosing <strong>KKWEBMART</strong>. We’re excited to have you with us and look forward to providing you with the best service and support.</p><p>Thank you for joining us!</p><p>Warm regards,<br><strong>KKWEBMART DIGITAL SOLUTIONS</strong></p>'
                    ]);
                }

                // Agreement Digital E-Signature Migrations
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS sign_token VARCHAR(64) UNIQUE DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS client_signature_image VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS signed_at DATETIME DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS signed_by_name VARCHAR(150) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS signed_by_designation VARCHAR(100) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS signed_by_ip VARCHAR(60) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS aadhaar_number VARCHAR(20) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS aadhaar_ref_id VARCHAR(100) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS aadhaar_status VARCHAR(30) DEFAULT 'Pending'");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS aadhaar_verified_at DATETIME DEFAULT NULL");
                self::$instance->exec("ALTER TABLE agreements ADD COLUMN IF NOT EXISTS aadhaar_data TEXT DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS agreement_sms_template_id INT DEFAULT NULL");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS finpay_api_key VARCHAR(100) DEFAULT '8d8fd1-efeaa9-928494-24a4fd-0c7dd1'");
                self::$instance->exec("UPDATE businesses SET finpay_api_key = '8d8fd1-efeaa9-928494-24a4fd-0c7dd1' WHERE finpay_api_key IS NULL OR finpay_api_key = '' OR finpay_api_key = 'MOCK_TEST' OR finpay_api_key = 'TEST_API_KEY'");
                self::$instance->exec("ALTER TABLE communication_logs MODIFY COLUMN channel ENUM('SMS','Email','Both','WhatsApp') NOT NULL DEFAULT 'SMS'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS waba_api_key VARCHAR(150) DEFAULT 'kkwaba_live_VGVUYwQqXrbCHHtICXI-X5MU66f4mrcAzRVbo7li-ec'");
                self::$instance->exec("ALTER TABLE businesses ADD COLUMN IF NOT EXISTS waba_template_agreement VARCHAR(100) DEFAULT 'agreement'");
                self::$instance->exec("UPDATE businesses SET waba_api_key = 'kkwaba_live_VGVUYwQqXrbCHHtICXI-X5MU66f4mrcAzRVbo7li-ec' WHERE waba_api_key IS NULL OR waba_api_key = ''");
                self::$instance->exec("UPDATE businesses SET waba_template_agreement = 'agreement' WHERE waba_template_agreement IS NULL OR waba_template_agreement = ''");
                self::$instance->exec("UPDATE agreements SET sign_token = MD5(CONCAT(id, '-', RAND(), '-', UNIX_TIMESTAMP())) WHERE sign_token IS NULL OR sign_token = ''");

                // Seed Agreement E-Sign Template if not exists
                $chkAgrTpl = self::$instance->query("SELECT id FROM communication_templates WHERE title = 'School ERP Agreement E-Signature Link' OR title LIKE '%Agreement E-Sign%' LIMIT 1")->fetch();
                if (!$chkAgrTpl) {
                    $aStmt = self::$instance->prepare("INSERT INTO communication_templates (business_id, title, type, dlt_entity_id, dlt_header, dlt_template_id, fast2sms_message_id, sms_content, email_subject, email_content) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                    $aStmt->execute([
                        'School ERP Agreement E-Signature Link',
                        'Both',
                        '1101524380000028741',
                        'KKWMRT',
                        '1777178939805918062',
                        '225497',
                        "Dear {#alp#}, your School Management Software Agreement is ready for e-sign. Please review and sign digitally: {#var#} - KKWEBMART",
                        'Action Required: Please Review & E-Sign Your Agreement #{agreement_no}',
                        '<p>Dear <strong>{client_name}</strong>,</p><p>Your <strong>{agreement_title}</strong> (Agreement #{agreement_no}) is now ready for your review and digital e-signature.</p><p>Please click the button below to review the agreement clauses and submit your digital signature:</p><p style=\"text-align:center; margin:25px 0;\"><a href=\"{sign_link}\" style=\"background:#2563eb; color:#ffffff; padding:12px 28px; text-decoration:none; font-weight:bold; border-radius:8px; display:inline-block;\">✍️ Review & E-Sign Agreement</a></p><p>Alternatively, you can copy and paste this link into your browser:<br><a href=\"{sign_link}\">{sign_link}</a></p><p>If you have any questions, please feel free to reach out to us at {business_email} or {business_phone}.</p><p>Warm regards,<br><strong>{business_name}</strong></p>'
                    ]);
                    $newAgrTplId = (int)self::$instance->lastInsertId();
                    self::$instance->exec("UPDATE businesses SET agreement_sms_template_id = {$newAgrTplId} WHERE agreement_sms_template_id IS NULL");
                }

                // ----------------------------------------------------
                // MULTI-ACCOUNT ACCOUNTING & FINANCIAL LEDGER MIGRATIONS
                // ----------------------------------------------------
                self::$instance->exec("CREATE TABLE IF NOT EXISTS `bank_accounts` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `account_name` VARCHAR(150) NOT NULL,
                    `account_type` ENUM('Bank', 'Cash', 'Wallet', 'Other') DEFAULT 'Bank',
                    `account_number` VARCHAR(50) DEFAULT NULL,
                    `bank_name` VARCHAR(100) DEFAULT NULL,
                    `ifsc_code` VARCHAR(20) DEFAULT NULL,
                    `branch` VARCHAR(100) DEFAULT NULL,
                    `opening_balance` DECIMAL(15,2) DEFAULT 0.00,
                    `notes` TEXT DEFAULT NULL,
                    `is_default` TINYINT(1) DEFAULT 0,
                    `status` ENUM('active', 'inactive') DEFAULT 'active',
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX (`business_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                self::$instance->exec("CREATE TABLE IF NOT EXISTS `income_categories` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `name` VARCHAR(100) NOT NULL,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX (`business_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                self::$instance->exec("CREATE TABLE IF NOT EXISTS `incomes` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `account_id` INT NOT NULL,
                    `income_category_id` INT DEFAULT NULL,
                    `income_date` DATE NOT NULL,
                    `amount` DECIMAL(15,2) NOT NULL,
                    `payment_mode` ENUM('Cash', 'Bank', 'UPI', 'Card', 'Cheque', 'Other') DEFAULT 'Bank',
                    `payer_name` VARCHAR(150) DEFAULT NULL,
                    `customer_id` INT DEFAULT NULL,
                    `reference_no` VARCHAR(100) DEFAULT NULL,
                    `description` TEXT DEFAULT NULL,
                    `created_by` INT NOT NULL DEFAULT 1,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX (`business_id`),
                    INDEX (`account_id`),
                    INDEX (`income_date`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                self::$instance->exec("CREATE TABLE IF NOT EXISTS `account_transfers` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `from_account_id` INT NOT NULL,
                    `to_account_id` INT NOT NULL,
                    `transfer_date` DATE NOT NULL,
                    `amount` DECIMAL(15,2) NOT NULL,
                    `reference_no` VARCHAR(100) DEFAULT NULL,
                    `notes` TEXT DEFAULT NULL,
                    `created_by` INT NOT NULL DEFAULT 1,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX (`business_id`),
                    INDEX (`from_account_id`),
                    INDEX (`to_account_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                // Alter expenses to link to bank_accounts
                self::$instance->exec("ALTER TABLE expenses ADD COLUMN IF NOT EXISTS account_id INT DEFAULT NULL AFTER business_id");
                self::$instance->exec("ALTER TABLE expenses ADD COLUMN IF NOT EXISTS reference_no VARCHAR(100) DEFAULT NULL AFTER payment_mode");
                self::$instance->exec("ALTER TABLE expenses ADD COLUMN IF NOT EXISTS supplier_id INT DEFAULT NULL AFTER vendor_name");

                // Alter payments to optionally link to bank_accounts
                self::$instance->exec("ALTER TABLE payments ADD COLUMN IF NOT EXISTS account_id INT DEFAULT NULL AFTER business_id");

                // Income & Expense Heads Schema Extensions
                self::$instance->exec("ALTER TABLE income_categories ADD COLUMN IF NOT EXISTS head_type VARCHAR(50) DEFAULT 'Direct Income'");
                self::$instance->exec("ALTER TABLE income_categories ADD COLUMN IF NOT EXISTS description VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE income_categories ADD COLUMN IF NOT EXISTS status ENUM('active', 'inactive') DEFAULT 'active'");

                self::$instance->exec("ALTER TABLE expense_categories ADD COLUMN IF NOT EXISTS head_type VARCHAR(50) DEFAULT 'Indirect Expense'");
                self::$instance->exec("ALTER TABLE expense_categories ADD COLUMN IF NOT EXISTS description VARCHAR(255) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE expense_categories ADD COLUMN IF NOT EXISTS status ENUM('active', 'inactive') DEFAULT 'active'");
                self::$instance->exec("ALTER TABLE expense_categories ADD COLUMN IF NOT EXISTS created_at DATETIME DEFAULT CURRENT_TIMESTAMP");

                // Partner Profit Splits Table (20% Company, 48% Koushik, 32% Mumshad)
                self::$instance->exec("CREATE TABLE IF NOT EXISTS `partner_splits` (
                    `id` INT AUTO_INCREMENT PRIMARY KEY,
                    `business_id` INT NOT NULL,
                    `source_account_id` INT NOT NULL,
                    `split_date` DATE NOT NULL,
                    `net_income_base` DECIMAL(15,2) NOT NULL,
                    `total_split_amount` DECIMAL(15,2) NOT NULL,
                    `company_pct` DECIMAL(5,2) DEFAULT 20.00,
                    `company_amount` DECIMAL(15,2) NOT NULL,
                    `koushik_pct` DECIMAL(5,2) DEFAULT 48.00,
                    `koushik_amount` DECIMAL(15,2) NOT NULL,
                    `koushik_account_id` INT NOT NULL,
                    `koushik_transfer_id` INT DEFAULT NULL,
                    `mumshad_pct` DECIMAL(5,2) DEFAULT 32.00,
                    `mumshad_amount` DECIMAL(15,2) NOT NULL,
                    `mumshad_account_id` INT NOT NULL,
                    `mumshad_transfer_id` INT DEFAULT NULL,
                    `notes` TEXT DEFAULT NULL,
                    `created_by` INT NOT NULL DEFAULT 1,
                    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX (`business_id`),
                    INDEX (`source_account_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

                // Partner Sub-Accounts Schema Extension (Separated from Operational Financial Accounts)
                self::$instance->exec("ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS account_category ENUM('financial', 'partner') DEFAULT 'financial'");
                self::$instance->exec("ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS parent_account_id INT DEFAULT NULL");
                self::$instance->exec("ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS partner_name VARCHAR(100) DEFAULT NULL");
                self::$instance->exec("ALTER TABLE bank_accounts ADD COLUMN IF NOT EXISTS partner_share_pct DECIMAL(5,2) DEFAULT NULL");

                self::$instance->exec("UPDATE bank_accounts SET account_category = 'partner', partner_name = 'Koushik', partner_share_pct = 48.00 WHERE account_name LIKE '%Koushik%'");
                self::$instance->exec("UPDATE bank_accounts SET account_category = 'partner', partner_name = 'Mumshad', partner_share_pct = 32.00 WHERE account_name LIKE '%Mumshad%'");

                // Auto Seed Partner Share Accounts if not existing
                $chkKoushik = (int) self::$instance->query("SELECT COUNT(*) FROM bank_accounts WHERE business_id = 1 AND account_name LIKE '%Koushik%'")->fetchColumn();
                if ($chkKoushik === 0) {
                    self::$instance->exec("INSERT INTO bank_accounts (business_id, account_name, account_type, bank_name, opening_balance, notes, is_default, status, account_category, partner_name, partner_share_pct) VALUES (1, 'Koushik (Partner Share - 48%)', 'Bank', 'Partner Personal Bank / UPI', 0.00, 'Koushik 48% Profit Share Distribution Account', 0, 'active', 'partner', 'Koushik', 48.00)");
                }
                $chkMumshad = (int) self::$instance->query("SELECT COUNT(*) FROM bank_accounts WHERE business_id = 1 AND account_name LIKE '%Mumshad%'")->fetchColumn();
                if ($chkMumshad === 0) {
                    self::$instance->exec("INSERT INTO bank_accounts (business_id, account_name, account_type, bank_name, opening_balance, notes, is_default, status, account_category, partner_name, partner_share_pct) VALUES (1, 'Mumshad (Partner Share - 32%)', 'Bank', 'Partner Personal Bank / UPI', 0.00, 'Mumshad 32% Profit Share Distribution Account', 0, 'active', 'partner', 'Mumshad', 32.00)");
                }

                // Auto Seed Default Bank Accounts if none exist
                $chkBankAccounts = (int) self::$instance->query("SELECT COUNT(*) FROM bank_accounts WHERE business_id = 1")->fetchColumn();
                if ($chkBankAccounts === 0) {
                    $bInfo = self::$instance->query("SELECT bank_name, account_no, ifsc_code, branch FROM businesses WHERE id = 1")->fetch();
                    $bName = !empty($bInfo['bank_name']) ? $bInfo['bank_name'] : 'Union Bank';
                    $accNo = !empty($bInfo['account_no']) ? $bInfo['account_no'] : '491901010000253';
                    $ifsc = !empty($bInfo['ifsc_code']) ? $bInfo['ifsc_code'] : 'UBIN0549193';

                    $insAcc = self::$instance->prepare("INSERT INTO bank_accounts (business_id, account_name, account_type, bank_name, account_number, ifsc_code, opening_balance, is_default, status) VALUES (1, ?, ?, ?, ?, ?, ?, ?, 'active')");
                    // 1. Cash account
                    $insAcc->execute(['Cash in Hand', 'Cash', NULL, NULL, NULL, 0.00, 0]);
                    // 2. Primary Bank account
                    $insAcc->execute([$bName . ' Current A/c', 'Bank', $bName, $accNo, $ifsc, 0.00, 1]);
                }

                // Auto Seed Default Income Categories if none exist
                $chkIncCats = (int) self::$instance->query("SELECT COUNT(*) FROM income_categories WHERE business_id = 1")->fetchColumn();
                if ($chkIncCats === 0) {
                    $defIncCats = [
                        'Sales & Direct Revenue',
                        'Consulting & Professional Services',
                        'Software Development & AMC',
                        'Commission & Brokerage',
                        'Interest Income',
                        'Rental & Royalty Income',
                        'Investment Returns',
                        'Miscellaneous Income'
                    ];
                    $insIncCat = self::$instance->prepare("INSERT INTO income_categories (business_id, name) VALUES (1, ?)");
                    foreach ($defIncCats as $c) {
                        $insIncCat->execute([$c]);
                    }
                }

                // Auto Seed Default Expense Categories if none exist
                $chkExpCats = (int) self::$instance->query("SELECT COUNT(*) FROM expense_categories WHERE business_id = 1")->fetchColumn();
                if ($chkExpCats === 0) {
                    $defExpCats = [
                        'Office Rent & Facilities',
                        'Employee Salaries & Wages',
                        'Electricity & Utility Bills',
                        'Software, Servers & Hosting',
                        'Internet & Telecommunications',
                        'Office Supplies & Stationery',
                        'Marketing & Advertising',
                        'Travel & Conveyance',
                        'Tea, Snacks & Office Pantry',
                        'Professional & Legal Fees',
                        'Bank Charges & Gateway Fees',
                        'Repairs & Maintenance',
                        'Taxes & Government Fees',
                        'Miscellaneous Expenses'
                    ];
                    $insExpCat = self::$instance->prepare("INSERT INTO expense_categories (business_id, name) VALUES (1, ?)");
                    foreach ($defExpCats as $c) {
                        $insExpCat->execute([$c]);
                    }
                }
            } catch (Exception $e) {
                // Table might not exist yet
            }
        }
        return self::$instance;
    }
}
