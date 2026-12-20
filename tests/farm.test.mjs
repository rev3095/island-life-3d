// M22-P1 텃밭 규칙 (18차 검수 보드 wave18 반영 v1 — D289-A · D290-A · D293-A · D294-A). 노트 docs/notes/m22-p1-farm.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import * as R from '../src/gameplay/farm/rules.js';
import { get, list } from '../src/data/items.js';
import { createEconomy } from '../src/data/economy.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const cfg = JSON.parse(readFileSync(resolve(root, 'assets/farm/farm.json'), 'utf8'));

test('작물 여섯: 계절·날 수·아이템이 표와 맞고, 씨앗·채소 아이템이 있다 (D289-A)', () => {
  assert.deepEqual(Object.keys(cfg.crops), ['potato', 'carrot', 'tomato', 'pumpkin', 'wheat', 'strawberry']);
  for (const [k, c] of Object.entries(cfg.crops)) {
    assert.ok(c.days >= 3 && c.days <= 6, `${k}: 다 자라기 3–6일`);
    assert.ok(c.seasons.length && !c.seasons.includes('winter'), `${k}: 겨울엔 안 자람`);
    const seed = get(c.seed), veg = get(c.item);
    assert.ok(seed && seed.category === 'seed' && seed.crop === k, `${k}: 씨앗 ${c.seed}`);
    assert.ok(veg && veg.category === 'veg', `${k}: 채소 ${c.item}`);
    assert.ok(seed.buy > 0 && seed.buy <= veg.price * (c.regrow ? 0.75 : 0.5), `${k}: 씨앗 값은 채소 판 값의 절반 아래 (≈ ¼, 다시 열리는 작물은 한 번 거둔 값 ¾ 아래)`);
    assert.ok(!seed.flower && !seed.tree, `${k}: 꽃씨·묘목 진열에 안 섞임`);
  }
  assert.equal(list('veg').length, 6);
  assert.deepEqual(list('veg').map(v => v.code), ['IC-VG-01', 'IC-VG-02', 'IC-VG-03', 'IC-VG-04', 'IC-VG-05', 'IC-VG-06']);
  assert.equal(R.cropOfSeed(cfg, 'seed.potato'), 'potato');
  assert.equal(R.cropOfSeed(cfg, 'seed.tulip'), null);
});

test('계절: 봄 감자·당근·밀·딸기 · 여름 토마토·호박·밀 · 겨울은 쉼', () => {
  assert.deepEqual(R.cropsInSeason(cfg, 4), ['potato', 'carrot', 'wheat', 'strawberry']);
  assert.deepEqual(R.cropsInSeason(cfg, 7), ['tomato', 'pumpkin', 'wheat']);
  assert.deepEqual(R.cropsInSeason(cfg, 10), ['potato', 'carrot', 'pumpkin', 'wheat']);
  assert.deepEqual(R.cropsInSeason(cfg, 1), []);
  assert.ok(R.isRest(cfg, 12) && !R.isRest(cfg, 3));
});

test('텃밭 터 찾기: 가장 큰 크기가 다 들어가고 문 앞은 비우며 문 가까이부터 (D290-A)', () => {
  const door = { tx: 20, tz: 20 };
  const all = () => true;
  const p = R.findPlot(cfg, door, all);
  assert.ok(p);
  const [W, H] = cfg.plot.sizes.at(-1);
  assert.deepEqual([p.W, p.H].sort(), [W, H].sort());
  const clear = cfg.plot.doorClear;
  for (let dz = 0; dz < p.H; dz++) for (let dx = 0; dx < p.W; dx++)
    assert.ok(Math.max(Math.abs(p.tx + dx - door.tx), Math.abs(p.tz + dz - door.tz)) > clear, '문 앞 칸을 비움');
  // 막힌 칸을 피한다
  const blocked = new Set();
  for (let z = 0; z < 40; z++) for (let x = 0; x < 40; x++) if (x < 24) blocked.add(`${x},${z}`);
  const q = R.findPlot(cfg, door, (x, z) => !blocked.has(`${x},${z}`));
  assert.ok(q && q.tx >= 24);
  assert.equal(R.findPlot(cfg, door, () => false), null);
});

