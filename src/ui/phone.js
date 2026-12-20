// 섬폰: 도감·지도·레시피·가방·설정·저장·보기 편하게 앱 (+ P4 의 저장 옮기기·문제 알리기 창이 있으면 그 줄). 앱 화면에서 Esc(B) 는 첫 화면으로, 첫 화면에서는 닫기.
import { h, fmt, itemInfo, iconEl, recipeNeeds, clockText, nowFromDate, CATEGORY_NAME, DEX_CATEGORIES, isNightOnly } from './dom.js';
import { t } from './text.js';   // ui-parts 문구 (assets/ui/strings.json — 키 phone.*)
import { panelShell, gridMove, button } from './panels.js';
import { birthdayLabel, mmdd } from '../data/birthdays.js';
import { TEXT_SIZES } from './access.js';
import { pcSaveRows } from './pcsave.js';   // day-archive PC 저장 파일 · 불러오기 · 알림

/** panel = 섬폰 위에 따로 여는 창 (ctx.services.ui[panel].open) — 그 창이 없으면 줄을 숨긴다 */
export const APPS = [
  { id: 'dex', name: '도감', icon: '📖', color: '#9ED3A8' },
  { id: 'map', name: '지도', icon: '🗺️', color: '#9CCBE8' },
  { id: 'recipes', name: '레시피', icon: '🔨', color: '#F3C77E' },
  { id: 'bag', name: '가방', icon: '🎒', color: '#F2A99B' },
  { id: 'settings', name: '설정', icon: '⚙️', color: '#D8D0BE' },
  { id: 'save', name: '저장', icon: '💾', color: '#C8B6E2' },
  { id: 'access', name: '보기 편하게', icon: '👓', color: '#BFE0D8' },   // 7차 UI-10
  { id: 'decor', name: '섬 꾸미기', icon: '🪴', color: '#BFDDA4', panel: 'decor', closes: true },   // 9차 UI-16 (밖에서 놓기 모드 — gameplay/decor 가 ui.decor 로 채운다, 섬폰은 닫는다)
  { id: 'housing', name: '집 꾸미기', icon: '🛋️', color: '#E8CDA8', panel: 'housing', closes: true },   // home-housing UI-41 (내 집 안 꾸미기 모드 — gameplay/house 가 ui.housing 으로 채운다, 섬폰은 닫는다)
  { id: 'journal', name: '섬 일지', icon: '📔', color: '#F6D8A8', panel: 'journal' },
  { id: 'archive', name: '지난 날들', icon: '📚', color: '#E6D2B5', panel: 'archive' },   // day-archive 일차별 기록 (창은 gameplay/archive 가 ui.archive 로 채운다)
  { id: 'rating', name: '섬 평가', icon: '⭐', color: '#F7E2A0', panel: 'rating' },   // M14 UI-25 (창은 gameplay/rating 이 ui.rating 으로 채운다)   // M13-P1 (창은 gameplay/journal 이 ui.journal 로 채운다)
  { id: 'album', name: '앨범', icon: '📷', color: '#F2C4B8', panel: 'album' },   // M15 UI-27 추억 앨범 (창은 ui/album.js — town 이 ui.album 으로 채운다)
  { id: 'memories', name: '추억', icon: '🎬', color: '#E9C2D8', panel: 'memories' },   // M19-P5 UI-36 본 장면 다시 보기 (앨범 창의 🎬 추억 칸 — town 이 ui.memories 로 채운다)
  { id: 'calendar', name: '달력', icon: '📅', color: '#F4C9D6', panel: 'calendar' },
  { id: 'clock', name: '시계', icon: '🕰️', color: '#E9D3A8', panel: 'clock' },   // 11차 시계 (p33-clock): 바늘을 돌려 게임 시각 바꾸기 (창은 ui/clock.js → ui.clock)   // 8차 UI-13 (창은 gameplay/events 가 ui.calendar 로 채운다)
  { id: 'guide', name: '안내', icon: '💡', color: '#F6E3A1', panel: 'guide' },   // 7차 M7-P5: 첫날 할 일·조작·지난 힌트 (창은 intro 가 ui.guide 로 채운다)
  { id: 'transfer', name: '저장 옮기기', icon: '📦', color: '#E8C9A0', panel: 'transfer' },   // 7차 UI-09 (M7-P4)
  { id: 'friends', name: '친구 섬', icon: '🏝️', color: '#9CCBE8', panel: 'friends' },   // M21-P4 UI-38·UI-40 (창은 gameplay/visit/ui.js → ui.friends)
  { id: 'report', name: '문제 알리기', icon: '📮', color: '#F0B8B0', panel: 'report' },       // 7차 UI-08 (M7-P4)
];
/** 지금 보일 앱 (P4 창이 아직 없으면 그 줄을 뺀다) */
export const visibleApps = ui => APPS.filter(a => !a.panel || typeof ui?.[a.panel]?.open === 'function');
const GREETING = () => ({ dawn: t('phone.greet.dawn', '좋은 새벽이에요'), day: t('phone.greet.day', '좋은 하루예요'), dusk: t('phone.greet.dusk', '노을이 예뻐요'), night: t('phone.greet.night', '포근한 밤이에요') });
/** 앱 이름: phone.app.<id> (없으면 APPS 의 name) */
export const appName = a => t(`phone.app.${a.id}`, a.name);

