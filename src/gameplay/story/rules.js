// 스토리 장면 규칙 (DOM·three 없음 — 게임 재생기·시나리오 편집기·node 테스트가 같이 쓴다).
// 장면 파일 모양·트리거·카메라 계산·배우 상태 쌓기·검사. 모양 설명은 docs/notes/story.md '장면 파일'.

/** 장면이 시작되는 때. event = 듣는 이벤트, test(payload, trigger) = 맞는지 */
export const TRIGGERS = {
  // B-04: 이름 정하기 *전* — intro 가 새 게임(이름 없음)의 game:ready 에서 intro:arrive 를 보내고, 장면이 끝나면 이름 정하기 창을 연다
  newgame: { label: '새 게임 (배에서 섬에 도착 — 이름 정하기 전)', event: 'intro:arrive' },
  'firstday-done': { label: '첫날 할 일 끝 (밤톨 선물 뒤)', event: 'intro:reward' },
  after: { label: '다른 장면이 끝난 뒤 바로', event: 'story:end', test: (p, t) => p?.id === t.scene },
  'guide-done': { label: '밤톨 첫 안내 대화가 끝난 뒤 (안내를 짧게 고른 사람은 빼고 — B-09)', event: 'town:intro', test: p => !!p?.done && !p?.short },
  newday: { label: '다른 장면을 본 다음 날', event: 'data:newday' },
  'festival-part': { label: '축제 부품 n개째', event: 'festival:part', test: (p, t) => Number(p?.n) === Number(t.n) },
  'festival-heart': { label: '주민 마음이 처음 열려 축제 이야기를 꺼낼 때 (fest-heart-tutorial — festival/heart.js 가 보내는 festival:heart 의 first, 배우 바꾸기 cast · 자리 x·z = 그 주민)', event: 'festival:heart', test: p => !!p?.first },
  festival: { label: '축제 시작', event: 'festival:start' },
  'event-start': { label: '계절 행사를 처음 할 때 (8차 — trigger.event = EV-01…)', event: 'events:start', test: (p, t) => p?.id === t.event && !!p?.first },
  'move-in': { label: '새 주민이 이사 온 날 저녁 (10차 — trigger.slug = 주민, town/moving.js 가 보내는 town:welcome)', event: 'town:welcome', test: (p, t) => !!t.slug && p?.slug === t.slug },
  'night-first': { label: '밤 가게에 처음 들어갈 때 (M12 — trigger.kind = moonshop · tent, night 가 문 앞에서 보내는 night:first)', event: 'night:first', test: (p, t) => !!t.kind && p?.kind === t.kind },
  'rating-five': { label: '섬 평가 별 다섯을 처음 받았을 때 (M14 — rating 이 보내는 rating:stars 의 first5)', event: 'rating:stars', test: p => !!p?.first5 },
  'song-first': { label: '저녁 광장 주민 노래를 처음 들을 때 (M15 — town/song.js 가 보내는 town:song 의 first, 자리 x·z = 두 주민 가운데)', event: 'town:song', test: p => !!p?.first },
  'tour-first': { label: '무인도에 처음 도착했을 때 (P35 — tour 가 보내는 tour:arrive 의 first)', event: 'tour:arrive', test: p => !!p?.first },
  'meteor-first': { label: '처음 유성우가 떨어질 때 (M13 — daily 가 보내는 daily:meteor 의 first)', event: 'daily:meteor', test: p => !!p?.first },
  'contest-first': { label: '계절 대회에 처음 나갈 때 (M18-P3 — contest 가 접수하며 보내는 contest:enter 의 first, 자리 x·z = 접수 탁자 앞)', event: 'contest:enter', test: p => !!p?.first },
  'peddler-first': { label: '방문 행상 수레에 처음 다가갈 때 (M13 — daily 가 보내는 daily:peddler 의 first)', event: 'daily:peddler', test: p => !!p?.first },
  'meteor-big': { label: '큰 유성우 밤 별똥별이 처음 떨어질 때 (M18-P2 — daily 가 보내는 daily:meteor 의 bigFirst)', event: 'daily:meteor', test: p => !!p?.bigFirst },
  'special-day': { label: '그날만 날씨를 처음 맞을 때 (M18-P2 — trigger.kind = monsoon · first-snow, daily 가 보내는 daily:special 의 first)', event: 'daily:special', test: (p, t) => !!t.kind && p?.kind === t.kind && !!p?.first },
  'bond-tier': { label: '주민과 친밀도 단계가 오를 때 (M19-P2 — trigger.slug = 주민, trigger.tier = friend · close, town/talk.js 가 보내는 town:bond — 이미 그 단계면 다음에 말할 때 하루 하나)', event: 'town:bond', test: (p, t) => !!t.slug && p?.slug === t.slug && tierReached(p?.tier, t.tier) },
  'pair-makeup': { label: '짝 화해 저녁 (M19-P3 — town/pairs.js 가 보내는 town:pair 의 makeup, 자리 x·z · 배우 바꾸기 cast · 글 자리 {a} {b} {ab})', event: 'town:pair', test: p => !!p?.makeup },
  lighthouse: { label: '등대 다시 켜기 (M19-P4 — trigger.kind = start · path · stairs · lens · lantern · night · lit · morning · 서쪽 등대 keeper(s66 등대지기 첫 만남) · lit-keeper(s67), lighthouse 가 보내는 lighthouse:scene)', event: 'lighthouse:scene', test: (p, t) => !!t.kind && p?.kind === t.kind },
  'boat-meet': { label: '섬 동쪽 끝 어선 부두에 처음 다가갈 때 (east-fishboat — boat 가 보내는 boat:meet 의 first, 자리 x·z = 부두 앞)', event: 'boat:meet', test: p => !!p?.first },
  'boat-sail': { label: '어선을 타고 먼바다에 처음 나갔을 때 (east-fishboat — boat 가 보내는 boat:sail 의 first, 자리 x·z = 갑판)', event: 'boat:sail', test: p => !!p?.first },
  'visit-first': { label: '친구 섬에 처음 구경 갔을 때 (M21-P4 — visit/guestbook.js 가 보내는 visit:arrive-seen 의 first, 자리 x·z = 내린 자리)', event: 'visit:arrive-seen', test: p => !!p?.first },
  'visit-stamp': { label: '친구 섬 방명록에 처음 도장을 찍을 때 (M21-P4 — visit:stamp 의 first, 자리 x·z = 받침 앞)', event: 'visit:stamp', test: p => !!p?.first },
  'visit-letter': { label: '친구 섬 편지를 처음 받았을 때 (M21-P4 — 우편함에 넣으며 보내는 visit:letter 의 first)', event: 'visit:letter', test: p => !!p?.first },
  'keepsake-first': { label: '주민만의 선물을 처음 받았을 때 (fest-bond-gifts — town/keepsake.js 가 보내는 town:keepsake 의 first, 배우 바꾸기 cast · 자리 x·z = 그 주민)', event: 'town:keepsake', test: p => !!p?.first },
  'home-grow': { label: '집 넓히기 안내 (home-housing — trigger.kind = hint · built · upstairs, house 가 보내는 house:tutorial)', event: 'house:tutorial', test: (p, t) => !!t.kind && p?.kind === t.kind },
  farm: { label: '텃밭과 부엌 (M22 — trigger.kind = open 텃밭이 처음 열린 날 · harvest 첫 수확 · treat 처음 요리 대접, farm 이 보내는 farm:story)', event: 'farm:story', test: (p, t) => !!t.kind && p?.kind === t.kind },
  manual: { label: '직접 부를 때만 (story.play)', event: null },
};
/** bond-tier 트리거의 tier (rules.json town.tiers 의 이름 — 사연 ① 친구 · ② 단짝) */
export const BOND_TIERS = { friend: '친구가 되는 날 (사연 ①)', close: '단짝이 되는 날 (사연 ②)' };
const TIER_ORDER = ['new', 'known', 'friend', 'close', 'best'];
/** 지금 단계 have 가 want 단계 이상인가 */
export function tierReached(have, want) {
  const a = TIER_ORDER.indexOf(have), b = TIER_ORDER.indexOf(want);
  return a >= 0 && b >= 0 && a >= b;
}
/**
 * M19-P2 사연 장면 고르기 (town:bond 로 scenesFor 가 고른 ids 중에서).
 * payload = { slug, tier, up } — up = 방금 오른 단계(그 단계 장면만, 날 제한 없음), 없으면 이미 그 단계인 저장의 따라잡기:
 * 하루 하나(lastDay === today 면 없음), 낮은 단계부터. 이미 줄 선 사연이 있으면 따라잡기는 쉰다.
 * → 줄 세울 id 목록 (0~1개)
 */
