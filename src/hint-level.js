// 과학34 공통본 hint-level · 판 1 · 2026-12-25 · 원본 5번 2bbbdad src/mission-model.ts, 4번 01d7398 src/game-app.js
// 막힌 만큼만 알려 준다. 오래 멈춘 것만으로는 「어디를 볼지」까지만 말한다.

/** 0 그냥 둠, 1 어디를 볼지, 2 무엇을 견줄지, 3 함께 해 보기. misses는 이어서 막힌 횟수(맞으면 0으로 되돌린다). */
export const hintLevel = ({ misses = 0, quietSeconds = 0 }, { quiet = 15, max = 3 } = {}) =>
  Math.max(Math.min(max, misses - 1), quietSeconds >= quiet ? 1 : 0);
/** 정답 낱말이 들어 있는 힌트를 골라낸다. 번호마다 시험에 넣어 빈 배열인지 본다. */
export const leaks = (lines, answers) => {
  const bare = text => text.replace(/\s/g, '');
  return lines.filter(line => answers.some(answer => bare(line).includes(bare(answer))));
};
