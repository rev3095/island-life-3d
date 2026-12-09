# game-polish — backlog B-07 · B-15 · B-38 (2026-12-10)

브랜치 `game-polish` (main dd7f1e9 위). 확인: `node --test tests/` 만 (게임·편집기 화면은 확인 안 함).

## B-07 장면 이모티콘 → Z5 이모티콘 id

- 장면 파일 `actors[].emote` · `choice.options[].emote` 에 **Z5 id** 를 쓸 수 있다: `"wave"`, 여러 개는 빈칸으로 `"wave smile"`, 아이템 `"item:shell.clam"`. 모든 낱말이 id 일 때만 Z5 로 보고, 아니면(예전 `"👋"`, 글 선택지) 지금처럼 글자 그대로 — **예전 장면 파일은 바꿀 것 없음**.
- `story/rules.js`: `EMOTE_IDS` (emotes.json key → 글자, 테스트가 emotes.json 과 맞춰 봄) · `emoteTokens(s)` · `emoteText(s)`. 예전 `EMOTES` 글자 판은 그대로 둠.
- `story/layer.js`: `createLayer(ctx, { emotes, items })` — `festival.emotes.token()` 으로 SVG·아이템 그림을 그린다. 세트가 아직 없으면 `emoteText` 글자로. VN 대사 상자 얼굴(`say.face`)도 id 면 글자로.
- `story.css`: 장면 말풍선을 Z5 대화 말풍선 `.fe-bubble` 과 같은 바탕(#FBF7F2)·3px 잉크 테두리·둥글기 20·그림자·18px 꼬리로. Z5 그림은 44px.
- 스토리 편집기 팔레트: 위 「섬 이모티콘 (권장)」 36개(id 저장, 글자로 표시) · 아래 「글자 이모티콘 (예전)」. 칸·미리 보기는 `R.emoteText` 로 글자 표시. **편집기 다시 게시는 안 함** (게시 목록에 rules.js 가 이미 있음).
- 남은 것: 예전 장면 파일 글자를 id 로 바꾸는 일괄 변환은 하지 않음 (Z5 에 없는 글자 🏮🎆📷 등이 많음). 필요하면 장면별로 편집기에서.

## B-15 행사 도장 → 섬폰 도감 탭

- `events/eventsui.js` `stampsPanel(panel, src, { bar })` — 도감 진행 막대 둘(올해 도장 · 받아 본 행사) + 도장 칸 넷 + 한 줄.
- 서비스 `ctx.services.events.dexPanel(panel, { bar })` 추가 (별자리 `stars.dexPanel` 과 같은 모양).
- `ui/phone.js` 도감: `PANELS = { star, stamp }` — 서비스가 있으면 탭 「🏮 행사 도장」(`phone.dex.tab.stamp`).
- 달력 창(UI-13)의 도장 칸은 빼고 「🏮 2026년 행사 도장 n / 4 — 섬폰 도감 「행사 도장」 탭에서」 한 줄.

## B-38 주민 사라지기 → 디더

- `town/actor.js` `setOpacity(a)` 는 이제 `A.opacity`·`root.visible` 만 바꾸고 **재질 `opacity`·`transparent`·`depthWrite` 를 건드리지 않는다**.
- `toon.fade.value` 를 getter/setter 로 바꿈: 읽기 = `max(가림 투명 값, (1 − opacity) / FADE_MAX)`, 쓰기 = 가림 투명 값. world/occlusion 이 매 프레임 값을 써도 사라지기와 안 다툼. 사라질 때는 1/FADE_MAX 를 곱해 디더가 끝까지 지운다.
- `events/props.js` 행사 소품(머리에 쓰는 것)은 주인 `toon.fade.value` 를 그대로 따라간다 (예전엔 `min(fade, opacity)` 라 사라질 때 오히려 진해졌음).
- 그림자(깊이 재질)는 디더를 안 받아 다 사라질 때(opacity ≤ 0.01) 같이 꺼진다 — 예전 반투명 때도 같았음.

## 문서 세션이 반영할 문장

- CONTRACTS.md 341줄 「집을 드나드는 주민은 재질의 `opacity`·`transparent` 를 바꾸고 `needsUpdate` 한다…」 → **「집을 드나드는 주민(actor `setOpacity`·`fade`)은 재질을 바꾸지 않고 `toon.fade` 디더 uniform 으로 지운다 (값 = max(가림 투명, 사라진 만큼 ÷ FADE_MAX)). 재질은 늘 불투명 — 툰·외곽선 재질을 바꿀 때 `fade` uniform 만 이어 주면 된다 (B-38).」**
- CONTRACTS 서비스 표 `events`: `dexPanel(panel, { bar })` 추가 — 섬폰 도감 「🏮 행사 도장」 탭 (UI-15, B-15).
- CLAUDE.md 8차 줄 「섬폰 「📅 달력」(`ui.calendar`)·도장」 → 「섬폰 「📅 달력」(`ui.calendar`)·도감 「🏮 행사 도장」 탭(UI-15)」.
- docs/notes/story.md · p36-story-editor.md: 장면 emote 칸은 Z5 id(`wave smile`, `item:<id>`) 권장, 예전 글자도 그대로 (B-07, `R.EMOTE_IDS`).
- docs/notes/m8-events.md: 「도장은 달력 창 아래 칸」 → 도감 탭으로 옮김.
