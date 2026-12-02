# ui-parts — 화면 UI 를 교체 가능한 부품으로 · UI 편집기 · Unity 대비

2026-12-03, 브랜치 `ui-parts` (worktree `island-worktrees/ui-parts`). 사용자 결정: **새 UI 편집기**(스타일 편집기 탭 아님) · 문구는 **HUD·섬폰·시작 화면부터** · 로고는 **자리만** (그림을 올리면 그때부터 보임).

## 무엇을 나눴나

| 파일 | 내용 | 게임이 읽는 곳 | 비었을 때 |
|---|---|---|---|
| `assets/ui/theme.json` | 색 21 (`colors` + 이름 `colorNames`) · 글꼴 2 (`display`·`body`, `google` = 웹 글꼴 이름) · 둥글기 4 (`radius` px) · 그림자 2 (`shadows.md/sm`, 겹마다 `{x,y,blur,spread,color,alpha}`) | `src/ui/skin.js applyTheme` → `<html>` 의 `--pk-<이름>` · `--pk-<이름>-rgb` · `--pk-radius-*` · `--pk-shadow(-sm)` | `src/ui/ui.css :root` 기본값 (= theme.json 과 같은 값, 테스트가 본다) |
| `assets/ui/strings.json` | 문구 378 키 (`groups.<묶음>.items`, 묶음 = 키 첫 칸), `{이름}` 은 채울 자리 | `src/ui/text.js t(키, 기본 글, 자리)` — HUD(`hud.js`) · 섬폰 첫 화면·설정(`phone.js`) · 시작 화면(`web-loader.html`, 빌드 때 `CFG.ui.strings`) · 2단계: 가방(`bag.js`) · 상점(`shop.js`) · 지도(`map.js`) · 대화창 틀(`dialog.js` 의 읽기 이름표만) · 3단계: 섬폰 앱 안 화면(도감·레시피·설정·저장·내 섬 보여 주기 `phone.dex|recipe|set|share|save.*`) · 박물관(`museum.js`) · 옷장(`closet.js`) · 작업대(`craft.js`) · 4단계: 편지 · 앨범 · 집 꾸미기 · 저장 옮기기 · 문제 알리기 · 시계 — 키는 `<묶음>.s01…` 차례 번호 (글이 길고 많아서 이름 대신 번호, 편집기 문구 탭에서 글로 찾는다) | 코드에 적힌 기본 글 |
| `assets/ui/images.json` + `assets/ui/images/` | 칸 26: `logo` · `frame.bubble` · `frame.button` (9칸 늘이기, `slice`) · `icon.bag/phone/map/acorn` · 섬폰 앱 19 `app.<앱 id>` (첫 화면 앱 칸 · 앱 제목, `createPhone` 의 `image`) | HUD 단추·도토리 아이콘(`iconEl`), HUD 로고 `[data-ui=logo]`, 시작 화면 제목 자리(빌드가 data: 로 넣음), 틀은 `skin.js applyFrames` 가 `border-image` | 이모지·글자 제목·CSS 말풍선 그대로, 로고 요소는 만들지 않음 |
| `assets/ui/layout.json` | HUD 요소 9 (`logo clock acorns menu tool hint act toasts tray`) × 갈래 3 (`pc` · `portrait` 휴대폰 세로 ≤600px · `landscape` 휴대폰 가로 높이 ≤560px). 값 = `{anchor, x, y, scale, visible}` + 참고 `size` | `defaults` = 지금 ui.css 자리 설명(게임은 안 걸음). `overrides` 만 `layoutCss` → `<style data-pk-layout>` (`[data-ui=…]` 에 `!important`, 휴대폰 갈래는 `@media`) | 겹치기 CSS 없음 = 지금 모습 |

