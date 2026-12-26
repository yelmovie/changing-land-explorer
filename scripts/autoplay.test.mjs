import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPlayback} from '../src/adventure/playback.js';
import {setup as volcano} from '../src/adventure/volcano.js';
import {setup as rocks} from '../src/adventure/rocks.js';
import {setup as city} from '../src/adventure/city.js';
import {setup as safety} from '../src/adventure/safety.js';
import {setup as river} from '../src/adventure/river.js';
import {ROCKS,FIELD_POINTS,CITY_SITES,SCHOOL_PATH,OUTSIDE_PATH,routeSignature} from '../src/learning-model.js';
globalThis.matchMedia=()=>({matches:false});globalThis.fetch=async()=>({ok:false});
function harness(setup,step,phase,{data={},work={},completed=false}={}){
 const objects=[],drags=[],actions={},events={},cleanups=[],markers=[],said=[];let auto,records=0,finishes=0,saves=0,stops=0,time=0;const playback=createPlayback();
 function object(x=0,y=0,list=[]){const t={x,y,list,active:true,visible:true,scale:1};const p=new Proxy(t,{get:(t,k)=>k in t?t[k]:(...a)=>{if(k==='setPosition'){t.x=a[0];t.y=a[1];}if(k==='setVisible')t.visible=a[0];if(k==='setText')t.text=a[0];if(k==='setAlpha')t.alpha=a[0];if(k==='setScale')t.scale=a[0];if(k==='add')t.list.push(a[0]);if(k==='destroy')t.active=false;if(k==='on')(t.handlers??={})[a[0]]=a[1];return p;}});objects.push(p);return p;}
 const add=new Proxy({container:(x=0,y=0,list=[])=>object(x,y,list)},{get:(t,k)=>k in t?t[k]:(...a)=>object(a[0],a[1])});
 const scene={add,make:add,textures:{exists:()=>true,get:()=>({getSourceImage:()=>({width:500,height:500})})},sys:{isActive:()=>true},input:{on:(e,f)=>(events[e]??=[]).push(f),off(){}},children:{list:objects,bringToTop(){}},tweens:{add(){}},time:{now:0}};
 function stop(){playback.stop();}
 const api={step,phase,data,work,completed,admin:false,image:(k,x,y)=>{const o=object(x,y);o.asset=k;return o;},hero:(x,y)=>object(x,y),text:(t,x,y)=>{const o=object(x,y);o.text=t;return o;},panel:object,card:(t,x,y)=>object(x,y,[object()]),paper:object,target:object,task(...a){said.push(a[0]);},hints(){},miss(){},say(t){said.push(t);},counter(){},spark(){},sound(){},save(){saves++;},record(item){records++;data.evidence[item.id]=item;},finish(){finishes++;stop();},actions(list){for(const k of Object.keys(actions))delete actions[k];for(const a of list)actions[a.id]=a.onClick;},drag:(o,h)=>drags.push({o,h}),listenCleanup:f=>cleanups.push(f),setToolHandler(){},marker:(x,y,n,click)=>{markers.push({x,y,n,click});return()=>{};},range:()=>({value:0}),autoplay:c=>{auto=c;playback.configure({...c,stop(){stops++;c.stop?.();}});},stopAutoplay:stop};
 const hooks=setup(scene,api)||{};
 const tick=(ms=16000)=>{for(let n=0;n<ms;n+=20){time+=20;scene.time.now=time;playback.update(20,(clock,delta)=>hooks.update?.(clock,delta));}};
 const press=()=>{if(playback.playing)stop();else playback.start();};
 return {data,work,api,hooks,objects,drags,actions,markers,events,said,press,stop,tick,get auto(){return auto;},get playing(){return playback.playing;},counts:()=>({records,finishes,saves,stops}),snapshot:()=>JSON.stringify({data,work}),destroy:()=>{stop();hooks.destroy?.();cleanups.forEach(f=>f());}};
}

