// 일차별 진도 아카이브 (day-archive) — 순수 규칙. 화면·이벤트 듣기는 index.js.
// 저장 state.archive = {
//   v: 1,
//   days: [{ d: 'YYYY-MM-DD', n: 일차, c: { 종류: 횟수 }, l: { 종류: [id·이름 …] }, a: 번 도토리 }],   // 오래된 것 → 새 것
//   backup: { at: 실제 ms, n: 그때 일차, remind: true, every: 3, nagged: 'YYYY-MM-DD' }   // PC 저장 알림
// }
// 일차 = 실제로 게임을 연 게임 날짜를 하나씩 센 수 (건너뛴 날은 세지 않는다). 예전 저장은 첫날(flags.firstday.finished)부터 센 날로 어림한다.
// 저장 크기: 종류마다 목록 LIST_CAP 개, 최근 KEEP_LISTS 일만 목록을 남기고 그 앞은 횟수만, 날은 MAX_DAYS 까지.

export const ARCHIVE_VERSION = 1;
export const LIST_CAP = 6;
export const KEEP_LISTS = 60;
export const MAX_DAYS = 400;
export const DEFAULT_EVERY = 3;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const utc = k => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
const between = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * 기록 종류. 보이는 순서 = 이 순서. say = [이어지는 말, 끝맺는 말] ({n} 횟수, {names} 목록), pri = 요약 문장에 고를 순서 (작을수록 먼저).
 * list: 'item' = 아이템 id (화면에서 이름·아이콘으로), 'text' = 이미 사람이 읽는 글.
 */
export const KINDS = {
  event:    { icon: '🎉', label: '행사·축제', list: 'text', pri: 1, say: ['{names}에 함께하고', '{names}에 함께했어요'] },
  movein:   { icon: '🏡', label: '새 이웃', list: 'text', pri: 2, say: ['{names} 님을 이웃으로 맞이하고', '{names} 님을 이웃으로 맞이했어요'] },
  birthday: { icon: '🎂', label: '생일', list: 'text', pri: 2, say: ['생일 잔치를 하고', '생일 잔치를 했어요'] },
  lighthouse: { icon: '🗼', label: '등대', list: 'text', pri: 3, say: ['등대 일을 거들고', '등대 일을 거들었어요'] },
  contest:  { icon: '🏆', label: '대회', list: 'text', pri: 3, say: ['대회에 나가고', '대회에 나갔어요'] },
  tour:     { icon: '🏝️', label: '무인도 투어', list: 'text', pri: 3, say: ['무인도에 다녀오고', '무인도에 다녀왔어요'] },
  bond:     { icon: '💛', label: '더 친해진 주민', list: 'text', pri: 4, say: ['{names} 님과 더 친해지고', '{names} 님과 더 친해졌어요'] },
  donate:   { icon: '🏛️', label: '기증', list: 'item', pri: 5, say: ['박물관에 {n}점 기증하고', '박물관에 {n}점 기증했어요'] },
  grow:     { icon: '🏠', label: '집 넓히기', list: 'text', pri: 5, say: ['집을 넓히고', '집을 넓혔어요'] },
  fish:     { icon: '🐟', label: '잡은 물고기', list: 'item', pri: 6, say: ['물고기 {n}마리를 잡고', '물고기 {n}마리를 잡았어요'] },
  bug:      { icon: '🦋', label: '잡은 곤충', list: 'item', pri: 6, say: ['곤충 {n}마리를 잡고', '곤충 {n}마리를 잡았어요'] },
  sea:      { icon: '🐚', label: '바다 생물', list: 'item', pri: 7, say: ['바다 생물 {n}마리를 건지고', '바다 생물 {n}마리를 건졌어요'] },
  fossil:   { icon: '🦴', label: '화석', list: 'none', pri: 8, say: ['화석 {n}개를 파내고', '화석 {n}개를 파냈어요'] },
  harvest:  { icon: '🥕', label: '거둔 채소', list: 'item', pri: 6, say: ['채소 {n}개를 거두고', '채소 {n}개를 거뒀어요'] },   // M22 텃밭 farm:harvest
  cook:     { icon: '🍳', label: '만든 요리', list: 'item', pri: 7, say: ['요리 {n}가지를 만들고', '요리 {n}가지를 만들었어요'] },   // M22-P3 부엌 farm:cook
  craft:    { icon: '🔨', label: '만든 것', list: 'item', pri: 7, say: ['{n}가지를 만들고', '{n}가지를 만들었어요'] },
  house:    { icon: '🛋️', label: '집 꾸미기', list: 'item', pri: 8, say: ['집에 가구 {n}개를 놓고', '집에 가구 {n}개를 놓았어요'] },
  decor:    { icon: '🪴', label: '섬 꾸미기', list: 'none', pri: 9, say: ['섬을 {n}군데 꾸미고', '섬을 {n}군데 꾸몄어요'] },
  plant:    { icon: '🌱', label: '심은 것', list: 'item', pri: 9, say: ['{n}그루를 심고', '{n}그루를 심었어요'] },
  outfit:   { icon: '👕', label: '새 옷', list: 'none', pri: 9, say: ['새 옷을 사고', '새 옷을 샀어요'] },
  stars:    { icon: '⭐', label: '별자리', list: 'none', pri: 9, say: ['별자리를 찍고', '별자리를 찍었어요'] },
  photo:    { icon: '📷', label: '사진', list: 'none', pri: 10, say: ['사진 {n}장을 찍고', '사진 {n}장을 찍었어요'] },
  talk:     { icon: '💬', label: '이야기 나눈 주민', list: 'text', pri: 10, say: ['주민 {n}명과 이야기하고', '주민 {n}명과 이야기했어요'] },
  scene:    { icon: '🎬', label: '본 장면', list: 'text', pri: 11, say: ['이야기 장면을 보고', '이야기 장면을 봤어요'] },
  moveout:  { icon: '👋', label: '떠난 이웃', list: 'text', pri: 12, say: ['{names} 님을 배웅하고', '{names} 님을 배웅했어요'] },
};
export const KIND_ORDER = Object.keys(KINDS);

