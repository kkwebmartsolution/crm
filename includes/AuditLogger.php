<?php
/**
 * Audit Trail Logger
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/Auth.php';

class AuditLogger {
    
    public static function log(string $action, string $module, ?int $recordId = null, ?array $details = null): void {
        try {
            $db = Database::getConnection();
            $businessId = Auth::getCurrentBusinessId();
            $userId = Auth::getCurrentUserId();
            $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';

            $stmt = $db->prepare("
                INSERT INTO audit_logs (business_id, user_id, action, module, record_id, ip_address, details)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $businessId,
                $userId,
                $action,
                $module,
                $recordId,
                $ip,
                $details ? json_encode($details) : null
            ]);
        } catch (Exception $e) {
            // Silently swallow audit logging errors to avoid breaking transactions
            error_log("AuditLog Error: " . $e->getMessage());
        }
    }
}
