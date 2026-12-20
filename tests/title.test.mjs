// 타이틀 화면 순수 규칙 (src/ui/title-rules.js) · 게임 이름 세렌디피티 · 저장 파일 이름
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import * as R from '../src/ui/title-rules.js';
import { createState } from '../src/core/state.js';
import { parseSave } from '../src/data/save.js';
import { makeSaveFile, saveFileName, peekSaveFile } from '../src/data/savefile.js';

const loc = (search = '', hash = '') => ({ search, hash });

test('건너뛰기: 개발·편집기 링크 · 봇 · 다시 열기 한 번', () => {
  assert.equal(R.skipReason(loc()), null);
  assert.equal(R.skipReason(loc('?quality=low')), null);
  assert.equal(R.skipReason(loc('', '#low')), null);
  assert.equal(R.skipReason(loc('?debug')), null);
  assert.equal(R.skipReason(loc('?story=s05')), 'story');
  assert.equal(R.skipReason(loc('', '#story')), 'story');
  assert.equal(R.skipReason(loc('', '#story-timeline')), 'story');
  assert.equal(R.skipReason(loc('', '#storybook')), null);
  assert.equal(R.skipReason(loc('?check')), 'check');
  assert.equal(R.skipReason(loc('', '#check')), 'check');
  assert.equal(R.skipReason(loc('?date=2027-04-02')), 'date');
  assert.equal(R.skipReason(loc('', '#low&date=2027-04-02')), 'date');
  assert.equal(R.skipReason(loc('', '#date=2027-04-02')), 'date');
  assert.equal(R.skipReason(loc('?tl=m1')), 'storyline');
  assert.equal(R.skipReason(loc('?storyline=draft')), 'storyline');
  assert.equal(R.skipReason(loc(), { tlPreview: true }), 'storyline');
  assert.equal(R.skipReason(loc('?demo')), 'demo');
  assert.equal(R.skipReason(loc('', '#demo')), 'demo');
  assert.equal(R.skipReason(loc('?notitle')), 'notitle');
  assert.equal(R.skipReason(loc('', '#low&notitle')), 'notitle');
  assert.equal(R.skipReason(loc(), { webdriver: true }), 'bot');
  assert.equal(R.skipReason(loc(), { once: true }), 'once');
});

test('이어할 섬: 이름을 정한 저장만', () => {
  const s = createState();
  assert.equal(R.hasProgress(s), false);
  s.player.name = '  ';
  assert.equal(R.hasProgress(s), false);
  s.player.name = '하늘';
  assert.equal(R.hasProgress(s), true);
  assert.equal(R.hasProgress(null), false);
});

test('단추 목록: 저장이 있으면 이어하기가 맨 위', () => {
  assert.deepEqual(R.titleMenu({ hasSave: true }).map(b => b.id), ['continue', 'new', 'load', 'settings', 'quit']);
  assert.deepEqual(R.titleMenu({ hasSave: false }).map(b => b.id), ['new', 'load', 'settings', 'quit']);
  for (const b of R.titleMenu({ hasSave: true })) assert.ok(b.label && b.hint, b.id);
});

test('위아래 고르기는 끝에서 반대쪽으로 돈다', () => {
  assert.equal(R.moveIndex(5, 0, -1), 4);
  assert.equal(R.moveIndex(5, 4, 1), 0);
  assert.equal(R.moveIndex(5, 2, 1), 3);
  assert.equal(R.moveIndex(5, -1, 1), 0);
  assert.equal(R.moveIndex(5, -1, -1), 4);
  assert.equal(R.moveIndex(0, 0, 1), -1);
});

test('저장 요약: 일차 · 섬 · 이름 · 도토리 · 마지막 플레이', () => {
  const now = new Date(2026, 11, 20, 15, 0).getTime();
  assert.equal(R.lastPlayed(new Date(2026, 11, 20, 14, 5).getTime(), now), '오늘 14:05');
  assert.equal(R.lastPlayed(new Date(2026, 11, 19, 21, 30).getTime(), now), '어제 21:30');
  assert.equal(R.lastPlayed(new Date(2026, 11, 3, 9, 0).getTime(), now), '12월 3일');
  assert.equal(R.lastPlayed(new Date(2025, 11, 3, 9, 0).getTime(), now), '2025년 12월 3일');
  assert.equal(R.lastPlayed(null, now), '');
  const s = createState();
  s.player.name = '하늘'; s.island.name = '세렌디피티 섬'; s.wallet.acorns = 1200;
  s.archive = { days: [{ n: 1 }, { n: 3 }] };
  const sum = R.saveSummary(s, { savedAt: new Date(2026, 11, 20, 14, 5).getTime(), now });
  assert.deepEqual(sum, { player: '하늘', island: '세렌디피티 섬', day: 3, acorns: 1200, last: '오늘 14:05' });
  assert.equal(R.summaryLine(sum), '3일차 · 세렌디피티 섬 · 하늘 · 🌰 1,200 · 오늘 14:05');
  assert.equal(R.saveSummary(createState()).day, null);
});

test('타이틀 카메라는 섬 가운데를 본다', () => {
  const a = R.orbitAt(0, { cx: 3, cz: -2, radius: 20 }), b = R.orbitAt(30, { cx: 3, cz: -2, radius: 20 });
  assert.equal(a.lx, 3); assert.equal(a.lz, -2);
  assert.ok(Math.abs(Math.hypot(a.x - 3, a.z + 2) - 20) < 1e-9);
  assert.notEqual(a.x, b.x);
});

test('게임 이름 세렌디피티 · 저장 파일 이름 · 예전 이름 파일도 불러오기', () => {
  assert.equal(R.GAME_TITLE, '세렌디피티');
  assert.equal(saveFileName({ day: 5 }), '세렌디피티-저장-5일차.json');
  const st = createState();
  st.player.name = '하늘';
  const text = makeSaveFile(st, { now: 1, savedAt: 1, day: 5 });
  assert.equal(JSON.parse(text).app, '세렌디피티');
  // app 칸이 다른 예전 파일 — 불러오기는 파일 이름·app 을 보지 않는다
  const old = JSON.stringify({ ...JSON.parse(text), app: '예전 판' });
  assert.equal(peekSaveFile(old).ok, true);
  assert.equal(parseSave(old).ok, true);
  assert.equal(parseSave(old).data.state.player.name, '하늘');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<title>세렌디피티<\/title>/);
  const strings = JSON.parse(readFileSync(new URL('../assets/ui/strings.json', import.meta.url), 'utf8'));
  assert.equal(JSON.stringify(strings).includes(BANNED), false);
});

// 절대 규칙 (2026-12-20 사용자): 예전 이름은 어디에도 쓰지 않는다 — 저장소의 모든 글 파일을 훑는다 (그림·글꼴은 docs/notes/title-screen.md 목록)
const BANNED = '포근' + '섬';
test('예전 이름이 어느 글 파일에도 없다 (화면·대사·편집기·보드·문서·테스트)', () => {
  const files = execSync('git ls-files', { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).split('\n')
    .filter(f => /\.(m?js|json|jsonc|html|css|md|txt|cs|py|sql|uss|uxml|yml|yaml)$/i.test(f));
  const hits = files.filter(f => { try { return readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes(BANNED); } catch { return false; } });
  assert.deepEqual(hits, []);
});
