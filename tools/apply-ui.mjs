#!/usr/bin/env node
// "UI 반영" (ui-parts): UI 편집기 초안(db drafts/ui) → assets/ui/ 네 파일.
//
//   node tools/apply-ui.mjs <초안.json> [--dry]     초안 { theme, strings, layout, images } 을 파일에 (바뀐 파일 version +1)
//                                                  images.<칸>.file 은 assets/ui/images/ 에 먼저 넣어 둔 파일 이름 (편집기 assets 에서 내려받음)
//   node tools/apply-ui.mjs --scan [--dry]         코드의 t('키', '기본 글') 을 모아 strings.json 에 없는 키를 더한다
//                                                  (이미 있는 키의 글은 그대로 — 편집기에서 고친 값을 지키려고). 없어진 키는 알려만 준다
//   node tools/apply-ui.mjs --check                 strings.json 이 코드 키를 모두 담는지만 (테스트와 같은 검사)
//
// 파일 모양과 순서는 docs/notes/ui-parts.md 「UI 반영」.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UI_FILES, applyDraft, flatStrings } from '../src/ui/parts.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const write = (p, j) => writeFileSync(join(ROOT, p), JSON.stringify(j, null, 2) + '\n');

/** 문구를 찾는 파일들 (단계적으로 늘린다: HUD · 섬폰 · 시작 화면 → 가방 · 상점 · 지도 · 대화창 → 박물관 · 옷장 · 작업대 → 편지 · 앨범 · 집 꾸미기 · 저장 옮기기 · 문제 알리기 · 시계) */
export const SCAN_FILES = ['src/ui/hud.js', 'src/ui/phone.js', 'tools/web-loader.html', 'src/ui/bag.js', 'src/ui/shop.js', 'src/ui/map.js', 'src/ui/dialog.js', 'src/ui/museum.js', 'src/ui/closet.js', 'src/ui/craft.js', 'src/ui/letter.js', 'src/ui/album.js', 'src/ui/housing.js', 'src/ui/transfer.js', 'src/ui/report.js', 'src/ui/clock.js'];
/** 키 첫 칸 → 묶음 이름 (편집기 탭) */
export const GROUPS = { hud: 'HUD', phone: '섬폰', loader: '시작 화면', bag: '가방', shop: '상점', map: '지도', dialog: '대화창', museum: '박물관', closet: '옷장', craft: '작업대', letter: '편지', album: '앨범', housing: '집 꾸미기', transfer: '저장 옮기기', report: '문제 알리기', clock: '시계', etc: '그 밖' };

