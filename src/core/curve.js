// 곡면 월드 축 계산 (순수 — three 없이, 셰이더 core/materials.js PROJECT_CURVED 와 같은 식).
// 곡면은 "곡면 중심(초점)에서 축 방향으로 떨어진 거리 d" 의 제곱만큼 땅을 내린다: 보이는 y = y − k·d²,
//   d = (x − ox)·dir.x + (z − oz)·dir.z. 축 dir = (sin yaw, cos yaw) — 카메라가 초점에서 있는 쪽 (보는 방향의 반대, 제곱이라 부호는 상관없음).
// 기본 축 (0, 1) 이면 d = z − oz 로 예전(남북으로만 휨)과 똑같다. 둘레 돌기 한 바퀴(B-32)는 카메라가 축을 yaw 로 돌린다.

/** 기본 축: 남북(z) — 예전 모습 */
export const CURVE_DIR_DEFAULT = Object.freeze({ x: 0, z: 1 });

/** 둘레 돌기 각(라디안, player/camera.js 의 yaw) → 곡면 축 { x, z } (길이 1). yaw 0 = 기본 축 그대로 */
export function curveAxis(yaw = 0) {
  if (!yaw || !Number.isFinite(yaw)) return { x: 0, z: 1 };
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

/** 곡면 중심 (ox, oz) 에서 축 방향으로 떨어진 거리 d (부호 있음) */
export function curveOffset(x, z, ox = 0, oz = 0, dir = CURVE_DIR_DEFAULT) {
  return (x - ox) * dir.x + (z - oz) * dir.z;
}

/** 곡면으로 내려간 높이 k·d² (보이는 y = y − 이것) */
export function curveDrop(x, z, k = 0, ox = 0, oz = 0, dir = CURVE_DIR_DEFAULT) {
  if (!k) return 0;
  const d = curveOffset(x, z, ox, oz, dir);
  return k * d * d;
}

/** 각을 −π~π 로 (한 바퀴 돌린 뒤 돌아올 때 가까운 쪽으로) */
export function wrapAngle(a) {
  if (!Number.isFinite(a)) return 0;
  const t = Math.PI * 2;
  let r = ((a + Math.PI) % t + t) % t - Math.PI;
  if (r === -Math.PI) r = Math.PI;
  return r;
}

/** materials.curve 묶음에서 { k, ox, oz, dir } 를 꺼낸다 (uCurveDir 가 없는 예전 묶음이면 기본 축) */
export function curveParams(curve, focus = null) {
  const k = curve?.uCurve?.value ?? 0;
  const o = focus ?? curve?.uCurveOrigin?.value ?? { x: 0, z: 0 };
  const v = curve?.uCurveDir?.value;
  const dir = v ? { x: v.x, z: v.y } : CURVE_DIR_DEFAULT;      // uCurveDir 는 Vector2 (x = 월드 x, y = 월드 z)
  return { k, ox: o.x, oz: o.z, dir };
}
