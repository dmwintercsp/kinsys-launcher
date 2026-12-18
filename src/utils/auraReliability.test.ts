import test from 'node:test';
import assert from 'node:assert/strict';
import {findAlertAnswers, rankBrief, readMemory} from './intelligence';
import {filterBrief,priorityOf} from './solicitationShield';
import {readReview,reviewPrompt,nanoFailure} from './nanoReview';
import type {NativeNotification} from './nativeBridge';

const now=Date.now();
function alert(text:string,extra:Partial<NativeNotification>={}):NativeNotification {
  return {title:'',text,id:'one',packageName:'test.source',appLabel:'Source',postedAt:now,revision:3,...extra};
}
test('Engagement copy cannot claim an event, and Pro identifies the nudge offline',()=>{
  const n=alert('Your Comeback Starts Now 💪 It’s been about 2 months since your last check-in.');
  const prefs=readMemory('{}');
  assert.notEqual(priorityOf(n,now).category,'Calendar');
  assert.equal(filterBrief([n],prefs).eligible[0].proPreview,true);
  assert.equal(filterBrief([n],{...prefs,shieldMode:'pro'}).blocked[0].detail,'App engagement reminder');
  assert.equal(priorityOf(alert('Meeting starts now'),now).action?.label,'Open Event');
});
test('Time-sensitive activities age out of the Smart Slice and remain readable',()=>{
  for (const text of ['New face at front door','Meeting starts in 10 minutes']) {
    assert.ok(priorityOf(alert(text),now).action);
    const later=priorityOf(alert(text),now+2*3600000);
    assert.equal(later.action,null);
    assert.ok(later.score<priorityOf(alert('Can you call me?',{category:'msg'}),now).score);
  }
});
test('Live actions keep exact revisions, copy code labels and read-only fallback',()=>{
  const {priority}=rankBrief([alert('OTP 004252'),alert('Missed call',{id:'call',canOpen:false})],[],now);
  assert.equal(priority[0].actionLabel,'Copy OTP');
  assert.equal(priority[1].actionLabel,'Read alert');
  assert.equal(priority[1].notificationRevision,3);
  assert.equal(findAlertAnswers('Who called me?',priority)?.[0].id,'call');
  assert.deepEqual(findAlertAnswers('Any deliveries?',priority),[]);
  assert.deepEqual(findAlertAnswers('Which messages?', [{...priority[0],category:'Message',proPreview:true}]),[]);
  assert.equal(findAlertAnswers('How are you?',priority),null);
});
test('Nano uses bounded requests and accepts only recognized labels, never generated commands',()=>{
  const n=alert('a'.repeat(1500),{title:'b'.repeat(500)});
  assert.ok(reviewPrompt(n).length<1000);
  assert.equal(readReview('**Promo**',n).classification,'SHIELDED');
  assert.equal(readReview('Label: urgent.',n).priorityScore,90);
  assert.equal(readReview('{"classification":"DELIVERY","headline":"unsafe"}',n).headline,n.title.slice(0,72));
  assert.throws(()=>readReview('PROMO or GENERAL',n),/NANO_FORMAT/);
  assert.throws(()=>readReview('Launch this URL',n),/NANO_FORMAT/);
});
test('Diagnostics preserve code and stage without displaying model data',()=>{
  assert.match(nanoFailure(new Error('MLKIT 30 AICORE 7')),/Foreground access required.*30.*7/);
  assert.match(nanoFailure(new Error('NANO_FORMAT')),/unrecognized/);
  assert.doesNotMatch(nanoFailure(new Error('private sample')),/private sample/);
});