export function bondPick(ids, payload, byId, { lastDay = null, today = null, queued = [] } = {}) {
  const bonds = ids.map(id => byId(id)).filter(sc => sc?.trigger?.on === 'bond-tier');
  if (payload?.up) return bonds.filter(sc => sc.trigger.tier === payload.up).slice(0, 1).map(sc => sc.id);
  if (today != null && lastDay === today) return [];
  if (queued.some(id => byId(id)?.trigger?.on === 'bond-tier')) return [];
  bonds.sort((a, b) => TIER_ORDER.indexOf(a.trigger.tier) - TIER_ORDER.indexOf(b.trigger.tier));
  return bonds.slice(0, 1).map(sc => sc.id);
}
export const TRIGGER_KINDS = Object.keys(TRIGGERS);
/** night-first 트리거의 kind (밤 가게 둘) */
export const NIGHT_KINDS = { moonshop: '달빛 가게 (22–3시)', tent: '새벽 천막 (3–5시)' };
/** special-day 트리거의 kind (M18-P2 그날만 날씨 — 날짜 규칙 src/sky/special.js) */
/** home-grow 트리거의 kind (home-housing 집 넓히기 안내) */
export const HOME_GROW_KINDS = { hint: '밤톨이 집을 넓힐 수 있다고 먼저 알려 줄 때 (s79)', built: '처음 넓힌 집이 다 지어진 아침 (s80)', upstairs: '계단으로 2층에 처음 올라갔을 때 (s81 — 집을 나온 뒤 튼다)' };
/** farm 트리거의 kind (M22 텃밭과 부엌) */
export const FARM_KINDS = { open: '텃밭 터가 처음 열린 날 (s82)', harvest: '처음 채소를 거뒀을 때 (s83)', treat: '처음 요리를 주민에게 대접했을 때 (s84, 자리 x·z = 그 주민)' };
export const SPECIAL_KINDS = { monsoon: '장마 하루 (6월 셋째 수요일)', 'first-snow': '첫눈 하루 (12월 첫째 토요일, 눈이 오기 시작할 때)' };
Object.assign(NIGHT_KINDS, { foxshop: '여우 상인 가게 (오는 밤 20–5시, P54)', oddtent: '이상한 천막 (오는 밤 21–5시, P54)', fortune: '운세 부스 (20–3시, P54)' });

