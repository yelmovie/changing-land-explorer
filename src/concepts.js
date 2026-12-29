import {OPERATIONS} from './field-operation-model.js';
import {bindConceptFocus,emphasizeConcept} from './concept-focus.js';
import {duckMusic} from './music.js';
import {$, icon, escapeHTML} from './ui.js';
import {playSound, stopSounds, voiceBusy} from './sound.js';
import {guideFileForText, playVoiceSequence} from './guide-voice.js';

// All captions remain DOM text, so a teacher can read them from a whiteboard.
// Each 15-second film (films/concepts) shows one caption per 5 seconds: question and experiment,
// a close look with a name tag, then the conclusion. The name tags are drawn inside the film.
// Since 2026-11-18 the films also carry the same captions burned into their bottom 30%
// (docs/concept-captions-20261118): a playing film fills the screen and the DOM caption is read by screen readers only.
export const CONCEPT_CUES=[0,5,10];
// While River is still speaking, the film waits this far before the next cue, inside the current burned caption
// (each burned caption ends 0.1 s before the next cue and fades out over 0.2 s).
const HOLD_BEFORE=0.6;
export const CONCEPTS = {
  river: [
    {title:'물이 땅을 바꾸는 세 가지 일', labels:['깎임','이동','쌓임'], cues:['흐르는 물이 땅을 깎아. 이것을 침식이라고 해.','물이 흙과 돌을 다른 곳으로 옮겨. 이것을 운반이라고 해.','물의 흐름이 느려진 곳에 흙이나 모래가 쌓일 수 있어. 이렇게 쌓이는 것을 퇴적이라고 해.'], summary:'같은 지형에서 물의 양을 바꾸면, 깎이고 옮겨지는 흙의 양도 달라져.'},
    {title:'상류에서 하류까지', labels:['상류','흙과 돌의 이동','하류'], cues:['상류는 대체로 물길이 좁고 경사가 급해.','물은 흙과 돌을 아래쪽으로 옮겨.','하류는 대체로 넓고 완만해. 흐름이 느려진 곳에 모래와 고운 흙이 쌓일 수 있어.'], summary:'네가 찾은 물길의 넓이와 돌의 크기가 상류·하류를 구별하는 단서야.'}
  ],
  volcano: [
    {title:'화산 모형에서 관찰한 흐름', labels:['손잡이 밀기','꼭대기로 나옴','경사면 따라 흐름'], cues:['주사기 손잡이를 밀면 붉은 물이 관을 따라 올라가.','붉은 물이 산 모형 꼭대기로 나와.','붉은 물이 경사면을 따라 아래로 흘러.'], summary:'붉은 물로 분출물의 움직임을 나타냈어. 마그마가 분출하는 원인이나 실제 온도를 보여 주는 모형은 아니야.'},
    {title:'모형과 실제 화산을 비교해', labels:['모형: 붉은 물','실제: 용암·기체·재','같은 점과 다른 점'], cues:['모형의 붉은 물처럼 용암도 아래로 흘러.','실제 화산에서는 용암과 기체, 화산재, 암석 조각이 나올 수 있어. 눈에 보이지 않는 기체는 나오는 곳을 표시했어.','모형은 흐름을 보여 주지만 실제 화산의 모든 현상을 나타내지는 못해.'], summary:'땅속의 마그마가 땅 위로 나오면 용암이라고 해. 화산은 용암과 화산재 같은 분출물이 쌓여 만들어진 지형이야.'}
  ],
  rocks: [
    {title:'돌의 색과 알갱이가 단서야', labels:['왼쪽 표본 A','오른쪽 표본 B','두 표본 비교'], cues:['왼쪽 현무암은 어두운색이고 작은 알갱이가 잘 보이지 않아.','오른쪽 화강암은 대체로 밝고 여러 색의 알갱이가 뚜렷해.','두 돌의 색과 알갱이를 함께 비교해 봐.'], summary:'현무암과 화강암은 화성암이야. 땅속의 마그마나 땅 위로 나온 용암이 식어 굳으면 화성암이 돼.'},
    {title:'이름보다 관찰 증거가 먼저', labels:['돌 관찰','두 증거 연결','분류'], cues:['이 탐험에서 고를 이름은 현무암과 화강암이야.','전체 색과 알갱이, 두 가지 증거를 모아.','기준 표본과 비교하면 알맞은 이름으로 분류할 수 있어.'], summary:'구멍이 눈에 띄지 않는 현무암도 있어. 이 표본들은 전체 색과 알갱이를 함께 보고 기준 돌과 비교해.'}
  ],
  city: [
    {title:'화산의 영향은 시간에 따라 달라져', labels:['분출 당시','피해 복구','오랜 시간 뒤'], cues:['분출 당시 화산재는 비행과 농작물에 피해를 줄 수 있어.','피해를 복구하고 안전을 확인하는 과정이 필요해.','아주 오랜 시간이 지나 화산 물질이 변하면 식물이 자라기 좋은 흙이 될 수 있어.'], summary:'분출 직후에 바로 풍년이 되는 건 아니야. 변화에는 오랜 시간이 걸려.'},
    {title:'관찰을 생활 속 판단으로', labels:['관찰한 사실','까닭','안전한 행동'], cues:['관찰한 사실을 먼저 확인해. 화산재가 남아 있니?','화산재는 비행과 건강에 영향을 줄 수 있어.','위험할 때는 출입을 피하고 어른과 함께 공식 안전 안내를 확인해.'], summary:'위험이 사라졌는지 확인하고, 관찰한 사실과 까닭을 연결해 행동해.'}
  ],
  safety: [
    {title:'흔들릴 때는 몸부터 보호해', labels:['책상 아래','머리·몸 보호','다리 잡고 기다리기'], cues:['흔들릴 때는 튼튼한 책상 아래에서 몸을 보호해.','팔이나 곁에 있는 물건으로 머리를 보호하고 책상 다리를 잡아.','흔들림이 멈춘 뒤 선생님의 안내에 따라 이동해.'], summary:'흔들리는 동안 밖으로 뛰어나가지 않아. 창문과 넘어질 물건에서 떨어져 몸을 보호해.'},
    {title:'안전한 길은 직접 확인해', labels:['멈춤 확인','위험에서 떨어지기','안내 따라 이동'], cues:['흔들림이 멈추면 선생님의 안내를 확인해.','건물·담장·전신주 등 위험한 곳에서 떨어져 걸어가.','머리를 보호하고 계단을 이용해 선생님과 운동장 같은 넓은 곳으로 가.'], summary:'가상 지도에서 연습한 뒤, 우리 학교의 실제 대피 안내와 경로도 확인하자.'}
  ]
};

