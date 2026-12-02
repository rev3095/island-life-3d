// 스토리 타임라인 · 프롤로그 · 튜토리얼 편집 (story-timeline) 규칙 테스트
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../src/gameplay/storyline/rules.js';
import * as IR from '../src/gameplay/intro/rules.js';
import { plan, itemIds } from '../tools/apply-storyline.mjs';

const ROOT = new URL('../', import.meta.url);
const readJSON = p => JSON.parse(readFileSync(new URL(p, ROOT), 'utf8'));
const data = readJSON('assets/storyline/storyline.json');
const scenes = readJSON('assets/story/index.json').timeline.filter(r => r.scene).map(r => r.scene);

test('타임라인: 축 눈금 · 위치 · 거꾸로', () => {
  assert.deepEqual(L.TICKS, [0, 5, 10, 15, 30, 60, 120]);
  assert.deepEqual(L.TICKS.map(L.tickLabel), ['시작', '5분', '10분', '15분', '30분', '1시간', '2시간']);
  for (const m of [0, 2.5, 7, 15, 44, 100, 120]) assert.ok(Math.abs(L.axisMin(L.axisPos(m)) - m) < 1e-9, `${m}`);
  assert.equal(L.axisPos(15), 0.5);
  assert.ok(L.ticksFor(700).at(-1) >= 700);
});

test('타임라인 파일: 지금 흐름 · 마일스톤 · 프롤로그 모양', () => {
  const lanes = new Set(data.lanes.map(l => l.id));
  for (const b of data.baseline) { assert.ok(lanes.has(b.lane), b.label); assert.ok(b.at >= 0); }
  for (const b of data.baseline) if (/^s\d\d-/.test(b.ref ?? '')) assert.ok(scenes.includes(b.ref), `없는 컷신 ${b.ref}`);
  for (const m of data.milestones) assert.deepEqual(L.checkMilestone(m, { scenes, items: itemIds() }), [], m.id);
  for (const b of data.prologue.beats) assert.ok(scenes.includes(b.replaces), b.id);
  assert.equal(data.prologue.on, false, '기본은 꺼짐 — 옛 컷신 그대로');
});

test('발동: 시점 + 조건이 모두 맞아야', () => {
  const ms = { id: 'x', at: 10, when: [{ kind: 'tutorial', step: 'gather' }, { kind: 'hour', range: [17, 20] }] };
  const q = { min: 12, fired: {}, steps: new Set(['gather']), hour: 18 };
  assert.ok(L.isDue(ms, q));
  assert.ok(!L.isDue(ms, { ...q, min: 9 }));
  assert.ok(!L.isDue(ms, { ...q, steps: new Set() }));
  assert.ok(!L.isDue(ms, { ...q, hour: 21 }));
  assert.ok(!L.isDue(ms, { ...q, fired: { x: 11 } }), '한 번만');
  assert.ok(L.isDue({ ...ms, when: [{ kind: 'hour', range: [20, 27] }] }, { ...q, hour: 2 }), '새벽은 24+');
});

test('컴파일: 대사·고르기 갈래·건너뛰기 → 컷신 장면, 지급·퀘스트는 효과로', () => {
  const ms = data.milestones.find(m => m.id === 'dubu-rod-lesson');
  const parts = L.compile(ms, { names: { dubu: '두부' } });
  assert.equal(parts.length, 1);
  const { scene, tail, effects } = parts[0];
  const shots = scene.takes[0].shots;
  assert.ok(shots.every(s => s.cam && s.id));
  const say = shots.filter(s => s.say);
  assert.ok(say.length >= 4 && say.every(s => s.wait && s.say.name === '두부'));
  const ch = shots.find(s => s.choice);
  assert.equal(ch.choice.options.length, 2);
  assert.ok(ch.choice.options.every(o => shots.some(s => s.id === o.goto)), '갈래가 컷으로');
  assert.ok(shots.some(s => s.goto), '건너뛰기');
  const fx = [...Object.values(effects).flat(), ...tail];
  assert.ok(fx.some(s => s.kind === 'give') && fx.some(s => s.kind === 'quest'));
  // 컷신 재생 스텝은 단위를 나눈다
  const p2 = L.compile({ id: 'y', steps: [{ id: 'a', kind: 'say', who: 'coco', text: '하이' }, { id: 'b', kind: 'scene', scene: 's01-arrival' }, { id: 'c', kind: 'give', acorns: 5 }] });
  assert.deepEqual(p2.map(p => p.type), ['cut', 'scene', 'effects']);
});

