// 축제 마음 열기 (fest-heart-tutorial, 2026-11-18 요청): 주민 호감도가 기준(설정 parts.open)에 닿으면
// 그 주민 머리 위에 💭(축제 이야기를 들려줄 마음) · 🎁(필요한 것을 가방에 가졌음)를 띄우고, 가까이 가면 먼저 부른다.
// 처음 마음이 열린 주민은 장면 s73 (그 주민으로 배우를 바꿔 끼움). 다섯 다 모으면 진행 역할 주민(보리)이
// 「다 모였어요, 내일 저녁 6시 광장」을 알린다. 숫자(tiers·parts.open·giftPoints)는 건드리지 않는다.
// 대화 자체는 fest.js partTalk·roleTalk (town/talk.js 가 대화를 열 때 festival.greet 을 부름).

const TICK = 0.5;          // 상태 다시 보기 (초)
const CALL_DIST = 4.5;     // 이만큼 가까이 오면 주민이 부른다 (칸)
export const HEART_SCENE = 's73-heart-open';
/** s73 장면의 바탕 배우 (그 자리에 마음이 열린 주민을 끼운다) */
export const HEART_SCENE_BASE = 'chorong';

/** 머리 위 표시: 상태 → 글자 (null = 없음) */
export function markOf(status, role = null) {
  if (status === 'open') return '💭';
  if (status === 'ready') return '🎁';
  if (role === 'announce') return '📢';
  return null;
}

export function createHeart(ctx, fest) {
  const { events } = ctx;
  const S = () => ctx.services;
  const f = fest.state;
  const now = () => S().time?.now?.();
  const today = () => now()?.dayKey ?? S().data?.day?.key?.();
  const nameOf = slug => S().town?.villagers?.find(v => v.slug === slug)?.person?.name ?? slug;
  const josa = (w, j) => { const c = String(w).charCodeAt(String(w).length - 1) - 0xac00; const has = c >= 0 && c <= 11171 && c % 28 > 0; return w + ({ 이: has ? '이' : '가', 와: has ? '과' : '와' }[j] ?? j); };
  const marks = new Map();   // slug → 표시 글자
  const seen = () => (f.heart ??= {});   // slug → 마음이 처음 열린 dayKey
  const called = () => (f.called ??= {});   // slug → 그날 부른 dayKey
  let t = 0, announcePending = false;

  const storyBusy = () => !!(S().story?.playing || S().story?.queue?.length);
  const blocked = () => storyBusy() || !!S().ui?.isBlocking?.();

  function refresh() {
    marks.clear();
    if (!f.started || f.endedDay) return;
    for (const slug of Object.keys(fest.partOf)) {
      const st = fest.partStatus(slug);
      const m = markOf(st);
      if (m) marks.set(slug, m);
      if ((st === 'open' || st === 'ready' || st === 'waiting') && !seen()[slug]) opened(slug);
    }
    for (const [slug, role] of Object.entries(fest.roles)) {
      if (role === 'bell' && f.readyDay && !f.heldDay && !f.announcedBy) marks.set(slug, markOf(null, 'announce'));
    }
  }

  /** 마음이 처음 열렸다: 알림 + (첫 주민이면) 장면 s73 */
  function opened(slug) {
    const first = !Object.keys(seen()).length && !Object.keys(f.asked ?? {}).length;   // 예전 🎉 로 이미 들은 저장엔 장면을 안 튼다
    seen()[slug] = today() ?? true;
    // 장면 s73 은 story 가 이 이벤트(trigger festival-heart, first)를 듣고 튼다 — 배우 chorong 자리에 이 주민 (cast), 자리 = 그 주민
    const p = S().town?.villagers?.find(v => v.slug === slug)?.actor?.position;
    events.emit('festival:heart', { slug, first, cast: slug === HEART_SCENE_BASE ? {} : { [HEART_SCENE_BASE]: slug }, ...(p ? { x: p.x, z: p.z } : {}) });
    S().ui?.toast?.(`${josa(nameOf(slug), '이')} 축제 이야기를 들려주고 싶어 해요`, '💭');
  }

  /** 가까이 오면 하루 한 번 「○○이 불러요」 */
  function call() {
    const pl = S().player?.position;
    if (!pl || blocked() || !marks.size) return;
    const k = today();
    for (const V of S().town?.villagers ?? []) {
      const m = marks.get(V.slug);
      if (!m || called()[V.slug] === k || !V.talkable) continue;
      const p = V.actor?.position;
      if (!p || Math.hypot(p.x - pl.x, p.z - pl.z) > CALL_DIST) continue;
      called()[V.slug] = k;
      V.happy?.();
      const what = m === '🎁' ? '가져온 것을 알아챘어요' : m === '📢' ? '전할 소식이 있대요' : '할 이야기가 있대요';
      S().ui?.toast?.(`${josa(nameOf(V.slug), '이')} 손을 흔들어요 — ${what}`, m);
      events.emit('festival:call', { slug: V.slug, mark: m });
      break;
    }
  }

  /** 다 모았을 때: 장면(s09 등)이 끝난 뒤 보리가 알린다 — 글 대사 모드면 대화 창, 이모티콘 모드면 알림 (말 걸면 이모티콘으로 다시) */
  function announce() {
    if (!announcePending || blocked()) return;
    announcePending = false;
    const slug = Object.entries(fest.roles).find(([, r]) => r === 'bell')?.[0];
    const V = slug && S().town?.villagers?.find(v => v.slug === slug);
    const L = slug ? fest.linesOf(slug) : {};
    const text = ctx.state.settings?.textLines === true;
    if (V && text && S().ui?.dialog && L.announce?.length) {
      f.announcedBy = today();
      const lines = L.announce[Math.floor(Math.random() * L.announce.length)];
      S().ui.dialog.open({ speaker: V.person.name, color: V.person.color, voice: V.person.voice ?? slug, lines: [lines].flat() });
      S().ui?.toast?.(`축제는 내일 저녁 ${fest.config?.festival?.hour ?? 18}시, 광장 모닥불 앞에서 열려요`, '📢');
    } else {
      S().ui?.toast?.(`${V ? `${josa(V.person.name, '이')} 광장에서 기다려요 — ` : ''}축제는 내일 저녁 ${fest.config?.festival?.hour ?? 18}시, 광장 모닥불 앞!`, '📢');
    }
    refresh();
  }
  events.on('festival:ready', () => { if (!f.announcedBy && !f.heldDay) announcePending = true; });
  events.on('festival:part', () => refresh());
  events.on('data:newday', () => refresh());

  return {
    /** 머리 위 표시 (town/index.js labels 가 묻는다) */
    mark: slug => marks.get(slug) ?? null,
    update(dt) {
      if ((t += dt) < TICK) return;
      t = 0;
      refresh();
      call();
      announce();
    },
    refresh,
  };
}
