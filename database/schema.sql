-- GST Billing, Sales & Business Accounting Software Schema
-- Engine: InnoDB, Charset: utf8mb4

CREATE DATABASE IF NOT EXISTS `gst_billing_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `gst_billing_db`;

-- 1. Financial Years
CREATE TABLE IF NOT EXISTS `financial_years` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(50) NOT NULL, -- e.g. "2026-2027"
    `start_date` DATE NOT NULL,
    `end_date` DATE NOT NULL,
    `is_closed` TINYINT(1) DEFAULT 0,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Insert default Financial Year
INSERT INTO `financial_years` (`id`, `name`, `start_date`, `end_date`, `is_closed`) 
VALUES (1, '2026-2027', '2026-04-01', '2027-03-31', 0)
ON DUPLICATE KEY UPDATE `name`=`name`;

-- 2. Users
CREATE TABLE IF NOT EXISTS `users` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(150) NOT NULL UNIQUE,
    `password` VARCHAR(255) NOT NULL,
    `mobile` VARCHAR(20) DEFAULT NULL,
    `role` ENUM('Super Admin', 'Business Owner', 'Admin', 'Accountant', 'Sales User', 'Purchase User', 'Inventory Manager', 'Viewer') NOT NULL DEFAULT 'Business Owner',
    `status` ENUM('active', 'inactive') DEFAULT 'active',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Default admin user (Password: admin123)
INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`) 
VALUES (1, 'Administrator', 'admin@example.com', '$2y$10$r./VslnHtd1CmQa3DA9lzeHNdrhP5W7Nvh0t7cE.B17dKdJlpOCSC', 'Super Admin')
ON DUPLICATE KEY UPDATE `password`=VALUES(`password`);

-- 3. Businesses (Multi-tenant)
CREATE TABLE IF NOT EXISTS `businesses` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `owner_id` INT NOT NULL,
    `business_name` VARCHAR(150) NOT NULL,
    `legal_name` VARCHAR(150) DEFAULT NULL,
    `business_logo` VARCHAR(255) DEFAULT NULL,
    `address` TEXT DEFAULT NULL,
    `state` VARCHAR(100) NOT NULL DEFAULT 'Assam',
    `state_code` VARCHAR(5) NOT NULL DEFAULT '18',
    `district` VARCHAR(100) DEFAULT NULL,
    `city` VARCHAR(100) DEFAULT NULL,
    `pincode` VARCHAR(10) DEFAULT NULL,
    `phone` VARCHAR(20) DEFAULT NULL,
    `email` VARCHAR(150) DEFAULT NULL,
    `website` VARCHAR(150) DEFAULT NULL,
    `gstin` VARCHAR(20) DEFAULT NULL,
    `gst_scheme` ENUM('Regular', 'Composition') DEFAULT 'Regular',
    `pan` VARCHAR(15) DEFAULT NULL,
    `business_type` VARCHAR(50) DEFAULT 'Retail',
    `invoice_prefix` VARCHAR(20) DEFAULT 'INV-',
    `invoice_numbering` ENUM('auto', 'manual') DEFAULT 'auto',
    `bank_name` VARCHAR(100) DEFAULT NULL,
    `account_no` VARCHAR(50) DEFAULT NULL,
    `ifsc_code` VARCHAR(20) DEFAULT NULL,
    `branch` VARCHAR(100) DEFAULT NULL,
    `upi_id` VARCHAR(100) DEFAULT NULL,
    `terms_and_conditions` TEXT DEFAULT NULL,
    `invoice_footer` TEXT DEFAULT NULL,
    `authorized_person` VARCHAR(100) DEFAULT NULL,
    `signature_image` VARCHAR(255) DEFAULT NULL,
    `smtp_host` VARCHAR(150) DEFAULT NULL,
    `smtp_port` INT DEFAULT 587,
    `smtp_encryption` ENUM('ssl', 'tls', 'none') DEFAULT 'tls',
    `smtp_username` VARCHAR(150) DEFAULT NULL,
    `smtp_password` VARCHAR(255) DEFAULT NULL,
    `smtp_from_email` VARCHAR(150) DEFAULT NULL,
    `smtp_from_name` VARCHAR(150) DEFAULT NULL,
    `gemini_api_key` VARCHAR(255) DEFAULT NULL,
    `openai_api_key` VARCHAR(255) DEFAULT NULL,
    `openai_model` VARCHAR(50) DEFAULT 'gpt-5.4-mini',
    `finpay_api_key` VARCHAR(255) DEFAULT NULL,
    `allow_negative_inventory` TINYINT(1) DEFAULT 0,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Insert default demo business