test('퀘스트 목표 맞추기', () => {
  assert.equal(L.goalHit({ type: 'catch', target: 'fish' }, 'gather:catch', { id: 'fish.crucian', category: 'fish', n: 1 }), 1);
  assert.equal(L.goalHit({ type: 'catch', target: 'bug' }, 'gather:catch', { id: 'fish.crucian', category: 'fish' }), 0);
  assert.equal(L.goalHit({ type: 'talk', target: 'dubu' }, 'town:bond', { slug: 'dubu' }), 1);
  assert.equal(L.goalHit({ type: 'donate', target: 'any' }, 'museum:changed', { id: 'bug.x' }), 1);
});

test('프롬프트 목업 초안: 자리·시간·아이템·퀘스트를 짐작', () => {
  const cast = [{ slug: 'player', name: '주인공' }, { slug: 'dubu', name: '두부' }, { slug: 'coco', name: '코코' }];
  const d = L.mockDraft('해질녘 부두에서 미나가 처음 등장, 낚싯대를 건네준다', { cast });
  assert.equal(d.place, 'dock');
  assert.ok(d.when.some(c => c.kind === 'hour'));
  assert.ok(d.steps.some(s => s.kind === 'give' && s.item === 'tool.rod'));
  assert.ok(d.steps.some(s => s.kind === 'quest'));
  assert.ok(d.steps.some(s => s.kind === 'actor' && s.to), '처음 등장 = 걸어 들어옴');
  assert.deepEqual(L.checkMilestone({ id: 'm-x', title: d.title, at: 1, ...d }, { items: itemIds() }), []);
  const p = L.parseDraft('답: {"title":"t","steps":[{"kind":"say","who":"dubu","text":"안녕"},{"kind":"이상"}]}');
  assert.equal(p.steps.length, 1);
  assert.ok(p.steps[0].id);
});

test('튜토리얼 파일 = 코드 기본값 (반영 전 게임이 그대로)', () => {
  const t = readJSON('assets/intro/tutorial.json');
  assert.deepEqual(t.steps.map(s => s.id), IR.STEP_IDS);
  assert.deepEqual(t.stuck, IR.STUCK);
  for (const s of t.steps) assert.deepEqual(s.hint, IR.HINTS[s.id]);
});

test('반영 도구: 바뀐 것만 version +1, 잘못된 것은 막음', () => {
  assert.equal(plan({ storyline: { milestones: data.milestones, prologue: data.prologue } }).files.length, 0);
  const ms = structuredClone(data.milestones);
  ms[0].at = 9;
  const r = plan({ storyline: { milestones: ms } });
  assert.deepEqual(r.errors, []);
  assert.equal(r.files[0].after.version, data.version + 1);
  ms[0].steps.push({ id: 'zz', kind: 'scene', scene: 's99-none' });
  assert.ok(plan({ storyline: { milestones: ms } }).errors.length);
  const t = readJSON('assets/intro/tutorial.json');
  const steps = structuredClone(t.steps).filter(s => s.id !== 'tool');
  steps.push({ id: 't-talk', label: '두부와 이야기', icon: '💬', done: { event: 'town:bond', field: 'slug', value: 'dubu' } });
  const r2 = plan({ tutorial: { ...t, steps } });
  assert.deepEqual(r2.errors, []);
  assert.equal(r2.files[0].after.steps.length, 7);
  assert.ok(plan({ tutorial: { ...t, steps: [...steps, { id: 't-x', label: 'x' }] } }).errors.length, '끝나는 때 없는 단계');
});
