import {scienceText} from './science-learning.js';
import {$,escapeHTML,icon} from './ui.js';
import {OPERATIONS,operationState,operate,freshOperation,NO_SPOT,SAFETY_DONE} from './field-operation-model.js';
import {createPlayback} from './adventure/playback.js';
import {BRIDGE_SITES,bridgeExperiment,bindBridgePlacement,bridgeCrossing,bindBridgeCrossing} from './bridge-experiment.js';
import {SIGN_SITES,evacuationScene,bindSignPlacement} from './volcano-evacuation.js';
import {SHAKE_SPOTS,RIVER_ART,shakeScene,bindLegHold} from './safety-shake.js';
import {createChoiceLock} from './choice-lock.js';
const NO_SIGN='길 위 동그라미에 표지판을 먼저 세워 줘.';
// 2026-12-26 (예리 「86곳 막아 줘」): a wrong sign, spot, bridge, notice or safety follow-up locks the picks until the picture
// is pressed once. Kept in memory only: nothing is saved or counted, and nothing opens with time.
const LOOK={volcano:'빛나는 용암 자국을 눌러 무슨 일이 있었는지 다시 봐.',safety:'빛나는 곳을 눌러 떨어진 것을 다시 봐.',river:'빛나는 다리를 눌러 무슨 일이 있었는지 다시 봐.',city:'빛나는 그림을 눌러 화산재가 날리는 모습을 다시 봐.',after:'빛나는 그림을 눌러 다시 살펴봐.'};
const RIVER_CLUES=[
 ['erosion','깎인 물가',16,34],
 ['transport','움직이는 흙',49,61],
 ['deposit','쌓인 모래',81,39]
];
export function mountOperation({id,data,save,shell,sound,isAutoplayEnabled,onComplete,onBack}){
 const spec=OPERATIONS[id];let model=operationState(data.fieldOperation,id),message=id==='safety'&&model.step>0?SAFETY_DONE[model.step-1]:spec.goal,closed=false;
 let bridgePhase=null,bridgeTested=null,bridgeTimer=0,finishTimer=0,crossingCleanup=()=>{},crossTimer=0,clueTimer=0;
 // Place-then-run rounds: the volcano sign and the safety shake (step 0) share one flow and the lava* state.
 let lavaPhase=null,lavaTested=null,lavaTimer=0,holdCleanup=()=>{},lock=null,lockSaid='';
 const TRIAL={volcano:{sites:SIGN_SITES,action:'flow',place:'sign:',none:NO_SIGN,running:'용암이 흘러내려. 표지판 길이 어떻게 되는지 살펴봐.',sound:'observe',ms:1900},
  safety:{sites:SHAKE_SPOTS,action:'shake',place:'spot:',none:NO_SPOT,running:'모의 흔들림이야. 리버 주변을 잘 살펴봐.',sound:'alert',ms:1500}}[id];
 const inTrial=()=>id==='volcano'||id==='safety'&&model.step===0;
 shell(spec.title,`<main class="field-operation" style="--operation-bg:url('/assets/art/${spec.background}.webp')"><section class="operation-scene" aria-label="직접 조작하는 현장 모형"><div class="operation-progress"></div><div id="operation-board"></div><img class="operation-hero" src="/assets/river-hero.webp" alt="함께 작전하는 리버"></section><footer class="operation-footer"><p id="operation-message" role="status"></p><div class="operation-playback" hidden><button id="operation-auto" class="primary">자동 관찰</button></div><div class="operation-navigation">${id==='river'?'':'<button class="secondary" id="operation-back">관찰로</button><button class="secondary" id="operation-retry">다시 도전</button>'}<button class="primary" id="operation-finish" hidden>스테이지 완료 ${icon('arrow')}</button></div></footer></main>`,'operation-app');
 const board=$('#operation-board'),hero=$('.operation-hero');
 const button=(key,label,cls='')=>`<button class="operation-action ${cls}" data-operation="${key}">${label}</button>`;
 const illustration=(file,description)=>`<figure class="operation-illustration"><img src="/assets/${file}.webp" alt="${escapeHTML(description)}"></figure>`;
 const choices=options=>{
  const pair=[[options[0],options[1]],[options[2],options[3]]];
  if(model.step%2)pair.reverse();
  return `<div class="operation-choice">${pair.map(([key,label])=>button(key,label)).join('')}</div>`;
 };
 const sceneLabel=text=>`<h2 class="operation-task" tabindex="-1">${text}</h2>`;
 // Where the look-again button sits on the 1000×562 picture: the lava splash, what fell, or the washed bridge.
 function lookAt(){
  if(id==='volcano'&&SIGN_SITES[lavaTested]){const [x,y]=SIGN_SITES[lavaTested].at;return [x,y-30];}
  if(id==='safety'&&SHAKE_SPOTS[lavaTested]){const {at:[x,y],fall:{h,top}}=SHAKE_SPOTS[lavaTested];return [x,(top??y-h+10)+h/2];}
  if(id==='river'&&BRIDGE_SITES[bridgeTested]){const [[x0,y0],[x1,y1]]=BRIDGE_SITES[bridgeTested].ends;return [(x0+x1)/2,(y0+y1)/2-40];}
  return null;
 }
 const lookLine=()=>LOOK[id==='safety'&&model.step>=2?'after':id];
 // While shut, pressing the dimmed sign/River/bridge says where to look instead of picking it up: its spots would
 // come up under the glow, and pressing the tried spot again would count as looking (16번 운영에서 본 틈).
 const pickBlocked=()=>{if(!lock?.locked)return false;act('pick',true);return true;};
 const lookButton=()=>{
  if(!lock?.locked)return '';
  const at=lookAt();
  return `<button type="button" class="op-look${at?'':' is-picture'}" data-op-look${at?` style="left:${at[0]/10}%;top:${at[1]/5.62}%"`:''}><span>눌러서 다시 보기</span></button>`;
 };
 function riverClues(){
  const markers=RIVER_CLUES.map(([key,label,x,y])=>`<button type="button" class="river-clue" data-operation="observe:${key}" aria-pressed="${model.observed.includes(key)}" style="--clue-x:${x}%;--clue-y:${y}%">${icon('lens')}${icon('check')}<span>${label}</span></button>`).join('');
  return `<div class="river-clue-map"><figure class="river-clue-photo"><img src="/assets/art/river-field-clues-v3.webp" alt="왼쪽은 깎인 흙 물가, 가운데는 흙을 옮기는 물, 오른쪽은 쌓인 모래">${markers}</figure></div>`;
 }
 function render(){
  crossingCleanup();crossingCleanup=()=>{};holdCleanup();holdCleanup=()=>{};
  const background=id==='safety'&&model.step<2?'safety-island-classroom-v2':spec.background;
  $('.field-operation').style.setProperty('--operation-bg',`url('/assets/art/${background}.webp')`);
  $('.operation-progress').textContent=`현장 작전 ${Math.min(model.step+1,spec.steps)} / ${spec.steps}`;$('.operation-progress').hidden=spec.steps===1;
  $('#operation-message').innerHTML=scienceText(model.done?'작전 성공!':message,id);$('#operation-finish').hidden=!model.done;
  $('.operation-scene').dataset.operation=id;
  $('.operation-scene').dataset.step=model.step;
  $('.operation-scene').toggleAttribute('data-locked',!!lock?.locked);
  syncPlayback();
  hero.hidden=!model.done;
  hero.style.left=(model.done?82:8+model.step*18)+'%';hero.src=model.done?'/assets/hero-cheer.webp':'/assets/river-hero.webp';
  if(model.done){board.innerHTML=`<div class="operation-win"><span>${icon('flag',54)}</span><h2>내 관찰로 작전 성공!</h2><p>${escapeHTML({river:'물길의 흔적을 읽고 점검된 다리로 건넜어.',volcano:'용암이 흐르는 낮은 길을 피해 높은 길에 대피 표지판을 세웠어.',city:'화산재 관측 소식에 맞춰 주민을 도왔어.',safety:'몸 보호부터 안전한 집합까지 순서대로 해냈어.'}[id])}</p><strong>${model.attempts?'다시 살펴보고 해결했어':'관찰한 단서로 해결했어'}</strong></div>`;return;}
  if(id==='river'){
   board.innerHTML=sceneLabel(['사진 속 동그라미 세 곳을 눌러 봐','다리를 누른 뒤, 놓을 자리를 눌러 봐','리버를 끌어서 다리를 건너게 해 줘'][model.step])+(model.step===0?riverClues():model.step===1?bridgeExperiment(model.choice,bridgePhase,bridgeTested,`<div class="operation-center">${button('test',bridgePhase==='running'?'물이 흐르는 중…':bridgePhase==='held'?'다리가 버텼어':'물 흘려 시험하기','primary')}</div>`):bridgeCrossing());
  }else if(id==='volcano'){
   board.innerHTML=sceneLabel('표지판을 길 위 동그라미에 세우고 용암을 흘려 봐')+evacuationScene(model.choice,lavaPhase,lavaTested,`<div class="operation-center">${button('flow',lavaPhase==='running'?'용암이 흐르는 중…':lavaPhase==='held'?'표지판 길이 그대로야':'용암 흘려 보기','primary')}</div>`);
  }else if(id==='city'){
   const options=[['close','창문 닫기','open','창문 열기'],['inside','실내에서 안내 기다리기','outside','야외 활동 계속하기'],['notice','선생님과 확인한 재난 안내','rumor','확인 안 된 소식 전하기']][model.step];
   board.innerHTML=sceneLabel(['화산재가 날려. 창문을 어떻게 할까?','창문을 닫았어. 어디에서 기다릴까?','실내에 모였어. 어떤 소식을 전할까?'][model.step])+illustration(model.step===0?'city-eruption':'art/ash-classroom-v3',model.step===0?'화산재로 영향을 받은 마을을 나타낸 그림':'창문을 닫은 교실 안과 화산재가 날리는 바깥 풍경')+choices(options);
  }else if(model.step===0){
   board.innerHTML=sceneLabel('리버를 한 곳에 놓고 흔들어 봐')+shakeScene(model.choice,lavaPhase,lavaTested,`<div class="operation-center">${button('shake',lavaPhase==='running'?'흔들리는 중…':lavaPhase==='held'?'책상이 막아 줬어':'흔들어 보기','primary')}</div>`);
  }else if(model.step===1){
   board.innerHTML=sceneLabel('흔들리는 동안 책상 다리를 꼭 잡아')+`<div class="operation-safety-shelter" role="img" aria-label="책상 아래에서 책상 다리를 잡은 리버"><img class="sheltered-hero is-holding" src="/assets/art/hero-hold-leg-v1.webp" alt=""><img class="sheltering-desk" src="/assets/art/ui/school-desk.webp" alt=""></div><div class="operation-center"><button type="button" class="operation-action primary shake-hold" aria-pressed="false" aria-describedby="hold-help">책상 다리 꼭 잡기</button><span id="hold-help" class="bridge-sr">누르고 있는 동안 모의 흔들림이 이어져요. 멈출 때까지 손을 떼지 않아요.</span></div>`;
  }else{
   const options=[['stopped','선생님 따라 계단으로','lift','엘리베이터 타기'],['assembly','건물·담장에서 떨어진 넓은 곳','wall','담장 옆에 모이기']][model.step-2];
   board.innerHTML=sceneLabel(model.step===2?'모의 흔들림이 멈췄어':'밖에서는 어디에 모일까?')+illustration('art/safety-evacuation-garden-v2','건물과 담장에서 떨어진 넓은 집합 장소')+choices(options);
  }
  if(lock?.locked){
   (board.querySelector('.bridge-photo')||board.querySelector('.operation-illustration'))?.insertAdjacentHTML('beforeend',lookButton());
   const look=board.querySelector('[data-op-look]');
   if(look)look.onclick=()=>{
    if(lock?.press('look')!=='open')return;
    lock=null;message=lockSaid||'다시 봤어. 이제 다시 골라 봐.';lockSaid='';sound('good',{force:true});render();
    (board.querySelector('.bridge-grip,.operation-choice button')||board.querySelector('.operation-task'))?.focus({preventScroll:true});
   };
  }
  for(const b of board.querySelectorAll('[data-operation]'))b.onclick=()=>act(b.dataset.operation,true);
  if(id==='river'&&model.step===2)crossingCleanup=bindBridgeCrossing(board,{
   reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
   say:text=>{message=text;$('#operation-message').innerHTML=scienceText(text,id);sound('good',{force:true});},
   arrive:()=>{message='조사 깃발에 도착했어!';$('#operation-message').textContent=message;crossTimer=setTimeout(()=>{if(!closed)act('cross',true);},1300);}
  });
  const flowLava=TRIAL&&board.querySelector(`[data-operation="${TRIAL.action}"]`);
  if(flowLava){
   // Without a sign (or River) the button looks locked but still answers a press with what to do first.
   flowLava.disabled=lavaPhase==='running'||lavaPhase==='held';
   flowLava.setAttribute('aria-disabled',String(!Object.hasOwn(TRIAL.sites,model.choice)));
   bindSignPlacement(board,{place:site=>act(TRIAL.place+site,true),blocked:pickBlocked,miss:()=>{
    message=id==='volcano'?'표지판을 길 위 동그라미 안에 세워 봐.':NO_SPOT;
    $('#operation-message').textContent=message;
   },...id==='safety'&&{art:RIVER_ART,selecting:'동그라미 자리를 눌러 리버를 놓아 봐.'}});
  }
  const hold=board.querySelector('.shake-hold');
  if(hold){
   const shelter=board.querySelector('.operation-safety-shelter'),still=()=>shelter.classList.remove('is-shaking');
   holdCleanup=bindLegHold(hold,{ms:2600,
    start:()=>{shelter.classList.add('is-shaking');message='흔들리는 동안 손을 떼지 말고 기다려.';$('#operation-message').textContent=message;sound('alert',{force:true});},
    release:()=>{still();act('let-go',true);},
    done:()=>{still();act('hold',true);}});
  }
  const testBridge=board.querySelector('[data-operation="test"]');
  if(testBridge){
   testBridge.disabled=!Object.hasOwn(BRIDGE_SITES,model.choice)||bridgePhase==='running'||bridgePhase==='held';
   bindBridgePlacement(board,{place:site=>act('bridge:'+site,true),blocked:pickBlocked,miss:()=>{
    message='다리 그림을 강 위의 점선 안에 놓아 봐.';
    $('#operation-message').textContent=message;
   }});
  }
 }
 function runBridgeTest(){
  if(!Object.hasOwn(BRIDGE_SITES,model.choice)||bridgePhase==='running'||bridgePhase==='held')return;
  const result=operate(id,model,'test'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  bridgeTested=model.choice;bridgePhase='running';
  message='물이 두 받침에 닿고 있어. 다리가 버티는지 살펴봐.';
  sound('water',{force:true});render();
  bridgeTimer=setTimeout(()=>{
   if(closed)return;
   bridgePhase=result.ok?'held':'washed';message=result.message;
   if(!result.ok){applyResult('test',result,true);return;}
   render();
   bridgeTimer=setTimeout(()=>{
    if(closed)return;
    bridgePhase=null;bridgeTested=null;applyResult('test',result,true);
   },reduced?220:820);
  },reduced?200:920);
 }
 // Volcano: the lava runs down the low ground first; safety: the room shakes. The result picture stays while its message is read.
 function runLava(){
  if(lavaPhase==='running'||lavaPhase==='held')return;
  if(!Object.hasOwn(TRIAL.sites,model.choice)){message=TRIAL.none;$('#operation-message').textContent=message;sound('retry',{force:true});return;}
  const result=operate(id,model,TRIAL.action),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  lavaTested=model.choice;lavaPhase='running';
  message=TRIAL.running;
  sound(TRIAL.sound,{force:true});render();
  lavaTimer=setTimeout(()=>{
   if(closed)return;
   lavaPhase=result.ok?'held':'blocked';message=result.message;
   if(!result.ok){applyResult(TRIAL.action,result,true);return;}
   render();
   lavaTimer=setTimeout(()=>{if(closed)return;lavaPhase=null;lavaTested=null;applyResult(TRIAL.action,result,true);},reduced?220:1600);
  },reduced?200:TRIAL.ms);
 }
 function act(action,manual){
  if(closed||clueTimer)return;
  if(manual)playback.stop();
  if(lock?.locked){
   message=lookLine();sound('retry',{force:true});render();
   board.querySelector('[data-op-look]')?.focus({preventScroll:true});return;
  }
  if(inTrial()){
   if(lavaPhase==='running'||lavaPhase==='held')return;
   if(action===TRIAL.action){runLava();return;}
   lavaPhase=null;lavaTested=null;
  }
  if(id==='river'&&model.step===1){
   if(bridgePhase==='running'||bridgePhase==='held')return;
   if(action==='test'){runBridgeTest();return;}
   bridgePhase=null;bridgeTested=null;
  }
  applyResult(action,operate(id,model,action),manual);
 }
 function applyResult(action,result,manual){
  const focusedAuto=document.activeElement===$('#operation-auto'),wasDone=model.done;
  const marker=id==='river'&&model.step===0?board.querySelector(`[data-operation="${action}"]`):null;
  // A wrong pick (not a missing one) locks until the result picture is looked at again.
  if(result.ok===false&&(action===TRIAL?.action&&Object.hasOwn(TRIAL.sites,lavaTested)||action==='test'&&Object.hasOwn(BRIDGE_SITES,bridgeTested)||id==='city'||id==='safety'&&model.step>=2)){lock=createChoiceLock({pick:['pick'],look:['look']});lock.press('pick',{missed:true});}
  model=result.state;message=result.message;
  // While shut the line points at the glow; what happened (and its recorded 「try another」) is said once it is looked at.
  if(lock?.locked&&result.ok===false){lockSaid=message;message=lookLine();}
  // The win screen shows briefly, then the reward opens by itself; the finish button skips the wait.
  if(model.done&&!wasDone){clearTimeout(finishTimer);finishTimer=setTimeout(finish,2400);}
  if(result.changed){data.fieldOperation=model;save();}
  sound(model.done&&!wasDone?'complete':/^(sign|spot):/.test(action)&&result.changed?'place':marker||result.ok?'good':'retry',{force:true});
  if(marker){
   marker.setAttribute('aria-pressed','true');
   $('#operation-message').innerHTML=scienceText(message,id);
   syncPlayback();
   if(model.step===1)clueTimer=setTimeout(()=>{
    const focusNext=board.contains(document.activeElement)||focusedAuto&&document.activeElement===document.body;
    clueTimer=0;render();
    if(focusNext)board.querySelector('.operation-task')?.focus({preventScroll:true});
   },1200);
   return;
  }
  render();
  if(manual){
   const target=model.done?$('#operation-finish'):board.querySelector(action==='let-go'?'.shake-hold':`[data-operation="${action.startsWith('bridge:')?'test':action.startsWith('sign:')?'flow':action.startsWith('spot:')?'shake':action}"]`)||board.querySelector('.operation-task');
   target?.focus({preventScroll:true});
  }
 }
 const pendingObservations=()=>{
  if(model.done)return [];
  if(id==='river'&&model.step===0)return RIVER_CLUES.filter(([key])=>!model.observed.includes(key)).map(([key])=>'observe:'+key);
  return [];
 };
 let frame=0,lastFrame=0;
 const playback=createPlayback({onChange:syncPlayback});
 const canAutoObserve=()=>!closed&&isAutoplayEnabled()&&pendingObservations().length>0;
 function syncPlayback(){
  const available=canAutoObserve();
  $('.operation-playback').hidden=!available;
  $('#operation-auto').textContent=playback.playing?'관찰 멈춤':'자동 관찰';
  $('#operation-auto').setAttribute('aria-pressed',String(playback.playing));
  if(!available)playback.stop();
 }
 function tick(now){
  if(closed||document.hidden||document.querySelector('dialog[open]'))playback.stop();
  playback.update(lastFrame?now-lastFrame:0);lastFrame=now;
  if(playback.playing)frame=requestAnimationFrame(tick);
 }
 playback.configure({ready:canAutoObserve,interval:1800,advance:()=>act(pendingObservations()[0],false)});
 $('#operation-auto').onclick=()=>{
  if(playback.playing){playback.stop();return;}
  cancelAnimationFrame(frame);lastFrame=0;
  if(playback.start())frame=requestAnimationFrame(tick);
 };
 const back=$('#operation-back'),retry=$('#operation-retry');
 if(back)back.onclick=onBack;else if(id==='river')$('#back').onclick=onBack;
 if(retry)retry.onclick=()=>{
  clearTimeout(finishTimer);clearTimeout(lavaTimer);lavaPhase=null;lavaTested=null;lock=null;lockSaid='';playback.stop();model=freshOperation();message=spec.goal;data.fieldOperation=model;save();render();
  board.querySelector('.operation-task')?.focus({preventScroll:true});
 };
 function finish(){clearTimeout(finishTimer);if(model.done&&!closed&&!document.querySelector('dialog[open]')){closed=true;onComplete();}}
 $('#operation-finish').onclick=finish;
 const stopPlayback=()=>{if(document.hidden)playback.stop();};
 document.addEventListener('visibilitychange',stopPlayback);
 window.addEventListener('observation-autoplay-change',syncPlayback);
 render();return()=>{closed=true;crossingCleanup();holdCleanup();clearTimeout(clueTimer);clearTimeout(crossTimer);clearTimeout(bridgeTimer);clearTimeout(lavaTimer);clearTimeout(finishTimer);playback.stop();cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',stopPlayback);window.removeEventListener('observation-autoplay-change',syncPlayback);};
}
