// 스토리 타임라인 규칙 (DOM·three 없음 — 게임 실행기·스토리 편집기 「⏱ 타임라인」 탭·node 테스트가 같이 쓴다).
// 플레이 시작 후 경과 시간 축 위의 마일스톤(시점 + 발동 조건) → 비주얼 노벨식 씬 스텝 → 컷신 재생기(story)가 트는 장면 객체로 컴파일.
// 데이터 모양: assets/storyline/storyline.json, 설명 docs/notes/story-timeline.md

export const STORYLINE_FILE = 'assets/storyline/storyline.json';

/** 기본 눈금 (분) — 시작 · 5분 · 10분 · 15분 · 30분 · 1시간 · 2시간. 넘는 것이 있으면 EXTRA_TICKS 를 차례로 붙인다 */
export const TICKS = [0, 5, 10, 15, 30, 60, 120];
export const EXTRA_TICKS = [240, 480, 960, 1440, 2880];
export function tickLabel(m) {
  if (m === 0) return '시작';
  if (m < 60) return `${m}분`;
  if (m % 60 === 0) return `${m / 60}시간`;
  return `${Math.floor(m / 60)}시간 ${m % 60}분`;
}
/** 분 → "12분" · "1시간 5분" · "2시간 30분" */
export function fmtMin(m) {
  m = Math.max(0, Math.round(Number(m) * 10) / 10);
  if (m < 60) return `${+m.toFixed(1)}분`;
  const h = Math.floor(m / 60), r = Math.round(m - h * 60);
  return r ? `${h}시간 ${r}분` : `${h}시간`;
}
/** 쓸 눈금: 기본 + 가장 늦은 시점을 덮는 만큼 */
export function ticksFor(maxMin = 0) {
  const t = [...TICKS];
  for (const x of EXTRA_TICKS) { if (t.at(-1) >= maxMin) break; t.push(x); }
  return t;
}
/** 눈금 사이를 같은 너비로 펴는 축: 분 → 0..1 (앞쪽 몇 분이 넓게 보이게) */
export function axisPos(m, ticks = TICKS) {
  const n = ticks.length - 1;
  if (m <= ticks[0]) return 0;
  for (let i = 0; i < n; i++) if (m <= ticks[i + 1]) return (i + (m - ticks[i]) / (ticks[i + 1] - ticks[i])) / n;
  return 1;
}
/** 0..1 → 분 (axisPos 의 거꾸로) */
export function axisMin(u, ticks = TICKS) {
  const n = ticks.length - 1;
  u = Math.max(0, Math.min(1, u)) * n;
  const i = Math.min(n - 1, Math.floor(u));
  return ticks[i] + (u - i) * (ticks[i + 1] - ticks[i]);
}

// ---------- 표 (편집기 고르기 칸 · 검사) ----------

/** 표정: 말풍선 이모티콘 + 몸짓 (모델에 얼굴 표정이 없어 이모티콘·동작으로 보인다) */
export const FACES = {
  normal: { label: '보통', emoji: '🙂' },
  smile: { label: '웃음', emoji: '😊' },
  laugh: { label: '활짝', emoji: '😄', do: 'happy' },
  surprise: { label: '놀람', emoji: '😮' },
  sad: { label: '슬픔', emoji: '😢' },
  angry: { label: '화남', emoji: '😠' },
  shy: { label: '부끄럼', emoji: '😳' },
  think: { label: '고민', emoji: '🤔' },
  love: { label: '반함', emoji: '🥰', do: 'happy' },
  sleepy: { label: '졸림', emoji: '😴' },
  none: { label: '말풍선 없이', emoji: '' },
};