test('칸: 처음 3×4 = 12칸, 넓히면 20 → 24칸, 돌려 놓인 터도 같은 칸 수', () => {
  const plot = { tx: 5, tz: 7, W: 4, H: 6 };
  assert.equal(R.openCells(cfg, plot, 0).length, 12);
  assert.equal(R.openCells(cfg, plot, 1).length, 20);
  assert.equal(R.openCells(cfg, plot, 2).length, 24);
  assert.equal(R.cellAt(cfg, plot, 0, 5, 7), '0,0');
  assert.equal(R.cellAt(cfg, plot, 0, 8, 7), null, '0단계엔 넷째 줄이 아직 없음');
  assert.ok(R.inPlot(plot, 8, 12) && !R.inPlot(plot, 9, 7));
  const rot = { tx: 0, tz: 0, W: 6, H: 4 };
  assert.deepEqual(R.sizeAt(cfg, 0, rot), [4, 3]);
  assert.equal(R.openCells(cfg, rot, 2).length, 24);
});

test('자라기: 물 준 날만 하루씩 · 안 시듦 · 여러 날 건너도 한 번 · 겨울엔 멈춤 (D293-A)', () => {
  const cells = {};
  assert.ok(R.plant(cfg, cells, '0,0', 'carrot'));
  assert.ok(!R.plant(cfg, cells, '0,0', 'potato'), '이미 심은 칸');
  assert.ok(!R.plant(cfg, cells, '1,0', 'banana'), '모르는 작물');
  // 1일: 물 줌 → 2일 자람
  assert.equal(R.water(cells, ['0,0'], '2027-04-01'), 1);
  assert.equal(R.water(cells, ['0,0'], '2027-04-01'), 0, '같은 날 두 번은 안 셈');
  assert.deepEqual(R.grow(cfg, cells, '2027-04-01', 4), ['0,0']);
  assert.equal(cells['0,0'].g, 1);
  // 2일: 물 안 줌 → 3일에 안 자라고 그대로 (시들지 않음)
  assert.deepEqual(R.grow(cfg, cells, '2027-04-02', 4), []);
  assert.equal(cells['0,0'].g, 1);
  assert.equal(R.stageOf(cfg, cells['0,0']), 0);
  // 비 → 젖음
  assert.equal(R.rain(cells, '2027-04-03'), 1);
  R.grow(cfg, cells, '2027-04-03', 4);
  assert.equal(R.stageOf(cfg, cells['0,0']), 1);
  R.water(cells, ['0,0'], '2027-04-04');
  R.grow(cfg, cells, '2027-04-04', 4);
  assert.ok(cells['0,0'].ripe, '당근 3일');
  assert.equal(R.stageOf(cfg, cells['0,0']), 2);
  assert.equal(R.water(cells, ['0,0'], '2027-04-05'), 0, '다 자란 칸은 물이 필요 없다');
  // 겨울: 물을 줘도 안 자람
  const w = {};
  R.plant(cfg, w, '0,0', 'potato');
  R.water(w, ['0,0'], '2027-11-30');
  assert.deepEqual(R.grow(cfg, w, '2027-11-30', 12), []);
  assert.equal(w['0,0'].g, 0);
});

test('거두기: 한 번 거두는 작물은 칸이 비고, 토마토·딸기는 이틀 뒤 다시 열림', () => {
  const cells = { a: { crop: 'potato', g: 4, wet: null, ripe: true }, b: { crop: 'tomato', g: 5, wet: '2027-07-01', ripe: true }, c: { crop: 'pumpkin', g: 2, wet: null, ripe: false } };
  const r = R.harvest(cfg, cells, 'a', () => 0.99);
  assert.deepEqual(r, { item: 'veg.potato', n: 3, regrow: false, crop: 'potato' });
  assert.ok(!cells.a);
  const t = R.harvest(cfg, cells, 'b', () => 0);
  assert.equal(t.n, 2);
  assert.ok(t.regrow && cells.b && !cells.b.ripe && cells.b.g === 3 && cells.b.wet === null);
  for (const d of ['2027-07-02', '2027-07-03']) { R.water(cells, ['b'], d); R.grow(cfg, cells, d, 7); }
  assert.ok(cells.b.ripe, '물 준 이틀 뒤 다시 열림');
  assert.equal(R.harvest(cfg, cells, 'c'), null, '덜 자란 칸');
  assert.equal(R.daysLeft(cfg, cells.c), 4);
});

test('열리는 때: 첫날 안내 다음 날부터 (D294-A) · 상태 칸 만들기', () => {
  assert.ok(!R.isOpen(cfg, '2027-04-01', '2027-04-01'));
  assert.ok(R.isOpen(cfg, '2027-04-01', '2027-04-02'));
  assert.ok(!R.isOpen(cfg, null, '2027-04-02'));
  const s = {};
  const f = R.ensure(s);
  assert.deepEqual(f, { cells: {}, level: 0, harvests: 0, firsts: {} });
  assert.equal(R.describe(cfg, { crop: 'carrot', g: 1, wet: '2027-04-02', ripe: false }, '2027-04-02'), '당근 1/3일 · 💧');
});

