// M22-P1 텃밭 규칙 (three·DOM 없음 — node 로 테스트한다, tests/farm.test.mjs).
// 18차 검수 보드 wave18 반영 v1: D289-A 채소 여섯 · D290-A 집 옆 텃밭 터 · D293-A 물 준 날만 자람(안 시듦) · 겨울엔 쉼.
// 설정 assets/farm/farm.json (cfg). 저장 모양 (state.farm, 주인 gameplay/farm):
//   { plot: { tx, tz, W, H }, level, cells: { 'dx,dz': { crop, g, wet, ripe } }, day, opened, starter, harvests, firsts: { plant, harvest } }
//   plot = 가장 큰 크기(W×H)가 들어가는 칸 묶음의 왼쪽 위 칸. 지금 쓰는 칸은 sizes[level] 만큼 (왼쪽 위부터).
//   cell.g = 자란 날 수 · cell.wet = 마지막으로 물 준 날(dayKey) · ripe = 거둘 수 있음.

export const MONTH_SEASON = m => (m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter');

/** 이 달의 계절 (설정 seasons 가 있으면 그것으로) */
export function seasonOf(cfg, month) {
  for (const [k, ms] of Object.entries(cfg?.seasons ?? {})) if (ms.includes(month)) return k;
  return MONTH_SEASON(month);
}
/** 텃밭이 쉬는 달인가 (겨울 — 눈에 덮여 자라지 않음) */
export const isRest = (cfg, month) => (cfg?.restSeasons ?? ['winter']).includes(seasonOf(cfg, month));
/** 이 작물을 지금 심을 수 있나 */
export const inSeason = (cfg, crop, month) => !isRest(cfg, month) && !!cfg?.crops?.[crop]?.seasons?.includes(seasonOf(cfg, month));
/** 씨앗 아이템 id → 작물 이름 (없으면 null) */
export const cropOfSeed = (cfg, id) => Object.entries(cfg?.crops ?? {}).find(([, c]) => c.seed === id)?.[0] ?? null;
/** 이 달에 심을 수 있는 작물들 */
export const cropsInSeason = (cfg, month) => Object.keys(cfg?.crops ?? {}).filter(k => inSeason(cfg, k, month));

/** 텃밭 단계의 크기 [가로, 세로] (plot 이 돌아 놓였으면(W < H 가 아니면) 그대로 맞춘다) */
export function sizeAt(cfg, level = 0, plot = null) {
  const sizes = cfg?.plot?.sizes ?? [[3, 4]];
  const [w, h] = sizes[Math.max(0, Math.min(level, sizes.length - 1))];
  return plot && plot.W > plot.H ? [h, w] : [w, h];
}
export const maxLevel = cfg => (cfg?.plot?.sizes?.length ?? 1) - 1;
export const key = (dx, dz) => `${dx},${dz}`;

/** 지금 쓰는 칸 목록 [{ tx, tz, dx, dz, key }] */
export function openCells(cfg, plot, level = 0) {
  if (!plot) return [];
  const [w, h] = sizeAt(cfg, level, plot);
  const out = [];
  for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) out.push({ tx: plot.tx + dx, tz: plot.tz + dz, dx, dz, key: key(dx, dz) });
  return out;
}
/** 칸 (tx, tz) 가 지금 쓰는 텃밭 칸이면 그 key, 아니면 null */
export function cellAt(cfg, plot, level, tx, tz) {
  if (!plot) return null;
  const [w, h] = sizeAt(cfg, level, plot);
  const dx = tx - plot.tx, dz = tz - plot.tz;
  return dx >= 0 && dz >= 0 && dx < w && dz < h ? key(dx, dz) : null;
}
/** 칸이 텃밭 터(넓히면 쓸 칸까지)에 드나 — 꽃 피우기·꾸미기가 피한다 */
export const inPlot = (plot, tx, tz) => !!plot && tx >= plot.tx && tz >= plot.tz && tx < plot.tx + plot.W && tz < plot.tz + plot.H;

/**
 * 텃밭 터 자리 찾기: 가장 큰 크기 W×H(또는 돌려서 H×W)가 모두 free 인 칸 묶음을 집 문 가까운 곳부터.
 * door = { tx, tz } (집 문 칸), free(tx, tz) → bool. 문 앞 doorClear 칸(체비쇼프 거리)은 비운다 (드나드는 길).
 * → { tx, tz, W, H } | null
 */
export function findPlot(cfg, door, free) {
  if (!door || typeof free !== 'function') return null;
  const sizes = cfg?.plot?.sizes ?? [[3, 4]];
  const [W, H] = sizes[sizes.length - 1];
  const R = cfg?.plot?.search ?? 14, clear = cfg?.plot?.doorClear ?? 2;
  const nearDoor = (tx, tz) => Math.max(Math.abs(tx - door.tx), Math.abs(tz - door.tz)) <= clear;
  const fits = (x0, z0, w, h) => {
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) {
      const tx = x0 + dx, tz = z0 + dz;
      if (nearDoor(tx, tz) || !free(tx, tz)) return false;
    }
    return true;
  };
  const cands = [];
  for (const [w, h] of W === H ? [[W, H]] : [[W, H], [H, W]]) {
    for (let z0 = door.tz - R; z0 <= door.tz + R; z0++) for (let x0 = door.tx - R; x0 <= door.tx + R; x0++) {
      const cx = x0 + w / 2 - 0.5, cz = z0 + h / 2 - 0.5;
      cands.push({ tx: x0, tz: z0, W: w, H: h, d: Math.hypot(cx - door.tx, cz - door.tz) + (cz < door.tz ? 0.5 : 0) });   // 같으면 문 앞(남쪽)·옆을 먼저
    }
  }
  cands.sort((a, b) => a.d - b.d || a.tz - b.tz || a.tx - b.tx);
  for (const c of cands) if (fits(c.tx, c.tz, c.W, c.H)) return { tx: c.tx, tz: c.tz, W: c.W, H: c.H };
  return null;
}

