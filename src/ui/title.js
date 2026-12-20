// 타이틀 화면 (title-screen, 2026-12-20): 게임을 열면 「세렌디피티」 로고와 단추 — 이어하기 · 새 게임 · 불러오기 · 설정 · 종료.
// 뒤에는 지금 섬을 천천히 도는 카메라 (main.js 가 타이틀 동안 data·sky·world·audio·ui 만 돌리고 이 파일의 camera(dt) 를 부른다).
// 창은 ui 의 창 쌓기(ctx.services.ui.panel)에 얹는다 → 위아래·Enter·Esc·Tab·휴대폰 A/B·포커스·게임 입력 막기를 그대로 쓴다.
// 규칙(건너뛰기·단추 목록·저장 요약)은 title-rules.js (순수, tests/title.test.mjs). 노트 docs/notes/title-screen.md
// - 새 게임(저장이 있을 때): 확인 → 지금 저장을 `<키>-before-new` 사본으로 → save.reset() → 다시 열기 (타이틀 한 번 건너뜀 → 바로 이름 정하기)
// - 불러오기: 지금 저장 요약 + PC 저장 파일(pcsave.js) · 저장 코드(transfer.js) — 불러오면 그 창들이 페이지를 다시 연다 (이때도 타이틀 한 번 건너뜀)
// - 설정: 섬폰 설정·보기 편하게와 같은 칸(state.settings, ui.setSetting) — 닫을 때 저장
// - 종료: 저장 → 「오늘도 고마워요」 끝 화면 → 누르면 타이틀로. 게임 중엔 섬폰 「🏠 타이틀로」(toTitle) = 저장하고 다시 열기
import { h } from './dom.js';
import { panelShell, button } from './panels.js';
import { TEXT_SIZES } from './access.js';
import { pcSaveRows } from './pcsave.js';
import * as R from './title-rules.js';