/** 장면 기준 자리 = world.places 의 이름 (건물은 문 앞) */
export const PLACES = { home: '트리거 주민 집 앞 (사연 장면 — vars.slug, 문 앞)', event: '트리거가 알려 준 자리 (부스 등, 없으면 광장)', dock: '선착장', spawn: '선착장 앞', plaza: '광장', shop: '도토리상점 앞', museum: '박물관 앞', playerHouse: '내 집 앞', pond: '연못', orchard: '과수원', waterfall: '폭포', lighthouse: '옛 등대 앞 (M19-P4)' };
export const MOTIONS = { idle: '서 있기', walk: '걷기', run: '달리기', happy: '기뻐하기' };
/** 카메라 크기: dist = 대상까지 거리(칸), pitch = 내려다보는 각도(도), lift = 바라보는 높이 */
export const CAM_SIZES = {
  wide: { label: '멀리 (풍경)', dist: 15, pitch: 30, lift: 0.5 },
  full: { label: '온몸', dist: 7.5, pitch: 17, lift: 0.55 },
  group: { label: '여럿 한 화면', dist: 7.8, pitch: 14, lift: 0.6 },
  medium: { label: '허리 위', dist: 4.6, pitch: 11, lift: 0.7 },
  close: { label: '얼굴 가까이', dist: 2.6, pitch: 7, lift: 0.8 },
  overhead: { label: '하늘에서', dist: 22, pitch: 62, lift: 0 },
};
export const CAM_MOVES = {
  static: '고정',
  push: '다가가기',
  pull: '물러나기',
  orbit: '옆으로 돌기',
  crane: '위로 올라가기',
  pan: '앞 컷에서 이어 옮기기',
};
export const TRANSITIONS = { cut: '바로 넘기기', fade: '검게 어두워졌다 밝아지기', white: '하얗게 번쩍 (사진)' };
export const MUSIC = { '': '그대로', auto: '시각 따라 (자동)', stop: '끄기', dawn: '새벽', morning: '아침', afternoon: '낮', evening: '저녁', night: '밤', shop: '상점', museum: '박물관', indoor: '집 안' };
/** 이모티콘 고르기 판 (Z5 가 이모티콘 대화 팔레트를 정하면 그것으로 바꾼다 — docs/notes/story.md) */
export const EMOTES = ['👋', '😊', '😄', '🥹', '😢', '😮', '❓', '❗', '💡', '❤️', '✨', '🎉', '👍', '🙌', '💪', '🙏', '😴', '🎵', '🏝️', '🌰', '📋', '🎁', '🏮', '🎆', '🥁', '🎺', '🚩', '⛺', '🔔', '🧩', '📷', '📸', '✌️', '🌅', '🌙', '🏠', '⛵', '🐟', '🦋', '🌸', '👏', '🔨', '💃', '3️⃣', '2️⃣', '1️⃣', '⏲️', '📅', '🍰', '✉️'];
/**
 * B-07: Z5 섬 이모티콘 id (assets/emotes/emotes.json key → 대신 보일 글자). 장면 emote 칸에 'wave' 나 'wave smile' 처럼 id 를 쓰면
 * 게임은 Z5 그림(emote.token)으로, 편집기는 이 글자로 보여 준다. 예전 글자 이모티콘('👋')도 그대로 돈다. 표는 tests/story 가 emotes.json 과 맞춰 본다.
 */
export const EMOTE_IDS = { wave: '👋', deal: '🤝', good: '👍', cheer: '🙌', heart: '💛', grin: '😄', smile: '🙂', love: '🥰', sad: '😢', wow: '😮', yum: '😋', party: '🎉', shout: '📢', run: '🏃', music: '🎵', sleep: '😴', gift: '🎁', fruit: '🍎', fish: '🐟', bug: '🦋', flower: '🌷', sun: '☀️', rain: '☔', moon: '🌙', rainbow: '🌈', maple: '🍁', ask: '❓', think: '🤔', look: '👀', wait: '⏳', bubble: '💭', bang: '❗', sweat: '💦', dots: '…', zz: '💤', sparkle: '✨' };
/** emote 칸 → Z5 낱말 목록 (모두 id·'item:<id>' 일 때만) | null (글자 이모티콘·글 선택지) */
export function emoteTokens(s, known = EMOTE_IDS) {
  if (typeof s !== 'string' || !s.trim()) return null;
  const t = s.trim().split(/\s+/);
  return t.every(k => k.startsWith('item:') || Object.hasOwn(known, k)) ? t : null;
}
/** emote 칸 → 글자로 (편집기 미리 보기·목소리용) */
export const emoteText = s => emoteTokens(s)?.map(k => EMOTE_IDS[k] ?? '🎁').join('') ?? (s ?? '');
export const STATUSES = { draft: '초안', review: '검수 중', approved: '확정' };

export const CAM_TARGETS_SPECIAL = { place: '기준 자리', group: '모인 배우 가운데' };

const num = v => Number.isFinite(v);
const clamp01 = v => Math.max(0, Math.min(1, v));
export const ease = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
const rad = d => (d * Math.PI) / 180;
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- 연출안 ----------

/** 장면에서 재생할 연출안 (key 가 없거나 틀리면 pick → 추천 → 첫 번째) */
export function takeOf(scene, key) {
  const takes = scene?.takes ?? [];
  return takes.find(t => t.key === key) ?? takes.find(t => t.key === scene?.pick) ?? takes.find(t => t.recommended) ?? takes[0] ?? null;
}

