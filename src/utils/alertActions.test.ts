import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveOrbDrag,resolveContextSatellites,buildAuraDropTargets} from './auraOrbital';
import {rankBrief,readMemory} from './intelligence';
import {readReview} from './nanoReview';
import {activeBrief,mergeShieldLog,readShield,allowShieldSender} from './solicitationShield';
import type {NativeNotification} from './nativeBridge';

const n:NativeNotification={id:'id',title:'Shipment',text:'Out for delivery',postedAt:100,appLabel:'Test',packageName:'test.pkg',revision:4,canOpen:false,
  links:[{label:'View details',index:0},{label:'Track package',index:3}]};
test('AURA preserves the package action and revision from ranking through drop and Arc',()=>{
  const {priority}=rankBrief([n],[],101);
  const targets=buildAuraDropTargets([],resolveContextSatellites([],[],1,priority));
  assert.equal(targets[0].notificationRevision,4);
  assert.equal(targets[0].linkIndex,3);
  assert.equal(targets[0].actionPill,'Track package');
  assert.equal(targets[0].subtitle,'Shipment');
  assert.equal(activeBrief([n],101).smartSliceAction.linkIndex,3);
});
test('off-center grab selects the icon under the thumb and returning cancels',()=>{
  const {priority}=rankBrief([n],[],101);
  const targets=buildAuraDropTargets([],resolveContextSatellites([],[],1,priority));
  const t=targets[0];
  assert.equal(resolveOrbDrag({x:0,y:t.y+54},t,targets).target,t);
  assert.equal(resolveOrbDrag({x:0,y:0},{x:0,y:0},targets).target,null);
});
test('Nano can only nominate a real action and a code keeps precedence',()=>{
  const analysis=readReview('GENERAL 3',n);
  assert.equal(analysis.suggestedLink,3);
  assert.throws(()=>readReview('GENERAL 14',n));
  const item=rankBrief([{...n,text:'Your OTP 012345',analysis}],[],101).priority[0];
  assert.equal(item.actionLabel,'Copy OTP');
  assert.equal(item.linkIndex,undefined);
});
test('native dismissal and brief log coalesce and respect sender exceptions',()=>{
  const row={key:'01234567',packageName:n.packageName,appLabel:n.appLabel,reason:'FREE_KEYWORD' as const,postedAt:100,senderKey:'a'.repeat(64)};
  const memory=readMemory(JSON.stringify({shadeOffers:true,shieldedEntries:[row]}));
  assert.equal(memory.shadeOffers,true);
  const logged=mergeShieldLog(memory.shieldedEntries,[{...row,dismissed:true}]);
  assert.equal(logged.length,1);
  assert.equal(logged[0].dismissed,true);
  assert.deepEqual(readShield({...allowShieldSender(memory,row),shieldedEntries:logged}).shieldedEntries,[]);
});
