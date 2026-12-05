// iPad Safari ignores HTMLMediaElement.volume (AUDIO-FIX-20261206 B). The music, the spoken lines and the story film
// go through one shared AudioContext: element -> GainNode -> speakers, and their level is set on the gain.
// Without Web Audio, or when the hookup fails or the media comes from another origin (no CORS = silence), el.volume is used as before.
let ctx;
const nodes = new WeakMap();
function context() {
  if (ctx !== undefined) return ctx;
  try { const Context = globalThis.AudioContext || globalThis.webkitAudioContext; ctx = Context ? new Context() : null; } catch { ctx = null; }
  // iPhone and iPad: let the ringer switch not silence routed media (Safari 17+).
  try { if (ctx && globalThis.navigator?.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  return ctx;
}
const resume = () => { if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); };
// A context made before the first touch starts suspended; a tap or key wakes it.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) globalThis.document?.addEventListener(type, resume, true);
const sameOrigin = el => {
  const src = el.currentSrc || el.src || el.getAttribute?.('src');
  if (!src) return true; // callers here only load /assets/... files
  try { return new URL(src, globalThis.location?.href).origin === globalThis.location?.origin; } catch { return false; }
};
// The GainNode for this element, made once; null means "use el.volume".
export function gainOf(el) {
  if (nodes.has(el)) return nodes.get(el)?.gain ?? null;
  let node = null;
  const audio = context();
  if (audio && sameOrigin(el)) {
    try {
      const source = audio.createMediaElementSource(el), gain = audio.createGain();
      source.connect(gain); gain.connect(audio.destination);
      el.volume = 1; node = {source, gain};
    } catch { node = null; }
  }
  nodes.set(el, node); resume();
  return node?.gain ?? null;
}
// Glide to value over `seconds` (0 = now).
export function rampGain(gain, value, seconds = 0) {
  const now = ctx.currentTime, param = gain.gain;
  param.cancelScheduledValues(now); param.setValueAtTime(param.value, now);
  if (seconds > 0) param.linearRampToValueAtTime(value, now + seconds); else param.setValueAtTime(value, now);
}
export function setLevel(el, value) {
  const gain = gainOf(el);
  if (gain) rampGain(gain, value); else el.volume = value;
}
// The current level, from the gain when there is one.
export const levelOf = el => nodes.get(el)?.gain.gain.value ?? el.volume;
// A finished element lets go of its nodes so a long lesson does not pile them up.
export function releaseGain(el) {
  const node = nodes.get(el);
  if (!node) return;
  try { node.source.disconnect(); node.gain.disconnect(); } catch {}
  nodes.delete(el);
}