/** state.archive 를 만들거나 고친다 → archive */
export function ensure(state) {
  let a = state.archive;
  if (!isObj(a)) a = state.archive = {};
  a.v = ARCHIVE_VERSION;
  if (!Array.isArray(a.days)) a.days = [];
  a.days = a.days.filter(d => isObj(d) && DAY_RE.test(d.d) && Number.isFinite(d.n));
  if (!isObj(a.backup)) a.backup = {};
  const b = a.backup;
  if (typeof b.remind !== 'boolean') b.remind = true;
  if (!Number.isFinite(b.every) || b.every < 1) b.every = DEFAULT_EVERY;
  if (!Number.isFinite(b.at)) b.at = null;
  if (!Number.isFinite(b.n)) b.n = null;
  return a;
}

/** 예전 저장의 첫 기록 일차 어림: 첫날(dayKey)부터 오늘까지 게임 날 수 + 1 (모르면 1) */
export function firstDayNumber(state, dayKey) {
  const f = state?.flags?.firstday?.finished;
  if (typeof f === 'string' && DAY_RE.test(f) && DAY_RE.test(dayKey)) return Math.max(1, between(f, dayKey) + 1);
  return 1;
}

/** 오늘 칸 (없으면 만든다). 날짜가 앞으로만 가는 게임이라 마지막 칸보다 앞 날짜면 마지막 칸을 쓴다 → 칸 */
export function today(state, dayKey) {
  const a = ensure(state);
  if (!DAY_RE.test(dayKey ?? '')) return null;
  const last = a.days[a.days.length - 1];
  if (last && last.d === dayKey) return last;
  if (last && dayKey < last.d) return last;   // 날짜 흉내로 뒤로 간 경우: 새 칸을 만들지 않는다
  const n = last ? last.n + 1 : firstDayNumber(state, dayKey);
  const day = { d: dayKey, n, c: {}, l: {}, a: 0 };
  a.days.push(day);
  compact(a);
  return day;
}

/** 크기 줄이기: 오래된 날은 목록을 버리고 횟수만, 너무 오래된 날은 지운다 */
export function compact(a) {
  if (a.days.length > MAX_DAYS) a.days.splice(0, a.days.length - MAX_DAYS);
  const cut = a.days.length - KEEP_LISTS;
  for (let i = 0; i < cut; i++) if (a.days[i].l && Object.keys(a.days[i].l).length) a.days[i].l = {};
  return a;
}

/** 한 일 적기: kind 횟수 +n, 목록에 what (겹치면 한 번, LIST_CAP 까지) → 칸 | null */
export function note(state, dayKey, kind, what = null, n = 1) {
  if (!KINDS[kind] || !(n > 0)) return null;
  const day = today(state, dayKey);
  if (!day) return null;
  day.c[kind] = (day.c[kind] ?? 0) + n;
  if (what != null && what !== '' && KINDS[kind].list !== 'none') {
    const list = (day.l[kind] ??= []);
    const v = String(what).slice(0, 40);
    if (!list.includes(v) && list.length < LIST_CAP) list.push(v);
  }
  return day;
}

/** 사람(이름) 단위로 세는 종류: 그날 같은 이름은 한 번만 센다 → 새로 셌으면 true */
export function noteOnce(state, dayKey, kind, name) {
  const day = today(state, dayKey);
  if (!day || !name) return false;
  const seen = (day.l[kind] ??= []);
  if (seen.includes(name)) return false;
  if (seen.length < LIST_CAP) seen.push(String(name).slice(0, 40));
  day.c[kind] = (day.c[kind] ?? 0) + 1;
  return true;
}

/** 번 도토리 더하기 */
export function earn(state, dayKey, n) {
  if (!(n > 0)) return null;
  const day = today(state, dayKey);
  if (day) day.a = (day.a ?? 0) + Math.floor(n);
  return day;
}

const fill = (s, day, kind, names) => s.replace('{n}', (day.c[kind] ?? 0).toLocaleString('ko-KR')).replace('{names}', names(kind));

