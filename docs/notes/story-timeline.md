# 스토리 타임라인 · 프롤로그 · 튜토리얼 편집 (브랜치 `story-timeline`, 포트 4320)

사용자 요청 (2026-12-03): ① 플레이어 기준 리얼타임 타임라인(시작·5·10·15·30분·1·2시간)에 스토리보드·튜토리얼·등장인물 등장 시점 ② 마일스톤 직접 등록(시점 + 발동 조건, 옮기기·지우기) ③ 비주얼 노벨 편집기식 씬 제작(대사·캐릭터·표정·연출·메모·퀘스트·아이템 지급) ④ 프롬프트로 바로 연출. 진행 중 더한 요청: ⑤ 튜토리얼만 따로 편집하는 탭 (게임 설계·동선·유저 플로우를 보며 직접 다시 짬) ⑥ 프롤로그만 따로 편집하는 세부 탭 (전면 개정 예정).
결정 (사용자 답): 편집기 자리 = **기존 스토리 편집기에 새 탭** · 게임 실행기 = **대사·이벤트·간단 연출 + 3D 동선까지 전부**.

## 만든 것

| 파일 | 내용 |
|---|---|
| `src/gameplay/storyline/rules.js` | 순수 규칙 (편집기·게임·테스트 같이): 눈금·축(눈금 사이 같은 너비) · 표정 `FACES` · 스텝 종류 `STEP_KINDS` · 발동 조건 `CONDITIONS`/`isDue` · 퀘스트 목표 `GOALS`/`goalHit` · **`compile(마일스톤)` → 컷신 장면 객체**(story 재생기 모양) + 효과 목록 · `checkMilestone` · 프롬프트 `mockDraft`/`draftPrompt`/`parseDraft` |
| `src/gameplay/storyline/index.js` | 게임 모듈 `storyline` (story 다음): 플레이 시간 `state.storyline.playMs`(실제 프레임 dt, 한 프레임 0.25초까지) · 1초마다 발동 검사 → 창·장면·집 안이 아닐 때 0.8초 뒤 재생 · 프롤로그 칸 · 퀘스트(오른쪽 위 📌 칸, 진행·보상) · 아이템/도토리 지급 |
| `assets/storyline/storyline.json` | `lanes`·`baseline`(지금 흐름 어림값 — 코드에서 뽑음, ≈) · `prologue {on, beats}` · `milestones` (예시 「두부의 낚시 한 수」 = 대사·고르기 갈래·배우 걷기·카메라·나무 3개 지급·퀘스트) |
| `assets/intro/tutorial.json` | 첫날 할 일 설계 (지금 코드 값 그대로 뽑음): 단계(순서·아이콘·이름·어디로·하는 법·화살표·끝나는 때) · 막힘 시간 · 선물 · 처음 소개 카드 |
| `src/gameplay/intro/rules.js` `applyTutorial`·`TUTORIAL_DEFAULT`·`customDone` · `intro/index.js` | intro 가 시작할 때 tutorial.json 을 읽어 STEPS·STEP_IDS·HINTS·STUCK·INTRO_CARDS 를 그 자리에서 바꿈. 새 단계는 `done.event`(+ `field`=`value`)로 끝남. `intro` 는 늘 첫 단계 |
| `src/gameplay/story/layer.js`·`story.css`·`index.js` | **VN 대사 상자** (이름표 색·표정 이모티콘·글, `shot.say`) · 글 선택지 단추 (`.st-opt.is-text`) — 옛 장면은 영향 없음 |
| `story-editor/timeline.js` + `story-editor.html` | 탭 셋 **⏱ 타임라인 · 🌅 프롤로그 · 🧭 튜토리얼** (장면 탭 다음). 머리 상태 칸·탭 숫자에 바뀐 것이 합쳐짐 |
| `tools/apply-storyline.mjs` | "스토리 반영" 몫: `storyline/main`·`tutorial/main` → 파일 (`--dry`, 검사 걸리면 안 씀, version +1) |
| `tools/build-web.mjs` · `tests/hub.test.mjs` | 게시본 `island` 묶음(boot)에 `assets/storyline/`·`assets/intro/` · 홈 목록 테스트는 TABS 에 `'villager'` 가 있는지만 본다 (탭 순서가 바뀜) |
| `tests/storyline.test.mjs` | 8개: 축 · 파일 모양 · 발동 · 컴파일(갈래·건너뛰기·효과) · 퀘스트 · 목업 초안 · 튜토리얼 파일 = 코드 기본값 · 반영 도구 |