/** 스텝 종류 — group: 편집기 묶음 (말 · 무대 · 일 · 흐름) */
export const STEP_KINDS = {
  say: { label: '대사', icon: '💬', group: 'talk', desc: '누가 · 어떤 표정으로 · 무슨 말을' },
  narrate: { label: '해설', icon: '📜', group: 'talk', desc: '화면 아래 자막 (이름 없음)' },
  choice: { label: '고르기', icon: '🔀', group: 'talk', desc: '플레이어가 답을 고른다 → 갈래' },
  actor: { label: '배우', icon: '🧍', group: 'stage', desc: '등장 · 자리 · 걷기 · 바라보기 · 퇴장' },
  camera: { label: '카메라', icon: '🎥', group: 'stage', desc: '구도 · 대상 · 각도 · 움직임' },
  effect: { label: '연출', icon: '✨', group: 'stage', desc: '화면 전환 · 음악 · 효과음 · 잠깐 멈춤' },
  quest: { label: '퀘스트', icon: '📌', group: 'event', desc: '할 일 주기 · 끝내기' },
  give: { label: '아이템 지급', icon: '🎁', group: 'event', desc: '가방에 아이템 · 도토리' },
  scene: { label: '컷신 재생', icon: '🎬', group: 'flow', desc: '이미 있는 장면(s01…)을 그대로 튼다' },
  jump: { label: '건너뛰기', icon: '↪️', group: 'flow', desc: '다른 스텝으로 (갈래 합치기)' },
  memo: { label: '스토리 메모', icon: '📝', group: 'flow', desc: '게임에는 안 나오는 메모' },
};
export const STEP_GROUPS = { talk: '말', stage: '무대', event: '일', flow: '흐름' };

/** 발동 조건 (마일스톤 when — 모두 맞아야 한다) */
export const CONDITIONS = {
  tutorial: { label: '첫날 할 일 단계를 마친 뒤', arg: 'step' },
  scene: { label: '컷신을 본 뒤', arg: 'scene' },
  milestone: { label: '다른 마일스톤 뒤', arg: 'milestone' },
  quest: { label: '퀘스트를 끝낸 뒤', arg: 'quest' },
  event: { label: '게임 이벤트가 한 번 온 뒤', arg: 'event' },
  day: { label: '플레이 n일째부터', arg: 'n' },
  hour: { label: '게임 시각이 이 사이일 때', arg: 'range' },
  place: { label: '플레이어가 이 자리 가까이', arg: 'place' },
  item: { label: '가방에 이 아이템이 있을 때', arg: 'item' },
};
/** 조건·퀘스트에 쓸 이벤트 (기록해 둘 것만) */
export const EVENTS = {
  'intro:named': '이름을 정함',
  'town:intro': '밤톨 첫 안내 끝',
  'intro:reward': '첫날 할 일 선물 받음',
  'gather:catch': '물고기·곤충을 잡음',
  'museum:changed': '박물관에 기증함',
  'house:enter': '집에 들어감',
  'town:bond': '주민과 이야기함',
  'festival:started': '축제 준비 시작',
  'festival:part': '축제 부품을 찾음',
  'festival:start': '섬 축제 시작',
  'data:newday': '새 날이 밝음',
  'story:end': '컷신이 끝남',
};
/** 퀘스트 목표 */
export const GOALS = {
  catch: { label: '잡기', arg: 'item|category', hint: '아이템 id(fish.crucian) 또는 분류(fish · bug)' },
  donate: { label: '박물관에 기증', arg: 'item|any' },
  have: { label: '가방에 모으기', arg: 'item' },
  talk: { label: '주민에게 말 걸기', arg: 'who' },
  place: { label: '어느 자리로 가기', arg: 'place' },
  event: { label: '이벤트가 오면', arg: 'event' },
};
/** 장면 기준 자리 (story/rules.js PLACES 와 같은 이름 — 편집기가 둘을 합쳐 보여 준다) */
export const PLACE_WORDS = [
  ['dock', ['부두', '선착장', '배']], ['plaza', ['광장', '모닥불']], ['shop', ['상점', '가게', '도토리상점']],
  ['museum', ['박물관']], ['playerHouse', ['내 집', '우리 집', '집 앞']], ['pond', ['연못']],
  ['orchard', ['과수원']], ['waterfall', ['폭포']], ['lighthouse', ['등대']], ['spawn', ['바닷가', '해변', '모래']],
];
/** 시간대 낱말 → 음악 · 시각 조건 */
export const TIME_WORDS = [
  [['새벽'], 'dawn', [3, 6]], [['아침'], 'morning', [6, 11]], [['낮', '점심', '한낮'], 'afternoon', [11, 17]],
  [['해질녘', '노을', '저녁', '석양'], 'evening', [17, 20]], [['밤', '한밤'], 'night', [20, 27]],
];
/** 아이템 낱말 → id (목업 초안용, 자주 쓰는 것) */
export const ITEM_WORDS = [
  [['낚싯대'], 'tool.rod'], [['잠자리채', '채집망', '곤충망'], 'tool.net'], [['삽'], 'tool.shovel'], [['도끼'], 'tool.axe'],
  [['물뿌리개'], 'tool.can'], [['새총'], 'tool.sling'], [['라디오'], 'furn.radio'], [['사과'], 'fruit.apple'],
  [['조개'], 'shell.clam'], [['나무', '목재'], 'mat.wood'],
];

