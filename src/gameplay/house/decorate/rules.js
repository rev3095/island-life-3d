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
/** 되돌릴 일 → { remove: id } | { add: rec } | { restore: rec } (화면 쪽이 실제로 한다) */
export function undoPlan(u) {
  if (!u) return null;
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

// ---------- 증축 튜토리얼 ----------

/**
 * 지금 단계 (0 부터, 5 = 끝) — g = state.house.grow, T = state.house.tutorial ({ shown, heard, upstairs })
 * 0 밤톨에게 듣기 · 1 신청 · 2 우편함에서 갚기 · 3 다음 날 완공 · 4 2층 가 보기 (2층을 지은 뒤)
 */
export function tutorialStep(g, T = {}) {
  if (!T.heard) return 0;
  if (g.stage < 1 && g.pending == null) return 1;
  if (g.debt > 0) return 2;
  if (g.stage < 1) return 3;
  if (g.stage >= 2 && !T.upstairs) return 4;
  return 5;
}
/** 밤톨이 먼저 「집을 넓힐 수 있어요」를 알려 줄 때인가 (첫날 뒤 · afterDays 일 지났거나 가구를 처음 놓았거나) */
export function tutorialReady({ days = 0, placed = false, finishedIntro = true, shown = false, stage = 0 }, cfg = DEFAULT_HOUSING) {
  if (shown || !finishedIntro || stage > 0) return false;
  const t = cfg.tutorial ?? DEFAULT_HOUSING.tutorial;
  return days >= (t.afterDays ?? 2) || (!!t.orFirstPlace && placed);
}