/** 빈 칸에 심기 → true (이미 무언가 있거나 작물을 모르면 false) */
export function plant(cfg, cells, k, crop) {
  if (!cfg?.crops?.[crop] || cells[k]) return false;
  cells[k] = { crop, g: 0, wet: null, ripe: false };
  return true;
}

/** 물 주기: keys 칸 중 심어져 있고 오늘 아직 안 준 칸에 → 새로 물 준 칸 수 (다 자란 칸은 물이 필요 없다) */
export function water(cells, keys, dayKey) {
  let n = 0;
  for (const k of keys) {
    const c = cells[k];
    if (!c || c.ripe || c.wet === dayKey) continue;
    c.wet = dayKey;
    n++;
  }
  return n;
}

/** 비 오는 날: 심은 칸 모두 물 → 새로 젖은 칸 수 */
export const rain = (cells, dayKey) => water(cells, Object.keys(cells), dayKey);

/**
 * 새 날: 어제(lastDay) 물을 준 칸만 하루 자란다. 여러 날 건너뛰어도 한 번만 (물 준 날만 자라므로).
 * 쉬는 달(겨울)이면 자라지 않는다 — 심어 둔 것은 그대로. 시들지 않는다 (D293-A).
 * month = 오늘 달. → 자란 칸 key 목록
 */
export function grow(cfg, cells, lastDay, month) {
  const out = [];
  if (!lastDay || isRest(cfg, month)) return out;
  for (const [k, c] of Object.entries(cells)) {
    const crop = cfg?.crops?.[c?.crop];
    if (!crop || c.ripe || c.wet !== lastDay) continue;
    c.g += 1;
    if (c.g >= crop.days) { c.g = crop.days; c.ripe = true; delete c.picked; }
    out.push(k);
  }
  return out;
}

/** 보이는 단계: 0 새싹 · 1 자라는 중 · 2 다 자람 */
export function stageOf(cfg, c) {
  if (!c) return -1;
  if (c.ripe) return 2;
  const days = cfg?.crops?.[c.crop]?.days ?? 1;
  return c.g >= Math.ceil(days / 2) ? 1 : 0;
}

/** 다 자라기까지 남은 날 (물 준 날 기준) */
export const daysLeft = (cfg, c) => (c && !c.ripe ? Math.max(0, (cfg?.crops?.[c.crop]?.days ?? 0) - c.g) : 0);

/**
 * 거두기 → { item, n, regrow } | null. 다시 열리는 작물(regrow > 0)은 g = days − regrow 로 돌아가고, 아니면 칸이 빈다.
 * rng() → 0~1 (거둔 수 yield [최소, 최대])
 */
export function harvest(cfg, cells, k, rng = Math.random) {
  const c = cells[k], crop = cfg?.crops?.[c?.crop];
  if (!c || !crop || !c.ripe) return null;
  const [lo, hi] = crop.yield ?? [1, 1];
  const n = lo + Math.floor(rng() * (hi - lo + 1));
  if (crop.regrow > 0) { c.g = Math.max(0, crop.days - crop.regrow); c.ripe = false; c.wet = null; c.picked = true; }
  else delete cells[k];
  return { item: crop.item, n, regrow: crop.regrow > 0, crop: c.crop };
}

/** 텃밭이 열렸나: 첫날 안내를 마친 날(introDay)부터 opensAfterDay 날 뒤 */
export function isOpen(cfg, introDay, dayKey) {
  if (!introDay || !dayKey) return false;
  return daysBetween(introDay, dayKey) >= (cfg?.opensAfterDay ?? 1);
}
export function daysBetween(a, b) {
  const t = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86400000);
}

/** 상태 칸 만들기 (없으면) */
export function ensure(state) {
  const f = (state.farm ||= {});
  f.cells ||= {};
  f.level ??= 0;
  f.harvests ??= 0;
  f.firsts ||= {};
  return f;
}

/** 칸 한 줄 설명 (머리 위 표 · 알림): '🌱 감자 2/4일 · 💧' */
export function describe(cfg, c, dayKey) {
  const crop = cfg?.crops?.[c?.crop];
  if (!c || !crop) return '빈 텃밭 칸';
  if (c.ripe) return `${crop.name} 다 자랐어요!`;
  return `${crop.name} ${c.g}/${crop.days}일${c.wet === dayKey ? ' · 💧' : ' · 물이 필요해요'}`;
}

/** M22-P4 텃밭 넓히기 (순수): 다음 단계 → { level, size: [w, h], cost } | null (다 넓힘) */
export function nextGrow(cfg, level = 0) {
  const sizes = cfg.plot?.sizes ?? [[3, 4]], costs = cfg.plot?.growCost ?? [];
  const n = level + 1;
  if (n >= sizes.length) return null;
  return { level: n, size: [...sizes[n]], cost: costs[n] ?? 0 };
}
