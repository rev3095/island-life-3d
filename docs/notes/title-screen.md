# title-screen — 게임 이름 「세렌디피티」 · 타이틀 화면 (2026-12-20)

사용자 요청: 게임 이름을 「세렌디피티」로 하고, 일반 게임처럼 타이틀 화면(시작·불러오기·설정·종료)을 띄운 뒤 게임을 진행. 공모전 컨셉 「우연한 만남 · 세렌디피티」.
브랜치 `title-screen` (worktree `../island-worktrees/title-screen`). 확인 안 함: 브라우저·자동 플레이·스크린샷 (규칙대로 단위 테스트만).

## 1. 게임 이름

- **절대 규칙 (2026-12-20 사용자)**: 게임 이름·섬 지명 모두 「세렌디피티」 — 예전 이름은 로딩 화면부터 대사·편집기·검수 보드·문서·테스트까지 어디에도 쓰지 않는다 (`tests/title.test.mjs` 가 모든 글 파일을 훑는다). 섬 지명은 「세렌디피티 섬」 (기본 섬 이름 `DEFAULT_NAMES.island`, 이름 정하기 첫 칸·주사위 추천 「세렌디피티」).
- 바꾼 곳: `index.html` `<title>`·홈 화면 이름·캔버스 이름표 · 로딩 화면 `tools/web-loader.html` · 문구 `assets/ui/strings.json loader.title` (v7, 새 키 3개 `phone.set.toTitle*`) · 로고 그림 설명 `assets/ui/images.json` · HUD 로고 기본 글 `ui/hud.js` · 저장 글 머리 줄 `# 세렌디피티 저장 — …` · 저장 오류 글 · PC 저장 파일 `app: '세렌디피티'`, 이름 `세렌디피티-저장-N일차.json` · 축제 사진 `세렌디피티-축제-….png` · 문제 알리기 복사 글 `[세렌디피티 문제 알리기]` · 웹 빌드 주석·콘솔 · 편집기 홈·요소·소리·스토리·스타일·UI·지도 편집기 제목/머리글 · 편집기 홈 게임 카드 이름 · AI 프롬프트(편집기 키트·스토리 연출) · `assets/story/index.json` 제목 · 데모 제목 · README·CLAUDE.md 첫 줄.
- **바꾸지 않은 것**: 저장 키 `island-life-save-v1`(·`-preview`), 저장 글 표지 `TRANSFER_TAG`, 파일 종류 `pogeun-save-file`, db 경로, `pk-` CSS 이름. 예전 저장이 그대로 이어지고, 예전 파일도 불러오기가 된다 — 불러오기는 파일 이름·app 을 보지 않는다 (`tests/title.test.mjs`).
- 친구 섬 구경·방명록·섬 사진에는 게임 이름이 찍히지 않아 바꿀 것이 없었다.
- 빌드 번호를 읽는 `render/check.js buildStamp` 는 「웹 빌드 <번호>」만 보므로 주석 이름이 바뀌어도 된다.

## 2. 타이틀 화면

### 흐름
```
열기 → (게시본: 로딩 막 — title:show 를 들으면 시작 단추 없이 걷힘)
     → 모듈 init 끝 → 렌더 루프 시작 → 타이틀 (뒤: 광장 둘레를 도는 카메라)
        ├ 이어하기   (이름 정한 저장이 있을 때만, 맨 위) → title:start {how:'continue'} → game:ready → 지금처럼
        ├ 새 게임    저장 없음 → 바로 game:ready (intro 도착·이름 정하기)
        │            저장 있음 → 확인 창 → 지금 저장을 `<키>-before-new` 사본 → save.reset() + save() → 다시 열기(타이틀 한 번 건너뜀) → 이름 정하기
        ├ 불러오기   지금 저장 요약(섬·이름·일차·도토리·마지막 플레이) + 「이 섬으로 이어하기」 + PC 저장 파일 줄(pcsave.js) + 저장 코드(transfer.js)
        │            → 불러오면 그 창이 다시 연다 (save:imported 를 듣고 타이틀 한 번 건너뜀 → 바로 그 섬)
        ├ 설정       소리 셋 · 글자 크기 · 화면 모습 · 그래픽 사양 · 시간 빠르기 · 외곽선 · 흔들림 줄이기 · 모양으로도 보기 — ui.setSetting (섬폰과 같은 칸), 닫을 때 저장
        └ 종료       저장 → 「오늘도 고마워요」 끝 화면 (탭은 스크립트로 못 닫음) → 누르기·Enter·Esc → 타이틀로
게임 중: 섬폰 ⚙️ 설정 · 💾 저장 화면 맨 아래 「🏠 타이틀로」 → 확인 → 저장 → 다시 열기 (타이틀이 뜬다)
```