- 색 옮기기: `src/ui/ui.css` 하드코딩 61곳 + JS 안 CSS 글(`album`·`clock`·`housing`·`hudclock`·`letter`·`report`·`transfer`, gameplay `decor/bar`·`lighthouse/ui`·`stars/view`·`visit/ui`) 24곳 → `var(--pk-…)`. JS·gameplay 쪽은 `var(--pk-ink, #4A3B32)` 처럼 **기본값을 같이** 적어 ui.css 없이 열리는 페이지에서도 같다. 반투명은 `rgb(var(--pk-ink-rgb) / .2)`.
  - 2단계(같은 날, main 048cc23 뒤): `festival.css` 18 · `intro.css` 28 · `story.css` 15 곳도 `var(--pk-…, #기본)` 로 (intro 의 `--fd-*` 같은 자기 변수는 테마 변수를 가리키게). `dialog.js` 에는 CSS 글 속 테마 색이 없었다.
  - **일부러 안 건드린 것**: three.js 3D 색·캔버스 색·SVG 속성 색 (CSS 변수가 안 먹는 곳), 테마 표에 없는 한 번만 쓰는 색 (예 `#A9DBA9`·`#6FC0DC`).
- CSS 파일이 흩어진 것(`ui.css`·`intro.css`·`festival.css`·`story.css`)은 그대로 두었다 — 모두 같은 `:root` 변수를 쓰게 되어 테마 하나로 바뀐다. 합치기는 이득이 작고 다른 세션과 겹친다.
- 빌드: `tools/build-web.mjs` 새 묶음 `ui` (boot), 그림 칸 파일 `uiImageFiles()` 를 따로 넣음, 시작 화면 설정 `uiLoaderConfig()` (`loader.*`·`phone.spec.*` 문구 · 로고 data: · 기본과 다른 색·글꼴만).

## UI 편집기 (`ui-editor.html`)

https://claude.ai/artifact/S2yVp9qEBuUuiZDJG7ikcC (slug `cabb0713-b7cc-4c26-bc90-4120c521fa6d`, seq 5 — 4단계 문구, capabilities `db`(applied·history 쓰기 admin) · `assets` · `user`). 편집기 홈 목록 id `ui`, 바로 가기 「UI ↗」.

- 왼쪽 무대 = 게임 화면 흉내 (하늘·풀밭 위 HUD 9부품, 테마 변수 그대로). 화면 비율 단추 PC 16:10 · PC 16:9 · 태블릿 · 휴대폰 세로 · 휴대폰 가로 → 갈래가 저절로 정해짐 (게임 CSS 와 같은 경계).
- 「섬폰 열어 보기」 켜면 무대 오른쪽에 섬폰 첫 화면 흉내 (앱 = 그림 칸 `app.<id>`, 이름 = 문구 `phone.app.<id>`, 끌지 않음).
- 끌어 놓기 → 그 갈래 `overrides` (「놓은 칸으로 앵커 맞추기」 켜면 3×3 칸에 따라 앵커도 바뀜). 방향키 1px · Shift 10px. 패널에서 앵커 9칸·x·y·크기·보이기·「기본 자리로」.
- 탭: 배치 · 색·글꼴 (색 21 · 한국어 웹 글꼴 15 중 고르기 · 둥글기) · 그림 (칸마다 올리기·비우기 — 웹은 아티팩트 `assets` 에 올리고 id 를, 로컬은 dataUrl 을 초안에) · 문구 (묶음별·찾기·되돌리기) · 요청 (바뀐 것 목록 · 의견 · 「반영 요청 보내기」 · 반영 기록).
- 저장소 문서 `drafts/ui` = `{ board:'ui', draft:{ theme:{colors,fonts,radius}, strings:{키:글}, layout:{pc|portrait|landscape:{요소:{anchor,x,y,scale,visible}|null}}, images:{칸:{name,type,asset,url}|{dataUrl}|{file:null}} }, note, status:'editing'|'requested', changed:[…], updatedAt, by }`. `null` 배치 = 그 갈래 옮김 지우기. 로컬 dev-server 는 `assets/review/ui-drafts.json`.
- 반영 기록 `applied/ui` `{version, appliedAt, commit}` · `history/ui-v<n>` `{board:'ui', version, appliedAt, summary, changed, commit}` (공용 모양).

