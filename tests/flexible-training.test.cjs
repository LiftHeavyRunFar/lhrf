const {test}=require('node:test'),assert=require('node:assert/strict');
const api=require('../src/flexible-training'),registry=require('../src/exercise-registry'),history=require('../src/performance-history'),review=require('../src/training-review'),backup=require('../src/training-backup');
const inventory=require('./equipment-fixtures.cjs').fullInventory(),now='2026-12-08T10:00:00Z',options={registry,inventory,now};
const ex=(name,sets=3,optional=false)=>[name,sets,5,100,7,{...registry.identity(name,inventory),role:optional?'optional':'backoff',optional,benchRole:'volume',competition:true}];
const live=()=>({id:'planned-bench',started:now,ex:[ex('Competition bench',1),ex('Competition bench'),ex('Triceps pushdown',2)],entries:{'0_0':{weight:130,reps:5,rpe:7,done:true},'1_1':{weight:120,reps:5,rpe:7.5,done:true},'1_2':{weight:120,reps:5,rpe:8,done:false}}});
const state=()=>({onboardingComplete:true,athlete:{id:'synthetic'},settings:{keep:true},customRoadmap:{startDate:'2026-12-01',weeks:13},activeCustomWeek:2,activeSchedule:[{id:'planned-run'}],reviewedProgramme:{weeks:[{week:1,sessions:[{id:'old-schedule'}]}]},checkins:[],sets:[{exercise:'Bench',weight:130,reps:5,rpe:7}],runs:[{km:5.123,min:31.456,sourceActivityId:'garmin',splits:[{km:1,min:6}]}],completedWorkouts:[{id:'history'}]});
test('swapping remaining bench groups keeps completed bench sets, clears inherited load and records typed exercise identity',()=>{
 const original=live(),before=JSON.stringify(original),{next,index}=api.swap(original,1,'Overhead press',{...options,reason:'Athlete choice'});
 assert.equal(JSON.stringify(original),before);assert.equal(next.ex[0][0],'Competition bench');assert.equal(next.ex[1][1],1);assert.equal(next.entries['1_0'].originalSetNumber,2);assert.equal(next.entries['1_0'].weight,120);
 assert.equal(index,3);assert.equal(next.ex[index][0],'Overhead press');assert.equal(next.ex[index][1],2);assert.equal(next.ex[index][3],0);assert.equal(next.ex[index][5].exerciseId,'overhead-press');assert.equal(next.ex[index][5].benchRole,undefined);assert.equal(next.ex[index][5].competition,undefined);
 assert.equal(next.entries['1_2'],undefined);assert.deepEqual(next.originalPrescription.ex,original.ex);assert.equal(next.exerciseSubstitutions[0].originalEntries['1_2'].weight,120);assert.equal(next.ex[2][0],'Triceps pushdown');
});
test('all remaining same-exercise groups swap together; optional extras remain optional and completed rows never change',()=>{
 const original=live();original.entries={};original.ex.push(ex('Competition bench',1,true));original.ex[3][5].extraFor=0;const {next}=api.swap(original,0,'Dumbbell overhead press',options);
 assert.deepEqual(next.ex.map(e=>e[0]),['Dumbbell overhead press','Dumbbell overhead press','Triceps pushdown','Dumbbell overhead press']);assert.equal(next.ex[3][5].optional,true);assert.equal(next.ex[3][5].role,'optional');assert.equal(next.ex[3][5].extraFor,0);assert.equal(next.ex[0][5].loadType,'per-hand-kg');
 const complete=live();complete.ex=complete.ex.slice(0,1);assert.throws(()=>api.swap(complete,0,'Overhead press',options),/already recorded/);
 assert.throws(()=>api.swap(original,0,'Competition bench',options),/different/);assert.throws(()=>api.swap(original,0,'Imaginary',options),/list/);
 const noBar={...inventory,items:{...inventory.items,'straight-bar':'unavailable'}};assert.throws(()=>api.swap(original,0,'Overhead press',{...options,inventory:noBar}));
});
test('Sunday run is independently dated, precise, idempotent and never completes the programmed run or advances the programme',()=>{
 const original=state(),before=JSON.stringify(original),input={id:'unplanned-sunday',type:'run',date:'2026-12-06',km:'1',time:'6:30',notes:'Quick K'},next=api.append(original,input,options);
 assert.equal(JSON.stringify(original),before);assert.deepEqual(next.runs[0],original.runs[0]);assert.equal(next.runs[1].km,1);assert.equal(next.runs[1].min,6.5);assert.equal(next.runs[1].date.slice(0,10),'2026-12-06');assert.equal(next.runs[1].week,1);assert.equal(next.runs[1].rpe,null);
 assert.equal(next.completedWorkouts[1].adHoc,true);assert.equal(next.completedWorkouts[1].plannedSets,0);assert.equal(next.completedWorkouts[1].recordedAt,now);assert.notEqual(next.completedWorkouts[1].id,'planned-run');
 for(const k of ['sets','athlete','settings','customRoadmap','activeSchedule','activeCustomWeek','reviewedProgramme'])assert.deepEqual(next[k],original[k]);assert.deepEqual(api.append(next,input,options),next);
 assert.equal(review.history(next).filter(w=>w.id===input.id)[0].runs[0].km,1);
});
test('unplanned strength retains real identities, load conventions, optional effort and independent set numbers',()=>{
 const next=api.append(state(),{id:'unplanned-strength',type:'strength',date:'2026-12-07',checkins:[],sets:[{exercise:'Overhead press',weight:40,reps:5,rpe:7},{exercise:'Dumbbell overhead press',weight:20,reps:8,rpe:''},{exercise:'Overhead press',weight:42.5,reps:4,rpe:8},{exercise:'Plank',weight:0,reps:30}]},options);
 assert.deepEqual(next.sets.slice(1).map(s=>[s.exerciseId,s.set,s.loadType,s.rpe]),[['overhead-press',1,'external-kg',7],['dumbbell-overhead-press',1,'per-hand-kg',null],['overhead-press',2,'external-kg',8],['plank',1,'bodyweight',null]]);
 const row=next.sets[1],bench=ex('Bench');assert.equal(history.matches(bench,row),false);assert.equal(history.matches(ex('Overhead press'),row),true);assert.equal(history.references(next,{started:now,ex:[bench]},review.history({...next,sets:next.sets.slice(1)})).length,0);
});
test('invalid dates, missing duration, zero/invalid loads, repetitions and RPE are rejected before touching history',()=>{
 const s=state(),before=JSON.stringify(s),run={id:'unplanned-invalid',type:'run',date:'2026-12-06',km:1,time:'6:30'};
 for(const patch of [{date:'2026-12-09'},{date:'2026-02-30'},{date:'2026-99-99'},{km:0},{km:'nan'},{time:''},{time:'5:99'},{rpe:11}])assert.throws(()=>api.append(s,{...run,...patch},options));
 for(const row of [{exercise:'Bench',weight:0,reps:5},{exercise:'Bench',weight:40,reps:2.5},{exercise:'unknown',weight:40,reps:5},{exercise:'Overhead press',weight:40,reps:5,rpe:0}])assert.throws(()=>api.append(s,{...run,type:'strength',sets:[row]},options));assert.equal(JSON.stringify(s),before);
 assert.equal(api.today('2026-06-01T23:30:00Z'),'2026-06-02');assert.equal(api.duration('1:02:30'),62.5);assert.equal(api.duration('6.25'),6.25);
});
test('backup includes an unfinished unplanned entry without modifying or losing its exercise swap details',()=>{
 const draft={id:'unplanned-draft',date:'2026-12-06',type:'run',km:'1',time:''},swapped=api.swap(live(),1,'Overhead press',options).next;
 const storage={getItem:k=>k===api.DRAFT?JSON.stringify(draft):k==='lhrf_fresh_beta_live_v1114'?JSON.stringify(swapped):null};const result=backup.create(state(),{storage});assert.deepEqual(result._backup.deviceState[api.DRAFT],draft);assert.deepEqual(result._backup.deviceState.lhrf_fresh_beta_live_v1114,swapped);
});

