// 일차별 진도 아카이브 (day-archive): 게임 날짜마다 그날 한 일을 이벤트로 모아 state.archive 에 하루 요약으로 둔다.
// 섬폰 「📚 지난 날들」 = ui.archive.open (phone.js APPS 'archive'). 맨 위 「지금 n일차 — 오늘은 ○○ 했어요!」 + 진행도(도감·박물관·호감도·스토리) + 날짜별 카드.
// PC 저장 알림(며칠마다, 끌 수 있음)도 여기서 띄운다 — 저장 화면은 ui/pcsave.js.
// 서비스 ctx.services.archive = { open, today(), days(), summary(day?), progress(), note(kind, what, n), markBackup(at), backup(), setRemind(on, every) }
// 이벤트: archive:day { n, dayKey } (새 일차 칸을 처음 만들 때). 규칙(순수) rules.js, 노트 docs/notes/day-archive.md.
import * as R from './rules.js';
import { h, fmt, iconEl } from '../../ui/dom.js';
import { panelShell } from '../../ui/panels.js';
import { injectCss } from '../../ui/report.js';

const CSS = `
.pk-archive { width: min(520px, 100%); }
.pk-archive .pk-card-body { display: grid; gap: 12px; max-height: min(72vh, 640px); overflow: auto; }
.ar-now { margin: 0; padding: 12px 14px; border-radius: 10px; background: rgb(var(--pk-cream-rgb) / .78); font-size: 16px; line-height: 1.5; word-break: keep-all; }
.ar-now b { font-size: 18px; }
.ar-prog { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 6px; }
.ar-prog div { padding: 8px 10px; border-radius: 10px; background: rgb(var(--pk-cream-rgb) / .78); display: grid; gap: 2px; }
.ar-prog b { font-size: 15px; }
.ar-prog span { font-size: 12px; color: var(--pk-ink-soft); }
.ar-h { margin: 4px 0 0; font-size: 14px; color: var(--pk-ink-soft); }
.ar-days { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.ar-day { padding: 10px 12px; border-radius: 10px; border: 1px solid rgb(var(--pk-ink-rgb) / .22); background: rgb(var(--pk-cream-rgb) / .78); display: grid; gap: 6px; }
.ar-day.is-today { border-color: #E9B44C; }
.ar-day-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.ar-day-head b { font-size: 16px; }
.ar-day-head small { color: var(--pk-ink-soft); }
.ar-day-say { margin: 0; font-size: 14px; line-height: 1.5; word-break: keep-all; }
.ar-lines { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 6px; }
.ar-lines li { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; background: rgb(var(--pk-cream-rgb) / .78); font-size: 12.5px; }
.ar-lines .pk-icon { width: 18px; height: 18px; }
.ar-more { justify-self: center; }
.ar-note { margin: 0; font-size: 13px; color: var(--pk-ink-soft); }
`;

const TIER_NAME = { known: '아는 사이', friend: '친구', close: '단짝', best: '절친' };
const PAGE = 14;

