// M12 밤·새벽 (보드 night 반영 v1 = D106–D114 모두 A): 설정 모양 · 밤 단계 · 야시장 날 · 가게 시각 · 타로 · 자리 · 야행성 주민 시간표 · 행운 고리
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import * as R from '../src/gameplay/night/rules.js';
import { setLuck, luck, sellMult, buyMult } from '../src/data/luck.js';
import { createEconomy } from '../src/data/economy.js';
import * as spawns from '../src/data/spawns.js';
import { scheduleOf, isAsleep, shouldBeOut, homeFrom, setLateHook } from '../src/gameplay/town/rules.js';
import { toPerson, checkVillager as validate } from '../src/gameplay/town/traits.js';
import { PLACE_KINDS, PLACE_FILES, PLACE_BUILDING } from '../src/gameplay/house/placedata.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = p => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const CFG = json('assets/night/night.json');
const now = (dayKey, hourF) => ({ dayKey, hourF, hour: Math.floor(hourF) });

test('설정: 야시장 · 달빛 가게 · 새벽 천막 · 야행성 주민 · 타로 12장', () => {
  assert.equal(CFG.market.weekday, 6, 'D106-A 토요일');
  assert.deepEqual(CFG.market.hours, [19, 24]);
  assert.deepEqual(CFG.shop.hours, [22, 27], 'D109-A 22–3시');
  assert.deepEqual(CFG.tent.hours, [27, 29], 'D111-A 3–5시');
  assert.equal(CFG.shop.hours[1], CFG.tent.hours[0], '달빛 가게가 닫을 때 천막이 열린다');
  assert.deepEqual(CFG.nocturnal.villagers, ['dalmuri']);
  assert.equal(CFG.tarot.cards.length, 12);
  assert.deepEqual(CFG.tarot.cards.map(c => c.id), Array.from({ length: 12 }, (_, i) => `TA-${String(i + 1).padStart(2, '0')}`));
  const keys = new Set(['sell', 'bigFish', 'rareFossil', 'shakeBug', 'rockHits', 'acorns', 'friend']);
  for (const c of CFG.tarot.cards) {
    assert.ok(c.name && c.sym && /^#[0-9A-F]{6}$/i.test(c.color) && c.text && c.effect, c.id);
    const ks = Object.keys(c.luck);
    assert.equal(ks.length, 1, `${c.id}: 효과 하나`);
    assert.ok(keys.has(ks[0]) || /^(sell|buy):\w+$/.test(ks[0]), `${c.id}: 모르는 효과 ${ks[0]}`);
    assert.ok(Object.values(c.luck)[0] > 0 || ks[0].startsWith('buy:'), `${c.id}: 나쁜 카드 없음 (D112-A)`);
  }
  for (const k of CFG.market.stalls) assert.ok(existsSync(resolve(root, `assets/env/specs/${k.kind}.json`)), `노점 모델 ${k.kind} (축제 부스 다시 씀)`);
  for (const h of CFG.market.hosts) assert.ok(existsSync(resolve(root, `assets/villagers/${h}.json`)), h);
  for (const slug of [CFG.shop.keeper, CFG.tent.keeper]) assert.ok(CFG.lines[slug]?.greet?.length && CFG.lines[slug].first?.length, `${slug} 대사`);
});

test('밤 단계 · 게임 하루 시각 (자정 넘으면 24+)', () => {
  assert.equal(R.dayHour(2), 26);
  assert.equal(R.dayHour(13), 13);
  assert.equal(R.phaseOf(12), 'day');
  assert.equal(R.phaseOf(19.5), 'evening');
  assert.equal(R.phaseOf(23), 'night');
  assert.equal(R.phaseOf(1), 'night');
  assert.equal(R.phaseOf(3.2), 'dawn');
  assert.equal(R.phaseOf(5), 'day');
});

test('D114-A: 첫날 안내를 마친 다음 날부터', () => {
  assert.equal(R.daysBetween('2026-11-10', '2026-11-11'), 1);
  assert.equal(R.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(R.weekdayOf('2026-11-14'), 6, '2026-11-14 는 토요일');
});

test('D106-A · D113-A: 야시장은 토요일 19–24시, 불꽃놀이·수확 잔치·섬 축제 날엔 쉰다', () => {
  const m = CFG.market;
  assert.deepEqual(R.marketPlan(now('2026-11-14', 20), m), { today: true, open: true, why: 'open' });
  assert.equal(R.marketPlan(now('2026-11-14', 18), m).why, 'later');
  assert.equal(R.marketPlan(now('2026-11-14', 23.9), m).open, true);
  assert.equal(R.marketPlan(now('2026-11-14', 0.5), m).open, false, '자정이 넘으면 끝 (같은 게임 날 24.5시)');
  assert.equal(R.marketPlan(now('2026-11-13', 20), m).open, false, '금요일');
  assert.equal(R.marketPlan(now('2026-08-01', 20), m, { eventsLive: ['EV-02'] }).why, 'event:EV-02');
  assert.equal(R.marketPlan(now('2026-11-14', 20), m, { eventsLive: ['EV-01'] }).open, true, '낮 행사(꽃놀이)와는 안 겹침');
  assert.equal(R.marketPlan(now('2026-11-14', 20), m, { festivalToday: true }).why, 'festival');
});

test('D109-A · D111-A: 달빛 가게 22–3시, 새벽 천막 3–5시, 야행성 주민 집 20–5시', () => {
  assert.ok(R.placeOpen(CFG.shop, 22.1) && R.placeOpen(CFG.shop, 2.9));
  assert.ok(!R.placeOpen(CFG.shop, 21.9) && !R.placeOpen(CFG.shop, 3.1) && !R.placeOpen(CFG.shop, 12));
  assert.ok(R.placeOpen(CFG.tent, 3) && R.placeOpen(CFG.tent, 4.99));
  assert.ok(!R.placeOpen(CFG.tent, 5) && !R.placeOpen(CFG.tent, 2.9) && !R.placeOpen(CFG.tent, 23));
  assert.ok(R.nightHouseOpen(CFG.nocturnal, 20.5) && R.nightHouseOpen(CFG.nocturnal, 4.5) && !R.nightHouseOpen(CFG.nocturnal, 15));
});

test('D112-A 타로: 카드 셋은 날마다 정해지고 겹치지 않음, 뽑으면 다음 날 하루 기운, 하루 한 번', () => {
  const a = R.spread(CFG.tarot.cards, '2026-11-14', 7), b = R.spread(CFG.tarot.cards, '2026-11-14', 7);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 3);
  const many = new Set();
  for (let d = 1; d <= 28; d++) for (const id of R.spread(CFG.tarot.cards, `2026-02-${String(d).padStart(2, '0')}`, 7)) many.add(id);
  assert.ok(many.size >= 10, '한 달이면 거의 모든 카드가 나온다');
  assert.equal(R.nextDayKey('2026-11-14'), '2026-11-15');
  assert.equal(R.nextDayKey('2026-12-31'), '2027-01-01');
  const tarot = { card: 'TA-04', drawnOn: '2026-11-14', forDay: '2026-11-15' };
  assert.equal(R.fortuneOf(tarot, CFG.tarot.cards, '2026-11-14'), null, '뽑은 새벽(같은 게임 날)엔 아직');
  assert.equal(R.fortuneOf(tarot, CFG.tarot.cards, '2026-11-15').name, '바다');
  assert.equal(R.fortuneOf(tarot, CFG.tarot.cards, '2026-11-16'), null, '하루만');
  assert.equal(R.canDraw(tarot, '2026-11-14'), false);
  assert.equal(R.canDraw(tarot, '2026-11-15'), true);
});

test('고리 던지기: 걸린 수 → 상품 줄', () => {
  const seq = [0.1, 0.9, 0.2], rng = () => seq.shift();
  assert.equal(R.ringToss(rng, 3, 0.45), 2);
  assert.equal(R.ringPrize(CFG.market.ringPrizes, 0), null);
  assert.equal(R.ringPrize(CFG.market.ringPrizes, 2).hits, 2);
  assert.equal(R.ringPrize(CFG.market.ringPrizes, 3).hits, 3);
});

test('행운 고리 (data/luck.js): 타로 보너스가 값·출현에 걸리고, 끄면 그대로', () => {
  const items = new Map([['bug.moth', { id: 'bug.moth', category: 'bug', price: 130 }], ['furn.sofa', { id: 'furn.sofa', category: 'furn', price: 100, buy: 1000 }]]);
  try {
    setLuck(() => ({ sell: 0.1, 'sell:bug': 0.25, 'buy:furn': -0.1 }));
    assert.equal(luck('sell'), 0.1);
    assert.ok(Math.abs(sellMult('bug') - 1.35) < 1e-9);
    assert.ok(Math.abs(buyMult('furn') - 0.9) < 1e-9);
    const eco = createEconomy({ inventory: { slots: [] }, wallet: {} });
    const moth = eco.sellPrice('bug.moth');
    assert.equal(moth, Math.round(130 * 1.35));
    setLuck(() => ({ rockHits: 2 }));
    assert.ok(spawns.rock(() => 0.5, spawns.ROCK_MAX_HITS + 1) !== null, '「돌」: 두 번 더');
    setLuck(() => ({ bigFish: 1 }));
    const big = spawns.fishPool({ habitat: 'sea', hour: 12, month: 8 }).filter(e => e.item.shadow >= 5);
    setLuck(null);
    const base = spawns.fishPool({ habitat: 'sea', hour: 12, month: 8 }).filter(e => e.item.shadow >= 5);
    if (base.length) assert.equal(big[0].weight, base[0].weight * 2, '「바다」: 큰 물고기 가중치 ×2');
    assert.equal(spawns.rock(() => 0.5, spawns.ROCK_MAX_HITS), null, '끄면 그대로');
    assert.equal(eco.sellPrice('bug.moth'), 130);
  } finally { setLuck(null); }
  void items;
});

test('D108-A 야행성 달무리: 19시–5시 깨어 있고 낮엔 잠, 새벽엔 집에 / 야시장 날 퐁·코코 늦게', () => {
  const d = json('assets/villagers/dalmuri.json');
  assert.deepEqual(validate(d), [], '주민 파일 검사 통과');
  const P = toPerson(d);
  assert.equal(P.nocturnal, true);
  const day = '2026-11-14';
  assert.ok(isAsleep(P, { dayKey: day, hourF: 13, hour: 13 }), '낮 1시엔 잠');
  assert.ok(!isAsleep(P, { dayKey: day, hourF: 21, hour: 21 }), '밤 9시엔 깨어');
  assert.ok(shouldBeOut(P, { dayKey: day, hourF: 21, hour: 21 }, 'clear'), '밤 9시엔 밖 (광장)');
  assert.ok(!shouldBeOut(P, { dayKey: day, hourF: 4, hour: 4 }, 'clear'), '새벽 4시엔 집에 (깨어 있음 → 문이 열린다)');
  assert.ok(homeFrom(P, day) > 21.5 && homeFrom(P, day) < 24.5, '밤 10~12시쯤 집에 들어감');
  const pong = toPerson(json('assets/villagers/pong.json'));
  try {
    setLateHook((slug, dk) => (slug === 'pong' && R.weekdayOf(dk) === 6 ? CFG.market.hostsLate : null));
    assert.ok(scheduleOf(pong, '2026-11-14').sleep >= CFG.market.hostsLate, '토요일엔 늦게');
    assert.ok(scheduleOf(pong, '2026-11-13').sleep < 24.5, '금요일엔 그대로');
  } finally { setLateHook(null); }
  // 다른 주민은 지금처럼 (야행성 칸이 없으면 5~12시에 나온다)
  const coco = json('assets/villagers/coco.json');
  assert.deepEqual(validate({ ...coco, schedule: { ...coco.schedule, wake: 19 } }).map(e => e.path ?? e[0] ?? e).length > 0, true, '낮 주민이 19시에 나오면 검사에 걸림');
});

test('달빛 가게 RM-10 · 새벽 천막 RM-11: 실내 자리 · 건물 · 방 자리가 겹치지 않음', () => {
  assert.deepEqual(PLACE_KINDS.slice(2, 4), ['moonshop', 'tent']);
  assert.deepEqual(PLACE_KINDS.slice(-3), ['fortune', 'foxshop', 'oddtent'], 'P54 운세 부스 · 여우 상인 · 이상한 천막');
  for (const [k, c] of [['fortune', CFG.fortune], ['foxshop', CFG.fox], ['oddtent', CFG.odd]]) assert.equal(PLACE_BUILDING[k], c.building, k);
  assert.equal(PLACE_BUILDING.moonshop, CFG.shop.building);
  assert.equal(PLACE_BUILDING.tent, CFG.tent.building);
  for (const [i, k] of PLACE_KINDS.entries()) assert.equal(json(PLACE_FILES[i]).place, k);
  const src = readFileSync(resolve(root, 'src/gameplay/house/room.js'), 'utf8');   // room.js 는 three 를 불러서 글로 읽는다
  // 실내 전수: 상점 딸린 방(정원 코너·지하 밤 코너)은 x 580 에 z ±40 · P54 셋은 z 60 줄 — 실내끼리 (x, z) 가 32 넘게 떨어짐
  const rooms = [...src.matchAll(/'?([\w-]+)'?: \{ x: (-?\d+), z: (-?\d+) \}/g)].map(m => ({ k: m[1], x: +m[2], z: +m[3] }));
  assert.equal(rooms.length, PLACE_KINDS.length, `방 자리 ${rooms.length} = 실내 종류 수`);
  for (const a of rooms) for (const b of rooms) if (a !== b) assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) >= 32, `실내끼리 32 넘게 떨어짐 (${a.k}·${b.k})`);
  assert.equal(json('assets/interior/places/moonshop.json').keeper.slug, CFG.shop.keeper);
  assert.equal(json('assets/interior/places/tent.json').keeper.slug, CFG.tent.keeper);
});

