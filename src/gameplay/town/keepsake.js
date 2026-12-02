// 주민만의 선물 (fest-bond-gifts): 친밀도 단계(친구 30 · 단짝 60 · 절친 90 — rules.json town.tiers)에 처음 닿으면,
// 다음 날 그 주민에게 처음 말 걸 때 그 주민만의 선물을 하나 준다 (하루 하나, 낮은 단계부터).
//   친구 · 단짝 = 이미 있는 가구를 그 주민 색 변형으로 · 절친 = 주민마다 새 가구 FU-113–124 (src/data/album-items.js KEEPSAKE_FURN).
// 이 파일 앞쪽은 순수 규칙 (node 테스트), createKeepsake 가 게임 고리 (town/index.js 가 만들고 town/talk.js 가 부른다).
// 저장: state.villagers[slug].keepsake = { seen: { <단계>: dayKey | '' }, got: { <단계>: dayKey } }
//   seen = 그 단계에 닿은 걸 안 날 ('' = 대화 밖(편지 등)에서 닿아 날을 모름 → 다음 대화에서 바로 준다).
// 이벤트: town:keepsake { slug, tier, item, variant, first, x?, z? } — first 면 장면 s76 (story trigger keepsake-first).
import { RULES } from '../../data/tables.js';
import { TIERS } from './rules.js';

/** 선물을 주는 단계 (rules.json town.keepsake.tiers, 없으면 친구·단짝·절친) */
export const KEEPSAKE_TIERS = RULES.town?.keepsake?.tiers ?? ['friend', 'close', 'best'];
const MIN = Object.fromEntries(TIERS);

/** 주민마다 단계별 선물: [아이템 id, 색 변형] — 친구·단짝 변형은 가구 스펙 variants 의 이름 */
export const KEEPSAKE = {
  coco: { friend: ['furn.round-rug', 'orange'], close: ['furn.fruit-chair', 'orange'], best: ['furn.cat-tower'] },
  bori: { friend: ['furn.floor-lamp', 'blue'], close: ['furn.wood-bed', 'blue'], best: ['furn.dog-house'] },
  mochi: { friend: ['furn.flower-pots', 'pink'], close: ['furn.flower-shelf', 'purple'], best: ['furn.flower-cart'] },
  dubu: { friend: ['furn.round-rug', 'mint'], close: ['furn.radio', 'mint'], best: ['furn.fishing-chair'] },
  pong: { friend: ['furn.fruit-basket', 'peach'], close: ['furn.fruit-chair', 'peach'], best: ['furn.bread-oven'] },
  chorong: { friend: ['furn.wind-chime', 'blue'], close: ['furn.sofa', 'green'], best: ['furn.umbrella-pond'] },
  danpung: { friend: ['furn.radio', 'red'], close: ['furn.sofa', 'orange'], best: ['furn.fossil-case'] },
  gureum: { friend: ['furn.plant-pot', 'white'], close: ['furn.round-rug', 'pink'], best: ['furn.sea-painting'] },
  dalmuri: { friend: ['furn.wind-chime', 'night'], close: ['furn.sofa', 'blue'], best: ['furn.star-globe'] },
  pado: { friend: ['furn.snowman-lamp', 'blue'], close: ['furn.wood-bed', 'mint'], best: ['furn.sea-chest'] },
  ssalal: { friend: ['furn.fruit-basket', 'orange'], close: ['furn.wood-bed', 'yellow'], best: ['furn.seed-drawer'] },
  boreum: { friend: ['furn.plant-pot', 'terracotta'], close: ['furn.floor-lamp', 'cream'], best: ['furn.rocking-chair'] },
};

