// 소리 굽기 (sound-split, 브라우저 쪽): 합성 엔진을 OfflineAudioContext 로 돌려 곡·효과음을 PCM 으로 녹음한다.
// tools/bake-sound.mjs 가 머리 없는 Chrome 에서 이 모듈을 불러 쓰고, 받은 PCM 을 WAV → OGG 로 만든다. 게임은 이 파일을 부르지 않는다.
//   곡: 두 바퀴(홀수 바퀴 변주까지 = 한 주기)를 녹음하고, 끝을 넘친 잔향 꼬리를 처음에 겹쳐 더해 이음매 없이 되풀이되게 한다.
//   효과음: 높이 흔들기 없이(가운데 값) 한 번, 뒤 무음을 자른다. 잔향(작은 방)은 파일에 들어간다.
//     층 값 범위([a, b])가 있는 효과음은 씨앗을 바꿔 여러 벌(sfxVariantCount) — 게임이 번갈아 튼다 (sound-bake-2 ③).
//   목소리: 음절 칸 63개(모음 7 × 첫소리 9)를 칸 길이 cellSec 마다 하나씩 (voice.js voiceCellPlan). 잔향은 넣지 않는다 (게임이 보낸다).
//   크기: 버스 음량 1, 마스터 리미터 없이 (게임에서 재생할 때 리미터를 지난다). 넘치면 줄여 담고 gain 에 되돌릴 배율을 적는다.
import { createEngine } from './engine.js';
import { createMusic } from './music.js';
import { SONGS, TRACKS } from './songs.js';
import { playSfx, SFX, SFX_NAMES, sfxVariantCount } from './sfx.js';
import { VOICES, voiceCellPlan, synthPlan, VOICE_CELL_VOWELS, VOICE_CELL_ONSETS, VOICE_CELL_LAYOUT } from './voice.js';
import { loadSound, installSound } from './bank.js';
import { dataHash } from './baked.js';

const fetchJSON = url => fetch(new URL(`../../${url}`, import.meta.url)).then(r => { if (!r.ok) throw new Error(`불러오기 실패 (${r.status}) ${url}`); return r.json(); });
const LEAD = 0.06;           // createMusic 이 곡을 now + 0.06 에 시작한다
const HEADROOM = 0.97;

let data = null;
/** 데이터 읽기 → 굽기 대상 목록과 데이터 해시 */
export async function prepare() {
  data = await loadSound(fetchJSON);
  const errors = [...data.errors, ...installSound(data)];
  return {
    errors,
    songs: Object.fromEntries(data.songs.map(s => [s.id, dataHash(s)])),
    sfx: Object.fromEntries(SFX_NAMES.map(n => [n, dataHash(SFX[n])])),
    sfxVariants: Object.fromEntries(SFX_NAMES.map(n => [n, sfxVariantCount(SFX[n])])),
    voices: Object.fromEntries(Object.entries(VOICES).map(([id, v]) => [id, dataHash(v)])),
    voiceLayout: VOICE_CELL_LAYOUT,
    tracks: [...TRACKS],
  };
}

/** 같은 데이터면 같은 파일이 나오게 Math.random 을 씨앗 난수로 (mulberry32) */
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
async function withRandom(rand, fn) {
  const real = Math.random;
  Math.random = rand;
  try { return await fn(); } finally { Math.random = real; }
}
function quietEngine(off) {
  const engine = createEngine(off, { limiter: false, volumes: { bgm: 1, sfx: 1, voice: 1 } });
  engine.master.gain.value = 1;
  return engine;
}

/** 곡 하나 → { seconds, loopSec, loops, samples, gain, peak, pcm(Int16 섞음 base64 조각 목록) } */
export async function renderSong(id, { sampleRate = 44100 } = {}) {
  const def = SONGS[id];
  if (!def) throw new Error(`없는 곡: ${id}`);
  const barSec = 60 / def.bpm * def.meter;
  const loopSec = barSec * def.bars, loops = 2;
  const N = Math.round(loopSec * loops * sampleRate);
  const period = N / sampleRate;
  const tail = (def.reverb?.seconds ?? 2) + 2.5;
  const off = new OfflineAudioContext(2, Math.ceil((LEAD + period + tail) * sampleRate), sampleRate);
  const buf = await withRandom(seeded(0x150D + id.length), async () => {
    const engine = quietEngine(off);
    const music = createMusic(engine);
    music.play(id, { fade: 0.02 });
    const p = music.player;
    p.out.gain.cancelScheduledValues(0);
    p.out.gain.setValueAtTime(1, 0);
    music.scheduleAll(LEAD + period);                    // 한 주기 안의 음만 예약 (다음 주기 첫 음은 되풀이가 맡는다)
    for (const s of p.loops) s.stop(LEAD + period);      // 빗소리·떨림도 한 주기에서 멈춘다 (넘친 꼬리는 아래에서 처음에 겹침)
    return off.startRendering();
  });
  const lead = Math.round(LEAD * sampleRate);
  const chans = [0, 1].map(c => {
    const d = buf.getChannelData(c), out = new Float32Array(N);
    for (let i = 0; i < N; i++) out[i] = d[lead + i] + (lead + N + i < d.length ? d[lead + N + i] : 0);
    return out;
  });
  return { id, seconds: period, loopSec, loops, ...pack(chans, sampleRate) };
}

