// DOM 만들기 도우미와 화면 곳곳에서 같이 쓰는 표시 함수 (아이템·도구·시계·조사).
import { url as assetUrl, urlNow } from '../core/packs.js';

/** h('button', { class, text, onclick, ... }, ...자식) → 요소 */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) if (sv != null) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

let uid = 0;
export const nextId = prefix => `${prefix}-${++uid}`;

export const fmt = n => Number(n || 0).toLocaleString('ko-KR');

// ---------- 아이템 ----------

/** data 모듈에 아이템 정보가 없을 때 쓰는 분류별 기본 아이콘 (자리표시) */
const CATEGORY_ICON = { fish: '🐟', bug: '🦋', fossil: '🦴', fruit: '🍎', mat: '🪵', tool: '🛠️', furn: '🪑', shell: '🐚', flower: '🌷', seed: '🌱' };
export const CATEGORY_NAME = { fish: '물고기', bug: '곤충', fossil: '화석', fruit: '과일', mat: '재료', tool: '도구', furn: '가구', shell: '조개', flower: '꽃', seed: '씨앗', sea: '바다 생물', art: '미술품' };
export const DEX_CATEGORIES = ['fish', 'bug', 'fossil', 'sea'];   // M16 잠수: 바다 생물 (도감 탭 · 박물관 기증)
/** 박물관이 받는 분류 (M17-P2: 미술품 art 도 — 가방 기증 모드·박물관 창. 도감 탭은 DEX_CATEGORIES 그대로) */
export const MUSEUM_CATEGORIES = [...DEX_CATEGORIES, 'art'];
/** B-12 「밤」 분류: 밤에만 나오는 물고기·곤충 (나오는 시간 hours 가 한낮 12시를 안 덮고 밤 22시·새벽을 덮음) · 야시장 먹거리(category night) */
const covers = (hours, h) => (hours ?? []).some(([a, b]) => (a <= b ? h >= a && h < b : h >= a || h < b));
export const isNightOnly = it => !!it && (it.category === 'night' || (Array.isArray(it.hours) && it.hours.length > 0 && !covers(it.hours, 12) && (covers(it.hours, 22) || covers(it.hours, 2))));
/** 가방 분류 탭 (보기 모드) — 고른 분류가 아닌 칸은 흐리게만 (칸 자리는 그대로) */
export const BAG_TABS = [
  { id: 'all', name: '전체', test: () => true },
  { id: 'life', name: '생물', test: it => ['fish', 'bug', 'fossil', 'sea'].includes(it.category) },
  { id: 'mat', name: '재료', test: it => ['mat', 'fruit', 'shell', 'flower', 'seed'].includes(it.category) },
  { id: 'furn', name: '가구', test: it => it.category === 'furn' },
  { id: 'night', name: '🌙 밤', test: it => isNightOnly(it) },
];

/** 아이템 id → 화면에 쓸 정보. data 가 없거나 모르는 id 여도 무언가를 보여준다. */
export function itemInfo(ctx, id) {
  const it = id ? ctx.services.data?.items?.get?.(id) : null;
  const category = it?.category ?? String(id ?? '').split('.')[0];
  // 값은 data.economy 가 정한다 (섬 특산 과일은 싸게 사 준다). 없으면 아이템 칸에서
  const eco = it ? ctx.services.data?.economy : null;
  return {
    id, category, known: !!it,
    name: it?.name ?? id ?? '',
    icon: it?.icon ?? CATEGORY_ICON[category] ?? '❔',
    sell: eco?.sellPrice?.(id) ?? it?.sellPrice ?? it?.price ?? 0,                  // 상점이 사 주는 값
    buy: eco?.buyPrice?.(id) || (it?.buyPrice ?? it?.buy ?? it?.price ?? 0),       // 상점에서 살 때 값
  };
}

/**
 * 레시피 재료 줄 → [{ id, category, name, icon, n, have }].
 * data 의 needs:[{ id | category, n }] 와 계약의 materials:[{ id, count } | [id, count]] 둘 다 읽는다 (category = '조개 아무거나' 같은 재료).
 */
export function recipeNeeds(ctx, r) {
  const inv = ctx.services.data?.inventory;
  const raw = r.needs ?? (r.materials ?? r.ingredients ?? []).map(m => (Array.isArray(m) ? { id: m[0], n: m[1] } : { id: m.id, category: m.category, n: m.n ?? m.count }));
  return raw.map(nd => {
    const it = nd.id ? itemInfo(ctx, nd.id) : null;
    return {
      id: nd.id ?? null, category: nd.category ?? null, n: nd.n,
      name: it ? it.name : `${CATEGORY_NAME[nd.category] ?? nd.category} 아무거나`,
      icon: it ? it.icon : CATEGORY_ICON[nd.category] ?? '❔',
      have: nd.id ? (inv?.count?.(nd.id) ?? 0) : (inv?.countCategory?.(nd.category) ?? 0),
    };
  });
}

