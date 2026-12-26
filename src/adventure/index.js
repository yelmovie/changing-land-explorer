import {SCIENCE_LEARNING,scienceText} from '../science-learning.js';
import {$, icon, escapeHTML} from '../ui.js';
import {capture,evidenceCard} from '../explore-ui.js';
import {PHASES,TOOL_ASSETS,revisitPhase,completePhase} from './rules.js';
import {setup as river} from './river.js';
import {setup as volcano} from './volcano.js';
import {setup as rocks} from './rocks.js';
import {setup as city} from './city.js';
import {setup as safety} from './safety.js';
import {HINTS,recordHint} from './hints.js';
import {hintLevel} from '../hint-level.js';
import {createGame,destroyGame} from '../phaser-lifecycle.js';
import {backgroundForAsset,STAGE_BACKGROUNDS,STAGE_ASSETS,SHARED_STAGE_ASSETS} from '../stage-art.js';
import {STAGES} from '../model.js';
import {enter,isAutoplayEnabled,navigate} from '../main.js';
import {createPlayback} from './playback.js';
import {voiceBusy} from '../sound.js';
import {playGuideText} from '../guide-voice.js';

const SETUP={river,volcano,rocks,city,safety};
const ACTION_CUES={
 river:[['물뿌리개를 누르면 물이 나와. 다시 누르면 멈춰.','물의 양을 바꿔 같은 언덕을 관찰해 봐.','물이 흐른 뒤 흙이 깎인 곳을 찾아 눌러 봐.'],['숫자를 눌러 상류를 관찰해 봐.','숫자를 눌러 하류를 관찰해 봐.','관찰 카드를 상류와 하류의 빈 점선 칸에 놓아 줘.']],
 volcano:[['빛나는 자리에 재료를 차례로 놓아 봐.','주사기 손잡이를 아래로 천천히 밀어 줘.','그림에서 물이 나온 곳을 누르고, 물길의 점을 이어 봐.'],['숫자를 눌러 네 분출물을 기록해 봐.','비교 카드를 고른 뒤 놓을 칸을 눌러 봐.','비교 카드를 고른 뒤 놓을 칸을 눌러 봐.']],
 rocks:[['붓 끝으로 먼지를 문질러 줘. 돌을 직접 문질러도 돼.','세 곳을 확대하고 색과 알갱이를 골라 봐.','세 곳을 확대하고 색과 알갱이를 골라 봐.'],['주문에 맞는 표본을 반짝이는 상자로 끌어 줘.','기준 기록과 새 표본을 비교해 알맞은 표본함에 끌어 줘.','기준 기록과 새 표본을 비교해 알맞은 표본함에 끌어 줘.']],
 city:[['두 사진을 차례로 눌러 봐.','사진 위 손잡이를 좌우로 움직여 봐.','두 사진을 차례로 눌러 봐.'],['맞는 포스터를 안내판에 붙여 줘.','맞는 포스터를 안내판에 붙여 줘.','맞는 포스터를 안내판에 붙여 줘.']],
 safety:[['위험 표시를 위험한 곳에 붙여 줘.','리버를 책상 아래로 옮기거나, 책상 아래를 눌러 줘.','책상 다리를 잡고 기다려 줘.'],['가까운 통로를 눌러 리버를 출구와 운동장으로 안내해.','이번엔 다른 교실이야. 위험 구역을 피해 운동장까지 걸어 봐.','건물·담장·전신주를 피해 공터까지 걸어 봐.']]
};
// Menu alternatives to dragging stay available but never glow as the next step.
const FALLBACK_ACTIONS=new Set(['volcano-build-choice','volcano-output-choice','volcano-compare-choice','river-field-connect']);
const UI=name=>'art/ui/'+name;
// Reading surfaces use a quiet, inset outline instead of artwork that competes with text.
const PAPER_COLORS=new Set([0xfff8e8,0xfff7df,0xfff5d9,0xfff8e5,0xf8f0d8,0xfff4d8,0xfff7e2,0xfff8e6]);
const SLICES={'parchment-panel':[52,52,52,52],'paper-card':[36,36,32,40],'glass-pane':[16,16,16,16]};
const TOOLS={
  volcano:{id:'lens',stage:'river',name:'물길 렌즈',label:'크게 보기'},
  rocks:{id:'camera',stage:'volcano',name:'비교 카메라',label:'두 돌 비교'},
  city:{id:'box',stage:'rocks',name:'표본 상자',label:'내 표본 보기'},
  safety:{id:'compass',stage:'city',name:'안전 나침반',label:'위험 둘러보기'}
};