/** 컷 id → 순번 */
export const shotIndex = (take, id) => (take?.shots ?? []).findIndex(s => s.id === id);

// ---------- 배우 ----------

/**
 * 컷 i 가 시작될 때 배우들 상태 (앞 컷들의 at·to·hide 를 쌓는다).
 * → { 배우: { at:[dx,dz], face, do, hidden } } — at 은 기준 자리에서 떨어진 칸 (x 동쪽+, z 남쪽+)
 */
export function castAt(take, i) {
  const cast = {};
  const shots = take?.shots ?? [];
  for (let k = 0; k < Math.min(i, shots.length); k++) {
    for (const a of shots[k].actors ?? []) {
      const c = (cast[a.who] ??= { at: [0, 0], face: null, do: 'idle', hidden: false });
      if (a.at) c.at = [...a.at];
      if (a.to) c.at = [...a.to];
      if (a.face != null) c.face = a.face;
      c.do = a.to || a.do === 'happy' ? 'idle' : (a.do ?? c.do);
      c.hidden = !!a.hide;
    }
  }
  return cast;
}

/** 컷 하나 동안 배우 자리 (u = 0~1). 걷기·달리기는 to 까지 일정한 빠르기로 간다 */
export const WALK_SPEED = { walk: 2.1, run: 4.2 };
export function actorPosAt(start, a, dur, u) {
  const from = a.at ?? start ?? [0, 0];
  if (!a.to) return from;
  const d = Math.hypot(a.to[0] - from[0], a.to[1] - from[1]);
  const speed = WALK_SPEED[a.do] ?? WALK_SPEED.walk;
  const need = d / speed;
  const k = need <= 0 ? 1 : clamp01((u * dur) / Math.max(need, 0.001));
  if (k >= 1) return [a.to[0], a.to[1]];        // 도착은 to 그대로 (lerp 끝값은 소수 오차로 to 와 달라 재생기가 도착을 못 알아챘다)
  return [lerp(from[0], a.to[0], k), lerp(from[1], a.to[1], k)];
}

/** 장면에 나오는 배우 slug 목록 (연출안 모두) */
export function castOf(scene) {
  const s = new Set();
  for (const t of scene?.takes ?? []) for (const sh of t.shots ?? []) for (const a of sh.actors ?? []) s.add(a.who);
  return [...s];
}

// ---------- 카메라 ----------

/**
 * 카메라 자리. cam = { size, target, angle(도, 0 = 대상 남쪽에서 북쪽을 봄 — 게임 기본 카메라와 같은 쪽), height(칸), dist(칸, 없으면 크기 기본값), move },
 * target = 대상 자리 {x, y, z}, u = 컷 안 진행 0~1. → { pos, look }
 */
export function cameraAt(cam = {}, target = { x: 0, y: 0, z: 0 }, u = 0) {
  const S = CAM_SIZES[cam.size] ?? CAM_SIZES.full;
  const e = ease(u);
  let dist = cam.dist > 0 ? cam.dist : S.dist, pitch = S.pitch, yaw = cam.angle ?? 0;
  if (cam.move === 'push') dist *= lerp(1.15, 0.85, e);
  if (cam.move === 'pull') dist *= lerp(0.85, 1.2, e);
  if (cam.move === 'orbit') yaw += lerp(-14, 14, e);
  if (cam.move === 'crane') pitch += lerp(-4, 16, e);
  const p = rad(Math.max(2, Math.min(85, pitch))), y = rad(yaw);
  const look = { x: target.x, y: (target.y ?? 0) + S.lift + (cam.height ?? 0), z: target.z };
  const pos = {
    x: look.x + Math.sin(y) * Math.cos(p) * dist,
    y: look.y + Math.sin(p) * dist,
    z: look.z + Math.cos(y) * Math.cos(p) * dist,
  };
  return { pos, look };
}

/**
 * 카메라가 건물·부스 같은 물체 안에 들어가면 대상 쪽으로 당겨 그 물체 앞에 세운다 (QA-01: 광장 남쪽 집 안에서 찍힘).
 * c = { pos, look }, obstacles = [{ x, z, r, h }] (바닥 원 · 높이). 카메라가 물체보다 높으면 그대로.
 * 고친 { pos, look } 를 돌려준다 (안 고쳤으면 c 그대로).
 */
export function clearCam(c, obstacles = [], { pad = 0.35, minFrac = 0.35 } = {}) {
  const dx = c.pos.x - c.look.x, dy = c.pos.y - c.look.y, dz = c.pos.z - c.look.z;
  const L2 = dx * dx + dz * dz;
  if (L2 < 1e-6) return c;
  let k = 1;
  for (const o of obstacles) {
    const R = o.r + pad;
    if (Math.hypot(c.pos.x - o.x, c.pos.z - o.z) >= R) continue;          // 카메라가 원 밖이면 상관없다 (사이를 가리는 건 가림 투명이 비친다)
    // 대상 → 카메라 선이 원에 들어가는 곳 t (0~1)
    const fx = c.look.x - o.x, fz = c.look.z - o.z;
    const b = fx * dx + fz * dz, cc = fx * fx + fz * fz - R * R;
    const disc = b * b - L2 * cc;
    if (cc <= 0) continue;                                                   // 대상이 원 안 = 대상이 그 물체 곁에 붙어 선 것 → 건드리지 않는다
    const t = (-b - Math.sqrt(Math.max(0, disc))) / L2;
    if (c.look.y + dy * t > (o.h ?? 3) + 0.2) continue;                     // 그 자리에서 카메라 높이가 물체 위
    k = Math.min(k, Math.max(minFrac, t));
  }
  if (k >= 1) return c;
  return { pos: { x: c.look.x + dx * k, y: c.look.y + dy * k, z: c.look.z + dz * k }, look: c.look };
}

