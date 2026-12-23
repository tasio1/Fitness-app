'use strict';
const $=id=>document.getElementById(id), D=WorkoutDB;
let state=D.fresh(),db,revision=0,edit=false,blocked=false,queue=Promise.resolve(),sequence=0,submitting=false;
const key=(w=state.week,d=state.day)=>D.dataKey(w,d);
const day=()=>state.records[key()];
const submittedTotal=()=>Object.values(state.records).filter(r=>r.submitted).length;
function banner(t,warn=false){$('dbBanner').textContent=t;$('dbBanner').classList.toggle('warn',warn);}
function status(t){$('status').textContent=t;}
function setBlocked(t){blocked=true;status('Not saved');banner(t+' Your original app is unchanged. Export the current backup before refreshing.',true);$('app').querySelectorAll('input,button').forEach(x=>x.disabled=true);$('importFile').disabled=true;}
function save(){
 if(blocked)return Promise.resolve(false);
 const snap=D.copy(state),id=++sequence;status('Saving…');
 queue=queue.then(async()=>{if(blocked)return false;try{revision=await D.write(db,snap,revision);if(id===sequence)status('Saved to database');return true;}catch(e){setBlocked(e.message||'Database write failed');return false;}});
 return queue;
}
function originalBanner(){
 const m=state.migration;
 if(m?.source==='v1')banner('Original Chrome history imported. '+submittedTotal()+' workouts submitted; '+m.imported+' workout records copied. Original app unchanged.'+(m.warnings?' '+m.warnings+' legacy fields or incomplete submissions need review.':''));
 else if(m?.source==='screenshot')banner('Screenshot recovery imported. Earlier weeks not visible in the screenshots are not included.');
 else if(m?.source==='backup')banner('Private backup restored. Original app unchanged.');
 else banner('No original Chrome data found on this browser. You can train now or import a backup.');
}
function dateRange(w){const start=new Date(Date.UTC(2026,10,2+7*w));const end=new Date(Date.UTC(2026,10,8+7*w));const fmt=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});return fmt.format(start)+' – '+fmt.format(end)+' '+end.getUTCFullYear();}
function defaultValue(w,d,e,s,f){
 const ex=program[d].ex[e],field=e+'-'+s+'-'+f;
 if(w<3)return f==='kg'?(ex[3]??''):'';
 if(w===3){if(f==='reps')return '';const prev=state.records[key(2,d)];return prev?.submitted&&Number(prev.fields[field])>0?String(Math.round(Number(prev.fields[field])*.85*2)/2):'';}
 for(let i=w-1;i>=0;i--){if(i===3)continue;const r=state.records[key(i,d)];if(r?.submitted&&D.own(r.fields,field))return r.fields[field];}
 return f==='kg'?(ex[3]??''):'';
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
 const inputs=Array.from($('exercises').querySelectorAll('input')),bad=inputs.filter(i=>i.value===''||!i.validity.valid||Number(i.value)<=0);
 inputs.forEach(i=>i.removeAttribute('aria-invalid'));
 if(bad.length){bad.forEach(i=>i.setAttribute('aria-invalid','true'));$('dayStatus').textContent='Complete every set: '+bad.length+' missing or invalid fields.';bad[0].focus();return;}
 const w=state.week,d=state.day,old=!!day()?.submitted,r=makeRecord(w,d);
 for(const i of inputs)r.fields[i.dataset.field]=String(Number(i.value));
 r.submitted=true;state.records[key(w,d)]=r;
 if(w===2&&!state.records[key(3,d)]?.submitted){
  const easy=state.records[key(3,d)]??D.blank();
  program[d].ex.forEach((ex,e)=>{for(let s=0;s<2;s++){const f=e+'-'+s+'-kg';if(!D.own(easy.fields,f)||easy.autoEasy[f]){easy.fields[f]=String(Math.round(Number(r.fields[f])*.85*2)/2);easy.autoEasy[f]=true;}}});
  state.records[key(3,d)]=easy;
 }
 submitting=true;renderSubmit();$('weeks').querySelectorAll('button').forEach(x=>x.disabled=true);$('days').querySelectorAll('button').forEach(x=>x.disabled=true);inputs.forEach(x=>x.disabled=true);
 const ok=await save();submitting=false;
 if(ok){edit=false;render();if(!old)celebrate();}else{$('dayStatus').textContent='Could not submit to database.';}
}
function render(){
 progress();const {week:w,day:d}=state;
 tabs('weeks',Array.from({length:12},(_,i)=>'Week '+(i+1)+(i===3?' · Easy':'')+(program.every((_,j)=>state.records[key(i,j)]?.submitted)?' ✓':'')),w,i=>state.week=i);
 tabs('days',program.map((p,i)=>p.short+(state.records[key(w,i)]?.submitted?' ✓':'')),d,i=>state.day=i);
 $('dates').textContent=dateRange(w);$('weekNote').textContent=w===3?'Easy week · 2 sets · −15% weight':w>=4?'Starting values inherit your latest submitted normal workout. Adjust before submitting.':'';
 $('heading').textContent=program[d].name;
 const list=$('exercises');list.replaceChildren();
 program[d].ex.forEach((ex,e)=>{
  const card=document.createElement('article');card.className='exercise';
  card.innerHTML='<div class="title"><span class="num"></span><h3></h3></div><p class="target"></p><div class="grid"><span></span><span class="label">Weight · kg</span><span class="label">Reps done</span></div>';
  card.querySelector('.num').textContent=String(e+1).padStart(2,'0');card.querySelector('h3').textContent=ex[0];card.querySelector('.target').textContent=D.count(w,ex)+' sets × '+ex[2]+' reps'+(ex[0]==='Lat pulldown'?' · Your usual machine':'');
  const grid=card.querySelector('.grid');
  for(let s=0;s<D.count(w,ex);s++){
   const label=document.createElement('span');label.className='set';label.textContent='Set '+(s+1);grid.append(label);
   for(const f of ['kg','reps']){
    const i=document.createElement('input'),field=e+'-'+s+'-'+f;
    i.type='number';i.min=f==='kg'?'0':'1';i.step=f==='kg'?'any':'1';i.max=f==='kg'?'100000':'10000';i.inputMode=f==='kg'?'decimal':'numeric';i.value=displayValue(w,d,e,s,f);i.placeholder=f==='kg'?'Enter kg':'Enter reps';i.disabled=blocked||submitting||!!day()?.submitted&&!edit;i.dataset.field=field;i.setAttribute('aria-label',ex[0]+', set '+(s+1)+', '+(f==='kg'?'weight in kilograms':'reps done'));
    i.oninput=()=>{
     if(blocked||submitting)return;
     if(!i.validity.valid){i.setAttribute('aria-invalid','true');status('Enter a valid number');return;}
     i.removeAttribute('aria-invalid');
     const r=makeRecord(w,d);r.fields[field]=i.value===''?'':String(Number(i.value));delete r.autoEasy[field];
     if(r.submitted){r.submitted=false;edit=true;}
     state.records[key(w,d)]=r;save();progress();renderSubmit();
    };grid.append(i);
   }
  }list.append(card);
 });
 renderSubmit();
}
$('submitDay').onclick=submit;
function download(file,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
$('export').onclick=()=>download('November-Strength-v3-backup.json',state);
$('importFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||blocked)return;
 try{
  if(file.size>2e6)throw Error('Backup too large');
  const raw=JSON.parse(await file.text());
  const incoming=raw.version===3?D.validate(raw):D.fromV1(raw,raw.format==='v1-screenshot'?'screenshot':'v1');
  const {state:merged,added,skipped}=D.merge(state,incoming);
  if(!added){banner('No new workouts in this file. '+skipped+' existing workout records were preserved.');return;}
  if(!confirm('Import '+added+' missing workout records? '+skipped+' existing records will be preserved.'))return;
  state=merged;edit=false;if(await save()){render();originalBanner();banner($('dbBanner').textContent+' Added '+added+' records; kept '+skipped+' existing records.');}
 }catch(err){banner('Import rejected: '+err.message+'. Existing records were not changed.',true);}
};
async function init(){
 try{
  db=await D.open();const stored=await D.read(db);revision=stored.revision;
  if(stored.state)state=stored.state;
  else{
   let raw=null;try{raw=localStorage.getItem(D.LEGACY_KEY);}catch(e){banner('Original Chrome storage is unavailable. Use a private backup if you have one.',true);}
   if(raw){try{state=D.fromV1(JSON.parse(raw));}catch(e){banner('Original history could not be decoded. It is unchanged in the old app; import a valid backup.',true);}}
   revision=await D.write(db,state,revision,raw??undefined);
  }
  $('app').hidden=false;$('export').disabled=false;$('importFile').disabled=false;render();status('Saved to database');
  if(!$('dbBanner').classList.contains('warn'))originalBanner();
 }catch(e){status('Database unavailable');banner('Cannot open Version 3: '+e.message+'. Your earlier versions have not been changed.',true);}
}
init();