/** 아이콘 값(이모지 글자 또는 그림 경로) → 요소. 그림은 게시본에서 묶음 파일 안에 있어 blob URL 을 받아 건다 (assets.url, 개발 서버는 경로 그대로) */
export function iconEl(icon, cls = 'pk-icon') {
  if (typeof icon === 'string' && /\.(png|webp|jpe?g)$/i.test(icon)) {
    const now = urlNow(icon);
    const img = h('img', { class: cls, src: now, alt: '' });
    if (now == null) assetUrl(icon).then(u => { img.src = u; }, () => {});
    return img;
  }
  return h('span', { class: cls, 'aria-hidden': 'true', text: icon ?? '' });
}

// ---------- 도구 ----------

// 도구 그림은 캔버스 2D 로 그린다 (ui-mood: 화면 그림에 SVG 를 쓰지 않는다). 좌표는 48×48 칸, 선은 어두운 테두리 + 색.
const EDGE = '#1A1519';
const TOOL_ART = {
  none: g => { g.blob(24, 31, 10, 8.5, '#EAD2B4'); for (const [x, y] of [[12.5, 20], [19.5, 13.5], [28.5, 13.5], [35.5, 20]]) g.blob(x, y, 4.6, 4.6, '#EAD2B4'); },
  rod: g => { g.stick('M9 41 L35 8', '#B98957'); g.blob(15, 33.5, 3.6, 3.6, '#E9E1CF'); g.line('M35 8 Q42 17 39 28', '#F6EFDD', 1.4); g.blob(39, 32, 4.6, 4.6, '#F07A6A'); g.line('M34.6 32 h8.8', '#FFFFFF', 2); },
  net: g => { g.stick('M8 42 L23 25', '#B98957'); g.blob(31, 17, 11, 11, '#DCEBEE'); g.line('M24 11 L38 23 M22 18 L32 28 M27 7 L40 18 M38 9 L24 25 M41 15 L29 27', '#8FA9B0', 1.3); g.ring(31, 17, 11); },
  shovel: g => { g.stick('M10 10 L28 28', '#B98957'); g.stick('M5 13 L13 5', '#B98957'); g.shape('M26 31 L31 26 L41 34 Q44 40 40 43 Q35 45 32 41 Z', '#C5CDD4'); },
  axe: g => { g.stick('M13 42 L33 9', '#B98957'); g.shape('M26 10 Q33 3 41 9 Q40 18 33 21 Z', '#C5CDD4'); },
  can: g => { g.line('M14 21 Q21 7 29 21', EDGE, 4.5); g.line('M14 21 Q21 7 29 21', '#8FC0D8', 2); g.stick('M31 29 L41 18', '#8FC0D8'); g.blob(42, 17, 3.4, 3.4, '#8FC0D8'); g.box(9, 20, 24, 19, 5, '#8FC0D8'); g.line('M13 26 h16', 'rgba(255,255,255,.7)', 2); },
  sling: g => { g.stick('M24 43 L24 27', '#B98957'); g.stick('M24 28 L14 9', '#B98957'); g.stick('M24 28 L34 9', '#B98957'); g.line('M14 11 Q24 26 34 11', '#E8604F', 2.4); g.blob(24, 18.5, 5, 3.4, '#8A5A3A'); },
};
function toolPen(c) {
  const fillStroke = (p, fill) => { c.fillStyle = fill; c.fill(p); c.strokeStyle = EDGE; c.lineWidth = 2.2; c.stroke(p); };
  return {
    stick(d, color) { const p = new Path2D(d); c.lineCap = 'round'; c.strokeStyle = EDGE; c.lineWidth = 7.5; c.stroke(p); c.strokeStyle = color; c.lineWidth = 3.5; c.stroke(p); },
    line(d, color, w) { c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = color; c.lineWidth = w; c.stroke(new Path2D(d)); },
    shape(d, fill) { c.lineJoin = 'round'; fillStroke(new Path2D(d), fill); },
    blob(x, y, rx, ry, fill) { const p = new Path2D(); p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); fillStroke(p, fill); },
    ring(x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.strokeStyle = EDGE; c.lineWidth = 2.2; c.stroke(); },
    box(x, y, w, hgt, r, fill) { const p = new Path2D(); if (p.roundRect) p.roundRect(x, y, w, hgt, r); else p.rect(x, y, w, hgt); fillStroke(p, fill); },
  };
}
export const TOOL_NAME = { none: '맨손', rod: '낚싯대', net: '잠자리채', shovel: '삽', axe: '도끼', can: '물뿌리개', sling: '새총' };
/** 도구 그림 → <canvas class="pk-tool-icon"> (48×48 칸을 3배로 그려 선명하게, 꾸밈이라 aria-hidden) */
export function toolIcon(id) {
  const cv = h('canvas', { class: 'pk-tool-icon', width: 144, height: 144, 'aria-hidden': 'true' });
  const c = cv.getContext?.('2d');
  if (c) { c.scale(3, 3); try { (TOOL_ART[id ?? 'none'] ?? TOOL_ART.none)(toolPen(c)); } catch { /* Path2D 없는 환경: 빈 칸 */ } }
  return cv;
}

