// AUDIO-FIX-20261206 B: iPad ignores element volume, so music, lines and the story film go through a Web Audio gain. C: old saved music volume.
import test from 'node:test';
import assert from 'node:assert/strict';
const events = new Map();
globalThis.localStorage = {getItem:()=>null, setItem:()=>{}};
globalThis.location = {href:'https://geovalley.pages.dev/', origin:'https://geovalley.pages.dev'};
globalThis.document = {hidden:false, querySelector:()=>null, addEventListener:(name,fn)=>{if(!events.has(name))events.set(name,[]);events.get(name).push(fn);}};
const players = [];
// Like iPad Safari: element volume never changes.
globalThis.Audio = class {
  constructor(src){this.src=src??'';this.paused=true;this.currentTime=0;this.listeners={};players.push(this);}
  get volume(){return 1;} set volume(value){}
  canPlayType(){return 'probably';}
  play(){this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
};
class Param { value=1; ramps=[]; cancelScheduledValues(){} setValueAtTime(v){this.value=v;} linearRampToValueAtTime(v,t){this.ramps.push(t);this.value=v;} }
const contexts = [];
globalThis.AudioContext = class {
  state='suspended'; currentTime=0; destination={}; sources=new Map();
  constructor(){contexts.push(this);}
  resume(){this.state='running';return Promise.resolve();}
  createMediaElementSource(el){if(this.sources.has(el))throw Error('InvalidStateError');const s={connected:true,connect:n=>n,disconnect(){this.connected=false;}};this.sources.set(el,s);return s;}
  createGain(){return {gain:new Param(),connect(){},disconnect(){}};}
};
const audio = await import('../src/sound.js');
const music = await import('../src/music.js');
const gain = await import('../src/media-gain.js');
const near = (a,b,label) => assert.ok(Math.abs(a-b)<1e-6, `${label}: ${a} is not ${b}`);
const MAIN = '/assets/audio/main-theme.mp3';

test('music ducks on the gain instead of pausing where element volume is ignored', async()=>{
  audio.setSoundEnabled(true);
  events.get('pointerdown').forEach(fn=>fn({isTrusted:true}));
  assert.equal(contexts.length,1,'one shared context');assert.equal(contexts[0].state,'running','a tap wakes the context');
  const bgm = players.find(p=>p.src===MAIN);assert.ok(bgm);assert.equal(bgm.paused,false);
  near(gain.levelOf(bgm),.5,'default 50');
  audio.playVoice('norm/guide-intro-1.mp3');const line=players.at(-1);
  assert.equal(bgm.paused,false,'a line no longer pauses the music on iPad');
  near(gain.levelOf(bgm),.375,'under a line ×0.75');
  assert.deepEqual(gain.gainOf(bgm).gain.ramps.slice(-1),[.25],'0.25 s glide');
  near(gain.levelOf(line),.75,'River line gain .75 (voice 100)');
  audio.setVoiceVolume(40);near(gain.levelOf(line),.3,'voice slider moves the gain');
  line.onended();near(gain.levelOf(bgm),.5,'back after the line');
  assert.equal(contexts[0].sources.get(line).connected,false,'a finished line lets go of its nodes');
  music.musicScene('main',true);near(gain.levelOf(bgm),.425,'activity screen ×0.85');
  music.musicScene('main',false);music.setMusicVolume(20);near(gain.levelOf(bgm),.2,'music slider');
  audio.setVoiceVolume(100);music.setMusicVolume(50);audio.stopAllSounds();
});

test('media from another origin, or without Web Audio, keeps element volume', ()=>{
  const far = new Audio('https://cdn.example.com/a.mp3');
  assert.equal(gain.gainOf(far),null,'cross-origin media is never routed (it would go silent)');
  const plain = {src:'/assets/x.mp3',volume:1};gain.setLevel(plain,.4);
  assert.ok(gain.gainOf(plain),'same-origin media is routed');
  const broken = {src:'/assets/y.mp3',volume:1};contexts[0].sources.set(broken,{});
  assert.equal(gain.gainOf(broken),null,'a failed hookup falls back');gain.setLevel(broken,.3);assert.equal(broken.volume,.3);
});

test('a saved old default 30 moves once to 50; a student\'s own value stays', async()=>{
  const load = async (saved, tag) => {
    const store = new Map(Object.entries(saved));
    globalThis.localStorage = {getItem:k=>store.get(k)??null, setItem:(k,v)=>store.set(k,String(v))};
    const m = await import('../src/music.js?'+tag);
    return {volume:m.musicVolume(), store, m};
  };
  const KEY = 'moving-geovalley-music-volume';
  const old = await load({[KEY]:'30'}, 'old');
  assert.equal(old.volume, 50); assert.equal(old.store.get(KEY), '50', 'moved and saved');
  const again = await load(Object.fromEntries(old.store), 'again');
  assert.equal(again.volume, 50, 'the second run changes nothing');
  const chosen = await load({[KEY]:'70'}, 'chosen');
  assert.equal(chosen.volume, 70); assert.equal(chosen.store.get(KEY), '70');
  const none = await load({}, 'none');
  assert.equal(none.volume, 50); assert.equal(none.store.size, 0, 'nothing saved, nothing written');
  // After the move a student who picks 30 on purpose keeps it.
  none.m.setMusicVolume(30);
  const picked = await load(Object.fromEntries(none.store), 'picked');
  assert.equal(picked.volume, 30);
  const broken = await load({[KEY]:'abc'}, 'broken');
  assert.equal(broken.volume, 50, 'a broken value falls back to the default');
});
