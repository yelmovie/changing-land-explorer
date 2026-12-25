// These are teaching models, not real-world hazard or engineering predictions.
export const OPERATIONS={
 river:{title:'물길을 읽고 조사 다리 놓기',goal:'물의 흔적을 조사하고, 점검된 양쪽 받침에 다리를 놓아 리버를 보내 줘.',background:'river-canyon-v2',steps:3},
 volcano:{title:'대피 표지판 세우고 용암 흘려 보기',goal:'마을 사람들이 안전하게 피할 길은 어디일까? 그 길에 표지판을 세워 봐.',background:'volcano-caldera-v2',steps:1},
 city:{title:'화산재 안내소 운영하기',goal:'관측 소식을 보고 주민에게 필요한 대응을 배치해 줘.',background:'city-message-square-v2',steps:3},
 safety:{title:'몸을 보호하고 넓은 곳으로',goal:'흔들릴 때 어디가 가장 안전할까? 리버를 한 곳에 놓고 흔들어 봐.',background:'safety-evacuation-garden-v2',steps:4}
};
export function freshOperation(){return {version:1,step:0,observed:[],choice:null,position:[0,1],attempts:0,done:false};}
export const NO_SPOT='리버를 동그라미 자리에 먼저 놓아 줘.';
// What each safety step says when it passes; a resumed save opens with the line of the step before it.
export const SAFETY_DONE=['떨어진 물건을 책상이 막아 줬어. 책상 아래가 가장 안전해.','흔들림이 멈출 때까지 책상 다리를 꼭 잡았어.','흔들림이 멈췄어. 선생님 안내에 따라 이동하자.','건물과 담장에서 떨어진 넓은 곳에 모였어.'];
const BRIDGE_CHOICES=['bank','checked','sand'],SIGN_CHOICES=['low','high','crater'],SHAKE_CHOICES=['window','shelf','desk'];
export function operationState(raw,id){
 const initial=freshOperation();
 if(!raw||raw.version!==1)return initial;
 const steps=OPERATIONS[id]?.steps||5;
 const step=Number(raw.step),attempts=Number(raw.attempts);
 const allowed=id==='river'?['erosion','transport','deposit']:[];
 const observed=Array.isArray(raw.observed)?raw.observed.filter(item=>allowed.includes(item)):[];
 const position=Array.isArray(raw.position)&&raw.position.length===2&&raw.position.every(Number.isInteger)
  ?[Math.max(0,Math.min(4,raw.position[0])),Math.max(0,Math.min(2,raw.position[1]))]:initial.position;
 return {
  ...initial,
  step:Number.isFinite(step)?Math.max(0,Math.min(steps-1,Math.floor(step))):0,
  observed:[...new Set(observed)],
  choice:(id==='river'?BRIDGE_CHOICES:id==='volcano'?SIGN_CHOICES:id==='safety'?SHAKE_CHOICES:[]).includes(raw.choice)?raw.choice:null,
  position,
  attempts:Number.isFinite(attempts)?Math.max(0,Math.min(999,Math.floor(attempts))):0,
  done:raw.done===true
 };
}
export function operate(id,raw,action){
 const s=operationState(raw,id);if(!OPERATIONS[id]||s.done)return {state:s,message:'작전 기록이 완성됐어.',changed:false};
 const fail=message=>({state:{...s,attempts:s.attempts+1},message,changed:true,ok:false});
 const pass=message=>{const next={...s,step:s.step+1,observed:[],choice:null};next.done=next.step>=OPERATIONS[id].steps;return {state:next,message,changed:true,ok:true};};
 if(id==='river'){
  if(s.step===0&&action.startsWith('observe:')){const k=action.slice(8);if(!['erosion','transport','deposit'].includes(k))return fail('물길의 세 흔적을 눌러 살펴봐.');s.observed=[...new Set([...s.observed,k])];if(s.observed.length===3)return pass('깎이고 옮겨져 쌓이는 흐름을 찾았어. 다리 그림을 끌어서 점선 안에 놓아 봐.');return {state:s,changed:true,message:{erosion:'물가의 흙이 깎였어. 침식의 흔적이야.',transport:'깎인 흙이 물과 함께 아래쪽으로 옮겨져. 운반이야.',deposit:'흐름이 느려진 곳에 흙이 쌓였어. 퇴적의 흔적이야.'}[k]};}
  if(s.step===1&&action.startsWith('bridge:')){
   const site=action.slice(7);
   if(!BRIDGE_CHOICES.includes(site))return {state:s,changed:false,message:'강 위의 점선 안에 다리를 놓아 줘.'};
   s.choice=site;return {state:s,changed:true,message:'다리를 놓았어. 물을 흘려 양쪽 받침이 버티는지 확인해 봐.'};
  }
  if(s.step===1&&action==='test'){
   if(!BRIDGE_CHOICES.includes(s.choice))return fail('점선 안에 다리를 먼저 놓아 줘.');
   if(s.choice==='checked')return pass('물이 흘러도 점검한 양쪽 받침이 움직이지 않았어. 이제 리버를 끌어서 다리를 건너게 해 줘!');
   const reason=s.choice==='bank'?'물이 깎이는 물가 쪽 받침을 무너뜨렸어.':'새로 쌓인 모래가 물에 옮겨져 받침이 흔들렸어.';
   s.choice=null;
   return fail(reason+' 다른 점선 자리에 다리를 놓고 다시 시험해 봐.');
  }
  // Step 3 is the walk over the checked bridge; the view reports when River reached the flag.
  if(s.step===2&&action==='cross')return pass('리버가 점검한 다리를 건너 조사 지점에 도착했어! 실제 다리는 전문가가 안전을 점검해.');
  if(s.step===2)return {state:s,changed:false,message:'리버를 끌어서 다리를 건너게 해 줘.'};
 }
 if(id==='volcano'){
  // One round (2026-12-25): set the sign, then run the lava. A wrong spot still runs and says what the lava did.
  if(action.startsWith('sign:')){
   const site=action.slice(5);
   if(!SIGN_CHOICES.includes(site))return {state:s,changed:false,message:'길 위 동그라미 안에 표지판을 세워 줘.'};
   s.choice=site;return {state:s,changed:true,message:'표지판을 세웠어. 용암을 흘려 길이 어떻게 되는지 확인해 봐.'};
  }
  if(action==='flow'){
   if(!SIGN_CHOICES.includes(s.choice))return fail('길 위 동그라미에 표지판을 먼저 세워 줘.');
   if(s.choice==='high')return pass('용암은 낮은 골짜기를 따라 흘렀어. 높은 길 위 표지판은 그대로야.');
   const reason=s.choice==='low'?'용암이 낮은 골짜기를 따라 흘러와 표지판 길을 덮었어.':'분화구에서 넘친 용암이 바로 옆 표지판 길을 덮었어.';
   s.choice=null;
   return fail(reason+' 용암이 흐른 곳과 비교해 다른 자리에 세워 봐.');
  }
  return {state:s,changed:false,message:'표지판을 세우고 용암을 흘려 봐.'};
 }
 if(id==='city'){
  const good=['close','inside','notice'][s.step];if(action===good)return pass(['창문을 닫아 실내로 들어오는 화산재를 줄였어.','야외 활동을 멈추고 실내에서 안내를 기다려.','관측 정보와 행동 요령을 주민에게 전달했어.'][s.step]);return fail('관측 소식은 화산재가 날린다는 거야. 창문을 열거나 야외로 나가기보다 공식 안내에 맞는 대응을 골라봐.');
 }
 if(id==='safety'){
  // Step 0 (2026-12-25): place River, then run a mock shake; a wrong spot still shakes and shows why. Steps 1~3 keep
  // their old actions (hold, stopped, assembly), so a saved step 1~3 picks up where it was.
  if(s.step===0){
   if(action.startsWith('spot:')){
    const site=action.slice(5);
    if(!SHAKE_CHOICES.includes(site))return {state:s,changed:false,message:NO_SPOT};
    s.choice=site;return {state:s,changed:true,message:'리버를 놓았어. 흔들어 보기를 눌러 무슨 일이 생기는지 살펴봐.'};
   }
   if(action==='shake'){
    if(!SHAKE_CHOICES.includes(s.choice))return fail(NO_SPOT);
    if(s.choice==='desk')return pass(SAFETY_DONE[0]);
    const reason=s.choice==='shelf'?'책장에서 책이 쏟아졌어.':'창문 유리가 깨져 떨어졌어.';
    s.choice=null;
    return fail(reason+' 리버가 놀라 물러섰어. 다른 자리에 놓고 다시 흔들어 봐.');
   }
   return {state:s,changed:false,message:'리버를 한 곳에 놓고 흔들어 봐.'};
  }
  const good=['cover','hold','stopped','assembly'][s.step];
  if(action===good)return pass(SAFETY_DONE[s.step]);
  return fail(['','흔들림이 멈추기 전에 손을 뗐어. 다시 눌러 멈출 때까지 꼭 잡아 줘.','흔들린 뒤에는 엘리베이터가 멈출 수 있어. 선생님 안내에 따라 계단으로 가.','담장과 건물은 무너질 수 있어. 멀리 떨어진 넓은 곳으로 가.'][s.step]);
 }
 return {state:s,changed:false,message:'지금 할 수 있는 조작을 골라 줘.'};
}
