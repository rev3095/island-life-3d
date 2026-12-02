# fest-heart-tutorial — 축제 마음 열기 · 축제 튜토리얼 (브랜치 `fest-heart-tutorial`, 포트 4255)

사용자 요청 (2026-11-18): "주민 호감도 채우면 축제 물품 받고 축제 열 수 있게 관련 대화와 축제 관련 튜토리얼 진행해줘".
호감도 숫자(`tiers`·`parts.open`·`giftPoints`)는 바꾸지 않았다 → 「보통 5~7일」 그대로 (`festival-pace` 다시 안 돌림).

## 점검 결과 (고치기 전 빈 곳)
- 부품은 이모티콘 대화에서 🎉 를 보낼 때만(`fest.js ask`) — **글 대사 모드엔 축제 길이 없었다**.
- 마음 열기에 닿아도 표시·알림이 없었다 (머리 위 💭 는 이사 묻기만).
- 다 모았을 때 진행 주민 대화가 없었다. 첫 부품 장면은 이미 s05 (그대로 둠).

## 한 일
| 무엇 | 파일 | 내용 |
|---|---|---|
| 건네기 대화 | `festival/fest.js` `partTalk`·`roleTalk`·`greet`·`prep`·`partStatus` | 상태 locked → open(💭, 아직 안 말함) → waiting / ready(🎁 가방에 있음) → done. 대화를 열면 인사에 이어 **주민이 먼저** 꺼낸다: open = 축제 이야기 + 준비물, ready = 「가져왔어?」 줄게/아직 → 부품 → 「남은 부품 n개」(다 모으면 「보리한테 가 봐」). 🎉 로 물어도 같은 길. 글 = 주민 파일 `lines.festival`, 이모티콘 = 설정 `heart.emotes` |
| 진행 역할 | 같은 파일 `roleTalk` | 보리(bell): 다 모은 뒤 첫 대화 `announce` 「내일 저녁 6시, 광장 모닥불 앞」 + 알림, 축제 날 `today`, 기다리는 동안 한 번 `wait`. 단풍(photo): `wait`·`today` |
| 표시·부르기 | `festival/heart.js` (새) | 0.5초마다 상태 → 머리 위 💭/🎁 (보리는 알림 전 📢), 4.5칸 안에 오면 하루 한 번 「○○이 손을 흔들어요」, 처음 마음이 열리면 `festival:heart {slug, first, cast, x, z}` + 알림. 다섯 다 모으면 장면이 끝난 뒤 보리 알림 (글 모드 = 대화 창, 이모티콘 모드 = 알림) |
| 대사 | `assets/villagers/{chorong,coco,mochi,pong,dubu,bori,danpung}.json` `lines.festival` 칸만 | 부품 주인: `open·need·remind·have·give·left·ready·done` ({want}·{item}·{n}), 보리 `wait·announce·today`, 단풍 `wait·today`. 주민 파일 `version` 은 안 올림 (선물·이모티콘 칸을 고치는 fest-bond-gifts 와 충돌 줄이려고 — 합칠 때 +1) |
| 설정 | `assets/festival/config.json` `heart.emotes` (새 칸) | 주민별 이모티콘 순서 (`default` + 주민 덮어쓰기) |
| town 고리 | `town/talk.js` 1줄 · `town/index.js` 1줄 | 인사 뒤 `festival.greet(V, E, {lines, emotes})` (인사를 첫 말에 붙임) · 이름표 말풍선 `?? festival.mark(slug)` |
| 튜토리얼 | `intro/tips.js` `festHeart·festPart·festOpen·festFirst`·`FEST_STEPS`·`prepLine`, `intro/index.js`, `intro/guide.js` | `festival:started`(s04 뒤) → 단계 카드 ①친해지기 ②호감도 차면 물품 ③다섯이면 축제 를 하나씩, 첫 부품 때 카드. 섬폰 💡「안내」에 「🎪 축제 준비 n/5」 + 다음 할 일 한 줄 (가져다줄 것 > 들을 이야기 > 모을 것 > 친해질 주민 > 축제 날). 「친해진 정도」 글을 🎉 대신 「말을 걸어 봐요」로 |
| 장면 | `assets/story/scenes/s73-heart-open.json`, `story/rules.js` 트리거 `festival-heart`, `index.json`·`files.js`·`editor-files.json` | 처음 마음이 열린 주민이 손 흔들며 💭 (배우 `chorong` 자리에 그 주민 — `vars.cast`, 자리 `event` = 그 주민). 연출안 A·B, status review. 예전에 🎉 로 이미 들은 저장엔 안 튼다. s74·s75 는 쓰지 않음 |

