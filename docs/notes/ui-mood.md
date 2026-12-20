# ui-mood — 게임 UI 전체를 타이틀 화면과 한 벌로 (2026-12-20)

브랜치 `ui-mood` (worktree `island-worktrees/ui-mood`). 사용자 요청: 「팝업, 폰트, UI, UX 전체를 타이틀 화면처럼 감성있게. 특히 svg로 셰이더없이 띄워서 분위기 망치면 절대 안돼 (절대규칙)」.

## 목표 모양

타이틀 화면(`src/ui/title.js`) = 눈 내리는 섬 위에 판 없이 크림빛 둥근 글씨 + 글자뿐인 단추, 그 위에 화면 전체 비디오테이프 필터(`src/render/retro.js`). 게임 안 UI 는 「크림색 말풍선 + 갈색 잉크 + 두꺼운 테두리·아래 그림자」였다 → **어두운 따뜻한 유리 + 크림빛 글씨 + 얇은 선 + 글자 중심 단추**로 바꿨다.

## 팔레트 (assets/ui/theme.json v2 = src/ui/ui.css `:root`)

색 이름(`--pk-*`)은 그대로 두고 **값만 뒤집었다** — 글자 이름(ink)이 밝은 색, 바탕 이름(cream·paper·slot)이 어두운 색이다. 그래서 `color: var(--pk-ink)`·`background: var(--pk-cream)` 로 쓴 수백 군데가 그대로 따라온다.

| 이름 | 예전 | 지금 | 쓰임 |
|---|---|---|---|
| ink / inkSoft / inkDim / inkDeep | #4A3B32 / #7A6656 / #7A6A5C / #3B2F28 | **#F6EFDD** / #D4C9B8 / #C2B6A6 / #FFFAEE | 글자 (크림빛 흰색, 흐린 글자도 어두운 유리 위 4.5:1 이상) |
| night | #2E2420 | **#1A1519** | 전환 막 · 가림막 · 그늘 · 글자 그림자 |
| paper / cream / slot / sand | #F7EFDC / #FFF8E6 / #FFF9EC / #FBEBCB | **#221C24** / #2D252C / #3B323A / #4B4048 | 창 바탕 / 말풍선 / 칸 / 고른 칸 |
| edge / ring / line | #E2D2AE / #E4D5B5 / #E3D6BE | #5C5059 / #6E626B / #4A4048 | 선 |
| accent / accentDeep / focus | #F2B36B / #C9772E / #E0663A | #F2C98A / #F0B670 / #FFD9A0 | 강조 글자 · 고른 것 테 · 포커스 (어두운 바탕 위라 모두 밝은 호박색) |
| danger / warn / sky / leaf | #B5523B / #B4532A / #8FC0D8 / #7DBE5E | #FF9E8C / #FFB58E / #9CCBE8 / #8FCF7A | 글자로 써도 읽히게 밝게 |

- 둥글기: 말풍선 16→**10** · 창 26→**14** · 섬폰 36→**20** · 단추 999(알약 그대로).
- 그림자: 두꺼운 아래 그림자(`0 3px 0 …`)를 걷고 부드러운 것 하나 — `--pk-shadow: 0 12px 32px night/.5`, `--pk-shadow-sm: 0 4px 14px night/.38`.
- 테마에서 만드는 공용 모양 (ui.css 두 번째 `:root`, theme.json 에는 없음 — 색을 바꾸면 따라온다):
  `--pk-glass` 창·팝업 바탕 `paper/.76` · `--pk-glass-hud` HUD 글씨 뒤 옅은 바탕 `night/.42` · `--pk-tile` 창 안 칸 `white/.07` · `--pk-tile-on` 고른·올린 칸 `ink/.18` · `--pk-hair` 가는 선 `ink/.2` · `--pk-ts` 글씨 그림자.
- `backdrop-filter` 는 쓰지 않는다 (화면 전체 필터가 이미 쓴다 — 성능).

## 글꼴 규칙

