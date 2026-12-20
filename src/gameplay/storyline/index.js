// 스토리 타임라인 실행기: 플레이 경과 시간 + 발동 조건이 맞은 마일스톤의 씬 스텝을 튼다.
// 대사·고르기·배우·카메라·연출은 rules.compile 로 컷신 장면 객체를 만들어 story 재생기(story.preview)로,
// 퀘스트·아이템 지급은 그 컷이 시작될 때(story:shot) 여기서 한다. 이미 있는 컷신은 story.play.
// 서비스 ctx.services.storyline = { playMin(), milestones(), run(id), quests(), fired(id), reset() }
// 이벤트: storyline:start {id} · storyline:end {id} · storyline:quest {id, op:'start'|'progress'|'done', got, n}
// 상태: state.storyline = { playMs, fired: {id: 분}, events: {이름: 분}, steps: [첫날 단계], day, quests: {id: {...}} }
// 데이터: assets/storyline/storyline.json (로컬 개발 서버에서 ?storyline=draft 면 편집기 저장본 /api/db/story-storyline)
// 개발용: ?tl=<마일스톤 id> → 조건을 보지 않고 바로 튼다 (기록 안 남김). 설계 docs/notes/story-timeline.md
import * as R from './rules.js';
import { VILLAGERS } from '../town/people.js';
import { liveDoc, takePreviewId } from '../../core/live-drafts.js';

const CHECK_EVERY = 1;        // 초
const START_DELAY = 0.8;      // 조건이 맞은 뒤 조금 기다렸다 튼다

