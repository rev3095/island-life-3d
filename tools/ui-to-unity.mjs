#!/usr/bin/env node
// UI 부품 → Unity UI Toolkit 파일 (ui-parts). unity/Editor/PogeunUiImporter.cs 와 같은 변환을 node 로 — 결과를 미리 보려고.
//
//   node tools/ui-to-unity.mjs [--out dist/unity-ui]
//
// 만드는 것 (모두 엔진 말로 바꾼 것, 원본은 assets/ui/ 네 파일):
//   Theme.uss     :root 의 --pk-* 변수 (색 · 반투명 색 · 둥글기 · 글꼴 Font Asset 자리)
//   HUD.uss       HUD 요소 9개 자리 (#<요소> = pc, .pk-portrait / .pk-landscape #<요소> = 휴대폰 갈래 — 루트 클래스는 C# 가 화면 보고 붙인다)
//   HUD.uxml      루트 pk-root 아래 요소 9개 (name = data-ui 이름) + 두 USS
//   Strings.csv   Key,Korean(ko) — Localization 패키지 String Table 가져오기 꼴 (묶음은 Shared Comments 칸)
//   Sprites.json  그림 칸 → 파일 · 9칸 테두리 (TextureImporter 설정용)
//   README.md     무엇을 어디에 두는지
// 대응표: docs/notes/ui-parts.md 「Unity 이식 대응표」.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UI_FILES, ANCHORS, PROFILES, LAYOUT_ELEMENTS, hexRgb, flatStrings, resolvePlace } from '../src/ui/parts.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const kebab = s => String(s).replace(/[A-Z]/g, m => `-${m.toLowerCase()}`);
const num = v => (Number.isFinite(+v) ? +v : 0);
/** USS 는 rgb(var() / a) 를 못 쓴다 → 자주 쓰는 투명도를 미리 풀어 둔다 (--pk-ink-a20 = ink 20%) */
export const ALPHAS = [10, 20, 35, 50, 70, 85];
/** 글꼴 → Unity Font Asset 자리 (Resources/Fonts/<이름> SDF). 한글 글리프를 넣어 만들어 둔다 */
export const fontResource = family => `resource("Fonts/${String(family).replace(/["']/g, '')} SDF")`;

/** theme.json → Theme.uss 글 */
export function themeUss(theme) {
  const L = [];
  for (const [k, v] of Object.entries(theme?.colors ?? {})) {
    const rgb = hexRgb(v);
    if (!rgb) continue;
    L.push(`  --pk-${kebab(k)}: ${v.toUpperCase()};`);
    for (const a of ALPHAS) L.push(`  --pk-${kebab(k)}-a${a}: rgba(${rgb.join(', ')}, ${a / 100});`);
  }
  for (const [k, f] of Object.entries(theme?.fonts ?? {})) if (f?.family) L.push(`  --pk-${kebab(k)}: ${fontResource(f.family)};   /* ${f.family} */`);
  for (const [k, v] of Object.entries(theme?.radius ?? {})) if (Number.isFinite(v)) L.push(`  --pk-radius-${kebab(k)}: ${v >= 999 ? 9999 : v}px;`);
  // 그림자: USS 에 box-shadow 가 없다 → 첫 겹의 y·색만 변수로 (C# 가 아래에 겹친 VisualElement 로 그린다)
  for (const [k, layers] of Object.entries(theme?.shadows ?? {})) {
    const l = Array.isArray(layers) ? layers[0] : null;
    if (!l) continue;
    const hex = String(l.color ?? '').startsWith('#') ? l.color : theme.colors?.[l.color];
    const rgb = hexRgb(hex);
    const name = k === 'md' ? 'shadow' : `shadow-${kebab(k)}`;
    if (rgb) L.push(`  --pk-${name}-color: rgba(${rgb.join(', ')}, ${l.alpha ?? 1});`, `  --pk-${name}-y: ${num(l.y)}px;`);
  }
  return `/* 세렌디피티 테마 (assets/ui/theme.json v${theme?.version ?? 0}) — tools/ui-to-unity.mjs 가 만듦, 손으로 고치지 말 것 */\n:root {\n${L.join('\n')}\n}\n`;
}

