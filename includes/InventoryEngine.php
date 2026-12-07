<?php
/**
 * Inventory Management & Stock Tracking Engine
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/Auth.php';

class InventoryEngine {

    /**
     * Record Stock Transaction & Update Current Stock
     */
    public static function updateStock(
        int $productId,
        string $type, // 'IN', 'OUT', 'ADJUSTMENT'
        string $refType, // 'SALES', 'PURCHASE', 'SALES_RETURN', 'PURCHASE_RETURN', 'ADJUSTMENT', 'OPENING'
        ?int $refId,
        float $quantity,
        float $unitPrice = 0.00,
        ?string $notes = null
    ): void {
        $db = Database::getConnection();
        $businessId = Auth::getCurrentBusinessId();

        // Fetch current product stock and business setting
        $pStmt = $db->prepare("
            SELECT p.current_stock, p.type, b.allow_negative_inventory 
            FROM products p 
            JOIN businesses b ON p.business_id = b.id 
            WHERE p.id = ? AND p.business_id = ? FOR UPDATE
        ");
        $pStmt->execute([$productId, $businessId]);
        $prod = $pStmt->fetch();

        if (!$prod) {
            throw new Exception("Product ID #{$productId} not found.");
        }

        // If product type is Service, skip physical inventory tracking
        if ($prod['type'] === 'Service') {
            return;
        }

        $currentStock = (float)$prod['current_stock'];
        $newStock = $currentStock;

        if ($type === 'IN' || ($type === 'ADJUSTMENT' && $quantity > 0)) {
            $newStock += abs($quantity);
        } else if ($type === 'OUT' || ($type === 'ADJUSTMENT' && $quantity < 0)) {
            $qtyOut = abs($quantity);
            if (!$prod['allow_negative_inventory'] && ($currentStock - $qtyOut) < 0) {
                throw new Exception("Insufficient stock for product. Available: {$currentStock}, Required: {$qtyOut}");
            }
            $newStock -= $qtyOut;
        }

        // Update product stock balance
        $upd = $db->prepare("UPDATE products SET current_stock = ? WHERE id = ?");
        $upd->execute([$newStock, $productId]);

        // Insert transaction record
        $tx = $db->prepare("
            INSERT INTO stock_transactions 
            (business_id, product_id, type, reference_type, reference_id, quantity, unit_price, balance_stock, notes, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $tx->execute([
            $businessId,
            $productId,
            $type,
            $refType,
            $refId,
            $quantity,
            $unitPrice,
            $newStock,
            $notes,
            Auth::getCurrentUserId() ?? 1
        ]);
    }
}