## "UI 반영" 순서

1. `drafts/ui` 읽기 (`db_get`, slug 위). `status` 와 `changed` 확인.
2. 그림: `images.<칸>.asset` 이 있으면 `read_asset` 으로 받아 `assets/ui/images/<칸의 . 을 ->.<확장자>` (예 `logo.png`, `icon-bag.png`) 에 둔다. dataUrl 은 도구가 알아서 쓴다.
3. 문서의 `draft` 를 파일로 저장 → `node tools/apply-ui.mjs <초안.json> --dry` → 바뀔 것 확인 → 실제 실행 (바뀐 파일 `version` +1). 틀 그림을 처음 넣으면 게임에서 말풍선·단추가 어떻게 늘어나는지 사용자에게 보여 준다.
4. `node --test tests/` → 커밋 (승인 뒤) → UI 편집기 다시 게시 (`assets/ui/*` 바뀐 것 + 새 그림, 페이지는 `dist/ui-editor/index.html` 틀 감싸기) → 게임 다시 게시 (`ui` 묶음·페이지).
5. `applied/ui` · `history/ui-v<n>` 쓰기, `drafts/ui` 는 `status:'editing'` 으로, 편집기 홈 `status/ui`.
- 새 문구를 코드에 더할 때: `t('키', '기본 글')` 로 쓰고 `node tools/apply-ui.mjs --scan` (없는 키만 더함, 고친 글은 안 바꿈). `--check` 는 테스트와 같은 검사.

## Unity 이식 대응표 (UI Toolkit)

네 파일은 **엔진 말을 쓰지 않는다**: 색은 `#RRGGBB`, 크기는 px, 그림자는 겹 목록, 배치는 앵커 이름 + 오프셋, 문구는 키 → 글. CSS 글은 파일에 없고 게임이 실행 중에 만든다 (`parts.js`). Unity 쪽은 같은 JSON 을 Newtonsoft 로 읽는다 (P49 결론: 편집기는 웹에 남아 JSON 을 만드는 도구).

| ui-parts | 웹 (지금) | Unity UI Toolkit |
|---|---|---|
| `theme.colors.<k>` | `--pk-<k>` (kebab) · `--pk-<k>-rgb` | USS 변수 `--pk-<k>: #RRGGBB;` 를 `:root` 에 (가져오기 스크립트가 theme.json → `Theme.uss` 생성). 반투명은 USS 에 `rgba()` 로 미리 풀어 쓴다 (USS 는 `rgb(var() / a)` 없음) |
| `theme.fonts.<k>` (`family`·`google`) | `--pk-display`·`--pk-body` + Google Fonts | Font Asset (한글 글리프 넣은 TTF → `FontAsset`), USS `-unity-font-definition: var(--pk-display)` |
| `theme.radius.<k>` | `--pk-radius-<k>` | USS `border-radius: var(--pk-radius-<k>)` (999 → 높이의 절반 값으로) |
| `theme.shadows` | `box-shadow` | USS 에 그림자 없음 → 9칸 그림(`frame.*`)으로 그리거나 아래에 겹친 `VisualElement` 한 겹 (y 오프셋·색만 — 흐림은 그림으로) |
| `strings` 키 | `t(key, fallback)` | Localization 패키지 String Table (키 그대로, 묶음 = 테이블) 또는 `Dictionary<string,string>` + `{name}` → `string.Format` 대신 자리 바꾸기 함수 |
| `images.slots.<k>.file` | `<img>` / `border-image` | `Sprite` (Texture Type: Sprite 2D and UI), 틀은 Sprite Editor 의 Border = `slice` → USS `-unity-slice-left/right/top/bottom` |
| `layout` 요소 | `[data-ui=<el>]` | UXML 의 `name="<el>"` 요소 (HUD.uxml 하나에 9개) |
| `anchor` 9칸 | `left/right/top/bottom` + 가운데는 `margin auto` | `position: absolute` + 같은 칸의 `left/right/top/bottom`; 가운데 줄은 `left: 50%` + `translate: -50% 0` (USS `translate` 지원) |
| `x`·`y` | px + 안전 영역 `var(--sal)` | px (PanelSettings Scale Mode = Scale With Screen Size, 기준 해상도 = `layout.reference.pc`) + `Screen.safeArea` 로 바깥 여백 |
| `scale` | CSS `scale` + `transform-origin` = 앵커 쪽 | USS `scale` + `transform-origin` (같은 이름) |
| `visible:false` | `display:none` | `display: none` (`style.display = DisplayStyle.None`) |
| 갈래 `pc·portrait·landscape` | `@media` (세로 ≤600px · 가로 높이 ≤560px) | 화면 크기·방향을 C# 에서 보고 USS 클래스 `.pk-portrait` / `.pk-landscape` 를 루트에 붙였다 떼기 (USS 엔 미디어 쿼리 없음). 값은 `resolvePlace` 와 같게 pc 위에 덮기 |
| `defaults` | 설명만 | 처음 UXML 을 만들 때의 자리 (가져오기 스크립트가 defaults + overrides 로 HUD.uxml 인라인 스타일을 만든다) |