### 파일
- `src/ui/title-rules.js` (순수): `GAME_TITLE` · `skipReason(loc, {webdriver, once, tlPreview})` · `hasProgress(state)` · `titleMenu({hasSave, canSave})` · `moveIndex` · `lastPlayed` · `saveSummary` · `summaryLine` · `orbitAt`. 테스트 `tests/title.test.mjs`.
- `src/ui/title.js` (화면): `createTitle(ctx) → { done: Promise<'continue'|'new'>, camera(dt), hasSave }` · `toTitle(ctx)` · `markSkipOnce()`. 창은 `ctx.services.ui.panel` (창 쌓기) 위라 위아래·Enter·Esc·Tab·휴대폰 A/B·포커스·게임 입력 막기를 그대로 쓴다. 마우스를 올리면 그 단추로 포커스(게임 메뉴처럼), 위아래는 끝에서 반대쪽으로 돈다. 타이틀 동안 `html.pk-title-on` 이 HUD·조이스틱·소리 안내를 숨긴다.
- `src/main.js`: 모듈 init → 렌더 루프 → (건너뛰지 않으면) `createTitle` → `title:show {modules, hasSave}` → 고를 때까지 기다림 → `title:start {how}` → **`game:ready`**. 타이틀 동안 루프는 `TITLE_MODULES` (data·sky·world·audio·ui) 만 update 하고 카메라는 `ctx.title.camera(dt)`. player·gameplay 는 game:ready 뒤부터 — intro·이야기·주민이 타이틀 뒤에서 먼저 움직이지 않는다. 타이틀이 실패하면 콘솔 오류 후 예전처럼 바로 시작.
- 타이틀 동안 시계: 빠르기 ×12 등이면 `time.setPaused(true)` (실제와 같게는 늘 실제 시계), 실내 저장이면 하늘을 잠깐 밖으로 (`setIndoor(false)` → 시작할 때 되돌림).
- 소리: 브라우저 자동 재생 제한 — audio 가 첫 pointerdown·keydown 에 깨우고, 타이틀 단추도 `audio.unlock()` 을 부른다. 켜질 때까지 타이틀 밑에 「클릭하거나 키를 누르면…」 한 줄.
- `tools/web-loader.html`: `title:show` 도 준비 끝으로 듣고, 그 판은 시작 단추(소리 켜고/없이·사양) 없이 막만 걷는다 — 사양은 타이틀 설정이 맡는다. 데모는 예전처럼 바로.
- `src/ui/phone.js`: 설정·저장 화면 끝 「🏠 타이틀로」 (`titleRows`, 문구 키 `phone.set.head.title`·`phone.set.toTitle`·`phone.set.toTitle.note`).

### 건너뛰기 (`skipReason`)
`?notitle`/`#notitle` · `?demo`/`#demo` · `?story=`/`#story`(`#story-…`) · `?tl=`·`?storyline=`·sessionStorage `island-tl-preview`(편집기 「게임에서 보기」) · `?check`/`#check` · `?date=`/`#date=` · **`navigator.webdriver`** (머리 없는 Chrome — playtest·check-*·perf-bench 모두) · 새 게임/불러오기 뒤 다시 연 그 한 번 (sessionStorage `island:skip-title`). 자동 플레이 판 `tests/playthrough/index.html` 은 게임 주소에 `notitle` 도 붙인다.
- 머리 있는 실행(`--headed`)의 점검 도구는 webdriver 가 거짓일 수 있다 — 막히면 주소에 `notitle` 을 붙인다 (check-events 는 늘 `?date=` 라 괜찮다).