test('도토리상점: 더한 진열(addStock)은 값이 있는 것만 낮 매장에', () => {
  const eco = createEconomy({ inventory: { slots: [] }, wallet: {}, getDayKey: () => '2027-04-02' });
  const before = eco.stock('2027-04-02', 'day');
  const off = eco.addStock((d, phase) => (phase === 'day' ? ['seed.potato', 'seed.carrot', 'veg.potato'] : []));
  const after = eco.stock('2027-04-02', 'day');
  assert.ok(after.includes('seed.potato') && after.includes('seed.carrot'));
  assert.ok(!after.includes('veg.potato'), '채소는 사는 값이 없어 안 들어감');
  assert.deepEqual(eco.stock('2027-04-02', 'night').filter(id => id.startsWith('seed.potato')), []);
  off();
  assert.deepEqual(eco.stock('2027-04-02', 'day'), before);
});

// ── M22-P3 부엌 (D291-A · D292-A) ──
import { recipeRows, recipeKnown, makeBuff, buffLive } from '../src/gameplay/farm/kitchen.js';
import { createRecipes } from '../src/data/recipes.js';
import { giftReaction } from '../src/gameplay/town/rules.js';

test('부엌: 레시피 열둘 = 요리 아이템 IC-CK-01–12, 재료는 있는 아이템·분류, 기운은 표에 있다', () => {
  const rows = recipeRows(cfg);
  assert.equal(rows.length, 12);
  assert.deepEqual(rows.map(r => get(r.id)?.code), Array.from({ length: 12 }, (_, i) => `IC-CK-${String(i + 1).padStart(2, '0')}`));
  for (const r of rows) {
    assert.equal(get(r.id).category, 'dish', `${r.id}: 분류 요리`);
    assert.ok(cfg.kitchen.buffs[r.buff], `${r.id}: 기운 ${r.buff}`);
    for (const nd of r.needs) assert.ok(nd.id ? get(nd.id) : ['fish', 'fruit'].includes(nd.category), `${r.id}: 재료 ${nd.id ?? nd.category}`);
    const mats = r.needs.reduce((s, nd) => s + (nd.id ? get(nd.id).price : 100) * nd.n, 0);
    assert.ok(get(r.id).price >= mats * 0.9, `${r.id}: 요리 값 ${get(r.id).price} ≥ 재료 값 ${mats}의 0.9배 (요리할 맛)`);
  }
  for (const id of ['furn.kitchen-stove', 'furn.veg-basket', 'furn.recipe-shelf']) assert.ok(get(id), id);
});

test('부엌: 재료를 한 번씩 가져 보면 레시피가 열리고, 만들면 재료가 빠지고 요리가 들어온다', () => {
  const rows = recipeRows(cfg), soup = rows.find(r => r.id === 'dish.potato-soup'), fish = rows.find(r => r.id === 'dish.grilled-fish');
  assert.equal(recipeKnown(soup, { ids: {}, cats: {} }), false);
  assert.equal(recipeKnown(soup, { ids: { 'veg.potato': 1 }, cats: {} }), true);
  assert.equal(recipeKnown(fish, { ids: { 'veg.potato': 1 }, cats: {} }), false, '물고기 분류도 가져 봐야');
  assert.equal(recipeKnown(fish, { ids: { 'veg.potato': 1 }, cats: { fish: 1 } }), true);
  // 가방 흉내
  const bag = new Map([['veg.potato', 3]]);
  const inv = {
    get slots() { return [...bag].map(([id, count]) => ({ id, count })); },
    count: id => bag.get(id) ?? 0, countCategory: () => 0,
    removeId(id, n) { const h = bag.get(id) ?? 0, k = Math.min(h, n); bag.set(id, h - k); return k; },
    add(id, n) { bag.set(id, (bag.get(id) ?? 0) + n); return n; },
    snapshot: () => new Map(bag), restore(s) { bag.clear(); for (const [k, v] of s) bag.set(k, v); }, batch: fn => fn(),
  };
  const seen = { ids: { 'veg.potato': 1 }, cats: {} };
  const R2 = createRecipes(inv, { recipes: rows, known: id => recipeKnown(rows.find(r => r.id === id), seen) });
  assert.deepEqual(R2.list().map(r => r.id), ['dish.potato-soup', 'dish.fresh-bread'].filter(id => recipeKnown(rows.find(r => r.id === id), seen)));
  assert.equal(R2.canCraft('dish.potato-soup'), true);
  assert.equal(R2.craft('dish.potato-soup'), true);
  assert.equal(bag.get('veg.potato'), 1);
  assert.equal(bag.get('dish.potato-soup'), 1);
  assert.equal(R2.canCraft('dish.potato-soup'), false, '감자 하나뿐');
});

