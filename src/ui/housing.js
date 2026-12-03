// home-housing 화면: 「집 꾸미기」 패널 (UI-41 모드 머리 · UI-42 목록 패널 · UI-43 벽지·바닥 탭 · UI-44 이 방 점수)
// 와 집 넓히기 안내 칸 (UI-45 — 증축 튜토리얼 체크리스트). 둘 다 창(panel)이 아니라서 열려 있어도 게임 키가 돈다.
// 규칙·상태는 src/gameplay/house/decorate/ 가 갖고, 여기는 그리기와 단추만 (api 를 부른다).
import { h, iconEl } from './dom.js';
import { t } from './text.js';   // ui-parts 문구 (assets/ui/strings.json)

const CSS = `
.pk-housing { position: absolute; right: 12px; top: 12px; bottom: 12px; z-index: 6; width: min(330px, calc(100% - 24px)); display: flex; flex-direction: column; gap: 6px;
  background: var(--pk-cream, #FFF8E6); border: 2px solid var(--pk-edge, #E2D2AE); border-radius: 18px; box-shadow: var(--pk-shadow);
  padding: 10px; font-family: var(--pk-body); color: var(--pk-ink, #4A3B32); pointer-events: auto; }
.pk-housing[hidden] { display: none; }
.pk-hs-head { display: flex; align-items: center; gap: 6px; font-family: var(--pk-display); font-size: 16px; }
.pk-hs-head small { font-family: var(--pk-body); font-size: 12px; color: var(--pk-ink-soft, #7A6656); }
.pk-hs-score { margin-left: auto; display: grid; justify-items: end; font-size: 12px; line-height: 1.25; }
.pk-hs-score b { font-family: var(--pk-display); font-size: 15px; color: var(--pk-accent-deep, #C9772E); }
.pk-hs-meter { width: 90px; height: 6px; border-radius: 3px; background: #F1E4C8; overflow: hidden; }
.pk-hs-meter i { display: block; height: 100%; background: var(--pk-accent, #F2B36B); }
.pk-hs-views, .pk-hs-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
.pk-hs-views button, .pk-hs-tabs button { flex: 1 0 auto; min-height: 32px; padding: 0 8px; border-radius: 10px; border: 2px solid var(--pk-ring, #E4D5B5);
  background: var(--pk-white, #fff); font: 13px var(--pk-display); color: inherit; cursor: pointer; }
.pk-hs-tabs button { min-height: 26px; font: 12px var(--pk-body); }
.pk-hs-views button.is-on, .pk-hs-tabs button.is-on { background: #FFE9C9; border-color: var(--pk-accent-deep, #C9772E); }
.pk-hs-search { min-height: 32px; border-radius: 10px; border: 2px solid var(--pk-ring, #E4D5B5); padding: 0 10px; font: 14px var(--pk-body); background: var(--pk-white, #fff); color: inherit; }
.pk-hs-list { flex: 1; min-height: 80px; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 6px; align-content: start; padding: 2px; }
.pk-hs-item { display: grid; justify-items: center; gap: 2px; padding: 6px 4px 4px; border-radius: 12px; border: 2px solid var(--pk-ring, #E4D5B5);
  background: var(--pk-slot, #FFF9EC); font: 12px/1.2 var(--pk-body); color: inherit; cursor: pointer; text-align: center; }
.pk-hs-item img, .pk-hs-item i { width: 32px; height: 32px; object-fit: contain; font-style: normal; font-size: 24px; line-height: 32px; }
.pk-hs-item b { font-weight: normal; font-size: 11px; color: var(--pk-ink-soft, #7A6656); }
.pk-hs-item.is-on { border-color: var(--pk-accent-deep, #C9772E); background: #FFE9C9; }
.pk-hs-item.is-store b { color: #6C8FB3; }
.pk-hs-sw { width: 56px; height: 40px; border-radius: 8px; background-size: cover; border: 1px solid #0002; }
.pk-hs-empty { grid-column: 1 / -1; padding: 14px 6px; text-align: center; font-size: 13px; color: var(--pk-ink-soft, #7A6656); }
.pk-hs-status { min-height: 18px; font-size: 12px; color: var(--pk-ink-soft, #7A6656); }
.pk-hs-status.is-bad { color: #C2553F; }
.pk-hs-acts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
.pk-hs-acts button { min-height: 36px; border-radius: 11px; border: 2px solid var(--pk-ring, #E4D5B5); background: var(--pk-white, #fff); font: 13px var(--pk-display); color: inherit; cursor: pointer; }
.pk-hs-acts button.is-main { background: var(--pk-accent, #F2B36B); border-color: var(--pk-accent-deep, #C9772E); }
.pk-hs-acts button:disabled { opacity: .45; cursor: default; }
.pk-hs-acts kbd { font: 10px var(--pk-body); opacity: .65; margin-left: 3px; }
.pk-touch .pk-housing { top: auto; bottom: 8px; right: 8px; left: 8px; width: auto; height: 46%; }
.pk-touch .pk-hs-acts kbd { display: none; }

.pk-grow { position: absolute; left: 12px; top: calc(env(safe-area-inset-top, 0px) + 178px + var(--pk-clock-extra, 0px)); z-index: 5; width: min(250px, calc(100% - 24px));
  background: #FFF8E6EE; border: 2px solid var(--pk-edge, #E2D2AE); border-radius: 14px; box-shadow: var(--pk-shadow); padding: 6px 8px;
  font: 12px/1.35 var(--pk-body); color: var(--pk-ink, #4A3B32); pointer-events: auto; }
.pk-grow[hidden] { display: none; }
.pk-grow > button { all: unset; display: flex; gap: 6px; align-items: center; width: 100%; cursor: pointer; font-family: var(--pk-display); font-size: 14px; }
.pk-grow > button span:last-child { margin-left: auto; opacity: .6; }
.pk-grow ol { margin: 4px 0 0; padding: 0; list-style: none; display: grid; gap: 2px; }
.pk-grow li { display: grid; grid-template-columns: 16px 1fr; gap: 4px; opacity: .55; }
.pk-grow li.is-done { opacity: .5; text-decoration: line-through; }
.pk-grow li.is-cur { opacity: 1; font-weight: bold; }
.pk-grow li p { grid-column: 2; margin: 1px 0 2px; font-weight: normal; color: var(--pk-ink-soft, #7A6656); }
.pk-grow.is-collapsed li:not(.is-cur) { display: none; }
.pk-touch .pk-grow { top: calc(env(safe-area-inset-top, 0px) + 128px); }
`;
const ensureCss = () => { if (!document.getElementById('pk-housing-css')) document.head.append(h('style', { id: 'pk-housing-css', text: CSS })); };
const mount = (ctx, el) => {
  (document.querySelector('.pk-root') ?? ctx.uiRoot).append(el);
  // 패널을 눌러도 땅 누르기(칸 고르기·걷기)로 새지 않게
  for (const ev of ['pointerdown', 'mousedown', 'touchstart']) el.addEventListener(ev, e => e.stopPropagation());
};
const blur = e => { if (e?.detail > 0) e.currentTarget?.blur?.(); };

