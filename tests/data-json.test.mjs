// PLAN 65 ① data-json: 예전 src/data/*-items.js 에 박혀 있던 표가 assets/data/furniture-sets.json · item-sets.json 에서 오는지,
// 웹 빌드·편집기 게시 목록·요소 편집기가 그 파일을 아는지 (노트 docs/notes/data-json.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TABLE_FILES, FURNITURE_SETS as F, ITEM_SETS as S, furnRows } from '../src/data/tables.js';
import * as items from '../src/data/items.js';
import { DECOR_FURN, FAVOR_FURN, OUTDOOR } from '../src/data/decor-items.js';
import { SEASON_FURN } from '../src/data/seasonal-items.js';
import { EVENT_GOODS } from '../src/data/event-items.js';
import { HABITAT_POOLS } from '../src/data/spawns.js';
import { planWeb } from '../tools/build-web.mjs';
import { ELEM_FILES, elemTarget, plan } from '../tools/apply-edits.mjs';
import { SHEETS } from '../elem-editor/sheets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(`${ROOT}/${p}`, 'utf8');
const json = p => JSON.parse(read(p));
const NEW = ['assets/data/furniture-sets.json', 'assets/data/item-sets.json'];
const SETS = ['festival', 'event', 'decor', 'favor', 'night', 'daily', 'album', 'contest', 'seasonal', 'story', 'visit', 'keepsake'];

test('data-json: 표 파일이 있고 tables.js 가 모두 읽는다', () => {
  for (const f of NEW) assert.ok(TABLE_FILES.includes(f) && existsSync(`${ROOT}/${f}`), f);
  for (const k of SETS) assert.ok(Array.isArray(F[k]) && F[k].length, `가구 묶음 ${k}`);
  for (const k of ['catalog', 'spawns', 'festival', 'event', 'night', 'dailyStars', 'daily', 'recipeNote', 'art', 'sea', 'offshore', 'seasons']) assert.ok(S[k], `아이템 칸 ${k}`);
});

test('data-json: 가구 줄 = 예전 표 모양, 아이템 사전에 그대로 들어간다', () => {
  const seen = new Set();
  for (const k of SETS) for (const r of F[k]) {
    assert.ok(/^[a-z0-9-]+$/.test(r.slug) && !seen.has(r.slug), `${k}: slug ${r.slug}`);
    seen.add(r.slug);
    for (const c of ['name', 'size', 'from', 'emoji', 'source']) assert.equal(typeof r[c], 'string', `${r.slug}.${c}`);
    assert.ok(Number.isInteger(r.price) && Number.isInteger(r.buy ?? 0), `${r.slug} 값`);
    if (k !== 'festival') assert.match(r.id, /^FU-\d+$/, `${r.slug} 보드 ID`);
    const it = items.get(`furn.${r.slug}`);
    assert.ok(it, `furn.${r.slug} 아이템`);
    assert.equal(it.name, r.name); assert.equal(it.price, r.price); assert.equal(it.from, r.from); assert.equal(it.source, r.source);
    if (r.id) assert.equal(it.code, r.id);
    assert.equal(!!it.outdoor, OUTDOOR.has(r.slug));
  }
  assert.deepEqual(furnRows('decor'), DECOR_FURN);
  assert.equal(DECOR_FURN[0].length, 9);
  assert.equal(SEASON_FURN[0].length, 10, '계절 가구 줄 끝 = 계절');
  assert.ok(FAVOR_FURN.some(r => r[0] === 'star-telescope') && OUTDOOR.has('star-telescope') && !OUTDOOR.has('paint-easel'));
  for (const s of F.outdoor) assert.ok(items.get(`furn.${s}`)?.outdoor, `밖에 놓는 가구 ${s}`);
});

test('data-json: 아이템 줄·분류·서식지가 게임 칸으로 이어진다', () => {
  for (const r of S.festival) assert.equal(items.get(`festival.${r.slug}`)?.code, r.code);
  for (const r of S.event) assert.equal(items.get(`event.${r.slug}`)?.event, r.event);
  assert.ok(EVENT_GOODS.some(r => r[7]?.model === 'mushroom'), '색 변형 줄은 끝에 { model, variant }');
  for (const r of S.night) assert.equal(items.get(`night.${r.slug}`)?.buy, r.buy);
  for (const r of S.dailyStars) assert.equal(items.get(`mat.${r.slug}`)?.variant ?? r.variant, r.variant);
  assert.equal(items.get(S.recipeNote.id)?.code, S.recipeNote.code);
  for (const [k, c] of Object.entries(S.catalog.extraCategories)) assert.ok(items.CATEGORIES.includes(c.key) && items.CATEGORY_NAMES[c.key] === c.name, k);
  for (const c of S.catalog.categories) assert.ok(items.CATEGORY_NAMES[c], c);
  assert.deepEqual(HABITAT_POOLS, S.spawns.habitatPools);
  for (const slug of Object.keys(S.art.museumTell)) assert.equal(items.get(`art.${slug}-fake`)?.museumTell, S.art.museumTell[slug]);
});