### 가져오기 도구 (5단계, 2026-12-03)

- **`unity/Editor/PogeunUiImporter.cs`** — 메뉴 Pogeun ▸ UI 가져오기. 저장소 폴더를 한 번 고르면(EditorPrefs `Pogeun.UiRepoPath`) `assets/ui/` 를 읽어 `Assets/UI/Generated/` 에 `Theme.uss` · `HUD.uss` · `HUD.uxml` · `Strings.csv` 를 쓰고, 그림 칸 파일을 `Assets/UI/Sprites/` 로 복사해 Sprite (2D and UI) + `spriteBorder` = `slice` 로 설정. `ProfileOf(w, h, dpi)` = 웹 미디어 쿼리와 같은 경계 → 게임 HUD 스크립트가 루트 `#pk-root` 에 `.pk-portrait`/`.pk-landscape` 를 붙인다. 필요 패키지 `com.unity.nuget.newtonsoft-json`. **Unity 프로젝트가 없어 컴파일은 확인하지 않았다.**
- **`tools/ui-to-unity.mjs`** — 같은 변환을 node 로: `node tools/ui-to-unity.mjs` → `dist/unity-ui/` (위 네 파일 + `Sprites.json` 그림 칸 목록 + `README.md` 둘 곳). Unity 없이 결과를 본다. 두 쪽을 같이 고칠 것 — `tests/ui-parts.test.mjs` 가 요소 9개·앵커 9칸 이름이 C# 에도 있는지 본다.
- 바꿔 쓴 규칙: 반투명 색은 `--pk-<색>-a10|20|35|50|70|85` (USS 에 `rgb(var() / a)` 없음), 글꼴은 `resource("Fonts/<이름> SDF")` (한글 글리프 Font Asset 을 Resources 에), 둥글기 999 → 9999px, 그림자는 첫 겹의 `-color`·`-y` 변수만 (USS 에 box-shadow 없음 — 아래에 겹친 VisualElement 로), 문구 CSV 는 `Key, Shared Comments(묶음), Korean(ko)` — Localization ▸ Import CSV. 휴대폰 갈래는 pc 와 다를 때만 `.pk-<갈래> #<요소>` 규칙.
- 웹 편집기에서 고치고 "UI 반영" → 같은 메뉴를 다시 누르면 Unity 도 따라온다 (Generated 폴더는 손으로 고치지 않는다).

## 확인

