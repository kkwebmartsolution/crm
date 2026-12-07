<?php
/**
 * Double-Entry Accounting Engine & Financial Reporting
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/Auth.php';

class AccountingEngine {

    /**
     * Initializes default Chart of Accounts for a new business if not existing
     */
    public static function initializeAccounts(int $businessId): void {
        $db = Database::getConnection();
        
        $defaultAccounts = [
            ['1010', 'Cash on Hand', 'Asset', 'Cash'],
            ['1020', 'Bank Account', 'Asset', 'Bank'],
            ['1030', 'Accounts Receivable (Customers)', 'Asset', 'Receivable'],
            ['1040', 'Inventory Asset', 'Asset', 'Inventory'],
            ['1050', 'Input CGST', 'Asset', 'GST Input'],
            ['1051', 'Input SGST', 'Asset', 'GST Input'],
            ['1052', 'Input IGST', 'Asset', 'GST Input'],
            ['2010', 'Accounts Payable (Suppliers)', 'Liability', 'Payable'],
            ['2020', 'Output CGST', 'Liability', 'GST Output'],
            ['2021', 'Output SGST', 'Liability', 'GST Output'],
            ['2022', 'Output IGST', 'Liability', 'GST Output'],
            ['3010', 'Owner Equity / Capital', 'Equity', 'Capital'],
            ['4010', 'Sales Revenue', 'Income', 'Sales'],
            ['5010', 'Purchase Account', 'Expense', 'Cost of Goods'],
            ['5020', 'General Expenses', 'Expense', 'Operating Expense']
        ];

        $stmt = $db->prepare("
            INSERT IGNORE INTO accounts (business_id, code, name, type, subtype)
            VALUES (?, ?, ?, ?, ?)
        ");
        foreach ($defaultAccounts as $acc) {
            $stmt->execute([$businessId, $acc[0], $acc[1], $acc[2], $acc[3]]);
        }
    }

    /**
     * Gets Account ID by code for current business
     */
    public static function getAccountId(string $code): int {
        $db = Database::getConnection();
        $businessId = Auth::getCurrentBusinessId();

        self::initializeAccounts($businessId);

        $stmt = $db->prepare("SELECT id FROM accounts WHERE business_id = ? AND code = ?");
        $stmt->execute([$businessId, $code]);
        $row = $stmt->fetch();
        return $row ? (int)$row['id'] : 0;
    }

    /**
     * Posts a balanced Double-Entry Journal Entry
     */
    public static function postJournalEntry(
        string $date,
        string $refType,
        int $refId,
        string $narration,
        array $debitCredits // Array of ['code' => '1030', 'debit' => 100.00, 'credit' => 0.00]
    ): void {
        $db = Database::getConnection();
        $businessId = Auth::getCurrentBusinessId();

        // Verify balance
        $totalDebit = 0.00;
        $totalCredit = 0.00;
        foreach ($debitCredits as $line) {
            $totalDebit += $line['debit'] ?? 0.00;
            $totalCredit += $line['credit'] ?? 0.00;
        }

        if (round($totalDebit, 2) !== round($totalCredit, 2)) {
            throw new Exception("Unbalanced Journal Entry! Total Debit ({$totalDebit}) != Total Credit ({$totalCredit}).");
        }

        // Insert Header
        $stmt = $db->prepare("
            INSERT INTO journal_entries (business_id, entry_date, reference_type, reference_id, narration, created_by)
            VALUES (?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $businessId,
            $date,
            $refType,
            $refId,
            $narration,
            Auth::getCurrentUserId() ?? 1
        ]);
        $journalId = (int)$db->lastInsertId();

        // Insert Items & Update Account Balances
        $itemStmt = $db->prepare("
            INSERT INTO journal_entry_items (journal_entry_id, account_id, debit, credit)
            VALUES (?, ?, ?, ?)
        ");
        $balStmt = $db->prepare("UPDATE accounts SET balance = balance + ? - ? WHERE id = ?");

        foreach ($debitCredits as $line) {
            $accId = self::getAccountId($line['code']);
            if ($accId > 0) {
                $deb = (float)($line['debit'] ?? 0.00);
                $cred = (float)($line['credit'] ?? 0.00);
                $itemStmt->execute([$journalId, $accId, $deb, $cred]);
                $balStmt->execute([$deb, $cred, $accId]);
            }
        }
    }

    /**
     * Post Sales Invoice Journal Entry
     */
    public static function postSalesAccounting(array $invoice): void {
        $lines = [];
        // Receivable / Cash (Debit)
        $lines[] = ['code' => '1030', 'debit' => $invoice['grand_total'], 'credit' => 0.00];

        // Sales Revenue (Credit)
        $lines[] = ['code' => '4010', 'debit' => 0.00, 'credit' => $invoice['taxable_value']];

        // Taxes Output (Credit)
        if ($invoice['cgst_amount'] > 0) {
            $lines[] = ['code' => '2020', 'debit' => 0.00, 'credit' => $invoice['cgst_amount']];
        }
        if ($invoice['sgst_amount'] > 0) {
            $lines[] = ['code' => '2021', 'debit' => 0.00, 'credit' => $invoice['sgst_amount']];
        }
        if ($invoice['igst_amount'] > 0) {
            $lines[] = ['code' => '2022', 'debit' => 0.00, 'credit' => $invoice['igst_amount']];
        }

        self::postJournalEntry(
            $invoice['invoice_date'],
            'SALES',
            $invoice['id'],
            "Sales Invoice #" . $invoice['invoice_no'],
            $lines
        );
    }

    /**
     * Post Purchase Invoice Journal Entry
     */
    public static function postPurchaseAccounting(array $purchase): void {
        $lines = [];
        // Purchase Expense (Debit)
        $lines[] = ['code' => '5010', 'debit' => $purchase['taxable_value'], 'credit' => 0.00];

        // Input Taxes (Debit)
        if ($purchase['cgst_amount'] > 0) {
            $lines[] = ['code' => '1050', 'debit' => $purchase['cgst_amount'], 'credit' => 0.00];
        }
        if ($purchase['sgst_amount'] > 0) {
            $lines[] = ['code' => '1051', 'debit' => $purchase['sgst_amount'], 'credit' => 0.00];
        }
        if ($purchase['igst_amount'] > 0) {
            $lines[] = ['code' => '1052', 'debit' => $purchase['igst_amount'], 'credit' => 0.00];
        }

        // Payable / Cash (Credit)
        $lines[] = ['code' => '2010', 'debit' => 0.00, 'credit' => $purchase['grand_total']];

        self::postJournalEntry(
            $purchase['purchase_date'],
            'PURCHASE',
            $purchase['id'],
            "Purchase Bill #" . $purchase['purchase_no'],
            $lines
        );
    }
}
