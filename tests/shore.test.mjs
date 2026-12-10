// B-35 물가 비탈: 바다 칸으로 걸어 들어가면 칸 경계가 아니라 부드러운 해안선의 물가 선 바로 앞에서 멈춘다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateIsland, createIslandApi, lotsOf, BUILDING_KINDS, KIND, WATER_TOP, SHORE_MARGIN } from '../src/world/island.js';
import { coastField, waterlineD, apronY } from '../src/world/coastfield.js';
import { createCollision } from '../src/world/collision.js';
import { ISLAND, VILLAGERS } from '../src/core/constants.js';

const SEA_Y = WATER_TOP - 0.02;   // terrain.js 바다 판 높이와 같은 값
const lots = lotsOf(Object.fromEntries(BUILDING_KINDS.map(k => [k, JSON.parse(readFileSync(new URL(`../assets/env/specs/${k}.json`, import.meta.url), 'utf8'))])));

function setup(seed, shore = true) {
  const gen = generateIsland(seed, { ...ISLAND, villagers: VILLAGERS, lots });
  const api = createIslandApi(gen);
  const field = coastField(gen), wl = waterlineD(SEA_Y);
  if (shore) api.setShore((x, z) => field.at(x, z), wl, apronY);
  return { gen, api, field, wl, col: createCollision(api) };
}

/** 남쪽이 곧은 바닷가인 낮은 모래 칸 (아래 두 줄 세 칸이 모두 바다) */
function beachTiles(gen, n = 6) {
  const { w, h, kind: K, level: L, flags: F } = gen, out = [];
  const sea = (x, z) => x >= 0 && z >= 0 && x < w && z < h ? K[z * w + x] === KIND.SEA && !F[z * w + x] : z >= h;
  for (let tz = 1; tz < h && out.length < n; tz++) for (let tx = 1; tx < w - 1 && out.length < n; tx++) {
    const i = tz * w + tx;
    if (K[i] !== KIND.SAND || L[i] || F[i]) continue;
    if (![-1, 0, 1].every(d => sea(tx + d, tz + 1) && sea(tx + d, tz + 2))) continue;
    if (![-1, 1].every(d => K[i + d] === KIND.SAND && !L[i + d])) continue;
    out.push({ tx, tz });
  }
  return out;
}

function walkSouth(col, api, tx, tz) {
  let p = api.toWorld(tx, tz);
  for (let k = 0; k < 60; k++) p = col.move(p.x, p.z, p.x, p.z + 0.1, 0.28);
  return p;
}

test('B-35: 바닷가 모래에서 남쪽으로 걸으면 물가 선 바로 앞까지 간다', () => {
  for (const seed of [12345, 777, 2026]) {
    const { gen, api, field, wl, col } = setup(seed);
    const tiles = beachTiles(gen);
    assert.ok(tiles.length >= 2, `바닷가 칸이 있다 (seed ${seed})`);
    for (const { tx, tz } of tiles) {
      const p = walkSouth(col, api, tx, tz);
      const d = field.at(p.x, p.z);
      assert.ok(d <= wl - SHORE_MARGIN + 1e-6, `물가 선을 넘지 않는다 (seed ${seed} ${tx},${tz}: ${d.toFixed(3)} > ${wl.toFixed(3)})`);
      assert.ok(d >= wl - SHORE_MARGIN - 0.15, `물가 선 0.15칸 안까지 온다 (seed ${seed} ${tx},${tz}: ${d.toFixed(3)} / ${wl.toFixed(3)})`);
      assert.equal(api.toTile(p.x, p.z).tz, tz + 1, '바다 칸 안으로 들어가 있다');
      const y = api.heightAt(p.x, p.z);
      assert.ok(y < 0 && y > SEA_Y, `모래 비탈 높이 (${y.toFixed(3)})`);
      assert.ok(api.standAt(p.x, p.z) && !api.standAt(p.x, p.z + 0.6), '그 너머는 설 수 없다');
    }
  }
});

test('B-35: 물가 비탈을 끄면 예전처럼 땅 칸 안에서 멈춘다 · 깊은 바다 높이는 그대로', () => {
  const { gen, api, col } = setup(12345, false);
  const [{ tx, tz }] = beachTiles(gen, 1);
  const p = walkSouth(col, api, tx, tz);
  assert.equal(api.toTile(p.x, p.z).tz, tz, '땅 칸 안');
  const on = setup(12345);
  const far = on.api.toWorld(tx, tz + 2);
  assert.equal(on.api.heightAt(far.x, far.z), WATER_TOP, '물가 선 너머는 물 높이');
  assert.equal(on.api.shoreAt(far.x, far.z), false);
});

test('B-35: 물가 비탈에서 다시 뭍으로 돌아오고 옆으로 미끄러진다', () => {
  const { gen, api, field, wl, col } = setup(2026);
  const [{ tx, tz }] = beachTiles(gen, 1);
  let p = walkSouth(col, api, tx, tz);
  // 물가를 따라 옆으로 (바다 쪽으로 비스듬히 밀어도 물가 선을 따라 미끄러진다)
  for (let k = 0; k < 8; k++) p = col.move(p.x, p.z, p.x + 0.1, p.z + 0.05, 0.28);
  assert.ok(field.at(p.x, p.z) <= wl - SHORE_MARGIN + 1e-6);
  const back = api.toWorld(tx, tz);
  for (let k = 0; k < 40; k++) p = col.move(p.x, p.z, p.x, p.z - 0.1, 0.28);
  assert.ok(p.z < back.z, '뭍으로 돌아왔다');
  assert.ok(api.isWalkableTile(api.toTile(p.x, p.z).tx, api.toTile(p.x, p.z).tz));
});

test('B-35: 부두 위에서는 옆 물가 비탈로 내려가지 않는다', () => {
  const { gen, api, col } = setup(12345);
  const d = gen.dock;
  if (!d) return;
  const { w, flags: F } = gen;
  const dockTiles = [];
  for (let tz = d.tz; tz < d.tz + 6; tz++) for (let tx = d.tx - 2; tx <= d.tx + 2; tx++) if (F[tz * w + tx] & 2) dockTiles.push({ tx, tz });
  for (const t of dockTiles) {
    for (const dir of [-1, 1]) {
      let p = api.toWorld(t.tx, t.tz);
      for (let k = 0; k < 30; k++) p = col.move(p.x, p.z, p.x + dir * 0.1, p.z, 0.28);
      const q = api.toTile(p.x, p.z);
      assert.ok(api.isWalkableTile(q.tx, q.tz), `부두 칸 밖으로 안 나간다 (${t.tx},${t.tz} → ${q.tx},${q.tz})`);
    }
  }
});
