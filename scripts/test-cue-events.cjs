/* Node 22+ with native TypeScript stripping; pure event-data tests, no React or database. */
const assert = require('node:assert/strict');
const {cueSnapshot,changedCues} = require('../components/anim/cue-events.ts');
const event={tasks:[],twists:[],announcements:[],timeline:[],now:0};
const me={total:0,badges:[],submissions:[],spins:[],ticket:null,checked_in:false};
const initial=cueSnapshot(event,me,[]);
assert.deepEqual(changedCues(initial,cueSnapshot(event,me,[])),[]);
const nextEvent={...event,tasks:[{id:"a",status:"live"}],twists:[{id:"t",fired_at:"today"}],announcements:[{id:"news"}]};
const nextMe={...me,total:30,badges:[{key:"winner",variant:"gold"}],submissions:[{task_id:"a",status:"graded"}],spins:[{task_id:"a",theme:"retro"}],ticket:{id:"help1",status:"waiting"},checked_in:true};
const next=cueSnapshot(nextEvent,nextMe,["session1"]);
assert.deepEqual(changedCues(initial,next),["surprise","approved","mission","badge","session","announcement","theme","checkin","help","reward"]);
assert.deepEqual(changedCues(next,cueSnapshot(nextEvent,nextMe,["session1"])),[]);
const final=cueSnapshot({...nextEvent,tasks:[{id:"a",status:"closed"}]},{...nextMe,ticket:{id:"help1",status:"resolved"}},[]);
assert.deepEqual(changedCues(next,final),["closed","helped"]);
assert.deepEqual(changedCues(final,final),[]);
console.log("PASS: 12 live state transition cues, no duplicate on refresh, closed and resolved states.");
