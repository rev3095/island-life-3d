// 셰이더 값 이름 표 (PLAN 65 ⑤): assets/style/unity-map.json 이 PARAMS·SKY_PARAMS·GLSL uniform·재질 이름 표와 맞는지,
// docs/SHADERS.md 「Unity 값 이름 표」에 모든 값이 있는지. Unity 가져오기(unity/Editor/PogeunStyleImporter.cs)가 이 파일을 읽는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARAMS, SKY_PARAMS } from '../src/render/presets.js';

const ROOT = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, ROOT), 'utf8');
const map = JSON.parse(read('assets/style/unity-map.json'));
const rows = [...map.params, ...map.sky];

test('unity-map: 모든 PARAMS·SKY_PARAMS 값이 표에 한 번씩 (+ cloudSpeed)', () => {
  assert.deepEqual(map.params.map(r => r.key), PARAMS.map(p => p.key), 'params 는 PARAMS 와 같은 차례');
  const sky = new Set([...SKY_PARAMS.map(p => p.key), 'cloudSpeed']);
  assert.deepEqual(new Set(map.sky.map(r => r.key)), sky);
  assert.equal(map.sky.length, sky.size, 'sky 값이 겹치지 않는다');
});

test('unity-map: Unity 이름은 겹치지 않고, 재질·하늘 값은 _ 로 시작하는 셰이더 속성 이름', () => {
  const names = rows.map(r => r.unity);
  assert.equal(new Set(names).size, names.length, 'unity 이름이 겹친다');
  for (const r of rows) {
    assert.ok(map.kinds[r.kind], `${r.key}: 모르는 kind ${r.kind}`);
    assert.ok(map.where[r.where], `${r.key}: 모르는 where ${r.where}`);
    if (r.where !== 'post') assert.match(r.unity, /^_[A-Z][A-Za-z]+$/, `${r.key}: ${r.unity}`);
    if (r.kind === 'Enum') assert.deepEqual(r.values, PARAMS.find(p => p.key === r.key).options.map(([k]) => k));
  }
});

test('unity-map: 적힌 GLSL uniform 이 실제로 있다 (materials.js look · sky/dome.js)', () => {
  const lookSrc = read('src/core/materials.js').match(/export const look = \{([\s\S]*?)\n\};/)[1];
  const domeSrc = read('src/sky/dome.js');
  for (const r of rows) {
    if (!r.glsl || !/^u[A-Z]\w*$/.test(r.glsl)) continue;   // post 패스 이름·설명 글은 건너뜀
    const src = r.where === 'sky' ? domeSrc : lookSrc;
    assert.ok(new RegExp(`\\b${r.glsl}\\s*:`).test(src), `${r.key}: ${r.glsl} 가 ${r.where === 'sky' ? 'dome.js' : 'materials.js look'} 에 없다`);
  }
});

test('unity-map: 재질 이름 목록이 materials.js STYLE_NAMES · 외곽선 제외 · 평면 · 밤 조명과 같다', () => {
  const mat = read('src/core/materials.js');
  const names = mat.match(/export const STYLE_NAMES = \{([\s\S]*?)\n\};/)[1];
  const setOf = (src, key) => new Set([...src.match(new RegExp(`\\b${key}: new Set\\(\\[([^\\]]*)\\]`))[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
  for (const k of ['wind', 'water', 'spec', 'noAO', 'worldPaint', 'glow', 'wet', 'noSnow']) assert.deepEqual(new Set(map.materialNames[k]), setOf(names, k), k);
  const list = re => new Set([...mat.match(re)[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
  assert.deepEqual(new Set(map.materialNames.noOutline), list(/const DEFAULT_NO_OUTLINE = \[([\s\S]*?)\];/));
  assert.deepEqual(new Set(map.materialNames.flat), list(/const DEFAULT_FLAT = \[([\s\S]*?)\];/));
  const night = read('src/sky/surfaces.js').match(/const NIGHT = new Set\(\[([^\]]*)\]/)[1];
  assert.deepEqual(new Set(map.materialNames.night), new Set([...night.matchAll(/'([^']+)'/g)].map(m => m[1])), 'night = sky/surfaces.js NIGHT');
  for (const k of Object.keys(map.materialNames.unity)) assert.ok(Array.isArray(map.materialNames[k]), `unity.${k} 에 맞는 이름 목록`);
});

test('unity-map: docs/SHADERS.md 「Unity 값 이름 표」에 모든 값과 Unity 이름이 있다', () => {
  const doc = read('docs/SHADERS.md');
  const sec = doc.slice(doc.indexOf('## Unity 값 이름 표'));
  assert.ok(sec.length > 20, '절이 없다');
  for (const r of rows) {
    assert.ok(sec.includes(`\`${r.key}\``), `표에 ${r.key} 없음`);
    assert.ok(sec.includes(`\`${r.unity}\``), `표에 ${r.unity} 없음`);
  }
});