/** 한 요소 자리 { anchor, x, y, scale, visible } → USS 속성 (자리 값은 모두 다시 적어 갈래끼리 안 섞이게) */
export function placeUss({ anchor = 'top-left', x = 0, y = 0, scale = 1, visible = true } = {}) {
  if (visible === false) return { display: 'none' };
  const a = ANCHORS.includes(anchor) ? anchor : 'top-left';
  const [v, hz] = a === 'center' ? ['center', 'center'] : a.includes('-') ? a.split('-') : (a === 'top' || a === 'bottom') ? [a, 'center'] : ['center', a];
  const s = { display: 'flex', position: 'absolute', left: 'auto', right: 'auto', top: 'auto', bottom: 'auto', 'margin-left': '0', 'margin-top': '0' };
  if (hz === 'left') s.left = `${num(x)}px`;
  else if (hz === 'right') s.right = `${num(x)}px`;
  else { s.left = '50%'; s['margin-left'] = `${num(x)}px`; }
  if (v === 'top') s.top = `${num(y)}px`;
  else if (v === 'bottom') s.bottom = `${num(y)}px`;
  else { s.top = '50%'; s['margin-top'] = `${num(y)}px`; }
  s.translate = `${hz === 'center' ? '-50%' : '0'} ${v === 'center' ? '-50%' : '0'}`;
  const sc = num(scale) || 1;
  s.scale = `${sc} ${sc}`;
  s['transform-origin'] = `${hz === 'center' ? 'center' : hz} ${v === 'center' ? 'center' : v}`;
  return s;
}
const block = (sel, props) => `${sel} {\n${Object.entries(props).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;

/** layout.json → HUD.uss 글 (defaults + overrides 를 갈래마다 풀어 쓴다) */
export function hudUss(layout) {
  const out = [`/* 세렌디피티 HUD 자리 (assets/ui/layout.json v${layout?.version ?? 0}) — tools/ui-to-unity.mjs 가 만듦. 갈래 클래스는 루트(#pk-root)에 C# 가 붙인다 */`,
    block('#pk-root', { position: 'absolute', left: '0', top: '0', right: '0', bottom: '0', '-unity-font-definition': 'var(--pk-body)', color: 'var(--pk-ink)' })];
  for (const prof of Object.keys(PROFILES)) {
    for (const el of Object.keys(LAYOUT_ELEMENTS)) {
      const place = resolvePlace(layout, el, prof);
      if (!Object.keys(place).length) continue;
      const sel = prof === 'pc' ? `#${el}` : `.pk-${prof} #${el}`;
      if (prof !== 'pc') {   // 휴대폰 갈래는 pc 와 다를 때만
        const pc = resolvePlace(layout, el, 'pc');
        if (JSON.stringify(placeUss(pc)) === JSON.stringify(placeUss(place))) continue;
      }
      out.push(block(sel, placeUss(place)));
    }
  }
  return out.join('\n\n') + '\n';
}

/** layout.json → HUD.uxml (요소 이름 = 웹의 data-ui 이름) */
export function hudUxml(layout) {
  const els = Object.entries(LAYOUT_ELEMENTS).map(([el, m]) => {
    const size = layout?.defaults?.[el]?.pc?.size;
    const sz = Array.isArray(size) ? ` style="min-width: ${size[0]}px; min-height: ${size[1]}px;"` : '';
    return `    <ui:VisualElement name="${el}" class="pk-hud-el"${sz} tooltip="${m.name}" />`;
  });
  return `<ui:UXML xmlns:ui="UnityEngine.UIElements" xmlns:uie="UnityEditor.UIElements">
  <!-- 세렌디피티 HUD (tools/ui-to-unity.mjs 가 만듦). 요소 안 내용(시계 글·도토리 수·단추)은 게임 C# 가 채운다 -->
  <Style src="Theme.uss" />
  <Style src="HUD.uss" />
  <ui:VisualElement name="pk-root" picking-mode="Ignore">
${els.join('\n')}
  </ui:VisualElement>
</ui:UXML>
`;
}