// ---- 자리: 섬 생성기 그대로 ----
import { generateIsland, createIslandApi, lotsOf, BUILDING_KINDS } from '../src/world/island.js';
import { carveFestival } from '../src/world/festival.js';
import * as C from '../src/core/constants.js';
import { nativeFruit as nativeFruitOf } from '../src/data/economy.js';
import * as itemsMod from '../src/data/items.js';

test('건물 자리: 달빛 가게(광장 북쪽 언덕) · 새벽 천막(남동쪽 숲)이 지금 섬 지도에서 서로 안 겹치게, 다른 건물 문 앞을 막지 않고 문 앞이 열려 있다', () => {
  const spec = slug => json(`assets/env/specs/${slug}.json`);
  const layout = json('assets/island/layout.json');
  // 게임과 같은 섬 (world/index.js 와 같은 인자 — 주민 · 특산 과일까지)
  const fruitId = nativeFruitOf(layout.seed), fruit = fruitId ? (itemsMod.get(fruitId)?.variant ?? fruitId.split('.')[1]) : null;
  const gen = generateIsland(layout.seed, { ...C.ISLAND, villagers: C.VILLAGERS, nativeFruit: fruit, layout, lots: lotsOf(Object.fromEntries(BUILDING_KINDS.map(k => [k, spec(k)]))) });
  carveFestival(gen, { config: json('assets/festival/config.json'), specs: { 'festival-stage': spec('festival-stage') } });
  const isl = createIslandApi(gen);
  const at = new Map(gen.objects.map(o => [`${o.tx},${o.tz}`, o.kind]));
  const doors = R.doorsOf(gen.places);
  const land = (tx, tz) => !['water', 'sea', 'cliff', 'ramp'].includes(isl.tileAt(tx, tz));
  const used = new Set();
  const floor = (tx, tz) => isl.tileAt(tx, tz) === 'grass' && !used.has(`${tx},${tz}`) && (!at.has(`${tx},${tz}`) || R.SOFT_KINDS.has(at.get(`${tx},${tz}`))) && !R.nearDoor(doors, isl.toWorld(tx, tz));
  const soft = (tx, tz) => !at.has(`${tx},${tz}`) || R.SOFT_KINDS.has(at.get(`${tx},${tz}`));
  const clear = (tx, tz) => land(tx, tz) && soft(tx, tz) && !used.has(`${tx},${tz}`);
  const opts = { isOpen: land, isClear: clear, levelAt: (tx, tz) => isl.levelAt(tx, tz), toTile: isl.toTile, toWorld: isl.toWorld, reach: 18 };
  const plaza = gen.places.plaza, [ox, oz] = CFG.shop.offset;
  const shop = R.buildingSpot({ x: plaza.x + ox, z: plaza.z + oz }, spec('night-shop').world.lot, { ...opts, isFree: floor });
  assert.ok(shop, '달빛 가게 자리');
  assert.equal(shop.level, 1, '언덕 위');
  for (let tz = shop.tz - 1; tz <= shop.tz + shop.fd + 1; tz++) for (let tx = shop.tx - 1; tx <= shop.tx + shop.fw; tx++) used.add(`${tx},${tz}`);
  const far = (tx, tz) => { const w = isl.toWorld(tx, tz); return Math.hypot(w.x - shop.x, w.z - shop.z) > 6; };   // index.js FAR
  const tent = R.buildingSpot({ x: gen.w * 0.29, z: gen.h * 0.26 }, spec('dawn-tent').world.lot, { ...opts, isFree: (tx, tz) => floor(tx, tz) && far(tx, tz) });
  assert.ok(tent, '천막 자리');
  assert.ok(tent.x > 0 && tent.z > 0, '천막은 섬 남동쪽');
  for (const s of [shop, tent]) {
    assert.ok(doors.every(d => Math.hypot(d.x - s.x, d.z - s.z) > 3), '다른 건물 문 앞을 막지 않음');
    const d = isl.toTile(s.door.x - 0.01, s.door.z);
    assert.ok(isl.isWalkableTile(d.tx, d.tz), '문 앞 칸을 걸을 수 있다');
  }
});

