'use strict';
const $=id=>document.getElementById(id), D=JanDB;
const recoveryMode=new URLSearchParams(location.search).get('recovery')==='1';
if(recoveryMode){document.body.classList.add('recovery-mode');$('recoveryTools').hidden=false;}
let state=D.fresh(),db,revision=0,edit=false,blocked=false,queue=Promise.resolve(),sequence=0,submitting=false;
const key=(w=state.week,d=state.day)=>D.dataKey(w,d);
const day=()=>state.records[key()];
const submittedTotal=()=>Object.values(state.records).filter(r=>r.submitted).length;
function banner(t,warn=false){$('dbBanner').textContent=t;$('dbBanner').classList.toggle('warn',warn);}
function status(t){$('status').textContent=t;$('status').classList.toggle('visible-status',!['Saved to database','Saving…'].includes(t));}
function setBlocked(t){blocked=true;status('Not saved');banner(t+' Your November history is unchanged. Export the current backup before refreshing.',true);$('app').querySelectorAll('input,button,select,textarea').forEach(x=>x.disabled=true);$('importFile').disabled=$('baselineFile').disabled=$('refreshBaseline').disabled=true;}
function save(){
 if(blocked)return Promise.resolve(false);
 const snap=D.copy(state),id=++sequence;status('Saving…');
 queue=queue.then(async()=>{if(blocked)return false;try{revision=await D.write(db,snap,revision);if(id===sequence)status('Saved to database');return true;}catch(e){setBlocked(e.message||'Database write failed');return false;}});
 return queue;
}
function originalBanner(){
 const slots=Object.values(state.baseline.slots),draft=slots.filter(x=>!x.submitted).length;
 if(slots.length)banner('November starting values loaded: '+slots.length+' set slots'+(draft?' ('+draft+' from unsubmitted drafts)':'')+'. They are suggestions only; January starts with '+submittedTotal()+' submitted workouts.');
 else banner('No November records found in this browser. Import the private November backup to prefill January starting values.');
}
function defaultValue(w,d,e,s,f){
 const ex=program[d].ex[e],field=e+'-'+s+'-'+f;
 // Preserve explicit prior January actuals before considering November starting suggestions.
 for(let i=w-1;i>=0;i--){if(i===3)continue;const r=state.records[key(i,d)];if(r?.submitted&&D.own(r.fields,field)){const v=r.fields[field];return w===3?(f==='kg'?String(Math.round(Number(v)*.85*2)/2):''):v;}}
 const slot=state.baseline.slots[d+'-'+e+'-'+s];
 if(slot)return w===3?(f==='kg'&&slot[f]!==''?String(Math.round(Number(slot[f])*.85*2)/2):''):slot[f];
 return f==='kg'?(ex[3]??''):'';
}
function effortText(w,rir){
 const low=w===3?3:2,high=w===3?4:3;
 const target='Target RPE '+(10-high)+'–'+(10-low)+' (about '+low+'–'+high+' reps in reserve).';
 if(rir===undefined)return target+' Record your last set effort if possible.';
 const actual=' Last set: about RPE '+(10-rir)+' ('+rir+' RIR).';
 if(rir<low)return target+actual+' Your last set was harder than target. Hold or consider a small reduction; stop if technique or comfort worsens.';
 if(rir>high)return target+actual+' More reserve than planned. Aim for controlled reps within the target first; only increase loads after repeat success and good recovery.';
 return target+actual+' Last set effort was in range. Keep technique and recovery consistent.';
}
function updateFeedback(w,d,change){
 if(blocked||submitting)return;
 const r=makeRecord(w,d);change(r);if(r.submitted){r.submitted=false;edit=true;}
 state.records[key(w,d)]=r;save();progress();renderSubmit();
}
function displayValue(w,d,e,s,f){const r=state.records[key(w,d)],field=e+'-'+s+'-'+f;return r&&D.own(r.fields,field)?r.fields[field]:defaultValue(w,d,e,s,f);}
function makeRecord(w,d){const old=state.records[key(w,d)];const r=old?D.copy(old):D.blank();program[d].ex.forEach((ex,e)=>{for(let s=0;s<D.count(w,ex);s++)for(const f of ['kg','reps']){const k=e+'-'+s+'-'+f;if(!D.own(r.fields,k))r.fields[k]=String(displayValue(w,d,e,s,f));}});return r;}
function tabs(id,items,selected,change){
 const list=$(id);list.replaceChildren();items.forEach((label,i)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('role','tab');b.setAttribute('aria-selected',i===selected);b.disabled=blocked||submitting;
  const choose=j=>{if(blocked||submitting)return;edit=false;change(j);save();render();};
  b.onclick=()=>choose(i);b.onkeydown=ev=>{if(['ArrowLeft','ArrowRight'].includes(ev.key)){ev.preventDefault();const n=(i+(ev.key==='ArrowRight'?1:-1)+items.length)%items.length;choose(n);$(id).children[n]?.focus();}};list.append(b);
 });
}
function renderWeeks(){
 const w=state.week,select=$('weekSelect');select.replaceChildren();
 for(let i=0;i<12;i++){
  const o=document.createElement('option'),completed=program.filter((_,d)=>state.records[key(i,d)]?.submitted).length;
  o.value=String(i);o.textContent='Week '+(i+1)+' / 12'+(i===3?' · Easy':'')+(completed===3?' ✓':completed>0?' · '+completed+'/3':'');select.append(o);
 }
 select.value=String(w);select.disabled=blocked||submitting;$('prevWeek').disabled=blocked||submitting||w===0;$('nextWeek').disabled=blocked||submitting||w===11;
 $('export').setAttribute('aria-label','Export for trainer, weeks 1 through '+(w+1));
}
function chooseWeek(i){if(blocked||submitting||!Number.isInteger(i)||i<0||i>11||i===state.week)return;edit=false;state.week=i;save();render();}
$('prevWeek').onclick=()=>chooseWeek(state.week-1);
$('nextWeek').onclick=()=>chooseWeek(state.week+1);
$('weekSelect').onchange=e=>chooseWeek(Number(e.target.value));
let celebrationTimer;
function celebrate(){const layer=$('celebration');layer.hidden=false;clearTimeout(celebrationTimer);layer.querySelectorAll('.confetti').forEach(x=>x.remove());for(let i=0;i<36;i++){const p=document.createElement('span');p.className='confetti';p.setAttribute('aria-hidden','true');p.style.left=Math.random()*100+'%';p.style.background=['#ffda44','#0799ff','#fff'][i%3];p.style.animationDelay=Math.random()*.45+'s';layer.append(p);}celebrationTimer=setTimeout(()=>{layer.hidden=true;layer.querySelectorAll('.confetti').forEach(x=>x.remove());},3300);}
function progress(){$('progress').textContent=submittedTotal()+' / 36 workouts submitted';}
function renderSubmit(){
 const done=!!day()?.submitted,b=$('submitDay');
 b.textContent=done&&!edit?'✎  Edit day':edit?'✓  Save corrections':'✓  Submit day';b.classList.toggle('edit',done&&!edit);b.disabled=blocked||submitting;
 $('dayStatus').textContent=done&&!edit?'✓ Day submitted':edit?'Editing workout — submit to lock it again':'';
 $('dayHint').textContent='';
}
async function submit(){
 if(blocked||submitting)return;
 if(day()?.submitted&&!edit){edit=true;render();return;}
 const optionalInvalid=Array.from($('exercises').querySelectorAll('.rir input')).find(i=>!i.validity.valid);if(optionalInvalid){$('dayStatus').textContent='Enter RIR from 0 to 10 or leave it blank.';optionalInvalid.focus();return;}
 const inputs=Array.from($('exercises').querySelectorAll('input[data-field]')),bad=inputs.filter(i=>i.value===''||!i.validity.valid||Number(i.value)<=0);
 inputs.forEach(i=>i.removeAttribute('aria-invalid'));
 if(bad.length){bad.forEach(i=>i.setAttribute('aria-invalid','true'));$('dayStatus').textContent='Complete every set: '+bad.length+' missing or invalid fields.';bad[0].focus();return;}
 const w=state.week,d=state.day,old=!!day()?.submitted,r=makeRecord(w,d);
 for(const i of inputs)r.fields[i.dataset.field]=String(Number(i.value));
 r.submitted=true;r.submittedAt=r.submittedAt||new Date().toISOString();state.records[key(w,d)]=r;
 if(w===2&&!state.records[key(3,d)]?.submitted){
  const easy=state.records[key(3,d)]??D.blank();
  program[d].ex.forEach((ex,e)=>{for(let s=0;s<2;s++){const f=e+'-'+s+'-kg';if(!D.own(easy.fields,f)||easy.autoEasy[f]){easy.fields[f]=String(Math.round(Number(r.fields[f])*.85*2)/2);easy.autoEasy[f]=true;}}});
  state.records[key(3,d)]=easy;
 }
 submitting=true;renderSubmit();$('weeks').querySelectorAll('button,select').forEach(x=>x.disabled=true);$('days').querySelectorAll('button').forEach(x=>x.disabled=true);$('app').querySelectorAll('input,select,textarea').forEach(x=>x.disabled=true);
 const ok=await save();submitting=false;
 if(ok){edit=false;render();if(!old)celebrate();}else{$('dayStatus').textContent='Could not submit to database.';}
}
function render(){
 progress();const {week:w,day:d}=state;
 renderWeeks();
 tabs('days',program.map((p,i)=>p.short+(state.records[key(w,i)]?.submitted?' ✓':'')),d,i=>state.day=i);
 $('weekNote').textContent=w===3?'Easy week · 2 sets · −15% weight':'';
 $('heading').textContent=program[d].name;
 const list=$('exercises');list.replaceChildren();
 program[d].ex.forEach((ex,e)=>{
  const card=document.createElement('article');card.className='exercise';
  card.innerHTML='<div class="title"><span class="num"></span><h3></h3></div><p class="target"></p><div class="grid"><span></span><span class="label">Weight · kg</span><span class="label">Reps</span><span class="label rpe-label" title="Suggested RPE">RPE</span></div>';
  card.querySelector('.num').textContent=String(e+1).padStart(2,'0');card.querySelector('h3').textContent=ex[0];card.querySelector('.target').textContent=D.count(w,ex)+' sets × '+ex[2]+' reps'+(ex[0]==='Lat pulldown'?' · Your usual machine':'');
  const grid=card.querySelector('.grid');
  for(let s=0;s<D.count(w,ex);s++){
   const label=document.createElement('span');label.className='set';label.textContent='Set '+(s+1);grid.append(label);
   for(const f of ['kg','reps']){
    const i=document.createElement('input'),field=e+'-'+s+'-'+f;
    i.type='number';i.min=f==='kg'?'0':'1';i.step=f==='kg'?'any':'1';i.max=f==='kg'?'100000':'10000';i.inputMode=f==='kg'?'decimal':'numeric';i.value=displayValue(w,d,e,s,f);i.placeholder=f==='kg'?'kg':'reps';i.disabled=blocked||submitting||!!day()?.submitted&&!edit;i.dataset.field=field;i.setAttribute('aria-label',ex[0]+', set '+(s+1)+', '+(f==='kg'?'weight in kilograms':'reps done'));
    i.oninput=()=>{
     if(blocked||submitting)return;
     if(!i.validity.valid){i.setAttribute('aria-invalid','true');status('Enter a valid number');return;}
     i.removeAttribute('aria-invalid');
     const r=makeRecord(w,d);r.fields[field]=i.value===''?'':String(Number(i.value));delete r.autoEasy[field];
     if(r.submitted){r.submitted=false;edit=true;}
     state.records[key(w,d)]=r;save();progress();renderSubmit();
    };grid.append(i);
   }
   const suggested=document.createElement('span');suggested.className='set-rpe';suggested.textContent=w===3?'6–7':'7–8';suggested.setAttribute('aria-label',ex[0]+', set '+(s+1)+', suggested RPE '+suggested.textContent);grid.append(suggested);
  }
  // Existing feedback and historical provenance remain accessible only in recovery mode.
  if(recoveryMode){
  const sources=document.createElement('p');sources.className='origin';
  if(w===0&&!day()?.submitted){const origins=Array.from({length:D.count(w,ex)},(_,j)=>state.baseline.slots[d+'-'+e+'-'+j]).filter(Boolean);if(origins.length)sources.textContent='November starting values: '+[...new Set(origins.map(x=>'W'+(x.week+1)+(x.submitted?' submitted':' draft')))].join(', ')+'. Confirm before training.';}
  if(sources.textContent)card.append(sources);
  const effort=document.createElement('p');effort.className='starting';effort.id='effort-'+e;effort.textContent=effortText(w,day()?.rir?.[e]);card.append(effort);
  const l=document.createElement('label');l.className='rir';l.textContent='Last-set RIR (optional)';
  const rinput=document.createElement('input');rinput.type='number';rinput.min='0';rinput.max='10';rinput.step='1';rinput.inputMode='numeric';rinput.value=day()?.rir?.[e]??'';rinput.placeholder='0–10';rinput.setAttribute('aria-label',ex[0]+' last-set reps in reserve');rinput.disabled=blocked||submitting||!!day()?.submitted&&!edit;
  rinput.oninput=()=>{if(!rinput.validity.valid){rinput.setAttribute('aria-invalid','true');status('Enter RIR from 0 to 10 or leave it blank');return;}rinput.removeAttribute('aria-invalid');const value=rinput.value===''?undefined:Number(rinput.value);updateFeedback(w,d,r=>{if(value===undefined)delete r.rir[e];else r.rir[e]=value;});effort.textContent=effortText(w,value);};
  l.append(rinput);card.append(l);
  }
  list.append(card);
 });
 const locked=blocked||submitting||!!day()?.submitted&&!edit;
 $('recovery').value=day()?.recovery??'';$('sessionNotes').value=day()?.notes??'';
 $('recovery').disabled=$('sessionNotes').disabled=locked;
 $('recovery').onchange=()=>updateFeedback(w,d,r=>r.recovery=$('recovery').value);
 $('sessionNotes').oninput=()=>updateFeedback(w,d,r=>r.notes=$('sessionNotes').value.slice(0,500));
 renderSubmit();
}
$('submitDay').onclick=submit;
function download(file,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
$('export').onclick=()=>download('January-Strength-2027-trainer.json',D.reviewExport(state));
$('exportFull').onclick=()=>download('January-Strength-2027-full-backup.json',D.reviewExport(state,true));
$('importFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||blocked)return;
 try{
  if(file.size>2e6)throw Error('Backup too large');
  const incoming=D.validate(JSON.parse(await file.text()));
  const m=D.merge(state,incoming);
  if(!m.added&&!m.baselineChanged){banner('No new workouts in this file. '+m.skipped+' existing records were preserved.');return;}
  if(!confirm('Import '+m.added+' missing January workouts and '+m.baselineChanged+' starting set values? '+m.skipped+' existing workouts will be preserved.'))return;
  state=m.state;edit=false;if(await save()){render();originalBanner();}
 }catch(err){banner('Import rejected: '+err.message+'. Existing records were not changed.',true);}
};
async function applyBaseline(incoming,confirmFirst){
 const m=D.mergeBaseline(state.baseline,incoming);
 if(!m.changed){banner('No newer November starting values found. Your current January records were not changed.');return;}
 if(confirmFirst&&!confirm('Update '+m.changed+' November starting set slots? Existing January workouts stay unchanged.'))return;
 state.baseline=m.baseline;if(await save()){originalBanner();render();}
}
$('refreshBaseline').onclick=async()=>{if(blocked)return;try{const r=await D.getNovember();await applyBaseline(r.baseline,true);if(r.warnings.length)banner($('dbBanner').textContent+' '+r.warnings.join(' '),true);}catch(e){banner(e.message,true);}};
$('baselineFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file||blocked)return;try{if(file.size>2e6)throw Error('Backup too large');await applyBaseline(D.novemberFile(JSON.parse(await file.text())),true);}catch(e){banner('November import rejected: '+e.message,true);}};
async function init(){
 try{
  db=await D.open();const stored=await D.read(db);revision=stored.revision;
  let warnings=[];
  if(stored.state)state=stored.state;
  else{const r=await D.getNovember();state.baseline=r.baseline;warnings=r.warnings;revision=await D.write(db,state,revision);}
  $('app').hidden=false;$('trainerExport').hidden=false;$('export').disabled=false;$('exportFull').disabled=false;$('importFile').disabled=false;$('refreshBaseline').disabled=false;$('baselineFile').disabled=false;render();status('Saved to database');originalBanner();if(warnings.length)banner($('dbBanner').textContent+' '+warnings.join(' '),true);
 }catch(e){status('Database unavailable');banner('Cannot open January: '+e.message+'. November history remains unchanged.',true);}
}
init();
