# B-32 곡면 축 `uCurveDir` → 둘레 돌기 한 바퀴 (`curve-orbit`)

backlog B-32 (p12-camera 「다른 트랙에 제안」): 곡면 월드는 남북(z)으로만 휘어서 둘레 돌기가 ±60° 에 묶여 있었다.
이 브랜치는 곡면 축을 uniform 으로 바꾸고, 켜면 카메라가 플레이어 둘레를 한 바퀴 돌 수 있게 한다. **기본은 꺼짐이고, 꺼져 있으면 화면·조작이 예전과 똑같다.**

## 무엇을 바꿨나

| 곳 | 바꾼 것 |
|---|---|
| `src/core/curve.js` (새, 순수) | 곡면 축 계산: `curveAxis(yaw)` = (sin yaw, cos yaw) · `curveOffset` · `curveDrop` (= k·d², d = (x−ox)·dir.x + (z−oz)·dir.z) · `wrapAngle` · `curveParams(materials.curve)` |
| `src/core/materials.js` | `curve.uCurveDir` (Vector2, x = 월드 x · y = 월드 z, **기본 (0, 1)**) · 곡면 패치 `curveDz = dot(world.xz − origin.xz, uCurveDir)`. 기본 축이면 0·dx + 1·dz 라 예전 `world.z − origin.z` 와 값이 똑같다 |
| `src/sky/precip.js` · `surfaces.js` | 비·눈 `bend()` · 불빛 빛무리 · 바닥 빛웅덩이 셰이더도 같은 축 식 (curve 묶음에 `uCurveDir` 가 없으면 기본 축) |
| `src/player/camera.js` | 한 바퀴 모드 (`orbit`): `lookView(…, { orbit })` 가 yaw 한계(±60°)·옆 곡면 줄이기(`sideCurve`)를 빼고, `place()` 가 `uCurveDir` 를 `curveAxis(yaw)` 로 돌린다 (끄면 늘 (0, 1)). `clearY` 도 축을 본다. 돌린 방향은 놓아도 남는다 — Home · 집 안(`setBounds`) · 장면(`story:start`) · 순간이동(`snap`)은 원래대로 (`resetLook` 이 축도 (0, 1) 로). 한 바퀴를 넘게 돌면 지금 각·목표를 같은 2π 만큼 옮겨(`wrapLook`) 값이 커지지 않고, 끌 때(`leaveOrbit`)는 가까운 쪽으로 감아 ±60° 안으로 넣은 뒤 예전처럼 돌아온다. 새 값 `LOOK.orbitKeyRate` 1.8 rad/초 |
| `src/core/input.js` | `ORBIT_KEYS` `,` (Comma) −1 · `.` (Period) +1 → `input.look.x` (누르는 동안). `.` = 오른쪽을 본다 (오른쪽으로 끌기와 같은 쪽). 카메라가 한 바퀴 모드일 때만 쓴다. Q/E 는 도구 넘기기·꾸미기 돌리기라 쓰지 않았다 |
| `src/player/mouse.js` | `groundPick(origin, dir, { h, k, fx, fz, axis })` — 광선의 축 성분으로 2차식을 푼다. `axis` 없음 = 예전 식 그대로 |
| `src/world/kit.js` | 칸 판정 구 내리기 `d` 를 축 방향 거리로, 다시 고르기 열쇠에 축(돌았을 땐 초점 x 도) 포함. 그리는 거리(`DRAW_FAR`)는 원래 초점 둘레 원이라 그대로 맞다 |
| `src/world/occlusion.js` | 배경 묶음 물체·묶음 밖 모델의 곡면 내림을 축 방향 거리로 (`testModels(k, fz, fx, cdx, cdz)`). 찾는 범위는 P12 에서 이미 카메라 쪽 방향 |
| `src/render/cull.js` | 캐릭터 뼈대 구 내림을 축 방향 거리로. 그림자 범위 `fitRect` 는 P12 에서 이미 카메라가 보는 수평 방향 |
| `src/gameplay/town/labels.js` | 주민 이름표·말풍선 화면 자리의 곡면 보정을 축 방향으로 |
| `src/ui/phone.js` · `assets/ui/strings.json` | 섬폰 설정 「화면」 칸에 스위치 「카메라 한 바퀴 돌리기」(`state.settings.orbit`, 기본 꺼짐, 문구 키 `phone.set.orbit`) |
| `tests/curve-orbit.test.mjs` (새) | 9개: 기본 축 = 예전 식 · 돈 축은 그 방향만 휨 · 각 감기 · `curveParams` · 셰이더·CPU 판정이 모두 `uCurveDir` · 땅 고르기 기본값 같음/돈 축 땅 위 · `lookView` orbit 한계 없음·끄면 같음 · `clearY` · 키 겹침·스위치·문구 키 |

## 켜는 자리

- **섬폰 → 설정 → 화면 → 「카메라 한 바퀴 돌리기」** (`state.settings.orbit === true`, 저장됨, `settings:changed` 로 바로). 기본 꺼짐.
- 개발 주소 `?orbit` · 게시본 링크 끝 `#orbit` (사양과 같이 `#low&orbit`) — 저장 설정과 상관없이 켬.
- 코드: `ctx.services.player.camera.setOrbit(true|false|null)` (null = 설정·주소를 따름), 지금 값 `camera.orbit` · `camera.look.orbit`. (rules.json 칸은 만들지 않았다 — 사람마다 고르는 보기 설정이라 섬폰 설정이 맞다고 보고 정함.)
- 조작 (켰을 때): 오른쪽·가운데 끌기 좌우 = 끝없이 돌기 · 휴대폰 두 손가락 함께 끌기 좌우 · `,` `.` 누르는 동안 · Home = 바로 남쪽 원래 시점. 위아래(올려다보기·내려다보기)·돌아오기는 예전 그대로.

