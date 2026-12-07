<?php
/** UTC queue; existing crm_leads is the follow-up source of truth. */
class FollowupReminders {
    private PDO $db;
    private $transport;
    private $clock;
    public const INTERVALS = [15,30,60,120,1440];
    public function __construct(PDO $db, ?callable $transport = null, ?callable $clock = null) {
        $this->db=$db; $this->transport=$transport; $this->clock=$clock;
    }
    public static function migrate(PDO $db): void {
        $sql=preg_replace('/^--.*$/m','',file_get_contents(__DIR__.'/../database/followup_reminders.sql'));
        foreach (explode(';',$sql) as $statement) {
            $statement=trim($statement); if (!$statement) continue;
            if (preg_match('/^ALTER TABLE (\w+) ADD COLUMN (\w+)/',$statement,$m)) {
                $s=$db->prepare('SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?');
                $s->execute([$m[1],$m[2]]); if ($s->fetchColumn()) continue;
            }
            if (preg_match('/^ALTER TABLE (\w+) ADD INDEX (\w+)/',$statement,$m)) {
                $s=$db->prepare('SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?');
                $s->execute([$m[1],$m[2]]); if ($s->fetchColumn()) continue;
            }
            $db->exec($statement);
        }
    }
    private function q(string $sql, array $args=[]): PDOStatement {
        $s=$this->db->prepare($sql); $s->execute($args); return $s;
    }
    public function now(): string { return gmdate('Y-m-d H:i:s', $this->clock ? ($this->clock)() : time()); }
    private function plus(string $utc,int $seconds): string { return gmdate('Y-m-d H:i:s',strtotime($utc.' UTC')+$seconds); }
    public static function phone(string $value): string {
        if (preg_match('/[^+\d\s()\-]/',$value)) return '';
        $n=preg_replace('/\D/','',$value);
        if (strlen($n)===10) $n='91'.$n;
        return preg_match('/^[1-9]\d{7,14}$/',$n) ? '+'.$n : '';
    }
    public static function localToUtc(string $date,string $time): ?string {
        if ($date==='' || $time==='') return null;
        if (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/',$time)) throw new InvalidArgumentException('Invalid follow-up time.');
        $value=$date.' '.$time;
        $d=DateTimeImmutable::createFromFormat('!Y-m-d H:i',$value,new DateTimeZone('Asia/Kolkata'));
        if (!$d || $d->format('Y-m-d H:i')!==$value) throw new InvalidArgumentException('Invalid follow-up date or time.');
        return $d->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    }
    public function settings(int $business): array {
        $this->q("INSERT IGNORE INTO crm_reminder_settings (business_id,language_code) VALUES (?,'en_US')",[$business]);
        return $this->q('SELECT * FROM crm_reminder_settings WHERE business_id=?',[$business])->fetch();
    }
    public function saveSettings(int $business,array $d): array {
        $old=$this->settings($business);
        $minutes=(int)($d['minutes_before']??60); $batch=(int)($d['batch_size']??50);
        if (!in_array($minutes,self::INTERVALS,true) || $batch<1 || $batch>200) throw new InvalidArgumentException('Invalid interval or batch size (1–200).');
        $phone=trim($d['admin_phone']??'');
        if ($phone!=='' && !self::phone($phone)) throw new InvalidArgumentException('Invalid administrator WhatsApp number.');
        $hour=trim($d['hour_template']??''); $generic=trim($d['generic_template']??''); $lang=trim($d['language_code']??'en_US');
        foreach ([$hour,$generic] as $template) if ($template!=='' && !preg_match('/^[a-z0-9_]{1,100}$/',$template)) throw new InvalidArgumentException('Invalid template name.');
        if (!preg_match('/^[a-z]{2,3}(?:_[A-Z]{2})?$/',$lang)) throw new InvalidArgumentException('Invalid language code.');
        if (!empty($d['enabled']) && !$hour) throw new InvalidArgumentException('Configure the approved one-hour template before enabling.');
        if (!empty($d['enabled']) && !$generic && $minutes!==60) throw new InvalidArgumentException('Other reminder intervals require an approved generic upcoming-follow-up template. Use 1 hour until it is approved.');
        $name=trim($d['admin_name']??'Administrator');
        if (!$name || mb_strlen($name)>150) throw new InvalidArgumentException('Administrator name is required (max 150 characters).');
        $this->q('UPDATE crm_reminder_settings SET enabled=?,minutes_before=?,admin_phone=?,admin_name=?,send_to_employee=?,admin_fallback=?,retries_enabled=?,hour_template=?,generic_template=?,language_code=?,batch_size=?,sync_cursor=0 WHERE business_id=?',[
            empty($d['enabled'])?0:1,$minutes,self::phone($phone),$name,empty($d['send_to_employee'])?0:1,empty($d['admin_fallback'])?0:1,empty($d['retries_enabled'])?0:1,$hour,$generic,$lang,$batch,$business]);
        return $this->settings($business);
    }
    public function recipient(array $lead,array $settings): array {
        if ($lead['assigned_to'] && $settings['send_to_employee']) {
            $u=$this->q("SELECT u.name,u.whatsapp_number FROM users u JOIN business_users bu ON bu.user_id=u.id WHERE bu.business_id=? AND u.id=? AND u.status='active'",[$lead['business_id'],$lead['assigned_to']])->fetch();
            if ($u && self::phone($u['whatsapp_number']??'')) return [self::phone($u['whatsapp_number']),$u['name'],$u['name']];
            // Assigned but missing/invalid phone: fail visibly; do not silently notify a different person.
            return ['', $u['name']??'Assigned employee', $u['name']??null];
        }
        if ($settings['admin_fallback']) return [self::phone($settings['admin_phone']),$settings['admin_name'],null];
        return ['', 'No eligible recipient', null];
    }
    private function signature(array $l,array $s,array $r): string {
        return hash('sha256',json_encode([$l['follow_up_at'],$l['follow_up_status'],(int)$l['reminder_enabled'],
            $l['reminder_minutes']===null?(int)$s['minutes_before']:(int)$l['reminder_minutes'],
            $l['assigned_to'],$r,$l['name'],$l['mobile'],$l['follow_up_remarks'],(int)$s['enabled'],
            $s['hour_template'],$s['generic_template'],$s['language_code']]));
    }
    /** Caller must own the lead row lock and transaction. */
    public function syncLead(int $id): ?array {
        if (!$this->db->inTransaction()) throw new LogicException('syncLead requires a transaction.');
        $l=$this->q('SELECT * FROM crm_leads WHERE id=? FOR UPDATE',[$id])->fetch();
        if (!$l) return null;
        $s=$this->settings((int)$l['business_id']); $r=$this->recipient($l,$s); $sig=$this->signature($l,$s,$r);
        $current=$l['reminder_id'] ? $this->q('SELECT * FROM crm_followup_reminders WHERE id=? FOR UPDATE',[$l['reminder_id']])->fetch() : null;
        // Clearing and restoring an appointment must not bypass duplicate protection.
        if ($l['follow_up_at'] && (!$current || $current['follow_up_at']!==$l['follow_up_at'])) {
            $sent=$this->q('SELECT * FROM crm_followup_reminders WHERE lead_id=? AND business_id=? AND follow_up_at=? AND (message_id IS NOT NULL OR ambiguous=1) ORDER BY id DESC LIMIT 1',[$id,$l['business_id'],$l['follow_up_at']])->fetch();
            if ($sent) {
                if ($current) $this->q("UPDATE crm_followup_reminders SET status='Cancelled',next_retry_at=NULL,updated_at=? WHERE id=? AND message_id IS NULL AND ambiguous=0 AND status IN ('Pending','Failed','Processing')",[$this->now(),$current['id']]);
                $this->q('UPDATE crm_leads SET reminder_id=? WHERE id=?',[$sent['id'],$id]);
                return $sent;
            }
        }
        // Editing notes, contact details or settings must not resend an already accepted
        // (or acceptance-unknown) reminder for the same appointment.
        if ($current && $current['follow_up_at']===$l['follow_up_at'] &&
            ($current['message_id'] || $current['ambiguous'])) return $current;
        if ($current && hash_equals($current['signature'],$sig)) return $current;
        $now=$this->now();
        if ($current) $this->q("UPDATE crm_followup_reminders SET status='Cancelled',next_retry_at=NULL,api_error='Follow-up or reminder configuration changed.',updated_at=? WHERE id=? AND ambiguous=0 AND message_id IS NULL AND status IN ('Pending','Failed','Processing')",[$now,$current['id']]);
        if (!$l['follow_up_at']) { $this->q('UPDATE crm_leads SET reminder_id=NULL WHERE id=?',[$id]); return null; }
        $minutes=$l['reminder_minutes']===null?(int)$s['minutes_before']:(int)$l['reminder_minutes'];
        $due=$this->plus($l['follow_up_at'],-$minutes*60);
        $status='Pending'; $error=null;
        if (!$s['enabled'] || !$l['reminder_enabled'] || $l['follow_up_status']!=='Scheduled') { $status='Cancelled'; $error='Reminders disabled or follow-up inactive.'; }
        elseif ($l['follow_up_at']<=$now) { $status='Skipped'; $error='Follow-up time has passed.'; }
        elseif (!$r[0]) { $status='Failed'; $error='Missing or invalid employee/admin WhatsApp number.'; }
        $this->q('INSERT INTO crm_followup_reminders (business_id,lead_id,signature,scheduled_at,follow_up_at,recipient_phone,recipient_name,employee_id,employee_name,customer_name,customer_phone,remarks,status,api_error,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[
            $l['business_id'],$id,$sig,$due,$l['follow_up_at'],$r[0],$r[1],$l['assigned_to'],$r[2],$l['name'],$l['mobile'],$l['follow_up_remarks']?:'No additional remarks.',$status,$error,$now,$now]);
        $rid=(int)$this->db->lastInsertId(); $this->q('UPDATE crm_leads SET reminder_id=? WHERE id=?',[$rid,$id]);
        return $this->q('SELECT * FROM crm_followup_reminders WHERE id=?',[$rid])->fetch();
    }
    public function saveFollowup(int $id,array $data,?array $old): void {
        $date=(string)($data['follow_up']??$old['follow_up']??'');
        $existingTime=!empty($old['follow_up_at']) ? (new DateTimeImmutable($old['follow_up_at'],new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('Asia/Kolkata'))->format('H:i') : '';
        $time=(string)($data['follow_up_time']??$existingTime);
        $at=self::localToUtc($date,$time);
        $status=$data['follow_up_status']??$old['follow_up_status']??'Scheduled';
        if (!in_array($status,['Scheduled','Completed','Cancelled','Deleted'],true)) throw new InvalidArgumentException('Invalid follow-up status.');
        $remarks=trim((string)($data['follow_up_remarks']??$old['follow_up_remarks']??''));
        if (mb_strlen($remarks)>2000) throw new InvalidArgumentException('Follow-up remarks must be at most 2000 characters.');
        $minutes=$data['reminder_minutes']??$old['reminder_minutes']??null;
        $minutes=$minutes===''||$minutes===null?null:(int)$minutes;
        if ($minutes!==null && !in_array($minutes,self::INTERVALS,true)) throw new InvalidArgumentException('Invalid reminder timing.');
        $enabled=$data['reminder_enabled']??$old['reminder_enabled']??1;
        $rescheduling=!$old || $at!==($old['follow_up_at']??null) || ($old['follow_up_status']??'')!=='Scheduled' || empty($old['reminder_enabled']);
        if ($rescheduling && $at && !empty($enabled) && $status==='Scheduled' && $at<=$this->now()) {
            $zone=new DateTimeZone('Asia/Kolkata');
            $current=(new DateTimeImmutable($this->now(),new DateTimeZone('UTC')))->setTimezone($zone)->format('d M Y, h:i A');
            throw new InvalidArgumentException('Follow-up must be in the future. Current server time: '.$current.' IST. Check the date as well as AM/PM.');
        }
        $this->q('UPDATE crm_leads SET follow_up_at=?,follow_up_status=?,follow_up_remarks=?,reminder_enabled=?,reminder_minutes=? WHERE id=?',[$at,$status,$remarks,empty($enabled)?0:1,$minutes,$id]);
        $this->syncLead($id);
    }
    public function reconcile(int $limit=500): void {
        $this->q("INSERT IGNORE INTO crm_reminder_settings (business_id,language_code) SELECT DISTINCT business_id,'en_US' FROM crm_leads");
        foreach ($this->q('SELECT business_id,sync_cursor FROM crm_reminder_settings')->fetchAll() as $s) {
            $ids=$this->q('SELECT id FROM crm_leads WHERE business_id=? AND id>? ORDER BY id LIMIT '.max(1,$limit),[$s['business_id'],$s['sync_cursor']])->fetchAll(PDO::FETCH_COLUMN);
            foreach ($ids as $id) {
                $this->db->beginTransaction();
                try { $this->syncLead((int)$id); $this->db->commit(); }
                catch (Throwable $e) { $this->db->rollBack(); throw $e; }
            }
            $cursor=count($ids)<$limit?0:(int)end($ids);
            $this->q('UPDATE crm_reminder_settings SET sync_cursor=? WHERE business_id=?',[$cursor,$s['business_id']]);
        }
        $this->q("UPDATE crm_followup_reminders r LEFT JOIN crm_leads l ON l.id=r.lead_id SET r.status='Cancelled',r.next_retry_at=NULL,r.api_error='Follow-up deleted.',r.updated_at=? WHERE l.id IS NULL AND r.status IN ('Pending','Failed')",[$this->now()]);
    }
    private function send(array $job,array $settings): array {
        $remaining=strtotime($job['follow_up_at'].' UTC')-strtotime($this->now().' UTC');
        // Only use the literal one-hour wording inside the minute cron tolerance.
        $template=($remaining>=3540 && $remaining<=3600 && $job['attempts']<=1) ? $settings['hour_template'] : $settings['generic_template'];
        if (!$template) return ['success'=>false,'kind'=>'skipped','message'=>'No approved template for the actual remaining time. Configure a generic upcoming-follow-up template for short-notice, delayed, retry or other-interval reminders.'];
        $dt=(new DateTimeImmutable($job['follow_up_at'],new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('Asia/Kolkata'));
        $params=[$job['recipient_name'],$job['customer_name'],$job['customer_phone']?:'Not provided',$dt->format('d F Y'),$dt->format('h:i A'),$job['remarks']?:'No additional remarks.'];
        $this->q('UPDATE crm_followup_reminders SET template_name=? WHERE id=?',[$template,$job['id']]);
        if ($this->transport) return ($this->transport)($job,$template,$params,$settings);
        require_once __DIR__.'/WhatsApp.php';
        $biz=$this->q('SELECT waba_api_key FROM businesses WHERE id=?',[$job['business_id']])->fetch();
        $key=getenv('CRM_WABA_API_KEY_'.$job['business_id']) ?: (getenv('CRM_WABA_API_KEY') ?: ($biz['waba_api_key']??''));
        if (!$key) return ['success'=>false,'kind'=>'permanent','message'=>'Configure the server WhatsApp API key.'];
        return WhatsApp::sendReminderTemplate($job['recipient_phone'],$template,$params,$key,$settings['language_code'],$job['recipient_name']);
    }
    public function run(): array {
        $lock='crm_followup_'.substr(hash('sha256',(string)$this->q('SELECT DATABASE()')->fetchColumn()),0,32);
        if (!(int)$this->q('SELECT GET_LOCK(?,0)',[$lock])->fetchColumn()) return ['locked'=>true,'processed'=>0];
        $count=0;
        try {
            $now=$this->now();
            // A previous worker died after claiming: delivery may have happened. Never blindly resend.
            $this->q("UPDATE crm_followup_reminders SET status='Failed',ambiguous=1,retryable=0,next_retry_at=NULL,api_error='Worker interrupted; acceptance unknown. Reconcile with provider before resending.',updated_at=? WHERE status='Processing'",[$now]);
            $this->reconcile();
            $this->q("UPDATE crm_followup_reminders SET status='Skipped',next_retry_at=NULL,api_error='Follow-up time has passed.',updated_at=? WHERE follow_up_at<=? AND (status='Pending' OR (status='Failed' AND retryable=1 AND ambiguous=0))",[$now,$now]);
            foreach ($this->q('SELECT * FROM crm_reminder_settings WHERE enabled=1')->fetchAll() as $settings) {
                $jobs=$this->q("SELECT id,lead_id FROM crm_followup_reminders WHERE business_id=? AND scheduled_at<=? AND follow_up_at>? AND (status='Pending' OR (status='Failed' AND retryable=1 AND ambiguous=0 AND next_retry_at<=? AND attempts<4 AND ?=1)) ORDER BY scheduled_at,id LIMIT ".(int)$settings['batch_size'],[$settings['business_id'],$now,$now,$now,$settings['retries_enabled']])->fetchAll();
                foreach ($jobs as $job) if ($this->process((int)$job['id'],(int)$job['lead_id'])) $count++;
            }
            return ['locked'=>false,'processed'=>$count];
        } finally { $this->q('SELECT RELEASE_LOCK(?)',[$lock]); }
    }
    private function process(int $id,int $lead): bool {
        $this->db->beginTransaction();
        try {
            $j=$this->syncLead($lead);
            if (!$j || (int)$j['id']!==$id || !in_array($j['status'],['Pending','Failed'],true) || $j['ambiguous'] || $j['follow_up_at']<=$this->now()) { $this->db->commit(); return false; }
            $s=$this->settings((int)$j['business_id']);
            if (!$s['enabled'] || ($j['status']==='Failed' && (!$s['retries_enabled'] || !$j['retryable'] || !$j['next_retry_at'] || $j['next_retry_at']>$this->now() || $j['attempts']>=4))) { $this->db->commit(); return false; }
            $this->q("UPDATE crm_followup_reminders SET status='Processing',attempts=attempts+1,retry_count=GREATEST(attempts-1,0),processing_at=?,updated_at=? WHERE id=?",[$this->now(),$this->now(),$id]);
            $this->db->commit(); // Persist claim before a possibly ambiguous network operation.
            $this->db->beginTransaction();
            $j=$this->syncLead($lead);
            if (!$j || (int)$j['id']!==$id || $j['status']!=='Processing') { $this->db->commit(); return false; }
            // Serialize reassignment/cancellation and disabling settings against dispatch.
            $s=$this->q('SELECT * FROM crm_reminder_settings WHERE business_id=? FOR UPDATE',[$j['business_id']])->fetch();
            if (!$s['enabled'] || $j['follow_up_at']<=$this->now()) {
                $this->q("UPDATE crm_followup_reminders SET status='Skipped',api_error='Disabled or expired before dispatch.',updated_at=? WHERE id=?",[$this->now(),$id]);
                $this->db->commit(); return false;
            }
            try { $result=$this->send($j,$s); }
            catch (Throwable $e) { $result=['success'=>false,'kind'=>'ambiguous','message'=>'Transport interrupted; acceptance unknown.']; }
            if (!empty($result['success']) && !empty($result['message_id'])) {
                $this->q("UPDATE crm_followup_reminders SET status='Accepted',message_id=?,provider_message_id=?,sent_at=?,api_error=NULL,retryable=0,next_retry_at=NULL,updated_at=? WHERE id=?",[$result['message_id'],$result['provider_message_id']??$result['message_id'],$this->now(),$this->now(),$id]);
            } elseif (($result['kind']??'')==='skipped') {
                $this->q("UPDATE crm_followup_reminders SET status='Skipped',attempts=GREATEST(attempts-1,0),retry_count=GREATEST(attempts-1,0),retryable=0,next_retry_at=NULL,api_error=?,updated_at=? WHERE id=?",[$result['message'],$this->now(),$id]);
            } else {
                $kind=$result['kind']??'ambiguous'; $retry=$kind==='temporary';
                $next=($retry && $s['retries_enabled'] && $j['attempts']<4) ? $this->plus($this->now(),(int)$j['attempts']*300) : null;
                if ($next && $next>=$j['follow_up_at']) $next=null;
                $this->q("UPDATE crm_followup_reminders SET status='Failed',retryable=?,ambiguous=?,next_retry_at=?,api_error=?,updated_at=? WHERE id=?",[$retry?1:0,$kind==='ambiguous'?1:0,$next,mb_substr($result['message']??'Provider did not confirm acceptance.',0,1000),$this->now(),$id]);
            }
            $this->db->commit(); return true;
        } catch (Throwable $e) { if ($this->db->inTransaction()) $this->db->rollBack(); throw $e; }
    }
    public function retry(int $business,int $id,bool $corrected=false): void {
        $this->db->beginTransaction();
        try {
            $row=$this->q('SELECT lead_id FROM crm_followup_reminders WHERE id=? AND business_id=?',[$id,$business])->fetch();
            if (!$row) throw new InvalidArgumentException('Reminder not found.');
            $j=$this->syncLead((int)$row['lead_id']);
            $s=$this->settings($business);
            if (!$s['enabled'] || !$s['retries_enabled'] || !$j || (int)$j['id']!==$id || $j['status']!=='Failed' || (!$j['retryable'] && !$corrected) || !$j['recipient_phone'] || $j['message_id'] || $j['ambiguous'] || $j['attempts']>=4 || $j['follow_up_at']<=$this->now()) throw new InvalidArgumentException('This reminder is not eligible for retry. Correct permanent errors in settings or the follow-up first.');
            $this->q('UPDATE crm_followup_reminders SET retryable=1,next_retry_at=?,updated_at=? WHERE id=?',[$this->now(),$this->now(),$id]);
            $this->db->commit();
        } catch (Throwable $e) { $this->db->rollBack(); throw $e; }
    }
    public function delivery(string $message,string $status): bool {
        $map=['delivered'=>'Delivered','read'=>'Read','failed'=>'Failed'];
        if (!isset($map[$status])) return false;
        // Monotonic status updates; delayed/duplicate events cannot downgrade Read.
        $allowed=$status==='read'?['Accepted','Delivered','Failed']:($status==='delivered'?['Accepted','Failed']:['Accepted']);
        $marks=implode(',',array_fill(0,count($allowed),'?'));
        $s=$this->q("UPDATE crm_followup_reminders SET status=?,retryable=0,next_retry_at=NULL,api_error=?,updated_at=? WHERE (message_id=? OR provider_message_id=?) AND status IN ($marks)",array_merge([$map[$status],$status==='failed'?'Provider reported delivery failure; review provider console.':null,$this->now(),$message,$message],$allowed));
        return $s->rowCount()>0;
    }
    public function logs(int $business,array $d): array {
        $where='r.business_id=?'; $args=[$business];
        foreach (['status'=>'r.status','employee'=>'r.employee_id'] as $key=>$col) if (($d[$key]??'')!=='') { $where.=" AND $col=?"; $args[]=$d[$key]; }
        foreach (['from'=>'>=','to'=>'<='] as $key=>$op) if (!empty($d[$key])) {
            $utc=self::localToUtc($d[$key],$key==='from'?'00:00':'23:59');
            $where.=" AND r.scheduled_at $op ?"; $args[]=$key==='to'?$this->plus($utc,59):$utc;
        }
        if (!empty($d['search'])) { $where.=' AND (r.customer_name LIKE ? OR r.customer_phone LIKE ? OR r.recipient_phone LIKE ?)'; for($i=0;$i<3;$i++) $args[]='%'.mb_substr($d['search'],0,150).'%'; }
        $total=(int)$this->q('SELECT COUNT(*) FROM crm_followup_reminders r WHERE '.$where,$args)->fetchColumn();
        $page=max(1,(int)($d['page']??1)); $offset=($page-1)*25;
        $rows=$this->q('SELECT r.* FROM crm_followup_reminders r WHERE '.$where.' ORDER BY r.id DESC LIMIT 25 OFFSET '.$offset,$args)->fetchAll();
        return compact('rows','total','page');
    }
    public function test(int $business): array {
        $s=$this->settings($business); $phone=self::phone($s['admin_phone']);
        if (!$phone) throw new InvalidArgumentException('Save a valid administrator number first.');
        if (!$s['generic_template'] && !$s['hour_template']) throw new InvalidArgumentException('Configure an approved reminder template first.');
        $seconds=$s['generic_template']?1800:3600;
        return $this->send(['id'=>0,'business_id'=>$business,'follow_up_at'=>$this->plus($this->now(),$seconds),'attempts'=>1,'recipient_phone'=>$phone,'recipient_name'=>$s['admin_name'],'customer_name'=>'CRM TEST - no actual appointment','customer_phone'=>'Not applicable','remarks'=>'Test only. No customer follow-up is scheduled.'],$s);
    }
}
