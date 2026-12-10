# sound-bake-2 — 곡 굽기 · 목소리 굽기(②) · 효과음 여러 벌(③) · 곡 편집기 구운 상태(⑥)

2026-12-10, 브랜치 `sound-bake-2` (worktree `island-worktrees/sound-bake-2`). 앞 단계는 `docs/notes/sound-split.md`, 전체 현황은 `docs/notes/resource-map.md` (PLAN 65 「다음 할 일」 2·3·6).

정한 것 (추천안 그대로, 사용자에게 묻지 않음):
- **목소리 = 목소리마다 음절 칸 묶음 파일 하나** (모음 7 × 첫소리 9 = 63칸, 모노 OGG). 글자마다 칸을 골라 높이·길이를 맞춰 잇는다. 미끄러지는 모음(ㅑ·ㅘ)·받침 콧소리 닫힘은 파일에선 가까운 기본 모음으로 (합성보다 조금 단순).
- **효과음 여러 벌 = 층 값 범위(`[a, b]`)가 있는 효과음만 3벌**, 게임은 풀린 벌 중 지난번과 다른 것을 아무거나. 범위가 없는 효과음은 한 벌 (높이 흔들기는 재생 때 그대로).
- **곡 편집기는 구운 파일을 받지 않고 매니페스트(`baked.json`)만** 게시 목록에 넣어 상태 칩만 보인다. 미리 듣기는 늘 합성.
- 커밋: OGG 를 모두 git 에 넣는다 (크기는 아래 「굽기 기록」 — 파일 하나가 수 MB 아래라 LFS 없이 괜찮다고 판단).

## 바뀐 것

| 파일 | 내용 |
|---|---|
| `src/audio/voice.js` | 칸 표 `VOICE_CELL_VOWELS`·`VOICE_CELL_ONSETS`·`VOICE_CELL_LAYOUT`(=1)·`VOICE_CELL_DUR`(1.8), `voiceCellIndex(모음, 초성)`, `voiceCellPlan(id, 칸)` (굽기용 한 칸 계획), `synthPlan` 내보내기. `planSpeech` 글자마다 숨은 칸 `cell` (enumerable 아님 → `sound.test` 지문 그대로). `createVoice(getEngine, getBaked)` — 꾸러미에 그 목소리 칸 묶음이 풀려 있으면 `playCells`(글자마다 BufferSource, playbackRate f0a/f0 → f0b/f0, 글자 끝 15ms 줄임), 아니면 합성 |
| `src/audio/sfx.js` | `SFX_VARIANTS`(3) · `sfxVariantCount(def)` (층에 배열 값이 있으면 3, `keep` 은 빼고) |
| `src/audio/bake.js` | **PCM 조각 3MB → 256KB** (CDP 로 수 MB 글자를 한 번에 받으면 멈춰서 — sound-split 때 곡 굽기가 끝나지 않던 까닭, 효과음은 작아서 됐음) · `renderSfx(name, { variant })` (벌마다 다른 씨앗) · `renderVoice(id)` (칸 63개를 `cellSec` 간격으로, 누르개 voiceIn·잔향 보내기 없이 voice 버스에 바로 — 게임에서 칸이 voiceIn·잔향을 지난다) · `prepare()` 에 `sfxVariants`·`voices`·`voiceLayout` |
| `src/audio/baked.js` | 종류 `BAKED_KINDS` = songs·sfx·voices, `entryFiles(칸)` (여러 벌 파일 모두), `checkBaked` 가 목소리(`cellSec`·`cells`)·여러 벌(파일·gain)까지, `bakedFiles` 가 여러 벌·목소리 파일까지 (웹 빌드 `sound` 묶음), `bakedState(칸, 데이터)` → `baked|stale|custom|none` (편집기), 꾸러미 `voice(id)` · 효과음 여러 벌 고르기(지난번과 다른 벌) · 칸 순서가 다른 옛 목소리 묶음은 안 씀 |
| `src/audio/index.js` | 해시 비교용 데이터에 `voices`, `createVoice(…, () => bank)` |
| `tools/bake-sound.mjs` | 목소리 굽기(`voice-<id>.ogg`, `-ac 1`, 품질 `--vq=2`), 효과음 여러 벌(`sfx-<이름>-2.ogg`·`-3.ogg`, 줄어든 벌은 지움), `--kinds=songs,sfx,voices`, 벌 수·칸 순서가 다르면 다시 굽기 |
| `sound-editor.html` | 곡 목록·효과음 줄·목소리 줄에 칩 「구운 파일(· n벌)」·「다시 구워야 함」·「바꿔 끼운 파일」·「합성」 (값을 고치면 바로 「다시 구워야 함」으로 — 고친 값의 해시로 판단) |
| `tests/sound-baked.test.mjs` | +3: 여러 벌 · 목소리 칸 · 편집기 상태 |
| `docs/notes/m6-p4-sound.md` | 편집기 게시 목록 22 → 24개 (`src/audio/baked.js` + `assets/sound/baked.json`) |