/** 집 꾸미기 패널 (UI-41–44) */
export function createHousingPanel(ctx, api) {
  ensureCss();
  const root = h('div', { class: 'pk-housing', role: 'region', 'aria-label': t('housing.s01', '집 꾸미기'), hidden: true });
  mount(ctx, root);
  let searchEl = null;

  function itemBtn(o, on) {
    const icon = typeof o.icon === 'string' && /\.(png|webp|svg|jpe?g)$/i.test(o.icon) ? iconEl(o.icon, '') : h('i', { 'aria-hidden': 'true' }, o.icon ?? '🪑');
    return h('button', { type: 'button', class: `pk-hs-item${on ? ' is-on' : ''}${o.from === 'storage' ? ' is-store' : ''}`, 'aria-pressed': String(on), dataset: { item: o.item, from: o.from },
      onclick: e => { api.setPick(on ? null : o); blur(e); } },
    icon, h('span', null, o.name), h('b', null, `${o.from === 'storage' ? '📦' : '🎒'} ×${o.n}`));
  }

  function render() {
    const M = api.state, cfg = api.config;
    const sc = api.score(), st = api.storage();
    const head = h('div', { class: 'pk-hs-head' }, h('span', { 'aria-hidden': 'true' }, '🛋️'), h('span', null, t('housing.s01', '집 꾸미기')), h('small', null, api.floorName()),
      h('div', { class: 'pk-hs-score', title: t('housing.s02', '이 방 점수 — 가구 수·가짓수·같은 테마 셋 이상이면 더 올라요. 섬 평가 「집 꾸미기」에 들어가요') },
        h('span', null, t('housing.s03', '이 방 점수 '), h('b', null, `${sc.score}`), ` / ${sc.max}`),
        h('div', { class: 'pk-hs-meter', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.round((sc.score / sc.max) * 100)}%` } })),
        sc.best ? h('span', null, `테마: ${sc.best}`) : null));
    const views = h('div', { class: 'pk-hs-views', role: 'tablist' }, ...[['furn', t('housing.s04', '🪑 가구')], ['wallpaper', t('housing.s05', '🖼️ 벽지')], ['floor', t('housing.s06', '🟫 바닥')]].map(([k, label]) =>
      h('button', { type: 'button', role: 'tab', class: M.view === k ? 'is-on' : '', 'aria-selected': String(M.view === k), onclick: e => { api.setView(k); blur(e); } }, label)));
    const kids = [head, views];
    if (M.view === 'furn') {
      kids.push(h('div', { class: 'pk-hs-tabs' }, ...(cfg.tabs ?? []).map(t => h('button', { type: 'button', class: M.tab === t.key ? 'is-on' : '', onclick: e => { api.setTab(t.key); blur(e); } }, t.name))));
      const had = document.activeElement === searchEl;
      searchEl = h('input', { class: 'pk-hs-search', type: 'search', placeholder: t('housing.s07', '이름으로 찾기'), value: M.query, 'aria-label': t('housing.s08', '가구 이름으로 찾기'),
        oninput: e => api.setQuery(e.target.value), onkeydown: e => { e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Enter') e.target.blur(); } });
      kids.push(searchEl);
      const items = api.list();
      const key = p => p && `${p.item}|${p.variant ?? ''}|${p.from}`;
      kids.push(h('div', { class: 'pk-hs-list', role: 'listbox', 'aria-label': t('housing.s09', '가방·창고의 가구') },
        ...(items.length ? items.map(o => itemBtn(o, key(o) === key(M.pick))) : [h('p', { class: 'pk-hs-empty' }, M.query ? t('housing.s10', '찾는 가구가 없어요') : t('housing.s11', '가방이나 창고에 가구가 없어요. 도토리상점·작업대에서 구해 와요!'))])));
      if (had) queueMicrotask(() => { searchEl.focus(); searchEl.setSelectionRange?.(searchEl.value.length, searchEl.value.length); });
    } else {
      const list = api.decorList(M.view), now = api.decorNow()[M.view];
      kids.push(h('div', { class: 'pk-hs-list', role: 'listbox' }, ...(list.length ? list.map(m => h('button', { type: 'button', class: `pk-hs-item${m.slug === now ? ' is-on' : ''}`, onclick: e => { api.setDecor(M.view, m.slug); blur(e); } },
        h('span', { class: 'pk-hs-sw', style: m.swatch ? { backgroundImage: `url(${m.swatch})` } : { background: '#eee' } }), h('span', null, m.name), h('b', null, m.slug === now ? t('housing.s12', '지금') : ''))) : [h('p', { class: 'pk-hs-empty' }, t('housing.s13', '도토리상점에서 벽지·바닥을 사 오면 여기서 바꿀 수 있어요'))])));
    }
    const status = M.moving ? `${api.nameOf(M.moving.rec.item)} 옮기는 중 — ${M.ok ? t('housing.s14', 'Space 로 내려놓아요') : M.why}`
      : M.pick ? `${api.nameOf(M.pick.item)} — ${M.ok ? t('housing.s15', '여기에 놓을 수 있어요') : M.why}`
        : M.target ? `${api.nameOf(M.target.item)} — Space 들기 · Q/E 돌리기 · X 창고`
          : `칸 (${M.cur.gx + 1}, ${M.cur.gz + 1}) · 📦 창고 ${st.used}/${st.slots}칸`;
    kids.push(h('p', { class: `pk-hs-status${(M.pick || M.moving) && !M.ok ? ' is-bad' : ''}`, 'aria-live': 'polite' }, status));
    const can = !!(M.moving || M.pick || M.target);
    kids.push(h('div', { class: 'pk-hs-acts' },
      h('button', { type: 'button', class: 'is-main', disabled: !can, onclick: e => { api.act(); blur(e); } }, M.moving ? t('housing.s16', '내려놓기') : M.pick ? t('housing.s17', '놓기') : t('housing.s18', '들기'), h('kbd', null, 'Space')),
      h('button', { type: 'button', disabled: !can, onclick: e => { api.rotate(1); blur(e); } }, t('housing.s19', '돌리기'), h('kbd', null, 'Q/E')),
      h('button', { type: 'button', disabled: !(M.moving || M.target), onclick: e => { api.toStorage(); blur(e); } }, t('housing.s20', '창고에'), h('kbd', null, 'X')),
      h('button', { type: 'button', disabled: !(M.moving || M.target), onclick: e => { api.toBag(); blur(e); } }, t('housing.s21', '가방에')),
      h('button', { type: 'button', disabled: !api.canUndo(), onclick: e => { api.undo(); blur(e); } }, t('housing.s22', '되돌리기'), h('kbd', null, 'Z')),
      h('button', { type: 'button', onclick: e => { api.close(); blur(e); } }, t('housing.s23', '끝내기'), h('kbd', null, 'Esc'))));
    root.replaceChildren(...kids);
  }
  return { root, render, show(v) { root.hidden = !v; if (v) render(); } };
}

/** 집 넓히기 안내 칸 (UI-45): steps = [{ text, tip }], render({ step, show }) */
export function createGrowGuide(ctx, { steps, onToggle }) {
  ensureCss();
  const root = h('aside', { class: 'pk-grow', 'aria-label': t('housing.s24', '집 넓히기 안내'), hidden: true });
  mount(ctx, root);
  let last = '';
  return {
    render({ step, show, collapsed, upstairs }) {
      root.hidden = !show;
      if (!show) return;
      const key = `${step}|${collapsed}|${upstairs}`;
      if (key === last) return;
      last = key;
      root.classList.toggle('is-collapsed', !!collapsed);
      const rows = steps.map((s, i) => ({ ...s, i })).filter(s => s.key !== 'upstairs' || upstairs);
      root.replaceChildren(
        h('button', { type: 'button', 'aria-expanded': String(!collapsed), onclick: e => { onToggle?.(); blur(e); } }, h('span', { 'aria-hidden': 'true' }, '🏠'), h('span', null, t('housing.s25', '집 넓히기')), h('span', null, `${Math.min(step, rows.length)}/${rows.length} ${collapsed ? '▸' : '▾'}`)),
        h('ol', null, ...rows.map(s => h('li', { class: s.i < step ? 'is-done' : s.i === step ? 'is-cur' : '' },
          h('span', { 'aria-hidden': 'true' }, s.i < step ? '✔' : s.i === step ? '▶' : '·'), h('span', null, s.text), s.i === step && s.tip ? h('p', null, `💡 ${s.tip}`) : null))));
    },
    remove() { root.remove(); },
  };
}
