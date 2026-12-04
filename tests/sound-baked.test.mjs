// 구운 소리 (sound-split): 매니페스트 assets/sound/baked.json 의 약속 — 브라우저 없이 본다 (tools/bake-sound.mjs --check 와 같은 검사).
// 데이터가 바뀌어 다시 구울 것(stale)·아직 없는 것은 게임이 합성으로 대신하므로 실패가 아니다. 경로·파일·gain 이 틀린 것만 실패.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { BAKED_FILE } from '../src/audio/files.js';
import { loadSound } from '../src/audio/bank.js';
import { checkBaked, bakedUsable, dataHash, bakedFiles } from '../src/audio/baked.js';
import { audioType, binaryType } from '../src/core/packs.js';
import { PACKS } from '../tools/build-web.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, BAKED_FILE), 'utf8'));
const data = await loadSound(async url => JSON.parse(readFileSync(join(root, url), 'utf8')));
const current = { songs: Object.fromEntries(data.songs.map(s => [s.id, s])), sfx: { ...data.sfx.sfx } };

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
