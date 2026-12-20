// M22-P3 부엌 (18차 검수 보드 wave18 D291-A · D292-A): 조리대 FU-125 → 요리 창 UI-47 (작업대 창 ui.craft 를 source 로 다시 씀) · 먹기 기운 · 대접.
// 설정 assets/farm/farm.json kitchen (레시피 열둘 · 기운 표), 규칙(순수)은 아래 export 함수 (tests/farm.test.mjs).
//  - 조리대: 섬에 놓은 것(world 물체 'fu:kitchen-stove') 앞 Space 84 (망원경 85 아래 · 실내 가구 80 위) / 집 안은 house 가구 메뉴 「요리하기」
//    → 묻기 창 「요리하기 · 먹기 · 그만두기」.
//  - 레시피는 재료를 한 번씩 다 가져 보면 열린다 — 가방에 들어온 채소·물고기·과일 id·분류를 state.farm.seen 에 적는다.
//  - 먹기: 가방의 요리 하나 → 기운 하나 (새로 먹으면 바뀜). 2시간 기운은 게임 시각(time.now().ms), 「오늘」 기운은 그날 05:00 까지,
//    「다음 선물」 기운은 town:gift 를 받으면 끝. 기운 값은 data.luck.add 로 건다 (타로와 더해짐).
//  - 대접: 요리는 누구에게 줘도 좋아한다 (town/rules.js giftReaction — 분류 dish = 적어도 like). 처음 대접하면 farm:treat (장면 s84 — P4).
//  - 첫 수확 → 조리대를 모찌가 보내 줌 · 채소 basketAt 개 → 채소 바구니 FU-126 · 요리 열둘 다 → 레시피 책장 FU-127.
// 이벤트 (보냄): farm:cook { id, first } · farm:eat { id, buff } · farm:treat { slug, id, first } · farm:reward { item }
import { createRecipes } from '../../data/recipes.js';
import { FURN_KIND } from '../../world/variants.js';
import { dirOfFacing } from '../decor/rules.js';

/** 레시피 표 (farm.json kitchen.recipes) → createRecipes 모양 */
export const recipeRows = cfg => (cfg.kitchen?.recipes ?? []).map(r => Object.freeze({ id: r.id, result: r.id, count: 1, needs: r.needs, unlock: true, buff: r.buff }));

/** 열린 레시피인가: 재료 한 줄마다 그 id(또는 분류)를 가져 본 적이 있으면 (seen = { ids: {id:1}, cats: {fish:1} }) */
export const recipeKnown = (row, seen) => !!row && row.needs.every(nd => (nd.id ? !!seen?.ids?.[nd.id] : !!seen?.cats?.[nd.category]));

/** 기운 하나 만들기 (순수): buffs[key] + 지금 → { key, label, luck, until?, day?, once? } */
export function makeBuff(cfg, key, n) {
  const b = cfg.kitchen?.buffs?.[key];
  if (!b || !n) return null;
  return { key, label: b.label, luck: { ...b.luck }, ...(b.hours ? { until: n.ms + b.hours * 3600000 } : {}), ...(b.today ? { day: n.dayKey } : {}), ...(b.once ? { once: b.once } : {}) };
}
/** 기운이 아직 살아 있나 (순수) */
export const buffLive = (buff, n) => !!buff && !!n && (buff.until == null || n.ms < buff.until) && (buff.day == null || buff.day === n.dayKey);

