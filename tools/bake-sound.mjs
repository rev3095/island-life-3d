// 소리 굽기 (sound-split): 합성 엔진(src/audio)으로 곡·효과음을 미리 녹음해 파일로 만든다.
// 머리 없는 Chrome 의 OfflineAudioContext 로 PCM 을 받고 (src/audio/bake.js), WAV 로 쓴 뒤 ffmpeg 로 OGG Vorbis 로 줄인다.
// 결과: assets/sound/baked/song-<id>.ogg · sfx-<이름>.ogg (층 값 범위가 있으면 sfx-<이름>-2.ogg·-3.ogg 도) · voice-<id>.ogg (음절 칸 묶음, 모노)
//   + 매니페스트 assets/sound/baked.json. 게임은 파일이 데이터와 맞으면 그 파일을 튼다.
//
//   node tools/bake-sound.mjs                 # 데이터가 바뀌었거나 아직 없는 것만 굽기 (바꿔 끼운 custom 파일은 건너뜀)
//   node tools/bake-sound.mjs --all           # 전부 다시 (custom 은 그래도 건너뜀, --force 면 덮어씀)
//   node tools/bake-sound.mjs --only=dawn,cast # 곡 id·효과음 이름·목소리 id 몇 개만 (--kinds=songs,sfx,voices 로 종류만 고르기도)
//   node tools/bake-sound.mjs --wav           # Unity 용 WAV 원본도 assets/sound/baked/wav/ 에 (gitignore — 커밋 안 함)
//   node tools/bake-sound.mjs --check         # 브라우저 없이 매니페스트 검사: 파일 있음 · 데이터와 맞음(stale) · 빠진 것. 문제가 있으면 종료 코드 1
//   옵션: --port=4236 --q=3 (OGG 품질 0~10, 목소리는 --vq=2) --browser=chrome|edge --headed · BAKE_DEBUG=1 (단계마다 한 줄)
// 파일 바꿔 끼우기: assets/sound/baked/ 의 파일을 같은 이름(또는 매니페스트 file 을 고쳐 다른 이름 .ogg|.wav|.mp3|.m4a)으로 넣고
//   그 칸에 "custom": true — 그러면 데이터 해시와 상관없이 그 파일을 쓰고, 굽기가 덮어쓰지 않는다. 곡은 파일 전체가 한 주기로 되풀이된다.
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, writeFile, readFile, rm, mkdtemp } from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { checkBaked } from '../src/audio/baked.js';
import { formatJSON } from '../src/audio/bank.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const arg = (k, d = null) => { const a = process.argv.find(x => x === `--${k}` || x.startsWith(`--${k}=`)); return a == null ? d : a.includes('=') ? a.slice(k.length + 3) : true; };
const MANIFEST = 'assets/sound/baked.json';
const OUT = 'assets/sound/baked';
const say = t => process.stdout.write(`${t}\n`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BROWSERS = {
  chrome: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  edge: ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/microsoft-edge'],
};

export function readManifest() {
  const p = join(root, MANIFEST);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { version: 0, songs: {}, sfx: {} };
}

/** node 에서 지금 데이터의 해시 (브라우저 없이 --check 용) */
async function currentData() {
  const { loadSound } = await import('../src/audio/bank.js');
  const data = await loadSound(async url => JSON.parse(readFileSync(join(root, url), 'utf8')));
  return { songs: Object.fromEntries(data.songs.map(s => [s.id, s])), sfx: { ...(data.sfx?.sfx ?? {}) }, voices: { ...(data.voices?.voices ?? {}) } };
}

async function check() {
  const report = checkBaked(readManifest(), await currentData(), f => existsSync(join(root, f)));
  say(`구운 소리 검사 — 다시 구울 것(데이터가 바뀜) ${report.stale.length} · 아직 없음 ${report.missing.length} · 데이터에 없는 칸 ${report.extra.length} · 문제 ${report.errors.length}`);
  for (const [k, list] of Object.entries(report)) if (list.length) say(`  ${k}: ${list.join(', ')}`);
  say('  (다시 구울 것·없음은 게임이 합성으로 대신해서 문제는 아님 — node tools/bake-sound.mjs 로 채운다)');
  return report.errors.length ? 1 : 0;
}

function ffmpegPath() {
  for (const p of [process.env.FFMPEG, 'ffmpeg'].filter(Boolean)) {
    const r = spawnSync(p, ['-version'], { stdio: 'ignore', shell: false });
    if (r.status === 0) return p;
  }
  return null;
}

function wav(pcm, sampleRate, channels = 2) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(sampleRate, 24); h.writeUInt32LE(sampleRate * channels * 2, 28); h.writeUInt16LE(channels * 2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function up(url) { try { return (await fetch(url)).ok; } catch { return false; } }

/** 아주 작은 CDP 클라이언트 (tools/playtest.mjs 와 같은 모양) */
function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const wait = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && wait.has(m.id)) { const { ok, no } = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); }
  };
  return new Promise((res, rej) => {
    ws.onopen = () => res({
      send: (method, params = {}) => new Promise((ok, no) => { const i = ++id; wait.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params })); }),
      close: () => ws.close(),
    });
    ws.onerror = e => rej(e);
  });
}

