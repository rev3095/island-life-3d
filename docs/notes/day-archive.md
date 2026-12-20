# day-archive — 일차별 진도 아카이브 · PC 저장 파일 (2026-12-17)

사용자 요청: 「게임 진도 및 현재까지 뭐 했는지 아카이브로 볼 수 있게 (1일차, 2일차, 현재 3일차인데 ㅇㅇ 했어요! 등) · 세이브 파일은 로컬 PC 에 저장 (쿠키 초기화 등으로 초기화될 수 있음)」.
질문 없이 추천안으로 정한 것은 아래 「정한 것」에 한 줄씩. 자동 플레이·스크린샷·브라우저 확인은 하지 않았다 (확인 안 함).

## 1. 일차별 진도 아카이브

- 규칙(순수) `src/gameplay/archive/rules.js`, 모듈 `src/gameplay/archive/index.js` (gameplay `PARTS` 에서 journal 다음), 테스트 `tests/day-archive.test.mjs`.
- **화면**: 섬폰 「📚 지난 날들」(APPS `archive`, 창 `ui.archive.open`). 맨 위 「지금 n일차 — 오늘은 ○○ 했어요!」, 진행도 넷(📖 도감 % · 🏛️ 박물관 기증 수·% · 💛 친구 이상 주민 수·단짝 · 🎬 이야기 장면 본 %), 날짜별 카드(최근부터 14개씩 「더 보기」). 카드 = n일차 · 날짜 · 요약 문장 · 한 일 칩(아이콘·횟수, 아이템이면 아이콘 넷까지, 글이면 이름 셋까지) · 번 도토리.
- **모으는 것** (다른 모듈 이벤트만 듣는다 — 새 놀이가 생기면 `index.js listen` 에 한 줄):
  | 종류 | 이벤트 |
  |---|---|
  | fish · bug · sea | `gather:catch` (category) · `boat:catch` · `dive:catch` |
  | fossil | sfx `fossil` |
  | donate | `museum:changed` |
  | craft | `house:craft` |
  | plant · house · decor · grow · outfit · stars · photo | `gather:planted` · `house:place` · `decor:place` · `house:grown` · `outfit:bought` · `stars:captured` · `album:snap` |
  | talk (그날 주민 한 사람 한 번) | `dialog:line` (섬 주민 이름만) |
  | bond · movein · moveout · birthday | `town:bond` (`up` 있을 때) · `town:movein` · `town:moveout` · `town:birthday` |
  | event · contest · lighthouse · tour | `events:start` · `festival:start` · `contest:end` · `lighthouse:stage|lit` · `tour:arrive` |
  | scene | `story:end` (장면 제목이 있는 것만 — 타임라인 `tl-*` 처럼 제목 없는 건 뺌) |
  | 번 도토리 | `wallet:changed` 가 늘어난 만큼 (`data:loaded` 직후 1.5초는 안 셈) |
- **저장** `state.archive = { v: 1, days: [{ d, n, c: {종류: 횟수}, l: {종류: [id·이름]}, a }], backup: { at, n, remind, every, nagged } }`. 크기: 종류마다 목록 6개(`LIST_CAP`), 최근 60일(`KEEP_LISTS`)만 목록, 그 앞은 횟수만, 최대 400일(`MAX_DAYS`). 하루 대략 100–300바이트.
- **일차** = 실제로 게임을 연 게임 날을 하나씩 센 수 (`time.now().dayKey` 가 바뀌어 처음 이벤트·`game:ready`·`data:newday` 가 올 때 새 칸). 건너뛴 날은 세지 않는다. 날짜 흉내로 뒤로 가면 새 칸을 안 만든다.
- **예전 저장**(기록 없음)은 그날부터 쌓는다. 첫 칸의 일차는 `flags.firstday.finished`(첫날 dayKey)부터 오늘까지 + 1 로 어림 (없으면 1). 창 아래 「기록은 n일차부터 모았어요」.
- 요약 문장: 종류마다 [이어지는 말, 끝맺는 말] 표 `KINDS.say`, 우선순위 `pri` (행사 > 새 이웃·생일 > 등대·대회·투어 > 친해짐 > 기증·증축 > 물고기·곤충 …) 순서로 셋 + 번 도토리. 예: 「박물관에 2점 기증하고, 물고기 3마리를 잡고, 도토리 1,200개를 벌었어요!」.

## 2. PC 저장 파일

