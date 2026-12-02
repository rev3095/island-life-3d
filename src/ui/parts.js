// UI 부품 데이터 (ui-parts): assets/ui/ 의 네 파일 — theme.json · strings.json · images.json · layout.json — 을 읽어
// 화면에 거는 순수 함수 모음. DOM·three 를 쓰지 않아서 게임(src/ui/index.js)·UI 편집기(ui-editor.html)·
// 반영 도구(tools/apply-ui.mjs)·테스트가 같이 쓴다. 파일 모양과 Unity UI Toolkit 대응표는 docs/notes/ui-parts.md.
//
// 원칙: 값이 없으면 지금 모습 그대로. 그래서 theme 은 CSS 기본값(ui.css :root)과 같은 값만 들고 오고,
// layout 은 defaults(지금 자리 설명, 화면엔 걸지 않음) + overrides(편집기에서 옮긴 것만 거는 값)로 나뉜다.

export const UI_FILES = {
  theme: 'assets/ui/theme.json',
  strings: 'assets/ui/strings.json',
  images: 'assets/ui/images.json',
  layout: 'assets/ui/layout.json',
};

/* ---------------- 테마 (색·글꼴·둥글기·그림자) ---------------- */

const kebab = s => String(s).replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);
const quoteFont = f => (/^[\w-]+$/.test(f) && !/\s/.test(f) && !/^(serif|sans-serif|monospace|cursive|system-ui)$/.test(f) ? `"${f}"` : /\s/.test(f) && !/^["']/.test(f) ? `"${f}"` : f);

/** 그림자 한 겹 { x, y, blur, spread, color, alpha } → CSS. color 는 '#RRGGBB' 또는 색 토큰 이름 */
export function shadowCss(layers, colors = {}) {
  return (layers ?? []).map(l => {
    const c = colorOf(l.color, colors, l.alpha);
    return `${l.x ?? 0}px ${l.y ?? 0}px ${l.blur ?? 0}px${l.spread ? ` ${l.spread}px` : ''} ${c}`;
  }).join(', ');
}
/** 색 토큰 이름이면 var(--pk-…), 아니면 그대로. alpha 가 있으면 rgba 로 */
export function colorOf(c, colors = {}, alpha) {
  if (c == null) return 'transparent';
  const named = !String(c).startsWith('#') && colors[c] != null;
  if (alpha != null && alpha < 1) {
    const hex = named ? colors[c] : c;
    const rgb = hexRgb(hex);
    return rgb ? `rgba(${rgb.join(', ')}, ${+alpha.toFixed(3)})` : hex;
  }
  return named ? `var(--pk-${kebab(c)})` : c;
}
export function hexRgb(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex ?? '').trim());
  if (!m) return null;
  const s = m[1].length === 3 ? m[1].replace(/./g, ch => ch + ch) : m[1];
  return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16));
}

/** theme.json → { '--pk-ink': '#4A3B32', … } (CSS 변수 이름 = --pk- + 칸 이름 kebab) */
export function themeVars(theme) {
  const out = {};
  if (!theme || typeof theme !== 'object') return out;
  const colors = theme.colors ?? {};
  for (const [k, v] of Object.entries(colors)) {
    if (typeof v !== 'string' || !v) continue;
    out[`--pk-${kebab(k)}`] = v;
    const rgb = hexRgb(v);
    if (rgb) out[`--pk-${kebab(k)}-rgb`] = rgb.join(' ');   // 반투명 색: rgb(var(--pk-ink-rgb) / .2)
  }
  for (const [k, f] of Object.entries(theme.fonts ?? {})) {
    if (!f?.family) continue;
    out[`--pk-${kebab(k)}`] = [f.family, ...(f.fallback ?? [])].map(quoteFont).join(', ');
  }
  for (const [k, v] of Object.entries(theme.radius ?? {})) if (Number.isFinite(v)) out[`--pk-radius-${kebab(k)}`] = `${v}px`;
  for (const [k, v] of Object.entries(theme.shadows ?? {})) if (Array.isArray(v)) out[`--pk-shadow${k === 'md' ? '' : `-${kebab(k)}`}`] = shadowCss(v, colors);
  return out;
}

/** 테마가 부르는 웹 글꼴 (Google Fonts 이름) — 게임이 <link> 를 더한다 */
export function themeWebFonts(theme) {
  return [...new Set(Object.values(theme?.fonts ?? {}).map(f => f?.google).filter(Boolean))];
}
export const googleFontsHref = names => names.length ? `https://fonts.googleapis.com/css2?${names.map(n => `family=${encodeURIComponent(n).replace(/%20/g, '+')}`).join('&')}&display=swap` : null;

/* ---------------- 문구 ---------------- */

