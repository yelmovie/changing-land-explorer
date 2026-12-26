import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {MODEL_MOUTH,MODEL_FLOW} from '../src/observation-scenes.js';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_PATH||'/Users/yel/.local/node/lib/node_modules/playwright/index.mjs').href);
const out=process.env.CHECK_OUT||'.work/volcano-touch';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:915,height:412},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
const work=()=>page.evaluate(async()=>{const s=(await import('/src/main.js')).state(),d=s.drafts.volcano;return d.data.adventure.chapters[d.step].work[d.data.adventure.chapters[d.step].phase];});
async function enter(step,phase){await page.evaluate(async({step,phase})=>{const m=await import('/src/main.js');m.state().drafts.volcano={step,passed:[],data:{assembly:['tray','mountain','water'],modelTime:1,evidence:{'model-mouth':{kind:'model',claim:'mouth'},'model-flow':{kind:'model',claim:'flow'}},adventure:{version:1,chapters:{[step]:{phase,tasks:Object.fromEntries(Array.from({length:phase},(_,i)=>[i,{done:true}])),work:{}}}}}};m.enter(1,step);},{step,phase});await page.waitForTimeout(350);await page.waitForSelector('#activity canvas');await page.waitForFunction(()=>!document.querySelector('.stage-loader'));}
async function choose(i){const b=page.locator(`[data-volcano-choice="${i}"]`);await b.scrollIntoViewIfNeeded();const r=await b.boundingBox();assert.ok(r.height>=48&&r.width>=48);assert.ok(Number(await b.evaluate(e=>parseFloat(getComputedStyle(e).fontSize)))>=20);await b.tap();}
async function tapScene({x,y}){const b=await page.locator('#activity canvas').boundingBox();await page.touchscreen.tap(b.x+x*b.width/1200,b.y+y*b.height/640);}
try{
 await page.goto(process.env.CHECK_URL||'http://localhost:5177');await page.locator('#settings').click();await page.locator('#admin-setting').evaluate(e=>e.click());
 await enter(0,0);await page.locator('#volcano-build-choice').click();await choose(1);assert.equal((await work()).parts.length,0);await choose(0);for(const i of [1,2]){await page.locator('#volcano-build-choice').click();await choose(i);}assert.equal((await work()).parts.length,3);
 await enter(0,1);const slider=page.getByRole('slider',{name:'주사기 손잡이 밀기'});{const r=await slider.boundingBox();await page.touchscreen.tap(r.x+r.width-4,r.y+r.height/2);await page.waitForTimeout(400);assert.equal((await work()).push||0,0,'a tap on the bar before the mark does not push');assert.equal(await slider.inputValue(),'0');}await slider.focus();await slider.press('End');// waitForFunction would take the returned Promise as truthy at once, so poll the saved work from here.
 for(let t=0;t<75&&(await work()).flow!==1;t++)await page.waitForTimeout(200);assert.equal((await work()).flow,1,'the syringe pushes the flow all the way');assert.equal((await work()).push,1);await page.screenshot({path:out+'/syringe.png'});
 await enter(0,2);await tapScene({x:957,y:362});assert.notEqual((await work()).mouth,true);await tapScene(MODEL_MOUTH);
 await tapScene(MODEL_FLOW[2]);assert.equal((await work()).path,0);for(const point of MODEL_FLOW)await tapScene(point);
 await page.locator('#next.ready').waitFor();assert.equal((await work()).path,5);assert.equal(await page.locator('dialog,#volcano-trace-choice').count(),0);
 // 2026-12-26 tablet hands: a palm (or the other hand) resting on the board must not swallow the finger that works.
 // Raw touches, as a tablet sends them: the palm stays down while the finger taps the mouth and the five dots.
 {const cdp=await context.newCDPSession(page),box=await page.locator('#activity canvas').boundingBox(),at=({x,y})=>({x:box.x+x*box.width/1200,y:box.y+y*box.height/640}),palm={id:2,...at({x:1170,y:620})};
  const tap=async point=>{const p={id:1,...at(point)};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[palm,p]});await page.waitForTimeout(40);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[p]});await page.waitForTimeout(120);};
  await enter(0,2);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[palm]});await page.waitForTimeout(80);
  await tap(MODEL_MOUTH);assert.equal((await work()).mouth,true,'the mouth is found while a palm rests on the board');for(const point of MODEL_FLOW)await tap(point);
  assert.equal((await work()).path,5,'the five dots join while a palm rests on the board');await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(120);assert.equal((await work()).path,5);}
 // 2026-12-26 slipped tap: a finger that slides 12 screen px while tapping still picks the tray (Android Chrome sends no click
 // past 8 px, so the game answers on lift); the next tap on the glowing spot places it.
 {const cdp=await context.newCDPSession(page),box=await page.locator('#activity canvas').boundingBox(),at=({x,y})=>({x:box.x+x*box.width/1200,y:box.y+y*box.height/640});
  await enter(0,0);const t=at({x:135,y:170}),slid={...t,x:t.x+8.5,y:t.y+8.5};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,...t}]});await page.waitForTimeout(40);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,...slid}]});await page.waitForTimeout(40);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(300);
  const spot=at({x:580,y:492});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,...spot}]});await page.waitForTimeout(40);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(400);
  assert.deepEqual((await work()).parts,['tray'],'a tap that slid 12 px picks the tray and the next tap places it');}
 await enter(1,0);for(let i=0;i<4;i++){await page.locator('#volcano-output-choice').click();await choose(i);}assert.equal((await work()).found.length,4);
 for(const phase of [1,2]){await enter(1,phase);await page.locator('#volcano-compare-choice').click();assert.equal(await page.locator('[data-volcano-choice]').evaluateAll(es=>es.some(e=>/^(모형|실제):/.test(e.textContent))),false);await choose(0);await choose(0);assert.equal((await work()).links.length,0);await page.screenshot({path:out+'/compare-'+phase+'.png'});
  // 2026-12-26: the wrong row locks the cards until the picture above the card's column (실제 화산) is pressed again.
  await page.locator('#volcano-compare-choice').click();assert.equal(await page.locator('[data-volcano-choice]').count(),0,'locked until the picture is seen again');
  await tapScene({x:835,y:167});await page.locator('#volcano-compare-choice').click();await choose(0);await choose(3);for(const [card,target]of [[1,0],[2,2],[3,1]]){await page.locator('#volcano-compare-choice').click();await choose(card);await choose(target);}assert.equal((await work()).links.length,4);}
 // Missing prerequisite evidence must still block a correct comparison match.
 await enter(1,1);await page.evaluate(async()=>{(await import('/src/main.js')).state().drafts.volcano.data.evidence={};});await page.locator('#volcano-compare-choice').click();await choose(0);await choose(3);assert.equal((await work()).links.length,0);
 assert.deepEqual(errors,[]);await fs.writeFile(out+'/results.json',JSON.stringify({viewport:'915x412',phases:6,allChoiceTargets48:true,text20:true,wrongChoicesRejected:true,missingEvidenceRejected:true,keyboardSyringe:true,errors},null,2));console.log('PASS volcano: six equivalent DOM phases, touch48/text20, wrong choices/prerequisites, keyboard syringe.');
}finally{await browser.close();}
