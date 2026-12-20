# unity-import — 셰이더 값 이름 표 · Unity 가져오기 스크립트 묶음 (PLAN 65 ⑤ ⑦)

2026-12-10, 브랜치 `unity-import` (worktree `island-worktrees/unity-import`). Unity 3D 이식(P49, `docs/notes/p49-unity-study.md`) 전 준비.
결정 바탕: 웹 편집기는 콘텐츠 도구로 남고 Unity 는 같은 JSON·glb 를 읽는다 · 소리는 미리 구운 파일 · UI 는 UI Toolkit.

## ⑤ 셰이더 값 이름 표

- **사람이 읽는 표**: `docs/SHADERS.md` 끝 「Unity 값 이름 표」 — presets.json 값 이름 ↔ 어디(재질·외곽선·화면 효과·하늘) ↔ 웹 GLSL uniform(`materials.js look`·`post.js` 패스·`dome.js`) ↔ 제안 Unity 이름 ↔ 종류 ↔ 메모(사양 끄기·날씨 곱하기·URP Volume 변환식).
- **기계가 읽는 사본**: `assets/style/unity-map.json` — `params`(= `PARAMS` 차례 그대로 52) · `sky`(`SKY_PARAMS` 15 + `cloudSpeed`) · `materialNames`(재질 이름 → 효과 묶음 + Unity 키워드·표시 값). SHADERS.md 표는 이 파일에서 뽑았다 → 고칠 땐 JSON 먼저.
- **이름 규칙 (정한 것)**: `_` + 뜻을 담은 영어 PascalCase. 재질 값은 모든 툰 재질이 같이 쓰므로 Unity 에선 **전역 셰이더 값**(`Shader.SetGlobalFloat/Color`) — 웹 `look` 한 묶음과 같은 모양. 묶음 머리: 하늘 `_Sky*`·`_Cloud*`, 색 보정 `_Grade*`, 틸트 `_Tilt*`, 외곽선 `_Outline*`. 화면 효과 중 URP 가 이미 가진 것(빛 번짐·FXAA)은 `Bloom.intensity` · `Camera.antialiasing` 처럼 컴포넌트 이름.
- **색 보정은 두 길** — 웹 `GradeShader` 공식을 그대로 옮긴 Renderer Feature(`_Grade*`, 같은 모습 — **추천**) / URP Volume(ColorAdjustments·LiftGammaGain·Vignette, 메모의 변환식, 비슷하게만). `shoulder`·틸트는 URP 에 맞는 것이 없다.
- uniform 이 아닌 값: `outline`(off·subtle·ink → `_OutlineMode` 0·1·2, ink 는 굵기 1·색 섞기 0 으로 웹 `render/index.js apply` 와 같게), `post`·`fxaa`(켜기), `starBoost`(별 `uAlpha` 배율), `snow`·`wetSheen`·`heightFog`·`cloudShadow`(프리셋 값 = 세기, 실제 값은 sky 가 날씨·시각을 곱함 — Unity 도 하늘 C# 가 곱해서 넣는다).
- **테스트** `tests/unity-map.test.mjs` (5): 모든 PARAMS 가 같은 차례로 · SKY_PARAMS + cloudSpeed · Unity 이름 안 겹침·모양 · 적힌 `u*` uniform 이 `look`/`dome.js` 에 정말 있음 · `materialNames` = `STYLE_NAMES`·`DEFAULT_NO_OUTLINE`·`DEFAULT_FLAT`·`sky/surfaces.js NIGHT` · SHADERS.md 절에 모든 값·Unity 이름. → **새 셰이더 값을 PARAMS 에 더하면 이 테스트가 unity-map.json·SHADERS.md 에 한 줄 더하라고 알려 준다.**

## ⑦ Unity 가져오기 스크립트 묶음

Unity 프로젝트에 넣는 법: 저장소 `unity/` 폴더를 Unity 프로젝트 `Assets/Pogeun/Scripts/` 로 복사 (`Editor/` 는 에디터 전용 어셈블리, `Runtime/` 은 게임에서도 쓰는 ScriptableObject 형). 패키지 `com.unity.cloud.gltfast` · `com.unity.nuget.newtonsoft-json`.

| 파일 | 하는 일 |
|---|---|
| `unity/Editor/PogeunImportAll.cs` | 메뉴 **「세렌디피티 › 모두 가져오기」** — 아래 ①–④ 를 차례로, 단계 하나가 실패해도 나머지는 하고 끝에 단계별 결과 한 줄씩. 「세렌디피티 › 하나씩 › …」 로 따로, 「저장소 폴더 다시 고르기」 |
| `unity/Editor/PogeunRepo.cs` | 저장소 폴더 기억(EditorPrefs `Pogeun.UiRepoPath` — UI 가져오기와 같은 키라 한 번만 고름) · JSON 읽기 · 바뀐 파일만 복사(크기·시각) · 폴더·ScriptableObject 만들기(있으면 그대로 써서 GUID·참조 유지) |
| `unity/Editor/PogeunModelImporter.cs` | **① 모델**: 캐릭터·배경·가구·붙박이·아이템·옷 `.glb` → `Assets/Pogeun/Models/<분류>/` (glTFast 가 가져옴) → 재질 이름마다 툰 재질 `Materials/<분류>/<slug>/<이름>.mat` (색 = 스펙 palette, 없으면 .glb 색) → 재질을 바꿔 끼운 프리팹 `Prefabs/<분류>/<slug>.prefab` |
| `unity/Editor/PogeunUiImporter.cs` | **② UI** (ui-parts 5단계에서 이미 있던 것, 그대로 부름) |
| `unity/Editor/PogeunSoundImporter.cs` | **③ 소리**: `assets/sound/baked.json` → 파일 복사(WAV 원본 `baked/wav/` 가 있으면 그것) → AudioImporter (곡 Streaming·Vorbis 0.6 · 효과음 DecompressOnLoad 0.8) → `Sound/SoundBank.asset` (곡 `loop = true`, seconds·gain·custom·hash) |
| `unity/Editor/PogeunDataImporter.cs` | **④ 데이터 표**: 칸을 뽑는 표 `Items.asset`(items.json 13 분류) · `Events.asset`(events.json list) + 통째로 두는 표 `Rules`·`IslandLayout`·`Night`·`Journal`·`Daily`·`Rating`·`Contest`·`Tour`·`ItemsRaw` (`PogeunJsonTable.Root`·`Get<T>("shop.open")`) |
| `unity/Editor/PogeunStyleImporter.cs` | **④ 스타일**: presets.json + unity-map.json → `Style/cozy.asset`·`toon.asset`(집 안 덧씌우기 `indoor` 포함)·`Sky.asset` |
| `unity/Runtime/PogeunJsonTable.cs` · `PogeunItemTable.cs` · `PogeunEventTable.cs` · `PogeunSoundBank.cs` · `PogeunStylePreset.cs` | ScriptableObject 형 (파일 이름 = 클래스 이름이어야 Unity 가 저장한다). `PogeunStylePreset.Apply(indoorOn, gateOff)` = 전역 셰이더 값 넣기 (웹 `render/index.js apply` 와 같은 일, 사양 끄기 이름 `gate`), `PogeunSoundBank.Setup(source, bus, id)` = clip·loop·volume |

### 재질 표시 (모델 ①)

`unity-map.json materialNames` 로 재질 이름마다 묶음을 찾아 단다 — 웹 `STYLE_NAMES` 와 같은 목록이라(테스트가 봄) 웹과 Unity 가 어긋나지 않는다.

| 묶음 | 이름 예 | Unity 재질에 |
|---|---|---|
| glow (스스로 빛남) | `flame` `flameCore` `firefly` `sparkle` | 키워드 `POGEUN_GLOW` · `_IsGlow` 1 (`_GlowBoost` 를 받음) |
| night (밤에 켜짐) | `glow` `window` | 키워드 `POGEUN_NIGHT_LIGHT` · `_NightLight` 1 |
| window (창 유리) | `window` | 키워드 `POGEUN_WINDOW` · `_IsWindow` 1 (+ spec · noAO · noSnow · noOutline · night) |
| wind · water · spec | 잎·풀 / 바다·물 / 부리·쇠·유리·과일 | 키워드 `POGEUN_WIND|WATER|SPEC` · `_StyleClass` 1·2·3 (웹 `styleClass` 차례) |
| noAO · noSnow · wet · worldPaint · noOutline · flat | … | `_NoContactAO` · `_NoSnow` · `_Wettable` · `_PaintWorld` · `_NoOutline` (+ 스펙 `style.noOutline`) · 키워드 `POGEUN_FLAT` |

- 셰이더에 아직 그 속성이 없어도 남도록 태그 `PogeunFlags` 에 묶음 이름을 쉼표로 (예 `window` → `spec,noAO,noSnow,noOutline,night,window`). 
- 툰 셰이더 `Pogeun/Toon` 은 **아직 없다** — 없으면 URP Simple Lit 로 만들고 경고. 셰이더를 만든 뒤 다시 가져오면 재질의 셰이더만 바뀐다 (색·표시는 그대로). 셰이더는 SHADERS.md 표의 전역 값 이름을 읽게 짠다.
- 외곽선은 모델에 없다 (웹도 게임이 만든다) → 툰 셰이더의 두 번째 패스(Cull Front, `_OutlineWidth` …)가 `_NoOutline` 이 0 인 재질에만.

### 정한 것 (묻지 않고 추천안으로)

- 런타임 형은 `unity/Editor/` 가 아니라 **`unity/Runtime/`** 에 — Editor 폴더 안 클래스는 빌드에 안 들어가고 ScriptableObject 저장도 파일 이름 = 클래스 이름이 필요해서.
- 모델은 .glb 의 재질을 고치지 않고(가져온 에셋은 읽기 전용) **재질을 바꿔 끼운 프리팹**을 따로 만든다. 다시 가져와도 프리팹·재질 GUID 가 그대로라 장면의 참조가 안 끊긴다.
- 소리 「루프 설정」: Unity 의 AudioClip 에는 되풀이 표시가 없다(AudioSource.loop) → `SoundBank` 칸 `loop` 에 두고 `Setup()` 이 건다.
- 구운 소리의 `hash` 가 데이터와 맞는지는 Unity 에서 못 본다 (해시 계산이 웹 코드) → 가져오기 전에 저장소에서 `node tools/bake-sound.mjs --check`.
- 데이터 표 중 칸을 뽑는 것은 아이템·행사 둘만 (자주 쓰고 모양이 안정). 나머지는 통째로 `PogeunJsonTable` — 웹 편집기가 칸을 늘려도 Unity 쪽 코드를 안 고친다. `src/data/*.js` 표는 PLAN 65 ① 이 JSON 으로 옮긴 뒤 `Tables` 에 한 줄씩.

## 확인

- `node --test tests/unity-map.test.mjs` 5개 통과, 커밋 전 `node --test tests/` 한 번.
- **확인 안 함**: Unity 가 이 컴퓨터에 없어 **C# 컴파일·메뉴 실행은 하지 않았다** (P49 「사용자가 할 것」의 Unity 6 LTS + URP 프로젝트가 생기면 처음 돌려 볼 것). 특히 glTFast 가져오기 뒤 `LoadAssetAtPath<GameObject>` 로 모델이 나오는지, 재질 이름이 `.001` 꼬리 없이 들어오는지, `AudioImporter` 설정 이름이 그 Unity 판에서 맞는지.

## 문서 세션이 반영할 문장

- CLAUDE.md 「스타일과 "스타일 반영" 흐름」 끝에: "Unity 이름 대응표 = `docs/SHADERS.md` 「Unity 값 이름 표」 · 사본 `assets/style/unity-map.json` (새 값을 PARAMS 에 더하면 `tests/unity-map.test.mjs` 가 두 곳에 한 줄 더하라고 알린다)."
- CLAUDE.md 「렌더링 규칙」의 재질 이름 줄 끝에: "이름 → 효과 목록은 `assets/style/unity-map.json materialNames` 에도 있다 (`STYLE_NAMES` 를 고치면 같이 — 테스트가 본다)."
- CLAUDE.md 「UI 부품」 절의 Unity 한 줄(ui-parts 5단계)을 넓혀: "Unity 가져오기 = 메뉴 「세렌디피티 › 모두 가져오기」 (`unity/Editor/PogeunImportAll.cs` — 모델 툰 재질 프리팹 · UI · 구운 소리 SoundBank · JSON 표·스타일 ScriptableObject, `unity/Runtime/` 형). 자세히 `docs/notes/unity-import.md`."
- `docs/notes/p49-unity-study.md` 「4. 사용자가 할 것」 끝에: "5. 저장소 `unity/` 를 프로젝트 `Assets/Pogeun/Scripts/` 로 복사 → 메뉴 세렌디피티 › 모두 가져오기 (`docs/notes/unity-import.md`)."
- `docs/PLAN.md` 65 줄 상태: "⑤ ⑦ 11-… unity-import (셰이더 값 이름 표 · Unity 가져오기 묶음, C# 컴파일 확인 안 함)".
- UI 메뉴 이름이 둘로 갈린다 (`Pogeun/UI 가져오기` 예전 · `세렌디피티/하나씩/② UI` 새). 예전 메뉴는 그대로 두었다 — 다음에 PogeunUiImporter 를 고칠 일이 있으면 `세렌디피티/` 아래로 옮겨 하나로.
