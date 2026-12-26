import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {bridgeDrag} from './bridge-test-controls.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_PATH?pathToFileURL(process.env.PLAYWRIGHT_PATH).href:'playwright');
const out=process.env.CHECK_OUT||'.work/field-operations';
await fs.mkdir(out,{recursive:true});
const sizes=(process.env.CHECK_SIZES||'667x375,915x412,830x515,1024x600,1024x768,1280x800,1920x1080').split(',').map(size=>size.split('x').map(Number));
const operations={
 river:['observe:erosion','observe:transport','observe:deposit','bridge:bank','test','bridge:sand','test','bridge:checked','test','cross'],
 volcano:['sign:low','flow','sign:crater','flow','sign:high','flow'],
 city:['open','close','inside','notice'],
 safety:['spot:shelf','shake','spot:window','shake','spot:desk','shake','let-go','hold','lift','stopped','wall','assembly']
};
const results=[],errors=[],httpErrors=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
async function bridgeSprite(page,state){
 const image=page.locator(`.bridge-photo image[data-bridge-model="${state}"]`);
 const decoded=await image.evaluate(async el=>{
  const img=new Image();img.src=el.getAttribute('href');await img.decode();
  return img.naturalWidth>img.naturalHeight*3?img.src:'';
 });
 assert.match(decoded,/\/river-footbridge-v1\.webp$/);
}
async function inspect(page,label){
 await page.evaluate(()=>Promise.all([...document.querySelectorAll('#operation-board img')].map(img=>img.decode())));
 await page.waitForTimeout(80);
 const issues=await page.evaluate(()=>{
  const issues=[],app=document.querySelector('#app');
  const scene=document.querySelector('.operation-scene');
  if(scene.dataset.operation==='safety'){
   const expected=Number(scene.dataset.step)<2?'safety-island-classroom-v2':'safety-evacuation-garden-v2';
   if(!getComputedStyle(document.querySelector('.field-operation')).getPropertyValue('--operation-bg').includes(expected))issues.push('safety background does not match the action');
  }
  const inside=r=>r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
  for(const e of [document.documentElement,app,document.querySelector('#operation-board')]){
   if(e.scrollHeight>e.clientHeight+2||e.scrollWidth>e.clientWidth+2)issues.push('scroll '+e.tagName+'.'+e.className);
  }
  for(const button of document.querySelectorAll('button')){
   if(!button.checkVisibility())continue;
   const r=button.getBoundingClientRect(),label=button.textContent.trim()||button.ariaLabel;
   if(!inside(r))issues.push('outside '+label);
   else if(!button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push('covered '+label);
   if(r.width<47.5||r.height<47.5)issues.push('small '+label);
  }
  for(const e of document.querySelectorAll('.operation-heading h1,.operation-task,#operation-message,.operation-win')){
   if(!e.checkVisibility())continue;
   if(!inside(e.getBoundingClientRect()))issues.push('text outside '+e.className);
  }
  return issues;
 });
 results.push({label,issues});
 if(issues.length||/-(start|done)$/.test(label))await page.screenshot({path:`${out}/${label}.png`,animations:'disabled'});
}
// 2026-12-26: a wrong pick locks the picks until the picture of what happened is pressed once (touch, keyboard or mouse).
async function lookAgain(page,label,width,height,touch){
 const look=page.locator('[data-op-look]');
 await look.waitFor();await inspect(page,label+'-locked');
 // While shut the line points at the glow; what happened is said once it is looked at.
 assert.match(await page.locator('#operation-message').textContent(),/^빛나는/);
 if(width>=1024&&height>=768)await page.screenshot({path:`${out}/${label}-locked.png`,animations:'disabled'});
 // 16번 운영에서 본 틈: while shut, a press where an answer is must not land on the glow (that would open it without looking).
 // Pressed by screen position, as a finger does: the dimmed sign/River/bridge is not picked up, so its spots never come up under the glow.
 const underGlow=()=>page.evaluate(()=>[...document.querySelectorAll('.operation-scene :is([data-operation],[data-evac-place],[data-bridge-place],.operation-choice button)')]
  .filter(e=>!e.hidden&&!e.closest('[data-op-look]')&&e.getClientRects().length)
  .filter(e=>{const r=e.getBoundingClientRect();return [[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]].some(([fx,fy])=>document.elementFromPoint(r.x+r.width*fx,r.y+r.height*fy)?.closest('[data-op-look]'));})
  .map(e=>e.dataset.operation||e.dataset.evacPlace||e.dataset.bridgePlace||e.textContent.trim()));
 assert.deepEqual(await underGlow(),[],label+': an answer sits under the glow');
 const grip=page.locator('.operation-scene :is(.evac-grip,.bridge-grip)').first();
 if(await grip.count()){
  const g=await grip.boundingBox(),x=g.x+g.width/2,y=g.y+g.height/2;
  if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  assert.equal(await page.locator('.operation-scene :is([data-evac-place],[data-bridge-place]):not([hidden])').count(),0,label+': the dimmed piece was picked up while shut');
  assert.match(await page.locator('#operation-message').textContent(),/^빛나는/);assert.equal(await look.count(),1);
  assert.deepEqual(await underGlow(),[],label+': an answer sits under the glow after pressing the piece');
 }
 if(width===1024&&height===768){await look.focus();await look.press('Enter');}else if(touch)await look.tap();else await look.click();
 await look.waitFor({state:'detached'});
 assert.match(await page.locator('#operation-message').textContent(),/^(?!빛나는)\S/);
}
try{
 for(const [width,height]of sizes){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage(),touch=width<1100?await context.newCDPSession(page):null;page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)httpErrors.push({url:r.url(),status:r.status()});});
  await page.goto(process.env.CHECK_URL||'http://localhost:5177');
  await page.locator('#settings').click();await page.locator('#admin-setting').evaluate(e=>e.click());
  for(const [id,actions]of Object.entries(operations)){
   const index=['river','volcano','rocks','city','safety'].indexOf(id);
   await page.evaluate(async({index,id})=>{
    const main=await import('/src/main.js');
    main.state().drafts[id]={step:1,passed:[],data:{}};
    await main.navigate('operation',{index});
   },{index,id});
   await page.waitForSelector('#operation-board');await page.evaluate(()=>document.fonts.ready);
   assert.equal(await page.locator('.operation-model-note').count(),0);
   if(id==='river'){
    assert.equal(await page.locator('#operation-back,#operation-retry,.operation-sites').count(),0);
    assert.equal(await page.locator('.river-clue-photo .river-clue[aria-pressed="false"]').count(),3);
    assert.equal(await page.locator('#operation-auto').isVisible(),false);
   }
   await inspect(page,`${width}x${height}-${id}-start`);
   for(const [n,action]of actions.entries()){
    // Volcano (7번 고도화 3): the sign goes by drag, by press-then-spot and by keyboard; every wrong spot still runs the lava.
    if(id==='volcano'&&action.startsWith('sign:')){
     const site=action.slice(5);
     assert.equal(await page.locator('[data-evac-drop]').count(),3);
     if(site==='low')await bridgeDrag(page,site,touch,'data-evac-drop');
     else if(site==='crater'){
      await page.locator('.evac-grip').tap();const target=page.locator('[data-evac-place="crater"]');
      await target.waitFor();await inspect(page,`${width}x${height}-volcano-sign-selected`);await target.tap();
     }else{const grip=page.locator('.evac-grip');await grip.focus();await grip.press('ArrowRight');await grip.press('ArrowRight');await grip.press('Enter');}
     assert.equal(await page.locator('.evac-map').getAttribute('data-evac-choice'),site);
     assert.equal(await page.locator('[data-operation="flow"]').getAttribute('aria-disabled'),'false');
     await inspect(page,`${width}x${height}-${id}-${n}`);continue;
    }
    if(id==='volcano'&&action==='flow'){
     const site=actions[n-1].slice(5),success=site==='high';
     await page.locator('[data-operation="flow"]').click();
     await page.locator(`.evac-map[data-evac-phase="${success?'held':'blocked'}"]`).waitFor();
     assert.equal(await page.locator(`.evac-sign[data-evac-sign="${success?'held':'blocked'}"]`).count(),1);
     if(!success){
      assert.equal(await page.locator('.evac-splash').count(),1);
      // Locked until a sign stands again (7번 고도화 보완 5): a press only says to set the sign first.
      const flow=page.locator('[data-operation="flow"]');
      assert.equal(await flow.getAttribute('aria-disabled'),'true');
      // aria-disabled keeps it pressable for people; Playwright needs force to press it.
      await flow.click({force:true});assert.equal(await page.locator('#operation-message').textContent(),'빛나는 용암 자국을 눌러 무슨 일이 있었는지 다시 봐.');
      assert.equal(await page.locator('.evac-map').getAttribute('data-evac-phase'),'blocked');
      await lookAgain(page,`${width}x${height}-${id}-${n}`,width,height,touch);
      await flow.click({force:true});assert.equal(await page.locator('#operation-message').textContent(),'길 위 동그라미에 표지판을 먼저 세워 줘.');
     }
     await inspect(page,`${width}x${height}-${id}-${n}`);
     if(success)await page.locator('.operation-win').waitFor();
     continue;
    }
    // Safety (2026-12-25): River goes in by drag, by press-then-spot and by keyboard; every spot shakes and shows what happens.
    if(id==='safety'&&action.startsWith('spot:')){
     const site=action.slice(5);
     assert.equal(await page.locator('[data-evac-drop]').count(),3);
     if(site==='shelf')await bridgeDrag(page,site,touch,'data-evac-drop');
     else if(site==='window'){
      await page.locator('.evac-grip').tap();const target=page.locator('[data-evac-place="window"]');
      await target.waitFor();await inspect(page,`${width}x${height}-safety-river-selected`);await target.tap();
     }else{const grip=page.locator('.evac-grip');await grip.focus();for(const key of ['ArrowRight','ArrowRight','ArrowRight','Enter'])await grip.press(key);}
     assert.equal(await page.locator('.shake-map').getAttribute('data-shake-choice'),site);
     assert.equal(await page.locator('[data-operation="shake"]').getAttribute('aria-disabled'),'false');
     await inspect(page,`${width}x${height}-${id}-${n}`);continue;
    }
    if(id==='safety'&&action==='shake'){
     const success=actions[n-1]==='spot:desk',shake=page.locator('[data-operation="shake"]');
     await shake.click();
     await page.locator(`.shake-map[data-shake-phase="${success?'held':'blocked'}"]`).waitFor();
     assert.equal(await page.locator('.shake-fall').count(),1);
     if(!success){
      // River jumped back before anything came down, and stays there to be picked up again.
      assert.equal(await page.locator('.shake-river[data-shake-river="back"]').count(),1);
      assert.equal(await page.locator('.shake-map .evac-on-map').count(),1);
      assert.equal(await shake.getAttribute('aria-disabled'),'true');
      await shake.click({force:true});assert.equal(await page.locator('#operation-message').textContent(),'빛나는 곳을 눌러 떨어진 것을 다시 봐.');
      await lookAgain(page,`${width}x${height}-${id}-${n}`,width,height,touch);
      await shake.click({force:true});assert.equal(await page.locator('#operation-message').textContent(),'리버를 동그라미 자리에 먼저 놓아 줘.');
     }
     await inspect(page,`${width}x${height}-${id}-${n}`);
     if(success)await page.locator('.shake-hold').waitFor();
     continue;
    }
    // Holding the leg: a short touch or click lets go too early; Space held to the end finishes.
    if(id==='safety'&&(action==='let-go'||action==='hold')){
     const hold=page.locator('.shake-hold');
     if(action==='let-go'){
      const box=await hold.boundingBox(),at={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
      if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]});else{await page.mouse.move(at.x,at.y);await page.mouse.down();}
      await page.locator('.operation-safety-shelter.is-shaking').waitFor();await page.waitForTimeout(500);
      if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();
      await page.locator('#operation-message',{hasText:'손을 뗐어'}).waitFor();
      assert.equal(await page.locator('.operation-safety-shelter.is-shaking').count(),0);
     }else{
      await hold.focus();await page.keyboard.down('Space');await page.waitForTimeout(2900);await page.keyboard.up('Space');
      await page.locator('[data-operation="stopped"]').waitFor();
     }
     await inspect(page,`${width}x${height}-${id}-${n}`);continue;
    }
    if(id==='river'&&action.startsWith('bridge:')){
     const site=action.slice(7);
     if(site==='bank'){
      assert.equal(await page.locator('.bridge-spot,button[data-operation^="bridge:"]').count(),0);
      assert.equal(await page.locator('[data-bridge-drop]').count(),3);
      await bridgeDrag(page,null,touch);
      assert.equal(await page.locator('[data-operation="test"]').isDisabled(),true);
     }
     if(width===1024&&site==='checked'){
      // The checked pair is the third place (2026-12-26), so the keyboard steps past the other two.
      const grip=page.locator('.bridge-grip');for(const key of ['ArrowDown','ArrowDown','ArrowDown','Enter'])await grip.press(key);
     }else if(site==='sand'){
      await page.locator('.bridge-grip').tap();
      const target=page.locator('[data-bridge-place="sand"]');
      await target.waitFor();await inspect(page,`${width}x${height}-bridge-selected`);await target.tap();
     }else await bridgeDrag(page,site,touch);
     if(site==='bank'){
      await bridgeDrag(page,'sand',touch);
      assert.equal(await page.locator('.bridge-map').getAttribute('data-bridge-choice'),'sand');
      await bridgeDrag(page,'bank',touch);
     }
     assert.equal(await page.locator('.bridge-map').getAttribute('data-bridge-choice'),site);
     await bridgeSprite(page,'placed');
     if(width===667||width===1024&&height===768)await page.screenshot({path:`${out}/${width}x${height}-${action.replace(':','-')}.png`});
    }else if(action==='cross'){
     // Walk River over the bridge stop by stop with the step button until the flag is reached.
     for(let k=0;k<6&&!(await page.locator('#operation-finish').isVisible());k++){
      if(await page.locator('[data-crossing-step]:not(:disabled)').count())await page.locator('[data-crossing-step]').click();
      await page.waitForTimeout(2600);
     }
    }else if(action.startsWith('observe:')){
     const marker=page.locator(`[data-operation="${action}"]`);
     const center=await marker.boundingBox();
     if(touch)await marker.tap();else await marker.click();
     await marker.and(page.locator('[aria-pressed="true"]')).waitFor();
     // A tap leaves every button's 2px press nudge (button:active) on for a moment; compare once it has let go.
     await marker.evaluate(e=>new Promise(done=>{const t=()=>getComputedStyle(e).transform==='none'?done():requestAnimationFrame(t);t();}));
     assert.deepEqual(await marker.boundingBox(),center);
     assert.equal(await page.locator('.river-clue[aria-pressed="true"]').count(),n+1);
     if(action==='observe:deposit')assert.equal(await page.locator('[data-operation="test"]').isDisabled(),true);
    }else await page.locator(`[data-operation="${action}"]`).click();
    if(id==='river'&&action==='test'){
     const success=actions[n-1]==='bridge:checked';
     await page.locator('.bridge-map[data-bridge-phase="'+(success?'held':'washed')+'"]').waitFor();
     if(!success)assert.equal(await page.locator('[data-operation="test"]').isDisabled(),true);
     await bridgeSprite(page,success?'held':'washed');
     if(success){
      await page.locator('.crossing-river').waitFor();
      await bridgeSprite(page,'held');
     }
    }
    await inspect(page,`${width}x${height}-${id}-${n}`);
    if(id==='city'&&action==='open'||id==='safety'&&['lift','wall'].includes(action)||id==='river'&&action==='test'&&actions[n-1]!=='bridge:checked')await lookAgain(page,`${width}x${height}-${id}-${n}`,width,height,touch);
   }
   assert.equal(await page.locator('#operation-finish').isVisible(),true);
   await inspect(page,`${width}x${height}-${id}-done`);
   if(id==='river')await page.evaluate(async()=>{
    const main=await import('/src/main.js');delete main.state().drafts.river.data.fieldOperation;await main.navigate('operation',{index:0});
   });else await page.locator('#operation-retry').click();
   assert.equal(await page.locator('#operation-finish').isVisible(),false);
   if(id==='river'){
    assert.equal(await page.locator('#operation-speed').count(),0);
    await page.locator('#settings').tap();await page.locator('#autoplay-setting').check();await page.locator('#settings-close').tap();
    await page.locator('#operation-auto').click();
    await page.locator('#operation-auto').click();
    await page.waitForTimeout(700);
    const observed=await page.evaluate(async id=>(await import('/src/main.js')).state().drafts[id].data.fieldOperation.observed,id);
    assert.equal(observed.length,1,'pausing holds the current observation');
    await page.locator('#operation-auto').click();
    await page.locator('#operation-auto').waitFor({state:'hidden'});
    const saved=await page.evaluate(async id=>(await import('/src/main.js')).state().drafts[id].data.fieldOperation,id);
    assert.equal(saved.step,1,'autoplay stops before choosing an answer');
    assert.equal(saved.choice,null);
    assert.equal(saved.done,false);
    await page.locator('.bridge-grip').waitFor();
    await page.locator('#settings').tap();await page.locator('#autoplay-setting').uncheck();await page.locator('#settings-close').tap();
    await inspect(page,`${width}x${height}-${id}-auto-handoff`);
   }
  }
  await context.close();console.log(`Checked operations at ${width}x${height}`);
 }
}finally{
 await fs.writeFile(`${out}/results.json`,JSON.stringify({results,errors,httpErrors},null,2));await browser.close();
}
console.log(`${results.filter(r=>!r.issues.length).length}/${results.length} operation states fit; ${errors.length} runtime errors.`);
if(results.some(r=>r.issues.length)||errors.length||httpErrors.length)process.exitCode=1;