/** Phaser owns scene objects and gestures; DOM owns navigation, narration and keyboard controls. */
export function mount(ctx) {
  const chapter=revisitPhase(ctx.data,ctx.step), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const riverLab=ctx.s.id==='river'&&ctx.step===0;
  const backdrop=`url('/assets/${backgroundForAsset(STAGE_BACKGROUNDS[ctx.s.id][ctx.step])}.webp')`;
  ctx.root.style.setProperty('--activity-backdrop',backdrop);
  const page=ctx.root.closest('.adventure-page'), heading=$('.adventure-heading',page);
  page.style.setProperty('--activity-backdrop',backdrop);
  page.style.setProperty('--stage-accent',ctx.s.color);
 page.classList.toggle('safety-classroom',ctx.s.id==='safety'&&ctx.step===0);
  let game,closed=false,hooks,activeScene,phaseDone=false,toolHandler=null,zoomed=false;
  let restarting=false,focusInstruction=false,autoplayNext=false;
  let sceneCleanups=[];
  let hintIndex=0,initialHint='';
  // gate: the scene's wrong-pick lock (miss-lock.js). While it is shut no hint or pick prompt covers its line.
  let misses=0,quietTimer=0,autoShown=0,autoCue='',said=0,missSaid=-1,hintOverride=null,gate=null;
  ctx.root.innerHTML='<div class="phaser-stage" id="phaser-stage"></div><div class="stage-loader" role="status">리버가 탐험 도구를 꺼내고 있어요…</div><div id="quest-meter" role="status"></div>';
  const next=$('#next');
  const narration=$('.river-narrator>div',page);
  narration.tabIndex=0; narration.setAttribute('role','region');narration.setAttribute('aria-label','리버의 탐구 안내');
  const toolMenu=$('.activity-tools',page);toolMenu.hidden=true;
  $('.topbar .nav-group',ctx.root.closest('#app')).append(toolMenu);
  const dismissTools=()=>{toolMenu.open=false;toolMenu.querySelector('summary').focus({preventScroll:true});};
  for(const button of toolMenu.querySelectorAll('button'))button.addEventListener('click',dismissTools);
  const closeTools=event=>{if(event.key==='Escape'&&toolMenu.open){toolMenu.open=false;toolMenu.querySelector('summary').focus();}else if(event.type==='pointerdown'&&!toolMenu.contains(event.target))toolMenu.open=false;};
  document.addEventListener('pointerdown',closeTools,true);document.addEventListener('keydown',closeTools,true);
  // Autoplay demonstrates actions while leaving answer choices to the learner.
  const playbackBar=document.createElement('div');playbackBar.className='activity-playback';playbackBar.hidden=true;
  const autoButton=document.createElement('button');
  autoButton.id='observation-auto';autoButton.type='button';autoButton.className='secondary';autoButton.hidden=true;
  playbackBar.append(autoButton);ctx.controls.before(playbackBar);
  let auto=null;
  const playback=createPlayback({onChange:paintAuto});
  const showAuto=()=>isAutoplayEnabled()&&auto&&(!phaseDone||auto.allowWhenComplete)&&playback.ready;
  function guideAction(){
    // Direction pads are free choices; never highlight one direction as the next step.
    const candidates=[...ctx.controls.querySelectorAll('.action-buttons button:not(:disabled):not([id^="route-"])')].filter(b=>!FALLBACK_ACTIONS.has(b.id));
    const suggested=phaseDone?next:showAuto()&&!auto.observed?autoButton:candidates.length===1?candidates[0]:candidates.find(b=>b.classList.contains('primary'));
    for(const button of [autoButton,next,...ctx.controls.querySelectorAll('.action-buttons button')]){
      const on=button===suggested; if(button.classList.contains('suggested')!==on)button.classList.toggle('suggested',on);
    }
  }
  function paintAuto(){
    if(!showAuto()){
      if(playback.playing)stopAuto();
      playbackBar.hidden=true;
      if(!autoButton.hidden)autoButton.hidden=true;
      if(autoButton.getAttribute('aria-pressed')==='true')autoButton.setAttribute('aria-pressed','false');
      guideAction();
      return;
    }
    playbackBar.hidden=false;
    if(autoButton.hidden)autoButton.hidden=false;
    if(autoButton.disabled===playback.ready)autoButton.disabled=!playback.ready;
    const label=playback.playing?'직접 해 보기':'자동 재생';
    guideAction();
    if(autoButton.dataset.state===label&&autoButton.title===auto.label)return;
    autoButton.dataset.state=label;autoButton.title=auto.label;
    autoButton.textContent=(playback.playing?'Ⅱ ':'▶ ')+label;
    autoButton.setAttribute('aria-label',auto.label+' '+label);
    autoButton.setAttribute('aria-pressed',String(playback.playing));
  }
  function stopAuto(){playback.stop();}
  function startAuto(){
    if(!showAuto()||document.hidden||document.querySelector('dialog[open]'))return;
    const work=chapter.work[chapter.phase];
    if(!phaseDone){work.operationHelp=true;ctx.save();}
    toolMenu.open=false;playback.start();paintAuto();
  }
  autoButton.onclick=()=>playback.playing?stopAuto():startAuto();
  function manual(event){
    if(playbackBar.contains(event.target))return;
    // The watering can handles its own toggle for pointer and keyboard input.
    if(event.target===game?.canvas&&riverLab&&chapter.phase<2&&(event.type==='pointerdown'||event.key==='Enter'||event.key===' '))return;
    stopAuto();
  }
  document.addEventListener('pointerdown',manual,true);
  document.addEventListener('keydown',manual,true);
  document.addEventListener('input',manual,true);
  function updateCompletion(){
    const phase=chapter.phase;
    phaseDone=chapter.tasks[phase]?.done===true;
    next.disabled=!phaseDone;
    skipLabel();
    next.innerHTML=(phase<2?'다음 발견':'개념 정리')+icon('arrow',22);
    next.classList.toggle('ready',phaseDone);
    const badge=$('#river-status');
    const science=SCIENCE_LEARNING[ctx.s.id],wait=!phaseDone&&science.afterDone?.[ctx.step]?.includes(phase);
    badge.hidden=wait;
    badge.innerHTML=wait?'':scienceText(science.focus[ctx.step][phase],ctx.s.id);
    page.classList.toggle('phase-complete',phaseDone);
  }
  // A solved phase moves on by itself after the result is read (and its recorded line is heard).
  // The next button stays as a shortcut; dialogs and hidden tabs hold the move.
  let advanceTimer=0;
  function cancelAdvance(){
    clearTimeout(advanceTimer);advanceTimer=0;
    next.classList.remove('auto-advance');$('.phase-stamp',ctx.root)?.remove();
  }
  function scheduleAdvance(phase,summary){
    cancelAdvance();
    const scene=activeScene,started=performance.now();
    // The conclusion line shown once the phase is done is not voiced, so its length is given reading time too.
    const read=String(summary||'').length*45+($('#river-status').hidden?0:$('#river-status').textContent.length*110);
    const wait=Math.min(6500,Math.max(2200,1600+read));
    next.style.setProperty('--advance-ms',wait+'ms');next.classList.add('auto-advance');
    // River keeps its same/changed card at the top right, so the stamp lands on the left there.
    ctx.root.insertAdjacentHTML('beforeend',`<div class="phase-stamp${ctx.s.id==='river'?' is-left':''}" aria-hidden="true"><span>발견!</span></div>`);
    const tick=()=>{
      advanceTimer=0;
      if(closed||restarting||activeScene!==scene||chapter.phase!==phase||!phaseDone){cancelAdvance();return;}
      if(document.hidden||document.querySelector('dialog[open]')||(voiceBusy()&&performance.now()-started<15000)){advanceTimer=setTimeout(tick,300);return;}
      const keyboard=document.activeElement===next;
      cancelAdvance();
      // River's first run hands straight on to the second, so its instruction takes focus as before.
      if(phase<2){const first=riverLab&&phase===0;chapter.phase++;if(first)autoplayNext=!chapter.tasks[1]?.done;ctx.save();restart(keyboard||first);}
      else ctx.finishActivity();
    };
    advanceTimer=setTimeout(tick,wait);
  }
  function restart(focus=false){
    if(closed||restarting||!activeScene)return;
    cancelAdvance();
    restarting=true;focusInstruction=focus;phaseDone=false;next.disabled=true;
    stopAuto();auto=null;playback.configure(null);paintAuto();
    activeScene.scene.restart();
  }
  // 교사 시연: 직접 조작하지 않고 다음 단계 → 다음 활동 → 다음 장소 → 마지막 도전 순서로 넘긴다. 기록은 남기지 않는다.
  const skip=ctx.admin?document.createElement('button'):null;
  function skipLabel(){
    if(!skip)return;
    const label=chapter.phase<2?'다음 단계로':ctx.step===0?'다음 활동으로':STAGES[ctx.index+1]?'다음 장소로':'마지막 도전으로';
    skip.innerHTML=`<small>교사 시연</small><span>${label}</span>${icon('arrow',22)}`;skip.setAttribute('aria-label',`교사 시연: 조작 없이 ${label} 넘기기`);
  }
  if(skip){
    skip.type='button';skip.id='teacher-skip';skip.className='teacher-skip';
    ctx.root.closest('.adventure-page').append(skip);skipLabel();
    skip.onclick=()=>{
      if(restarting||document.querySelector('dialog[open]'))return;
      if(chapter.phase<2){chapter.phase++;ctx.save();restart();}
      else if(ctx.step===0)ctx.go(1);
      else if(STAGES[ctx.index+1])enter(ctx.index+1,0);
      else navigate('final','assembly');
    };
  }
  next.onclick=event=>{
    if(!phaseDone||restarting||document.querySelector('dialog[open]'))return;
    cancelAdvance();
    // The success chime already played when the phase was solved; moving on keeps the plain click.
    if(chapter.phase<2){chapter.phase++;ctx.save();restart(event.detail===0);}
    else ctx.finishActivity();
  };

  function showHint(){
    const cues=hintCues()||[initialHint];
    ctx.sound('hint',{force:true});
    ctx.modal('리버의 탐구 힌트',`<div class="hint-card"><img src="/assets/hero-lens.webp" alt="힌트를 주는 리버"><div><span class="eyebrow">${escapeHTML(PHASES[ctx.s.id][ctx.step][chapter.phase])}</span><p id="hint-copy">${escapeHTML(cues[hintIndex%cues.length])}</p><span id="hint-progress">힌트 ${hintIndex%cues.length+1} / ${cues.length}</span></div></div><div class="hint-actions"><button class="secondary" id="hint-more"${hintIndex>=cues.length-1?' disabled':''}>한 걸음 더</button><button class="primary" id="hint-return">직접 해 볼게</button></div>`,(dialog,close)=>{
      workHint();playGuideText(cues[hintIndex%cues.length]);
      function workHint(){const w=chapter.work[chapter.phase]??={};recordHint(w,ctx.s.id,ctx.step,chapter.phase,hintIndex%cues.length,hintOverride?.kinds?.[hintIndex%cues.length]);ctx.save();}
      $('#hint-more',dialog).onclick=()=>{hintIndex=Math.min(cues.length-1,hintIndex+1);workHint();$('#hint-copy',dialog).textContent=cues[hintIndex];playGuideText(cues[hintIndex]);$('#hint-more',dialog).disabled=hintIndex===cues.length-1;$('#hint-progress',dialog).textContent=`힌트 ${hintIndex+1} / ${cues.length}`;};
      $('#hint-return',dialog).onclick=close;
    });
  }
  $('#river-hint').onclick=showHint;
  // Auto hint (2026-12-25, from 4·8번): the tools menu stays hidden. After 15 s without a press, or two misses in a row,
  // River says hint 1 in the speech bubble; 「더 알려줘」 in that bubble opens the next one. Nothing is laid over the scene.
  const more=document.createElement('button');more.type='button';more.id='hint-more-inline';more.className='secondary hint-more-inline';more.textContent='더 알려줘';more.hidden=true;
  $('#speech').after(more);
  function autoHint(level){
    if(closed||phaseDone||!level||gate?.locked||document.hidden||document.querySelector('dialog[open]'))return;
    const cues=hintCues();if(!cues?.length||level<=autoShown||autoShown>=cues.length)return;
    autoShown=Math.min(level,cues.length);hintIndex=autoShown-1;
    recordHint(chapter.work[chapter.phase]??={},ctx.s.id,ctx.step,chapter.phase,hintIndex,hintOverride?.kinds?.[hintIndex]);ctx.save();
    autoCue=cues[hintIndex];ctx.sound('hint',{force:true});ctx.say(autoCue);more.hidden=autoShown>=cues.length;
  }
  more.onclick=()=>autoHint(autoShown+1);
  // Any other line in the bubble ends the hint, and its 「더 알려줘」 with it.
  const speechWatch=new MutationObserver(()=>{if($('#speech').textContent.trim()!==autoCue)more.hidden=true;});
  speechWatch.observe($('#speech'),{childList:true,characterData:true,subtree:true});
  const armQuiet=()=>{clearTimeout(quietTimer);quietTimer=setTimeout(()=>{if(voiceBusy()||playback.playing){armQuiet();return;}autoHint(hintLevel({quietSeconds:15}));},15000);};
  // A scene may swap in hints for a sub-step (marking a prediction, picking where the water came out) until it is done.
  const hintCues=()=>hintOverride?.cues||HINTS[ctx.s.id]?.[ctx.step]?.[chapter.phase];
  const miss=()=>{misses++;autoHint(hintLevel({misses}));};
  // A correction a scene reports itself (api.miss) is not counted again when the drop handler sees the same reply.
  const noteMiss=()=>{missSaid=said;miss();};
  page.addEventListener('pointerdown',armQuiet,true);document.addEventListener('keydown',armQuiet,true);
  const tool=TOOLS[ctx.s.id],toolButton=$('#earned-tool');
  if(tool&&(ctx.state.completed.includes(tool.stage)||ctx.admin)){
    toolButton.hidden=false;
    toolButton.innerHTML=`<img src="/assets/${TOOL_ASSETS[tool.id]}.webp" alt=""><span>${tool.label}</span>`;
    toolButton.setAttribute('aria-label',`${tool.name} 사용: ${tool.label}`);
    toolButton.onclick=()=>{
      if(toolHandler){toolHandler();return;}
      if(tool.id==='lens'&&activeScene){
        zoomed=!zoomed;activeScene.cameras.main.setZoom(zoomed?1.25:1);
        toolButton.querySelector('span').textContent=zoomed?'원래 크기':'크게 보기';
        ctx.say(zoomed?'강에서 얻은 렌즈야. 중심을 크게 보고, 한 번 더 누르면 돌아가.':'전체 모습으로 돌아왔어.');
      }else{
        const data=tool.id==='camera'?ctx.data:ctx.state.records.rocks?.data;
        const records=Object.values(data?.evidence||{}).filter(e=>e.kind==='rock');
        ctx.modal(tool.name,records.length?'<div class="tool-comparison">'+records.slice(0,4).map(e=>evidenceCard(e)).join('')+'</div>':'<p>표본의 색과 알갱이를 먼저 기록하면 여기서 나란히 꺼내 볼 수 있어.</p>');
      }
    };
  }else toolButton.hidden=true;

  class Activity extends window.Phaser.Scene {
    constructor(){super('Activity');}
    preload(){
      for(const key of [...new Set([...SHARED_STAGE_ASSETS,...STAGE_ASSETS[ctx.s.id]])])if(!this.textures.exists(key))this.load.image(key,`/assets/${backgroundForAsset(key)}.webp`);
      this.load.on('loaderror',file=>{console.error('Game asset unavailable:',file.key);});
    }
    create(){
      if(closed)return;
      activeScene=this;restarting=false;hooks=null;toolHandler=null;zoomed=false;sceneCleanups=[];
      hintIndex=0;initialHint='';misses=0;autoShown=0;autoCue='';missSaid=-1;hintOverride=null;more.hidden=true;armQuiet();
      ctx.controls.innerHTML='';$('#quest-meter').textContent='';
      $('.stage-loader',ctx.root)?.remove();
      updateCompletion();
      const phase=chapter.phase;
      const riverField=ctx.s.id==='river'&&ctx.step===1&&phase<2;
      page.classList.toggle('river-observation',riverLab&&phase===2);
      page.classList.toggle('river-field-observation',riverField);
      page.classList.toggle('volcano-observation',ctx.s.id==='volcano'&&ctx.step===1&&phase===0);
      const work=chapter.work[phase]??={};
      const scene=this;
      // A finger slips 6~14 screen px while tapping (tablet hands, 2026-12-26): up to 14 px it stays a tap and never starts a
      // drag, measured in screen px because the board is scaled. The tap is answered on pointerup, so no browser click is needed.
      const slipPx=()=>14*scene.scale.gameSize.width/(scene.game.canvas.getBoundingClientRect().width||scene.scale.gameSize.width);
      scene.input.dragDistanceThreshold=slipPx();
      let selected=null,pressed=null,pressPoint=null,gestureMoved=false,held=null;
      // Tablets (2026-12-26): a palm or the other hand may already rest on the board, so up to three touches are tracked.
      // A press belongs to the finger that made it; while one finger drags, another finger landing taps, picks and moves nothing.
      const holding=p=>held!==null&&held!==p.id&&scene.input.manager.pointers.some(q=>q.id===held&&q.isDown);
      const tapRing=scene.add.graphics().setDepth(195);
      const draggables=new Map();
      const meter=$('#quest-meter');
      let meterText='',completionShown=false;
      const clearSelection=()=>{selected=null;tapRing.clear();};
      const select=object=>{
        scene.tweens.killTweensOf(object);selected=object;tapRing.clear().lineStyle(5,0xffd36b,1);
        if(object.getData('learningCard')){
          const width=object.displayWidth||object.width,height=object.displayHeight||object.height;
          const left=Math.max(4,object.x-width/2+2),top=Math.max(4,object.y-height/2+2);
          const right=Math.min(1196,object.x+width/2-2),bottom=Math.min(636,object.y+height/2-2);
          tapRing.strokeRoundedRect(left,top,right-left,bottom-top,12);
        }else{
          const radius=Math.min(110,Math.max(36,object.displayWidth/2+10),Math.max(8,Math.min(object.x,1200-object.x,object.y,640-object.y)-4));
          tapRing.strokeCircle(object.x,object.y,radius);
        }
        ctx.say(draggables.get(object)?.selectionHint||'도착할 곳을 눌러 줘. 손가락으로 끌어도 돼.');ctx.sound('pickup');
      };
      scene.input.on('pointerdown',(p)=>{if(holding(p))return;scene.input.dragDistanceThreshold=slipPx();pressPoint={id:p.id,x:p.x,y:p.y};gestureMoved=false;});
      scene.input.on('pointerup',(p)=>{
        if(document.querySelector('dialog[open]')||(pressPoint&&p.id!==pressPoint.id))return;
        const moved=p.wasCanceled||gestureMoved||!pressPoint||Math.hypot(p.x-pressPoint.x,p.y-pressPoint.y)>slipPx();
        if(!moved&&selected&&pressed!==selected){
          const at=scene.cameras.main.getWorldPoint(p.x,p.y);
          const object=selected,config=draggables.get(object),home={x:object.x,y:object.y};clearSelection();
          if(config&&object.active){scene.tweens.killTweensOf(object);object.setPosition(at.x,at.y);config.onMove?.(object,at.x,at.y,at);const before=said,accepted=(config.onTap||config.onDrop)?.(object,object.x,object.y,at)===true;if(!accepted&&object.active)object.setPosition(home.x,home.y);if(accepted)misses=0;else if(said!==before&&missSaid!==said)miss();ctx.sound(accepted?'place':'retry');}
        }else if(!moved&&pressed){
          const action=draggables.get(pressed)?.onPick;
          if(action){clearSelection();action();}else if(gate?.locked)gate.blocked();else select(pressed);
        }
        pressed=null;
      });
      scene.input.on('pointerupoutside',(p)=>{if(pressPoint&&p.id!==pressPoint.id)return;pressed=null;clearSelection();});
      scene.input.on('gameout',()=>{pressed=null;});
      const api={
        stage:ctx.s.id,step:ctx.step,phase,data:ctx.data,work,state:ctx.state,admin:ctx.admin,
        now:()=>playback.time,
        save:ctx.save,modal:ctx.modal,completed:phaseDone,
        stopAutoplay:stopAuto,
        autoplay(config){auto=config;playback.configure(config);paintAuto();},
        // lead: the scene's first step is not the stage's usual gesture (a prediction mark), so its own hint is said at once.
        task(title,hint,lead=false){ctx.instruction(title);ctx.say(initialHint||lead?hint:ACTION_CUES[ctx.s.id][ctx.step][phase]);initialHint=hint;},
        hints(set){if(hintOverride?.cues===set?.cues)return;hintOverride=set||null;hintIndex=0;autoShown=0;misses=0;more.hidden=true;},
        miss:noteMiss,
        lockGate(lock){gate=lock;},
        // quiet: a line that is not a reply to a guess (a locked pick, 2026-12-26), so it is not counted as a miss.
        say(text,success=false,quiet=false){if(!quiet)said++;ctx.say(text);if(success)ctx.chime();},
        counter(done,total,label){
          const key=label+' '+Math.min(done,total)+' / '+total;
          if(key===meterText)return;
          meterText=key;
          meter.textContent=key;
        },
        record(item){misses=0;capture(ctx,{...item,phase,operationHelp:!!work.operationHelp,observationHint:!!work.observationHint,hintLevel:work.hintLevel||0,answerHint:!!work.answerHint}); next.disabled=!phaseDone;},
        sound:(name,...rest)=>{if(name==='retry')miss();return ctx.sound(name,...rest);},
        select(object){if(object?.active&&object.input?.enabled&&draggables.has(object)&&!document.querySelector('dialog[open]')){pressed=null;select(object);}},
        deselect:clearSelection,
        finish(summary,details={}){
          stopAuto();
          if(completionShown)return;
          details={...details,operationHelp:!!work.operationHelp,observationHint:!!work.observationHint,hintLevel:work.hintLevel||0,answerHint:!!work.answerHint};
          const fresh=completePhase(ctx.data,ctx.step,phase,summary,details);
          // Admin may inspect later scenes without writing fictional earlier evidence.
          if(ctx.admin)chapter.phase=phase;
          if(ctx.admin&&!chapter.tasks[phase]?.done)chapter.tasks[phase]={done:true,summary,details};
          phaseDone=chapter.tasks[phase]?.done===true;
          if(!phaseDone)return;
          completionShown=true;
          const focusAction=ctx.controls.contains(document.activeElement)&&document.activeElement.closest('.action-buttons');
          ctx.save();ctx.update();updateCompletion();ctx.say(summary);
          if(focusAction)next.focus({preventScroll:true});
          if(fresh){
            ctx.chime();
            if(!reduced)$('#river-status').animate([{transform:'translateY(3px)',opacity:.65},{transform:'translateY(0)',opacity:1}],{duration:240,easing:'ease-out'});
            // River's first run and its last step wait like the others, so the conclusion line under the scene is read first.
            scheduleAdvance(phase,summary);
          }
        },
        image(key,x,y,w,h,{sceneBackground=true}={}){
          const background=sceneBackground&&x===600&&y===320&&w===1200&&h===640;
          if(background){
            const value=`url('/assets/${backgroundForAsset(key)}.webp')`;
            ctx.root.style.setProperty('--activity-backdrop',value);
            page.style.setProperty('--activity-backdrop',value);
          }
          return scene.add.image(x,y,key).setDisplaySize(w,h).setVisible(!background);
        },
        hero(x,y,size=110,pose='river-hero'){
          const decorativeBack=pose==='river-pose-1';
          if(!scene.textures.exists(pose))pose='river-hero';
          const img=scene.add.image(x,y,pose);img.setScale(size/img.height);if(decorativeBack)img.setVisible(false);return img;
        },
        text(text,x,y,size=24,color='#294239',wrapWidth){
          const rect=ctx.root.getBoundingClientRect(),scale=Math.min(rect.width/1200,rect.height/640);
          if(size>=18)size=Math.max(size,Math.min(29,19/Math.max(.5,scale)));
          const label=scene.add.text(x,y,String(text),{fontFamily:'NanumSquareNeo, Malgun Gothic, sans-serif',fontSize:size+'px',color,align:'center',padding:{x:3,y:3},...(wrapWidth?{wordWrap:{width:wrapWidth,useAdvancedWrap:true}}:{})}).setOrigin(.5);
          const context=label.context,fillRect=context.fillRect;
          // Phaser paints its text background with fillRect before uploading it.
          context.fillRect=function(left,top,width,height){
            if(left===0&&top===0&&label.style.backgroundColor){this.beginPath();this.roundRect(left,top,width,height,Math.min(16,width/3,height/3));this.fill();}
            else fillRect.call(this,left,top,width,height);
          };
          label.once('destroy',()=>{context.fillRect=fillRect;});
          // Phaser fills each line greedily, which can leave one short word alone on the last line. Keep the same
          // number of lines but narrow the wrap until the lines come out even (like CSS text-wrap: balance).
          if(wrapWidth){
            const balance=()=>{
              // A scene that has ended may still update its captions; a destroyed text has no canvas to redraw.
              if(!label.scene||!label.canvas||!label.context)return;
              label.style.wordWrapWidth=wrapWidth;const count=label.getWrappedText().length;let hi=wrapWidth;
              if(count>1)for(let lo=wrapWidth/count,k=0;k<9;k++){const mid=(lo+hi)/2;label.style.wordWrapWidth=mid;if(label.getWrappedText().length>count)lo=mid;else hi=mid;}
              label.setWordWrapWidth(hi,true);
            };
            // Re-balance only a live label whose text really changed; Phaser itself skips same-text updates, and a
            // finished scene can still call setText on its destroyed labels.
            const setText=label.setText;label.setText=function(value){if(!this.scene)return this;const before=this.text;setText.call(this,value);if(this.text!==before)balance();return this;};
            balance();
          }
          return label;
        },
        // Text stays inside the usable surface: no decorative corners cross the content.
        paper(name,x,y,w,h){
          if(name==='parchment-panel'||name==='paper-card'){
            const r=Math.min(24,h/3),surface=scene.add.graphics();
            surface.fillStyle(0x163e38,.14).fillRoundedRect(-w/2+2,-h/2+6,w,h,r);
            surface.fillStyle(0xfffbef,.82).fillRoundedRect(-w/2,-h/2,w,h,r);
            surface.lineStyle(1.5,0x8ca894,.72).strokeRoundedRect(-w/2+1,-h/2+1,w-2,h-2,r);
            return scene.add.container(x,y,[surface]).setSize(w,h).setData('readingSurface',{width:w,height:h,padding:18});
          }
          const key=UI(name),[l,r,t,b]=SLICES[name];
          if(!scene.textures.exists(key))return scene.add.rectangle(x,y,w,h,0xfff7df,.96).setStrokeStyle(2,0xcdbb8c,.6);
          const s=Math.min(1,w/(l+r+12),h/(t+b+12));
          return scene.add.nineslice(x,y,key,undefined,w/s,h/s,l,r,t,b).setScale(s);
        },
        panel(x,y,w,h,color=0xfff7df,alpha=.94){
          if(PAPER_COLORS.has(color))return api.paper('parchment-panel',x,y,w,h).setAlpha(Math.max(alpha,.92));
          const surface=scene.add.graphics({x,y}),radius=Math.min(24,h/3);
          surface.width=w;surface.height=h;
          surface.setStrokeStyle=(width=1.5,stroke=0x8ca894,opacity=.7)=>{surface.clear().fillStyle(color,alpha).fillRoundedRect(-w/2,-h/2,w,h,radius).lineStyle(width,stroke,opacity).strokeRoundedRect(-w/2,-h/2,w,h,radius);return surface;};
          return surface.setStrokeStyle();
        },
        marker(x,y,number,onPick,{transparent=false}={}){
          const ring=scene.add.circle(0,0,25,0x164c49,transparent?.45:.94).setStrokeStyle(transparent?2:4,0xffe5a0);
          const glyph=api.text(number,0,0,26,'#ffffff');
          const button=scene.add.container(x,y,[ring,glyph]).setSize(78,78).setInteractive({useHandCursor:true});
          const canvas=scene.game.canvas;
          const fitHitArea=()=>{
            const width=canvas.getBoundingClientRect().width;
            if(!width)return;
            const size=Math.max(78,Math.ceil(48*scene.scale.gameSize.width/width));
            button.setSize(size,size);button.input.hitArea.setSize(size,size);
          };
          const resizeHitArea=new ResizeObserver(fitHitArea);
          resizeHitArea.observe(canvas);fitHitArea();sceneCleanups.push(()=>resizeHitArea.disconnect());
          button.on('pointerup',p=>{if(!p.wasCanceled&&!selected&&!pressed&&!gestureMoved&&!document.querySelector('dialog[open]'))onPick();});
          return (done,visible=true)=>{button.setVisible(visible);glyph.setText(done?'✓':String(number));ring.setFillStyle(done?0x38693c:0x164c49,transparent?.45:.94);};
        },
        target(x,y,w,h,label){
          const area=scene.add.graphics();
          area.fillStyle(0xfff5ce,.42).fillRoundedRect(x-w/2,y-h/2,w,h,14).lineStyle(3,0x987a36,.85).strokeRoundedRect(x-w/2,y-h/2,w,h,14).lineStyle(2,0xffffff,.6).strokeRoundedRect(x-w/2+5,y-h/2+5,w-10,h-10,10);
          api.text(label,x,y,23,'#294239',w-20);return area;
        },
        card(label,x,y,w,h,size=22,{icon,color='#294239'}={}){
          const hasIcon=icon&&scene.textures.exists(UI(icon)),iconWidth=hasIcon?Math.min(h*.56,w*.22):0,gap=hasIcon?12:0;
          const text=api.text(label,(iconWidth+gap)/2,0,size,color,w-36-iconWidth-gap);
          const height=Math.max(h,text.height+24);
          const c=scene.add.container(x,y,[api.paper('paper-card',0,0,w,height)]);
          if(hasIcon)c.add(scene.add.image(-w/2+18+iconWidth/2,0,UI(icon)).setDisplaySize(iconWidth,h*.56));
          c.add(text);c.setData('learningCard',true);
          return c.setSize(w,height);
        },
        drag(object,{onDrop,onMove,onStart,onCancel,onTap,onPick,selectionHint}={}){
          let home={x:object.x,y:object.y};
          const depth=object.depth;
          let dragging=false;
          if(!object.input)object.setInteractive({useHandCursor:true});
          scene.input.setDraggable(object);
          draggables.set(object,{onDrop,onMove,onStart,onTap,onPick,selectionHint});
          // Small phones shrink the canvas; keep every draggable at least 48 CSS px wide and tall.
          const area=object.input?.hitArea;
          if(area instanceof window.Phaser.Geom.Rectangle){
            const {x:x0,y:y0,width:w0,height:h0}=area;
            const fitDragArea=()=>{
              const width=scene.game.canvas.getBoundingClientRect().width;
              if(!width||!object.input)return;
              const need=48*scene.scale.gameSize.width/width,W=Math.max(w0,need/(Math.abs(object.scaleX)||1)),H=Math.max(h0,need/(Math.abs(object.scaleY)||1));
              area.setTo(x0+(w0-W)/2,y0+(h0-H)/2,W,H);
            };
            const resizeDragArea=new ResizeObserver(fitDragArea);
            resizeDragArea.observe(scene.game.canvas);fitDragArea();sceneCleanups.push(()=>resizeDragArea.disconnect());
          }
          object.on('pointerdown',pointer=>{if(!document.querySelector('dialog[open]')&&!holding(pointer))pressed=object;});
          object.on('dragstart',pointer=>{if(document.querySelector('dialog[open]')||holding(pointer))return;held=pointer.id;scene.tweens.killTweensOf(object);dragging=true;
            // Phaser takes the grab point where the slip allowance ends; take it where the finger landed so the thing stays under it.
            {const i=object.input,d=scene.cameras.main.getWorldPoint(pointer.downX,pointer.downY);i.dragStartXGlobal=d.x;i.dragStartYGlobal=d.y;i.dragX=d.x-i.dragStartX;i.dragY=d.y-i.dragStartY;}
            home={x:object.x,y:object.y};clearSelection();gestureMoved=true;ctx.sound('pickup');object.setDepth(200);onStart?.(object);});
          const worldPoint=pointer=>scene.cameras.main.getWorldPoint(pointer.x,pointer.y);
          object.on('drag',(pointer,x,y)=>{if(!dragging)return;object.setPosition(x,y);onMove?.(object,x,y,worldPoint(pointer));});
          object.on('dragend',pointer=>{
            if(!dragging)return;dragging=false;held=null;
            // The system took the finger (a palm, the notification shade): Phaser reports a drop, but nothing was put down. Back it goes.
            if(pointer.wasCanceled){object.setDepth(depth).setPosition(home.x,home.y);if(onCancel)onCancel();else onMove?.(object,home.x,home.y,home);return;}
            let accepted=false;const before=said;
            try{accepted=onDrop?.(object,object.x,object.y,worldPoint(pointer))===true;}finally{object.setDepth(depth);}
            // A drop the scene answered with a correction counts as a miss for the auto hint.
            if(accepted){ctx.sound('place');misses=0;}else if(said!==before&&missSaid!==said)miss();
            if(!accepted&&object.active)scene.tweens.add({targets:object,x:home.x,y:home.y,duration:reduced?0:180,ease:'Sine.easeOut'});
          });
          return object;
        },
        actions(actions){
          // Secondary moves (3D views, retry, view switch) go to the tools menu so the toolbar keeps one job.
          const toTools=a=>a.tool||a.id.endsWith('-3d');
          const extras=actions.filter(toTools);
          actions=actions.filter(a=>!toTools(a));
          for(const old of toolMenu.querySelectorAll('[data-extra-tool]'))old.remove();
          // The menu stays hidden in activities unless a scene hands it its own secondary moves (3D views, retry).
          toolMenu.hidden=!extras.length;if(toolMenu.hidden)toolMenu.open=false;
          for(const action of extras){const b=document.createElement('button');b.type='button';b.id=action.id;b.dataset.extraTool='';b.className='secondary';b.textContent=action.label;b.onclick=()=>{dismissTools();action.onClick();};$('.adventure-side-tools',toolMenu).append(b);}
          let buttons=$('.action-buttons',ctx.controls);
          if(!buttons){buttons=document.createElement('div');buttons.className='action-buttons';ctx.controls.prepend(buttons);}
          if(buttons.children.length!==actions.length||actions.some((a,i)=>buttons.children[i].id!==a.id)){
            buttons.replaceChildren(...actions.map(a=>{const b=document.createElement('button');b.type='button';b.id=a.id;return b;}));
          }
          actions.forEach((a,i)=>{const b=buttons.children[i];b.className=a.primary?'primary':'secondary';b.disabled=!!a.disabled;if(b.textContent!==a.label)b.textContent=a.label;b.onclick=a.onClick;});
          guideAction();
        },
        range(label,value,min,max,onChange){
          const row=document.createElement('div');row.className='adventure-range';
          const span=document.createElement('span');span.textContent=label;
          const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=(max-min<=1)?.01:1;input.value=value;input.setAttribute('aria-label',label);
          input.oninput=()=>onChange(Number(input.value));input.onchange=ctx.save;
          row.append(span,input);
          ctx.controls.append(row);return input;
        },
        setToolHandler(id,handler){if(tool?.id===id)toolHandler=handler;},
        listenCleanup(fn){sceneCleanups.push(fn);},
        spark(x,y){
          if(reduced)return;
          for(let i=0;i<10;i++){
            const a=i*Math.PI/5,dot=scene.add.circle(x,y,4+i%3,0xffd464).setDepth(300);
            scene.tweens.add({targets:dot,x:x+Math.cos(a)*75,y:y+Math.sin(a)*60,alpha:0,duration:550,onComplete:()=>dot.destroy()});
          }
        }
      };
      hooks=SETUP[ctx.s.id](scene,api);
      ctx.root.dataset.phase=String(phase);
      if(phaseDone)ctx.say(chapter.tasks[phase]?.summary||'발견을 마쳤어. 다음으로 이어 가자.');
      guideAction();
      if(focusInstruction){focusInstruction=false;$('#instruction').focus({preventScroll:true});}
      this.events.once('shutdown',()=>{
        stopAuto();auto=null;playback.configure(null);paintAuto();hooks?.destroy?.();hooks=null;
        for(const clean of sceneCleanups)clean();sceneCleanups=[];
      });
      // The navigation button always reflects saved phase completion, not incidental captures.
      next.disabled=!phaseDone;
      if(autoplayNext){autoplayNext=false;startAuto();}
    }
    update(time,delta){
      if(closed||document.hidden||document.querySelector('dialog[open]'))return;
      playback.update(delta,(clock,step)=>hooks?.update?.(clock,step));
      if(!auto)return;
      paintAuto();
    }
  }
  let wasPaused=false;
  function syncPause(){
    if(!game||!activeScene||closed)return;
    const pause=document.hidden||!!document.querySelector('dialog[open]');
    // Dialog contents can change while open; only the first pause may stop motion.
    if(pause&&!wasPaused){stopAuto();hooks?.pause?.();}
    wasPaused=pause;
    if(pause&&game.scene.isActive('Activity'))game.scene.pause('Activity');
    else if(!pause&&game.scene.isPaused('Activity'))game.scene.resume('Activity');
  }
  const observer=new MutationObserver(syncPause);
  const headingObserver=new ResizeObserver(()=>{
    page.style.setProperty('--activity-top',Math.ceil(heading.offsetTop+heading.offsetHeight+8)+'px');
  });
  headingObserver.observe(heading);
  const footer=$('.adventure-footer',page);
  // Longer findings get the full width on a short screen, so neither the
  // explanation nor the operating buttons need a scroll container.
  let fitFrame=0,fitKey='';
  function fitDock(){
    fitFrame=0;if(closed)return;
    const key=[page.clientWidth,page.clientHeight,heading.offsetHeight,heading.offsetTop,footer.clientHeight,$('#river-status').textContent,$('#speech').textContent,ctx.controls.textContent,playbackBar.hidden,next.disabled].join('|');
    if(key===fitKey)return;fitKey=key;
    page.classList.remove('guidance-wide');
    if(!matchMedia('(orientation:landscape) and (max-height:620px)').matches)return;
    const guide=$('.river-narrator',page),toolbar=$('.adventure-toolbar',page);
    if(guide.offsetHeight+toolbar.scrollHeight+6>footer.clientHeight+1){
      page.classList.add('guidance-wide');
      page.style.setProperty('--wide-guidance-height',Math.ceil(guide.offsetHeight)+'px');
    }
  }
  const scheduleFit=()=>{if(!fitFrame)fitFrame=requestAnimationFrame(fitDock);};
  const dockObserver=new MutationObserver(scheduleFit);
  dockObserver.observe(footer,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','disabled']});
  const footerObserver=new ResizeObserver(()=>{
    page.style.setProperty('--footer-height',Math.ceil(footer.offsetHeight+8)+'px');
    scheduleFit();
  });
  for(const target of [footer,heading,page,$('.river-narrator',page),$('.adventure-toolbar',page)])footerObserver.observe(target);
  const resizeObserver=new ResizeObserver(()=>{if(game&&!closed)game.scale.setParentSize(ctx.root.clientWidth,ctx.root.clientHeight);});
  resizeObserver.observe(ctx.root);
  observer.observe($('#overlay'),{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
  document.addEventListener('visibilitychange',syncPause);
  document.fonts.ready.then(()=>{
    if(closed)return;
    game=createGame(window.Phaser,{
      type:window.Phaser.AUTO,parent:'phaser-stage',width:1200,height:640,
      transparent:true,antialias:true,
      scale:{mode:window.Phaser.Scale.FIT,autoCenter:window.Phaser.Scale.CENTER_BOTH},
      input:{activePointers:3},
      audio:{noAudio:true},fps:{target:60,forceSetTimeOut:false},scene:Activity,
      callbacks:{postBoot(game){game.canvas.setAttribute('aria-label',`${ctx.s.place} · 손으로 도구를 움직이는 탐구 장면`);game.canvas.setAttribute('role','img');}}
    });
  });
  return()=>{closed=true;cancelAdvance();stopAuto();auto=null;clearTimeout(quietTimer);speechWatch.disconnect();more.remove();page.removeEventListener('pointerdown',armQuiet,true);document.removeEventListener('keydown',armQuiet,true);document.removeEventListener('pointerdown',manual,true);document.removeEventListener('keydown',manual,true);document.removeEventListener('input',manual,true);document.removeEventListener('pointerdown',closeTools,true);document.removeEventListener('keydown',closeTools,true);observer.disconnect();headingObserver.disconnect();footerObserver.disconnect();dockObserver.disconnect();cancelAnimationFrame(fitFrame);resizeObserver.disconnect();document.removeEventListener('visibilitychange',syncPause);destroyGame(game);ctx.save();};
}