async function bakeAll() {
  const ffmpeg = ffmpegPath();
  if (!ffmpeg) throw new Error('ffmpeg 를 못 찾았어요 (PATH 에 두거나 FFMPEG=<경로>) — OGG 로 줄일 때 씁니다');
  const port = Number(arg('port', 4236));
  const quality = String(arg('q', 3));
  let server = null;
  if (!(await up(`http://localhost:${port}/api/ping`))) {
    server = spawn(process.execPath, ['dev-server.mjs', `--port=${port}`], { cwd: root, stdio: 'ignore' });
    for (let i = 0; i < 50 && !(await up(`http://localhost:${port}/api/ping`)); i++) await sleep(200);
  }
  const exe = (arg('browser') ? BROWSERS[arg('browser')] : [...BROWSERS.chrome, ...BROWSERS.edge]).find(p => existsSync(p));
  if (!exe) throw new Error('Chrome·Edge 를 못 찾았어요 (--browser=chrome|edge)');
  const profile = await mkdtemp(join(tmpdir(), 'island-bake-'));
  const browser = spawn(exe, ['--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', ...(arg('headed') ? [] : ['--headless=new']), 'about:blank'], { stdio: 'ignore' });
  const tmp = await mkdtemp(join(tmpdir(), 'island-bake-wav-'));
  let cdp = null;
  try {
    let wsPort = null;
    for (let i = 0; i < 100 && !wsPort; i++) {
      await sleep(150);
      try { wsPort = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim(); } catch { /* 아직 */ }
    }
    if (!wsPort) throw new Error('브라우저 디버깅 포트를 못 열었어요');
    const page = (await (await fetch(`http://127.0.0.1:${wsPort}/json/list`)).json()).find(p => p.type === 'page');
    cdp = await connect(page.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Page.navigate', { url: `http://localhost:${port}/assets/sound/index.json` });
    await sleep(800);
    const ev = async expr => {
      const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const info = await ev(`import('/src/audio/bake.js').then(async m => { window.__bake = m; return m.prepare(); })`);
    if (info.errors.length) say(`데이터 경고: ${info.errors.join(' · ')}`);

    const manifest = readManifest();
    manifest.songs ??= {}; manifest.sfx ??= {}; manifest.voices ??= {};
    const only = arg('only') ? new Set(String(arg('only')).split(',')) : null;
    const kinds = arg('kinds') ? new Set(String(arg('kinds')).split(',')) : null;
    const todo = [];
    const variantsOf = (kind, id) => (kind === 'sfx' ? info.sfxVariants?.[id] ?? 1 : 1);
    for (const [kind, table] of [['songs', info.songs], ['sfx', info.sfx], ['voices', info.voices]]) {
      for (const [id, hash] of Object.entries(table)) {
        const e = manifest[kind][id];
        if (only && !only.has(id)) continue;
        if (kinds && !kinds.has(kind)) continue;
        if (e?.custom && !arg('force')) { say(`  건너뜀 (바꿔 끼운 파일): ${kind}/${id}`); continue; }
        const files = e ? [e.file, ...(e.variants ?? []).map(v => v.file)].filter(Boolean) : [];
        const fresh = e && e.hash === hash && files.every(f => existsSync(join(root, f)))
          && (e.variants?.length ?? 1) === variantsOf(kind, id) && (kind !== 'voices' || e.layout === info.voiceLayout);
        if (!only && !arg('all') && fresh && !arg('wav')) continue;
        todo.push({ kind, id, hash });
      }
      for (const id of Object.keys(manifest[kind])) if (!table[id] && !manifest[kind][id].custom) { say(`  데이터에 없는 칸 지움: ${kind}/${id}`); delete manifest[kind][id]; }
    }
    if (!todo.length) say('구울 것이 없어요 (모두 데이터와 맞음). 전부 다시: --all');
    await mkdir(join(root, OUT), { recursive: true });
    if (arg('wav')) await mkdir(join(root, OUT, 'wav'), { recursive: true });
    const PREFIX = { songs: 'song', sfx: 'sfx', voices: 'voice' };
    // 하나 굽기 → { file, seconds, gain, bytes, meta }. 목소리는 모노(-ac 1)·조금 낮은 품질로 (말소리 칸이라 충분)
    async function bakeOne(kind, id, opts, name) {
      const K = JSON.stringify(kind), I = JSON.stringify(id);
      if (process.env.BAKE_DEBUG) say(`  · 굽는 중 ${kind}/${id}`);
      const meta = await ev(`window.__bake.bake(${K}, ${I}, ${JSON.stringify(opts)})`);
      if (process.env.BAKE_DEBUG) say(`  · 받는 중 ${meta.parts}조각`);
      const chunks = [];
      for (let i = 0; i < meta.parts; i++) chunks.push(Buffer.from(await ev(`window.__bake.part(${K}, ${I}, ${i})`), 'base64'));
      await ev(`window.__bake.drop(${K}, ${I})`);
      const wavPath = arg('wav') ? join(root, OUT, 'wav', `${name}.wav`) : join(tmp, `${name}.wav`);
      await writeFile(wavPath, wav(Buffer.concat(chunks), meta.sampleRate));
      const file = `${OUT}/${name}.ogg`;
      const mono = kind === 'voices' ? ['-ac', '1'] : [];
      if (process.env.BAKE_DEBUG) say(`  · ffmpeg ${name}`);
      const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', wavPath, ...mono, '-c:a', 'libvorbis', '-q:a', kind === 'voices' ? String(arg('vq', 2)) : quality, join(root, file)], { stdio: 'inherit' });
      if (r.status !== 0) throw new Error(`ffmpeg 실패: ${name}`);
      return { file, seconds: +meta.seconds.toFixed(6), gain: meta.gain, bytes: statSync(join(root, file)).size, meta };
    }
    // 매니페스트 쓰기 — 하나 구울 때마다 (도중에 끊겨도 다음 실행이 이어 간다). 버전은 한 실행에 한 번만 올린다
    const baseVersion = manifest.version ?? 0;
    async function saveManifest(final) {
      const sort = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
      const out = {
        version: baseVersion + 1,
        note: '구운 곡·효과음·목소리 (tools/bake-sound.mjs). hash = 구울 때의 데이터 해시 — 지금 데이터와 다르면 게임은 합성한다. 바꿔 끼운 파일은 "custom": true. 효과음 variants = 번갈아 틀 여러 벌, 목소리 = 음절 칸 묶음(cellSec × cells). 모양은 docs/notes/sound-split.md · sound-bake-2.md',
        format: 'ogg', sampleRate: 44100, channels: 2,
        songs: sort(manifest.songs), sfx: sort(manifest.sfx), voices: sort(manifest.voices),
      };
      await writeFile(join(root, MANIFEST), `${formatJSON(out)}
`);
      if (!final) return;
      const total = [...Object.values(out.songs), ...Object.values(out.sfx), ...Object.values(out.voices)].reduce((s, e) => s + (e.bytes ?? 0), 0);
      say(`매니페스트 ${MANIFEST} v${out.version} — 곡 ${Object.keys(out.songs).length} · 효과음 ${Object.keys(out.sfx).length} · 목소리 ${Object.keys(out.voices).length} · 모두 ${(total / 2 ** 20).toFixed(1)}MB`);
    }
    for (const t of todo) {
      const t0 = Date.now();
      const n = variantsOf(t.kind, t.id);
      const outs = [];
      for (let v = 0; v < n; v++) outs.push(await bakeOne(t.kind, t.id, v ? { variant: v } : {}, `${PREFIX[t.kind]}-${t.id}${v ? `-${v + 1}` : ''}`));
      const [first] = outs, meta = first.meta;
      const entry = { file: first.file, seconds: first.seconds, gain: first.gain, hash: t.hash, bytes: outs.reduce((s, o) => s + o.bytes, 0) };
      if (t.kind === 'songs') Object.assign(entry, { loopSec: +meta.loopSec.toFixed(6), loops: meta.loops });
      if (t.kind === 'voices') Object.assign(entry, { channels: 1, cellSec: meta.cellSec, cells: meta.cells, layout: meta.layout });
      if (n > 1) entry.variants = outs.map(({ file, seconds, gain, bytes }) => ({ file, seconds, gain, bytes }));
      manifest[t.kind][t.id] = entry;
      await saveManifest(false);
      say(`  ${t.kind}/${t.id}${n > 1 ? ` (${n}벌)` : ''}: ${meta.seconds.toFixed(1)}초 · ${(entry.bytes / 1024).toFixed(0)}KB · 최고 ${meta.peak}${meta.gain !== 1 ? ` (줄여 담음 ×${meta.gain})` : ''} · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
      // 예전에 더 많은 벌을 구워 둔 파일은 지운다
      for (let v = n; v < 6; v++) { const f = join(root, OUT, `${PREFIX[t.kind]}-${t.id}-${v + 1}.ogg`); if (v > 0 && existsSync(f)) await rm(f); }
    }
    if (todo.length) await saveManifest(true);
  } finally {
    cdp?.close();
    browser.kill();
    server?.kill();
    await sleep(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  (arg('check') ? check() : bakeAll()).then(code => process.exit(code), e => { console.error(e.message ?? e); process.exit(1); });
}
