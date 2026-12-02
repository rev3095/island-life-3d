// fest-bond-gifts 주민만의 선물: 표가 주민·가구·색 변형과 맞고, 단계에 닿은 다음 날 하루 하나씩 준다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as items from '../src/data/items.js';
import { KEEPSAKE_FURN_IDS } from '../src/data/album-items.js';
import { KEEPSAKE, KEEPSAKE_TIERS, KEEPSAKE_LINES, noteReached, dueTier, keepsakeItem, keepsakeOf, keepsakeLines, keepsakeEmotes } from '../src/gameplay/town/keepsake.js';
import { VILLAGER_FILES } from '../src/gameplay/town/files.js';

const spec = slug => JSON.parse(readFileSync(new URL(`../assets/furniture/specs/${slug}.json`, import.meta.url), 'utf8'));

test('주민 선물: 열두 주민 모두 단계마다 있는 가구 · 있는 색 변형 · 절친 가구는 겹치지 않음', () => {
  const slugs = VILLAGER_FILES.map(f => f.match(/([a-z]+)\.json$/)?.[1]).filter(Boolean);
  for (const s of Object.keys(KEEPSAKE)) assert.ok(slugs.includes(s), `${s}: 주민 파일 없음`);
  assert.equal(Object.keys(KEEPSAKE).length, 12);
  const best = new Set();
  for (const [slug, row] of Object.entries(KEEPSAKE)) {
    for (const t of KEEPSAKE_TIERS) {
      const it = keepsakeItem(slug, t);
      assert.ok(it && items.get(it.id), `${slug} ${t}: 아이템 ${it?.id}`);
      if (it.variant) assert.ok(Object.keys(spec(it.id.slice(5)).variants ?? {}).includes(it.variant), `${slug} ${t}: 변형 ${it.variant}`);
    }
    assert.ok(KEEPSAKE_FURN_IDS.includes(row.best[0]), `${slug}: 절친 선물은 새 가구`);
    best.add(row.best[0]);
  }
  assert.equal(best.size, 12);
});

test('주민 선물: 닿은 다음 날 · 하루 하나 · 낮은 단계부터 · 대화 밖에서 닿으면 바로', () => {
  const v = { friendship: 35 };
  assert.deepEqual(noteReached(v, '2027-01-01'), ['friend']);
  assert.equal(dueTier(v, '2027-01-01'), null);
  assert.equal(dueTier(v, '2027-01-02'), 'friend');
  keepsakeOf(v).got.friend = '2027-01-02';
  v.friendship = 95;   // 편지 등으로 한꺼번에
  assert.deepEqual(noteReached(v, ''), ['close', 'best']);
  assert.equal(dueTier(v, '2027-01-02'), 'close');
  keepsakeOf(v).got.close = '2027-01-02';
  assert.equal(dueTier(v, '2027-01-03'), 'best');
});

test('주민 선물: 열두 주민 모두 단계마다 자기 주는 말 · {item} 자리 · 말풍선 셋', () => {
  for (const slug of Object.keys(KEEPSAKE)) {
    const d = JSON.parse(readFileSync(new URL(`../assets/villagers/${slug}.json`, import.meta.url), 'utf8'));
    for (const t of KEEPSAKE_TIERS) {
      const pool = d.lines.keepsake?.[t];
      assert.ok(pool?.length, `${slug} ${t}: lines.keepsake 없음`);
      for (const e of pool) assert.ok([e].flat().join(' ').includes('{item}'), `${slug} ${t}: {item} 자리 없음`);
      assert.deepEqual(keepsakeLines(pool, t, () => 0), [pool[0]].flat());
      assert.equal(keepsakeEmotes(slug, t).length, 3);
    }
  }
  assert.deepEqual(keepsakeLines(undefined, 'best'), KEEPSAKE_LINES.best);
});
