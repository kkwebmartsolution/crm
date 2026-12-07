<?php
/**
 * Utility Helpers & Security Methods
 */

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

class Helpers {
    
    // JSON Response helper
    public static function jsonResponse(bool $success, string $message, $data = null, int $statusCode = 200): void {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'success' => $success,
            'message' => $message,
            'data' => $data,
            'timestamp' => date('Y-m-d H:i:s')
        ]);
        exit;
    }

    // CSRF Token Generation
    public static function generateCsrfToken(): string {
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['csrf_token'];
    }

    // CSRF Token Validation
    public static function verifyCsrfToken(?string $token): bool {
        if (empty($_SESSION['csrf_token']) || empty($token)) {
            return false;
        }
        return hash_equals($_SESSION['csrf_token'], $token);
    }

    // INR Currency Formatter
    public static function formatCurrency(float $amount): string {
        return '₹ ' . number_format($amount, 2, '.', ',');
    }

    // Indian Date Formatter (DD-MM-YYYY)
    public static function formatDate(?string $dateStr): string {
        if (empty($dateStr)) return '-';
        return date('d-m-Y', strtotime($dateStr));
    }

    // Sanitize string
    public static function sanitize(?string $data): string {
        if ($data === null) return '';
        return htmlspecialchars(trim($data), ENT_QUOTES, 'UTF-8');
    }

    // Format note with markdown bold support (**bold**) and line breaks
    public static function formatNote(?string $text): string {
        if ($text === null || trim($text) === '') return '';
        $safe = self::sanitize($text);
        // Convert **text** to <strong>text</strong>
        $boldParsed = preg_replace('/\*\*(.*?)\*\*/s', '<strong>$1</strong>', $safe);
        return nl2br($boldParsed);
    }

    // Convert Number to Words (Indian Numbering System)
    public static function numberToWords(float $number): string {
        $no = floor($number);
        $point = round($number - $no, 2) * 100;
        $hundred = null;
        $digits_1 = strlen($no);
        $i = 0;
        $str = array();
        $words = array(
            0 => '', 1 => 'One', 2 => 'Two', 3 => 'Three', 4 => 'Four', 5 => 'Five',
            6 => 'Six', 7 => 'Seven', 8 => 'Eight', 9 => 'Nine', 10 => 'Ten',
            11 => 'Eleven', 12 => 'Twelve', 13 => 'Thirteen', 14 => 'Fourteen',
            15 => 'Fifteen', 16 => 'Sixteen', 17 => 'Seventeen', 18 => 'Eighteen',
            19 => 'Nineteen', 20 => 'Twenty', 30 => 'Thirty', 40 => 'Forty',
            50 => 'Fifty', 60 => 'Sixty', 70 => 'Seventy', 80 => 'Eighty', 90 => 'Ninety'
        );
        $digits = array('', 'Hundred', 'Thousand', 'Lakh', 'Crore');

        while ($i < $digits_1) {
            $divider = ($i == 2) ? 10 : 100;
            $number_chunk = floor($no % $divider);
            $no = floor($no / $divider);
            $i += ($divider == 10) ? 1 : 2;
            if ($number_chunk) {
                $plural = (($counter = count($str)) && $number_chunk > 9) ? 's' : null;
                $hundred = ($counter == 1 && $str[0]) ? ' and ' : null;
                $str[] = ($number_chunk < 21) ? $words[$number_chunk] . ' ' . $digits[$counter] . $plural . ' ' . $hundred
                    : $words[floor($number_chunk / 10) * 10] . ' ' . $words[$number_chunk % 10] . ' ' . $digits[$counter] . $plural . ' ' . $hundred;
            } else {
                $str[] = null;
            }
        }
        
        $rupees = implode('', array_reverse($str));
        $paise = ($point > 0) ? " and " . ($words[$point / 10] . " " . $words[$point % 10]) . ' Paise' : '';
        return ($rupees ? $rupees . ' Rupees' : 'Zero Rupees') . $paise . ' Only';
    }

    // State Code Map for GST
    public static array $gstStateCodes = [
        '01' => 'Jammu and Kashmir', '02' => 'Himachal Pradesh', '03' => 'Punjab',
        '04' => 'Chandigarh', '05' => 'Uttarakhand', '06' => 'Haryana',
        '07' => 'Delhi', '08' => 'Rajasthan', '09' => 'Uttar Pradesh',
        '10' => 'Bihar', '11' => 'Sikkim', '12' => 'Arunachal Pradesh',
        '13' => 'Nagaland', '14' => 'Manipur', '15' => 'Mizoram',
        '16' => 'Tripura', '17' => 'Meghalaya', '18' => 'Assam',
        '19' => 'West Bengal', '20' => 'Jharkhand', '21' => 'Odisha',
        '22' => 'Chhattisgarh', '23' => 'Madhya Pradesh', '24' => 'Gujarat',
        '26' => 'Dadra and Nagar Haveli & Daman & Diu', '27' => 'Maharashtra',
        '29' => 'Karnataka', '30' => 'Goa', '31' => 'Lakshadweep',
        '32' => 'Kerala', '33' => 'Tamil Nadu', '34' => 'Puducherry',
        '35' => 'Andaman and Nicobar Islands', '36' => 'Telangana', '37' => 'Andhra Pradesh',
        '38' => 'Ladakh', '97' => 'Other Territory', '99' => 'Centre Jurisdiction'
    ];

    /**
     * Robust extraction of UIDAI / Gateway Request or Reference ID from Aadhaar verification responses
     */
    public static function extractAadhaarReqId($resArr, string $default = ''): string {
        if (!is_array($resArr)) {
            return $default;
        }

        $keys = [
            'ReqId', 'reqId', 'req_id', 'REQ_ID',
            'request_id', 'requestId', 'REQUEST_ID',
            'REFID', 'RefId', 'ref_id', 'refid',
            'reference_id', 'referenceId', 'REFERENCE_ID',
            'client_id', 'clientId', 'CLIENT_ID',
            'txnid', 'txn_id', 'TXNID', 'TXNNO', 'REQUESTTXNID', 'OPTXNID',
            'orderid', 'order_id'
        ];

        // 1. Direct match in root
        foreach ($keys as $k) {
            if (isset($resArr[$k]) && is_scalar($resArr[$k])) {
                $val = trim((string) $resArr[$k]);
                if ($val !== '' && !in_array(strtoupper($val), ['200', 'SUCCESS', 'FAILED', 'COMPLETED', 'TRUE', 'FALSE', 'NULL'])) {
                    return $val;
                }
            }
        }

        // 2. Sub-arrays
        foreach (['data', 'result', 'response', 'payload', 'details', 'body'] as $sub) {
            if (!empty($resArr[$sub]) && is_array($resArr[$sub])) {
                foreach ($keys as $k) {
                    if (isset($resArr[$sub][$k]) && is_scalar($resArr[$sub][$k])) {
                        $val = trim((string) $resArr[$sub][$k]);
                        if ($val !== '' && !in_array(strtoupper($val), ['200', 'SUCCESS', 'FAILED', 'COMPLETED', 'TRUE', 'FALSE', 'NULL'])) {
                            return $val;
                        }
                    }
                }
            }
        }

        // 3. Fallback: inspect any key containing 'req', 'ref', 'client', or 'txn'
        $deepSearch = function ($arr) use (&$deepSearch) {
            if (!is_array($arr)) return '';
            foreach ($arr as $k => $v) {
                if (is_scalar($v)) {
                    $kLower = strtolower((string)$k);
                    if (str_contains($kLower, 'req') || str_contains($kLower, 'ref') || str_contains($kLower, 'client') || str_contains($kLower, 'txn')) {
                        $vStr = trim((string)$v);
                        if (strlen($vStr) >= 6 && !in_array(strtoupper($vStr), ['SUCCESS', 'FAILED', 'COMPLETED', '200'])) {
                            return $vStr;
                        }
                    }
                } elseif (is_array($v)) {
                    $found = $deepSearch($v);
                    if (!empty($found)) return $found;
                }
            }
            return '';
        };

        $found = $deepSearch($resArr);
        return !empty($found) ? $found : $default;
    }

    /**
     * Resolve active financial year ID based on session, business config, or document date
     */
    public static function resolveFinancialYearId(PDO $db, int $businessId, ?string $docDate = null): int {
        // 1. If date falls within a specific financial year range
        if (!empty($docDate) && $docDate !== '0000-00-00') {
            try {
                $stmt = $db->prepare("SELECT id FROM financial_years WHERE ? BETWEEN start_date AND end_date LIMIT 1");
                $stmt->execute([$docDate]);
                $matchedId = $stmt->fetchColumn();
                if ($matchedId) {
                    return (int) $matchedId;
                }
            } catch (Exception $e) {}
        }

        // 2. Check active session financial year
        if (!empty($_SESSION['current_financial_year_id'])) {
            return (int) $_SESSION['current_financial_year_id'];
        }

        // 3. Check business configured current FY
        try {
            $curFy = (int) $db->query("SELECT current_financial_year_id FROM businesses WHERE id = {$businessId}")->fetchColumn();
            if ($curFy > 0) {
                $_SESSION['current_financial_year_id'] = $curFy;
                return $curFy;
            }
        } catch (Exception $e) {}

        // 4. Fallback: newest open FY
        try {
            $defId = (int) $db->query("SELECT id FROM financial_years WHERE is_closed = 0 ORDER BY start_date DESC LIMIT 1")->fetchColumn();
            if ($defId > 0) {
                return $defId;
            }
        } catch (Exception $e) {}

        return 1;
    }

    /**
     * Resolves the active financial year scope for accounting statements, ledgers and reports.
     * Respects:
     * 1. Explicit request parameter ($requestedFy: int or 'all')
     * 2. Active user session ($_SESSION['current_financial_year_id'])
     * 3. Business configured current FY (businesses.current_financial_year_id)
     * 4. Most recent active financial year in DB
     */
    public static function getActiveFinancialYearScope(PDO $db, int $businessId, $requestedFy = null): array {
        // If explicitly requested 'all'
        if ($requestedFy === 'all' || (isset($_GET['financial_year_id']) && $_GET['financial_year_id'] === 'all')) {
            return [
                'is_all' => true,
                'financial_year_id' => null,
                'name' => 'All Financial Years',
                'start_date' => null,
                'end_date' => null,
                'is_closed' => 0,
                'fy' => null
            ];
        }

        $fyId = 0;
        if (!empty($requestedFy) && is_numeric($requestedFy)) {
            $fyId = (int) $requestedFy;
        } elseif (isset($_GET['financial_year_id']) && is_numeric($_GET['financial_year_id'])) {
            $fyId = (int) $_GET['financial_year_id'];
        } elseif (!empty($_SESSION['current_financial_year_id'])) {
            $fyId = (int) $_SESSION['current_financial_year_id'];
        } else {
            try {
                $cur = (int) $db->query("SELECT current_financial_year_id FROM businesses WHERE id = {$businessId}")->fetchColumn();
                if ($cur > 0) $fyId = $cur;
            } catch (Exception $e) {}
        }

        if ($fyId <= 0) {
            try {
                $def = (int) $db->query("SELECT id FROM financial_years WHERE is_closed = 0 ORDER BY start_date DESC LIMIT 1")->fetchColumn();
                if ($def > 0) $fyId = $def;
            } catch (Exception $e) {}
        }

        $fyRow = null;
        if ($fyId > 0) {
            $stmt = $db->prepare("SELECT id, name, start_date, end_date, is_closed FROM financial_years WHERE id = ?");
            $stmt->execute([$fyId]);
            $fyRow = $stmt->fetch(PDO::FETCH_ASSOC);
        }

        if (!$fyRow) {
            $fyRow = $db->query("SELECT id, name, start_date, end_date, is_closed FROM financial_years ORDER BY start_date DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
            if ($fyRow) {
                $fyId = (int) $fyRow['id'];
            }
        }

        return [
            'is_all' => false,
            'financial_year_id' => $fyId,
            'name' => $fyRow ? $fyRow['name'] : 'Current FY',
            'start_date' => $fyRow ? $fyRow['start_date'] : null,
            'end_date' => $fyRow ? $fyRow['end_date'] : null,
            'is_closed' => $fyRow ? (int) $fyRow['is_closed'] : 0,
            'fy' => $fyRow
        ];
    }
}
