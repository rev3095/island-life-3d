// 둘레 돌기 한 바퀴 (B-32): 곡면 축 uCurveDir (src/core/curve.js) · 셰이더 · 땅 고르기 · 시점 계산이 같은 식인지, 기본값은 예전과 똑같은지.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { curveAxis, curveOffset, curveDrop, wrapAngle, curveParams, CURVE_DIR_DEFAULT } from '../src/core/curve.js';
import { groundPick } from '../src/player/mouse.js';
import { lookView, clearY, LOOK, PRESETS, portraitView } from '../src/player/camera.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const norm = v => { const l = Math.hypot(v.x, v.y, v.z); return { x: v.x / l, y: v.y / l, z: v.z / l }; };
const base = (() => {
  const t = portraitView(1280 / 800), P = PRESETS, m = (a, b) => a + (b - a) * 0.15;
  return { pitch: m(P.near.pitch, P.far.pitch) + t.pitch, dist: m(P.near.dist, P.far.dist) * t.distK, curve: m(P.near.curve, P.far.curve), fov: t.fov };
})();

test('곡면 축: 기본 (0, 1) = 예전 식 k·(z − oz)² 그대로 (x 는 상관없음)', () => {
  assert.deepEqual(curveAxis(0), { x: 0, z: 1 });
  assert.deepEqual(CURVE_DIR_DEFAULT, { x: 0, z: 1 });
  for (const [x, z] of [[0, 0], [7, -12], [-30, 25.5], [100, 3]]) {
    assert.equal(curveDrop(x, z, 0.0064, 4, 2), 0.0064 * (z - 2) ** 2);
    assert.equal(curveOffset(x, z, 4, 2), z - 2);
  }
  assert.equal(curveDrop(5, 5, 0, 0, 0), 0);
});

test('곡면 축: yaw 만큼 돈 축은 그 방향 거리만 휘고, 옆으로는 평평하다', () => {
  for (const yaw of [0.3, Math.PI / 2, 2.4, Math.PI, -1.9]) {
    const a = curveAxis(yaw);
    near(Math.hypot(a.x, a.z), 1);
    // 축 방향 10칸 = 예전 남쪽 10칸과 같은 내려감
    near(curveDrop(3 + a.x * 10, 4 + a.z * 10, 0.005, 3, 4, a), 0.005 * 100);
    // 축에 직각으로는 0
    near(curveDrop(3 + a.z * 10, 4 - a.x * 10, 0.005, 3, 4, a), 0);
  }
  // 한 바퀴 돌면 처음과 같다
  const a = curveAxis(Math.PI * 2);
  near(a.x, 0); near(a.z, 1);
});

test('각 감기: −π~π, 한 바퀴 넘게 돌려도 같은 방향', () => {
  near(wrapAngle(0), 0);
  near(wrapAngle(Math.PI * 2 + 0.5), 0.5);
  near(wrapAngle(-Math.PI * 2 - 0.5), -0.5);
  near(wrapAngle(Math.PI * 3), Math.PI);
  assert.equal(wrapAngle(NaN), 0);
  for (const v of [-20, -4, 3.5, 9, 40]) { const w = wrapAngle(v); assert.ok(w > -Math.PI - 1e-12 && w <= Math.PI + 1e-12); near(Math.cos(w), Math.cos(v), 1e-9); near(Math.sin(w), Math.sin(v), 1e-9); }
});

test('curveParams: materials.curve 묶음에서 축을 읽는다 (uCurveDir 없는 예전 묶음은 기본 축)', () => {
  const old = { uCurve: { value: 0.003 }, uCurveOrigin: { value: { x: 1, y: 0, z: 2 } } };
  assert.deepEqual(curveParams(old), { k: 0.003, ox: 1, oz: 2, dir: { x: 0, z: 1 } });
  const now = { ...old, uCurveDir: { value: { x: 0.6, y: 0.8 } } };
  assert.deepEqual(curveParams(now).dir, { x: 0.6, z: 0.8 });
});

test('셰이더: 모든 곡면 패치가 같은 축 식 dot(xz − 중심, uCurveDir) 을 쓰고 기본 축은 (0, 1)', () => {
  const mat = read('src/core/materials.js');
  assert.match(mat, /uCurveDir: \{ value: new THREE\.Vector2\(0, 1\) \}/);
  assert.match(mat, /float curveDz = dot\( curvedWorld\.xz - uCurveOrigin\.xz, uCurveDir \);/);
  assert.match(mat, /uniform vec2 uCurveDir;/);
  assert.match(mat, /uCurveDir: curve\.uCurveDir/);
  for (const f of ['src/sky/precip.js', 'src/sky/surfaces.js']) {
    const s = read(f);
    assert.ok(!/\.z - uCurveOrigin\.z/.test(s), `${f}: 남북으로만 휘는 옛 식이 남아 있다`);
    assert.match(s, /uniform vec2 uCurveDir;/, f);
  }
  // CPU 쪽 판정 (그리기 칸·캐릭터·가림·말풍선)도 축을 읽는다
  for (const f of ['src/world/kit.js', 'src/render/cull.js', 'src/world/occlusion.js', 'src/gameplay/town/labels.js', 'src/player/mouse.js']) assert.match(read(f), /uCurveDir/, f);
});