test('same-day entries use the actual save time so a morning workout is never future evidence',()=>{
 const next=api.append(state(),{id:'unplanned-morning',type:'run',date:'2026-12-08',km:1,time:'6:30'},options);assert.equal(next.runs.at(-1).date,new Date(now).toISOString());assert.equal(next.completedWorkouts.at(-1).date,new Date(now).toISOString());
 const monday=api.append(state(),{id:'unplanned-monday',type:'run',date:'2026-12-07',km:1,time:'6:30'},{...options,now:'2026-12-07T07:00:00Z'});assert.equal(monday.runs.at(-1).week,2);
});

test('removing an accidental optional set preserves indices, original entries and every recorded set',()=>{
 const original=live();original.ex.push(ex('Competition bench',1,true));original.ex[3][5].extraFor=1;original.entries['3_0']={weight:90,reps:5,rpe:6,done:false};const before=JSON.stringify(original),{next,index}=api.removeOptional(original,3,options);
 assert.equal(JSON.stringify(original),before);assert.equal(index,1);assert.equal(next.ex[3][5].removedFromWorkout,true);assert.equal(next.ex[3][1],0);assert.equal(next.entries['3_0'],undefined);assert.deepEqual(next.entries['0_0'],original.entries['0_0']);assert.equal(next.removedOptionalExercises[0].entries['3_0'].weight,90);
 assert.throws(()=>api.removeOptional(original,0),/Only an added/);original.entries['3_0'].done=true;assert.throws(()=>api.removeOptional(original,3),/Recorded sets are kept/);
});