function createArchive(ctx) {
  const S = () => ctx.services;
  const st = () => ctx.state;
  const dayKey = () => S().time?.now?.().dayKey ?? S().data?.day?.key?.() ?? '';
  let acorns = null, quietUntil = 0;

  const villagerName = slug => {
    const list = S().town?.villagers;
    const v = Array.isArray(list) ? list.find(x => x?.slug === slug) : null;
    return v?.person?.name ?? v?.name ?? slug;
  };
  const isVillager = name => {
    if (!name || name === st().player?.name) return false;
    const list = S().town?.villagers;
    if (!Array.isArray(list) || !list.length) return name !== '밤톨';
    return list.some(v => (v?.person?.name ?? v?.name) === name);
  };
  const itemName = id => S().data?.items?.get?.(id)?.name ?? id;
  const sceneTitle = id => S().story?.scene?.(id)?.title ?? null;

  /** 그날 칸 보장 (새 칸이면 archive:day) */
  function touch() {
    const key = dayKey();
    if (!key) return null;
    const before = R.currentDay(st());
    const day = R.today(st(), key);
    if (day && day !== before) ctx.events.emit('archive:day', { n: day.n, dayKey: day.d });
    return day;
  }
  function note(kind, what = null, n = 1) {
    touch();
    return R.note(st(), dayKey(), kind, what, n);
  }

  function listen() {
    const ev = ctx.events;
    ev.on('gather:catch', ({ id, category, n } = {}) => {
      const k = category === 'fish' ? 'fish' : category === 'bug' ? 'bug' : category === 'sea' ? 'sea' : null;
      if (k) note(k, id, Math.max(1, n ?? 1));
    });
    ev.on('dive:catch', ({ id } = {}) => note('sea', id));
    ev.on('boat:catch', ({ id } = {}) => note('fish', id));
    ev.on('sfx', ({ name } = {}) => { if (name === 'fossil') note('fossil'); });
    ev.on('museum:changed', ({ id } = {}) => { if (id) note('donate', id); });
    ev.on('house:craft', ({ result, id } = {}) => note('craft', result ?? id));
    ev.on('farm:harvest', ({ item, n } = {}) => note('harvest', item ?? null, Math.max(1, n ?? 1)));   // M22 텃밭
    ev.on('farm:cook', ({ id } = {}) => note('cook', id ?? null));                                    // M22-P3 부엌
    ev.on('gather:planted', ({ item } = {}) => note('plant', item ?? null));
    ev.on('house:place', ({ item } = {}) => note('house', typeof item === 'string' ? item : item?.id ?? null));
    ev.on('decor:place', () => note('decor'));
    ev.on('house:grown', ({ floors } = {}) => note('grow', floors ? `${floors}층 집` : '집 넓히기'));
    ev.on('outfit:bought', () => note('outfit'));
    ev.on('stars:captured', () => note('stars'));
    ev.on('album:snap', () => note('photo'));
    ev.on('dialog:line', ({ speaker } = {}) => {
      if (!isVillager(speaker)) return;
      touch();
      R.noteOnce(st(), dayKey(), 'talk', speaker);
    });
    ev.on('town:bond', ({ slug, tier, up } = {}) => { if (up && slug) note('bond', `${villagerName(slug)}(${TIER_NAME[tier] ?? tier})`); });
    ev.on('town:movein', ({ slug } = {}) => note('movein', villagerName(slug)));
    ev.on('town:moveout', ({ slug } = {}) => note('moveout', villagerName(slug)));
    ev.on('town:birthday', () => note('birthday', '내 생일'));
    ev.on('events:start', ({ id } = {}) => {
      const e = S().events?.config?.list?.find?.(x => x.id === id);
      note('event', e ? `${e.emoji ?? ''}${e.name}` : '계절 행사');
    });
    ev.on('festival:start', () => note('event', '🔥섬 축제'));
    ev.on('contest:end', ({ kind, rank } = {}) => note('contest', `${kind === 'bug' ? '곤충' : '낚시'} 대회${rank ? ` ${rank}등` : ''}`));
    ev.on('lighthouse:stage', ({ n } = {}) => note('lighthouse', n ? `등대 ${n}단계` : '등대'));
    ev.on('lighthouse:lit', () => note('lighthouse', '등대 불 켜기'));
    ev.on('tour:arrive', ({ name } = {}) => note('tour', name ?? '무인도'));
    ev.on('story:end', ({ id } = {}) => {
      if (!id) return;
      const t = sceneTitle(id);
      if (t) note('scene', t);
    });
    // 번 도토리: 지갑이 늘어난 만큼. 불러오기·저장 옮기기 직후는 세지 않는다
    ev.on('data:loaded', () => { acorns = S().data?.wallet?.get?.() ?? null; quietUntil = Date.now() + 1500; });
    ev.on('wallet:changed', ({ acorns: a } = {}) => {
      if (!Number.isFinite(a)) return;
      if (acorns != null && a > acorns && Date.now() > quietUntil) { touch(); R.earn(st(), dayKey(), a - acorns); }
      acorns = a;
    });
    ev.on('game:ready', () => { acorns = S().data?.wallet?.get?.() ?? acorns; touch(); remindSoon(); });
    ev.on('data:newday', () => { touch(); remindSoon(); });
  }

  // ---------- PC 저장 알림 ----------
  let remindTimer = null;
  function remindSoon() {
    clearTimeout(remindTimer);
    remindTimer = setTimeout(remind, 8000);   // 장면·첫 알림이 먼저 지나가게
  }
  function remind() {
    if (!st().flags?.firstday?.finished) return;   // 첫날 할 일 동안은 조용히
    if (S().ui?.isBlocking?.()) { remindSoon(); return; }
    const key = dayKey();
    const due = R.backupDue(st(), key);
    if (!due.due) return;
    R.ensure(st()).backup.nagged = key;
    S().ui?.toast?.(`PC에 저장한 지 ${due.days}일 지났어요. 섬폰 → 설정 → 「PC에 저장」 (쿠키를 지워도 섬이 남아요)`, '💾');
  }

  // ---------- 화면 ----------
  const nameFor = (kind, v) => (R.KINDS[kind]?.list === 'item' ? itemName(v) : v);
  const summary = day => R.summarize(day, { name: nameFor, empty: day === R.currentDay(st()) ? '아직 한 일이 없어요. 섬을 둘러볼까요?' : '조용히 쉬어 간 날이에요.' });

  function progress() {
    const items = S().data?.items;
    const list = items?.list?.() ?? [];
    const caught = ['fish', 'bug', 'sea'];
    const museumCats = ['fish', 'bug', 'fossil', 'sea', 'art'];
    const ok = it => !it.unknown && !it.fake;
    const scenes = S().story?.scenes?.() ?? [];
    return R.progress({
      encyclopedia: st().encyclopedia, museum: st().museum, villagers: st().villagers,
      caughtTotal: list.filter(it => caught.includes(it.category) && ok(it)).length,
      museumTotal: list.filter(it => museumCats.includes(it.category) && ok(it)).length,
      tiers: S().data?.rules?.town?.tiers ?? [],
      scenes: { seen: scenes.filter(s => s.seen).length, total: scenes.length },
    });
  }

  function lineChip(line) {
    const kids = [h('span', { 'aria-hidden': 'true' }, line.icon), `${line.label} ${fmt(line.n)}`];
    if (line.list.length && line.listKind === 'item') {
      for (const id of line.list.slice(0, 4)) {
        const it = S().data?.items?.get?.(id);
        if (it?.icon) kids.push(iconEl(it.icon));
      }
    } else if (line.list.length && line.listKind === 'text') kids.push(h('small', null, `· ${line.list.slice(0, 3).join(', ')}`));
    return h('li', null, ...kids);
  }

  function dayCard(day, isToday) {
    const lines = R.lines(day);
    return h('li', { class: `ar-day${isToday ? ' is-today' : ''}` },
      h('div', { class: 'ar-day-head' }, h('b', null, `${day.n}일차${isToday ? ' · 오늘' : ''}`), h('small', null, day.d.replace(/-/g, '.'))),
      h('p', { class: 'ar-day-say' }, summary(day)),
      lines.length ? h('ul', { class: 'ar-lines' }, lines.map(lineChip)) : null,
      day.a > 0 ? h('p', { class: 'ar-note' }, `🌰 번 도토리 ${fmt(day.a)}`) : null);
  }

  function open() {
    const ui = S().ui;
    if (!ui?.panel) return Promise.resolve(null);
    injectCss('archive', CSS);
    touch();
    let p, shown = PAGE;
    const shell = panelShell({ cls: 'pk-archive', title: '📚 지난 날들', onClose: () => p.close(null), onOutside: () => p.close(null) });
    const draw = () => {
      const a = R.ensure(st());
      const cur = R.currentDay(st());
      const pr = progress();
      const days = a.days.slice().reverse();
      const more = days.length > shown;
      shell.body.replaceChildren(
        h('p', { class: 'ar-now' }, cur ? h('b', null, `지금 ${cur.n}일차`) : h('b', null, '오늘'), ' — 오늘은 ', summary(cur)),
        h('div', { class: 'ar-prog', role: 'list', 'aria-label': '진행도' },
          h('div', { role: 'listitem' }, h('b', null, `📖 ${pr.dex.pct}%`), h('span', null, `도감 ${pr.dex.n} / ${pr.dex.total}`)),
          h('div', { role: 'listitem' }, h('b', null, `🏛️ ${pr.museum.n}`), h('span', null, `박물관 ${pr.museum.pct}% (${pr.museum.total}점 중)`)),
          h('div', { role: 'listitem' }, h('b', null, `💛 ${pr.friends.friend}명`), h('span', null, `친구 이상 · 단짝 ${pr.friends.close} / 주민 ${pr.friends.n}`)),
          h('div', { role: 'listitem' }, h('b', null, `🎬 ${pr.story.pct}%`), h('span', null, `이야기 ${pr.story.n} / ${pr.story.total}`))),
        h('h3', { class: 'ar-h' }, '날마다 한 일'),
        h('ul', { class: 'ar-days', 'aria-label': '날짜별 기록' }, days.slice(0, shown).map(d => dayCard(d, d === cur))),
        more ? h('button', { type: 'button', class: 'pk-btn ar-more', onclick: () => { shown += PAGE; draw(); } }, `더 보기 (${days.length - shown}일)`) : null,
        a.days.length && a.days[0].n > 1 ? h('p', { class: 'ar-note' }, `기록은 ${a.days[0].n}일차부터 모았어요 (그 전 날들은 기록이 없어요).`) : null,
        h('p', { class: 'ar-note' }, '💾 브라우저 데이터를 지우면 기록도 사라져요. 섬폰 → 설정 → 「PC에 저장」으로 파일을 남겨 두세요.'));
    };
    draw();
    p = ui.panel('archive', shell.root, { initialFocus: () => shell.root.querySelector('.pk-x') });
    return p.result;
  }

  return {
    listen, open,
    service: {
      open,
      today: () => touch(),
      days: () => R.ensure(st()).days,
      summary: day => summary(day ?? R.currentDay(st())),
      progress,
      note,
      markBackup: (at = Date.now()) => R.markBackup(st(), { at, dayKey: dayKey() }),
      backup: () => R.ensure(st()).backup,
      setRemind(on, every) {
        const b = R.ensure(st()).backup;
        if (typeof on === 'boolean') b.remind = on;
        if (Number.isFinite(every) && every >= 1) b.every = Math.min(30, Math.floor(every));
        return b;
      },
    },
  };
}

let A = null;
export default {
  name: 'archive',
  init(ctx) {
    A = createArchive(ctx);
    ctx.services.archive = A.service;
    A.listen();
    const ui = ctx.services.ui;
    if (ui?.panel && !ui.archive) ui.archive = { open: () => A.open() };
  },
  update() {},
};