## 확인
- `node --test tests/` 한 번 (아래 보고). 브라우저·자동 플레이는 안 함 — 장면 s73·머리 위 표시·보리 알림은 눈으로 못 봄.
- 웹 빌드: `heart.js` 는 `festival/index.js` 정적 import 라 src 묶음에 들어간다. s73 은 `files.js` 글자로 묶인다.

## 문서 세션이 반영할 문장
- CLAUDE.md 「큰 구조」 축제 쪽(또는 z5 노트 링크 옆): **축제 마음 열기 (fest-heart-tutorial)**: 호감도가 `parts.open` 에 닿은 부품 주인은 머리 위 💭(가방에 준비물이 있으면 🎁)를 띄우고 가까이 가면 부르며, 말을 걸면 인사에 이어 먼저 축제 이야기·준비물을 꺼내고 건네받으면 부품을 준다 (`festival/fest.js partTalk`, 표시 `festival/heart.js`, 글 대사·이모티콘 모드 둘 다 — 대사 주민 파일 `lines.festival`, 이모티콘 `config.json heart.emotes`). 다섯 다 모으면 보리가 「내일 저녁 6시 광장」을 알린다. 축제 튜토리얼 카드(intro `FEST_STEPS`)·섬폰 안내 「축제 준비 n/5」. 첫 마음 열기 장면 s73 (트리거 `festival-heart`). 노트 `docs/notes/fest-heart-tutorial.md`.
- CONTRACTS 「축제」: 이벤트 `festival:heart {slug, first, cast, x, z}` · `festival:told {slug, id, label}` · `festival:call {slug, mark}` 추가. 서비스 `festival.greet(V, E, pre)` · `mark(slug)` · `prep()`. 상태 `state.festival` 에 `heart {slug: day}` · `called {slug: day}` · `roleSaid {slug}` · `announcedBy`.
- `docs/notes/story.md` 트리거 표: `festival-heart` (festival:heart 의 first).
- 스토리 편집기: `lines.festival` 묶음 이름표(`traits.js LINE_LABELS`)에 '축제 마음 열기' — 지금은 칸 이름(festival)이 그대로 보인다. 하위 칸 `need·have·give·left·ready·wait·announce·today` 이름표도 (SUB_LABELS.festival).
- QA 봇(`tests/playthrough/scenario.js`): 축제 단계는 이제 🎉 없이도 주민이 먼저 꺼낸다 — 봇이 🎉 로 묻는 단계는 그대로 돌지만, 대화를 열자마자 축제 대화가 먼저 나오므로 확인 필요.

## 합치기 (2026-12-03, 사용자 요청 「main에 합쳐줘」)
- 합치기 전 후속: 스토리 편집기 이름표 `traits.js` — `LINE_LABELS.festival` '축제 마음 열기' + `SUB_LABELS.festival` (하위 칸 11개) · 편지 `letters.festival` 은 '첫 축제 축하' 로 따로 (안 그러면 편지 칸도 '축제 마음 열기' 로 보임). 위 「문서 세션」 목록의 이름표 항목은 끝남.
- 남김: 주민 파일 `version` +1 은 fest-bond-gifts 가 합쳐질 때 같이 (아직 main 에 없음). CLAUDE.md·CONTRACTS 문장은 문서 세션. QA 봇 `festival-loop` 은 돌려 보지 않음 — 대화를 열면 축제 대화가 먼저 나오는 것에 봇이 맞는지 다음 자동 플레이 때 확인.