// ---------- 주민·말하는 사람 ----------

/** 캐릭터 slug → 이름·이름표 색 (assets/specs 팔레트에서 골랐다). dialog.open 에 color 가 없을 때 쓴다. */
export const SPEAKERS = {
  player: { name: '나', color: '#5DB7A8' }, coco: { name: '코코', color: '#F2B36B' }, bori: { name: '보리', color: '#6CA0DC' },
  mochi: { name: '모찌', color: '#B9A6E0' }, dubu: { name: '두부', color: '#7FA36B' }, pong: { name: '퐁', color: '#FFD866' },
  chorong: { name: '초롱', color: '#8CCB6E' }, bamtol: { name: '밤톨', color: '#C7743E' }, neuru: { name: '느루', color: '#7A9A5A' },
  // M10 이사 주민 (색은 assets/villagers/<slug>.json color 와 같게)
  danpung: { name: '단풍', color: '#D9583B' }, gureum: { name: '구름', color: '#B9A6E0' }, pado: { name: '파도', color: '#5B8FC9' }, dalmuri: { name: '달무리', color: '#7A6A9A' }, ssalal: { name: '쌀알', color: '#E9A35E' }, boreum: { name: '보름', color: '#9AA8B8' },
};

/** 배경색 위에서 더 잘 읽히는 글자색 (흰색 또는 잉크색) */
export function inkOn(hex) {
  const lum = c => {
    let s = String(c).replace('#', '');
    if (s.length === 3) s = [...s].map(x => x + x).join('');
    const [r, g, b] = [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const L = lum(hex);
  if (Number.isNaN(L)) return '#4A3B32';
  return 1.05 / (L + 0.05) >= (L + 0.05) / (lum('#4A3B32') + 0.05) ? '#FFFFFF' : '#4A3B32';
}

// ---------- 시계 ----------

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
/** time 서비스의 now() 모양 → { time: '오전 10:24', date: '10월 28일 (수)' } */
export function clockText(now) {
  const hr = now.hour ?? 0;
  const wd = typeof now.weekday === 'number' ? WEEK[now.weekday] : now.weekday;
  return {
    time: `${hr < 12 ? '오전' : '오후'} ${hr % 12 || 12}:${String(now.minute ?? 0).padStart(2, '0')}`,
    date: `${now.month}월 ${now.day}일${wd ? ` (${wd})` : ''}`,
  };
}
/** time 서비스가 없을 때: 브라우저 시계로 now() 와 같은 모양을 만든다 */
export function nowFromDate(d = new Date()) {
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), minute: d.getMinutes(), weekday: d.getDay() };
}
export const WEATHER_ICON = { clear: '☀️', cloudy: '☁️', rain: '🌧️', snow: '❄️', rainbow: '🌈' };
export const WEATHER_NAME = { clear: '맑음', cloudy: '흐림', rain: '비', snow: '눈', rainbow: '무지개' };

// ---------- 한국어 조사 ----------

/** josa('사과', '을/를') → '사과를' — 마지막 글자 받침에 맞춰 붙인다 */
export function josa(word, pair) {
  const w = String(word ?? '');
  const [withB, withoutB] = pair.split('/');
  const code = w.charCodeAt(w.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return `${w}${withB}(${withoutB})`;
  const jong = code % 28;
  if (pair === '으로/로') return w + (jong && jong !== 8 ? '으로' : '로');
  return w + (jong ? withB : withoutB);
}
