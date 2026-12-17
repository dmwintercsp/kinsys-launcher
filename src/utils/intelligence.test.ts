import test from 'node:test';
import assert from 'node:assert/strict';
import {INSTALLED_APPS} from '../data/apps';
import {predict,readMemory,recordLaunch,rankBrief,type Launch} from './intelligence';
import {resolvePinnedAnchors} from './auraOrbital';
import {DEFAULT_LAUNCHER_CONFIG} from '../data/apps';

const now = new Date(2026,11,17,8,0).getTime();
const minute = 60000;
const day = 1440 * minute;
const [first,second,third] = INSTALLED_APPS;
const initial = readMemory('{}',now);
const event = (pkg:string, age:number, playing=false):Launch => ({pkg,at:now-age,playing});

test('cold start and single-day repeats do not manufacture suggestions',()=>{
  const data = [0,1,2].map(i=>event(first.packageName,(60-i)*minute));
  assert.deepEqual(predict(initial,INSTALLED_APPS,false,now),[]);
  assert.deepEqual(predict({...initial,history:data},INSTALLED_APPS,false,now),[]);
});

test('app sequences can be learned, expire after the session, and respect hidden apps',()=>{
  const history = [event(first.packageName,70*minute),event(second.packageName,69*minute),
    event(first.packageName,32*minute),event(second.packageName,31*minute),event(first.packageName,minute)];
  const memory = {...initial,history};
  const suggestions = predict(memory, INSTALLED_APPS,false,now);
  assert.deepEqual(suggestions.map(s=>s.app.id),[second.id]);
  assert.match(suggestions[0].reason,/Often after/);
  assert.deepEqual(predict(memory,INSTALLED_APPS,false,now+16*minute),[]);
  assert.deepEqual(predict({...memory,hidden:[second.packageName]},INSTALLED_APPS,false,now),[]);
  assert.deepEqual(predict({...memory,learning:false},INSTALLED_APPS,false,now),[]);
  assert.deepEqual(predict(memory,[first],false,now),[]);
});
test('time and media change ranking and learned choices only fill automatic anchor slots',()=>{
  const history = [3,2,1].flatMap(i=>[event(first.packageName,i*day+8*60*minute),
    event(second.packageName,i*day+6*60*minute,true),event(third.packageName,i*day)]);
  const memory = {...initial,history};
  const suggestions = predict(memory,INSTALLED_APPS,true,now);
  assert.equal(suggestions[0].app.id,third.id);
  assert.equal(suggestions[1].app.id,second.id);
  assert.match(suggestions[1].reason,/playback/);
  const pins = {...DEFAULT_LAUNCHER_CONFIG,ring1AppIds:[first.id]};
  assert.deepEqual(resolvePinnedAnchors(pins,INSTALLED_APPS,2,[third.id]).map(a=>a.app.id),[first.id,third.id]);
  assert.deepEqual(resolvePinnedAnchors({...pins,auraPins:[]},INSTALLED_APPS,4,[third.id]),[]);
});
test('history skips rapid repeats and paused learning, bounds storage, prunes old records and strips extra fields',()=>{
  const once = recordLaunch(initial,first.packageName,true,now);
  assert.equal(recordLaunch(once,first.packageName,false,now+3000),once);
  assert.equal(recordLaunch({...once,learning:false},second.packageName,true,now).history.length,1);
  const raw = {history:[event(first.packageName,30*day),{...event(second.packageName,0),extra:true},{}]};
  assert.deepEqual(readMemory(JSON.stringify(raw),now).history,[event(second.packageName,0)]);
  assert.equal(readMemory(JSON.stringify({history:Array(500).fill(event(first.packageName,0))}),now).history.length,480);
  assert.deepEqual(readMemory('broken'),initial);
});
test('brief rejects hidden revisions and preserves exact notification routing without a model',()=>{
  const empty = {id:'test-key',packageName:first.packageName,appLabel:first.label,title:'',text:'',postedAt:now};
  const {priority} = rankBrief([{...empty,revision:1,hidden:true},{...empty,revision:2}],[]);
  assert.equal(priority.length,1);
  assert.equal(priority[0].notificationId,empty.id);
  assert.equal(priority[0].sourcePackage,first.packageName);
  assert.equal(priority[0].classification,undefined);
});