- `node --test tests/ui-parts.test.mjs` 8개 (테마 = ui.css 기본값, 문구 키 빠짐없음, 겹치기 빈 글, 앵커 계산, 반영 도구, 그림 칸, 빌드 묶음·시작 화면 설정, 편집기 게시 목록) · `hub.test.mjs` ('UI 반영' 명령 · 홈 링크 = CLAUDE.md).
- **확인 안 함**: 브라우저로 게임·편집기를 열어 보지 않음 (사용자 원칙 — 요청 때만). 특히 게임 HUD 가 전과 똑같이 보이는지, 편집기 끌기·그림 올리기는 눈으로 보지 않았다.

## 문서 세션이 반영할 문장

- CLAUDE.md 「UI 부품과 "UI 반영" 흐름」 절은 허브 테스트(홈 링크 = CLAUDE.md) 때문에 이 브랜치에서 바로 넣었다. `concept/README.md` 편집기 목록·status 칸·「"전체 요청 확인"」(모으기·처리 순서 = 스타일 다음)·편집기 id·반영 파일 표에 UI 를 더했다 (2단계).
- `docs/CONTRACTS.md` ui 절: `ctx.services.ui.parts = { theme, strings, images, layout, image(slot), t, applyTheme, applyLayout }` · HUD 요소 `data-ui` 이름 9개 · 문구는 `src/ui/text.js t()`.
- (5단계) CLAUDE.md 「UI 부품」 절에 한 줄: Unity 가져오기 = `unity/Editor/PogeunUiImporter.cs` (메뉴 Pogeun ▸ UI 가져오기) · 미리 보기 `node tools/ui-to-unity.mjs` → `dist/unity-ui/`. Unity 이식 노트(`docs/notes/unity-port*.md` 가 있으면)에 이 노트 「가져오기 도구」 링크.
- (4단계) CLAUDE.md 「UI 부품」 절 문구 범위에 편지·앨범·집 꾸미기·저장 옮기기·문제 알리기·시계를 더하고, 키 규칙(이름 키 또는 `<묶음>.sNN`)을 한 줄.
- (2·3단계, CLAUDE.md·CONTRACTS 는 손대지 않음 — 문서 세션이 옮길 것) CLAUDE.md 「UI 부품」 절: 문구 범위 = HUD·섬폰(앱 안 화면 포함)·시작 화면·가방·상점·지도·대화창 이름표·박물관·옷장·작업대 (`tools/apply-ui.mjs SCAN_FILES`), 그림 칸 26 (섬폰 앱 19 `app.<id>`), UI 편집기 「섬폰 열어 보기」. CONTRACTS ui 절: `createPhone(ctx, panels, { …, image })` — `image(slot)` 은 `parts.image`, 앱 아이콘은 `app.<id>` 그림이 있으면 그것. 문구 키 묶음 = 키 첫 칸 (`hud·phone·loader·bag·shop·map·dialog·museum·closet·craft`).
- 한 것: 2단계 = 가방·상점·지도·대화창 문구, festival·story·intro 색, 섬폰 앱 그림 칸 · 3단계 = 섬폰 앱 안 화면·박물관·옷장·작업대 문구, UI 편집기 「섬폰 열어 보기」.
- 4단계: 편지·앨범·집 꾸미기·저장 옮기기·문제 알리기·시계 문구 143 키. 그대로 둔 것 — 모듈 맨 위 데이터 표(편지 고정 문구 `PHRASES`, 앨범 액자 이름·`KIND`, 문제 종류 `KIND_NAME`, 시계 `PART_NAME`, 보기 편하게 글자 크기·소리 자막 표 — 모듈을 읽을 때 정해져 문구 파일보다 먼저라서; 바꾸려면 getter 로), 만든 사람에게 보내는 문제 알리기 복사 글, console 글. `tests/m19-memories.test.mjs` 의 앨범 탭 검사를 t() 감싼 꼴도 받게 고쳤다.
- 다음 단계: 위 데이터 표를 getter(`get name() { return t(…) }`)로 바꿔 편집기에 열기, 글에 조사·숫자가 섞인 토스트(`${이름}을/를 …`)는 `{name}` 자리 + 조사 함수가 필요해 그대로 두었다. 대사 본문은 스토리 편집기 몫.
