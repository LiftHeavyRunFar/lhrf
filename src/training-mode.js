/* Presentation only. No workout/data writes, timers or lifecycle replacement. */
(function(root){'use strict';
function mount({getData}){
 const $=id=>document.getElementById(id),getLive=()=>root.LHRFLive?.get?.(),VIEW='lhrf_training_view_v1';
 let currentKey=null,selected=null;
 const key=live=>live.id+'|'+live.started;
 const remember=(live,index)=>{selected=index;try{(root.LHRFStorage?.session ?? root.sessionStorage).setItem(VIEW,JSON.stringify({key:key(live),index,revision:root.LHRFTrainingFlow.revision(live)}))}catch{}};
 const resume=document.createElement('aside');resume.id='trainingResume';resume.hidden=true;
 const label=document.createElement('span');label.textContent='Workout in progress';const button=document.createElement('button');button.type='button';button.textContent='Resume training';button.onclick=()=>root.go('train');resume.append(label,button);$('appHeader').after(resume);
 function sync(){
  const live=getLive(),active=!!live&&$('train')?.classList.contains('active');
  document.body.dataset.trainingMode=active?'active':live?'away':'idle';resume.hidden=!live||active;
 }
 function paintTopSetReference(card,index,live){
   const content=card.querySelector('.ex-content'),ex=live.ex[index];if(!content||!ex)return;
   const reference=root.LHRFTrainingFlow.backoffReference?.(live,index,{estimate:root.loadFromTopSet});
   let referenceNode=content.querySelector('.top-set-reference');
   const loadCell=content.querySelector('.training-prescription > div:first-child'),original=root.LHRFTrainingFlow.originalWeight(live,index);
   if(!loadCell)return;
   if(reference&&!root.LHRFTrainingFlow.complete(live,index)){
    if(!referenceNode){referenceNode=document.createElement('p');referenceNode.className='top-set-reference working-guidance';loadCell.parentElement.after(referenceNode)}
    const unit=reference.loadType==='per-hand-kg'?' kg / hand':' kg';
    const message='Reference ≈ '+reference.weight+unit+' for '+reference.reps+' reps @ RPE '+reference.rpe+'. From this session’s '+reference.topWeight+unit+' × '+reference.topReps+' @ RPE '+reference.topRpe+'. Estimate; adjust to the target effort.'+(reference.sameDose?' Same reps and effort: this is a repeat-set reference.':'');
    if(referenceNode.textContent!==message)referenceNode.textContent=message;
    const number=loadCell.querySelector('strong'),caption=loadCell.querySelector('span');if(number.textContent!==String(reference.weight))number.textContent=reference.weight;if(caption.textContent!=='reference'+unit)caption.textContent='reference'+unit;
   }else{
    const hadReference=!!referenceNode;referenceNode?.remove();
    if(hadReference&&original<=0){loadCell.querySelector('strong').textContent='By RPE';loadCell.querySelector('span').textContent='load'}
   }
 }
 function refresh(){
  sync();const live=getLive(),header=$('trainingSessionHeader');if(!live||!header)return;

  const total=(live.ex||[]).reduce((n,ex)=>n+(ex[5]?.optional?0:ex[1]),0);
  const requiredDone=Object.entries(live.entries||{}).filter(([k,v])=>v.done&&!live.ex?.[Number(k.split('_')[0])]?.[5]?.optional).length;
  const count=header.querySelector('.live-status');
  const progress=total?requiredDone+' of '+total+' sets completed':live.runLogged?'Run logged':'Running session';
  if(count.textContent!==progress)count.textContent=progress;
  for(const card of document.querySelectorAll('#liveExercises > .live-ex')){
   const index=Number(card.dataset.exerciseIndex),ex=live.ex[index],complete=Array.from({length:ex[1]},(_,j)=>live.entries[index+'_'+j]?.done).every(Boolean);
   card.querySelectorAll('.live-set').forEach((row,j)=>{row.querySelector('.set-check')?.setAttribute('aria-pressed',String(!!live.entries[index+'_'+j]?.done));row.querySelectorAll('input[data-field]').forEach(input=>input.setAttribute('aria-label',ex[0]+' set '+(j+1)+' '+input.dataset.field))});
   const suggestions=[];
   card.querySelectorAll('.live-set').forEach((row,j)=>{const entry=live.entries[index+'_'+j],input=row.querySelector('[data-field=weight]'),label=input?.parentElement.querySelector('label');if(!input||!label)return;
    if(!label.dataset.baseLabel)label.dataset.baseLabel=label.textContent.replace(/ · suggested$/,'');
    const suggested=!entry?.done&&entry?.weightHint?.kind==='carry-forward';const caption=label.dataset.baseLabel+(suggested?' · suggested':'');if(label.textContent!==caption)label.textContent=caption;
    if(suggested){input.dataset.suggested='carry-forward';suggestions.push(entry)}else{delete input.dataset.suggested;input.removeAttribute('aria-description')}
   });
   const context=card.querySelector('.weight-carry-hint');if(context&&!suggestions.length)context.remove();
   paintTopSetReference(card,index,live);
   card.classList.toggle('training-complete',complete);card.classList.toggle('training-active',card.open);card.querySelector('.training-expand-button')?.setAttribute('aria-expanded',String(card.open));
  }
  root.LHRFWorkoutTools?.paintRest?.();
 }
 function showExerciseInfo(ex,live,trigger,quickHistory=false){
  const dialog=document.createElement('dialog');dialog.className='training-info-dialog';
  const {scrollX,scrollY}=root;
  const title=document.createElement('h2');title.id='trainingInfoTitle';title.textContent=ex[0];
  const close=document.createElement('button');close.type='button';close.className='secondary';close.textContent='Close';close.autofocus=true;
  const heading=document.createElement('div');heading.className='training-info-heading';heading.append(title,close);
  dialog.setAttribute('aria-labelledby',title.id);
  const purpose=document.createElement('p');purpose.className='training-info-purpose';
  purpose.textContent=root.LHRFPerformanceHistory.purpose(ex[5]).value||root.LHRFExercises?.resolve(ex[0])?.purpose||(ex[5]?.optional?'Optional work':'Prescribed work');
  dialog.append(heading);
  if(quickHistory){dialog.append(root.LHRFMobileUX.exerciseReference(ex,live,getData(),{quickHistory:true}));}
  else {
  dialog.append(purpose);
  const notes=document.createElement('h3');notes.textContent='Coach’s notes';dialog.append(notes);
  const execution={'competition-paused':'Competition-style pause','touch-and-go':'Touch-and-go'}[ex[5]?.execution];
  const guidance=[ex[5]?.cue,ex[5]?.rationale,execution&&'Execution · '+execution,ex[4]&&'Target effort · RPE '+ex[4]];
  for(const text of new Set(guidance.filter(Boolean))){
   const note=document.createElement('p');note.textContent=text;dialog.append(note);
  }
  const reference=document.createElement('h3');reference.textContent='Previous comparable performance';
  dialog.append(reference,root.LHRFMobileUX.exerciseReference(ex,live,getData(),{comparableOnly:true}));
  }
  close.onclick=()=>dialog.close();
  dialog.addEventListener('keydown',event=>{
   if(event.key!=='Tab')return;
   const controls=[...dialog.querySelectorAll('button,summary')].filter(el=>el.getClientRects().length);
   const edge=event.shiftKey?controls[0]:controls.at(-1);
   if(document.activeElement===edge){event.preventDefault();(event.shiftKey?controls.at(-1):controls[0]).focus();}
  });
  dialog.addEventListener('close',()=>{
   dialog.remove();
   if(trigger.isConnected)trigger.focus({preventScroll:true});
   if(root.scrollX!==scrollX||root.scrollY!==scrollY)root.scrollTo({left:scrollX,top:scrollY,behavior:'instant'});
  },{once:true});
  document.body.append(dialog);dialog.showModal();
 }
 function render(){
  sync();const live=getLive(),host=$('liveTrainRoot');if(!live||!host?.firstElementChild)return;
  const cards=[...host.querySelectorAll('#liveExercises > .live-ex')];
  const fresh=currentKey!==key(live);
  if(fresh){
   currentKey=key(live);let saved=null;try{saved=JSON.parse((root.LHRFStorage?.session ?? root.sessionStorage).getItem(VIEW)||'null')}catch{}selected=root.LHRFTrainingFlow.resumeIndex(live,saved);root.LHRFLive?.selectExercise?.(selected??-1);
  }
  const header=host.querySelector('#trainingSessionHeader')||host.firstElementChild;header.id='trainingSessionHeader';
  if(!header.querySelector('.training-leave')){
   // Replace only the existing presentation header; exercise inputs stay in place.
   header.replaceChildren();
   const top=document.createElement('div');top.className='training-topline';
   const count=document.createElement('span');count.className='live-status';count.setAttribute('aria-live','polite');
   const leave=document.createElement('button');leave.type='button';leave.className='secondary training-leave';leave.textContent='Leave & resume';leave.onclick=()=>root.go('today');
   top.append(count,leave);header.append(top);
  }
  // Keep the existing controls and handlers; only their presentation changes.
  const finish=host.querySelector('#liveFinish')?.closest('.card');
  if(finish){
   finish.classList.add('training-finish-area');
   const notes=finish.querySelector('#liveNotes');
   if(notes&&!finish.querySelector('#trainingNotes')){
    const disclosure=document.createElement('details');disclosure.id='trainingNotes';disclosure.className='training-disclosure';
    const summary=document.createElement('summary');summary.textContent='Session notes'+(notes.value?' · saved':'');
    const label=finish.querySelector('label[for="liveNotes"]');label?.remove();notes.setAttribute('aria-label','Session notes (optional)');
    disclosure.append(summary,notes);finish.prepend(disclosure);
   }
   const extra=host.querySelector('#liveExtraChoice')?.closest('.card');
   if(extra&&!host.querySelector('#trainingExtras')){
    const disclosure=document.createElement('details');disclosure.id='trainingExtras';disclosure.className='training-disclosure';
    const summary=document.createElement('summary');summary.textContent='Add exercise';
    extra.before(disclosure);extra.classList.add('training-extra-controls');extra.querySelector('.tag')?.remove();extra.querySelector('p')?.remove();
    extra.querySelector('select')?.setAttribute('aria-label','Optional exercise');
    disclosure.append(summary,extra);
   }
   // The exercise list starts the workout. Progress and navigation belong after it.
   finish.before(header);
  }
  const quick=document.querySelector('#train .training-quick-actions');
  if(quick&&!quick.closest('.training-session-tools')){
   const tools=document.createElement('details');tools.className='training-disclosure training-session-tools';
   const summary=document.createElement('summary');summary.textContent='Session tools';tools.append(summary,quick);host.after(tools);
  }
  for(const card of cards){
   const index=Number(card.dataset.exerciseIndex),ex=live.ex[index],content=card.querySelector('.ex-content');
   const heading=card.querySelector('.ex-text strong');
   if(heading&&!heading.querySelector('.exercise-history-trigger')){
    const history=document.createElement('button');history.type='button';history.className='exercise-history-trigger';history.textContent=ex[0];history.setAttribute('aria-label','History for '+ex[0]);history.setAttribute('aria-haspopup','dialog');history.title='View exercise history';heading.replaceChildren(history);
    history.onclick=event=>{event.preventDefault();event.stopPropagation();const source=getLive(),current=source?.ex?.[index];if(current)showExerciseInfo(current,source,history,true)};
   }
   if(!card.querySelector('.training-role')){const role=document.createElement('span');role.className='training-role';role.textContent=[root.LHRFPerformanceHistory.purpose(ex[5]).value,ex[5]?.role==='top'?'Top set':ex[5]?.role==='backoff'?'Back-off':null].filter(Boolean).join(' / ')||(ex[5]?.optional?'Optional work':'Prescribed work');heading?.before(role)}
   if(!content.querySelector('.training-prescription')){
    const prescription=document.createElement('div');prescription.className='training-prescription';
    const practical=root.LHRFAndroidPolish.loadSuggestion(ex);
    const original=root.LHRFTrainingFlow.originalWeight(live,index);
    const cells=[[original>0?original:'By RPE',original<=0?'load':practical.type==='per-hand-kg'?'prescribed kg / hand':practical.type==='assistance-kg'?'prescribed kg assistance':'prescribed kg'],[ex[1]+' × '+ex[2],ex[5]?.doseUnit==='seconds'?'sets × seconds':'sets × reps'],[ex[4],'target RPE']];
    for(const [value,label]of cells){const cell=document.createElement('div'),number=document.createElement('strong'),caption=document.createElement('span');number.textContent=value;caption.textContent=label;cell.append(number,caption);prescription.append(cell)}
    content.prepend(prescription);
    if(original!==ex[3]){const guidance=document.createElement('p');guidance.className='working-guidance';guidance.textContent='Current RPE-based back-off suggestion: '+practical.value+' kg. Original prescription remains above.';prescription.after(guidance)}
    let hintShown=false;card.querySelectorAll('.live-set').forEach((row,j)=>{const entry=live.entries[index+'_'+j];if(!entry?.done&&entry?.weightHint?.kind==='carry-forward'){const input=row.querySelector('[data-field=weight]');input.dataset.suggested='carry-forward';input.setAttribute('aria-description','Editable suggestion from recorded set '+entry.weightHint.fromSet);input.parentElement.querySelector('label').textContent+=' · suggested';if(!hintShown){const hint=document.createElement('small');hint.className='weight-carry-hint';hint.textContent='Working suggestion: '+entry.weight+(ex[5]?.loadType==='per-hand-kg'?' kg / hand':ex[5]?.loadType==='assistance-kg'?' kg assistance':' kg')+' · editable';prescription.after(hint);hintShown=true}}});
   }
   if(!card.querySelector('.training-expand-button')){
    const summary=card.querySelector(':scope > summary'),arrow=summary.querySelector(':scope > .muted');
    const expand=document.createElement('button');expand.type='button';expand.className='secondary training-expand-button';expand.textContent='⌄';expand.setAttribute('aria-label','Toggle sets for '+ex[0]);
    expand.onclick=event=>{event.preventDefault();event.stopPropagation();summary.click()};
    arrow?.replaceWith(expand);
   }
   if(!card.querySelector('.training-info-button')){
    const info=document.createElement('button');info.type='button';info.className='secondary training-info-button';info.setAttribute('aria-label','Exercise information for '+ex[0]);info.setAttribute('aria-haspopup','dialog');
    info.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>';
    const summary=card.querySelector(':scope > summary');summary?.appendChild(info);
    info.addEventListener('click',event=>{
     event.preventDefault();event.stopPropagation();
     const source=getLive(),current=source?.ex?.[index];if(!current)return;
     showExerciseInfo(current,source,info);
    });
   }
   if(!card.dataset.trainingBound){card.dataset.trainingBound='true';
    card.querySelector(':scope > summary').addEventListener('click',()=>{const current=getLive();if(!card.isConnected||!current||card.open)return;host.querySelectorAll('#liveExercises > .live-ex').forEach(other=>{if(other!==card)other.open=false});root.LHRFLive?.selectExercise?.(index);remember(current,index);requestAnimationFrame(refresh)});
    card.addEventListener('toggle',()=>{if(!card.isConnected)return;if(card.open)remember(getLive()||live,index);refresh()});
   }
  }
  const restored=fresh?cards.find(card=>Number(card.dataset.exerciseIndex)===selected):null;
  let active=cards.find(card=>card.open);
  // Restore the presentation selection once per render, without editing any draft.
  if(restored&&selected!==null){for(const card of cards)card.open=card===restored;active=restored;}
  if(fresh&&selected===null&&live.trainingView?.exerciseIndex===-1&&cards.every(card=>root.LHRFTrainingFlow.complete(live,Number(card.dataset.exerciseIndex)))){cards.forEach(card=>card.open=false);active=null;}
  if(fresh&&!active&&cards.length&&live.trainingView?.exerciseIndex!==-1){active=cards.find(card=>{const i=Number(card.dataset.exerciseIndex),ex=live.ex[i];return Array.from({length:ex[1]},(_,j)=>!live.entries[i+'_'+j]?.done).some(Boolean)});if(active)active.open=true;}
  refresh();
 }
 function revealNext(index){
  const live=getLive(),card=[...document.querySelectorAll('#liveExercises > .live-ex')].find(c=>Number(c.dataset.exerciseIndex)===index);if(!live||!card)return;
  remember(live,index);
  requestAnimationFrame(()=>{if(!card.isConnected||!card.open)return;const row=[...card.querySelectorAll('.live-set')].find(r=>!r.querySelector('.set-check.checked'))||card;
   const box=row.getBoundingClientRect(),height=root.visualViewport?.height||root.innerHeight,bottom=height-90;
   const delta=box.bottom>bottom?box.bottom-bottom:box.top<20?box.top-20:0;
   if(Math.abs(delta)>1)root.scrollBy({top:delta,behavior:'instant'});
  });
 }
 const oldGo=root.go;root.go=function(...args){const result=oldGo.apply(this,args);sync();if(args[0]==='train')refresh();return result};
 root.LHRFTrainingMode={mount,render,refresh,sync,revealNext};render();
}
root.LHRFTrainingMode={mount};
})(typeof globalThis!=='undefined'?globalThis:this);
