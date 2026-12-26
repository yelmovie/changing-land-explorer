// Volcano field operation as one place-then-flow round (2026-12-25, 7번 고도화 3), built like the river bridge:
// set the evacuation sign on one of three trails, then let lava run. Lava follows the low ground, so a sign in the
// gully or at the crater is reached and the ridge-top sign stays. Layout classes are shared with the bridge map.
export const SIGN_ART='/assets/art/volcano-evac-sign-v1.webp';
const SLOPE_ART='/assets/art/volcano-evac-slope-v1.webp',LAVA_ART='/assets/art/volcano-lava-v1.webp';
export const SIGN_SITES={
 low:{label:'골짜기 아래 길',at:[452,384],trail:'M318 262 Q392 322 452 384 T574 480'},
 high:{label:'높은 길',at:[648,226],trail:'M420 154 Q556 188 648 226 T886 326'},
 crater:{label:'분화구 옆 길',at:[300,116],trail:'M150 124 Q232 136 314 118 T392 108'}
};
// Pool in the crater, then down the gully (the lowest ground) to the bottom edge.
const LAVA='M242 104 C266 150 294 212 332 262 S420 360 466 400 S566 484 616 562';
const SIGN_W=64,SIGN_H=84;
function sign(site,state){
 const [x,y]=site.at;
 return `<image class="evac-sign" data-evac-sign="${state}" href="${SIGN_ART}" x="${x-SIGN_W/2}" y="${y-SIGN_H}" width="${SIGN_W}" height="${SIGN_H}"/>`;
}
function grip(site){
 if(!site)return `<button type="button" class="bridge-grip bridge-tray evac-grip" aria-label="대피 표지판 선택" aria-pressed="false"><img src="${SIGN_ART}" alt="" draggable="false"><span>표지판</span></button>`;
 const [x,y]=site.at;
 return `<button type="button" class="bridge-grip evac-grip evac-on-map" aria-label="세운 표지판 선택" aria-pressed="false" style="left:${(x-SIGN_W/2)/10}%;top:${(y-SIGN_H)/5.62}%;width:${SIGN_W/10}%;height:${SIGN_H/5.62}%"></button>`;
}
export function evacuationScene(choice,phase,tested,flowControl){
 const site=SIGN_SITES[choice||tested],locked=phase==='running'||phase==='held',ids=Object.keys(SIGN_SITES);
 const trails=ids.map(id=>`<path class="evac-trail" data-evac-trail="${id}" d="${SIGN_SITES[id].trail}"/>`).join('');
 const spots=ids.map(id=>{const [x,y]=SIGN_SITES[id].at;return `<circle class="evac-spot" data-evac-drop="${id}" data-occupied="${id===choice}" cx="${x}" cy="${y-24}" r="30"/>`;}).join('');
 const buttons=ids.map((id,i)=>{const [x,y]=SIGN_SITES[id].at;return `<button type="button" class="bridge-place" data-evac-place="${id}" aria-label="${i+1}번 자리(${SIGN_SITES[id].label})에 표지판 세우기" style="left:${x/10}%;top:${(y-24)/5.62}%" hidden>${i+1}</button>`;}).join('');
 // When the lava reached the sign, a splash sits at its foot so the reason stays visible while the message is read.
 const splash=phase==='blocked'&&site?`<ellipse class="evac-splash" cx="${site.at[0]}" cy="${site.at[1]-4}" rx="50" ry="15"/>`:'';
 return '<div class="bridge-map evac-map" data-evac-phase="'+(phase||'ready')+'" data-evac-choice="'+(choice||'')+'" data-evac-tested="'+(tested||'')+'"><figure class="bridge-photo"><img src="'+SLOPE_ART+'" alt="왼쪽 위 분화구에서 가운데 골짜기가 오른쪽 아래로 내려가요. 골짜기 오른쪽에는 높은 길이 있어요.">'
  +'<svg class="bridge-overlay" viewBox="0 0 1000 562" aria-hidden="true"><defs><pattern id="evac-lava" patternUnits="userSpaceOnUse" width="150" height="150"><image href="'+LAVA_ART+'" width="150" height="150"/></pattern></defs>'
  +trails+'<g class="evac-lava"><ellipse cx="228" cy="100" rx="74" ry="17"/><path class="evac-lava-edge" d="'+LAVA+'" pathLength="100"/><path class="evac-lava-flow" d="'+LAVA+'" pathLength="100"/></g>'
  +splash+(!locked?spots:'')+(site?sign(site,phase||'placed'):'')+'</svg>'
  +(!locked&&choice?grip(site):'')+(!locked?buttons:'')+'</figure></div>'
  +'<div class="bridge-tools">'+(!locked&&!choice?grip():'')+flowControl+'<span id="evac-instructions" class="bridge-sr">표지판을 고르고 동그라미 자리를 눌러요. 화살표로 자리를 고르고 엔터로 세울 수도 있어요.</span><span class="bridge-sr" data-evac-status role="status"></span></div>';
}

