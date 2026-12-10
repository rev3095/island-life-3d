# ai-edit — 편집기 공용 「✨ AI로 고치기」 (2026-12-10)

말로 부탁하면 고칠 칸을 바로 편집기 초안(drafts)에 넣는다. 반영은 지금처럼 채팅 "… 반영".

## 길 셋
1. **✨ 바로 고치기** — 그 편집기 아티팩트 안 Claude (`window.claude.use('sample')`). capabilities 에 `sample` 이 있어야 한다 (2026-12-10 요소·스타일 편집기에 더함, 게임은 이미 있음). 없으면 단추가 꺼지고 아래 길을 안내한다.
2. **📋 다른 AI 용 프롬프트 복사 → 📥 AI 답 붙여넣기** — ChatGPT·Gemini·Claude 앱 등 아무 AI 에 붙여넣고 받은 답을 그대로 붙여넣는다.
3. 손으로 같은 JSON 을 붙여넣어도 된다.

답 모양 `{ "changes": { "<경로>": 값 }, "note": "…" }` (코드 울타리·앞뒤 말이 있어도 읽음, `changes` 없이 경로 키만 있어도 읽음). 미리보기(경로 · 지금 → 새 값 · 걸린 칸) → 적용 → 되돌리기 한 번.

## 어디에
| 편집기 | 자리 | 경로 | 적용 |
|---|---|---|---|
| 요소 `elem-editor/main.js` | 상태 칸 밑 `#aiEdit` | `drafts/elem` 과 같은 꼴 (`rules/shop/open`, `items/fish/crucian/price`, `places/shop/phases/day/stock` …) — 프롬프트엔 지금 보는 표·방·지도만 | `setChange` → `saveSoon` |
| 스타일 `style-editor.html` | 오른쪽 판 맨 위 | `presets/<프리셋>/<값>` · `indoor/<프리셋>/<값>` · `sky/<값>` (범위·색 검사) | `setPath(draft.style)` → `touched()` |
| 스토리 `story-editor.html` 장면 탭 (게임 안 `#story` 포함) | 장면 탭 맨 위 | `scenes/<장면 id>/…` (배열은 숫자 칸) | `setPath(work)` → `saveScene` |

모듈 `editor-kit/ai-edit.js` (순수 함수 `buildPrompt`·`parseReply`·`getPath`·`setPath` + 화면 `createAiEdit`), 테스트 `tests/ai-edit.test.mjs`. 게시 목록 세 곳(`elem-editor/files.json` modules · `assets/style/editor-files.json` · `assets/story/editor-files.json` → 게임 `editorFiles()`)에 들어 있다.

## 게시 (2026-12-10)
- 요소 편집기 1796887848-ea68 (B-48 방 탭 등 밀린 21파일 + 페이지, capabilities + sample)
- 스타일 편집기 1796887895-e22c (밀린 25파일 + 페이지, capabilities + sample)
- 게임(스토리 편집기 포함) 1796887914-a3c0 — 다른 세션이 같은 파일로 먼저 게시, ai-edit.js 들어간 것 확인. 묶음 40개는 그대로였다.
- 확인 안 함: 브라우저에서 실제로 눌러 보기 (테스트 최소화 규칙).

## 문서 세션이 반영할 문장
- CLAUDE.md 「편집기와 "요청 확인" 흐름」 끝에: 「요소·스타일·스토리(장면 탭) 편집기에는 공용 「✨ AI로 고치기」(`editor-kit/ai-edit.js`)가 있다 — 편집기 안 Claude(sample)로 바로, 또는 프롬프트 복사 → 다른 AI → 답 붙여넣기로 초안에 넣는다. 새 편집기에 붙일 때는 `createAiEdit(host, { editor, guide, context, get, check, apply, save, restore, writable })` 과 게시 목록에 `editor-kit/ai-edit.js`, capabilities 에 `sample`.」
- 요소·스타일 편집기 capabilities 줄에 `sample` 을 더한다.