/**
 * B-10: 카메라를 둥근 자리(축제 광장 places.festival — 둘레 R+0.6 밖엔 나무가 그대로) 안에 둔다.
 * 대상이 원 안인데 카메라가 원 밖이면, 대상 → 카메라 수평선을 원 가장자리까지 줄이고 줄인 만큼 위로 올려 대상까지 거리를 지킨다
 * (그래서 화면에 담기는 크기는 같고 더 내려다본다 — 나무 너머가 아니라 광장 안에서 찍힌다). 내려다보는 각은 maxPitch 도까지.
 * c = { pos, look }, area = { x, z, r } | null → 고친 { pos, look } (안 고쳤으면 c 그대로)
 */
export function fitInCircle(c, area, { maxPitch = 60 } = {}) {
  if (!area || !(area.r > 0)) return c;
  const dx = c.pos.x - c.look.x, dz = c.pos.z - c.look.z, dy = c.pos.y - c.look.y;
  const h0 = Math.hypot(dx, dz);
  if (h0 < 1e-6) return c;
  const fx = c.look.x - area.x, fz = c.look.z - area.z;
  const cc = fx * fx + fz * fz - area.r * area.r;
  if (cc >= 0) return c;                                                     // 대상이 원 밖이면 상관없다
  if (Math.hypot(c.pos.x - area.x, c.pos.z - area.z) <= area.r) return c;   // 카메라가 이미 원 안
  // 대상 → 카메라 수평선이 원을 나가는 곳 t (0~1): |f + t·d|² = r²
  const L2 = h0 * h0, b = fx * dx + fz * dz;
  const t = (-b + Math.sqrt(b * b - L2 * cc)) / L2;
  const h = h0 * Math.max(0, Math.min(1, t));
  const d3 = Math.hypot(h0, dy);
  let y = Math.sqrt(Math.max(0, d3 * d3 - h * h));
  y = Math.min(y, h * Math.tan(rad(maxPitch)));
  y = Math.max(y, dy);                                                       // 원래보다 낮아지지는 않는다
  const k = h / h0;
  return { pos: { x: c.look.x + dx * k, y: c.look.y + y, z: c.look.z + dz * k }, look: c.look };
}

/** 두 카메라 사이 (pan 이동) */
export function blendCam(a, b, t) {
  const e = ease(t), mix = (p, q) => ({ x: lerp(p.x, q.x, e), y: lerp(p.y, q.y, e), z: lerp(p.z, q.z, e) });
  return { pos: mix(a.pos, b.pos), look: mix(a.look, b.look) };
}

/** 카메라 대상 → 기준 자리에서 떨어진 칸 [dx, dz] (배우 자리표 cast 를 쓴다) */
export function targetOffset(target, cast) {
  if (Array.isArray(target)) return target;
  if (!target || target === 'place') return [0, 0];
  if (target === 'group') {
    const pts = Object.values(cast).filter(c => !c.hidden).map(c => c.at);
    if (!pts.length) return [0, 0];
    return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  }
  return cast[target]?.at ?? [0, 0];
}

/**
 * 편집기 스케치용 투영: 카메라에서 본 화면 좌표 (0~1, y 아래로). fov = 세로 시야각(도, 게임 32).
 * → { x, y, depth } | null (카메라 뒤)
 */
export function project(camPos, look, pt, aspect = 16 / 9, fov = 32) {
  const f = norm(sub(look, camPos));
  const r = norm(cross(f, { x: 0, y: 1, z: 0 }));
  const up = cross(r, f);
  const d = sub(pt, camPos);
  const z = dot(d, f);
  if (z < 0.1) return null;
  const t = Math.tan(rad(fov) / 2);
  return { x: 0.5 + (dot(d, r) / (z * t * aspect)) / 2, y: 0.5 - (dot(d, up) / (z * t)) / 2, depth: z };
}
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = a => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

// ---------- 글 자리 ----------

/** '{part.emoji}'·'{n}' 같은 자리를 트리거 내용으로 채운다 ({player}·{island} 는 intro.fill 이 먼저 채운다) */
export function fillTokens(text, vars = {}) {
  return String(text ?? '').replace(/\{([\w.]+)\}/g, (m, k) => {
    const v = k.split('.').reduce((o, p) => (o == null ? o : o[p]), vars);
    return v == null || v === '' ? m : String(v);
  });
}

/** 장면 길이 (초, 선택지·탭 기다림 빼고, 갈래 없이 처음부터 끝까지) */
export const takeLength = take => (take?.shots ?? []).reduce((s, sh) => s + (num(sh.dur) ? sh.dur : 0), 0);

// ---------- 트리거 ----------

/** 이벤트 하나에 맞는 장면 id 들 (순서 = 타임라인). seen = 이미 본 장면 { id: dayKey } */
export function scenesFor(event, payload, scenes, seen = {}) {
  const out = [];
  for (const sc of scenes) {
    const t = sc.trigger ?? {}, def = TRIGGERS[t.on];
    if (!def || def.event !== event) continue;
    if (sc.once !== false && seen[sc.id]) continue;
    if (t.on === 'newday' && !seen[t.scene]) continue;
    if (def.test && !def.test(payload, t)) continue;
    out.push(sc.id);
  }
  return out;
}