test('부엌: 기운 — 2시간 · 오늘만 · 다음 선물, 요리는 누구나 좋아한다', () => {
  const n = { ms: 1000, dayKey: '2027-04-02' };
  const walk = makeBuff(cfg, 'walk', n);
  assert.equal(walk.until, 1000 + 2 * 3600000);
  assert.ok(buffLive(walk, { ms: 1000 + 3600000, dayKey: n.dayKey }));
  assert.ok(!buffLive(walk, { ms: 1000 + 3 * 3600000, dayKey: n.dayKey }));
  const rock = makeBuff(cfg, 'rock', n);
  assert.equal(rock.luck.rockHits, 1);
  assert.ok(buffLive(rock, { ms: 9e9, dayKey: n.dayKey }) && !buffLive(rock, { ms: 9e9, dayKey: '2027-04-03' }));
  assert.equal(makeBuff(cfg, 'gift', n).once, 'town:gift');
  assert.equal(makeBuff(cfg, 'nope', n), null);
  assert.equal(giftReaction({ loves: [], likes: [], dislikes: [] }, get('dish.potato-soup')), 'like');
  assert.equal(giftReaction({ loves: [], likes: [], dislikes: ['dish'] }, get('dish.potato-soup')), 'dislike', '싫어하는 주민은 그대로');
});

// ── M22-P4 이야기 · 잇기 ──
import { TRIGGERS, validateScene } from '../src/gameplay/story/rules.js';
import { SCENE_FILES } from '../src/gameplay/story/files.js';
import { hintText } from '../src/gameplay/farm/hint.js';
import { canPlace } from '../src/gameplay/decor/rules.js';

test('P4 장면 s82–s84: trigger farm (open · harvest · treat), 목록에 있고 검사를 통과한다', () => {
  for (const [id, kind] of [['s82-farm-open', 'open'], ['s83-first-harvest', 'harvest'], ['s84-first-treat', 'treat']]) {
    const sc = JSON.parse(readFileSync(resolve(root, `assets/story/scenes/${id}.json`), 'utf8'));
    assert.equal(sc.trigger.on, 'farm');
    assert.equal(sc.trigger.kind, kind);
    assert.ok(SCENE_FILES.includes(`assets/story/scenes/${id}.json`), id);
    assert.ok(TRIGGERS.farm.test({ kind }, sc.trigger));
    assert.ok(!TRIGGERS.farm.test({ kind: 'nope' }, sc.trigger));
    assert.deepEqual(validateScene(sc), [], id);
    assert.equal(validateScene({ ...sc, trigger: { on: 'farm', kind: 'nope' } }).filter(e => /farm/.test(e)).length, 1);
  }
  assert.equal(TRIGGERS.farm.event, 'farm:story');
});

test('P4 텃밭 넓히기 · UI-46 칸 안내 · 섬 꾸미기는 텃밭 칸을 피한다', () => {
  assert.deepEqual(R.nextGrow(cfg, 0), { level: 1, size: cfg.plot.sizes[1], cost: cfg.plot.growCost[1] });
  assert.equal(R.nextGrow(cfg, cfg.plot.sizes.length - 1), null);
  const day = '2027-04-02';
  assert.match(hintText(cfg, null, day), /빈 칸/);
  assert.equal(hintText(cfg, { crop: 'potato', g: 2, wet: day }, day, { emojiOf: () => '🥔' }), `🥔 감자 2/${cfg.crops.potato.days}일 · 💧`);
  assert.match(hintText(cfg, { crop: 'potato', g: 1, wet: null }, day), /목말라요/);
  assert.match(hintText(cfg, { crop: 'potato', g: 9, ripe: true }, day), /다 자랐어요/);
  const env = { inside: () => true, tileAt: () => 'grass', levelAt: () => 0, flagsAt: () => 0, on: () => [], count: 0, limit: 10, farm: (tx, tz) => tx === 3 && tz === 3 };
  assert.deepEqual(canPlace([{ tx: 3, tz: 3 }], 'top', env), { ok: false, why: 'farm' });
  assert.equal(canPlace([{ tx: 4, tz: 3 }], 'top', env).ok, true);
  const daily = JSON.parse(readFileSync(resolve(root, 'assets/daily/daily.json'), 'utf8'));
  assert.ok(daily.peddler.seasonal.spring.seeds.includes(cfg.crops.strawberry.seed), '봄 행상이 딸기 모종 (D294-A)');
  const rating = JSON.parse(readFileSync(resolve(root, 'assets/rating/rating.json'), 'utf8'));
  assert.ok(rating.parts.some(p => p.id === 'farm'));
});