/** '{name}' 자리 채우기 */
export function fill(text, vars) {
  if (!vars) return text;
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}
/** strings.json → 찾기 함수. 없는 키는 코드에 적힌 기본 글(fallback)을 쓴다 → 파일이 없어도 지금 화면 그대로 */
export function makeT(table = {}) {
  return (key, fallback = '', vars) => {
    const v = table[key];
    return fill(typeof v === 'string' ? v : fallback, vars);
  };
}
/** strings.json 모양 { version, groups:{ hud:{ 'hud.bag': '가방' … } } } 또는 납작한 { strings:{…} } → 납작한 표 */
export function flatStrings(file) {
  if (!file || typeof file !== 'object') return {};
  const out = { ...(file.strings ?? {}) };
  for (const g of Object.values(file.groups ?? {})) for (const [k, v] of Object.entries(g?.items ?? g ?? {})) if (typeof v === 'string') out[k] = v;
  return out;
}

/* ---------------- 그림 ---------------- */

/** images.json → 칸 이름 → 파일 경로 (파일이 빈 칸은 빠짐 = 지금 모습: 이모지·글자) */
export function imageFiles(images) {
  const out = {};
  for (const [slot, v] of Object.entries(images?.slots ?? {})) if (v?.file) out[slot] = `assets/ui/images/${v.file}`;
  return out;
}

/* ---------------- 배치 ---------------- */

export const ANCHORS = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];
/** 화면 갈래: CSS 의 휴대폰 자리 바꿈과 같은 경계 (ui.css 「알림 칸 묶음」과 같다) */
export const PROFILES = {
  pc: { name: 'PC', media: null },
  portrait: { name: '휴대폰 세로', media: '(orientation: portrait) and (max-width: 600px)' },
  landscape: { name: '휴대폰 가로', media: '(orientation: landscape) and (max-height: 560px)' },
};
/** HUD 요소 → 게임 안 고르기 (data-ui 이름). 새 요소는 여기와 layout.json defaults 에 같이 */
export const LAYOUT_ELEMENTS = {
  logo: { name: '로고', sel: '[data-ui="logo"]' },
  clock: { name: '시계', sel: '[data-ui="clock"]' },
  acorns: { name: '도토리', sel: '[data-ui="acorns"]' },
  menu: { name: '가방·섬폰·지도 단추', sel: '[data-ui="menu"]' },
  tool: { name: '든 도구', sel: '[data-ui="tool"]' },
  hint: { name: '키 안내', sel: '[data-ui="hint"]' },
  act: { name: '행동 안내 (Space·F)', sel: '[data-ui="act"]' },
  toasts: { name: '알림', sel: '[data-ui="toasts"]' },
  tray: { name: '알림 칸 묶음 (행사·운세·등대)', sel: '[data-ui="tray"]' },
};

const num = v => (Number.isFinite(+v) ? +v : 0);
/** 앵커 + 오프셋 → CSS 자리 값 (안전 영역 --sal 등 포함). 가운데 줄은 margin auto 로 세워서 요소의 transform 과 안 부딪친다 */
export function placeCss({ anchor = 'top-left', x = 0, y = 0, scale = 1, visible = true }) {
  if (visible === false) return { display: 'none' };
  const a = ANCHORS.includes(anchor) ? anchor : 'top-left';
  const [v, hz] = a === 'center' ? ['center', 'center'] : a.includes('-') ? a.split('-') : (a === 'top' || a === 'bottom') ? [a, 'center'] : ['center', a];
  const s = {
    position: 'fixed', transform: 'none', translate: 'none',
    left: 'auto', right: 'auto', top: 'auto', bottom: 'auto', margin: '0',
    width: 'max-content', height: 'max-content',
  };
  if (hz === 'left') s.left = `calc(${num(x)}px + var(--sal, 0px))`;
  else if (hz === 'right') s.right = `calc(${num(x)}px + var(--sar, 0px))`;
  else { s.left = `${num(x)}px`; s.right = `${-num(x)}px`; s['margin-left'] = 'auto'; s['margin-right'] = 'auto'; }
  if (v === 'top') s.top = `calc(${num(y)}px + var(--sat, 0px))`;
  else if (v === 'bottom') s.bottom = `calc(${num(y)}px + var(--sab, 0px))`;
  else { s.top = `${num(y)}px`; s.bottom = `${-num(y)}px`; s['margin-top'] = 'auto'; s['margin-bottom'] = 'auto'; }
  delete s.margin;
  const sc = num(scale) || 1;
  if (sc !== 1) { s.scale = String(sc); s['transform-origin'] = `${v === 'center' ? 'center' : v} ${hz === 'center' ? 'center' : hz}`; }
  return Object.fromEntries(Object.entries(s).filter(([, val]) => val !== undefined && val !== ''));
}