- 순수 `src/data/savefile.js` (`makeSaveFile` · `saveFileName` · `peekSaveFile` · `compareWarn`), 화면 `src/ui/pcsave.js` `pcSaveRows(ctx, {toast})` — 섬폰 **설정** 맨 아래 「PC에 저장」 묶음과 **저장(💾)** 화면 아래에 같은 줄.
- 파일 = `세렌디피티-저장-<n>일차.json`, 안은 `{ kind: 'pogeun-save-file', format: 1, app, v, savedAt, exportedAt, build, day, island, player, state }`. 불러오기는 `save.js parseSave` 가 그대로 읽는다 (JSON 이면 저장 덩어리, 확인 값 대신 JSON 파싱·`migrate`·모양 검사). 더 새 `format` 은 거절 (peek · parseSave 둘 다).
- **받기 길** (`describe_capabilities downloads` 로 확인, 2026-12-17):
  - 게시본(아티팩트 iframe): `claude.use('downloads').save({ filename, data })` — 게임 선언에 이미 `downloads` 가 있다 (`read_declaration`: db·downloads·sample·user). 확장자 `json` 은 허용 목록에 있음. 보는 사람이 확인 창에서 허락해야 저장되고 `declined`·`rate_limited`·`host_unavailable`(일부 Android 앱) 은 글로 알린다. **공개 링크로 온 바깥 사람은 늘 `null`** → 아래 대체.
  - 로컬 개발 서버·웹사이트(Pages/Workers): `<a download>` + Blob.
  - 대체 ① 「📋 저장 코드 복사」 = 저장 옮기기와 같은 저장 글 (`save.exportText`) + 복사 막힘이면 글 상자. 메모장에 .txt 로 두면 「파일에서 불러오기」가 그대로 읽는다.
  - 대체 ② 「☁️ 계정에 백업 / 계정에서 되살리기」 = 게임 저장소 `data/users/<내 uid>/save-backup` 한 문서 `{ kind, at, day, text }` (플랫폼이 본인만 읽고 쓰는 칸 — 주인도 못 봄, 선언 바꿀 것 없음). db·user 가 없으면(로그아웃·바깥 사람·로컬) 단추를 숨긴다. 저장이 아주 크면(앨범 사진 많음) 저장소가 받지 않을 수 있어 실패를 글로 알린다 — 확인 안 함.
- **불러오기**: 「📂 파일에서 불러오기」 → `<input type=file>` (.json·.txt) → `peekSaveFile`(형식 버전) → `parseSave`(저장 버전·모양) → 확인 창 「이 저장으로 덮어쓸까요?」(섬·도토리·가방·기증·일차 + 지금보다 앞선 일차면 ⚠️ `compareWarn`) → `save.importText` (예전 저장은 `<key>-before-import` 사본) → 다시 열기. 저장 옮기기 창(📦)도 그대로 있다.
- **알림**: 마지막 PC 저장(파일·코드 복사·계정 백업 성공) 뒤 `every` 일차(처음 3, 1·3·7 고르기)가 지나면 그날 한 번 토스트 「PC에 저장한 지 n일 지났어요…」 (`game:ready`·`data:newday` 8초 뒤, 창·장면이 열려 있으면 미룸, 첫날 할 일 동안은 안 띄움). 설정 「며칠마다 PC 저장 알림」 스위치로 끔.

## 정한 것 (추천안)
- 아카이브 창은 일지(📔)와 따로 새 앱 「📚 지난 날들」 — 일지는 오늘 할 일·포인트 창이라 날짜 목록과 섞으면 길어진다.
- 일차는 달력 날 수가 아니라 「플레이한 게임 날」 수 — 「3일차」가 사람이 느끼는 날과 맞게.
- PC 저장 단추는 설정과 저장 화면 둘 다 (요청은 설정, 저장하려는 사람은 💾 를 먼저 누른다).
- 파일 형식은 .json (downloads 허용 목록 · 사람이 열어 볼 수 있음). 예전 .txt 저장 글도 불러오기가 읽는다.
- 저장 코드 복사도 「PC 저장」으로 쳐서 알림 날을 다시 센다.

## 문서 세션이 반영할 문장
- CLAUDE.md 큰 구조 (섬 일지 절 뒤): 「**일차별 기록 · PC 저장 (day-archive)** `src/gameplay/archive/` — 이벤트만 들어 그날 한 일을 `state.archive.days` 에 하루 요약(일차 = 플레이한 게임 날 수), 섬폰 「📚 지난 날들」. PC 저장 파일 `src/data/savefile.js` + 설정·저장 화면 `src/ui/pcsave.js` (downloads → <a download> → 저장 코드 복사 · 계정 백업 `data/users/<uid>/save-backup`), 며칠마다 알림. 새 놀이를 더하면 `archive/index.js listen` 에도 한 줄. 노트 `docs/notes/day-archive.md`.」
- CLAUDE.md 「저장되는 상태」 줄 끝: 「PC 파일 `세렌디피티-저장-<n>일차.json` (`savefile.js`).」
