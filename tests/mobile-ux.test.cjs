const {test}=require('node:test'),assert=require('node:assert/strict');const ux=require('../src/mobile-ux.js');
test('weekly completion requires every strength/run component in the correct programme week',()=>{const state={customRoadmap:{startDate:'2026-10-27'},activeCustomWeek:2,activeSchedule:[{id:'bench'},{id:'run'}],completedWorkouts:[{id:'bench',week:2},{id:'run',week:1}]};assert.equal(ux.weekComplete(state),false);state.completedWorkouts.push({id:'run',week:2,source:'garmin-personal'});assert.equal(ux.weekComplete(state),true);assert.equal(ux.weekComplete({...state,activeSchedule:[]}),false);assert.notEqual(ux.weekKey(state),ux.weekKey({...state,activeCustomWeek:3}));assert.notEqual(ux.weekKey(state),ux.weekKey({...state,customRoadmap:{startDate:'2026-12-01'}}))});
test('comparable lookup uses earlier actual dates regardless of programme week, session id or day',()=>{const live={id:'new',day:'Friday',started:'2026-11-05',sourceProgrammeWeek:1,ex:[['Bench press',3,5,100,7,{role:'top',loadType:'external-kg'}]]};const row={id:'old',day:'Monday',week:40,date:'2026-10-29',sets:[{exercise:'Bench press',role:'top',loadType:'external-kg',weight:97.5,reps:4,rpe:8}],runs:[]};assert.equal(ux.comparable({},live,[row]),row);assert.equal(ux.comparable({},live,[{...row,date:'2026-11-06'}]),null);assert.equal(ux.comparable({},live,[{...row,sets:[{...row.sets[0],loadType:'per-hand-kg'}]}]),null)});

test('the opening programme week cannot label legacy undated work as last week',()=>{assert.equal(ux.comparable({activeCustomWeek:1},{id:'bench',name:'Bench',day:'Friday',ex:[['Bench',3,5,100,7]]},[{name:'Bench',sets:[{exercise:'Bench',weight:90}],runs:[]}]),null)});

test('phase overview uses saved snapshot phases and dates without changing the programme',()=>{
 const plans=require('../src/personal-sbd-2027').snapshots(),c={startDate:'2026-11-30',cataloguePlans:plans},before=JSON.stringify(c);
 const phases=Array.from({length:13},(_,i)=>ux.programmePhase(c,i+1));
 assert.deepEqual(phases.map(p=>p.kind),['volume','volume','volume','deload','volume','strength','strength','deload','peaking','peaking','peaking','taper','meet']);
 assert.equal(phases[3].date,'2026-12-21');assert.equal(phases[7].date,'2027-01-18');assert.equal(phases[11].label,'Final singles');assert.equal(phases[11].raw,'Final heavy singles');assert.equal(phases[12].label,'Meet week');assert.equal(JSON.stringify(c),before);
});
test('phase labels align offset plans and leave unlabelled weeks neutral',()=>{
 const c={startDate:'2026-11-30',cataloguePlans:[{start:'2026-12-07',snapshot:{discipline:'strength',weeks:[{week:1,phase:'Strength'},{week:2,phase:'Lighter'}]}}]};
 assert.equal(ux.programmePhase(c,1).kind,'training');assert.equal(ux.programmePhase(c,2).kind,'strength');assert.equal(ux.programmePhase(c,3).kind,'deload');
 assert.equal(ux.programmePhase({startDate:'2026-11-30'},4).kind,'training');assert.equal(ux.programmePhase({startDate:'2026-11-30'},4,'Foundation',true).kind,'deload');
});