/** 효과음 하나 → { seconds, samples, gain, peak, pcm } */
export async function renderSfx(name, { sampleRate = 44100, max = 4, variant = 0 } = {}) {
  if (!SFX[name]) throw new Error(`없는 효과음: ${name}`);
  const off = new OfflineAudioContext(2, Math.ceil(max * sampleRate), sampleRate);
  const r = seeded(0x5F + name.length * 31 + variant * 7919);       // 벌마다 다른 씨앗 → 층 값 범위에서 다른 값
  const buf = await withRandom(r, async () => {
    const engine = quietEngine(off);
    let first = true;                                     // playSfx 의 첫 난수 = 높이 흔들기 → 가운데(0.5)로
    Math.random = () => (first ? ((first = false), 0.5) : r());
    playSfx(engine, name, {});
    return off.startRendering();
  });
  const skip = Math.round(0.005 * sampleRate);            // playSfx 는 now + 5ms 에 시작
  const d0 = buf.getChannelData(0), d1 = buf.getChannelData(1);
  let end = d0.length - 1;
  while (end > skip && Math.abs(d0[end]) < 1e-4 && Math.abs(d1[end]) < 1e-4) end--;
  const len = Math.max(1, Math.min(d0.length - skip, end - skip + Math.round(0.02 * sampleRate)));
  const fade = Math.min(len, Math.round(0.01 * sampleRate));
  const chans = [d0, d1].map(d => {
    const out = d.slice(skip, skip + len);
    for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
    return out;
  });
  return { id: name, seconds: len / sampleRate, ...pack(chans, sampleRate) };
}

/** 목소리 하나 → 칸 묶음 { seconds, cellSec, cells, layout, gain, peak, pcm } — 칸 i 는 i × cellSec 에서 시작 */
export async function renderVoice(id, { sampleRate = 44100 } = {}) {
  const v = VOICES[id];
  if (!v) throw new Error(`없는 목소리: ${id}`);
  const cells = VOICE_CELL_VOWELS.length * VOICE_CELL_ONSETS.length;
  const longest = Math.max(...Array.from({ length: cells }, (_, i) => voiceCellPlan(id, i).total));
  const cellSec = Math.ceil((longest + 0.12) * 100) / 100;       // 소리 + 끝 여유 (10ms 단위)
  const N = Math.round(cellSec * cells * sampleRate);
  const off = new OfflineAudioContext(2, N, sampleRate);
  const buf = await withRandom(seeded(0x7A1CE + id.length * 13), async () => {
    const engine = quietEngine(off);
    const dry = engine.buses.voice;                  // 게임에선 칸이 voiceIn(누르개)을 지난다 → 여기선 버스에 바로
    const send = off.createGain();                   // 잔향 보내기는 녹음하지 않음 (게임이 보낸다)
    for (let i = 0; i < cells; i++) synthPlan(engine, voiceCellPlan(id, i), i * cellSec, { dry, send });
    return off.startRendering();
  });
  const chans = [buf.getChannelData(0), buf.getChannelData(1)];
  return { id, seconds: N / sampleRate, cellSec, cells, layout: VOICE_CELL_LAYOUT, ...pack(chans, sampleRate) };
}

/** 두 채널 Float32 → 넘치면 줄여서 Int16 섞음 → base64 조각들 (CDP 한 번에 너무 큰 글자를 안 보내게) */
function pack(chans, sampleRate) {
  let peak = 0;
  for (const d of chans) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  const scale = peak > HEADROOM ? HEADROOM / peak : 1;
  const n = chans[0].length, pcm = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) {
    const v = Math.max(-1, Math.min(1, chans[c][i] * scale));
    pcm[i * 2 + c] = Math.round(v * 32767);
  }
  const bytes = new Uint8Array(pcm.buffer), parts = [], STEP = 256 * 1024;   // CDP 한 번에 큰 글자(수 MB)를 보내면 멈춰서 작게
  for (let o = 0; o < bytes.length; o += STEP) {
    let s = '';
    const sub = bytes.subarray(o, o + STEP);
    for (let i = 0; i < sub.length; i += 0x8000) s += String.fromCharCode.apply(null, sub.subarray(i, i + 0x8000));
    parts.push(btoa(s));
  }
  return { sampleRate, samples: n, gain: +(1 / scale).toFixed(4), peak: +peak.toFixed(4), parts };
}

// tools/bake-sound.mjs 가 조각을 하나씩 가져간다
const results = new Map();
export async function bake(kind, id, opts) {
  const r = kind === 'songs' ? await renderSong(id, opts) : kind === 'voices' ? await renderVoice(id, opts) : await renderSfx(id, opts);
  results.set(`${kind}/${id}`, r);
  const { parts, ...meta } = r;
  return { ...meta, parts: parts.length };
}
export function part(kind, id, i) { return results.get(`${kind}/${id}`).parts[i]; }
export function drop(kind, id) { results.delete(`${kind}/${id}`); }
