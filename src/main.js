import {scienceText} from './science-learning.js';
import {preserveRecoveryOriginal,RECOVERY_KEY} from './storage-recovery.js';
import {guideFileForText,playGuideText,playVoiceSequence,watchGuideText} from './guide-voice.js';
import {audioSettingsHTML,bindAudioSettings} from "./audio-settings.js";
import {learningGuideHTML} from "./learning-guide.js";
import {openStory,stopStory} from './story.js';
import {musicScene,musicVolume,setMusicVolume} from './music.js';
import {RESIDENTS,residentArt,residentVoice} from './residents.js';
import {playSound,setSoundEnabled,stopAllSounds,stopVoice} from './sound.js';
import {showConcept,CONCEPTS} from './concepts.js';
import {STAGES,SAVE_KEY,LEGACY_SAVE_KEY,fresh,loadProgress,award,canEnter,activityLocation,saveDecision,seedPreview} from './model.js';
import {SETTINGS_CONTENT} from './settings-content.js';
import {activityComplete} from './learning-model.js';
import {mountOperation} from './field-operation.js';
import {OPERATIONS} from './field-operation-model.js';
import {TOOL_ASSETS} from './adventure/rules.js';
import {showEvidence,evidenceCard} from './explore-ui.js';
import {$,$$,icon,escapeHTML} from './ui.js';
import {loadPhaser} from './engine-loader.js';
import {rewardSlotsHtml} from './map-rewards.js';
import {bindFingerTaps} from './finger-taps.js';
let stopGuideText=()=>{};
let recoveryNotice='',student,storageReadOnly=false,storageProblem='',storageWarning='',lastRaw=null,conflict=false;
const plainObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function readableProgress(raw){
 if(raw===null)return true;
 try{const value=JSON.parse(raw);if(!plainObject(value)||![2,3].includes(value.version))return false;
  if(value.version===3&&(!Array.isArray(value.completed)||!plainObject(value.drafts)||!plainObject(value.records)))return false;
  return ['drafts','records','final'].every(k=>value[k]===undefined||plainObject(value[k]))&&(value.completed===undefined||Array.isArray(value.completed));
 }catch{return false;}
}
function readStudent(){
 recoveryNotice='';
 try{
  const current=localStorage.getItem(SAVE_KEY),legacy=current===null?localStorage.getItem(LEGACY_SAVE_KEY):null;lastRaw=current;
  if(!readableProgress(current)||!readableProgress(legacy)){storageReadOnly=true;storageProblem='저장된 기록을 읽지 못했어요. 기존 원본을 보호하기 위해 이번 활동은 저장하지 않아요.';student=fresh();}
  else{storageReadOnly=false;storageProblem='';student=loadProgress({getItem:k=>k===SAVE_KEY?current:legacy});
   const recovery=preserveRecoveryOriginal(localStorage,current,student);
   recoveryNotice=recovery==='preserved'?'일부 기록을 읽을 수 있게 복구했어요. 복구 전 원본은 이 기기에 따로 보관했어요.':'';
   if(recovery==='blocked'){storageReadOnly=true;storageProblem='기록 일부를 복구했지만 원본 사본을 안전하게 보관하지 못했어요. 원본을 지키기 위해 이번 활동은 저장하지 않아요.';}
  }
 }catch{student=fresh();storageReadOnly=true;storageProblem='이 브라우저에서 저장 공간을 사용할 수 없어요. 이번 활동은 창을 닫으면 사라질 수 있어요.';}
}
readStudent();
let admin=false,preview=null,dispose=()=>{},screen={type:'home'},navRevision=0;
const AUTOPLAY_SETTING_KEY='geovalley-observation-autoplay';
function readAutoplaySetting(){
 try{return localStorage.getItem(AUTOPLAY_SETTING_KEY)==='true';}catch{return false;}
}
let autoplayEnabled=readAutoplaySetting();
export const isAutoplayEnabled=()=>autoplayEnabled;
function setAutoplayEnabled(enabled){
 autoplayEnabled=enabled;
 const input=$('#autoplay-setting');if(input)input.checked=enabled;
 window.dispatchEvent(new Event('observation-autoplay-change'));
}
const app=$('#app');
setSoundEnabled(student.sound);
document.addEventListener('click',e=>{if(e.target.closest('button:not(:disabled)'))playSound('click');},true);
bindFingerTaps(window);
export const state=()=>admin?preview:student;
export const isAdmin=()=>admin;
const storageChanged=()=>{try{return localStorage.getItem(SAVE_KEY)!==lastRaw;}catch{return false;}};
function persistStudent(){
 if(conflict){if(!$('dialog[open] #conflict-reload'))showConflict();return false;}
 if(!storageReadOnly)try{const next=JSON.stringify(student),decision=saveDecision(lastRaw,localStorage.getItem(SAVE_KEY),next);if(decision==='conflict'){showConflict();return false;}if(decision==='write')localStorage.setItem(SAVE_KEY,next);lastRaw=next;storageProblem='';return true;}catch{storageProblem='기록을 저장하지 못했어요. 창을 닫기 전에 저장 공간과 브라우저 설정을 확인해 주세요.';}
 if(storageWarning!==storageProblem){storageWarning=storageProblem;toast(storageProblem);}
 return false;
}
// Another window saved newer progress: stop autosaving here until this window reloads it.
function showConflict(){
 conflict=true;
 modal('다른 창에서 기록이 바뀌었어요','<p>다른 창이나 탭에서 탐험 기록이 새로 저장됐어요. 그 기록을 지키기 위해 이 창에서 바꾼 내용은 저장하지 않아요.</p><p>최신 기록을 불러와 이어서 탐험해 주세요.</p><div class="dialog-footer"><button class="primary" id="conflict-reload">최신 기록 불러오기</button></div>',(d,close)=>{$('#conflict-reload',d).onclick=()=>{close();readStudent();conflict=false;storageWarning='';admin=false;preview=null;setSoundEnabled(student.sound);const to=student.location||{type:'map'};navigate(to.type,to.arg,true);};});
}
window.addEventListener('storage',e=>{
 if(e.key===AUTOPLAY_SETTING_KEY||e.key===null)setAutoplayEnabled(readAutoplaySetting());
 if(!conflict&&(e.key===SAVE_KEY||e.key===null)&&storageChanged())showConflict();
});
export function save(){if(!admin)return persistStudent();return false;}
export function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),4000);}
export function chime(success=true){playSound(success?'complete':'retry',{force:true});}
export function modal(title,content,setup){
 const previous=document.activeElement;
 stopAllSounds();
 document.querySelectorAll('#overlay dialog').forEach(d=>d.close());
 $('#overlay').innerHTML=`<dialog class="learning-dialog" aria-labelledby="dialog-title"><header class="dialog-heading"><h2 id="dialog-title">${title}</h2><button class="icon-button dialog-close" aria-label="닫기">${icon('close')}</button></header><div class="dialog-body">${content}</div></dialog>`;
 const dialog=$('dialog');
 if(dialog.querySelector('.mission-preview'))dialog.classList.add('mission-dialog');
 if(dialog.querySelector('.evidence-list,.bag-grid,.preview-links,.tool-comparison'))dialog.classList.add('wide-dialog');
 const close=()=>{if(dialog.open)dialog.close();};
 $('.dialog-close',dialog).onclick=close;
 // Settings closes only with its 「닫기」 button or Esc (2026-11-22, the same in all 16 projects).
 dialog.addEventListener('click',e=>{if(e.target===dialog&&!dialog.classList.contains('settings-dialog')){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
 dialog.addEventListener('close',()=>{stopVoice();dialog.remove();if(!document.querySelector('dialog[open]'))(previous?.isConnected&&previous.checkVisibility()?previous:previous?.closest('.activity-tools')?.querySelector('summary')||$('#settings'))?.focus();},{once:true});
 dialog.showModal();
 const list=$('.evidence-list',dialog);
 if(list)paginateRecords(list);
 setup?.(dialog,close);
 const mission=dialog.querySelector('.mission-preview+p');if(mission)playGuideText(mission.textContent);
}
function paginateRecords(list){
 const cards=Array.from(list.children).filter(el=>el.classList.contains('saved-evidence'));
 const perPage=matchMedia('(max-width:760px), (max-height:620px)').matches?1:2;
 if(cards.length<=perPage)return;
 const pages=Math.ceil(cards.length/perPage);
 let page=0;
 const nav=document.createElement('nav');
 nav.className='record-pager';
 nav.setAttribute('aria-label','관찰 수첩 페이지');
 nav.innerHTML='<button class="secondary" type="button">이전 장</button><span aria-live="polite"></span><button class="secondary" type="button">다음 장</button>';
 const [back,forward]=nav.querySelectorAll('button');
 const count=nav.querySelector('span');
 function show(){
   cards.forEach((card,i)=>{card.hidden=Math.floor(i/perPage)!==page;});
   count.textContent=(page+1)+' / '+pages+'장';
   back.disabled=page===0;forward.disabled=page===pages-1;
 }
 function turn(delta){page+=delta;show();playSound('notebook-page',{force:true,inDialog:true});}
 back.onclick=()=>turn(-1);forward.onclick=()=>turn(1);
 list.before(nav);show();
}
function setPreview(value){
 if(value===admin)return;
 if(value){preview=seedPreview(structuredClone(student));admin=true;navigate('map');}
 else{admin=false;preview=null;const location=student.location||{type:'home'};navigate(location.type,location.arg,true);}
}
function settings(){
 const info=(id,label,content)=>`<details class="settings-section"><summary id="${id}">${label}</summary><div>${content}</div></details>`;
 const finished=admin||student.finished;
 modal('설정',`
  <section class="science-settings-audio" aria-labelledby="settings-sound-heading">
   <h3 id="settings-sound-heading" class="science-settings-label">소리</h3>
   <label class="setting-row">전체 소리 <input id="sound-setting" type="checkbox" role="switch" ${student.sound?'checked':''}></label>
   <label class="setting-row music-setting" for="music-volume">배경 음악 크기 <span><input id="music-volume" type="range" min="0" max="100" step="5" value="${musicVolume()}" aria-valuetext="${musicVolume()}%"><output for="music-volume">${musicVolume()}%</output></span></label>${audioSettingsHTML()}
  </section>
  <section aria-labelledby="settings-quick-heading">
   <h3 id="settings-quick-heading" class="science-settings-label">영상과 기록</h3>
   <div class="settings-actions science-settings-actions">
    <button class="secondary" id="intro-replay">인트로 영상 다시 보기</button>
    <button class="secondary" id="ending-replay" ${!finished?'disabled':''}>엔딩 영상 다시 보기</button>
    <button class="secondary" id="bag-open">${icon('bag')} 내 탐험 가방</button>
    <button class="secondary" id="certificate-open" ${!finished?'disabled':''}>인증서 받기</button>
    <button class="secondary" id="concept-list">개념 영상 다시 보기</button>
    <button class="secondary" id="operations-open">현장 작전 다시 도전</button>
   </div>
   ${!finished?'<p class="settings-note">다섯 장소와 마지막 기록탑을 모두 마치면 엔딩과 인증서가 열려요.</p>':''}
  </section>
   ${info('app-info','앱 정보 · 배움과 보상',SETTINGS_CONTENT.info(document.documentElement.dataset.appVersion||'')+'<p class="settings-note">기록은 현재 기기의 브라우저와 이 앱 주소에 저장돼요. 다른 기기·브라우저로 자동 연결되지 않아요. 공용 기기에서는 다음 사용자가 기록을 볼 수 있어요.</p><p class="settings-note">현장 작전 화면은 교육용 모형이에요. 실제 현장에서는 전문가와 선생님의 안내를 따라요.</p>')}
   ${info('help','학생용 가이드',SETTINGS_CONTENT.student)}
   ${info('teacher-help','교사용 가이드',SETTINGS_CONTENT.teacher+learningGuideHTML())}
   ${info('credits-open','이미지·소리·저작권 고지',SETTINGS_CONTENT.credits)}
  <details class="science-settings-teacher"><summary>교사용 도구</summary>
   <label class="setting-row">교사용 전체 해금 <input id="admin-setting" type="checkbox" role="switch" ${admin?'checked':''}></label>
   <p class="settings-note">모든 활동·엔딩·인증서를 살펴보는 수업 시연 기능이에요. 시연 중 답과 보상은 학생 기록에 저장되지 않아요. 끄면 원래 진행으로 돌아와요.</p>
   <label class="setting-row">자동 재생 버튼 표시 <input id="autoplay-setting" type="checkbox" role="switch" ${autoplayEnabled?'checked':''}></label>
  </details>
  ${storageProblem?`<p class="settings-status danger-note" role="status">${escapeHTML(storageProblem)}</p>`:''}
  ${recoveryNotice?`<p class="settings-note" role="status">${escapeHTML(recoveryNotice)}</p>`:''}
 `,(d,close)=>{
  d.classList.add('settings-dialog');
  d.setAttribute('data-science-settings','');
  $('.dialog-body',d).classList.add('science-settings-body');
  d.insertAdjacentHTML('beforeend',`<footer class="dialog-footer science-settings-footer"><button class="text-button" id="${admin?'reset-preview':'reset-save'}">${admin?'시연 기록 초기화':'탐험 기록 초기화'}</button><button class="primary" id="settings-close">닫기</button></footer>`);
  bindAudioSettings(d);
  $('#music-volume',d).oninput=e=>{setMusicVolume(e.target.value);$('output[for="music-volume"]',d).textContent=musicVolume()+'%';e.target.setAttribute('aria-valuetext',musicVolume()+'%');};
  $('#sound-setting',d).onchange=e=>{student.sound=e.target.checked;saveSound();};
  $('#admin-setting',d).onchange=e=>{const enabled=e.target.checked;close();setPreview(enabled);};
  $('#autoplay-setting',d).onchange=e=>{
   const enabled=e.target.checked;setAutoplayEnabled(enabled);
   try{localStorage.setItem(AUTOPLAY_SETTING_KEY,String(enabled));}
   catch{toast('자동 재생 설정은 이 창에서만 적용돼요.');}
  };
  const open=(id,action)=>{$(id,d).onclick=()=>{close();action();};};
  open('#intro-replay',()=>showFilm('intro',{replay:true}));
  open('#operations-open',operationList);open('#concept-list',conceptList);open('#bag-open',bag);
  open('#ending-replay',()=>navigate('final','celebration'));open('#certificate-open',()=>navigate('final','certificate'));
  open(admin?'#reset-preview':'#reset-save',resetProgress);$('#settings-close',d).onclick=close;
 });
}
function resetProgress(){
 const previewReset=admin;
 modal(previewReset?'시연 기록을 초기화할까요?':'탐험 기록을 초기화할까요?',`<p>${previewReset?'시연에서 고른 답, 모은 도구, 관찰 기록과 진행만 지워요. 학생의 원래 기록은 그대로 남아요.':'모은 도구, 활동 진행, 관찰 기록, 복구 원본 사본과 마지막 발견이 이 기기에서 지워져요. 되돌릴 수 없어요.'}</p><p>소리 설정은 그대로 유지돼요.</p>${storageReadOnly&&!previewReset?'<p class="danger-note">읽지 못한 기존 저장 원본도 새 기록으로 교체해요.</p>':''}<div class="dialog-footer"><button class="secondary" id="cancel-reset" autofocus>취소</button><button class="danger" id="confirm-reset">${previewReset?'시연 기록 지우기':'기록 지우기'}</button></div>`,(d,close)=>{
  $('#cancel-reset',d).onclick=close;$('#cancel-reset',d).focus();
  $('#confirm-reset',d).onclick=()=>{const sound=student.sound;if(previewReset){if(!admin){close();return;}preview=seedPreview(fresh());preview.sound=sound;}else{if(admin){close();return;}if(conflict||storageChanged()){close();showConflict();return;}student=fresh();student.sound=sound;storageReadOnly=false;if(save()){try{localStorage.removeItem(RECOVERY_KEY);recoveryNotice='';}catch{}}}close();navigate('home');};
 });
}
export function showFilm(kind,options={}){stopAllSounds();openStory(kind,{...options,soundOn:()=>student.sound,toggleSound:()=>{student.sound=!student.sound;saveSound();}});}
function saveSound(){persistStudent();$('#sound')?.setAttribute('aria-label',student.sound?'소리 끄기':'소리 켜기');$('#sound')?.setAttribute('aria-pressed',String(student.sound));if($('#sound'))$('#sound').innerHTML=icon(student.sound?'sound':'mute');setSoundEnabled(student.sound);}
const conceptOpen=(id,step)=>admin||state().completed.includes(id)||activityComplete(id,step,state().drafts[id]?.data||{});
function conceptList(){modal('개념 영상 다시 보기',`<div class="preview-links">${STAGES.map((s,i)=>`<strong>${s.place}</strong>${CONCEPTS[s.id].map((c,j)=>conceptOpen(s.id,j)?`<button class="secondary" data-concept="${i},${j}">${escapeHTML(c.title)}</button>`:`<button class="secondary" disabled>${escapeHTML(c.title)}<br><small>${s.place} 활동을 마치면 열려요</small></button>`).join('')}`).join('')}</div>`,d=>$$('[data-concept]',d).forEach(b=>b.onclick=()=>{const [i,j]=b.dataset.concept.split(',').map(Number);showConcept({s:STAGES[i],step:j,modal},null,{replay:true});}));}
function operationList(){modal('리버의 현장 작전',`<p>관찰한 내용을 사용해 주민의 문제를 해결해 보자.</p><div class="preview-links">${STAGES.map((s,index)=>OPERATIONS[s.id]?`<button class="secondary" data-operation-index="${index}" ${admin||state().completed.includes(s.id)||activityComplete(s.id,1,state().drafts[s.id]?.data||{})?'':'disabled'}>${s.place} · 현장 작전</button>`:'').join('')}</div><p class="settings-note">그 장소의 두 활동을 마치면 열려요. 교사 시연에서는 모두 열려요.</p>`,(dialog,close)=>{for(const button of dialog.querySelectorAll('[data-operation-index]'))button.onclick=()=>{close();navigate('operation',{index:Number(button.dataset.operationIndex)});};});}
function help(){modal('리버와 이렇게 탐험해요',SETTINGS_CONTENT.student);}
export function shell(title,body,cls=''){stopGuideText();app.className=cls;app.innerHTML=`<header class="topbar"><div class="nav-group"><button class="icon-button" id="home" aria-label="홈">${icon('home')}</button><button class="icon-button" id="back" aria-label="이전 화면">${icon('back')}</button>${screen.type==='home'||screen.type==='map'?'':`<button class="icon-button" id="to-map" aria-label="지도">${icon('map')}</button>`}</div><div class="brand"><strong>${title}</strong></div><div class="nav-group">${screen.type==='map'?rewardSlotsHtml(state().mapVillains):''}<button class="icon-button" id="sound" aria-pressed="${student.sound}" aria-label="${student.sound?'소리 끄기':'소리 켜기'}">${icon(student.sound?'sound':'mute')}</button><button class="icon-button" id="settings" aria-label="설정">${icon('settings')}</button></div></header>${admin?'<div class="preview-banner"><span>관리자 미리보기 · 학생 기록에는 저장되지 않아요</span><button class="secondary" id="exit-preview">시연 종료</button></div>':''}${body}`;$('#home').onclick=()=>navigate('home');$('#back').onclick=back;$('#to-map')?.addEventListener('click',()=>navigate('map'));$('#settings').onclick=settings;$('#sound').onclick=()=>{student.sound=!student.sound;saveSound();};$('#exit-preview')?.addEventListener('click',()=>setPreview(false));if(screen.type==='home'){$('#home').disabled=true;$('#back').disabled=true;}stopGuideText=watchGuideText(app);}
function bag(){modal('내 탐험 가방',`<div class="bag-grid">${STAGES.map(s=>`<article class="${state().completed.includes(s.id)?'earned':''}">${icon(s.tool,32)}<h3>${state().completed.includes(s.id)?s.reward:'아직 빈 자리'}</h3><p>${escapeHTML(state().records[s.id]?.summary||s.name+'에서 관찰 기록을 모아 봐.')}</p><button class="secondary" data-bag-record="${s.id}">관찰 펼치기</button></article>`).join('')}</div>`,(dialog,close)=>{$$('[data-bag-record]',dialog).forEach(b=>b.onclick=()=>{const data=state().drafts[b.dataset.bagRecord]?.data||state().records[b.dataset.bagRecord]?.data;close();modal('내가 남긴 관찰','<div class="evidence-list">'+(Object.values(data?.evidence||{}).map(e=>evidenceCard(e)).join('')||'<p>아직 관찰 장면이 없어. 해당 장소에서 기록을 남겨 줘.</p>')+'</div>');});});}
function home(){
 const s=state();
 shell('움직이는 지오밸리',`<main class="expedition-welcome"><div class="expedition-title"><img src="/assets/title-logo.webp" alt="움직이는 지오밸리"><p>리버와 함께, 땅의 변화를 발견하는 여행</p></div><img class="expedition-river" src="/assets/hero-lens.webp" alt="탐험 동료 리버"><div class="expedition-start"><button class="primary large" id="start">${s.started?'탐험 이어 하기':'리버와 탐험 시작'} ${icon('arrow')}</button></div><p class="expedition-credit">기획·제작: 옐샘 &amp; ⓒ 아이스크림미디어</p></main>`,'atlas welcome');
 const start=()=>{
  const activity=activityLocation(s,s.resumeActivity);
  s.started=true;save();navigate(activity?.type??'map',activity?.arg);
 };
 $('#start').onclick=()=>s.started?start():showFilm('intro',{onFinish:start});
}
function sceneModule(load){
 let timeout;
 return Promise.race([load(),new Promise((_,reject)=>{
  timeout=setTimeout(()=>reject(new Error('Scene module timed out')),10000);
 })]).catch(error=>{throw new Error('Scene module could not be loaded',{cause:error});}).finally(()=>clearTimeout(timeout));
}
export async function navigate(type,arg,fromHistory=false){
 const revision=++navRevision;stopGuideText();stopStory();document.querySelectorAll('#overlay dialog').forEach(d=>d.close());stopAllSounds();dispose();dispose=()=>{};screen={type,arg};
 musicScene(type==='final'&&['ending','certificate','celebration'].includes(arg)?'final':'main',type==='stage'||type==='operation');
 if(type!=='home'){
  app.className='';
  app.innerHTML='<main class="loading-card"><p role="status">탐험 도구를 준비하고 있어…</p><button class="secondary" id="load-home">홈으로</button></main>';
  $('#load-home').onclick=()=>navigate('home');
 }
 try{
  if(type==='home')home();
  else if(type==='map'){
   const engine=loadPhaser();engine.catch(()=>{}); // Map UI remains usable if the shared engine fails.
   const m=await sceneModule(()=>import('./map-adventure.js'));if(revision!==navRevision)return;
   dispose=m.renderMap({arrival:arg?.arrival,engine,loadEngine:loadPhaser});screen.arg=undefined;
  }
  else if(type==='operation'){
   const index=arg?.index,s=STAGES[index];
   if(!s||!canEnter(index,state(),admin)){navigate('map');return;}
   const progress=state(),alreadyDone=progress.completed.includes(s.id);
   if(!OPERATIONS[s.id]){
    const draft=progress.drafts[s.id];
    if(alreadyDone||!draft){navigate('map',undefined,fromHistory);return;}
    const first=activityComplete(s.id,0,draft.data);
    if(admin||!first||!activityComplete(s.id,1,draft.data)){navigate('stage',{index,step:first||admin?1:0},fromHistory);return;}
    // Old saves at the removed rock operation have already passed the second concept.
    const mapRevision=navRevision+1;
    await navigate('map',undefined,fromHistory);
    if(navRevision===mapRevision&&screen.type==='map')complete(index,true);
    return;
   }
   if(alreadyDone&&!progress.drafts[s.id])progress.drafts[s.id]={step:1,passed:[],data:structuredClone(progress.records[s.id]?.data||{})};
   const draft=progress.drafts[s.id];
   if(!draft||(!admin&&!alreadyDone&&!activityComplete(s.id,1,draft.data))){navigate('map');return;}
   dispose=mountOperation({id:s.id,data:draft.data,save,shell,sound:playSound,isAutoplayEnabled,onBack:()=>navigate('stage',{index,step:1}),onComplete:()=>complete(index,true)});
  }
  else if(type==='stage'){
   const index=arg?.index,s=STAGES[index],draft=s&&state().drafts[s.id];
   if(!draft||!canEnter(index,state(),admin)){navigate('map');return;}
   const desired=arg.step??draft.step??0;
   draft.step=desired===1&&(admin||activityComplete(s.id,0,draft.data))?1:0;
   const [m]=await Promise.all([sceneModule(()=>import('./adventure/index.js')),loadPhaser()]);if(revision!==navRevision)return;
   renderStage(index,m.mount);screen.arg={index,step:draft.step};
  }else if(type==='final'){const m=await import('./ending.js');if(revision!==navRevision)return;const celebrate=arg==='celebration';if(celebrate)screen.arg='ending';dispose=m.renderFinal(celebrate?'ending':arg||'assembly');if(celebrate&&revision===navRevision&&(state().finished||isAdmin()))showFilm('final');}
  else{navigate('home');return;}
  if(revision!==navRevision)return;
  if(!admin){student.location=structuredClone(screen);const activity=activityLocation(student,screen);if(activity)student.resumeActivity=activity;save();if(!fromHistory)history.pushState({geo:screen},'');}
  window.scrollTo(0,0);
 }catch(error){
  if(revision!==navRevision)return;
  const activity=type==='stage';
  if(error.name!=='EngineLoadError')console.error(error);
  app.innerHTML=`<main class="loading-card"><h1 tabindex="-1" id="load-error">${activity?'활동을 열지 못했어':'도구를 불러오지 못했어'}</h1><p>연결을 확인하고 다시 열어 줘. 네가 남긴 기록은 그대로 있어.</p><button class="primary" id="retry-load">다시 열기</button><button class="secondary" id="load-home">${activity?'지도로 돌아가기':'홈으로'}</button></main>`;
  $('#retry-load').onclick=()=>{
   if(error.cause){
    // Failed module imports can stay rejected in this document; keep the requested screen on reload.
    history.replaceState({...history.state,geoRetry:{type,arg}},'');
    location.reload();return;
   }
   navigate(type,arg,fromHistory);
  };
  $('#load-home').onclick=()=>navigate(activity?'map':'home');
  $('#load-error').focus({preventScroll:true});
 }
}
function back(){if(screen.type==='stage'){const {index}=screen.arg,d=state().drafts[STAGES[index].id];if(d.step>0){d.step--;save();navigate('stage',{index,step:d.step});}else navigate('map');}else if(screen.type==='final'&&screen.arg!=='assembly')navigate('final','assembly');else if(screen.type==='map'||screen.type==='final')navigate('home');else navigate('home');}
export function enter(index,step){if(!canEnter(index,state(),admin)){toast('앞 장소의 관찰 기록을 먼저 완성하자.');return;}const s=STAGES[index];state().drafts[s.id]??={step:0,passed:[],data:{}};if(step!==undefined&&admin)state().drafts[s.id].step=step;navigate('stage',{index,step});}
function renderStage(index,mount){
 const s=STAGES[index],d=state().drafts[s.id],step=d.step;d.data??={};d.passed??=[];
 shell(s.place,`<main class="adventure-page"><section class="adventure-heading"><div class="task-copy"><h1 id="instruction" tabindex="-1">${s.steps[step]}</h1></div></section><section id="activity" class="adventure-surface" aria-label="${s.steps[step]}"></section><footer class="adventure-footer"><div class="river-narrator"><div><span id="river-status" hidden></span><p id="speech" role="status">같이 단서를 찾아보자!</p></div></div><div class="adventure-toolbar"><div id="controls" class="controls"></div><button class="primary" id="next" disabled>다음 발견 ${icon('arrow')}</button></div></footer><details class="activity-tools"><summary aria-label="탐험 도구 열기">${icon('book',22)}<span>도구</span></summary><div class="adventure-side-tools"><button class="secondary" id="river-hint">힌트 보기</button><button class="secondary" id="notebook" aria-label="내 관찰 수첩">관찰 수첩 <b id="evidence-count">0</b></button><button class="secondary compact-tool" id="concept-review">개념 영상</button><button class="earned-tool" id="earned-tool" hidden></button></div></details></main>`,'adventure');
 const ctx={index,s,d,step,data:d.data,state:state(),sound:playSound,concept:after=>showConcept(ctx,after),root:$('#activity'),controls:$('#controls'),admin,save,toast,chime,modal,
  refresh:()=>navigate('stage',{index,step}),go:target=>navigate('stage',{index,step:target}),
  say(msg){const speech=$('#speech');speech.innerHTML=scienceText(msg,s.id);speech.parentElement.scrollTop=0;},instruction(msg){$('#instruction').innerHTML=scienceText(msg,s.id);},
  update(){const ok=activityComplete(s.id,step,d.data),review=$('#concept-review'),open=conceptOpen(s.id,step);$('#evidence-count').textContent=Object.keys(d.data.evidence||{}).length;review.classList.toggle('is-locked',!open);if(open)review.removeAttribute('aria-disabled');else review.setAttribute('aria-disabled','true');d.passed=d.passed.filter(n=>n!==step);if(ok)d.passed.push(step);save();},
  ready(value=false){$('#next').disabled=value!==true;},record(key,value){d.data[key]=value;save();},
  finishActivity(){ctx.update();if(!admin&&!activityComplete(s.id,step,d.data)){toast('남은 관찰을 마치고 발견을 연결해 줘.');return;}showConcept(ctx,()=>{if(step===0)navigate('stage',{index,step:1});else if(admin||activityComplete(s.id,0,d.data))complete(index);else ctx.go(0);});}
 };
 const mounted=mount(ctx);dispose=typeof mounted==='function'?mounted:()=>{};
 $('#notebook').onclick=()=>{showEvidence(ctx);playSound('notebook-open',{force:true,inDialog:true});};$('#concept-review').onclick=()=>conceptOpen(s.id,step)?showConcept(ctx,null,{replay:true}):toast('이 활동을 마치면 개념 영상을 다시 볼 수 있어요');ctx.update();
}

function complete(index,fieldReady=false){
 const stage=STAGES[index],hasOperation=Object.hasOwn(OPERATIONS,stage.id);
 if(hasOperation&&!fieldReady){navigate('operation',{index});return;}
 const draft=state().drafts[stage.id],newArrival=!state().completed.includes(stage.id);
 const record={summary:`${stage.name}에서 내 관찰 ${Object.keys(draft.data.evidence||{}).length}개를 남겼어.`,data:structuredClone(draft.data)};
 if(admin)preview=award(preview,stage.id,record);else{student=award(student,stage.id,record);student.resumeActivity=null;}
 // The resident's thanks stamp comes with the reward; talking on the map is optional.
 const stamps=state().residentStamps??=[];
 if(newArrival&&!stamps.includes(stage.id))stamps.push(stage.id);
 save();
 const resident=RESIDENTS[stage.id];
 modal(newArrival?`${stage.place} ${hasOperation?'현장 작전 성공!':'탐구 완료!'}`:'탐험 기록을 다시 남겼어!',`<div class="reward-reveal"><img class="reward-partner" src="${newArrival?residentArt(stage.id):'/assets/hero-cheer.webp'}" alt="${newArrival?resident.name:'리버'}"><img class="reward-item" src="/assets/${TOOL_ASSETS[stage.tool]}.webp" alt=""></div>${newArrival?`<p class="reward-thanks" data-speaker="${stage.id}"><strong class="speaker-tag">${resident.name}</strong><span>${resident.thanks}</span></p>`:''}<h3>${stage.reward}</h3>${newArrival?`<div class="relit-counter" aria-label="마을 불빛 ${state().completed.length}개, 전체 5개"><span>마을 불빛</span>${STAGES.map(st=>`<i class="${state().completed.includes(st.id)?'lit':''}"></i>`).join('')}<b>${state().completed.length}/5</b></div>`:''}<p class="world-change">${stage.change}</p>${newArrival?`<p class="reward-stamp">${icon(resident.symbol,22)} <span>${escapeHTML(resident.stampLine)}</span> <b>친구 도장 ${stamps.length}/5</b></p>`:''}<button class="primary" id="return-map">${newArrival?'마을로 돌아가기':'지도로 돌아가기'} ${icon('arrow')}</button>`,(dialog,close)=>{
  dialog.classList.add('village-reward-dialog');
  playSound('tool-reward',{force:true,inDialog:true});
  if(newArrival)setTimeout(()=>{if(dialog.open)playSound('stamp',{force:true,inDialog:true});},600);
  // Popup order: the resident's thanks, River reads the village change, then the resident's stamp line.
  // The stamp ding (600 ms + 0.75 s) ends before the first line, so the reward sounds never sit under a voice.
  if(newArrival)setTimeout(()=>{if(dialog.open)playVoiceSequence([residentVoice(stage.id,'thanks'),guideFileForText(stage.change),residentVoice(stage.id,'stamp')],{alive:()=>dialog.open});},1400);
  $('#return-map',dialog).onclick=()=>{close();navigate('map',newArrival?{arrival:stage.id}:undefined);};
  // The reward ends with one way out; its X is hidden (layout-fixes.css), so focus starts on that button.
  $('#return-map',dialog).focus({preventScroll:true});
 });
}
window.addEventListener('pagehide',save);
window.addEventListener('popstate',e=>{if(e.state?.geo&&!admin)navigate(e.state.geo.type,e.state.geo.arg,true);else navigate('home',undefined,true);});
const resume=history.state?.geoRetry||(student.started&&student.location?student.location:{type:'home'});
history.replaceState({geo:resume},'');
navigate(resume.type,resume.arg,true);

function viewport(){document.documentElement.style.setProperty('--app-height',((window.visualViewport?.height||innerHeight)-$('#rotation-note').offsetHeight)+'px');}viewport();window.visualViewport?.addEventListener('resize',viewport);window.addEventListener('resize',viewport);

function teacherHelp(){modal('교사용 수업 안내',SETTINGS_CONTENT.teacher+learningGuideHTML());}