// ---------- 시간 · 발동 ----------

const num = v => Number.isFinite(Number(v)) && v !== '' && v !== null;
/**
 * 마일스톤이 지금 발동할 수 있나 (순수).
 * q = { min: 플레이 분, fired: {id:분}, seen: id=>bool, steps: Set(첫날 단계), events: {이름:분}, quests: {id:{done}},
 *       day: 플레이 n일째(1부터), hour: 게임 시각, near: place=>bool, has: item=>bool }
 */
export function isDue(ms, q) {
  if (!ms || ms.off) return false;
  if (ms.once !== false && q.fired?.[ms.id] != null) return false;
  if (num(ms.at) && q.min < Number(ms.at)) return false;
  return (ms.when ?? []).every(c => condOk(c, q));
}
export function condOk(c, q) {
  switch (c?.kind) {
    case 'tutorial': return !!q.steps?.has?.(c.step);
    case 'scene': return !!q.seen?.(c.scene);
    case 'milestone': return q.fired?.[c.milestone] != null;
    case 'quest': return !!q.quests?.[c.quest]?.done;
    case 'event': return q.events?.[c.event] != null;
    case 'day': return (q.day ?? 1) >= Number(c.n ?? 1);
    case 'hour': { const [a, b] = c.range ?? [0, 29]; const h = q.hour ?? 12, hh = h < 5 ? h + 24 : h; return hh >= a && hh < b; }
    case 'place': return !!q.near?.(c.place, c.r ?? 6);
    case 'item': return !!q.has?.(c.item);
    default: return true;
  }
}
/** 조건 한 줄 글 (편집기·노트) */
export function condText(c, names = {}) {
  const n = k => names[k] ?? k;
  switch (c?.kind) {
    case 'tutorial': return `첫날 할 일 「${n(c.step)}」 뒤`;
    case 'scene': return `컷신 ${n(c.scene)} 본 뒤`;
    case 'milestone': return `마일스톤 「${n(c.milestone)}」 뒤`;
    case 'quest': return `퀘스트 「${n(c.quest)}」 끝낸 뒤`;
    case 'event': return `${EVENTS[c.event] ?? c.event} 뒤`;
    case 'day': return `${c.n ?? 1}일째부터`;
    case 'hour': return `게임 ${(c.range ?? [0, 29])[0]}–${(c.range ?? [0, 29])[1]}시`;
    case 'place': return `${n(c.place)} 가까이`;
    case 'item': return `가방에 ${n(c.item)}`;
    default: return '?';
  }
}

// ---------- 퀘스트 ----------

/** 이벤트 하나가 퀘스트 목표를 몇 개 채우나 (순수) */
export function goalHit(goal, ev, p = {}) {
  const t = goal?.target;
  switch (goal?.type) {
    case 'catch': return ev === 'gather:catch' && (!t || p.id === t || p.category === t) ? Math.max(1, Number(p.n) || 1) : 0;
    case 'donate': return ev === 'museum:changed' && (!t || t === 'any' || p.id === t) ? 1 : 0;
    case 'talk': return ev === 'town:bond' && (!t || p.slug === t) ? 1 : 0;
    case 'event': return ev === t ? 1 : 0;
    default: return 0;
  }
}