test('data-json: src/data 의 *-items.js 에는 값 줄이 남지 않았다 (표는 JSON)', () => {
  for (const f of readdirSync(`${ROOT}/src/data`).filter(f => f.endsWith('-items.js'))) {
    const src = read(`src/data/${f}`);
    assert.ok(!/^\s*\['[a-z0-9-]+', '/m.test(src), `${f}: 코드에 박힌 표 줄`);
  }
});

test('data-json: 웹 빌드가 새 표를 처음 받는 묶음에 넣는다', () => {
  const web = planWeb();
  const boot = web.packs.filter(p => p.boot).flatMap(p => p.files.map(f => f.path));
  for (const f of TABLE_FILES) assert.ok(boot.includes(f), `boot 묶음에 없음: ${f}`);
});

test('data-json: tables.js 를 싣는 편집기 게시 목록은 표 파일도 모두 담는다', () => {
  const lists = ['assets/story/editor-files.json', 'assets/villagers/editor-files.json', 'assets/style/editor-files.json', 'assets/ui/editor-files.json', 'elem-editor/files.json']
    .filter(f => existsSync(`${ROOT}/${f}`)).map(f => [f, json(f)]);
  let n = 0;
  for (const [f, L] of lists) {
    const all = [...(L.files ?? []), ...(L.modules ?? []), ...(L.assets ?? [])];
    if (!all.includes('src/data/tables.js')) continue;
    n++;
    for (const t of TABLE_FILES) assert.ok(all.includes(t), `${f}: ${t} 가 없다 (게시본에서 404)`);
  }
  assert.ok(n >= 2, '스토리·캐릭터 편집기');
  const E = json('elem-editor/files.json');
  for (const t of NEW) assert.ok(E.assets.includes(t), `요소 편집기: ${t}`);
});

test('data-json: 요소 편집기가 새 표를 열고 "요소 반영" 이 고칠 수 있다', () => {
  assert.equal(ELEM_FILES.furnsets, NEW[0]);
  assert.equal(ELEM_FILES.itemsets, NEW[1]);
  const files = { furnsets: F, itemsets: S };
  const more = SHEETS.filter(s => s.group === 'more');
  assert.ok(more.length >= 6);
  const covered = new Set();
  for (const s of more) for (const sec of [s.section, s.extra?.section].filter(Boolean)) {
    assert.ok(Array.isArray(files[s.file]?.[sec]), `${s.id}: ${s.file}/${sec}`);
    if (s.file === 'furnsets') covered.add(sec);
  }
  for (const k of SETS) assert.ok(covered.has(k), `가구 묶음 ${k} 를 보여 주는 표`);
  assert.equal(elemTarget('furnsets/night/moon-lamp/price').file, NEW[0]);
  const p = plan('elem', { 'furnsets/night/moon-lamp/buy': 1700, 'itemsets/festival/pie/price': 420 });
  assert.deepEqual(p.errors, []);
  assert.equal(p.files.furnsets.after.night.find(r => r.slug === 'moon-lamp').buy, 1700);
  assert.equal(p.files.itemsets.after.festival.find(r => r.slug === 'pie').price, 420);
});

test('data-json 다음 할 일: 가방·지갑·자동 저장 숫자와 가구 특수 칸도 JSON 에서 온다', async () => {
  const { RULES } = await import('../src/data/tables.js');
  const { SLOTS } = await import('../src/data/inventory.js');
  const { WALLET_MAX } = await import('../src/data/wallet.js');
  const D = await import('../src/data/index.js');
  assert.equal(SLOTS, RULES.limits.inventorySlots);
  assert.equal(WALLET_MAX, RULES.limits.walletMax);
  assert.equal(D.AUTOSAVE_GAME_MINUTES, RULES.limits.autosave.gameMinutes);
  assert.equal(items.get('furn.radio').plays, 'bgm');
  assert.equal(items.get('furn.fish-tank').holds, 'fish');
  assert.equal(items.get('furn.bug-case').holds, 'bug');
  const T = json('assets/data/items.json');
  for (const f of T.furniture.filter(f => f.plays || f.holds)) assert.ok(items.get(`furn.${f.slug}`)[f.plays ? 'plays' : 'holds'], f.slug);
  for (const id of ['names', 'limits']) assert.ok(SHEETS.some(s => s.id === id && s.object), `요소 편집기 표 ${id}`);
});
