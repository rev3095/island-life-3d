// M13 「매일 할 거리」 아이템 (13차 검수 보드 wave13 D140–D147 모두 A, concept/wave13-board.html):
// 별 조각 IC-MA-11 (색 셋 — 유성우 밤에 소원을 빈 다음 날 바닷가) · 레시피 쪽지 IC-MA-12 (유리병·풍선·섬 일지) · 별 조각 가구 FU-63–66 (별 조각 레시피로만).
// items.js 는 이 파일을 붙이기만 한다 (night-items.js 와 같은 방식). 새총 TO-07 은 도구 표(assets/data/items.json tools)에 있다.
// 놀이는 src/gameplay/daily/ (설정 assets/daily/daily.json).

import { ITEM_SETS as S, furnRows } from './tables.js';

const D = { ...S.daily, stars: S.dailyStars, recipeNote: S.recipeNote };   // 표 item-sets.json dailyStars · daily · recipeNote
/** [slug, 이름, 글자용 emoji, 팔 때 값, 모델 변형, 얻는 법] — 표 item-sets.json dailyStars. 분류 mat (재료), 모델 mat-star-piece (색 변형 셋) */
export const DAILY_STARS = D.stars.map(({ slug, name, emoji, price, variant, from }) => [slug, name, emoji, price, variant, from]);
export const STAR_IDS = DAILY_STARS.map(([slug]) => `mat.${slug}`);
/** 레시피 쪽지: 가방에 들어오면 daily 모듈이 읽고(하나 빠짐) 아직 모르는 새 레시피 하나를 연다 (D146-A). 다 알면 그냥 남아 팔 수 있다 */
export const RECIPE_NOTE = D.recipeNote.id;

/** 가구 표(FURN)와 같은 모양 + 보드 ID: [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처, 보드 ID] — 출처 'star' 별 조각 레시피 (상점·나무 흔들기 가구에 안 섞인다). 표 furniture-sets.json daily */
export const DAILY_FURN = furnRows('daily');

/** 아이템 표에 넣을 것 (icon = items.js 의 itemIcon) */
export const dailyItems = itemIcon => [
  ...DAILY_STARS.map(([slug, name, emoji, price, variant, from]) => ({
    id: `mat.${slug}`, category: 'mat', code: D.starCode, name, icon: itemIcon(D.starModel, variant), emoji, price, from,
  })),
  (({ id, code, name, model, emoji, price, from }) => ({ id, category: 'mat', code, name, icon: itemIcon(model), emoji, price, from }))(D.recipeNote),
];
