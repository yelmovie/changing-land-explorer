import {createChoiceLock} from '../choice-lock.js';
// 2026-12-26 (예리 「86곳 막아 줘」): a wrong choice locks the choices until the picture it names is looked at once
// again. A learner who is right the first time never sees it; nothing is saved or counted and nothing opens with time.
// Key 0 on the canvas is the keyboard way to look again.
export function missLock(scene,api,{onChange}={}){
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  let core=null,look='',line='',after='',ring=null,label=null,pulse=null,focusable=false;
  const canvas=scene.game?.canvas,KEY_NOTE=' · 잠겼을 때는 0을 눌러 빛나는 그림을 다시 봐요.';
  const clear=()=>{
    pulse?.remove?.();ring?.destroy();label?.destroy();ring=label=pulse=null;
    if(!canvas)return;
    const text=canvas.getAttribute('aria-label');if(text?.endsWith(KEY_NOTE))canvas.setAttribute('aria-label',text.slice(0,-KEY_NOTE.length));
    if(focusable){canvas.removeAttribute('tabindex');focusable=false;}
  };
  const lock={
    get locked(){return !!core?.locked;},
    // key names the picture to see again, at = its box {x,y,w,h} (tx, ty move the tag; null when the caller lights a DOM control), say = what River says when a choice waits,
    // then = the line once it is looked at (often the recorded 「try again」 line, which must not be said while the choices are off).
    miss(key,at,say,tag='눌러서 다시 보기',then=''){
      core=createChoiceLock({pick:['pick'],look:[key]});core.press('pick',{missed:true});look=key;line=say;after=then;clear();api.lockGate?.(lock);
      if(at){
        ring=scene.add.graphics().setDepth(250);
        ring.lineStyle(7,0xffc23d,1).strokeRoundedRect(at.x-at.w/2,at.y-at.h/2,at.w,at.h,18);
        label=api.text(tag,at.tx??at.x,at.ty??at.y+at.h/2-22,20,'#5a3a10').setBackgroundColor('#ffe7a8').setPadding(10,4).setDepth(251);
        if(!reduced&&scene.tweens)pulse=scene.tweens.add({targets:ring,alpha:.35,duration:560,yoyo:true,repeat:-1});
      }
      // Keyboard players reach the canvas and hear how to look again.
      if(canvas){if(!canvas.hasAttribute('tabindex')){canvas.tabIndex=0;focusable=true;}canvas.setAttribute('aria-label',(canvas.getAttribute('aria-label')||'활동 장면')+KEY_NOTE);}
      onChange?.(true);
    },
    // True while a choice must wait; River says again where to look.
    blocked(){if(!lock.locked)return false;api.say(line,false,true);return true;},
    look(key){if(!core||core.press(key)!=='open')return false;clear();onChange?.(false);api.say(after||'다시 봤어. 이제 다시 골라 봐.');return true;}
  };
  if(canvas){
    const onKey=e=>{if(e.key==='0'&&lock.locked&&!document.querySelector('dialog[open]')){e.preventDefault();lock.look(look);}};
    canvas.addEventListener('keydown',onKey);api.listenCleanup?.(()=>canvas.removeEventListener('keydown',onKey));
  }
  api.listenCleanup?.(()=>{clear();api.lockGate?.(null);});
  return lock;
}