const csvCell = v => (/[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
/** strings.json → Strings.csv (Key, Shared Comments = 묶음 이름, Korean(ko)). {name} 자리는 Smart String 과 같은 꼴이라 그대로 */
export function stringsCsv(file) {
  const rows = [['Key', 'Shared Comments', 'Korean(ko)']];
  for (const g of Object.values(file?.groups ?? {})) for (const [k, v] of Object.entries(g?.items ?? {})) rows.push([k, g.name ?? '', v]);
  const flat = flatStrings({ strings: file?.strings });
  for (const [k, v] of Object.entries(flat)) rows.push([k, '', v]);
  return rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

/** images.json → Sprites.json — 칸마다 파일 · Unity 에셋 경로 · 9칸 테두리 [왼, 아래, 오른, 위] (그림이 빈 칸도 자리로 적는다) */
export function spritesManifest(images) {
  return {
    version: images?.version ?? 0,
    folder: 'Assets/UI/Sprites',
    slots: Object.entries(images?.slots ?? {}).map(([slot, s]) => ({
      slot, name: s.name ?? slot, file: s.file ?? null,
      asset: s.file ? `Assets/UI/Sprites/${s.file}` : null,
      emoji: s.emoji ?? null, size: s.size ?? null,
      border: Number.isFinite(s.slice) ? [s.slice, s.slice, s.slice, s.slice] : null,
    })),
  };
}

const README = files => `# 세렌디피티 UI → Unity UI Toolkit (자동 생성)

원본: \`assets/ui/\` (theme v${files.theme?.version ?? 0} · strings v${files.strings?.version ?? 0} · images v${files.images?.version ?? 0} · layout v${files.layout?.version ?? 0}). 만든 것: \`node tools/ui-to-unity.mjs\`. Unity 안에서는 \`unity/Editor/PogeunUiImporter.cs\` (메뉴 Pogeun ▸ UI 가져오기)가 같은 파일을 만든다.

| 파일 | Unity 에 둘 곳 | 쓰는 법 |
|---|---|---|
| Theme.uss | Assets/UI/Generated/ | PanelSettings 의 Theme Style Sheet 에 더하거나 HUD.uxml 이 Style 로 부른다 |
| HUD.uss · HUD.uxml | Assets/UI/Generated/ | UIDocument 의 Source Asset = HUD.uxml. 휴대폰 갈래는 루트 #pk-root 에 .pk-portrait / .pk-landscape |
| Strings.csv | Localization ▸ String Table ▸ Import CSV | 키 그대로, {name} 은 Smart String |
| Sprites.json | (가져오기 스크립트가 읽음) | 그림 파일을 Assets/UI/Sprites 로 복사 · Sprite (2D and UI) · border = 9칸 |
| 글꼴 | Assets/Resources/Fonts/<이름> SDF | Theme.uss 의 resource("Fonts/… SDF") 자리 — 한글 글리프를 넣은 Font Asset |
`;

/** 네 파일 → { 파일 이름: 글 } */
export function unityFiles(files) {
  return {
    'Theme.uss': themeUss(files.theme),
    'HUD.uss': hudUss(files.layout),
    'HUD.uxml': hudUxml(files.layout),
    'Strings.csv': stringsCsv(files.strings),
    'Sprites.json': JSON.stringify(spritesManifest(files.images), null, 2) + '\n',
    'README.md': README(files),
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1]);
if (isMain) {
  const i = process.argv.indexOf('--out');
  const out = join(ROOT, i > 0 ? process.argv[i + 1] : 'dist/unity-ui');
  const files = Object.fromEntries(Object.entries(UI_FILES).map(([k, p]) => [k, existsSync(join(ROOT, p)) ? JSON.parse(readFileSync(join(ROOT, p), 'utf8')) : null]));
  mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries(unityFiles(files))) writeFileSync(join(out, name), text);
  console.log(`→ ${out} (${Object.keys(unityFiles(files)).join(' · ')})`);
}