- 제목·이름표·단추·탭 = Jua (`--pk-display`), 본문 = Gowun Dodum (`--pk-body`). 새 웹폰트 없음.
- 본문 행간 1.45 → **1.6** (대사 1.7), 자간 .01em. 제목·단추 자간 .04~.08em, 작은 묶음 제목 .12em.
- 창 제목 22px · 대사 17~20px · 단추 17px · 본문 16px · 보조 13~14px. 「글자 크기」 설정(`--pk-fs`)은 그대로 곱해진다.
- 모든 UI 글씨에 옅은 그림자(`.pk-root { text-shadow: var(--pk-ts) }`) — 3D 화면 위에서 읽히게.

## 부품별로 바꾼 것 (`src/ui/ui.css`)

- **창(.pk-card)·섬폰·확인 창**: 반투명 어두운 유리 + 1px 밝은 선 + 부드러운 그림자. 창 제목은 기운 색 알약 → 창 안 왼쪽 위 글자(자간 넓게). 닫기 ✕ 는 바탕 없는 글자.
- **단추(.pk-btn)**: 바탕·테두리 없는 글자, 올리거나 누르면 옅은 밝은 띠. 주요 단추(`.is-primary`)만 얇은 테두리 알약.
- **탭**: 알약 묶음 → 밑줄 탭. **고르기 묶음(.pk-seg)**: 고른 것만 옅은 띠. **스위치**: 어두운 홈 + 크림 손잡이.
- **HUD**: 시계·도토리·도구·빠른 메뉴·힌트·행동 안내·토스트는 상자·그림자를 걷고 옅은 어두운 바탕(`--pk-glass-hud`) 위 글씨. 이름표(.pk-tag)는 바탕 없는 글자.
- **대화창**: 어두운 유리 `paper/.8` + 1px 선. 이름표는 상자 밖 기운 색 알약 → **상자 안 위쪽 글자 + 그 사람 색 점** (`dialog.js` 가 색을 `--tag` 로 넘김, `panels.js` 창 제목 색도 같은 점). 선택지도 같은 유리.
- **가방·상점·작업대·박물관·옷장·도감·레시피·지도 범례**: 칸은 `--pk-tile`, 고른 칸 `--pk-tile-on` + 호박색 테 2px.
- **섬폰 앱 아이콘**: 앱마다 다른 파스텔 색 판(코드 `color`) 대신 모두 같은 옅은 칸 (ui.css 가 `!important` 로 덮음 — 데이터는 그대로).
- 「보기 편하게」: 글자 크기 · 모양으로도 보기(.pk-shapes) · 흔들림 줄이기(.pk-calm) 규칙은 그대로 동작하게 색만 맞춤.

## gameplay 쪽 화면 — 한 번에 바꾼 방법

CSS 가 든 파일 31개(`src/**/*.css` 4 + CSS 를 품은 js)를 한 번 쓰는 변환기로 훑었다 (선언 묶음마다): 밝은 크림 바탕 → 어두운 유리 · 어두운 글자 → ink 계열 · 채도 있는 글자색은 어두운 바탕에서 4.5:1 넘게 밝힘 · 두꺼운 아래 그림자 삭제 · 2~4px 테두리 → 1px · 고리(0 0 0 Npx) → 1px 선(강조색 고리는 2px) · 큰 둥글기 줄이기 · 옅은 색 칸(연두·분홍 등) → `color-mix(색 34%, paper)` 어두운 색조 · `var(--pk-x, 옛 값)` 기본값을 새 값으로. 그 뒤 화면마다 손으로 다듬었다:

- festival (이모티콘 대화 말풍선·선택기·진행판·리듬 놀이), story (장면 자막·말풍선·고르기·사진 틀·VN 대사 상자 — 이름표는 대화창과 같은 「글자 + 색 점」), intro (이름 짓기 창·첫날 할 일 목록·힌트 카드·안내 창 — `--fd-*` 별칭을 `--pk-*` 로 돌림), night (운세 칩·카드 뽑기), events (행사 칩·달력), tour, contest, lighthouse, visit (친구 섬·고르기), stars (망원경), archive, journal, rating, decor (섬 꾸미기 막대), farm 힌트, town 주민 이름표·한마디 말풍선, core/input 터치 패드·A/B, render/check 기기 점검, ui 의 album·letter·housing·clock·hudclock·report·transfer.
- 오른쪽 아래 알림 칩(행사·운세·등대·대회)은 HUD 와 같은 옅은 어두운 바탕 + 색 선 1px.
- 장면 띠(.st-bar)·망원경 바탕·앨범 플래시처럼 **가려야 하는 것**은 불투명 그대로.

