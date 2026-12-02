# 호감도 반응 설계 (브랜치 `fest-bond-gifts`)

사용자 요청 (2026-12-03): 「호감도 이모티콘 반응 설계를 편집기에 새 탭으로. 지금 어떤 로직으로 진행되는지 모르겠고 이모티콘으로 대화가 안 되는 느낌 — 의사결정 모델처럼 호감도 반응을 판단만 하는 식으로, 인물마다 내가 직접 0~100 기준으로 배치·설계. 편집기 전반을 더 읽기 좋고 동물의 숲처럼 예쁘게.」
(앞서 2026-11-18 「단계별 이모티콘 반응 + 주민만의 선물」 브리프: **단계별 반응**은 이 설계(손 넘김 노트의 `emote.tiers` 대신 `emote.bond` 구간)로, **주민만의 선물**은 아래 「주민만의 선물」 절로 들어갔다.)

## 판단 모델 (게임과 편집기가 같은 코드 `src/gameplay/festival/judge.js`)
주민은 플레이어가 보낸 이모티콘을 이 순서로 「판단」만 한다:
1. **지금 호감도 구간** (`bandOf`) — 0~100 을 주민마다 나눈 구간. 구간마다 먼저 건네는 인사(`greet`, 비면 시간대·날씨 인사), 기쁠 때 대답(`joy`, 비면 대답 팔레트), 그 구간에 처음 닿을 때 머리 위 큰 이모티콘 + 효과음(`reach`).
2. **결정표** (`ruleFor`) — 위에서부터 읽어 처음 맞는 줄: 「만약 [이모티콘들을 모두] 보내고 · 호감도 min~max · (오늘 원하는 것일 때만)」 → 「그러면 판정(6단계) · 대답 이모티콘 · 호감도 +0~5 · 몸짓」.
3. 맞는 줄이 없으면 **기본 판정** 그대로 (좋아함 +2 · 싫어함 −2 · 오늘 원하는 것 +3 → 점수 → 읽는 법 TK).
`judge()` 는 `friendship` 을 받으면 위를 적용하고, 결과에 `band`·`rule`(줄 번호, 없으면 −1)·`trace`(판정 과정)를 더해 돌려준다. `friendship` 을 안 주거나 주민 파일에 `bond` 가 없으면 예전과 똑같다 (지금 주민 파일은 모두 `bond` 없음 → **게임 동작은 반영 전까지 그대로**).

## 데이터 — 주민 파일 `emote.bond`
```json
"bond": {
  "bands": [ { "id": "friend", "name": "친구", "from": 30, "greet": ["heart","wave"], "joy": [], "reach": { "emote": "heart", "sfx": "acorn" } } ],
  "rules": [ { "id": "r…", "when": { "keys": ["fish"], "min": 30, "max": 100, "want": true }, "then": { "kind": "delight", "reply": ["fish","bang"], "points": 4, "gesture": "jump" } } ]
}
```
- 첫 구간 `from` 은 0, 오름차순. 처음 값(`defaultBond`)은 섬 전체 친밀도 단계 `rules.json town.tiers` (0·10·30·60·90) 로 나눈 다섯 구간 + 빈 결정표.
- 검사 `town/traits.js checkBond` (구간 순서·0~100·이모티콘 3개까지·보낼 수 있는 것만 조건에·판정·점수 0~5·몸짓).
- 섬 전체 숫자(`tiers`·`talkBonus`·`giftPoints`·`countedPerDay`)는 바꾸지 않았다. 결정표 「호감도 +N」은 이모티콘 대화 점수만 바꾸고 하루 세는 횟수는 그대로.