test('zero added load is valid for split squats and holds, persists as zero, and does not permit zero-loaded barbell lifts',()=>{
 for(const exercise of ['Split squat','Bulgarian split squat','Reverse lunge','Plank','Weighted plank']){
  const input={id:'unplanned-bodyweight',type:'strength',date:'2026-12-07',sets:[{exercise,weight:0,reps:30,rpe:6}]},next=api.append(state(),input,options),set=JSON.parse(JSON.stringify(next)).sets.at(-1);
  assert.equal(set.weight,0);assert.equal(set.exercise,exercise);assert.equal(history.suitable(set),true);assert.equal(registry.allowsZeroLoad(exercise),true);
 }
 for(const exercise of ['Bench','Competition deadlift','Dumbbell overhead press'])assert.throws(()=>api.append(state(),{id:'unplanned-zero',type:'strength',date:'2026-12-07',sets:[{exercise,weight:0,reps:5,rpe:7}]},options));
});

test('manual overhead extensions remain distinct from pushdowns; duplicates open the existing entry and removed extras can be added again',()=>{
 const original=live(),before=JSON.stringify(original),added=api.addExtra(original,'Overhead triceps extension',options);
 assert.equal(JSON.stringify(original),before);assert.equal(added.added,true);assert.equal(added.next.ex[added.index][5].exerciseId,'overhead-triceps-extension');assert.equal(api.isManualExtra(added.next.ex[added.index]),true);assert.deepEqual(added.next.entries,original.entries);
 const duplicate=api.addExtra(added.next,'Overhead triceps extension',options);assert.equal(duplicate.added,false);assert.equal(duplicate.index,added.index);assert.equal(duplicate.next.ex.length,added.next.ex.length);
 const removed=api.removeOptional(added.next,added.index,options).next,readded=api.addExtra(removed,'Overhead triceps extension',options);assert.equal(readded.added,true);assert.equal(readded.index,removed.ex.length);
 const legacy=live();legacy.ex.push(['Overhead triceps extension',2,12,0,7,{role:'optional',optional:true}]);assert.equal(api.isManualExtra(legacy.ex.at(-1)),true);assert.equal(api.addExtra(legacy,'Overhead triceps extension',options).index,3);
 for(const name of api.extraExercises){assert.ok(registry.resolve(name),name);assert.ok(registry.eligibility(name,inventory).eligible,name)}
});

test('old optional-menu labels can be logged without inventing a setup or converting the entered kilograms',()=>{
 for(const name of ['Biceps curl','Lateral raise','Calf raise']){assert.ok(registry.resolve(name));assert.equal(registry.eligibility(name,inventory).eligible,true)}
 assert.notEqual(registry.resolve('Biceps curl').id,registry.resolve('Cable biceps curl').id);
 const original=live();original.ex.push(['Biceps curl',2,12,0,7,{role:'optional',category:'optional',optional:true,manualExtra:true}]);original.entries['3_0']={weight:9,reps:12,rpe:6,done:false};const before=JSON.stringify(original),result=api.addExtra(original,'Biceps curl',options);
 assert.equal(result.added,false);assert.equal(result.index,3);assert.deepEqual(result.next.entries,original.entries);assert.equal(JSON.stringify(original),before);
});