// ---------- 컴파일: 스텝 → 컷신 장면 객체 ----------

const DEFAULT_CAM = { size: 'medium', target: 'group', angle: 0, move: 'static' };
const textDur = s => Math.max(2, Math.min(6, 1.4 + String(s ?? '').length * 0.07));

/**
 * 마일스톤 스텝을 실행 단위로 나눈다 (순수).
 * → [{ type: 'cut', scene, effects: { 컷id: [스텝…] }, tail: [스텝…] } | { type: 'scene', id } | { type: 'effects', list }]
 * cut 의 scene 은 story 재생기 장면 모양 (docs/notes/story.md) — story.preview(scene) 로 튼다.
 * names = { slug: 이름 } (대사 상자 이름)
 */
export function compile(ms, { names = {}, colors = {}, place } = {}) {
  const steps = (ms?.steps ?? []).filter(s => s && STEP_KINDS[s.kind]);
  const out = [];
  let shots = [], effects = {}, pend = [], acts = new Map(), fx = {}, cam = { ...DEFAULT_CAM }, autoCam = true, part = 0;
  const shotOf = {};            // 스텝 id → 그 스텝이 보이는(또는 다음에 보이는) 컷 id
  const waitingIds = [];        // 아직 컷이 안 정해진 스텝 id
  const jumps = [];             // [컷, 스텝 id]
  const flush = () => {
    if (pend.length || acts.size || shots.length) {
      if (acts.size || (Object.keys(fx).length && !shots.length)) push({ dur: 1.2 });
      if (shots.length) {
        for (const [shot, to] of jumps) shot.goto = to === 'end' ? 'end' : shotOf[to] ?? 'end';
        for (const s of shots) if (s.choice) for (const o of s.choice.options) o.goto = o._to ? (o._to === 'end' ? 'end' : shotOf[o._to] ?? undefined) : undefined;
        for (const s of shots) for (const o of s.choice?.options ?? []) { delete o._to; if (o.goto === undefined) delete o.goto; }
        const scene = { id: `tl-${ms.id}${part ? `-${part}` : ''}`, version: 1, status: 'draft', title: ms.title ?? ms.id, chapter: '타임라인', trigger: { on: 'manual' }, place: ms.place ?? place ?? 'plaza', once: false, pick: 'A', takes: [{ key: 'A', title: '타임라인 연출', recommended: true, shots }] };
        out.push({ type: 'cut', scene, effects, tail: pend });
      } else if (pend.length) out.push({ type: 'effects', list: pend });
      part++;
    }
    shots = []; effects = {}; pend = []; acts = new Map(); fx = {}; jumps.length = 0; waitingIds.length = 0;
  };
  function push(extra) {
    const id = `k${shots.length + 1}`;
    const shot = { id, dur: 2, cam: { ...cam }, ...fx, ...extra };
    const actors = [...acts.values()];
    if (extra.actors) for (const a of extra.actors) { const i = actors.findIndex(x => x.who === a.who); if (i >= 0) actors[i] = { ...actors[i], ...a }; else actors.push(a); }
    if (actors.length) shot.actors = actors; else delete shot.actors;
    if (pend.length) { effects[id] = pend; pend = []; }
    for (const sid of waitingIds) shotOf[sid] = id;
    waitingIds.length = 0;
    acts = new Map(); fx = {};
    shots.push(shot);
    return shot;
  }
  const actor = (who, patch) => acts.set(who, { ...(acts.get(who) ?? { who }), ...patch });
  for (const s of steps) {
    if (s.id) waitingIds.push(s.id);
    switch (s.kind) {
      case 'memo': break;
      case 'scene': flush(); if (s.scene) out.push({ type: 'scene', id: s.scene, take: s.take || undefined }); break;
      case 'quest': case 'give': pend.push(s); break;
      case 'camera': {
        cam = { size: s.size ?? cam.size, target: s.target ?? cam.target, angle: Number(s.angle ?? 0), move: s.move ?? 'static', height: Number(s.height ?? 0) };
        if (num(s.dist)) cam.dist = Number(s.dist);
        if (s.camPlace) cam.place = s.camPlace;
        autoCam = false;
        break;
      }
      case 'actor': {
        if (!s.who) break;
        const a = {};
        if (Array.isArray(s.at)) a.at = s.at.map(Number);
        if (Array.isArray(s.to)) a.to = s.to.map(Number);
        if (s.do) a.do = s.do;
        if (s.face !== undefined && s.face !== '') a.face = typeof s.face === 'string' && /^-?\d+$/.test(s.face) ? Number(s.face) : s.face;
        if (s.hide) a.hide = true;
        if (s.emote) a.emote = s.emote;
        actor(s.who, a);
        if (s.hold) push({ dur: Number(s.hold) || 1.5 });
        break;
      }
      case 'effect': {
        if (s.transition && s.transition !== 'cut') fx.transition = s.transition;
        if (s.music) fx.music = s.music;
        if (s.sfx) fx.sfx = s.sfx;
        if (num(s.wait) && Number(s.wait) > 0) push({ dur: Number(s.wait) });
        break;
      }
      case 'say': {
        const f = FACES[s.face] ?? FACES.normal;
        const sp = { who: s.who, emote: f.emoji };
        if (f.do) sp.do = f.do;
        if (s.who && s.who !== 'narrator') actor(s.who, sp);
        if (autoCam && s.who && s.who !== 'narrator') cam = { ...cam, target: s.who, size: 'medium' };
        push({ dur: textDur(s.text), wait: true, say: { who: s.who, name: s.name || names[s.who] || s.who, face: s.face ?? 'normal', text: s.text ?? '', ...(colors[s.who] ? { color: colors[s.who] } : {}) } });
        break;
      }
      case 'narrate': push({ dur: textDur(s.text), wait: true, caption: s.text ?? '' }); break;
      case 'choice': {
        const shot = push({ dur: 0.6, say: s.prompt ? { who: s.who ?? 'narrator', name: s.who ? names[s.who] ?? s.who : '', face: 'think', text: s.prompt } : undefined });
        if (!shot.say) delete shot.say;
        shot.choice = { options: (s.options ?? []).slice(0, 4).map(o => ({ emote: o.label || o.emote || '…', _to: o.to || '' })) };
        if (shot.choice.options.length < 2) delete shot.choice;
        break;
      }
      case 'jump': {
        const last = shots.at(-1);
        if (last && s.to) jumps.push([last, s.to]);
        break;
      }
    }
  }
  flush();
  return out;
}

