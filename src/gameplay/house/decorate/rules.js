// home-housing 집 꾸미기 규칙 (three·DOM 없음 → tests/housing.test.mjs). 설정 assets/interior/housing.json.
// 창고 state.house.storage = [{ item, variant?, n }] · 꾸미기 모드 목록·탭·되돌리기 · 방 테마 점수 · 증축 튜토리얼 단계.
// 놓기·겹침·벽 칸 판정은 grid.js (fits·wallFree·rotateInPlace) 를 그대로 쓴다 — 여기는 그 위의 모드 규칙만.

export const HOUSING_FILE = 'assets/interior/housing.json';
export const DEFAULT_HOUSING = {
  storage: { slots: 80 },
  undo: 1,
  score: { perItem: 2, perTheme: 6, perSet: 4, variety: 1, max: 60, themeMin: 3 },
  tutorial: { afterDays: 2, orFirstPlace: true, steps: [] },
};

// ---------- 창고 ----------

/** 창고 배열 바로잡기 (없으면 만든다) */
export function ensureStorage(S) {
  if (!Array.isArray(S.storage)) S.storage = [];
  S.storage = S.storage.filter(s => s && typeof s.item === 'string' && Number.isInteger(s.n) && s.n > 0);
  return S.storage;
}
const same = (s, item, variant) => s.item === item && (s.variant ?? null) === (variant ?? null);
/** 창고에 넣기 (같은 가구·같은 색은 한 칸에 쌓인다) → true | false (칸이 모자라면) */
export function storePut(st, item, { variant = null, n = 1 } = {}, cfg = DEFAULT_HOUSING) {
  const hit = st.find(s => same(s, item, variant));
  if (hit) { hit.n += n; return true; }
  if (st.length >= (cfg.storage?.slots ?? 80)) return false;
  st.push(variant ? { item, variant, n } : { item, n });
  return true;
}
/** 창고에서 꺼내기 → 꺼낸 수 */
export function storeTake(st, item, { variant = null, n = 1 } = {}) {
  const i = st.findIndex(s => same(s, item, variant));
  if (i < 0) return 0;
  const k = Math.min(n, st[i].n);
  st[i].n -= k;
  if (st[i].n <= 0) st.splice(i, 1);
  return k;
}

// ---------- 목록 패널 ----------

/** 가구 info → 탭 키 (floor · wall · rug · window · art) */
export function tabOf(fi) {
  if (!fi) return null;
  if (fi.art) return 'art';
  if (fi.layer === 'rug') return 'rug';
  if (fi.place === 'wall') return 'wall';
  if (fi.place === 'window') return 'window';
  return 'floor';
}
/** 가방·창고 → 목록 [{ item, variant, n, from: 'bag'|'storage', tab, name }] (탭·검색으로 거른다, 가방 먼저) */
export function listFor({ bag = [], storage = [], info, nameOf = i => i, tab = 'all', query = '' }) {
  const out = [];
  const q = query.trim();
  const push = (s, from) => {
    const fi = info(s.item);
    if (!fi) return;
    const t = tabOf(fi), name = nameOf(s.item);
    if (tab !== 'all' && t !== tab) return;
    if (q && !name.includes(q)) return;
    const n = s.n ?? s.count ?? 1;
    const hit = out.find(o => o.from === from && same(o, s.item, s.variant));
    if (hit) hit.n += n;
    else out.push({ item: s.item, variant: s.variant ?? null, n, from, tab: t, name });
  };
  for (const s of bag) if (s) push(s, 'bag');
  for (const s of storage) push(s, 'storage');
  return out.sort((a, b) => (a.from === b.from ? a.name.localeCompare(b.name, 'ko') : a.from === 'bag' ? -1 : 1));
}

// ---------- 되돌리기 (한 번) ----------

/** 바뀌기 전 모습을 적는다: op 'place' | 'move' | 'store' | 'rotate', rec 사본 */
export const undoEntry = (op, rec) => ({ op, rec: { ...rec } });
/** 되돌릴 일 → { remove: id } | { add: rec } | { restore: rec } | { decor: { kind, slug } } (화면 쪽이 실제로 한다) */
export function undoPlan(u) {
  if (!u) return null;
  if (u.op === 'decor') return { decor: u.decor };   // 벽지·바닥: 예전 무늬로
  if (u.op === 'place') return { remove: u.rec.id };
  if (u.op === 'store') return { add: u.rec };
  return { restore: u.rec };
}

// ---------- 방 테마 점수 ----------

/**
 * 한 층 가구 rec 들 → { score, max, items, themes: [{ theme, n }], sets: [{ set, n }], best }.
 * info(item) 에 theme·set 이 있으면 쓰고, 없으면 개수·가짓수만 센다.
 * 섬 별점 「집」 항목에 더할 값은 score / max 비율로 부르는 쪽(rating)이 정한다.
 */
export function roomScore(recs, info, cfg = DEFAULT_HOUSING) {
  const c = { ...DEFAULT_HOUSING.score, ...(cfg.score ?? {}) };
  const kinds = new Set(), themes = new Map(), sets = new Map();
  let items = 0;
  for (const r of recs) {
    const fi = info(r.item);
    if (!fi) continue;
    items++;
    kinds.add(r.item);
    if (fi.theme) themes.set(fi.theme, (themes.get(fi.theme) ?? 0) + 1);
    if (fi.set) sets.set(fi.set, (sets.get(fi.set) ?? 0) + 1);
  }
  const th = [...themes].map(([theme, n]) => ({ theme, n })).sort((a, b) => b.n - a.n);
  const st = [...sets].map(([set, n]) => ({ set, n })).filter(s => s.n >= 2);
  let score = Math.min(items, 20) * c.perItem + kinds.size * c.variety;
  for (const t of th) if (t.n >= c.themeMin) score += c.perTheme;
  score += st.length * c.perSet;
  return { score: Math.min(c.max, Math.round(score)), max: c.max, items, themes: th, sets: st, best: th[0]?.theme ?? null };
}

