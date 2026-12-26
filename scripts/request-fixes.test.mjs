import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,sanitize} from '../src/model.js';
import {appendRoutePoint,MAX_ROUTE_POINTS} from '../src/route-points.js';
import {inspectRoute,SCHOOL_CONFIG,SCHOOL_PATH} from '../src/learning-model.js';
import {cityPairSVG,cityTimeLabel,modelScene,MODEL_PARTS,MODEL_FLOW} from '../src/observation-scenes.js';
test('long paths preserve their end, turns, signatures and evidence through all save locations',()=>{
 const route=[SCHOOL_PATH[0],...Array.from({length:760},(_,i)=>({x:150+(i%10)*10,y:100+(i%2)*25})),...SCHOOL_PATH.slice(1)];
 assert.equal(inspectRoute(route,SCHOOL_CONFIG).ok,true);
 const data={schoolRoute:route,evidence:{schoolRoute:{id:'schoolRoute',kind:'route',points:route}},schoolRouteHistory:[route]};
 const s=fresh();s.drafts.safety={step:1,data};s.records.safety={data};s.final.transferSafety={outsideRoute:route};
 const restored=sanitize(JSON.parse(JSON.stringify(s)));
 for(const r of [restored.drafts.safety.data.schoolRoute,restored.records.safety.data.schoolRoute,restored.drafts.safety.data.evidence.schoolRoute.points,restored.drafts.safety.data.schoolRouteHistory[0],restored.final.transferSafety.outsideRoute])assert.deepEqual(r,route);
});
test('input preserves zigzag turns and only simplifies straight forward segments',()=>{
 const route=[];for(let i=0;i<1000;i++)assert.equal(appendRoutePoint(route,{x:140+i%100,y:100+i%2*20}),true);
 assert.equal(route.length,1000);assert.ok(route.length<MAX_ROUTE_POINTS);
 const straight=[];for(const x of [120,140,160,180])appendRoutePoint(straight,{x,y:100});assert.deepEqual(straight,[{x:120,y:100},{x:180,y:100}]);
 appendRoutePoint(straight,{x:180,y:150});assert.equal(straight.length,3);
});
test('airport/spa recovery and farm geological time remain distinct in evidence',()=>{
 for(const i of [0,2]){assert.equal(cityTimeLabel(i),'복구 · 안전 확인 뒤');assert.ok(!cityPairSVG(i).includes('아주 오랜 시간 뒤'));}
 assert.ok(cityPairSVG(1).includes('아주 오랜 시간 뒤'));
});
test('completed model evidence contains the assembled apparatus and the observed red-water flow',()=>{
 const d=modelScene(['tray','mountain','water'],1);
 assert.deepEqual(d.layers.filter(p=>p.type==='image').map(p=>p.asset),['art/volcano-tray','art/volcano-mountain','art/volcano-syringe']);
 assert.ok(d.layers.some(p=>p.type==='line'&&p.color==='#d85e50'&&p.points.at(-1).x===MODEL_FLOW.at(-1).x));
});
test('leaving a village stops an already playing cue and muting cancels queued cues',async()=>{
 const priorDocument=globalThis.document,priorAudio=globalThis.Audio,clips=[];
 globalThis.document={hidden:false,addEventListener(){},querySelector(){return null;}};
 globalThis.Audio=class{constructor(){this.paused=true;this.currentTime=0;clips.push(this);}canPlayType(){return 'probably';}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}};
 try{
  const sound=await import('../src/sound.js'),wait=()=>new Promise(r=>setTimeout(r,20));
  const stop=sound.playCue('village-wake');await wait();assert.equal(clips.length,1);assert.equal(clips[0].paused,false);
  stop();assert.equal(clips[0].paused,true);stop();
  const cancel=sound.playCue('lamp-light',10);cancel();await wait();assert.equal(clips.length,1);
  sound.playCue('resident-pop',10);sound.setSoundEnabled(false);sound.setSoundEnabled(true);await wait();assert.equal(clips.length,1,'a muted queued arrival must not play later');
 }finally{
  if(priorDocument===undefined)delete globalThis.document;else globalThis.document=priorDocument;
  if(priorAudio===undefined)delete globalThis.Audio;else globalThis.Audio=priorAudio;
 }
});

test('volcano apparatus preserves native aspect ratios and the mountain fits on its tray',()=>{
 const [,tx,ty,tw,th]=MODEL_PARTS.tray,[,mx,my,mw,mh]=MODEL_PARTS.mountain;
 assert.ok(Math.abs(tw/th-700/156)<.01);assert.equal(mw/mh,700/500);
 assert.ok(mx-mw/2>tx-tw/2&&mx+mw/2<tx+tw/2);
 assert.ok(my+mh/2>ty-th/2&&my+mh/2<ty+th/2);
 const end=MODEL_FLOW.at(-1);assert.ok(end.x>tx-tw/2&&end.x<tx+tw/2&&end.y>ty-th/2&&end.y<ty+th/2);
});
import {bindFingerTaps} from '../src/finger-taps.js';
const stage=extra=>{const on={};return {addEventListener:(type,fn)=>(on[type]??=[]).push(fn),fire(type,event){const e={button:0,detail:1,timeStamp:0,stopped:false,preventDefault(){},stopImmediatePropagation(){this.stopped=true;},...event};for(const fn of on[type]??[])if(!e.stopped)fn(e);return e;},...extra};};

test('a palm-down tap and a slipped tap each count once, and a resting palm is not a tap',()=>{
 const win=stage({MouseEvent:class{constructor(type,init){Object.assign(this,{type},init);}}});let clicks=0;
 const button={isConnected:true,closest:css=>css===':disabled'?null:button,dispatchEvent:e=>{assert.equal(e.detail,1);clicks++;}};
 bindFingerTaps(win);
 const press=({first=true,slip=0,ms=80})=>{
  clicks=0;const finger={pointerId:2,pointerType:'touch',isPrimary:first,target:button,clientY:10};
  win.fire('pointerdown',{...finger,clientX:10,timeStamp:1000});win.fire('pointerup',{...finger,clientX:10+slip,timeStamp:1000+ms});return clicks;
 };
 assert.equal(press({}),0,'the browser sends this click itself');
 assert.equal(press({first:false}),1);
 assert.equal(press({slip:14}),1);
 assert.equal(win.fire('click',{isTrusted:true,timeStamp:1090}).stopped,true,'the browser click after the same release is dropped');
 assert.equal(win.fire('click',{isTrusted:true,timeStamp:1100}).stopped,false);
 press({first:false});assert.equal(win.fire('click',{isTrusted:true,detail:0,timeStamp:1090}).stopped,false,'Enter still works');
 assert.equal(press({slip:40}),0);
 assert.equal(press({first:false,ms:2000}),0);
});
