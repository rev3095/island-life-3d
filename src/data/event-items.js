// 8차 계절 행사 아이템 (검수 보드 wave8 D81-A · D82-A): 행사 채집 IC-EV-01–04 와 보상 가구 FU-43–46.
// items.js 는 이 파일을 붙이기만 한다 (festival-items.js 와 같은 방식). M8-P2 가 행사 하나씩 줄을 더한다 — 행사 넷(EV-01–04) 모두 들어 있다.
// 행사 채집은 행사 기간에만 나온다 (나오는 자리·때는 놀이 트랙 src/gameplay/events/<slug>.js 가 ctx.services.events.live() 로 거른다).

import { ITEM_SETS as S, furnRows } from './tables.js';

/** 아이템 분류 하나 (item-sets.json catalog.extraCategories.event) */
export const EVENT_CATEGORY = S.catalog.extraCategories.event;

/** [slug, 보드 ID, 이름, 글자용 emoji, 팔 때 값, 얻는 법, 행사, { model, variant }?] — 표 item-sets.json event. 아이콘 = assets/items/renders/event-<slug>_thumb.png,
 *  색 변형이면 모델 하나(event-<model>)의 변형 그림 event-<model>_<variant>_thumb.png (버섯 셋 = 모델 하나, 보드 ID 도 하나) */
export const EVENT_GOODS = S.event.map(({ slug, code, name, emoji, price, from, event, model, variant }) =>
  [slug, code, name, emoji, price, from, event, ...(model ? [{ model, variant }] : [])]);

/** 가구 표(FURN)와 같은 모양 + 보드 ID: [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처, 보드 ID] — 표 furniture-sets.json event */
export const EVENT_FURN = furnRows('event');

/** 아이템 표에 넣을 것 (icon = items.js 의 itemIcon) */
export const eventItems = itemIcon => EVENT_GOODS.map(([slug, code, name, emoji, price, from, ev, art]) => ({
  id: `event.${slug}`, category: EVENT_CATEGORY.key, code, name, icon: itemIcon(`event-${art?.model ?? slug}`, art?.variant), emoji, price, from, event: ev,
  ...(art?.variant ? { variant: art.variant } : {}),
}));
