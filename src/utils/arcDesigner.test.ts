import test from 'node:test';
import assert from 'node:assert/strict';
import type {InstalledApp} from '../types/launcher';
import {designArc,layoutOf,needsInterpretation,parseDesign,readProfiles} from './arcDesigner';
import {emptyContext,groupApps,groupMembers} from './arcGroups';
import {buildPrimaryPieSlices,sanitizeStoredConfig} from './launcherState';

function app(label:string,androidCategory?:string):InstalledApp {
  const id=label.toLowerCase();
  return {id,label,packageName:'test.'+id,category:'Utilities',androidCategory,
    iconName:'compass',accentBg:'',accentFg:'',summary:label};
}
const apps=[app('Messages'),app('Instagram'),app('Forum','social'),app('Race','game'),app('ChatGPT'),
  app('Maps'),app('Spotify'),app('Claude'),app('Browser')];
const base=layoutOf(sanitizeStoredConfig(null));
const mixed=designArc('Social media slice, gaming slice and an AI slice',base,apps,emptyContext,'designed').layout;
const find=(layout:typeof base,id:string)=>layout.innerSlices.find(s=>s.subRingId===id)!;

test('preview preserves navigation, Smart Slice and controls and resolves real destinations after reload',()=>{
  assert.equal(base.innerSlices.length,6);
  assert.equal(mixed.innerSlices.length,7);
  assert.deepEqual(mixed.innerSlices.slice(0,2),base.innerSlices.slice(0,2));
  assert.deepEqual(mixed.outerRingActionIds,base.outerRingActionIds);
  assert.equal(mixed.sliderMode,base.sliderMode);
  const config=sanitizeStoredConfig(JSON.parse(JSON.stringify(mixed)));
  assert.deepEqual(config.innerSlices,mixed.innerSlices);
  const fan=buildPrimaryPieSlices(config,apps,[]);
  for(const [group,expected] of [['Social','forum'],['Gaming','race'],['AI','chatgpt']]){
    const action=fan.find(s=>s.label===group)!.action;
    assert.equal(action.type,'open-sub-ring');
    assert.equal(action.slices[0].appId,expected);
    assert.equal(action.slices[0].action.type,'launch-app');
  }
});

test('fixed groups stay in order, adaptive follows local launches and contextual honors predictions',()=>{
  const ctx={learning:true,history:[{pkg:'test.instagram',at:10,playing:false}],hidden:[],suggested:['test.forum']};
  const first=(l:typeof base)=>groupMembers(find(l,'social'),apps,ctx)[0].id;
  assert.equal(first(mixed),'forum');
  assert.equal(first(designArc('social',base,apps,emptyContext,'adaptive').layout),'instagram');
  assert.equal(first(designArc('social',base,apps,emptyContext,'contextual').layout),'forum');
  assert.equal(groupApps('frequent',apps,{...ctx,learning:false}).length,0);
  assert.equal(groupApps('frequent',apps,ctx)[0].id,'instagram');
});

test('excluded and removed apps stay out of fixed and live groups, no arbitrary substitute',()=>{
  const ctx={...emptyContext,hidden:['test.instagram']};
  const available=apps.filter(a=>a.id!=='forum'&&a.id!=='messages');
  assert.deepEqual(groupMembers(find(mixed,'social'),available,ctx),[]);
  assert.deepEqual(groupApps('social',available,ctx),[]);
  const fan=buildPrimaryPieSlices(sanitizeStoredConfig(mixed),available,[],null,ctx);
  for(const id of ['fav-messages','group-social'])assert.equal(fan.find(s=>s.id===id)!.action.type,'open-drawer');
});

test('refine an existing group or a built-in ring in place, ignore duplicates and missing replacements',()=>{
  const change=designArc('Replace Social with Music',mixed,apps,emptyContext,'designed').layout;
  assert.equal(find(change,'social'),undefined);
  assert.equal(change.innerSlices[6].subRingId,'music');
  assert.equal(designArc('Replace Work Ring with Gaming',base,apps,emptyContext,'designed').layout.innerSlices[3].subRingId,'gaming');
  const missing=designArc('Replace social with photos',mixed,apps,emptyContext,'designed');
  assert.deepEqual(missing.layout,mixed);
  assert.match(missing.notes[0],/No matching/);
  assert.equal(designArc('Social, Social, AI',mixed,apps,emptyContext,'designed').layout.innerSlices.length,7);
  const removed=designArc('Remove Social and Gaming',mixed,apps,emptyContext,'designed').layout;
  assert.ok(!find(removed,'social')&&!find(removed,'gaming')&&find(removed,'ai'));
});

test('Nano can suggest allowed categories for an ambiguous intent, never commands or unwanted removals',()=>{
  assert.equal(parseDesign('{"add":["social"],"command":"launch"}'),null);
  assert.equal(parseDesign('{"add":["__proto__"]}'),null);
  assert.equal(parseDesign('not json'),null);
  const proposal=parseDesign('{"add":["navigation"],"remove":["social"]}');
  const text='Help me find my way';
  assert.ok(needsInterpretation(text,apps));
  const draft=designArc(text,mixed,apps,emptyContext,'adaptive',proposal);
  assert.ok(draft.usedNano && find(draft.layout,'navigation') && find(draft.layout,'social'));
  assert.equal(needsInterpretation('Social, gaming and AI',apps),false);
  assert.deepEqual(designArc(text,base,apps,emptyContext,'adaptive',null).layout,base);
  assert.deepEqual(designArc('Do not add maps',base,apps,emptyContext,'adaptive',proposal).layout,base);
});

test('profiles round trip Arc settings only and malformed data fails closed',()=>{
  const data=JSON.stringify([{name:'Personal',mode:'designed',layout:{...mixed,showClock:false}}]);
  assert.deepEqual(readProfiles(data),[{name:'Personal',mode:'designed',layout:mixed}]);
  assert.deepEqual(readProfiles('bad json'),[]);
  assert.deepEqual(readProfiles('[null,{}]'),[]);
});

test('explicit controls and installed apps work without inference and respect exclusions',()=>{
  const layout={...base,outerRingEnabled:false,sliderMode:'off' as const};
  const next=designArc('Add lock and volume',layout,apps,emptyContext,'designed').layout;
  assert.equal(next.outerRingEnabled,true);
  assert.equal(next.sliderMode,'volume');
  assert.equal(designArc('Add Browser',base,apps,emptyContext,'designed').layout.innerSlices.at(-1)?.appId,'browser');
  assert.deepEqual(designArc('Add Browser',base,apps,{...emptyContext,hidden:['test.browser']},'designed').layout,base);
});
