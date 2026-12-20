# 리소스 교체 목록 — 무엇을 파일만 바꿔 끼울 수 있나 (한 장)

2026-12-03, 브랜치 `sound-split` · 2026-12-10 `sound-bake-2` 갱신 (곡 다 굽기 · 목소리 · 효과음 여러 벌 · 곡 편집기 표시) (12-10 unity-import: 셰이더 값 이름 표 · Unity 가져오기 묶음 반영). Unity 3D 이식(P49) 전에 리소스를 모두 나눠 교체 가능하게 만드는 일의 현황표다.
「교체 가능」= 게임 코드를 고치지 않고 파일(또는 편집기 반영)만으로 바뀐다. 각 줄의 자세한 약속은 오른쪽 노트·`docs/CONTRACTS.md` 끝 「리소스 교체 약속」.

표기: ◎ 파일만 바꾸면 됨 · ○ 대부분 파일, 일부는 코드 · △ 값만 데이터, 모양은 코드

## 한눈에

| 종류 | 상태 | 파일 위치 | 교체하는 편집기 (채팅 명령) | 교체 약속 · 검사 도구 | Unity 쪽 대응 | 아직 코드에 박힌 것 |
|---|---|---|---|---|---|---|
| **모델** (캐릭터 15 · 배경 76 · 가구 58 · 아이템 103 · 옷 13) | ◎ | `assets/{models,env,furniture,items,clothes}/models/<slug>.glb` + 웹용 `.glb.json`, 스펙 `…/specs/<slug>.json`, 목록 `index.json` | 리소스 편집기 `res-editor.html` — 바꾸는 방법 셋: Blender 다시 빌드 · 로컬 생성 · 만든 .glb 교체 ("리소스 요청 확인") | 재질 이름 = 팔레트 키, 캐릭터 동작 `idle walk run happy`·뼈 이름, 배경 `world` 칸(충돌·집터) — `tools/res-contracts.mjs` (편집기·테스트 공용), `tests/assets.test.mjs` | 원본 `.glb` 를 glTFast 로 → **`PogeunModelImporter` 가 재질 이름(팔레트 키)마다 툰 재질 + 표시(glow·window·바람… `unity-map.json materialNames`)를 단 프리팹** (`docs/notes/unity-import.md`), 외곽선은 셰이더 패스로 (P49 2-1) | 외곽선 껍데기(게임이 만듦), 흔들림·그림자 제외 종류 `world/objects.js SWAY·NO_SHADOW`, 집 작업대 칸, 해안·강 둑 모양(절차 생성) |
| **그림** (아이템 아이콘 · 가구 썸네일 · 무늬 16) | ◎ | `assets/items/renders/*_thumb.png`, `assets/furniture/renders/`, 무늬 `assets/interior/…` | 리소스 편집기 (아이콘은 모델 렌더에서 다시 뽑음) | 파일 이름 = slug(+`_<variant>`) — `tests/items-assets.test.mjs` 아이콘 수·ID 규칙 | Sprite (Texture Type: Sprite 2D and UI) | 이모지 아이콘(섬폰 앱·HUD 일부 — UI 그림 칸으로 옮기는 중) |
| **UI 네 파일** | ◎ | `assets/ui/theme.json` · `strings.json` · `images.json`(+`images/`) · `layout.json` | UI 편집기 `ui-editor.html` ("UI 반영") | 값이 비면 지금 모습, 문구 키 빠짐없음 — `tools/apply-ui.mjs --check`, `tests/ui-parts.test.mjs` | USS 변수 `Theme.uss`, String Table, Sprite + 9칸 Border, `HUD.uxml` (대응표 `docs/notes/ui-parts.md`) | 문구 범위 밖(가방·상점·지도·대화창·박물관), festival·story·intro CSS 색, 섬폰 앱 아이콘, three.js 3D·캔버스 색 |
| **소리 — 곡·효과음** | ◎ | 악보 데이터 `assets/sound/songs/<id>.json`·`sfx.json`, **구운 파일 `assets/sound/baked/song-<id>.ogg`·`sfx-<이름>.ogg` + 매니페스트 `assets/sound/baked.json`** | 곡 편집기 `sound-editor.html` ("소리 반영" → `node tools/bake-sound.mjs` 로 바뀐 것만 다시 굽기, 편집기에 칸마다 「구운 파일 / 다시 구워야 함 / 바꿔 끼운 파일 / 합성」 칩). 파일을 직접 바꿔 끼우면 그 칸 `"custom": true` | 해시가 데이터와 맞거나 custom 일 때만 파일, 아니면 합성 — `node tools/bake-sound.mjs --check`, `tests/sound-baked.test.mjs`·`sound.test.mjs` (`docs/notes/sound-split.md`) | `bake-sound.mjs --wav` → **`PogeunSoundImporter` 가 AudioClip 설정 + `SoundBank.asset`** (곡은 Loop, 길이 = 매니페스트 `seconds`, gain 은 AudioSource volume), 버스 bgm·sfx·voice → AudioMixer 그룹, 선곡 표 `index.json` 은 C# 가 읽음 | 효과음 무작위 변화는 3벌 번갈아로 줄어듦(층 값 범위 → `sfx-<이름>-2·-3.ogg`, sound-bake-2), 반주 모양 `songs.js ARRANGE`·악기 합성 `instruments.js` (구운 파일엔 영향 없음) |
| **소리 — 목소리** | ○ | 값 `assets/sound/voices.json` + **음절 칸 묶음 `assets/sound/baked/voice-<id>.ogg`** (모음 7 × 첫소리 9 = 63칸, 매니페스트 `voices` 칸 `cellSec`·`cells`·`layout`) | 곡 편집기 목소리 탭 (고치면 「다시 구워야 함」 → 굽기) | `tests/sound.test.mjs` 지문 · `sound-baked.test.mjs` 칸 검사 (`docs/notes/sound-bake-2.md`) | `--wav` 의 칸 묶음 WAV → 칸 표대로 잘라 C# 에서 이어 붙이기, pitch = f0a/f0 (P49 2-5) | 글자 → 칸 고르기·높이 곡선은 코드 `voice.js planSpeech`, 미끄러지는 모음·받침 콧소리는 파일에서 빠짐(합성만) |
| **데이터 JSON** (아이템 값·상점·규칙·지도·행사·밤·투어·방 배치·집·별점·일지·대회·친구 섬 · 더한 가구·아이템 …) | ◎ (PLAN 65 ①) | `assets/data/items.json`·`rules.json`·**`furniture-sets.json`·`item-sets.json`**, `assets/island/layout.json`, `assets/{events,night,tour,interior,rating,journal,daily,contest,visit}/*.json` | 요소 편집기 `elem-editor.html` ("요소 반영") | 값 검사 `tools/elem-checks.mjs`, 반영 `tools/apply-edits.mjs`, 테스트 `festival-pace` 등 | Newtonsoft Json 으로 그대로 읽음 (`JsonUtility` 는 설명 칸·섞인 모양 못 읽음) → **`PogeunDataImporter` 가 ScriptableObject 로** (아이템·행사는 칸, 규칙·지도·밤·일지 … 는 통째로) | 계산 규칙만 (id·아이콘 붙이기·출현 몫 계산·바위/흔들기 순서) — 가방·지갑·자동 저장 숫자는 `rules.json limits`, `docs/notes/data-json.md` |
| **장면·대사** | ◎ | 장면 `assets/story/scenes/<id>.json`, 순서 `assets/story/index.json`, 주민 `assets/villagers/<slug>.json` (`lines`), 글 칸 `assets/{night,events,tour}` texts | 스토리 편집기 `story-editor.html` ("스토리 반영") | `story/rules.js` 검사, `tools/apply-traits.mjs`·`apply-texts.mjs`, `tests/story*.test.mjs` | 장면 JSON 을 Timeline/Cinemachine 재생기가 읽음 (C# 로 재생기 다시), 대사 = String Table | 장면 재생기·트리거 표 `story/rules.js TRIGGERS`, 일부 안내 문구(코드 안 한국어 글) |
| **셰이더 값** | ○ (이름 표) | `assets/style/presets.json` (프리셋 cozy·toon·indoor·sky) · **Unity 이름 사본 `assets/style/unity-map.json`** | 스타일 편집기 `style-editor.html` ("스타일 반영") | 값 범위 표 `src/render/presets.js PARAMS`·`SKY_PARAMS`, 이름 표 `tests/unity-map.test.mjs` | **값 이름 ↔ GLSL uniform ↔ Unity 속성 표 `docs/SHADERS.md` 「Unity 값 이름 표」** (전역 셰이더 값 `_ShadeBands` …). 가져오기 `PogeunStyleImporter` → `PogeunStylePreset.Apply()` | 셰이더 자체(툰·외곽선·곡면·하늘·물·`STYLE_FX_*`) — `materials.js`·`sky/dome.js` GLSL, Unity 셰이더 `Pogeun/Toon` 은 아직 없음 (`docs/SHADERS.md`)

## 소리 굽기 — 게시 한도 계산 (결정 근거)

- 아티팩트 한도: 버전당 511파일 · 256MB, 글 파일 16MB · 이진 15MB, 한 번 게시 255파일 · 64MB (`build-web.mjs LIMITS`). 게임은 지금 약 42MB · 파일 40개 안팎.
- 곡 10개 × 두 바퀴(변주까지) ≈ 870초. WAV 44.1kHz 스테레오면 약 150MB → 게시본에 못 넣음. OGG Vorbis q3 → **곡 10.0MB · 효과음 0.5MB · 목소리 1.1MB = 11.2MB** (2026-12-10, `docs/notes/sound-bake-2.md`). 묶음에서 base64 로 1.33배 → `sound` 묶음 6개 15.0MB, 게임 전체 57.9MB · 묶음 34개.
- 그래서: **게시본엔 OGG 를 처음에 받지 않는 `sound` 묶음으로** (3MB 단위로 나뉘어 곡 하나 ≈ 묶음 하나), WAV 원본은 Unity 내보내기용으로 로컬에만 (`--wav`, gitignore).

## 다음 할 일 (아직 나뉘지 않은 것)

1. ~~**`src/data/*.js` 표 19개를 JSON 으로**~~ — **끝 (2026-12-10, 브랜치 `data-json`)**: `assets/data/furniture-sets.json`·`item-sets.json` + 요소 편집기 「🎁 더한 아이템·가구」 표 8개. 이어서 이름표·서식지·가품 편집기 표(`names`)와 `rules.json limits`(가방·지갑·자동 저장), 가구 `plays`·`holds` 칸까지 (`docs/notes/data-json.md`).
2. ~~목소리 굽기~~ — 됨 (sound-bake-2): 목소리마다 63칸 묶음, 파일이 있으면 칸을 잇고 없으면 합성.
3. ~~효과음 여러 벌 굽기~~ — 됨 (sound-bake-2): 층 값 범위가 있는 효과음 3벌, 지난번과 다른 벌을 번갈아.
4. **UI 문구·그림 범위 넓히기** — 가방·상점·지도·대화창·박물관 문구, 섬폰 앱 아이콘을 그림 칸으로 (ui-parts 3단계가 섬폰·박물관을 하는 중).
5. ~~**셰이더 값 이름 표**~~ — ✅ 2026-12-10 unity-import: `docs/SHADERS.md` 「Unity 값 이름 표」 + `assets/style/unity-map.json` + `tests/unity-map.test.mjs`.
6. ~~곡 편집기에 구운 상태 보이기~~ — 됨 (sound-bake-2): 곡·효과음·목소리 칩, 게시 목록에 `baked.json`·`baked.js` (편집기 다시 게시는 합친 뒤 조정 세션).
7. ~~**Unity 가져오기 스크립트 묶음**~~ — ✅ 2026-12-10 unity-import: 메뉴 「세렌디피티 › 모두 가져오기」 (`unity/Editor/PogeunImportAll.cs` + `unity/Runtime/` 형). **C# 컴파일은 확인 안 함** (Unity 없음). 남은 것: 툰 셰이더 `Pogeun/Toon` 자체, 화면 효과 Renderer Feature, `src/data/*.js` 표가 JSON 이 되면 `PogeunDataImporter.Tables` 에 더하기.

## 문서 세션이 반영할 문장

- CLAUDE.md 「소리와 "소리 반영" 흐름」 첫 줄을: "배경음·효과음은 미리 구운 OGG(`assets/sound/baked/`, 매니페스트 `baked.json`, `node tools/bake-sound.mjs`)가 데이터와 맞으면 그 파일을, 아니면 Web Audio 합성을 쓴다. 목소리는 늘 합성." 으로. "소리 반영" 순서의 `node --test` 앞에 "`node tools/bake-sound.mjs` (바뀐 곡·효과음만 다시 굽기) →" 를 넣는다.
- CLAUDE.md 명령어 표에 `node tools/bake-sound.mjs [--all|--only=a,b|--wav|--check]   # 곡·효과음 굽기 (머리 없는 Chrome + ffmpeg)`.
- `docs/CONTRACTS.md` 「리소스 교체 약속」 소리 줄에: "구운 파일 = `assets/sound/baked.json` 칸 `{file, seconds, gain, hash, custom?}` — hash 가 데이터 해시와 같거나 custom 일 때만 쓴다. 바꿔 끼운 곡은 파일 전체가 한 주기로 되풀이된다." 그리고 이 표(`docs/notes/resource-map.md`)를 가리키는 한 줄.