export function showConcept(ctx, onContinue, {replay = false} = {}) {
  const concept = CONCEPTS[ctx.s.id][ctx.step], key = `${ctx.s.id}-${ctx.step}`;
  let cleanup = () => {};
  ctx.modal(concept.title, `<section class="concept-player"><div class="concept-visual"><video playsinline muted preload="metadata" poster="/assets/concepts/${key}.webp" aria-label="${escapeHTML(concept.title)} 모션 그래픽"><source src="/assets/concepts/${key}.webm" type="video/webm"><source src="/assets/concepts/${key}.mp4" type="video/mp4"></video><div class="concept-labels">${concept.labels.map((label,i)=>`<span data-cue="${i}">${escapeHTML(label)}</span>`).join('')}</div><button class="concept-play primary" id="concept-play">${icon('arrow')} 영상 재생</button></div><div class="concept-reading"><div class="concept-scene-heading"><h3 class="concept-current-term"></h3><span class="concept-scene-count" aria-label="현재 장면"></span></div><p class="concept-caption" aria-live="polite" aria-atomic="true"></p><div class="concept-takeaway"><strong>기억해 두기</strong><p class="concept-summary">${escapeHTML(concept.summary)}</p></div></div><div class="concept-actions"><button class="secondary concept-film-pause" id="concept-film-pause" title="일시 정지">일시 정지</button><button class="secondary" id="concept-replay">다시 보기</button><button class="primary" id="concept-continue">${replay?'탐구로 돌아가기':ctx.step===0?'다음 활동으로':OPERATIONS[ctx.s.id]?'현장 임무로':'스테이지 완료'} ${icon('arrow')}</button></div><p class="concept-error" role="status" hidden>영상을 불러오지 못했어. 아래 핵심 내용을 확인하고 계속할 수 있어.</p></section>`, (dialog, close) => {
    dialog.classList.add('concept-dialog');
    const actions=$('.concept-actions',dialog);
    actions.classList.add('concept-footer');
    dialog.append(actions);
    const releaseMusic=duckMusic('concept');
    const video = $('video', dialog), caption = $('.concept-caption', dialog), play = $('#concept-play', dialog);
    let reachedEnd = false, departed = false, unavailable = false, lastCue = -1;
    let releaseFocus=()=>{};
    let failedSources=0;
    // The film stays muted; each caption is read in River's voice when it appears. If a line is
    // longer than its 5-second cue, the film waits at the cue boundary until the line ends.
    let spoken = -1, held = false;
    const speak = i => {
      spoken = i;
      playVoiceSequence([guideFileForText(i < concept.cues.length ? concept.cues[i] : concept.summary)], {alive: () => dialog.open, onDone: () => {
        if (held) { held = false; video.play().catch(() => { play.hidden = false; film(false); }); }
        else if (reachedEnd && i === concept.cues.length - 1) speak(concept.cues.length);
      }});
    };
    const update = () => {
      if (unavailable) return;
      const cue = CONCEPT_CUES.reduce((n,at,i)=>video.currentTime+0.001>=at?i:n,0);
      if (!video.paused && cue === spoken && CONCEPT_CUES[cue + 1] !== undefined && video.currentTime >= CONCEPT_CUES[cue + 1] - HOLD_BEFORE && voiceBusy()) { held = true; video.pause(); }
      else if (!video.paused && cue !== spoken) {
        if (cue > spoken && spoken >= 0 && voiceBusy()) { held = true; video.pause(); video.currentTime = Math.max(0, CONCEPT_CUES[cue] - HOLD_BEFORE); return; }
        speak(cue);
      }
      if (cue !== lastCue) { caption.textContent = concept.cues[cue]; lastCue = cue; }
      dialog.querySelectorAll('[data-cue]').forEach((label,i) => label.classList.toggle('active', i === cue));
    };
    // Full screen only while a frame is really playing (or waiting for River's line); paused, ended or failed films show the reading panel.
    const pause = $('#concept-film-pause', dialog);
    const film = on => {
      on = on && !unavailable;
      if (dialog.classList.contains('concept-film') === on) return;
      const focused = dialog.contains(document.activeElement) ? document.activeElement : null;
      dialog.classList.toggle('concept-film', on);
      // Keep keyboard focus on a visible control when the layout switches.
      if (focused && !focused.checkVisibility?.()) (on ? pause : $('.science-focus-toggle', dialog) || $('#concept-replay', dialog))?.focus({preventScroll: true});
    };
    video.addEventListener('playing', () => film(true));
    video.addEventListener('pause', () => { if (!held) film(false); });
    pause.onclick = () => { held = false; video.pause(); film(false); };
    const advance=$('#concept-continue',dialog),label=advance.innerHTML;
    advance.textContent='건너뛰기';
    video.addEventListener('play',()=>{advance.textContent='건너뛰기';});
    const end = () => { advance.innerHTML=label;film(false); reachedEnd = true; play.hidden = true; update(); if (!voiceBusy() && spoken === concept.cues.length - 1) speak(concept.cues.length); };
    const start = () => { if(unavailable)return;stopSounds(); reachedEnd = false; spoken = -1; held = false; play.hidden = true; video.currentTime = 0; video.play().catch(() => { if(!unavailable)play.hidden = false; }); };
    cleanup = () => { releaseFocus();releaseMusic();video.pause(); video.removeAttribute('src'); video.querySelectorAll('source').forEach(s=>s.removeAttribute('src')); video.load(); document.removeEventListener('visibilitychange', visibility); };
    const visibility = () => { if (document.hidden) video.pause(); else if (!reachedEnd&&!unavailable) play.hidden = false; };
    const proceed = () => { if (departed) return; departed = true; close(); if (!replay) onContinue?.(); };
    video.addEventListener('timeupdate', update); video.addEventListener('ended', end);
    const fail = () => { if(!dialog.open)return;unavailable=true;film(false);play.hidden=true;$('#concept-replay',dialog).disabled=true;$('.concept-error',dialog).hidden=false;video.pause();caption.classList.add('concept-fallback-cues');caption.innerHTML=concept.cues.map((text,i)=>'<span><b>'+String(i+1)+'.</b> '+emphasizeConcept(text,terms)+'</span>').join(''); };
    video.addEventListener('error', fail);
    // When child <source> URLs all fail, browsers may emit errors only on them.
    video.querySelectorAll('source').forEach(source=>source.addEventListener('error',()=>{if(++failedSources===video.querySelectorAll('source').length)fail();}));
    document.addEventListener('visibilitychange', visibility);
    play.onclick = start; video.onclick = () => { if(unavailable)return;if (video.paused && !held) {stopSounds();video.play().catch(()=>{play.hidden=false;});} else { held = false; video.pause(); film(false); } };
    $('#concept-replay', dialog).onclick = start;
    $('#concept-continue', dialog).onclick = proceed;
    // Closing never advances a learner. The saved activity remains complete.
    dialog.addEventListener('close', () => { cleanup(); });
    update();
    if (!replay || !matchMedia('(prefers-reduced-motion: reduce)').matches) start();
    const terms={river:['침식','운반','퇴적','상류','하류'],volcano:['붉은 물','손잡이','모형','마그마','용암','화산재','기체'],rocks:['현무암','화강암','알갱이','화성암'],city:['화산재','오랜 시간','안전'],safety:['흔들릴 때','머리','흔들림이 멈춘','흔들림이 멈추면','선생님','계단','대피']}[ctx.s.id];
    const labels=ctx.s.id==='river'&&ctx.step===0?['침식 · 깎임','운반 · 이동','퇴적 · 쌓임']:concept.labels;
    releaseFocus=bindConceptFocus(dialog,video,{steps:labels.map((term,i)=>({at:CONCEPT_CUES[i],term})),terms,caption,anchor:$('.concept-reading',dialog)});
    $('.concept-summary',dialog).innerHTML=emphasizeConcept(concept.summary,terms);
    playSound('observe');
  });
}
