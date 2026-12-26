// A browser sends a click only for the first finger on the screen, and only while that finger barely moves. A child rests a palm
// on the tablet, holds an arrow with the other hand or slides a little, so those taps are passed on as one ordinary click (2026-12-26).
const TAP_SLIP=16;
const SURE=8,TAP_MS=1000,TAPS='button,a[href],summary,label,[role="button"],[data-tap],canvas';
export function bindFingerTaps(win){
 const downs=new Map();let passedAt=-Infinity;
 win.addEventListener('pointerdown',e=>{
  passedAt=-Infinity;
  if(e.pointerType!=='mouse'&&e.target.closest?.(TAPS))downs.set(e.pointerId,{target:e.target,x:e.clientX,y:e.clientY,at:e.timeStamp});
 },true);
 win.addEventListener('pointercancel',e=>downs.delete(e.pointerId),true);
 win.addEventListener('pointerup',e=>{
  const down=downs.get(e.pointerId);downs.delete(e.pointerId);
  if(!down||!down.target.isConnected||down.target.closest(':disabled'))return;
  const slip=Math.hypot(e.clientX-down.x,e.clientY-down.y);
  // The first finger's steady tap already gets its click. A longer rest is a palm, not a tap.
  if(slip>=TAP_SLIP||e.isPrimary&&slip<=SURE||e.timeStamp-down.at>TAP_MS)return;
  passedAt=e.timeStamp;
  down.target.dispatchEvent(new win.MouseEvent('click',{bubbles:true,cancelable:true,composed:true,view:win,detail:1,clientX:down.x,clientY:down.y}));
 });
 // Where the browser does send its own click after that release, it is the same tap and must not count twice.
 win.addEventListener('click',e=>{
  if(!e.isTrusted||e.detail===0||e.timeStamp-passedAt>500)return;
  passedAt=-Infinity;e.preventDefault();e.stopImmediatePropagation();
 },true);
}
