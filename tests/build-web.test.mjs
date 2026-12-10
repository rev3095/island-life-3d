// 웹 배포 빌드(tools/build-web.mjs) 검사: 게시 목록에 .glb 가 없고, 모듈·에셋이 읽는 파일이 모두 들어가고,
// 에셋은 묶음 파일(packs/*.json) 안에 원본 그대로 들어가고 (M6-P0), 페이지가 아티팩트 뼈대 규칙을 지키고, 255개·511개 제한에 맞게 나뉘는지.
// 마지막 검사는 src/core/packs.js 를 게시본 페이지처럼 꾸며 돌려 본다 (묶음에서 꺼내기·나중에 받기·진행 수·그림 주소·fetch 덮개).
import { quantizeGlbJson } from '../tools/glb-quantize.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { tmpdir } from 'node:os';
import { resolveObjectURL } from 'node:buffer';
import { planWeb, writeWeb, makeBatches, splitBySize, planTransition, parseLive, transformModule, srcRuntime, FAMILIES, LIMITS, PACKS, PACK_BYTES, SRC_PACK_BYTES, ROOT } from '../tools/build-web.mjs';

const plan = planWeb();
const sources = new Set(plan.files.map(f => f.path));   // 빌드에 든 원본 (plan.files)
const published = new Set(plan.publish.map(f => f.path));   // 게시할 파일 (plan.publish)
const read = p => readFileSync(join(ROOT, p), 'utf8');
const packOf = new Map(plan.packs.flatMap(p => p.files.map(f => [f.path, p])));
const srcOf = new Map(plan.srcPacks.flatMap(p => p.ids.map(id => [id, p])));   // M20-S3: 모듈 → 모듈 묶음
// 다른 트랙 브랜치에서 올 모듈 (합치기 전엔 이 작업 트리에 없다): 없을 때만 '없는 모듈 글자' 주의를 기다려 준다. 합친 뒤 비운다.
//   7차 M7-P4 저장 옮기기·문제 알리기 창 — src/ui/index.js 의 EXTRA_PANELS 가 있으면 불러온다 (M7-P3)
const PENDING_MODULES = {};   // 7차 P3·P4 가 합쳐져 비움 (다음 트랙이 아직 없는 모듈을 부를 때만 채운다)
const pending = p => PENDING_MODULES[p] && !existsSync(join(ROOT, p));
const warnings = plan.warnings.filter(w => !Object.keys(PENDING_MODULES).some(p => pending(p) && w === `없는 모듈 글자 (건너뜀): ${PENDING_MODULES[p]}: ./${posix.basename(p)}`));

test('build-web: 오류·주의·알림 없이 계획이 선다', () => {
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(warnings, []);
  assert.deepEqual(plan.notes, []);
  assert.ok(sources.has('src/main.js') && srcOf.has('src/main.js'));
});

test('build-web: .glb·렌더·stats 는 빠지고 모델은 .glb.json 만', () => {
  for (const p of sources) {
    assert.ok(!p.endsWith('.glb'), p);
    assert.ok(!p.endsWith('.stats.json'), p);
    assert.ok(!/\.(blend|blend1|py|mjs|md)$/.test(p), p);
    if (p.endsWith('.png')) assert.match(p, /^assets\/(furniture|items|clothes)\/renders\/[\w-]+_thumb\.png$/);   // 가구·아이템 썸네일 = 아이콘 · 11차 옷 썸네일 (상점·옷장)
    if (/\/models\/[^/]+$/.test(p) && !p.endsWith('index.json')) assert.ok(p.endsWith('.glb.json'), p);
  }
});