/** 마일스톤 검사 → 문제 글 목록 (편집기 경고 · 테스트) */
export function checkMilestone(ms, { scenes = [], items = null } = {}) {
  const out = [];
  if (!ms?.id || !/^[a-z0-9-]+$/.test(ms.id)) out.push('id 는 영어 소문자·숫자·- 만');
  if (!ms?.title) out.push('제목이 비었어요');
  if (!num(ms?.at) || ms.at < 0) out.push('시점(분)이 없어요');
  const ids = new Set((ms?.steps ?? []).map(s => s.id));
  if (ids.size !== (ms?.steps ?? []).length) out.push('스텝 id 가 겹쳐요');
  for (const s of ms?.steps ?? []) {
    if (!STEP_KINDS[s.kind]) out.push(`모르는 스텝 ${s.kind}`);
    if (s.kind === 'say' && !s.text) out.push(`${s.id}: 대사가 비었어요`);
    if (s.kind === 'scene' && scenes.length && !scenes.includes(s.scene)) out.push(`${s.id}: 없는 컷신 ${s.scene}`);
    if (s.kind === 'give' && s.item && items && !items.has(s.item)) out.push(`${s.id}: 없는 아이템 ${s.item}`);
    if (s.kind === 'jump' && s.to !== 'end' && !ids.has(s.to)) out.push(`${s.id}: 건너뛸 스텝이 없어요`);
    for (const o of s.kind === 'choice' ? s.options ?? [] : []) if (o.to && o.to !== 'end' && !ids.has(o.to)) out.push(`${s.id}: 갈래 스텝 ${o.to} 이 없어요`);
    if (s.kind === 'quest' && !s.quest?.id) out.push(`${s.id}: 퀘스트 id 가 없어요`);
  }
  return out;
}