// ---------- 방 테마 (housing.json themes) ----------

/** 'furn.cherry-*' 같은 글자 무늬 하나가 아이템 id 에 맞나 (* = 아무 글자) */
export function globMatch(pat, id) {
  const parts = String(pat).split('*'), str = String(id);
  if (parts.length === 1) return str === pat;
  if (!str.startsWith(parts[0]) || !str.endsWith(parts[parts.length - 1])) return false;
  let at = parts[0].length;
  const end = str.length - parts[parts.length - 1].length;
  for (const mid of parts.slice(1, -1)) { const k = str.indexOf(mid, at); if (k < 0 || k + mid.length > end) return false; at = k + mid.length; }
  return at <= end;
}
/** 아이템 id → 테마 이름 | null (처음 맞는 것) */
export function themeOf(item, themes = {}) {
  for (const [name, pats] of Object.entries(themes)) if ((pats ?? []).some(p => globMatch(p, item))) return name;
  return null;
}
/** info 에 테마를 붙인 info (roomScore 에 넘긴다) */
export const withTheme = (info, themes) => item => { const fi = info(item); return fi ? { ...fi, theme: fi.theme ?? themeOf(item, themes) } : null; };

// ---------- 꾸미기 커서 (방 기준 칸) ----------

/** 커서 칸을 방 안으로 */
export const clampCursor = (c, w, d) => ({ gx: Math.max(0, Math.min(w - 1, Math.round(c.gx))), gz: Math.max(0, Math.min(d - 1, Math.round(c.gz))) });

/**
 * 커서 칸 → 벽 자리 { wall, slot } : 가장 가까운 벽 (북·서·동, 남쪽은 문·카메라 쪽이라 없음).
 * 같은 거리면 북쪽 먼저.
 */
export function wallForCell(gx, gz, w, d) {
  const cand = [{ wall: 'n', dist: gz, slot: gx }, { wall: 'w', dist: gx, slot: gz }, { wall: 'e', dist: w - 1 - gx, slot: gz }];
  cand.sort((a, b) => a.dist - b.dist);
  const c = cand[0];
  return { wall: c.wall, slot: Math.max(0, Math.min((c.wall === 'n' ? w : d) - 1, c.slot)) };
}

/** 커서 칸에 바닥 가구를 놓을 rec 자리 (커서 = 발자국 가운데 칸 쪽) → { gx, gz, rot } */
export function floorSpotAt(cur, footprint, rot) {
  const [w, d] = rot % 2 ? [footprint[1], footprint[0]] : footprint;
  return { gx: cur.gx - Math.floor((w - 1) / 2), gz: cur.gz - Math.floor((d - 1) / 2), rot };
}

/**
 * 커서 칸에 있는 가구 rec (지금 층 recs): 바닥 가구(러그 아닌 것) → 러그 → 그 칸 쪽 벽 가구 (벽에 붙은 칸일 때) 순서.
 * info(item) → { footprint, layer, place }
 */
export function recAtCell(recs, info, gx, gz, w, d) {
  const inside = r => { const fi = info(r.item); if (!fi) return false; const [fw, fd] = r.rot % 2 ? [fi.footprint[1], fi.footprint[0]] : fi.footprint; return gx >= r.gx && gx < r.gx + fw && gz >= r.gz && gz < r.gz + fd; };
  const floor = recs.filter(r => !r.wall && inside(r));
  const solid = floor.find(r => info(r.item)?.layer !== 'rug');
  if (solid) return solid;
  const rug = floor.find(r => info(r.item)?.layer === 'rug');
  if (rug) return rug;
  if (gz === 0 || gx === 0 || gx === w - 1) {
    const wl = wallForCell(gx, gz, w, d);
    return recs.find(r => r.wall === wl.wall && r.slot === wl.slot) ?? null;
  }
  return null;
}

// ---------- 증축 튜토리얼 ----------

/**
 * 지금 단계 (housing.json tutorial.steps 순서, 5 = 지금은 끝) — g = state.house.grow, T = state.house.tutorial ({ shown, heard, upstairs })
 * 0 밤톨에게 듣기 · 1 신청 · 2 하룻밤 자고 완공 · 3 우편함에서 갚기 · 4 2층 가 보기 (2층을 지은 뒤에만)
 */
export function tutorialStep(g, T = {}) {
  if (!T.heard && g.stage < 1 && g.pending == null) return 0;
  if (g.stage < 1 && g.pending == null) return 1;
  if (g.stage < 1) return 2;
  if (g.debt > 0) return 3;
  if (g.stage >= 2 && !T.upstairs) return 4;
  return 5;
}
/** 밤톨이 먼저 「집을 넓힐 수 있어요」를 알려 줄 때인가 (첫날 뒤 · afterDays 일 지났거나 가구를 처음 놓았거나) */
export function tutorialReady({ days = 0, placed = false, finishedIntro = true, shown = false, stage = 0 }, cfg = DEFAULT_HOUSING) {
  if (shown || !finishedIntro || stage > 0) return false;
  const t = cfg.tutorial ?? DEFAULT_HOUSING.tutorial;
  return days >= (t.afterDays ?? 2) || (!!t.orFirstPlace && placed);
}