test('build-web: 게시 파일은 css + 모듈 묶음 + 에셋 묶음 몇 개 (모듈·에셋을 따로 올리지 않는다)', () => {
  const game = plan.publish.filter(f => f.group !== '스토리 편집기');   // 게임 안 스토리 편집기(#story) 파일은 저장소 경로 그대로
  for (const f of plan.publish.filter(f => f.group === '스토리 편집기')) { assert.ok(!f.path.startsWith('packs/'), f.path); assert.equal(f.path, f.src); }
  for (const f of game) {
    if (f.path.startsWith('packs/')) { assert.match(f.path, /^packs\/([a-z]+(-[a-z]+)?-\d+\.json|src-[a-z]+-\d+\.js)$/); assert.equal(f.src, `dist/web/${f.path}`); continue; }
    assert.match(f.path, /\.css$/, `따로 올라가는 파일: ${f.path}`);
    assert.equal(f.path, f.src);
  }
  assert.equal(plan.publish.filter(f => f.path.startsWith('packs/')).length, plan.packs.length + plan.srcPacks.length);
  // M20-S3: 모듈을 묶어 게시 파일이 한 번 게시(255) 안에 넉넉히 든다 (전: 261개 → files-1·files-2 로 나눠 올림)
  assert.ok(game.length + 1 <= 150, `게시 파일 ${game.length + 1}개`);
  assert.equal(plan.batches.length, 1, '한 번에 올린다');
  assert.ok(plan.packs.length <= 40,   // + sound-split · sound-bake-2: 구운 곡·효과음·목소리 sound 묶음 (2026-12-10 다 구워 sound 6개 · 15MB, 전체 34개)
      // + ui-parts: assets/ui/ 부트 묶음 (ui)
      // + M13 daily 묶음 + M16 바다 생물 모델로 items 묶음 하나 더 (items-3) + M18-P1 계절 바다 생물 묶음 넷 (sea-spring|summer|autumn|winter) · icons 하나 더 + M18-P3 트로피 썸네일로 icons 하나 더 (icons-3) + M18-P4 계절 가구 썸네일 (icons 하나 더)
    `묶음 ${plan.packs.length}개`);
  // M19-P3: 모듈이 늘어 페이지 포함 256개 → 한 번(255)에 안 들어가면 files-1.json · files-2.json 으로 나눠 올린다 (아래 「255개가 넘으면」 테스트) — 버전 한도 안이면 된다
  assert.ok(plan.publish.length + 1 <= LIMITS.perVersion, `버전 한도 안 (지금 ${plan.publish.length + 1}개)`);
});

test('build-web: 원본 파일이 모두 있고 경로가 저장소 상대 경로', () => {
  assert.equal(sources.size, plan.files.length, '겹친 경로');
  for (const f of plan.files) {
    assert.equal(f.path, f.src);
    assert.ok(!f.path.startsWith('/') && !f.path.includes('..') && !f.path.includes('\\'), f.path);
    assert.ok(existsSync(join(ROOT, f.src)), `없는 파일 ${f.src}`);
    assert.equal(statSync(join(ROOT, f.src)).size, f.bytes);
  }
});