test('땅 고르기: 축 기본값이면 예전 답과 똑같고, 돈 축에서도 고른 점이 보이는 땅 위에 있다', () => {
  const k = 0.0064, h = 0.3;
  const cases = [[{ x: 2, y: 8, z: 14 }, { x: 0.1, y: -0.6, z: -1 }], [{ x: -3, y: 5, z: 9 }, { x: -0.4, y: -0.3, z: -1 }], [{ x: 0, y: 12, z: 20 }, { x: 0, y: -1, z: -0.8 }]];
  for (const [o, d0] of cases) {
    const d = norm(d0);
    const old = groundPick(o, d, { h, k, fz: 1.5 });
    const now = groundPick(o, d, { h, k, fx: 9, fz: 1.5, axis: { x: 0, z: 1 } });
    assert.deepEqual(now, old);
  }
  // 카메라가 동쪽에서 서쪽을 볼 때 (yaw = 90°, 축 = 동서)
  const axis = curveAxis(Math.PI / 2), f = { x: 4, z: -2 };
  const o = { x: f.x + 12, y: 7, z: f.z + 1 }, d = norm({ x: -1, y: -0.45, z: 0.05 });
  const p = groundPick(o, d, { h, k, fx: f.x, fz: f.z, axis });
  assert.ok(p, '땅을 만난다');
  const t = (p.x - o.x) / d.x, y = o.y + d.y * t;
  near(y, h - curveDrop(p.x, p.z, k, f.x, f.z, axis), 1e-6);
});

test('시점: 한 바퀴(orbit) 를 켜면 yaw 한계·옆 곡면 줄이기가 없고, 끄면 예전과 똑같다', () => {
  const lim = (LOOK.yawMax * Math.PI) / 180;
  const off = lookView(base, 0, 2.5);
  near(off.yaw, lim);
  assert.ok(off.curve < base.curve, '끄면 옆으로 돌수록 곡면을 줄인다 (예전)');
  assert.deepEqual(lookView(base, 0.4, 0.3), lookView(base, 0.4, 0.3, { orbit: false }));
  const on = lookView(base, 0, 2.5, { orbit: true });
  near(on.yaw, 2.5);
  near(on.curve, base.curve);
  near(lookView(base, 0, Math.PI * 2 + 1, { orbit: true }).yaw, 1);
  // 올려다보기·내려다보기는 한 바퀴와 상관없이 같은 높이각
  for (const t of [-1, -0.3, 0, 0.5, 1]) near(lookView(base, t, 0, { orbit: true }).elev, lookView(base, t, 0).elev);
});

test('땅 위로 올리기: 축 기본값이면 예전과 같고, 돈 축에서는 그 방향 곡면을 본다', () => {
  const pivot = { x: 0, y: 1, z: 0 }, cam = { x: 0, y: 1.3, z: 9 }, hill = () => 1.2;
  assert.equal(clearY(pivot, cam, hill, { k: 0.004, fz: 0 }), clearY(pivot, cam, hill, { k: 0.004, fx: 0, fz: 0, axis: { x: 0, z: 1 } }));
  // 카메라가 동쪽(+x) 에 있을 때: 축을 동서로 돌리면 남북 축일 때보다 덜 올린다 (먼 땅이 곡면으로 내려가 보여서)
  const east = { x: 9, y: 1.3, z: 0 };
  const flat = clearY(pivot, east, hill, { k: 0.004, fz: 0 });
  const turned = clearY(pivot, east, hill, { k: 0.004, fx: 0, fz: 0, axis: curveAxis(Math.PI / 2) });
  assert.ok(turned < flat, `${turned} < ${flat}`);
});

test('입력: , . 둘레 돌기 키는 다른 키와 겹치지 않고, 섬폰 설정 스위치와 문구 키가 있다', () => {
  const input = read('src/core/input.js');
  const keysOf = name => [...new RegExp(`const ${name} = \\{([^}]*)\\}`).exec(input)[1].matchAll(/(\w+):/g)].map(m => m[1]);
  const orbit = keysOf('ORBIT_KEYS');
  assert.deepEqual(orbit.sort(), ['Comma', 'Period']);
  for (const k of [...keysOf('KEYS'), ...keysOf('MOVE'), ...keysOf('LOOK_KEYS'), 'Minus', 'Equal', 'KeyH', 'KeyG', 'Home']) assert.ok(!orbit.includes(k), k);
  assert.match(read('src/ui/phone.js'), /toggle\('orbit', t\('phone\.set\.orbit', '카메라 한 바퀴 돌리기'\), false\)/);
  assert.match(read('assets/ui/strings.json'), /"phone\.set\.orbit": "카메라 한 바퀴 돌리기"/);
  // 카메라는 한 바퀴 모드에서만 축을 돌린다 (아니면 늘 기본 축)
  assert.match(read('src/player/camera.js'), /setCurveDir\(full \? v\.yaw : 0\)/);
});
