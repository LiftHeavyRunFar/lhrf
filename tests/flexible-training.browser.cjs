// Synthetic records only. Exercises the normal app, scoped storage and offline shell on Pixel.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http');
const {chromium,devices}=require('playwright'),registry=require('../src/exercise-registry'),inventory=require('./equipment-fixtures.cjs').fullInventory();
const activation=require('../src/personal-sbd-2027-activate'),owner=require('../src/personal-sbd-2027'),builder=require('../src/native-catalogue'),training=require('../src/catalogue-training');
const key='lhrf_beta_v1118_clean',liveKey='lhrf_fresh_beta_live_v1114',draftKey='lhrf_unplanned_draft_v1';
const fixture=activation.cleanState({equipmentInventory:inventory,athlete:{id:'synthetic'},settings:{keep:true},sets:[],runs:[],checkins:[],completedWorkouts:[]},{owner,builder,training,registry,gym:require('../src/gym-equipment'),now:'2026-11-28T10:00:00Z'});
fixture.activeCustomWeek=2;fixture.activeSchedule=require('../src/programme-replacement').sessions(fixture,2);
fixture.sets=[{date:'2026-12-01',exercise:'Competition bench',optional:true,weight:100,reps:5,rpe:7,sessionId:'keep-history'}];fixture.runs=[{date:'2026-12-01',km:5.123,min:30.456,sourceActivityId:'keep-garmin',splits:[{km:1,min:6}]}];fixture.completedWorkouts=[{id:'keep-history',date:'2026-12-01',name:'Original workout'}];
const exercise=['Competition bench',3,5,100,7,{...registry.identity('Competition bench',inventory),role:'backoff',competition:true,benchRole:'volume'}];
const live={id:'synthetic-live::strength',parentId:'synthetic-live',day:'Tue',name:'Bench workout',component:'strength',sourceProgrammeWeek:2,started:'2026-12-08T07:00:00Z',ex:[exercise],runs:[],entries:{'0_1':{weight:100,reps:5,rpe:7,done:true},'0_2':{weight:100,reps:5,rpe:7,done:false}}};
(async()=>{
 const server=createServer((req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p.endsWith('/'))p+='index.html';const root=path.resolve(__dirname,'..'),file=path.resolve(root,'.'+p);assert.ok(file.startsWith(root+path.sep));res.setHeader('cache-control','no-store');res.setHeader('content-type',({'.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'})[path.extname(file)]||'text/html');res.end(fs.readFileSync(file))}catch{res.writeHead(404).end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://localhost:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox']});
 try{for(const competition of [false,true]){
  const ctx=await browser.newContext({...devices['Pixel 7'],timezoneId:'Europe/London'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00Z'));const prefix=competition?'competition:':'',mainKey=prefix+key,sessionKey=prefix+liveKey,entryKey=prefix+draftKey;
  await page.addInitScript(({mainKey,sessionKey,fixture,live})=>{if(location.protocol!=='http:'||sessionStorage.getItem('flexible-seeded'))return;sessionStorage.setItem('flexible-seeded','1');localStorage.setItem(mainKey,JSON.stringify(fixture));localStorage.setItem(sessionKey,JSON.stringify(live))},{mainKey,sessionKey,fixture,live});
  await page.goto(origin+'/'+(competition?'?mode=competition':''));await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await page.evaluate(()=>go('train'));
  assert.equal(await page.locator('#weeklyRecovery').isVisible(),false);assert.equal(await page.locator('#weeklyCheckin').isVisible(),false);
  assert.ok(await page.evaluate(()=>!!(document.querySelector('#liveAddExtra').compareDocumentPosition(document.querySelector('#liveFinish'))&Node.DOCUMENT_POSITION_FOLLOWING)),'Optional extras precede Finish workout');
  assert.equal(await page.locator('#liveExtraChoice').isVisible(),false,'Extra controls start collapsed');
  assert.equal(await page.locator('#liveNotes').isVisible(),false,'Notes start collapsed');
  assert.equal(await page.locator('#train .training-quick-actions').isVisible(),false,'Browsing tools stay out of the workout');
  assert.ok(await page.evaluate(()=>!!(document.querySelector('#liveExercises').compareDocumentPosition(document.querySelector('#trainingSessionHeader'))&Node.DOCUMENT_POSITION_FOLLOWING)),'Work precedes progress and navigation');
  assert.ok((await page.locator('#liveFinish').boundingBox()).height<=48,'Finish remains a compact touch target');
  await page.locator('#trainingExtras > summary').click();assert.equal(await page.locator('#liveExtraChoice').isVisible(),true);await page.locator('#trainingExtras > summary').click();
  await page.locator('#trainingNotes > summary').click();assert.equal(await page.locator('#liveNotes').isVisible(),true);await page.locator('#trainingNotes > summary').click();
  fs.mkdirSync(path.join(__dirname,'../docs/ux-115'),{recursive:true});
  if(!competition){
   await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.screenshot({path:path.join(__dirname,'../docs/ux-115/workout-quiet-top.png')});
   await page.evaluate(()=>scrollTo({top:document.querySelector('#liveFinish').getBoundingClientRect().top+scrollY-innerHeight/2,behavior:'instant'}));
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.equal(await page.locator('#trainingSessionHeader').evaluate(el=>getComputedStyle(el).backgroundImage),'none','Footer does not inherit a bulky themed card');
   await page.screenshot({path:path.join(__dirname,'../docs/ux-115/workout-quiet-footer.png')});
  }
  const before=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),schedule=before.activeSchedule;
  await page.locator('.training-session-tools > summary').click();await page.locator('#train').getByRole('button',{name:'Previous sessions',exact:true}).click();await page.locator('#trainingHistory').waitFor();assert.match(await page.locator('#trainingHistory').innerText(),/100 kg/);await page.evaluate(()=>go('train'));
  await page.getByRole('button',{name:'Exercise information for Competition bench',exact:true}).click();await page.locator('.recorded-sessions summary').click();assert.match(await page.locator('.recorded-sessions').innerText(),/100 kg.*5 reps.*RPE 7/);await page.getByRole('button',{name:'Close',exact:true}).click();
  const draftBeforeHistory=await page.evaluate(k=>localStorage.getItem(k),sessionKey);
  await page.getByRole('button',{name:'History for Competition bench',exact:true}).click();
  assert.match(await page.locator('dialog .quick-history-session').first().innerText(),/Last time.*1 Dec 2026[\s\S]*100 kg.*5 reps.*RPE 7.*optional/);
  assert.equal(await page.locator('dialog .quick-history-session').first().isVisible(),true);
  await page.getByRole('button',{name:'Close',exact:true}).click();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),sessionKey),draftBeforeHistory);
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),before);
  // Exact exercise history remains useful with missing RPE, optional work and a different setup.
  const quick=await page.evaluate(()=>{
   const ex=['Chest-supported row',3,10,0,7,{exerciseId:LHRFExercises.resolve('Chest-supported row').id,loadType:'per-hand-kg',doseUnit:'reps'}];
   const state={sets:[
    {date:'2026-12-07',exercise:'Chest-supported row',weight:22,reps:10,loadType:'per-hand-kg',optional:true},
    {date:'2026-12-05',exercise:'Chest-supported row',weight:20,reps:10,loadType:'per-hand-kg',rpe:7},
    {date:'2026-12-06',exercise:'Barbell row',weight:90,reps:10,rpe:7},
    {date:'2026-12-09',exercise:'Chest-supported row',weight:99,reps:10,loadType:'per-hand-kg'}]};
   const before=JSON.stringify(state),node=LHRFMobileUX.exerciseReference(ex,LHRFLive.get(),state,{quickHistory:true});
   const empty=LHRFMobileUX.exerciseReference(['Triceps pushdown',2,12,0,7,{}],LHRFLive.get(),state,{quickHistory:true});
   return {text:node.textContent,rows:[...node.querySelectorAll('.quick-history-session')].map(x=>x.textContent),empty:empty.textContent,unchanged:before===JSON.stringify(state)};
  });
  assert.equal(quick.rows.length,2);assert.match(quick.rows[0],/Last time.*7 Dec 2026.*22 kg \/ hand.*10 reps.*RPE —.*optional/);
  assert.match(quick.rows[1],/20 kg \/ hand/);assert.doesNotMatch(quick.text,/90 kg|99 kg/);assert.equal(quick.unchanged,true);assert.match(quick.empty,/No previous logged sets/);
  const card=index=>page.locator('#liveExercises > .live-ex[data-exercise-index="'+index+'"]');
  const expand=async index=>{if(await card(index).getAttribute('open')===null)await card(index).locator('.training-expand-button').click()};
  // History names retain the original heading treatment despite global primary-button rules.
  for(const width of [393,320]){
   await page.setViewportSize({width,height:851});
   for(const open of [true,false]){
    if((await card(0).getAttribute('open')!==null)!==open)await card(0).locator('.training-expand-button').click();
    await page.waitForFunction(open=>{const el=document.querySelector('#liveExercises > .live-ex[data-exercise-index="0"]');return el.open===open&&el.classList.contains('training-active')===open},open);
    const styles=await card(0).evaluate(el=>{
     const name=el.querySelector('.exercise-history-trigger'),heading=name.parentElement,arrow=el.querySelector('.training-expand-button');
     const n=getComputedStyle(name),h=getComputedStyle(heading),a=getComputedStyle(arrow);
     return {image:n.backgroundImage,headingImage:h.backgroundImage,clip:n.backgroundClip,fill:n.webkitTextFillColor,headingFill:h.webkitTextFillColor,color:n.color,headingColor:h.color,border:n.borderTopWidth,shadow:n.boxShadow,arrowBorder:a.borderTopWidth,arrowImage:a.backgroundImage,arrowShadow:a.boxShadow,overflow:el.scrollWidth>el.clientWidth};
    });
    assert.equal(styles.image,styles.headingImage);assert.equal(styles.fill,styles.headingFill);assert.equal(styles.color,styles.headingColor);
    assert.equal(styles.border,'0px');assert.equal(styles.shadow,'none');assert.equal(styles.arrowBorder,'0px');assert.equal(styles.arrowImage,'none');assert.equal(styles.arrowShadow,'none');assert.equal(styles.overflow,false);
    if(open){assert.match(styles.image,/linear-gradient/);assert.equal(styles.clip,'text')}else assert.equal(styles.image,'none');
    await card(0).getByRole('button',{name:'History for Competition bench',exact:true}).click();await page.locator('dialog .quick-history-session').first().waitFor();await page.getByRole('button',{name:'Close',exact:true}).click();
    assert.equal(await card(0).getAttribute('open')!==null,open);
   }
  }
  await page.setViewportSize({width:393,height:851});await expand(0);
  fs.mkdirSync(path.join(__dirname,'../docs/ux-115'),{recursive:true});await page.screenshot({path:path.join(__dirname,'../docs/ux-115/exercise-heading-'+(competition?'competition':'pixel')+'.png'),fullPage:false});
  await card(0).getByRole('button',{name:'Swap Competition bench',exact:true}).click();
  await page.locator('#flexibleTrainingDialog').getByLabel('Replacement exercise',{exact:true}).fill('Overhead press');
  await page.evaluate(k=>{window.flexOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw Error('Injected draft failure');return window.flexOriginalSet.call(this,key,value)}},sessionKey);
  await page.getByRole('button',{name:'Use this exercise',exact:true}).click();await page.getByText('The exercise swap could not be saved. Your original workout is kept.',{exact:true}).waitFor();assert.deepEqual(await page.evaluate(()=>LHRFLive.get()),live);
  await page.evaluate(()=>{Storage.prototype.setItem=window.flexOriginalSet});await page.locator('#flexibleTrainingDialog').getByLabel('Reason (optional)',{exact:true}).fill('Athlete choice');await page.getByRole('button',{name:'Use this exercise',exact:true}).click();
  let active=await page.evaluate(()=>LHRFLive.get());assert.equal(active.ex[0][0],'Competition bench');assert.equal(active.ex[0][1],1);assert.equal(active.entries['0_0'].originalSetNumber,2);assert.equal(active.ex[1][0],'Overhead press');assert.equal(active.ex[1][3],0);
  await ctx.setOffline(true);await page.reload();await page.evaluate(()=>go('train'));await expand(1);assert.equal(await card(1).locator('[data-field=weight]').first().inputValue(),'');
  const first=card(1).locator('.live-set').first();await first.locator('[data-field=weight]').fill('40');await first.locator('[data-field=rpe]').fill('7');await first.locator('.set-check').click();
  // Optional extra belongs to the replacement and persists independently.
  await expand(1);await card(1).getByRole('button',{name:'Add optional set of Overhead press',exact:true}).click();await page.reload();await page.evaluate(()=>go('train'));active=await page.evaluate(()=>LHRFLive.get());assert.equal(active.ex.at(-1)[5].optional,true);assert.equal(active.ex.at(-1)[0],'Overhead press');
  await expand(2);await card(2).locator('[data-field=weight]').fill('30');await card(2).locator('[data-field=rpe]').fill('6');await card(2).locator('.set-check').click();
  // An accidentally added, unlogged optional set can be removed offline without shifting recorded rows.
  const beforeRemoval=await page.evaluate(()=>LHRFLive.get().entries);
  await expand(1);await card(1).getByRole('button',{name:'Add optional set of Overhead press',exact:true}).click();
  await page.evaluate(k=>{window.flexOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw Error('Injected removal failure');return window.flexOriginalSet.call(this,key,value)}},sessionKey);
  await card(3).getByRole('button',{name:'Remove added optional Overhead press',exact:true}).click();await page.getByText('The optional set removal could not be saved. Your original workout is kept.',{exact:true}).waitFor();assert.equal(await card(3).count(),1);
  await page.evaluate(()=>{Storage.prototype.setItem=window.flexOriginalSet});
  await card(3).getByRole('button',{name:'Remove added optional Overhead press',exact:true}).click();await page.reload();await page.evaluate(()=>go('train'));
  assert.equal(await card(3).count(),0);assert.deepEqual(await page.evaluate(()=>LHRFLive.get().entries),beforeRemoval);
  const order=await page.locator('#liveExercises > .live-ex').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.exerciseIndex)));assert.deepEqual(order,[0,1,2]);
  await page.click('#liveFinish');await page.click('#finishAndSave');assert.equal(await page.locator('#liveFeedbackDialog').count(),0,'Owner training saves without feedback questions');
  let state=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);assert.deepEqual(state.sets[0],before.sets[0]);assert.deepEqual(state.runs,before.runs);assert.deepEqual(state.reviewedProgramme,before.reviewedProgramme);
  assert.deepEqual(state.sets.slice(1).map(s=>[s.exercise,s.set,s.weight,s.optional||false]),[['Competition bench',2,100,false],['Overhead press',1,40,false],['Overhead press',1,30,true]]);assert.equal(state.sets[2].exerciseId,'overhead-press');assert.equal(state.completedWorkouts.at(-1).exerciseSubstitutions[0].to,'Overhead press');
  assert.equal(await page.evaluate(()=>LHRFLive.get()),null);
  // A separate manual log can be drafted and resumed entirely offline.
  await page.evaluate(()=>go('today'));await page.locator('#today [data-unplanned-training]').click();await page.locator('#flexibleTrainingDialog').getByLabel('Workout date',{exact:true}).fill('2026-12-06');await page.locator('#flexibleTrainingDialog').getByLabel('Distance (km)',{exact:true}).fill('1');await page.locator('#flexibleTrainingDialog').getByLabel('Time (mm:ss or minutes)',{exact:true}).fill('6:30');
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.reload();await page.evaluate(()=>go('today'));await page.locator('#today [data-unplanned-training]').click();assert.equal(await page.locator('#flexibleTrainingDialog').getByLabel('Workout date',{exact:true}).inputValue(),'2026-12-06');assert.equal(await page.locator('#flexibleTrainingDialog').getByLabel('Distance (km)',{exact:true}).inputValue(),'1');assert.equal(await page.locator('#flexibleTrainingDialog').getByLabel('Time (mm:ss or minutes)',{exact:true}).inputValue(),'6:30');
  await page.evaluate(k=>{window.flexOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw Error('Injected state failure');return window.flexOriginalSet.call(this,key,value)}},mainKey);
  await page.getByRole('button',{name:'Save training',exact:true}).click();await page.locator('#flexibleTrainingDialog [role=status]').filter({hasText:/Injected state failure|could not|unable/i}).waitFor();assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),state);assert.ok(await page.evaluate(k=>localStorage.getItem(k),entryKey));
  await page.evaluate(()=>{Storage.prototype.setItem=window.flexOriginalSet});await page.getByRole('button',{name:'Save training',exact:true}).click();await page.locator('#flexibleTrainingDialog').waitFor({state:'detached'});
  state=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);assert.equal(state.runs.length,before.runs.length+1);assert.equal(state.runs.at(-1).date.slice(0,10),'2026-12-06');assert.equal(state.runs.at(-1).week,1);assert.equal(state.runs.at(-1).km,1);assert.equal(state.runs.at(-1).min,6.5);assert.equal(state.runs.at(-1).rpe,null);assert.equal(state.activeCustomWeek,2);assert.deepEqual(state.activeSchedule,schedule);assert.equal(await page.evaluate(k=>localStorage.getItem(k),entryKey),null);
  console.log('PASS offline swaps, optional extras, dated unplanned run and failed saves',competition?'competition':'normal');
  // Manual lifting uses its own real movement and does not complete scheduled training.
  await page.locator('#today [data-unplanned-training]').click();await page.locator('#flexibleTrainingDialog').getByLabel('Training type',{exact:true}).selectOption('strength');await page.locator('#flexibleTrainingDialog').getByLabel('Workout date',{exact:true}).fill('2026-12-07');await page.locator('#flexibleTrainingDialog').getByLabel('Exercise',{exact:true}).fill('Dumbbell overhead press');await page.locator('#flexibleTrainingDialog').getByLabel('Exercise',{exact:true}).blur();await page.locator('#flexibleTrainingDialog').getByLabel('Weight per hand (kg)',{exact:true}).fill('20');await page.locator('#flexibleTrainingDialog').getByLabel('Reps / seconds',{exact:true}).fill('8');await page.getByRole('button',{name:'Save training',exact:true}).click();await page.locator('#flexibleTrainingDialog').waitFor({state:'detached'});
  await page.reload();state=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);assert.equal(state.sets.at(-1).exerciseId,'dumbbell-overhead-press');assert.equal(state.sets.at(-1).weight,20);assert.equal(state.sets.at(-1).loadType,'per-hand-kg');assert.equal(state.sets.at(-1).rpe,null);assert.deepEqual(state.settings,before.settings);assert.deepEqual(state.runs[0],before.runs[0]);assert.deepEqual(state.reviewedProgramme,before.reviewedProgramme);assert.equal(await page.locator('#catalogueSetupDialog').isVisible(),false);assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),(competition?'':'competition:')+key),null,'The other scoped store is untouched');
  // Log an actual zero-load split squat through the scheduled live logger, then reload and finish offline.
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00Z'));
  const splitSession=await page.evaluate(()=>data.activeSchedule.find(s=>s.ex.some(e=>e[0]==='Split squat')));assert.ok(splitSession);
  await page.evaluate(id=>openWorkout(id),splitSession.id);await page.click('#previewStart');assert.equal(await page.locator('#readinessModal').isVisible(),false);
  const splitIndex=splitSession.ex.findIndex(e=>e[0]==='Split squat');await expand(splitIndex);
  assert.match(await card(splitIndex).innerText(),/0 = bodyweight/);
  const splitSet=card(splitIndex).locator('.live-set').first();await splitSet.locator('[data-field=rpe]').fill('6');await splitSet.locator('[data-field=weight]').fill('0');await splitSet.locator('.set-check').click();
  await page.reload();await page.evaluate(()=>go('train'));await expand(splitIndex);assert.equal(await card(splitIndex).locator('[data-field=weight]').first().inputValue(),'0');assert.equal(await page.evaluate(i=>LHRFLive.get().entries[i+'_0'].weight,splitIndex),0);
  await page.click('#liveFinish');await page.click('#finishAndSave');assert.equal(await page.locator('#liveFeedbackDialog').count(),0);
  const bodyweightState=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);assert.equal(bodyweightState.sets.at(-1).weight,0);assert.equal(bodyweightState.sets.at(-1).exercise,'Split squat');assert.deepEqual(bodyweightState.sets.slice(0,state.sets.length),state.sets);assert.deepEqual(bodyweightState.reviewedProgramme,state.reviewedProgramme);assert.deepEqual(errors,[]);
  // Today starts with the training cards; utilities and week/history heading sit below Upcoming.
  await page.evaluate(()=>go('today'));
  assert.ok(await page.evaluate(()=>!!(document.querySelector('#upcomingWeeks').compareDocumentPosition(document.querySelector('#today .training-quick-actions'))&Node.DOCUMENT_POSITION_FOLLOWING)));
  assert.ok(await page.evaluate(()=>!!(document.querySelector('#dayCarousel').compareDocumentPosition(document.querySelector('#thisWeekCarousel .day-heading'))&Node.DOCUMENT_POSITION_FOLLOWING)));
  await page.evaluate(()=>go('plan'));
  assert.equal(await page.locator('#planDashLoadHeading').innerText(),'Planned volume and intensity');
  assert.match(await page.locator('#planDashLegend').innerText(),/Peak main-lift target RPE/);assert.doesNotMatch(await page.locator('#planDashLegend').innerText(),/%1RM/);
  const orange=page.locator('#planDashChart path[stroke="#ef9a70"]');assert.ok((await orange.getAttribute('d')).length>10);
  const expectedPeaks=await page.evaluate(()=>data.reviewedProgramme.weeks.map(w=>Math.max(0,...w.sessions.flatMap(s=>s.ex.filter(e=>['primary','secondary'].includes(e[5]?.category)&&e[1]>0).map(e=>e[4])))));
  const graphValues=await page.locator('#planDashChart details').textContent();for(let i=0;i<expectedPeaks.length;i++)if(expectedPeaks[i])assert.match(graphValues,new RegExp('Week '+(i+1)+' · [0-9]+ reps · peak target RPE '+expectedPeaks[i].toFixed(1).replace('.','\\.')));
  assert.equal(expectedPeaks[11],9);assert.deepEqual(bodyweightState.reviewedProgramme,state.reviewedProgramme);assert.deepEqual(errors,[]);
  const planBefore=await page.evaluate(k=>localStorage.getItem(k),mainKey),draftBeforePlan=await page.evaluate(k=>localStorage.getItem(k),sessionKey);
  assert.equal(await page.locator('#planCycleOverview .programme-volume-bar').count(),13);
  assert.equal(await page.locator('#planDashPhases button[data-phase=deload]').count(),2);
  assert.match(await page.locator('#planPhaseSummary').innerText(),/Next deload · Week 4 · 21 Dec–27 Dec/);assert.match(await page.locator('#planPhaseSummary').innerText(),/Sat,? 27 Feb 2027/);
  assert.ok(await page.evaluate(()=>!!(document.querySelector('#planCycleOverview').compareDocumentPosition(document.querySelector('#planDashSelect'))&Node.DOCUMENT_POSITION_FOLLOWING)));
  for(const [week,kind,date]of [[4,'deload','21 Dec–27 Dec'],[8,'deload','18 Jan–24 Jan'],[12,'taper','15 Feb–21 Feb'],[13,'meet','22 Feb–28 Feb']]){
   await page.locator('#planDashPhases button[data-week="'+week+'"]').click();
   assert.equal(await page.locator('#planDashSelect').inputValue(),String(week));assert.match(await page.locator('#planChosenPhase').innerText(),new RegExp(date));
   assert.equal(await page.locator('#planDashChart rect[data-week="'+week+'"]').getAttribute('data-phase'),kind);
  }
  assert.equal(await page.locator('#planDashChart rect[data-week="4"]').getAttribute('fill'),'#8994a8');
  assert.ok(Number(await page.locator('#planDashChart rect[data-week="4"]').getAttribute('height'))<Number(await page.locator('#planDashChart rect[data-week="3"]').getAttribute('height')));
  await page.setViewportSize({width:320,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Plan fits a narrow Pixel viewport');await page.setViewportSize({width:393,height:851});
  await page.locator('#planDashPhases button[data-week="3"]').click();
  await page.evaluate(()=>scrollTo(0,0));
  const overviewBox=await page.locator('#planDashLegend').boundingBox();assert.ok(overviewBox.y+overviewBox.height<851-82,'Phases and graph are visible above the Pixel navigation');
  fs.mkdirSync(path.join(__dirname,'../docs/ux-115'),{recursive:true});await page.screenshot({path:path.join(__dirname,'../docs/ux-115/programme-overview-'+(competition?'competition':'pixel')+'.png'),fullPage:false});

  assert.equal(await page.evaluate(k=>localStorage.getItem(k),mainKey),planBefore);assert.equal(await page.evaluate(k=>localStorage.getItem(k),sessionKey),draftBeforePlan);
  await ctx.setOffline(true);await page.reload();await page.evaluate(()=>go('plan'));assert.equal(await page.locator('#planCycleOverview .programme-volume-bar').count(),13);assert.match(await page.locator('#planPhaseSummary').innerText(),/21 Dec–27 Dec/);assert.equal(await page.evaluate(k=>localStorage.getItem(k),mainKey),planBefore);await ctx.setOffline(false);
  // Reproduce the Friday pushdown + hidden overhead-extension bug through the actual optional-extras controls.
  await page.clock.setFixedTime(new Date('2026-12-11T10:00:00Z'));
  const friday=await page.evaluate(()=>data.activeSchedule.find(s=>s.name==='Bench · second main'));assert.ok(friday);
  await page.evaluate(id=>openWorkout(id),friday.id);await page.click('#previewStart');
  const pushdownIndex=friday.ex.findIndex(e=>e[0]==='Triceps pushdown');assert.ok(pushdownIndex>=0);await expand(pushdownIndex);
  const pushdown=card(pushdownIndex).locator('.live-set').first();await pushdown.locator('[data-field=weight]').fill('20');await pushdown.locator('[data-field=rpe]').fill('7');await pushdown.locator('.set-check').click();
  const recordedBeforeExtra=await page.evaluate(()=>LHRFLive.get().entries),originalExtraCount=await page.evaluate(()=>LHRFLive.get().ex.length);
  await page.locator('#trainingExtras').evaluate(el=>el.open=true);await page.locator('#liveExtraChoice').selectOption('Overhead triceps extension');
  await page.evaluate(k=>{window.flexOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw Error('Injected extra failure');return window.flexOriginalSet.call(this,key,value)}},sessionKey);
  await page.click('#liveAddExtra');await page.getByText('The optional exercise addition could not be saved. Your original workout is kept.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>LHRFLive.get().ex.length),originalExtraCount);
  await page.evaluate(()=>{Storage.prototype.setItem=window.flexOriginalSet});await page.click('#liveAddExtra');
  const extensionIndex=originalExtraCount;assert.equal(await card(extensionIndex).isVisible(),true);assert.notEqual(await card(extensionIndex).getAttribute('open'),null);assert.deepEqual(await page.evaluate(()=>LHRFLive.get().entries),recordedBeforeExtra);
  await page.locator('#trainingExtras').evaluate(el=>el.open=true);await page.locator('#liveExtraChoice').selectOption('Overhead triceps extension');await page.click('#liveAddExtra');assert.equal(await page.evaluate(()=>LHRFLive.get().ex.length),originalExtraCount+1);assert.equal(await card(extensionIndex).isVisible(),true);
  // Existing older drafts with the untyped optional metadata are also revealed without changing their logged entries.
  await page.evaluate(({key,index})=>{const draft=JSON.parse(localStorage.getItem(key));draft.ex[index][5]={role:'optional',category:'optional',optional:true};localStorage.setItem(key,JSON.stringify(draft))},{key:sessionKey,index:extensionIndex});
  await page.reload();await page.evaluate(()=>go('train'));assert.equal(await card(extensionIndex).isVisible(),true);
  await page.locator('#trainingExtras').evaluate(el=>el.open=true);await page.locator('#liveExtraChoice').selectOption('Overhead triceps extension');await page.click('#liveAddExtra');assert.equal(await page.evaluate(()=>LHRFLive.get().ex.length),originalExtraCount+1);assert.deepEqual(await page.evaluate(()=>LHRFLive.get().entries),recordedBeforeExtra);
  await card(extensionIndex).getByRole('button',{name:'Remove added optional Overhead triceps extension',exact:true}).click();
  await page.locator('#trainingExtras').evaluate(el=>el.open=true);await page.locator('#liveExtraChoice').selectOption('Overhead triceps extension');await page.click('#liveAddExtra');
  const replacementIndex=originalExtraCount+1;assert.equal(await card(extensionIndex).count(),0);assert.equal(await card(replacementIndex).isVisible(),true);
  const extension=card(replacementIndex).locator('.live-set').first();await extension.locator('[data-field=weight]').fill('12.5');await extension.locator('[data-field=rpe]').fill('7');await extension.locator('.set-check').click();
  await page.reload();await page.evaluate(()=>go('train'));assert.equal(await card(replacementIndex).isVisible(),true);
  await page.click('#liveFinish');await page.click('#finishAndSave');
  const extensionState=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);assert.equal(extensionState.sets.at(-1).exerciseId,'overhead-triceps-extension');assert.equal(extensionState.sets.at(-1).weight,12.5);assert.equal(extensionState.sets.at(-1).optional,true);assert.deepEqual(extensionState.sets.slice(0,bodyweightState.sets.length),bodyweightState.sets);assert.deepEqual(errors,[]);
  await page.evaluate(({key,inventory})=>{const old={id:'legacy-curls',day:'Fri',name:'Legacy optional curls',component:'strength',sourceProgrammeWeek:2,started:'2026-12-11T07:00:00Z',ex:[['Triceps pushdown',2,12,0,7,{...LHRFExercises.identity('Triceps pushdown',inventory),role:'accessory'}],['Biceps curl',2,12,0,7,{role:'optional',category:'optional',optional:true,manualExtra:true}]],entries:{'0_0':{weight:20,reps:12,rpe:7,done:true},'0_1':{weight:20,reps:12,rpe:7,done:true},'1_0':{weight:9,reps:12,rpe:6,done:false}}};localStorage.setItem(key,JSON.stringify(old))},{key:sessionKey,inventory});
  await page.reload();await page.evaluate(()=>go('train'));await expand(1);assert.equal(await card(1).locator('[data-field=weight]').first().inputValue(),'9');
  await card(1).locator('.set-check').first().click();assert.equal(await page.evaluate(()=>LHRFLive.get().entries['1_0'].done),true);assert.equal(await page.evaluate(()=>LHRFLive.get().entries['1_0'].weight),9);
  await page.reload();await page.evaluate(()=>go('train'));await page.click('#liveFinish');await page.click('#finishAndSave');
  const curls=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);assert.equal(curls.sets.at(-1).exercise,'Biceps curl');assert.equal(curls.sets.at(-1).weight,9);assert.equal(curls.sets.at(-1).rpe,6);assert.deepEqual(curls.sets.slice(0,extensionState.sets.length),extensionState.sets);assert.deepEqual(errors,[]);
  // Already-imported Garmin records complete today's run directly, offline, without touching bench.
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await page.evaluate(k=>{
   const state=JSON.parse(localStorage.getItem(k));state.activeCustomWeek=3;state.activeSchedule=state.reviewedProgramme.weeks.find(w=>w.week===3).sessions;
   const bench=state.activeSchedule.find(s=>s.day.toLowerCase().startsWith('tue')&&s.ex?.length);
   state.completedWorkouts.push({id:bench.id,name:bench.name,day:bench.day,week:3,date:'2026-12-15T08:00:00Z',completedSets:9,prescription:{ex:bench.ex,runs:[]}});
   state.runs.push({source:'garmin-personal',sourceActivityId:'99999',date:'2026-12-15T09:00:00.000Z',name:'Synthetic Garmin run',km:3.2,min:20.5,avgHr:141,splits:[{km:1,min:6.2}],notes:'Keep actual activity'});
   localStorage.setItem(k,JSON.stringify(state));
  },mainKey);
  await page.reload();await page.evaluate(()=>go('today'));await ctx.setOffline(true);
  const priorLink=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);
  const todayRun=page.locator('.day-slide.is-current .day-workout').filter({has:page.getByRole('button',{name:/^Link imported run to /})});
  await todayRun.getByRole('button',{name:/^Link imported run to /}).click();
  assert.match(await page.locator('#linkImportedRunDialog').innerText(),/2026-12-15.*3.20 km.*20:30.*same day/);
  await page.locator('#linkImportedRunDialog').getByRole('button',{name:'Cancel',exact:true}).click();assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),priorLink);
  await todayRun.getByRole('button',{name:/^Preview workout /}).click();await page.click('#previewLinkImportedRun');await page.locator('#linkImportedRunDialog').getByRole('button',{name:'Cancel',exact:true}).click();await page.click('#previewClose');
  await todayRun.getByRole('button',{name:/^Link imported run to /}).click();
  await page.evaluate(()=>{window.linkOriginalGet=LHRFLive.get;LHRFLive.get=()=>({id:'synthetic-active-guard'})});
  await page.locator('#linkImportedRunDialog').getByRole('button',{name:'Link and complete run',exact:true}).first().click();assert.match(await page.locator('#linkImportedRunDialog [role=status]').innerText(),/active workout/);assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),priorLink);await page.evaluate(()=>{LHRFLive.get=window.linkOriginalGet});
  await page.evaluate(k=>{window.linkOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw Error('Injected link save failure');return window.linkOriginalSet.call(this,key,value)}},mainKey);
  await page.locator('#linkImportedRunDialog').getByRole('button',{name:'Link and complete run',exact:true}).last().click();
  assert.match(await page.locator('#linkImportedRunDialog [role=status]').innerText(),/Could not save/);assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),priorLink);
  await page.evaluate(()=>{Storage.prototype.setItem=window.linkOriginalSet});await page.locator('#linkImportedRunDialog').getByRole('button',{name:'Link and complete run',exact:true}).first().click();
  await page.locator('#linkImportedRunDialog').waitFor({state:'detached'});
  const linkedRun=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey);assert.equal(linkedRun.runs.length,priorLink.runs.length);assert.equal(linkedRun.runs.at(-1).sessionId!==undefined,true);assert.equal(linkedRun.runs.at(-1).date,priorLink.runs.at(-1).date);assert.deepEqual(linkedRun.runs.at(-1).splits,priorLink.runs.at(-1).splits);
  assert.deepEqual(linkedRun.completedWorkouts.slice(0,priorLink.completedWorkouts.length),priorLink.completedWorkouts);for(const k of ['sets','customRoadmap','activeSchedule','equipmentInventory'])assert.deepEqual(linkedRun[k],priorLink[k]);
  assert.match(await page.locator('.day-slide.is-current').innerText(),/Completed/);await page.reload();assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),linkedRun);assert.deepEqual(errors,[]);
  // RPE-only optional deadlift fives get a read-only reference from this workout's actual main single.
  await page.clock.setFixedTime(new Date('2026-12-17T10:00:00Z'));
  await page.evaluate(({mainKey,sessionKey})=>{
   const state=JSON.parse(localStorage.getItem(mainKey)),session=state.reviewedProgramme.weeks.find(w=>w.week===3).sessions.find(s=>s.day==='Thu');
   const draft={...session,component:'strength',sourceProgrammeWeek:3,started:'2026-12-17T07:00:00Z',entries:{'0_0':{weight:200,reps:1,rpe:8,done:true},'1_0':{weight:180,reps:5,rpe:7,done:false,weightEdited:true}}};localStorage.setItem(sessionKey,JSON.stringify(draft));
  },{mainKey,sessionKey});
  await page.reload();await page.evaluate(()=>go('train'));await expand(1);
  const beforeReference=await page.evaluate(k=>localStorage.getItem(k),sessionKey);
  assert.match(await card(1).locator('.top-set-reference').innerText(),/172.5 kg for 5 reps @ RPE 7.*200 kg × 1 @ RPE 8/);
  assert.equal(await card(1).locator('.training-prescription strong').first().innerText(),'172.5');assert.equal(await card(1).locator('[data-field=weight]').inputValue(),'180');
  await expand(2);assert.match(await card(2).locator('.top-set-reference').innerText(),/172.5 kg/);assert.equal(await card(2).locator('[data-field=weight]').inputValue(),'');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),sessionKey),beforeReference);
  await expand(0);await card(0).locator('[data-field=weight]').fill('210');assert.equal(await page.locator('.top-set-reference').count(),0);assert.equal(await card(1).locator('.training-prescription strong').first().textContent(),'By RPE');
  await card(0).locator('.set-check').click();await expand(1);assert.match(await card(1).locator('.top-set-reference').innerText(),/182.5 kg.*210 kg × 1 @ RPE 8/);assert.equal(await card(1).locator('[data-field=weight]').inputValue(),'180');
  const afterTop=await page.evaluate(()=>LHRFLive.get());assert.equal(afterTop.ex[1][2],5);assert.equal(afterTop.ex[2][2],5);assert.equal(afterTop.ex[1][3],0);assert.equal(afterTop.ex[2][3],0);
  await page.setViewportSize({width:320,height:844});assert.ok(await card(1).locator('.training-prescription').evaluate(e=>e.scrollWidth<=e.clientWidth+2));await page.setViewportSize({width:393,height:851});
  await ctx.setOffline(true);await page.reload();await page.evaluate(()=>go('train'));await expand(1);assert.match(await card(1).locator('.top-set-reference').innerText(),/182.5 kg/);assert.equal(await card(1).locator('[data-field=weight]').inputValue(),'180');assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),linkedRun);assert.deepEqual(errors,[]);
  // Reproduce a fully filled 80 kg x 8 set rejected for RPE 12: explain the actual error and preserve all input.
  await expand(1);const validationRow=card(1).locator('.live-set').first();
  for(const [weight,reps,rpe,message,focus] of [
   ['80','8','12','RPE must be between 1 and 10.','rpe'],
   ['80','8','0','RPE must be between 1 and 10.','rpe'],
   ['80','8','','Enter your RPE (1–10).','rpe'],
   ['','8','7','Enter a weight greater than 0 kg.','weight'],
   ['80','0','7','Enter reps or seconds greater than 0.','reps']]){
   for(const [field,value] of Object.entries({weight,reps,rpe}))await validationRow.locator('[data-field='+field+']').fill(value);
   const draftBefore=await page.evaluate(()=>JSON.stringify(LHRFLive.get()));
   let dialogText;page.once('dialog',async d=>{dialogText=d.message();await d.accept()});await validationRow.locator('.set-check').click();
   assert.equal(dialogText,message+' Your set has not been logged.');assert.equal(await page.evaluate(()=>JSON.stringify(LHRFLive.get())),draftBefore);
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.field),focus);
   for(const [field,value] of Object.entries({weight,reps,rpe}))assert.equal(await validationRow.locator('[data-field='+field+']').inputValue(),value);
  }
  await validationRow.locator('[data-field=reps]').fill('8');await validationRow.locator('[data-field=rpe]').fill('7');await validationRow.locator('.set-check').click();
  assert.equal(await page.evaluate(()=>LHRFLive.get().entries['1_0'].done),true);
  await page.reload();await page.evaluate(()=>go('train'));
  const savedValidation=await page.evaluate(()=>LHRFLive.get().entries['1_0']);assert.equal(savedValidation.weight,80);assert.equal(savedValidation.reps,8);assert.equal(savedValidation.rpe,7);assert.equal(savedValidation.done,true);
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),mainKey),linkedRun);assert.deepEqual(errors,[]);
  await ctx.close();
 }
 console.log('PASS Pixel normal and competition stores: partial exercise swaps, completed-set identity, failed writes, optional sets, offline reload, independent dated runs and lifting, resumed drafts, programme/history/Garmin/settings preserved.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
