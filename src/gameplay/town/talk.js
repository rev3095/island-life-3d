// 주민과 대화: 인사 → 잡담 / 부탁 있어? / 선물 주기 / 잘 가. 친밀도·부탁·선물·답례는 rules.js, 대사는 lines/.
// 5차 Z5: 기본은 이모티콘 대화 (festival 모듈의 session — say 의 뒤 두 인자가 말풍선·고르기 이모티콘). 섬폰 "주민 글 대사 보기" 를 켜면 글 대화.
// 5차 생일(party.js): 주민 생일엔 생일 인사·케이크 한 번·선물 친밀도 3배, 플레이어 생일엔 그날 처음 말 걸 때 축하.
import { BIRTHDAY_GIFT_MULT } from '../../data/birthdays.js';
import {
  villagerState, tierOf, dailyTalk, addFriendship, greetingLines, chatLines, pickLines, fill, slotOf,
  makeRequest, matchesRequest, currentRequest, requestReward, receiveGift, giftBack, surpriseGift,
  REQUEST_POINTS, FRIEND_MAX, josa, noteBond,
} from './rules.js';
import { artStep } from './artwish.js';   // M18-P4 미술품 주고받기 (D195-A)
import { bondReward, giftEmotes } from './bond.js';   // M19-P2 사연 답례 (createBondStories)

export const MENU = ['잡담', '부탁 있어?', '선물 주기', '잘 가'];
export const TOGETHER_MENU = '같이 놀자';   // M15 (친구 이상일 때 잘 가 앞에)
export const TOGETHER_TOKEN = 'item:tool.rod';   // M15 이모티콘 대화: 낚싯대 = 같이 낚시
const TIER_NAME = { known: '아는 사이', friend: '친구', close: '단짝', best: '절친' };

/** 지금 시각·날씨·계절 (time 서비스가 없으면 브라우저 시계) */
export function context(ctx) {
  const time = ctx.services.time;
  const d = new Date();
  const now = time?.now?.() ?? { hour: d.getHours(), minute: d.getMinutes(), month: d.getMonth() + 1, dayKey: d.toISOString().slice(0, 10) };
  return {
    now,
    weather: time?.weather ?? 'clear',
    season: now.season ?? ctx.constants.seasonOf(now.month),
    dayKey: now.dayKey ?? ctx.services.data?.day?.key?.(),
    slot: slotOf(now),
    event: eventToday(ctx),
  };
}

/** 오늘 열린 계절 행사 id (행사 기간 안 · 첫 섬 축제 뒤, 8차 M8) — 주민 대사 lines.event[id] 를 고른다. 없으면 null */
function eventToday(ctx) {
  const E = ctx.services.events;
  try { return E?.isOpen?.() ? E.active?.()[0]?.ev.id ?? null : null; } catch { return null; }
}

/** 말하는 사람 하나에 묶인 대화창 열기 */
export function speaker(ctx, who, vars = {}) {
  return (lines, choices) => {
    const list = [lines].flat().filter(l => l != null && l !== '').map(l => fill(l, vars));
    if (!list.length && !choices) return Promise.resolve(null);
    return ctx.services.ui.dialog.open({ speaker: who.name, color: who.color, lines: list, voice: who.voice ?? who.slug, choices });
  };
}

/** 물건 받기 (data.collect: 도토리 주머니는 지갑으로). opts.variant = 가방 칸 변형 (주민 사진의 주민 slug). 다 못 받았으면 남은 수 */
export function giveItem(ctx, id, n = 1, opts = {}) {
  const data = ctx.services.data, ui = ctx.services.ui;
  const it = data?.items?.get?.(id);
  if (!data || !it) return n;
  const res = data.collect(id, n, opts.variant ? { variant: opts.variant } : undefined);
  if (res.acorns > 0) {
    ui.toast(`도토리 ${res.acorns.toLocaleString('ko-KR')}개를 받았어요`, '🌰');
    ctx.events.emit('sfx', { name: 'acorn' });
  } else if (res.added > 0) {
    try { ctx.services.player?.act?.('pickup', { lock: false })?.catch?.(() => {}); } catch { /* 동작이 없어도 괜찮다 */ }
    ui.toast(`${josa(res.added > 1 ? `${it.name} ${res.added}개` : it.name, '을')} 받았어요`, it.icon);
    ctx.events.emit('sfx', { name: 'pickup' });
  }
  return res.left;
}

