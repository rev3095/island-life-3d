// 구운 소리 (sound-split): tools/bake-sound.mjs 가 합성 엔진으로 미리 녹음한 곡·효과음 파일(assets/sound/baked/)을 재생한다.
// 매니페스트 assets/sound/baked.json 에 파일이 있고 "쓸 수 있으면" 그 파일을, 아니면 지금처럼 실시간 합성한다.
//   쓸 수 있다 = custom: true (사람이 바꿔 끼운 파일 — 데이터와 상관없이 씀) 이거나, 구울 때의 데이터 해시 hash 가 지금 데이터와 같다.
//   그래서 곡 편집기로 곡을 고쳐 "소리 반영" 하면 그 곡은 다시 구울 때까지 저절로 합성으로 돌아간다 (옛 녹음이 나오지 않음).
// sound-bake-2: 목소리 칸 묶음(voices 칸, voice.js 가 글자마다 칸을 이어 틂) · 효과음 여러 벌(variants — 층 값 범위가 있는 효과음은 2–3벌을 번갈아).
// 이 파일 위쪽(해시·고르기)은 DOM·Web Audio 없이 node 테스트도 쓴다. 아래쪽 bank 는 브라우저에서만.
import { hashString } from './notation.js';
import { VOICE_CELL_LAYOUT } from './voice.js';

/** 데이터(곡 JSON · 효과음 칸) → 8자리 해시 (tests/sound.test.mjs 지문 열쇠와 같은 FNV-1a) */
export const dataHash = data => hashString(JSON.stringify(data)).toString(16).padStart(8, '0');

/** 매니페스트 칸 하나가 지금 데이터에 쓸 수 있나 */
export function bakedUsable(entry, data) {
  if (!entry?.file) return false;
  if (entry.custom) return true;
  return !!data && entry.hash === dataHash(data);
}

export const BAKED_KINDS = ['songs', 'sfx', 'voices'];
const FILE_RE = /^assets\/sound\/baked\/[\w.-]+\.(ogg|wav|mp3|m4a)$/;
/** 칸 하나가 쓰는 파일들 (효과음 여러 벌이면 모두. 바꿔 끼운 칸은 file 하나만) */
export const entryFiles = e => (!e?.file ? [] : e.custom || !Array.isArray(e.variants) ? [e.file] : [...new Set([e.file, ...e.variants.map(x => x?.file).filter(Boolean)])]);

/** 매니페스트 검사 → { stale:[종류/id], missing:[종류/id], extra:[종류/id], errors:[글] } (data = { songs:{id:json}, sfx:{name:칸}, voices:{id:칸} }) */
export function checkBaked(manifest, data, exists = () => true) {
  const out = { stale: [], missing: [], extra: [], errors: [] };
  if (!manifest) return out;
  for (const kind of BAKED_KINDS) {
    if (kind === 'voices' && !manifest.voices) continue;      // 목소리 칸이 없는 매니페스트(예전)는 「없음」으로 세지 않는다
    const table = manifest[kind] ?? {}, have = data[kind] ?? {};
    for (const [id, e] of Object.entries(table)) {
      if (!have[id]) { out.extra.push(`${kind}/${id}`); continue; }
      if (!e?.file || !FILE_RE.test(e.file)) out.errors.push(`${kind}/${id}: 파일 경로는 assets/sound/baked/<이름>.(ogg|wav|mp3|m4a)`);
      else for (const f of entryFiles(e)) {
        if (!FILE_RE.test(f)) out.errors.push(`${kind}/${id}: 파일 경로는 assets/sound/baked/<이름>.(ogg|wav|mp3|m4a) — ${f}`);
        else if (!exists(f)) out.errors.push(`${kind}/${id}: 파일이 없어요 ${f}`);
      }
      if (Array.isArray(e?.variants) && !e.custom) for (const x of e.variants) if (!(x?.gain > 0 && x.gain <= 16)) out.errors.push(`${kind}/${id}: 여러 벌의 gain 은 0보다 크고 16 이하`);
      if (kind === 'voices' && !e?.custom && !(e?.cellSec > 0 && e?.cells > 0)) out.errors.push(`${kind}/${id}: 칸 길이 cellSec · 칸 수 cells 가 없어요`);
      if (!(e?.gain > 0 && e.gain <= 16)) out.errors.push(`${kind}/${id}: gain 은 0보다 크고 16 이하`);
      if (kind === 'songs' && !e.custom && !(e.seconds > 0)) out.errors.push(`${kind}/${id}: seconds (한 바퀴 길이) 가 없어요`);
      if (!bakedUsable(e, have[id]) && e?.file) out.stale.push(`${kind}/${id}`);
    }
    for (const id of Object.keys(have)) if (!table[id]) out.missing.push(`${kind}/${id}`);
  }
  return out;
}

