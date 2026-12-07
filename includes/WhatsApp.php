<?php
/**
 * WhatsApp Cloud API / WABA Client for KKWebmart Billing
 * Dispatches official WhatsApp template and text messages via https://waba.kkwebmart.in/api/v1/messages
 */

class WhatsApp {
    const DEFAULT_WABA_URL = 'https://waba.kkwebmart.in/api/v1/messages';
    const DEFAULT_API_KEY = 'kkwaba_live_VGVUYwQqXrbCHHtICXI-X5MU66f4mrcAzRVbo7li-ec';
    const DEFAULT_AGREEMENT_TEMPLATE = 'agreement';
    const DEFAULT_PAYMENT_RECEIVED_TEMPLATE = 'payment_rechived';

    /**
     * Send an official WhatsApp template message
     *
     * @param string $to Recipient phone number
     * @param string $templateName Template name (e.g. 'agreement')
     * @param array $params Positional template parameters (e.g. [client_name, sign_url])
     * @param string|null $apiKey WABA API key
     * @param string $language Template language (e.g. 'en_US')
     * @param string|null $name Contact name
     * @return array Result array with success, message, and details
     */
    public static function sendTemplate($to, $templateName, $params = [], $apiKey = null, $language = 'en_US', $name = null, $components = null, $strict = false) {
        $apiKey = !empty($apiKey) ? trim($apiKey) : self::DEFAULT_API_KEY;
        $url = self::DEFAULT_WABA_URL;

        // Clean mobile number to E.164 (+91XXXXXXXXXX)
        $cleanPhone = preg_replace('/[^0-9]/', '', (string)$to);
        if (strlen($cleanPhone) === 10) {
            $e164Phone = '+91' . $cleanPhone;
        } elseif (strlen($cleanPhone) === 12 && substr($cleanPhone, 0, 2) === '91') {
            $e164Phone = '+' . $cleanPhone;
        } else {
            $e164Phone = '+' . $cleanPhone;
        }

        $templateObj = self::templateRequest($templateName, $language, $params, $components);

        $payload = [
            'to' => $e164Phone,
            'type' => 'template',
            'template' => $templateObj
        ];

        if (!empty($name)) {
            $payload['name'] = $name;
        }

        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Authorization: Bearer ' . $apiKey,
            'Content-Type: application/json'
        ]);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        curl_setopt($ch, CURLOPT_TIMEOUT, 20);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        $curlNumber = curl_errno($ch);
        curl_close($ch);

        if ($strict) {
            $decoded=json_decode((string)$response,true);
            return self::classifyReminderResponse((int)$httpCode,$curlNumber,is_array($decoded)?$decoded:[],[$apiKey]);
        }

        if ($curlError) {
            return [
                'success' => false,
                'message' => 'WhatsApp Gateway Connection Error: ' . $curlError,
                'http_code' => $httpCode,
                'response' => null
            ];
        }

        $resArr = json_decode($response, true);
        if ($httpCode >= 200 && $httpCode < 300 && (!empty($resArr['data']['message_id']) || !empty($resArr['messages'][0]['id']))) {
            return [
                'success' => true,
                'message' => 'WhatsApp template message dispatched successfully via official WhatsApp Cloud API!',
                'message_id' => $resArr['data']['message_id'] ?? ($resArr['messages'][0]['id'] ?? null),
                'whatsapp_message_id' => $resArr['data']['whatsapp_message_id'] ?? ($resArr['messages'][0]['id'] ?? null),
                'conversation_id' => $resArr['data']['conversation_id'] ?? null,
                'contact_id' => $resArr['data']['contact_id'] ?? null,
                'http_code' => $httpCode,
                'response' => $resArr
            ];
        }

        $errMsg = $resArr['error']['message'] ?? $resArr['message'] ?? 'Failed to send WhatsApp template message.';
        return [
            'success' => false,
            'message' => $errMsg,
            'http_code' => $httpCode,
            'response' => $resArr
        ];
    }

    public static function sendReminderTemplate(string $to,string $template,array $params,string $key,string $language,string $name): array {
        if ($key==='') return ['success'=>false,'kind'=>'permanent','message'=>'WhatsApp API key missing.'];
        $components=self::reminderBodyComponents($params);
        return self::sendTemplate($to,$template,[],$key,$language,$name,$components,true);
    }

    /** Gateway accepts params OR components, never both. Prefer explicit components. */
    public static function templateRequest(string $name,string $language,array $params=[],?array $components=null): array {
        $template=['name'=>$name,'language'=>$language];
        if (!empty($components)) $template['components']=$components;
        elseif (!empty($params)) $template['params']=$params;
        return $template;
    }

    /** Approved reminder has static header/footer and no buttons: six BODY variables only. */
    public static function reminderBodyComponents(array $params): array {
        if (count($params)!==6) throw new InvalidArgumentException('The button-free reminder template requires exactly six body parameters.');
        foreach ($params as $value) if (!is_scalar($value) || trim((string)$value)==='') throw new InvalidArgumentException('Reminder body parameters must be non-empty text.');
        return [['type'=>'body','parameters'=>array_map(fn($p)=>['type'=>'text','text'=>(string)$p],array_values($params))]];
    }

    /** Do not persist raw gateway errors: they may contain credentials or customer payloads. */
    public static function classifyReminderResponse(int $http,int $curl,array $body,array $secrets=[]): array {
        if ($curl) return ['success'=>false,'kind'=>in_array($curl,[5,6,7],true)?'temporary':'ambiguous','message'=>'WhatsApp transport error '.$curl.'. Acceptance '.(in_array($curl,[5,6,7],true)?'not attempted.':'unknown; reconcile with provider.')];
        $id=$body['data']['message_id']??$body['messages'][0]['id']??null;
        if ($http>=200 && $http<300 && (is_string($id) || is_int($id)) && (string)$id!=='' && (string)$id!=='0' && ($body['success']??true)!==false) return ['success'=>true,'message_id'=>(string)$id,'provider_message_id'=>$body['data']['whatsapp_message_id']??(string)$id];
        $error=$body['error']??null;
        $code=is_array($error)?($error['code']??$body['code']??null):($body['code']??null);
        $safeCode=is_scalar($code)?preg_replace('/[^a-zA-Z0-9_-]/','',substr((string)$code,0,50)):'';
        $permanent=!$id && in_array($http,[400,401,403,404,422],true);
        // Only explicit throttling / temporary rejection is safe to resend. Unstructured 5xx is ambiguous.
        $temporary=!$id && !empty($body['error']) && ($http===429 || in_array((int)$code,[130429,131056],true));
        $detail=self::reminderErrorDetail($body,$secrets);
        return ['success'=>false,'kind'=>$temporary?'temporary':($permanent?'permanent':'ambiguous'),
            'message'=>'WhatsApp rejected or did not confirm message (HTTP '.$http.($safeCode!==''?', code '.$safeCode:'').'). '.($detail?:'Provider returned no readable error detail. Check provider console.')];
    }

    /** Read common gateway/Meta validation formats without exposing raw payloads or credentials. */
    private static function reminderErrorDetail(array $body,array $secrets): string {
        $error=$body['error']??null;
        $parts=[];
        foreach ([is_string($error)?$error:null,is_array($error)?($error['message']??null):null,
            is_array($error)?($error['error_data']['details']??null):null,$body['message']??null] as $text) {
            if (is_string($text) && trim($text)!=='') $parts[]=$text;
        }
        $errors=$body['errors']??(is_array($error)?($error['errors']??[]):[]);
        if (is_array($errors)) foreach ($errors as $field=>$entry) {
            $message=is_array($entry)?($entry['message']??(isset($entry[0])&&is_string($entry[0])?$entry[0]:null)):$entry;
            if (is_string($message)) $parts[]=(is_string($field)?$field.': ':'').$message;
        }
        $text=implode(' ',array_unique($parts));
        // Exact configured key is removed even if the gateway echoes it without a label.
        foreach ($secrets as $secret) if (is_string($secret) && $secret!=='') $text=str_replace($secret,'[redacted]',$text);
        $text=preg_replace('/\bBearer\s+[^\s,;"<>]+/i','Bearer [redacted]',$text);
        $text=preg_replace('/\b(?:kkwaba_live_|EAA)[a-zA-Z0-9_-]+/','[redacted]',$text);
        $text=preg_replace('/((?:access[_ -]?token|api[_ -]?key|authorization|password|secret)["\x27]?\s*[:=]\s*["\x27]?)[^\s,;"\x27<>]+/i','$1[redacted]',$text);
        $text=preg_replace('/\+?\d{8,}/','[redacted-number]',$text);
        return mb_substr(trim(preg_replace('/\s+/',' ',strip_tags($text))),0,700);
    }

    /**
     * Send the Agreement E-Sign Template message
     * Template: agreement
     * Body: Dear {{1}}, your digital agreement is ready for signing. Please review and complete the e-sign process using the link below.
     * Button: [View & Sign] (URL button with dynamic token suffix {{1}})
     *
     * @param string $mobile Recipient mobile number
     * @param string $clientName Client / Signer name (body {{1}})
     * @param string $signTokenOrUrl Sign token string or full URL (button {{1}} suffix)
     * @param string $agreementNo Agreement reference number
     * @param string|null $apiKey Custom WABA API key or null for default
     * @return array
     */
    public static function sendAgreementTemplate($mobile, $clientName, $signTokenOrUrl, $agreementNo = '', $apiKey = null) {
        $cleanName = !empty($clientName) ? trim($clientName) : 'Valued Client';

        // Extract token suffix if full URL is passed
        $tokenSuffix = trim((string)$signTokenOrUrl);
        if (strpos($tokenSuffix, 'http://') === 0 || strpos($tokenSuffix, 'https://') === 0) {
            $parsedQuery = [];
            parse_str(parse_url($tokenSuffix, PHP_URL_QUERY) ?? '', $parsedQuery);
            if (!empty($parsedQuery['token'])) {
                $tokenSuffix = $parsedQuery['token'];
            }
        }

        // WhatsApp Cloud API Components format:
        // 1 param in body component (customer's name)
        // 1 param in button component (sub_type: url, index: 0) for dynamic token suffix
        $components = [
            [
                'type' => 'body',
                'parameters' => [
                    [
                        'type' => 'text',
                        'text' => $cleanName
                    ]
                ]
            ],
            [
                'type' => 'button',
                'sub_type' => 'url',
                'index' => '0',
                'parameters' => [
                    [
                        'type' => 'text',
                        'text' => $tokenSuffix
                    ]
                ]
            ]
        ];

        // Structured params for WABA CRM endpoint
        $structuredParams = [
            'body' => [$cleanName],
            'buttonParams' => [
                '0' => $tokenSuffix
            ]
        ];

        return self::sendTemplate(
            $mobile,
            self::DEFAULT_AGREEMENT_TEMPLATE,
            $structuredParams,
            $apiKey,
            'en_US',
            $mobile,
            self::DEFAULT_AGREEMENT_TEMPLATE,
            $structuredParams,
            $apiKey,
            'en_US',
            $cleanName,
            $components
        );
    }

    /**
     * Send the Invoice / Estimate Template message via Meta WhatsApp Cloud API
     * Template: invoice
     * Body: Dear *{{1}}*, your invoice *{{2}}* for  ₹*{{3}}* has been generated successfully. You can view or download your invoice using the button below. Thank you.
     * Button: [View & Download] (URL button with dynamic suffix {{1}} e.g. https://erp.kkwebmart.com/print_invoice.php?id={{1}})
     *
     * @param string $mobile Recipient mobile number
     * @param string $customerName Client name (body {{1}})
     * @param string $invoiceNo Invoice/Quotation number (body {{2}})
     * @param float|string $amount Amount (body {{3}})
     * @param int|string $docId Document ID or URL suffix (button {{1}})
     * @param string|null $apiKey Custom WABA API key or null for default
     * @return array
     */
    public static function sendInvoiceTemplate($mobile, $customerName, $invoiceNo, $amount, $docId, $apiKey = null) {
        $cleanName = !empty($customerName) ? trim($customerName) : 'Valued Client';
        $cleanInvNo = !empty($invoiceNo) ? trim($invoiceNo) : 'INV-001';
        $formattedAmount = number_format((float)$amount, 2);
        $urlSuffix = (string)$docId;

        // WhatsApp Cloud API Components format:
        // 3 params in body component
        // 1 param in button component (sub_type: url, index: 0) for dynamic URL suffix
        $components = [
            [
                'type' => 'body',
                'parameters' => [
                    ['type' => 'text', 'text' => $cleanName],
                    ['type' => 'text', 'text' => $cleanInvNo],
                    ['type' => 'text', 'text' => $formattedAmount]
                ]
            ],
            [
                'type' => 'button',
                'sub_type' => 'url',
                'index' => '0',
                'parameters' => [
                    ['type' => 'text', 'text' => $urlSuffix]
                ]
            ]
        ];

        // Structured params for WABA CRM endpoint
        $structuredParams = [
            'body' => [$cleanName, $cleanInvNo, $formattedAmount],
            'buttonParams' => [
                '0' => $urlSuffix
            ]
        ];

        return self::sendTemplate(
            $mobile,
            'invoice',
            $structuredParams,
            $apiKey,
            'en_US',
            $cleanName,
            $components
        );
    }

    /**
     * Send the Quotation / Estimate Template message via Meta WhatsApp Cloud API
     * Template: quotetion
     * Body: Dear *{{1}}*, your quotation *{{2}}* for ₹{{3}} has been generated successfully. You can view or download your quotation using the button below. Thank you.
     * Button: [View & Download] (URL button with dynamic suffix {{1}} e.g. https://erp.kkwebmart.com/print_quotation.php?id={{1}})
     *
     * @param string $mobile Recipient mobile number
     * @param string $customerName Client name (body {{1}})
     * @param string $quotationNo Quotation number (body {{2}})
     * @param float|string $amount Amount (body {{3}})
     * @param int|string $docId Document ID or URL suffix (button {{1}})
     * @param string|null $apiKey Custom WABA API key or null for default
     * @return array
     */
    public static function sendQuotationTemplate($mobile, $customerName, $quotationNo, $amount, $docId, $apiKey = null) {
        $cleanName = !empty($customerName) ? trim($customerName) : 'Valued Client';
        $cleanQNo = !empty($quotationNo) ? trim($quotationNo) : 'EST-001';
        $formattedAmount = number_format((float)$amount, 2);
        $urlSuffix = (string)$docId;

        // WhatsApp Cloud API Components format:
        // 3 params in body component
        // 1 param in button component (sub_type: url, index: 0) for dynamic URL suffix
        $components = [
            [
                'type' => 'body',
                'parameters' => [
                    ['type' => 'text', 'text' => $cleanName],
                    ['type' => 'text', 'text' => $cleanQNo],
                    ['type' => 'text', 'text' => $formattedAmount]
                ]
            ],
            [
                'type' => 'button',
                'sub_type' => 'url',
                'index' => '0',
                'parameters' => [
                    ['type' => 'text', 'text' => $urlSuffix]
                ]
            ]
        ];

        // Structured params for WABA CRM endpoint
        $structuredParams = [
            'body' => [$cleanName, $cleanQNo, $formattedAmount],
            'buttonParams' => [
                '0' => $urlSuffix
            ]
        ];

        return self::sendTemplate(
            $mobile,
            'quotetion',
            $structuredParams,
            $apiKey,
            'en_US',
            $cleanName,
            $components
        );
    }

    /**
     * Send a WhatsApp text message via WhatsApp Cloud API / WABA endpoint
     *
     * @param string $to Recipient phone number (10-digit or E.164)
     * @param string $text Message content string
     * @param string|null $name Contact name
     * @param string|null $apiKey Custom WABA API key or null for default
     * @return array Result array with success, message, and details
     */
    public static function sendTextMessage($to, $text, $name = null, $apiKey = null) {
        $apiKey = !empty($apiKey) ? trim($apiKey) : self::DEFAULT_API_KEY;
        $url = self::DEFAULT_WABA_URL;

        $cleanPhone = preg_replace('/[^0-9]/', '', (string)$to);
        if (strlen($cleanPhone) === 10) {
            $e164Phone = '+91' . $cleanPhone;
        } elseif (strlen($cleanPhone) === 12 && substr($cleanPhone, 0, 2) === '91') {
            $e164Phone = '+' . $cleanPhone;
        } else {
            $e164Phone = '+' . $cleanPhone;
        }

        $payload = [
            'to' => $e164Phone,
            'type' => 'text',
            'text' => trim((string)$text)
        ];

        if (!empty($name)) {
            $payload['name'] = trim((string)$name);
        }

        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Authorization: Bearer ' . $apiKey,
            'Content-Type: application/json'
        ]);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        curl_setopt($ch, CURLOPT_TIMEOUT, 20);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($curlError) {
            return [
                'success' => false,
                'message' => 'WhatsApp Gateway Connection Error: ' . $curlError,
                'http_code' => $httpCode,
                'response' => null
            ];
        }

        $resArr = json_decode($response, true);
        if ($httpCode >= 200 && $httpCode < 300 && (!empty($resArr['data']['message_id']) || !empty($resArr['messages'][0]['id']))) {
            return [
                'success' => true,
                'message' => 'WhatsApp message dispatched successfully via WhatsApp Cloud API!',
                'message_id' => $resArr['data']['message_id'] ?? ($resArr['messages'][0]['id'] ?? null),
                'whatsapp_message_id' => $resArr['data']['whatsapp_message_id'] ?? ($resArr['messages'][0]['id'] ?? null),
                'conversation_id' => $resArr['data']['conversation_id'] ?? null,
                'contact_id' => $resArr['data']['contact_id'] ?? null,
                'http_code' => $httpCode,
                'response' => $resArr
            ];
        }

        $errMsg = $resArr['error']['message'] ?? $resArr['message'] ?? 'Failed to send WhatsApp text message.';
        return [
            'success' => false,
            'message' => $errMsg,
            'http_code' => $httpCode,
            'response' => $resArr
        ];
    }

    /**
     * Send Payment Received Receipt message via Meta WhatsApp Cloud API
     * Template: payment_rechived
     * Body: Dear {{1}},
     *       We have successfully received your payment of ₹{{2}} for Website/Software Development Services.
     *       Thank you for your payment.
     *       Regards,
     *       KKWEBMART
     *
     * @param string $mobile Recipient mobile number
     * @param string $customerName Client name (body {{1}})
     * @param string $receiptNo Payment Receipt number
     * @param float|string $amount Amount received (body {{2}})
     * @param string $invoiceNo Invoice number or reference
     * @param string|int $receiptIdOrUrl Document ID or printable URL
     * @param string|null $templateName Template name (defaults to 'payment_rechived')
     * @param string|null $apiKey Custom WABA API key or null for default
     * @param string|null $businessName Business name for footer
     * @return array
     */
    public static function sendPaymentReceiptTemplate($mobile, $customerName, $receiptNo = '', $amount = 0, $invoiceNo = '', $receiptIdOrUrl = null, $templateName = null, $apiKey = null, $businessName = '') {
        $cleanName = !empty($customerName) ? trim($customerName) : 'Valued Client';
        $formattedAmount = number_format((float)$amount, 2);
        $tplName = !empty($templateName) ? trim($templateName) : self::DEFAULT_PAYMENT_RECEIVED_TEMPLATE;
        $cleanReceiptNo = !empty($receiptNo) ? trim($receiptNo) : 'REC-001';
        $cleanInvNo = !empty($invoiceNo) ? trim($invoiceNo) : '';
        $bizName = !empty($businessName) ? trim($businessName) : 'KKWEBMART';

        $receiptLink = (is_numeric($receiptIdOrUrl))
            ? "http://localhost/Billing/print_receipt.php?id={$receiptIdOrUrl}"
            : ((!empty($receiptIdOrUrl)) ? (string)$receiptIdOrUrl : '');

        // Meta WhatsApp Cloud API Components for 'payment_rechived' (2 body parameters: customer_name, amount)
        $components = [
            [
                'type' => 'body',
                'parameters' => [
                    ['type' => 'text', 'text' => $cleanName],
                    ['type' => 'text', 'text' => $formattedAmount]
                ]
            ]
        ];

        $structuredParams = [
            'body' => [$cleanName, $formattedAmount]
        ];

        $res = self::sendTemplate(
            $mobile,
            $tplName,
            $structuredParams,
            $apiKey,
            'en_US',
            $cleanName,
            $components
        );

        if ($res['success']) {
            return $res;
        }

        // Clean Text Message Fallback if template call encounters an issue (e.g. template pending approval)
        $textMsg = "Dear *{$cleanName}*,\n\n"
                 . "We have successfully received your payment of *₹{$formattedAmount}* for Website/Software Development Services.\n\n"
                 . (!empty($receiptLink) ? "Official Receipt: {$receiptLink}\n\n" : "")
                 . "Thank you for your payment.\n\n"
                 . "Regards,\n"
                 . "*{$bizName}*";

        return self::sendTextMessage($mobile, $textMsg, $cleanName, $apiKey);
    }
}