// ---------- 프롬프트 → 씬 초안 ----------

let seq = 0;
export const newId = (p = 's') => `${p}${Date.now().toString(36).slice(-4)}${(seq++ % 36).toString(36)}`;

/** 목업 초안 (로컬 · Claude 를 못 쓸 때): 낱말로 자리·시간·인물·아이템을 짐작해 스텝을 만든다 */
export function mockDraft(prompt, { cast = [], at = 10 } = {}) {
  const p = String(prompt ?? '');
  const has = ws => ws.some(w => p.includes(w));
  const place = PLACE_WORDS.find(([, ws]) => has(ws))?.[0] ?? 'plaza';
  const time = TIME_WORDS.find(([ws]) => has(ws));
  const found = cast.filter(c => c.slug !== 'player' && p.includes(c.name)).map(c => c.slug);
  const unknown = [...p.matchAll(/([가-힣]{2,3})(?:이|가|는|은|와|과)\s/g)].map(m => m[1]).find(w => !cast.some(c => c.name === w) && !PLACE_WORDS.some(([, ws]) => ws.includes(w)) && !TIME_WORDS.some(([ws]) => ws.includes(w)));
  const who = found[0] ?? cast.find(c => c.slug === 'dubu')?.slug ?? cast[0]?.slug ?? 'bamtol';
  const whoName = cast.find(c => c.slug === who)?.name ?? who;
  const item = ITEM_WORDS.find(([ws]) => has(ws));
  const first = has(['처음', '첫', '등장', '나타']);
  const steps = [];
  const st = (kind, o) => steps.push({ id: newId(), kind, ...o });
  st('memo', { text: `프롬프트: ${p}${unknown ? ` — 「${unknown}」은(는) 섬에 없는 이름이라 ${whoName}(으)로 대신 (편집기에서 바꾸세요)` : ''}` });
  st('effect', { transition: 'fade', music: time?.[1] ?? '' });
  st('camera', { size: 'wide', target: 'place', angle: 0, move: 'push' });
  st('actor', { who: 'player', at: [0, 1.5], face: 0 });
  st('actor', { who, at: first ? [4, -2] : [0, -1.2], to: first ? [0.4, -1] : undefined, do: first ? 'walk' : 'idle', face: 'player' });
  st('effect', { wait: first ? 2.2 : 1.2 });
  st('camera', { size: 'medium', target: who, angle: 20, move: 'static' });
  st('say', { who, face: first ? 'smile' : 'normal', text: first ? `안녕! 너, 새로 온 {player} 맞지? 나는 ${whoName}${/[가-힣]$/.test(whoName) && ((whoName.charCodeAt(whoName.length - 1) - 0xac00) % 28 === 0) ? '야' : '이야'}.` : '{player}, 마침 잘 왔어!' });
  st('say', { who: 'player', face: 'surprise', text: '아, 안녕하세요!' });
  if (item) {
    const name = item[0][0];
    st('say', { who, face: 'laugh', text: `이거 받아. ${name}${/[가-힣]$/.test(name) && ((name.charCodeAt(name.length - 1) - 0xac00) % 28 === 0) ? '는' : '은'} 섬 생활에 꼭 필요하거든.` });
    st('give', { item: item[1], n: 1 });
    st('quest', { op: 'start', quest: { id: `q-${who}-${item[1].split('.')[1]}`, title: `${name}로 첫 시도`, goal: item[1] === 'tool.rod' ? { type: 'catch', target: 'fish', n: 1 } : { type: 'talk', target: who, n: 1 }, reward: { acorns: 300 } } });
    st('say', { who, face: 'smile', text: item[1] === 'tool.rod' ? '물고기 한 마리 잡으면 보여 줘!' : '다 하면 다시 말 걸어 줘!' });
  } else {
    st('say', { who, face: 'smile', text: '앞으로 잘 지내자!' });
  }
  st('choice', { prompt: '뭐라고 대답할까?', options: [{ label: '고마워!' }, { label: '잘 부탁해!' }] });
  st('effect', { transition: 'fade' });
  const when = time ? [{ kind: 'hour', range: time[2] }] : [];
  if (place !== 'plaza') when.push({ kind: 'place', place, r: 8 });
  return { title: p.slice(0, 24) || '새 씬', at, place, when, steps, memo: `목업 초안 — ${p}` };
}

