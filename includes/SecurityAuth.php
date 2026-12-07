<?php
/**
 * Admin Security & Fast2SMS OTP Verification Service
 * Secures all Edit and Delete operations with mandatory OTP to +916001263561
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/Helpers.php';

class SecurityAuth {

    const DEFAULT_ADMIN_MOBILE = '6001263561';
    const FAST2SMS_AUTH_KEY = 'x6FSy3L0Rt8ADfE5QWKqlMiuN7zdgjHmpwIJobhZ1naOXVc2TB10zSnBDxcN4LH2Qv5jb9CtfEYVMhTK';
    const FAST2SMS_OTP_ID = 'd7c22117c4';
    const OTP_EXPIRY_MINUTES = 15;
    const OTP_LENGTH = 6;

    /**
     * Ensure the admin_security_otps table exists
     */
    public static function initTable(): void {
        try {
            $db = Database::getConnection();
            $db->exec("CREATE TABLE IF NOT EXISTS `admin_security_otps` (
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
        } catch (Exception $e) {
            error_log("Failed to init admin_security_otps table: " . $e->getMessage());
        }
    }

    /**
     * Get authorized admin mobile number
     */
    public static function getAdminMobile(): string {
        try {
            $db = Database::getConnection();
            $colCheck = $db->query("SHOW COLUMNS FROM businesses LIKE 'admin_security_mobile'")->fetch();
            if ($colCheck) {
                $mob = $db->query("SELECT admin_security_mobile FROM businesses WHERE id = 1")->fetchColumn();
                if (!empty($mob)) {
                    // Extract 10-digit mobile number
                    $clean = preg_replace('/[^0-9]/', '', $mob);
                    if (strlen($clean) >= 10) {
                        return substr($clean, -10);
                    }
                }
            }
        } catch (Exception $e) {
            // fallback to default
        }
        return self::DEFAULT_ADMIN_MOBILE;
    }

    /**
     * Get Fast2SMS Auth Key
     */
    public static function getFast2smsAuthKey(): string {
        try {
            $db = Database::getConnection();
            $colCheck = $db->query("SHOW COLUMNS FROM businesses LIKE 'sms_api_key'")->fetch();
            if ($colCheck) {
                $key = $db->query("SELECT sms_api_key FROM businesses WHERE id = 1")->fetchColumn();
                if (!empty($key)) {
                    return trim($key);
                }
            }
        } catch (Exception $e) {
            // fallback
        }
        return self::FAST2SMS_AUTH_KEY;
    }

    /**
     * Generate & send a secure 6-digit OTP via Fast2SMS
     */
    public static function sendOtp(string $actionName = 'Critical Operation'): array {
        self::initTable();

        $mobile = self::getAdminMobile();
        $authKey = self::getFast2smsAuthKey();
        $otpId = self::FAST2SMS_OTP_ID;

        // Generate 6-digit cryptographically secure OTP
        $otpCode = (string) random_int(100000, 999999);

        // Prepare Fast2SMS payload
        $payload = [
            'mobile' => $mobile,
            'otp_id' => $otpId,
            'otp_expiry' => self::OTP_EXPIRY_MINUTES,
            'otp_length' => self::OTP_LENGTH,
            'otp' => $otpCode
        ];

        // Call Fast2SMS OTP API
        $ch = curl_init('https://www.fast2sms.com/dev/otp/send');
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'POST');
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'authorization: ' . $authKey,
            'Content-Type: application/json'
        ]);

        $response = curl_exec($ch);
        $curlErr = curl_error($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        $resJson = json_decode($response, true);
        $isSuccess = ($httpCode === 200 && !empty($resJson['return']));
        $requestId = $resJson['request_id'] ?? null;
        $status = $isSuccess ? 'PENDING' : 'FAILED';

        // Log into database
        $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
        try {
            $db = Database::getConnection();
            $stmt = $db->prepare("
                INSERT INTO admin_security_otps (business_id, action_name, mobile, otp_code, fast2sms_request_id, status, ip_address)
                VALUES (1, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$actionName, $mobile, $otpCode, $requestId, $status, $ip]);
        } catch (Exception $e) {
            error_log("Security OTP DB insert error: " . $e->getMessage());
        }

        // Store in active session
        $_SESSION['admin_security_otp'] = [
            'code' => $otpCode,
            'mobile' => $mobile,
            'action' => $actionName,
            'created_at' => time(),
            'expires_at' => time() + (self::OTP_EXPIRY_MINUTES * 60)
        ];

        if (!$isSuccess) {
            $msg = $resJson['message'] ?? $curlErr ?? 'Fast2SMS gateway returned error.';
            return [
                'success' => false,
                'message' => 'Failed to send OTP via SMS: ' . $msg,
                'http_code' => $httpCode,
                'raw_response' => $response
            ];
        }

        $masked = '+91 ' . substr($mobile, 0, 5) . ' ' . substr($mobile, 5);
        return [
            'success' => true,
            'message' => "Security OTP dispatched to registered admin ({$masked}) successfully.",
            'target_mobile' => $masked,
            'expiry_minutes' => self::OTP_EXPIRY_MINUTES,
            'request_id' => $requestId
        ];
    }

    /**
     * Verify submitted 6-digit OTP and generate single-use token
     */
    public static function verifyOtp(string $inputOtp, string $actionName = ''): array {
        self::initTable();

        $inputOtp = trim($inputOtp);
        if (empty($inputOtp) || strlen($inputOtp) !== self::OTP_LENGTH) {
            return [
                'success' => false,
                'message' => 'Please enter a valid 6-digit OTP code.'
            ];
        }

        $matched = false;
        $db = Database::getConnection();

        // 1. Check active session OTP
        if (isset($_SESSION['admin_security_otp'])) {
            $sessOtp = $_SESSION['admin_security_otp'];
            if ($sessOtp['expires_at'] >= time() && hash_equals((string)$sessOtp['code'], $inputOtp)) {
                $matched = true;
            }
        }

        // 2. Fallback check DB pending OTP (within 15 minutes)
        if (!$matched) {
            $stmt = $db->prepare("
                SELECT id, otp_code FROM admin_security_otps
                WHERE status = 'PENDING'
                  AND created_at >= (NOW() - INTERVAL 15 MINUTE)
                ORDER BY id DESC LIMIT 1
            ");
            $stmt->execute();
            $row = $stmt->fetch();
            if ($row && hash_equals((string)$row['otp_code'], $inputOtp)) {
                $matched = true;
            }
        }

        if (!$matched) {
            return [
                'success' => false,
                'message' => 'Incorrect or expired OTP. Please check the SMS on +91 6001263561 and try again.'
            ];
        }

        // Generate high-entropy single-use authorization token
        $token = 'sec_' . bin2hex(random_bytes(24));
        $validUntil = time() + 900; // 15 mins validity

        // Store in session
        if (!isset($_SESSION['admin_security_tokens'])) {
            $_SESSION['admin_security_tokens'] = [];
        }
        $_SESSION['admin_security_tokens'][$token] = $validUntil;

        // Clear used session OTP
        unset($_SESSION['admin_security_otp']);

        // Update DB record
        try {
            $db->prepare("
                UPDATE admin_security_otps 
                SET status = 'VERIFIED', auth_token = ?, verified_at = NOW() 
                WHERE otp_code = ? AND status = 'PENDING' 
                ORDER BY id DESC LIMIT 1
            ")->execute([$token, $inputOtp]);
        } catch (Exception $e) {
            error_log("Failed to update admin_security_otps: " . $e->getMessage());
        }

        return [
            'success' => true,
            'message' => 'Admin authorization verified successfully!',
            'admin_security_token' => $token,
            'valid_until' => $validUntil
        ];
    }

    /**
     * Validate an authorization token and optionally consume it (single-use)
     */
    public static function validateToken(?string $token, bool $consume = true): bool {
        if (empty($token)) {
            return false;
        }

        $isValid = false;

        // Check session
        if (isset($_SESSION['admin_security_tokens'][$token])) {
            if ($_SESSION['admin_security_tokens'][$token] >= time()) {
                $isValid = true;
                if ($consume) {
                    unset($_SESSION['admin_security_tokens'][$token]);
                }
            } else {
                unset($_SESSION['admin_security_tokens'][$token]);
            }
        }

        // Check DB token
        if (!$isValid) {
            try {
                $db = Database::getConnection();
                $stmt = $db->prepare("
                    SELECT id FROM admin_security_otps 
                    WHERE auth_token = ? 
                      AND status = 'VERIFIED'
                      AND verified_at >= (NOW() - INTERVAL 15 MINUTE)
                    LIMIT 1
                ");
                $stmt->execute([$token]);
                $row = $stmt->fetch();
                if ($row) {
                    $isValid = true;
                    if ($consume) {
                        $db->prepare("UPDATE admin_security_otps SET status = 'EXPIRED' WHERE id = ?")->execute([$row['id']]);
                    }
                }
            } catch (Exception $e) {
                error_log("DB Token validate error: " . $e->getMessage());
            }
        }

        return $isValid;
    }

    /**
     * Enforce security authorization in API controllers.
     * Halts execution with JSON error if unauthorized.
     */
    public static function requireAuthorization(string $actionDescription = 'this modification or deletion'): void {
        $token = $_POST['admin_security_token'] ?? $_GET['admin_security_token'] ?? $_POST['admin_action_token'] ?? $_GET['admin_action_token'] ?? '';
        
        // Also allow passing direct otp in the same request if user entered it
        $directOtp = $_POST['admin_otp'] ?? $_GET['admin_otp'] ?? $_POST['otp'] ?? $_GET['otp'] ?? '';
        if (!empty($directOtp)) {
            $v = self::verifyOtp($directOtp, $actionDescription);
            if ($v['success']) {
                return;
            }
        }

        if (self::validateToken($token, true)) {
            return;
        }

        $masked = '+91 ' . substr(self::getAdminMobile(), 0, 5) . ' ' . substr(self::getAdminMobile(), 5);
        Helpers::jsonResponse(false, "Security Authorization Required: To perform {$actionDescription}, OTP verification on registered admin number ({$masked}) is required.", [
            'requires_admin_otp' => true,
            'target_mobile' => $masked,
            'action_desc' => $actionDescription
        ], 403);
    }
}