export default {
  name: 'storyline',
  async init(ctx) {
    const { events, state } = ctx;
    const svc = () => ctx.services;
    const st = () => {
      const s = (state.storyline ??= {});
      s.playMs ??= 0; s.fired ??= {}; s.events ??= {}; s.steps ??= []; s.day ??= 1; s.quests ??= {};
      return s;
    };
    st();
    const min = () => st().playMs / 60000;

    // ---- 데이터 ----
    let data = { milestones: [] };
    const q = new URLSearchParams(location.search);
    try {
      data = await (ctx.assets?.loadJSON ? ctx.assets.loadJSON(R.STORYLINE_FILE) : fetch(R.STORYLINE_FILE).then(r => r.json()));
    } catch (e) { console.info('[storyline] 타임라인 파일이 없어요', e?.message ?? e); }
    if (q.get('storyline') === 'draft') {
      try {
        const rows = await fetch('api/db/story-storyline').then(r => r.json());
        const d = rows.find(r => r.docId === 'main');
        if (d?.milestones) { data = { ...data, milestones: d.milestones, prologue: d.prologue ?? data.prologue }; console.info(`[storyline] 편집기 저장본 마일스톤 ${d.milestones.length}개`); }
      } catch {}
    }
    else {
      // 게시본: 게임 안 스토리 편집기(#story)의 저장본을 주인 계정이면 바로 쓴다 (다른 사람은 null → 파일 그대로)
      const d = await liveDoc('storyline/main');
      if (d?.milestones) { data = { ...data, milestones: d.milestones, prologue: d.prologue ?? data.prologue }; console.info(`[storyline] 편집기 저장본 마일스톤 ${d.milestones.length}개 (바로 연동)`); }
    }
    const previewId = q.get('tl') || takePreviewId();
    const list = () => data.milestones ?? [];
    // 프롤로그 칸: on 이고 스텝이 있는 칸만 — 그 칸의 옛 컷신(replaces)은 본 것으로 적어 건너뛴다
    const beats = () => (data.prologue?.on ? data.prologue.beats ?? [] : []).filter(b => b?.id && (b.steps ?? []).some(x => x.kind !== 'memo'));
    const byId = id => list().find(m => m.id === id) ?? beats().find(b => b.id === id);
    const storySeen = (state.story ??= { seen: {} }).seen ??= {};
    for (const b of beats()) if (b.replaces && !storySeen[b.replaces] && st().fired[b.id] == null) storySeen[b.replaces] = 'prologue';
    const PRO_SLOTS = {
      named: ['intro:named', p => !p?.renamed],
      'guide-done': ['town:intro', p => !!p?.done && !p?.short],
      'firstday-done': ['intro:reward', () => true],
      'next-day': ['data:newday', (p, b) => !b.after || st().fired[b.after] != null || !!storySeen[byId(b.after)?.replaces ?? '']],
      'after-beat': ['storyline:end', (p, b) => p?.id === b.after],
    };
    const proQueue = [];
    for (const [slot, [ev, test]] of Object.entries(PRO_SLOTS)) events.on(ev, p => {
      for (const b of beats()) if (b.slot === slot && st().fired[b.id] == null && !proQueue.includes(b.id) && test(p, b)) proQueue.push(b.id);
    });

    // ---- 이름 (대사 상자) ----
    const names = { player: '{player}', narrator: '' }, colors = { player: '#5C8FD6' };
    for (const v of VILLAGERS ?? []) if (v?.slug) { names[v.slug] = v.name; if (v.color) colors[v.slug] = v.color; }

    // ---- 기록 ----
    for (const ev of Object.keys(R.EVENTS)) events.on(ev, p => {
      st().events[ev] ??= Math.round(min() * 10) / 10;
      questEvent(ev, p ?? {});
    });
    events.on('intro:step', ({ id } = {}) => { if (id && !st().steps.includes(id)) st().steps.push(id); });
    events.on('data:newday', () => { st().day = (st().day ?? 1) + 1; });
    // 예전 저장: 첫날 할 일 진행은 intro 기록에서
    const fd = state.flags?.firstday;
    if (fd?.done && typeof fd.done === 'object') for (const k of Object.keys(fd.done)) if (!st().steps.includes(k)) st().steps.push(k);

    // ---- 퀘스트 ----
    const hud = createQuestHud(ctx);
    const quests = () => st().quests;
    function questStart(qd) {
      if (!qd?.id || quests()[qd.id]) return;
      quests()[qd.id] = { id: qd.id, title: qd.title ?? qd.id, goal: qd.goal ?? null, reward: qd.reward ?? null, got: 0, done: false, at: Math.round(min()) };
      svc().ui?.toast?.(`새 할 일: ${qd.title ?? qd.id}`, '📌');
      events.emit('storyline:quest', { id: qd.id, op: 'start', got: 0, n: qd.goal?.n ?? 1 });
      hud.render(quests());
      checkHave();
    }
    function questDone(id) {
      const Q = quests()[id];
      if (!Q || Q.done) return;
      Q.done = true; Q.doneAt = Math.round(min());
      const rw = Q.reward;
      if (rw?.item) give(rw.item, rw.n ?? 1, true);
      if (rw?.acorns) svc().data?.wallet?.add?.(Number(rw.acorns));
      svc().ui?.toast?.(`할 일 끝: ${Q.title}${rw?.acorns ? ` · 🌰 ${rw.acorns}` : ''}`, '✅');
      events.emit('storyline:quest', { id, op: 'done', got: Q.got, n: Q.goal?.n ?? 1 });
      hud.render(quests());
      svc().data?.save?.save?.();
    }
    function bump(Q, k) {
      Q.got = Math.min(Q.goal?.n ?? 1, (Q.got ?? 0) + k);
      events.emit('storyline:quest', { id: Q.id, op: 'progress', got: Q.got, n: Q.goal?.n ?? 1 });
      if (Q.got >= (Q.goal?.n ?? 1)) questDone(Q.id); else hud.render(quests());
    }
    function questEvent(ev, p) {
      for (const Q of Object.values(quests())) {
        if (Q.done || !Q.goal) continue;
        const k = R.goalHit(Q.goal, ev, p);
        if (k > 0) bump(Q, k);
      }
    }
    function checkHave() {
      for (const Q of Object.values(quests())) {
        if (Q.done || !Q.goal) continue;
        if (Q.goal.type === 'have') { const c = svc().data?.inventory?.count?.(Q.goal.target) ?? 0; if (c !== Q.got) { Q.got = Math.min(c, Q.goal.n ?? 1); if (Q.got >= (Q.goal.n ?? 1)) questDone(Q.id); else hud.render(quests()); } }
        if (Q.goal.type === 'place' && near(Q.goal.target, Q.goal.r ?? 4)) bump(Q, Q.goal.n ?? 1);
      }
    }
    events.on('inventory:changed', checkHave);
    hud.render(quests());

    function give(item, n = 1, quiet = false) {
      const d = svc().data;
      if (!d || !item) return 0;
      const r = d.collect ? d.collect(item, n) : { added: d.inventory?.add?.(item, n) ?? 0 };
      const name = d.items?.get?.(item)?.name ?? item;
      if (!quiet) svc().ui?.toast?.(r.added > 0 ? `${name}${n > 1 ? ` ×${n}` : ''}을(를) 받았어요` : '가방이 꽉 찼어요', r.added > 0 ? '🎁' : '🎒');
      return r.added ?? 0;
    }
    function doEffect(s, quiet) {
      if (s.kind === 'give') {
        if (s.item) give(s.item, Number(s.n) || 1, quiet);
        if (Number(s.acorns) > 0) { svc().data?.wallet?.add?.(Number(s.acorns)); if (!quiet) svc().ui?.toast?.(`도토리 ${s.acorns}개를 받았어요`, '🌰'); }
      } else if (s.kind === 'quest') {
        if (s.op === 'done') questDone(s.quest?.id ?? s.questId); else questStart(s.quest);
      }
    }

    // ---- 자리 ----
    function placeXZ(name) {
      const p = svc().world?.places?.[name];
      if (p?.door) return p.door;
      if (Number.isFinite(p?.x)) return p;
      return null;
    }
    function near(name, r) {
      const a = placeXZ(name), pl = svc().player?.position;
      return !!(a && pl && Math.hypot(pl.x - a.x, pl.z - a.z) <= r);
    }

    // ---- 실행 ----
    let running = null, pendingId = null, wait = 0, acc = 0;
    async function run(ms, { preview = false } = {}) {
      if (running || !ms) return false;
      running = ms.id;
      events.emit('storyline:start', { id: ms.id });
      const parts = R.compile(ms, { names, colors });
      const story = svc().story;
      try {
        for (const part of parts) {
          if (part.type === 'effects') { part.list.forEach(s => doEffect(s)); continue; }
          if (part.type === 'scene') { if (story) await story.play(part.id, { take: part.take }); continue; }
          if (!story) { Object.values(part.effects).flat().concat(part.tail).forEach(s => doEffect(s)); continue; }
          const off = events.on('story:shot', ({ id, shot } = {}) => { if (id === part.scene.id) for (const s of part.effects[shot] ?? []) doEffect(s); });
          await story.preview(part.scene);
          off?.();
          part.tail.forEach(s => doEffect(s));
        }
      } catch (e) { console.error('[storyline] 씬', ms.id, e); }
      if (!preview) { st().fired[ms.id] = Math.round(min() * 10) / 10; svc().data?.save?.save?.(); }
      running = null;
      events.emit('storyline:end', { id: ms.id });
      return true;
    }
    /** 지금 틀어도 되나 (창·대화·장면·이름 정하기·도구·집 안이 아닐 때) */
    const free = () => !running && !svc().ui?.isBlocking?.() && !svc().intro?.naming && !svc().player?.acting && !svc().house?.inside && !svc().story?.playing && !svc().gather?.dive?.active;
    function query() {
      const t = svc().time?.now?.();
      return {
        min: min(), fired: st().fired, seen: id => !!svc().story?.seen?.(id), steps: new Set(st().steps), events: st().events,
        quests: quests(), day: st().day, hour: t?.hourF ?? t?.hour, near, has: id => (svc().data?.inventory?.count?.(id) ?? 0) > 0,
      };
    }

    let S = {
      update(dt) {
        if (!(dt > 0)) return;
        st().playMs += Math.min(dt, 0.25) * 1000;
        if (running) return;
        if (pendingId) {
          if (!free()) return;
          if ((wait -= dt) > 0) return;
          const ms = byId(pendingId); pendingId = null;
          run(ms);
          return;
        }
        if (proQueue.length && free()) { pendingId = proQueue.shift(); wait = START_DELAY; return; }
        if ((acc += dt) < CHECK_EVERY) return;
        acc = 0;
        checkHave();
        if (!free()) return;
        const Q = query();
        const due = list().filter(m => R.isDue(m, Q)).sort((a, b) => (a.at ?? 0) - (b.at ?? 0))[0];
        if (due) { pendingId = due.id; wait = START_DELAY; }
      },
    };
    this._S = S;

    ctx.services.storyline = {
      playMin: min,
      milestones: () => list().map(m => ({ id: m.id, title: m.title, at: m.at, fired: st().fired[m.id] ?? null })),
      prologue: () => beats().map(b => ({ id: b.id, title: b.title, slot: b.slot, replaces: b.replaces, fired: st().fired[b.id] ?? null })),
      /** 마일스톤 바로 틀기 (조건 안 봄). preview 면 발동 기록을 남기지 않는다 */
      run: (id, opts) => run(byId(id), opts),
      quests: () => ({ ...quests() }),
      fired: id => st().fired[id] ?? null,
      reset(id) { if (id) delete st().fired[id]; else { st().fired = {}; st().quests = {}; hud.render(quests()); } },
      debug: () => ({ data, state: st(), running, pendingId }),
    };

    if (previewId) {
      events.once('game:ready', () => {
        const id = previewId, ms = byId(id) ?? data.prologue?.beats?.find(b => b.id === id);
        const go = () => (free() ? run(ms, { preview: true }) : setTimeout(go, 500));
        setTimeout(go, 1500);
      });
    }
    console.info(`[storyline] 마일스톤 ${list().length}개 · 플레이 ${R.fmtMin(min())}`);
  },
  update(dt) { this._S?.update(dt); },
};

