// day-archive: 일차별 진도 아카이브 규칙 (src/gameplay/archive/rules.js) · PC 저장 파일 (src/data/savefile.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/gameplay/archive/rules.js';
import { createState } from '../src/core/state.js';
import { createSave, parseSave } from '../src/data/save.js';
import { makeSaveFile, saveFileName, peekSaveFile, compareWarn, FILE_KIND } from '../src/data/savefile.js';
import { fakeStorage } from './helpers.mjs';

test('새 저장: 첫 기록은 1일차, 다음 게임 날은 2일차 (건너뛴 날은 세지 않음)', () => {
  const s = {};
  assert.equal(R.today(s, '2026-12-01').n, 1);
  assert.equal(R.today(s, '2026-12-01').n, 1);
  assert.equal(R.today(s, '2026-12-05').n, 2);
  assert.equal(s.archive.days.length, 2);
  // 날짜 흉내로 뒤로 가도 새 칸을 만들지 않는다
  assert.equal(R.today(s, '2026-12-03').d, '2026-12-05');
  assert.equal(R.today(s, 'nope'), null);
});

test('예전 저장(기록 없음)은 첫날부터 센 날로 이어서 쌓는다', () => {
  const s = { flags: { firstday: { finished: '2026-12-01' } } };
  assert.equal(R.today(s, '2026-12-03').n, 3);
  assert.equal(R.firstDayNumber({ flags: { firstday: { finished: true } } }, '2026-12-03'), 1);
});

test('note: 횟수 · 목록은 겹치면 한 번, LIST_CAP 까지 · 없는 종류는 무시', () => {
  const s = {};
  R.note(s, '2026-12-01', 'fish', 'fish.carp');
  R.note(s, '2026-12-01', 'fish', 'fish.carp');
  for (let i = 0; i < 10; i++) R.note(s, '2026-12-01', 'fish', `fish.x${i}`);
  const d = R.currentDay(s);
  assert.equal(d.c.fish, 12);
  assert.equal(d.l.fish.length, R.LIST_CAP);
  assert.equal(R.note(s, '2026-12-01', 'nope'), null);
  R.note(s, '2026-12-01', 'fossil', 'x');
  assert.equal(d.l.fossil, undefined);   // 목록 없는 종류
  assert.equal(R.noteOnce(s, '2026-12-01', 'talk', '모찌'), true);
  assert.equal(R.noteOnce(s, '2026-12-01', 'talk', '모찌'), false);
  assert.equal(d.c.talk, 1);
});

test('요약 문장: 우선순위대로 셋 + 도토리, 이어 말과 끝맺음', () => {
  const s = {};
  R.note(s, '2026-12-01', 'fish', 'a', 3);
  R.note(s, '2026-12-01', 'donate', 'b', 2);
  R.earn(s, '2026-12-01', 1200);
  const say = R.summarize(R.currentDay(s));
  assert.equal(say, '박물관에 2점 기증하고, 물고기 3마리를 잡고, 도토리 1,200개를 벌었어요!');
  R.note(s, '2026-12-01', 'event', '🌸봄 꽃놀이');
  assert.match(R.summarize(R.currentDay(s)), /^🌸봄 꽃놀이에 함께하고, /);
  assert.equal(R.summarize(null, { empty: '없음' }), '없음');
  assert.equal(R.summarize({ c: {}, l: {}, a: 0 }, { empty: '쉼' }), '쉼');
  const named = R.summarize({ c: { bond: 1 }, l: { bond: ['모찌(친구)'] }, a: 0 });
  assert.equal(named, '모찌(친구) 님과 더 친해졌어요!');
});

test('lines: 보이는 순서와 목록 종류', () => {
  const s = {};
  R.note(s, '2026-12-01', 'craft', 'furn.chair');
  R.note(s, '2026-12-01', 'event', '행사');
  const ls = R.lines(R.currentDay(s));
  assert.deepEqual(ls.map(l => l.kind), ['event', 'craft']);
  assert.equal(ls[1].listKind, 'item');
});

test('크기 줄이기: 오래된 날은 목록을 버리고, MAX_DAYS 를 넘으면 지운다', () => {
  const s = {};
  const key = i => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
  for (let i = 0; i < R.MAX_DAYS + 5; i++) R.note(s, key(i), 'fish', 'f');
  const a = s.archive;
  assert.equal(a.days.length, R.MAX_DAYS);
  assert.deepEqual(a.days[0].l, {});
  assert.equal(a.days[0].c.fish, 1);
  assert.deepEqual(a.days.at(-1).l.fish, ['f']);
  assert.equal(a.days.at(-1).n, R.MAX_DAYS + 5);
});

