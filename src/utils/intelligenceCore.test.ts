import test from 'node:test';
import assert from 'node:assert/strict';
import {readMemory,rankBrief} from './intelligence';
import {activeBrief,allowShieldSender,canDismissPromo,filterBrief,mergeShieldLog,openBrief,priorityOf} from './solicitationShield';
import {sanitizeParsedGeminiPayload} from './kintoAIBridge';
import type {NativeNotification} from './nativeBridge';

const now=Date.now();
const pro={...readMemory('{}'),shieldMode:'pro' as const};
const alert=(text:string,extra:Partial<NativeNotification>={}):NativeNotification=>({
  packageName:'test.app',appLabel:'Test',title:'',text,id:'key',revision:1,postedAt:now,...extra,
});

test('Pro admits legitimate alerts before inference and ranks the full listener before limiting the Brief',()=>{
  const call=alert('Missed call',{id:'missed',postedAt:now-600_000});
  const entries=[...Array.from({length:45},(_,id)=>alert('Connected',{id:String(id)})),call,
    alert('New face at front door',{id:'door'}),alert('Checking in',{category:'msg',id:'chat'})];
  const {eligible,review}=filterBrief(entries,pro);
  assert.equal(eligible.length,48);
  assert.deepEqual(review.map(n=>n.id),['chat']);
  const {items,smartSliceAction}=activeBrief(eligible,now);
  assert.equal(items.length,12);
  assert.deepEqual(items.slice(0,3).map(n=>n.id),['door','missed','chat']);
  assert.equal(smartSliceAction.payload,'door');
  assert.equal(rankBrief(items,[],now).priority[0].notificationRevision,1);
  assert.equal(activeBrief([entries[0]],now).smartSliceAction,openBrief);
});

test('Routine updates and invalid model output cannot take the urgent slot',()=>{
  const empty=sanitizeParsedGeminiPayload({},{text:'',source:'notification'});
  assert.equal(empty.classification,'GENERAL');
  assert.equal(activeBrief([alert('Update',{analysis:empty})],now).smartSliceAction,openBrief);
  const analysis={...empty,classification:'URGENT_REPLY' as const,priorityScore:99};
  assert.equal(priorityOf(alert('Connected',{analysis}),now).score,10);
  assert.equal(activeBrief([alert('Missed call',{canOpen:false})],now).smartSliceAction,openBrief);
  assert.equal(activeBrief([alert('Missed call',{postedAt:now-86400001})],now).smartSliceAction,openBrief);
});

test('A footer does not swallow verification codes, financial alerts or security events',()=>{
  const list=['Verification code 001234','Security alert','Payment received'].map((s,i)=>alert(s+'. Reply STOP to opt out',{id:String(i)}));
  const {eligible,blocked,review}=filterBrief(list,pro);
  assert.equal(blocked.length+review.length,0);
  assert.equal(activeBrief(eligible,now).smartSliceAction.payload,'001234');
  assert.deepEqual(eligible.map(n=>priorityOf(n,now).score),[100,100,70]);
});

test('Reposts update one audit row, sender exception does not allow the rest of the package',()=>{
  const one=alert('25% off',{senderKey:'a'.repeat(64),firstSeen:now});
  const other={...one,id:'other',senderKey:'b'.repeat(64)};
  const first=filterBrief([one,other],pro).blocked;
  const log=mergeShieldLog(first,filterBrief([{...one,postedAt:now+1,revision:2}],pro).blocked);
  assert.equal(log.length,2);
  assert.equal(log[0].postedAt,now+1);
  const prefs=readMemory(JSON.stringify(allowShieldSender({...pro,shieldedEntries:log},log[0])));
  assert.equal(prefs.shieldedEntries.length,1);
  assert.deepEqual(filterBrief([one,other],prefs).eligible.map(n=>n.id),['key']);
  assert.equal(prefs.shieldAllowed.length,0);
  assert.equal(filterBrief([{...one,firstSeen:now+2}],pro).blocked[0].key===log[0].key,false);
});

test('Android dismissal requires explicit opt-in, two signals and a fresh clearable revision',()=>{
  const n=alert('50% off. Reply STOP to opt out',{clearable:true,senderKey:'d'.repeat(64)});
  const on={...pro,dismissPromosSince:now-1000};
  assert.equal(canDismissPromo(n,pro,now),false);
  assert.equal(canDismissPromo(n,on,now),true);
  assert.equal(canDismissPromo(n,on,now+61_000),false);
  assert.equal(canDismissPromo(n,{...on,shieldAllowed:[n.packageName]},now),false);
  assert.equal(canDismissPromo(n,allowShieldSender(on,filterBrief([n],on).blocked[0]),now),false);
  for (const patch of [{postedAt:now-2000},{text:'50% off'},{text:'Reply STOP to opt out'},
    {text:'OTP 123456 '+n.text},{text:'Payment received '+n.text},{clearable:false},{category:'alarm'}])
    assert.equal(canDismissPromo({...n,...patch},on,now),false);
});
