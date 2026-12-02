// 호감도 반응 (emote.bond) 구간 「처음 닿을 때」: 넘은 구간 · 놓친 반응은 다음 대화 처음에 한 번 (bondSeen)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandCross, missedReach } from '../src/gameplay/festival/judge.js';

const bond = { bands: [
  { id: 'new', from: 0 },
  { id: 'friend', from: 30, reach: { emote: 'heart' } },
  { id: 'close', from: 60, reach: { emote: 'love' } },
  { id: 'best', from: 90 },   // reach 없음 → 큰 반응 없음
] };

test('구간 넘기: 오를 때만 · 넘은 것 중 가장 높은 · reach 없는 구간은 건너뜀', () => {
  assert.equal(bandCross(bond, 20, 35).id, 'friend');
  assert.equal(bandCross(bond, 20, 65).id, 'close');
  assert.equal(bandCross(bond, 35, 20), null);
  assert.equal(bandCross(bond, 60, 95), null);
  assert.equal(bandCross(bond, 30, 40), null);   // 이미 닿은 구간
});

test('놓친 반응: 본 데까지(bondSeen)부터 지금까지 · 예전 저장(없음)은 소급 안 함', () => {
  assert.equal(missedReach(bond, undefined, 70), null);
  assert.equal(missedReach(bond, 25, 32).id, 'friend');   // 글 대화·편지로 오름
  assert.equal(missedReach(bond, 32, 64).id, 'close');
  assert.equal(missedReach(bond, 64, 64), null);           // 한 번 보여 준 뒤
  assert.equal(missedReach(null, 10, 50), null);           // 구간 설계가 없는 주민
});