/** 오른쪽 위 작은 「📌 할 일」 칸 */
function createQuestHud(ctx) {
  if (!document.querySelector('style[data-storyline]')) {
    const s = document.createElement('style');
    s.dataset.storyline = '';
    s.textContent = `.sl-quests{position:fixed;right:12px;top:calc(12px + env(safe-area-inset-top));z-index:30;max-width:240px;pointer-events:none;font:600 13px/1.35 inherit}
.sl-quests:empty{display:none}
.sl-q{background:rgb(var(--pk-cream-rgb) / .92);color:var(--pk-ink);border-radius:10px;padding:7px 11px;margin-bottom:6px;box-shadow:0 2px 8px rgb(var(--pk-night-rgb) / .29);border-left:1px solid #e0a24a}
.sl-q small{display:block;font-weight:500;opacity:.75}
.sl-q.is-done{border-left-color:#6fa36b;opacity:.0;transition:opacity .6s}
body.story-on .sl-quests{display:none}
@media (max-width:560px){.sl-quests{top:auto;bottom:calc(120px + env(safe-area-inset-bottom));right:8px;max-width:180px;font-size:12px}}`;
    document.head.append(s);
  }
  const root = document.createElement('div');
  root.className = 'sl-quests';
  root.setAttribute('aria-live', 'polite');
  (ctx.uiRoot ?? document.body).append(root);
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return {
    render(qs) {
      const open = Object.values(qs).filter(Q => !Q.done);
      root.innerHTML = open.map(Q => `<div class="sl-q">📌 ${esc(Q.title)}${(Q.goal?.n ?? 1) > 1 || Q.goal ? `<small>${esc(R.GOALS[Q.goal?.type]?.label ?? '')} ${Q.got ?? 0}/${Q.goal?.n ?? 1}</small>` : ''}</div>`).join('');
    },
  };
}
