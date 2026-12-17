import test from 'node:test';
import assert from 'node:assert/strict';
import {activeBrief,allowShieldApp,bindSmartSlice,classifySolicitation,extractCode,
  filterBrief,mergeShieldLog,openBrief} from './solicitationShield';
import {rankBrief, readMemory} from './intelligence';
import {sanitizeParsedGeminiPayload} from './kintoAIBridge';
import type {NativeNotification} from './nativeBridge';
import type {PieSlice} from '../types/launcher';

const now = Date.now();
const free = readMemory('{}');
const pro = {...free,shieldMode:'pro' as const};
function notice(text:string, patch:Partial<NativeNotification>={}):NativeNotification {
  return {text,postedAt:now,packageName:'test.source',revision:1,id:'test-key',
    appLabel:'Test',title:'',...patch};
}
const campaign = notice('Reply STOP to opt out', {id:'campaign'});
const outreach = notice('I came across your profile. Interested in a new role?');
const model = sanitizeParsedGeminiPayload({classification:'SHIELDED',shieldCategory:'Cold Outreach'},
  {source:'notification',text:''});
const semantic = notice('Could we compare notes?', {analysis:model,id:'model'});

test('Free detects explicit campaigns, opt-outs, promotions and carrier blasts',()=>{
  for (const text of ['STOP to opt out','20% off today','UNSUBSCRIBE','Election deadline. Donate $10',
    'Text JOIN to 12345','Wireless upgrade now','Chip in $25 today']) {
    assert.equal(classifySolicitation(notice(text)),'FREE_KEYWORD',text);
  }
  assert.equal(classifySolicitation(notice('Claim your deal',{title:'12345'})),'FREE_KEYWORD');
  assert.equal(classifySolicitation(notice('Your balance is due',{title:'12345'})),null);
});