// ---- P54 밤 특별 상점 (D165–D169): 미술품 · 여우 상인 · 이상한 천막 · 운세 부스 · 선물 상자 ----
const dayAt = d => new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10);

test('P54 설정: 운세 부스 20–3시(새벽 천막 앞) · 여우 상인·이상한 천막은 오는 밤만 · 선물 상자 · 대사 · 밤 묶음', () => {
  assert.deepEqual(CFG.fortune.hours, [20, 27]);
  assert.equal(CFG.fortune.hours[1], CFG.tent.hours[0], '운세 부스가 닫을 때 여명이 새벽 천막으로 옮겨 간다');
  assert.equal(CFG.fortune.keeper, CFG.tent.keeper, '부스 점쟁이 = 새벽 천막 여명 (CH-15)');
  assert.equal(CFG.fox.keeper, 'salang');
  assert.equal(CFG.odd.keeper, null, '이상한 천막은 주인 없음');
  for (const c of [CFG.fox, CFG.odd]) assert.ok(c.chance > 0 && c.chance < 1 && c.guarantee >= 3 && c.hours[1] <= 29, c.id);
  for (const id of [...CFG.fox.stock, ...CFG.odd.stock, ...CFG.fortune.stock, ...CFG.gift.items]) assert.ok(itemsMod.get(id), `없는 아이템 ${id}`);
  assert.ok(CFG.lines.salang.real.length && CFG.lines.salang.fake.length && CFG.lines.salang.first.length, '여우 감정 대사');
  assert.ok(CFG.lines.yeomyeong.firstBooth.length, '여명 부스 첫 대사');
  for (const s of ['odd-tent', 'fox-shop', 'fortune-booth', 'gift-box']) assert.ok(CFG.assets.env.includes(s) && existsSync(resolve(root, `assets/env/specs/${s}.json`)), `밤 묶음 env ${s}`);
  assert.ok(CFG.assets.characters.includes('salang') && existsSync(resolve(root, 'assets/specs/salang.json')));
});

