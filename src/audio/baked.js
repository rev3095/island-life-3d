// 구운 소리 (sound-split): tools/bake-sound.mjs 가 합성 엔진으로 미리 녹음한 곡·효과음 파일(assets/sound/baked/)을 재생한다.
// 매니페스트 assets/sound/baked.json 에 파일이 있고 "쓸 수 있으면" 그 파일을, 아니면 지금처럼 실시간 합성한다.
//   쓸 수 있다 = custom: true (사람이 바꿔 끼운 파일 — 데이터와 상관없이 씀) 이거나, 구울 때의 데이터 해시 hash 가 지금 데이터와 같다.
//   그래서 곡 편집기로 곡을 고쳐 "소리 반영" 하면 그 곡은 다시 구울 때까지 저절로 합성으로 돌아간다 (옛 녹음이 나오지 않음).
// 이 파일 위쪽(해시·고르기)은 DOM·Web Audio 없이 node 테스트도 쓴다. 아래쪽 bank 는 브라우저에서만.
import { hashString } from './notation.js';

/** 데이터(곡 JSON · 효과음 칸) → 8자리 해시 (tests/sound.test.mjs 지문 열쇠와 같은 FNV-1a) */
export const dataHash = data => hashString(JSON.stringify(data)).toString(16).padStart(8, '0');

/** 매니페스트 칸 하나가 지금 데이터에 쓸 수 있나 */
export function bakedUsable(entry, data) {
  if (!entry?.file) return false;
  if (entry.custom) return true;
  return !!data && entry.hash === dataHash(data);
}

/** 매니페스트 검사 → { stale:[종류/id], missing:[종류/id], extra:[종류/id], errors:[글] } (data = { songs:{id:json}, sfx:{name:칸} }) */
export function checkBaked(manifest, data, exists = () => true) {
  const out = { stale: [], missing: [], extra: [], errors: [] };
  if (!manifest) return out;
  for (const kind of ['songs', 'sfx']) {
    const table = manifest[kind] ?? {}, have = data[kind] ?? {};
    for (const [id, e] of Object.entries(table)) {
      if (!have[id]) { out.extra.push(`${kind}/${id}`); continue; }
      if (!e?.file || !/^assets\/sound\/baked\/[\w.-]+\.(ogg|wav|mp3|m4a)$/.test(e.file)) out.errors.push(`${kind}/${id}: 파일 경로는 assets/sound/baked/<이름>.(ogg|wav|mp3|m4a)`);
      else if (!exists(e.file)) out.errors.push(`${kind}/${id}: 파일이 없어요 ${e.file}`);
      if (!(e?.gain > 0 && e.gain <= 16)) out.errors.push(`${kind}/${id}: gain 은 0보다 크고 16 이하`);
      if (kind === 'songs' && !e.custom && !(e.seconds > 0)) out.errors.push(`${kind}/${id}: seconds (한 바퀴 길이) 가 없어요`);
      if (!bakedUsable(e, have[id]) && e?.file) out.stale.push(`${kind}/${id}`);
    }
    for (const id of Object.keys(have)) if (!table[id]) out.missing.push(`${kind}/${id}`);
  }
  return out;
}

/** 모든 구운 파일 경로 (웹 빌드가 묶는다) */
export const bakedFiles = manifest => [...Object.values(manifest?.songs ?? {}), ...Object.values(manifest?.sfx ?? {})].map(e => e?.file).filter(Boolean);

/**
 * 브라우저: 구운 파일 꾸러미.
 *   manifest  baked.json (없으면 아무것도 안 함 = 모두 합성)
 *   current   () => { songs:{id:json}, sfx:{name:칸} } — 지금 데이터 (해시 비교용, 편집기 미리 듣기에서 바뀔 수 있어 매번 묻는다)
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
  function get(kind, id) {
    const e = entry(kind, id);
    if (!e) return null;
    const b = buffers.get(e.file);
    if (b === undefined) fetchBuffer(e.file);
    return b ? { buffer: b, entry: e } : null;
  }
  return {
    /** AudioContext 를 만든 뒤 한 번 (그 전엔 풀 수 없다) */
    attach(context) { ac = context; },
    song: id => get('songs', id),
    sfx: name => get('sfx', name),
    /** 미리 받기 (곡 전환 전에) */
    warm(kind, id) { const e = entry(kind, id); if (e && !buffers.has(e.file)) fetchBuffer(e.file); },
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
