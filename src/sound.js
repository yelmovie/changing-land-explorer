// CC0 source audio and license are bundled in /assets/audio/CREDITS.md.
import {setMusicMaster, duckMusic} from './music.js';
import {setLevel, releaseGain} from './media-gain.js';
const players = new Map();
// Audio preferences are independent from student progress and BGM preferences.
const effectsKey = 'moving-geovalley-effects-volume';
const voiceKey = 'moving-geovalley-voice-volume';
const clampVolume = value => Math.min(100, Math.max(0, Number(value) || 0));
function readVolume(key) {
  try { const value = localStorage.getItem(key); if (value !== null && Number.isFinite(Number(value))) return clampVolume(value); } catch {}
  return 100;
}
let effectsLevel = readVolume(effectsKey), voiceLevel = readVolume(voiceKey);
const baseVolumes = new WeakMap();
// 지도 전투음은 목소리가 나와도 80%까지만 줄인다(VILLAIN-VOICE-SFX-FIX-20261118). 나머지 효과음은 기존대로 30%.
const COMBAT_CUES = new Set(['attack-swing','hit-light','hit-light-2','hit-heavy','villain-exit','villain-appear','hurt-bump','victory-jingle']);
const combatAudio = new WeakSet();
export const effectsVolume = () => effectsLevel;
export const voiceVolume = () => voiceLevel;
function saveVolume(key, value) { try { localStorage.setItem(key, String(value)); } catch {} }
function effectVolume(audio, base) { baseVolumes.set(audio, base); audio.volume = base * effectsLevel / 100 * (voice ? (combatAudio.has(audio) ? .8 : .3) : 1); }
function refreshEffectLevels() {
  if (active) effectVolume(active, baseVolumes.get(active));
  cues.forEach(cue => effectVolume(cue, baseVolumes.get(cue)));
  steps.forEach(step => { step.volume = stepVolume(); });
}
export function setEffectsVolume(value) {
  effectsLevel = clampVolume(value); saveVolume(effectsKey, effectsLevel);
  refreshEffectLevels();
  if (!effectsLevel) { stopSounds(); stopCues(); stopSteps(); }
}
// earshot (AUDIO-POLISH-1TO8-20261205): River's ElevenLabs lines (el/, norm/) and villain lines are about -13.5 LUFS,
// resident lines about -15.7. Each gets its own gain so every spoken line plays near -16 LUFS (within ±2 LU).
const voiceGain = src => /\/voices\/(el|norm|villain)\//.test(src) ? .75 : 1;
export function setVoiceVolume(value) {
  voiceLevel = clampVolume(value); saveVolume(voiceKey, voiceLevel);
  if (voice) setLevel(voice, voiceGain(voice.src) * voiceLevel / 100);
  if (!voiceLevel) stopVoice();
}
const fieldSounds = {
  'trail-step': {volume:.16, fallback:'move'},
  'notebook-open': {volume:.32, fallback:'capture'},
  'notebook-page': {volume:.28, fallback:'move'},
  'workplace-open': {volume:.3, fallback:'move'},
  'lamp-light': {volume:.4, fallback:'capture'},
  'resident-pop': {volume:.26, fallback:'lift'},
  'letter-open': {volume:.3, fallback:'move'}
};
// 2026-12-05 earshot 측정으로 같은 역할끼리(정답·보상·전투·카드·조작·마을) 실제 크기 차이를 ±2 LU 안에 맞췄다(docs/reviews/AUDIO-20261205.md).
// 성취 효과음은 scripts/make-sfx.mjs가 C장조로 위로 오르게 합성한 MP3다. 이름은 부르는 쪽이 쓰는 이름, file은 실제 파일이다.
// 크기는 작은 반응(집기·딩동·다시 해 보기) < 정답 < 보상·축제 순으로 들리게 맞췄다.
const effectClips = {
  complete:{file:'success', volume:.39},        // 단계·정답 성공
  place:{file:'good', volume:.31, streak:true}, // 맞는 자리에 놓기
  good:{file:'good', volume:.31, streak:true},
  coin:{file:'coin', volume:.29, streak:true},  // 배지·메달 줍기
  pickup:{file:'lift', volume:.42},
  retry:{file:'wrong', volume:.32},             // 틀렸어, 다시 해 보자: 부드럽게 내려가는 두 음 (AUDIO-FIX-20261206, 정답음과 ±2 LU)
  hint:{file:'twinkle', volume:.24},
  observe:{file:'capture', volume:.22},
  alert:{file:'alert', volume:.36},
  hit:{file:'hit', volume:.54, streak:true},
  defeat:{file:'defeat', volume:.46},
  'tool-reward':{file:'reward', volume:.48},
  'village-wake':{file:'village-rise', volume:.43},
  stamp:{file:'stamp-ding', volume:.42},
  festival:{file:'fanfare', volume:.57},
  // 지도 돌먼지 대장 전투음(공통 CC0 효과음 라이브러리). 탁 → 우두둑 → 사각, 접촉은 툭.
  // 라이브러리 원본은 -18~-28 LUFS로 이 프로젝트 합성음보다 작아서 음량 값을 더 높게 잡았다.
  'attack-swing':{file:'map-swing', volume:.64},
  'hit-light':{file:'map-hit-1', volume:.9},
  'hit-light-2':{file:'map-hit-2', volume:.9},
  'hit-heavy':{file:'map-hit-heavy', volume:.85},
  'villain-exit':{file:'map-exit', volume:.47},
  'villain-appear':{file:'map-appear', volume:.5},
  'hurt-bump':{file:'map-bump', volume:.75},
  'victory-jingle':{file:'map-victory', volume:.5},
  // 성취 카드(src/map-rewards.js, 같은 CC0 라이브러리): 휙 날아오기 → 공개(별 4·5개는 긴 징글) → 보관함 칸에 톡 → 5장 완성.
  'card-whoosh':{file:'card-whoosh', volume:.6},
  'card-reveal':{file:'card-reveal', volume:.5},
  'card-epic':{file:'card-epic', volume:.4},
  'card-slot':{file:'card-slot', volume:.6},
  'card-complete':{file:'card-complete', volume:.5}
};
const baseVolume = name => effectClips[name]?.volume ?? fieldSounds[name]?.volume ?? (name === 'water' ? .22 : .3);
const sourceFor = (name, audio) => {
  const clip = fieldSounds[name];
  if (effectClips[name]) return '/assets/audio/' + effectClips[name].file + '.mp3';
  return '/assets/audio/' + (clip && audio.canPlayType('audio/ogg; codecs="vorbis"') ? name+'.ogg' : (clip?.fallback ?? name)+'.mp3');
};
// 연달아 맞히면 같은 소리가 반음씩 올라가 '콤보'처럼 들린다. 3초 쉬면 처음 높이로 돌아온다.
let streakCount = 0, streakAt = -Infinity;
function streakRate(name, now) {
  if (name === 'retry') streakAt = -Infinity; // 다시 해 보기가 나오면 콤보는 처음부터
  if (!effectClips[name]?.streak) return 1;
  streakCount = now - streakAt < 3000 ? Math.min(streakCount + 1, 7) : 0;
  streakAt = now;
  return 2 ** (streakCount / 12);
}
let enabled = true, active = null, last = 0;
export function stopSounds() {
  if (active) { active.pause(); active.currentTime = 0; }
  active = null;
}
export function setSoundEnabled(value) { enabled = value; setMusicMaster(value); if (!value) stopAllSounds(); }
export function playSound(name = 'click', {force = false, inDialog = false} = {}) {
  if (!enabled || !effectsLevel || document.hidden || (!inDialog && document.querySelector('dialog[open]'))) return;
  const now = performance.now();
  if (!force && now - last < 100) return;
  last = now;
  stopSounds();
  let sound = players.get(name);
  if (!sound) {
    sound = new Audio();
    sound.preload = 'none';
    sound.src = sourceFor(name, sound);
    players.set(name, sound);
  }
  effectVolume(sound, baseVolume(name));
  const rate = streakRate(name, now);
  if (rate !== 1 || sound.playbackRate !== 1) { sound.preservesPitch = sound.webkitPreservesPitch = false; sound.playbackRate = rate; }
  active = sound;
  sound.play().catch(() => {});
}
// 발자국은 따로 난다(AUDIO-FIX2-BRIEF-20261119 1-4): 다른 소리를 끊지 않고 다른 소리에 끊기지도 않으며, 목소리가 나오면 절반 크기.
// 주인공이 실제로 움직인 프레임마다 playStep()을 부른다. 걷는 동안 약 0.3초마다 한 번 나고, 움직임이 0.1초 넘게 끊기면 그친다
// (방향키를 누르고 있을 때 길목마다 생기는 짧은 쉼은 한 걸음으로 이어 준다). 타이머가 늦게 도는 만큼 간격이 늘어나므로 기준을 290ms로 잡아 280~320ms 안에 들게 한다.
// 왼발·오른발 플레이어를 번갈아 쓰고 높이를 ±6% 안에서 바꾼다.
const STEP_MS = 290, STEP_HOLD = 100, steps = [];
let stepAt = -Infinity, stepCount = 0, walkingUntil = 0, stepTimer = 0;
const stepVolume = () => fieldSounds['trail-step'].volume * effectsLevel / 100 * (voice ? .5 : 1);
export function playStep() {
  walkingUntil = performance.now() + STEP_HOLD;
  if (!stepTimer) nextStep();
}
function nextStep() {
  stepTimer = 0;
  const now = performance.now();
  if (now > walkingUntil || !enabled || !effectsLevel || document.hidden || document.querySelector('dialog[open]')) return;
  if (now - stepAt < STEP_MS) { stepTimer = setTimeout(nextStep, stepAt + STEP_MS - now); return; }
  stepAt = now; stepTimer = setTimeout(nextStep, STEP_MS);
  const foot = stepCount++ % 2;
  let step = steps[foot];
  if (!step) { step = steps[foot] = new Audio(); step.src = sourceFor('trail-step', step); }
  step.currentTime = 0;
  step.volume = stepVolume();
  step.preservesPitch = step.webkitPreservesPitch = false;
  step.playbackRate = (foot ? 1.03 : .97) + (Math.random() - .5) * .06;
  step.play().catch(() => {});
}
function stopSteps() { clearTimeout(stepTimer); stepTimer = 0; walkingUntil = 0; steps.forEach(step => { step.pause(); step.currentTime = 0; }); }
// 지도 연출처럼 여러 소리가 겹쳐야 할 때 쓴다. 효과음 하나만 남기는 playSound와 달리 앞 소리를 끊지 않는다.
const cues = new Set(),pendingCues = new Set(),cueNames = new WeakMap();
// 그 이름의 소리가 예약됐거나 아직 나는 중인지. 지도 파이널 창이 축하 징글이 끝나기를 기다릴 때 쓴다.
export const cueBusy = name => [...pendingCues].some(stop => stop.cue === name) || [...cues].some(cue => cueNames.get(cue) === name && !cue.paused && !cue.ended);
export function playCue(name, delay = 0) {
  if (!enabled || !effectsLevel || document.hidden) return () => {};
  let cue;
  const stop = () => {
    clearTimeout(timer);pendingCues.delete(stop);
    if (cue) { cue.pause(); cue.currentTime = 0; cues.delete(cue); }
  };
  stop.cue = name;
  const timer = setTimeout(() => {
    pendingCues.delete(stop);
    if (!enabled || !effectsLevel || document.hidden) return;
    cue = new Audio();
    cue.src = sourceFor(name, cue);
    cueNames.set(cue, name);
    if (COMBAT_CUES.has(name)) combatAudio.add(cue);
    effectVolume(cue, baseVolume(name));
    cues.add(cue);
    cue.onended = () => cues.delete(cue);
    cue.play().catch(() => cues.delete(cue));
  }, delay);
  pendingCues.add(stop);
  return stop;
}
// 주민 목소리. 새 대사가 나오면 앞 대사는 멈춘다. 파일이 없으면 조용히 넘어간다.
let voice = null, releaseVoiceMusic = null, voiceState = null, voiceReaction = false, voiceWait = 0, voiceWaitSince = 0;
export function voiceBusy() { return !!voice && !voice.paused && !voice.ended; }
// 악당의 짧은 반응 대사(reaction)가 나오는 중인지, 그 뒤로 미뤄 둔 안내 대사가 있는지.
export const reactionBusy = () => voiceReaction && voiceBusy();
export const voiceWaiting = () => !!voiceWait;
export function stopVoice() { clearTimeout(voiceWait); voiceWait = 0; endVoice(); }
// A line that ends on its own keeps the line waiting behind it; stopVoice (a newer line, mute, leaving) drops that one too.
function endVoice() {
  const previous = voice, release = releaseVoiceMusic, notify = voiceState;
  voice = null; releaseVoiceMusic = null; voiceState = null; voiceReaction = false; voiceWaitSince = 0;
  if (previous) {
    previous.onended = null; previous.onerror = null;
    previous.onplaying = previous.onpause = previous.onwaiting = previous.onemptied = null;
    previous.pause(); previous.currentTime = 0; releaseGain(previous);
  }
  refreshEffectLevels();
  release?.();
  notify?.(false);
}
export function playVoice(file, {onState, reaction = false} = {}) {
  if (!enabled || !voiceLevel || document.hidden || !file) { stopVoice(); onState?.(false); return; }
  // Music turns down while a line plays. Take the next tag before dropping the previous one to avoid a BGM blip.
  const release = duckMusic('voice');
  stopVoice();
  const clip = new Audio('/assets/voices/'+file);
  voice = clip; releaseVoiceMusic = release; voiceState = onState; voiceReaction = reaction;
  refreshEffectLevels();
  setLevel(clip, voiceGain(clip.src) * voiceLevel / 100); // a Web Audio gain where there is one, so iPad follows the slider too
  const finish = () => { if (voice === clip) endVoice(); };
  clip.onended = finish;
  clip.onerror = finish;
  clip.onplaying = () => { if (voice === clip) onState?.(!clip.paused && !document.hidden); };
  clip.onpause = clip.onwaiting = clip.onemptied = () => { if (voice === clip) onState?.(false); };
  try { clip.play().catch(finish); } catch { finish(); }
}
// 지도 안내 대사는 이미 시작된 악당 대사를 끊지 않고 그 뒤에 낸다(AUDIO-FIX2-BRIEF-20261119 1-1). 2초를 넘기면 더 기다리지 않는다.
// 기다리는 동안 안내문이 또 바뀌어도 2초는 처음 기다리기 시작한 때부터 센다.
// 음성이 없는 안내문(file이 빈 값)은 앞 안내 대사만 멈추고 악당 대사는 그대로 둔다.
// 보상 효과음이 나는 동안에는 새 안내 대사를 그 뒤로 미룬다(AUDIO-POLISH-1TO8-20261205). 지도 도착 연출이 쓴다.
let voiceHoldUntil = 0;
export function holdVoice(ms) { voiceHoldUntil = Math.max(voiceHoldUntil, performance.now() + ms); }
export function playVoiceAfterReaction(file) {
  clearTimeout(voiceWait); voiceWait = 0;
  const hold = voiceHoldUntil - performance.now();
  if (hold > 0 && file) {
    if (!reactionBusy()) stopVoice();
    voiceWait = setTimeout(() => { voiceWait = 0; playVoiceAfterReaction(file); }, hold);
    return;
  }
  if (!reactionBusy()) { if (file) playVoice(file); else stopVoice(); return; }
  if (!file) return;
  const started = voiceWaitSince ||= performance.now();
  const tick = () => {
    voiceWait = 0;
    const left = 2000 - (performance.now() - started);
    if (reactionBusy() && left > 0) { voiceWait = setTimeout(tick, Math.min(100, left)); return; }
    playVoice(file);
  };
  voiceWait = setTimeout(tick, 100);
}
function stopCues() { pendingCues.forEach(stop => stop()); cues.forEach(cue => { cue.pause(); cue.currentTime = 0; }); cues.clear(); }
export function stopAllSounds() { stopSounds(); stopVoice(); stopCues(); stopSteps(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAllSounds(); });