test('P54 미술품: 진품 16 (그림 10 · 조각 6) · 가품 8 은 list 밖 · 박물관은 진품만 받는다', async () => {
  const art = itemsMod.list('art');
  assert.equal(art.length, 16);
  assert.deepEqual(art.map(a => a.code), Array.from({ length: 16 }, (_, i) => `IC-AR-${String(i + 1).padStart(2, '0')}`));
  assert.equal(art.filter(a => a.artKind === 'painting').length, 10);
  const fakes = itemsMod.ITEMS.filter(it => it.fake);
  assert.equal(fakes.length, 8);
  for (const f of fakes) {
    const g = itemsMod.get(f.genuine);
    assert.ok(g && g.name === f.name && f.category === 'art' && f.tell, `${f.id}: 이름은 진품과 같고 차이(tell)가 있다`);
    assert.ok(f.price < g.price && f.buy === g.buy, `${f.id}: 파는 값만 싸다`);
    assert.notEqual(f.icon, g.icon, `${f.id}: 아이콘이 다르다 (색 변형)`);
  }
  assert.ok(itemsMod.COLLECTIBLE.includes('art'));
  const { createMuseum } = await import('../src/data/museum.js');
  const m = createMuseum({});
  assert.equal(m.donate('art.sea-morning-fake'), false, '가품은 안 받음');
  assert.equal(m.donate('art.sea-morning'), true);
  assert.equal(m.donate('art.sea-morning'), false, '같은 것은 한 번만');
  assert.deepEqual(m.progress().art, [1, 16]);
});

