// M22 텃밭과 부엌 — P1 텃밭 틀 (18차 검수 보드 wave18 https://claude.ai/artifact/VhKyuPdJMRVawTLMCjv8pa, 반영 v1 D288–D295 모두 A).
// 노트 docs/notes/m22-p1-farm.md · m22-p2-models.md · 설정 assets/farm/farm.json · 규칙(순수) rules.js · 모양 look.js (Blender 모델, 받기 전엔 코드 모양).
//
// 첫날 안내를 마친 다음 날(opensAfterDay)부터 내 집 문 가까이에 텃밭 터(가장 큰 4×6 이 들어가는 자리, 지금은 3×4 칸)가 생긴다.
// 처음 열린 날 모찌가 씨감자 한 봉지를 놓고 간다(starter). 씨앗은 도토리상점 주문 창 「제철 채소 씨앗」(economy.shopStock crops).
// 행동 키 Space 'farm-plot' 58 (나무 흔들기 60 아래 · 유리병 55·줍기 50 위) — 텃밭 칸 앞에서:
//   다 자랐으면 거두기 → 물뿌리개를 들었으면 물 주기(앞 칸 둘레 waterRadius) → 빈 칸이면 씨앗 고르기(가방 창 pick) → 자라는 중이면 알림.
// 새 날(time:newday): 어제 물 준 칸만 하루 자람 (rules.grow). 비 오는 동안은 심은 칸이 저절로 젖는다.
// 상태 ctx.state.farm (주인 gameplay/farm — rules.ensure 모양). 텃밭 칸은 world 물체가 아니라 이 모듈의 메시 (저장은 state.farm 만).
// 이벤트 (보냄): farm:open { first } · farm:plant { crop, tx, tz } · farm:water { n } · farm:harvest { crop, item, n, first } · farm:grow { n }
// 서비스 ctx.services.farm = { config, open(), plot(), isPlot(tx, tz), cells(), describe(tx, tz), cropsInSeason(), kitchen, debug }
// P3 부엌 kitchen.js — 이벤트 farm:cook · farm:eat · farm:treat · farm:reward
// P4 farm:story { kind: open|harvest|treat } (장면 s82–s84) · farm:grow-plot { level, size } (팻말 앞 Space 59 텃밭 넓히기)
import * as R from './rules.js';
import { createFarmLook } from './look.js';
import { createKitchen } from './kitchen.js';
import { createFarmHint } from './hint.js';

export const CONFIG_FILE = 'assets/farm/farm.json';

