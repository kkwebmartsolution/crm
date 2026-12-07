<?php
require_once __DIR__.'/FollowupReminders.php';
/** Business-scoped lead management. Called only after authentication. */
class Pipeline
{
    private PDO $db;
    private int $businessId;
    private int $userId;
    private bool $manager;
    public function __construct(PDO $db, int $businessId, int $userId) {
        $this->db = $db; $this->businessId = $businessId; $this->userId = $userId;
        $member = $this->query('SELECT bu.role, u.status FROM business_users bu JOIN users u ON u.id=bu.user_id WHERE bu.business_id=? AND bu.user_id=?', [$businessId, $userId])->fetch();
        if (!$member || $member['status'] !== 'active') throw new RuntimeException('Business access denied.');
        $this->manager = in_array($member['role'], ['Super Admin', 'Business Owner', 'Admin'], true);
    }
    private function query(string $sql, array $args = []): PDOStatement {
        $s = $this->db->prepare($sql); $s->execute($args); return $s;
    }
    private function value(array $data, string $key, int $max, bool $required = false): string {
        $v = trim((string)($data[$key] ?? ''));
        if (($required && $v === '') || mb_strlen($v) > $max) throw new InvalidArgumentException("Invalid $key (maximum $max characters).");
        return $v;
    }
    private function pipeline(int $id): array {
        $p = $this->query('SELECT * FROM crm_pipelines WHERE id=? AND business_id=? FOR UPDATE', [$id, $this->businessId])->fetch();
        if (!$p) throw new InvalidArgumentException('Pipeline not found.');
        return $p;
    }
    private function lead(int $id): array {
        $l = $this->query('SELECT * FROM crm_leads WHERE id=? AND business_id=? FOR UPDATE', [$id, $this->businessId])->fetch();
        if (!$l || (!$this->manager && (int)$l['assigned_to'] !== $this->userId)) throw new InvalidArgumentException('Lead not found or not assigned to you.');
        return $l;
    }
    private function note(int $id, string $body, string $kind = 'Activity'): void {
        $this->query('INSERT INTO crm_notes (lead_id,user_id,kind,body) VALUES (?,?,?,?)', [$id,$this->userId,$kind,$body]);
    }
    private function qualify(int $id): void {
        $l = $this->query('SELECT l.*, s.is_qualified FROM crm_leads l JOIN crm_stages s ON s.id=l.stage_id WHERE l.id=? AND l.business_id=? FOR UPDATE', [$id,$this->businessId])->fetch();
        if (!$l['is_qualified'] || $l['customer_id']) return;
        $this->query('INSERT INTO customers (business_id,name,company_name,mobile,email,billing_address,notes) VALUES (?,?,?,?,?,?,?)', [$this->businessId,$l['name'],$l['company_name'],$l['mobile'],$l['email'],$l['billing_address'],'Converted from lead #'.$id]);
        $customer = (int)$this->db->lastInsertId();
        $this->query('UPDATE crm_leads SET customer_id=? WHERE id=?', [$customer,$id]);
        $this->note($id, 'Qualified and converted to client #'.$customer.'.');
    }
    public function handle(string $action, array $data): array {
        $this->db->exec(file_get_contents(__DIR__.'/../database/pipeline.sql'));
        $reminders=new FollowupReminders($this->db);
        if ($action === 'crm_dashboard') {
            $leads = $this->query('SELECT l.id,l.name,l.company_name,l.mobile,l.follow_up,l.customer_id,p.name AS pipeline_name,s.name AS stage_name,s.is_qualified FROM crm_leads l JOIN crm_pipelines p ON p.id=l.pipeline_id JOIN crm_stages s ON s.id=l.stage_id WHERE l.business_id=? AND l.assigned_to=? ORDER BY l.follow_up IS NULL,l.follow_up,l.id DESC', [$this->businessId,$this->userId])->fetchAll();
            $summary = ['assigned'=>count($leads),'customers'=>0,'qualified'=>0,'today'=>0,'overdue'=>0];
            $customers = [];
            foreach ($leads as $lead) {
                if ($lead['customer_id']) $customers[$lead['customer_id']] = true;
                if ($lead['is_qualified']) $summary['qualified']++;
                if ($lead['follow_up'] === date('Y-m-d')) $summary['today']++;
                if ($lead['follow_up'] && $lead['follow_up'] < date('Y-m-d')) $summary['overdue']++;
            }
            $summary['customers'] = count($customers);
            return compact('summary','leads');
        }
        if ($action === 'crm_board') {
            $pipelines = $this->query('SELECT * FROM crm_pipelines WHERE business_id=? ORDER BY id', [$this->businessId])->fetchAll();
            $stages = $this->query('SELECT s.* FROM crm_stages s JOIN crm_pipelines p ON p.id=s.pipeline_id WHERE p.business_id=? ORDER BY s.position,s.id', [$this->businessId])->fetchAll();
            $staff = $this->query("SELECT u.id,u.name,u.whatsapp_number FROM users u JOIN business_users bu ON bu.user_id=u.id WHERE bu.business_id=? AND u.status='active' ORDER BY u.name", [$this->businessId])->fetchAll();
            if (!$this->manager) $staff = array_values(array_filter($staff, fn($u) => (int)$u['id'] === $this->userId));
            $args = [$this->businessId]; $scope = '';
            if (!$this->manager) { $scope = ' AND l.assigned_to=?'; $args[] = $this->userId; }
            $leads = $this->query('SELECT l.*,u.name AS staff_name,r.status AS reminder_status,r.scheduled_at AS reminder_at FROM crm_leads l LEFT JOIN users u ON u.id=l.assigned_to LEFT JOIN crm_followup_reminders r ON r.id=l.reminder_id WHERE l.business_id=?'.$scope.' ORDER BY l.updated_at DESC,l.id DESC', $args)->fetchAll();
            $rs=$reminders->settings($this->businessId);
            $reminder_settings=array_intersect_key($rs,array_flip(['enabled','minutes_before','send_to_employee','admin_fallback']));
            $reminder_settings['generic_available']=!empty($rs['generic_template']);
            return compact('pipelines','stages','staff','leads','reminder_settings') + ['manager'=>$this->manager,'server_now'=>$reminders->now()];
        }
        $this->db->beginTransaction();
        try {
            if ($action === 'crm_notes') {
                $lead = $this->lead((int)($data['id'] ?? 0));
                $result = $this->query('SELECT n.*,u.name AS author FROM crm_notes n LEFT JOIN users u ON u.id=n.user_id WHERE n.lead_id=? ORDER BY n.id DESC', [$lead['id']])->fetchAll();
            } elseif ($action === 'crm_add_staff') {
                if (!$this->manager) throw new InvalidArgumentException('Only administrators can add staff.');
                $name = $this->value($data,'name',150,true);
                $email = $this->value($data,'email',150,true);
                $password = (string)($data['password'] ?? '');
                if (!filter_var($email,FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Invalid email.');
                if (strlen($password)<12 || strlen($password)>72) throw new InvalidArgumentException('Use a password with 12 to 72 characters.');
                if ($this->query('SELECT id FROM users WHERE email=?',[$email])->fetchColumn()) throw new InvalidArgumentException('This email already has an account. Use a different staff email.');
                $this->query("INSERT INTO users (name,email,password,role,status) VALUES (?,?,?,'Sales User','active')",[$name,$email,password_hash($password,PASSWORD_DEFAULT)]);
                $id=(int)$this->db->lastInsertId();
                $this->query("INSERT INTO business_users (business_id,user_id,role) VALUES (?,?,'Sales User')",[$this->businessId,$id]);
                $phone=trim((string)($data['whatsapp_number']??''));
                if ($phone!=='' && !FollowupReminders::phone($phone)) throw new InvalidArgumentException('Invalid staff WhatsApp number.');
                $this->query('UPDATE users SET whatsapp_number=? WHERE id=?',[FollowupReminders::phone($phone),$id]);
                $result=['id'=>$id];
            } elseif ($action === 'crm_save_pipeline') {
                if (!$this->manager) throw new InvalidArgumentException('Only administrators can edit pipelines.');
                $name = $this->value($data,'name',150,true);
                $stages = $data['stages'] ?? [];
                if (!is_array($stages) || count($stages)<1 || count($stages)>30) throw new InvalidArgumentException('Provide 1 to 30 stages.');
                $id = (int)($data['id'] ?? 0);
                if ($id) { $this->pipeline($id); $this->query('UPDATE crm_pipelines SET name=? WHERE id=?',[$name,$id]); }
                else { $this->query('INSERT INTO crm_pipelines (business_id,name) VALUES (?,?)',[$this->businessId,$name]); $id=(int)$this->db->lastInsertId(); }
                $old = $this->query('SELECT id FROM crm_stages WHERE pipeline_id=?',[$id])->fetchAll(PDO::FETCH_COLUMN);
                $keep=[];
                foreach ($stages as $pos=>$s) {
                    $title=$this->value($s,'name',100,true); $sid=(int)($s['id']??0); $qualified=empty($s['is_qualified'])?0:1;
                    if ($sid) {
                        if (!in_array($sid,$old) || in_array($sid,$keep)) throw new InvalidArgumentException('Invalid or duplicate stage.');
                        $this->query('UPDATE crm_stages SET name=?,position=?,is_qualified=? WHERE id=?',[$title,$pos,$qualified,$sid]);
                    } else { $this->query('INSERT INTO crm_stages (pipeline_id,name,position,is_qualified) VALUES (?,?,?,?)',[$id,$title,$pos,$qualified]); $sid=(int)$this->db->lastInsertId(); }
                    $keep[]=$sid;
                }
                foreach (array_diff($old,$keep) as $sid) {
                    if ($this->query('SELECT COUNT(*) FROM crm_leads WHERE stage_id=?',[$sid])->fetchColumn()) throw new InvalidArgumentException('Move leads out of a stage before removing it.');
                    $this->query('DELETE FROM crm_stages WHERE id=?',[$sid]);
                }
                foreach ($this->query('SELECT id FROM crm_leads WHERE pipeline_id=? ORDER BY id FOR UPDATE',[$id])->fetchAll(PDO::FETCH_COLUMN) as $lid) $this->qualify((int)$lid);
                $result=['id'=>$id];
            } elseif ($action === 'crm_save_lead') {
                $id=(int)($data['id']??0); $pid=(int)($data['pipeline_id']??0); $this->pipeline($pid);
                $old=$id?$this->lead($id):null;
                $sid=(int)($data['stage_id']??0);
                if (!$this->query('SELECT id FROM crm_stages WHERE id=? AND pipeline_id=?',[$sid,$pid])->fetchColumn()) throw new InvalidArgumentException('Select a valid stage.');
                $assigned=(int)($data['assigned_to']??0) ?: null;
                if (!$this->manager) $assigned=$this->userId;
                if ($assigned && !$this->query("SELECT u.id FROM users u JOIN business_users bu ON bu.user_id=u.id WHERE bu.business_id=? AND u.id=? AND u.status='active'",[$this->businessId,$assigned])->fetchColumn()) throw new InvalidArgumentException('Select an active staff member.');
                $email=$this->value($data,'email',150);
                if ($email && !filter_var($email,FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Invalid email.');
                $value=$data['expected_value']??0;
                if (!is_numeric($value) || $value<0 || $value>9999999999999.99) throw new InvalidArgumentException('Invalid expected value.');
                $follow=$data['follow_up']??null;
                if ($follow && (!preg_match('/^\d{4}-\d{2}-\d{2}$/',$follow) || date('Y-m-d',strtotime($follow))!==$follow)) throw new InvalidArgumentException('Invalid follow-up date.');
                $customer=$old['customer_id']??null;
                if (!$customer && !empty($data['customer_id'])) {
                    if (!$this->manager) throw new InvalidArgumentException('Only administrators can link existing clients.');
                    $customer=(int)$data['customer_id'];
                    if (!$this->query('SELECT id FROM customers WHERE id=? AND business_id=?',[$customer,$this->businessId])->fetchColumn()) throw new InvalidArgumentException('Client not found.');
                }
                $args=[$pid,$sid,$this->value($data,'name',150,true),$this->value($data,'company_name',150),$this->value($data,'mobile',20),$email,$this->value($data,'billing_address',5000),$this->value($data,'source',100),$value,$assigned,$follow?:null,$customer];
                if ($id) $this->query('UPDATE crm_leads SET pipeline_id=?,stage_id=?,name=?,company_name=?,mobile=?,email=?,billing_address=?,source=?,expected_value=?,assigned_to=?,follow_up=?,customer_id=? WHERE id=? AND business_id=?',array_merge($args,[$id,$this->businessId]));
                else { $this->query('INSERT INTO crm_leads (pipeline_id,stage_id,name,company_name,mobile,email,billing_address,source,expected_value,assigned_to,follow_up,customer_id,business_id,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',array_merge($args,[$this->businessId,$this->userId])); $id=(int)$this->db->lastInsertId(); }
                $reminders->saveFollowup($id,$data,$old);
                $this->note($id,($old?'Lead updated':'Lead created').'; stage #'.$sid.'; assigned staff '.($assigned?'#'.$assigned:'unassigned').'.');
                $this->qualify($id); $result=['id'=>$id];
            } elseif ($action === 'crm_add_note') {
                $lead=$this->lead((int)($data['id']??0));
                $kind=$data['kind']??'Note';
                if (!in_array($kind,['Note','Call','Email','Meeting','WhatsApp'],true)) throw new InvalidArgumentException('Invalid note type.');
                $this->note((int)$lead['id'],$this->value($data,'body',10000,true),$kind); $result=['id'=>$lead['id']];
            } else throw new InvalidArgumentException('Unknown pipeline action.');
            $this->db->commit(); return $result;
        } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
    }
}