const CSS = `
html.pk-title-on .pk-root > :not(.pk-stack):not(.pk-toasts), html.pk-title-on #touch-controls, html.pk-title-on #sound-hint { visibility: hidden !important; }
.pk-title { position: absolute; inset: 0; pointer-events: auto; display: grid; grid-template-rows: 1fr auto 1fr; justify-items: center; align-items: center; text-align: center;
  padding: calc(24px + var(--sat, 0px)) calc(24px + var(--sar, 0px)) calc(20px + var(--sab, 0px)) calc(24px + var(--sal, 0px));
  /* 「청량한 바다, 여름 휴가」 — 로딩 화면(tools/web-loader.html)과 같은 여름 하늘·바다 색 띠를 위아래에 얇게, 가운데로 진짜 3D 섬이 보인다 */
  background: linear-gradient(180deg, rgb(30 155 224 / .55) 0%, rgb(108 203 242 / .18) 30%, transparent 50%, transparent 68%, rgb(26 166 201 / .35) 100%);
  color: var(--pk-ink, #4A3B32); animation: pk-title-in .9s ease both; }
.pk-title-logo { align-self: end; margin: 0 0 clamp(16px, 4vh, 36px); animation: pk-title-float 5s ease-in-out infinite; }
.pk-title-name { margin: 0; font: 400 clamp(50px, 12vw, 100px)/1 var(--pk-display, "Jua", sans-serif); letter-spacing: .03em; color: #FFFFFF;
  -webkit-text-stroke: 2px #0E6FB8; paint-order: stroke fill; text-shadow: 0 5px 0 #0B5C9C, 0 9px 0 rgb(8 50 90 / .25), 0 0 34px rgb(255 255 255 / .75); }
.pk-title-en { margin: 4px 0 0; font: 400 clamp(14px, 2.6vw, 19px)/1 var(--pk-display, sans-serif); letter-spacing: .42em; text-indent: .42em; color: #FFFFFF; text-shadow: 0 2px 0 #0E6FB8; }
.pk-title-sub { display: inline-block; margin: 12px 0 0; padding: 4px 14px; border-radius: 999px; background: rgb(255 255 255 / .6); font-size: clamp(14px, 2.2vw, 17px); color: #183B5A; letter-spacing: .06em; }
.pk-title-sub::before { content: "🌺"; margin-right: .5em; }
.pk-title-sub::after { content: "🌼"; margin-left: .5em; }
.pk-title-petals { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.pk-title > :not(.pk-title-petals) { position: relative; }
.pk-title-menu { display: grid; gap: 10px; width: min(280px, 80vw); margin: 0; padding: 0; list-style: none; }
.pk-title-btn { position: relative; display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 50px; padding: 8px 22px; border: 0; border-radius: 999px;
  background: rgb(255 251 239 / .92); color: #183B5A; cursor: pointer; font: 400 calc(21px * var(--pk-fs, 1)) var(--pk-display, sans-serif);
  box-shadow: 0 4px 0 #9BD3E6, 0 8px 18px rgb(8 50 90 / .18); transition: background .15s, transform .15s, box-shadow .15s; touch-action: manipulation; }
.pk-title-btn i { position: absolute; left: 20px; font-style: normal; font-size: .8em; color: #FF7A6B; opacity: 0; transform: translateX(-6px); transition: opacity .15s, transform .15s; }
.pk-title-btn:focus, .pk-title-btn:hover { background: #FF7A6B; color: #FFFFFF; transform: translateY(-2px) scale(1.03); outline: none; box-shadow: 0 6px 0 #D85445, 0 10px 22px rgb(8 50 90 / .22); }
.pk-title-btn:focus i, .pk-title-btn:hover i { color: #FFF0A8; }
.pk-title-btn:focus i, .pk-title-btn:hover i { opacity: 1; transform: none; }
.pk-title-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 #D85445; }
.pk-title-btn:focus-visible { box-shadow: 0 6px 0 #D85445, 0 0 0 3px #FFFFFF; }
.pk-title-btn:disabled { opacity: .5; cursor: default; }
.pk-title-foot { align-self: end; display: grid; gap: 4px; max-width: min(520px, 86vw); padding: 8px 16px; border-radius: 18px; background: rgb(255 251 239 / .85); font-size: calc(14px * var(--pk-fs, 1)); line-height: 1.6; letter-spacing: -.01em; color: #183B5A; }
.pk-title-hint { min-height: 1.5em; margin: 0; font-family: var(--pk-display, sans-serif); font-size: calc(16px * var(--pk-fs, 1)); }
.pk-title-save { margin: 0; opacity: .9; }
.pk-title-sound { margin: 0; opacity: .8; }
.pk-title-sound[hidden] { display: none; }
.pk-title-card { width: min(460px, 94vw); }
.pk-title-card .pk-card-body { max-height: min(66vh, 560px); overflow: auto; }
.pk-title-now { display: grid; gap: 4px; margin: 0 0 6px; padding: 12px 14px; border-radius: 16px; background: rgb(var(--pk-ring-rgb, 226 210 174) / .55); }
.pk-title-now b { font: 400 calc(17px * var(--pk-fs, 1)) var(--pk-display, sans-serif); }
.pk-title-end { position: absolute; inset: 0; pointer-events: auto; display: grid; place-content: center; justify-items: center; gap: 14px; padding: 24px; text-align: center;
  background: radial-gradient(ellipse at 50% 40%, rgb(42 40 74 / .78), rgb(18 18 38 / .94)); color: #FFF8E6; animation: pk-title-in 1.2s ease both; cursor: pointer; }
.pk-title-end-moon { font-size: 54px; filter: drop-shadow(0 0 18px rgb(255 236 170 / .7)); }
.pk-title-end h2 { margin: 0; font: 400 clamp(30px, 6vw, 48px)/1.1 var(--pk-display, sans-serif); }
.pk-title-end p { margin: 0; max-width: 30em; opacity: .9; line-height: 1.6; }
.pk-title-end .pk-btn { margin-top: 10px; }
@keyframes pk-title-in { from { opacity: 0; } }
@keyframes pk-title-float { 50% { transform: translateY(-5px); } }
@media (max-width: 560px) { .pk-title-btn i { display: none; } .pk-title-menu { width: min(260px, 84vw); gap: 8px; } }
@media (max-height: 480px) { .pk-title-menu { grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); width: min(720px, 92vw); } }
html.pk-calm .pk-title, html.pk-calm .pk-title-end, html.pk-calm .pk-title-logo { animation: none; }
@media (prefers-reduced-motion: reduce) { .pk-title, .pk-title-end, .pk-title-logo { animation: none; } .pk-title-btn { transition: none; } }
`;

