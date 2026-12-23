'use strict';
const WorkoutDB=(()=>{
 const NAME='november-strength-v3', LEGACY_KEY='november-strength-2026-v1';
 const dataKey=(w,d)=>w+'-'+d, own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
 const count=(w,ex)=>w===3?2:ex[1];
 const fresh=()=>({version:3,week:0,day:0,records:{},migration:null});
 const blank=()=>({fields:{},submitted:false,autoEasy:{}});
 const copy=x=>JSON.parse(JSON.stringify(x));
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 function value(v,f){
  if(v==='')return '';
  if((typeof v!=='number'&&typeof v!=='string')||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0)return null;
  if(f==='reps'&&(!Number.isInteger(Number(v))||Number(v)>10000))return null;
  if(f==='kg'&&Number(v)>100000)return null;
  return String(Number(v));
 }
 function validField(k,w,d){
  const m=/^(\d+)-(\d+)-(kg|reps)$/.exec(k);
  if(!m)return false;
  const [e,s]=m.slice(1,3).map(Number);
  return String(e)===m[1]&&String(s)===m[2]&&e<program[d].ex.length&&s<count(w,program[d].ex[e]);
 }
 function complete(r,w,d){return program[d].ex.every((ex,e)=>Array.from({length:count(w,ex)},(_,s)=>['kg','reps'].every(f=>own(r.fields,e+'-'+s+'-'+f)&&Number(r.fields[e+'-'+s+'-'+f])>0)).every(Boolean));}
 function validate(s){
  if(!obj(s)||s.version!==3||!obj(s.records)||!Number.isInteger(s.week)||s.week<0||s.week>=12||!Number.isInteger(s.day)||s.day<0||s.day>=3)throw Error('Invalid Version 3 backup');
  const out=fresh();out.week=s.week;out.day=s.day;
  for(const [k,r] of Object.entries(s.records)){
   const m=/^(0|[1-9]|10|11)-([0-2])$/.exec(k);if(!m||!obj(r)||!obj(r.fields)||!obj(r.autoEasy)||typeof r.submitted!=='boolean')throw Error('Invalid workout');
   const w=Number(m[1]),d=Number(m[2]),n=blank();
   for(const [f,v] of Object.entries(r.fields)){if(!validField(f,w,d)||value(v,f.split('-')[2])===null)throw Error('Invalid set value');n.fields[f]=value(v,f.split('-')[2]);}
   for(const [f,v] of Object.entries(r.autoEasy)){if(v!==true||!validField(f,w,d)||!f.endsWith('-kg')||!own(n.fields,f))throw Error('Invalid auto-weight');n.autoEasy[f]=true;}
   n.submitted=r.submitted;if(n.submitted&&!complete(n,w,d))throw Error('Incomplete submitted workout');
   out.records[k]=n;
  }
  if(obj(s.migration)&&['v1','screenshot','backup'].includes(s.migration.source)){
    out.migration={source:s.migration.source,imported:Math.max(0,Math.min(36,Number(s.migration.imported)||0)),warnings:Math.max(0,Number(s.migration.warnings)||0)};
  }
  return out;
 }
 function fromV1(raw,source='v1'){
  if(!obj(raw)||!obj(raw.entries)||!obj(raw.submitted))throw Error('Invalid original backup');
  const out=fresh();out.week=Number.isInteger(raw.week)&&raw.week>=0&&raw.week<4?raw.week:0;out.day=Number.isInteger(raw.day)&&raw.day>=0&&raw.day<3?raw.day:0;
  let warnings=0;
  for(const [k,v] of Object.entries(raw.entries)){
   const m=/^([0-3])-([0-2])-(\d+-\d+-(?:kg|reps))$/.exec(k);
   if(!m||!validField(m[3],Number(m[1]),Number(m[2]))){warnings++;continue;}
   const vv=value(v,m[3].split('-')[2]);if(vv===null){warnings++;continue;}
   const key=m[1]+'-'+m[2],r=out.records[key]??=blank();r.fields[m[3]]=vv;
   if(obj(raw.autoEasy)&&raw.autoEasy[k]===true&&m[3].endsWith('-kg'))r.autoEasy[m[3]]=true;
  }
  for(const [k,v] of Object.entries(raw.submitted)){
   if(v!==true)continue;const m=/^([0-3])-([0-2])$/.exec(k);if(!m){warnings++;continue;}
   const w=Number(m[1]),d=Number(m[2]),r=out.records[k]??=blank();
   // Original V1 shows preset weights without necessarily storing them. Reconstruct only the app's exact original defaults on submitted days.
   if(w!==3)program[d].ex.forEach((ex,e)=>{for(let s=0;s<count(w,ex);s++){const f=e+'-'+s+'-kg';if(!own(r.fields,f)&&ex[3]!==null)r.fields[f]=String(ex[3]);}});
   r.submitted=complete(r,w,d);if(!r.submitted)warnings++;
  }
  out.migration={source,imported:Object.keys(out.records).length,warnings};return validate(out);
 }
 function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open(NAME,1);req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore('workouts',{keyPath:'key'});db.createObjectStore('meta',{keyPath:'key'});};req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Close other Version 3 tabs and reload'));req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db);};});}
 function read(db){return new Promise((resolve,reject)=>{
  const t=db.transaction(['meta','workouts'],'readonly'),m=t.objectStore('meta').get('app'),w=t.objectStore('workouts').getAll();
  t.oncomplete=()=>{try{if(!m.result){resolve({state:null,revision:0});return;}const meta=m.result,state={version:3,week:meta.week,day:meta.day,migration:meta.migration,records:{}};for(const row of w.result)state.records[row.key]=row.record;resolve({state:validate(state),revision:meta.revision});}catch(e){reject(e);}};
  t.onabort=t.onerror=()=>reject(t.error||Error('Cannot read database'));
 });}
 function write(db,s,expected,legacyRaw){
  const clean=validate(s);
  return new Promise((resolve,reject)=>{
   const t=db.transaction(['meta','workouts'],'readwrite'),meta=t.objectStore('meta'),days=t.objectStore('workouts');let reason;
   const g=meta.get('app');g.onsuccess=()=>{if((g.result?.revision??0)!==expected){reason=Error('Another tab changed the database. Reload before continuing.');t.abort();return;}
    days.clear();for(const [key,record] of Object.entries(clean.records))days.put({key,record});
    meta.put({key:'app',revision:expected+1,week:clean.week,day:clean.day,migration:clean.migration});
    if(typeof legacyRaw==='string')meta.put({key:'original-v1',raw:legacyRaw});
   };
   t.oncomplete=()=>resolve(expected+1);t.onabort=t.onerror=()=>reject(reason||t.error||Error('Could not commit database'));
  });
 }
 function merge(current,incoming){const next=copy(current);let added=0,skipped=0;for(const [k,r] of Object.entries(incoming.records)){if(own(next.records,k)){skipped++;continue;}next.records[k]=copy(r);added++;}if(added&&!next.migration)next.migration=incoming.migration??{source:'backup',imported:added,warnings:0};if(!Object.keys(current.records).length&&added){next.week=incoming.week;next.day=incoming.day;}return {state:validate(next),added,skipped};}
 return {NAME,LEGACY_KEY,dataKey,count,fresh,blank,copy,own,complete,validate,fromV1,open,read,write,merge};
})();
