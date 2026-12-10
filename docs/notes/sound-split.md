# sound-split — 곡·효과음을 미리 구운 파일로 (없으면 합성)

2026-12-03, 브랜치 `sound-split` (worktree `island-worktrees/sound-split`). 전체 리소스 현황은 `docs/notes/resource-map.md`.

정한 것 (추천안 그대로): **OGG Vorbis 를 커밋하고 WAV 원본은 로컬만**(`--wav`, gitignore) · **게시본에 넣되 처음엔 받지 않는 `sound` 묶음** · 목소리는 계속 합성 · 효과음은 한 벌만.

## 구조

| 조각 | 하는 일 |
|---|---|
| `tools/bake-sound.mjs` | dev-server(포트 4236) + 머리 없는 Chrome → `src/audio/bake.js` 로 PCM 받기 → WAV → ffmpeg `libvorbis -q:a 3` → `assets/sound/baked/<song|sfx>-<id>.ogg`, 매니페스트 `assets/sound/baked.json` 갱신 |
| `src/audio/bake.js` (브라우저) | `OfflineAudioContext` 로 합성 엔진을 그대로 돌림. 곡 = **두 바퀴**(홀수 바퀴 변주까지 = 한 주기)만 음을 예약하고, 넘친 잔향 꼬리를 처음에 겹쳐 더해 이음매 없이 되풀이. 효과음 = 높이 흔들기 가운데 값, 뒤 무음 자름. 버스 음량 1·리미터 없이(게임에서 리미터를 지남), 넘치면 0.97 로 줄여 담고 `gain` 에 되돌릴 배율. 난수는 씨앗 난수라 같은 데이터면 같은 파일 |
| `src/audio/baked.js` | `dataHash`(= sound.test 지문 열쇠와 같은 FNV) · `bakedUsable` · `checkBaked` · 꾸러미 `createBakedBank` (처음 부를 때 받아 `decodeAudioData`, 그동안 null) · `playBakedSfx` |
| `src/audio/music.js` `LoopPlayer` | 구운 곡을 `loop` 로 (`loopEnd` = 매니페스트 `seconds`, custom 은 파일 길이). 합성으로 틀던 곡의 파일이 다 풀리면 같은 마디 자리에서 0.6초 겹쳐 갈아탐 |
| `src/audio/index.js` | 매니페스트를 소리 데이터와 같이 읽음(없거나 실패면 모두 합성). 효과음은 파일이 있으면 `playBakedSfx`(볼륨·높이·좌우·지연 그대로, 높이 흔들기 같은 폭) |
| `src/core/packs.js` | `audioType`·`binaryType`(그림·소리 = 묶음 안 base64), `readBytes(path)` → ArrayBuffer |
| `tools/build-web.mjs` | 묶음 갈래 `sound` (처음에 안 받음, `prefetchPacks` 가 게임 뒤에 받아 둠), `bakedSoundFiles()` 가 매니페스트의 파일을 넣음 |

## 매니페스트 모양 (`assets/sound/baked.json`)

```json
{ "version": 2, "format": "ogg", "sampleRate": 44100, "channels": 2,
  "songs": { "dawn": { "file": "assets/sound/baked/song-dawn.ogg", "seconds": 106.666, "gain": 1, "hash": "62a4d817", "bytes": 1300000, "loopSec": 53.33, "loops": 2 } },
  "sfx":   { "cast": { "file": "assets/sound/baked/sfx-cast.ogg", "seconds": 0.98, "gain": 1, "hash": "f9105428", "bytes": 16000 } } }
```

- `hash` 가 지금 데이터 해시와 다르면(곡 편집기로 고친 뒤) 게임은 그 곡을 **합성**한다 → 옛 녹음이 나오지 않는다.
- **바꿔 끼우기**: 파일을 같은 이름으로 넣거나 `file` 을 고쳐(`.ogg|.wav|.mp3|.m4a`, `assets/sound/baked/` 안) 그 칸에 `"custom": true`. 데이터와 상관없이 그 파일을 쓰고 굽기가 덮어쓰지 않는다(`--force` 만). 곡은 파일 전체가 한 주기로 되풀이, 크기 보정은 `gain`.
- 못 읽는 브라우저(예: OGG 를 못 푸는 옛 Safari)·받기 전·받기 실패는 합성.

## 곡 편집기 「소리 반영」과 잇기

`apply-sound.mjs` 로 데이터를 고친다 → 그 곡은 해시가 달라져 저절로 합성 → `node tools/bake-sound.mjs` (바뀐 것·없는 것만 굽는다) → 테스트 → 커밋. 편집기 미리 듣기는 늘 합성(`createMusic(engine)` 에 꾸러미를 안 줌). 편집기에 구운 상태를 보이는 일은 다음 할 일(`resource-map.md` 6).

## Unity

`node tools/bake-sound.mjs --all --wav` → `assets/sound/baked/wav/*.wav` (16bit 44.1kHz 스테레오). 곡 AudioClip 은 Loop, 한 주기 = `seconds`(두 바퀴), `gain` 은 AudioSource volume 배율. 버스 bgm·sfx·voice → AudioMixer 그룹, 곡 바꾸기 페이드는 `index.json fade`. 효과음 높이 흔들기는 `pitch = 1 ± jitter`(`sfx.json jitter`).

## 크기

굽기 결과는 아래 「굽기 기록」. 게시본에는 base64 로 1.33배.

## 확인

- `tests/sound-baked.test.mjs` 3개 (매니페스트 경로·파일·gain, 해시/custom 판단, sound 묶음에 들어감) · `build-web.test.mjs` 묶음 수 상한 28 → 40.
- **확인 안 함**: 소리 들어 보기, 브라우저에서 게임·게시본 열기 (사용자 원칙). 특히 되풀이 이음매·합성→파일 갈아타기·크기가 합성과 같은지는 귀로 안 들었다.

## 굽기 기록

- 2026-12-10 전부 구움 (곡 10 · 효과음 24 · 목소리 11 = 11.2MB) — 자세한 표는 `docs/notes/sound-bake-2.md` 「굽기 기록」. sound-split 때 곡이 안 구워진 까닭은 CDP 로 3MB 조각을 받다 멈춘 것 (256KB 로 고침).
