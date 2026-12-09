# PLAN 65 ① data-json — `src/data/*.js` 표를 JSON 으로

2026-12-10, 브랜치 `data-json`. 리소스 교체 현황표(`docs/notes/resource-map.md`) 「다음 할 일」 1번.
Unity 이식(P49) 전에 코드에 박힌 값 표를 파일로 빼서, 게임 코드를 고치지 않고 요소 편집기 → "요소 반영" 으로 바꿀 수 있게 했다.

## 정한 것 (묻지 않고 추천안으로)

- **파일 둘로 묶음** — 새 표 12개 파일 대신 `assets/data/furniture-sets.json` (가구 줄) · `assets/data/item-sets.json` (아이템·분류·이름표) 두 파일. 편집기 게시 목록·아티팩트 파일 수 한도(한 번 255)에 덜 걸리고, Unity 쪽도 두 파일만 읽으면 된다.
- **읽기는 `src/data/tables.js` 하나** — items.json·rules.json 과 같은 방식 (node 는 fs, 브라우저는 `assets.loadJSON` + top-level await). 각 `*-items.js` 는 `tables.js` 에서 받아 **예전과 똑같은 모양**(줄 배열 `[slug, 이름, 칸, …]`·Set·객체)으로 내보낸다 → 쓰는 쪽(게임·테스트·도구·편집기)은 손대지 않음. 함수·계산 규칙(`festivalItems`·`artItems`·`seaItems`·`weightOf`·`seaPackOf` …)은 js 에 남김.
- **JSON 줄은 객체** (`{slug, name, size, from, emoji, price, buy, source, id, season?, outdoor?}`) — items.json `furniture` 와 같은 칸 이름이라 편집기·Unity(Newtonsoft) 가 그대로 읽는다. 예전 줄 배열 모양은 `tables.js furnRows(key)` 가 다시 만든다.
- **밖에 놓는 가구(OUTDOOR)** = `furniture-sets.json outdoor` (예전 실내 가구 중 밖에 어울리는 것) + 줄에 `outdoor: true` (야외 가구 넷 · 별 망원경).
- **계절 가구 얻는 법 글**은 예전엔 `FROM(season)` 으로 만들었지만 이제 표에 글 그대로 (편집기에서 고칠 수 있게).
- 옮기기 전후 비교: 아이템 사전 293개 전부와 `*-items.js`·`spawns.js` 가 내보내는 값 50개가 JSON 문자열까지 같았다 (한 번 쓰는 비교 스크립트, 저장 안 함).

## 옮긴 표

| 예전 자리 | 새 자리 |
|---|---|
| `festival-items.js` FESTIVAL_CATEGORY · FESTIVAL_GOODS · FESTIVAL_FURN | item-sets `catalog.extraCategories.festival` · `festival` / furniture-sets `festival` |
| `event-items.js` EVENT_CATEGORY · EVENT_GOODS · EVENT_FURN | `extraCategories.event` · `event` (색 변형은 `model`·`variant` 칸) / `event` |
| `decor-items.js` DECOR_FURN · FAVOR_FURN · OUTDOOR | furniture-sets `decor` · `favor` · `outdoor` + 줄 `outdoor: true` |
| `night-items.js` NIGHT_CATEGORY · NIGHT_GOODS · NIGHT_FURN | `extraCategories.night` · `night` / `night` |
| `daily-items.js` DAILY_STARS · RECIPE_NOTE(+이름·값·얻는 법) · DAILY_FURN · 코드 MA-11/12 | `dailyStars` · `recipeNote` · `daily` (`starCode`·`starModel`) / `daily` |
| `album-items.js` ALBUM_FURN · STORY_FURN · KEEPSAKE_FURN | furniture-sets `album` · `story` · `keepsake` |
| `contest-items.js` CONTEST_FURN · `visit-items.js` VISIT_FURN | `contest` · `visit` |
| `seasonal-items.js` SEASONS · SEASON_KO · SEASON_THEME · SEASON_FURN | item-sets `seasons` / furniture-sets `seasonal` |
| `art-items.js` ART_CATEGORY · FAKE_PRICE · FAKE_LOOK · MUSEUM_TELL · 얻는 법 글 | `extraCategories.art` · `art.fakePrice` · `art.fakeLook` · `art.museumTell` · `art.from` |
| `sea-items.js` SEA_CATEGORY · SEA_SPEEDS · SCUBA_KIT · SEA_PACK_SEASONS | `extraCategories.sea` · `sea.speeds` · `sea.scubaKit` · `sea.packSeasons` |
| `offshore-items.js` OFFSHORE_HABITAT · 장소 「먼바다」 · 물고기 기본 색 | `offshore.habitat` · `offshore.place` · `catalog.fishColorDefault` |
| `items.js` 기본 분류·이름표 · 감정 전 화석 id · 물고기 기본 색 · COLLECTIBLE | `catalog.categories` · `categoryNames` · `unknownFossil` · `fishColorDefault` · `collectible` |
| `spawns.js` HABITAT_POOLS · BUG_PLACES | `spawns.habitatPools` · `spawns.bugPlaces` |
| `museum.js` 도감 「잡아 봤다」 분류 | `catalog.caught` |

