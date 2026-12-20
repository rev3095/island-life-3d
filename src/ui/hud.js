// HUD: 왼쪽 위 시계·날짜·날씨, 오른쪽 위 도토리와 메뉴 단추, 오른쪽 아래 지금 든 도구, 왼쪽 아래 키 안내,
// 아래 가운데 '지금 Space·F 를 누르면' 안내 (키보드만 — 휴대폰은 A·B 버튼 글자가 바뀐다).
import { t } from './text.js';   // ui-parts 문구 (assets/ui/strings.json)
import { h, fmt, clockText, nowFromDate, toolIcon, TOOL_NAME, WEATHER_ICON, WEATHER_NAME, iconEl } from './dom.js';

// 키 안내 (글은 hud.hint.<키 이름> — 키 글자 자체는 바꾸지 않는다)
const HINT_KEYS = () => [['WASD', t('hud.hint.move', '이동')], ['클릭', t('hud.hint.click', '그 자리로')], [t('hud.hint.lookKey', '우클릭 끌기 · R/V'), t('hud.hint.look', '올려다보기')], ['Shift', t('hud.hint.run', '달리기')], ['Space', t('hud.hint.action', '행동')], ['F', t('hud.hint.pickup', '줍기')], ['Q/E', t('hud.hint.tool', '도구')], ['I', t('hud.bag', '가방')], ['P', t('hud.phone', '섬폰')], ['M', t('hud.map', '지도')], ['H', t('hud.hint.hide', '안내 숨기기')]];

