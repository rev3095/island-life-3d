# story-polish — backlog B-04 · B-05 · B-10 · B-40 (2026-12-10)

브랜치 `story-polish` (main 9c2b05d 위). 화면·브라우저 확인은 하지 않았다 (사용자 절대원칙) — `node --test tests/` 만.

## B-04 · s01 도착 장면을 이름 정하기 *전*으로

- 트리거 `newgame` 이 듣는 이벤트를 `intro:named` → **`intro:arrive`** 로 (`story/rules.js TRIGGERS`).
- `intro/index.js`: 새 게임(`!state.player.name`)의 `game:ready` 에서 `arriveThenName()` — s01 이 있고 아직 안 봤으면 `intro:arrive {}` 를 보내고, `story:end` 가 오거나 장면이 줄에도 재생에도 없으면(2초 뒤) · 늦어도 90초 뒤 이름 정하기 창을 연다. 장면이 없거나 이미 봤거나(프롤로그 칸이 `replaces` 로 본 것으로 적은 경우 포함) story 모듈이 없으면 바로 이름 정하기.
- 이름이 없는 동안 intro `holding` 이 true 라 밤톨 첫 안내는 그대로 기다리고, 그 뒤에도 B-05 의 `storyBusy` 가 줄 선 장면을 본다.
- `s01-arrival.json` v2 (status review): 섬 이름이 아직 없으니 자막 `{island}` 를 빼고 A c4 「이 섬에 이름을 붙여 줄까요?」(이름 정하기로 넘어가는 한 줄) · B c1 「아직 이름 없는 작은 섬」. 배우 자리·카메라는 그대로 (선착장 끝 = 배 대는 곳).
- `assets/story/index.json` 순서: s01 → 이름 정하기 → 밤톨 안내.
- **기존 저장**: 이름이 있는 저장은 `intro:arrive` 를 안 보낸다 — 이미 본 s01 은 그대로, 줄(`state.story.queue`)에 남은 s01 은 예전처럼 다음에 이어서 튼다. 이름을 정했는데 s01 을 못 본 채 줄에도 없는 드문 저장은 s01 을 건너뛴다 (추억 다시 보기 목록엔 「?」).
- storyline 프롤로그 칸 `named` 은 그대로 `intro:named` 을 듣는다 (프롤로그가 켜지면 s01 대신 이름 정한 뒤에 VN 씬 — 지금은 꺼짐).

## B-05 · 장면 동안 막기를 정식 갈고리로

- story 의 `ui.isBlocking` 감싸기(`ui.storyWrapped`)를 걷어냈다.
- `src/ui/index.js`: `ui.isBlocking()` = **창 또는 장면** (`panels.blocking() || story.playing`) — 행동 키 디스패처·채집·이동·마우스·섬폰 키가 예전처럼 장면 동안 기다린다. 창만 보는 `ui.panelsBlocking()` 을 더해 story 의 「지금 틀어도 되나」(`free`)가 쓴다.
- town 은 `story.playing` 을 직접 본다: `keepers.js` 밤톨 첫 안내·첫날 축하 (`storyBusy` = 트는 중이거나 줄 선 장면 있음 → s01 → 이름 → 안내 순서) · `villager.js` 장면 동안 쳐다보기·반가워하기 쉼 · `companion.js waitFree` · `labels.js` 이름표 숨김 · `song.js` 저녁 노래 시작.

## B-10 · `?story=s11-ending-photo` 카메라가 나무에 붙음

- 원인: s11 연출안 A 의 카메라 거리(c1 `dist` 10, 나머지 6.8)가 축제 광장 반지름(6)을 넘어, 광장 둘레(R+0.6 밖)에 남은 나무 사이에 카메라가 섰다. `clearCam` 은 나무 바닥 원(0.8)에 들어갔을 때만 당겨서 나무 바로 앞에 붙었다.
- `story/rules.js fitInCircle(c, area)` (순수): 대상이 원 안인데 카메라가 원 밖이면 수평 거리를 원 가장자리까지 줄이고 그만큼 위로 올려 대상까지 거리(화면에 담기는 크기)를 지킨다 — 내려다보는 각 60도까지, 원래보다 낮아지진 않음.
- `story/index.js`: 장면 기준 자리가 `places.festival` 원 안이면 `P.area = {x, z, r: radius + 0.2}`, `camNow` 가 `fitInCircle` → `clearCam` 순서 (s10·s11·부품 장면 모두).
- 테스트 `tests/story.test.mjs` 「B-10」: s11 의 모든 컷 카메라가 광장 원 안 · 거리 유지 · 낮아지지 않음 · 원 없음/이미 안/대상 밖이면 그대로.
- 편집기 스케치(`project`)는 아직 `fitInCircle` 을 모른다 (게임보다 조금 낮고 멀게 보임).

## B-40 · 단풍·구름 목소리

- `assets/sound/voices.json` v2: `danpung` 「차분하고 또박또박 · 조금 콧소리」(f0 335, syl 0.096, nasal, crisp 1.2) · `gureum` 「작고 수줍게 말끝을 흐림」(f0 430, syl 0.105, soft, droop 2.2). 성격 칸(꼼꼼한 수집가 존댓말 / 수줍은 그림쟁이)에 맞춘 추천값.
- 주민 파일 `danpung.json`·`gureum.json` v6: `voice` 가 자기 목소리를 가리킨다 (예전 코코·모찌 빌림).
- `node tools/bake-sound.mjs --only=danpung,gureum` → `assets/sound/baked/voice-danpung.ogg`(105KB)·`voice-gureum.ogg`(102KB), `baked.json` v4 (목소리 13). 들어 보기는 안 함.

## 문서 세션이 반영할 문장

- `docs/notes/story.md` 트리거 표: `newgame` | `intro:arrive` (새 게임 game:ready, 이름 정하기 전 — B-04) | | s01 섬에 도착.
- `docs/notes/story.md` 재생기 「장면 동안」: "`ui.isBlocking()` 을 감싸서 true" → "`ui.isBlocking()` 이 `story.playing` 을 본다 (B-05, `src/ui/index.js`) · town 은 `story.playing` 을 직접 본다 · 창만은 `ui.panelsBlocking()`". 갈고리 제안 H1·H2 는 「됨 (story-polish)」.
- `docs/notes/story.md` 카메라 절: "축제 광장 장면은 카메라를 광장 원(R+0.2) 안으로 당기고 그만큼 올린다 (`rules.fitInCircle`, B-10) — 그다음 `clearCam`."
- CONTRACTS 「ui」: `ui.isBlocking()` = 창이 열렸거나 스토리 장면을 트는 중 · `ui.panelsBlocking()` = 창만. 이벤트 `intro:arrive {}` (intro → story, 새 게임 이름 정하기 전).
- CLAUDE.md 「게임 런타임」 디스패처 문단 끝 "(UI 창이 열려 있으면 `ui.isBlocking()` 으로 막힘)" → "(UI 창이 열려 있거나 장면을 트는 중이면 `ui.isBlocking()` 으로 막힘)".
- `docs/notes/m6-p4-sound.md` 목소리 표: 단풍·구름 자기 목소리 (B-40).
