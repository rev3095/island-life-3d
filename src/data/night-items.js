// 12차 밤·새벽 아이템 (검수 보드 밤·새벽 D106–D114 모두 A, https://claude.ai/artifact/PLWgpRtW8quwEBFBVJiyWU):
// 야시장 먹거리 IC-NT-01–04 와 달빛 가게·새벽 천막 가구 FU-55–59.
// items.js 는 이 파일을 붙이기만 한다 (event-items.js 와 같은 방식). 가구 code 는 순번이 아니라 보드 ID.
// 야시장 먹거리는 토요일 밤에만 판다 (파는 때·자리는 놀이 트랙이 정한다).

import { ITEM_SETS as S, furnRows } from './tables.js';

/** 아이템 분류 하나 (item-sets.json catalog.extraCategories.night) */
export const NIGHT_CATEGORY = S.catalog.extraCategories.night;

/** [slug, 보드 ID, 이름, 글자용 emoji, 팔 때 값, 살 값, 얻는 법] — 표 item-sets.json night. 야시장 노점은 ui.shop 창(economy.buyPrice = buy)으로 판다. 아이콘 = assets/items/renders/night-<slug>_thumb.png */
export const NIGHT_GOODS = S.night.map(({ slug, code, name, emoji, price, buy, from }) => [slug, code, name, emoji, price, buy, from]);

/** 가구 표(FURN)와 같은 모양 + 보드 ID: [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처, 보드 ID] — 표 furniture-sets.json night
 *  출처 'night-shop' 달빛 가게 · 'dawn-tent' 새벽 천막 · P54 'fox-shop' 여우 상인 · 'odd-tent' 이상한 천막 · 'fortune-booth' 운세 부스 — 도토리상점(source 'shop') 진열·나무 흔들기 가구에는 안 섞인다
 *  (FU-74 미술품 받침 · FU-77 운세 탁자는 붙박이라 표 밖) */
export const NIGHT_FURN = furnRows('night');

/** 아이템 표에 넣을 것 (icon = items.js 의 itemIcon) */
export const nightItems = itemIcon => NIGHT_GOODS.map(([slug, code, name, emoji, price, buy, from]) => ({
  id: `night.${slug}`, category: NIGHT_CATEGORY.key, code, name, icon: itemIcon(`night-${slug}`), emoji, price, buy, from,
}));
