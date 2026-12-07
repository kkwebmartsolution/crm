<?php
/**
 * Centralized GST Calculation & Tax Engine
 */

class GstEngine {

    /**
     * Determines whether transaction is Inter-state or Intra-state
     */
    public static function isInterstate(string $businessStateCode, string $placeOfSupplyCode): bool {
        return trim($businessStateCode) !== trim($placeOfSupplyCode);
    }

    /**
     * Calculate item tax breakdown
     * 
     * @param float $rate Product unit price
     * @param float $quantity Quantity
     * @param float $discount Item discount (fixed amount)
     * @param float $gstRate GST percentage (e.g. 5, 12, 18, 28)
     * @param float $cessRate Cess percentage
     * @param bool $isInclusive Whether unit price is inclusive of GST
     * @param bool $isInterstate Inter-state or Intra-state transaction
     */
    public static function calculateItemTax(
        float $rate,
        float $quantity,
        float $discount,
        float $gstRate,
        float $cessRate,
        bool $isInclusive,
        bool $isInterstate
    ): array {
        $grossTotal = $rate * $quantity;
        $netGross = max(0, $grossTotal - $discount);

        if ($isInclusive && $gstRate > 0) {
            // Taxable Value = Net Gross / (1 + (GST Rate / 100))
            $taxableValue = round($netGross / (1 + ($gstRate / 100)), 2);
            $taxAmount = round($netGross - $taxableValue, 2);
        } else {
            $taxableValue = round($netGross, 2);
            $taxAmount = round(($taxableValue * $gstRate) / 100, 2);
        }

        $cessAmount = round(($taxableValue * $cessRate) / 100, 2);

        $cgstRate = 0.00;
        $cgstAmount = 0.00;
        $sgstRate = 0.00;
        $sgstAmount = 0.00;
        $igstRate = 0.00;
        $igstAmount = 0.00;

        if ($isInterstate) {
            $igstRate = $gstRate;
            $igstAmount = $taxAmount;
        } else {
            $cgstRate = round($gstRate / 2, 2);
            $cgstAmount = round($taxAmount / 2, 2);
            $sgstRate = $cgstRate;
            $sgstAmount = round($taxAmount - $cgstAmount, 2); // Avoid off-by-one penny error
        }

        $totalAmount = round($taxableValue + $taxAmount + $cessAmount, 2);

        return [
            'gross_amount' => round($grossTotal, 2),
            'discount_amount' => round($discount, 2),
            'taxable_value' => $taxableValue,
            'gst_rate' => $gstRate,
            'tax_amount' => $taxAmount,
            'cgst_rate' => $cgstRate,
            'cgst_amount' => $cgstAmount,
            'sgst_rate' => $sgstRate,
            'sgst_amount' => $sgstAmount,
            'igst_rate' => $igstRate,
            'igst_amount' => $igstAmount,
            'cess_rate' => $cessRate,
            'cess_amount' => $cessAmount,
            'total_amount' => $totalAmount
        ];
    }

    /**
     * Calculates Invoice Level Summary from array of calculated items
     */
    public static function calculateInvoiceTotals(array $calculatedItems, float $invoiceDiscount = 0.0): array {
        $subtotal = 0.00;
        $totalDiscount = 0.00;
        $taxableValue = 0.00;
        $totalCgst = 0.00;
        $totalSgst = 0.00;
        $totalIgst = 0.00;
        $totalCess = 0.00;

        foreach ($calculatedItems as $item) {
            $subtotal += $item['gross_amount'];
            $totalDiscount += $item['discount_amount'];
            $taxableValue += $item['taxable_value'];
            $totalCgst += $item['cgst_amount'];
            $totalSgst += $item['sgst_amount'];
            $totalIgst += $item['igst_amount'];
            $totalCess += $item['cess_amount'];
        }

        $totalDiscount += $invoiceDiscount;
        $taxableValue = max(0, $taxableValue - $invoiceDiscount);

        $rawGrandTotal = $taxableValue + $totalCgst + $totalSgst + $totalIgst + $totalCess;
        $grandTotal = round($rawGrandTotal);
        $roundOff = round($grandTotal - $rawGrandTotal, 2);

        return [
            'subtotal' => round($subtotal, 2),
            'discount_amount' => round($totalDiscount, 2),
            'taxable_value' => round($taxableValue, 2),
            'cgst_amount' => round($totalCgst, 2),
            'sgst_amount' => round($totalSgst, 2),
            'igst_amount' => round($totalIgst, 2),
            'cess_amount' => round($totalCess, 2),
            'round_off' => $roundOff,
            'grand_total' => $grandTotal
        ];
    }
}