export function createKitchen(ctx, cfg, { st, now, toast, emit, nameOf, emojiOf }) {
  const S = () => ctx.services;
  const K = cfg.kitchen ?? {};
  const ROWS = recipeRows(cfg);
  const STOVE = K.stove ?? 'furn.kitchen-stove';
  const STOVE_KIND = FURN_KIND + STOVE.replace(/^furn\./, '');
  const items = () => S().data?.items;
  const inv = () => S().data?.inventory;
  const seen = () => (st().seen ??= { ids: {}, cats: {} });
  let engine = null;
  const recipes = () => (engine ??= inv() ? createRecipes(inv(), { recipes: ROWS, known: id => recipeKnown(ROWS.find(r => r.id === id), seen()) }) : null);

  // ── 재료를 가져 본 기록 (레시피 열기) ──
  function noteBag() {
    const bag = inv(), I = items();
    if (!bag?.slots || !I) return;
    const s = seen(), need = new Set(ROWS.flatMap(r => r.needs.map(nd => nd.id ?? `#${nd.category}`)));
    const before = ROWS.filter(r => recipeKnown(r, s)).length;
    for (const slot of bag.slots) {
      if (!slot) continue;
      if (need.has(slot.id)) s.ids[slot.id] = 1;
      const cat = I.get(slot.id)?.category;
      if (cat && need.has(`#${cat}`)) s.cats[cat] = 1;
    }
    const after = ROWS.filter(r => recipeKnown(r, s));
    if (after.length > before && st().opened) {
      const told = (st().toldRecipes ??= {});
      const fresh = after.filter(r => !told[r.id]);
      for (const r of fresh) told[r.id] = 1;
      if (fresh.length && st().gave?.stove) toast(`새 요리를 만들 수 있어요: ${fresh.map(r => nameOf(r.id)).join(', ')} — 조리대에서`, '🍳');
    }
  }

  // ── 기운 ──
  const buff = () => { const b = st().buff, n = now(); return buffLive(b, n) ? b : null; };
  const offLuck = S().data?.luck?.add?.(() => buff()?.luck ?? null);
  ctx.events.on('town:gift', () => { const b = st().buff; if (b?.once === 'town:gift') st().buff = null; });

  async function eat() {
    const bag = inv(), I = items();
    const isDish = s => !!s && I?.get(s.id)?.category === 'dish';
    if (!bag?.slots?.some(isDish)) { toast('먹을 요리가 없어요 — 먼저 요리해요', '🍽️'); return; }
    const slot = await S().ui?.bag?.open?.({ mode: 'pick', title: '무엇을 먹을까요?', hint: '요리를 먹으면 기운이 하나 생겨요 (새로 먹으면 바뀌어요)', filter: isDish });
    if (slot == null || !isDish(bag.slots[slot])) return;
    const id = bag.slots[slot].id, row = ROWS.find(r => r.id === id);
    const b = makeBuff(cfg, row?.buff ?? 'walk', now());
    bag.remove(slot, 1);
    st().buff = b;
    ctx.events.emit('sfx', { name: 'pickup', pitch: 0.8 });
    toast(`${nameOf(id)}을(를) 먹었어요! ${b?.label ?? ''}`, emojiOf(id));
    emit('farm:eat', { id, buff: b?.key ?? null });
  }

  async function cook() {
    const R = recipes(), ui = S().ui;
    if (!R || !ui?.craft?.open) return;
    noteBag();
    await ui.craft.open({
      title: '조리대', color: '#D2553F', goLabel: '🍳 요리하기',
      empty: ['🍳', '아직 아는 요리가 없어요.', '텃밭 채소를 거둬 가방에 넣어 보면 레시피가 떠올라요.'],
      source: { list: () => R.list(), canCraft: id => R.canCraft(id), craft: id => R.craft(id) },
      sound: () => { for (let i = 0; i < 3; i++) ctx.events.emit('sfx', { name: 'water', volume: 0.35, pitch: 1.4 + i * 0.1, delay: i * 0.25 }); },
      onCraft: id => {
        const f = st(), cooked = (f.cooked ??= {});
        const first = !cooked[id];
        cooked[id] = (cooked[id] ?? 0) + 1;
        if (!f.firsts.cook) f.firsts.cook = now()?.dayKey ?? true;
        emit('farm:cook', { id, first });
        if (ROWS.every(r => cooked[r.id])) reward('shelf', 'furn.recipe-shelf', '요리 열둘을 다 만들었어요! 기념으로 레시피 책장을 받았어요');
      },
    });
  }

  async function open() {
    const ui = S().ui;
    if (!ui?.dialog?.open) return cook();
    const b = buff();
    const pick = await ui.dialog.open({ speaker: '조리대', color: '#D2553F', lines: [b ? `지금 기운: ${b.label}` : '무엇을 할까요?'], choices: ['요리하기', '먹기', '그만두기'] });
    if (pick === 0) return cook();
    if (pick === 1) return eat();
  }

  // ── 받는 가구 ──
  function reward(key, item, text) {
    const f = st(), gave = (f.gave ??= {});
    if (gave[key]) return false;
    const got = inv()?.add?.(item, 1) ?? 0;
    if (!got) { toast('가방이 꽉 차서 선물을 못 받았어요. 자리를 비우면 다시 줄게요', '🎒'); return false; }
    gave[key] = now()?.dayKey ?? true;
    toast(text, items()?.get(item)?.emoji ?? '🎁');
    emit('farm:reward', { item });
    return true;
  }
  function onHarvest() {
    const f = st();
    if ((f.harvests ?? 0) >= (K.giveStoveAfterHarvest ?? 1)) reward('stove', STOVE, '모찌가 조리대를 보내 줬어요! 집 안이나 섬에 놓고 Space 로 요리해요');
    if ((f.harvests ?? 0) >= (K.basketAt ?? 20)) reward('basket', 'furn.veg-basket', `채소를 ${K.basketAt ?? 20}개나 거뒀어요! 채소 바구니를 받았어요`);
  }

  // ── 섬에 놓은 조리대 앞 ──
  function stoveInFront() {
    const sv = S(), pl = sv.player, objs = sv.world?.objects;
    if (!pl?.position || !objs?.query || sv.house?.inside || Math.abs(pl.position.x) > 200 || sv.decor?.active || sv.world?.islet?.active) return null;
    const [dx, dz] = dirOfFacing(pl.facing ?? 0);
    return objs.query(pl.position.x + dx * 0.9, pl.position.z + dz * 0.9, 0.9).find(o => o.kind === STOVE_KIND) ?? null;
  }
  function register(gp) {
    gp.add({ name: 'farm-stove', intent: 'action', priority: 84, label: () => '조리대', test: () => stoveInFront(), run: () => open() });
  }

  ctx.events.on('inventory:changed', () => noteBag());
  ctx.events.on('farm:harvest', () => onHarvest());
  ctx.events.on('town:gift', ({ slug, item } = {}) => {
    if (items()?.get(item)?.category !== 'dish') return;
    const f = st(), first = !f.firsts.treat;
    if (first) f.firsts.treat = now()?.dayKey ?? true;
    emit('farm:treat', { slug, id: item, first });
    if (first) {   // 장면 s84 — 배우 mochi 자리에 그 주민 (cast), 자리 = 그 주민
      const p = S().town?.villagers?.find?.(x => x.slug === slug)?.actor?.position ?? null;
      emit('farm:story', { kind: 'treat', slug, cast: slug === 'mochi' ? {} : { mochi: slug }, ...(p ? { x: p.x, z: p.z } : {}) });
    }
  });

  return {
    register, open, cook, eat, noteBag, onHarvest,
    isStove: id => id === STOVE,
    buff: () => (buff() ? { ...buff() } : null),
    known: () => ROWS.filter(r => recipeKnown(r, seen())).map(r => r.id),
    dispose: () => offLuck?.(),
  };
}
