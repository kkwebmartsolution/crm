<?php
// Included only by authenticated api.php. Administrators manage reminders; staff edit their own follow-ups through Pipeline.
if (!isset($action,$db,$businessId)) { http_response_code(404); exit; }
if (Auth::isPipelineStaff()) Helpers::jsonResponse(false,'Administrator access required.',null,403);
require_once __DIR__.'/../includes/FollowupReminders.php';
$service=new FollowupReminders($db);
$reads=['reminder_settings','reminder_logs'];
if (!in_array($action,$reads,true)) {
    if ($_SERVER['REQUEST_METHOD']!=='POST' || !Helpers::verifyCsrfToken($_POST['csrf_token']??null)) Helpers::jsonResponse(false,'Invalid request or expired session.',null,403);
}
try {
    $input=in_array($action,$reads,true)?$_GET:json_decode($_POST['payload']??'{}',true,512,JSON_THROW_ON_ERROR);
    if (!is_array($input)) throw new InvalidArgumentException('Invalid payload.');
    switch ($action) {
        case 'reminder_settings':
            $s=$db->prepare("SELECT u.id,u.name,u.whatsapp_number FROM users u JOIN business_users bu ON bu.user_id=u.id WHERE bu.business_id=? AND u.status='active' ORDER BY u.name");
            $s->execute([$businessId]);
            $result=['settings'=>$service->settings($businessId),'staff'=>$s->fetchAll()]; break;
        case 'reminder_save_settings': $result=$service->saveSettings($businessId,$input); break;
        case 'reminder_logs': $result=$service->logs($businessId,$input); break;
        case 'reminder_retry':
            $service->retry($businessId,(int)($input['id']??0),($input['corrected']??false)===true);
            AuditLogger::log('FOLLOWUP_REMINDER_RETRY','CRM');
            $result=['queued'=>true]; break;
        case 'reminder_staff_phone':
            $phone=trim($input['whatsapp_number']??'');
            if ($phone!=='' && !FollowupReminders::phone($phone)) throw new InvalidArgumentException('Invalid WhatsApp number.');
            $s=$db->prepare('UPDATE users u JOIN business_users bu ON bu.user_id=u.id SET u.whatsapp_number=? WHERE bu.business_id=? AND u.id=?');
            $s->execute([FollowupReminders::phone($phone),$businessId,(int)($input['id']??0)]);
            $result=['saved'=>true]; break;
        case 'reminder_test':
            // Per-session rate limit, plus disabled submit button; test goes only to saved administrator.
            if (($_SESSION['reminder_test_at']??0)>time()-60) throw new InvalidArgumentException('Please wait one minute before another test.');
            $_SESSION['reminder_test_at']=time();
            $result=$service->test($businessId);
            if (empty($result['success'])) throw new InvalidArgumentException($result['message']??'Test message was not accepted.');
            break;
        default: throw new InvalidArgumentException('Unknown reminder action.');
    }
    Helpers::jsonResponse(true,'Reminder request completed.',$result);
} catch (InvalidArgumentException|JsonException $e) {
    Helpers::jsonResponse(false,$e->getMessage(),null,422);
} catch (Throwable $e) {
    Helpers::jsonResponse(false,'Reminder operation failed. Check server configuration and run the reminder database migration.',null,500);
}
