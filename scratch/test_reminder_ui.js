// Render/format/role smoke checks without a browser or network requests.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const content={innerHTML:''};
const context=vm.createContext({console,URLSearchParams,FormData,setTimeout,clearTimeout,
    document:{addEventListener(){},getElementById(){return content;}},
    window:{location:{hash:''}},sessionStorage:{getItem(){return null;}}});
for(const file of ['assets/js/app.js','assets/js/pipeline.js','assets/js/reminders.js']) vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
async function run(){
    assert.equal(vm.runInContext("Reminders.time('2026-12-10 09:30:00')",context),'15:00');
    assert.match(vm.runInContext("Reminders.followupFields({follow_up_at:'2026-12-10 09:30:00',follow_up_remarks:'<script>bad</script>'})",context),/&lt;script&gt;/);
    assert.match(vm.runInContext("Reminders.followupFields({})",context),/name="reminder_toggle" checked/);
    vm.runInContext("App.pipelineOnly=true",context);
    assert.equal(vm.runInContext("App.isValidView('reminder_settings')",context),false);
    assert.equal(vm.runInContext("App.isValidView('reminder_logs')",context),false);
    assert.equal(vm.runInContext("App.isValidView('pipeline')",context),true);
    vm.runInContext("App.pipelineOnly=false;App.currentView='reminder_settings';Reminders.api=async()=>({settings:{enabled:0,minutes_before:60,admin_name:'Admin',admin_phone:'',send_to_employee:1,admin_fallback:1,retries_enabled:1,hour_template:'customer_followup_reminder',generic_template:'',language_code:'en',batch_size:50},staff:[{id:2,name:'Employee',whatsapp_number:''}]})",context);
    await vm.runInContext('Reminders.settings()',context);
    assert.match(content.innerHTML,/Follow-up Reminder Settings/);
    assert.match(content.innerHTML,/Employee WhatsApp numbers/);
    assert.doesNotMatch(content.innerHTML,/name="enabled" checked/);
    assert.doesNotMatch(content.innerHTML,/kkwaba_live_|Bearer /);
    vm.runInContext("App.currentView='reminder_logs';Reminders.api=async(action)=>action==='logs'?{rows:[],total:0,page:1}:{staff:[]}",context);
    await vm.runInContext('Reminders.logs()',context);
    assert.match(content.innerHTML,/No reminders match/);
    assert.match(content.innerHTML,/name="employee"/);
    assert.match(content.innerHTML,/name="from"/);
    vm.runInContext(`
        performance={now:()=>0}; Reminders.syncClock('2026-12-06 18:09:00');
        CRM.data={reminder_settings:{enabled:1,minutes_before:60,send_to_employee:1,admin_fallback:1,generic_available:false},staff:[]};
        testOutput={textContent:''};
        testForm={querySelector:()=>testOutput,elements:{follow_up:{value:'2026-12-06'},follow_up_time:{value:'00:09'},follow_up_status:{value:'Cancelled'},reminder_toggle:{checked:false},reminder_minutes:{value:''},assigned_to:{value:''}}};
        Reminders.scheduleTest(testForm);
    `,context);
    assert.equal(vm.runInContext('testForm.elements.follow_up.value',context),'2026-12-07');
    assert.equal(vm.runInContext('testForm.elements.follow_up_time.value',context),'00:49');
    assert.equal(vm.runInContext('testForm.elements.follow_up_status.value',context),'Scheduled');
    assert.equal(vm.runInContext('testForm.elements.reminder_toggle.checked',context),true);
    assert.equal(vm.runInContext('testForm.elements.reminder_minutes.value',context),'60');
    assert.match(vm.runInContext('testOutput.textContent',context),/Current time:.*Follow-up:.*Reminder:/);
    assert.doesNotMatch(vm.runInContext('testOutput.textContent',context),/in the past/);
    vm.runInContext("testForm.elements.follow_up.value='2026-12-06';Reminders.preview(testForm)",context);
    assert.match(vm.runInContext('testOutput.textContent',context),/Selected follow-up is in the past/);
    console.log('PASS: 21 reminder UI render, timezone and role checks; no network requests.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