## 정한 것 (묻지 않고 추천안으로)

1. **기본 꺼짐 + 섬폰 스위치** — M7-P9 확정(±60°)을 기본으로 지키고, 원하는 사람만 켠다.
2. **켜면 돌린 방향이 놓아도 남는다** (`back` 은 tilt 에만) — 한 바퀴를 돌려 놓고 놓자마자 남쪽으로 돌아오면 쓸 수 없다. 창이 열려도 방향은 그대로, 집 안·장면·Home 만 원래대로.
3. **키는 `,` `.`** — Q/E 는 도구 넘기기·꾸미기 돌리기, Z/X/C 는 꾸미기 모드 키라 피했다.
4. **곡면 세기는 돌아도 같은 값** — 축이 같이 돌아 옆 곡면 줄이기가 필요 없다.

## 알아 둘 것 · 남은 것

- **확인 안 함**: 사용자 절대원칙대로 브라우저·스크린샷·성능 재기는 하지 않았다. 단위 테스트(`node --test tests/`)만 커밋 전 한 번. 기본(꺼짐)은 모든 식이 0·dx + 1·dz 라 값이 같다는 것을 테스트로 본다.
- **불꽃** (`render/fireworks.js aimHeight`): 터질 높이 계산이 예전부터 둥근(반지름²) 곡면으로 어림한다. 기본 모습을 바꾸지 않으려고 손대지 않았다 — 한 바퀴 모드로 동쪽·서쪽을 보며 불꽃을 보면 높이 어림이 조금 다를 수 있다 (`curveDrop(x, z, k, o.x, o.z, curveParams(c).dir)` 로 바꾸면 맞음).
- **집 안**은 한 바퀴를 켜도 예전처럼 막힌다 (`setBounds` — 방 카메라 범위가 남쪽 시점 기준).
- **장면(컷신)** 카메라는 늘 기본 축 — `story:start` 에 `resetLook` 이 축을 (0, 1) 로 돌린다. 장면 카메라가 옆을 보는 컷이 있어도 예전과 같다.
- 키 안내 줄(`ui/hud.js HINT_KEYS`)에 `, .` 을 넣지 않았다 (꺼진 기능이라). 켰을 때만 보이게 하려면 ui 쪽에서.
- 북쪽 3D 솜구름(`sky/clouds.js`)·하늘 렌즈 빛은 둘레를 돌면 그 방향 하늘에 없을 수 있다 (하늘 쪽 제안).
- 성능: 남쪽을 볼 때와 같은 양을 그린다고 본다 (칸 판정이 축을 따라가므로). 북쪽 마을 쪽을 낮게 올려다보며 돌면 P12 「광장 올려다보기」와 비슷하게 땅 쪽이 늘 수 있다 — 재지 않음.

## 문서 세션이 반영할 문장

- **CLAUDE.md 「렌더링 규칙」 첫 줄** 의 `(project_vertex 대체, 중심 = ctx.focus, 세기 curve.uCurve)` → `(project_vertex 대체, 중심 = ctx.focus, 세기 curve.uCurve, 축 curve.uCurveDir — 기본 (0, 1) 남북, 섬폰 「카메라 한 바퀴 돌리기」를 켜면 카메라가 돌린다 · CPU 쪽 같은 식은 core/curve.js)`.
- **CLAUDE.md 「게임 런타임」 조작 줄** 끝에: `섬폰 설정 「카메라 한 바퀴 돌리기」(state.settings.orbit, 기본 꺼짐 · ?orbit/#orbit)를 켜면 좌우 끌기·, . 키로 360° (B-32, docs/notes/curve-orbit.md).`
- **docs/SHADERS.md 「곡면 월드」 줄**(45행 근처) 바꿈: `**곡면 월드**는 예전처럼 project_vertex 자리에서 휜다: y −= k·d², d = dot(world.xz − uCurveOrigin.xz, uCurveDir). 축 uCurveDir 기본 (0, 1) 은 예전(남북으로만)과 같고, 둘레 돌기 한 바퀴(B-32)를 켜면 카메라가 (sin yaw, cos yaw) 로 돌린다. 곡면을 직접 셈하는 셰이더(sky/precip·surfaces)·CPU 판정(kit·cull·occlusion·mouse·labels)도 같은 축을 쓴다 — 새로 곡면을 셈하는 곳은 core/curve.js curveDrop 을 쓴다.`
- **docs/notes/p12-camera.md 「둘레 돌기와 곡면」 끝**: `→ B-32 (curve-orbit) 에서 곡면 축 uCurveDir 로 열었다. 기본은 여전히 ±60° + sideCurve, 섬폰 설정 「카메라 한 바퀴 돌리기」를 켜면 한 바퀴.`
- **docs/CONTRACTS.md** 약속 더하기: `materials.curve.uCurveDir` (Vector2, 기본 (0, 1) — player/camera 만 쓴다, 다른 모듈은 읽기만) · `input.look.x` (, . 키) · `player.camera.setOrbit(on|null)`·`camera.orbit` · `state.settings.orbit` (ui 소유, 기본 없음 = 꺼짐).
