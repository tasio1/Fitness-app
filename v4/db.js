'use strict';
const JanDB=(()=>{
 const NAME='january-strength-2027',CYCLE='2027-01-04',P=WorkoutDB;
 const fresh=()=>({version:4,cycleStart:CYCLE,week:0,day:0,records:{},baseline:{slots:{}}});
 const blank=()=>({...P.blank(),rir:{},recovery:'',notes:'',submittedAt:null});
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const own=P.own;
 const copy=P.copy;
 const positive=(v,f)=>v!==''&&v!==null&&['number','string'].includes(typeof v)&&Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=(f==='kg'?100000:10000)&&(f!=='reps'||Number.isInteger(Number(v)));
 function validate(s){
  if(!obj(s)||s.version!==4||s.cycleStart!==CYCLE||!obj(s.baseline)||!obj(s.baseline.slots)||!obj(s.records))throw Error('Invalid January backup');
  const base=P.validate({version:3,week:s.week,day:s.day,records:s.records,migration:null});
  const out=fresh();out.week=base.week;out.day=base.day;
  for(const [k,r] of Object.entries(base.records)){
   const raw=s.records[k],d=Number(k.split('-')[1]),rir={};
   if(!obj(raw.rir)||typeof raw.notes!=='string'||raw.notes.length>500||!['','1','2','3','4','5'].includes(raw.recovery))throw Error('Invalid training feedback');
   for(const [e,v] of Object.entries(raw.rir)){if(!/^[0-5]$/.test(e)||Number(e)>=program[d].ex.length||!Number.isInteger(v)||v<0||v>10)throw Error('Invalid reps in reserve');rir[e]=v;}
   if(raw.submittedAt!==null&&(typeof raw.submittedAt!=='string'||!Number.isFinite(Date.parse(raw.submittedAt))))throw Error('Invalid session date');
   if(r.submitted&&!raw.submittedAt)throw Error('Missing submission date');
   out.records[k]={...r,rir,recovery:raw.recovery,notes:raw.notes,submittedAt:raw.submittedAt};
  }
  for(const [k,v] of Object.entries(s.baseline.slots)){
   const m=/^([0-2])-([0-5])-([0-2])$/.exec(k);
   if(!m||Number(m[2])>=program[Number(m[1])].ex.length||Number(m[3])>=program[Number(m[1])].ex[Number(m[2])][1]||!obj(v)||!Number.isInteger(v.week)||v.week<0||v.week>3||typeof v.submitted!=='boolean'||!['v1','v3','backup','screenshot'].includes(v.source))throw Error('Invalid baseline slot');
   if((v.kg!==''&&!positive(v.kg,'kg'))||(v.reps!==''&&!positive(v.reps,'reps'))||(v.kg===''&&v.reps===''))throw Error('Invalid baseline value');
   out.baseline.slots[k]={kg:v.kg===''?'':String(Number(v.kg)),reps:v.reps===''?'':String(Number(v.reps)),week:v.week,submitted:v.submitted,source:v.source};
  }
  return out;
 }
 function baselineFrom(history,source){
  const slots={};
  // Only November weeks 1–4, as requested. Copy observed values, never a draft automatic deload estimate.
  for(let w=0;w<4;w++)for(let d=0;d<3;d++){
   const r=history.records[P.dataKey(w,d)];if(!r)continue;
   program[d].ex.forEach((ex,e)=>{for(let s=0;s<P.count(w,ex);s++){
    const f=e+'-'+s+'-',kg=r.fields[f+'kg'],reps=r.fields[f+'reps'];
    const k=positive(kg,'kg')&&(r.submitted||!r.autoEasy[f+'kg'])?String(Number(kg)):'';
    const rep=positive(reps,'reps')?String(Number(reps)):'';
    if(k!==''||rep!=='')slots[d+'-'+e+'-'+s]={kg:k,reps:rep,week:w,submitted:r.submitted,source};
   }});
  }return {slots};
 }
 function mergeBaseline(current,incoming){
  const slots=copy(current.slots),rank={screenshot:1,backup:2,v1:3,v3:4};let changed=0;
  for(const [k,v] of Object.entries(incoming.slots)){
   const old=slots[k];
   if(!old||v.week>old.week||(v.week===old.week&&((v.submitted&&!old.submitted)||(old.submitted===v.submitted&&rank[v.source]>=rank[old.source])))){
    if(JSON.stringify(old)!==JSON.stringify(v)){slots[k]=copy(v);changed++;}
   }
  }return {baseline:{slots},changed};
 }
 async function existingV3(){
  // Abort before creating a nonexistent legacy database; never write November.
  return new Promise((resolve,reject)=>{
   let absent=false;const req=indexedDB.open(P.NAME);
   req.onupgradeneeded=()=>{absent=true;req.transaction.abort();};
   req.onerror=()=>absent?resolve(null):reject(req.error);
   req.onblocked=()=>reject(Error('November database blocked'));
   req.onsuccess=async()=>{const db=req.result;try{if(!db.objectStoreNames.contains('workouts')){resolve(null);return;}resolve((await P.read(db)).state);}catch(e){reject(e);}finally{db.close();}};
  });
 }
 async function getNovember(){
  let baseline={slots:{}},warnings=[];
  try{const raw=localStorage.getItem(P.LEGACY_KEY);if(raw)baseline=baselineFrom(P.fromV1(JSON.parse(raw)),'v1');}catch(e){warnings.push('Original Chrome history could not be read.');}
  try{const history=await existingV3();if(history)baseline=mergeBaseline(baseline,baselineFrom(history,'v3')).baseline;}catch(e){warnings.push('November V3 history could not be read.');}
  return {baseline,warnings};
 }
 function novemberFile(raw){
  if(raw?.version===3)return baselineFrom(P.validate(raw),'backup');
  if(raw?.version===4)throw Error('This is a January backup; use Import January backup');
  return baselineFrom(P.fromV1(raw),raw?.format==='v1-screenshot'?'screenshot':'backup');
 }
 function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open(NAME,1);req.onupgradeneeded=()=>{req.result.createObjectStore('workouts',{keyPath:'key'});req.result.createObjectStore('meta',{keyPath:'key'});};req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Close other January tabs and reload'));req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db);};});}
 function read(db){return new Promise((resolve,reject)=>{
  const t=db.transaction(['meta','workouts'],'readonly'),m=t.objectStore('meta').get('app'),w=t.objectStore('workouts').getAll();
  t.oncomplete=()=>{try{if(!m.result){resolve({state:null,revision:0});return;}const meta=m.result,state={version:4,cycleStart:CYCLE,week:meta.week,day:meta.day,baseline:meta.baseline,records:{}};for(const row of w.result)state.records[row.key]=row.record;resolve({state:validate(state),revision:meta.revision});}catch(e){reject(e);}};
  t.onabort=t.onerror=()=>reject(t.error||Error('Cannot read January database'));
 });}
 function write(db,s,expected){
  const clean=validate(s);
  return new Promise((resolve,reject)=>{
   const t=db.transaction(['meta','workouts'],'readwrite'),meta=t.objectStore('meta'),days=t.objectStore('workouts');let reason;
   const g=meta.get('app');g.onsuccess=()=>{if((g.result?.revision??0)!==expected){reason=Error('Another tab changed the database. Reload before continuing.');t.abort();return;}
    days.clear();for(const [key,record] of Object.entries(clean.records))days.put({key,record});
    meta.put({key:'app',revision:expected+1,week:clean.week,day:clean.day,baseline:clean.baseline});
   };
   t.oncomplete=()=>resolve(expected+1);t.onabort=t.onerror=()=>reject(reason||t.error||Error('Could not commit January database'));
  });
 }
 function merge(current,incoming){const next=copy(current);let added=0,skipped=0;for(const [k,r] of Object.entries(incoming.records)){if(own(next.records,k)){skipped++;continue;}next.records[k]=copy(r);added++;}const b=mergeBaseline(next.baseline,incoming.baseline);next.baseline=b.baseline;if(!Object.keys(current.records).length&&added){next.week=incoming.week;next.day=incoming.day;}return {state:validate(next),added,skipped,baselineChanged:b.changed};}
 function reviewExport(s,full=false){
  const out=validate(s),through=full?12:out.week+1;
  if(!full)out.records=Object.fromEntries(Object.entries(out.records).filter(([k])=>Number(k.split('-')[0])<through));
  return {...out,exportedAt:new Date().toISOString(),exportedThroughWeek:through,exportScope:full?'full-backup':'through-selected-week',units:'kg',programme:program.map((d,i)=>({day:i+1,name:d.name,exercises:d.ex.map((x,e)=>({exercise:e,name:x[0],normalSets:x[1],targetReps:x[2]}))})),context:'Records have actual submission flags; baseline slots are November starting suggestions only; incomplete drafts are not completed workouts. A trainer export includes only records through the selected week; later database records are intentionally excluded.'};
 }
 return {NAME,CYCLE,dataKey:P.dataKey,count:P.count,own,copy,complete:P.complete,fresh,blank,validate,open,read,write,getNovember,novemberFile,mergeBaseline,merge,reviewExport};
})();