const unq = s => s.replace(/\\'/g, "'");
/** 파일 글에서 { 키: 기본 글 } — t('k', '글') · T('k', '글') · data-s="k">글< · 섬폰 앱 표(phone.app.<id>) */
export function scanText(text, file = '') {
  const out = {};
  for (const m of text.matchAll(/\b[tT]\(\s*'([\w.]+)'\s*,\s*'((?:[^'\\]|\\.)*)'/g)) out[m[1]] ??= unq(m[2]);
  for (const m of text.matchAll(/data-s="([\w.]+)"[^>]*>([^<]+)</g)) out[m[1]] ??= m[2].trim();
  if (file.endsWith('phone.js')) for (const m of text.matchAll(/\{ id: '(\w+)', name: '([^']+)'/g)) out[`phone.app.${m[1]}`] ??= m[2];
  return out;
}
export function scanAll(root = ROOT) {
  const out = {};
  for (const f of SCAN_FILES) Object.assign(out, scanText(readFileSync(join(root, f), 'utf8'), f));
  return out;
}

/** strings.json 에 코드 키를 더한 새 파일 + 더한 키 · 코드에 없는 키 */
export function mergeScan(file, found) {
  const out = JSON.parse(JSON.stringify(file ?? { version: 0, groups: {} }));
  out.groups ??= {};
  const have = flatStrings(out);
  const added = [];
  for (const [k, v] of Object.entries(found).sort(([a], [b]) => a.localeCompare(b))) {
    if (k in have) continue;
    const g = GROUPS[k.split('.')[0]] ? k.split('.')[0] : 'etc';
    (out.groups[g] ??= { name: GROUPS[g], items: {} }).items[k] = v;
    added.push(k);
  }
  const unused = Object.keys(have).filter(k => !(k in found));
  if (added.length) out.version = (Number(out.version) || 0) + 1;
  return { file: out, added, unused };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1]);
if (isMain) {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  if (args.includes('--scan') || args.includes('--check')) {
    const cur = existsSync(join(ROOT, UI_FILES.strings)) ? read(UI_FILES.strings) : null;
    const { file, added, unused } = mergeScan(cur, scanAll());
    console.log(`코드 키 ${Object.keys(scanAll()).length} · 새 키 ${added.length}${added.length ? ` (${added.slice(0, 12).join(', ')}${added.length > 12 ? ' …' : ''})` : ''} · 코드에 없는 키 ${unused.length}${unused.length ? ` (${unused.join(', ')})` : ''}`);
    if (args.includes('--check')) process.exit(added.length ? 1 : 0);
    if (!dry && added.length) { write(UI_FILES.strings, file); console.log(`→ ${UI_FILES.strings} v${file.version}`); }
  } else {
    const draftPath = args.find(a => !a.startsWith('--'));
    if (!draftPath) { console.error('쓰는 법: node tools/apply-ui.mjs <초안.json> [--dry] | --scan | --check'); process.exit(2); }
    const raw = JSON.parse(readFileSync(draftPath, 'utf8'));
    const draft = raw.draft ?? raw;   // db 문서 통째로 줘도 됨
    const files = Object.fromEntries(Object.entries(UI_FILES).map(([k, p]) => [k, read(p)]));
    // 그림: 로컬 편집기는 dataUrl 을 초안에 담는다 → 파일로. 웹 편집기는 저장소 asset id → Claude 가 read_asset 으로 받아 file 이름대로 둔다
    for (const [slot, v] of Object.entries(draft.images ?? {})) {
      if (!v || v.file === null) continue;
      const ext = (v.name?.split('.').pop() || 'png').toLowerCase().replace('jpeg', 'jpg');
      v.file ??= `${slot.replace(/\./g, '-')}.${ext}`;
      const dest = join(ROOT, 'assets/ui/images', v.file);
      if (v.dataUrl && !dry) writeFileSync(dest, Buffer.from(v.dataUrl.split(',')[1] ?? '', 'base64'));
      else if (!v.dataUrl && !existsSync(dest)) { console.error(`그림이 없어요: assets/ui/images/${v.file} (칸 ${slot}${v.asset ? `, 저장소 asset ${v.asset}` : ''}) — 편집기 저장소에서 먼저 내려받아 그 이름으로 두세요`); process.exit(1); }
    }
    const { files: next, changed } = applyDraft(files, draft);
    console.log(changed.length ? `바뀔 것 ${changed.length}:\n  ${changed.join('\n  ')}` : '바뀐 것 없음');
    if (!dry) for (const [k, p] of Object.entries(UI_FILES)) if (next[k].version !== files[k].version) { write(p, next[k]); console.log(`→ ${p} v${next[k].version}`); }
  }
}

// 그림 폴더에 있지만 칸이 안 가리키는 파일 (정리용, 테스트가 씀)
export function strayImages(root = ROOT) {
  const dir = join(root, 'assets/ui/images');
  if (!existsSync(dir)) return [];
  const used = new Set(Object.values(read(UI_FILES.images).slots ?? {}).map(v => v?.file).filter(Boolean));
  return readdirSync(dir).filter(f => statSync(join(dir, f)).isFile() && !f.startsWith('.') && !used.has(f));
}