## SVG 걷어 내기 (절대 규칙)

| 자리 | 예전 | 지금 |
|---|---|---|
| `src/ui/dom.js` 도구 그림 (`toolSvg`) | SVG 문자열 | `toolIcon(id)` — 캔버스 2D (`Path2D` 로 같은 모양), HUD 도구 단추·도구 고르기 고리 |
| `src/ui/clock.js` 시계 판 (`createDial`) | SVG 요소 | `<div role=slider>` + 캔버스 한 장 + 바늘마다 보이지 않는 잡는 자리 `.h-hour/.h-minute > .hit` (봇이 누르는 선택자 그대로). 판 색은 시간대별 어두운 유리. 공용 CSS 는 ui.css 「시계 판」 |
| `festival/emotes.js` 이모티콘 | emotes.json 의 `svg` 그림 | 같은 파일의 `glyph` 이모지 글자 (`<span class="fe-emo fe-glyph">`), 크기는 `--emo`. 함수 이름 `emo.svg()` 는 편집기들이 불러 그대로 둠 |
| `festival/icons.js` 축제 부품 | SVG | 이모지 🏮🥁🎏🍲🚩, 아직 못 모은 것은 흐린 실루엣 |
| `festival/talkui.js` 보내기·기다리기·잘 가 | SVG | 글자 ➤ ⏳ 🚪 |
| `night/ui.js` 타로 카드 | SVG | CSS 카드 (`.nt-tarot` — 테·색 판·✦ 별·기호·이름, 컨테이너 단위 `cqw`) |
| `stars/view.js` 조준 고리 · `render/check.js` 진행 고리 | SVG circle | CSS `conic-gradient` + `mask` (`--p` 0~1) |
| `core/packs.js`·아이콘 경로 정규식 | `svg` 포함 | `.svg` 를 그림으로 치지 않음 |

게임(`src/`·`index.html`·`tools/web-loader.html`)에 `<svg>`·`createElementNS`·`image/svg+xml`·`.svg` 그림은 남지 않았다. `assets/emotes/emotes.json` 의 `svg` 칸은 **데이터로만** 남았고(테스트가 본다) 화면에 그리지 않는다. 편집기 쪽(`story-editor/timeline.js` 무대·동선 그림 등)은 게임 화면이 아니라 이번 범위 밖 — 아래 「남은 것」.

## 필터 밖 요소 없음

`z-index` 최대는 `.pk-retro`(2147483647) 뿐이고, 그다음은 로딩 화면 100 · 기기 점검 90. iframe·새 창으로 띄우는 UI 없음. `src/render/retro.js` 는 고치지 않았다.

## 로딩 화면 (`tools/web-loader.html`)

구성(제목 · 진행 · 받는 것 · 팁 · 시작 단추)과 스크립트는 그대로, **CSS 만 다시 짰다**: 흰 엽서 → 어두운 따뜻한 바탕 + 크림빛 제목(타이틀과 같은 그림자) + 얇은 진행 줄 + 팁 한 줄. 예전 엽서의 바다 캔버스·구름은 화면 가득 뒤에 깔고 색을 빼 어둡게 눌렀다 (`filter`). 우표·소인·항공 우편 테두리·배 그림은 숨겼다 (요소는 스크립트가 찾아서 남김). `build-web.mjs uiLoaderConfig` 의 색 기본값도 새 팔레트로.

## 정한 것 (묻지 않고 추천안으로)