export function createPhone(ctx, panels, { openBag, openMap, toast, setSetting, image = () => null }) {
  // 앱 아이콘: 그림 칸 app.<id> 에 그림이 있으면 그 그림, 없으면 emoji (ui-parts)
  const appIcon = a => image(`app.${a.id}`) ? iconEl(image(`app.${a.id}`), 'pk-app-img') : a.icon;
  let current = null;
  /** 내 이름·섬 이름 (intro 가 없으면 state, 그것도 없으면 빈 칸) */
  const names = () => {
    const n = ctx.services.intro?.names?.();
    return { player: ctx.state.player?.name || n?.player || '', island: ctx.state.island?.name || n?.island || '' };
  };

  function open() {
    if (current) return current.p.result;
    let p, screen = 'home', lastApp = null;
    const shell = panelShell({ cls: 'pk-phone', label: t('phone.title', '섬폰'), onOutside: () => p.close(null) });
    shell.head.remove();
    const status = h('div', { class: 'pk-phone-status', 'aria-hidden': 'true' });
    const top = h('div', { class: 'pk-phone-top' });
    const view = h('div', { class: 'pk-phone-view' });
    shell.body.append(status, top, view);
    shell.foot.append(h('button', { type: 'button', class: 'pk-phone-home', 'aria-label': t('phone.close', '섬폰 닫기'), onclick: () => p.cancel() }));

    function setStatus() {
      const now = ctx.services.time?.now?.() ?? nowFromDate();
      const acorns = ctx.services.data?.wallet?.get?.() ?? ctx.state.wallet?.acorns ?? 0;
      status.replaceChildren(h('span', null, clockText(now).time), h('span', null, `🌰 ${fmt(acorns)}`));
    }

    function go(id) {
      screen = id;
      view.replaceChildren();
      view.className = `pk-phone-view is-${id}`;
      if (id === 'home') {
        const now = ctx.services.time?.now?.();
        const me = names();
        top.replaceChildren(h('h2', { class: 'pk-phone-title', id: shell.titleId }, t('phone.title', '섬폰')),
          (me.player || me.island) && h('p', { class: 'pk-phone-me' },
            me.player && h('b', { class: 'pk-phone-me-name' }, me.player),
            me.island && h('span', { class: 'pk-phone-me-island' }, h('span', { 'aria-hidden': 'true' }, '🏝️ '), me.island)),
          h('p', { class: 'pk-phone-greet' }, GREETING()[now?.part] ?? t('phone.greet.any', '오늘도 포근한 섬이에요')));
        const grid = h('div', { class: 'pk-apps' }, visibleApps(ctx.services.ui).map(a => h('button', { type: 'button', class: 'pk-app', dataset: { app: a.id }, onclick: () => launch(a.id) },
          h('i', { style: { background: a.color }, 'aria-hidden': 'true' }, appIcon(a)), h('span', null, appName(a)))));
        view.append(grid);
        const target = grid.querySelector(`[data-app="${lastApp}"]`) ?? grid.firstElementChild;
        target.focus({ preventScroll: true });
        return;
      }
      const app = APPS.find(a => a.id === id);
      top.replaceChildren(h('button', { type: 'button', class: 'pk-back', 'aria-label': t('phone.back', '첫 화면으로'), onclick: () => go('home') }, '‹'),
        h('h2', { class: 'pk-phone-title', id: shell.titleId }, h('span', { 'aria-hidden': 'true' }, appIcon(app)), ` ${appName(app)}`));
      ({ dex: dexScreen, recipes: recipeScreen, settings: settingsScreen, save: saveScreen, access: accessScreen })[id]?.(view);
      (view.querySelector('[data-autofocus]') ?? view.querySelector('button, input') ?? top.querySelector('.pk-back')).focus({ preventScroll: true });
      ctx.events.emit('sfx', { name: 'menu' });
    }

    function launch(id) {
      if (p.fresh()) return;
      lastApp = id;
      if (id === 'map') return void openMap();
      if (id === 'bag') return void openBag({ mode: 'view' });
      const app = APPS.find(a => a.id === id);
      if (app?.closes) { p.close(null); Promise.resolve().then(() => ctx.services.ui?.[app.panel]?.open?.()); return; }   // 섬 꾸미기: 섬폰을 닫고 밖에서
      if (app?.panel) {
        // P4 창은 섬폰 위에 쌓아 연다 (닫으면 섬폰으로 돌아온다). 실패해도 섬폰은 그대로
        try { Promise.resolve(ctx.services.ui?.[app.panel]?.open?.()).catch(e => console.error(`[ui] ${app.panel}`, e)); }
        catch (e) { console.error(`[ui] ${app.panel}`, e); toast(t('phone.openFail', '{name} 창을 열지 못했어요', { name: appName(app) }), '⚠️'); }
        return;
      }
      go(id);
    }

    shell.card.setAttribute('aria-labelledby', shell.titleId);
    p = panels.open('phone', shell.root, {
      toggleKey: 'KeyP',
      initialFocus: () => view.querySelector('.pk-app'),
      onCancel: () => (screen === 'home' ? p.close(null) : go('home')),
      onKey(e) {
        if (screen === 'home' && e.target.closest?.('.pk-app')) {
          const grid = view.querySelector('.pk-apps');   // 세로 3칸, 가로 휴대폰 6칸
          const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 3;
          return gridMove([...grid.querySelectorAll('.pk-app')], cols, e.code);
        }
        if (screen === 'dex' && e.target.closest?.('[role="tab"]') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
          const tabs = [...view.querySelectorAll('[role="tab"]')];
          const i = tabs.indexOf(e.target) + (e.code === 'ArrowLeft' ? -1 : 1);
          tabs[(i + tabs.length) % tabs.length].click();
          return true;
        }
        return false;
      },
      onClose: () => { offs.forEach(f => f()); current = null; },
    });
    const offs = [ctx.events.on('time:tick', setStatus), ctx.events.on('wallet:changed', setStatus)];
    current = { p };
    setStatus();
    go('home');
    ctx.events.emit('sfx', { name: 'menu' });
    return p.result;
  }

  // ---------- 도감 ----------
  let dexOnlyMonth = false;   // 「이번 달만」 (섬폰을 닫았다 열어도 이 판에서는 기억)
  function dexScreen(view) {
    const data = ctx.services.data;
    let cat = 'fish';
    const tabs = h('div', { class: 'pk-tabs', role: 'tablist', 'aria-label': t('phone.dex.tabs', '도감 종류') });
    const panel = h('div', { class: 'pk-dex', role: 'tabpanel', tabindex: '0' });
    view.append(tabs, panel);
    if (!data?.items?.list) {
      tabs.remove();
      panel.append(notice('📖', t('phone.dex.none', '도감 정보를 아직 불러올 수 없어요.'), t('phone.dex.none.note', '데이터(data) 모듈이 연결되면 잡은 물고기·곤충·화석이 여기에 모여요.')));
      return;
    }
    const caughtOf = c => (c === 'night' ? new Set([...caughtOf('fish'), ...caughtOf('bug')]) : new Set([...(ctx.state.encyclopedia?.[c] ?? []), ...(ctx.state.museum?.[c] ?? [])]));
    // B-12 「🌙 밤」 탭: 밤에만 나오는 물고기·곤충을 한데 (잡은 수·기증 수는 그 안에서 센다)
    // 요청 8: 별자리 칸은 gameplay/stars 가, B-15: 행사 도장 칸(UI-15)은 gameplay/events 가 그린다 (서비스 dexPanel)
    const PANELS = { star: ctx.services.stars?.dexPanel, stamp: ctx.services.events?.dexPanel };
    const TABS = [...DEX_CATEGORIES, 'night', ...Object.keys(PANELS).filter(k => PANELS[k])], TAB_NAME = { ...CATEGORY_NAME, night: t('phone.dex.tab.night', '🌙 밤'), star: t('phone.dex.tab.star', '⭐ 별자리'), stamp: t('phone.dex.tab.stamp', '🏮 행사 도장') };
    const listOf = c => (c === 'night' ? ['fish', 'bug'].flatMap(k => data.items.list(k) ?? []).filter(isNightOnly) : data.items.list(c) ?? []);
    // M18-P1 「이번 달」 UI-35: 탭마다 이번 달 새로 나오는 수(초록 숫자) · 칸마다 「새」/「끝」 표시 · 「이번 달만」 거르기 (게임 시각의 달 — time.now)
    const month = ctx.services.time?.now?.()?.month ?? nowFromDate().month;
    const I = data.items;
    const isNew = it => !!I.isNewIn?.(it, month), isLast = it => !!I.isLastIn?.(it, month), inMonth = it => (I.inMonth ? I.inMonth(it, month) : true);
    const hasMonths = c => c !== 'fossil' && !!I.isNewIn;
    const newCount = c => (hasMonths(c) ? listOf(c).filter(isNew).length : 0);
    const tabLabel = c => {
      const n = newCount(c);
      return n ? [TAB_NAME[c], h('span', { class: 'pk-tab-new', title: `이번 달 새로 ${n}`, 'aria-label': `이번 달 새로 ${n}` }, String(n))] : TAB_NAME[c];
    };
    function draw() {
      if (PANELS[cat]) {   // 요청 8 별자리 도감 (IC-ST-01–18, M18-P2 +6) · B-15 행사 도장 (UI-15)
        tabs.replaceChildren(...TABS.map(c => h('button', {
          type: 'button', role: 'tab', class: 'pk-tab', 'aria-selected': String(c === cat), tabindex: c === cat ? '0' : '-1',
          onclick: () => { cat = c; draw(); tabs.querySelector('[aria-selected="true"]')?.focus(); },
        }, tabLabel(c))));
        PANELS[cat](panel, { bar });
        return;
      }
      const all = listOf(cat);
      const caught = caughtOf(cat);
      const prog = cat === 'night' ? null : data.museum?.progress?.()?.[cat];
      const donated = prog?.[0] ?? all.filter(it => data.museum?.has?.(it.id)).length;
      const total = prog?.[1] ?? all.length;
      const nCaught = all.filter(it => caught.has(it.id)).length;
      tabs.replaceChildren(...TABS.map(c => h('button', {
        type: 'button', role: 'tab', class: 'pk-tab', 'aria-selected': String(c === cat), tabindex: c === cat ? '0' : '-1',
        onclick: () => { cat = c; draw(); tabs.querySelector('[aria-selected="true"]')?.focus(); },
      }, tabLabel(c))));
      const months = hasMonths(cat);
      const shown = months && dexOnlyMonth ? all.filter(inMonth) : all;
      const nNew = months ? all.filter(isNew).length : 0;
      const monthBar = months && h('div', { class: 'pk-dex-month' },
        h('span', { class: 'pk-dex-month-text' }, nNew ? [h('span', { class: 'pk-dex-when is-new is-inline' }, t('phone.dex.new', '새')), ` ${month}월에 새로 나오는 것 ${nNew}`] : `${month}월에 새로 나오는 것은 없어요`),
        h('button', {
          type: 'button', class: 'pk-seg-btn pk-dex-only', 'aria-pressed': String(dexOnlyMonth),
          onclick: () => { dexOnlyMonth = !dexOnlyMonth; draw(); panel.querySelector('.pk-dex-only')?.focus(); ctx.events.emit('sfx', { name: 'menu' }); },
        }, t('phone.dex.onlyMonth', '이번 달만')));
      panel.replaceChildren(
        bar(cat === 'fossil' ? t('phone.dex.found', '찾은 것') : t('phone.dex.caught', '잡은 것'), nCaught, all.length),
        bar(t('phone.dex.donated', '기증'), donated, total),
        monthBar || '',
        h('ul', { class: 'pk-dex-grid', 'aria-label': `${TAB_NAME[cat]} 목록${months && dexOnlyMonth ? ` (${month}월에 나오는 것만)` : ''}` }, shown.map(it => {
          const got = caught.has(it.id);
          const gave = data.museum?.has?.(it.id);
          const fresh = months && isNew(it), last = months && !fresh && isLast(it);
          const when = fresh ? ' · 이번 달 새로 나와요' : last ? ' · 이번 달까지 나와요' : '';
          return h('li', { class: `pk-dex-cell${got ? '' : ' is-unknown'}${fresh ? ' is-new' : ''}`, title: (got ? it.name : t('phone.dex.unknown', '아직 못 만났어요')) + when },
            got ? iconEl(it.icon, 'pk-dex-icon') : h('span', { class: 'pk-dex-icon', 'aria-hidden': 'true' }, '?'),
            h('span', { class: 'pk-dex-name' }, got ? it.name : '???'),
            fresh && h('span', { class: 'pk-dex-when is-new', 'aria-label': '이번 달 새로' }, t('phone.dex.new', '새')),
            last && h('span', { class: 'pk-dex-when is-last', 'aria-label': '이번 달까지' }, t('phone.dex.last', '끝')),
            gave && h('span', { class: 'pk-dex-gave', title: t('phone.dex.gave', '기증함'), 'aria-label': t('phone.dex.gave', '기증함') }, '🏛️'));
        })),
        shown.length ? '' : h('p', { class: 'pk-dex-empty' }, `${month}월에 나오는 것이 없어요.`),
      );
    }
    draw();
  }

  // ---------- 레시피 ----------
  function recipeScreen(view) {
    const data = ctx.services.data;
    const list = data?.recipes?.list?.();
    if (!list) { view.append(notice('🔨', t('phone.recipe.none', '레시피를 아직 불러올 수 없어요.'), t('phone.recipe.none.note', '데이터(data) 모듈이 연결되면 배운 레시피가 여기에 보여요.'))); return; }
    if (!list.length) { view.append(notice('🔨', t('phone.recipe.empty', '아직 배운 레시피가 없어요.'), t('phone.recipe.empty.note', '주민에게 얘기를 들어 보세요.'))); return; }
    view.append(h('p', { class: 'pk-muted pk-small' }, t('phone.recipe.where', '만들기는 집의 작업대에서 해요.')),
      h('ul', { class: 'pk-recipes', tabindex: '0', 'aria-label': t('phone.recipe.list', '레시피 목록') }, list.map(r => {
        const out = itemInfo(ctx, r.result ?? r.id);
        const mats = recipeNeeds(ctx, r);
        const can = data.recipes.canCraft?.(r.id);
        return h('li', { class: `pk-recipe${can ? ' is-can' : ''}` },
          iconEl(r.icon ?? out.icon, 'pk-recipe-icon'),
          h('div', null, h('b', null, r.name ?? out.name), can && h('span', { class: 'pk-badge' }, t('phone.recipe.can', '만들 수 있어요')),
            h('ul', { class: 'pk-mats' }, mats.map(m => h('li', { class: m.have >= m.n ? 'is-ok' : '' }, iconEl(m.icon), `${m.name} ${Math.min(m.have, m.n)}/${m.n}`)))));
      })));
  }

  // ---------- 설정 ----------
  function settingsScreen(view) {
    const s = ctx.state.settings;
    const slider = (key, label, fallback = 0) => {
      const id = `pk-set-${key}`;
      const out = h('output', { for: id, class: 'pk-range-val' }, `${Math.round((s[key] ?? fallback) * 100)}%`);
      const input = h('input', { type: 'range', id, min: '0', max: '100', step: '5', value: String(Math.round((s[key] ?? fallback) * 100)), class: 'pk-range' });
      input.addEventListener('input', () => { out.textContent = `${input.value}%`; setSetting(key, Number(input.value) / 100); });
      return h('div', { class: 'pk-set-row' }, h('label', { for: id }, label), input, out);
    };
    const toggle = (key, label, fallback = true) => {
      const b = h('button', { type: 'button', role: 'switch', class: 'pk-switch', 'aria-checked': String(s[key] ?? fallback) }, h('span', { class: 'pk-switch-knob' }));
      b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); setSetting(key, v); });
      const id = `pk-set-${key}`;
      b.setAttribute('aria-labelledby', id);
      return h('div', { class: 'pk-set-row' }, h('span', { id }, label), b);
    };
    const time = ctx.services.time;
    // p41 시간 빠르기: 실제와 같게 · 빠르게 · 아주 빠르게 (배수는 rules.json time — 요소 편집기). 고르면 state.time.speed
    const timeRow = h('div', { class: 'pk-seg', role: 'group', 'aria-label': t('phone.set.timeAria', '시간 빠르기') });
    const timeNote = h('p', { class: 'pk-muted pk-small' });
    const drawTime = () => {
      const list = time?.speeds?.() ?? [{ key: 'real', name: '실제와 같게', mult: 1, text: '실제 시계와 같아요' }];
      const cur = time?.speed ?? 'real';
      timeRow.replaceChildren(...list.map(sp => h('button', {
        type: 'button', class: 'pk-seg-btn', 'aria-pressed': String(cur === sp.key), disabled: !time?.setSpeed, dataset: { speed: sp.key },
        onclick: () => { time.setSpeed(sp.key); drawTime(); timeRow.querySelector('[aria-pressed="true"]')?.focus(); toast(`시간 빠르기: ${sp.name}${sp.mult > 1 ? ` (${sp.text})` : ''}`, '⏰'); },
      }, sp.mult > 1 ? `${sp.name} ×${sp.mult}` : sp.name)));
      const c = list.find(x => x.key === cur);
      const closed = time?.whenClosed === 'catchUp' ? t('phone.set.time.catchUp', '닫아 둔 동안에도 흐른 만큼 따라잡아요.') : t('phone.set.time.pause', '게임을 닫아 두면 멈췄다가 이어서 흘러요.');
      timeNote.textContent = c?.mult > 1 ? `실제 1분 = 게임 ${c.mult}분 · ${c.text}. ${closed}` : t('phone.set.time.real', '실제 시계와 똑같이 흘러요 (닫아 둔 동안에도).');
    };
    drawTime();
    // 화면 모습 (스타일 셰이더 프리셋): 고른 값은 state.settings.style 로 저장되고 render 가 settings:changed 로 따라간다
    const style = ctx.services.style;
    const styleRow = h('div', { class: 'pk-seg', role: 'group', 'aria-label': t('phone.set.styleAria', '화면 모습') });
    const drawStyle = () => {
      const cur = style?.preset ?? s.style ?? 'cozy';
      styleRow.replaceChildren(...Object.entries(style?.shortLabels ?? { cozy: '포근', toon: '툰 (예전)' }).map(([m, t]) => h('button', {
        type: 'button', class: 'pk-seg-btn', 'aria-pressed': String(cur === m), disabled: !style,
        onclick: () => { setSetting('style', m); drawStyle(); styleRow.querySelector('[aria-pressed="true"]')?.focus(); },
      }, t)));
    };
    drawStyle();
    // 그래픽 사양 (매우 낮음 · 낮음 · 적정 · 높음, render/quality.js): 고르면 state.settings.spec 로 저장되고 render 가 settings:changed 로 따라간다.
    // 안 골랐으면 자동 — 적정으로 시작해 느리면 render 가 한 칸씩 낮춘다. 눌린 단추 = 지금 사양, 「자동으로」 = 고른 것 지우기
    const SPEC = [['min', t('phone.spec.min', '매우 낮음')], ['low', t('phone.spec.low', '낮음')], ['mid', t('phone.spec.mid', '적정')], ['high', t('phone.spec.high', '높음')]];
    const SPEC_NOTE = { high: t('phone.spec.high.note', '그림자·빛 효과·구름 그림자·해 렌즈 빛까지 모두 그려요.'), mid: t('phone.spec.mid.note', '그림자·빛 효과 없이, 구름 그림자·해 렌즈 빛은 그려요.'), low: t('phone.spec.low.note', '외곽선·구름 그림자도 빼고, 큰 화면은 작게 그려 늘려요.'), min: t('phone.spec.min.note', '가장 가볍게 — 물결·솜구름도 빼고 더 작게, 초당 30장으로 쉬어요.') };
    const specRow = h('div', { class: 'pk-seg pk-seg-spec', role: 'group', 'aria-label': t('phone.set.specAria', '그래픽 사양') });
    const specNote = h('p', { class: 'pk-muted pk-small' });
    const drawSpec = () => {
      const cur = style?.quality ?? 'mid';
      const picked = !!style?.specFixed;
      specRow.replaceChildren(...SPEC.map(([m, t]) => h('button', {
        type: 'button', class: 'pk-seg-btn', 'aria-pressed': String(cur === m), disabled: !style,
        onclick: () => { setSetting('spec', m); drawSpec(); specRow.querySelector('[aria-pressed="true"]')?.focus(); },
      }, t)));
      const auto = picked && s.spec && s.spec !== 'auto'
        ? h('button', { type: 'button', class: 'pk-spec-auto', onclick: () => { setSetting('spec', 'auto'); drawSpec(); } }, t('phone.set.spec.auto', '자동으로'))
        : null;
      const reload = style?.needsReload ? (cur === 'low' || cur === 'min' ? t('phone.set.spec.reloadLow', ' 다시 열면 계단 무늬 줄이기도 꺼져 더 가벼워요.') : t('phone.set.spec.reloadHigh', ' 다시 열면 계단 무늬가 더 매끄러워요.')) : '';
      specNote.replaceChildren(`${SPEC_NOTE[cur] ?? ''}${reload} ${picked ? t('phone.set.spec.picked', '고른 사양 그대로예요.') : t('phone.set.spec.autoNote', '자동: 끊기면 알아서 낮춰요.')} `, auto ?? '');
    };
    drawSpec();
    view.append(...[
      nameRows(),
      birthdayRows(),
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.sound', '소리')), slider('bgm', t('phone.set.bgm', '배경음')), slider('sfx', t('phone.set.sfx', '효과음')), slider('voice', t('phone.set.voice', '목소리')),
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.speed', '시간 빠르기')), timeRow, timeNote,
      !time?.setMode && h('p', { class: 'pk-muted pk-small' }, t('phone.set.time.none', '시간(sky) 모듈이 연결되면 바꿀 수 있어요.')),
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.screen', '화면')), style && styleRow, style && h('h3', { class: 'pk-set-head' }, t('phone.set.head.spec', '그래픽 사양')), style && specRow, style && specNote, toggle('outline', t('phone.set.outline', '외곽선')), toggle('retro', t('phone.set.retro', '비디오테이프 필터')), slider('retroAmount', t('phone.set.retroAmount', '필터 강도'), 0.6), fullscreenRow(),
      toggle('orbit', t('phone.set.orbit', '카메라 한 바퀴 돌리기'), false),   // B-32: 켜면 우클릭·두 손가락 끌기 · , . 키로 360° (player/camera.js, 기본 꺼짐)
      !ctx.input?.touch && toggle('keyHint', t('phone.set.keyHint', '키 안내 보기')),   // 휴대폰엔 키 안내가 없다
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.talk', '대화')), toggle('textLines', t('phone.set.textLines', '주민 글 대사 보기'), false),   // 5차 Z5: 끄면 이모티콘으로만 (검수 보드 z5 D14-A)
      ...visitRows(),
      ...pcSaveRows(ctx, { toast }),   // day-archive 「PC에 저장 / 파일에서 불러오기」
      ...titleRows(),                  // title-screen 「🏠 타이틀로」
    ].filter(Boolean));
  }

  // M21-P2 친구 섬 구경 (D281-A 기본 꺼짐 · D284-A 섬 코드): 켜기·끄기 + 내 섬 코드. 규칙·저장소는 gameplay/visit (ctx.services.visit)
  function visitRows() {
    const visit = ctx.services.visit;
    if (!visit) return [];
    const id = 'pk-set-visit';
    const b = h('button', { type: 'button', role: 'switch', class: 'pk-switch', 'aria-labelledby': id }, h('span', { class: 'pk-switch-knob' }));
    const note = h('p', { class: 'pk-muted pk-small', 'aria-live': 'polite' });
    const draw = () => {
      const st = visit.status();
      b.setAttribute('aria-checked', String(!!st.share));
      b.disabled = !st.available || st.busy;
      note.textContent = !st.ready ? t('phone.share.wait', '섬 저장소를 찾는 중이에요…')
        : !st.available ? t('phone.share.unavailable', '이 창에서는 섬을 보여 줄 수 없어요.')
        : st.busy ? t('phone.share.busy', '섬 사진을 올리는 중이에요…')
        : st.share ? `내 섬 코드 ${st.code ?? '------'} · 친구는 구경만 할 수 있어요. 하루 한 번 지금 섬 모습으로 바뀌어요.`
        : t('phone.share.off', '켜면 섬 코드가 생기고, 친구가 내 섬을 구경할 수 있어요 (가방·도토리는 안 보여요).');
    };
    b.addEventListener('click', async () => {
      const on = b.getAttribute('aria-checked') !== 'true';
      b.disabled = true;
      const r = await visit.setShare(on);
      draw();
      if (!r?.ok) toast(visit.whyText?.(r?.why) ?? t('phone.share.fail', '지금은 바꿀 수 없어요.'), '🏝️');
      else toast(on ? `내 섬 보여 주기를 켰어요 · 코드 ${r.code ?? visit.status().code}` : t('phone.share.turnedOff', '내 섬 보여 주기를 껐어요'), '🏝️');
    });
    const off = ctx.events.on?.('visit:changed', () => { if (b.isConnected) draw(); else off?.(); });
    draw();
    return [h('h3', { class: 'pk-set-head' }, t('phone.set.head.visit', '친구 섬 구경')), h('div', { class: 'pk-set-row' }, h('span', { id }, '내 섬 보여 주기'), b), note];
  }

  // ---------- 보기 편하게 (7차 UI-10, D42-A 기본 묶음) ----------
  // 값은 state.settings (textSize · shapes · calm · emoteText · soundText), 거는 일은 ui/access.js
  function accessScreen(view) {
    const s = ctx.state.settings;
    const now = () => ctx.services.ui?.access ?? {};
    const sizeRow = h('div', { class: 'pk-seg pk-seg-size', role: 'group', 'aria-label': t('phone.set.sizeAria', '글자 크기') });
    const drawSize = () => {
      const cur = now().textSize ?? s.textSize ?? 'normal';
      sizeRow.replaceChildren(...Object.entries(TEXT_SIZES).map(([k, [scale, name]]) => h('button', {
        type: 'button', class: 'pk-seg-btn', 'aria-pressed': String(cur === k), dataset: { size: k },
        onclick: () => { setSetting('textSize', k); drawSize(); sizeRow.querySelector('[aria-pressed="true"]')?.focus(); },
      }, h('span', { class: 'pk-size-a', style: { fontSize: `${Math.round(18 * scale)}px` }, 'aria-hidden': 'true' }, '가'), h('span', { class: 'pk-size-name' }, name))));
    };
    drawSize();
    // 스위치: 지금 걸린 값(calm 은 기기 설정 포함)을 보여 주고, 누르면 정해서 저장
    const toggle = (key, label, sub) => {
      const id = `pk-acc-${key}`;
      const b = h('button', { type: 'button', role: 'switch', class: 'pk-switch', 'aria-checked': String(!!now()[key]), 'aria-labelledby': id, 'aria-describedby': `${id}-sub` }, h('span', { class: 'pk-switch-knob' }));
      b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; setSetting(key, v); b.setAttribute('aria-checked', String(!!now()[key])); });
      return h('div', { class: 'pk-set-row pk-acc-row' },
        h('span', { class: 'pk-acc-label' }, h('span', { id }, label), h('small', { id: `${id}-sub`, class: 'pk-muted pk-acc-sub' }, sub)), b);
    };
    view.append(
      h('p', { class: 'pk-muted pk-small' }, t('phone.set.access.note', '바꾸면 바로 걸리고, 저장할 때 같이 남아요.')),
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.fontSize', '글자 크기')), sizeRow,
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.view', '보기')),
      toggle('shapes', t('phone.set.shapes', '모양으로도 보기'), t('phone.set.shapes.note', '켬·끔, 고른 것, 모자란 것을 색 말고 ✓·글자로도 보여 줘요')),
      toggle('calm', t('phone.set.calm', '흔들림 줄이기'), t('phone.set.calm.note', '튀는 움직임을 끄고 카메라를 덜 움직여요')),
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.talkSound', '대화·소리')),
      toggle('emoteText', t('phone.set.emoteText', '이모티콘 뜻 보기'), t('phone.set.emoteText.note', '이모티콘 밑에 뜻을 글자로 적어 줘요')),
      toggle('soundText', t('phone.set.soundText', '소리를 글자로'), t('phone.set.soundText.note', '입질·벌 같은 소리 신호를 화면에 글자로 보여 줘요')),
    );
  }

  /** 이름: 지금 이름과 '이름 다시 정하기' (intro 의 이름 정하기 창을 다시 연다 — 섬폰은 닫는다) */
  function nameRows() {
    const intro = ctx.services.intro;
    if (!intro?.rename) return null;
    const me = names();
    const go = button(t('phone.set.rename', '이름 다시 정하기'), { onclick: () => {
      if (intro.naming) return;
      current?.p.close(null);
      // 창을 닫으면 panels 가 마이크로태스크에서 입력을 되돌린다 → 그 뒤에 열어야 이름 창이 입력을 막은 채로 남는다
      setTimeout(() => intro.rename(), 0);
    } });
    return h('div', { class: 'pk-set-names' },
      h('h3', { class: 'pk-set-head' }, t('phone.set.head.name', '이름')),
      h('div', { class: 'pk-set-row' }, h('span', null, t('phone.set.myName', '내 이름')), h('b', { class: 'pk-set-val' }, me.player || t('phone.set.none', '아직 없어요'))),
      h('div', { class: 'pk-set-row' }, h('span', null, t('phone.set.islandName', '섬 이름')), h('b', { class: 'pk-set-val' }, me.island || t('phone.set.none', '아직 없어요'))),
      h('div', { class: 'pk-set-row pk-set-action' }, go));
  }

  /** 내 생일 (5차 D11-A): 달·날을 골라 정하면 그날 주민들이 축하해 준다. 칸은 town 몫이라 town.birthday.setPlayer 로 */
  function birthdayRows() {
    const bd = ctx.services.town?.birthday;
    if (!bd?.setPlayer) return null;
    const box = h('div', { class: 'pk-set-names pk-set-birthday' });
    const sel = (label, n, value) => h('select', { 'aria-label': label, class: 'pk-select',
      style: { minHeight: '40px', padding: '0 8px', borderRadius: '12px', border: '2px solid var(--pk-edge, #d9c7a3)', background: 'var(--pk-cream, #fffaf0)', font: '15px var(--pk-display, inherit)' } },
    Array.from({ length: n }, (_, i) => h('option', { value: String(i + 1), selected: i + 1 === value || undefined }, `${i + 1}${label}`)));
    function draw() {
      const cur = bd.player();
      const today = ctx.services.time?.now?.();
      const m = sel(t('phone.set.month', '월'), 12, cur ? Number(cur.slice(0, 2)) : today?.month ?? 1);
      const d = sel(t('phone.set.day', '일'), 31, cur ? Number(cur.slice(3)) : today?.day ?? 1);
      const set = button(cur ? t('phone.set.change', '바꾸기') : t('phone.set.decide', '정하기'), { onclick: () => {
        if (!mmdd(m.value, d.value)) { toast('그런 날은 없어요. 날짜를 다시 골라 주세요', '📅'); return; }
        const s = bd.setPlayer(Number(m.value), Number(d.value));
        toast(bd.isPlayerToday?.() ? t('phone.set.birthdayToday', '오늘이 생일이었군요! 생일 축하해요') : `내 생일을 ${birthdayLabel(s)}로 정했어요`, '🎂');
        draw();
      } });
      const clear = cur && button('지우기', { onclick: () => { bd.setPlayer(null); toast('내 생일을 지웠어요', '🎂'); draw(); } });
      const todays = (bd.today?.() ?? []).map(slug => ctx.services.town?.villagers?.find(V => V.slug === slug)?.person?.name ?? slug);
      box.replaceChildren(...[
        h('h3', { class: 'pk-set-head' }, t('phone.set.head.birthday', '생일')),
        h('div', { class: 'pk-set-row' }, h('span', null, t('phone.set.birthday', '내 생일')), h('b', { class: 'pk-set-val' }, cur ? `${birthdayLabel(cur)}${bd.isPlayerToday?.() ? ' 🎂' : ''}` : t('phone.set.none', '아직 없어요'))),
        h('div', { class: 'pk-set-row pk-set-action', style: { display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'flex-end' } }, m, d, set, clear),
        todays.length > 0 && h('p', { class: 'pk-muted pk-small' }, `🎈 오늘은 ${todays.join(', ')}의 생일이에요`),
      ].filter(Boolean));   // replaceChildren 은 false 를 글자로 쓴다 (설정 화면에 'false' 가 보이던 것)
    }
    draw();
    return box;
  }

  /** 전체 화면 (휴대폰에서 주소창을 숨긴다). 브라우저·아티팩트 틀이 막으면 줄을 안 보인다. 저장하지 않는다 */
  function fullscreenRow() {
    const de = document.documentElement;
    if (!document.fullscreenEnabled || !de.requestFullscreen) return null;
    const b = h('button', { type: 'button', role: 'switch', class: 'pk-switch', 'aria-checked': String(!!document.fullscreenElement), 'aria-labelledby': 'pk-set-fullscreen' }, h('span', { class: 'pk-switch-knob' }));
    b.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await de.requestFullscreen({ navigationUI: 'hide' });
      } catch { toast('전체 화면으로 바꾸지 못했어요', '📱'); }
      b.setAttribute('aria-checked', String(!!document.fullscreenElement));
    });
    return h('div', { class: 'pk-set-row' }, h('span', { id: 'pk-set-fullscreen' }, t('phone.set.fullscreen', '전체 화면')), b);
  }

  // ---------- 저장 ----------
  function saveScreen(view) {
    const result = h('p', { class: 'pk-save-result', 'aria-live': 'polite' });
    const go = button(t('phone.save.go', '저장하기'), { primary: true, 'data-autofocus': '', onclick: async () => {
      const save = ctx.services.data?.save?.save;
      if (!save) { result.textContent = '저장 기능이 아직 연결되지 않았어요.'; toast('저장 기능이 아직 없어요', '💾'); return; }
      go.disabled = true;
      let ok;
      try { ok = (await save()) !== false; } catch { ok = false; }
      go.disabled = false;
      go.focus();
      const now = clockText(ctx.services.time?.now?.() ?? nowFromDate());
      result.textContent = ok ? `${now.date} ${now.time}에 저장했어요.` : t('phone.save.failLong', '저장하지 못했어요. 다시 해 볼까요?');
      toast(ok ? t('phone.save.done', '저장했어요!') : t('phone.save.fail', '저장하지 못했어요'), ok ? '💾' : '⚠️');
      ctx.events.emit('sfx', { name: 'menu' });
    } });
    // 웹 링크(아티팩트)에서는 저장이 이 기기의 이 브라우저에만 남고, 저장소가 막힌 창이면 아예 안 된다 (X4)
    const canSave = ctx.services.data?.save?.available !== false;
    view.append(h('div', { class: 'pk-save' }, h('div', { class: 'pk-save-icon', 'aria-hidden': 'true' }, '💾'),
      h('p', null, t('phone.save.ask', '지금까지의 섬 생활을 저장할까요?')), go, result,
      h('p', { class: 'pk-muted pk-small' }, canSave ? t('phone.save.where', '진행은 이 기기의 이 브라우저에만 저장돼요.') : t('phone.save.cant', '이 창에서는 저장할 수 없어요. 닫으면 처음부터 다시 시작해요.'))),
      ...pcSaveRows(ctx, { toast }),   // day-archive: 저장 화면에도 PC 저장 줄
      ...titleRows());
  }

  /** title-screen: 「🏠 타이틀로」 — 저장하고 타이틀 화면으로 (ui/title.js toTitle: 묻고 → 저장 → 다시 열기) */
  function titleRows() {
    const go = button(t('phone.set.toTitle', '🏠 타이틀로'), { onclick: () => {
      import('./title.js').then(m => m.toTitle(ctx)).catch(e => { console.error('[ui] 타이틀로', e); toast('타이틀로 가지 못했어요', '⚠️'); });
    } });
    return [h('h3', { class: 'pk-set-head' }, t('phone.set.head.title', '타이틀')),
      h('p', { class: 'pk-muted pk-small' }, t('phone.set.toTitle.note', '저장하고 타이틀 화면으로 돌아가요. 새 게임·불러오기·종료도 거기서 할 수 있어요.')),
      h('div', { class: 'pk-set-row pk-set-action' }, go)];
  }

  return { open };
}

function bar(label, n, total) {
  const pct = total ? Math.round((n / total) * 100) : 0;
  return h('div', { class: 'pk-bar' },
    h('span', { class: 'pk-bar-label' }, label),
    h('span', { class: 'pk-bar-track', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(n) },
      h('span', { class: 'pk-bar-fill', style: { width: `${pct}%` } })),
    h('span', { class: 'pk-bar-num' }, `${n} / ${total}`));
}

export function notice(icon, title, sub) {
  return h('div', { class: 'pk-notice' }, h('div', { class: 'pk-notice-icon', 'aria-hidden': 'true' }, icon), h('p', null, title), sub && h('p', { class: 'pk-muted pk-small' }, sub));
}
export { bar };