INSERT INTO `businesses` (`id`, `owner_id`, `business_name`, `legal_name`, `state`, `state_code`, `gstin`, `pan`, `invoice_prefix`)
VALUES (1, 1, 'Enterprise Billing Solutions', 'Enterprise Solutions Pvt Ltd', 'Assam', '18', '18AAAAA0000A1Z5', 'AAAAA0000A', 'INV-')
ON DUPLICATE KEY UPDATE `business_name`=`business_name`;

-- 4. Business Users Pivot
CREATE TABLE IF NOT EXISTS `business_users` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `user_id` INT NOT NULL,
    `role` VARCHAR(50) NOT NULL DEFAULT 'Admin',
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
    UNIQUE KEY `bus_user_unique` (`business_id`, `user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `business_users` (`business_id`, `user_id`, `role`) VALUES (1, 1, 'Super Admin') ON DUPLICATE KEY UPDATE `role`=`role`;

-- 5. Customers
CREATE TABLE IF NOT EXISTS `customers` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `company_name` VARCHAR(150) DEFAULT NULL,
    `mobile` VARCHAR(20) DEFAULT NULL,
    `email` VARCHAR(150) DEFAULT NULL,
    `billing_address` TEXT DEFAULT NULL,
    `shipping_address` TEXT DEFAULT NULL,
    `state` VARCHAR(100) NOT NULL DEFAULT 'Assam',
    `state_code` VARCHAR(5) NOT NULL DEFAULT '18',
    `pincode` VARCHAR(10) DEFAULT NULL,
    `gstin` VARCHAR(20) DEFAULT NULL,
    `pan` VARCHAR(15) DEFAULT NULL,
    `is_gst_registered` TINYINT(1) DEFAULT 0,
    `gst_type` VARCHAR(50) DEFAULT 'Regular',
    `customer_type` ENUM('B2B', 'B2C', 'Export') DEFAULT 'B2C',
    `opening_balance` DECIMAL(15,2) DEFAULT 0.00,
    `balance_type` ENUM('Cr', 'Dr') DEFAULT 'Dr',
    `credit_limit` DECIMAL(15,2) DEFAULT 0.00,
    `payment_terms` INT DEFAULT 30, -- Days
    `notes` TEXT DEFAULT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. Suppliers
CREATE TABLE IF NOT EXISTS `suppliers` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `company_name` VARCHAR(150) DEFAULT NULL,
    `mobile` VARCHAR(20) DEFAULT NULL,
    `email` VARCHAR(150) DEFAULT NULL,
    `address` TEXT DEFAULT NULL,
    `state` VARCHAR(100) NOT NULL DEFAULT 'Assam',
    `state_code` VARCHAR(5) NOT NULL DEFAULT '18',
    `pincode` VARCHAR(10) DEFAULT NULL,
    `gstin` VARCHAR(20) DEFAULT NULL,
    `pan` VARCHAR(15) DEFAULT NULL,
    `opening_balance` DECIMAL(15,2) DEFAULT 0.00,
    `balance_type` ENUM('Cr', 'Dr') DEFAULT 'Cr',
    `payment_terms` INT DEFAULT 30,
    `notes` TEXT DEFAULT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. Product Categories & Units
CREATE TABLE IF NOT EXISTS `product_categories` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `units` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `unit_name` VARCHAR(50) NOT NULL, -- e.g. PCS, KGS, BOX, MTR
    `short_code` VARCHAR(20) NOT NULL,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. Products & Services
CREATE TABLE IF NOT EXISTS `products` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `type` ENUM('Product', 'Service') DEFAULT 'Product',
    `name` VARCHAR(200) NOT NULL,
    `sku` VARCHAR(100) DEFAULT NULL,
    `hsn_sac` VARCHAR(20) DEFAULT NULL,
    `category_id` INT DEFAULT NULL,
    `brand` VARCHAR(100) DEFAULT NULL,
    `unit` VARCHAR(50) DEFAULT 'Service',
    `purchase_price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `selling_price` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `mrp` DECIMAL(15,2) DEFAULT 0.00,
    `gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 18.00, -- e.g. 0, 5, 12, 18, 28
    `cess_rate` DECIMAL(5,2) DEFAULT 0.00,
    `opening_stock` DECIMAL(15,3) DEFAULT 0.000,
    `current_stock` DECIMAL(15,3) DEFAULT 0.000,
    `minimum_stock` DECIMAL(15,3) DEFAULT 5.000,
    `barcode` VARCHAR(100) DEFAULT NULL,
    `description` TEXT DEFAULT NULL,
    `image` VARCHAR(255) DEFAULT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    INDEX (`business_id`, `barcode`),
    INDEX (`business_id`, `hsn_sac`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. Warehouses
CREATE TABLE IF NOT EXISTS `warehouses` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `location` TEXT DEFAULT NULL,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. Quotations / Estimates
CREATE TABLE IF NOT EXISTS `quotations` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `financial_year_id` INT NOT NULL,
    `customer_id` INT NOT NULL,
    `quotation_no` VARCHAR(50) NOT NULL,
    `quotation_date` DATE NOT NULL,
    `valid_until` DATE DEFAULT NULL,
    `status` ENUM('Draft', 'Sent', 'Accepted', 'Rejected', 'Expired', 'Converted') DEFAULT 'Draft',
    `subtotal` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `discount_amount` DECIMAL(15,2) DEFAULT 0.00,
    `tax_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `grand_total` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `notes` TEXT DEFAULT NULL,
    `terms` TEXT DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `quotation_items` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `quotation_id` INT NOT NULL,
    `product_id` INT NOT NULL,
    `hsn_sac` VARCHAR(20) DEFAULT NULL,
    `quantity` DECIMAL(15,3) NOT NULL,
    `unit` VARCHAR(50) DEFAULT 'PCS',
    `rate` DECIMAL(15,2) NOT NULL,
    `discount` DECIMAL(15,2) DEFAULT 0.00,
    `gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    `taxable_amount` DECIMAL(15,2) NOT NULL,
    `tax_amount` DECIMAL(15,2) NOT NULL,
    `total_amount` DECIMAL(15,2) NOT NULL,
    FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. Sales Invoices
CREATE TABLE IF NOT EXISTS `sales_invoices` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `financial_year_id` INT NOT NULL,
    `customer_id` INT NOT NULL,
    `invoice_type` ENUM('Tax Invoice', 'Bill of Supply', 'Export Invoice', 'Proforma Invoice') DEFAULT 'Tax Invoice',
    `invoice_no` VARCHAR(50) NOT NULL,
    `invoice_date` DATE NOT NULL,
    `due_date` DATE DEFAULT NULL,
    `place_of_supply` VARCHAR(100) NOT NULL,
    `place_of_supply_code` VARCHAR(5) NOT NULL,
    `is_interstate` TINYINT(1) DEFAULT 0,
    `subtotal` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `discount_type` ENUM('fixed', 'percentage') DEFAULT 'fixed',
    `discount_value` DECIMAL(15,2) DEFAULT 0.00,
    `discount_amount` DECIMAL(15,2) DEFAULT 0.00,
    `taxable_value` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `cgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `sgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `igst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `cess_amount` DECIMAL(15,2) DEFAULT 0.00,
    `round_off` DECIMAL(5,2) DEFAULT 0.00,
    `grand_total` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `paid_amount` DECIMAL(15,2) DEFAULT 0.00,
    `due_amount` DECIMAL(15,2) DEFAULT 0.00,
    `payment_status` ENUM('Unpaid', 'Partially Paid', 'Paid', 'Overdue') DEFAULT 'Unpaid',
    `status` ENUM('Active', 'Cancelled') DEFAULT 'Active',
    `notes` TEXT DEFAULT NULL,
    `terms` TEXT DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE,
    UNIQUE KEY `bus_inv_unique` (`business_id`, `financial_year_id`, `invoice_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `sales_invoice_items` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `sales_invoice_id` INT NOT NULL,
    `product_id` INT NOT NULL,
    `hsn_sac` VARCHAR(20) DEFAULT NULL,
    `quantity` DECIMAL(15,3) NOT NULL,
    `unit` VARCHAR(50) DEFAULT 'PCS',
    `rate` DECIMAL(15,2) NOT NULL,
    `is_inclusive` TINYINT(1) DEFAULT 0,
    `discount_amount` DECIMAL(15,2) DEFAULT 0.00,
    `taxable_value` DECIMAL(15,2) NOT NULL,
    `gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    `cgst_rate` DECIMAL(5,2) DEFAULT 0.00,
    `cgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `sgst_rate` DECIMAL(5,2) DEFAULT 0.00,
    `sgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `igst_rate` DECIMAL(5,2) DEFAULT 0.00,
    `igst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `cess_rate` DECIMAL(5,2) DEFAULT 0.00,
    `cess_amount` DECIMAL(15,2) DEFAULT 0.00,
    `total_amount` DECIMAL(15,2) NOT NULL,
    FOREIGN KEY (`sales_invoice_id`) REFERENCES `sales_invoices`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 12. Purchases
CREATE TABLE IF NOT EXISTS `purchases` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `financial_year_id` INT NOT NULL,
    `supplier_id` INT NOT NULL,
    `supplier_invoice_no` VARCHAR(100) DEFAULT NULL,
    `purchase_no` VARCHAR(50) NOT NULL,
    `purchase_date` DATE NOT NULL,
    `due_date` DATE DEFAULT NULL,
    `place_of_supply` VARCHAR(100) NOT NULL,
    `is_interstate` TINYINT(1) DEFAULT 0,
    `subtotal` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `discount_amount` DECIMAL(15,2) DEFAULT 0.00,
    `taxable_value` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `cgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `sgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `igst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `cess_amount` DECIMAL(15,2) DEFAULT 0.00,
    `round_off` DECIMAL(5,2) DEFAULT 0.00,
    `grand_total` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
    `paid_amount` DECIMAL(15,2) DEFAULT 0.00,
    `due_amount` DECIMAL(15,2) DEFAULT 0.00,
    `payment_status` ENUM('Unpaid', 'Partially Paid', 'Paid', 'Overdue') DEFAULT 'Unpaid',
    `status` ENUM('Active', 'Cancelled') DEFAULT 'Active',
    `notes` TEXT DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `purchase_items` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `purchase_id` INT NOT NULL,
    `product_id` INT NOT NULL,
    `hsn_sac` VARCHAR(20) DEFAULT NULL,
    `quantity` DECIMAL(15,3) NOT NULL,
    `unit` VARCHAR(50) DEFAULT 'PCS',
    `purchase_rate` DECIMAL(15,2) NOT NULL,
    `discount_amount` DECIMAL(15,2) DEFAULT 0.00,
    `taxable_value` DECIMAL(15,2) NOT NULL,
    `gst_rate` DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    `cgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `sgst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `igst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `cess_amount` DECIMAL(15,2) DEFAULT 0.00,
    `total_amount` DECIMAL(15,2) NOT NULL,
    FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 13. Sales Returns & Purchase Returns (Credit / Debit Notes)
CREATE TABLE IF NOT EXISTS `sales_returns` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `sales_invoice_id` INT NOT NULL,
    `customer_id` INT NOT NULL,
    `return_no` VARCHAR(50) NOT NULL,
    `return_date` DATE NOT NULL,
    `total_taxable` DECIMAL(15,2) NOT NULL,
    `total_cgst` DECIMAL(15,2) DEFAULT 0.00,
    `total_sgst` DECIMAL(15,2) DEFAULT 0.00,
    `total_igst` DECIMAL(15,2) DEFAULT 0.00,
    `grand_total` DECIMAL(15,2) NOT NULL,
    `reason` VARCHAR(255) DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`sales_invoice_id`) REFERENCES `sales_invoices`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `purchase_returns` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `purchase_id` INT NOT NULL,
    `supplier_id` INT NOT NULL,
    `return_no` VARCHAR(50) NOT NULL,
    `return_date` DATE NOT NULL,
    `total_taxable` DECIMAL(15,2) NOT NULL,
    `total_cgst` DECIMAL(15,2) DEFAULT 0.00,
    `total_sgst` DECIMAL(15,2) DEFAULT 0.00,
    `total_igst` DECIMAL(15,2) DEFAULT 0.00,
    `grand_total` DECIMAL(15,2) NOT NULL,
    `reason` VARCHAR(255) DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 14. Stock Transactions (Inventory Log)
CREATE TABLE IF NOT EXISTS `stock_transactions` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `product_id` INT NOT NULL,
    `type` ENUM('IN', 'OUT', 'ADJUSTMENT') NOT NULL,
    `reference_type` ENUM('SALES', 'PURCHASE', 'SALES_RETURN', 'PURCHASE_RETURN', 'ADJUSTMENT', 'OPENING') NOT NULL,
    `reference_id` INT DEFAULT NULL,
    `quantity` DECIMAL(15,3) NOT NULL,
    `unit_price` DECIMAL(15,2) DEFAULT 0.00,
    `balance_stock` DECIMAL(15,3) NOT NULL,
    `notes` VARCHAR(255) DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 15. Payments (In & Out)
CREATE TABLE IF NOT EXISTS `payments` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `payment_type` ENUM('RECEIVED', 'MADE') NOT NULL,
    `party_type` ENUM('CUSTOMER', 'SUPPLIER') NOT NULL,
    `party_id` INT NOT NULL,
    `receipt_no` VARCHAR(50) NOT NULL,
    `payment_date` DATE NOT NULL,
    `mode` ENUM('Cash', 'Bank', 'UPI', 'Card', 'Cheque', 'Other') DEFAULT 'Cash',
    `amount` DECIMAL(15,2) NOT NULL,
    `reference_no` VARCHAR(100) DEFAULT NULL, -- Transaction ID / Cheque No
    `notes` TEXT DEFAULT NULL,
    `status` ENUM('Active', 'Reversed') DEFAULT 'Active',
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `payment_allocations` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `payment_id` INT NOT NULL,
    `invoice_type` ENUM('SALES', 'PURCHASE') NOT NULL,
    `invoice_id` INT NOT NULL,
    `allocated_amount` DECIMAL(15,2) NOT NULL,
    FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 16. Multi-Account Banking & Cash Accounts
CREATE TABLE IF NOT EXISTS `bank_accounts` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `account_name` VARCHAR(150) NOT NULL,
    `account_type` ENUM('Bank', 'Cash', 'Wallet', 'Other') DEFAULT 'Bank',
    `account_category` ENUM('financial', 'partner') DEFAULT 'financial',
    `parent_account_id` INT DEFAULT NULL,
    `partner_name` VARCHAR(100) DEFAULT NULL,
    `partner_share_pct` DECIMAL(5,2) DEFAULT NULL,
    `account_number` VARCHAR(50) DEFAULT NULL,
    `bank_name` VARCHAR(100) DEFAULT NULL,
    `ifsc_code` VARCHAR(20) DEFAULT NULL,
    `branch` VARCHAR(100) DEFAULT NULL,
    `opening_balance` DECIMAL(15,2) DEFAULT 0.00,
    `notes` TEXT DEFAULT NULL,
    `is_default` TINYINT(1) DEFAULT 0,
    `status` ENUM('active', 'inactive') DEFAULT 'active',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 16.1 Income Heads (Categories) & Incomes
CREATE TABLE IF NOT EXISTS `income_categories` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `head_type` VARCHAR(50) DEFAULT 'Direct Income',
    `description` VARCHAR(255) DEFAULT NULL,
    `status` ENUM('active', 'inactive') DEFAULT 'active',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `incomes` (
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
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 16.2 Account Transfers (Between Accounts)
CREATE TABLE IF NOT EXISTS `account_transfers` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `from_account_id` INT NOT NULL,
    `to_account_id` INT NOT NULL,
    `transfer_date` DATE NOT NULL,
    `amount` DECIMAL(15,2) NOT NULL,
    `reference_no` VARCHAR(100) DEFAULT NULL,
    `notes` TEXT DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`from_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT,
    FOREIGN KEY (`to_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 16.3 Expense Heads (Categories) & Expenses
CREATE TABLE IF NOT EXISTS `expense_categories` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `head_type` VARCHAR(50) DEFAULT 'Indirect Expense',
    `description` VARCHAR(255) DEFAULT NULL,
    `status` ENUM('active', 'inactive') DEFAULT 'active',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `expenses` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `account_id` INT DEFAULT NULL,
    `expense_category_id` INT NOT NULL,
    `expense_date` DATE NOT NULL,
    `amount` DECIMAL(15,2) NOT NULL,
    `gst_applicable` TINYINT(1) DEFAULT 0,
    `gst_amount` DECIMAL(15,2) DEFAULT 0.00,
    `payment_mode` ENUM('Cash', 'Bank', 'UPI', 'Card', 'Cheque', 'Other') DEFAULT 'Cash',
    `reference_no` VARCHAR(100) DEFAULT NULL,
    `vendor_name` VARCHAR(150) DEFAULT NULL,
    `supplier_id` INT DEFAULT NULL,
    `description` TEXT DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`expense_category_id`) REFERENCES `expense_categories`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 17. Chart of Accounts & Double-Entry Accounting
CREATE TABLE IF NOT EXISTS `accounts` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `type` ENUM('Asset', 'Liability', 'Equity', 'Income', 'Expense') NOT NULL,
    `subtype` VARCHAR(50) DEFAULT NULL,
    `balance` DECIMAL(15,2) DEFAULT 0.00,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    UNIQUE KEY `bus_account_code` (`business_id`, `code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `journal_entries` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `entry_date` DATE NOT NULL,
    `reference_type` VARCHAR(50) DEFAULT NULL, -- SALES, PURCHASE, PAYMENT, EXPENSE
    `reference_id` INT DEFAULT NULL,
    `narration` TEXT DEFAULT NULL,
    `created_by` INT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `journal_entry_items` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `journal_entry_id` INT NOT NULL,
    `account_id` INT NOT NULL,
    `debit` DECIMAL(15,2) DEFAULT 0.00,
    `credit` DECIMAL(15,2) DEFAULT 0.00,
    FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 18. Audit Logs
CREATE TABLE IF NOT EXISTS `audit_logs` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT DEFAULT NULL,
    `user_id` INT DEFAULT NULL,
    `action` VARCHAR(100) NOT NULL, -- e.g. CREATE_INVOICE, CANCEL_INVOICE, LOGIN
    `module` VARCHAR(50) NOT NULL,
    `record_id` INT DEFAULT NULL,
    `ip_address` VARCHAR(45) DEFAULT NULL,
    `details` JSON DEFAULT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 19. Communication Templates (SMS & Email)
CREATE TABLE IF NOT EXISTS `communication_templates` (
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
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 20. Communication Delivery Logs
CREATE TABLE IF NOT EXISTS `communication_logs` (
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
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 21. Multi-Account Bank & Cash Accounts
CREATE TABLE IF NOT EXISTS `bank_accounts` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `account_name` VARCHAR(150) NOT NULL,
    `account_type` ENUM('Bank', 'Cash', 'Wallet', 'Other') DEFAULT 'Bank',
    `account_category` ENUM('financial', 'partner') DEFAULT 'financial',
    `parent_account_id` INT DEFAULT NULL,
    `partner_name` VARCHAR(100) DEFAULT NULL,
    `partner_share_pct` DECIMAL(5,2) DEFAULT NULL,
    `account_number` VARCHAR(50) DEFAULT NULL,
    `bank_name` VARCHAR(100) DEFAULT NULL,
    `ifsc_code` VARCHAR(20) DEFAULT NULL,
    `branch` VARCHAR(100) DEFAULT NULL,
    `opening_balance` DECIMAL(15,2) DEFAULT 0.00,
    `notes` TEXT DEFAULT NULL,
    `is_default` TINYINT(1) DEFAULT 0,
    `status` ENUM('active', 'inactive') DEFAULT 'active',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 22. Incomes & Income Heads
CREATE TABLE IF NOT EXISTS `income_categories` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `business_id` INT NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `head_type` VARCHAR(50) DEFAULT 'Direct Income',
    `description` VARCHAR(255) DEFAULT NULL,
    `status` ENUM('active', 'inactive') DEFAULT 'active',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `incomes` (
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
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 23. Account Transfers
CREATE TABLE IF NOT EXISTS `account_transfers` (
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
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`from_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT,
    FOREIGN KEY (`to_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 24. Partner Profit Splits (20% Company, 48% Koushik, 32% Mumshad)
CREATE TABLE IF NOT EXISTS `partner_splits` (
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
    FOREIGN KEY (`business_id`) REFERENCES `businesses`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`source_account_id`) REFERENCES `bank_accounts`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


