-- Run with php cron/migrate_followup_reminders.php (idempotent column checks).
-- Existing date-only follow-ups are preserved; set a time before reminders can run.
ALTER TABLE users ADD COLUMN whatsapp_number VARCHAR(20) DEFAULT NULL;
ALTER TABLE crm_leads ADD COLUMN follow_up_at DATETIME DEFAULT NULL;
ALTER TABLE crm_leads ADD COLUMN follow_up_status VARCHAR(20) NOT NULL DEFAULT 'Scheduled';
ALTER TABLE crm_leads ADD COLUMN follow_up_remarks TEXT DEFAULT NULL;
ALTER TABLE crm_leads ADD COLUMN reminder_enabled TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE crm_leads ADD COLUMN reminder_minutes INT DEFAULT NULL;
ALTER TABLE crm_leads ADD COLUMN reminder_id BIGINT DEFAULT NULL;
ALTER TABLE crm_leads ADD INDEX reminder_scan (business_id,id);
CREATE TABLE IF NOT EXISTS crm_reminder_settings (
 business_id INT PRIMARY KEY, enabled TINYINT(1) NOT NULL DEFAULT 0,
 minutes_before INT NOT NULL DEFAULT 60, admin_phone VARCHAR(20) NOT NULL DEFAULT '',
 admin_name VARCHAR(150) NOT NULL DEFAULT 'Administrator', send_to_employee TINYINT(1) NOT NULL DEFAULT 1,
 admin_fallback TINYINT(1) NOT NULL DEFAULT 1, retries_enabled TINYINT(1) NOT NULL DEFAULT 1,
 hour_template VARCHAR(100) NOT NULL DEFAULT 'customer_followup_reminder',
 generic_template VARCHAR(100) NOT NULL DEFAULT '', language_code VARCHAR(20) NOT NULL DEFAULT 'en_US',
 batch_size INT NOT NULL DEFAULT 50, sync_cursor INT NOT NULL DEFAULT 0,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE crm_reminder_settings ALTER COLUMN language_code SET DEFAULT 'en_US';
CREATE TABLE IF NOT EXISTS crm_followup_reminders (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, business_id INT NOT NULL, lead_id INT NOT NULL,
 signature CHAR(64) NOT NULL, scheduled_at DATETIME NOT NULL, follow_up_at DATETIME NOT NULL,
 recipient_phone VARCHAR(20) NOT NULL DEFAULT '', recipient_name VARCHAR(150) NOT NULL,
 employee_id INT DEFAULT NULL, employee_name VARCHAR(150) DEFAULT NULL,
 customer_name VARCHAR(150) NOT NULL, customer_phone VARCHAR(20) DEFAULT NULL, remarks TEXT,
 status ENUM('Pending','Processing','Accepted','Delivered','Read','Failed','Cancelled','Skipped') NOT NULL DEFAULT 'Pending',
 attempts INT NOT NULL DEFAULT 0, retry_count INT NOT NULL DEFAULT 0, next_retry_at DATETIME DEFAULT NULL,
 retryable TINYINT(1) NOT NULL DEFAULT 0, ambiguous TINYINT(1) NOT NULL DEFAULT 0,
 sent_at DATETIME DEFAULT NULL, processing_at DATETIME DEFAULT NULL,
 message_id VARCHAR(191) DEFAULT NULL, provider_message_id VARCHAR(191) DEFAULT NULL,
 template_name VARCHAR(100) DEFAULT NULL, api_error VARCHAR(1000) DEFAULT NULL,
 created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL,
 UNIQUE KEY message_id (message_id), INDEX provider_message (provider_message_id),
 INDEX due_queue (status,scheduled_at,next_retry_at), INDEX business_history (business_id,id),
 INDEX lead_history (lead_id,id), INDEX employee_history (business_id,employee_id,scheduled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