출현 확률(`rules.json gather`)·레시피(`rules.json recipes`)·생일·하루·상점 숫자는 6차(M6-P5)부터 이미 JSON 이었다.

## 남긴 것 (코드)

- 계산 규칙: `items.js` 의 id·code·icon 붙이기, `weightOf`, `sizeOf`/`placeOf`, 가구 특수 칸(`radio → plays: 'bgm'`, `fish-tank`·`bug-case → holds`) — 한 줄씩이라 규칙으로 둠. 다음에 옮긴다면 furniture 줄 칸 `plays`·`holds` 로.
- `spawns.js` 바위 표(`rock()` 의 철광석·점토·도토리 주머니 순서와 fade 계산), 나무 흔들기 순서 — 확률 값은 이미 rules.json, 순서는 규칙.
- `economy.js`·`day.js`·`birthdays.js`(달 길이)·`inventory.js SLOTS 20`·`wallet.js WALLET_MAX`·`save.js` 이전 규칙·`index.js` 자동 저장 간격 — 숫자 몇 개라 이번엔 안 옮김 (다음 할 일).
- `tools/elem-checks.mjs` 의 `CAT_KO`·`SEA_SPEED_KO`·`CODE_ITEMS`·`SEASON_ITEMS` 는 예전처럼 사본 (테스트가 같음을 본다) — 요소 편집기가 게임 모듈을 import 하지 않게 하려는 기존 결정.

## 편집기·빌드

- **요소 편집기**: 새 탭 묶음 「🎁 더한 아이템·가구」 — 표 `furn-event`(행사+축제) · `furn-decor`(야외+좋아하는 가구) · `furn-night`(밤 가게+별 조각) · `furn-season`(계절+트로피) · `furn-bond`(사연 답례+절친 선물) · `furn-album`(앨범+친구 섬) · `goods-event`(행사+축제 아이템) · `goods-night`(야시장+별 조각). 이름·값·사는 값·얻는 법 글을 고친다 (번호·크기·출처·계절은 모델·묶음과 이어져 보기만). 경로 첫 칸 `furnsets` · `itemsets` (`tools/apply-edits.mjs ELEM_FILES`, `elem-editor/main.js FILES`), 게시 목록 `elem-editor/files.json` 에 두 파일.
- 아직 편집기 표가 없는 칸: 분류 이름표·서식지·미술품 가품 색/느루 대사(`art.museumTell` 은 스토리 편집기 「그 밖의 글」이 읽기만 함)·바다 빠르기 이름 — 다음 할 일.
- **웹 빌드**: `assets/data/` 는 처음 받는 `island` 묶음 (따옴표 글자로 찾음) — `tests/data-json.test.mjs` 가 `planWeb()` 으로 확인.
- **편집기 게시 목록**: `src/data/tables.js` 를 싣는 목록(스토리 `assets/story/editor-files.json` · 캐릭터 `assets/villagers/editor-files.json`)에 두 파일을 더함 — 같은 테스트가 `tables.js TABLE_FILES` 와 맞는지 본다.

## 확인

