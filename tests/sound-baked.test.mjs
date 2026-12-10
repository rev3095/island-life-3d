// 구운 소리 (sound-split): 매니페스트 assets/sound/baked.json 의 약속 — 브라우저 없이 본다 (tools/bake-sound.mjs --check 와 같은 검사).
// 데이터가 바뀌어 다시 구울 것(stale)·아직 없는 것은 게임이 합성으로 대신하므로 실패가 아니다. 경로·파일·gain 이 틀린 것만 실패.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { BAKED_FILE } from '../src/audio/files.js';
import { loadSound } from '../src/audio/bank.js';
import { checkBaked, bakedUsable, dataHash, bakedFiles, bakedState, entryFiles } from '../src/audio/baked.js';
import { SFX, SFX_NAMES, sfxVariantCount } from '../src/audio/sfx.js';
import { planSpeech, VOICES, voiceCellIndex, voiceCellPlan, VOICE_CELL_VOWELS, VOICE_CELL_ONSETS } from '../src/audio/voice.js';
import { installSound } from '../src/audio/bank.js';
import { audioType, binaryType } from '../src/core/packs.js';
import { PACKS } from '../tools/build-web.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, BAKED_FILE), 'utf8'));
const data = await loadSound(async url => JSON.parse(readFileSync(join(root, url), 'utf8')));
const current = { songs: Object.fromEntries(data.songs.map(s => [s.id, s])), sfx: { ...data.sfx.sfx }, voices: { ...data.voices.voices } };
installSound(data);

test('구운 소리 매니페스트: 경로·파일·gain·곡 길이에 문제가 없다', () => {
  const r = checkBaked(manifest, current, f => existsSync(join(root, f)));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.extra, [], '데이터에 없는 곡·효과음 칸 (node tools/bake-sound.mjs 가 지운다)');
  assert.equal(manifest.format, 'ogg');
});

test('쓸 수 있는지: 해시가 같거나 custom 이면 쓴다, 데이터를 고치면 합성으로', () => {
  const song = current.songs.dawn;
  const e = { file: 'assets/sound/baked/song-dawn.ogg', gain: 1, seconds: 10, hash: dataHash(song) };
  assert.ok(bakedUsable(e, song));
  assert.ok(!bakedUsable(e, { ...song, bpm: song.bpm + 1 }));
  assert.ok(bakedUsable({ ...e, custom: true }, { ...song, bpm: song.bpm + 1 }));
  assert.ok(!bakedUsable(null, song));
});

test('구운 파일은 웹 빌드 sound 묶음에 base64 로 들어간다', () => {
  for (const f of bakedFiles(manifest)) {
    assert.ok(audioType(f) && binaryType(f), f);
    assert.equal(PACKS.find(p => p.test(f))?.name, 'sound', f);
  }
});

test('효과음 여러 벌 (sound-bake-2 ③): 층 값 범위가 있는 것만 여러 벌, 매니페스트 벌 수가 맞고 파일이 다 있다', () => {
  assert.ok(SFX_NAMES.some(n => sfxVariantCount(SFX[n]) > 1), '범위가 있는 효과음이 하나는 있다');
  assert.equal(sfxVariantCount({ layers: [{ kind: 'tone', f: 400, keep: ['f'] }] }), 1, 'keep 목록은 범위가 아님');
  for (const [n, e] of Object.entries(manifest.sfx ?? {})) {
    if (e.custom || !bakedUsable(e, current.sfx[n])) continue;
    assert.equal(e.variants?.length ?? 1, sfxVariantCount(SFX[n]), n);
    for (const f of entryFiles(e)) assert.ok(existsSync(join(root, f)), f);
  }
  const e = { file: 'assets/sound/baked/sfx-x.ogg', gain: 1, hash: 'h', variants: [{ file: 'assets/sound/baked/sfx-x.ogg', gain: 1 }, { file: 'assets/sound/baked/sfx-x-2.ogg', gain: 1.2 }] };
  assert.deepEqual(entryFiles(e), ['assets/sound/baked/sfx-x.ogg', 'assets/sound/baked/sfx-x-2.ogg']);
  assert.deepEqual(entryFiles({ ...e, custom: true }), ['assets/sound/baked/sfx-x.ogg'], '바꿔 끼운 칸은 file 하나만');
  const r = checkBaked({ sfx: { x: e } }, { sfx: { x: {} } }, f => !f.endsWith('-2.ogg'));
  assert.ok(r.errors.some(t => t.includes('sfx-x-2.ogg')), '빠진 벌 파일은 문제');
});

test('목소리 칸 묶음 (sound-bake-2 ②): 글자마다 칸 번호가 있고 지문(JSON)에는 안 들어간다', () => {
  const cells = VOICE_CELL_VOWELS.length * VOICE_CELL_ONSETS.length;
  const plan = planSpeech('가나다라 마바사 아자차카 타파하! hello 123', 'coco');
  for (const s of plan.syllables) assert.ok(s.cell >= 0 && s.cell < cells, String(s.cell));
  assert.ok(!JSON.stringify(plan.syllables[0]).includes('cell'));
  assert.equal(voiceCellIndex('a', 11), 0);
  assert.equal(new Set(Array.from({ length: 19 }, (_, c) => voiceCellIndex('i', c))).size, VOICE_CELL_ONSETS.length, '초성 19개가 첫소리 9무리를 다 쓴다');
  for (let i = 0; i < cells; i++) assert.ok(voiceCellPlan('coco', i).total > 0);
  for (const [id, e] of Object.entries(manifest.voices ?? {})) {
    assert.ok(VOICES[id], id);
    if (!e.custom) assert.equal(e.cells, cells, id);
  }
  const r = checkBaked({ voices: { coco: { file: 'assets/sound/baked/voice-coco.ogg', gain: 1, hash: 'x' } } }, { voices: { coco: {} } });
  assert.ok(r.errors.some(t => t.includes('cellSec')), '칸 길이 없는 목소리 칸은 문제');
});

test('편집기 표시 상태: 구운 파일 · 다시 구워야 함 · 바꿔 끼운 파일 · 합성', () => {
  const song = current.songs.dawn;
  const e = { file: 'assets/sound/baked/song-dawn.ogg', gain: 1, seconds: 10, hash: dataHash(song) };
  assert.equal(bakedState(e, song), 'baked');
  assert.equal(bakedState(e, { ...song, bpm: 1 }), 'stale');
  assert.equal(bakedState({ ...e, custom: true }, { ...song, bpm: 1 }), 'custom');
  assert.equal(bakedState(undefined, song), 'none');
});