test('build-web: 목록에 든 모듈이 읽는 상대 경로·에셋이 모두 들어간다', () => {
  for (const file of srcOf.keys()) {
    const text = read(file);
    const refs = [
      ...[...text.matchAll(/\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map(m => m[1]),
      ...[...text.matchAll(/\bimport\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map(m => m[1]),
      ...[...text.matchAll(/['"](\.{1,2}\/[\w./-]+\.(?:js|css))['"]/g)].map(m => m[1]),
    ];
    for (const ref of refs) {
      const p = posix.normalize(posix.join(posix.dirname(file), ref));
      if (!pending(p)) assert.ok(published.has(p) || srcOf.has(p), `${file} → ${ref}`);
    }
    for (const m of text.matchAll(/['"`](assets\/[^'"`\s${}]+\.\w+)['"`]/g)) assert.ok(packOf.has(m[1]), `${file} → ${m[1]} (묶음에 없음)`);
  }
});

test('build-web: 에셋 목록의 slug 마다 모델·스펙이 묶음에 들어간다', () => {
  for (const fam of FAMILIES) {
    assert.ok(packOf.has(fam.index), fam.index);
    const models = JSON.parse(read(fam.index)).models;
    assert.ok(models.length > 0, fam.index);
    for (const { slug } of models) for (const p of fam.each(slug)) assert.ok(packOf.has(p), `${fam.name} ${slug}: ${p}`);
  }
});

test('build-web: 에셋은 모두 한 묶음에 한 번씩, 내용은 원본 그대로 (JSON = 같은 값, 모델 = 법선·가중치만 줄인 원본, 그림 = base64 같은 바이트)', () => {
  const assets = plan.files.filter(f => f.path.startsWith('assets/'));
  assert.equal(packOf.size, assets.length, '묶음에 든 파일 수');
  for (const f of assets) assert.ok(packOf.has(f.path), `묶음 밖 에셋 ${f.path}`);
  for (const p of plan.packs) {
    assert.ok(p.bytes <= LIMITS.textBytes, p.path);
    assert.ok(p.bytes <= PACK_BYTES * 1.05 || p.files.length === 1, `${p.path} ${p.bytes}`);
    assert.equal(p.boot, !!PACKS.find(g => g.name === p.group).boot);
    const j = JSON.parse(p.text);
    assert.equal(j.pack, p.name);
    assert.deepEqual(Object.keys(j.files), p.files.map(f => f.path));
    for (const f of p.files) {
      if (f.path.endsWith('.glb.json')) assert.deepEqual(j.files[f.path], JSON.parse(quantizeGlbJson(read(f.path)).text), f.path);   // 모델 = 줄인 원본 (P40)
      else if (f.path.endsWith('.json')) assert.deepEqual(j.files[f.path], JSON.parse(read(f.path)), f.path);
      else assert.ok(Buffer.from(j.files[f.path], 'base64').equals(readFileSync(join(ROOT, f.path))), f.path);
    }
  }
  // 처음에 받는 묶음: 섬 배경·주인공·주민 (개발 서버에서 시작할 때 읽는 것)
  const boot = new Set(plan.packs.filter(p => p.boot).flatMap(p => p.files.map(f => f.path)));
  for (const p of ['assets/env/index.json', 'assets/env/models/tree.glb.json', 'assets/models/player.glb.json', 'assets/specs/coco.json', 'assets/furniture/index.json', 'assets/interior/index.json', 'assets/story/index.json']) assert.ok(boot.has(p), `boot 묶음에 ${p}`);
  for (const p of boot) assert.ok(!/\/(renders|items)\//.test(p) && !p.startsWith('assets/furniture/models/'), `boot 에 들어간 나중 것 ${p}`);
});

test('build-web: 고른 크기로 나누기 — 차례를 지키고 cap 을 넘지 않는다', () => {
  const ids = n => Array.from({ length: n }, (_, i) => i);
  assert.deepEqual(splitBySize(ids(6), () => 1, 10).map(p => p.length), [6]);
  assert.deepEqual(splitBySize(ids(6), () => 1, 4).map(p => p.length), [3, 3]);
  assert.deepEqual(splitBySize(ids(10), () => 1, 4).map(p => p.length), [3, 3, 4]);
  assert.deepEqual(splitBySize([5, 1, 1], x => x, 4).map(p => p.length), [1, 2], 'cap 보다 큰 것은 혼자');
  for (const cap of [3, 7, 20]) {
    const parts = splitBySize(ids(25), () => 1, cap);
    assert.deepEqual(parts.flat(), ids(25));
    for (const p of parts) assert.ok(p.length <= cap);
  }
});

test('build-web: 페이지는 뼈대 없이, 제목이 앞쪽에, importmap → modulepreload → 묶음 목록 → 모듈 실행기 → 시작 순서', () => {
  const page = plan.page;
  for (const tag of [/<!doctype/i, /<html[\s>]/i, /<head[\s>]/i, /<body[\s>]/i]) assert.doesNotMatch(page, tag);
  const title = page.indexOf('<title>');
  assert.ok(title >= 0 && Buffer.byteLength(page.slice(0, page.indexOf('</title>'))) < 8 * 1024, '제목은 앞 8KB 안에');
  const map = page.indexOf('<script type="importmap">');
  const firstPreload = page.indexOf('<link rel="modulepreload"');
  const packList = page.indexOf('<script type="application/json" id="island-packs">');
  const main = page.indexOf('<script type="module" id="island-src">');
  const runtime = page.indexOf('g.__islandSrc = {');
  assert.ok(runtime > packList && runtime < main, '모듈 실행기가 시작 앞에');
  const entry = page.match(/<script type="module" id="island-src">([^<]*)<\/script>/)[1];
  assert.deepEqual([...entry.matchAll(/import\("\.\/(packs\/[^"]+)"\)/g)].map(m => m[1]), plan.srcPacks.map(p => p.path), '모듈 묶음을 모두 불러온다');
  assert.match(entry, /#story/, '#story 면 게임 안 스토리 편집기');
  assert.ok(published.has('story-editor.html') && published.has('story-editor/mount.js'), '스토리 편집기 파일도 싣는다');
  assert.match(entry, /__islandSrc\.run\("src\/main\.js"\)/);
  assert.ok(!page.includes('src="src/main.js"'), '모듈 파일을 따로 부르지 않는다');
  assert.ok(map >= 0 && firstPreload > map && packList > firstPreload && main > packList, '순서');
  assert.ok(page.indexOf('id="loader"') > 0 && page.indexOf('id="loader"') < main, '로딩 화면이 main.js 앞에');
  for (const [, href] of page.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)) {
    assert.ok(published.has(href) || plan.external.includes(href), href);
  }
  // 외부 주소는 아티팩트 CSP 가 허용하는 곳만
  for (const [, url] of page.matchAll(/(?:src|href)="(https:[^"]+)"/g)) assert.match(url, /^https:\/\/(cdn\.jsdelivr\.net\/npm\/|fonts\.googleapis\.com|fonts\.gstatic\.com)/);
  // 묶음 목록 = 계획의 묶음 (경로·boot·파일)
  const manifest = JSON.parse(page.match(/<script type="application\/json" id="island-packs">([^<]*)<\/script>/)[1]);
  assert.deepEqual(manifest, plan.manifest);
  assert.deepEqual(manifest.packs.map(p => p.path), plan.packs.map(p => p.path));
  for (const [i, p] of manifest.packs.entries()) {
    assert.equal(p.bytes, plan.packs[i].bytes);
    assert.deepEqual(p.files, plan.packs[i].files.map(f => f.path));
  }
  // 로딩 화면 설정: 모듈 이름은 main.js MODULES, 모듈 수는 게시하는 js 수, 에셋 수는 boot 묶음 안 파일 수
  const cfg = JSON.parse(page.match(/const CFG = (\{.*?\});/)[1]);
  assert.deepEqual(cfg.modules, ['data', 'sky', 'world', 'player', 'ui', 'audio', 'gameplay']);
  assert.equal(cfg.js, plan.publish.filter(f => f.path.endsWith('.js') && f.group !== '스토리 편집기').length);
  assert.equal(cfg.assets, manifest.packs.filter(p => p.boot).reduce((n, p) => n + p.files.length, 0));
  for (const m of cfg.modules) assert.ok(cfg.stages[m].service && cfg.stages[m].label && cfg.stages[m].name, m);
});

test('build-web: 게시 묶음은 제한 안에서 빠짐·겹침 없이', () => {
  const flat = plan.batches.flat().map(f => f.path);
  assert.deepEqual(flat, plan.publish.map(f => f.path));
  plan.batches.forEach((b, i) => {
    assert.ok(b.length <= (i === 0 ? LIMITS.perPublish - 1 : LIMITS.perPublish), `묶음 ${i + 1}: ${b.length}개`);
    assert.ok(b.reduce((s, f) => s + f.bytes, 0) <= LIMITS.publishBytes);
  });
  assert.ok(plan.publish.length + 1 <= LIMITS.perVersion);
  assert.ok(plan.totalBytes <= LIMITS.versionBytes);
});

test('build-web: 255개가 넘으면 첫 묶음 254 + 다음 255 … 로 나눈다', () => {
  const fake = Array.from({ length: 600 }, (_, i) => ({ path: `f${i}.json`, bytes: 10 }));
  assert.deepEqual(makeBatches(fake).map(b => b.length), [254, 255, 91]);
  const big = Array.from({ length: 5 }, (_, i) => ({ path: `m${i}.json`, bytes: 30 * 1024 * 1024 }));
  assert.deepEqual(makeBatches(big).map(b => b.length), [2, 2, 1], '64MB 마다 나눈다');
});

test('build-web: 게시본(파일 하나씩 510개)에서 묶음 빌드로 옮기는 차례 — 지우기 먼저, 어느 때도 511개를 넘지 않는다', () => {
  // 예전 게시본 = 페이지 + 모듈·css + 에셋 하나씩 (+ 새 빌드에서 사라진 파일 하나)
  // 에셋이 늘어 하나씩 다 두면 511 을 넘으므로(M10), 예전 게시본 크기 510 에 맞춰 에셋 일부만 낱개였다고 본다.
  const head = ['index.html', ...plan.publish.filter(f => !f.path.startsWith('packs/')).map(f => f.path)];
  const loose = plan.files.filter(f => f.path.startsWith('assets/')).map(f => f.path).slice(0, Math.max(0, 510 - head.length - 1));
  const live = [...head, ...loose, 'src/old-gone.js'];
  const steps = planTransition(plan.publish, live);
  const have = new Set(live);
  let removing = true;
  for (const step of steps) {
    assert.ok(step.length + 1 <= LIMITS.perPublish, `한 번에 ${step.length + 1}개`);
    for (const f of step) {
      if (f.src == null) { assert.ok(removing, '지우기는 올리기보다 먼저'); assert.ok(have.delete(f.path), f.path); } else { removing = false; have.add(f.path); }
    }
    assert.ok(have.size <= LIMITS.perVersion, `버전 ${have.size}개`);
  }
  assert.deepEqual([...have].sort(), ['index.html', ...plan.publish.map(f => f.path)].sort());
  assert.ok(!steps.flat().some(f => f.path === 'index.html'), '페이지는 file_path 로 올라간다');
  // 목록 글 읽기: list_files 결과 글·JSON 배열·객체
  assert.deepEqual(parseLive('index.html  text/html  41 KB\nsrc/main.js (text/javascript, 3.1 KB)\n  packs/island-1.json 1.7 MB\n12.3 KB\n'), ['index.html', 'src/main.js', 'packs/island-1.json']);
  assert.deepEqual(parseLive('["a/b.json", {"path": "c.js"}]'), ['a/b.json', 'c.js']);
  assert.deepEqual(parseLive('{"x/y.png": "x/y.png"}'), ['x/y.png']);
});

test('build-web: writeWeb 은 페이지·묶음·files.json(게시 경로 → 원본)·build.json·옮기는 차례를 쓴다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'island-web-'));
  try {
    writeWeb(plan, dir, { live: ['index.html', 'assets/env/index.json', ...plan.publish.map(f => f.path)] });
    assert.equal(readFileSync(join(dir, 'index.html'), 'utf8'), plan.page);
    const files = JSON.parse(readFileSync(join(dir, 'files.json'), 'utf8'));
    assert.deepEqual(Object.keys(files), plan.publish.map(f => f.path));
    for (const [k, v] of Object.entries(files)) {
      if (k.startsWith('packs/')) assert.equal(readFileSync(join(ROOT, v), 'utf8'), [...plan.packs, ...plan.srcPacks].find(p => p.path === k).text, `${k} → ${v}`);
      else assert.equal(k, v);
    }
    const info = JSON.parse(readFileSync(join(dir, 'build.json'), 'utf8'));
    assert.equal(info.files, plan.publish.length + 1);
    assert.equal(info.batches.length, plan.batches.length);
    assert.deepEqual(info.packs.map(p => p.hash), [...plan.packs, ...plan.srcPacks].map(p => p.hash), 'build.json 해시에 모듈 묶음도 (바뀐 묶음만 다시 게시)');
    assert.deepEqual(info.packs.filter(p => p.kind === 'src').map(p => p.modules), plan.srcPacks.map(p => p.ids));
    if (plan.batches.length > 1) plan.batches.forEach((b, i) => assert.equal(Object.keys(JSON.parse(readFileSync(join(dir, `files-${i + 1}.json`), 'utf8'))).length, b.length));
    const first = JSON.parse(readFileSync(join(dir, 'publish-1.json'), 'utf8'));
    assert.equal(first['assets/env/index.json'], null, '묶음으로 들어간 예전 경로는 null');
    assert.equal(info.transition[0].remove, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('packs.js: 게시본처럼 — boot 묶음만 먼저, 나머지는 읽을 때, 진행은 파일 수로, 그림은 blob URL, fetch 덮개', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'island-pack-'));
  const saved = { fetch: globalThis.fetch, document: globalThis.document, dispatchEvent: globalThis.dispatchEvent };
  try {
    writeWeb(plan, dir);
    const BASE = 'http://game.test/play/';
    const asked = [], events = [];
    let failOnce = 'packs/items-2.json';
    // 가짜 서버: 페이지 옆 packs/ 만 내준다. 본문은 64KB 씩 흘려 보내서 진행이 묶음 안에서도 움직이는지 본다
    globalThis.fetch = async input => {
      const u = new URL(typeof input === 'string' ? input : input.url, BASE);
      const rel = u.pathname.slice('/play/'.length);
      asked.push(rel);
      if (rel === failOnce) { failOnce = null; return new Response('없음', { status: 404 }); }
      if (!rel.startsWith('packs/') || !existsSync(join(dir, rel))) return new Response('없음', { status: 404 });
      const buf = readFileSync(join(dir, rel));
      let at = 0;
      return new Response(new ReadableStream({ pull(c) { if (at >= buf.length) return c.close(); c.enqueue(buf.subarray(at, at += 64 * 1024)); } }), { status: 200 });
    };
    globalThis.document = { baseURI: `${BASE}index.html`, getElementById: id => (id === 'island-packs' ? { textContent: JSON.stringify(plan.manifest) } : null) };
    globalThis.dispatchEvent = e => { events.push({ ...e.detail }); return true; };
    const P = await import('../src/core/packs.js?game-page');
    assert.equal(P.packed, true);

    // 1) 읽히자마자 boot 묶음만
    const bootPaths = plan.packs.filter(p => p.boot).map(p => p.path);
    assert.deepEqual(asked, bootPaths);
    const spec = await P.readJSON('assets/env/specs/tree.json');
    assert.deepEqual(spec, JSON.parse(read('assets/env/specs/tree.json')));
    assert.deepEqual(await P.readJSON('./assets/env/index.json'), JSON.parse(read('assets/env/index.json')), './ 로 시작해도');
    const bootN = plan.manifest.packs.filter(p => p.boot).reduce((n, p) => n + p.files.length, 0);
    await Promise.all(bootPaths.map(p => P.readJSON(plan.manifest.packs.find(m => m.path === p).files[0])));
    assert.deepEqual({ started: P.loadStats.started, done: P.loadStats.done, failed: P.loadStats.failed }, { started: bootN, done: bootN, failed: 0 });
    // 진행: done 은 줄지 않고, 묶음을 다 받기 전에도 중간 값이 있다 (받은 바이트만큼)
    for (let i = 1; i < events.length; i++) assert.ok(events[i].done >= events[i - 1].done, '진행이 뒤로 가지 않는다');
    assert.ok(events.some(e => e.done > 0 && e.done < bootN && e.ok === null), '묶음 안 중간 진행');

    // 2) 나중 묶음: 처음 읽을 때 한 번만 받는다
    const furnSpec = plan.files.find(f => f.path.startsWith('assets/furniture/specs/')).path;
    const furnPack = packOf.get(furnSpec).path;
    assert.ok(!asked.includes(furnPack));
    const [a, b] = await Promise.all([P.readJSON(furnSpec), P.readJSON(furnSpec)]);
    assert.deepEqual(a, JSON.parse(read(furnSpec)));
    assert.equal(a, b);
    assert.equal(asked.filter(x => x === furnPack).length, 1);

    // 3) 그림: urlNow 는 받기 전 null, url() 은 blob URL (바이트가 원본과 같음), 그다음 urlNow 가 바로 준다
    const icon = plan.files.find(f => f.path.endsWith('.png')).path;
    assert.equal(P.urlNow(icon), null);
    const u = await P.url(icon);
    assert.match(u, /^blob:/);
    assert.ok(Buffer.from(await resolveObjectURL(u).arrayBuffer()).equals(readFileSync(join(ROOT, icon))));
    assert.equal(P.urlNow(icon), u);
    assert.equal(P.urlNow('🐟'), '🐟', '경로가 아니면 그대로');
    assert.equal(P.urlNow('assets/없는/그림.png'), 'assets/없는/그림.png', '묶음 밖이면 그대로');

    // 4) fetch 덮개: 에셋 경로를 직접 fetch 하는 코드(스토리)도 묶음에서 대답, 묶음 밖은 원래 fetch 로
    const story = await (await fetch('assets/story/index.json')).json();
    assert.deepEqual(story, JSON.parse(read('assets/story/index.json')));
    assert.equal((await fetch(`${BASE}packs/nothing.json`)).status, 404);
    assert.equal((await fetch(icon)).headers.get('content-type'), 'image/png');

    // 5) 실패: 묶음이 안 받아지면 그 안 파일 수만큼 실패로 세고, 다시 부르면 다시 받는다
    const itemPath = plan.manifest.packs.find(p => p.path === 'packs/items-2.json')?.files[0];
    if (itemPath) {
      const before = P.loadStats.failed;
      await assert.rejects(P.readJSON(itemPath), /404/);
      assert.equal(P.loadStats.failed - before, plan.manifest.packs.find(p => p.path === 'packs/items-2.json').files.length);
      assert.ok(P.loadStats.failedUrls.includes('packs/items-2.json'));
      // 모델은 묶을 때 법선·가중치를 줄인다 (P40, tools/glb-quantize.mjs) — 원본을 같은 함수로 줄인 것과 같아야 한다
      const want = itemPath.endsWith('.glb.json') ? quantizeGlbJson(read(itemPath)).text : read(itemPath);
      assert.deepEqual(await P.readJSON(itemPath), JSON.parse(want));
    }
    assert.ok(P.packStatus().filter(p => p.boot).every(p => p.state === 'ready'));
  } finally {
    Object.assign(globalThis, saved);
    if (saved.document === undefined) delete globalThis.document;
    if (saved.dispatchEvent === undefined) delete globalThis.dispatchEvent;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('packs.js: 개발 서버처럼 (묶음 목록 없음) — 경로 그대로, 파일을 하나씩', async () => {
  const P = await import('../src/core/packs.js');
  assert.equal(P.packed, false);
  assert.equal(P.urlNow('assets/items/renders/fish-carp_thumb.png'), 'assets/items/renders/fish-carp_thumb.png');
  assert.equal(await P.url('assets/furniture/renders/bed_thumb.png'), 'assets/furniture/renders/bed_thumb.png');
  assert.deepEqual(P.packStatus(), []);
});

test('build-web: M18-P1 계절 바다 생물 모델은 그 계절 묶음에만 (boot 아님, 미리 받기는 그 계절만)', () => {
  const seaPacks = plan.packs.filter(p => /^packs\/sea-(spring|summer|autumn|winter)-\d+\.json$/.test(p.path));
  assert.equal(new Set(seaPacks.map(p => p.season)).size, 4);
  for (const p of seaPacks) {
    assert.ok(!p.boot, `${p.path} 는 처음에 받지 않는다`);
    assert.ok(p.files.every(f => f.path.startsWith('assets/items/models/sea-')), p.path);
  }
  for (const p of plan.packs.filter(p => p.boot)) assert.ok(!p.files.some(f => f.path.startsWith('assets/items/models/')), `${p.path} 에 아이템 모델이 없다`);
});

test('build-web: M20-S3 모듈 묶음 — 모듈마다 한 번씩, 크기 안, 처음 받는 크기가 크게 늘지 않는다', () => {
  const js = plan.files.filter(f => /\.m?js$/.test(f.path)).map(f => f.path).sort();
  assert.deepEqual([...srcOf.keys()].sort(), js, '모든 모듈이 한 번씩');
  assert.equal(plan.srcPacks.flatMap(p => p.ids).length, js.length, '겹침 없음');
  for (const p of plan.srcPacks) {
    assert.ok(p.bytes <= SRC_PACK_BYTES * 1.1 || p.ids.length === 1, `${p.path} ${p.bytes}`);
    assert.match(p.text, /^\/\/ [^\n]*\n(import \* as \$isl_e\d+ from "[^"]+";\n)*const \$isl_def = globalThis\.__islandSrc\.def;\n/);
    for (const [, spec] of p.text.matchAll(/^import \* as \$isl_e\d+ from "([^"]+)";$/gm)) assert.ok(!spec.startsWith('.'), `묶음 맨 위 import 는 바깥 모듈만: ${spec}`);
  }
  // 예전에도 모듈 전부를 modulepreload 로 처음에 받았다 → 묶음 합이 모듈 합보다 10% 넘게 늘지 않게
  const before = plan.files.filter(f => srcOf.has(f.path)).reduce((s, f) => s + f.bytes, 0);
  const after = plan.srcPacks.reduce((s, p) => s + p.bytes, 0);
  assert.ok(after < before * 1.1, `모듈 ${before} → 묶음 ${after}`);
});

test('build-web: M20-S3 모듈 바꾸기 + 실행기 — import·export 모양이 ES 모듈과 같게 돈다', async () => {
  const mods = {
    'src/a.js': [
      "import def, { b as bee, c } from './lib/b.js';",
      "import * as ns from './lib/b.js';",
      "import './side.js';",
      "import { V } from 'ext';",
      'export const [x, y] = [def, bee];',
      'export const { p, q: qq = 3 } = { p: c, q: undefined }, z = ns.c + 1;',
      'export function f() { return counter.n; }',
      "export async function g() { return (await import('./lib/late.js')).default; }",
      'export { y as why };',
      "export default { name: 'a', url: import.meta.url, v: V };",
      "import { counter } from './side.js';",
    ].join('\n'),
    'src/lib/b.js': "const hidden = 1;\nexport default 'B';\nexport const b = 'b', c = 2;\nexport { LATE as late } from './late.js';\n",
    'src/lib/late.js': "export const LATE = await Promise.resolve('late');\nexport default { ok: true };\n",
    'src/side.js': "export const counter = { n: 0 };\ncounter.n++;\nglobalThis.__islOrder.push('side');\n",
  };
  const g = { document: { baseURI: 'https://x.test/game/' } };
  srcRuntime(g);
  const ext = { ext: { V: 'v' } };
  for (const [id, text] of Object.entries(mods)) {
    const t = transformModule(id, text);
    assert.deepEqual(t.problems, [], id);
    const alias = t.externals.map((s, k) => `const $isl_x${k} = ext[${JSON.stringify(s)}];`).join(' ');
    const fn = new Function('ext', `return ${/await Promise/.test(text) ? 'async ' : ''}function ($isl_exp, $isl_req, $isl_dyn, $isl_meta) {${alias}\n${t.body}\n}`)(ext);
    g.__islandSrc.def(id, t.deps, fn);
  }
  globalThis.__islOrder = [];
  try {
    const a = await g.__islandSrc.run('src/a.js');
    assert.deepEqual([a.x, a.y, a.p, a.qq, a.z, a.why], ['B', 'b', 2, 3, 3, 'b']);
    assert.deepEqual({ ...a.default }, { name: 'a', url: 'https://x.test/game/src/a.js', v: 'v' });
    assert.equal(a.f(), 1);
    assert.deepEqual(await a.g(), { ok: true }, '동적 import 는 상대 경로를 그 모듈 기준으로');
    const b = await g.__islandSrc.run('src/lib/b.js');
    assert.equal(b.late, 'late', '다시 내보내기 + top-level await');
    assert.ok(!('hidden' in b));
    assert.deepEqual(globalThis.__islOrder, ['side'], '한 번만 실행');
    await assert.rejects(g.__islandSrc.run('src/none.js'), /게시 모듈 묶음에 없음/);
  } finally { delete globalThis.__islOrder; }
  // 못 다루는 모양은 빌드 오류
  assert.match(transformModule('src/x.js', 'export let n = 1;\n').problems.join(), /export let/);
  assert.match(transformModule('src/x.js', 'let n = 1;\nexport { n };\n').problems.join(), /let\/var/);
  assert.match(transformModule('src/x.js', "export * from './y.js';\n").problems.join(), /못 바꾼 export/);
});