## 게임 쪽
- `festival/talk.js`: 판정·인사에 `friendship: v.friendship` 을 넘김. 대화 중 호감도가 구간 경계를 처음 넘으면 (이모티콘 대화·선물·부탁 모두) 머리 위 큰 이모티콘(`talkui say({ big: true })`, css `.fe-bubble.is-big`) + 효과음 + 이벤트 `festival:bandReach {slug, band, name, friendship}`.
- `town/talk.js` 의 구간 인사는 E.greet 가 festival 쪽 greetOf 를 쓰므로 저절로 걸린다.
- **놓친 큰 반응**: 큰 반응을 보여 준 데까지의 호감도를 `villagers[slug].bondSeen` 에 적는다. 글 대화·편지·답례로 오르거나 창이 닫혀 못 보여 준 구간은 다음 대화(글·이모티콘 어느 쪽이든) 인사 앞에서 한 번 보여 준다 — `town/talk.js` 가 대화를 열 때 `festival.bond.mark(V)`(예전 저장은 지금 값부터, 소급 안 함), 하루 첫 말 걸기 보너스 뒤 `festival.bond.missed(V, E)`. 판정은 순수 `judge.js missedReach(bond, seen, f)`. 이모티콘 대화면 머리 위 큰 이모티콘, 글 대화면 알림 「○○ 마음이 「구간」에 닿았어요」 + 기뻐하기 + 효과음. 이벤트 `festival:bandReach` 에 `missed: true`. 테스트 `tests/bond-reach.test.mjs`.

## 편집기 — 스토리 편집기 새 탭 「호감도 반응」 (`#bond`, `#bond/coco`)
- 모듈 `story-editor/bond.js` (게시 목록 `assets/story/editor-files.json` 에 추가). words.js 가 만들고 같은 초안 `talk/<slug>` 에 저장 → 반영은 **"스토리 반영"** (`tools/apply-traits.mjs`, 경로 `emote/bond`).
- 화면: 판단 순서 3단 그림 · 주민 고르기 · ① 호감도 길 (0~100 구간 띠, 경계 동그라미 끌기/화살표 키, 섬 전체 단계 점선 표시) · ② 고른 구간 카드 (이름·시작값·인사·기쁠 때 대답·처음 닿을 때 큰 반응+효과음, 나누기/빼기) · ③ 대화 결정표 (만약/그러면 줄, 순서 바꾸기·복제·빼기, 예시 줄 셋) · ④ 호감도가 오르는 길 (공용 숫자 + 노는 방식 셋별 구간까지 며칠) · 왼쪽 **대화 시험** (호감도 슬라이더, 보내면 같은 판정 코드로 대답·호감도가 오르고, **판정 과정**을 1·2·3 단계로 보여 주고 걸린 결정표 줄을 빛냄, 다음 날).
- 편집기 전체 다듬기: 크림 종이 + 점무늬 바탕 · 잎 초록 머리띠 · 노란 알약 탭 · 둥근 카드(두꺼운 테 + 아래 그림자) · 통통한 버튼 · 글자 15.5px/1.62 (어두운 모드 값도 같이).

