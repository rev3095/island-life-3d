# home-housing — 집 꾸미기 · 창고 · 증축 튜토리얼 (중간에 멈춤)

브랜치 `home-housing` · 작업 트리 `../island-worktrees/home-housing` · 포트 4257 (안 씀). 2026-11-18 사용량 한도로 **규칙·설정·테스트까지만** 하고 멈췄다.

## 한 것
- 설정 `assets/interior/housing.json` — 창고 칸 80, 목록 탭(전체·바닥·벽 칸·러그·창문·미술품), 되돌리기 1, 방 점수 값, 증축 튜토리얼 5단계 문구·팁 (밤톨에게 듣기 → 신청(도토리 빚) → 우편함 갚기 → 다음 날 완공 → 계단 2층). 증축 값은 home.json 그대로.
- 규칙(순수) `src/gameplay/house/decorate/rules.js` — 창고 `ensureStorage`·`storePut`·`storeTake` (`state.house.storage`), 목록 `listFor`·`tabOf`, 되돌리기 `undoEntry`·`undoPlan`, 방 점수 `roomScore`, 튜토리얼 `tutorialStep`·`tutorialReady`. 놓기·겹침·벽 칸은 기존 `grid.js` 를 그대로 쓴다.
- 테스트 `tests/housing.test.mjs` (2개).

## 남은 것 (다음 세션)
1. 꾸미기 모드 화면 `src/ui/housing.js` (UI-41 꾸미기 모드 · UI-42 목록 패널 · UI-43 벽지/바닥 탭 · UI-44 이 방 점수): 집 안 섬폰/단축키 → 위에서 보는 카메라 + 격자, 목록 패널(탭·검색), 놓기 미리보기·돌리기·옮기기·창고에 넣기, 되돌리기, 끝내기. `house/index.js` 의 `placeRec`·`removeRec`·`pose`·`rotateInPlace`·`applyDecor` 를 서비스 `house.decorate` 로 내보내 쓰면 된다.
2. 창고: 가구 메뉴에 「창고에 넣기」(가방이 차도), 꾸미기 모드 목록에 창고 줄.
3. 튜토리얼: `tutorialReady` 가 참이면 밤톨 알림 + 섬폰 체크리스트 칸(`intro/` 에 붙이는 몇 줄만), `state.house.tutorial` = { shown, heard, upstairs } (heard 는 `house.grow.ask` 때, upstairs 는 `house:floor` floor ≥ 1).
4. 장면 s79(밤톨 「집을 넓힐 수 있어요」) · s80(첫 완공 아침, `house:grown`) · s81(2층 처음, `house:floor`) — 트리거 추가 `story/rules.js`, `story/files.js`·`assets/story/index.json`·개수 테스트.
5. 섬 별점 「집」 항목에 `roomScore` 비율 더하기, `tools/build-web.mjs` 묶음에 `housing.json`·`decorate/` 확인.

## 약속 제안 (CONTRACTS)
- 상태 `state.house.storage` = [{ item, variant?, n }] · `state.house.tutorial` = { shown, heard, upstairs }.
- 서비스 `house.decorate` = { open(), close(), active } (예정).

## 문서 세션이 반영할 문장
- 아직 없음 (화면을 만든 뒤에 적는다).

## 확인
- `node --test tests/` 한 번 (커밋 직전). 브라우저·자동 플레이는 하지 않음.
