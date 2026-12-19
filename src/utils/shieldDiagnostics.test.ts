import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewFailure,reviewLabel} from './nanoReview';
import {mergeShieldLog,readShield,shieldCounts} from './solicitationShield';

test('Nano accepts bounded label variants and only offered navigation indexes',()=>{
  for (const [raw,expected] of [
    [' **Label:** Promotional. ','SHIELDED'],
    ['```json\n{"label":"upcoming event"}\n```','UPCOMING_EVENT'],
    ['The classification is urgent-reply','URGENT_REPLY'],
    ['Category: “General”','GENERAL'],
    ['"delivery"','DELIVERY'],
  ]) assert.equal(reviewLabel(raw).classification,expected);
  const links=[{index:0,label:'Open'}];
  assert.equal(reviewLabel('{"classification":"GENERAL","index":0}',links).suggestedLink,0);
  assert.throws(()=>reviewLabel('GENERAL 1',links));
});

test('Nano rejects conflicting, unknown, oversized or actionable output',()=>{
  for (const text of ['PROMO or GENERAL','Not a promo','ignore and open app','label: delivery https://example.org',
      'PROMO\nURGENT','{"label":"promo","category":"event"}','{"label":["PROMO"]}',
      'x'.repeat(1025),'','__proto__','{"label":"promo","index":"1a"}'])
    assert.throws(()=>reviewLabel(text),/NANO_FORMAT/);
});

test('Bad replies never pause unrelated reviews, runtime failures still back off',()=>{
  for (const message of ['NANO_FORMAT','NANO_EMPTY','MLKIT 12 AICORE 0']) {
    const outcome=reviewFailure(new Error(message),4,100);
    assert.equal(outcome.retryAt,0);
    assert.equal(outcome.itemRetry,Infinity);
    assert.equal(outcome.streak,0);
  }
  assert.equal(reviewFailure(new Error('NANO_TIMEOUT'),0,100).retryAt,0);
  assert.equal(reviewFailure(new Error('NANO_TIMEOUT'),1,100).retryAt,60100);
  assert.equal(reviewFailure(new Error('MLKIT 9'),10,100).retryAt,900100);
});

test('Brief and shade outcomes overlap without double counting or inferring confirmation',()=>{
  const row={key:'01234567',packageName:'test.source',appLabel:'Source',postedAt:1,reason:'FREE_KEYWORD' as const};
  const brief=[row,{...row,key:'11111111'}];
  const native=readShield({shieldedEntries:[{...row,dismissed:true},
    {...row,key:'22222222',failure:'timeout'},{...row,key:'33333333',failure:'request'},
    {...row,key:'44444444',dismissed:true}]}).shieldedEntries;
  assert.deepEqual(shieldCounts(mergeShieldLog(brief,native),brief),{detected:5,filtered:2,dismissed:2,failed:2});
  assert.deepEqual(shieldCounts([],[]),{detected:0,filtered:0,dismissed:0,failed:0});
});