## 씬 스텝 → 게임 재생 (3D 동선까지)
새 재생기를 따로 만들지 않고, 스텝을 **기존 컷신 재생기의 장면 객체로 컴파일**해 `story.preview(scene)` 으로 튼다 → 배우 걷기·바라보기·카메라 크기/각도/움직임·가림 당기기·전환·음악·효과음을 그대로 다 쓴다.
- 보이는 스텝(대사 `say` · 해설 `narrate` · 고르기 `choice` · 멈춤 `effect.wait` · 배우 `hold`) 하나 = 컷 하나. 그 앞의 배우·카메라·연출 스텝은 그 컷에 쌓인다. 대사 컷은 `wait`(A/Space 로 넘김) + `say {name, text, color}` → VN 상자, 말한 배우 머리 위엔 표정 이모티콘 (활짝·반함은 기뻐하기 동작).
- 카메라 스텝이 아직 없으면 말하는 배우를 허리 위로 저절로 잡는다.
- 고르기 선택지·건너뛰기 `jump` 의 대상 스텝 → 그 스텝이 보이는 컷 id 로 (`goto`).
- 퀘스트·지급 스텝은 다음 컷이 시작될 때(`story:shot`) 실행, 뒤에 컷이 없으면 장면이 끝난 뒤. 컷신 재생 스텝 `scene` 은 단위를 나눠 `story.play(id)`.
- 장면 id 는 `tl-<마일스톤 id>` (preview 라 본 기록 없음), 발동 기록은 `state.storyline.fired`.

## 발동 조건 (`when`, 모두 맞아야) — 시점 `at`(플레이 분)이 지난 뒤
`tutorial` 첫날 단계 · `scene` 컷신 본 뒤 · `milestone` · `quest` 끝냄 · `event` (기록하는 이벤트 `rules.EVENTS`) · `day` n일째 · `hour` 게임 시각 범위(새벽은 24+) · `place` 자리 가까이 · `item` 가방에.

## 프롤로그 (`storyline.json prologue`)
칸 넷 = 옛 s01(이름 직후) · s02(밤톨 안내 뒤) · s03(첫날 선물 뒤) · s04(다음 날) 자리. **켜기(`on`) + 스텝이 있는 칸만** 그 칸의 옛 컷신을 본 것으로 적고(`state.story.seen[s0n] = 'prologue'`) 이 씬을 튼다 — 한 칸씩 고쳐 나가도 된다. 칸 언제 = `named`·`guide-done`·`firstday-done`·`next-day`(앞 칸 뒤 다음 날)·`after-beat`. 편집기 「옛 컷신을 스텝으로 가져오기」 = 옛 장면의 카메라·배우·자막을 스텝으로 옮겨 고쳐 쓰기. 이름 정하기 창·밤톨 첫 안내 대화·첫날 할 일은 흐름 그림에 고정 칸으로 보이고 각각 주민 탭·튜토리얼 탭으로 링크.

## 편집기
- **⏱ 타임라인**: 줄 = 튜토리얼 · 컷신 · 등장인물 · 놀이 열림 (어림, 점선) + 📍 마일스톤 (끌어서 시점 옮기기). 「2시간 뒤까지」 켜면 4·8·16·24·48시간 눈금이 붙는다. 마일스톤을 고르면 아래 세 칸: 정보(제목·시점·조건·자리·한 번만·끄기·메모) · 🎞 씬 스텝 (말/무대/일/흐름 묶음으로 더하기, ↑↓⧉✕, 표정 단추, 선택지 갈래, 퀘스트·보상, 아이템 자동 완성) · 👀 미리 보기 (VN 화면 흉내 + 위에서 본 무대 판 — 배우 자리·걷는 길·카메라 쪽, 판을 누르면 배우 자리, Shift = 걸어갈 곳, ▶ 차례로 보기, 로컬은 🎮 게임에서 보기 = `index.html?tl=<id>&storyline=draft`).
- **✨ 프롬프트로 바로 연출**: 아티팩트면 `window.claude.use('sample')` (quick) 에 `draftPrompt` → JSON 씬 초안 → 「이 씬에 덮어쓰기 / 뒤에 붙이기 / 새 마일스톤으로」. 로컬·실패 시 `mockDraft` (낱말로 자리·시간대·인물·아이템을 짐작, 없는 이름은 메모에 적고 주민으로 대신).
- **🧭 튜토리얼**: 단계 카드(순서 ↑↓ · 끄기 · 이름·어디로·하는 법 키보드/휴대폰 · 화살표 · 새 단계의 끝나는 때 이벤트), 막힘 시간, 처음 소개 카드, 🗺 동선 그림(켠 단계 순서대로 섬 위 길), 게임 목록 미리 보기, 어림 시간.
- 저장: `storyline/main {milestones, prologue}` · `tutorial/main {steps, stuck, reward, cards}` (로컬 `assets/review/story-storyline.json`·`story-tutorial.json`).