/** 주는 말 — 주민 파일 lines.keepsake.<단계> (고를 대사 목록, 한 칸 = 이어지는 여러 줄)에서 하나, 없으면 이것. {item} = 선물 이름 */
export const KEEPSAKE_LINES = {
  friend: ['있잖아, 우리 이제 친구지? 이거… 너 주려고 아껴 뒀어.', '{item}! 집에 두고 가끔 내 생각 해 줘.'],
  close: ['단짝한테만 주는 거야. 아무한테나 안 줘!', '{item}, 소중히 써 줘.'],
  best: ['우리가 절친이 된 기념이야.', '나한테 제일 소중한 {item}… 너라면 줄 수 있어!'],
};
/** 이모티콘 대화일 때 말풍선 (공용) */
export const KEEPSAKE_EMOTES = { friend: ['gift', 'smile', 'heart'], close: ['gift', 'heart', 'sparkle'], best: ['love', 'gift', 'sparkle'] };
/** 주민마다 다른 말풍선 (없는 단계는 공용) — 주민 성격·선물에 맞춘 이모티콘 (assets/emotes/emotes.json 키) */
export const KEEPSAKE_EMOTES_OF = {
  coco: { friend: ['gift', 'grin', 'run'], best: ['love', 'gift', 'zz'] },
  bori: { friend: ['gift', 'zz', 'smile'], close: ['gift', 'sleep', 'heart'] },
  mochi: { friend: ['flower', 'gift', 'smile'], close: ['flower', 'heart', 'sparkle'], best: ['love', 'flower', 'sparkle'] },
  dubu: { friend: ['dots', 'gift', 'fish'], close: ['dots', 'music', 'heart'], best: ['fish', 'gift', 'love'] },
  pong: { friend: ['yum', 'gift', 'grin'], close: ['yum', 'heart', 'party'], best: ['love', 'yum', 'party'] },
  chorong: { friend: ['rain', 'gift', 'grin'], close: ['shout', 'gift', 'heart'], best: ['love', 'rain', 'sparkle'] },
  danpung: { friend: ['maple', 'gift', 'smile'], close: ['maple', 'heart', 'sparkle'], best: ['love', 'look', 'sparkle'] },
  gureum: { friend: ['sweat', 'gift', 'smile'], close: ['sweat', 'heart', 'sparkle'], best: ['love', 'rainbow', 'gift'] },
  dalmuri: { friend: ['moon', 'gift', 'smile'], close: ['moon', 'heart', 'sparkle'], best: ['love', 'moon', 'sparkle'] },
  pado: { friend: ['bang', 'gift', 'grin'], close: ['fish', 'gift', 'heart'], best: ['love', 'wow', 'sparkle'] },
  ssalal: { friend: ['gift', 'good', 'smile'], close: ['gift', 'cheer', 'heart'], best: ['love', 'gift', 'party'] },
  boreum: { friend: ['smile', 'gift', 'heart'], close: ['think', 'gift', 'heart'], best: ['love', 'music', 'sparkle'] },
};
/** 그 주민·단계 말풍선 */
export const keepsakeEmotes = (slug, tier) => KEEPSAKE_EMOTES_OF[slug]?.[tier] ?? KEEPSAKE_EMOTES[tier];
/** 그 주민·단계 주는 말 (주민 파일 pool 에서 하나 → 줄 목록) */
export function keepsakeLines(pool, tier, r = Math.random) {
  if (!Array.isArray(pool) || !pool.length) return KEEPSAKE_LINES[tier];
  return [pool[Math.floor(r() * pool.length) % pool.length]].flat();
}
export const TIER_LABEL = { friend: '친구', close: '단짝', best: '절친' };