test('P54 서는 날 · 진열 · 선물 상자: 같은 날엔 늘 같고, 여우는 첫 밤 꼭 · 며칠 안 오면 꼭', () => {
  const works = itemsMod.list('art').map(a => ({ id: a.id, fake: itemsMod.get(`${a.id}-fake`) ? `${a.id}-fake` : null }));
  assert.equal(R.visitsToday('2027-05-15', 7, CFG.fox, {}), true, '처음 (열린 첫날 밤)');
  assert.equal(R.visitsToday('2027-05-15', 7, CFG.odd, {}), false, '천막은 기준 날(since)이 없으면 오지 않는다');
  assert.equal(R.visitsToday('2027-05-20', 7, CFG.fox, { last: '2027-05-14' }), true, '6일 넘게 안 옴 → 꼭');
  assert.equal(R.visitsToday('2027-05-20', 7, CFG.odd, { since: '2027-05-13' }), true, '열린 지 7일 → 꼭');
  let days = 0;
  for (let d = 1; d < 401; d++) days += R.visitsToday(dayAt(d), 7, CFG.fox, { last: dayAt(d - 1) }) ? 1 : 0;
  assert.ok(days > 80 && days < 220, `여우 오는 날 ${days}/400 (35%)`);
  const a = R.foxStock(works, '2027-05-15', 7, CFG.fox), b = R.foxStock(works, '2027-05-15', 7, CFG.fox);
  assert.deepEqual(a, b, '같은 날 같은 진열');
  assert.ok(a.length >= 2 && a.length <= 3);
  assert.equal(new Set(a.map(id => id.replace(/-fake$/, ''))).size, a.length, '같은 작품 둘 없음');
  let fakes = 0, all = 0, gifts = 0, giftArt = 0;
  const odd = { art: 0, furniture: 0 };
  for (let d = 0; d < 300; d++) {
    for (const id of R.foxStock(works, dayAt(d), 7, CFG.fox)) { all++; if (itemsMod.get(id)?.fake) fakes++; assert.ok(itemsMod.get(id), id); }
    const o = R.oddStock(works, dayAt(d), 7, CFG.odd);
    odd[o.group]++;
    assert.ok(itemsMod.get(o.id), o.id);
    const g = R.giftPlan(works, dayAt(d), 7, CFG.gift);
    if (!g.today) continue;
    gifts++;
    if (g.contents.kind === 'art') giftArt++;
    else if (g.contents.kind === 'item') assert.ok(itemsMod.get(g.contents.id));
    else assert.ok(g.contents.n >= CFG.gift.acorns[0] && g.contents.n <= CFG.gift.acorns[1]);
  }
  assert.ok(fakes > all * 0.1 && fakes < all * 0.45, `여우 가품 ${fakes}/${all}`);
  assert.ok(odd.art > odd.furniture, `이상한 천막 미술품 ${odd.art} · 궤짝 ${odd.furniture}`);
  assert.ok(gifts > 100 && gifts < 200 && giftArt > 10, `선물 상자 ${gifts}/300 · 미술품 ${giftArt}`);
});