/** Press the sign then a spot, drag it onto a spot, or arrows + Enter on the sign. The safety shake scene passes River's art and words. */
export function bindSignPlacement(board,{place,miss,blocked,art=SIGN_ART,selecting='동그라미 자리를 눌러 표지판을 세워 봐.'}){
 const map=board.querySelector('.evac-map'),handle=board.querySelector('.evac-grip');
 if(!map||!handle)return;
 const photo=map.querySelector('.bridge-photo'),svg=photo.querySelector('svg'),status=board.querySelector('[data-evac-status]');
 const spots=[...map.querySelectorAll('[data-evac-drop]')],buttons=[...map.querySelectorAll('[data-evac-place]')];
 handle.setAttribute('aria-describedby','evac-instructions');
 let gesture,ghost,active=-1,selected=false,ignoreDragClick=false;
 function highlight(index){
  active=index;
  spots.forEach((el,i)=>el.classList.toggle('is-target',i===index));
  buttons.forEach((el,i)=>el.classList.toggle('is-target',i===index));
  status.textContent=index<0?'':buttons[index].ariaLabel;
 }
 function setSelected(value){
  selected=value;map.toggleAttribute('data-bridge-selecting',value);handle.setAttribute('aria-pressed',String(value));
  buttons.forEach(button=>{button.hidden=!value;});
  if(!value)highlight(-1);
  status.textContent=value?selecting:'';
 }
 function nearest(x,y){
  const matrix=svg.getScreenCTM();
  if(!matrix||!matrix.a)return -1;
  const p=new DOMPoint(x,y).matrixTransform(matrix.inverse());
  // A generous snap in scene units (the circles are r=30) so a small tablet drop still lands.
  let best=Math.max(62,40/matrix.a),index=-1;
  spots.forEach((spot,i)=>{const d=Math.hypot(p.x-Number(spot.getAttribute('cx')),p.y-Number(spot.getAttribute('cy')));if(d<best){best=d;index=i;}});
  return index;
 }
 function clearDrag(){gesture=null;highlight(-1);ghost?.remove();ghost=null;delete board.dataset.bridgeDragging;}
 handle.addEventListener('pointerdown',e=>{
  if(e.button!==0||gesture)return;
  ignoreDragClick=false;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};handle.setPointerCapture(e.pointerId);
 });
 handle.addEventListener('pointermove',e=>{
  if(gesture?.id!==e.pointerId)return;
  if(!gesture.moved&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<8)return;
  if(!gesture.moved){
   gesture.moved=true;setSelected(true);board.dataset.bridgeDragging='';
   ghost=new Image();ghost.src=art;ghost.alt='';ghost.className='bridge-drag-image evac-drag-image';board.append(ghost);
  }
  const origin=board.getBoundingClientRect();
  ghost.style.transform=`translate(${e.clientX-origin.left}px,${e.clientY-origin.top}px) translate(-50%,-50%)`;
  highlight(nearest(e.clientX,e.clientY));
 });
 handle.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return;
  if(!gesture.moved){gesture=null;return;}
  const index=nearest(e.clientX,e.clientY);
  ignoreDragClick=true;clearDrag();
  if(index>=0)place(spots[index].dataset.evacDrop);else miss();
 });
 for(const event of ['pointercancel','lostpointercapture'])handle.addEventListener(event,e=>{if(gesture?.id===e.pointerId)clearDrag();});
 const cancel=e=>{if(e.key!=='Escape'||!selected)return;e.preventDefault();setSelected(false);handle.focus({preventScroll:true});};
 handle.addEventListener('keydown',e=>{
  if(gesture)return;
  if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.key)){
   e.preventDefault();const delta=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1;
   if(!selected)setSelected(true);
   highlight(active<0?(delta<0?spots.length-1:0):(active+delta+spots.length)%spots.length);
  }else cancel(e);
 });
 handle.addEventListener('click',e=>{
  if(e.detail!==0&&ignoreDragClick){ignoreDragClick=false;return;}
  // blocked: as in bindBridgePlacement.
  if(e.detail!==0&&!selected&&blocked?.())return;
  if(e.detail===0&&active>=0){place(spots[active].dataset.evacDrop);return;}
  setSelected(!selected);
 });
 for(const button of buttons){button.addEventListener('click',()=>place(button.dataset.evacPlace));button.addEventListener('keydown',cancel);}
 photo.addEventListener('click',e=>{
  if(!selected||e.target.closest('button'))return;
  const index=nearest(e.clientX,e.clientY);
  if(index>=0)place(spots[index].dataset.evacDrop);else miss();
 });
}
