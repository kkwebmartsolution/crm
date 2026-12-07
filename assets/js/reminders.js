/* Follow-up reminders. All displayed timestamps are Asia/Kolkata; API timestamps are UTC. */
const Reminders = {
    syncClock(utc) {
        const stamp=Date.parse(String(utc||'').replace(' ','T')+'Z');
        this.serverStamp=Number.isFinite(stamp)?stamp:null;
        this.clockStarted=typeof performance!=='undefined'?performance.now():Date.now();
    },
    now() {
        const tick=typeof performance!=='undefined'?performance.now():Date.now();
        return new Date(this.serverStamp==null?Date.now():this.serverStamp+tick-this.clockStarted);
    },
    formatIST(value) { return value.toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}); },
    scheduleTest(form) {
        // A future appointment, not the reminder send time. Handles IST midnight rollover.
        const future=new Date(this.now().valueOf()+70*60000);
        const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(future).map(p=>[p.type,p.value]));
        form.elements.follow_up.value=`${parts.year}-${parts.month}-${parts.day}`;
        form.elements.follow_up_time.value=`${parts.hour}:${parts.minute}`;
        form.elements.follow_up_status.value='Scheduled';
        form.elements.reminder_toggle.checked=true;
        form.elements.reminder_minutes.value='60';
        this.preview(form);
    },
    esc(value) { return CRM.esc(value); },
    intervals(value, useDefault = false) {
        return (useDefault ? `<option value="">Business default</option>` : '') + [[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[120,'2 hours'],[1440,'24 hours']].map(([v,t]) => `<option value="${v}" ${String(value)===String(v)?'selected':''}>${t} before</option>`).join('');
    },
    date(value) {
        if (!value) return '—';
        const d = new Date(value.replace(' ','T')+'Z');
        return Number.isNaN(d.valueOf()) ? '—' : d.toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
    },
    time(value) {
        return value ? new Date(value.replace(' ','T')+'Z').toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hour12:false}) : '';
    },
    async api(action, payload = null, params = {}) {
        const options = {method: payload === null ? 'GET' : 'POST'};
        if (payload !== null) {
            const fd = new FormData(); fd.append('csrf_token', App.csrfToken); fd.append('payload', JSON.stringify(payload)); options.body = fd;
        }
        const res = await fetch('api/api.php?' + new URLSearchParams({action:'reminder_'+action,...params}),options);
        const json = await res.json(); if (!json.success) throw new Error(json.message); return json.data;
    },
    followupFields(lead) {
        return `<div class="crm-form-section"><div class="crm-section-label"><i class="fa-brands fa-whatsapp"></i> Follow-up & WhatsApp reminder</div>
            <div class="crm-grid">
            <label class="form-label">Follow-up time (Asia/Kolkata)<input type="time" name="follow_up_time" value="${this.time(lead.follow_up_at)}" class="form-control" onchange="Reminders.preview(this.form)"></label>
            <label class="form-label">Follow-up status<select name="follow_up_status" class="form-control" onchange="Reminders.preview(this.form)">${['Scheduled','Completed','Cancelled','Deleted'].map(s=>`<option ${s===(lead.follow_up_status||'Scheduled')?'selected':''}>${s}</option>`).join('')}</select></label>
            <label class="form-label"><span><input type="checkbox" name="reminder_toggle" ${lead.reminder_enabled != 0 ? 'checked' : ''} onchange="Reminders.preview(this.form)"> WhatsApp reminder</span></label>
            <label class="form-label">Reminder timing<select name="reminder_minutes" class="form-control" onchange="Reminders.preview(this.form)">${this.intervals(lead.reminder_minutes,true)}</select></label>
            </div><label class="form-label">Follow-up remarks<textarea name="follow_up_remarks" maxlength="2000" class="form-control">${this.esc(lead.follow_up_remarks||'')}</textarea></label>
            <button type="button" class="btn btn-outline" onclick="Reminders.scheduleTest(this.form)">Set follow-up 70 minutes from now</button>
            <p class="crm-hint">This fills the appointment date and time in IST. Save Changes to schedule it; the reminder is due about 10 minutes from now.</p>
            <p class="crm-hint" data-reminder-preview></p><p class="crm-hint">Last saved reminder: ${this.summary(lead)}. Save Changes to apply the edited schedule.</p></div>`;
    },
    preview(form) {
        const output = form?.querySelector('[data-reminder-preview]'); if (!output) return;
        const s = CRM.data.reminder_settings || {};
        if (!s.enabled) { output.textContent='Automatic WhatsApp reminders are disabled in business settings.'; return; }
        if (!form.elements.reminder_toggle.checked || form.elements.follow_up_status.value !== 'Scheduled') { output.textContent='No reminder will be sent for this follow-up.'; return; }
        const date = form.elements.follow_up.value, time = form.elements.follow_up_time.value;
        if (!date || !time) { output.textContent='Select a follow-up date and time.'; return; }
        const minutes = Number(form.elements.reminder_minutes.value || s.minutes_before || 60);
        const scheduled = new Date(`${date}T${time}:00+05:30`), due = new Date(scheduled.valueOf()-minutes*60000);
        const employee = CRM.data.staff.find(u=>u.id==form.elements.assigned_to.value);
        const recipient = employee && s.send_to_employee ? `${employee.name} (${employee.whatsapp_number || 'WhatsApp number missing — ask admin'})` : (s.admin_fallback ? 'Configured administrator' : 'No eligible recipient');
        const now=this.now();
        let message='Save Changes to apply this schedule.';
        if (scheduled<=now) message='Selected follow-up is in the past. Change the DATE and time, or use the 70-minute button above.';
        else if (due<=now) message=s.generic_available ? 'Reminder is due now; the next cron run will use the approved upcoming-follow-up template.' : 'Reminder time has already arrived. Only the one-hour template is configured; a late cron run can skip this reminder. Use the 70-minute button for a fresh test.';
        output.textContent=`Current time: ${this.formatIST(now)} IST. Follow-up: ${this.formatIST(scheduled)} IST. Reminder: ${this.formatIST(due)} IST. Recipient: ${recipient}. ${message}`;
    },
    summary(lead) {
        return `${this.esc(lead.reminder_status || 'Not scheduled')}${lead.reminder_at ? ' · '+this.esc(this.date(lead.reminder_at))+' IST' : ''}`;
    },
    async settings() {
        const el=document.getElementById('view-container');
        try {
            const data=await this.api('settings'); this.staff=data.staff;
            if (App.currentView!=='reminder_settings') return;
            const s=data.settings;
            const toggle=(key,label,hint)=>`<label class="reminder-toggle"><span class="reminder-toggle-copy"><strong>${label}</strong><small>${hint}</small></span><span class="reminder-switch"><input type="checkbox" role="switch" name="${key}" ${s[key]==1?'checked':''}><span class="reminder-switch-track" aria-hidden="true"></span></span></label>`;
            const heading=(icon,title,subtitle)=>`<div class="reminder-section-heading"><span class="reminder-section-icon"><i class="${icon}" aria-hidden="true"></i></span><div><h3>${title}</h3><p>${subtitle}</p></div></div>`;
            el.innerHTML=`<div class="reminder-settings">
                <header class="reminder-header"><div><span class="reminder-eyebrow">FOLLOW-UP AUTOMATION</span><h2>Follow-up Reminder Settings</h2><p>Keep your team on time with automatic WhatsApp reminders.</p></div><span class="reminder-timezone"><i class="fa-regular fa-clock" aria-hidden="true"></i> Asia/Kolkata (IST)</span></header>
                <form class="reminder-settings-form" onsubmit="event.preventDefault();Reminders.saveSettings(this)">
                    <section class="reminder-enable-card">${toggle('enabled','Automatic WhatsApp reminders','Turn on scheduled reminders for your team. Save settings to apply changes.')}<div class="reminder-audience"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Delivered to your staff or administrator. Customers do not receive these reminders.</div></section>
                    <div class="reminder-settings-grid">
                        <section class="reminder-panel">${heading('fa-regular fa-clock','Timing & delivery','Choose when your team gets a heads-up.')}
                            <label class="form-label">Default reminder timing<select name="minutes_before" class="form-control">${this.intervals(s.minutes_before)}</select><span class="reminder-field-hint">Individual follow-ups can override this timing.</span></label>
                            ${toggle('send_to_employee','Notify assigned employees','Send the reminder to the employee handling the follow-up.')}
                            ${toggle('admin_fallback','Administrator fallback','Notify the admin when unassigned or employee delivery is disabled.')}
                            ${toggle('retries_enabled','Retry temporary failures','Automatically retry temporary delivery failures up to 3 times.')}
                        </section>
                        <section class="reminder-panel">${heading('fa-solid fa-user-shield','Administrator contact','Your fallback recipient and test message contact.')}
                            <div class="reminder-field-stack">${CRM.field('Administrator name','admin_name',s.admin_name,'text',150,'e.g. Rahul Sharma')}
                            ${CRM.field('Administrator WhatsApp number','admin_phone',s.admin_phone,'tel',20,'+91 98765 43210')}</div>
                            <p class="reminder-field-hint">Include the country code, for example +91 for India.</p>
                            <div class="reminder-note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><p>If an assigned employee has no WhatsApp number, delivery is marked Failed. Add their number below to fix it.</p></div>
                        </section>
                        <section class="reminder-panel reminder-template-panel">${heading('fa-regular fa-message','WhatsApp templates','Use the exact template names and language approved by your provider.')}
                            <div class="reminder-fields-grid">${CRM.field('Approved one-hour template','hour_template',s.hour_template,'text',100)}
                            ${CRM.field('Approved generic template (optional)','generic_template',s.generic_template,'text',100,'For late or short-notice reminders')}
                            ${CRM.field('Approved language code','language_code',s.language_code,'text',20,'e.g. en_US')}
                            <label class="form-label">Batch size<input class="form-control" name="batch_size" type="number" min="1" max="200" step="1" required value="${this.esc(s.batch_size)}"><span class="reminder-field-hint">1–200 reminders per processing run.</span></label></div>
                            <div class="reminder-note"><i class="fa-regular fa-lightbulb" aria-hidden="true"></i><p>Only have a one-hour template? Select <strong>1 hour before</strong> and leave the generic template blank. Late, short-notice and delayed retry messages are skipped until a generic template is approved. Check Reminder Logs for the reason.</p></div>
                            <details class="reminder-template-help"><summary>Template format & body variables</summary><p>Use a static header/footer, six body variables and no button. Body variables, in order: recipient, customer, customer phone, date, time, remarks. API credentials are reused on the server.</p></details>
                        </section>
                    </div>
                    <footer class="reminder-save-bar"><div class="reminder-save-copy"><strong>Ready to apply your changes?</strong><span>Save first, then send a test to the saved admin number.</span></div><div class="reminder-save-buttons"><button type="button" class="btn btn-outline" onclick="Reminders.test(this)"><i class="fa-regular fa-paper-plane" aria-hidden="true"></i> Send test message</button><button type="submit" class="btn btn-primary"><i class="fa-solid fa-check" aria-hidden="true"></i> Save settings</button></div><span class="crm-error" role="alert"></span></footer>
                </form>
                <section class="reminder-panel reminder-staff-panel">${heading('fa-solid fa-users','Employee WhatsApp numbers','Add a number with country code for each employee. Save each row separately.')}
                    <div class="reminder-staff-list">${data.staff.map(u=>`<form class="reminder-staff-row" onsubmit="event.preventDefault();Reminders.savePhone(this,${Number(u.id)})"><div class="reminder-staff-person"><span class="reminder-avatar" aria-hidden="true">${this.esc((u.name||'?').trim().slice(0,1).toUpperCase())}</span><strong>${this.esc(u.name)}</strong></div><input class="form-control" type="tel" name="whatsapp_number" maxlength="20" placeholder="+91 98765 43210" value="${this.esc(u.whatsapp_number||'')}" aria-label="WhatsApp for ${this.esc(u.name)}"><button class="btn btn-outline" type="submit">Save number</button><span class="crm-error" role="alert"></span></form>`).join('') || '<div class="reminder-empty"><i class="fa-solid fa-users" aria-hidden="true"></i><strong>No employees yet</strong><p>Your employees will appear here once added to your team.</p></div>'}</div>
                </section>
            </div>`;
        } catch(e) { el.innerHTML=`<p role="alert">${this.esc(e.message)}</p>`; }
    },
    async saveSettings(form) {
        await CRM.submit(form,async()=>{
            const d=Object.fromEntries(new FormData(form));
            ['enabled','send_to_employee','admin_fallback','retries_enabled'].forEach(k=>d[k]=form.elements[k].checked?1:0);
            await this.api('save_settings',d); App.showToast('Reminder settings saved. Pending jobs are reconciled by cron.');
        });
    },
    async savePhone(form,id) { await CRM.submit(form,async()=>{await this.api('staff_phone',{id,whatsapp_number:form.elements.whatsapp_number.value});App.showToast('WhatsApp number saved.');}); },
    async test(button) {
        if (!window.confirm('Send a real WhatsApp test to the saved administrator number?')) return;
        button.disabled=true;
        try { await this.api('test',{}); App.showToast('Test accepted by WhatsApp provider.'); }
        catch(e) { App.showToast(e.message,'error'); } finally { button.disabled=false; }
    },
    filters: {},
    async logs(page=1) {
        const el=document.getElementById('view-container');
        try {
            const [data,config]=await Promise.all([this.api('logs',null,{...this.filters,page}),this.api('settings')]);
            if (App.currentView!=='reminder_logs') return;
            const f=this.filters;
            el.innerHTML=`<div class="card" style="padding:24px"><h3>Follow-up Reminder Logs</h3><p>Times: Asia/Kolkata · Accepted means the provider accepted the request; delivery requires verified webhook updates.</p>
                <form class="crm-grid" onsubmit="event.preventDefault();Reminders.filters=Object.fromEntries(new FormData(this));Reminders.logs(1)">
                <label class="form-label">Search<input class="form-control" name="search" value="${this.esc(f.search||'')}" placeholder="Customer or phone"></label>
                <label class="form-label">Status<select class="form-control" name="status"><option value="">All statuses</option>${['Pending','Processing','Accepted','Delivered','Read','Failed','Cancelled','Skipped'].map(s=>`<option ${s===f.status?'selected':''}>${s}</option>`).join('')}</select></label>
                <label class="form-label">Employee<select class="form-control" name="employee">${CRM.options(config.staff,f.employee,'All employees')}</select></label>
                <label class="form-label">Reminder date from<input type="date" class="form-control" name="from" value="${this.esc(f.from||'')}"></label><label class="form-label">To<input type="date" class="form-control" name="to" value="${this.esc(f.to||'')}"></label>
                <button type="submit" class="btn btn-primary">Apply filters</button></form>
                <div style="overflow:auto;margin-top:20px"><table class="custom-table"><thead><tr>${['Follow-up / Customer','Customer phone','Employee','WhatsApp recipient','Follow-up time','Reminder time','Sent time','Status','Retries','Error','Action'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>
                ${data.rows.map(r=>`<tr><td>#${Number(r.lead_id)} · ${this.esc(r.customer_name)}</td><td>${this.esc(r.customer_phone)}</td><td>${this.esc(r.employee_name||'Administrator fallback')}</td><td>${this.esc(r.recipient_name)}<br>${this.esc(r.recipient_phone)}</td><td>${this.date(r.follow_up_at)}</td><td>${this.date(r.scheduled_at)}</td><td>${this.date(r.sent_at)}</td><td>${this.esc(r.status)}</td><td>${Number(r.retry_count)} / 3</td><td>${this.esc(r.api_error||'')}</td><td>${r.status==='Failed' && r.recipient_phone && !r.message_id && r.ambiguous==0 && Number(r.attempts)<4 && new Date(r.follow_up_at.replace(' ','T')+'Z')>new Date() ? `<button class="btn btn-outline" onclick="Reminders.retry(${Number(r.id)},this,${r.retryable==1?'false':'true'})">Queue retry</button>` : '—'}</td></tr>`).join('') || '<tr><td colspan="11">No reminders match these filters.</td></tr>'}
                </tbody></table></div><div class="crm-form-actions"><button class="btn btn-outline" ${data.page<=1?'disabled':''} onclick="Reminders.logs(${data.page-1})">Previous</button><span>Page ${data.page} · ${data.total} reminders</span><button class="btn btn-outline" ${data.page*25>=data.total?'disabled':''} onclick="Reminders.logs(${data.page+1})">Next</button></div></div>`;
        } catch(e) { el.innerHTML=`<p role="alert">${this.esc(e.message)}</p>`; }
    },
    async retry(id,button,corrected=false) { if (corrected && !window.confirm('This was a permanent failure. Confirm you have corrected the credentials, recipient or approved template before retrying.')) return; button.disabled=true;try {await this.api('retry',{id,corrected});App.showToast('Retry queued for next cron execution.');await this.logs();}catch(e){App.showToast(e.message,'error');button.disabled=false;} }
};