## 주민만의 선물 (keepsake)
- 규칙 `src/gameplay/town/keepsake.js` (앞쪽 순수 함수 + `createKeepsake` 고리, town/index.js 가 만들고 town/talk.js 가 인사 뒤 · 깜짝 선물 앞에서 `step` 을 부른다). 설정 `rules.json town.keepsake = { tiers: ["friend","close","best"] }` (숫자는 `town.tiers` 30·60·90 그대로, rules.json version 4 → 5).
- 단계에 닿은 날을 `villagers[slug].keepsake.seen` 에 적고 (대화 중 오르면 `town:bond` up → 그날, 편지 등 대화 밖에서 오른 것은 다음 대화 때 날 모름 `''` → 바로) **다음 날 처음 말 걸 때 하루 하나, 낮은 단계부터** 준다 (`got`). 예전 저장(이미 친구·단짝·절친)도 대화할 때마다 하나씩 받는다.
- 선물 표 `KEEPSAKE`: 친구 · 단짝 = 있는 가구의 그 주민 색 변형 (가방 칸 `variant` — 사진 FU-17 과 같은 길, 새 아이템 없음), 절친 = 새 가구 **FU-113–124** (`src/data/album-items.js KEEPSAKE_FURN`, 출처 `keepsake` — 상점·나무 흔들기에 안 섞임, 모델 `assets/blender/keepsake_furniture.py`, 스펙 status review): 코코 캣타워 · 보리 강아지 집 · 모찌 화단 수레 · 두부 낚시 의자 · 퐁 빵 화덕 · 초롱 우산 연못 · 단풍 화석 진열장 · 구름 바다 그림(벽) · 달무리 별자리 지구본 · 파도 바다 탐험 상자 · 쌀알 해바라기씨 서랍장 · 보름 흔들의자.
- 주는 말은 주민 파일 `lines.keepsake.<friend|close|best>` (고를 대사 목록 — 한 칸 = 이어지는 두 줄, `{item}` = 선물 이름, 주민마다 성격·말끝에 맞춰 단계마다 두 가지 · `keepsakeLines` 가 하나 고름, 비면 공용 `KEEPSAKE_LINES`). 이모티콘 대화 말풍선은 주민마다 `KEEPSAKE_EMOTES_OF` (없는 단계는 공용 `KEEPSAKE_EMOTES`). 주민 파일 12개 version +1 (코코~파도 4 → 5, 쌀알·보름 1 → 2 — fest-heart-tutorial 이 미뤄 둔 +1 도 이것으로 처리).
- 스토리 편집기 「주민」 탭 글 대사에 「주민만의 선물 · 친구 선물 (친구 30 다음 날)」 처럼 보이고 고친다 (`town/traits.js LINE_LABELS·SUB_LABELS.keepsake`, 언제 나오나 `story-editor/words.js WHEN.keepsake`).
- 가방이 꽉 차면 `v.pending` (다음 대화). 받은 순간 앨범 사진 (kind `keepsake` 「🎁 주민 선물」), 이벤트 `town:keepsake { slug, tier, item, variant, first, x, z, cast }`.
- 장면 **s76-first-keepsake** (trigger `keepsake-first` = 처음 받은 선물, 배우 coco 자리에 그 주민 `cast`, 추억 묶음 🐾 주민). s77–s78 은 만들지 않았다.
- 테스트: `tests/keepsake.test.mjs` (표·변형·하루 하나), 가구 개수 84 → 96 (`assets.test` · `items.test`), villagers 지문에서 `KEEPSAKE_FURN_IDS` 뺌.

## 확인
- `node --test tests/` 커밋 전 한 번 (아래 커밋 메시지).
- 브라우저·스크린샷 확인은 안 함 (작업 원칙). node 로 판정 함수만 짧게 확인 (결정표 줄 · 구간 인사 · 경계 넘기).

## 남은 것
- FU-113–124 모델 검수 (리소스 편집기에서 확정/다시 열기). 렌더는 열어 보지 않았다.

## 문서 세션이 반영할 문장
- CLAUDE.md 「스토리와 "스토리 반영" 흐름」의 스토리 편집기 탭 목록: **장면 · 주민 · 호감도 반응 · 편지 · 그 밖의 글** — 「호감도 반응」(`#bond`, `story-editor/bond.js`)은 주민 파일 `emote.bond` (0~100 구간 `bands` + 결정표 `rules`, 판정 `festival/judge.js bandOf·ruleFor·bandCross`)를 고친다. 저장은 `talk/<slug>` 그대로.
- CLAUDE.md 「주민과 더 가깝게 (M15 …)」 끝에: **주민만의 선물** `town/keepsake.js` — 친구·단짝·절친에 닿은 다음 날 처음 말 걸 때 하루 하나 (친구·단짝 = 색 변형, 절친 = FU-113–124 `album-items.js KEEPSAKE_FURN`), 설정 `rules.json town.keepsake`, 저장 `villagers[slug].keepsake`, 장면 s76 (`keepsake-first`), 앨범 kind `keepsake`. 노트 `docs/notes/fest-bond-gifts.md`.
- CLAUDE.md 「명령어」 개수 박은 테스트: 가구 96.
- CONTRACTS 「town」: 이벤트 `town:keepsake`, 저장 칸 `villagers[slug].keepsake`, 주민 파일 대사 `lines.keepsake.<friend|close|best>`.
- CONTRACTS 「festival」: `judge(..., { friendship })` 결과에 `band`·`rule`·`trace`, 이벤트 `festival:bandReach` (`missed: true` = 놓쳤다가 다음 대화에서), `talkui.say(toks, { big })`, 서비스 `festival.bond = { mark(V), missed(V, E) }`, 저장 칸 `villagers[slug].bondSeen`.
