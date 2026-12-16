// M22 텃밭 아이템 (18차 검수 보드 wave18 반영 v1 — D289-A · D293-A · D294-A, https://claude.ai/artifact/VhKyuPdJMRVawTLMCjv8pa):
// 채소 씨앗 IC-SD-06–11 (분류 seed — crop 칸이 있어 꽃씨·묘목 진열·심기(gather/garden.js)에 안 섞인다) · 채소 IC-VG-01–06 (분류 veg).
// 표는 assets/data/item-sets.json farm (값), 자라기·계절은 assets/farm/farm.json. items.js 는 이 파일을 붙이기만 한다 (night-items.js 와 같은 방식).
import { ITEM_SETS as S } from './tables.js';

/** 아이템 분류 하나 (item-sets.json catalog.extraCategories.veg) */
export const VEG_CATEGORY = S.catalog.extraCategories.veg;

/** 아이템 표에 넣을 것 (icon = items.js 의 itemIcon) — 씨앗 아이콘 = seed-veg-bag 모델의 작물 색 변형, 채소 = veg-<slug> */
export const farmItems = itemIcon => [
  ...(S.farm?.seeds ?? []).map(({ crop, code, name, emoji, price, buy, peddler }) => ({
    id: `seed.${crop}`, category: 'seed', code, name, icon: itemIcon('seed-veg-bag', crop), emoji, price, buy, crop, ...(peddler ? { peddler: true } : {}),
  })),
  ...(S.farm?.crops ?? []).map(({ slug, code, name, emoji, price, desc }) => ({
    id: `veg.${slug}`, category: VEG_CATEGORY.key, code, name, icon: itemIcon(`veg-${slug}`), emoji, price, desc, crop: slug,
  })),
];
