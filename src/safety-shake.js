// Safety field operation, first step (2026-12-25, 예리 답 「추천대로」): put River in one of three classroom spots and
// run a mock shake. Built on the volcano sign layout (shared bridge/evac classes, bindSignPlacement). Nothing lands on
// River: on a wrong spot River jumps back first and the books or glass come down where River stood.
export const RIVER_ART='/assets/river-hero.webp';
const ROOM_ART='/assets/art/safety-shake-room-v1.webp',STARTLED_ART='/assets/art/river-startled-v1.webp',PROTECT_ART='/assets/hero-protect.webp';
const BOOKS_ART='/assets/art/safety-spilled-books-v1.webp',GLASS_ART='/assets/art/ui/broken-glass.webp';
// Scene units are the 1000×562 picture. at = River's feet; back = where River jumps to; fall = what comes down there.
export const SHAKE_SPOTS={
 window:{label:'창가',at:[203,414],back:[262,536],fall:{art:GLASS_ART,w:150,h:126}},
 shelf:{label:'책장 옆',at:[502,418],back:[562,536],fall:{art:BOOKS_ART,w:140,h:141}},
 desk:{label:'책상 아래',at:[801,389],fall:{art:BOOKS_ART,w:84,h:85,top:200}}
};
const RIVER_W=74,RIVER_H=98;
function river(id,phase){
 const spot=SHAKE_SPOTS[id],blocked=phase==='blocked',[x,y]=blocked?spot.back:spot.at;
 const art=blocked?STARTLED_ART:id==='desk'?PROTECT_ART:RIVER_ART,w=id==='desk'&&!blocked?86:RIVER_W,h=id==='desk'&&!blocked?84:RIVER_H;
 // The jump back starts from the spot, so the move reads before anything lands there.
 const from=blocked?` style="--dx:${spot.at[0]-x}px;--dy:${spot.at[1]-y}px"`:'';
 return `<image class="shake-river" data-shake-river="${blocked?'back':'placed'}" href="${art}" x="${x-w/2}" y="${y-h}" width="${w}" height="${h}"${from}/>`;
}
function fallen(id){
 const spot=SHAKE_SPOTS[id],{art,w,h,top}=spot.fall,[x,y]=spot.at;
 return `<image class="shake-fall" href="${art}" x="${x-w/2}" y="${(top??y-h+10)}" width="${w}" height="${h}"/>`;
}
// River waits in the tray until placed; after a wrong shake River stays where it jumped back and is picked up from there.
function grip(at){
 if(!at)return `<button type="button" class="bridge-grip bridge-tray evac-grip" aria-label="리버 선택" aria-pressed="false"><img src="${RIVER_ART}" alt="" draggable="false"><span>리버</span></button>`;
 const [x,y]=at;
 return `<button type="button" class="bridge-grip evac-grip evac-on-map" aria-label="리버 선택" aria-pressed="false" style="left:${(x-RIVER_W/2)/10}%;top:${(y-RIVER_H)/5.62}%;width:${RIVER_W/10}%;height:${RIVER_H/5.62}%"></button>`;
}
export function shakeScene(choice,phase,tested,shakeControl){
 const id=choice||tested,locked=phase==='running'||phase==='held',ids=Object.keys(SHAKE_SPOTS);
 const spots=ids.map(k=>{const [x,y]=SHAKE_SPOTS[k].at;return `<circle class="evac-spot" data-evac-drop="${k}" data-occupied="${k===choice}" cx="${x}" cy="${y-40}" r="36"/>`;}).join('');
 const names=ids.map(k=>{const [x,y]=SHAKE_SPOTS[k].at;return `<span class="shake-name" style="left:${x/10}%;top:${(y+6)/5.62}%">${SHAKE_SPOTS[k].label}</span>`;}).join('');
 const buttons=ids.map((k,i)=>{const [x,y]=SHAKE_SPOTS[k].at;return `<button type="button" class="bridge-place" data-evac-place="${k}" aria-label="${i+1}번 자리(${SHAKE_SPOTS[k].label})에 리버 놓기" style="left:${x/10}%;top:${(y-40)/5.62}%" hidden>${i+1}</button>`;}).join('');
 const result=(phase==='blocked'||phase==='held')&&id?fallen(id):'';
 return '<div class="bridge-map evac-map shake-map" data-shake-phase="'+(phase||'ready')+'" data-shake-choice="'+(choice||'')+'" data-shake-tested="'+(tested||'')+'"><figure class="bridge-photo"><img src="'+ROOM_ART+'" alt="교실 왼쪽에 큰 창문, 가운데에 책이 가득한 책장, 오른쪽에 다리가 튼튼한 책상이 있어요.">'
  +'<svg class="bridge-overlay" viewBox="0 0 1000 562" aria-hidden="true">'+(!locked?spots:'')+(id?river(id,phase):'')+result+'</svg>'
  +names+(choice&&!locked?grip(SHAKE_SPOTS[choice].at):phase==='blocked'&&id?grip(SHAKE_SPOTS[id].back):'')+(!locked?buttons:'')+'</figure></div>'
  +'<div class="bridge-tools">'+(!locked&&!choice&&phase!=='blocked'?grip():'')+shakeControl+'<span id="evac-instructions" class="bridge-sr">리버를 고르고 동그라미 자리를 눌러요. 화살표로 자리를 고르고 엔터로 놓을 수도 있어요.</span><span class="bridge-sr" data-evac-status role="status"></span></div>';
}
/** Holding the desk leg: the mock shake runs only while the button is held, by pointer or by Space/Enter. */
export function bindLegHold(button,{start,release,done,ms}){
 let timer=0,on=false;
 const begin=()=>{if(on)return;on=true;button.setAttribute('aria-pressed','true');start();timer=setTimeout(()=>{on=false;timer=0;done();},ms);};
 const end=()=>{if(!on)return;on=false;clearTimeout(timer);timer=0;button.setAttribute('aria-pressed','false');release();};
 button.style.setProperty('--hold-ms',ms+'ms');
 button.addEventListener('pointerdown',e=>{if(e.button!==0)return;button.setPointerCapture(e.pointerId);begin();});
 for(const event of ['pointerup','pointercancel','lostpointercapture','blur'])button.addEventListener(event,end);
 button.addEventListener('keydown',e=>{if(e.key!==' '&&e.key!=='Enter')return;e.preventDefault();if(!e.repeat)begin();});
 button.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter')end();});
 button.addEventListener('contextmenu',e=>e.preventDefault());
 return ()=>{on=false;clearTimeout(timer);};
}
