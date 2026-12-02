// home-housing 「집 꾸미기」 모드 (UI-41 모드 · UI-42 목록 패널 · UI-43 벽지·바닥 탭 · UI-44 이 방 점수).
// 내 집 안에서 G 키 · 섬폰 「🛋️ 집 꾸미기」 → 위에서 내려다보는 카메라 + 지금 층 격자 + 커서 칸.
//   커서: 방향키·WASD·패드로 한 칸씩, 마우스·손가락으로 칸 누르기 (같은 칸을 한 번 더 = Space 와 같다).
//   목록(가방 + 창고)에서 고르면 커서 자리에 미리 보기(초록 = 놓을 수 있음 · 빨강 = 못 놓음) → Space 놓기 · Q/E 돌리기.
//   고른 것이 없으면 커서 칸의 가구: Space 들기(옮기기) → Space 내려놓기 · Q/E 제자리 돌리기 · X/F 창고에 넣기 · 가방에 넣기(단추).
//   Z (Ctrl+Z) 되돌리기 한 번 · Esc 그만두기(들고 있으면 제자리, 고른 게 있으면 풀기, 아니면 끝내기).
// 규칙(놓을 수 있나·겹침·벽 칸·창고·점수)은 grid.js · decorate/rules.js (순수), 화면 패널은 src/ui/housing.js, 이 파일은 둘을 잇는다.
// 가구 rec·모델은 house/index.js 의 것을 hooks 로 빌려 쓴다 (placeRec·removeRec·pose …) — 저장 모양은 예전 그대로 + state.house.storage.
import { fits, wallFree, rotateInPlace, boxOf, dims } from '../grid.js';
import { ensureStorage, storePut, storeTake, listFor, undoEntry, undoPlan, roomScore, withTheme, clampCursor, wallForCell, floorSpotAt, recAtCell, tabOf } from './rules.js';
import { createHousingPanel } from '../../../ui/housing.js';

const STEP_REPEAT = 0.16;     // 패드·키를 누르고 있을 때 커서가 한 칸 더 가는 간격 (초)
const CAM = { elev: 64, pad: 1.4 };   // 내려다보는 각도(도) · 방 둘레 여유(칸)
const COLOR = { ok: 0x6CCB7E, bad: 0xE0705E, sel: 0xF2C14E, grid: 0x7A5A3C };

