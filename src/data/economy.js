// 사고팔기: 파는 값, 사는 값, 날마다 바뀌는 도토리상점 물건 (dayKey 시드라 같은 날엔 늘 같다).
// 영업 시각·하루 물건 수는 assets/data/rules.json 의 shop 칸, 값은 items.json (표 편집기 → "숫자 반영").
import * as items from './items.js';
import { rngFor, sample } from './rng.js';
import { RULES } from './tables.js';
import { sellMult, buyMult } from './luck.js';

export const SHOP_HOURS = { open: RULES.shop.open, close: RULES.shop.close };   // 도토리상점 영업 8~22시
export const SHOP_FURNITURE_PER_DAY = RULES.shop.furniturePerDay;
export const SHOP_OUTDOOR_PER_DAY = RULES.shop.outdoorPerDay ?? 0;   // 10차 D99-A: 하루 가구 중 야외 가구 몫 (실내 셋 + 야외 둘 — B-20)
export const SHOP_FLOWER_SEEDS_PER_DAY = RULES.shop.flowerSeedsPerDay;

const FRUIT_TREES = items.list('fruit').filter(f => f.variant && !f.islet).map(f => f.id);   // 무인도 과일(P35)은 섬 특산이 되지 않는다
/** 섬 특산 과일: 섬 시드로 정해진다. 특산 과일은 싸게(nativePrice 100), 나머지는 비싸게(500) 팔린다 */
export const nativeFruit = seed => FRUIT_TREES[Math.floor(rngFor(seed, 'native-fruit')() * FRUIT_TREES.length)];

/** 파는 값 (가방 한 개 기준) */
export function sellPrice(id, { native = null } = {}) {
  const it = items.get(id);
  if (!it) return 0;
  if (it.category === 'fruit' && id === native) return it.nativePrice;
  return it.price;
}

/** 사는 값. 상점에서 안 파는 물건은 0 */
export const buyPrice = id => items.get(id)?.buy ?? 0;

export const isShopOpen = hour => hour >= SHOP_HOURS.open && hour < SHOP_HOURS.close;
/** 실내 전수 (낮/밤 매장): 영업 시각(open–close) = 'day' 낮 매장, 그 밖 = 'night' 밤 매장. 상점은 늘 들어갈 수 있고 매장(진열·열린 방)만 바뀐다 */
export const shopPhase = hour => (isShopOpen(hour) ? 'day' : 'night');
const NIGHT = RULES.shop.night ?? {};
const ALWAYS = RULES.shop.always ?? [];

/**
 * 오늘의 가구 (10차 D99-A): 상점 가구 후보(source 'shop') 중 야외 가구(outdoor) outdoor 개 + 나머지 실내 가구 → [실내…, 야외…].
 * 야외 후보가 모자라면 실내로, 실내 후보가 모자라면 야외로 채운다 (합계 total 은 지킨다). 순수 함수 (tests/recipes-economy.test.mjs)
 */
export function pickShopFurniture(pool, rng, { total = SHOP_FURNITURE_PER_DAY, outdoor = SHOP_OUTDOOR_PER_DAY } = {}) {
  const outPool = pool.filter(f => f.outdoor).map(f => f.id), inPool = pool.filter(f => !f.outdoor).map(f => f.id);
  const nOut = Math.min(outdoor, outPool.length, total);
  const nIn = Math.min(total - nOut, inPool.length);
  const ins = sample(inPool, nIn, rng);
  const outs = sample(outPool, Math.min(outPool.length, total - nIn), rng);   // 실내가 모자라면 야외를 더
  return { indoor: ins, outdoor: outs, all: [...ins, ...outs] };
}

