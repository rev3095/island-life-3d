# M22-P1 — 텃밭 틀 (`src/gameplay/farm/`)

텃밭(M22, 보드 wave18 D288–D295 모두 A): 설정 하나 `assets/farm/farm.json` (작물 여섯·계절·터 크기·넓히기 값·물 반경·첫 씨앗), 규칙(순수) `farm/rules.js`, 임시 코드 메시 `farm/look.js` (P2 에서 Blender 모델로), 모듈 `farm/index.js`. 둘째 날부터 집 옆 풀밭에 터(3×4)를 고르고(`findPlot` — 같은 높이·물체 없음·문 앞 2칸 비움, 문에 가까운 곳부터, 저장 `state.farm.plot`), 처음 열릴 때 모찌가 씨감자 6개. 행동 키 `farm-plot` (action, 우선순위 58): 다 자란 칸 거두기 → 물뿌리개를 들었으면 둘레 물 주기 → 빈 칸 심기(가방에서 제철 씨앗 고르기) → 살펴보기. 물 준 날만 하루 한 단계, 비 오는 날은 저절로 젖음, 시들지 않음, 겨울엔 쉼. 토마토·딸기는 거둔 뒤 다시 열림. 씨앗은 `economy.addStock` 으로 낮 매장에 제철만 (딸기는 행상 몫, P4).

## 바뀐 곳

- 새: `assets/farm/farm.json`, `src/gameplay/farm/{rules,look,index}.js`, `src/data/farm-items.js`, `assets/blender/farm_items.py` (kind `veg`), 스펙 `assets/items/specs/seed-veg-bag.json`·`veg-*.json` 6 (status **review** → 리소스 편집기 검수 대기), 테스트 `tests/farm.test.mjs`.
- `src/gameplay/index.js` 목록 visit 뒤 `farm` · `gather/garden.js` 꽃 번지기가 텃밭 칸을 피함 · `assets/data/item-sets.json` `farm` 칸 + 분류 `veg` 「채소」 · `src/data/items.js` 가 farm 아이템을 붙임 · `src/data/economy.js` `addStock(fn)` · `build_item.py` 가 farm_items 빌더를 씀 · `tools/build-web.mjs` island 묶음에 `farm` 폴더.
- 개수: 아이템 아이콘 197→**209** · 스펙 174→**181** (`items-assets.test.mjs`, ID 규칙에 `VG`, GROUP `veg`).
- 편집기 게시 목록 `assets/story/editor-files.json`·`assets/villagers/editor-files.json` 에 `src/data/farm-items.js`.

## CONTRACTS 제안 (문서 세션이 반영)

- 서비스 `ctx.services.farm`: `config` · `open()` · `plot()` · `isPlot(tx,tz)` · `cells()` · `describe(tx,tz)` · `cropsInSeason()` · `debug`.
- 이벤트 `farm:open {first}` · `farm:plant {crop,tx,tz,first}` · `farm:water {n}` · `farm:harvest {crop,item,n,first}` · `farm:grow {n}`.
- 저장 `state.farm = { plot, cells: {"tx,tz": {crop,g,wet,ripe}}, level, harvests, firsts, opened, day, starter }` — 주인 farm, 없으면 `ensure` 가 만든다.
- `data.economy.addStock(fn) → 해제 함수` — 다른 모듈이 오늘 진열에 아이템 id 를 더함 (buyPrice > 0 만).

## 남은 일

> P2–P4 와 섬 꾸미기 막기는 끝남 (브랜치 m22-p2) — `m22-p2-p4.md`. 아래는 그때 적은 목록.

- P2 모델: TI-15 흙(젖음) · EN-14–19 작물 세 단계 · FU-125–127 → `look.js` 를 모델로.
- P3 부엌: 조리대 FU-125, 요리 IC-CK-01–12, 먹기 효과·팔기·대접.
- P4: 장면 s82–s84 · 일지 목표(`journal/index.js listen` 에 farm 이벤트) · 섬 별점 칸 · 행상 딸기 씨앗 · 텃밭 넓히기(growCost) · UI-46.
- 섬 꾸미기(decor)가 텃밭 칸에 놓지 못하게 막기 (지금은 꽃 번지기만 피함).
- 확인 안 함: 게임에서 실제로 심고 거두기 (자동 플레이·브라우저 점검은 하지 않음).
