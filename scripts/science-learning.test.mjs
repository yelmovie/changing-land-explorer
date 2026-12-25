import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SCIENCE_LEARNING, scienceText} from '../src/science-learning.js';
import {PHASES} from '../src/adventure/rules.js';
import {freshOperation, operate, operationState} from '../src/field-operation-model.js';

test('all 30 discoveries have a curriculum-linked, short science focus', () => {
  let count = 0;
  for (const [id, chapters] of Object.entries(PHASES)) {
    const science = SCIENCE_LEARNING[id];
    assert.match(science.standard, /^4과11-0[1-4]$/);
    assert.equal(science.focus.length, chapters.length);
    chapters.forEach((phases, chapter) => {
      assert.equal(science.focus[chapter].length, phases.length);
      science.focus[chapter].forEach(focus => {
        assert.ok(focus.length >= 10 && focus.length <= 45);
        count++;
      });
    });
  }
  assert.equal(count, 30);
});

test('a conclusion line waits until its phase is done; look-for lines show from the start', () => {
  const at = (id, step, phase) => SCIENCE_LEARNING[id].focus[step][phase];
  for (const [id, science] of Object.entries(SCIENCE_LEARNING)) {
    assert.equal(science.afterDone.length, science.focus.length);
    science.afterDone.forEach((phases, step) => phases.forEach(phase => assert.ok(at(id, step, phase))));
  }
  const waits = (id, step, phase) => SCIENCE_LEARNING[id].afterDone[step].includes(phase);
  assert.ok(waits('river', 0, 2), at('river', 0, 2));
  assert.ok(waits('volcano', 0, 2), at('volcano', 0, 2));
  assert.ok(!waits('river', 0, 1), at('river', 0, 1));
  const activity = readFileSync(new URL('../src/adventure/index.js', import.meta.url), 'utf8');
  assert.ok(activity.includes('wait=!phaseDone&&science.afterDone'));
});

test('science emphasis preserves spoken text and escapes markup in saved evidence', () => {
  const text = '침식으로 깎인 흙을 운반하고 퇴적해.';
  const highlighted = scienceText(text, 'river');
  assert.equal(highlighted.replace(/<[^>]+>/g, ''), text);
  assert.equal((highlighted.match(/<mark /g) || []).length, 3);
  assert.equal(scienceText('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
});

test('handoff labels match the concept then field-operation destination', () => {
  const activity = readFileSync(new URL('../src/adventure/index.js', import.meta.url), 'utf8');
  const concepts = readFileSync(new URL('../src/concepts.js', import.meta.url), 'utf8');
  assert.ok(activity.includes("phase<2?'다음 발견':'개념 정리'"));
  assert.ok(concepts.includes("ctx.step===0?'다음 활동으로':OPERATIONS[ctx.s.id]?'현장 임무로':'스테이지 완료'"));
  assert.equal(PHASES.volcano[0][1], '붉은 물 흐름');
});

test('volcano field operation: lava reaches a sign in the low gully or at the crater, the ridge-top sign stays', () => {
  let state = freshOperation();
  assert.equal(operate('volcano', state, 'flow').ok, false, 'no sign yet');
  for (const site of ['low', 'crater']) {
    state = operate('volcano', state, 'sign:' + site).state;
    const wrong = operate('volcano', state, 'flow');
    assert.equal(wrong.ok, false);assert.equal(wrong.state.done, false);assert.equal(wrong.state.choice, null);
    // The reason names where the lava went and what to compare, never the answer.
    assert.match(wrong.message, /용암.*덮었어.*비교해/);assert.doesNotMatch(wrong.message, /능선|높은|견주어/);
    state = wrong.state;
  }
  state = operate('volcano', state, 'sign:high').state;
  const right = operate('volcano', state, 'flow');
  assert.equal(right.state.done, true);assert.match(right.message, /낮은 골짜기/);
  // Saves from the old three-question round keep their completion; one in progress starts the new round.
  assert.equal(operationState({ ...freshOperation(), step: 2 }, 'volcano').step, 0);
  assert.equal(operationState({ ...freshOperation(), step: 3, done: true }, 'volcano').done, true);
});

test('a bridge test without a placement asks for a choice before judging the evidence', () => {
  const result = operate('river', {...freshOperation(), step: 1}, 'test');
  assert.equal(result.state.step, 1);
  assert.match(result.message, /먼저 놓아/);
});
