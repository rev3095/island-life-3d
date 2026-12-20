// 가게 주인: 밤톨(도토리상점)·느루(박물관). 첫날엔 밤톨이 선착장에서 맞이하고 조작을 알려 준다.
// 실내 보드 interiors (반영 v1): 상점·박물관에 실내가 있으면(house.places) 영업시간엔 계산대·안내대 뒤에 서 있고(D72-A, mode 'desk'),
// 문 앞 행동 키(우선순위 90) = 들어가기, 실내 계산대 앞 행동 키 = 인사 → ui.shop / ui.museum (D73-A). 밖에서 할 일(첫날 안내·축하)이 끝나면 다시 들어간다.
// 실내가 없으면 예전처럼 문 옆 밖에 서서 문 앞 행동 키 → 인사 → 창. 첫날 안내는 우선순위 100.
// 첫날 할 일(ctx.services.intro, 3차 X3): 이름을 정하는 동안 첫 안내를 미루고, 다 마치면 밤톨이 축하하며 선물을 준다
// (집 안에서 마쳤으면 집 앞에서 기다리다가, 아니면 상점 문·밤톨 앞에서 우선순위 95).
import { createActor } from './actor.js';
import { KEEPERS } from './people.js';
import { context, speaker, giveItem } from './talk.js';
import { pickLines, josa } from './rules.js';

const DOOR_DIST = 1.5, KEEPER_DIST = 1.5, LOOK_DIST = 3;
const DESK_DIST = 2.6;      // 실내: 계산대 너머 주인까지 (계산대 앞 말 거는 자리에서 2칸 안팎)
const AWAY_DIST = 7;        // 밖에 나와 있던 주인은 플레이어가 이만큼 멀어지면 다시 들어간다
const MILESTONES = [5, 10, 20, 30, 40];
const CAT_KO = { fish: '물고기', bug: '곤충', fossil: '화석' };

