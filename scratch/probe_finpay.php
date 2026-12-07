<?php
$apiKey = '8d8fd1-efeaa9-928494-24a4fd-0c7dd1';

for ($s = 0; $s <= 5; $s++) {
    $post = [
        'api_key' => $apiKey,
        'orderid' => 'ORD123',
        'step' => $s
    ];
    $ch = curl_init('https://api.finpayultra.com/api/aadhaar-verification');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $post);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    echo "Step $s: " . curl_exec($ch) . "\n";
    curl_close($ch);
}