## 정한 것 (묻지 않고 추천안)
- 단추 배치는 일반 게임식 「이어하기 / 새 게임 / 불러오기 / 설정 / 종료」, 저장이 없으면 이어하기를 뺀다. 「저장 있음」 = 이름을 정한 저장 (이름 정하기 전에 닫은 저장은 새 게임과 같게 그대로 이어 감).
- 새 게임·불러오기는 페이지를 다시 연다 — 섬·주민·집이 저장 시드로 만들어지므로 그 자리에서 바꾸면 어긋난다 (불러오기 창들이 이미 그렇게 한다).
- 「타이틀로」도 저장 후 다시 열기 (모듈 상태를 되돌리는 길이 없어서).
- 부제 「우연히 닿은 섬에서」 · 영문 SERENDIPITY, 끝 화면 「오늘도 고마워요 · 또 우연히 만나요 — 세렌디피티」.
- 로고는 글자 로고 (Jua). UI 편집기 로고 그림 칸은 로딩 화면·HUD 에만 걸린다 — 타이틀 로고 그림 칸은 다음 일.

## 남은 일
- 타이틀 로고 그림(공모전용) — `assets/ui/images.json` 에 `title.logo` 칸을 더해 타이틀이 쓰게.
- 타이틀 전용 배경음 (지금은 그 시각 선곡 그대로).
- 확인 안 함: 실제 브라우저에서 타이틀 → 이어하기/새 게임/불러오기/종료, 휴대폰 세로·가로 배치, 게시본 로딩 막 → 타이틀 넘어가기.

## 문서 세션이 반영할 문장
- CLAUDE.md 「게임 런타임」: "`main.js` 는 모듈 init 뒤 렌더 루프를 돌리고, 건너뛰지 않으면 **타이틀 화면**(`src/ui/title.js`, 규칙 `title-rules.js`)을 띄워 시작을 고를 때까지 `game:ready` 를 미룬다 (`title:show`·`title:start`). 타이틀 동안은 data·sky·world·audio·ui 만 update. 건너뛰기: `?notitle` · `?demo` · `?story=`/`#story` · `?tl=` · `?check` · `?date=` · `navigator.webdriver` · 새 게임/불러오기 뒤 한 번. 노트 `docs/notes/title-screen.md`."
- CLAUDE.md 「웹 배포」: 게임 아티팩트 제목은 「세렌디피티」 (다시 게시할 때 `artifact_title: "세렌디피티"`).
- CONTRACTS 이벤트 표: `title:show {modules, hasSave}` · `title:start {how: 'continue'|'new'}` · `title:quit {saved}` — `game:ready` 는 타이틀이 닫힌 뒤에 온다 (타이틀을 건너뛰면 예전과 같다). 모듈은 init 과 game:ready 사이에 update 가 불릴 수 있다 (TITLE_MODULES 만).
- 편집기 홈 `status/game`·카드 이름은 다음 게시 때 「세렌디피티」로.

