<?php
class ReminderWebhook {
    public static function verify(string $body,string $signature,string $secret): bool {
        return $secret!=='' && preg_match('/^sha256=[a-f0-9]{64}$/',$signature) && hash_equals('sha256='.hash_hmac('sha256',$body,$secret),$signature);
    }
    public static function apply(FollowupReminders $service,array $payload): void {
        if (($payload['object']??'')!=='whatsapp_business_account') return;
        foreach ($payload['entry']??[] as $entry) foreach ($entry['changes']??[] as $change) {
            foreach ($change['value']['statuses']??[] as $status) {
                if (is_string($status['id']??null) && is_string($status['status']??null)) $service->delivery($status['id'],$status['status']);
            }
        }
    }
}