export function createHud(ctx, { parts, openBag, openPhone, openMap, openTools, setHint }) {
  const time = h('b', { class: 'pk-clock-time' });
  const date = h('span', { class: 'pk-clock-date' });
  const wx = h('span', { class: 'pk-clock-wx', role: 'img' });
  const clock = h('div', { class: 'pk-bubble pk-clock', 'data-ui': 'clock' }, time, h('span', { class: 'pk-clock-row' }, date, wx));

  const acornN = h('span', { class: 'pk-acorns-n' }, '0');
  const img = slot => parts?.image?.(slot) ?? null;   // ui-parts 그림 칸 (없으면 이모지)
  const acorns = h('div', { class: 'pk-bubble pk-acorns', 'data-ui': 'acorns' }, img('icon.acorn') ? iconEl(img('icon.acorn'), 'pk-icon pk-hud-img') : h('span', { 'aria-hidden': 'true' }, '🌰'), acornN);
  acorns.addEventListener('animationend', () => acorns.classList.remove('is-bump'));

  const quick = (icon, label, key, fn, slot) => h('button', { type: 'button', class: 'pk-quick-btn', 'aria-label': t('hud.openKey', '{name} 열기 ({key})', { name: label, key }), title: `${label} (${key})`, onclick: () => fn() },
    img(slot) ? iconEl(img(slot), 'pk-icon pk-hud-img') : h('span', { 'aria-hidden': 'true' }, icon), h('kbd', { class: 'pk-quick-key', 'aria-hidden': 'true' }, key));
  const quickRow = h('nav', { class: 'pk-quick', 'data-ui': 'menu', 'aria-label': t('hud.menu', '메뉴') }, quick('🎒', t('hud.bag', '가방'), 'I', openBag, 'icon.bag'), quick('📱', t('hud.phone', '섬폰'), 'P', openPhone, 'icon.phone'), quick('🗺️', t('hud.map', '지도'), 'M', openMap, 'icon.map'));
  // 로고 (ui-parts): 그림을 올렸을 때만 (지금은 없음 = 지금 모습). 자리는 layout logo
  const logoSrc = img('logo');
  const logo = logoSrc && parts?.layout?.defaults?.logo && h('div', { class: 'pk-logo', 'data-ui': 'logo' }, iconEl(logoSrc, 'pk-logo-img'));
  if (logo) logo.firstChild.alt = t('loader.title', '세렌디피티');

  // 도구 단추: 누르면 도구 고르기 고리 (없으면 다음 도구 — 키보드 E 와 같다)
  const toolRing = h('span', { class: 'pk-tool-ring' });
  const toolName = h('span', { class: 'pk-tag pk-tool-name' });
  const tool = h('button', { type: 'button', class: 'pk-tool', 'data-ui': 'tool', onclick: () => (openTools ? openTools() : ctx.input.press?.('toolNext')) }, toolRing, toolName);

  const hint = h('div', { class: 'pk-hint', 'data-ui': 'hint', role: 'note', 'aria-label': t('hud.hint', '키 안내') },
    h('span', { class: 'pk-hint-keys' }, HINT_KEYS().map(([k, t]) => h('span', { class: 'pk-hint-item' }, h('kbd', null, k), t))),
    h('button', { type: 'button', class: 'pk-hint-x', 'aria-label': t('hud.hint.close', '키 안내 숨기기'), onclick: () => setHint(false) }, '✕'));

  // 지금 누르면 할 일: 빈 글자면 그 키는 숨긴다. 사라질 때는 글자를 남긴 채 흐려지게 해서 깜빡이지 않는다
  const actItem = key => { const t = h('span', { class: 'pk-act-text' }); return { t, el: h('span', { class: 'pk-act-item', hidden: true }, h('kbd', null, key), t) }; };
  const act = { action: actItem('Space'), pickup: actItem('F') };
  const actRoot = h('div', { class: 'pk-act', 'data-ui': 'act', 'aria-hidden': 'true' }, act.action.el, act.pickup.el);

  const root = h('div', { class: 'pk-hud' }, logo, clock, h('div', { class: 'pk-top-right' }, acorns, quickRow), tool, hint, actRoot);

  let lastAcorns = null, gotTick = false, lastMinute = -1, isNight = false, curW = null;
  const api = {
    root,
    setClock(now) {
      if (!now) return;
      const night = (now.hour ?? 12) >= 19 || (now.hour ?? 12) < 5;   // B-27: 밤 19–5시 맑음 = 🌙
      if (night !== isNight) { isNight = night; if (curW) api.setWeather(curW); }
      const t = clockText(now);
      time.textContent = t.time;
      date.textContent = t.date;
      clock.setAttribute('aria-label', `${t.time}, ${t.date}`);
    },
    setWeather(w) {
      curW = w;
      wx.hidden = !w;
      wx.textContent = w === 'clear' && isNight ? '🌙' : (WEATHER_ICON[w] ?? '');
      wx.setAttribute('aria-label', WEATHER_NAME[w] ?? '');
    },
    setAcorns(n) {
      const v = Number(n) || 0;
      acornN.textContent = fmt(v);
      acorns.setAttribute('aria-label', t('hud.acorns', '도토리 {n}개', { n: fmt(v) }));
      if (lastAcorns != null && v !== lastAcorns) { acorns.classList.remove('is-bump'); void acorns.offsetWidth; acorns.classList.add('is-bump'); }
      lastAcorns = v;
    },
    setTool(id) {
      const key = id && TOOL_NAME[id] ? id : 'none';
      toolRing.replaceChildren(toolIcon(key));
      toolName.textContent = TOOL_NAME[key];
      tool.setAttribute('aria-label', t('hud.tool', '지금 든 도구: {name}. 눌러서 도구 고르기', { name: TOOL_NAME[key] }));
      tool.classList.remove('is-swap'); void tool.offsetWidth; tool.classList.add('is-swap');
    },
    show(on = true) { root.hidden = !on; },
    /** labels = { action, pickup } (빈 값·null = 그 키로 할 일 없음). 바뀐 것만 고친다 */
    setActions(labels = {}) {
      let any = false;
      for (const k of ['action', 'pickup']) {
        const text = labels[k] || '';
        if (!text) continue;
        any = true;
        if (act[k].t.textContent !== text) act[k].t.textContent = text;
      }
      if (!any) { actRoot.classList.remove('is-on'); return; }
      for (const k of ['action', 'pickup']) act[k].el.hidden = !labels[k];
      actRoot.classList.add('is-on');
    },
    showHint(on) { hint.hidden = !on; },
    /** time:tick 을 받으면 그 값을 쓰고, time 서비스가 없으면 브라우저 시계로 분마다 바꾼다 */
    tick(now) { gotTick = true; api.setClock(now); },
    update() {
      if (gotTick || ctx.services.time) return;
      const d = new Date();
      if (d.getMinutes() !== lastMinute) { lastMinute = d.getMinutes(); api.setClock(nowFromDate(d)); }
    },
  };

  // 처음 값
  const clockSvc = ctx.services.time;
  api.setClock(clockSvc?.now?.() ?? nowFromDate());
  api.setWeather(clockSvc?.weather ?? null);
  api.setAcorns(ctx.services.data?.wallet?.get?.() ?? ctx.state.wallet?.acorns ?? 0);
  api.setTool(ctx.services.player?.tool ?? ctx.state.player?.tool ?? null);
  tool.classList.remove('is-swap');
  return api;
}

/** 알림 줄: 한 번에 3개까지, 나머지는 줄을 선다 */
export function createToasts() {
  const root = h('div', { class: 'pk-toasts', role: 'status', 'aria-live': 'polite' });
  const queue = [];
  let showing = 0;
  const MAX = 3, SHOW_MS = 2600, OUT_MS = 280;
  function pump() {
    while (showing < MAX && queue.length) {
      const { text, icon } = queue.shift();
      showing++;
      const el = h('div', { class: 'pk-toast' }, icon && iconEl(icon, 'pk-toast-icon'), h('span', null, text));
      root.append(el);
      setTimeout(() => {
        el.classList.add('is-out');
        setTimeout(() => { el.remove(); showing--; pump(); }, OUT_MS);
      }, SHOW_MS);
    }
  }
  return {
    root,
    push(text, icon) { if (text == null || text === '') return; queue.push({ text: String(text), icon }); pump(); },
  };
}