- `node --test tests/` 한 번 (커밋 전). 자동 플레이·브라우저 확인은 안 함 (규칙). 게시는 안 함 — 하루 한 번 자동 점검이 main 합치기·게시.

## 다음 할 일 → 이어서 함 (2026-12-10 같은 브랜치)

1. ✅ **요소 편집기 이름표·서식지·가품 표** — 「🎁 더한 아이템·가구」 → 표 `names` (분류 이름표·쌓이는 수 · 낚시 자리 → 서식지(여러 개 고르기) · 바다 빠르기 이름 · 계절 이름 · 가품 파는 값·느루 대사·가품 색 · 미술품 얻는 법·먼바다 장소 이름). 표 칸 종류에 `text`(글)·`color`(색 하나)를 더함 (`elem-editor/main.js inputFor`·`readInput color1`, `tests/elem.test.mjs` 허용 종류).
2. ✅ **남은 숫자·가구 특수 칸** — `rules.json limits` (`inventorySlots` 20 · `walletMax` 999999 · `autosave {gameMinutes 5, minGapSec 15, fallbackSec 60, dayPollSec 10}`, version 6) ← `inventory.js SLOTS` · `wallet.js WALLET_MAX` · `index.js AUTOSAVE_*`. 요소 편집기 「채집·하루·주민」 → 표 `limits` 「가방·지갑·저장」. 라디오 `plays: "bgm"` · 어항 `holds: "fish"` · 곤충 상자 `holds: "bug"` 은 `items.json furniture` 줄 칸 (version 6) — `items.js` 는 slug 비교 대신 줄 칸을 옮겨 붙인다. 아이템 293개·내보내는 값 50개 다시 같음 확인.
3. **Unity 가져오기** — 이 브랜치 일이 아니라 `unity-import` 트랙 몫. 읽는 법만: `furniture-sets.json` 맨 위 칸 = 묶음, 줄 = items.json furniture 와 같은 칸(+ `id`·`season`·`outdoor`) → 한 클래스, `item-sets.json` 은 칸별 클래스, `rules.json limits` 는 저장·가방 설정.

남은 주의: `tools/elem-checks.mjs` 의 `CAT_KO`·`SEA_SPEED_KO` 는 사본이라, 요소 편집기에서 분류 이름표·빠르기 이름을 바꾸면 `tests/elem.test.mjs`(빠르기 = SEA_SPEEDS) 가 걸린다 — 그때는 사본도 같이 고친다 (요소 반영 때 테스트가 알려 줌). 바위·나무 흔들기 순서, 출현 몫 계산, `birthdays.js` 달 길이, `save.js` 이전 규칙은 규칙이라 코드에 둔다.

## 문서 세션이 반영할 문장

- CLAUDE.md 「요소와 "요소 반영" 흐름」 요소 목록 `rules.json`(…) 에 `· 가방·지갑·자동 저장 limits` 를 더하고, 요소 목록 첫 줄에 `· assets/data/furniture-sets.json·item-sets.json (아이템 표 밖 가구·아이템·분류 — 예전 src/data/*-items.js, PLAN 65 ①)` 를 더하고, "`src/data/tables.js` 가 표 둘을 읽어" → "표 넷을 읽어".
- CLAUDE.md 「명령어」 리소스 개수 문단 끝에: "차수마다 더하는 가구·아이템 줄은 이제 `assets/data/furniture-sets.json`·`item-sets.json` 에 더한다 (`*-items.js` 에 줄을 쓰지 않는다 — `tests/data-json.test.mjs` 가 막음)."
- CLAUDE.md 계절 행사 절 "행사 아이템·보상 가구는 `src/data/event-items.js`" → "행사 아이템·보상 가구 값은 `assets/data/item-sets.json event`·`furniture-sets.json event` (모양은 `src/data/event-items.js`)".
- `docs/CONTRACTS.md` 「리소스 교체 약속」 데이터 JSON 줄에: "아이템 표 밖 가구·아이템 = `furniture-sets.json` (맨 위 칸 = 묶음, 줄 = items.json furniture 와 같은 칸 + `id` 보드 ID · `season` · `outdoor`) · `item-sets.json` (catalog·spawns·goods·art·sea·offshore·seasons)."