/** 상태 칸 (없으면 만든다) */
export function keepsakeOf(v) {
  const k = (v.keepsake ??= {});
  k.seen ??= {};
  k.got ??= {};
  return k;
}
/** 지금 친밀도로 닿은 선물 단계 중 아직 적지 않은 것을 적는다 (day = 오늘, '' = 날을 모름) → 새로 적은 단계 */
export function noteReached(v, day = '') {
  const k = keepsakeOf(v), out = [];
  for (const t of KEEPSAKE_TIERS) {
    if (MIN[t] == null || v.friendship < MIN[t] || k.seen[t] != null) continue;
    k.seen[t] = day;
    out.push(t);
  }
  return out;
}
/** 오늘 줄 선물 단계 (닿은 날이 오늘보다 앞이고 아직 안 받은 것 중 가장 낮은 것) | null */
export function dueTier(v, today) {
  const k = keepsakeOf(v);
  return KEEPSAKE_TIERS.find(t => k.seen[t] != null && !k.got[t] && String(k.seen[t]) < String(today)) ?? null;
}
/** 그 주민·단계 선물 → { id, variant } | null */
export function keepsakeItem(slug, tier) {
  const e = KEEPSAKE[slug]?.[tier];
  return e ? { id: e[0], ...(e[1] ? { variant: e[1] } : {}) } : null;
}
/** 지금까지 받은 주민 선물 수 (state.villagers 전체) */
export function keepsakeCount(state) {
  return Object.values(state?.villagers ?? {}).reduce((n, v) => n + Object.keys(v?.keepsake?.got ?? {}).length, 0);
}

/**
 * 게임 고리. give = town/talk.js giveItem, villagerState = rules.js villagerState, dayKey() = 오늘.
 * talk.js 가 대화 시작 때 step({ V, v, say, vars, fill, dayKey, lines }) 를 부른다 → 줬으면 true.
 */
export function createKeepsake(ctx, { give, villagerState, dayKey }) {
  const S = () => ctx.services;
  // 대화 중 단계가 오르면 (town/talk.js tierUp → town:bond up) 그날로 적는다 → 다음 날 준다
  ctx.events.on('town:bond', ({ slug, up } = {}) => {
    if (!slug || !up) return;
    noteReached(villagerState(ctx.state, slug), dayKey());
  });
  async function step({ V, v, say, vars, lines, r = Math.random }) {
    const today = dayKey();
    noteReached(v, '');   // 편지·답례 등 대화 밖에서 닿은 단계 (날을 모름 → 오늘 바로)
    const tier = dueTier(v, today);
    const it = tier ? keepsakeItem(V.slug, tier) : null;
    const data = S().data;
    if (!it || !data?.items?.get?.(it.id)) return false;
    const first = keepsakeCount(ctx.state) === 0;
    keepsakeOf(v).got[tier] = today;
    const item = data.items.get(it.id);
    vars.item = item.name;
    V.happy?.();
    ctx.events.emit('sfx', { name: 'acorn' });
    await say(keepsakeLines(lines?.keepsake?.[tier], tier, r), null, keepsakeEmotes(V.slug, tier));
    const left = give(ctx, it.id, 1, it.variant ? { variant: it.variant } : {});
    if (left > 0) {
      v.pending.push(it.variant ? { id: it.id, variant: it.variant } : it.id);
      S().ui?.toast?.(`가방이 꽉 차서 ${V.person?.name ?? ''}의 선물은 다음에 받아요`, '🎁');
    }
    // 앨범 「추억」: 받은 순간을 사진으로 (대화창은 DOM 이라 안 찍힌다)
    const title = `${V.person?.name ?? ''}의 ${TIER_LABEL[tier]} 선물 · ${item.name}`;
    setTimeout(() => Promise.resolve(S().album?.snap?.({ kind: 'keepsake', who: [V.slug], title })).catch(() => {}), 300);
    const p = V.actor?.position;
    ctx.events.emit('town:keepsake', { slug: V.slug, tier, item: it.id, variant: it.variant ?? null, first, ...(p ? { x: p.x, z: p.z } : {}), cast: V.slug === KEEPSAKE_SCENE_BASE ? {} : { [KEEPSAKE_SCENE_BASE]: V.slug } });
    return true;
  }
  return { step, count: () => keepsakeCount(ctx.state), table: KEEPSAKE };
}
/** 장면 s76 의 배우 자리 (다른 주민이면 cast 로 바꿔 끼운다) */
export const KEEPSAKE_SCENE_BASE = 'coco';