/** 그날의 상점 물건: 가구 5 (실내 3 + 야외 2, B-20) + 도구 5 + 꽃씨 2 + 묘목. furniture = [실내…, 야외…] (진열 받침 순서, assets/interior/places/shop.json stock) */
export function shopStock(dayKey, seed = 0) {
  const rng = rngFor(seed, dayKey, 'shop');
  const furn = pickShopFurniture(items.list('furn').filter(f => f.source === 'shop'), rng);
  const furniture = furn.all;
  const tools = items.list('tool').map(t => t.id);
  const seeds = sample(items.list('seed').filter(s => s.flower).map(s => s.id), SHOP_FLOWER_SEEDS_PER_DAY, rng);
  const saplings = items.list('seed').filter(s => s.tree).map(s => s.id);
  // B-14 무인도 투어 섬 여행 표: 선착장 배 말고 도토리상점에서도 늘 (사는 값 = items.json buy)
  const tickets = items.get('mat.tour-ticket')?.buy > 0 ? ['mat.tour-ticket'] : [];
  // 실내 전수: 낮/밤 늘 파는 것 (rules.json shop.always — 잠수 트랙 tool.scuba-kit 처럼 다른 트랙이 더하는 아이템은 표에 있고 값이 있을 때만)
  const always = ALWAYS.filter(id => items.get(id)?.buy > 0);
  const dayTools = tools.filter(id => !always.includes(id));
  // 밤 매장 (지하 밤 코너 RM-21): 밤 가구 후보에서 날마다 몇 개 · 밤 도구 · 밤 간식 (모두 표에 있고 값이 있는 것만)
  const sold = id => items.get(id)?.buy > 0;
  const night = {
    furniture: sample((NIGHT.furniture ?? []).filter(sold), NIGHT.furniturePerDay ?? 2, rngFor(seed, dayKey, 'shop-night')),
    tools: (NIGHT.tools ?? []).filter(id => sold(id) && !always.includes(id)),
    snacks: (NIGHT.snacks ?? []).filter(sold),
  };
  const dayAll = [...new Set([...furniture, ...dayTools, ...seeds, ...saplings, ...tickets, ...always])];
  const nightAll = [...new Set([...night.furniture, ...night.tools, ...night.snacks, ...always])];
  return { furniture, indoor: furn.indoor, outdoor: furn.outdoor, tools: dayTools, seeds, saplings, tickets, always, night, all: dayAll, nightAll };
}

/** 가방·지갑에 붙여 쓰는 판매·구매. getSeed / getDayKey 는 그때그때 상태에서 읽는다 */
export function createEconomy({ inventory, wallet, getSeed = () => 0, getDayKey = () => null }) {
  const native = () => nativeFruit(getSeed());
  // M12 D112-A: 그날 타로 카드·달빛 가게 보너스 (luck.js) — 표 값(sellPrice·buyPrice)은 그대로 두고 여기서만 곱한다
  const catOf = id => items.get(id)?.category ?? null;
  const price = id => { const v = sellPrice(id, { native: native() }); return v > 0 ? Math.round(v * sellMult(catOf(id))) : v; };
  const buyNow = id => { const v = buyPrice(id); return v > 0 ? Math.round(v * buyMult(catOf(id))) : v; };
  /** 그날 파는 물건 목록 (상점 주인 「주문」 창). phase 'night' 면 밤 매장 것 */
  // 다른 모듈이 더하는 진열 (M22 텃밭: 제철 채소 씨앗 — farm 이 addStock 으로). fn(dayKey, phase) → 아이템 id 목록 (값이 있는 것만 들어간다)
  const extras = [];
  const extraOf = (dayKey, phase) => extras.flatMap(fn => { try { return fn(dayKey, phase) ?? []; } catch (e) { console.warn('[economy] 더한 진열', e); return []; } }).filter(id => buyPrice(id) > 0);
  const stock = (dayKey = getDayKey(), phase = 'day') => { const g = shopStock(dayKey, getSeed()); return [...new Set([...(phase === 'night' ? g.nightAll : g.all), ...extraOf(dayKey, phase)])]; };

  return {
    sellPrice: price,
    buyPrice: buyNow,
    nativeFruit: native,
    isOpen: isShopOpen,
    phase: shopPhase,
    /** 낮 매장 시각 { open, close } (rules.json shop) */
    hours: SHOP_HOURS,
    stock,
    /** 진열 더하기 (M22 텃밭 씨앗) → 해제 함수 */
    addStock(fn) { extras.push(fn); return () => { const i = extras.indexOf(fn); if (i >= 0) extras.splice(i, 1); }; },
    stockGroups: (dayKey = getDayKey()) => shopStock(dayKey, getSeed()),
    /** 가방 칸 팔기 → 받은 도토리 (0 = 못 팜). 가구·도구도 팔린다 */
    sell(slotIndex, n = 1) {
      const slot = inventory.slots[slotIndex];
      if (!slot) return 0;
      const each = price(slot.id);
      if (each <= 0) return 0;
      const sold = inventory.remove(slotIndex, n);
      return sold ? (wallet.add(each * sold), each * sold) : 0;
    },
    /** 사기 → 'ok' | 'money' (도토리 모자람) | 'full' (가방 꽉 참) | 'none' (안 파는 물건) */
    buy(id, n = 1) {
      const cost = buyNow(id) * n;
      if (!cost) return 'none';
      if (inventory.canFit(id, n) < n) return 'full';
      if (!wallet.spend(cost)) return 'money';
      inventory.add(id, n);
      return 'ok';
    },
  };
}
