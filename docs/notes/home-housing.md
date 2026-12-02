# home-housing — 집 꾸미기 · 창고 · 집 넓히기 안내

브랜치 `home-housing` · 작업 트리 `../island-worktrees/home-housing` · 포트 4257 (안 씀). 사용자 요청 2026-11-18 「플레이어 집 있어? … 증축 튜토리얼 (밤톨 지불) … 집 꾸미고 하우징 할 수 있게 UI·기능·구조」.
1차(f33ca12) 규칙·설정·테스트 → 2차(2026-12-03, main 1301dfd 를 합친 뒤) 화면·연결·장면까지. 합치기·게시는 조정 세션 몫.

## 만든 것

### 1. 집 꾸미기 모드 (UI-41 모드 · UI-42 목록 패널 · UI-43 벽지·바닥 탭 · UI-44 이 방 점수)
- 여는 곳: 내 집 안에서 **G** 키, 섬폰 「🛋️ 집 꾸미기」 (`ui/phone.js APPS` 한 줄 — 섬폰을 닫고 연다, 집 밖이면 「내 집 안에서 해요」). H 는 이미 키 안내 접기라 G.
- 열면 플레이어는 멈추고(`player.freeze`) `H.busy` 로 집 행동 키를 쉬게 하며, **위에서 내려다보는 카메라** (64°, 방이 다 들어오는 거리 — player 카메라가 놓은 뒤 house update 가 덮어씀, 곡면 0) + 지금 층 **격자**(LineSegments) + 커서 칸 테두리.
- 커서: 방향키·WASD·패드(input.move, 누르고 있으면 0.16초마다), 마우스·손가락 칸 누르기(`pointerMove.setClickHandler`, 같은 칸을 또 누르면 Space).
- 패널(오른쪽, 휴대폰은 아래 46%): 가구 · 벽지 · 바닥 탭 / 가구는 분류 탭(전체·바닥 가구·벽 칸·러그·창문·미술품, Tab 키) + 이름 검색 + 가방🎒·창고📦 목록(×개수) / 상태 줄 / 단추 놓기·들기 · 돌리기 · 창고에 · 가방에 · 되돌리기 · 끝내기.
- 고른 가구는 실제 모델 미리 보기 + 초록/빨강 테두리 (벽 가구·창문 가구는 가장 가까운 북·서·동 벽 칸). 놓을 수 없으면 이유 한 줄 (방 밖 · 겹침·계단·문 앞 · 벽 칸·창문 자리).
- 고른 것이 없으면 커서 칸의 가구(바닥 가구 → 러그 → 벽 칸): Space 들기 → Space 내려놓기(Esc 제자리) · Q/E 돌리기 · X/F 창고에 · 가방에.
- **되돌리기 한 번** (Z): 놓기(가방·창고로 돌려줌) · 옮기기 · 돌리기 · 창고에 넣기 · 벽지/바닥 바꾸기.
- 벽지·바닥 탭: 가진 것만 견본 그림으로, 누르면 지금 층에 바로 (`grow.decor[n]`, 1층은 예전대로 `state.house.wallpaper|floor`).
- 이 방 점수(머리 오른쪽): `roomScore` — 가구 수(20개까지 ×2) + 가짓수 ×1 + 같은 테마 셋 이상 +6 (테마 표 `housing.json themes`: 통나무·벚꽃·단풍·눈송이·바닷가·별밤·꽃·추억, `*` 무늬), 60점 만점. 섬 평가에 새 칸 「🛋️ 집 꾸미기」 (`rating.json` parts `room`: 층마다 가장 높은 점수 ÷ 3, 1점씩 20점까지).
- 끝: Esc · G · 끝내기 단추 · 장면 시작.

### 2. 창고 (보관함)
- `state.house.storage = [{ item, variant?, n }]` — 같은 가구·같은 색은 한 칸에 쌓이고 칸 수는 `housing.json storage.slots` (80). 가방이 차도 넣을 수 있다.
- 넣는 곳: 꾸미기 모드(X·F·단추), 가구 메뉴(집 안에서 가구 앞 Space) 새 줄 「창고에 넣기」. 꺼내기: 꾸미기 목록에서 📦 칸을 골라 놓기. 어항·곤충 상자에 넣어 둔 생물은 창고에 넣을 때 가방으로.