/**
 * 하루 요약 문장. opts.name(kind, value) → 보여 줄 이름 (아이템 id → 이름), max = 고를 일 수.
 * 예: "물고기 3마리를 잡고, 박물관에 2점 기증하고, 도토리 1,200개를 벌었어요!"
 */
export function summarize(day, { name = (k, v) => v, max = 3, empty = '아직 한 일이 없어요.' } = {}) {
  if (!day) return empty;
  const picks = KIND_ORDER.filter(k => (day.c?.[k] ?? 0) > 0)
    .sort((x, y) => KINDS[x].pri - KINDS[y].pri || KIND_ORDER.indexOf(x) - KIND_ORDER.indexOf(y)).slice(0, max);
  const names = kind => {
    const list = (day.l?.[kind] ?? []).map(v => name(kind, v)).filter(Boolean);
    if (!list.length) return KINDS[kind].label;
    return list.length > 2 ? `${list.slice(0, 2).join('·')} 외 ${list.length - 2}` : list.join('·');
  };
  const parts = picks.map(k => KINDS[k].say);
  if (day.a > 0 && picks.length < max + 1) parts.push(['도토리 {a}개를 벌고', '도토리 {a}개를 벌었어요']);
  if (!parts.length) return empty;
  const kinds = [...picks, 'acorns'];
  return parts.map((say, i) => {
    const s = say[i === parts.length - 1 ? 1 : 0];
    return kinds[i] === 'acorns' ? s.replace('{a}', Math.floor(day.a).toLocaleString('ko-KR')) : fill(s, day, kinds[i], names);
  }).join(', ') + '!';
}

/** 카드에 보여 줄 줄들 → [{ kind, icon, label, n, list }] (보이는 순서) */
export function lines(day) {
  if (!day) return [];
  return KIND_ORDER.filter(k => (day.c?.[k] ?? 0) > 0).map(k => ({ kind: k, icon: KINDS[k].icon, label: KINDS[k].label, n: day.c[k], list: day.l?.[k] ?? [], listKind: KINDS[k].list }));
}

/**
 * 진행도. src = { encyclopedia, museum, villagers: {slug: {friendship}}, caughtTotal, museumTotal, tiers: [[id,min]…], scenes: { seen, total } }
 * → { dex: {n, total, pct}, museum: {n, total, pct}, friends: { n, close, best, avg }, story: {n, total, pct} }
 */
export function progress(src = {}) {
  const sum = o => (isObj(o) ? Object.values(o).reduce((n, v) => n + (Array.isArray(v) ? v.length : 0), 0) : 0);
  const pct = (n, t) => (t > 0 ? Math.min(100, Math.round((n / t) * 100)) : 0);
  const dexN = sum(src.encyclopedia), museumN = sum(src.museum);
  const fr = Object.values(isObj(src.villagers) ? src.villagers : {}).map(v => Number(v?.friendship)).filter(Number.isFinite);
  const tiers = Array.isArray(src.tiers) ? src.tiers : [];
  const min = id => tiers.find(t => t[0] === id)?.[1] ?? Infinity;
  const story = src.scenes ?? { seen: 0, total: 0 };
  return {
    dex: { n: dexN, total: src.caughtTotal ?? 0, pct: pct(dexN, src.caughtTotal) },
    museum: { n: museumN, total: src.museumTotal ?? 0, pct: pct(museumN, src.museumTotal) },
    friends: {
      n: fr.length,
      friend: fr.filter(f => f >= min('friend')).length,
      close: fr.filter(f => f >= min('close')).length,
      avg: fr.length ? Math.round(fr.reduce((a, b) => a + b, 0) / fr.length) : 0,
    },
    story: { n: story.seen ?? 0, total: story.total ?? 0, pct: pct(story.seen ?? 0, story.total) },
  };
}

// ---------- PC 저장 알림 ----------

/** PC 에 저장했다고 적기 */
export function markBackup(state, { at, dayKey } = {}) {
  const a = ensure(state);
  a.backup.at = Number.isFinite(at) ? at : null;
  a.backup.n = today(state, dayKey)?.n ?? a.days[a.days.length - 1]?.n ?? null;
  return a.backup;
}

/** 지금 일차 (기록이 없으면 null) */
export const currentDay = state => {
  const d = state?.archive?.days;
  return Array.isArray(d) && d.length ? d[d.length - 1] : null;
};

/**
 * 알림을 띄울까 → { due, days } (days = 마지막 PC 저장 뒤 지난 일차 수, 저장한 적 없으면 기록 시작부터).
 * 하루에 한 번만 (backup.nagged), 꺼 두면(remind false) 띄우지 않는다.
 */
export function backupDue(state, dayKey) {
  const a = ensure(state);
  const cur = currentDay(state);
  if (!cur || !a.backup.remind) return { due: false, days: 0 };
  const from = Number.isFinite(a.backup.n) ? a.backup.n : (a.days[0]?.n ?? cur.n) - 1;
  const days = Math.max(0, cur.n - from);
  return { due: days >= a.backup.every && a.backup.nagged !== dayKey, days };
}