## 3. 로딩 화면 · 타이틀 디자인 「청량한 바다, 여름 휴가」 (2026-12-20)
- **절대 규칙 (사용자, 2026-12-20): SVG 그림을 쓰지 않는다** — `<svg>`·`.svg`·`data:image/svg+xml`·CSS 안 SVG 배경 금지. CSS·캔버스/WebGL·게임 3D 장면·래스터 그림만. (ComfyUI 는 이번에 꺼져 있어 캔버스·CSS 로 만듦)
- `tools/web-loader.html`: 눈부신 여름 하늘(CSS 그라데이션) + 해 빛무리 + 흰 원을 겹친 CSS 뭉게구름 셋 + 캔버스 `#ld-sea` 하나가 그리는 코발트→청록→에메랄드 바다 · 수평선 빛 · 먼 섬 · 해에서 내려오는 윤슬 띠 · 잔물결 · 모래톱과 물거품 · 바람에 흩날리는 히비스커스·플루메리아 꽃잎 26장 (30장/초, 막이 걷히면 멈춤).
- 로고: 흰 글자 + 코발트 테두리·그림자 「세렌디피티」, `SERENDIPITY`, 문구 「🌺 우연히 닿은 여름 섬에서 🌼」 (`loader.tagline`). 진행: 점선 뱃길을 ⛵ 가 건너 🏝️ 에 닿는다 (글자 그림, `--ld-p`). 섬 생활 팁 9개가 4.2초마다 바뀐다.
- 타이틀(`src/ui/title.js`): (3-2 에서 엽서 구성으로 바뀜) 뒤는 진짜 3D 섬·바다 + 꽃잎 캔버스(`petalCanvas`). 부제 「우연히 닿은 여름 섬에서」 · 영문 SERENDIPITY.
- 움직임: `prefers-reduced-motion` 또는 저장의 「흔들림 줄이기」(settings.calm)면 로딩 캔버스는 한 장만, 꽃잎·구름·물결·배 흔들림·로고 둥실을 멈춘다. 휴대폰 세로는 가운데를 위로·구름 작게, 낮은 가로는 팁을 숨긴다.
- 걷어 낸 SVG: 로딩 화면(구름·섬·바다·배·깃발·소리 아이콘 → CSS·캔버스·글자 그림). 타이틀·편집기 홈(`editors.html`)엔 SVG 없음.
- 다른 화면에 남은 SVG (목록만, 이번에 안 건드림): `concept/*-board.html` 19개 · `docs/report/index.html` · `sound-editor.html` · `story-editor.html`·`story-editor/timeline.js` · `ui-editor.html` · `elem-editor/room-tab.js` · 게임 `src/ui/dom.js` · `src/core/packs.js` · `src/render/check.js` · `src/gameplay/festival/{emotes,icons,talkui}.js` · `src/gameplay/night/ui.js` · `src/gameplay/stars/view.js` · `dev-server.mjs`.
- 문서 세션이 CLAUDE.md 절대 규칙 자리에 넣을 한 줄: "**절대 규칙 — SVG 금지 (사용자, 2026-12-20)**: 새 화면에 `<svg>`·`.svg`·`data:image/svg+xml`·CSS 안 SVG 배경을 쓰지 않는다. CSS·캔버스/WebGL·게임 3D 장면·래스터 그림(`tools/imagegen/` ComfyUI)만 쓴다."

## 3-2. 「청량한 여름 엽서」 보강 (2026-12-20, 사용자: "너무 밋밋해", "액자식 구성 · 포카리 스웨트 같은 청량함")
- 뿌연 반투명 덮개를 걷었다. 색은 새하얀 흰색 + 코발트 `#0057E7`·하늘 `#35B6FF`·옅은 하늘 `#EAF6FF` 만 (베이지·회색·산호 뺌).
- 구성: 화면 = 흰 엽서. 둘레는 항공 우편 사선 띠(`border-image` repeating-linear-gradient). 왼쪽(휴대폰 세로는 위) **액자 창** — 창 요소에 `box-shadow: 0 0 0 200vmax #fff` 를 걸어 창 밖을 흰색으로 칠한다 (clip-path·SVG 없이), 창 안으로 진짜 3D 섬이 보인다, 캡션 「세렌디피티 섬에서, 한여름」. 오른쪽(아래) **엽서 뒷면** — CSS 우표(톱니 = radial-gradient 마스크, 안은 하늘·바다·섬), 소인(겹 동그라미 + 오늘 날짜 + 물결 줄), 코발트 로고, 흰 카드 단추(파란 글씨·아이콘) → 고른 것 = 채운 코발트.
- 타이틀 뒤 풍경은 **맑은 한여름 낮**으로 고정: `time.setSeasonOverride('summer')` · `setWeather('clear', {instant})` · `setHour(12.5)` — 시작하면 이전 계절·날씨 덮개와 시각을 되돌린다 (빠르기 모드는 멈춰 둔 그 시각, 실제와 같게는 흐른 실제 시간만큼, 새벽 0–5시는 그 전날 게임 하루로 계산).
- 로딩 화면(`tools/web-loader.html`)도 같은 엽서: 앞면 창(`.ld-window`) 안에 여름 하늘·구름·캔버스 바다(창 크기로 그림, 수평선 60%), 뒷면(`.ld-post`)에 우표·소인(오늘 날짜)·로고·배 진행 표시·팁·시작 단추. 모래도 흰빛 `#F2FAFF`.
- `t` 가림 훑기: `src/ui/*.js` 에서 문구 함수 `t` 를 가리는 지역 변수는 hud.js 끝 `const t = ctx.services.time` 하나였다 (main 372b46b 가 `clockSvc` 로 고침 — 이 브랜치는 그 줄을 안 건드려 합칠 때 그대로 살아난다). 나머지 `t` 지역 변수(hud.js actItem·시계 글, map.js, clock.js 숫자판, 화살표 함수 인자)는 그 안에서 `t('…')` 를 부르지 않아 괜찮다.

