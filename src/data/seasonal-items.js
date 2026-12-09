// M18-P4 계절 가구 (15차 검수 보드 wave15 D196-A, concept/wave15-board.html): 벚꽃·조개·단풍·눈 결정 가구 FU-92–104 (트로피 FU-89–91 은 대회 트랙).
// 계절 레시피로만 만든다 — 레시피 표는 assets/data/rules.json recipes 의 `season` 줄 (unlock: true). 그 계절 유리병·친구 이상 주민 선물로 열린다
// (src/gameplay/daily/index.js · town/talk.js). 일반 레시피 쪽지(유리병·풍선·일지)는 계절 레시피를 열지 않는다 (recipes.js locked()).
// items.js 는 이 파일을 붙이기만 한다 (daily-items.js 와 같은 방식). 모델은 그 계절 묶음 season-<계절> (tools/build-web.mjs SEASON_FILES).

import { ITEM_SETS as S, furnRows } from './tables.js';

/** 계절 이름 (constants.seasonOf 와 같은 키) — 표 item-sets.json seasons */
export const SEASONS = S.seasons.list;
export const SEASON_KO = S.seasons.ko;
export const SEASON_THEME = S.seasons.theme;

/** 가구 표(FURN)와 같은 모양 + 보드 ID + 계절: [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처, 보드 ID, 계절] — 출처 'season' (상점·나무 흔들기에 안 섞인다).
 *  표 furniture-sets.json seasonal (얻는 법 글도 표에 — 예전엔 「제작 — ○ 계절 레시피 (○ 유리병 · 친구 주민 선물)」 을 코드로 만들었다) */
export const SEASON_FURN = furnRows('seasonal');
export const SEASON_FURN_IDS = SEASON_FURN.map(([slug]) => `furn.${slug}`);
/** 아이템 id → 계절 */
export const SEASON_OF_FURN = Object.fromEntries(SEASON_FURN.map(r => [`furn.${r[0]}`, r[9]]));
