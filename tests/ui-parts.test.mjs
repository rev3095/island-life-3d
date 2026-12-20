// UI 부품 (ui-parts): assets/ui/ 네 파일이 지금 화면과 같은지(값이 없으면 지금 모습), 문구 키가 빠짐없는지, 배치 계산, 반영 도구, UI 편집기 게시 목록
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { UI_FILES, themeVars, placeCss, layoutCss, resolvePlace, applyDraft, makeT, flatStrings, imageFiles, LAYOUT_ELEMENTS, PROFILES, ANCHORS, logoShown } from '../src/ui/parts.js';
import { scanAll, mergeScan, strayImages } from '../tools/apply-ui.mjs';
import { PACKS, uiLoaderConfig, uiImageFiles } from '../tools/build-web.mjs';

const ROOT = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, ROOT), 'utf8');
const files = Object.fromEntries(Object.entries(UI_FILES).map(([k, p]) => [k, JSON.parse(read(p))]));

test('theme.json 의 색·글꼴·둥글기가 ui.css :root 기본값과 같다 (파일을 걸어도 지금 모습)', () => {
  const css = read('src/ui/ui.css');
  const root = css.slice(css.indexOf(':root {'), css.indexOf('/*ROOT-END*/'));
  const vars = themeVars(files.theme);
  for (const [k, v] of Object.entries(vars)) {
    if (k.startsWith('--pk-shadow')) continue;   // 그림자는 같은 모양을 다르게 적을 뿐
    const m = new RegExp(`${k}:\\s*([^;]+);`).exec(root);
    assert.ok(m, `ui.css :root 에 ${k} 가 없어요`);
    assert.equal(m[1].trim().toUpperCase(), v.toUpperCase(), k);
  }
  assert.equal(vars['--pk-ink-rgb'], '246 239 221');   // ui-mood: 글자색 = 크림빛 흰색
});

test('strings.json 이 코드의 문구 키를 모두 담는다 (node tools/apply-ui.mjs --scan)', () => {
  const found = scanAll();
  assert.ok(Object.keys(found).length >= 90, '문구 키가 너무 적어요');
  const { added } = mergeScan(files.strings, found);
  assert.deepEqual(added, [], `strings.json 에 없는 키: ${added.join(', ')}`);
  const t = makeT(flatStrings(files.strings));
  assert.equal(t('없는.키', '기본'), '기본');
  assert.equal(t('hud.acorns', '', { n: 3 }), '도토리 3개');
});

test('배치: overrides 가 비면 겹치기 CSS 도 비고(지금 모습), 요소·갈래 이름이 맞다', () => {
  assert.equal(layoutCss(files.layout), '');
  for (const el of Object.keys(files.layout.defaults)) assert.ok(LAYOUT_ELEMENTS[el], `모르는 요소 ${el}`);
  for (const el of Object.keys(LAYOUT_ELEMENTS)) {
    assert.ok(files.layout.defaults[el]?.pc, `defaults 에 ${el} pc 가 없어요`);
    assert.ok(ANCHORS.includes(files.layout.defaults[el].pc.anchor), el);
  }
  for (const p of Object.keys(files.layout.overrides)) assert.ok(PROFILES[p], p);
  const code = read('src/ui/hud.js') + read('src/ui/index.js');
  for (const el of Object.keys(LAYOUT_ELEMENTS)) assert.match(code, new RegExp(`(data-ui'?:? ?'${el}'|dataset\\.ui = '${el}')`), `HUD 에 data-ui="${el}" 이 없어요`);
});