export function createFarm(ctx, cfg) {
  const S = () => ctx.services;
  const st = () => R.ensure(ctx.state);
  const now = () => S().time?.now?.() ?? null;
  const toast = (t, icon) => S().ui?.toast?.(t, icon);
  const sfx = (name, o) => ctx.events.emit('sfx', { name, ...(o ?? {}) });
  const emit = (name, p) => ctx.events.emit(name, p);
  const world = () => S().world;
  const home = () => world()?.home?.island ?? world()?.island;   // 투어·구경 섬에 가 있어도 본섬 칸
  const items = () => S().data?.items;
  const inv = () => S().data?.inventory;
  const nameOf = id => items()?.get?.(id)?.name ?? id;
  const emojiOf = id => items()?.get?.(id)?.emoji ?? '🌱';
  const away = () => !!(S().tour?.active || world()?.islet?.active || S().house?.where || S().house?.inside);

  function introDay() {
    const f = ctx.state.flags ?? {};
    const d = f.firstday?.done?.intro;
    if (typeof d === 'string') return d;
    return d || f.intro ? '2000-01-01' : null;
  }
  const isOpen = (n = now()) => !!n && R.isOpen(cfg, introDay(), n.dayKey);

  // ── 텃밭 터 자리 (처음 한 번 찾아 저장) ──
  function ensurePlot() {
    const f = st();
    if (f.plot) return f.plot;
    const W = world(), I = home(), door = W?.places?.playerHouse ?? W?.home?.places?.playerHouse;
    if (!I || !door || away()) return null;
    const lvl = I.levelAt?.(door.tx, door.tz - 1) ?? 0;
    const objs = W.home?.objects ?? W.objects;
    const free = (tx, tz) => {
      if (I.tileAt(tx, tz) !== 'grass' || (I.levelAt?.(tx, tz) ?? 0) !== lvl || objs?.at?.(tx, tz)) return false;
      if (I.isWalkableTile && I.isWalkableTile(tx, tz) === false) return false;
      const c = I.toWorld(tx, tz);
      const iw = W.island?.isWalkable;   // 충돌체(집·울타리·바위)까지 본다 — 본섬에 있을 때만 (ensurePlot 은 본섬에서 불림)
      return iw && !away() ? iw(c.x, c.z) !== false : true;
    };
    const plot = R.findPlot(cfg, { tx: door.tx, tz: door.tz }, free);
    if (!plot) { console.warn('[farm] 텃밭 터 자리를 못 찾았어요'); return null; }
    f.plot = plot;
    return plot;
  }

  // ── 그리기 ──
  const look = createFarmLook(ctx, cfg);
  const root = new ctx.THREE.Group();
  root.name = 'farm';
  ctx.scene.add(root);
  let drawn = '';
  let wantModels = false;   // 텃밭이 처음 보일 때 Blender 모델을 받는다 (daily 묶음 — 처음엔 안 받음)
  function draw(force = false) {
    const f = st(), I = home(), n = now();
    const show = !!f.plot && !!I && !!n && isOpen(n);
    const sig = show ? JSON.stringify([f.plot, f.level, f.cells, n.dayKey]) : '';
    if (!force && sig === drawn) return;
    drawn = sig;
    root.clear();
    if (!show) return;
    if (!wantModels) { wantModels = true; look.load(() => draw(true)); }
    for (const c of R.openCells(cfg, f.plot, f.level)) {
      const p = I.toWorld(c.tx, c.tz), y = I.heightAt(p.x, p.z);
      const cell = f.cells[c.key];
      const s = look.soil(cell?.wet === n.dayKey);
      s.position.set(p.x, y, p.z);
      root.add(s);
      if (cell) {
        const m = look.crop(cell.crop, R.stageOf(cfg, cell), !!cell.picked);
        m.position.set(p.x, y + (look.ready ? 0.07 : 0.04), p.z);
        m.rotation.y = ((c.dx * 7 + c.dz * 13) % 6) * 0.5;
        root.add(m);
      }
    }
    // 팻말: 텃밭 터 왼쪽 위 모서리 바깥 (UI-46 텃밭 안내 칸은 farm/hint.js — P4)
    const sp = I.toWorld(f.plot.tx, f.plot.tz);
    const sign = look.sign();
    sign.position.set(sp.x - 0.7, I.heightAt(sp.x - 0.7, sp.z - 0.7), sp.z - 0.7);
    root.add(sign);
  }

  // ── 날마다 ──
  function sync() {
    const n = now();
    if (!n) return;
    const f = st();
    if (!isOpen(n)) { draw(); return; }
    if (!ensurePlot()) return;
    if (!f.opened) {
      f.opened = n.dayKey;
      emit('farm:open', { first: true });
      giveStarter();
      emit('farm:story', { kind: 'open' });   // 장면 s82
    }
    if (f.day !== n.dayKey) {
      const grown = R.grow(cfg, f.cells, f.day, n.month);
      f.day = n.dayKey;
      if (grown.length) emit('farm:grow', { n: grown.length });
      const ripe = Object.values(f.cells).filter(c => c.ripe).length;
      if (ripe && !away()) toast(`텃밭에 다 자란 채소가 ${ripe}칸 있어요`, '🥕');
      else if (R.isRest(cfg, n.month) && Object.keys(f.cells).length && !away()) toast('겨울엔 텃밭이 쉬어요. 심어 둔 것은 봄까지 그대로예요', '❄️');
    }
    draw();
  }
  function giveStarter() {
    const f = st(), s = cfg.starter;
    if (f.starter || !s?.item) return;
    const got = inv()?.add?.(s.item, s.n ?? 1) ?? 0;
    if (got > 0) {
      f.starter = true;
      toast(`${s.from ?? '모찌'}가 집 옆에 텃밭 터를 일궈 두고 ${nameOf(s.item)} ${got}개를 놓고 갔어요!`, '🌱');
    }
  }

  // ── 행동: 텃밭 칸 앞 ──
  function front() {
    const f = st(), pl = S().player, n = now();
    if (!f.plot || !pl || !n || away() || !isOpen(n)) return null;
    const t = pl.tileInFront?.();
    if (!t) return null;
    const k = R.cellAt(cfg, f.plot, f.level, t.tx, t.tz);
    return k ? { ...t, key: k, cell: f.cells[k] ?? null } : null;
  }
  function label(t) {
    if (!t) return '';
    if (t.cell?.ripe) return '거두기';
    if (t.cell && S().player?.tool === 'can') return '물 주기';
    if (!t.cell) return '심기';
    return '살펴보기';
  }

  async function act(t) {
    const f = st(), n = now();
    const c = f.cells[t.key];
    if (c?.ripe) return doHarvest(t);
    if (S().player?.tool === 'can') return doWater(t);
    if (!c) return doPlant(t);
    toast(`${R.describe(cfg, c, n.dayKey)}${c.wet === n.dayKey ? '' : ' (물뿌리개를 들고 Space)'}`, '🌱');
  }

  async function doPlant(t) {
    const n = now(), I = home(), bag = inv();
    if (R.isRest(cfg, n.month)) { toast('겨울엔 텃밭이 눈에 덮여 쉬어요. 봄에 심어요', '❄️'); return; }
    const isSeed = slot => !!slot && !!R.cropOfSeed(cfg, slot.id);
    const ok = slot => isSeed(slot) && R.inSeason(cfg, R.cropOfSeed(cfg, slot.id), n.month);
    if (!bag?.slots?.some(ok)) {
      const off = bag?.slots?.find(isSeed);
      const season = R.cropsInSeason(cfg, n.month).map(k => cfg.crops[k].name).join('·');
      toast(off ? `${nameOf(off.id)}은 지금 계절엔 안 자라요 (지금: ${season})` : `심을 채소 씨앗이 없어요 — 도토리상점에서 제철 씨앗(${season})을 사요`, '🌱');
      return;
    }
    const slot = await S().ui?.bag?.open?.({ mode: 'pick', title: '무엇을 심을까요?', hint: '제철 채소 씨앗', filter: s => ok(s) });
    if (slot == null || !ok(bag.slots[slot])) return;
    const id = bag.slots[slot].id, crop = R.cropOfSeed(cfg, id);
    const f = st();
    if (f.cells[t.key] || !R.plant(cfg, f.cells, t.key, crop)) return;
    bag.remove(slot, 1);
    const p = I.toWorld(t.tx, t.tz);
    S().player?.face?.(p.x, p.z);
    sfx('dig', { volume: 0.6, pitch: 1.2 });
    const first = !f.firsts.plant;
    if (first) f.firsts.plant = n.dayKey;
    toast(first ? `${cfg.crops[crop].name}를 심었어요! 물뿌리개를 들고 Space 로 물을 줘요 — 물 준 날만 자라요` : `${cfg.crops[crop].name}를 심었어요`, emojiOf(cfg.crops[crop].item));
    emit('farm:plant', { crop, tx: t.tx, tz: t.tz, first });
    draw();
  }

  function doWater(t) {
    const f = st(), n = now(), r = cfg.waterRadius ?? 1;
    const keys = [];
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const k = R.cellAt(cfg, f.plot, f.level, t.tx + dx, t.tz + dz);
      if (k) keys.push(k);
    }
    const got = R.water(f.cells, keys, n.dayKey);
    sfx('water', { volume: 0.7 });
    if (got) { toast(`텃밭 ${got}칸에 물을 줬어요`, '💧'); emit('farm:water', { n: got }); }
    else toast(Object.keys(f.cells).length ? '여기는 오늘 물을 다 줬어요' : '먼저 씨앗을 심어요', '💧');
    draw();
  }

  function doHarvest(t) {
    const f = st(), n = now(), bag = inv();
    const c = f.cells[t.key], crop = cfg.crops[c.crop];
    const room = bag?.canFit?.(crop.item, crop.yield?.[1] ?? 1);
    if (room === false) { toast('가방이 꽉 찼어요', '🎒'); return; }
    const r = R.harvest(cfg, f.cells, t.key);
    if (!r) return;
    const got = bag?.add?.(r.item, r.n) ?? 0;
    f.harvests += got;
    const first = !f.firsts.harvest;
    if (first) f.firsts.harvest = n.dayKey;
    sfx('pickup');
    toast(`${nameOf(r.item)} ${got}개를 거뒀어요!${r.regrow ? ' 이틀 뒤 또 열려요' : ''}`, emojiOf(r.item));
    emit('farm:harvest', { crop: r.crop, item: r.item, n: got, first });
    if (first) emit('farm:story', { kind: 'harvest' });   // 장면 s83
    draw();
  }

  // ── 텃밭 넓히기 (P4, 팻말 앞 Space — plot.growCost 도토리, 밤톨이 일꾼을 보내 준다) ──
  function signInFront() {
    const f = st(), pl = S().player, n = now();
    if (!f.plot || !pl || !n || away() || !isOpen(n)) return null;
    const t = pl.tileInFront?.();
    return t && t.tx === f.plot.tx - 1 && t.tz === f.plot.tz - 1 ? t : null;
  }
  async function askGrow() {
    const f = st(), next = R.nextGrow(cfg, f.level ?? 0), ui = S().ui, wallet = S().data?.wallet;
    const [w, h] = R.sizeAt(cfg, f.level, f.plot);
    if (!next) { toast(`텃밭이 가장 넓어요 (${w}×${h}칸)`, '🥕'); return; }
    if (!ui?.dialog?.open) return;
    const pick = await ui.dialog.open({ speaker: '텃밭 팻말', color: '#8A6A3F', lines: [`지금 텃밭 ${w}×${h}칸 — 🌰 ${next.cost.toLocaleString()} 이면 밤톨이 일꾼을 보내 ${next.size[0]}×${next.size[1]}칸으로 넓혀 줘요.`], choices: ['넓힐게요', '다음에요'] });
    if (pick !== 0) return;
    if (!wallet?.spend?.(next.cost)) { toast('도토리가 모자라요', '🌰'); return; }
    f.level = next.level;
    sfx('dig', { volume: 0.7 });
    toast(`텃밭이 ${next.size[0]}×${next.size[1]}칸으로 넓어졌어요!`, '🥕');
    emit('farm:grow-plot', { level: next.level, size: next.size });
    draw(true);
  }

  // ── 부엌 (P3, kitchen.js) ──
  const kitchen = createKitchen(ctx, cfg, { st, now, toast, emit, nameOf, emojiOf });

  function register(gp) {
    gp.add({ name: 'farm-plot', intent: 'action', priority: 58, label: t => label(t), test: () => front(), run: t => act(t) });
    kitchen.register(gp);
    gp.add({ name: 'farm-sign', intent: 'action', priority: 59, label: () => '텃밭 넓히기', test: () => signInFront(), run: () => askGrow() });
  }

  // UI-46 텃밭 칸 안내 (P4, hint.js) — DOM 이 없으면(node 테스트) 건너뜀
  const hint = typeof document !== 'undefined' ? createFarmHint(ctx, cfg, { st, now, front, nameOf, emojiOf }) : null;

  // 비 오는 동안: 심은 칸이 저절로 젖는다
  let tick = 0;
  function update(dt) {
    hint?.update(dt);
    if ((tick += dt) < 2) return;
    tick = 0;
    const n = now(), f = st();
    if (!n || !f.plot || !isOpen(n)) return;
    if (f.day !== n.dayKey) { sync(); return; }
    if (S().time?.weather === 'rain' && R.rain(f.cells, n.dayKey)) draw();
  }

  return {
    sync, update, register, draw,
    service: {
      config: cfg,
      open: () => isOpen(),
      plot: () => (st().plot ? { ...st().plot, level: st().level, size: R.sizeAt(cfg, st().level, st().plot) } : null),
      /** 텃밭 터 칸인가 (넓히면 쓸 칸까지) — 꽃 피우기·꾸미기가 피한다 */
      isPlot: (tx, tz) => R.inPlot(st().plot, tx, tz),
      cells: () => JSON.parse(JSON.stringify(st().cells)),
      describe: (tx, tz) => { const f = st(), k = R.cellAt(cfg, f.plot, f.level, tx, tz); return k ? R.describe(cfg, f.cells[k], now()?.dayKey) : null; },
      cropsInSeason: () => { const n = now(); return n ? R.cropsInSeason(cfg, n.month) : []; },
      /** 부엌 (P3): open() 조리대 창 · isStove(아이템 id) — house 가구 메뉴가 묻는다 · buff() 지금 기운 · known() 열린 레시피 */
      kitchen: { open: () => kitchen.open(), isStove: id => kitchen.isStove(id), buff: () => kitchen.buff(), known: () => kitchen.known() },
      debug: { sync, draw: () => draw(true), kitchen },
    },
  };
}