export async function createKeepers(ctx, town, lines) {
  const world = ctx.services.world;
  const { places } = world;
  const [bActor, nActor] = await Promise.all([createActor(ctx, 'bamtol'), createActor(ctx, 'neuru')]);
  const LB = lines.bamtol, LN = lines.neuru;
  const r = Math.random;

  // 서 있을 자리: 문 옆 한 칸 (걸을 수 있는 곳을 찾는다)
  const beside = (door, side) => {
    for (const [dx, dz] of [[side * 1.35, 0.15], [side * 1.35, 0.7], [-side * 1.35, 0.15], [0, 1.4]]) {
      const x = door.x + dx, z = door.z + dz;
      if (world.island.isWalkable(x, z)) return { x, z };
    }
    return { x: door.x, z: door.z + 1 };
  };
  const shopDoor = places.shop?.door ?? places.plaza;
  const museumDoor = places.museum?.door ?? places.plaza;
  const B = makeKeeper('bamtol', bActor, beside(shopDoor, 1), 'shop', shopDoor);
  const N = makeKeeper('neuru', nActor, beside(museumDoor, -1), 'museum', museumDoor);
  const all = [B, N];

  // ---- 실내 (house.places, 실내 보드 D72-A): 계산대·안내대 자리. house 가 town 다음에 열리므로 그때그때 본다 ----
  const indoor = () => ctx.services.house?.places ?? null;
  const deskOf = K => indoor()?.info?.(K.home)?.keeper ?? null;
  const where = () => ctx.services.house?.where ?? null;
  /** 계산대 뒤로 (보이게) */
  function toDesk(K) {
    const d = deskOf(K);
    if (!d) return false;
    K.mode = 'desk';
    K.actor.path = [];
    K.actor.place(d.x, d.z, d.facing);
    K.actor.setOpacity(1);
    K.actor.fadeTo = 1;
    return true;
  }
  /** 밖(문 옆)에 나와 있던 주인이 문으로 들어간다: 사라졌다가 계산대(영업 중) 또는 가게 안(문 닫음)으로 */
  function goIn(K) {
    K.mode = 'goingIn';
    K.actor.fade(0, 0.6);
    town.sfxAt('door', K.door, 0.5);
  }
  /** 실내에 있는 주인을 문 옆 밖으로 잠깐 불러낸다 (첫날 축하 등) */
  function popOut(K) {
    if (K.mode !== 'desk' && K.mode !== 'inside' && K.mode !== 'goingIn') return;
    ctx.events.emit('sfx', { name: 'door', volume: 0.5 });
    K.actor.place(K.spot.x, K.spot.z, Math.PI);
    K.actor.setOpacity(0);
    K.actor.fade(1, 0.4);
    K.mode = 'stand';
  }

  // 플레이어가 들어오는데 주인이 아직 밖(걸어가는 중·문 옆)이면 바로 계산대로 — 안에선 밖이 안 보인다
  ctx.events.on('place:enter', ({ place } = {}) => {
    const K = all.find(k => k.home === place);
    if (!K || !['walk', 'stand', 'goingIn', 'toDesk', 'inside'].includes(K.mode)) return;
    if (K === B && !staffed(context(ctx).now.hour)) return;
    toDesk(K);
  });

  function makeKeeper(slug, actor, spot, home, door) {
    const K = {
      slug, actor, spot, home, door, person: KEEPERS[slug], mode: 'stand', run: false, noticedAt: -99, clock: 0, recent: [],
      get talkable() { return actor.visible && actor.opacity > 0.9; },
      beginTalk() { K.prev = K.mode; if (K.mode === 'walk') K.mode = 'talk-walk'; else K.mode = 'talk'; actor.speed = 0; actor.play('idle'); },
      endTalk() { K.mode = K.mode === 'talk-walk' ? 'walk' : K.prev === 'talk' ? 'stand' : K.prev; },
      happy() { actor.playOnce('happy'); },
    };
    actor.place(spot.x, spot.z, Math.PI);
    return K;
  }

  // ---- 밤톨: 영업시간엔 문 옆, 아니면 가게 안 (첫날엔 선착장) ----
  // 첫 입력(키·터치) 뒤에 말을 건다 — 소리 잠금이 풀려야 밤톨 목소리가 난다. 아무 입력이 없어도 12초 뒤엔 시작
  // 이름 정하기 창이 떠 있는 동안(intro.holding)은 기다렸다가, 닫히고 잠깐 뒤에 말을 건다
  const intro = { pending: !ctx.state.flags?.intro, running: false, wait: 1.6, idle: 0, heard: ctx.services.audio?.unlocked === true, held: false };
  const firstday = () => ctx.services.intro;
  const holding = () => !!firstday()?.holding;
  /** B-05: 장면을 트는 중이거나 줄 서 있으면 먼저 말을 걸지 않는다 (s01 도착 → 이름 정하기 → 밤톨 안내 순서) */
  const storyBusy = () => !!(ctx.services.story?.playing || ctx.services.story?.queue?.length);
  /** 대사의 {player}·{island} (intro 모듈이 없으면 기본값) */
  const names = () => firstday()?.names?.() ?? { player: '친구', island: '세렌디피티 섬' };
  if (intro.pending && !intro.heard) {
    const heard = () => { intro.heard = true; intro.wait = Math.min(intro.wait, 0.7); };
    addEventListener('keydown', heard, { once: true, capture: true });
    addEventListener('pointerdown', heard, { once: true, capture: true });
  }
  const isOpen = hour => ctx.services.data?.economy?.isOpen?.(hour) ?? (hour >= 8 && hour < 22);
  /** 실내 전수 (사용자 요청 6·7번): 실내가 있으면 상점은 늘 연다 — 영업 시각엔 낮 매장, 그 밖엔 밤 매장 (밤톨은 늘 계산대). 실내가 없는 게임이면 예전 영업 시각 */
  const staffed = hour => !!indoor()?.info?.('shop') || isOpen(hour);
  /** 지금 매장: 상점 안이면 들어갈 때 정한 것, 밖이면 지금 시각 */
  const phaseOf = hour => indoor()?.phase ?? ctx.services.data?.economy?.phase?.(hour) ?? (isOpen(hour) ? 'day' : 'night');
  if (intro.pending) {
    // 보통은 선착장(처음 서는 곳) 옆. 저장된 자리에서 시작하면 플레이어 곁에서 기다린다
    const pl = ctx.services.player?.position;
    const spawn = places.spawn ?? places.plaza;
    const sp = pl && Math.hypot(pl.x - spawn.x, pl.z - spawn.z) > 6 ? { x: pl.x, z: pl.z + 1.3 } : spawn;
    let s = { x: sp.x + 1.1, z: sp.z - 1.3 };
    if (!world.island.isWalkable(s.x, s.z)) s = { x: sp.x, z: sp.z - 1.6 };
    B.mode = 'intro';
    B.actor.place(s.x, s.z, Math.PI);
  } else if (!staffed(context(ctx).now.hour)) { B.mode = 'inside'; B.actor.setOpacity(0); B.actor.fadeTo = 0; }
  else B.mode = 'toDesk';   // house 가 열리면 계산대로 (실내가 없으면 문 옆에 그대로)
  N.mode = 'toDesk';

  function update(dt, now) {
    const pl = ctx.services.player?.position;
    for (const K of all) {
      K.clock += dt;
      const a = K.actor, p = a.position;
      const pd = pl ? Math.hypot(pl.x - p.x, pl.z - p.z) : 99;
      if (K.mode === 'walk') {
        const res = a.walk(dt, K.person.pace.walk, (x, z, dx, dz) => town.avoid(K, x, z, dx, dz));
        a.animateMove(a.speed);
        if (res === 'arrived' || res === 'stuck') { K.mode = 'stand'; a.path = []; a.lookAt(p.x, p.z + 5); if (res === 'stuck') a.place(K.spot.x, K.spot.z, Math.PI); }
      } else {
        a.animateMove(0);
        const still = K.mode === 'stand' || K.mode === 'desk';
        if (pl && pd < LOOK_DIST && a.visible) {
          a.lookAt(pl.x, pl.z);
          if (still && pd < 2.2 && K.clock - K.noticedAt > 45) { K.noticedAt = K.clock; if (r() < 0.35) K.happy(); }
        } else if (still && a.wantFacing == null && Math.abs(a.facing) < 2.9) a.lookAt(p.x, p.z + 5);   // 다시 앞(남쪽)을 본다
      }
      a.update(dt, pd < 30);
      // 실내 (D72-A): house 가 열리면 계산대로, 밖에 나와 있다가 플레이어가 멀어지면 다시 들어간다
      if (K.mode === 'toDesk') { if (!toDesk(K)) K.mode = 'stand'; }   // 실내가 없으면 문 옆에 그대로
      else if (K.mode === 'stand' && deskOf(K) && (!pl || pd > AWAY_DIST || where())) goIn(K);
      else if (K.mode === 'goingIn' && a.opacity < 0.05) {
        if (K !== B || staffed(now?.hour ?? context(ctx).now.hour)) toDesk(K);
        else { K.mode = 'inside'; a.place(K.spot.x, K.spot.z, Math.PI); }
      }
    }
    // 밤톨 영업시간 (실내가 있으면 문 닫을 때 계산대에서 사라지고, 열 때 계산대에 — 플레이어가 상점 안에 있는 동안은 그대로)
    if (now && !intro.pending) {
      const open = staffed(now.hour);
      if (B.mode === 'stand' && !open) { B.mode = 'inside'; B.actor.fade(0, 0.8); town.sfxAt('door', shopDoor, 0.5); }
      else if (B.mode === 'desk' && !open && where() !== 'shop') { B.mode = 'inside'; B.actor.fade(0, 0.8); }
      else if (B.mode === 'inside' && open) {
        if (!toDesk(B)) { B.mode = 'stand'; B.actor.place(B.spot.x, B.spot.z, Math.PI); B.actor.fade(1, 0.8); town.sfxAt('door', shopDoor, 0.5); }
      }
    }
    // 첫날: 선착장 가까이 오면 밤톨이 먼저 말을 건다 (이름을 다 정한 뒤)
    if (intro.pending && holding()) intro.held = true;
    else if (intro.held) { intro.held = false; intro.idle = 0; intro.wait = Math.max(intro.wait, 0.9); }
    if (intro.pending && !intro.running && !intro.held && pl && !ctx.services.ui?.isBlocking?.() && !storyBusy()) {
      intro.idle += dt;
      if (intro.heard) intro.wait -= dt;
      if ((intro.wait <= 0 || intro.idle > 12) && Math.hypot(pl.x - B.actor.position.x, pl.z - B.actor.position.z) < 5) town.conversation(B, introFlow);
    }
    // 첫날 할 일 축하: 집에서 나오면 집 앞에서 기다리던 밤톨이 먼저 말을 건다
    if (visit.wait >= 0 && (visit.wait -= dt) < 0 && visit.on) {
      if (ctx.services.ui?.isBlocking?.() || storyBusy() || ctx.services.house?.inside) visit.wait = 0.3;
      else town.conversation(B, celebrateFlow);
    }
  }

  // ---- 첫날 안내 ----
  async function introFlow() {
    if (intro.running || !intro.pending) return;
    intro.running = true;
    try {
      const say = speaker(ctx, B.person, names());
      B.happy();
      await say(LB.intro.hello);
      for (;;) {
        const a = await say(ctx.input?.touch ? LB.intro.touch : LB.intro.keys, ['알겠어요!', '한 번 더 들을래요']);
        if (a !== 1) break;
      }
      // 첫날 할 일 목록이 있으면 그 얘기도 (목록은 town:intro 뒤에 뜬다)
      await say([...LB.intro.after, ...(firstday() ? LB.intro.list : []), ...LB.intro.bye]);
      ctx.state.flags ??= {};
      ctx.state.flags.intro = true;
      intro.pending = false;
      ctx.events.emit('town:intro', { done: true, short: ctx.state.flags.firstday?.skip === 'short' });   // B-09: 짧게 = s02 안 나옴
      town.mail?.post('bamtol', 'welcome');
      // 가게로 걸어간다 (길이 없으면 그냥 옮긴다)
      const pts = town.route(B.actor.position, B.spot);
      if (pts) { B.actor.setPath(pts); B.mode = 'walk'; B.prev = 'walk'; }
      else { B.actor.place(B.spot.x, B.spot.z, Math.PI); B.mode = 'stand'; B.prev = 'stand'; }
    } finally { intro.running = false; }
  }

  // ---- 첫날 할 일을 다 마쳤을 때: 밤톨 축하·선물 ----
  // 집 안에서 마쳤으면 밤톨이 집 앞으로 와서 기다리다가 나오면 말을 건다. 그 밖엔 상점 문·밤톨 앞에서 (우선순위 95)
  const visit = { on: false, wait: -1, full: false };   // full = 지난번에 가방이 꽉 차서 못 줬다
  /** 선물이 남아 있고 플레이어가 집 안이면 밤톨을 집 앞에 세워 둔다 (안에선 밖이 안 보이므로 옮겨도 된다) */
  function arrangeVisit() {
    const door = places.playerHouse?.door;
    if (visit.on || intro.pending || !door || !firstday()?.rewardPending?.() || !ctx.services.house?.inside) return;
    let s = null;
    for (const [dx, dz] of [[-1.35, 1.05], [1.35, 1.6], [0, 2.1]]) {
      if (world.island.isWalkable(door.x + dx, door.z + dz)) { s = { x: door.x + dx, z: door.z + dz }; break; }
    }
    if (!s) return;
    visit.on = true;
    B.mode = 'visit';
    B.actor.path = [];
    B.actor.place(s.x, s.z, 0);
    B.actor.setOpacity(1);
    B.actor.fadeTo = 1;
  }
  ctx.events.on('intro:done', () => arrangeVisit());
  ctx.events.on('house:enter', () => arrangeVisit());
  ctx.events.once('game:ready', () => arrangeVisit());   // 집 안에서 이어하기
  ctx.events.on('house:leave', () => { if (visit.on) visit.wait = 0.9; });

  async function celebrateFlow() {
    const fd = firstday();
    if (!fd?.rewardPending?.()) return;
    const d = ctx.services.data, ui = ctx.services.ui;
    const rw = fd.reward;
    const vars = { ...names(), item: d?.items?.get?.(rw.item)?.name ?? '선물' };
    const say = speaker(ctx, B.person, vars);
    // 문 닫은 시간이면 잠깐 나온다 (끝나면 update 가 다시 가게 안으로 들인다). 실내 계산대에 있으면 그 자리에서 (플레이어가 상점 안)
    if (B.prev === 'inside' || (B.prev === 'desk' && where() !== 'shop')) {
      ctx.events.emit('sfx', { name: 'door', volume: 0.5 });
      B.actor.place(B.spot.x, B.spot.z, Math.PI);
      B.actor.fade(1, 0.4);
      B.prev = 'stand';
    }
    const atHome = visit.on;
    visit.on = false;
    B.happy();
    // 첫날 할 일을 건너뛴 사람(intro skipped)에게는 「다 해냈네요」 대신 환영 대사 (p11-tune, 백로그 B-25)
    const skipped = !!fd.progress?.().skipped;
    await say([...(atHome ? LB.firstday.visit : []), ...(visit.full ? LB.firstday.again : skipped && LB.firstday.welcome ? LB.firstday.welcome : LB.firstday.done)]);
    const left = giveItem(ctx, rw.item);
    visit.full = left > 0;
    if (left > 0) await say(LB.firstday.full);          // 가방이 꽉 참 → 다음에 다시
    else {
      if (rw.acorns > 0 && d?.wallet?.add) {
        d.wallet.add(rw.acorns);
        ui?.toast?.(`도토리 ${rw.acorns.toLocaleString('ko-KR')}개를 받았어요`, '🌰');
        ctx.events.emit('sfx', { name: 'acorn' });
      }
      ctx.services.player?.play?.('happy');
      fd.claimReward();
      await say(LB.firstday.after);
    }
    // 집 앞에 왔던 거면 가게로 돌아간다
    if (atHome) {
      const pts = town.route(B.actor.position, B.spot);
      if (pts) { B.actor.setPath(pts); B.mode = 'walk'; B.prev = 'walk'; }
      else { B.actor.place(B.spot.x, B.spot.z, Math.PI); B.mode = 'stand'; B.prev = 'stand'; }
    }
  }

  // ---- 도토리상점 ----
  async function shopFlow() {
    const c = context(ctx), d = ctx.services.data, ui = ctx.services.ui;
    const phase = phaseOf(c.now.hour), groups = d?.economy?.stockGroups?.();
    const furn = ((phase === 'night' ? groups?.night?.furniture : groups?.furniture) ?? []).map(id => d.items.get(id)?.name).filter(Boolean);
    const say = speaker(ctx, B.person, { furn: furn.join('랑 ') || '가구' });
    if ((!staffed(c.now.hour) && where() !== 'shop') || B.mode === 'inside') {   // 상점 안에 있는 동안은 문 닫을 시간이 지나도 판다
      ctx.events.emit('sfx', { name: 'door', volume: 0.5 });
      if (firstday()?.doorSell?.() && LB.firstday.night) {   // 7차 D51-A: 첫날 '팔기' 전이면 밤에도 문 너머로 사 준다
        await say(pickLines(LB.firstday.night, r, B.recent));
        await ui.shop.open({ stock: [], only: 'sell', keeper: B.person.name, color: B.person.color, greet: ' (문 너머에서) 팔 걸 골라 줘요!' });
        await say(pickLines(LB.firstday.nightAfter ?? LB.after, r, B.recent));
        return;
      }
      await say(pickLines(c.slot === 'dawn' || c.now.hour < 8 && c.now.hour >= 5 ? LB.closed.early : LB.closed.night, r, B.recent));
      return;
    }
    // 밤 매장(실내 전수): 「열 시까지예요」 같은 낮 인사 대신 밤 매장 인사
    const greet = [...pickLines(phase === 'night' && LB.nightShop?.length ? LB.nightShop : LB.greet[c.slot] ?? LB.greet.morning, r, B.recent)];
    if (firstday()?.current?.() === 'sell') greet.push(...pickLines(LB.firstday.sell, r));   // 첫날 할 일: 팔기 차례
    else if (furn.length && r() < 0.45) greet.push(...pickLines(LB.today, r, B.recent));
    else if (r() < 0.3) greet.push(...pickLines(LB.chat, r, B.recent));
    // 실내 전수: 진열품은 매장에서 앞에 서서 「보기」로 산다. 밤톨에게는 팔기 · 주문(그 매장에서 오늘 파는 것 목록 — 진열대까지 안 가도 되게)
    // M17-P2 (D185-A): 집 넓히기는 밤톨에게 묻는다 (우편함은 빚 갚기만) — house.grow.offer() 가 null 이면(첫날 전) 줄을 안 넣는다
    const grow = ctx.services.house?.grow;
    const canGrow = !!grow?.ask && grow.offer?.() != null;
    const menu = ['팔래요', '주문할래요', ...(canGrow ? ['집을 넓히고 싶어요'] : []), '그냥 구경할게요'];
    const a = await say(greet, menu);
    if (canGrow && a === 2) { await grow.ask({ say }); return; }
    if (a === 0 || a === 1) {
      const floor = phase === 'night' ? '밤 매장' : '낮 매장';
      await ui.shop.open({ stock: d.economy.stock(undefined, phase), tab: a === 0 ? 'sell' : 'buy', buyLabel: '주문', floor, keeper: B.person.name, color: B.person.color, clothes: true });   // 11차 D102-A 옷 진열대 · UI-31 주문 탭
      await say(pickLines(LB.after, r, B.recent));
    } else await say(pickLines(LB.bye, r, B.recent));
  }

  // ---- 박물관 ----
  async function museumFlow() {
    const c = context(ctx), d = ctx.services.data, ui = ctx.services.ui;
    const flags = (ctx.state.flags ??= {});
    const vars = {};
    const say = speaker(ctx, N.person, vars);
    const firstVisit = !flags.museumVisit;
    flags.museumVisit = true;
    const greet = firstVisit ? LN.firstVisit : pickLines(LN.greet[c.slot] ?? LN.greet.morning, r, N.recent);
    const MENU = ['기증하러 왔어요', '이야기 들려주세요', '다음에 올게요'];
    let a;
    // 가방에 감정 전 화석이 있으면 먼저 감정해 줄지 묻는다
    const unknown = unknownFossilSlots();
    if (unknown.length && d?.harvest?.appraise) {
      vars.n = unknown.length;
      const ask = pickLines(unknown.length > 1 ? LN.appraise.noticeMany : LN.appraise.notice, r, N.recent);
      const yes = await say([...greet, ...ask], ['감정해 주세요', '나중에 할게요']);
      if (yes === 0) await appraiseTalk(say, vars);
      else await say(pickLines(LN.appraise.later, r, N.recent));
      a = await say(pickLines(LN.menu, r), MENU);
    } else a = await say(greet, MENU);
    if (a === 0) {
      if (unknownFossilSlots().length) await say(pickLines(LN.appraise.notYet, r));   // 감정을 미뤘으면 한 번 일러 준다
      const before = d.museum.progress();
      const got = [];
      const off = ctx.events.on('museum:changed', ({ id } = {}) => { if (id) got.push(id); });
      try {
        // M17-P2 (D181-A): 가품을 내밀면 창이 닫히고 느루가 보고 돌려준다 → 「다른 것도…」 고르면 다시 기증 창
        for (let round = 0; round < 8; round++) {
          let fake = null;
          const offFake = ctx.events.on('museum:fake', ({ id } = {}) => { fake = id ?? fake; });
          try { await ui.museum.open({ keeper: N.person.name, color: N.person.color }); } finally { offFake(); }
          if (!fake) break;
          await fakeTalk(fake, say, vars, round);
          if (await say(pickLines(LN.fake?.more ?? [['다른 것도… 보여 주시겠어요…?']], r), ['네, 더 볼게요', '괜찮아요']) !== 0) break;
        }
      } finally { off(); }
      await donationTalk(got, before, d.museum.progress(), say, vars);
    } else if (a === 1) await story(say, vars);
    else await say(pickLines(LN.bye, r, N.recent));
  }

  // ---- 화석 감정 (4차 Y2) ----
  // 파낸 '알 수 없는 화석'을 진짜 화석으로 바꾼다 (가방 칸 하나씩). 이미 기증한 종류면 '이미 있어요' → 상점에 팔면 된다.
  // 다 바꾼 뒤 museum:appraised { ids } 를 보낸다
  const unknownFossilSlots = () => {
    const slots = ctx.services.data?.inventory?.slots ?? [];
    return slots.map((s, i) => (s && ctx.services.data.items.get(s.id)?.unknown ? i : -1)).filter(i => i >= 0);
  };
  /** 감정 알림 (7차 D53-A): "호박으로 밝혀졌어요!" */
  const appraiseToast = (name, owned) => `${josa(name ?? '화석', '으로')} 밝혀졌어요!${owned ? ' (이미 기증함)' : ''}`;
  async function appraiseTalk(say, vars) {
    const d = ctx.services.data, inv = d.inventory;
    const ids = [];
    let fresh = 0;
    for (const i of unknownFossilSlots()) {
      await say(pickLines(ids.length ? LN.appraise.next : LN.appraise.look, r, N.recent));
      const id = d.harvest.appraise();
      inv.batch(() => { inv.remove(i, 1); inv.add(id, 1); });
      ids.push(id);
      const it = d.items.get(id);
      vars.item = it?.name ?? '';
      const owned = d.museum.has(id);
      if (!owned) fresh++;
      ctx.events.emit('sfx', { name: 'fossil' });
      ctx.services.ui?.toast?.(appraiseToast(it?.name, owned), it?.icon);
      if (!owned) N.happy();
      await say(pickLines(owned ? LN.appraise.owned : it?.rare ? LN.appraise.rare : LN.appraise.result, r, N.recent));
    }
    if (ids.length) {
      await say(pickLines(fresh ? LN.appraise.done : LN.appraise.doneOwned, r, N.recent));
      ctx.events.emit('museum:appraised', { ids });
    }
  }

  /**
   * M17-P2 (D181-A) 가품 미술품: 「이건 가품이에요…」 + 진품과 다른 점 한 줄 (art-items.js MUSEUM_TELL → items 칸 museumTell) → 돌려준다.
   * 가방에서 빼지 않았으니 「돌려준다」는 그대로 두는 것. museum:fake-told { id } (봇·점검이 듣는다)
   */
  async function fakeTalk(id, say, vars, round = 0) {
    const it = ctx.services.data?.items?.get?.(id);
    vars.item = it?.name ?? '';
    const tell = it?.museumTell ?? it?.tell ?? '';
    const F = LN.fake ?? {};
    const lines = [
      ...(round ? [] : pickLines(F.look ?? [['어디… 보자…']], r, N.recent)),
      ...pickLines(F.found ?? [['이건… 가품이에요…']], r, N.recent),
      ...(tell ? [tell] : []),
      ...pickLines(F.back ?? [['돌려 드릴게요…']], r, N.recent),
    ];
    ctx.events.emit('sfx', { name: 'menu', volume: 0.5 });
    await say(lines);
    ctx.services.ui?.toast?.(`${josa(it?.name ?? '미술품', '을')} 돌려받았어요 (가품)`, it?.icon);
    ctx.events.emit('museum:fake-told', { id, tell });
  }

  async function donationTalk(got, before, after, say, vars) {
    const d = ctx.services.data;
    if (!got.length) { await say(pickLines(LN.none, r, N.recent)); return; }
    const flags = ctx.state.flags;
    vars.item = d.items.get(got[0])?.name ?? '';
    vars.n = got.length;
    N.happy();
    if (before.total[0] === 0) await say(LN.firstDonation);
    else await say(pickLines(got.length > 1 ? LN.thanksMany : LN.thanks, r, N.recent));
    if (got.some(id => d.items.get(id)?.category === 'fossil')) await say(pickLines(LN.fossil, r, N.recent));
    for (const m of MILESTONES) if (before.total[0] < m && after.total[0] >= m) { vars.n = m; await say(LN.milestone[m] ?? pickLines(LN.milestoneAny, r)); }
    for (const cat of Object.keys(CAT_KO)) {
      const [b] = before[cat], [n, t] = after[cat];
      if (b < t && n >= t) { vars.cat = CAT_KO[cat]; await say(LN.complete[cat]); }
    }
    if (after.complete && !flags.museumReward) {
      flags.museumReward = true;
      N.happy();
      await say(LN.allComplete);
      const left = giveItem(ctx, 'furn.dino-model');
      if (left > 0) { flags.museumReward = false; await say(LN.bagFull); }
    }
  }

  async function story(say, vars) {
    const d = ctx.services.data;
    const given = ['fossil', 'fish', 'bug'].flatMap(cat => d?.museum?.list?.(cat) ?? []);
    if (!given.length) { await say(pickLines(LN.story.empty, r, N.recent)); return; }
    const it = d.items.get(given[Math.floor(r() * given.length)]);
    vars.item = it.name;
    await say([...pickLines(LN.story.open, r), it.desc, ...pickLines(LN.story.close, r, N.recent)]);
  }

  // ---- 행동 키 ----
  const near = (pt, dist) => {
    const pl = ctx.services.player?.position;
    return !!pl && !!pt && Math.hypot(pl.x - pt.x, pl.z - pt.z) < dist && Math.abs((pl.y ?? 0) - world.island.heightAt(pt.x, pt.z)) < 0.7;
  };
  /** 플레이어가 그쪽을 보고 있나 (가까우면 상관없음) */
  const facingTo = (pt, loose = 0.75) => {
    const pl = ctx.services.player;
    const dx = pt.x - pl.position.x, dz = pt.z - pl.position.z, d = Math.hypot(dx, dz) || 1;
    return d < loose || (-Math.sin(pl.facing) * dx - Math.cos(pl.facing) * dz) / d > 0.2;
  };
  function register(gp) {
    const offs = [];
    offs.push(gp.add({
      name: 'town:intro', intent: 'action', priority: 100,
      test: () => (intro.pending && !intro.running && !holding() && near(B.actor.position, 2.2) ? B : null),
      run: () => town.conversation(B, introFlow),
    }));
    offs.push(gp.add({
      name: 'town:firstday', intent: 'action', priority: 95,
      test: () => {
        if (intro.pending || !firstday()?.rewardPending?.()) return null;
        if (visit.on) return near(B.actor.position, 2.2) ? B : null;
        const at = where();
        if (at === 'shop') return B.mode === 'desk' && near(B.actor.position, DESK_DIST) && facingTo(B.actor.position) ? B : null;
        if (at) return null;
        if (places.shop && near(shopDoor, DOOR_DIST) && facingTo(shopDoor)) return B;
        if (B.talkable && B.mode !== 'walk' && B.mode !== 'desk' && near(B.actor.position, KEEPER_DIST) && facingTo(B.actor.position)) return B;
        return null;
      },
      run: () => {
        if (!where()) popOut(B);   // 실내 계산대에 있으면 문 밖으로 나와서
        return town.conversation(B, celebrateFlow, { face: B.mode !== 'inside' });
      },
    }));
    offs.push(gp.add({
      name: 'town:shop', intent: 'action', priority: 90,
      label: t => (t === 'door' && indoor() && staffed(context(ctx).now.hour) ? `들어가기 · ${phaseOf(context(ctx).now.hour) === 'night' ? '밤 매장' : '낮 매장'}` : t === 'door' ? '가게' : '말 걸기'),
      test: () => {
        const at = where();
        if (at === 'shop') return B.mode === 'desk' && B.talkable && near(B.actor.position, DESK_DIST) && facingTo(B.actor.position) ? 'keeper' : null;
        if (at) return null;
        if (intro.pending || !places.shop) return null;
        if (near(shopDoor, DOOR_DIST) && facingTo(shopDoor)) return 'door';
        if (B.talkable && B.mode !== 'walk' && B.mode !== 'desk' && near(B.actor.position, KEEPER_DIST) && facingTo(B.actor.position)) return 'keeper';
        return null;
      },
      run: t => {
        // 문: 영업 중이고 실내가 있으면 들어간다 (D73-A — 창은 계산대에서). 문 닫았으면 지금처럼 밤톨이 안에서 대답
        if (t === 'door' && indoor() && staffed(context(ctx).now.hour)) {
          if (B.mode === 'inside') toDesk(B);   // 문 열 시각이 막 지났는데 아직 안 바뀐 프레임
          return indoor().enter('shop');
        }
        return town.conversation(B, shopFlow, { face: B.mode !== 'inside' });
      },
    }));
    offs.push(gp.add({
      name: 'town:museum', intent: 'action', priority: 90,
      label: t => (t === 'door' && indoor() ? '들어가기' : t === 'door' ? '박물관' : '말 걸기'),
      test: () => {
        const at = where();
        if (at === 'museum') return N.mode === 'desk' && N.talkable && near(N.actor.position, DESK_DIST) && facingTo(N.actor.position) ? 'keeper' : null;
        if (at) return null;
        if (!places.museum) return null;
        if (near(museumDoor, DOOR_DIST) && facingTo(museumDoor)) return 'door';
        if (N.talkable && N.mode !== 'desk' && near(N.actor.position, KEEPER_DIST) && facingTo(N.actor.position)) return 'keeper';
        return null;
      },
      run: t => (t === 'door' && indoor() ? indoor().enter('museum') : town.conversation(N, museumFlow)),
    }));
    return () => offs.forEach(f => f());
  }

  /** 상점·박물관 문 (house.places 가 문 쪽으로 밀 때 묻는다): 'open' 들어갈 수 있음 · 'closed' 문 닫음 · null 아직 (첫날 안내 전) */
  function placeRule(kind) {
    if (kind === 'shop') return intro.pending ? null : staffed(context(ctx).now.hour) ? 'open' : 'closed';
    return kind === 'museum' ? 'open' : null;
  }

  return { all, bamtol: B, neuru: N, intro, update, register, placeRule, flows: { introFlow, shopFlow, museumFlow, celebrateFlow } };
}