export function createTalk(ctx, { lines, party = null, companion = null, keepsake = null }) {
  const data = () => ctx.services.data;
  const ui = () => ctx.services.ui;
  const itemName = id => data()?.items?.get?.(id)?.name ?? id;

  /** 가방에서 부탁에 맞는 첫 칸 (없으면 -1) */
  const findMatch = req => (data()?.inventory?.slots ?? []).findIndex(s => s && matchesRequest(req, data().items.get(s.id)));

  /** 5차 Z5 이모티콘 대화 (festival 모듈, 섬폰 '주민 글 대사 보기' 가 꺼져 있을 때) — say(글, 선택지, 이모티콘, 선택지 이모티콘) 을 말풍선으로 */
  const emoteSession = V => (ctx.services.festival?.emote?.on?.() ? ctx.services.festival.emote.session(V) : null);

  async function converse(V) {
    const E = emoteSession(V);
    try { await converseWith(V, E); } finally { E?.close(); }
  }

  async function converseWith(V, E) {
    const P = V.person, L = lines[V.slug];
    const c = context(ctx);
    const v = villagerState(ctx.state, V.slug);
    const r = Math.random;
    const recent = (V.recent ??= []);
    const vars = {};
    const say = E ? E.say : speaker(ctx, P, vars);   // 글 대화는 뒤의 두 인자(이모티콘)를 쓰지 않는다
    const ups = [];
    const note = up => { if (up) ups.push(up); };
    /** 친밀도 단계가 올랐을 때 한마디 + 알림 */
    const tierUp = up => {
      V.happy();
      if (TIER_NAME[up]) ui().toast(`${josa(P.name, '와')} ${josa(TIER_NAME[up], '이')} 되었어요`, '💛');
      ctx.events.emit('town:bond', { slug: V.slug, tier: up, up });   // M19-P2 사연 장면 트리거 (story bond-tier — 대화가 끝난 뒤 튼다)
      return pickLines(L.tierUp?.[up], r);
    };

    ctx.services.festival?.bond?.mark?.(V);   // 호감도 반응: 큰 반응을 본 데까지 (예전 저장은 지금부터)
    const first = !v.met;
    v.met = true;
    const daily = dailyTalk(v, c.dayKey);
    // M12 타로 「친구」(D112-A): 그날 처음 말 건 주민 마음 + (night 서비스가 하루 한 번만 내준다)
    if (daily.first) { const extra = ctx.services.night?.claimFriend?.(V.slug) ?? 0; if (extra > 0) { const fu = addFriendship(v, extra).up; daily.up ??= fu; } }
    const cc = { ...c, tier: tierOf(v.friendship), r, recent };
    const B = L.birthday;
    const bday = !!(B && party?.isBirthday(V.slug, c.dayKey));

    // 인사 (처음 만나면 자기소개, 집에 가던 길이면 그 얘기)
    let greet;
    if (first) greet = bday ? [...L.intro, ...pickLines(B.self, r, recent)] : L.intro.slice();
    else if (V.talkFrom === 'toDoor') greet = [...pickLines(L.greet[c.slot] ?? L.greet.evening, r, recent), ...pickLines(L.goingHome, r, recent)];
    else if (V.chatWith && L.chatting) { vars.other = V.chatWith.person.name; greet = pickLines(L.chatting, r, recent); }
    else if (bday && daily.first) greet = pickLines(B.self, r, recent);
    else greet = greetingLines(L, cc);
    V.chatWith = null;
    let gE = E ? E.greet({ first, bday: bday && (first || daily.first) }) : [];   // 인사 이모티콘
    // 플레이어 생일: 그날 처음 말 걸면 축하 한마디
    if (B && v.cheerDay !== c.dayKey && party?.isPlayerBirthday(c.dayKey)) {
      v.cheerDay = c.dayKey;
      greet.push(...pickLines(B.player, r, recent));
      gE = ['party', 'heart', gE[0]];
      V.happy();
    }
    if (daily.up) { greet.push(...tierUp(daily.up)); gE = [...gE.slice(0, 2), 'heart']; }   // 말 걸기 보너스로 단계가 올랐으면 인사에 붙인다
    // 호감도 반응: 글 대화·편지·창이 닫힌 뒤 닿은 구간 「처음 닿을 때」를 놓쳤으면 이번 대화 처음에 한 번
    try { await ctx.services.festival?.bond?.missed?.(V, E); } catch (e) { console.warn('[town] 놓친 호감도 반응', e); }

    // 자기 생일: 파티 케이크를 한 번 나눠 준다 (케이크 가구가 아이템 사전에 있을 때)
    const cake = bday && v.cakeDay !== c.dayKey ? party.cake() : null;
    if (cake) {
      v.cakeDay = c.dayKey;
      vars.item = itemName(cake);
      await say([...greet, ...pickLines(B.cake, r)], null, [gE[0], 'party', 'gift']);
      greet = []; gE = [];
      V.happy();
      const left = giveItem(ctx, cake);
      if (left > 0) { giveLater(v, cake, left); await say(pickLines(L.gift.full, r), null, ['sweat', 'gift']); }
    }

    // 지난번에 가방이 꽉 차서 못 준 물건 (항목은 id 또는 { id, variant })
    if (v.pending.length) {
      const entry = p => (typeof p === 'string' ? { id: p } : p);
      vars.item = itemName(entry(v.pending[0]).id);
      await say([...greet, ...pickLines(L.gift.pending, r)], null, [gE[0], 'gift', 'smile']);
      greet = []; gE = [];
      const left = [];
      for (const p of v.pending) { const e = entry(p); if (giveItem(ctx, e.id, 1, e) > 0) left.push(p); }
      v.pending = left;
    }
    // fest-bond-gifts: 친밀도 단계에 닿은 다음 날 처음 말 걸면 그 주민만의 선물 (town/keepsake.js, 하루 하나)
    if (daily.first && !first && keepsake) {
      try {
        const sayK = (a, b, e = []) => { const g = greet, g0 = gE[0]; greet = []; gE = []; return say([...g, ...[a].flat()], b, g0 ? [g0, ...e.slice(0, 2)] : e); };
        await keepsake.step({ V, v, say: sayK, vars, lines: L });
      } catch (e) { console.warn('[town] 주민 선물', e); }
    }
    // 친해지면 가끔 먼저 선물
    if (daily.first && !first) {
      const id = surpriseGift(v, P, c.dayKey, r);
      if (id) {
        vars.item = itemName(id);
        await say([...greet, ...pickLines(L.gift.surprise, r, recent)], null, [gE[0], 'gift', 'heart']);
        greet = []; gE = [];
        V.happy();
        const left = giveItem(ctx, id);
        if (left > 0) { giveLater(v, id, left); await say(pickLines(L.gift.full, r), null, ['sweat', 'gift']); }
      }
    }

    // M18-P4 (D195-A): 오늘 이 주민이 보고 싶은 미술품이 있으면 인사 뒤에 꺼낸다 (보여 주기 · 바꿔 주기)
    if (L.art) {
      try {
        let pre = greet;   // 인사는 첫 말에 붙여 한 번만
        const sayArt = (a, b, e, ce) => { if (!pre.length) return say(a, b, e, ce); const g = pre; pre = []; return say([...g, ...[a].flat()], b, [gE[0], ...(e ?? []).slice(1)], ce); };
        if (await artStep({ ctx, V, v, L, say: sayArt, vars, r, recent, note, addFriendship, pickLines, giveItem, giveLater, E, dayKey: c.dayKey })) { greet = []; gE = []; }
      } catch (e) { console.warn('[town] 미술품 부탁', e); }
    }

    // 말 걸기만으로 친밀도가 꽉 찼으면 사진은 인사 때 준다
    if (v.friendship >= FRIEND_MAX && !v.photo) { await givePhoto(greet); greet = []; gE = []; }

    // fest-heart-tutorial: 축제 마음이 열린 주민은 인사에 이어 먼저 축제 이야기를 꺼낸다 (festival/fest.js greet — 글·이모티콘 둘 다)
    if (await ctx.services.festival?.greet?.(V, E, { lines: greet.map(l => fill(l, vars)), emotes: gE })) { greet = []; gE = []; }

    if (E) {
      // 이모티콘 대화: 인사 말풍선 뒤 플레이어가 자유롭게 보낸다 (🎁 하나 = 선물, ❓ 하나 = 부탁 있어?)
      if (gE.length) await say(greet, null, gE);
      await E.chat({
        gift: giftFlow, request: requestFlow, note,
        things: () => { const q = currentRequest(v, c.dayKey); return [...(q ? [E.reqToken(q)] : []), ...(togetherOk() ? [TOGETHER_TOKEN] : [])]; },
        // M15: 🎣(낚싯대) 하나 = 같이 낚시, 🏃 하나 = 같이 산책 (친구 이상 — 덜 친하면 🏃 는 보통 이모티콘으로 판정)
        special: async one => {
          if (!companion || (one !== TOGETHER_TOKEN && one !== 'run')) return null;
          if (one === 'run' && !togetherOk()) return null;
          return (await togetherFlow(one === TOGETHER_TOKEN ? 'fish' : 'walk')) ? 'end' : true;
        },
        festival: ctx.services.festival?.ask ? () => ctx.services.festival.ask(V, E) : null,
      });
    } else {
      const menu = togetherOk() ? [...MENU.slice(0, 3), TOGETHER_MENU, MENU[3]] : MENU;   // M15: 친구 이상이면 「같이 놀자」
      const pick = menu[await say(greet.length ? greet : pickLines(L.menu, r, recent), menu)];
      if (pick === MENU[0]) await say(chatLines(L, { ...cc, tier: tierOf(v.friendship) }));
      else if (pick === MENU[1]) await requestFlow();
      else if (pick === MENU[2]) await giftFlow();
      else if (pick === TOGETHER_MENU) {
        const k = await say(pickLines(L.together?.ask, r, recent), ['같이 낚시', '같이 산책', '다음에']);
        if (k === 0 || k === 1) await togetherFlow(k === 0 ? 'fish' : 'walk');
        else await say(pickLines(L.bye, r, recent));
      } else await say(pickLines(L.bye, r, recent));
    }

    // 부탁·선물로 단계가 올랐으면 한마디, 친밀도 최고면 사진 한 번
    if (ups.length) await say(tierUp(ups.at(-1)), null, ['heart', 'sparkle']);
    if (v.friendship >= FRIEND_MAX && !v.photo) await givePhoto([]);
    // M19-P2: 이미 친구·단짝인데 못 본 사연이 있으면 (엔딩 뒤 오래 한 저장) 대화가 끝난 뒤 하루 하나 — 같이 놀러 가는 길이면 다음에
    if (!V.togetherWish) ctx.events.emit('town:bond', { slug: V.slug, tier: tierOf(v.friendship), up: null });

    async function givePhoto(before) {
      v.photo = true;
      vars.item = itemName('furn.villager-photo');
      V.happy();
      await say([...before, ...L.photo], null, ['love', 'sparkle', 'gift']);
      // 사진 변형 = 주민 slug (집에 놓으면 그 주민 사진이 걸린다)
      const left = giveItem(ctx, 'furn.villager-photo', 1, { variant: V.slug });
      if (left > 0) { v.pending.push({ id: 'furn.villager-photo', variant: V.slug }); await say(pickLines(L.gift.full, r), null, ['sweat', 'gift']); }
    }

    // ---- M15 같이 하기 ----
    /** 같이 놀자를 보여 줄 만큼 친한가 (오늘 이미 놀았어도 보여 주고, 물으면 「다음에」라고 한다) */
    function togetherOk() { return !!companion && companion.can(V).why !== 'tier'; }
    /** 같이 할래? → 승낙이면 대화가 끝난 뒤 따라온다 (V.togetherWish — index.js 가 시작) → 승낙했나 */
    async function togetherFlow(kind) {
      const ok = companion.can(V);
      if (!ok.ok) { await say(companion.refusal(V, ok.why), null, ok.why === 'tier' ? ['sweat', 'dots'] : ['smile', 'wait']); return false; }
      V.happy();
      await say(pickLines(L.together?.[kind === 'fish' ? 'fishYes' : 'walkYes'], r, recent), null, ['grin', kind === 'fish' ? TOGETHER_TOKEN : 'run', 'good']);
      V.togetherWish = kind;
      return true;
    }

    // ---- 부탁 ----
    async function requestFlow() {
      const req = currentRequest(v, c.dayKey);
      if (req) {
        vars.want = req.label;
        const t = E?.reqToken(req);
        if (findMatch(req) >= 0) {
          const a = await say(pickLines(L.request.remind, r, recent), ['여기 있어!', '아직이야'], ['bubble', t, 'ask'], [['good', t], ['wait']]);
          const slot = a === 0 ? await pickForRequest(req) : null;
          if (slot != null) await completeRequest(slot, req);
          else await say(pickLines(L.request.notYet, r, recent), null, ['smile', 'wait']);
        } else await say([...pickLines(L.request.remind, r, recent), ...pickLines(L.request.notYet, r, recent)], null, ['bubble', t, 'wait']);
        return;
      }
      if (v.doneDay === c.dayKey) { await say(pickLines(L.request.done, r, recent), null, ['smile', 'good']); return; }
      const d = data();
      const nreq = makeRequest(P, { dayKey: c.dayKey, items: d?.items, nativeFruit: d?.economy?.nativeFruit?.() });
      vars.want = nreq.label;
      const a = await say(pickLines(L.request.ask, r, recent), ['좋아, 구해 올게!', '이번엔 어려워'], ['bubble', E?.reqToken(nreq), 'ask'], [['good'], ['sad']]);
      if (a === 0) {
        v.request = nreq;
        await say(pickLines(L.request.accept, r, recent), null, ['grin', 'good']);
        ui().toast(`${P.name}의 부탁: ${nreq.label}`, '📝');
      } else await say(pickLines(L.request.decline, r, recent), null, ['smile', 'dots']);
    }

    function pickForRequest(req) {
      return ui().bag.open({
        mode: 'pick', title: `${P.name}의 부탁`, hint: `${req.label}${req.id ? '' : ' 아무거나'} 골라 주세요`,
        filter: s => matchesRequest(req, data().items.get(s.id)),
      });
    }

    async function completeRequest(slot, req) {
      const d = data();
      const s = d.inventory.slots[slot];
      const item = s && d.items.get(s.id);
      if (!item || !matchesRequest(req, item)) return;
      d.inventory.remove(slot, 1);
      v.request = null;
      v.doneDay = c.dayKey;
      noteBond(v, 'favor', c.dayKey);
      note(addFriendship(v, REQUEST_POINTS).up);
      vars.item = item.name;
      V.happy();
      ctx.events.emit('sfx', { name: 'pickup' });
      await say(pickLines(L.request.thanks, r, recent), null, ['love', 'sparkle']);
      const rw = requestReward(P, item, r);
      vars.reward = rw.id === 'mat.acorn-bag' ? `도토리 ${(rw.n * 100).toLocaleString('ko-KR')}개` : itemName(rw.id);
      await say(pickLines(L.request.reward, r, recent), null, ['gift', `item:${rw.id}`]);
      const left = giveItem(ctx, rw.id, rw.n);
      if (left > 0 && rw.id !== 'mat.acorn-bag') { giveLater(v, rw.id, left); vars.item = itemName(rw.id); await say(pickLines(L.gift.full, r), null, ['sweat', 'gift']); }
    }

    // ---- 선물 ----
    async function giftFlow() {
      const d = data();
      const slot = await ui().bag.open({
        mode: 'pick', title: `${P.name}에게 선물`, hint: '줄 물건을 골라 주세요 (도구는 못 줘요)',
        filter: s => d.items.get(s.id)?.category !== 'tool',
      });
      if (slot == null) { await say(pickLines(L.gift.cancel, r, recent), null, ['smile', 'dots']); return; }
      const s = d.inventory.slots[slot];
      const item = s && d.items.get(s.id);
      if (!item) return;
      const req = currentRequest(v, c.dayKey);
      if (req && matchesRequest(req, item)) { vars.want = req.label; await completeRequest(slot, req); return; }
      d.inventory.remove(slot, 1);
      ctx.events.emit('sfx', { name: 'pickup' });
      const res = receiveGift(v, P, item, c.dayKey, bday ? BIRTHDAY_GIFT_MULT : 1);
      note(res.up);
      // M22-P3 요리 기운 「다음 선물 친밀도 +2」(data.luck giftBonus — farm/kitchen.js 가 걸고, 이 이벤트를 듣고 지운다)
      const giftExtra = res.points > 0 ? Math.max(0, Math.round(ctx.services.data?.luck?.get?.('giftBonus') ?? 0)) : 0;
      if (giftExtra > 0) note(addFriendship(v, giftExtra).up);
      ctx.events.emit('town:gift', { slug: V.slug, item: item.id, reaction: res.reaction, extra: giftExtra });
      vars.item = item.name;
      if (res.reaction === 'love' || res.reaction === 'like' || bday) V.happy();
      const said = pickLines(v.giftsToday > 3 ? L.gift.many : L.gift[res.reaction], r, recent);
      if (bday && res.reaction !== 'dislike' && v.giftsToday <= 3) said.push(...pickLines(B.gift, r, recent));   // 생일 선물은 더 기뻐한다
      const saidE = v.giftsToday > 3 ? ['sweat', 'gift'] : { love: ['love', 'sparkle'], like: ['grin', 'heart'], normal: ['smile'], dislike: ['sweat', 'dots'] }[res.reaction] ?? ['smile'];
      await say(said, null, bday && res.reaction !== 'dislike' ? [...saidE.slice(0, 2), 'party'] : saidE);
      // M18-P4 (D196-A): 친구 이상 주민이 좋아하는 선물을 받으면 가끔 그 계절 레시피를 알려 준다 (창은 대화가 끝난 뒤 daily 가 띄움)
      if ((res.reaction === 'love' || res.reaction === 'like') && v.friendship >= 30 && v.seasonRecipeDay !== c.dayKey) {
        const rid = ctx.services.daily?.recipes?.fromVillager?.(P.name, r);
        if (rid) { v.seasonRecipeDay = c.dayKey; vars.item = itemName(rid); await say(pickLines(L.art?.recipe, r, recent), null, ['sparkle', `item:${rid}`]); }
      }
      const back = giftBack(v, P, res.reaction, c.dayKey, r);
      if (back) {
        vars.item = itemName(back);
        await say(pickLines(L.gift.back, r, recent), null, ['gift', `item:${back}`]);
        const left = giveItem(ctx, back);
        if (left > 0) { giveLater(v, back, left); await say(pickLines(L.gift.full, r), null, ['sweat', 'gift']); }
      }
    }
  }

  /** 집에 있는 주민 문 두드리기 (생일인 낮엔 문 너머로 불러들이고 생일 대화) */
  async function knock(V) {
    const L = lines[V.slug];
    const c = context(ctx);
    const late = c.slot === 'night' || c.slot === 'dawn';
    /** 문 너머 한마디 (이모티콘 대화면 말풍선) */
    const through = async (pool, emotes) => {
      const E = emoteSession(V);
      if (!E) { await speaker(ctx, V.person)(pickLines(pool, Math.random)); return; }
      try { await E.say(null, null, emotes); } finally { E.close(); }
    };
    if (!late && L.birthday && party?.isBirthday(V.slug, c.dayKey)) {
      ctx.events.emit('sfx', { name: 'door', volume: 0.5 });
      await through(L.birthday.door, ['party', 'gift']);
      await converse(V);
      return;
    }
    const wet = c.weather === 'snow' || c.weather === 'rain';
    const pool = late ? L.home.sleep : c.weather === 'snow' ? L.home.snow ?? L.home.rain : c.weather === 'rain' ? L.home.rain : L.home.day;
    ctx.events.emit('sfx', { name: 'door', volume: 0.5 });
    await through(pool, late ? ['zz', 'moon'] : wet ? [c.weather === 'snow' ? 'sparkle' : 'rain', 'smile'] : ['wave', 'smile']);
  }

  return { converse, knock };
}

