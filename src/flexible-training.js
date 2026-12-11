/* Athlete-chosen changes affect actual records, never frozen programme prescriptions. */
(function(root){'use strict';
const clone=x=>JSON.parse(JSON.stringify(x)),DRAFT='lhrf_unplanned_draft_v1';
function date(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||'')||!Number.isFinite(Date.parse(value+'T12:00:00Z'))||new Date(value+'T12:00:00Z').toISOString().slice(0,10)!==value)throw Error('Choose a valid workout date.');return value}
function today(now=new Date()){return new Date(now).toLocaleDateString('en-CA',{timeZone:'Europe/London'})}
function duration(value){const parts=String(value??'').trim().split(':');if(!parts.length||parts.length>3||parts.some((p,i)=>!/^\d+(?:\.\d+)?$/.test(p)||i>0&&Number(p)>=60))throw Error('Enter the actual time in minutes or mm:ss.');const min=parts.reduce((n,p)=>n*60+Number(p),0)/(parts.length===1?1:60);if(!(min>0))throw Error('Enter the actual time.');return min}
function idOf(ex,registry){return ex[5]?.exerciseId||registry.resolve(ex[0])?.id||ex[0]}
function swap(live,index,replacementId,{registry,inventory,now=new Date().toISOString(),reason=''}={}){
 if(!live?.ex?.[index])throw Error('This workout is no longer open.');
 const exercise=registry.resolve(replacementId),source=live.ex[index];if(!exercise)throw Error('Choose an exercise from the list.');
 if(idOf(source,registry)===exercise.id)throw Error('Choose a different exercise.');
 registry.assertStart({ex:[[exercise.label,1,1,0,7]]},inventory);
 const next=clone(live);next.entries=next.entries||{};const matches=live.ex.map((e,i)=>idOf(e,registry)===idOf(source,registry)?i:-1).filter(i=>i>=0),changes=[];let selected=null;
 if(!next.originalPrescription)next.originalPrescription=clone({ex:live.ex,runs:live.runs||[]});
 for(const i of matches){
  const original=live.ex[i],entries=Object.fromEntries(Object.entries(live.entries||{}).filter(([k])=>Number(k.split('_')[0])===i)),done=Object.entries(entries).filter(([,e])=>e.done).sort((a,b)=>Number(a[0].split('_')[1])-Number(b[0].split('_')[1]));
  const remaining=original[1]-done.length;if(!remaining)continue;
  const substitution={at:now,from:original[0],fromExerciseId:idOf(original,registry),to:exercise.label,toExerciseId:exercise.id,reason:String(reason).trim().slice(0,500)};
  const meta={...registry.identity(exercise.id,inventory),role:original[5]?.optional?'optional':'straight',category:original[5]?.optional?'optional':'primary',optional:!!original[5]?.optional,priority:original[5]?.optional?'optional':'essential',effortGovernsLoad:true,...(original[5]?.extraFor!=null?{extraFor:original[5].extraFor}:{}),substitution};
  const replacement=[exercise.label,remaining,exercise.doseUnit===original[5]?.doseUnit||exercise.doseUnit==='reps'&&(!original[5]?.doseUnit||original[5].doseUnit==='reps')?original[2]:exercise.doseUnit==='seconds'?30:8,0,original[4],meta];
  for(const k of Object.keys(entries))delete next.entries[k];
  let target=i;
  if(done.length){next.ex[i][1]=done.length;done.forEach(([key,e],j)=>{next.entries[i+'_'+j]={...e,originalSetNumber:e.originalSetNumber||Number(key.split('_')[1])+1}});target=next.ex.length;next.ex.push(replacement)}
  else next.ex[i]=replacement;
  selected??=target;changes.push({...substitution,index:i,replacementIndex:target,original:clone(original),originalEntries:entries});
 }
 if(!changes.length)throw Error('All sets of this exercise are already recorded. Completed sets keep their original exercise.');
 next.exerciseSubstitutions=[...(next.exerciseSubstitutions||[]),...changes];next.trainingPrescription={ex:clone(next.ex)};
 return {next,index:selected};
}
const extraExercises=['Dumbbell biceps curl','Cable biceps curl','Hammer curl','Triceps pushdown','Overhead triceps extension','Dumbbell lateral raise','Standing calf raise'];
function isManualExtra(ex){const meta=ex?.[5];return !!meta?.optional&&(meta.manualExtra===true||meta.extraFor!=null||!meta.exerciseId&&meta.role==='optional')}
function addExtra(live,name,{registry,inventory}={}){
 if(!live?.ex)throw Error('This workout is no longer open.');const exercise=registry.resolve(name);if(!exercise)throw Error('Choose an exercise from the list.');
 const index=live.ex.findIndex(e=>!e[5]?.removedFromWorkout&&(e[5]?.exerciseId||registry.resolve(e[0])?.id)===exercise.id);
 if(index>=0){const next=clone(live);if(next.ex[index][5]?.optional)next.ex[index][5].manualExtra=true;return {next,index,added:false}}
 registry.assertStart({ex:[[exercise.label,2,12,0,7]]},inventory);
 const next=clone(live);next.ex.push([exercise.label,2,12,0,7,{...registry.identity(exercise.id,inventory),role:'optional',category:'optional',optional:true,manualExtra:true}]);return {next,index:next.ex.length-1,added:true};
}
function removeOptional(live,index,{now=new Date().toISOString()}={}){
 const ex=live?.ex?.[index];if(!ex?.[5]?.optional||ex[5].extraFor==null&&!ex[5].manualExtra||ex[5].removedFromWorkout)throw Error('Only an added optional exercise can be removed.');
 const entries=Object.fromEntries(Object.entries(live.entries||{}).filter(([k])=>Number(k.split('_')[0])===index));
 if(Object.values(entries).some(s=>s.done))throw Error('Recorded sets are kept. Only an unrecorded optional exercise can be removed.');
 const next=clone(live);next.removedOptionalExercises=[...(next.removedOptionalExercises||[]),{at:now,index,exercise:clone(ex),entries:clone(entries)}];
 next.ex[index][5].removedFromWorkout=true;next.ex[index][1]=0;for(const k of Object.keys(entries))delete next.entries[k];
 const source=ex[5].extraFor;return {next,index:Number.isInteger(source)&&next.ex[source]&&!next.ex[source][5]?.removedFromWorkout?source:next.ex.findIndex(e=>!e[5]?.removedFromWorkout)};
}
function append(state,input,{registry,inventory,now=new Date().toISOString()}={}){
 const day=date(input.date);if(day>today(now))throw Error('Choose today or an earlier date for completed training.');
 if(!/^unplanned-[a-zA-Z0-9-]+$/.test(input.id||''))throw Error('Invalid training record identity.');
 if(state.completedWorkouts?.some(w=>w.id===input.id))return clone(state);
 const next=clone(state),stamp=day===today(now)?new Date(now).toISOString():day+'T12:00:00.000Z',name=String(input.name||'').trim().slice(0,120)||(input.type==='run'?'Unplanned run':'Unplanned strength');
 const c=state.customRoadmap,start=c?.startDate&&new Date(c.startDate+'T12:00:00Z');let week=null;
 if(start){start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);const w=Math.floor((Date.parse(day+'T12:00:00Z')-+start)/604800000)+1;if(w>=1&&w<=c.weeks)week=w;}
 const common={date:stamp,sessionId:input.id,session:name,adHoc:true,source:'manual-unplanned',...(week?{week}:{})};let sets=[],runs=[];
 const rpe=v=>{if(v==null||String(v).trim()==='')return null;const n=Number(v);if(!Number.isFinite(n)||n<1||n>10)throw Error('RPE must be between 1 and 10, or left blank.');return n};
 if(input.type==='run'){
  const km=Number(input.km);if(!Number.isFinite(km)||km<=0)throw Error('Enter the actual distance in km.');
  runs=[{...common,km,min:duration(input.time),rpe:rpe(input.rpe),type:'unplanned',notes:String(input.notes||'').slice(0,2000)}];next.runs=[...(next.runs||[]),...runs];
 }else if(input.type==='strength'){
  if(!input.sets?.length)throw Error('Add at least one completed set.');const counts={};
  sets=input.sets.map(row=>{const ex=registry.resolve(row.exercise);if(!ex)throw Error('Choose each exercise from the list.');const reps=Number(row.reps),weight=Number(row.weight);
   if(!Number.isFinite(reps)||reps<=0||ex.doseUnit!=='seconds'&&!Number.isInteger(reps))throw Error('Enter positive whole repetitions (or seconds for holds).');
   if(String(row.weight??'').trim()===''||!Number.isFinite(weight)||weight<0||weight===0&&!registry.allowsZeroLoad(ex.id))throw Error('Enter the actual weight for each set.');
   return {...common,...registry.identity(ex.id,inventory),exercise:ex.label,set:counts[ex.id]=(counts[ex.id]||0)+1,reps,weight,rpe:rpe(row.rpe),role:'unplanned',notes:String(input.notes||'').slice(0,2000)};
  });next.sets=[...(next.sets||[]),...sets];
 }else throw Error('Choose running or strength training.');
 next.completedWorkouts=[...(next.completedWorkouts||[]),{id:input.id,name,day:new Date(stamp).toLocaleDateString('en-GB',{weekday:'short',timeZone:'Europe/London'}),date:stamp,recordedAt:now,...(week?{week}:{}),component:input.type==='run'?'run':'strength',adHoc:true,completedSets:sets.length,plannedSets:0,completedRun:input.type==='run',notes:String(input.notes||'').slice(0,2000),prescription:{ex:[],runs:[]}}];
 return next;
}
function element(tag,props={},text){const e=document.createElement(tag);for(const [k,v]of Object.entries(props))if(v!=null)e.setAttribute(k,v);if(text!=null)e.textContent=text;return e}
function field(host,label,props,value=''){const wrapper=element('label',{},label),input=element('input',props);input.value=value;wrapper.append(input);host.append(wrapper);return input}
function picker(host,label,registry,value=''){const input=field(host,label,{type:'text',list:'flexibleExerciseChoices',autocomplete:'off',placeholder:'Search exercises'},value);return input}
function choices(registry){if(document.getElementById('flexibleExerciseChoices'))return;const list=element('datalist',{id:'flexibleExerciseChoices'});for(const ex of registry.exercises)list.append(element('option',{value:ex.label}));document.body.append(list)}
function modal(title){document.getElementById('flexibleTrainingDialog')?.remove();const d=element('dialog',{id:'flexibleTrainingDialog','aria-label':title});d.style.cssText='background:var(--card,#101c2b);color:var(--fg,#edf5ff);border:1px solid #457ca8;border-radius:14px;padding:18px;width:min(540px,calc(100% - 24px));max-height:85vh;overflow:auto;box-sizing:border-box';d.append(element('h2',{},title));document.body.append(d);d.addEventListener('close',()=>d.remove());return d}
function swapControl(host,{index,getLive,getInventory,replace,registry}){
 choices(registry);const button=element('button',{type:'button',class:'secondary'},'Swap exercise');button.setAttribute('aria-label','Swap '+getLive().ex[index][0]);host.before(button);
 button.onclick=()=>{const session=getLive(),original=session.ex[index],d=modal('Swap exercise'),form=element('form'),pick=picker(form,'Replacement exercise',registry),reason=field(form,'Reason (optional)',{type:'text',maxlength:'500'}),message=element('p',{role:'status'}),submit=element('button',{type:'submit'},'Use this exercise'),close=element('button',{type:'button',class:'secondary'},'Cancel');
  d.append(element('p',{},'For this workout only. Completed sets stay as recorded. Choose a fresh load for the replacement.'));form.append(submit,close,message);d.append(form);close.onclick=()=>d.close();form.onsubmit=event=>{event.preventDefault();try{const current=getLive();if(!current||current.id!==session.id||current.started!==session.started)throw Error('The active workout changed. Reopen the swap.');const result=swap(current,index,pick.value,{registry,inventory:getInventory(),reason:reason.value});replace(result.next,result.index);d.close()}catch(e){message.textContent=e.message}};d.showModal();pick.focus();
 };
}
function mount({getData,commit,getInventory,storage,registry}){
 choices(registry);
 function open(){
  const d=modal('Log unplanned training'),form=element('form'),typeLabel=element('label',{'for':'unplannedType'},'Training type'),type=element('select',{id:'unplannedType'});type.append(element('option',{value:'run'},'Run'),element('option',{value:'strength'},'Strength'));form.append(typeLabel,type);
  const day=field(form,'Workout date',{type:'date',max:today()},today()),name=field(form,'Workout name (optional)',{type:'text',maxlength:'120'}),run=element('fieldset'),km=field(run,'Distance (km)',{type:'number',min:'.001',step:'any'}),time=field(run,'Time (mm:ss or minutes)',{type:'text',placeholder:'e.g. 6:30'}),effort=field(run,'RPE (optional)',{type:'number',min:'1',max:'10',step:'.5'}),strength=element('fieldset'),rows=element('div'),add=element('button',{type:'button',class:'secondary'},'Add set');strength.append(rows,add);form.append(run,strength);
  const notesLabel=element('label',{},'Notes (optional)'),notes=element('textarea',{rows:'2',maxlength:'2000'});notesLabel.append(notes);form.append(notesLabel);
  let rowFields=[],recordId='unplanned-'+root.crypto.randomUUID();
  const addRow=(value={})=>{const row=element('div',{class:'entry'}),exercise=picker(row,'Exercise',registry,value.exercise||''),weight=field(row,'Weight (kg)',{type:'number',min:'0',step:'any'},value.weight??''),reps=field(row,'Reps / seconds',{type:'number',min:'1',step:'1'},value.reps||''),rpe=field(row,'RPE (optional)',{type:'number',min:'1',max:'10',step:'.5'},value.rpe||''),remove=element('button',{type:'button',class:'secondary'},'Remove set'),item={row,exercise,weight,reps,rpe};row.append(remove);rows.append(row);rowFields.push(item);remove.onclick=()=>{rowFields=rowFields.filter(x=>x!==item);row.remove();persist()};exercise.onchange=()=>{const ex=registry.resolve(exercise.value);weight.parentElement.firstChild.textContent=registry.allowsZeroLoad(ex?.id)&&ex?.loadType!=='assistance-kg'?'Added kg'+(ex?.loadType==='per-hand-kg'?' per hand':'')+' (0 = bodyweight)':ex?.loadType==='per-hand-kg'?'Weight per hand (kg)':ex?.loadType==='assistance-kg'?'Assistance (kg)':'Weight (kg)';persist()};};
  const read=()=>({id:recordId,type:type.value,date:day.value,name:name.value,km:km.value,time:time.value,rpe:effort.value,notes:notes.value,sets:rowFields.map(r=>({exercise:r.exercise.value,weight:r.weight.value,reps:r.reps.value,rpe:r.rpe.value}))});
  const message=element('p',{role:'status'});let ready=false;
  const persist=()=>{if(!ready)return;try{storage.setItem(DRAFT,JSON.stringify(read()));message.textContent=''}catch(e){message.textContent='Draft could not be saved. Keep this form open and retry.'}};
  const show=()=>{run.hidden=type.value!=='run';strength.hidden=type.value!=='strength';for(const x of run.elements)x.disabled=run.hidden;for(const x of strength.elements)x.disabled=strength.hidden;};
  try{const saved=JSON.parse(storage.getItem(DRAFT)||'null');if(saved){recordId=saved.id||recordId;type.value=saved.type||'run';day.value=saved.date||today();name.value=saved.name||'';km.value=saved.km||'';time.value=saved.time||'';effort.value=saved.rpe||'';notes.value=saved.notes||'';for(const row of saved.sets||[])addRow(row)}}catch{message.textContent='The previous unplanned draft could not be read. It remains in storage.'}
  if(!rowFields.length)addRow();show();ready=true;
  const submit=element('button',{type:'submit'},'Save training'),close=element('button',{type:'button',class:'secondary'},'Close');form.append(submit,close,message);d.append(form);close.onclick=()=>d.close();type.onchange=()=>{show();persist()};add.onclick=()=>{const last=rowFields.at(-1);addRow(last?{exercise:last.exercise.value}:{});persist()};form.addEventListener('input',persist);form.addEventListener('change',persist);
  form.onsubmit=event=>{event.preventDefault();submit.disabled=true;try{const next=append(getData(),read(),{registry,inventory:getInventory()});commit(next);try{storage.removeItem(DRAFT)}catch{}d.close()}catch(e){message.textContent=e.message;submit.disabled=false}};
  d.showModal();day.focus();
 }
 for(const id of ['today','train']){const host=document.getElementById(id);if(!host)continue;const b=element('button',{type:'button',class:'secondary','data-unplanned-training':''},'Log unplanned training');b.onclick=open;(host.querySelector('.training-quick-actions')||host).prepend(b)}
 const draft=()=>{try{return !!storage.getItem(DRAFT)}catch{return false}};
 if(draft())for(const button of document.querySelectorAll('[data-unplanned-training]'))button.textContent='Resume unplanned training log';
}
const api={DRAFT,date,today,duration,swap,extraExercises,isManualExtra,addExtra,removeOptional,append,swapControl,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.LHRFFlexibleTraining=api;
})(typeof globalThis!=='undefined'?globalThis:this);