let F = null;
export default {
  name: 'farm',
  async init(ctx) {
    const cfg = await (ctx.assets?.loadJSON ? ctx.assets.loadJSON(CONFIG_FILE) : fetch(CONFIG_FILE).then(r => r.json()));
    F = createFarm(ctx, cfg);
    ctx.services.farm = F.service;
    for (const name of ['time:newday', 'data:loaded', 'game:ready', 'place:leave', 'house:leave', 'tour:leave', 'visit:leave']) ctx.events.on(name, () => F.sync());
    const gp = ctx.services.gameplay?.interactions;
    if (gp) F.register(gp);
    // 도토리상점 주문 창: 텃밭이 열린 뒤 낮 매장에 제철 채소 씨앗 (행상 전용 딸기 모종은 빼고 — D294-A)
    ctx.services.data?.economy?.addStock?.((dayKey, phase) => (phase === 'day' && F.service.open() ? F.service.cropsInSeason().map(k => cfg.crops[k]).filter(c => !c.peddler).map(c => c.seed) : []));
    // P3: 조리대를 한 번 받은 뒤엔 낮 매장에서도 산다 (하나 더 놓고 싶을 때)
    ctx.services.data?.economy?.addStock?.((dayKey, phase) => (phase === 'day' && ctx.state.farm?.gave?.stove ? [cfg.kitchen?.stove ?? 'furn.kitchen-stove'] : []));
  },
  update(dt) { F?.update(dt); },
};
