// M22-P4 UI-46 텃밭 칸 안내 (18차 보드 wave18): 텃밭 칸 앞에 서면 그 칸 머리 위에 작은 표 — 「🥔 감자 2/4일 · 💧」.
// DOM 한 칸을 칸 위 점(y + 0.9)에 화면 좌표로 맞춘다 (칸이 플레이어 바로 앞이라 곡면 월드 휨은 작아 무시).
// 창·장면이 열려 있거나(ui.isBlocking) 텃밭 밖이면 숨긴다. 글은 hintText (순수 — tests/farm.test.mjs).

/** 칸 → 표 글 (순수): null = 빈 칸 */
export function hintText(cfg, cell, dayKey, { nameOf = id => id, emojiOf = () => '🌱' } = {}) {
  if (!cell) return '빈 칸 · 씨앗을 심어요';
  const crop = cfg.crops?.[cell.crop];
  if (!crop) return null;
  const head = `${emojiOf(crop.item)} ${crop.name}`;
  if (cell.ripe) return `${head} · 다 자랐어요!`;
  const wet = cell.wet === dayKey ? ' · 💧' : ' · 목말라요';
  return `${head} ${Math.min(cell.g ?? 0, crop.days)}/${crop.days}일${wet}`;
}

export function createFarmHint(ctx, cfg, { st, now, front, nameOf, emojiOf }) {
  const THREE = ctx.THREE;
  const el = document.createElement('div');
  el.className = 'pk-farm-hint';
  el.style.cssText = 'position:fixed;left:0;top:0;transform:translate(-50%,-100%);pointer-events:none;z-index:15;display:none;'
    + 'padding:3px 9px;border-radius:999px;background:rgba(var(--pk-panel-rgb,255,250,240),.92);color:var(--pk-ink,#4A3B32);'
    + 'font:600 13px/1.4 var(--pk-font,system-ui);box-shadow:0 2px 6px rgba(0,0,0,.18);white-space:nowrap;';
  document.body.append(el);
  const v = new THREE.Vector3();
  let tick = 0, last = null;

  function hide() { if (el.style.display !== 'none') el.style.display = 'none'; last = null; }

  function update(dt) {
    const ui = ctx.services.ui;
    if (ui?.isBlocking?.() || ctx.services.story?.playing) { hide(); return; }
    tick += dt;
    if (tick >= 0.25) {
      tick = 0;
      const t = front(), n = now();
      if (!t || !n) { hide(); return; }
      const text = hintText(cfg, t.cell, n.dayKey, { nameOf, emojiOf });
      if (!text) { hide(); return; }
      const I = ctx.services.world?.home?.island ?? ctx.services.world?.island;
      const p = I?.toWorld?.(t.tx, t.tz);
      if (!p) { hide(); return; }
      last = { x: p.x, y: (I.heightAt?.(p.x, p.z) ?? 0) + 0.9, z: p.z };
      if (el.textContent !== text) el.textContent = text;
      el.style.display = '';
    }
    if (!last || !ctx.camera) return;
    v.set(last.x, last.y, last.z).project(ctx.camera);
    if (v.z > 1) { el.style.display = 'none'; return; }
    el.style.left = `${((v.x + 1) / 2) * innerWidth}px`;
    el.style.top = `${((1 - v.y) / 2) * innerHeight}px`;
  }

  return { update, hide };
}