### 3. 집 넓히기 안내 (증축 튜토리얼, UI-45)
- `decorate/tutorial.js`: 첫날 할 일이 끝난 뒤 **이틀이 지났거나(data:newday) 집에 가구를 처음 놓으면**(`house:place`), 밖에 있고 창·장면이 없을 때 → 장면 s79 → 밤톨 대화 「집은 넓힐 수 있어요 … 계산대에서 「집을 넓히고 싶어요」」 → 왼쪽 「🏠 집 넓히기」 안내 칸.
- 단계(housing.json tutorial.steps): 밤톨에게 듣기 → 「방 넓히기」 신청(도토리 20,000 빚) → 하룻밤 자고 완공 → 우편함에서 갚기 → (2층을 지으면) 계단으로 2층. 단계가 바뀔 때 팁 한 줄 알림, 칸 머리를 누르면 접기. 값·흐름(home.js·home.json)은 그대로 — 지불은 기존 도토리(🌰).
- 듣기 = `house.grow.ask` (도토리상점 밤톨 대화가 부름) · 신청 = `house:build` · 완공 = `house:grown` (처음이면 s80) · 2층 = `house:floor` floor ≥ 1 (처음이면 s81, 집을 나온 뒤 튼다).
- 상태 `state.house.tutorial = { days, placed, shown, heard, built, upstairs, step, collapsed }`. 예전 저장에서 이미 넓힌 집이면 안내만 이어서(신청·듣기는 한 것으로).

### 4. 장면 s79–s81 (트리거 `home-grow`, kind hint · built · upstairs, 이벤트 `house:tutorial`)
- s79-home-grow-hint 「밤톨의 귀띔」(상점 앞) · s80-home-grow-built 「넓어진 집」(내 집 앞 아침) · s81-home-grow-upstairs 「2층 창가에서」(내 집 앞, 꾸미기 G 귀띔). 연출안 A(추천)·B(짧은 판), status `review`, 글 칸은 비워 둠(스토리 편집기에서). 다른 트랙(fest-heart s73–75 · fest-bond s76–78)과 번호 안 겹침.
- `story/rules.js` TRIGGERS·`HOME_GROW_KINDS`·검사 한 줄·힌트 글 한 줄, `story/files.js`·`assets/story/index.json`·`assets/story/editor-files.json` 각 세 줄.

### 구조
- `src/gameplay/house/decorate/rules.js` (순수 — 창고·목록·되돌리기·방 점수·테마·커서 자리·커서 칸 가구·튜토리얼 단계) · `decorate/index.js` (모드: 커서·카메라·격자·미리 보기·동작) · `decorate/tutorial.js` (집 넓히기 안내) · 화면 `src/ui/housing.js` (`createHousingPanel` · `createGrowGuide`). 놓기·겹침·벽 칸 판정은 그대로 `grid.js`.
- `house/index.js`: housing.json 읽기, 끝에서 `createHousing(ctx, hooks)`·`createGrowTutorial` (hooks = placeRec·removeRec·pose·addRec·applyDecor·decorOf…), 서비스 `house.housing`, `ui.housing`, placeRec 이 `house:place` 를 보냄, 가구 메뉴 「창고에 넣기」, update 에서 `housing.update`·`tutorial.update`.
- 설정 `assets/interior/housing.json` (island 묶음 정규식 `interior` 에 이미 들어감). 새 src 파일은 import 를 따라 `build-web.mjs` 가 묶는다 (main.js 부터 import 를 따라감) — 따로 고칠 것 없음.

## 확인
- `node --test tests/` 커밋 직전 한 번 (통과/실패 줄만). **브라우저·자동 플레이·스크린샷 확인은 안 함** (절대원칙) — 위에서 보는 카메라 각도·패널 자리·안내 칸 자리(시계 아래 178px)는 게임에서 한 번 봐야 한다.
- 새 테스트 `tests/housing.test.mjs` (창고·목록·되돌리기·점수·테마·커서·튜토리얼 단계·장면 트리거·섬폰 줄·별점 칸).

