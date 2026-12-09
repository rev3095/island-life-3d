// 편집기 공용 「✨ AI로 고치기」 (editor-kit/ai-edit.js): 프롬프트 글 · 답 읽기 · 경로 읽고 쓰기, 그리고 세 편집기가 붙이고 게시 목록에 담았는지.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildPrompt, parseReply, clipJSON, getPath, setPath, REPLY_SHAPE } from '../editor-kit/ai-edit.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(`${ROOT}/${p}`, 'utf8');

test('프롬프트: 답 모양 · 경로 규칙 · 지금 값 · 부탁이 다 들어간다', () => {
  const t = buildPrompt({ editor: '요소 편집기', guide: '- 경로 규칙 X', context: { label: '상점', data: { 'rules/shop': { open: 8 } } }, request: '한 시간 일찍' });
  for (const k of [REPLY_SHAPE, '- 경로 규칙 X', '"open": 8', '한 시간 일찍', '요소 편집기', '상점']) assert.ok(t.includes(k), k);
  assert.ok(clipJSON({ a: 'x'.repeat(100) }, 40).includes('생략'));
});

test('답 읽기: 코드 울타리·앞뒤 말·changes 없는 꼴도 읽고, 틀린 모양은 한국어 오류', () => {
  assert.deepEqual(parseReply('좋아요!\n```json\n{ "changes": { "rules/shop/open": 7 }, "note": "일찍" }\n```'), { changes: { 'rules/shop/open': 7 }, note: '일찍' });
  assert.deepEqual(parseReply('{"rules/shop/open": 7}').changes, { 'rules/shop/open': 7 });
  assert.deepEqual(parseReply('{"changes": {}, "note": "못 해요"}'), { changes: {}, note: '못 해요' });
  assert.throws(() => parseReply('그냥 글'), /JSON 을 찾지/);
  assert.throws(() => parseReply('{"changes": [1]}'), /changes/);
  assert.throws(() => parseReply('{"changes": {"a b": 1}}'), /경로/);
});

test('경로 읽고 쓰기: 배열 숫자 칸 · 없는 칸 만들기 · null 은 지움', () => {
  const o = { scenes: { s1: { takes: [{ shots: [{ say: 'a' }] }] } }, presets: { cozy: { rim: 0.2 } } };
  assert.equal(getPath(o, 'scenes/s1/takes/0/shots/0/say'), 'a');
  setPath(o, 'scenes/s1/takes/0/shots/0/say', 'b');
  setPath(o, 'presets/toon/rim', 0.5);
  setPath(o, 'presets/cozy/rim', null);
  assert.equal(o.scenes.s1.takes[0].shots[0].say, 'b');
  assert.deepEqual(o.presets, { cozy: {}, toon: { rim: 0.5 } });
});

test('요소·스타일·스토리 편집기가 붙이고, 게시 목록에 editor-kit/ai-edit.js 가 있다', () => {
  for (const [page, list, key] of [['elem-editor/main.js', 'elem-editor/files.json', 'modules'], ['style-editor.html', 'assets/style/editor-files.json', 'files'], ['story-editor.html', 'assets/story/editor-files.json', 'files']]) {
    assert.ok(read(page).includes('createAiEdit('), `${page} 가 createAiEdit 을 부른다`);
    assert.ok(JSON.parse(read(list))[key].includes('editor-kit/ai-edit.js'), `${list}`);
  }
  for (const p of ['elem-editor.html', 'style-editor.html', 'story-editor.html']) assert.ok(read(p).includes('id="aiEdit"'), `${p} 자리`);
});