- 색 이름을 새로 짓지 않고 **값을 뒤집는** 쪽 — 수백 군데 규칙·편집기·Unity 가져오기가 그대로 돈다. 대신 「ink = 어두운 색」이라고 믿고 그늘·가림막에 쓰던 곳은 `night` 로 돌렸다 (타이틀 CSS 의 그늘·그림자 포함 — 타이틀 모양은 그대로).
- HUD 는 상자를 완전히 없애지 않고 `night/.42` 옅은 바탕을 남겼다 — 눈·모래처럼 밝은 화면 위에서 대비를 지키려고. 창·대화창은 `.76~.82` (밝은 눈 위에서도 글자 대비 4.5:1 이상).
- 이모티콘은 캔버스로 다시 그리지 않고 이모지 글자 — 36종 모두 `glyph` 가 있고 화면 필터와 잘 섞인다.
- 섬폰 앱 색 판은 없앴다 (조용한 쪽). 대화 이름표·창 제목의 사람 색은 작은 점으로만 남겼다.

## 남은 것 · 손대지 못한 것

- `src/sky/debug.js` (`?debug` 개발 패널) — 개발용이라 예전 크림색 그대로.
- 지도 창의 섬 그림(`src/ui/map.js` 캔버스)·박물관 안내판(`museum-hall.js` 3D 글 판)·앨범 사진은 그림이라 색을 안 바꿨다.
- 편집기들(`ui-editor.html`·`story-editor/`·`elem-editor/`·`res-editor.html` …)의 자기 화면은 범위 밖. UI 편집기 흉내 화면은 theme.json 을 읽어 새 팔레트를 따라오지만 흉내 화면 자체 CSS(하늘·풀밭 위 HUD)는 예전 통통한 모양일 수 있다. `story-editor/timeline.js` 에는 무대·동선 `<svg>` 가 남아 있다 (게임 화면 아님).
- Unity 가져오기(`unity/Editor/PogeunUiImporter.cs`·`tools/ui-to-unity.mjs`)는 theme.json 값만 따라온다 — 그림자 첫 겹이 이제 흐린 그림자라 USS 변환 결과를 눈으로 보지 않았다.
- 변환기가 못 본 곳: js 가 `el.style.… =` 로 한 줄씩 넣는 색 중 3D·캔버스 그리기와 섞인 것은 그대로 두었다.

## 확인

- `node --test tests/` 한 번 · `node tools/build-web.mjs` 한 번 (결과는 커밋 메시지·보고).
- **확인 안 함**: 브라우저로 게임을 열어 보지 않았다 (사용자 원칙). 특히 ① 밝은 눈 화면 위 HUD 글씨 대비 ② 시계 판 캔버스·바늘 끌기 ③ 타로 카드 `cqw` 크기 ④ 이모지 이모티콘 크기 ⑤ 로딩 화면 어두운 바다 ⑥ 변환기가 바꾼 gameplay 창들의 세부 여백은 눈으로 보지 않았다.

## 문서 세션이 반영할 문장

- CLAUDE.md 「UI 부품」 절: 테마 = 어두운 따뜻한 유리 + 크림빛 글씨 (ui-mood, theme.json v2). 색 이름은 그대로지만 **ink = 밝은 글자색 · cream/paper = 어두운 바탕 · 그늘·가림막은 night**. 공용 모양 변수 `--pk-glass`·`--pk-glass-hud`·`--pk-tile`·`--pk-tile-on`·`--pk-hair`·`--pk-ts` (ui.css). 새 화면 CSS 는 이 변수를 쓰고 두꺼운 아래 그림자·2px 넘는 테두리·불투명 크림 상자를 쓰지 않는다.
- 절대 규칙 SVG 금지: 도구 그림 `toolIcon`(캔버스) · 시계 판 캔버스 · 이모티콘 이모지 · 타로 CSS 카드 · 고리 `conic-gradient`. 새 그림도 같은 방법.
- `docs/CONTRACTS.md` ui 절: `dom.js` `toolSvg` → `toolIcon(id)` (캔버스 요소를 돌려줌), `createDial().el` 은 `<div role="slider">`.
