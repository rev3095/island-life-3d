// home-housing 집 꾸미기 규칙 (decorate/rules.js) — 창고 · 목록 · 되돌리기 · 방 점수 · 튜토리얼
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureStorage, storePut, storeTake, listFor, undoPlan, undoEntry, roomScore, tutorialStep, tutorialReady, DEFAULT_HOUSING, themeOf, globMatch, withTheme, wallForCell, floorSpotAt, recAtCell } from '../src/gameplay/house/decorate/rules.js';
import { TRIGGERS, validateScene } from '../src/gameplay/story/rules.js';
import { SCENE_FILES } from '../src/gameplay/story/files.js';
import { APPS } from '../src/ui/phone.js';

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
  assert.equal(tutorialStep({ stage: 0, debt: 0, pending: null }, { heard: true }), 1);
  assert.equal(tutorialStep({ stage: 0, debt: 20000, pending: 1 }, { heard: true }), 2);   // 하룻밤 기다리기
  assert.equal(tutorialStep({ stage: 1, debt: 20000, pending: null }, { heard: true }), 3); // 우편함에서 갚기
  assert.equal(tutorialStep({ stage: 1, debt: 0, pending: null }, { heard: true }), 5);     // 지금은 끝
  assert.equal(tutorialStep({ stage: 2, debt: 0, pending: null }, { heard: true }), 4);     // 2층 가 보기
  assert.ok(tutorialReady({ days: 2 }) && tutorialReady({ placed: true }) && !tutorialReady({ days: 5, shown: true }));
  assert.equal(JSON.parse(readFileSync('assets/interior/housing.json', 'utf8')).tutorial.steps.length, 5);
});

test('테마 · 커서 자리 · 커서 칸의 가구', () => {
  const cfg = JSON.parse(readFileSync('assets/interior/housing.json', 'utf8'));
  assert.ok(globMatch('furn.*-photo', 'furn.villager-photo') && !globMatch('furn.cherry-*', 'furn.star-lamp'));
  assert.equal(themeOf('furn.cherry-chair', cfg.themes), '벚꽃');
  assert.equal(themeOf('furn.sofa', cfg.themes), null);
  const s = roomScore(['furn.cherry-chair', 'furn.cherry-table', 'furn.cherry-bonsai'].map(item => ({ item })), withTheme(() => ({ footprint: [1, 1] }), cfg.themes), cfg);
  assert.equal(s.best, '벚꽃');
  assert.equal(s.score, 3 * cfg.score.perItem + 3 * cfg.score.variety + cfg.score.perTheme);
  assert.deepEqual(wallForCell(4, 0, 8, 8), { wall: 'n', slot: 4 });
  assert.deepEqual(wallForCell(7, 5, 8, 8), { wall: 'e', slot: 5 });
  assert.deepEqual(floorSpotAt({ gx: 4, gz: 4 }, [2, 1], 0), { gx: 4, gz: 4, rot: 0 });
  assert.deepEqual(floorSpotAt({ gx: 4, gz: 4 }, [3, 3], 0), { gx: 3, gz: 3, rot: 0 });
  const recs = [{ id: 'r', item: 'furn.r', gx: 2, gz: 2, rot: 0 }, { id: 'a', item: 'furn.a', gx: 3, gz: 3, rot: 0 }, { id: 'w', item: 'furn.b', wall: 'n', slot: 5 }];
  const fp = i => ({ ...INFO[i], footprint: i === 'furn.r' ? [3, 3] : [1, 1] });
  assert.equal(recAtCell(recs, fp, 3, 3, 8, 8).id, 'a');   // 러그 위 가구가 먼저
  assert.equal(recAtCell(recs, fp, 2, 2, 8, 8).id, 'r');
  assert.equal(recAtCell(recs, fp, 5, 0, 8, 8).id, 'w');   // 북쪽 벽 칸
  assert.equal(recAtCell(recs, fp, 6, 6, 8, 8), null);
});

test('연결: 장면 s79–s81 (home-grow) · 섬폰 🛋️ · 섬 평가 「집 꾸미기」', () => {
  for (const [id, kind] of [['s79-home-grow-hint', 'hint'], ['s80-home-grow-built', 'built'], ['s81-home-grow-upstairs', 'upstairs']]) {
    const sc = JSON.parse(readFileSync(`assets/story/scenes/${id}.json`, 'utf8'));
    assert.equal(sc.trigger.on, 'home-grow');
    assert.equal(sc.trigger.kind, kind);
    assert.ok(SCENE_FILES.includes(`assets/story/scenes/${id}.json`));
    assert.ok(TRIGGERS['home-grow'].test({ kind }, sc.trigger));
    assert.deepEqual(validateScene({ ...sc, trigger: { ...sc.trigger, kind: 'nope' } }).filter(e => /home-grow/.test(e)).length, 1);
  }
  assert.equal(TRIGGERS['home-grow'].event, 'house:tutorial');
  assert.ok(APPS.some(a => a.id === 'housing' && a.panel === 'housing' && a.closes));
  const rating = JSON.parse(readFileSync('assets/rating/rating.json', 'utf8'));
  assert.ok(rating.parts.some(p => p.id === 'room'));
});
