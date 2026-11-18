// home-housing 집 꾸미기 규칙 (decorate/rules.js) — 창고 · 목록 · 되돌리기 · 방 점수 · 튜토리얼
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureStorage, storePut, storeTake, listFor, undoPlan, undoEntry, roomScore, tutorialStep, tutorialReady, DEFAULT_HOUSING } from '../src/gameplay/house/decorate/rules.js';

const INFO = { 'furn.a': { place: 'floor', theme: 'cozy' }, 'furn.b': { place: 'wall', theme: 'cozy' }, 'furn.r': { place: 'floor', layer: 'rug', theme: 'cozy' } };
const info = i => INFO[i] ?? null;

test('창고: 쌓기 · 칸 제한 · 꺼내기', () => {
  const st = ensureStorage({});
  assert.ok(storePut(st, 'furn.a'));
  assert.ok(storePut(st, 'furn.a'));
  assert.equal(st.length, 1);
  assert.equal(st[0].n, 2);
  assert.ok(!storePut(st, 'furn.b', {}, { storage: { slots: 1 } }));
  assert.equal(storeTake(st, 'furn.a', { n: 5 }), 2);
  assert.equal(st.length, 0);
});

test('목록 탭 · 되돌리기 · 방 점수 · 튜토리얼 · 설정', () => {
  const l = listFor({ bag: [{ id: 'x', item: 'furn.a', count: 1 }, null], storage: [{ item: 'furn.r', n: 2 }], info, tab: 'rug' });
  assert.deepEqual(l.map(o => [o.item, o.from, o.n]), [['furn.r', 'storage', 2]]);
  assert.deepEqual(undoPlan(undoEntry('place', { id: 'f1' })), { remove: 'f1' });
  const s = roomScore([{ item: 'furn.a' }, { item: 'furn.b' }, { item: 'furn.r' }], info);
  assert.equal(s.best, 'cozy');
  assert.ok(s.score > 0 && s.score <= DEFAULT_HOUSING.score.max);
  assert.equal(tutorialStep({ stage: 0, debt: 0, pending: null }, {}), 0);
  assert.equal(tutorialStep({ stage: 0, debt: 20000, pending: 1 }, { heard: true }), 2);
  assert.ok(tutorialReady({ days: 2 }) && tutorialReady({ placed: true }) && !tutorialReady({ days: 5, shown: true }));
  assert.equal(JSON.parse(readFileSync('assets/interior/housing.json', 'utf8')).tutorial.steps.length, 5);
});