export function createHousing(ctx, hooks) {
  const { THREE, events, state } = ctx;
  const S = () => ctx.services;
  const { H, info, cfg } = hooks;
  const house = H.S;
  ensureStorage(house);
  const M = {
    active: false, view: 'furn', tab: 'all', query: '',
    pick: null,          // { item, variant, from: 'bag'|'storage' } — 새로 놓을 것
    moving: null,        // { rec, orig } — 들고 있는 가구
    cur: { gx: 0, gz: 0 }, rot: 0, stepT: 0, lastDir: '',
    undo: null, why: '', ok: false, spot: null, target: null,
    preview: null, previewKey: '', gen: 0,
  };
  const toast = (t, i) => hooks.toast(t, i);
  const data = () => S().data;
  const nameOf = id => data()?.items.get(id)?.name ?? id;
  const iconOf = id => data()?.items.get(id)?.icon ?? '🪑';
  const lv = () => hooks.L();
  const here = () => hooks.recsOn(lv().n);
  const isFurn = id => (String(id).startsWith('furn.') || String(id).startsWith('art.')) && !!info(id);

  // ── 3D: 격자 · 테두리 ──
  const gridMat = new THREE.LineBasicMaterial({ color: COLOR.grid, transparent: true, opacity: 0.35, depthWrite: false });
  const frameMat = new THREE.MeshBasicMaterial({ color: COLOR.ok, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), frameMat);
  frame.renderOrder = 5;
  frame.visible = false;
  let grid = null, gridFor = null;
  function showGrid(on) {
    const L = lv();
    if (on && gridFor !== L) {
      grid?.removeFromParent(); grid?.geometry.dispose();
      const pts = [];
      for (let x = 0; x <= L.w; x++) pts.push(L.x0 + x, 0.025, L.z0, L.x0 + x, 0.025, L.z0 + L.d);
      for (let z = 0; z <= L.d; z++) pts.push(L.x0, 0.025, L.z0 + z, L.x0 + L.w, 0.025, L.z0 + z);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      grid = new THREE.LineSegments(g, gridMat);
      grid.renderOrder = 4;
      gridFor = L;
    }
    if (grid) { if (on) L.room.group.add(grid); else grid.removeFromParent(); }
    if (on) L.room.group.add(frame); else frame.removeFromParent();
  }
  /** 테두리: 바닥 칸 상자 { x0, z0, x1, z1 } (방 기준) 또는 벽 자리 { wall, slot } */
  function setFrame(box, color) {
    const L = lv();
    frame.visible = !!box;
    if (!box) return;
    frameMat.color.setHex(color);
    if (box.wall) {
      const y = 1.3;
      if (box.wall === 'n') { frame.position.set(L.x0 + box.slot + 0.5, y, L.z0 + 0.03); frame.rotation.set(0, 0, 0); }
      else { frame.position.set(box.wall === 'w' ? L.x0 + 0.03 : L.x0 + L.w - 0.03, y, L.z0 + box.slot + 0.5); frame.rotation.set(0, Math.PI / 2, 0); }
      frame.scale.set(0.92, 1.1, 1);
      return;
    }
    frame.rotation.set(-Math.PI / 2, 0, 0);
    frame.position.set(L.x0 + (box.x0 + box.x1) / 2, 0.03, L.z0 + (box.z0 + box.z1) / 2);
    frame.scale.set(box.x1 - box.x0 - 0.06, box.z1 - box.z0 - 0.06, 1);
  }

  // ── 미리 보기 모델 (새로 놓을 것) ──
  async function ensurePreview() {
    const key = M.pick ? `${M.pick.item}|${M.pick.variant ?? ''}` : '';
    if (key === M.previewKey) return;
    M.previewKey = key;
    M.preview?.dispose(); M.preview = null;
    if (!M.pick) return;
    const gen = ++M.gen;
    try {
      const obj = await hooks.kit.make(M.pick.item, { variant: M.pick.variant });
      if (gen !== M.gen || !M.active) { obj.dispose(); return; }
      M.preview = obj;
      lv().room.group.add(obj.root);
      posePreview();
    } catch (e) { console.warn('[housing] 미리 보기 모델', M.pick?.item, e); }
  }
  function posePreview() {
    const o = M.preview, s = M.spot, L = lv();
    if (!o) return;
    o.root.visible = !!s;
    if (!s) return;
    if (s.wall) {
      const k = s.wall === 'n' ? { x: L.x0 + s.slot + 0.5, z: L.z0 + 0.012, r: 0 } : s.wall === 'w' ? { x: L.x0 + 0.012, z: L.z0 + s.slot + 0.5, r: Math.PI / 2 } : { x: L.x0 + L.w - 0.012, z: L.z0 + s.slot + 0.5, r: -Math.PI / 2 };
      o.root.position.set(k.x, 0, k.z); o.root.rotation.y = k.r;
    } else {
      const b = boxOf(s, info(M.pick.item).footprint);
      o.root.position.set(L.x0 + b.cx, 0.08, L.z0 + b.cz); o.root.rotation.y = s.rot * Math.PI / 2;
    }
  }

  // ── 자리 계산 ──
  function playerCell() { const { lx, lz } = hooks.playerLocal(); return `${Math.floor(lx)},${Math.floor(lz)}`; }
  /** item 을 커서 자리에 → { spot, ok, why } (ignore = 옮기는 rec id) */
  function spotFor(item, ignore = null) {
    const fi = info(item), L = lv();
    if (!fi) return { spot: null, ok: false, why: '놓을 수 없는 물건이에요' };
    const recs = here();
    if (fi.place === 'wall' || fi.place === 'window') {
      const w = wallForCell(M.cur.gx, M.cur.gz, L.w, L.d);
      const ok = wallFree(recs, w.wall, w.slot, fi.place, L.windowSet, ignore);
      return { spot: w, ok, why: ok ? '' : fi.place === 'window' ? '창문 자리에만 걸 수 있어요' : '벽 칸이 비어 있지 않아요 (창문 자리는 안 돼요)' };
    }
    const s = floorSpotAt(M.cur, fi.footprint, M.rot);
    const others = L.wb ? [...recs, L.wb] : recs;
    const rec = { id: ignore ?? '__new__', item, ...s };
    const ok = fits(others, rec, info, { reserved: L.reserved, ignore, blockCells: new Set([playerCell()]), w: L.w, d: L.d });
    let why = '';
    if (!ok) {
      const [fw, fd] = dims(fi.footprint, s.rot);
      why = s.gx < 0 || s.gz < 0 || s.gx + fw > L.w || s.gz + fd > L.d ? '방 밖으로 나가요' : '다른 가구·계단·문 앞과 겹쳐요';
    }
    return { spot: s, ok, why };
  }

  function refresh() {
    if (!M.active) return;
    const L = lv();
    M.cur = clampCursor(M.cur, L.w, L.d);
    if (M.moving) {
      const r = spotFor(M.moving.rec.item, M.moving.rec.id);
      M.spot = r.spot; M.ok = r.ok; M.why = r.why;
      if (r.spot) {
        if (r.spot.wall) Object.assign(M.moving.rec, { wall: r.spot.wall, slot: r.spot.slot });
        else Object.assign(M.moving.rec, { gx: r.spot.gx, gz: r.spot.gz, rot: r.spot.rot });
        hooks.pose(M.moving.rec, 0.1);
      }
      setFrame(r.spot?.wall ? r.spot : r.spot && frameBox(M.moving.rec.item, r.spot), r.ok ? COLOR.ok : COLOR.bad);
    } else if (M.pick) {
      const r = spotFor(M.pick.item);
      M.spot = r.spot; M.ok = r.ok; M.why = r.why;
      setFrame(r.spot?.wall ? r.spot : r.spot && frameBox(M.pick.item, r.spot), r.ok ? COLOR.ok : COLOR.bad);
      posePreview();
    } else {
      M.target = recAtCell(here(), info, M.cur.gx, M.cur.gz, L.w, L.d);
      M.spot = null; M.ok = !!M.target; M.why = '';
      if (M.target?.wall) setFrame(M.target, COLOR.sel);
      else if (M.target) setFrame(boxOf(M.target, info(M.target.item).footprint), COLOR.sel);
      else setFrame({ x0: M.cur.gx, z0: M.cur.gz, x1: M.cur.gx + 1, z1: M.cur.gz + 1 }, COLOR.grid);
    }
  }
  const frameBox = (item, s) => boxOf(s, info(item).footprint);

  // ── 동작 ──
  function act() {
    if (!M.active) return;
    refresh();
    if (M.moving) return drop();
    if (M.pick) return placeNew();
    if (M.target) return pickUp(M.target);
    toast('가구를 고르거나 놓인 가구 칸으로 커서를 옮겨요', '🛋️');
  }
  function placeNew() {
    if (!M.ok) { toast(M.why || '여기는 안 돼요', '🚫'); return; }
    const p = M.pick, inv = data()?.inventory;
    if (p.from === 'storage') { if (storeTake(house.storage, p.item, { variant: p.variant }) !== 1) return void pickLost(); }
    else {
      const slot = inv?.slots.findIndex(s => s && s.id === p.item && (s.variant ?? null) === (p.variant ?? null));
      if (slot == null || slot < 0 || inv.remove(slot, 1) !== 1) return void pickLost();
    }
    const rec = hooks.placeRec(p.item, M.spot, { variant: p.variant });
    if (!rec) return;
    M.undo = { ...undoEntry('place', rec), from: p.from };
    S().player?.play?.('place');
    events.emit('house:place', { item: p.item, floor: lv().n, via: 'housing' });
    if (!countLeft(p)) setPick(null);
    hooks.saveSoon();
    render();
  }
  function pickLost() { toast('그 가구가 더 없어요', '🎒'); setPick(null); render(); }
  function countLeft(p) {
    if (p.from === 'storage') return house.storage.find(s => s.item === p.item && (s.variant ?? null) === (p.variant ?? null))?.n ?? 0;
    return (data()?.inventory.slots ?? []).filter(s => s && s.id === p.item && (s.variant ?? null) === (p.variant ?? null)).reduce((a, s) => a + (s.count ?? 1), 0);
  }
  function pickUp(rec) {
    M.moving = { rec, orig: { ...rec } };
    if (!rec.wall) M.rot = rec.rot ?? 0;
    const b = rec.wall ? null : boxOf(rec, info(rec.item).footprint);
    if (b) M.cur = { gx: Math.floor(b.cx - (b.cx % 1 ? 0 : 0.5)), gz: Math.floor(b.cz - (b.cz % 1 ? 0 : 0.5)) };
    events.emit('sfx', { name: 'pickup', volume: 0.6 });
    render();
  }
  function drop() {
    const m = M.moving;
    if (!M.ok) { toast(M.why || '여기는 안 돼요', '🚫'); return; }
    M.moving = null;
    M.undo = undoEntry('move', m.orig);
    hooks.pose(m.rec);
    events.emit('sfx', { name: 'step-wood', volume: 1 });
    hooks.saveSoon();
    render();
  }
  function cancelMove() {
    const m = M.moving;
    if (!m) return;
    M.moving = null;
    for (const k of ['gx', 'gz', 'rot', 'wall', 'slot']) delete m.rec[k];
    Object.assign(m.rec, m.orig);
    hooks.pose(m.rec);
    render();
  }
  function rotate(step = 1) {
    if (M.moving || M.pick) {
      const item = (M.moving?.rec ?? M.pick).item;
      if (info(item)?.place === 'wall' || info(item)?.place === 'window') return;
      M.rot = (M.rot + step + 4) % 4;
      events.emit('sfx', { name: 'menu', volume: 0.5 });
      refresh(); render();
      return;
    }
    const r = M.target;
    if (!r || r.wall || info(r.item)?.layer === 'rug') return;
    const L = lv(), recs = here();
    const opts = { reserved: L.reserved, blockCells: new Set([playerCell()]), w: L.w, d: L.d };
    // E 는 한 번, Q 는 세 번 돌린 것 (거꾸로 한 번)
    let t = { ...r }, next = null;
    for (let i = 0; i < (step > 0 ? 1 : 3); i++) {
      const n = rotateInPlace(L.wb ? [...recs.filter(x => x !== r), t, L.wb] : [...recs.filter(x => x !== r), t], t, info, opts);
      if (!n) { next = null; break; }
      t = { ...t, ...n }; next = { gx: t.gx, gz: t.gz, rot: t.rot };
    }
    if (!next) { toast('돌릴 자리가 없어요', '🔄'); return; }
    M.undo = undoEntry('rotate', r);
    Object.assign(r, next);
    hooks.pose(r);
    events.emit('sfx', { name: 'menu' });
    hooks.saveSoon();
    render();
  }
  /** 커서 칸(또는 들고 있는) 가구를 창고에 */
  function toStorage(rec = M.moving?.rec ?? M.target) {
    if (!rec) { toast('창고에 넣을 가구 칸으로 커서를 옮겨요', '📦'); return; }
    if (M.moving) cancelMove();
    if (rec.holds && !data()?.collect?.(rec.holds, 1)?.added) { toast(`${nameOf(rec.holds)}를 꺼낼 가방 자리가 없어요`, '🎒'); return; }
    if (rec.holds) rec.holds = null;
    if (!storePut(house.storage, rec.item, { variant: rec.variant ?? null }, cfg)) { toast(`창고가 가득 찼어요 (${cfg.storage?.slots ?? 80}칸)`, '📦'); return; }
    M.undo = undoEntry('store', rec);
    hooks.removeRec(rec);
    events.emit('house:storage', { item: rec.item, put: true });
    events.emit('sfx', { name: 'pickup' });
    toast(`${nameOf(rec.item)} → 창고`, '📦');
    render();
  }
  function toBag(rec = M.moving?.rec ?? M.target) {
    if (!rec) return;
    if (M.moving) cancelMove();
    hooks.storeToBag(rec);
    M.undo = null;
    render();
  }
  function undo() {
    const u = M.undo, plan = undoPlan(u);
    if (!plan) { toast('되돌릴 것이 없어요', '↩️'); return; }
    if (M.moving) cancelMove();
    M.undo = null;
    if (plan.remove) {
      const rec = hooks.H.S.furniture.find(r => r.id === plan.remove);
      if (!rec) return;
      if (u.from === 'storage') storePut(house.storage, rec.item, { variant: rec.variant ?? null }, { storage: { slots: Infinity } });
      else if (!data()?.inventory.add(rec.item, 1, rec.variant ? { variant: rec.variant } : {})) { storePut(house.storage, rec.item, { variant: rec.variant ?? null }, { storage: { slots: Infinity } }); toast('가방이 가득 차서 창고에 넣었어요', '📦'); }
      hooks.removeRec(rec);
    } else if (plan.add) {
      if (storeTake(house.storage, plan.add.item, { variant: plan.add.variant ?? null }) !== 1) { toast('창고에 그 가구가 없어요', '📦'); return; }
      hooks.addRec({ ...plan.add });
    } else if (plan.restore) {
      const rec = hooks.H.S.furniture.find(r => r.id === plan.restore.id);
      if (!rec) return;
      for (const k of ['gx', 'gz', 'rot', 'wall', 'slot']) delete rec[k];
      Object.assign(rec, plan.restore);
      hooks.pose(rec);
    } else if (plan.decor) hooks.applyDecor(plan.decor.kind, plan.decor.slug);
    events.emit('sfx', { name: 'menu' });
    toast('되돌렸어요', '↩️');
    hooks.saveSoon();
    render();
  }

  // ── 목록·탭 (패널이 부른다) ──
  function list() {
    const bag = (data()?.inventory.slots ?? []).filter(s => s && isFurn(s.id)).map(s => ({ item: s.id, variant: s.variant ?? null, count: s.count ?? 1 }));
    return listFor({ bag, storage: house.storage, info, nameOf, tab: M.tab, query: M.query }).map(o => ({ ...o, icon: iconOf(o.item) }));
  }
  function setPick(p) {
    if (M.moving) cancelMove();
    M.pick = p ? { item: p.item, variant: p.variant ?? null, from: p.from } : null;
    if (p && (info(p.item)?.place === 'floor' || !info(p.item)?.place)) M.rot = 0;
    ensurePreview();
    refresh();
    render();
  }
  function setDecor(kind, slug) {
    const prev = hooks.decorOf()[kind];
    if (prev === slug) return;
    if (hooks.applyDecor(kind, slug)) {
      M.undo = { op: 'decor', rec: {}, decor: { kind, slug: prev } };
      events.emit('sfx', { name: 'menu' });
      render();
    }
  }
  /** 지금 층 점수 (UI-44) */
  function score(n = lv().n) { return roomScore(hooks.recsOn(n), withTheme(info, cfg.themes ?? {}), cfg); }
  function bestScore() { return Math.max(0, ...hooks.levels().map(L => score(L.n).score)); }

  // ── 켜고 끄기 ──
  function open() {
    if (M.active) return true;
    const hs = S().house;
    if (!hs?.inside || hs.where !== 'player') { toast('집 꾸미기는 내 집 안에서 해요 (집에서 G)', '🏠'); return false; }
    if (H.busy || H.moving) { toast('지금은 꾸미기를 열 수 없어요', '🛋️'); return false; }
    const pl = S().player;
    if (pl?.seated) pl.stand?.();
    M.active = true; M.pick = null; M.moving = null; M.view = 'furn'; M.undo = null;
    const { lx, lz } = hooks.playerLocal();
    M.cur = clampCursor({ gx: Math.floor(lx), gz: Math.floor(lz) - 1 }, lv().w, lv().d);
    hooks.setBusy(true);
    pl?.freeze?.(true);
    ctx.input?.pointerMove?.setClickHandler?.(onPoint);
    showGrid(true);
    panel.show(true);
    refresh(); render();
    events.emit('house:decorate', { active: true, floor: lv().n });
    events.emit('sfx', { name: 'menu' });
    if (!state.flags?.housingSeen) {
      (state.flags ||= {}).housingSeen = true;
      toast(ctx.input?.touch ? '패드로 칸을 옮기고 A 로 놓아요 · 목록에서 가구를 골라요' : '방향키로 칸 옮기기 · Space 놓기/들기 · Q/E 돌리기 · X 창고 · Z 되돌리기 · Esc 끝', '🛋️');
    }
    return true;
  }
  function close() {
    if (!M.active) return;
    cancelMove();
    M.active = false; M.pick = null; M.target = null;
    M.gen++; M.previewKey = ''; M.preview?.dispose(); M.preview = null;
    showGrid(false); frame.visible = false;
    panel.show(false);
    ctx.input?.pointerMove?.setClickHandler?.(null);
    S().player?.freeze?.(false);
    hooks.setBusy(false);
    hooks.saveSoon(0.3);
    events.emit('house:decorate', { active: false, floor: lv().n });
  }
  function onPoint(p) {
    if (!M.active || !p) return;
    const L = lv();
    const gx = Math.floor(p.x - L.x0), gz = Math.floor(p.z - L.z0);
    if (gx < 0 || gz < 0 || gx >= L.w || gz >= L.d) return;
    if (gx === M.cur.gx && gz === M.cur.gz) { act(); return; }
    M.cur = { gx, gz };
    events.emit('sfx', { name: 'menu', volume: 0.3 });
    refresh(); render();
  }

  // 키 (모드 동안만, 다른 키 처리보다 먼저)
  addEventListener('keydown', e => {
    if (e.target.closest?.('input, textarea, select')) return;
    if (!M.active) {
      if (e.code === (cfg.keys?.open ?? 'KeyG') && !e.repeat && S().house?.inside && S().house?.where === 'player' && !S().ui?.isBlocking?.()) { if (open()) e.preventDefault(); }
      return;
    }
    if (S().ui?.isBlocking?.()) return;
    const k = e.code;
    let used = true;
    if (k === 'KeyQ') rotate(-1);
    else if (k === 'KeyE') rotate(1);
    else if (k === 'KeyX') toStorage();
    else if (k === 'KeyZ') undo();
    else if (k === 'Escape') { if (M.moving) cancelMove(); else if (M.pick) setPick(null); else close(); }
    else if (k === 'Enter') act();
    else if (k === 'Tab') { const tabs = (cfg.tabs ?? []).map(t => t.key); M.tab = tabs[(tabs.indexOf(M.tab) + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length] ?? 'all'; render(); }
    else if (k === (cfg.keys?.open ?? 'KeyG')) close();
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // 행동 키: 모드 동안은 놓기·들기(Space)·창고(F)가 모든 것보다 먼저
  const gp = S().gameplay?.interactions;
  gp?.add({ name: 'housing-act', intent: 'action', priority: 130, label: () => (M.moving ? '내려놓기' : M.pick ? '놓기' : M.target ? '들기' : '꾸미기'),
    test: () => (M.active && !S().ui?.isBlocking?.() ? true : null), run: () => act() });
  gp?.add({ name: 'housing-store', intent: 'pickup', priority: 130, label: '창고에',
    test: () => (M.active && !S().ui?.isBlocking?.() ? true : null), run: () => toStorage() });

  // 끝내기: 장면이 시작하거나 집을 나가면
  events.on('story:start', () => close());
  events.on('house:leave', () => close());
  events.on('inventory:changed', () => { if (M.active) render(); });

  const panel = createHousingPanel(ctx, {
    get state() { return M; }, get config() { return cfg; },
    list, setPick, setDecor, act, rotate, toStorage, toBag, undo, close,
    setTab(t) { M.tab = t; render(); }, setView(v) { if (M.moving) cancelMove(); M.view = v; if (v !== 'furn') setPick(null); render(); },
    setQuery(q) { M.query = q; render(); },
    decorList: kind => hooks.decorList(kind), decorNow: () => hooks.decorOf(),
    score: () => score(), floorName: () => hooks.floorName(lv().n),
    storage: () => ({ used: house.storage.length, slots: cfg.storage?.slots ?? 80 }),
    nameOf, iconOf, tabOf: item => tabOf(info(item)),
    canUndo: () => !!M.undo,
  });
  function render() { if (M.active) panel.render(); }

  return {
    open, close, act, rotate, toStorage, undo, setPick, score, bestScore,
    get active() { return M.active; },
    /** 창고 (state.house.storage) — 가구 메뉴 「창고에 넣기」 */
    store: rec => toStorage(rec),
    get storage() { return house.storage.map(s => ({ ...s })); },
    /** 매 프레임 (house update 가 부른다): 커서 이동 · 카메라 */
    update(dt) {
      if (!M.active) return;
      const mv = ctx.input?.move ?? { x: 0, z: 0 };
      const dx = Math.abs(mv.x) > 0.5 ? Math.sign(mv.x) : 0, dz = Math.abs(mv.z) > 0.5 ? Math.sign(mv.z) : 0;
      const dir = `${dx},${dz}`;
      if ((dx || dz) && !S().ui?.isBlocking?.()) {
        if (dir !== M.lastDir || (M.stepT -= dt) <= 0) {
          M.stepT = dir !== M.lastDir ? STEP_REPEAT * 2 : STEP_REPEAT;
          M.cur = { gx: M.cur.gx + dx, gz: M.cur.gz + dz };
          refresh(); render();
        }
      } else M.stepT = 0;
      M.lastDir = dx || dz ? dir : '';
      refresh();
      camera();
    },
  };

  /** 위에서 내려다보는 카메라 (player 카메라가 놓은 뒤에 덮어쓴다 — 모드를 끄면 다음 프레임부터 원래대로) */
  function camera() {
    const cam = ctx.camera, L = lv();
    if (!cam) return;
    const cx = L.x0 + L.w / 2, cz = L.z0 + L.d / 2;
    const half = Math.tan((cam.fov * Math.PI) / 360);
    const fitD = (L.d / 2 + CAM.pad) / half, fitW = (L.w / 2 + CAM.pad) / (half * (cam.aspect || 1));
    const dist = Math.max(fitD, fitW) * 1.05;
    const el = (CAM.elev * Math.PI) / 180;
    cam.position.set(cx, Math.sin(el) * dist, cz + Math.cos(el) * dist);
    cam.lookAt(cx, 0, cz);
    if (ctx.materials?.curve?.uCurve) ctx.materials.curve.uCurve.value = 0;
    ctx.focus?.set?.(cx, 0, cz);
  }
}