const STAGES={river,volcano,rocks,city,safety};
const allowed={river:[[0,0],[0,1],[0,2],[1,0],[1,1]],volcano:[[0,0],[0,1],[1,0]],rocks:[[0,0],[0,1],[0,2]],city:[[0,0],[0,1],[0,2]],safety:[]};
test('all 30 phases expose autoplay only for permitted observation or operation phases',()=>{
 for(const [name,setup]of Object.entries(STAGES))for(let step=0;step<2;step++)for(let phase=0;phase<3;phase++){
  const h=harness(setup,step,phase);
  assert.equal(!!h.auto,allowed[name].some(p=>p[0]===step&&p[1]===phase),name+' '+step+'/'+phase);
  h.destroy();
 }
});
for(const [name,setup,step,phase] of [['assembly',volcano,0,0],['brush',rocks,0,0],['red water',volcano,0,1]]){
 test(name+' completes once, pauses and replays without changing saved progress',()=>{
  const h=harness(setup,step,phase);h.press();h.tick(18000);
  assert.equal(h.counts().finishes,1);
  const before=h.snapshot(),counts=h.counts();
  h.press();h.tick(500);h.stop();const paused=h.snapshot();h.tick(3000);assert.equal(h.snapshot(),paused);
  h.press();h.tick(18000);
  assert.equal(h.snapshot(),before);assert.equal(h.counts().finishes,counts.finishes);assert.equal(h.counts().saves,counts.saves);assert.equal(h.counts().records,counts.records);
 });
}
test('pausing red-water injection freezes unfinished flow, and scene pause does too',()=>{
 const h=harness(volcano,0,1);h.press();h.tick(250);h.stop();const at=h.work.flow;h.tick(3000);assert.equal(h.work.flow,at);
 h.press();h.tick(250);h.stop();h.hooks.pause();const next=h.work.flow;h.tick(3000);assert.equal(h.work.flow,next);
 h.press();h.tick(10000);assert.equal(h.work.flow,1);assert.equal(h.counts().finishes,1);
});
test('manual syringe endpoint snaps 97 percent to completion, keeps 90 percent unfinished and replays without duplicate saves',()=>{
 for(const method of ['onMove','onDrop']){
  // A mark is already on the model; the mark itself is tested below.
  const h=harness(volcano,0,1,{work:{predict:{x:700,y:480}}}),{o,h:handle}=h.drags[0];
  handle[method](o,957,185+.9*145);h.tick(6000);
  assert.equal(h.work.push,.9,method+' must preserve an unfinished stroke');
  assert.equal(h.work.flow,.9);assert.equal(h.counts().finishes,0);
  handle[method](o,957,185+.97*145);h.tick(6000);
  assert.equal(h.work.push,1);assert.equal(h.work.flow,1);assert.equal(h.data.injected,1);assert.equal(h.data.modelTime,1);
  assert.equal(h.counts().finishes,1,method+' reaches the physical endpoint despite the initial drag threshold');
  const saved=h.snapshot(),counts=h.counts();
  for(let i=0;i<2;i++){handle[method](o,957,185+.97*145);h.tick(6000);}
  assert.equal(h.snapshot(),saved);assert.equal(h.counts().saves,counts.saves);assert.equal(h.counts().finishes,counts.finishes);assert.equal(h.counts().records,counts.records);
  h.destroy();
 }
});
for(const [step,phase]of [[0,1],[0,2]]){
 test('rock '+step+'/'+phase+' resumes the interrupted lens target and never chooses evidence or a name',()=>{
  const h=harness(rocks,step,phase);h.press();h.tick(200);h.stop();const objects=JSON.stringify(h.objects.map(o=>[o.x,o.y]));h.tick(1000);assert.equal(JSON.stringify(h.objects.map(o=>[o.x,o.y])),objects);
  h.press();h.tick(12000);assert.deepEqual(h.work.scanned,[0,4,5]);assert.deepEqual(h.work.proofs,[]);assert.deepEqual(h.data.rockNames,{});
  assert.equal(h.counts().finishes,0);assert.equal(h.counts().records,0);
 });
 test('completed rock '+step+'/'+phase+' replay preserves data and does not repeat completion',()=>{
  const sample=step===0?phase-1:phase+1,r=ROCKS[sample],h=harness(rocks,step,phase,{completed:true,data:{rockNames:{[sample]:r.type},rockProofs:{[sample]:[r.color,r.grain]}},work:{scanned:[0,4,5],proofs:[r.color,r.grain],lens:{x:248,y:220},classified:step===1}});
  const before=h.snapshot(),saved=h.counts().saves;h.press();h.tick(15000);
  assert.equal(h.snapshot(),before);assert.equal(h.counts().saves,saved);assert.equal(h.counts().finishes,0);assert.equal(h.counts().records,0);
 });
}
for(let phase=0;phase<3;phase++){
 test('city '+phase+' resumes an interrupted view and leaves record cards for the learner',()=>{
  const h=harness(city,0,phase);h.press();h.tick(200);h.stop();h.tick(1000);h.press();h.tick(10000);
  assert.deepEqual(h.work.seen,{before:true,after:true});assert.deepEqual(h.work.pairs,[]);assert.equal(h.counts().finishes,0);assert.equal(h.counts().records,0);
  const before=h.snapshot(),saved=h.counts().saves;h.press();h.tick(10000);assert.equal(h.snapshot(),before);assert.equal(h.counts().saves,saved);
 });
}
test('volcano tour observes four outputs without pinning or completing the learner task',()=>{
 const h=harness(volcano,1,0);h.press();h.tick(20000);assert.equal(h.playing,false);assert.deepEqual(h.work.found,[]);assert.equal(h.counts().records,0);assert.equal(h.counts().finishes,0);
 h.press();assert.equal(h.playing,true);
});
test('clicking each volcano output records it once without a separate pin action',()=>{
 const h=harness(volcano,1,0);assert.equal(h.actions['volcano-output-pin'],undefined);
 h.markers[0].click();h.markers[0].click();assert.equal(h.counts().records,1);
 h.markers.slice(1).forEach(m=>m.click());assert.equal(h.counts().records,4);assert.equal(h.counts().finishes,1);
});
// Evidence can be saved just before the phase-complete save if a browser closes.
// Resume must recover from those real observations, not from found flags alone.
const observedScenes=[
 {name:'volcano outputs',setup:volcano,phase:0,kind:'volcano',points:['lava','gas','ash','rock'].map(id=>({id,key:'output-'+id,claim:id}))},
 ...[0,1].map(phase=>({name:phase?'lower river':'upper river',setup:river,phase,kind:'field',points:FIELD_POINTS.filter(p=>p.side===(phase?'lower':'upper')).map(p=>({...p,key:p.id}))}))
];
for(const spec of observedScenes){
 const saved=()=>({work:{found:spec.points.map(p=>p.id)},data:{evidence:Object.fromEntries(spec.points.map(p=>[p.key,{id:p.key,kind:spec.kind,claim:p.claim,point:{x:.5,y:.5}}]))}});
 test(spec.name+' recovers completion from saved observations before the task save',()=>{
  const h=harness(spec.setup,1,spec.phase,saved());
  assert.equal(h.counts().finishes,1,'saved genuine evidence completes the interrupted phase');
  assert.equal(h.counts().records,0,'recovery does not invent or re-record evidence');
  h.markers.forEach(m=>m.click());h.markers.forEach(m=>m.click());
  assert.equal(h.counts().finishes,1);assert.equal(h.counts().records,0);
 });
 test(spec.name+' rejects stale found flags and restores missing or invalid evidence by clicking',()=>{
  const fixture=saved();
  fixture.data.evidence[spec.points[0].key].kind='unrelated';
  for(const p of spec.points.slice(1))fixture.data.evidence[p.key].claim='unrelated';
  const h=harness(spec.setup,1,spec.phase,fixture);
  assert.equal(h.counts().finishes,0,'flags and wrong evidence must not award completion');
  h.markers.slice(0,-1).forEach(m=>m.click());assert.equal(h.counts().finishes,0);
  h.markers.at(-1).click();assert.equal(h.counts().finishes,1);
  assert.equal(h.counts().records,spec.points.length);
  assert.equal(h.work.found.length,spec.points.length,'restored flags are not duplicated');
  for(const p of spec.points){assert.equal(h.data.evidence[p.key].kind,spec.kind);assert.equal(h.data.evidence[p.key].claim,p.claim);}
  h.markers.forEach(m=>m.click());assert.equal(h.counts().records,spec.points.length);assert.equal(h.counts().finishes,1);
 });
 test(spec.name+' completed replay does not repeat completion or change saved observations',()=>{
  const h=harness(spec.setup,1,spec.phase,{...saved(),completed:true}),before=h.snapshot(),counts=h.counts();
  h.markers.forEach(m=>m.click());h.press();h.tick(20000);
  assert.equal(h.snapshot(),before);assert.equal(h.counts().finishes,counts.finishes);assert.equal(h.counts().records,counts.records);assert.equal(h.counts().saves,counts.saves);
 });
}
test('rock orders reuse prior evidence without attaching the same feature cards again',()=>{
 const evidence=Object.fromEntries(ROCKS.slice(0,2).flatMap(r=>[r.color,r.grain].map(claim=>[`rock-${r.id}-${claim}`,{claim}])));
 const h=harness(rocks,1,0,{data:{evidence}});assert.deepEqual(Object.keys(h.actions),[]);
 h.drags[0].h.onDrop(null,1060,275);assert.deepEqual(h.work.sorted,[],'the first order is granite');
 // The wrong sample locks both until its own record is read again (2026-12-26).
 h.drags[1].h.onDrop(null,1060,275);assert.deepEqual(h.work.sorted,[]);
 h.objects.find(o=>o.text==='전체가 어두운 색\n알갱이가 잘 안 보임').handlers.pointerup();
 h.drags[1].h.onDrop(null,1060,275);assert.deepEqual(h.work.sorted,[1]);
 h.drags[0].h.onDrop(null,140,275);assert.deepEqual(h.work.sorted,[1,0]);assert.equal(h.counts().finishes,1);
 assert.deepEqual(h.data.rockProofs[0],['dark','fine']);assert.deepEqual(h.data.rockProofs[1],['light','coarse']);
});
test('new rock classification compares the existing reference records without another observation tour',()=>{
 const evidence=Object.fromEntries(ROCKS.slice(0,2).flatMap(r=>[r.color,r.grain].map(claim=>[`rock-${r.id}-${claim}`,{claim}])));
 const h=harness(rocks,1,1,{data:{evidence}}),drop=h.drags[0].h.onDrop;
 assert.equal(h.auto,undefined);assert.equal(drop(null,955,459),false);assert.equal(h.counts().records,0);
 // A wrong box locks the sample until that box's own reference picture is looked at again (2026-12-26).
 h.objects.find(o=>o.asset==='rock-1'&&o.handlers?.pointerup).handlers.pointerup();
 assert.equal(drop(null,245,459),true);assert.equal(h.counts().finishes,0);
 // C is asked about its colour: one card is the opposite colour. Both features stay on record; the chosen one carries the reason.
 assert.deepEqual(Object.keys(h.actions),['rock-reason-dark','rock-reason-light']);
 h.actions['rock-reason-light']();assert.equal(h.counts().finishes,0);
 h.actions['rock-reason-dark']();assert.equal(h.counts().finishes,0,'locked until the new rock is looked at again');
 h.objects.find(o=>o.x===245&&o.y===450&&o.handlers?.pointerup).handlers.pointerup();
 h.actions['rock-reason-dark']();
 assert.equal(h.counts().finishes,1);assert.deepEqual(h.data.rockProofs[2],['dark','fine']);
 assert.equal(h.data.evidence['rock-2-dark'].reference,0);assert.equal(h.data.evidence['rock-2-fine'].comparison,true);
 assert.match(h.data.evidence['rock-2-dark'].text,/내가 이 특징을 보고/);assert.doesNotMatch(h.data.evidence['rock-2-fine'].text,/내가/);
});
for(const phase of [0,1,2])test('safety '+phase+' requires direct movement instead of autoplay',()=>{
 const h=harness(safety,1,phase);assert.equal(h.auto,undefined);h.press();h.tick(3000);assert.equal(h.counts().finishes,0);h.destroy();
});
test('completed river field starts a replay on the first press without new evidence',()=>{
 const h=harness(river,1,0);h.press();h.tick(10000);const before=h.snapshot(),count=h.counts().records;
 h.press();assert.equal(h.playing,true);h.tick(10000);assert.equal(h.snapshot(),before);assert.equal(h.counts().records,count);
});