// ---------- 검사 ----------

/** 장면 파일 하나 검사 → 오류 글 목록 (빈 배열 = 괜찮음). cast = 쓸 수 있는 배우 slug 목록 (없으면 안 봄) */
export function validateScene(sc, { cast = null, ids = null } = {}) {
  const err = [];
  const at = p => `${sc?.id ?? '?'}: ${p}`;
  if (!sc || typeof sc !== 'object') return ['장면이 객체가 아니에요'];
  if (!/^s\d{2}-[a-z0-9-]+$/.test(sc.id ?? '')) err.push(at(`id 모양 's01-이름' 이 아니에요 (${sc.id})`));
  if (!num(sc.version) || sc.version < 1) err.push(at('version 이 1 이상 숫자가 아니에요'));
  if (!STATUSES[sc.status]) err.push(at(`status ${sc.status}`));
  if (!sc.title) err.push(at('title 이 없어요'));
  const t = sc.trigger;
  if (!t || !TRIGGERS[t.on]) err.push(at(`trigger.on ${t?.on}`));
  else {
    if ((t.on === 'after' || t.on === 'newday') && !t.scene) err.push(at(`trigger ${t.on} 에 scene 이 없어요`));
    if ((t.on === 'after' || t.on === 'newday') && ids && !ids.includes(t.scene)) err.push(at(`trigger.scene ${t.scene} 장면이 없어요`));
    if (t.on === 'festival-part' && !(Number.isInteger(t.n) && t.n >= 1 && t.n <= 5)) err.push(at('festival-part 의 n 은 1~5'));
    if (t.on === 'event-start' && !/^EV-0[1-4]$/.test(t.event ?? '')) err.push(at('event-start 의 event 는 EV-01~04'));
    if (t.on === 'move-in' && !/^[a-z][a-z0-9-]*$/.test(t.slug ?? '')) err.push(at('move-in 의 slug 는 주민 slug'));
    if (t.on === 'night-first' && !NIGHT_KINDS[t.kind]) err.push(at(`night-first 의 kind 는 ${Object.keys(NIGHT_KINDS).join(' · ')}`));
    if (t.on === 'farm' && !FARM_KINDS[t.kind]) err.push(at(`farm 의 kind 는 ${Object.keys(FARM_KINDS).join(' · ')}`));
    if (t.on === 'home-grow' && !HOME_GROW_KINDS[t.kind]) err.push(at(`home-grow 의 kind 는 ${Object.keys(HOME_GROW_KINDS).join(' · ')}`));
    if (t.on === 'special-day' && !SPECIAL_KINDS[t.kind]) err.push(at(`special-day 의 kind 는 ${Object.keys(SPECIAL_KINDS).join(' · ')}`));
    if (t.on === 'bond-tier' && !/^[a-z][a-z0-9-]*$/.test(t.slug ?? '')) err.push(at('bond-tier 의 slug 는 주민 slug'));
    if (t.on === 'bond-tier' && !BOND_TIERS[t.tier]) err.push(at(`bond-tier 의 tier 는 ${Object.keys(BOND_TIERS).join(' · ')}`));
  }
  if (!PLACES[sc.place]) err.push(at(`place ${sc.place}`));
  const takes = sc.takes ?? [];
  if (takes.length < 1 || takes.length > 4) err.push(at(`연출안은 1~4개 (${takes.length})`));
  const keys = takes.map(x => x.key);
  if (new Set(keys).size !== keys.length) err.push(at('연출안 key 가 겹쳐요'));
  if (takes.filter(x => x.recommended).length !== 1) err.push(at('추천 연출안은 하나여야 해요'));
  if (!keys.includes(sc.pick)) err.push(at(`pick ${sc.pick} 연출안이 없어요`));
  for (const tk of takes) {
    const tp = p => at(`${tk.key}: ${p}`);
    if (!/^[A-Z]$/.test(tk.key ?? '')) err.push(tp('key 는 A~Z 한 글자'));
    if (tk.place != null && !PLACES[tk.place]) err.push(tp(`place ${tk.place}`));
    if (!tk.title) err.push(tp('title 이 없어요'));
    const shots = tk.shots ?? [];
    const sid = shots.map(s => s.id);
    if (new Set(sid).size !== sid.length) err.push(tp('컷 id 가 겹쳐요'));
    for (const s of shots) {
      const sp = p => tp(`${s.id}: ${p}`);
      if (!s.id) err.push(tp('id 없는 컷'));
      if (!(num(s.dur) && s.dur > 0 && s.dur <= 30)) err.push(sp('dur 는 0~30초'));
      if (s.cam) {
        if (!CAM_SIZES[s.cam.size]) err.push(sp(`cam.size ${s.cam.size}`));
        if (s.cam.move && !CAM_MOVES[s.cam.move]) err.push(sp(`cam.move ${s.cam.move}`));
        if (s.cam.dist != null && !(num(s.cam.dist) && s.cam.dist >= 1 && s.cam.dist <= 40)) err.push(sp('cam.dist 는 1~40칸'));
        if (s.cam.place != null && !PLACES[s.cam.place]) err.push(sp(`cam.place ${s.cam.place}`));
        const tg = s.cam.target;
        if (tg != null && !Array.isArray(tg) && !CAM_TARGETS_SPECIAL[tg] && cast && !cast.includes(tg)) err.push(sp(`cam.target ${tg}`));
      } else err.push(sp('cam 이 없어요'));
      if (s.transition && !TRANSITIONS[s.transition]) err.push(sp(`transition ${s.transition}`));
      if (s.music != null && !(s.music in MUSIC)) err.push(sp(`music ${s.music}`));
      for (const a of s.actors ?? []) {
        if (cast && !cast.includes(a.who) && !a.optional) err.push(sp(`없는 배우 ${a.who}`));
        if (a.do && !MOTIONS[a.do]) err.push(sp(`${a.who}.do ${a.do}`));
        for (const k of ['at', 'to']) if (a[k] != null && !(Array.isArray(a[k]) && a[k].length === 2 && a[k].every(num))) err.push(sp(`${a.who}.${k} 는 [x, z]`));
        if (a.emote != null && typeof a.emote !== 'string') err.push(sp(`${a.who}.emote 는 글자`));
        if (a.text != null && typeof a.text !== 'string') err.push(sp(`${a.who}.text 는 글자`));
        if (a.face != null && !(num(a.face) || typeof a.face === 'string' || (Array.isArray(a.face) && a.face.length === 2))) err.push(sp(`${a.who}.face`));
      }
      if (s.choice) {
        const opts = s.choice.options ?? [];
        if (opts.length < 2 || opts.length > 4) err.push(sp('선택지는 2~4개'));
        for (const o of opts) {
          if (!o.emote) err.push(sp('선택지에 emote 가 없어요'));
          if (o.goto && !sid.includes(o.goto)) err.push(sp(`선택지 goto ${o.goto} 컷이 없어요`));
        }
      }
      if (s.goto && !sid.includes(s.goto) && s.goto !== 'end') err.push(sp(`goto ${s.goto} 컷이 없어요`));
    }
  }
  return err;
}

