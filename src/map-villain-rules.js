// Fictional map play never changes scientific records or stage unlocks.
export const VILLAIN_HITS=3;
export const HERO_HEALTH=3;
export const MAP_VILLAINS=[
 {id:'river',name:'물길의 돌먼지 대장',node:1,x:.26,y:.56,cue:'바위',tint:'#5dd7bc',lines:["물이 흙을 옮긴 걸 찾아냈어? 내 바위 댐은 어쩌라고!", "다음엔 돌멩이로 물길 통행료를 받을 테다!"],hit:["앗, 내 바위 댐에 금이 갔어!", "자갈이 물길 밖으로 튀었어!"],finish:"흥, 물길은 열어 줄게!"},
 {id:'volcano',name:'화산길의 돌먼지 대장',node:10,x:.39,y:.36,cue:'분화 표지',tint:'#ff8958',lines:["산꼭대기에서 붉은 물이 나왔어? 구멍을 돌로 막아 놨는데!", "다음엔 화산 그림에 내 얼굴도 그려 넣을 테다!"],hit:["앗, 막아 둔 돌이 퐁 튀어나왔어!", "용암이랑 화산재까지 다 찾았잖아!"],finish:"쳇, 화산 연구소는 돌려줄게. 콜록, 먼지투성이네!"},
 {id:'rocks',name:'암석길의 돌먼지 대장',node:16,x:.70,y:.38,cue:'층진 돌',tint:'#e4bd6c',lines:["바위 속 알갱이로 암석을 구별했어? 내 돌 위장이 들통이야!", "다음엔 모든 돌에 ‘돌먼지표’라고 쓸 테다!"],hit:["앗, 숨겨 둔 암석 표본이 굴렀어!", "내가 섞은 바위가 다 나뉘었잖아!"],finish:"흥, 암석 표본은 제자리에 둘게!"},
 {id:'city',name:'도시길의 돌먼지 대장',node:20,x:.67,y:.52,cue:'돌 표찰',tint:'#9ed2ff',lines:["화산이 도시를 바꾼 걸 다 찾았어? 나중 사진을 숨겨 놨는데!", "콜록! 나도 화산재가 날릴 땐 마스크 쓸래!"],hit:["앗, 숨긴 사진이 떨어졌어!", "농장에 온천까지 다 찾았잖아!"],finish:"쳇, 도시 사진은 돌려줄게!"},
 {id:'safety',name:'안전길의 돌먼지 대장',node:25,x:.54,y:.55,cue:'조약돌',tint:'#f4cd58',lines:["안전길을 골랐어? 내 조약돌 바리케이드가 다 들켰어!", "다음엔 안전 표지판 뒤에 숨을 거야!"],hit:["앗, 조약돌 탑이 흔들려!", "내가 가린 안전 표시가 보여!"],finish:"흥, 안전길은 막지 않을게!"}
];
export function normalizeVillains(value){
 const hits={};for(const {id}of MAP_VILLAINS){const n=value?.hits?.[id];hits[id]=Number.isInteger(n)&&n>=0?Math.min(VILLAIN_HITS,n):0;}
 const health=Number.isInteger(value?.health)&&value.health>=0?Math.min(HERO_HEALTH,value.health):HERO_HEALTH;
 return {version:2,hits,health};
}
export const defeatedVillains=value=>MAP_VILLAINS.filter(v=>value?.hits?.[v.id]===VILLAIN_HITS).length;
export function hitVillain(progress,id){
 if(!MAP_VILLAINS.some(v=>v.id===id))return null;
 const before=normalizeVillains(progress),hits=before.hits[id];if(hits===VILLAIN_HITS)return null;
 before.hits[id]=hits+1;return {progress:before,remaining:VILLAIN_HITS-hits-1,defeated:hits+1===VILLAIN_HITS};
}
