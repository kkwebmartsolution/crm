<?php
/**
 * SMTP Mailer Helper
 * Supports TLS / SSL SMTP sending with HTML content
 */

class Mailer {

    public static function sendSmtpEmail($smtpConfig, $toEmail, $toName, $subject, $htmlBody) {
        $host = $smtpConfig['smtp_host'] ?? '';
        $port = (int)($smtpConfig['smtp_port'] ?? 587);
        $encryption = $smtpConfig['smtp_encryption'] ?? 'tls';
        $username = $smtpConfig['smtp_username'] ?? '';
        $password = $smtpConfig['smtp_password'] ?? '';
        $fromEmail = !empty($smtpConfig['smtp_from_email']) ? $smtpConfig['smtp_from_email'] : (!empty($smtpConfig['email']) ? $smtpConfig['email'] : $username);
        $fromName = !empty($smtpConfig['smtp_from_name']) ? $smtpConfig['smtp_from_name'] : (!empty($smtpConfig['business_name']) ? $smtpConfig['business_name'] : 'GST Enterprise');

        if (empty($host) || empty($fromEmail)) {
            // Fallback to PHP native mail() if SMTP isn't fully configured
            $headers  = "MIME-Version: 1.0\r\n";
            $headers .= "Content-type: text/html; charset=utf-8\r\n";
            $headers .= "From: {$fromName} <{$fromEmail}>\r\n";
            $headers .= "Reply-To: {$fromEmail}\r\n";
            
            $sent = @mail($toEmail, $subject, $htmlBody, $headers);
            if ($sent) {
                return ['success' => true, 'message' => "Email sent successfully to {$toEmail}!"];
            } else {
                return ['success' => false, 'message' => 'PHP mail() failed. Please configure SMTP credentials in Settings.'];
            }
        }

        $prefix = ($encryption === 'ssl') ? 'ssl://' : '';
        $socket = @fsockopen($prefix . $host, $port, $errno, $errstr, 10);

        if (!$socket) {
            return ['success' => false, 'message' => "SMTP Socket connection failed: $errstr ($errno)"];
        }

        self::readResponse($socket);

        // EHLO
        fputs($socket, "EHLO " . gethostname() . "\r\n");
        self::readResponse($socket);

        // STARTTLS if TLS
        if ($encryption === 'tls') {
            fputs($socket, "STARTTLS\r\n");
            self::readResponse($socket);
            @stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT);
            fputs($socket, "EHLO " . gethostname() . "\r\n");
            self::readResponse($socket);
        }

        // AUTH LOGIN
        if (!empty($username) && !empty($password)) {
            fputs($socket, "AUTH LOGIN\r\n");
            self::readResponse($socket);
            fputs($socket, base64_encode($username) . "\r\n");
            self::readResponse($socket);
            fputs($socket, base64_encode($password) . "\r\n");
            $authRes = self::readResponse($socket);
            if (strpos($authRes, '235') === false && strpos($authRes, '250') === false) {
                fclose($socket);
                return ['success' => false, 'message' => 'SMTP Authentication failed. Please check Username & Password.'];
            }
        }

        // MAIL FROM & RCPT TO
        fputs($socket, "MAIL FROM: <{$fromEmail}>\r\n");
        self::readResponse($socket);

        fputs($socket, "RCPT TO: <{$toEmail}>\r\n");
        self::readResponse($socket);

        // DATA
        fputs($socket, "DATA\r\n");
        self::readResponse($socket);

        $headers  = "MIME-Version: 1.0\r\n";
        $headers .= "Content-Type: text/html; charset=utf-8\r\n";
        $headers .= "From: {$fromName} <{$fromEmail}>\r\n";
        $headers .= "To: {$toName} <{$toEmail}>\r\n";
        $headers .= "Subject: {$subject}\r\n";
        $headers .= "Date: " . date('r') . "\r\n";

        fputs($socket, $headers . "\r\n" . $htmlBody . "\r\n.\r\n");
        $dataRes = self::readResponse($socket);

        fputs($socket, "QUIT\r\n");
        fclose($socket);

        if (strpos($dataRes, '250') !== false) {
            return ['success' => true, 'message' => "Email sent successfully to {$toEmail}!"];
        } else {
            return ['success' => false, 'message' => "SMTP Server error: {$dataRes}"];
        }
    }

    private static function readResponse($socket) {
        $response = "";
        while ($str = fgets($socket, 512)) {
            $response .= $str;
            if (substr($str, 3, 1) == " ") break;
        }
        return $response;
    }
}
