<?php
// Isolated database and fake clock/transport only. Never sends WhatsApp messages.
if (PHP_SAPI!=='cli') { http_response_code(404); exit; }
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../includes/FollowupReminders.php';
require_once __DIR__.'/../includes/WhatsApp.php';
require_once __DIR__.'/../includes/ReminderWebhook.php';
$db=new PDO('mysql:host='.DB_HOST.';charset=utf8mb4',DB_USER,DB_PASS,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
$database='billing_reminder_test_'.bin2hex(random_bytes(6)); $checks=0; $calls=[]; $mode='success';
$now=strtotime('2026-12-10 08:30:00 UTC');
function check($condition,$label) { global $checks; if (!$condition) throw new RuntimeException($label); $checks++; }
function row($id) { global $db; return $db->query('SELECT r.* FROM crm_followup_reminders r JOIN crm_leads l ON l.reminder_id=r.id WHERE l.id='.(int)$id)->fetch(); }
function changeLead($id,$fields) { global $db,$service; $db->beginTransaction();try { foreach($fields as $k=>$v) { $s=$db->prepare("UPDATE crm_leads SET `$k`=? WHERE id=?");$s->execute([$v,$id]); } $service->syncLead($id);$db->commit(); }catch(Throwable $e){$db->rollBack();throw $e;} }
function lead($seconds=3600,$employee=2) {
    global $db,$now,$service;
    $s=$db->prepare("INSERT INTO crm_leads (business_id,pipeline_id,stage_id,name,mobile,assigned_to,follow_up,follow_up_at,created_by) VALUES (1,1,1,'Test Customer','9000000000',?,'2026-12-10',?,1)");
    $s->execute([$employee,gmdate('Y-m-d H:i:s',$now+$seconds)]); $id=(int)$db->lastInsertId();
    $db->beginTransaction();$service->syncLead($id);$db->commit();return $id;
}
function resetCase() { global $db,$mode,$calls,$now; $db->exec('DELETE FROM crm_followup_reminders');$db->exec('DELETE FROM crm_leads');$db->exec("UPDATE crm_reminder_settings SET enabled=1,retries_enabled=1,minutes_before=60,sync_cursor=0");$mode='success';$calls=[];$now=strtotime('2026-12-10 08:30:00 UTC'); }
try {
    $db->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4");$db->exec("USE `$database`");
    $db->exec('CREATE TABLE businesses (id INT PRIMARY KEY,waba_api_key TEXT); INSERT INTO businesses VALUES (1,NULL)');
    $schema=file_get_contents(__DIR__.'/../database/schema.sql');
    foreach(['users','business_users','customers'] as $table) {preg_match('/CREATE TABLE IF NOT EXISTS `'.$table.'` \(.*?\) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;/s',$schema,$m);$db->exec($m[0]);}
    $db->exec(file_get_contents(__DIR__.'/../database/pipeline.sql'));
    $db->exec("INSERT INTO crm_pipelines (id,business_id,name) VALUES (99,1,'Legacy'); INSERT INTO crm_stages (id,pipeline_id,name) VALUES (99,99,'Legacy'); INSERT INTO crm_leads (id,business_id,pipeline_id,stage_id,name,follow_up,created_by) VALUES (99,1,99,99,'Legacy customer','2026-12-12',1)");
    FollowupReminders::migrate($db);FollowupReminders::migrate($db);
    $legacy=$db->query('SELECT follow_up,follow_up_at FROM crm_leads WHERE id=99')->fetch();
    check($legacy['follow_up']==='2026-12-12' && $legacy['follow_up_at']===null,'Idempotent migration preserves legacy date-only follow-up');
    $db->exec('DELETE FROM crm_leads WHERE id=99; DELETE FROM crm_stages WHERE id=99; DELETE FROM crm_pipelines WHERE id=99');
    $db->exec("INSERT INTO users (id,name,email,password,role) VALUES (1,'Admin','a@test.invalid','unused','Admin'),(2,'Employee','b@test.invalid','unused','Sales User'),(3,'Employee Two','c@test.invalid','unused','Sales User')");
    $db->exec("INSERT INTO business_users (business_id,user_id,role) VALUES (1,1,'Admin'),(1,2,'Sales User'),(1,3,'Sales User'); UPDATE users SET whatsapp_number='+919111111111' WHERE id=2; UPDATE users SET whatsapp_number='+919222222222' WHERE id=3");
    $db->exec("INSERT INTO crm_pipelines (id,business_id,name) VALUES (1,1,'Test');INSERT INTO crm_stages (id,pipeline_id,name) VALUES (1,1,'New')");
    $service=new FollowupReminders($db,function($job,$template,$params)use(&$calls,&$mode){
        $calls[]=compact('job','template','params');
        if($mode==='success') return ['success'=>true,'message_id'=>'mock-'.count($calls).'-'.$job['id'],'provider_message_id'=>'wamid.mock.'.$job['id']];
        return ['success'=>false,'kind'=>$mode,'message'=>'Mock '.$mode.' failure'];
    },function()use(&$now){return $now;});
    $settings=['enabled'=>1,'minutes_before'=>60,'admin_phone'=>'+919333333333','admin_name'=>'Admin','send_to_employee'=>1,'admin_fallback'=>1,'retries_enabled'=>1,'hour_template'=>'customer_followup_reminder','generic_template'=>'customer_followup_upcoming','language_code'=>'en','batch_size'=>50];
    $service->saveSettings(1,$settings);
    check(FollowupReminders::localToUtc('2026-12-10','15:00')==='2026-12-10 09:30:00','IST converts to UTC');
    $id=lead(7200);$service->run();check(count($calls)===0,'Future reminder waits');$now+=3600;$service->run();
    check(count($calls)===1 && row($id)['status']==='Accepted','One hour before dispatch');
    check($calls[0]['template']==='customer_followup_reminder' && $calls[0]['params'][5]==='No additional remarks.','Six-parameter hour template and fallback remarks');
    check($calls[0]['job']['recipient_phone']==='+919111111111','Employee receives reminder, never customer');
    $service->run();check(count($calls)===1,'Duplicate worker run does not resend');
    changeLead($id,['follow_up_remarks'=>'Updated after sending']);$service->run();check(count($calls)===1,'Editing notes after acceptance never resends');
    $service->saveSettings(1,array_merge($settings,['enabled'=>0]));$service->run();$service->saveSettings(1,$settings);$service->run();check(count($calls)===1,'Toggle settings after acceptance never resends');
    $sentTime=row($id)['follow_up_at'];changeLead($id,['follow_up_at'=>null]);changeLead($id,['follow_up_at'=>$sentTime]);$service->run();check(count($calls)===1,'Clearing and restoring same accepted appointment never resends');
    resetCase();$id=lead(1800);$service->run();check(count($calls)===1 && $calls[0]['template']==='customer_followup_upcoming','Short-notice uses generic template');
    resetCase();$id=lead(7200);$old=row($id)['id'];changeLead($id,['follow_up_at'=>gmdate('Y-m-d H:i:s',$now+10800)]);
    check($db->query('SELECT status FROM crm_followup_reminders WHERE id='.$old)->fetchColumn()==='Cancelled' && row($id)['id']!=$old,'Rescheduling preserves cancelled history');
    $now+=7200;$service->run();check(count($calls)===1,'Rescheduled reminder dispatches once');
    foreach(['Cancelled','Completed','Deleted'] as $status) {resetCase();$id=lead();changeLead($id,['follow_up_status'=>$status]);$service->run();check(count($calls)===0 && row($id)['status']==='Cancelled',$status.' follow-up does not send');}
    resetCase();$id=lead();$db->exec('DELETE FROM crm_leads WHERE id='.$id);$service->run();check(count($calls)===0 && $db->query('SELECT status FROM crm_followup_reminders')->fetchColumn()==='Cancelled','Physical deletion cancels pending job');
    resetCase();for($i=0;$i<6;$i++)lead();$service->run();check(count($calls)===6,'Multiple simultaneous reminders');
    resetCase();$id=lead();$mode='temporary';$service->run();check(row($id)['next_retry_at']===gmdate('Y-m-d H:i:s',$now+300),'First retry after five minutes');
    $service->run();check(count($calls)===1,'No early retry');$now+=300;$service->run();check(row($id)['next_retry_at']===gmdate('Y-m-d H:i:s',$now+600),'Second retry after ten minutes');
    $now+=600;$service->run();check(row($id)['next_retry_at']===gmdate('Y-m-d H:i:s',$now+900),'Third retry after fifteen minutes');
    $now+=900;$service->run();check((int)row($id)['attempts']===4 && (int)row($id)['retry_count']===3 && row($id)['next_retry_at']===null,'Maximum three retries');
    check($calls[1]['template']==='customer_followup_upcoming','Delayed retry uses truthful generic wording');
    resetCase();$id=lead();$mode='permanent';$service->run();$now+=600;$service->run();check(count($calls)===1 && row($id)['next_retry_at']===null,'Permanent errors do not automatically retry');
    $service->retry(1,(int)row($id)['id'],true);$mode='success';$service->run();check(row($id)['status']==='Accepted','Admin-confirmed correction allows permanent failure retry');
    resetCase();$id=lead();$mode='ambiguous';$service->run();$now+=600;$service->run();changeLead($id,['follow_up_remarks'=>'Still unknown']);$service->run();check(count($calls)===1 && row($id)['ambiguous']==1,'Ambiguous timeout and subsequent edits never resend');
    resetCase();$id=lead(3600,null);$service->run();check($calls[0]['job']['recipient_phone']==='+919333333333','Unassigned lead routes to admin');
    resetCase();$id=lead();$service->saveSettings(1,array_merge($settings,['enabled'=>0]));$service->run();check(count($calls)===0 && row($id)['status']==='Cancelled','Disabled settings cancel pending');
    resetCase();$id=lead(3600);$now+=900;$service->run();check(count($calls)===1 && $calls[0]['template']==='customer_followup_upcoming','Downtime recovery before follow-up');
    resetCase();$id=lead(3600);$now+=3601;$service->run();check(count($calls)===0 && row($id)['status']==='Skipped','Expired reminder skipped after downtime');
    resetCase();$db->exec("UPDATE users SET whatsapp_number='bad' WHERE id=2");$id=lead();$service->run();check(count($calls)===0 && row($id)['status']==='Failed','Invalid employee number never sends');$db->exec("UPDATE users SET whatsapp_number='+919111111111' WHERE id=2");$service->run();check(count($calls)===1,'Correcting employee phone reconciles failed reminder');
    resetCase();$id=lead();changeLead($id,['assigned_to'=>3]);$service->run();check(count($calls)===1 && $calls[0]['job']['recipient_phone']==='+919222222222','Reassignment updates recipient');
    $message=row($id)['provider_message_id'];
    $payload=['object'=>'whatsapp_business_account','entry'=>[['changes'=>[['value'=>['statuses'=>[['id'=>$message,'status'=>'delivered']]]]]]]];
    $raw=json_encode($payload);$sig='sha256='.hash_hmac('sha256',$raw,'test-secret');
    check(ReminderWebhook::verify($raw,$sig,'test-secret') && !ReminderWebhook::verify($raw,$sig,'wrong') && !ReminderWebhook::verify($raw.'x',$sig,'test-secret'),'Webhook HMAC verifies exact body');
    ReminderWebhook::apply($service,$payload);check(row($id)['status']==='Delivered','Verified delivery update');$service->delivery($message,'read');$service->delivery($message,'failed');$service->delivery($message,'delivered');check(row($id)['status']==='Read','Read status cannot be downgraded');
    resetCase();$id=lead();$rid=row($id)['id'];$db->exec("UPDATE crm_followup_reminders SET status='Processing',attempts=1 WHERE id=$rid");$service->run();check(count($calls)===0 && row($id)['ambiguous']==1,'Interrupted worker recovers without duplicate send');
    resetCase();lead();$other=new PDO('mysql:host='.DB_HOST.';dbname='.$database.';charset=utf8mb4',DB_USER,DB_PASS);
    $lock='crm_followup_'.substr(hash('sha256',$database),0,32);$s=$other->prepare('SELECT GET_LOCK(?,0)');$s->execute([$lock]);$result=$service->run();check($result['locked'] && count($calls)===0,'Concurrent database worker excluded');$s=$other->prepare('SELECT RELEASE_LOCK(?)');$s->execute([$lock]);$service->run();check(count($calls)===1,'Worker resumes after lock release');
    check(WhatsApp::classifyReminderResponse(200,0,['data'=>['message_id'=>'test']])['success'],'API acceptance requires message ID');
    check(WhatsApp::classifyReminderResponse(200,0,[])['kind']==='ambiguous','Missing message ID is ambiguous');
    check(WhatsApp::classifyReminderResponse(0,28,[])['kind']==='ambiguous','Timeout never blindly retried');
    check(WhatsApp::classifyReminderResponse(401,0,['error'=>['code'=>190]])['kind']==='permanent','Invalid credentials permanent');
    check(WhatsApp::classifyReminderResponse(429,0,['error'=>['code'=>130429]])['kind']==='temporary','Explicit rate limit temporary');
    check(WhatsApp::classifyReminderResponse(502,0,[])['kind']==='ambiguous','Unstructured gateway failure ambiguous');
    resetCase();$id=lead();$mode='temporary';$service->run();$service->saveSettings(1,array_merge($settings,['retries_enabled'=>0]));$now+=300;$service->run();check(count($calls)===1,'Retry setting respected');
    $logs=$service->logs(1,['status'=>'Failed','search'=>'Test Customer','from'=>'2026-12-10','to'=>'2026-12-10']);check($logs['total']===1 && count($logs['rows'])===1,'Log filters and IST date conversion');
    check($service->logs(999,[])['total']===0,'Log tenant isolation');
    foreach([15,30,120,1440] as $minutes) {
        resetCase();$service->saveSettings(1,array_merge($settings,['minutes_before'=>$minutes]));$id=lead($minutes*60);$service->run();
        check(count($calls)===1 && $calls[0]['template']==='customer_followup_upcoming','Configurable interval '.$minutes.' uses truthful template');
    }
    resetCase();$service->saveSettings(1,array_merge($settings,['batch_size'=>2]));for($i=0;$i<3;$i++)lead();$service->run();check(count($calls)===2,'Configured batch limit');$service->run();check(count($calls)===3,'Next cron resumes remaining batch');
    resetCase();$service->saveSettings(1,$settings);$id=lead(200);$mode='temporary';$service->run();check(row($id)['next_retry_at']===null,'No retry scheduled beyond follow-up time');
    $body=WhatsApp::reminderBodyComponents(['Employee','Customer','9000000000','10 December 2026','03:00 PM','No additional remarks.']);
    check(array_column($body,'type')===['body'] && count($body[0]['parameters'])===6,'Approved template sends six body parameters and no button/header parameters');
    check(array_column($body[0]['parameters'],'text')===['Employee','Customer','9000000000','10 December 2026','03:00 PM','No additional remarks.'],'Button-free body parameter order preserved');
    try { WhatsApp::reminderBodyComponents(['Wrong parameter count']); throw new RuntimeException('Invalid body accepted'); }
    catch (InvalidArgumentException $e) { check(true,'Invalid approved-template parameter count rejected before sending'); }
    resetCase();$single=array_merge($settings,['generic_template'=>'']);$service->saveSettings(1,$single);$id=lead();$service->run();
    check(count($calls)===1 && row($id)['status']==='Accepted' && $calls[0]['template']==='customer_followup_reminder','Only approved one-hour template can enable and send on time');
    resetCase();$service->saveSettings(1,$single);$id=lead(1800);$service->run();
    check(count($calls)===0 && row($id)['status']==='Skipped' && (int)row($id)['attempts']===0,'Short-notice single-template reminder skips without network attempt');
    resetCase();$service->saveSettings(1,$single);$id=lead();$mode='temporary';$service->run();$now+=300;$service->run();
    check(count($calls)===1 && row($id)['status']==='Skipped' && (int)row($id)['attempts']===1 && (int)row($id)['retry_count']===0,'Delayed retry never uses incorrect one-hour wording without generic template');
    try { $service->saveSettings(1,array_merge($single,['minutes_before'=>15])); throw new RuntimeException('Unsupported timing accepted'); }
    catch (InvalidArgumentException $e) { check(true,'Other intervals require approved generic template'); }
    resetCase();$service->saveSettings(1,$single);$service->test(1);
    check(count($calls)===1 && $calls[0]['template']==='customer_followup_reminder' && $calls[0]['job']['recipient_phone']==='+919333333333','Admin test works with only approved button-free one-hour template');
    check(WhatsApp::classifyReminderResponse(400,0,['error'=>'Template language does not match'])['message']==='WhatsApp rejected or did not confirm message (HTTP 400). Template language does not match','String gateway errors are visible instead of code zero');
    $response=WhatsApp::classifyReminderResponse(400,0,['error'=>['code'=>132000,'message'=>'Parameter mismatch','error_data'=>['details'=>'Expected six body parameters']]]);
    check(strpos($response['message'],'132000')!==false && strpos($response['message'],'Expected six body parameters')!==false,'Meta detailed error retained');
    $response=WhatsApp::classifyReminderResponse(400,0,['message'=>'Validation failed','errors'=>['template.language'=>['Use en_US']]]);
    check(strpos($response['message'],'template.language: Use en_US')!==false,'Gateway field validation is readable');
    $response=WhatsApp::classifyReminderResponse(400,0,['error'=>'Bad key exact-private-key; Authorization: Bearer private-token phone +919111111111'],['exact-private-key']);
    check(strpos($response['message'],'exact-private-key')===false && strpos($response['message'],'private-token')===false && strpos($response['message'],'919111111111')===false,'Detailed errors redact server keys bearer tokens and phone numbers');
    check($service->settings(999)['language_code']==='en_US','New settings match approved template language');
    $template=WhatsApp::templateRequest('customer_followup_reminder','en_US',['body'=>['legacy values']],$body);
    check(isset($template['components']) && !isset($template['params']) && count($template['components'][0]['parameters'])===6,'Regression: actual request builder never sends params and components together');
    check($template['name']==='customer_followup_reminder' && $template['language']==='en_US' && array_column($template['components'],'type')===['body'],'Approved name language and no-button payload preserved');
    $simple=WhatsApp::templateRequest('example','en_US',['body'=>['value']]);
    check(isset($simple['params']) && !isset($simple['components']),'Params-only callers remain supported');
    check(FollowupReminders::localToUtc('2026-12-07','00:09')==='2026-12-06 18:39:00','IST midnight follow-up correctly stores prior UTC date');
    resetCase();$id=lead();$old=$db->query('SELECT * FROM crm_leads WHERE id='.$id)->fetch();
    $db->beginTransaction();
    try {
        $service->saveFollowup($id,['follow_up'=>'2026-12-09','follow_up_time'=>'23:09','follow_up_status'=>'Scheduled','reminder_enabled'=>1],$old);
        throw new RuntimeException('Past appointment accepted');
    } catch (InvalidArgumentException $e) {
        check(strpos($e->getMessage(),'Current server time:')!==false,'Past reschedule rejected with server IST clock');
    } finally { $db->rollBack(); }
    check(row($id)['status']==='Pending','Rejected past reschedule preserves existing pending reminder');
    echo "PASS: $checks reminder integration checks; zero real API requests.\n";
} finally {
    if($db->inTransaction())$db->rollBack();
    if(preg_match('/^billing_reminder_test_[a-f0-9]{12}$/',$database))$db->exec("DROP DATABASE IF EXISTS `$database`");
}
