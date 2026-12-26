// Prediction on the picture (2026-12-25, 7번 고도화 4): before the run the learner presses the spot they expect,
// the run waits for that mark, and afterwards the mark and the real spot are shown together. Nothing is judged.
export const PREDICT_PIN='art/predict-pin-v1';

/** zone {x,y,w,h} takes the mark; actual {x,y,r,label} is ringed once shown; open(x,y) may refuse a spot. The mark lives in work.predict. */
export function prediction(scene,api,{work,zone,actual,open=()=>true,onMark}){
  const layer=scene.add.container(0,0).setDepth(30);
  const hit=scene.add.zone(zone.x+zone.w/2,zone.y+zone.h/2,zone.w,zone.h).setInteractive().setDepth(-1);
  let shown=false;
  function paint(){
    layer.removeAll(true);
    if(shown){
      const ring=scene.add.graphics().lineStyle(9,0x4a2c14,.28).strokeCircle(actual.x,actual.y,actual.r).lineStyle(4,0xfff3cf,.95);
      for(let i=0;i<18;i++){const a=i*Math.PI/9;ring.beginPath().arc(actual.x,actual.y,actual.r,a,a+.2,false).strokePath();}
      const label=api.text(actual.label,actual.x,actual.y+actual.r+22,20,'#ffffff').setBackgroundColor('#7a4a25').setPadding(10,5);
      layer.add([ring,label]);
    }
    const p=work.predict;if(!p)return;
    // The painted pin stands on its tip; the flat drop is only a stand-in if the picture has not loaded.
    const pin=scene.textures.exists(PREDICT_PIN)?scene.add.image(p.x,p.y,PREDICT_PIN).setOrigin(.5,1).setDisplaySize(52,78)
      :scene.add.graphics().fillStyle(0xe8684a).fillCircle(p.x,p.y-48,24).fillTriangle(p.x-20,p.y-36,p.x+20,p.y-36,p.x,p.y).fillStyle(0xfff6e6).fillCircle(p.x,p.y-48,10);
    const tag=api.text('내 표시',p.x,p.y-96,20,'#ffffff').setBackgroundColor('#b5562c').setPadding(10,5);
    layer.add([pin,tag]);
  }
  hit.on('pointerup',pointer=>{
    if(pointer.wasCanceled||shown||!open(pointer.worldX,pointer.worldY)||globalThis.document?.querySelector('dialog[open]'))return;
    const first=!work.predict;
    work.predict={x:Math.round(pointer.worldX),y:Math.round(pointer.worldY)};api.save();paint();
    if(first){api.sound?.('place');onMark?.();}
  });
  paint();
  return {
    marked:()=>!!work.predict,
    /** After the run: the real spot appears around (and under) the learner's mark; the mark can no longer move. */
    reveal(){shown=true;hit.disableInteractive();paint();}
  };
}
