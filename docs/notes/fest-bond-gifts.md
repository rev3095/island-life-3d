# 호감도 반응 설계 (브랜치 `fest-bond-gifts`)

사용자 요청 (2026-12-03): 「호감도 이모티콘 반응 설계를 편집기에 새 탭으로. 지금 어떤 로직으로 진행되는지 모르겠고 이모티콘으로 대화가 안 되는 느낌 — 의사결정 모델처럼 호감도 반응을 판단만 하는 식으로, 인물마다 내가 직접 0~100 기준으로 배치·설계. 편집기 전반을 더 읽기 좋고 동물의 숲처럼 예쁘게.」
(앞서 2026-11-18 「단계별 이모티콘 반응 + 주민만의 선물」 브리프 중 **단계별 반응**은 이 설계로 들어갔다. **주민만의 선물(keepsake)** 은 아직 — 아래 「남은 것」.)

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
- `town/talk.js` 는 그대로 (E.greet 가 festival 쪽 greetOf 를 쓰므로 구간 인사가 저절로 걸린다).

## 편집기 — 스토리 편집기 새 탭 「호감도 반응」 (`#bond`, `#bond/coco`)
- 모듈 `story-editor/bond.js` (게시 목록 `assets/story/editor-files.json` 에 추가). words.js 가 만들고 같은 초안 `talk/<slug>` 에 저장 → 반영은 **"스토리 반영"** (`tools/apply-traits.mjs`, 경로 `emote/bond`).
- 화면: 판단 순서 3단 그림 · 주민 고르기 · ① 호감도 길 (0~100 구간 띠, 경계 동그라미 끌기/화살표 키, 섬 전체 단계 점선 표시) · ② 고른 구간 카드 (이름·시작값·인사·기쁠 때 대답·처음 닿을 때 큰 반응+효과음, 나누기/빼기) · ③ 대화 결정표 (만약/그러면 줄, 순서 바꾸기·복제·빼기, 예시 줄 셋) · ④ 호감도가 오르는 길 (공용 숫자 + 노는 방식 셋별 구간까지 며칠) · 왼쪽 **대화 시험** (호감도 슬라이더, 보내면 같은 판정 코드로 대답·호감도가 오르고, **판정 과정**을 1·2·3 단계로 보여 주고 걸린 결정표 줄을 빛냄, 다음 날).
- 편집기 전체 다듬기: 크림 종이 + 점무늬 바탕 · 잎 초록 머리띠 · 노란 알약 탭 · 둥근 카드(두꺼운 테 + 아래 그림자) · 통통한 버튼 · 글자 15.5px/1.62 (어두운 모드 값도 같이).

## 확인
- `node --test tests/` 커밋 전 한 번 (아래 커밋 메시지).
- 브라우저·스크린샷 확인은 안 함 (작업 원칙). node 로 판정 함수만 짧게 확인 (결정표 줄 · 구간 인사 · 경계 넘기).

## 남은 것
- 주민만의 선물 (FU-113~, 2026-11-18 브리프) — 설계 메모는 공용 노트 폴더 `fest-bond-gifts.md`.
- 구간 「처음 닿을 때」는 이모티콘 대화 창이 열린 동안만 보인다 (글 대화·편지로 오른 것은 다음 대화에 안 보임).

## 문서 세션이 반영할 문장
- CLAUDE.md 「스토리와 "스토리 반영" 흐름」의 스토리 편집기 탭 목록: **장면 · 주민 · 호감도 반응 · 편지 · 그 밖의 글** — 「호감도 반응」(`#bond`, `story-editor/bond.js`)은 주민 파일 `emote.bond` (0~100 구간 `bands` + 결정표 `rules`, 판정 `festival/judge.js bandOf·ruleFor·bandCross`)를 고친다. 저장은 `talk/<slug>` 그대로.
- CONTRACTS 「festival」: `judge(..., { friendship })` 결과에 `band`·`rule`·`trace`, 이벤트 `festival:bandReach`, `talkui.say(toks, { big })`.