## 매니페스트 모양 (더한 칸)

```json
"sfx":    { "splash": { "file": "assets/sound/baked/sfx-splash.ogg", "seconds": 0.9, "gain": 1, "hash": "…", "bytes": 45000,
                        "variants": [ { "file": "…/sfx-splash.ogg", "seconds": 0.9, "gain": 1, "bytes": 15000 },
                                      { "file": "…/sfx-splash-2.ogg", … }, { "file": "…/sfx-splash-3.ogg", … } ] } },
"voices": { "coco": { "file": "assets/sound/baked/voice-coco.ogg", "seconds": 18.9, "gain": 1, "hash": "…", "bytes": 90000,
                      "channels": 1, "cellSec": 0.3, "cells": 63, "layout": 1 } }
```

- 칸 `i` = 모음 `VOICE_CELL_VOWELS[floor(i / 9)]` × 첫소리 `VOICE_CELL_ONSETS[i % 9]` (`none nasal liquid k t p s ch h` — ㅇ ㄴ·ㅁ ㄹ ㄱ·ㄲ·ㅋ ㄷ·ㄸ·ㅌ ㅂ·ㅃ·ㅍ ㅅ·ㅆ ㅈ·ㅉ·ㅊ ㅎ), 시작 `i × cellSec`. 칸 소리 = 그 목소리 기본 높이 f0 로 첫소리 + 모음(syl × 1.8, `gain` dB 포함).
- 목소리 바꿔 끼우기: 같은 칸 순서로 녹음한 파일 + `"custom": true` + `cellSec`·`cells`.
- **Unity**: `--wav` 로 `voice-<id>.wav` → 칸 표대로 자르거나 한 클립에서 `AudioSource.time` 으로 칸 재생, pitch = f0a / f0. 효과음 여러 벌은 AudioClip 배열에서 무작위.

## 확인

- `node --test tests/` 한 번 (커밋 전, 결과는 아래 「굽기 기록」 끝 줄).
- **확인 안 함 (사용자 원칙)**: 귀로 들어 보기 — 특히 목소리 칸 잇기가 합성과 얼마나 비슷한지, 효과음 벌 사이 크기 차이, 곡 되풀이 이음매. 게임·편집기를 브라우저로 열어 보기. 편집기 다시 게시는 하지 않았다 (아래).

## 편집기 다시 게시 (안 함 — 조정 세션 몫)