/** 모든 구운 파일 경로 (웹 빌드가 묶는다) */
export const bakedFiles = manifest => BAKED_KINDS.flatMap(k => Object.values(manifest?.[k] ?? {})).flatMap(entryFiles);

/** 편집기 표시용: 칸 하나의 상태 → 'baked'(구운 파일을 씀) | 'stale'(데이터가 바뀌어 다시 구워야 함) | 'custom'(바꿔 끼운 파일) | 'none'(아직 없음) */
export function bakedState(entry, data) {
  if (!entry?.file) return 'none';
  if (entry.custom) return 'custom';
  return bakedUsable(entry, data) ? 'baked' : 'stale';
}

/**
 * 브라우저: 구운 파일 꾸러미.
 *   manifest  baked.json (없으면 아무것도 안 함 = 모두 합성)
 *   current   () => { songs:{id:json}, sfx:{name:칸}, voices:{id:칸} } — 지금 데이터 (해시 비교용, 편집기 미리 듣기에서 바뀔 수 있어 매번 묻는다)
 *   loadBytes path → Promise<ArrayBuffer>  (게시본은 묶음에서, 개발 서버는 파일)
 * 파일은 처음 부를 때 받아 풀고(decodeAudioData), 그동안은 null → 부르는 쪽이 합성한다.
 */
export function createBakedBank({ manifest, current, loadBytes }) {
  const buffers = new Map();     // 경로 → AudioBuffer | null(실패)
  const jobs = new Map();        // 경로 → Promise
  const listeners = new Set();
  let ac = null;

  function entry(kind, id) {
    const e = manifest?.[kind]?.[id];
    return bakedUsable(e, current()?.[kind]?.[id]) ? e : null;
  }
  function fetchBuffer(path) {
    if (!ac || jobs.has(path)) return;
    jobs.set(path, Promise.resolve()
      .then(() => loadBytes(path))
      .then(bytes => ac.decodeAudioData(bytes.slice ? bytes.slice(0) : bytes))
      .then(buf => { buffers.set(path, buf); for (const fn of listeners) fn(path); },
        e => { buffers.set(path, null); console.warn(`[audio] 구운 소리를 못 읽어 합성으로: ${path} (${e?.message ?? e})`); }));
  }
  /** 쓸 수 있는 AudioBuffer 또는 null (없으면 받기 시작) */
  const last = new Map();         // 효과음 이름 → 지난번 벌 번호 (같은 벌을 연달아 안 틀게)
  function get(kind, id) {
    const e = entry(kind, id);
    if (!e) return null;
    if (kind === 'voices' && !e.custom && e.layout !== VOICE_CELL_LAYOUT) return null;   // 칸 순서가 다른 옛 묶음
    const files = entryFiles(e);
    for (const f of files) if (!buffers.has(f)) fetchBuffer(f);
    if (files.length === 1) { const b = buffers.get(e.file); return b ? { buffer: b, entry: e } : null; }
    // 여러 벌: 풀린 것 중에서 지난번과 다른 것을 아무거나
    const ready = files.map((f, i) => ({ f, i, b: buffers.get(f) })).filter(x => x.b);
    if (!ready.length) return null;
    const pool = ready.length > 1 ? ready.filter(x => x.i !== last.get(id)) : ready;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    last.set(id, pick.i);
    const gain = e.variants?.[pick.i]?.gain ?? e.gain;
    return { buffer: pick.b, entry: { ...e, file: pick.f, gain } };
  }
  return {
    /** AudioContext 를 만든 뒤 한 번 (그 전엔 풀 수 없다) */
    attach(context) { ac = context; },
    song: id => get('songs', id),
    sfx: name => get('sfx', name),
    voice: id => get('voices', id),
    /** 미리 받기 (곡 전환 전에) */
    warm(kind, id) { const e = entry(kind, id); for (const f of entryFiles(e)) if (!buffers.has(f)) fetchBuffer(f); },
    /** 파일 하나를 다 풀면 fn(경로) */
    onReady(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    has: (kind, id) => !!entry(kind, id),
    get manifest() { return manifest; },
    stats: () => ({ ready: [...buffers.values()].filter(Boolean).length, failed: [...buffers.values()].filter(b => b === null).length, loading: jobs.size - buffers.size }),
  };
}

/** 구운 효과음 재생 (합성 playSfx 와 같은 opts: volume·pitch·pan·delay, 높이 흔들기 jitter). 잔향은 파일에 들어 있어 보내기 없이 */
export function playBakedSfx(engine, { buffer, entry }, opts = {}, jitter = 0.04) {
  const { ac } = engine;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = (opts.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * jitter);
  const g = ac.createGain();
  g.gain.value = Math.max(0, opts.volume ?? 1) * (entry.gain ?? 1);
  const pan = ac.createStereoPanner();
  pan.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
  src.connect(g).connect(pan).connect(engine.buses.sfx);
  engine.own(src, g, pan);
  src.start(ac.currentTime + 0.005 + (opts.delay ?? 0));
  return true;
}