test('배치 계산: 앵커 9칸 · 휴대폰 갈래는 pc 위에 덮임 · 숨기기', () => {
  assert.deepEqual([placeCss({ anchor: 'top-right', x: 5, y: 6 }).right, placeCss({ anchor: 'top-right', x: 5, y: 6 }).top], ['calc(5px + var(--sar, 0px))', 'calc(6px + var(--sat, 0px))']);
  const c = placeCss({ anchor: 'bottom', x: 0, y: 20, scale: 1.5 });
  assert.equal(c['margin-left'], 'auto'); assert.equal(c.bottom, 'calc(20px + var(--sab, 0px))'); assert.equal(c.scale, '1.5');
  assert.equal(placeCss({ anchor: 'center' })['margin-top'], 'auto');
  assert.deepEqual(placeCss({ visible: false }), { display: 'none' });
  const L = { defaults: { clock: { pc: { anchor: 'top-left', x: 14, y: 12 } } }, overrides: { pc: { clock: { anchor: 'top-left', x: 40, y: 12 } }, portrait: { clock: { visible: false } } } };
  assert.equal(resolvePlace(L, 'clock', 'portrait').x, 40);
  assert.equal(resolvePlace(L, 'clock', 'portrait').visible, false);
  const css = layoutCss(L, '.pk-root');
  assert.match(css, /\.pk-root \[data-ui="clock"\] \{ position: fixed !important;/);
  assert.match(css, /@media \(orientation: portrait\) and \(max-width: 600px\) \{\n\.pk-root \[data-ui="clock"\] \{ display: none !important; \}/);
});

test('반영 도구: 초안 → 바뀐 파일만 version +1, 모르는 칸은 버림', () => {
  const { files: out, changed } = applyDraft(files, {
    theme: { colors: { ink: '#222222', cream: files.theme.colors.cream } },
    strings: { 'hud.bag': '배낭', 'hud.map': files.strings.groups.hud.items['hud.map'] },
    layout: { pc: { clock: { anchor: 'top-left', x: 30.4, y: 12, scale: 1.2 }, nope: { x: 1 } }, tablet: { clock: {} } },
    images: { logo: { file: 'logo.png' }, nope: { file: 'x.png' } },
  });
  assert.deepEqual(changed.sort(), ['images.logo', 'layout.pc.clock', 'strings.hud.bag', 'theme.colors.ink']);
  assert.equal(out.theme.version, files.theme.version + 1);
  assert.equal(out.layout.overrides.pc.clock.x, 30);
  assert.equal(out.images.slots.logo.file, 'logo.png');
  assert.equal(applyDraft(files, {}).changed.length, 0);
});

test('그림: 칸이 가리키는 파일이 있고, 빈 칸이면 지금 모습 (로고 없음)', () => {
  for (const p of Object.values(imageFiles(files.images))) assert.ok(existsSync(new URL(p, ROOT)), p);
  assert.deepEqual(strayImages(), []);
  assert.equal(logoShown(files.images, files.layout), !!files.images.slots.logo.file);
  assert.deepEqual(uiImageFiles(), Object.values(imageFiles(files.images)));
});

test('웹 빌드: ui 묶음은 처음에 받고, 시작 화면엔 시작 화면 문구만 간다', () => {
  const ui = PACKS.find(p => p.name === 'ui');
  assert.ok(ui?.boot && ui.test('assets/ui/theme.json'));
  const cfg = uiLoaderConfig();
  assert.ok(Object.keys(cfg.strings).length > 10);
  assert.ok(Object.keys(cfg.strings).every(k => k.startsWith('loader.') || k.startsWith('phone.spec.')));
  assert.equal(cfg.vars, undefined, '기본 테마면 시작 화면 색을 덮지 않는다');
});

test('UI 편집기 게시 목록이 있고 파일이 모두 있다', () => {
  const list = JSON.parse(read('assets/ui/editor-files.json'));
  assert.equal(list.page, 'ui-editor.html');
  for (const f of [...list.files, list.page]) assert.ok(existsSync(new URL(f, ROOT)), f);
  for (const p of Object.values(UI_FILES)) assert.ok(list.files.includes(p), p);
  // 편집기가 import 하는 src 모듈은 목록에 있어야 게시본에서 열린다
  const page = read('ui-editor.html');
  for (const m of page.matchAll(/from '\.\/(src\/[^']+)'/g)) assert.ok(list.files.includes(m[1]), m[1]);
});

test('ui-to-unity: Theme.uss 변수 · HUD.uss/uxml 요소 9개 · Strings.csv 키 수 · C# 가져오기와 같은 이름', async () => {
  const { unityFiles, placeUss } = await import('../tools/ui-to-unity.mjs');
  const out = unityFiles(files);
  for (const k of Object.keys(files.theme.colors)) assert.match(out['Theme.uss'], new RegExp(`--pk-${k.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)}: #`));
  for (const el of Object.keys(LAYOUT_ELEMENTS)) { assert.match(out['HUD.uss'], new RegExp(`\n#${el} \{`)); assert.match(out['HUD.uxml'], new RegExp(`name="${el}"`)); }
  assert.equal(out['Strings.csv'].trim().split('\n').length - 1, Object.keys(flatStrings(files.strings)).length);
  assert.deepEqual(placeUss({ anchor: 'bottom', x: 4, y: 10 }).translate, '-50% 0');
  assert.equal(placeUss({ visible: false }).display, 'none');
  const cs = read('unity/Editor/PogeunUiImporter.cs');
  for (const el of Object.keys(LAYOUT_ELEMENTS)) assert.ok(cs.includes(`("${el}", "`), `C# 요소 ${el}`);
  for (const a of ANCHORS) assert.ok(cs.includes(`"${a}"`), `C# 앵커 ${a}`);
});