/** Claude(sample)에 보낼 프롬프트 */
export function draftPrompt(prompt, { cast = [], places = {}, items = [], scenes = [] } = {}) {
  return `너는 3D 섬 생활 게임 「포근섬 이야기」의 연출가야. 아래 요청을 게임 씬 하나로 만들어 JSON 하나만 답해 (설명·코드 울타리 없이).

요청: ${prompt}

모양:
{"title": "짧은 제목", "place": "자리 id", "when": [조건…], "memo": "스토리 메모 한두 줄", "steps": [스텝…]}
스텝 kind 와 칸:
- say {who, face, text}  — face: ${Object.keys(FACES).join(' ')}. text 는 한국어 구어체 한두 문장, 플레이어 이름은 {player}, 섬 이름은 {island}.
- narrate {text}
- choice {prompt, options:[{label}]}  (2~3개)
- actor {who, at:[x,z], to:[x,z]?, do: idle|walk|run|happy, face: "player"|"camera"|배우slug|도(0 북·180 남), hide?:true}  — 좌표는 자리에서 떨어진 칸(x 동쪽+, z 남쪽+), 보통 -5~5.
- camera {size: wide|full|group|medium|close|overhead, target: place|group|배우slug, angle: 도(0=남쪽에서), move: static|push|pull|orbit|crane|pan}
- effect {transition?: fade|white, music?: dawn|morning|afternoon|evening|night|stop, sfx?, wait?: 초}
- quest {op: "start", quest: {id: "q-영문", title, goal: {type: catch|donate|have|talk|place|event, target, n}, reward: {item?, n?, acorns?}}}
- give {item: 아이템 id, n} 또는 {acorns: 수}
- memo {text}
조건 when: {kind:"hour", range:[17,20]} · {kind:"place", place, r:8} · {kind:"day", n} · {kind:"tutorial", step: intro|tool|gather|catch|sell|donate|home}
배우 who (slug: 이름): player: 주인공, ${cast.filter(c => c.slug !== 'player').map(c => `${c.slug}: ${c.name}`).join(', ')}. 요청에 없는 이름이 나오면 가장 어울리는 주민으로 바꾸고 memo 에 적어.
자리 id: ${Object.entries(places).map(([k, v]) => `${k}(${v})`).join(', ')}
아이템 id 예: ${items.slice(0, 40).join(', ')}
이미 있는 컷신: ${scenes.slice(0, 30).join(', ')}
처음 등장하는 인물은 멀리서 걸어 들어오게(actor at→to, do walk), 장면 처음엔 effect transition fade 와 camera wide 로 자리를 보여 주고, 대사 사이사이 camera 로 구도를 바꿔. 스텝은 10~20개.`;
}

/** Claude 답 → 초안 (JSON 을 찾아 읽고, 스텝 id 를 붙이고, 모르는 칸을 걸러 낸다) */
export function parseDraft(text) {
  const s = String(text ?? '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('답에 JSON 이 없어요');
  const j = JSON.parse(s.slice(a, b + 1));
  const steps = (Array.isArray(j.steps) ? j.steps : []).filter(x => x && STEP_KINDS[x.kind]).map(x => ({ ...x, id: newId() }));
  if (!steps.length) throw new Error('스텝이 하나도 없어요');
  return { title: String(j.title ?? '새 씬').slice(0, 40), place: j.place, when: Array.isArray(j.when) ? j.when.filter(c => CONDITIONS[c?.kind]) : [], memo: j.memo ?? '', steps };
}