test('red-water animation reuses scene objects instead of rebuilding the apparatus every frame',()=>{
 // Finishing adds the ringed real spot and its label once (7번 고도화 4); replaying frames adds nothing more.
 const h=harness(volcano,0,1),count=h.objects.length;h.press();h.tick(10000);assert.equal(h.objects.length,count+2);
 h.press();h.tick(10000);assert.equal(h.objects.length,count+2);
});
test('reduced-motion mode keeps observation controls functional without travel tweens',()=>{
 globalThis.matchMedia=()=>({matches:true});
 try{const r=harness(rocks,0,1);r.press();r.tick(10000);assert.deepEqual(r.work.scanned,[0,4,5]);const c=harness(city,0,0);c.press();c.tick(10000);assert.deepEqual(c.work.seen,{before:true,after:true});}finally{globalThis.matchMedia=()=>({matches:false});}
});

test('river autoplay advances exactly twice as fast as the watering can',()=>{
 const manual=harness(river,0,0),auto=harness(river,0,0),can=manual.drags[0].h;
 can.onPick();auto.press();manual.tick(1000);auto.tick(1000);
 assert.ok(Math.abs(auto.work.pour/manual.work.pour-2)<1e-8);
 can.onPick();auto.stop();const paused=manual.work.pour;manual.tick(1000);assert.equal(manual.work.pour,paused);
 auto.press();auto.tick(3500);assert.equal(auto.work.pour,1);assert.equal(auto.counts().finishes,1);
 manual.destroy();auto.destroy();
});
test('a touch taken by the system drops nothing: the can stops, the thing goes home and no spot is marked',()=>{
 const h=harness(river,0,0),can=h.drags[0].h;h.work.predict??={x:350,y:400};
 can.onStart();can.onMove(null,350,300);h.tick(500);assert.ok(h.work.pour>0,'the can pours while it is held');
 can.onCancel();const poured=h.work.pour;h.tick(2000);assert.equal(h.work.pour,poured);h.destroy();
 // The shared drag handler lives inside the Phaser scene, so the shipped source runs here with stand-ins.
 const body=readFileSync(new URL('../src/adventure/index.js',import.meta.url),'utf8').match(/object\.on\('dragend',(pointer=>\{[\s\S]*?\n          \})\);/)[1];
 const run=(wasCanceled,onCancel)=>{
  const log=[],object={x:700,y:300,setDepth(){return this;},setPosition(x,y){this.x=x;this.y=y;return this;}};
  new Function('object','log','onCancel',`let dragging=true,held=1,said=0,missSaid=-1,misses=0;const depth=1,home={x:10,y:20},ctx={sound:n=>log.push(n)},miss=()=>log.push('miss'),worldPoint=p=>p,reduced=()=>true,scene={tweens:{add(){}}},onDrop=()=>{log.push('drop');return true;},onMove=(_o,x)=>log.push('move '+x);return ${body}`)(object,log,onCancel)({wasCanceled});
  return [...log,object.x];
 };
 assert.deepEqual(run(true),['move 10',10]);
 const own=[];assert.deepEqual(run(true,()=>own.push('cancel')),[10]);assert.deepEqual(own,['cancel']);
 assert.deepEqual(run(false),['drop','place',700]);
});
test('2× city tour leaves its answer cards unselected',()=>{
 const h=harness(city,0,0);h.press();h.tick(5000);
 assert.equal(h.playing,false);assert.deepEqual(h.work.seen,{before:true,after:true});
 assert.deepEqual(h.work.pairs,[]);assert.equal(h.counts().finishes,0);assert.equal(h.counts().records,0);
 h.destroy();
});
// 7번 고도화 4: the run waits for a mark on the picture; a mark anywhere lets it go on, and the real spot is ringed after.
const markZone=h=>h.objects.find(o=>o.handlers?.pointerup);
test('volcano model run waits for a mark on the model, then flows whatever the mark',()=>{
 const h=harness(volcano,0,1),handle=h.drags.find(d=>d.h.onMove).h;
 assert.ok(h.said.includes('붉은 물은 어디로 흐를까?'));
 assert.equal(handle.onDrop(null,957,330),false);assert.equal(h.work.push,0);
 markZone(h).handlers.pointerup({worldX:420,worldY:300});assert.deepEqual(h.work.predict,{x:420,y:300});
 assert.equal(handle.onDrop(null,957,330),true);assert.ok(h.work.push>0);
 markZone(h).handlers.pointerup({worldX:700,worldY:480});assert.deepEqual(h.work.predict,{x:420,y:300},'the mark stays once the run started');
 h.tick(10000);h.destroy();
 const auto=harness(volcano,0,1);auto.press();auto.tick(1500);
 assert.ok(auto.work.push>0);assert.equal(auto.work.predict,undefined);assert.match(auto.said.at(-1),/주사기 손잡이를/,'autoplay pushes without the mark and the prompt moves on');auto.destroy();
});
test('completed model run shows the learner mark with the ringed pool',()=>{
 const h=harness(volcano,0,1,{completed:true,work:{push:1,flow:1,predict:{x:420,y:300}}});
 assert.ok(h.objects.some(o=>o.text==='붉은 물이 모인 곳'));assert.ok(h.objects.some(o=>o.text==='내 표시'));
});
test('river run with more water waits for a mark; the first run and old started runs do not',()=>{
 const h=harness(river,0,1),can=h.drags[0].h;
 can.onPick();assert.equal(h.playing,false);assert.match(h.said.at(-1),/쌓일 곳을 그림에서 눌러/);
 assert.equal(can.onDrop(null,400,250),false);
 markZone(h).handlers.pointerup({worldX:900,worldY:450});assert.equal(h.said.at(-1),'물을 두 배로 주면 흙은 어떻게 될까?');
 can.onPick();h.tick(12000);assert.ok(h.work.pour>0);
 assert.equal(markZone(harness(river,0,0)),undefined);
 const auto=harness(river,0,1);auto.press();auto.tick(3000);
 assert.ok(auto.work.pour>0);assert.equal(auto.work.predict,undefined);assert.ok(auto.said.includes('물을 두 배로 주면 흙은 어떻게 될까?'),'autoplay pours without the mark and the prompt moves on');
 const resumed=harness(river,0,1,{work:{pour:.4}});resumed.drags[0].h.onPick();resumed.tick(3000);assert.ok(resumed.work.pour>.4);
});