## 4. 편집기 홈 전면 개정 · 편집기 공통 「꽃 정원」 테마 (2026-12-20)
- 홈(`editors.html`) 순서: 한 줄 소개 + 큰 「▶ 게임 하기」 → 「전체 요청 확인」 띠 → **핵심 편집기** 카드 7개(늘 펼침: 게임·스토리·리소스·요소·UI·스타일·곡, 카드마다 설명 한두 줄·상태(같은 `pill` 계산, `[data-status]`)·「열기」·명령 복사) → **바로 가기** 분류 토글(`details.qgrp`, 접어도 이름·개수): 🛠 만들기 3 · 📖 이야기 1(+게임 `#story` 안내) · 🎨 그림과 소리 2 · 🔎 점검과 기록 6 · 🗂 예전 편집기 3 · 📚 **검수 보드 보관함**(토글 하나, `id="archive-boards"`, 1차→18차 차수 순서 21개 + 보관함 표 + 보드 카드, 기본 접힘) → 전체 관리 표 → 「편집기·게임 자세히」·「반영 순서와 채팅 명령」 토글.
- 바로 가기 링크는 모두 `nav.quick` 안이라 스크립트 없이도 열리고 `tests/hub.test.mjs` 의 「바로 가기 = editors-list」 검사가 그대로 돈다. 주소 끝 `#<id>` 가 접힌 토글 안이면 펼치고 간다 (`goHash`, hashchange 도).
- 테마: Midnight Therapy 팔레트(남보라 `#3f3f74`·`#525888`, 아이보리 `#ede4c5`, 새벽빛 `#f9f6b3`, 장미·잎·물빛) — 위쪽 새벽빛 radial-gradient + 남보라 linear-gradient, 머리 꽃점·잎은 CSS radial-gradient. 본문 16px · 행간 1.65 · 자간 -0.01em · 제목 46/26/19px · 설명 70ch 안 · 글자 대비 AA(본문 약 11:1, 보조 약 7:1) · 초점 3px 새벽빛 테두리 · 휴대폰은 카드 한 줄. SVG 없음.
- 다른 편집기(리소스·스토리·요소·UI·스타일·곡)는 머리글·색 변수·글꼴·단추만 같은 정원 테마로 (편집 영역 동작·배치는 그대로).
- 주인이 아닌 사람이 열면: 편집기마다 처음 쓰기가 실패할 때 「보기 전용이에요 — 고친 것은 저장되지 않아요」 한 줄을 한 번 보이고 그 뒤 저장을 건너뛴다 (res·editor·bg·elem·style·ui·sound·story·map 편집기, 검수 보드 공용 `concept/board-kit.js` — 보드는 이 브라우저에만 남김). `window.claude.use()`·`user.id()`·`user.can()` 이 약속이 아닌 값을 주거나 바로 던져도 멈추지 않게 `Promise.resolve().then` + try/catch. 홈은 원래 잘 처리돼 있어 그대로.

## db 에 다시 써야 할 문서 (조정 세션)
저장소 파일에서는 예전 이름을 모두 지웠지만, 예전에 써 넣은 편집기 홈 db 문서에는 남아 있을 수 있다 → 다시 만들어 쓰기:
- `archive/<n차 id>` · 보관함 차례 — `node tools/hub-archive.mjs` (보드 제목이 바뀜)
- `catalog/<분류>` · `meta/catalog` — `node tools/hub-catalog.mjs --boards …`
- `status/game` — `node tools/hub-game.mjs` (게임 카드 이름)
- `status/<편집기 id>` 의 요약 글 · 각 보드·편집기 `applied/*`·`history/*` 의 `summary` (지난 기록이라 그대로 두어도 화면 제목엔 안 나옴 — 홈 보관함에 보이는 것만 다시 쓰면 된다)
