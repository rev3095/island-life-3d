// 게임 숫자 표 (6차 M6-P5): assets/data/items.json (아이템 사전) · rules.json (시작 지급·상점·채집 확률·하루·레시피·생일·주민 숫자).
// PLAN 65 ① (data-json): 예전 src/data/*-items.js 에 박혀 있던 표도 JSON 으로 — furniture-sets.json (items.json 밖 가구 줄 12묶음 — 맨 위 칸 하나가 묶음 하나 · 밖에 놓는 가구 outdoor)
// · item-sets.json (축제·행사·야시장·별 조각 아이템, 분류·이름표, 미술품 가품 색·느루 대사, 바다 생물 빠르기, 출현 서식지, 박물관 분류). 노트 docs/notes/data-json.md.
// 요소 편집기(elem-editor.html)에서 고치고 채팅 "요소 반영" 으로 들어온다 (docs/notes/p36-elem-editor.md).
// 표를 쓰는 모듈(items·spawns·economy …)이 읽자마자 쓸 수 있게 이 모듈이 표를 다 받을 때까지 기다린다 (top-level await).
// 브라우저는 assets.loadJSON (웹 게시본도 같은 경로), node(테스트·도구, 22.3+)는 파일을 바로 읽는다.
const fs = globalThis.process?.getBuiltinModule?.('node:fs');

async function load(path) {
  if (fs) return JSON.parse(fs.readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
  const { loadJSON } = await import('../core/assets.js');
  return loadJSON(path);
}

/** 이 모듈이 읽는 표 파일 (편집기 게시 목록·웹 빌드 검사 — tests/data-json.test.mjs) */
export const TABLE_FILES = ['assets/data/items.json', 'assets/data/rules.json', 'assets/data/furniture-sets.json', 'assets/data/item-sets.json'];

export const [ITEM_TABLE, RULES, FURNITURE_SETS, ITEM_SETS] = await Promise.all([
  load('assets/data/items.json'), load('assets/data/rules.json'), load('assets/data/furniture-sets.json'), load('assets/data/item-sets.json'),
]);

/** 가구 줄 { slug, name, size, from, emoji, price, buy, source, id?, season? } → 예전 표 모양 [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처, 보드 ID?, 계절?] */
export const furnRows = key => (FURNITURE_SETS[key] ?? []).map(({ slug, name, size, from, emoji, price, buy, source, id, season }) =>
  [slug, name, size, from, emoji, price, buy ?? 0, source, ...(id ? [id] : []), ...(season ? [season] : [])]);