/** 타임라인 index.json 검사 → 오류 글 목록 */
export function validateIndex(index, sceneIds) {
  const err = [];
  const listed = (index?.timeline ?? []).filter(r => r.scene).map(r => r.scene);
  for (const id of listed) if (!sceneIds.includes(id)) err.push(`index: 없는 장면 ${id}`);
  for (const id of sceneIds) if (!listed.includes(id)) err.push(`index: 타임라인에 없는 장면 ${id}`);
  if (new Set(listed).size !== listed.length) err.push('index: 장면이 두 번 나와요');
  for (const r of index?.timeline ?? []) if (!r.scene && !(r.fixed && r.title)) err.push(`index: 줄 모양 ${JSON.stringify(r)}`);
  return err;
}

// ---------- 배우 바꾸기 (M19-P3) ----------

/** 연출안의 배우를 바꿔 끼운다 (map = { 파일 속 slug: 실제 slug }) — 짝 화해 s53 처럼 한 장면을 여러 짝이 돌려 쓸 때. 배우·face·cam.target 글자를 바꾼다 */
export function recastTake(take, map) {
  if (!take || !map || typeof map !== 'object' || !Object.keys(map).length) return take;
  const m = v => (typeof v === 'string' && Object.hasOwn(map, v) ? map[v] : v);
  return { ...take, shots: (take.shots ?? []).map(sh => ({ ...sh, ...(sh.cam ? { cam: { ...sh.cam, target: m(sh.cam.target) } } : {}), actors: (sh.actors ?? []).map(a => ({ ...a, who: m(a.who), face: m(a.face) })) })) };
}

// ---------- 새 주민 첫 만남 (M19-P5, D251-A) ----------

/** 장면 파일이 따로 없는 이사 주민(쌀알·보름)의 첫 만남은 이 장면을 배우만 바꿔 돌려 쓴다 (주민 파일 welcome 칸) */
export const WELCOME_BASE = { scene: 's17-gureum-arrival', who: 'gureum' };
/** 첫 만남을 본 기록 칸 (state.story.seen 의 열쇠 — 장면 id 와 안 겹친다) */
export const welcomeKey = slug => `welcome:${slug}`;
/**
 * 첫 만남 연출안 = 바탕 장면의 배우 바꾸기 + 주민 파일 welcome.takes 덮어쓰기.
 * w = { takes: { A: { c4: { emote: '🪵' }, c5: { caption: '…' } }, B: {…} } } — emote 는 그 주민 말풍선, caption 은 자막
 */
export function welcomeTake(take, slug, w, base = WELCOME_BASE.who) {
  const t = recastTake(take, { [base]: slug });
  const over = w?.takes?.[take?.key] ?? {};
  if (!t || !Object.keys(over).length) return t;
  return { ...t, shots: t.shots.map(sh => {
    const o = over[sh.id];
    if (!o) return sh;
    return { ...sh, ...(o.caption != null ? { caption: o.caption } : {}), actors: (sh.actors ?? []).map(a => (a.who === slug && o.emote != null && a.emote != null ? { ...a, emote: o.emote } : a)) };
  }) };
}

// ---------- 섬폰 🎬 추억 (M19-P5 UI-36, D205-A) ----------