main 에 합친 뒤 곡 편집기(https://claude.ai/artifact/MDYGS6UsDmmBJXTu9c8qY2)를 같은 링크로: 바뀐 파일 `sound-editor.html`(페이지) · `src/audio/voice.js` · `src/audio/sfx.js` · **새 파일** `src/audio/baked.js` · `assets/sound/baked.json`. capabilities 그대로. 게임 링크는 다음 게시 때 `sound` 묶음이 커진다 (아래 크기).

## 굽기 기록

2026-12-10 `node tools/bake-sound.mjs --all` (OGG q3, 목소리 모노 q2) — 매니페스트 v3, `--check` 문제 0.

| 종류 | 개수 | 크기 | 메모 |
|---|---|---|---|
| 곡 | 10 (두 바퀴 64–107초) | 10.0MB (하나 815KB–1.13MB) | 넘침 없음 (최고 0.38–0.78) |
| 효과음 | 24 (여러 벌 3개: splash · shake · water — 층 값 범위가 있는 건 이 셋뿐) | 0.5MB | bite·axe-wood·axe-rock·pickup·door 는 최고가 1 을 넘어 줄여 담고 `gain` 1.04–1.93 으로 되돌림 |
| 목소리 | 11 × 63칸 (18–33초) | 1.1MB (하나 72–130KB) | 대부분 최고 1 근처라 줄여 담음 ×1.04–1.49 (`gain`) |
| 모두 | 파일 51개 | **11.2MB** | |

- **게시 한도**: `planWeb()` — 묶음 34개(테스트 상한 40) · `sound` 묶음 6개 15.0MB(base64) · 게임 게시 파일 210개 · 57.9MB → 한 번 게시 64MB·버전 256MB·파일 15MB 모두 안. 비트레이트를 낮추거나 묶음을 나눌 필요 없음. 다만 한 번 게시 64MB 까지 6MB 남짓이라 **게임을 통째로 다시 올릴 일이 생기면** 여유가 적다 (바뀐 묶음만 올리는 평소 방식은 상관없음).
- **git**: OGG 51개를 그대로 커밋 (가장 큰 파일 1.16MB, 모두 11.2MB). 곡을 다시 구울 때마다 1MB 안팎씩 역사가 쌓이지만 곡 고치기는 드물어 LFS 없이 둔다 — 자주 바뀌게 되면 그때 LFS 나 `.gitattributes` 로.
- 두 번 끊겼다 (사용 한도): 매니페스트를 끝에 한 번만 쓰던 탓에 구운 곡 기록이 사라짐 → **하나 구울 때마다 매니페스트를 쓰게** 고쳐 같은 명령으로 이어 간다.
- `node --test tests/` 658개 중 657 통과 · 실패 0.

## 문서 세션이 반영할 문장

- CLAUDE.md 「소리와 "소리 반영" 흐름」 첫 줄 "목소리는 늘 합성." → "목소리는 목소리마다 구운 음절 칸 묶음(`voice-<id>.ogg`, 63칸)이 있으면 글자마다 칸을 이어 틀고 없으면 합성, 층 값 범위가 있는 효과음은 3벌을 번갈아 (sound-bake-2, `docs/notes/sound-bake-2.md`)." 매니페스트 칸 설명 끝에 "· 효과음 `variants`[] · 목소리 `cellSec`·`cells`·`layout`".
- CLAUDE.md 「소리」 둘째 줄(곡 편집기)에: "곡·효과음·목소리마다 「구운 파일 / 다시 구워야 함 / 바꿔 끼운 파일 / 합성」 칩 (게시 목록에 `baked.json`·`src/audio/baked.js`)."
- CLAUDE.md 명령어 표 bake-sound 줄 → `node tools/bake-sound.mjs [--all|--only=a,b|--kinds=songs,sfx,voices|--wav|--check]   # 곡·효과음·목소리 굽기 (머리 없는 Chrome + ffmpeg → assets/sound/baked/*.ogg · baked.json, 끊기면 같은 명령으로 이어 감)`.
- `docs/CONTRACTS.md` 「리소스 교체 약속」 소리 줄에: "목소리 바꿔 끼우기 = 같은 칸 순서(모음 a e eo o u eu i × 첫소리 none nasal liquid k t p s ch h, 칸 i 는 i × cellSec 에서 시작)로 녹음한 파일 + `custom: true`·`cellSec`·`cells`."
- devlog 「게시물」: 곡 편집기는 합친 뒤 다시 게시 (바뀐 파일 `sound-editor.html`·`src/audio/{voice,sfx,baked}.js`·`assets/sound/baked.json`), 게임은 다음 게시 때 `sound` 묶음 6개가 새로 든다.