function injectCss() {
  if (document.querySelector('style[data-pk-title]')) return;
  document.head.append(h('style', { 'data-pk-title': '' }, CSS));
}

/** 다음에 열 때 타이틀을 한 번 건너뛴다 (새 게임·불러오기 뒤 다시 열기) */
export function markSkipOnce() {
  try { sessionStorage.setItem(R.SKIP_ONCE_KEY, '1'); } catch { /* 막힌 저장소: 타이틀이 한 번 더 뜰 뿐 */ }
}

const reload = () => { try { location.reload(); } catch { /* 막힘 */ } };

/** 바람에 흩날리는 여름 꽃잎 (히비스커스·플루메리아) — 캔버스 하나 (절대 규칙: SVG 없음). 창이 닫히면 멈춘다. 움직임 줄이기면 그리지 않는다 */
function petalCanvas(host, calm) {
  const cv = h('canvas', { class: 'pk-title-petals', 'aria-hidden': 'true' });
  const g = cv.getContext('2d');
  if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) return cv;
  const R = (a, b) => a + Math.random() * (b - a);
  const COLORS = [['#FF6F7D', '#FFB3BA'], ['#FFFFFF', '#FFE58A'], ['#FF8FB1', '#FFD1DC'], ['#FFF6D8', '#FFC94D']];
  const petals = Array.from({ length: 22 }, () => ({ x: R(0, 1), y: R(0, 1), s: R(7, 14), r: R(0, 6.3), vr: R(-1.2, 1.2), vx: R(0.025, 0.07), vy: R(0.02, 0.045), k: Math.floor(R(0, 4)), ph: R(0, 6.3) }));
  let last = 0, t = 0;
  const frame = now => {
    if (!host.isConnected) return;
    requestAnimationFrame(frame);
    if (now - last < 33) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0.033); last = now;
    const W = host.clientWidth, H = host.clientHeight;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    g.clearRect(0, 0, W, H);
    if (calm()) return;
    t += dt;
    for (const p of petals) {
      p.x += p.vx * dt * (1 + Math.sin(t + p.ph) * 0.5); p.y += p.vy * dt + Math.sin(t * 1.3 + p.ph) * 0.0006; p.r += p.vr * dt;
      if (p.x > 1.05 || p.y > 1.05) { p.x = R(-0.15, 0.6); p.y = R(-0.15, 0.05); }
      const [c1, c2] = COLORS[p.k];
      g.save(); g.translate(p.x * W, p.y * H); g.rotate(p.r); g.globalAlpha = 0.92;
      for (let i = 0; i < 5; i++) {
        g.rotate(Math.PI * 2 / 5);
        const gr = g.createLinearGradient(0, 0, 0, -p.s); gr.addColorStop(0, c2); gr.addColorStop(1, c1);
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, -p.s * 0.55, p.s * 0.32, p.s * 0.55, 0, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#FFD24A'; g.beginPath(); g.arc(0, 0, p.s * 0.18, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  };
  requestAnimationFrame(frame);
  return cv;
}

/** 게임 중 「타이틀로」: 묻고 → 저장하고 → 다시 열기 (타이틀이 뜬다). 섬폰 설정·저장 화면이 부른다 */
export async function toTitle(ctx) {
  const ui = ctx.services.ui;
  const yes = await ui?.confirm?.({
    title: '타이틀로 돌아갈까요?', icon: '🏠',
    text: '지금까지 한 것을 저장하고 타이틀 화면으로 돌아가요.',
    buttons: [{ label: '저장하고 타이틀로', value: true, primary: true }, { label: '그만두기', value: false }],
    cancelValue: false,
  });
  if (!yes) return false;
  try { ctx.services.data?.save?.save?.(); } catch { /* 저장 실패해도 돌아간다 — 마지막 자동 저장은 남아 있다 */ }
  ui?.fade?.(true, 0.35);
  setTimeout(reload, 380);
  return true;
}

/**
 * 타이틀을 띄우고 게임을 시작할 때까지 기다린다 → Promise<'continue' | 'new'>.
 * (새 게임을 지우고 시작·불러오기는 페이지를 다시 열므로 돌아오지 않는다.)
 * 돌려주는 것: { done: Promise, camera(dt) } — camera 는 main.js 가 타이틀 동안 프레임마다 부른다
 */
export function createTitle(ctx) {
  const S = () => ctx.services;
  const ui = S().ui;
  const save = () => S().data?.save;
  injectCss();
  document.documentElement.classList.add('pk-title-on');

  // ---- 뒤 풍경: 섬 가운데(광장)를 천천히 도는 카메라. 곡면 월드 중심(ctx.focus)도 그 자리로 ----
  const places = S().world?.places ?? {};
  const c = places.plaza ?? places.playerHouse?.door ?? { x: 0, z: 0 };
  const orbit = { cx: c.x ?? 0, cz: c.z ?? 0, radius: 22, height: 12.5 };
  let t = 0;
  const camera = dt => {
    const calm = !!S().ui?.access?.calm;
    t += calm ? dt * 0.3 : dt;
    const o = R.orbitAt(t, orbit);
    ctx.camera.position.set(o.x, o.y, o.z);
    ctx.camera.lookAt(o.lx, o.ly, o.lz);
    ctx.focus.set(o.lx, 0, o.lz);
  };
  camera(0);

  // ---- 타이틀 동안 시계 멈추기 (빠르기 ×12 등일 때만 — 실제와 같게는 늘 실제 시계) · 실내였으면 하늘을 밖으로 ----
  const time = S().time;
  const pausedHere = !!(time?.setPaused && !time.paused && (time.speedMult ?? 1) > 1);
  if (pausedHere) time.setPaused(true);
  const wasIndoor = !!time?.indoor;
  if (wasIndoor) time.setIndoor?.(false);
  const restore = () => {
    if (pausedHere) time.setPaused(false);
    if (wasIndoor) time.setIndoor?.(true);
    document.documentElement.classList.remove('pk-title-on');
  };

  const canSave = save()?.available !== false;
  const hasSave = R.hasProgress(ctx.state) && (save()?.exists?.() ?? true);
  const summary = () => R.saveSummary(ctx.state, { savedAt: save()?.lastSavedAt ?? null });
  const sfx = () => ctx.events.emit('sfx', { name: 'menu' });
  const unlock = () => { try { S().audio?.unlock?.(); } catch { /* 소리 없음 */ } };

  let finish;
  const done = new Promise(res => { finish = res; });

  // ---- 첫 화면 ----
  const hint = h('p', { class: 'pk-title-hint', 'aria-live': 'polite' });
  const soundNote = h('p', { class: 'pk-title-sound' }, ctx.input?.touch ? '화면을 누르면 소리가 켜져요' : '클릭하거나 키를 누르면 소리와 키보드가 켜져요');
  const items = R.titleMenu({ hasSave, canSave });
  const menu = h('ul', { class: 'pk-title-menu', role: 'menu', 'aria-label': '타이틀 메뉴' }, items.map(it => h('li', { role: 'none' },
    h('button', {
      type: 'button', role: 'menuitem', class: 'pk-title-btn', dataset: { act: it.id },
      onclick: () => act(it.id),
      onfocus: () => { hint.textContent = it.hint; },
      onpointerenter: e => { if (e.pointerType === 'mouse') e.currentTarget.focus({ preventScroll: true }); },
    }, h('i', { 'aria-hidden': 'true' }, '▸'), it.label))));
  const s0 = summary();
  const root = h('div', { class: 'pk-title', role: 'dialog', 'aria-modal': 'true', 'aria-label': R.GAME_TITLE },
    h('header', { class: 'pk-title-logo' },
      h('h1', { class: 'pk-title-name' }, R.GAME_TITLE),
      h('p', { class: 'pk-title-en', 'aria-hidden': 'true' }, R.GAME_TITLE_EN),
      h('p', { class: 'pk-title-sub' }, R.GAME_SUBTITLE)),
    menu,
    h('footer', { class: 'pk-title-foot' }, hint,
      hasSave && h('p', { class: 'pk-title-save' }, `마지막 저장 · ${R.summaryLine(s0)}`),
      !canSave && h('p', { class: 'pk-title-save' }, '이 창에서는 저장할 수 없어요. 닫으면 처음부터 다시 시작해요.'),
      soundNote));
  root.prepend(petalCanvas(root, () => !!S().ui?.access?.calm));
  // 소리가 켜지면 안내를 지운다 (audio 가 첫 누름에 깨운다 — 브라우저 자동 재생 제한)
  const watch = setInterval(() => {
    if (!root.isConnected) return clearInterval(watch);
    const a = S().audio;
    if (!a || a.unlocked !== false) { soundNote.hidden = true; clearInterval(watch); }
  }, 400);
  root.addEventListener('pointerdown', unlock, { passive: true });

  const p = ui.panel('title', root, {
    initialFocus: () => menu.querySelector('.pk-title-btn'),
    onCancel: () => {},   // 첫 화면에서 Esc 는 아무것도 하지 않는다
    onKey(e) {
      // 위아래는 단추 사이만 돈다 (panels 기본 Tab 순환과 같지만 끝에서 반대쪽으로)
      if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return false;
      const list = [...menu.querySelectorAll('.pk-title-btn:not(:disabled)')];
      const i = R.moveIndex(list.length, list.indexOf(document.activeElement), e.code === 'ArrowUp' ? -1 : 1);
      list[i]?.focus({ preventScroll: true });
      sfx();
      return true;
    },
  });

  function start(how) {
    restore();
    p.close(how);
    finish(how);
  }

  async function act(id) {
    if (p.fresh()) return;
    unlock();
    sfx();
    if (id === 'continue') return start('continue');
    if (id === 'new') return newGame();
    if (id === 'load') return openLoad();
    if (id === 'settings') return openSettings();
    if (id === 'quit') return quit();
  }

  // ---- 새 게임 ----
  async function newGame() {
    if (!hasSave) return start('new');   // 저장이 없거나 이름 정하기 전: 지금 상태 그대로 처음부터 (intro 가 도착·이름 정하기)
    const yes = await ui.confirm({
      title: '새 게임을 시작할까요?', icon: '✦',
      text: `지금 섬이 지워지고 처음부터 시작해요.\n${R.summaryLine(summary())}\n\n(지금 저장은 이 브라우저에 사본으로 남겨 둬요.\n걱정되면 먼저 「불러오기」에서 PC에 저장해 두세요.)`,
      buttons: [{ label: '지우고 새로 시작', value: true }, { label: '그만두기', value: false, primary: true }],
      cancelValue: false,
    });
    if (!yes) return;
    const sv = save();
    if (!sv?.reset) return start('new');
    try { const old = localStorage.getItem(sv.key); if (old != null) localStorage.setItem(`${sv.key}-before-new`, old); } catch { /* 공간 부족: 사본만 못 남긴다 */ }
    sv.reset();      // 새 상태 + 처음 지급 (data onReset)
    sv.save();       // 새 섬으로 써 두고 다시 연다 → 섬·주민·집이 새 시드로 다시 만들어진다
    markSkipOnce();
    ui.fade?.(true, 0.35);
    setTimeout(reload, 380);
  }

  // ---- 불러오기 ----
  function openLoad() {
    let lp;
    const shell = panelShell({ cls: 'pk-title-card', title: '📂 불러오기', onClose: () => lp.close(null), onOutside: () => lp.close(null) });
    const s = summary();
    shell.body.append(
      h('h3', { class: 'pk-set-head' }, '지금 저장'),
      hasSave
        ? h('div', { class: 'pk-title-now' }, h('b', null, [s.island, s.player].filter(Boolean).join(' · ') || '이름 없는 섬'),
          h('span', null, [s.day ? `${s.day}일차` : '', `🌰 ${Number(s.acorns).toLocaleString('ko-KR')}`, s.last && `마지막 플레이 ${s.last}`].filter(Boolean).join(' · ')))
        : h('p', { class: 'pk-muted pk-small' }, '아직 저장된 섬이 없어요. 「새 게임」으로 시작하거나 아래에서 저장을 불러오세요.'),
      hasSave && h('div', { class: 'pk-set-row pk-set-action' }, button('▶ 이 섬으로 이어하기', { primary: true, onclick: () => { lp.close(null); start('continue'); } })),
      h('h3', { class: 'pk-set-head' }, '저장 파일 · 저장 코드'),
      ...(canSave ? pcSaveRows(ctx, { toast: ui.toast }) : [h('p', { class: 'pk-muted pk-small' }, '이 창에서는 저장할 수 없어서 불러올 수도 없어요.')]),
      canSave && ui.transfer?.open && h('div', { class: 'pk-set-row pk-set-action' }, button('📋 저장 코드 붙여 넣기 · 복사', { onclick: () => ui.transfer.open() })),
      h('p', { class: 'pk-muted pk-small' }, '예전에 만든 저장 파일·저장 코드도 그대로 불러올 수 있어요.'));
    // 불러오면 pcsave·transfer 가 페이지를 다시 연다 → 그때는 타이틀을 건너뛰고 바로 그 섬으로
    const off = ctx.events.on('save:imported', () => markSkipOnce());
    lp = ui.panel('title-load', shell.root, { onClose: () => off?.() });
  }

  // ---- 설정 (섬폰 설정 · 보기 편하게와 같은 칸) ----
  function openSettings() {
    let sp;
    const set = ctx.state.settings ?? (ctx.state.settings = {});
    const setSetting = (k, v) => ui.setSetting(k, v);
    const shell = panelShell({ cls: 'pk-title-card', title: '⚙ 설정', onClose: () => sp.close(null), onOutside: () => sp.close(null) });
    const slider = (key, label) => {
      const id = `pk-tset-${key}`;
      const out = h('output', { for: id, class: 'pk-range-val' }, `${Math.round((set[key] ?? 0) * 100)}%`);
      const input = h('input', { type: 'range', id, min: '0', max: '100', step: '5', value: String(Math.round((set[key] ?? 0) * 100)), class: 'pk-range' });
      input.addEventListener('input', () => { out.textContent = `${input.value}%`; setSetting(key, Number(input.value) / 100); });
      return h('div', { class: 'pk-set-row' }, h('label', { for: id }, label), input, out);
    };
    const seg = (label, list, cur, onpick, cls = '') => {
      const row = h('div', { class: `pk-seg ${cls}`, role: 'group', 'aria-label': label });
      const draw = () => row.replaceChildren(...list.map(([k, name]) => h('button', {
        type: 'button', class: 'pk-seg-btn', 'aria-pressed': String(cur() === k),
        onclick: () => { onpick(k); draw(); row.querySelector('[aria-pressed="true"]')?.focus(); },
      }, name)));
      draw();
      return row;
    };
    const toggle = (key, label, now) => {
      const id = `pk-tset-${key}`;
      const b = h('button', { type: 'button', role: 'switch', class: 'pk-switch', 'aria-checked': String(now()), 'aria-labelledby': id }, h('span', { class: 'pk-switch-knob' }));
      b.addEventListener('click', () => { setSetting(key, !now()); b.setAttribute('aria-checked', String(now())); });
      return h('div', { class: 'pk-set-row' }, h('span', { id }, label), b);
    };
    const style = S().style, time = S().time;
    const acc = () => S().ui?.access ?? {};
    shell.body.append(...[
      h('h3', { class: 'pk-set-head' }, '소리'), slider('bgm', '배경음'), slider('sfx', '효과음'), slider('voice', '목소리'),
      h('h3', { class: 'pk-set-head' }, '글자 크기'),
      seg('글자 크기', Object.entries(TEXT_SIZES).map(([k, [, name]]) => [k, name]), () => acc().textSize ?? set.textSize ?? 'normal', k => setSetting('textSize', k)),
      style && h('h3', { class: 'pk-set-head' }, '화면 모습'),
      style && seg('화면 모습', Object.entries(style.shortLabels ?? { cozy: '포근', toon: '툰 (예전)' }), () => style.preset ?? set.style ?? 'cozy', k => setSetting('style', k)),
      style && h('h3', { class: 'pk-set-head' }, '그래픽 사양'),
      style && seg('그래픽 사양', [['min', '매우 낮음'], ['low', '낮음'], ['mid', '적정'], ['high', '높음']], () => style.quality ?? 'mid', k => setSetting('spec', k), 'pk-seg-spec'),
      style && h('p', { class: 'pk-muted pk-small' }, '끊기면 낮춰 주세요. 섬폰 설정에서 「자동으로」 되돌릴 수 있어요.'),
      time?.speeds && h('h3', { class: 'pk-set-head' }, '시간 빠르기'),
      time?.speeds && seg('시간 빠르기', time.speeds().map(x => [x.key, x.mult > 1 ? `${x.name} ×${x.mult}` : x.name]), () => time.speed ?? 'real', k => time.setSpeed?.(k)),
      h('h3', { class: 'pk-set-head' }, '보기'),
      toggle('outline', '외곽선', () => set.outline !== false),
      toggle('calm', '흔들림 줄이기', () => !!acc().calm),
      toggle('shapes', '모양으로도 보기', () => !!acc().shapes),
      h('p', { class: 'pk-muted pk-small' }, '게임 안에서는 섬폰 ⚙️ 설정 · 보기 편하게에서 같은 값을 바꿀 수 있어요.'),
    ].filter(Boolean));
    shell.foot.append(h('div', { class: 'pk-btn-row' }, button('다 됐어요', { primary: true, onclick: () => sp.close(null) })));
    sp = ui.panel('title-settings', shell.root, {
      onClose: () => { try { save()?.save?.(); } catch { /* 저장 막힘 */ } },
    });
  }

  // ---- 종료: 저장하고 끝 화면 → 누르면 타이틀로 ----
  function quit() {
    let saved = false;
    try { saved = save()?.save?.() !== false && canSave; } catch { saved = false; }
    let ep;
    const back = button('타이틀로', { 'data-autofocus': '', onclick: e => { e.stopPropagation(); ep.close(null); } });
    const end = h('div', { class: 'pk-title-end', role: 'dialog', 'aria-modal': 'true', 'aria-label': '오늘도 고마워요', onclick: () => ep.close(null) },
      h('div', { class: 'pk-title-end-moon', 'aria-hidden': 'true' }, '🌙'),
      h('h2', null, '오늘도 고마워요'),
      h('p', null, saved ? '섬은 이 브라우저에 저장했어요. 이제 이 탭을 닫아도 괜찮아요.' : hasSave ? '마지막 저장까지 남아 있어요. 이제 이 탭을 닫아도 괜찮아요.' : '다음에 또 놀러 와요.'),
      h('p', null, '또 우연히 만나요 — 세렌디피티'),
      back);
    ep = ui.panel('title-end', end, { onCancel: () => ep.close(null), initialFocus: () => back });
    ctx.events.emit('title:quit', { saved });
  }

  return { done, camera, hasSave };
}
