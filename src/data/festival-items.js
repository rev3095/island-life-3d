// 5차 Z5 축제 아이템 (검수 보드 z5): 부스에서 만드는 것 IC-FE-01–04 와 엔딩 사진 가구 FU-34.
// items.js 는 이 파일을 붙이기만 한다 (표 값은 PLAN 65 ① 부터 assets/data/item-sets.json festival · furniture-sets.json festival — 여기는 게임 칸만).
// 축제 분류 아이템은 누구에게나 아주 좋아하는 선물 (town/rules.js giftReaction).

import { ITEM_SETS as S, furnRows } from './tables.js';

/** 아이템 분류 하나 (item-sets.json catalog.extraCategories.festival) */
export const FESTIVAL_CATEGORY = S.catalog.extraCategories.festival;

/** [slug, 보드 ID, 이름, 글자용 emoji, 팔 때 값, 얻는 법] — 표 item-sets.json festival. 아이콘 = assets/items/renders/festival-<slug>_thumb.png */
export const FESTIVAL_GOODS = S.festival.map(({ slug, code, name, emoji, price, from }) => [slug, code, name, emoji, price, from]);

/** 가구 표(FURN)와 같은 모양: [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처] — 표 furniture-sets.json festival (FU-34) */
export const FESTIVAL_FURN = furnRows('festival');

/** 아이템 표에 넣을 것 (icon = items.js 의 itemIcon) */
export const festivalItems = itemIcon => FESTIVAL_GOODS.map(([slug, code, name, emoji, price, from]) => ({
  id: `festival.${slug}`, category: FESTIVAL_CATEGORY.key, code, name, icon: itemIcon(`festival-${slug}`), emoji, price, from,
}));
