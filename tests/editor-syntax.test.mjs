// 편집기 페이지의 인라인 모듈 스크립트와 편집기 모듈이 문법 오류 없이 읽히는지 (2026-12-13 — join('\n') 이 진짜 줄바꿈으로 들어가 요소·스타일·스토리 편집기가 통째로 멈췄던 일).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(`${ROOT}/${p}`, 'utf8');
const check = (src, type = 'module') => spawnSync(process.execPath, [`--input-type=${type}`, '--check'], { input: src, encoding: 'utf8' });
const PAGES = readdirSync(ROOT).filter(f => /editor.*\.html$|^editors\.html$/.test(f));
const MODULES = ['editor-kit', 'elem-editor', 'story-editor'].filter(d => existsSync(`${ROOT}/${d}`))
  .flatMap(d => readdirSync(`${ROOT}/${d}`).filter(f => /\.m?js$/.test(f)).map(f => `${d}/${f}`));

test('편집기 페이지 인라인 스크립트 문법', () => {
  const bad = [];
  for (const p of PAGES) {
    const html = read(p);
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/type=["']?(application\/json|importmap|text\/plain)/.test(m[1])) continue;
      const r = check(m[2], /type=["']?module/.test(m[1]) ? 'module' : 'commonjs');
      if (r.status !== 0) bad.push(`${p}: ${r.stderr.split('\n').slice(0, 3).join(' ')}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('편집기 모듈 문법 (editor-kit · elem-editor · story-editor)', () => {
  const bad = MODULES.filter(p => check(read(p)).status !== 0);
  assert.deepEqual(bad, []);
});