## 다른 트랙과 겹칠 수 있는 곳 (합칠 때 줄 단위로 둘 다 살리기)
- `src/ui/phone.js` APPS 한 줄 · `src/gameplay/story/rules.js` (TRIGGERS 한 줄 · HOME_GROW_KINDS · 검사 한 줄 · 힌트 한 줄) · `story/files.js`·`assets/story/index.json`·`editor-files.json` 각 세 줄 (fest-heart s73–75 · fest-bond s76–78 줄과 같은 자리 — 번호 순으로 둘 다)
- `src/gameplay/rating/index.js`·`rules.js` 각 한 줄 · `assets/rating/rating.json` parts 한 줄 + version 3
- `src/gameplay/house/index.js` (import 넷 · housingCfg · ask · placeRec emit · 메뉴 두 줄 · 끝 블록 · update 두 줄)
- `intro/` 는 건드리지 않음 (안내 칸은 자기 DOM).

## 약속 제안 (CONTRACTS)
- 서비스 `house.housing = { open(), close(), active, bestScore(), score(), storage, tutorial: { state, hint() } }` · `ui.housing = { open }`.
- 상태 `state.house.storage` = [{ item, variant?, n }] · `state.house.tutorial` (위) · `state.flags.housingSeen`.
- 이벤트 `house:place { item, floor, via? }` · `house:storage { item, put }` · `house:decorate { active, floor }` · `house:tutorial { kind: 'hint'|'built'|'upstairs' }`.
- 행동 키 `housing-act`(Space)·`housing-store`(F) 130 — 꾸미기 모드 동안만.

## 남은 것
- 게임에서 한 번 보기 (카메라 각도·패널·안내 칸 자리, 휴대폰 아래 패널과 A/B 단추 겹침).
- 꾸미기 모드 안에서 다른 층 고르기 (지금은 서 있는 층만 — 계단으로 가서 다시 열기).
- 장면 s79–s81 글 칸(스토리 편집기) · 섬폰 💡 안내(`intro` 가이드)에 집 넓히기 팁 줄 넣기는 intro 트랙과 같이.
- 봇 단계(`scenario.js`)에 꾸미기 한 번 (점검 세션 몫).

## 문서 세션이 반영할 문장
- CLAUDE.md 「큰 구조」 내 집 증축 줄 뒤: "**집 꾸미기 (home-housing)**: 내 집 안 G · 섬폰 🛋️ → 위에서 보는 꾸미기 모드 (UI-41–44: 격자 커서 · 가방/창고 목록(분류 탭·검색) · 놓기·들기·돌리기·창고·되돌리기 한 번 · 벽지/바닥 탭 · 이 방 점수 → 섬 평가 「집 꾸미기」). 창고 `state.house.storage` (칸 수 `assets/interior/housing.json`). 첫날 뒤 이틀 또는 첫 가구 → 밤톨이 집 넓히기를 먼저 알려 주고 「🏠 집 넓히기」 안내 칸(UI-45)이 단계를 따라간다 (장면 s79–s81 `home-grow`). 규칙 `house/decorate/rules.js`, 모드 `decorate/index.js`·`tutorial.js`, 화면 `ui/housing.js`, 노트 `docs/notes/home-housing.md`."
- CLAUDE.md 행동 키 우선순위 줄: "집 꾸미기 모드 동안 놓기·들기(Space)·창고(F) 130".
- CONTRACTS: 위 「약속 제안」.
- concept/README.md UI 번호표: UI-41 집 꾸미기 모드 · UI-42 목록 패널 · UI-43 벽지·바닥 탭 · UI-44 이 방 점수 · UI-45 집 넓히기 안내 칸.
- 섬 평가 칸 표(m14-home 노트 등): 「🛋️ 집 꾸미기」 per 1 · max 20 (가장 잘 꾸민 방 점수 ÷ 3).