## "스토리 반영" 에 더할 순서
`db_get storyline/main`·`tutorial/main` → 파일로 받아 `node tools/apply-storyline.mjs <storyline.json> --tutorial <tutorial.json> --dry` → 적용 → 테스트 → 게임에서 `?tl=<id>` 로 확인 → 커밋 → 편집기 다시 게시 (`assets/storyline/storyline.json`·`assets/intro/tutorial.json`).
**게시할 때 capabilities 에 `sample` 을 더해야** 프롬프트 초안이 보는 사람의 Claude 로 돈다 (지금 스토리 편집기 선언은 `db`·`user`). 새 컬렉션 `storyline`·`tutorial` 은 기본 규칙으로 충분.

## 확인 안 한 것 (사용자 원칙)
게임·편집기를 브라우저로 열어 보지 않았다 — 스크린샷·자동 플레이 없음. `node --test` 만. 그래서 화면에서 안 본 것: 편집기 세 탭 배치·끌기, VN 상자 위치(휴대폰 포함)·글 선택지 단추, 예시 마일스톤이 실제로 7분 뒤 「나무 흔들기」 다음에 뜨는지, 퀘스트 📌 칸이 HUD 시계·다른 칸과 겹치는지, 프롤로그를 켰을 때 s01 자리 대체.

## 문서 세션이 반영할 문장
- CLAUDE.md 「스토리와 "스토리 반영" 흐름」: 「**스토리 타임라인** (`src/gameplay/storyline/`, 데이터 `assets/storyline/storyline.json`): 플레이 경과 시간(`state.storyline.playMs`) + 발동 조건이 맞은 마일스톤의 VN 씬 스텝을 `rules.compile` 로 컷신 장면 객체로 바꿔 story 재생기로 튼다 (대사 상자 `shot.say`), 퀘스트(📌)·아이템 지급은 storyline 이. 프롤로그 칸(`prologue`, 켜고 스텝을 쓴 칸만 옛 s01–s04 대신). 첫날 튜토리얼 설계는 `assets/intro/tutorial.json` (intro 가 `applyTutorial` 로 코드 기본값에 얹음). 스토리 편집기 탭 ⏱ 타임라인 · 🌅 프롤로그 · 🧭 튜토리얼 (`story-editor/timeline.js`, 저장 `storyline/main`·`tutorial/main`, 반영 `tools/apply-storyline.mjs`). 개발 `?tl=<id>` · `?storyline=draft`. 노트 `docs/notes/story-timeline.md`.」
- CLAUDE.md 「게임 런타임」 모듈 줄: gameplay 하위 모듈에 `storyline/`.
- 상위 `.claude/launch.json` 에 항목 (이 세션은 그 폴더를 못 고침): `{ "name": "story-timeline", "runtimeExecutable": "node", "runtimeArgs": ["island-worktrees/story-timeline/dev-server.mjs", "--port=4320"], "port": 4320 }`.