/** 추억 칸 묶음: 이야기 · 주민 · 계절 */
export const MEMORY_GROUPS = { story: '📖 이야기', folk: '🐾 주민', season: '🍂 계절' };
const FOLK_ON = new Set(['bond-tier', 'move-in', 'pair-makeup', 'song-first', 'welcome', 'keepsake-first']);
const SEASON_ON = new Set(['event-start', 'special-day', 'meteor-first', 'meteor-big', 'contest-first']);
/** 장면(또는 첫 만남 칸 {trigger:{on:'welcome'}}) → 묶음 키 */
export const memoryGroup = sc => (FOLK_ON.has(sc?.trigger?.on) ? 'folk' : SEASON_ON.has(sc?.trigger?.on) ? 'season' : 'story');
const EVENT_NAME = { 'EV-01': '봄 꽃놀이', 'EV-02': '여름 불꽃놀이', 'EV-03': '가을 수확 잔치', 'EV-04': '겨울 눈사람 날' };
/** 받침 따라 조사 (와/과 · 이/가) */
const jo = (n, a, b) => { const c = n ? n.charCodeAt(n.length - 1) - 0xac00 : -1; return n + (c >= 0 && c <= 11171 && c % 28 ? a : b); };
const LIGHT_HINT = { start: '섬 축제가 끝난 다음 날 낮, 구름이 옛 그림을 보여 줘요', lit: '등대 고치기를 모두 마치면', morning: '등대 불을 켠 다음 날 아침', keeper: '섬 서쪽 끝 등대에 가 보면', 'lit-keeper': '등대에 불을 켠 밤' };
/** 못 본 칸의 힌트 한 줄 (nameOf(slug) → 이름) */
export function memoryHint(sc, nameOf = s => s) {
  const t = sc?.trigger ?? {}, n = t.slug ? nameOf(t.slug) : '';
  switch (t.on) {
    case 'bond-tier': return `${jo(n, '과', '와')} ${t.tier === 'close' ? '단짝이' : '친구가'} 되면 들려줄 이야기예요`;
    case 'move-in': case 'welcome': return n ? `${jo(n, '이', '가')} 섬에 이사 온 날 저녁에` : '새 주민이 이사 온 날 저녁에';
    case 'pair-makeup': return '다툰 두 주민의 이야기를 모두 들어 주면';
    case 'song-first': return '저녁에 광장에 가 보면';
    case 'event-start': return `${EVENT_NAME[t.event] ?? '계절 행사'} 날에`;
    case 'special-day': return t.kind === 'first-snow' ? '12월 첫눈 오는 날에' : '6월 장마 오는 날에';
    case 'meteor-first': return '맑은 밤 별똥별이 쏟아질 때';
    case 'meteor-big': return '8·12월 큰 유성우 밤에';
    case 'contest-first': return '광장 계절 대회에 나가 보면';
    case 'night-first': return '늦은 밤, 처음 보는 가게에 들어가 보면';
    case 'tour-first': return '선착장 배를 타고 무인도에 가 보면';
    case 'boat-meet': return '섬 동쪽 끝 바닷가에 가 보면';
    case 'boat-sail': return '어선을 타고 먼바다에 나가 보면';
    case 'visit-first': return '친구 섬에 구경 가 보면';
    case 'visit-stamp': return '친구 섬 방명록에 도장을 찍어 보면';
    case 'visit-letter': return '친구가 내 섬에 편지를 남기면';
    case 'peddler-first': return '수·일요일 낮 광장 행상 수레에 다가가 보면';
    case 'rating-five': return '섬 평가 별 다섯을 받으면';
    case 'home-grow': return t.kind === 'hint' ? '섬 생활에 조금 익숙해지면' : t.kind === 'built' ? '집을 처음 넓힌 다음 날 아침에' : '넓힌 집 계단을 처음 올라가 보면';
    case 'lighthouse': return LIGHT_HINT[t.kind] ?? '등대를 한 단계 더 고치면';
    case 'festival-part': return `축제 부품 ${t.n ?? ''}개째를 찾으면`;
    case 'festival-heart': return '주민과 마음이 통하면';
    case 'keepsake-first': return '주민과 친구가 된 다음 날 말을 걸어 보면';
    case 'festival': return '섬 축제 날 저녁에';
    default: return '섬에서 지내다 보면';
  }
}
/**
 * 추억 목록 (순수): scenes = 타임라인 차례의 장면들, seen = state.story.seen, welcomes = [{slug, title}] (장면 파일 없는 이사 주민 첫 만남)
 * → [{ id, title, group, seen, day, hint, scene, vars }] — 재생은 scene 을 vars 로 (replay)
 */
export function memoryList(scenes, seen = {}, { welcomes = [], nameOf = s => s } = {}) {
  const out = [];
  for (const sc of scenes) {
    if (sc?.trigger?.on === 'manual') continue;
    const vars = sc.trigger?.on === 'bond-tier' ? { slug: sc.trigger.slug } : {};
    out.push({ id: sc.id, title: sc.title || sc.id, group: memoryGroup(sc), seen: !!seen[sc.id], day: typeof seen[sc.id] === 'string' ? seen[sc.id] : null, hint: memoryHint(sc, nameOf), scene: sc.id, vars });
    if (sc.id === WELCOME_BASE.scene) for (const w of welcomes) {
      const key = welcomeKey(w.slug), fake = { trigger: { on: 'welcome', slug: w.slug } };
      out.push({ id: key, title: w.title || `${nameOf(w.slug)}의 이삿날 저녁`, group: 'folk', seen: !!seen[key], day: typeof seen[key] === 'string' ? seen[key] : null, hint: memoryHint(fake, nameOf), scene: sc.id, vars: { welcome: w.welcome ?? {}, welcomeSlug: w.slug, moveIn: w.slug } });
    }
  }
  return out;
}