test('P54 건물 자리: 운세 부스(광장 남서쪽) · 여우 상인(서쪽) · 이상한 천막(동쪽, 모래밭도)이 지금 섬에서 서로·달빛 가게와 안 겹치고 문 앞이 열려 있다', () => {
  const spec = slug => json(`assets/env/specs/${slug}.json`);
  const layout = json('assets/island/layout.json');
  const fruitId = nativeFruitOf(layout.seed), fruit = fruitId ? (itemsMod.get(fruitId)?.variant ?? fruitId.split('.')[1]) : null;
  const gen = generateIsland(layout.seed, { ...C.ISLAND, villagers: C.VILLAGERS, nativeFruit: fruit, layout, lots: lotsOf(Object.fromEntries(BUILDING_KINDS.map(k => [k, spec(k)]))) });
  carveFestival(gen, { config: json('assets/festival/config.json'), specs: { 'festival-stage': spec('festival-stage') } });
  const isl = createIslandApi(gen);
  const at = new Map(gen.objects.map(o => [`${o.tx},${o.tz}`, o.kind]));
  const doors = R.doorsOf(gen.places);
  const land = (tx, tz) => !['water', 'sea', 'cliff', 'ramp'].includes(isl.tileAt(tx, tz));
  const soft = (tx, tz) => !at.has(`${tx},${tz}`) || R.SOFT_KINDS.has(at.get(`${tx},${tz}`));
  const spots = [];
  const floorOf = (grounds = ['grass']) => (tx, tz) => { const w = isl.toWorld(tx, tz); return grounds.includes(isl.tileAt(tx, tz)) && soft(tx, tz) && !R.nearDoor(doors, w) && spots.every(s => Math.hypot(w.x - s.x, w.z - s.z) > 6); };
  const opts = { isOpen: land, isClear: (tx, tz) => land(tx, tz) && soft(tx, tz), levelAt: (tx, tz) => isl.levelAt(tx, tz), toTile: isl.toTile, toWorld: isl.toWorld, reach: 30 };
  const plaza = gen.places.plaza;
  const plan = [
    ['moonshop', { x: plaza.x + CFG.shop.offset[0], z: plaza.z + CFG.shop.offset[1] }, 'night-shop'],
    ['fortune', { x: plaza.x + CFG.fortune.offset[0], z: plaza.z + CFG.fortune.offset[1] }, CFG.fortune.building, CFG.fortune.ground],
    ['foxshop', { x: gen.w * CFG.fox.spot[0], z: gen.h * CFG.fox.spot[1] }, CFG.fox.building, CFG.fox.ground],
    ['oddtent', { x: gen.w * CFG.odd.spot[0], z: gen.h * CFG.odd.spot[1] }, CFG.odd.building, CFG.odd.ground],
  ];
  for (const [kind, anchor, b, grounds] of plan) {
    const s = R.buildingSpot(anchor, spec(b).world.lot, { ...opts, isFree: floorOf(grounds) });
    assert.ok(s, `${kind} 자리`);
    assert.ok(doors.every(d => Math.hypot(d.x - s.x, d.z - s.z) > 3), `${kind}: 다른 건물 문 앞을 막지 않음`);
    const d = isl.toTile(s.door.x - 0.01, s.door.z);
    assert.ok(isl.isWalkableTile(d.tx, d.tz), `${kind}: 문 앞 칸을 걸을 수 있다`);
    spots.push(s);
  }
  assert.ok(spots[2].x < 0, `여우 상인은 섬 서쪽 (${spots[2].x.toFixed(1)})`);
  assert.ok(spots[3].x > 0, `이상한 천막은 섬 동쪽 (${spots[3].x.toFixed(1)})`);
});

