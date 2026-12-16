// M22-P1 텃밭 모양 (임시 코드 모델). M22-P2 에서 Blender 모델(텃밭 흙 TI-15 · 작물 EN-14–19)이 들어오면 바꿔 끼운다.
// 도형 여러 개를 꼭짓점 색으로 합쳐 메시 하나 + 외곽선 (gather/meshes.js 의 도구를 그대로 쓴다 — 툰·곡면 월드 재질).
import { createMeshKit } from '../gather/meshes.js';

export function createFarmLook(ctx, cfg) {
  const K = createMeshKit(ctx);
  const { part, geometry, mesh, G } = K;
  const L = cfg.look ?? {};
  const leaf = L.leaf ?? '#5FAE5A', leafDark = L.leafDark ?? '#3F8A4A';

  /** 흙 칸 (마른 / 젖은) */
  const soil = wet => mesh(geometry(`soil-${wet ? 1 : 0}`, () => [
    part(G.box(0.92, 0.08, 0.92), wet ? (L.wet ?? '#5C412B') : (L.soil ?? '#8A6440'), { p: [0, 0.03, 0] }),
    part(G.box(0.8, 0.03, 0.14), wet ? '#4A3423' : '#77553A', { p: [0, 0.075, -0.22] }),
    part(G.box(0.8, 0.03, 0.14), wet ? '#4A3423' : '#77553A', { p: [0, 0.075, 0.22] }),
  ]), { outline: 0 });

  const sprout = (s = 1) => [
    part(G.cyl(0.012, 0.016, 0.12 * s, 5), leafDark, { p: [0, 0.1 + 0.06 * s, 0] }),
    part(G.sphere(0.06 * s, 7, 5), leaf, { p: [-0.05 * s, 0.17 + 0.1 * s, 0], sc: [1.3, 0.45, 0.8], r: [0, 0, 0.5] }),
    part(G.sphere(0.06 * s, 7, 5), leaf, { p: [0.05 * s, 0.19 + 0.1 * s, 0], sc: [1.3, 0.45, 0.8], r: [0, 0, -0.5] }),
  ];
  const bush = (r, h, col = leaf) => [part(G.sphere(r, 9, 6), col, { p: [0, 0.08 + h, 0], sc: [1, 0.75, 1] }), part(G.sphere(r * 0.7, 8, 5), leafDark, { p: [r * 0.5, 0.06 + h * 0.8, r * 0.3] })];

  function ripeParts(crop) {
    const c = L[crop] ?? '#E8504F';
    switch (crop) {
      case 'potato': return [...bush(0.2, 0.16), part(G.sphere(0.07, 7, 5), c, { p: [0.16, 0.08, 0.12], sc: [1.2, 0.8, 1] }), part(G.sphere(0.06, 7, 5), c, { p: [-0.14, 0.08, 0.15], sc: [1.2, 0.8, 1] })];
      case 'carrot': return [part(G.cone(0.06, 0.12, 7), c, { p: [0, 0.12, 0], r: [Math.PI, 0, 0] }),
        ...[-0.4, 0, 0.4].map(a => part(G.cone(0.04, 0.28, 5), leaf, { p: [Math.sin(a) * 0.06, 0.3, 0], r: [0, 0, a] }))];
      case 'tomato': return [part(G.cyl(0.015, 0.015, 0.6, 5), '#9C7A52', { p: [0, 0.35, 0] }), ...bush(0.17, 0.3),
        ...[[0.12, 0.32, 0.1], [-0.1, 0.42, 0.12], [0.04, 0.5, -0.12]].map(p => part(G.sphere(0.06, 8, 6), c, { p }))];
      case 'pumpkin': return [part(G.sphere(0.24, 12, 8), c, { p: [0, 0.2, 0], sc: [1, 0.72, 1] }), part(G.cyl(0.02, 0.03, 0.08, 5), '#6E5233', { p: [0, 0.4, 0] }),
        part(G.sphere(0.12, 7, 5), leaf, { p: [0.22, 0.12, -0.12], sc: [1.4, 0.3, 1] })];
      case 'wheat': return [-0.18, -0.06, 0.06, 0.18].flatMap((x, i) => [
        part(G.cyl(0.01, 0.012, 0.5, 4), '#C9A44C', { p: [x, 0.3, (i % 2) * 0.1 - 0.05] }),
        part(G.sphere(0.04, 6, 5), c, { p: [x, 0.58, (i % 2) * 0.1 - 0.05], sc: [0.7, 1.8, 0.7] })]);
      case 'strawberry': return [...bush(0.18, 0.02),
        ...[[0.14, 0.08, 0.12], [-0.13, 0.08, 0.1], [0.02, 0.08, -0.16]].map(p => part(G.cone(0.05, 0.09, 7), c, { p, r: [Math.PI, 0, 0] }))];
      default: return bush(0.2, 0.1);
    }
  }
  /** 작물 (단계 0 새싹 · 1 자라는 중 · 2 다 자람) */
  const crop = (name, stage) => mesh(geometry(`crop-${name}-${stage}`, () =>
    stage === 0 ? sprout(0.8) : stage === 1 ? [...sprout(1.4), ...(name === 'pumpkin' || name === 'strawberry' || name === 'potato' ? bush(0.14, 0.02) : [])] : ripeParts(name)));

  /** 작은 팻말 (텃밭 터 모서리) */
  const sign = () => mesh(geometry('farm-sign', () => [
    part(G.box(0.05, 0.5, 0.05), '#8A5A3B', { p: [0, 0.25, 0] }),
    part(G.box(0.42, 0.24, 0.04), '#E9D3A8', { p: [0, 0.52, 0] }),
    part(G.sphere(0.045, 7, 5), leaf, { p: [-0.1, 0.53, 0.03], sc: [1.2, 0.6, 0.4] }),
    part(G.sphere(0.04, 7, 5), L.carrot ?? '#F08A2E', { p: [0.08, 0.52, 0.03], sc: [1, 1, 0.4] }),
  ]));

  return { soil, crop, sign };
}