/** 한 갈래의 실제 자리 = defaults[갈래] ← overrides[갈래] (pc 가 아닌 갈래는 pc 값 위에 덮는다) */
export function resolvePlace(layout, el, profile) {
  const d = layout?.defaults?.[el] ?? {}, o = layout?.overrides?.[profile]?.[el];
  const pcO = layout?.overrides?.pc?.[el];
  return { ...(d.pc ?? {}), ...(profile !== 'pc' ? d[profile] ?? {} : {}), ...(profile !== 'pc' && pcO ? pcO : {}), ...(o ?? {}) };
}

/** 겹치기 CSS: overrides 에 있는 요소만 (없으면 빈 글 = 지금 모습). 고르기 앞에 붙일 것 (예 '#ui') */
export function layoutCss(layout, scope = '') {
  const blocks = [];
  for (const [prof, info] of Object.entries(PROFILES)) {
    const ov = layout?.overrides?.[prof] ?? {};
    const rules = [];
    for (const el of Object.keys(ov)) {
      const meta = LAYOUT_ELEMENTS[el];
      if (!meta) continue;
      const css = placeCss(resolvePlace(layout, el, prof));
      const body = Object.entries(css).map(([k, v]) => `${k}: ${v} !important;`).join(' ');
      if (body) rules.push(`${scope ? `${scope} ` : ''}${meta.sel} { ${body} }`);
    }
    if (!rules.length) continue;
    blocks.push(info.media ? `@media ${info.media} {\n${rules.join('\n')}\n}` : rules.join('\n'));
  }
  return blocks.join('\n');
}

/** 로고: 그림이 있고 보이기가 꺼지지 않았으면 보인다 (그림이 없으면 HUD 로고 자리는 숨김 = 지금 모습) */
export function logoShown(images, layout, profile = 'pc') {
  if (!images?.slots?.logo?.file) return false;
  return resolvePlace(layout, 'logo', profile).visible !== false;
}

/* ---------------- 편집 요청 → 파일 (tools/apply-ui.mjs · 테스트) ---------------- */

/** 편집기 초안 { theme, strings, layout, images } 을 지금 파일들에 덮는다. 순수 함수 — 무엇이 바뀌었는지 changed 로 */
export function applyDraft(files, draft) {
  const out = JSON.parse(JSON.stringify(files));
  const changed = [];
  const th = draft?.theme ?? {};
  for (const sec of ['colors', 'radius']) for (const [k, v] of Object.entries(th[sec] ?? {})) {
    if (out.theme[sec]?.[k] === v) continue;
    (out.theme[sec] ??= {})[k] = v; changed.push(`theme.${sec}.${k}`);
  }
  for (const [k, v] of Object.entries(th.fonts ?? {})) {
    const cur = out.theme.fonts?.[k];
    if (JSON.stringify(cur) === JSON.stringify({ ...cur, ...v })) continue;
    (out.theme.fonts ??= {})[k] = { ...(cur ?? {}), ...v }; changed.push(`theme.fonts.${k}`);
  }
  const flat = flatStrings(out.strings);
  for (const [k, v] of Object.entries(draft?.strings ?? {})) {
    if (typeof v !== 'string' || flat[k] === v) continue;
    const g = Object.values(out.strings.groups ?? {}).find(gr => k in (gr.items ?? {}));
    if (g) g.items[k] = v; else ((out.strings.groups ??= {}).etc ??= { name: '그 밖', items: {} }).items[k] = v;
    changed.push(`strings.${k}`);
  }
  for (const [prof, els] of Object.entries(draft?.layout ?? {})) {
    if (!PROFILES[prof]) continue;
    for (const [el, place] of Object.entries(els ?? {})) {
      if (!LAYOUT_ELEMENTS[el]) continue;
      const o = ((out.layout.overrides ??= {})[prof] ??= {});
      if (place == null) { if (o[el]) { delete o[el]; changed.push(`layout.${prof}.${el}`); } continue; }
      const clean = {};
      if (place.anchor && ANCHORS.includes(place.anchor)) clean.anchor = place.anchor;
      for (const k of ['x', 'y']) if (Number.isFinite(+place[k])) clean[k] = Math.round(+place[k]);
      if (Number.isFinite(+place.scale) && +place.scale > 0) clean.scale = Math.round(+place.scale * 100) / 100;
      if (typeof place.visible === 'boolean') clean.visible = place.visible;
      if (JSON.stringify(o[el]) === JSON.stringify(clean)) continue;
      o[el] = clean; changed.push(`layout.${prof}.${el}`);
    }
  }
  for (const [slot, v] of Object.entries(draft?.images ?? {})) {
    const s = (out.images.slots ??= {})[slot];
    if (!s) continue;
    const file = v?.file ?? null;
    if (s.file === file) continue;
    s.file = file; changed.push(`images.${slot}`);
  }
  for (const k of Object.keys(out)) if (changed.some(c => c.startsWith(`${k}.`))) out[k].version = (Number(out[k].version) || 0) + 1;
  return { files: out, changed };
}