test('진행도: 도감·박물관 % · 친구 수 · 이야기', () => {
  const p = R.progress({
    encyclopedia: { fish: ['a', 'b'], bug: ['c'] }, museum: { fish: ['a'], fossil: ['f'] },
    villagers: { mochi: { friendship: 35 }, pado: { friendship: 65 }, nuri: { friendship: 0 } },
    caughtTotal: 6, museumTotal: 10, tiers: [['new', 0], ['known', 10], ['friend', 30], ['close', 60], ['best', 90]],
    scenes: { seen: 1, total: 4 },
  });
  assert.deepEqual(p.dex, { n: 3, total: 6, pct: 50 });
  assert.equal(p.museum.pct, 20);
  assert.deepEqual(p.friends, { n: 3, friend: 2, close: 1, avg: 33 });
  assert.equal(p.story.pct, 25);
  assert.equal(R.progress().dex.pct, 0);
});

test('PC 저장 알림: 기록 시작부터 every 일, 하루 한 번, 끄면 없음, 저장하면 다시 셈', () => {
  const s = {};
  R.today(s, '2026-12-01');
  assert.equal(R.backupDue(s, '2026-12-01').due, false);   // 1일
  R.today(s, '2026-12-02'); R.today(s, '2026-12-03');
  assert.deepEqual(R.backupDue(s, '2026-12-03'), { due: true, days: 3 });
  s.archive.backup.nagged = '2026-12-03';
  assert.equal(R.backupDue(s, '2026-12-03').due, false);
  R.markBackup(s, { at: 5, dayKey: '2026-12-03' });
  assert.equal(s.archive.backup.n, 3);
  R.today(s, '2026-12-04');
  assert.equal(R.backupDue(s, '2026-12-04').days, 1);
  s.archive.backup.remind = false;
  for (const k of ['2026-12-05', '2026-12-06', '2026-12-07']) R.today(s, k);
  assert.equal(R.backupDue(s, '2026-12-07').due, false);
});

test('PC 저장 파일: 이름 · 왕복 (parseSave) · 형식 버전 · 비교 경고', () => {
  assert.equal(saveFileName({ day: 3 }), '세렌디피티-저장-3일차.json');
  assert.match(saveFileName({ now: new Date(2026, 11, 17).getTime() }), /^세렌디피티-저장-20261217\.json$/);
  const st = createState();
  st.player.name = '나'; st.island.name = '세렌디피티 섬'; st.wallet.acorns = 777;
  R.note(st, '2026-12-01', 'fish', 'fish.crucian');
  const text = makeSaveFile(st, { now: 10, savedAt: 9, day: 1 });
  const raw = JSON.parse(text);
  assert.equal(raw.kind, FILE_KIND);
  assert.equal(raw.day, 1);
  assert.deepEqual(peekSaveFile(text), { ok: true, file: { day: 1, format: 1, exportedAt: 10 } });
  const parsed = parseSave(text);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.state.wallet.acorns, 777);
  assert.equal(parsed.data.state.archive.days[0].c.fish, 1);   // 기록도 같이 옮겨진다
  // 더 새 형식은 거절 (peek · parseSave 둘 다)
  const newer = JSON.stringify({ ...raw, format: 99 });
  assert.equal(peekSaveFile(newer).ok, false);
  assert.equal(parseSave(newer).ok, false);
  assert.equal(peekSaveFile('{bad').ok, false);
  assert.deepEqual(peekSaveFile('POGEUN-SAVE 1 abc'), { ok: true, file: null });
  // 불러오기 → 이 브라우저 저장에 써 넣기
  const storage = fakeStorage();
  const target = createState();
  const save = createSave({ state: target, storage });
  assert.equal(save.importText(text).ok, true);
  assert.equal(JSON.parse(storage.getItem(save.key)).state.wallet.acorns, 777);
  assert.match(compareWarn({ curDay: 5, fileDay: 3 }), /5일차.*3일차/);
  assert.match(compareWarn({ curSavedAt: 10, fileSavedAt: 5 }), /먼저 저장/);
  assert.equal(compareWarn({ curDay: 3, fileDay: 5 }), '');
});
