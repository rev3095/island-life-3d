// 게임 안 스토리 편집기 바로 연동: 게임이 주민 초안을 얹는 규칙이 반영 도구(tools/edits.mjs)와 같은지
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyChanges } from '../tools/edits.mjs';
import { applyEdits, applyTalk, liveDoc, liveCol } from '../src/core/live-drafts.js';

const coco = JSON.parse(readFileSync(new URL('../assets/villagers/coco.json', import.meta.url), 'utf8'));

test('live-drafts: 주민 초안 얹기 = tools/edits.mjs applyChanges', () => {
  const lineKeys = Object.keys(coco.lines ?? {});
  const k = lineKeys[0];
  const changes = {
    name: '코코2',
    [`lines/${k}`]: ['새 대사 하나', '새 대사 둘'],
    'traits/0': coco.traits?.[0] ?? 'x',
    'nothing/here': 1,
  };
  if (Array.isArray(coco.gifts?.likes)) changes['gifts/likes/0'] = 'shell';
  assert.deepEqual(applyEdits(coco, changes), applyChanges(coco, changes).out);
  assert.deepEqual(applyEdits({ a: { b: 1, c: 2 } }, { 'a/b': { $delete: true } }), { a: { c: 2 } });
  assert.deepEqual(applyEdits({ r: [{ slug: 'a', v: 1 }] }, { 'r/b': { slug: 'b', v: 2 }, 'r/a': null }), applyChanges({ r: [{ slug: 'a', v: 1 }] }, { 'r/b': { slug: 'b', v: 2 }, 'r/a': null }).out);
});

test('live-drafts: 고칠 수 없는 칸은 얹지 않고, 저장소가 없으면 null', async () => {
  const out = applyTalk(coco, { changes: { version: 99, slug: 'zz', name: '바뀜' } });
  assert.equal(out.version, coco.version);
  assert.equal(out.slug, coco.slug);
  assert.equal(out.name, '바뀜');
  assert.equal(await liveDoc('storyline/main'), null);
  assert.equal(await liveCol('drafts'), null);
});