## 게임 안 스토리 편집기 · 바로 연동 (story-live, 2026-12-09)
사용자 요청: "업데이트 후 열어 줘, 바로 연동되게". 결정(묻지 않고 추천안): 아티팩트는 서로의 저장소를 못 읽으므로 **편집기를 게임 아티팩트 안으로** 옮겨 같은 저장소를 쓴다.
- 주소 https://claude.ai/artifact/73gDyHVhfveR7ESQ23JrbJ#story (탭은 `#story-<탭>` — `#story-timeline` 등). 게임 페이지 시작 스크립트(`build-web.mjs`)가 해시를 보고 게임 대신 `story-editor/mount.js` 를 부른다 (편집기 페이지를 받아 css·본문·모듈을 끼움, `globalThis.__storyEmbed`). 해시가 바뀌어 게임↔편집기가 갈리면 새로 고침.
- 게임은 게시본에서 `src/core/live-drafts.js liveDoc` 로 `storyline/main`·`tutorial/main` 을 읽는다 — 저장소 뿌리 규칙 read admin 이라 **주인 계정만** 편집기 저장본, 다른 사람은 파일 그대로 ("스토리 반영"으로 파일에 넣어야 모두에게).
- 편집기 「🎮 게임에서 보기」 = 그 마일스톤 id 를 sessionStorage `island-tl-preview` 에 두고 게임으로 (storyline 이 `takePreviewId` 로 한 번 튼다). 머리 「🎮 게임으로 (바로 연동)」.
- 게임 capabilities 에 `sample` 추가 (프롬프트 초안). 예전 편집기 링크(NrmMmozFXQCdiw1oQMxCyF)는 남기고 머리에 새 위치 안내. 예전 저장소는 비어 있어 옮길 것 없었음.
- 장면 초안(`drafts/<장면>`)·주민 글(`talk/*`)·그 밖의 글(`texts/*`)은 아직 게임이 바로 읽지 않는다 — "스토리 반영" 그대로.
- 확인 안 함: 로그인한 주인 계정으로 저장·게임 반영 (내장 브라우저가 로그인 안 된 상태에서 편집기 화면이 뜨는 것만 봄).

### 문서 세션이 반영할 문장
- CLAUDE.md 「스토리 편집기」 줄: 「게임 안 스토리 편집기 `#story` (게임 아티팩트, 같은 저장소 — 타임라인·프롤로그·튜토리얼 저장본을 주인 계정 게임이 바로 읽음, `story-editor/mount.js`·`src/core/live-drafts.js`). 예전 링크 NrmMmozFXQCdiw1oQMxCyF 는 안내만.」
- CLAUDE.md 웹 배포: 게임 게시 파일에 스토리 편집기 파일(저장소 경로 그대로, `editorFiles()`)이 같이 들어가고, 게임 capabilities 는 `db`·`downloads`·`user`·`sample`.

### 장면·주민 대사도 바로 연동 (2026-12-09, 사용자 요청 "장면 주민 대사도 바로 연동")
- 장면: story 모듈이 게시본에서 `drafts/<장면 id>` (`scene`·`removed`) 와 `timeline/main.rows` 를 읽어 파일 장면을 덮는다 (`live-drafts.js liveCol`).
- 주민: `town/people.js` 가 `talk/<slug>.changes` 를 편집 칸(`EDITABLE`)만 주민 파일에 얹는다 (`applyTalk` = `tools/edits.mjs applyChanges` 와 같은 규칙, `tests/live-drafts.test.mjs`). 편집기 화면(`__storyEmbed`)·로컬은 얹지 않음. 생일(`rules`)·그 밖의 글(`texts/*`)은 아직 "스토리 반영".
- 이것도 주인 계정만 (저장소 읽기 admin). 확인 안 함: 로그인한 계정으로 게임에서 고친 장면·대사가 나오는지.

### 편지·그 밖의 글도 바로 연동 (2026-12-10)
- 편지는 주민 파일 `lines.letters` 라 주민 초안(`talk/<slug>`)과 함께 이미 얹힌다 (mail.js 는 people.js PEOPLE 을 씀).
- 그 밖의 글: `src/core/assets.js loadJSON` 이 글 파일 여섯(night·events·tour·daily·pairs·lighthouse)을 읽을 때 `texts/<id>.changes` (글 값만)를 `applyEdits` 로 얹는다. 주인 계정 게시본만, 편집기 화면은 안 얹음.
- 생일: `assets.js loadJSON` 이 rules.json 을 읽을 때 `talk/*` 의 `rules["birthdays/dates/<slug>"]` 를 얹는다. 이제 스토리 편집기 저장본은 모두 주인 계정 게임에 바로 들어간다 (모두에게는 여전히 "스토리 반영").