test('Pro heuristic identifies recruiter, sales and social digests without a model',()=>{
  for (const n of [outreach,notice('We help teams cut costs. Do you have 15 minutes for a call?'),
    notice('Weekly digest of posts you may have missed'),notice('Would you consider an all-cash offer?')]) {
    assert.equal(classifySolicitation(n),'PRO_SEMANTIC');
  }
  assert.equal(classifySolicitation(notice('Can you call me after the meeting?')),null);
});
test('Free previews semantic results and Pro blocks both levels, including model-only intent',()=>{
  const input = [campaign,outreach,semantic,notice('Meeting starts in 10 minutes',{id:'meeting'})];
  const first = filterBrief(input,free);
  assert.equal(first.blocked.length,1);
  assert.equal(first.eligible.filter(n=>n.proPreview).length,2);
  assert.equal(rankBrief(first.eligible,[]).priority.filter(n=>n.proPreview).length,2);
  assert.equal(activeBrief(first.eligible,now).smartSliceAction.payload,'meeting');
  assert.deepEqual(filterBrief(input,pro).eligible.map(n=>n.id),['meeting']);
  assert.equal(filterBrief(input,pro).blocked.length,3);
});
test('Allow app restores both tiers, prunes log and leaves suggestion exclusions independent',()=>{
  const memory = {...pro, hidden:['test.source'],shieldedEntries:filterBrief([campaign,semantic],pro).blocked};
  const allowed = readMemory(JSON.stringify(allowShieldApp(memory,'test.source')));
  assert.deepEqual(allowed.shieldAllowed,['test.source']);
  assert.deepEqual(allowed.hidden,['test.source']);
  assert.equal(allowed.shieldedEntries.length,0);
  const result = filterBrief([campaign,semantic,{...campaign,packageName:'another.app'}],allowed);
  assert.equal(result.blocked.length,1);
  assert.equal(rankBrief(result.eligible,[]).priority.length,2);
  assert.equal(result.eligible.some(n=>n.proPreview),false);
  assert.equal(filterBrief([{...campaign,hidden:true}],allowed).eligible.length,0);
});
test('Shield log deduplicates snapshots, keeps 30, strips private fields and migrates old preferences',()=>{
  const entries = filterBrief(Array.from({length:35},(_,i)=>notice('Unsubscribe 012345',
    {id:'private-key-'+i,title:'personal',postedAt:now-i})),free).blocked;
  const log = mergeShieldLog([],entries);
  assert.equal(log.length,30);
  assert.strictEqual(mergeShieldLog(log,entries),log);
  assert.deepEqual(readMemory(JSON.stringify({shieldedEntries:log})).shieldedEntries,log);
  assert.doesNotMatch(JSON.stringify(log),/012345|private-key|personal|Unsubscribe/);
  assert.equal(readMemory('{"brief":true}').shieldMode,'free');
});
test('Smart Slice copies only source codes, preserves leading zeros and ignores stale or arbitrary numbers',()=>{
  const code=notice('Your verification code is 004521.');
  assert.equal(extractCode(code),'004521');
  assert.equal(extractCode(notice('980734 is your Google verification code')),'980734');
  assert.equal(extractCode(notice('Order #124567 confirmed')),undefined);
  assert.equal(extractCode(notice('Verification code 123456789')),undefined);
  assert.equal(extractCode(notice('Your balance',{analysis:{...model,summary:'OTP 123456'}})),undefined);
  const smart=activeBrief([notice('URGENT',{id:'alert'}),code],now).smartSliceAction;
  assert.deepEqual(smart,{id:code.id,label:'Copy OTP',sublabel:'Test',actionType:'COPY_CODE',payload:'004521',sourcePackage:'test.source'});
  assert.equal(activeBrief([code],now+16*60000).smartSliceAction,openBrief);
  assert.equal(activeBrief([notice('Pickup PIN: 0004')],now).smartSliceAction.label,'Copy PIN');
});
test('Smart Slice never acts on hidden or filtered alerts and falls back to AURA',()=>{
  for (const list of [[],[notice('Package #005512')],[notice('OTP 2041',{hidden:true})],
    [notice('URGENT shop now. Your OTP 010203')],[notice('URGENT weekly digest')]]) {
    assert.equal(activeBrief(filterBrief(list,free).eligible,now).smartSliceAction,openBrief);
  }
});
test('Filtering precedes the 12 alert cap and urgent actions use the exact notification key',()=>{
  const input = [...Array(12).fill(campaign),...Array.from({length:17},(_,i)=>notice('FYI',{id:String(i)})),
    notice('Your package is out for delivery',{id:'exact',postedAt:now-10})];
  const {items,smartSliceAction} = activeBrief(filterBrief(input,pro).eligible,now);
  assert.equal(items.length,12);
  assert.equal(smartSliceAction.actionType,'OPEN_NOTIFICATION');
  assert.equal(smartSliceAction.payload,'exact');
  assert.equal(rankBrief(items,[]).priority[0].id,smartSliceAction.id);
});
test('Both Arc surfaces bind icons and short labels without copying a payload into the renderer or changing hold',()=>{
  const slot:PieSlice={id:'slot',label:'AURA',isAuraSmart:true,iconType:'aura-smart',
    action:{type:'open-aura-brief'},holdAlternate:{label:'Brief',iconType:'aura-smart',action:{type:'open-aura-brief'}}};
  for (const [text,icon] of [['OTP: 123456','smart-code'],['Meeting starts in 10 minutes','smart-event'],
    ['Ready for pickup','smart-delivery'],['Please call me now','notifications'],['','aura-smart']]) {
    const smart=activeBrief([notice(text)],now).smartSliceAction;
    const bound=bindSmartSlice(slot,smart);
    assert.equal(bound.iconType,icon);
    assert.equal(bound.label,smart.label);
    assert.ok(bound.label.length<=14);
    assert.equal(bound.holdAlternate,slot.holdAlternate);
    assert.doesNotMatch(JSON.stringify(bound),/123456/);
  }
});
