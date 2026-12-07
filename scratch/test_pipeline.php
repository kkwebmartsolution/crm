<?php
// Isolated integration checks: never writes to the billing database.
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../includes/Pipeline.php';
require_once __DIR__.'/../includes/Auth.php';
$db = new PDO('mysql:host='.DB_HOST.';charset=utf8mb4',DB_USER,DB_PASS,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
$database='billing_crm_test_'.bin2hex(random_bytes(6));
$checks=0;
function check($condition,$message) { global $checks; if (!$condition) throw new RuntimeException($message); $checks++; }
function rejects(callable $work,$message) { try {$work();} catch (InvalidArgumentException $e) {check(true,$message);return;} throw new RuntimeException($message); }
try {
    $db->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4");
    $db->exec("USE `$database`");
    $db->exec("CREATE TABLE businesses (id INT PRIMARY KEY) ENGINE=InnoDB; INSERT INTO businesses VALUES (1),(2)");
    // Use actual application definitions to check conversion and staff compatibility.
    $schema=file_get_contents(__DIR__.'/../database/schema.sql');
    foreach (['users','business_users','customers'] as $table) {
        preg_match('/CREATE TABLE IF NOT EXISTS `'.preg_quote($table,'/').'` \(.*?\) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;/s',$schema,$match);
        if (!$match) throw new RuntimeException('Missing schema '.$table);
        $db->exec($match[0]);
    }
    $db->exec("INSERT INTO users (id,name,email,password,role,status) VALUES (1,'Manager','manager@test.invalid','unused','Admin','active'),(2,'Staff','staff@test.invalid','unused','Sales User','active'),(3,'Other manager','other@test.invalid','unused','Admin','active')");
    $db->exec("INSERT INTO business_users (business_id,user_id,role) VALUES (1,1,'Admin'),(1,2,'Sales User'),(2,3,'Admin')");
    $db->exec(file_get_contents(__DIR__.'/../database/pipeline.sql'));
    FollowupReminders::migrate($db);
    $connection = new ReflectionProperty(Database::class, 'instance');
    $connection->setAccessible(true);
    $connection->setValue(null, $db);
    $_SESSION['user_id']=2; $_SESSION['business_id']=1;
    check(Auth::isPipelineStaff(),'Staff role resolved from business membership');
    foreach (['dashboard_summary','get_customers','get_settings','crm_add_staff','crm_save_pipeline','send_admin_otp','save_customer','reminder_settings','reminder_save_settings','reminder_logs','reminder_retry','reminder_staff_phone','reminder_test'] as $action) {
        check(!Auth::canAccessAction($action),'Staff action denied: '.$action);
    }
    foreach (['crm_board','crm_notes','crm_save_lead','crm_add_note','crm_dashboard','get_current_user'] as $action) {
        check(Auth::canAccessAction($action),'Staff action allowed: '.$action);
    }
    $_SESSION['user_id']=1;
    check(!Auth::isPipelineStaff() && Auth::canAccessAction('dashboard_summary'),'Admin retains dashboard access');
    $_SESSION['user_id']=3;
    check(Auth::getCurrentUser()===null && !Auth::canAccessAction('get_settings'),'Missing business membership fails closed');
    $_SESSION['user_id']=2;
    $admin=new Pipeline($db,1,1); $staff=new Pipeline($db,1,2); $other=new Pipeline($db,2,3);
    $p=$admin->handle('crm_save_pipeline',['name'=>'Sales','stages'=>[['name'=>'New'],['name'=>'Qualified','is_qualified'=>true]]]);
    $board=$admin->handle('crm_board',[]); $stages=$board['stages'];
    check(count($stages)===2,'Pipeline creation');
    $input=['name'=>'Test Client','pipeline_id'=>$p['id'],'stage_id'=>$stages[0]['id'],'assigned_to'=>2,'email'=>'client@test.invalid','follow_up'=>'2026-12-12'];
    $lead=$admin->handle('crm_save_lead',$input);
    check(count($staff->handle('crm_board',[])['leads'])===1,'Assigned staff visibility');
    check(count($staff->handle('crm_board',[])['staff'])===1,'Staff sees only own staff identity');
    $dashboard=$staff->handle('crm_dashboard',[]);
    check($dashboard['summary']['assigned']===1 && $dashboard['summary']['customers']===0,'Staff dashboard assigned counts');
    check(count($other->handle('crm_dashboard',[])['leads'])===0,'Dashboard business isolation');
    check(count($other->handle('crm_board',[])['leads'])===0,'Business isolation');
    rejects(fn()=>$other->handle('crm_add_note',['id'=>$lead['id'],'body'=>'Forbidden']),'Reject foreign notes');
    rejects(fn()=>$staff->handle('crm_save_pipeline',['id'=>$p['id'],'name'=>'Forbidden','stages'=>[['name'=>'X']]]),'Reject staff pipeline edits');
    $staff->handle('crm_add_note',['id'=>$lead['id'],'body'=>'Called client; demo requested.','kind'=>'Call']);
    $notes=$staff->handle('crm_notes',['id'=>$lead['id']]);
    check($notes[0]['author']==='Staff' && $notes[0]['kind']==='Call','Note attribution');
    $input['id']=$lead['id']; $input['stage_id']=$stages[1]['id'];
    $staff->handle('crm_save_lead',$input);
    check((int)$db->query('SELECT COUNT(*) FROM customers')->fetchColumn()===1,'Qualification creates customer');
    $staff->handle('crm_save_lead',$input);
    check((int)$db->query('SELECT COUNT(*) FROM customers')->fetchColumn()===1,'Repeated qualification is idempotent');
    check($staff->handle('crm_dashboard',[])['summary']['customers']===1,'Staff dashboard counts converted customer');
    $client=$db->query('SELECT * FROM customers')->fetch();
    check($client['name']==='Test Client' && $client['email']==='client@test.invalid','Customer details preserved');
    rejects(fn()=>$admin->handle('crm_save_pipeline',['id'=>$p['id'],'name'=>'Changed','stages'=>[$stages[0]]]),'Prevent removal of occupied stage');
    check($admin->handle('crm_board',[])['pipelines'][0]['name']==='Sales','Failed pipeline save rolls back');
    $input['stage_id']=$stages[0]['id'];$input['assigned_to']=null;
    $admin->handle('crm_save_lead',$input);
    check(count($staff->handle('crm_board',[])['leads'])===0,'Reassigned staff loses access');
    check($staff->handle('crm_dashboard',[])['summary']['assigned']===0,'Dashboard removes reassigned leads');
    rejects(fn()=>$staff->handle('crm_add_note',['id'=>$lead['id'],'body'=>'Forbidden']),'Reject unassigned staff note');
    $input['id']=0;$input['customer_id']=$client['id'];$input['stage_id']=$stages[1]['id'];
    rejects(fn()=>$staff->handle('crm_save_lead',$input),'Staff cannot attach arbitrary client');
    $admin->handle('crm_save_lead',$input);
    check((int)$db->query('SELECT COUNT(*) FROM customers')->fetchColumn()===1,'Existing client linkage prevents duplicate');
    $input['stage_id']=999999;
    rejects(fn()=>$admin->handle('crm_save_lead',$input),'Invalid stage rejected');
    $input['stage_id']=$stages[0]['id'];$input['customer_id']=null;$input['follow_up']='2026-02-31';
    rejects(fn()=>$admin->handle('crm_save_lead',$input),'Invalid follow-up rejected');
    $input['follow_up']=null;$input['assigned_to']=3;
    rejects(fn()=>$admin->handle('crm_save_lead',$input),'Foreign staff rejected');
    $input['assigned_to']=2;$admin->handle('crm_save_lead',$input);
    $stages[0]['is_qualified']=true;
    $admin->handle('crm_save_pipeline',['id'=>$p['id'],'name'=>'Renamed Sales','stages'=>array_reverse($stages)]);
    check((int)$db->query('SELECT COUNT(*) FROM customers')->fetchColumn()===2,'Qualifying existing stage converts its leads');
    check($admin->handle('crm_board',[])['stages'][0]['name']==='Qualified','Stage reorder');
    $newStaff=$admin->handle('crm_add_staff',['name'=>'New staff','email'=>'new@test.invalid','password'=>'test-password-123']);
    $row=$db->query('SELECT password FROM users WHERE id='.(int)$newStaff['id'])->fetch();
    check(password_verify('test-password-123',$row['password']),'Staff password hashed');
    check(count((new Pipeline($db,1,$newStaff['id']))->handle('crm_board',[])['leads'])===0,'New staff membership and scope');
    rejects(fn()=>$staff->handle('crm_add_staff',['name'=>'Bad']),'Staff cannot provision users');
    echo "PASS: $checks pipeline integration checks\n";
} finally {
    if ($db->inTransaction()) $db->rollBack();
    // Name is generated locally above and cannot refer to the production database.
    if (preg_match('/^billing_crm_test_[a-f0-9]{12}$/',$database)) $db->exec("DROP DATABASE IF EXISTS `$database`");
}
