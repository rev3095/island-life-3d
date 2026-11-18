# fest-heart-tutorial (브랜치 `fest-heart-tutorial`, 포트 4255) — 중간 (사용 한도로 멈춤)

## 한 일
- 주민 파일 7개(`chorong coco mochi pong dubu bori danpung`)에 `lines.festival` 칸만 더함 (version 은 안 올림 — 같은 파일을 고치는 fest-bond-gifts 와 충돌 줄이려고).
  - 부품 주인 5명: `open`(먼저 말 걸기) · `need`({want}) · `remind` · `have`(줄게/아직) · `give`({item}) · `left`({n} 남은 수) · `ready` · `done`
  - 보리: `wait` · `announce`(「다 모였어요, 내일 저녁 6시 광장 모닥불」) · `today` / 단풍: `wait` · `today`

## 점검 결과 (지금 흐름의 빈 곳)
- 부품은 이모티콘 대화에서 🎉 를 보낼 때만(`fest.js ask`) — **글 대사 모드엔 축제 길이 없다**.
- 마음 열기에 닿아도 알림·머리 위 표시가 없다 (town/index.js labels 의 bubble 은 이사 💭 만).
- 다 모았을 때 알림은 토스트·팁뿐, 진행 주민 대화 없음. 첫 부품 장면은 이미 s05 가 있다.

## 남은 일 (설계 정해 둠)
1. `src/gameplay/festival/heart.js` 새로: 주민 상태 locked/open(💭)/ready(🎁 가방에 필요한 것 있음)/waiting/done, 0.5초마다 계산 → `festival:heart {slug, first}` · 가까이 가면 하루 한 번 「○○이 할 이야기가 있대요」. 서비스 `festival.mark(slug)` · `festival.greet(V, E, pre)`.
2. `fest.js ask` 를 `partTalk(V, say, …)` 로 일반화 — 글 모드는 `speaker(ctx, V.person, {want,item,n})` + `lines.festival`, 이모티콘 모드는 `config.json heart.emotes[slug]` (새 칸) 순서. 받은 뒤 `left`/`ready` 줄.
3. `festival:ready` 뒤 장면이 끝나면 보리 `announce` 대화(ui.dialog), 축제 날 보리·단풍 `today`.
4. town 고리 두 줄: `talk.js` 인사 뒤 `festival.greet` · `town/index.js` labels bubble 에 `?? festival.mark(V.slug)`.
5. intro: s04 뒤 단계 카드 ①친해지기 ②호감도 차면 물품 ③다섯이면 축제 (tips.js TIPS 셋), 섬폰 안내(guide.js)에 「축제 준비 n/5 · 다음 할 일」 칸.
6. 장면 s73 = 처음 마음이 열린 주민이 먼저 부르는 장면(trigger manual, `story.play(id,{vars:{cast:{chorong:slug}}})`, place 없는 이름이면 플레이어 자리 — PLACES 검사 때문에 `plaza`/`event` 중 고를 것) → `index.json`·`story/files.js`·`m19-memories` 수.
7. `build-web.mjs` 에 heart.js 가 묶이는지, `node --test tests/` 한 번.

## 문서 세션이 반영할 문장
- (남은 일을 마친 뒤 채운다)