test('P54 실내: 운세 부스 RM-20 · 여우 상인 RM-18 · 이상한 천막 RM-19 — 주인·진열 자리', () => {
  const fox = json('assets/interior/places/foxshop.json'), odd = json('assets/interior/places/oddtent.json'), fort = json('assets/interior/places/fortune.json');
  assert.deepEqual([fox.id, odd.id, fort.id], ['RM-18', 'RM-19', 'RM-20']);
  assert.equal(fox.keeper.slug, CFG.fox.keeper);
  assert.equal(fort.keeper.slug, CFG.fortune.keeper);
  assert.equal(odd.keeper, undefined);
  assert.equal(fox.stock.filter(r => r.group === 'art').reduce((n, r) => n + r.count, 0), CFG.fox.artCount[1], '받침 = 미술품 많을 때 수');
  assert.ok(odd.stock.some(r => r.group === 'art') && odd.stock.some(r => r.group === 'furniture'));
});

// ── B-11 야시장 노점 자리 ↔ 축제 부스 (손 점검 대신 자리 계산을 섬 생성기로) ──
import { resolveLayout } from '../src/world/island.js';
import { overlaps } from '../src/world/festival.js';

test('B-11: 야시장 노점은 축제 부스·무대·모닥불·아치와 안 겹친다 (부스 열림 없음 · 일부 · 모두)', () => {
  const spec = slug => json(`assets/env/specs/${slug}.json`);
  const festCfg = json('assets/festival/config.json'), layout = json('assets/island/layout.json');
  const lots = lotsOf(Object.fromEntries(BUILDING_KINDS.map(k => [k, spec(k)])));
  const ids = festCfg.booths.list.map(b => b.id);
  const stalls = CFG.market.stalls;
  for (const seed of [layout.seed, 12345, 777]) {
    for (const opened of [new Set(), new Set(['FB-04']), new Set(ids)]) {
      const gen = generateIsland(seed, { lots, layout: resolveLayout(layout) });
      const F = carveFestival(gen, { opened, config: festCfg, specs: { 'festival-stage': spec('festival-stage') } });
      const I = createIslandApi(gen);
      const taken = new Set(gen.objects.filter(o => o.kind !== 'festival-floor').map(o => `${o.tx},${o.tz}`));
      const ok = (tx, tz) => ['plaza', 'grass', 'path'].includes(I.tileAt(tx, tz)) && I.isWalkableTile(tx, tz) && !taken.has(`${tx},${tz}`);
      const spots = R.marketPlacement(F, stalls, opened, { cellOk: ok, toTile: I.toTile });
      const tag = `seed ${seed} 열림 ${[...opened].join(',') || '없음'}`;
      assert.equal(spots.filter(Boolean).length, stalls.length, `노점 셋 모두 자리 (${tag})`);
      const blocks = R.festivalFootprints(F);
      spots.forEach((p, i) => {
        const b = F.booths.find(b => b.slug === stalls[i].kind);
        if (opened.has(b.id)) {
          assert.ok(p.reuse && p.x === b.x && p.z === b.z, `열린 ${b.id} 부스를 노점으로 (${tag})`);
          return;
        }
        assert.equal(p.reuse, false);
        assert.ok(!blocks.some(B => overlaps(R.stallFootprint(p), B, 0)), `${stalls[i].id} 노점이 축제 물건과 겹침 (${tag}: ${(p.x - F.center.x).toFixed(1)}, ${(p.z - F.center.z).toFixed(1)})`);
        const ft = I.toTile(p.front.x, p.front.z);
        assert.ok(ok(ft.tx, ft.tz), '노점 앞 손님 칸이 비어 있다');
      });
      for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) if (!(spots[i].reuse && spots[j].reuse)) assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) >= R.STALL_APART - 1e-6, `노점끼리 떨어짐 — 부스 둘을 그대로 쓸 때는 부스 간격 (${tag})`);
      // 예전 첫 자리(북쪽 4.2칸)는 무대와 겹친다 → 이제 안 고른다
      assert.ok(overlaps(R.stallFootprint({ x: F.center.x, z: F.center.z - 4.2, rot: 0 }), blocks[F.booths.length], 0), '북쪽 4.2칸은 무대 자리');
    }
  }
  // 등불 줄은 가까운 노점 짝 사이에만 (광장 건너편끼리 가운데 모닥불에 안 걸리게)
  assert.equal(R.lanternSpots([{ x: 0, z: 0 }, { x: 12, z: 0 }]).length, 0);
  assert.equal(R.lanternSpots([{ x: 0, z: 0 }, { x: 3.4, z: 0 }]).length, 1);
});
