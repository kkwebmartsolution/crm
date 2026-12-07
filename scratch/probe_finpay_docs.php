<?php
$urls = [
    'https://api.finpayultra.com/docs',
    'https://api.finpayultra.com/docs.php',
    'https://api.finpayultra.com/api-docs.php',
    'https://api.finpayultra.com/documentation.php',
    'https://api.finpayultra.com/doc.php',
    'https://api.finpayultra.com/api.php',
];

foreach ($urls as $u) {
    $ch = curl_init($u);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    echo "$u ($code): " . substr($res, 0, 150) . "\n";
}