function giveLater(v, id, left) {
  for (let i = 0; i < left; i++) v.pending.push(id);
}


// ---- M19-P2 주민 사연 장면 (16차 보드 D201-A) — 게시 파일 수 한도 때문에 따로 모듈을 만들지 않고 여기에 ----
// M19-P2 주민 사연 장면 (16차 보드 D201-A): 장면 s33–s52 은 데이터(assets/story/scenes/), 트리거는 story bond-tier (town/talk.js 가 town:bond 를 보낸다).
// 여기서는 장면 동안·끝날 때 줄 것만: 사진 컷(photo)에서 그 주민 사진을 앨범에 · ② 단짝이 끝나면 답례 가구 또는 말버릇 이모티콘 (town/bond.js BOND_STORY).
// 저장: state.town.storyGot (답례를 준 장면 id) · state.town.giftEmotes (열린 이모티콘 key — festival/talkui.js 가 「감정」 칸에 보여 준다).
export function createBondStories(ctx, { toast = () => {} } = {}) {
  const S = () => ctx.services;
  const bondOf = id => { const sc = S().story?.scene?.(id); return sc?.trigger?.on === 'bond-tier' ? sc : null; };
  const name = slug => S().town?.villagers?.find(V => V.slug === slug)?.person?.name ?? slug;
  const snapped = new Set();
  let skipped = null, pending = null;

  function snap(sc) {
    if (snapped.has(sc.id)) return;
    snapped.add(sc.id);
    const slug = sc.trigger.slug;
    Promise.resolve(S().album?.snap?.({ kind: 'story', who: [slug], title: sc.title || `${name(slug)} 이야기` })).catch(() => {});
  }
  ctx.events.on('story:shot', ({ id, take, shot } = {}) => {
    const sc = bondOf(id);
    if (!sc) return;
    const t = sc.takes?.find(x => x.key === take), s = t?.shots?.find(x => x.id === shot);
    if (s?.photo) pending = { sc, t: 0 };   // 배우·카메라가 자리 잡은 뒤 찍는다 (update — 사진 틀·하얀 번쩍임은 DOM 이라 사진에 안 찍힌다)
  });
  ctx.events.on('story:end', ({ id, skipped: sk } = {}) => {
    const sc = bondOf(id);
    if (!sc) return;
    skipped = sk;
    const slug = sc.trigger.slug, tier = sc.trigger.tier;
    const town = (ctx.state.town ??= {}), got = (town.storyGot ??= []);
    const r = bondReward(slug, tier, sc.id, got);
    if (!r) return;
    got.push(sc.id);
    if (pending?.sc === sc) pending = null;
    if (!snapped.has(sc.id)) setTimeout(() => snap(sc), 400);   // 건너뛰었으면 끝난 자리에서라도 한 장
    if (r.item) {
      const left = giveItem(ctx, r.item);
      if (left > 0) { { const v = villagerState(ctx.state, slug); for (let i = 0; i < left; i++) v.pending.push(r.item); } toast(`가방이 꽉 차서 ${name(slug)}의 선물은 다음에 받아요`, '🎁'); }
    }
    if (r.emote) {
      const list = giftEmotes(ctx.state);
      if (!list.includes(r.emote)) list.push(r.emote);
      const glyph = S().festival?.emotes?.glyph?.(r.emote) ?? '';
      toast(`${name(slug)}의 말버릇 이모티콘 ${glyph}을 배웠어요 (이모티콘 「감정」 칸)`, '💬');
    }
    ctx.events.emit('town:story', { id: sc.id, slug, tier, ...r, skipped });
  });
  /** 사진 컷이 시작되고 게임 시간 0.6초 뒤 한 장 (town update 가 부른다) */
  function update(dt) {
    if (!pending) return;
    if ((pending.t += dt) >= 0.6) { const sc = pending.sc; pending = null; snap(sc); }
  }
  return { update, got: () => ((ctx.state.town ??= {}).storyGot ??= []).slice(), emotes: () => giftEmotes(ctx.state).slice() };
}
