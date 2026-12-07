<?php
/**
 * Authentication & Authorization Manager
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/Helpers.php';

class Auth {

    public static function getCurrentUserId(): ?int {
        return $_SESSION['user_id'] ?? null;
    }

    public static function getCurrentBusinessId(): int {
        return $_SESSION['business_id'] ?? 1;
    }

    public static function isLoggedIn(): bool {
        return isset($_SESSION['user_id']) && !empty($_SESSION['user_id']);
    }

    public static function requireLogin(): void {
        $user = self::getCurrentUser();
        if (!$user || $user['status'] !== 'active') {
            Helpers::jsonResponse(false, 'Unauthorized. Please login.', null, 401);
        }
    }

    public static function isPipelineStaff(): bool {
        $user = self::getCurrentUser();
        return !$user || !in_array($user['role'], ['Super Admin', 'Business Owner', 'Admin'], true);
    }

    public static function canAccessAction(string $action): bool {
        return !self::isPipelineStaff() || in_array($action, [
            'get_current_user', 'logout', 'crm_board', 'crm_notes',
            'crm_save_lead', 'crm_add_note', 'crm_dashboard'
        ], true);
    }

    public static function guardStaffDocument(): void {
        if (self::isLoggedIn()) {
            self::requireLogin();
            if (self::isPipelineStaff()) {
                http_response_code(403);
                exit('Access denied. Your account has Pipeline access only.');
            }
        }
    }

    public static function getCurrentUser(): ?array {
        if (!self::isLoggedIn()) return null;
        $db = Database::getConnection();
        $stmt = $db->prepare("SELECT u.id, u.name, u.email, bu.role, u.status FROM users u JOIN business_users bu ON bu.user_id=u.id WHERE u.id = ? AND bu.business_id = ?");
        $stmt->execute([self::getCurrentUserId(), self::getCurrentBusinessId()]);
        return $stmt->fetch() ?: null;
    }

    public static function login(string $email, string $password): bool {
        $db = Database::getConnection();
        $stmt = $db->prepare("SELECT * FROM users WHERE email = ? AND status = 'active'");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if ($user && password_verify($password, $user['password'])) {
            $_SESSION['user_id'] = (int)$user['id'];
            $_SESSION['user_name'] = $user['name'];
            $_SESSION['user_email'] = $user['email'];
            $_SESSION['user_role'] = $user['role'];

            // Fetch primary business for user
            $busStmt = $db->prepare("
                SELECT b.id FROM businesses b 
                JOIN business_users bu ON bu.business_id = b.id 
                WHERE bu.user_id = ? LIMIT 1
            ");
            $busStmt->execute([$user['id']]);
            $bus = $busStmt->fetch();
            $_SESSION['business_id'] = $bus ? (int)$bus['id'] : 1;

            return true;
        }
        return false;
    }

    public static function logout(): void {
        unset($_SESSION['user_id'], $_SESSION['user_name'], $_SESSION['user_email'], $_SESSION['user_role'], $_SESSION['business_id']);
        session_destroy();
    }
}
