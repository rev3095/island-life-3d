// 툰 재질 · 외곽선 · 곡면 월드. 게임 안의 모든 3D 모델은 여기서 만든 재질을 쓴다.
// 곡면 월드: 화면 중심(플레이어)에서 앞뒤(기본 Z, 축 uCurveDir)로 멀어질수록 땅이 아래로 휘어 "굴러가는 통나무" 위에 있는 느낌을 낸다.
// 그림자 조회는 휘기 전 좌표(worldPosition)를 쓰므로 그림자 위치는 어긋나지 않는다.
// 스타일 셰이더(동숲풍): 명암 띠·그늘 색·가장자리 빛·장난감 하이라이트·바람·물결은 모두 아래 `look` 값(uniform)으로 움직인다.
// 값을 바꿔도 셰이더를 다시 만들지 않는다 → 프리셋(src/render/presets.js)을 실시간으로 바꿔 끼울 수 있다. 자세한 설명: docs/SHADERS.md
import * as THREE from 'three';

export const curve = {
  uCurve: { value: 0.0016 },              // 0 이면 평평한 세상
  uCurveOrigin: { value: new THREE.Vector3() },
  // 곡면 축 (x = 월드 x, y = 월드 z, 길이 1). 기본 (0, 1) = 남북으로만 휨 (예전과 똑같음). 둘레 돌기 한 바퀴(B-32)면 카메라가 (sin yaw, cos yaw) 로 돌린다 — 계산은 core/curve.js
  uCurveDir: { value: new THREE.Vector2(0, 1) },
};

/** 모든 스타일 재질이 함께 쓰는 값. 기본값 = 예전 2단 툰 모습 (src/render 가 프리셋으로 바꾼다) */
export const look = {
  uStyleTime: { value: 0 },
  // 명암 띠: 띠 수 · 띠 경계 부드러움 · 그늘 쪽 밝기 · 감싸는 빛(0 = 램버트, 1 = 반대편까지) · 드리운 그림자 진하기(1 = 예전처럼 햇빛 0)
  uBands: { value: 2 }, uBandSoft: { value: 0 }, uShadeFloor: { value: 168 / 255 }, uWrap: { value: 1 }, uCastDark: { value: 1 },
  // 색조: 그늘(하늘빛·그림자)에 곱하는 색, 햇빛에 곱하는 색, 그늘 채도
  uShadeTint: { value: new THREE.Color(1, 1, 1) }, uLitTint: { value: new THREE.Color(1, 1, 1) }, uShadeSat: { value: 0 },
  // 가장자리 빛(림): 배경 물체 · 캐릭터 · 날카로움
  uRim: { value: 0 }, uRimChar: { value: 0 }, uRimPower: { value: 3 },
  // 장난감 하이라이트 (부리·껍데기·쇠·유리): 세기 · 크기(0~1)
  uSpec: { value: 0 }, uSpecSize: { value: 0.5 },
  // 붓질 색 흔들림 (월드 좌표 저주파 무늬): 세기 · 무늬 크기
  uPaint: { value: 0 }, uPaintScale: { value: 0.35 },
  // 가짜 접촉 그늘: 물체 바닥(원점) 가까운 옆면을 어둡게. 세기 · 높이
  uAO: { value: 0 }, uAOHeight: { value: 0.45 },
  // 바람 (잎·풀·꽃잎): 세기 · 빠르기
  uWind: { value: 0 }, uWindSpeed: { value: 1 },
  // 물결 반짝임 (sea·water·waterLight·waterfall): 세기 · 무늬 크기
  uWater: { value: 0 }, uWaterScale: { value: 1 },
  // 스스로 빛나기 (불꽃·반딧불·반짝이): 0 = 예전 색 그대로, 클수록 밝아져 빛 번짐이 걸린다
  uGlow: { value: 0 },
  // 외곽선: 굵기 배율 · 바탕색 섞기(0 = 갈색 잉크, 1 = 물체 색을 어둡게) · 어둡게 하는 정도
  uOutlineScale: { value: 1 }, uOutlineTint: { value: 0 }, uOutlineDark: { value: 0.55 },
  uOutlineFallback: { value: new THREE.Color('#7A6656') },   // 바탕색을 모르는 외곽선(합친 배경 묶음)에 쓰는 색
  // 2026-11-04 하늘과 잇기 (sky 가 매 프레임 넣고, render 가 사양별로 켜고 끈다 — docs/SHADERS.md 「구름 그림자 · 물 하늘 반사」)
  // 구름 그림자: 땅·물체에 흘러가는 구름 그림자. 세기(sky: 해 보임·흐림) × 켜기(render: 사양) · 구름 양(날씨) · 흐르는 자리 · 잡음 무늬(작은 타일 그림 1장)
  uCloudShadow: { value: 0 }, uCloudGate: { value: 0 }, uCloudCover: { value: 0 }, uCloudOffset: { value: new THREE.Vector2() },
  uCloudTex: { value: null },
  // 물 하늘 반사: 바다·강에 하늘색이 비침 (비스듬히 볼수록 세게). 세기(render: 사양) · 하늘 색(sky, 선형)
  uSkyReflect: { value: 0 }, uSkyZenithL: { value: new THREE.Color(0.3, 0.6, 0.9) }, uSkyHorizonL: { value: new THREE.Color(0.7, 0.85, 1) },
  // 셰이더 보드 shader (D130–D137, 반영 v1 — docs/notes/p48-shader-study.md). 모두 0 이면 그 갈래를 통째로 건너뛴다 (#define 없음 → 사양마다 프로그램이 늘지 않는다)
  // 날씨·시각으로 바뀌는 셋(눈·젖음·안개)은 sky 가 매 프레임 「세기 × 날씨」를 넣고, 세기(프리셋 × 사양 켜기)는 render 가 weatherFx 에 둔다.
  // 눈 쌓임: 위를 보는 면에 눈 색 · 잎 뒤 비침: 바람 재질(잎·풀·꽃)에 햇빛이 비쳐 드는 빛 · 젖은 땅 윤기: 땅 이름 재질 위쪽 면에 하늘빛 ·
  // 낮은 안개: 낮은 곳에 안개 색 (세기 · 높이) · 물 빛 그물: 얕은 바다 (world/coast.js) · 반짝임: 눈·젖은 땅 위 작은 반짝이
  uSnowCover: { value: 0 }, uSnowColor: { value: new THREE.Color('#F4F7FF') }, uLeafLight: { value: 0 }, uWetSheen: { value: 0 },
  uHeightFog: { value: 0 }, uHeightFogTop: { value: 1.2 }, uCaustic: { value: 0 }, uGlitter: { value: 0 },
};

/** 날씨 셰이더 세기 (프리셋 값 × 사양 켜기) — render 가 넣고 sky 가 날씨·시각을 곱해 look 에 넣는다 */
export const weatherFx = { snow: 0, wet: 0, hfog: 0 };

/**
 * 툰 셰이더 등급 (사양 QUALITY[q].shaderFx): 'full' 높음·적정 = 셰이더 보드 효과(D130–D137)를 조각마다 · 'lite' 낮음·매우 낮음 = 그 셰이더 글자를 통째로 뺀다
 *   (낮음·매우 낮음의 눈·낮은 안개는 셰이더 없이 sky 가 땅 재질 색·거리 안개로 흉내 — sky/index.js · surfaces.js).
 * 왜: 내장 그래픽(Intel UHD · ANGLE D3D11)은 uniform 0 으로 건너뛰는 갈래도 셰이더 글자가 길어지면 느려졌다
 *   (P48 재 보기, 광장 — 조각 갈래로 두면 낮음 +0.55ms · 꼭짓점에서 세도 +0.27ms · 글자를 빼면 +0). docs/notes/p48-shader-study.md 「반영 v1」.
 * 셰이더 글자가 달라서 바꾸면 툰 재질을 한 번 다시 만든다 (사양을 바꿀 때만 — 그때는 그림자·화면 효과로도 어차피 다시 만든다).
 */
const FX_ALL = ['snow', 'hfog', 'leaf', 'wet', 'glitter', 'caustic'];
let shaderFx = new Set(FX_ALL), shaderKey = FX_ALL.join('.');
const toonSet = new Set();
/** t: 'full' (모두) · 'lite' (없음) · 효과 이름 목록 ['snow', 'hfog', …]. 바뀌면 툰 재질을 한 번 다시 만든다 */
export function setShaderTier(t) {
  const list = t === 'full' ? FX_ALL : t === 'lite' || !t ? [] : FX_ALL.filter(k => t.includes(k));
  const key = list.join('.') || 'lite';
  if (key === shaderKey) return false;
  shaderFx = new Set(list);
  shaderKey = key;
  for (const m of toonSet) m.needsUpdate = true;
  return true;
}
/** 지금 셰이더 등급: 'full' | 'lite' | 넣은 효과 이름을 . 으로 이은 것 */
export const getShaderTier = () => (shaderFx.size === FX_ALL.length ? 'full' : shaderFx.size ? shaderKey : 'lite');
export const hasShaderFx = k => shaderFx.has(k);

/** 구름 그림자 무늬: 이음매 없이 반복되는 부드러운 값 잡음 64×64 (한 번만 만든다, 조각마다 그림 1번 읽기 — 계산 잡음보다 싸다) */
look.uCloudTex.value = (() => {
  const N = 64, data = new Uint8Array(N * N * 4);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // 격자 칸 수 · 무게 (4·8·16칸 = 큰 덩어리 + 잔물결). 칸 수가 64 를 나누므로 가장자리가 이어진다
  const grid = cells => { const a = Array.from({ length: cells * cells }, rnd); return { cells, at: (x, y) => a[((y % cells + cells) % cells) * cells + ((x % cells + cells) % cells)] }; };
  const layers = [[grid(4), 0.55], [grid(8), 0.3], [grid(16), 0.15]];
  const sm = t => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const [{ cells, at: g }, w] of layers) {
      const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy);
      const a = g(ix, iy), b = g(ix + 1, iy), c = g(ix, iy + 1), d = g(ix + 1, iy + 1);
      v += w * ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty);
    }
    const i = (y * N + x) * 4, b8 = Math.round(Math.min(1, Math.max(0, v)) * 255);
    data[i] = data[i + 1] = data[i + 2] = b8; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
})();

// 재질 이름 → 효과 (재질 이름 = 스펙 팔레트 키)
export const STYLE_NAMES = {
  wind: new Set(['leaf', 'weed', 'petal', 'flower', 'stem', 'grassDark', 'petalDark']),
  water: new Set(['sea', 'water', 'waterLight', 'waterDeep', 'waterfall']),
  spec: new Set(['beak', 'shell', 'metal', 'nose', 'glasses', 'fruit', 'coconut', 'window', 'acorn', 'bowtie']),
  noAO: new Set(['sea', 'water', 'waterLight', 'waterDeep', 'cloud', 'foam', 'glow', 'flame', 'flameCore', 'window']),
  worldPaint: new Set(['sea', 'ground']),       // 월드 좌표 무늬 (안 움직이는 큰 판). 나머지는 모델 좌표라 걸어도 무늬가 안 미끄러진다
  glow: new Set(['flame', 'flameCore', 'firefly', 'sparkle']),
  // 셰이더 보드: 젖은 땅 윤기 (sky/surfaces.js 의 WET 과 같은 이름) · 눈 안 쌓이는 재질
  wet: new Set(['ground', 'grass', 'grassDark', 'path', 'dirt', 'sand', 'sandDark', 'stone', 'stoneLight', 'grout', 'pebble', 'cliff', 'cliffDark']),
  noSnow: new Set(['sea', 'water', 'waterLight', 'waterDeep', 'waterfall', 'cloud', 'foam', 'glow', 'flame', 'flameCore', 'window', 'firefly', 'sparkle']),
};

/**
 * 재질 이름 → 꼭짓점 스타일 번호 (여러 재질을 한 메시로 합친 곳에서 aStyle 속성으로 쓴다: world 의 배경 묶음)
 * 0 없음 · 1 바람 · 2 물결 · 3 장난감 하이라이트
 */
export function styleClass(name) {
  if (STYLE_NAMES.wind.has(name)) return 1;
  if (STYLE_NAMES.water.has(name)) return 2;
  if (STYLE_NAMES.spec.has(name)) return 3;
  return 0;
}

const PROJECT_CURVED = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 curvedWorld = modelMatrix * mvPosition;
#ifdef STYLE_VARYINGS
  vStyleWorld = curvedWorld.xyz;
#endif
float curveDz = dot( curvedWorld.xz - uCurveOrigin.xz, uCurveDir );
curvedWorld.y -= curveDz * curveDz * uCurve;
mvPosition = viewMatrix * curvedWorld;
gl_Position = projectionMatrix * mvPosition;
`;

// 곡면 없이 월드 좌표만 넘길 때 (bend: false)
const PROJECT_FLAT = /* glsl */ `
#include <project_vertex>
#ifdef STYLE_VARYINGS
  {
    vec4 sw = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      sw = instanceMatrix * sw;
    #endif
    vStyleWorld = ( modelMatrix * sw ).xyz;
  }
#endif
`;

// 물체 원점(인스턴스·모델) — 접촉 그늘 높이와 바람 위상의 기준
const STYLE_ORIGIN = /* glsl */ `
  vec4 styleOrigin = vec4( 0.0, 0.0, 0.0, 1.0 );
  #ifdef USE_INSTANCING
    styleOrigin = instanceMatrix * styleOrigin;
  #endif
  styleOrigin = modelMatrix * styleOrigin;
`;

// 바람: 물체 원점 기준 위로 갈수록 크게, 원점마다 위상을 달리한다 (인스턴스도 안전). 모델 좌표 xz 로 민다 (회전·크기는 무시해도 티 안 남)
const WIND_GLSL = /* glsl */ `
#ifdef STYLE_ATTR
  vStyleKind = aStyle;
#endif
#if defined( STYLE_WIND ) || defined( STYLE_ATTR )
  #ifdef STYLE_WIND
    float windK = 1.0;
  #else
    float windK = step( 0.5, aStyle ) * step( aStyle, 1.5 );     // aStyle 1 = 바람
  #endif
  if ( windK > 0.0 ) {
    ${STYLE_ORIGIN}
    vec4 wv = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      wv = instanceMatrix * wv;
    #endif
    wv = modelMatrix * wv;
    float wh = clamp( wv.y - styleOrigin.y, 0.0, 2.5 );
    float wt = uStyleTime * 1.9 * uWindSpeed;
    float wph = wt + styleOrigin.x * 0.71 + styleOrigin.z * 0.53 + wv.y * 1.7;
    float gust = 0.55 + 0.45 * sin( wt * 0.27 + styleOrigin.x * 0.06 + styleOrigin.z * 0.09 );
    transformed.xz += vec2( sin( wph ), cos( wph * 0.83 + 1.3 ) ) * uWind * 0.03 * wh * gust * windK;
  }
#endif
`;

const STYLE_VERT_PARS = /* glsl */ `
uniform float uStyleTime, uWind, uWindSpeed, uPaintScale;
#ifdef STYLE_ATTR
  attribute float aStyle;
  varying float vStyleKind;
#endif
#ifdef STYLE_VARYINGS
  varying vec3 vStyleWorld;
  varying float vStylePaint;
  varying float vStyleBase;
  NOISE_CORE
#endif
`;

// project_vertex 뒤: 붓질 무늬(꼭짓점마다 — 저주파라 픽셀마다 셀 필요 없다) · 물체 바닥 높이
const STYLE_VERT_MAIN = /* glsl */ `
#ifdef STYLE_VARYINGS
  {
    ${STYLE_ORIGIN}
    vStyleBase = styleOrigin.y;
    #if defined( USE_INSTANCING ) || defined( STYLE_PAINT_WORLD )
      vec3 pp = vStyleWorld * uPaintScale;
    #else
      vec3 pp = position * uPaintScale;
    #endif
    vStylePaint = styleNoise( pp ) * 0.7 + styleNoise( pp * 2.7 + 3.1 ) * 0.3 - 0.5;
  }
#endif
`;

const NOISE_CORE = /* glsl */ `
float styleHash( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
// 값 잡음 0~1 (부드러움)
float styleNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( styleHash( i ), styleHash( i + vec3( 1, 0, 0 ) ), f.x ),
                   mix( styleHash( i + vec3( 0, 1, 0 ) ), styleHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( styleHash( i + vec3( 0, 0, 1 ) ), styleHash( i + vec3( 1, 0, 1 ) ), f.x ),
                   mix( styleHash( i + vec3( 0, 1, 1 ) ), styleHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
`;
const NOISE_GLSL = NOISE_CORE + /* glsl */ `
// 물결 무늬: 0~1 (밝은 줄 + 반짝 점)
float styleWater( vec2 p, float t ) {
  float n1 = styleNoise( vec3( p * 0.55, t * 0.28 ) );
  float n2 = styleNoise( vec3( p * 1.7 + 7.3, t * 0.41 ) );
  float r = abs( n1 * 0.7 + n2 * 0.3 - 0.5 );
  float aa = fwidth( r );
  float line = 1.0 - smoothstep( 0.007, 0.007 + aa * 1.5 + 0.004, r );
  // 줄은 군데군데만 (큰 무늬로 가린다)
  line *= smoothstep( 0.32, 0.58, styleNoise( vec3( p * 0.23 + 3.7, t * 0.12 ) ) );
  line *= smoothstep( 0.42, 0.62, styleNoise( vec3( p * 1.1 + 1.9, t * 0.35 ) ) );   // 긴 줄을 짧은 물결 조각으로 끊는다
  float glint = smoothstep( 0.83, 0.87, styleNoise( vec3( p * 3.1, t * 1.2 ) ) ) * smoothstep( 0.5, 0.7, n1 );
  // 멀어서 무늬가 픽셀보다 촘촘해지면 줄여서 지글거림을 막는다
  float far = 1.0 - smoothstep( 0.015, 0.05, aa );
  return ( line * 0.8 + glint * 0.5 ) * mix( 0.35, 1.0, far );
}
`;

const STYLE_FRAG_PARS = /* glsl */ `
uniform float uStyleTime, uBands, uBandSoft, uShadeFloor, uWrap, uCastDark, uShadeSat;
uniform vec3 uShadeTint, uLitTint;
uniform float uRim, uRimChar, uRimPower, uSpec, uSpecSize, uPaint, uPaintScale, uAO, uAOHeight, uWater, uWaterScale, uGlow;
uniform float uMatRim, uMatSpec, uMatAO, uMatPaint;     // 재질마다 (캐릭터는 림 세게, 물은 접촉 그늘 없음 …)
uniform float uMatWet, uMatSnow, uSnowCover, uLeafLight, uWetSheen, uHeightFog, uHeightFogTop, uCaustic, uGlitter;   // 셰이더 보드 D130–D137
uniform vec3 uSnowColor;
float styleSnowK = 0.0;    // 이 조각의 눈 덮인 정도 (반짝임이 쓴다)
// 갈래(if) 안에서 그림을 읽을 때는 꼭 밉 단계를 직접 준다(textureLod): texture2D·fwidth 처럼 이웃 화소 미분을 쓰는 것이 갈래 안에 있으면
// ANGLE(D3D11) 이 갈래를 펴서 값이 0 이어도 늘 계산한다 (P48 에서 재 보니 낮음 +0.55ms · 매우 낮음 +0.28ms). 밉 단계 = 카메라 거리로 어림
float styleLod( float dist, float k ) { return clamp( log2( dist * k * 0.13 ), 0.0, 6.0 ); }
uniform float uCloudShadow, uCloudGate, uCloudCover, uSkyReflect;
uniform vec2 uCloudOffset;
uniform sampler2D uCloudTex;
uniform vec3 uSkyZenithL, uSkyHorizonL;
varying vec3 vStyleWorld;
varying float vStylePaint;
varying float vStyleBase;
#ifdef STYLE_ATTR
  varying float vStyleKind;      // aStyle (1 바람 · 2 물결 · 3 하이라이트)
#endif
float styleSpecK = 0.0;    // 이 조각의 하이라이트 세기 (재질 값 또는 aStyle 3)
float styleShadow = 1.0;   // 지금 방향광의 그림자 (0 = 그림자 속). 점·스포트 빛은 예전처럼 색에 곱한다
float styleSun = 0.0;      // 빛을 받은 정도 0~1 (띠 × 그림자 × 빛 세기) — 그늘 색·채도를 어디에 줄지 정한다
${NOISE_GLSL}
// 명암 띠: 감싸는 빛 → 띠 나누기 → 경계 부드럽게
float styleBand( float ndl ) {
  float x = clamp( ( ndl + uWrap ) / ( 1.0 + uWrap ), 0.0, 1.0 );
  float n = max( uBands - 1.0, 1.0 );
  float y = x * n;
  float i = floor( y ), f = y - i;
  float w = max( uBandSoft * 0.5, fwidth( y ) * 0.75 );
  return clamp( ( i + smoothstep( 0.5 - w, 0.5 + w, f ) ) / n, 0.0, 1.0 );
}
`;

// lights_toon_pars_fragment 대신: 띠 명암 · 그늘/햇빛 색조 · 장난감 하이라이트
const STYLE_LIGHTS = /* glsl */ `
varying vec3 vViewPosition;
struct ToonMaterial {
  vec3 diffuseColor;
};
void RE_Direct_Style( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  float q = styleBand( dot( geometryNormal, directLight.direction ) );
  float s = styleShadow;
  float lit = q * s;
  vec3 k = mix( uShadeFloor * mix( 1.0, s, uCastDark ) * uShadeTint, uLitTint, lit );
  reflectedLight.directDiffuse += directLight.color * k * BRDF_Lambert( material.diffuseColor );
  // 해가 꺼진(세기 0) 실내에서도 맞게: 빛 세기로 무게를 준다 (낮 해 ≈ 1, 달 ≈ 0.9, 꺼짐 = 0)
  styleSun = max( styleSun, lit * clamp( dot( directLight.color, vec3( 0.2126, 0.7152, 0.0722 ) ) * 1.5, 0.0, 1.0 ) );
  if ( styleSpecK > 0.0 && uSpec > 0.0 ) {
    vec3 hv = normalize( directLight.direction + geometryViewDir );
    float ndh = max( dot( geometryNormal, hv ), 0.0 );
    float edge = mix( 0.985, 0.90, uSpecSize );
    float sp = smoothstep( edge, edge + ( 1.0 - edge ) * 0.45, ndh );
    reflectedLight.directSpecular += directLight.color * sp * lit * uSpec * styleSpecK * 0.35;
  }
}
void RE_IndirectDiffuse_Style( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  // 하늘빛(간접광)은 빛을 못 받은 곳에서만 그늘 색으로 (직접광이 먼저 돌아 styleSun 이 정해져 있다)
  reflectedLight.indirectDiffuse += irradiance * mix( uShadeTint, vec3( 1.0 ), styleSun ) * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Style
#define RE_IndirectDiffuse RE_IndirectDiffuse_Style
`;

// color_fragment 뒤: 붓질 색 흔들림 (밝기 + 살짝 따뜻/차가움)
const STYLE_PAINT = /* glsl */ `
styleSpecK = uMatSpec;
#ifdef STYLE_ATTR
  styleSpecK = max( styleSpecK, step( 2.5, vStyleKind ) );
#endif
if ( uPaint > 0.0 && uMatPaint > 0.0 ) {
  float pn = vStylePaint;
  float pk = uPaint * uMatPaint;
  diffuseColor.rgb *= 1.0 + pk * pn * 1.6;
  diffuseColor.rgb += pk * pn * vec3( 0.05, 0.015, -0.05 ) * dot( diffuseColor.rgb, vec3( 0.333 ) );
}
`;

// aomap_fragment 뒤: 접촉 그늘 · 그늘 채도 · 가장자리 빛 · 물결 · 하이라이트를 합친다
const STYLE_COMPOSE = /* glsl */ `
{
  vec3 wn = inverseTransformDirection( geometryNormal, viewMatrix );
  // 접촉 그늘: 물체 바닥 가까운 옆면 (위를 보는 면 = 땅은 빼고)
  float aoH = max( vStyleWorld.y - vStyleBase, 0.0 );
  float ao = uAO * uMatAO * ( 1.0 - smoothstep( 0.0, uAOHeight, aoH ) ) * ( 1.0 - smoothstep( 0.55, 0.9, wn.y ) );
  reflectedLight.indirectDiffuse *= 1.0 - ao;
  reflectedLight.directDiffuse *= 1.0 - ao * 0.6;
  // 구름 그림자: 해를 받은 곳만 흘러가는 구름 모양으로 어둡게 (그림 1번 읽기 — 사양 낮음·매우 낮음은 uCloudGate 0 으로 건너뜀)
  float cloudK = uCloudShadow * uCloudGate;
  if ( cloudK > 0.0 ) {
    float cn = textureLod( uCloudTex, vStyleWorld.xz * 0.012 + uCloudOffset, styleLod( length( vViewPosition ), 0.012 ) ).r;
    float cut = mix( 0.6, 0.36, uCloudCover );
    reflectedLight.directDiffuse *= 1.0 - smoothstep( cut, cut + 0.14, cn ) * cloudK * styleSun;
  }
  // 그늘 채도: 해를 덜 받은 곳일수록 색을 진하게
  vec3 lsum = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float lum = dot( lsum, vec3( 0.2126, 0.7152, 0.0722 ) );
  lsum = max( mix( vec3( lum ), lsum, 1.0 + uShadeSat * ( 1.0 - styleSun ) ), 0.0 );
  reflectedLight.directDiffuse = lsum;
  reflectedLight.indirectDiffuse = vec3( 0.0 );
  vec3 skyLight = vec3( 0.0 );
  #if NUM_HEMI_LIGHTS > 0
    skyLight = hemisphereLights[ 0 ].skyColor;
  #endif
  // 가장자리 빛: 하늘빛 색, 해를 받은 쪽에서 더 밝게
  float rimK = uRim + uRimChar * uMatRim;
  if ( rimK > 0.0 ) {
    float fres = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
    float rim = smoothstep( 0.25, 1.0, pow( fres, uRimPower ) * 1.6 );
    totalEmissiveRadiance += rim * rimK * skyLight * mix( vec3( 1.0 ), diffuseColor.rgb, 0.55 ) * ( 0.35 + 0.65 * styleSun ) * 0.22;
  }
  #if defined( STYLE_WATER ) || defined( STYLE_ATTR )
    #ifdef STYLE_WATER
      float waterK = 1.0;
    #else
      float waterK = step( 1.5, vStyleKind ) * step( vStyleKind, 2.5 );   // aStyle 2 = 물결
    #endif
    if ( waterK > 0.0 && uWater > 0.0 ) {
      float wpat = styleWater( vStyleWorld.xz * uWaterScale, uStyleTime );
      totalEmissiveRadiance += wpat * uWater * waterK * ( skyLight * 0.22 + reflectedLight.directDiffuse * 0.42 );
    }
    // 물 하늘 반사: 하늘 색이 물에 비침 — 비스듬히 볼수록(프레넬) 세고, 가까운 발밑은 물 색 그대로
    if ( waterK > 0.0 && uSkyReflect > 0.0 ) {
      float wf = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
      totalEmissiveRadiance += mix( uSkyHorizonL, uSkyZenithL, 0.3 ) * ( 0.08 + 0.42 * wf ) * uSkyReflect * waterK;
    }
  #endif
  #ifdef STYLE_FX_LEAF
  // D131 잎 뒤 비침: 바람 재질(잎·풀·꽃)에서 햇빛 반대편·해를 마주 볼 때 연둣빛이 비쳐 든다
  #if ( defined( STYLE_WIND ) || defined( STYLE_ATTR ) ) && NUM_DIR_LIGHTS > 0
    #ifdef STYLE_WIND
      float leafK = uLeafLight;
    #else
      float leafK = uLeafLight * step( 0.5, vStyleKind ) * step( vStyleKind, 1.5 );
    #endif
    if ( leafK > 0.0 ) {
      vec3 leafL = directionalLights[ 0 ].direction;
      float leafBack = saturate( dot( - geometryViewDir, leafL ) );
      float leafThin = saturate( - dot( geometryNormal, leafL ) ) * 0.6 + leafBack * leafBack;
      totalEmissiveRadiance += diffuseColor.rgb * directionalLights[ 0 ].color * vec3( 1.0, 1.08, 0.62 ) * leafThin * leafK * 0.8;
    }
  #endif
  #endif
  float wetK = 0.0;
  #ifdef STYLE_FX_WET
  // D132 젖은 땅 윤기: 위를 보는 땅 면에 하늘빛 (비스듬히 볼수록, 군데군데 물웅덩이처럼 세게 — 구름 그림자 잡음 그림 1번 읽기)
  wetK = uWetSheen * uMatWet;
  if ( wetK > 0.0 ) {
    float wup = smoothstep( 0.6, 0.95, wn.y );
    float wpud = smoothstep( 0.45, 0.62, textureLod( uCloudTex, vStyleWorld.xz * 0.09, styleLod( length( vViewPosition ), 0.09 ) ).r );
    float wfr = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
    totalEmissiveRadiance += mix( uSkyHorizonL, uSkyZenithL, 0.3 ) * ( 0.04 + 0.5 * wfr ) * wup * mix( 0.3, 1.0, wpud ) * wetK;
  }
  #endif
  #ifdef STYLE_FX_GLITTER
  // D137 반짝임: 눈·젖은 땅 위, 월드 격자 칸마다 드문드문 작은 점이 보는 방향 따라 반짝 (높음·적정만 — 낮음 아래는 uGlitter 0)
  if ( uGlitter > 0.0 ) {
    float gm = max( styleSnowK, wetK * smoothstep( 0.6, 0.95, wn.y ) );
    if ( gm > 0.05 ) {
      vec3 gq = vStyleWorld * 9.0;
      float gh = styleHash( floor( gq ) );
      float gtw = fract( gh * 7.13 + dot( geometryViewDir, vec3( 2.3, 3.1, 1.7 ) ) * 1.5 );
      float gdot = 1.0 - smoothstep( 0.12, 0.22, length( fract( gq.xz ) - 0.5 ) );
      float gfar = 1.0 - smoothstep( 16.0, 26.0, length( vViewPosition ) );   // 멀어 칸이 화소만큼 작아지면 끈다 (지글거림 막기 — fwidth 는 갈래 안에서 안 씀)
      totalEmissiveRadiance += vec3( 1.0, 0.98, 0.92 ) * step( 0.955, gh ) * smoothstep( 0.82, 0.96, gtw ) * gdot * gfar * gm * ( 0.3 + 0.7 * styleSun ) * uGlitter * 1.4;
    }
  }
  #endif
  #ifdef STYLE_GLOW
    totalEmissiveRadiance += diffuseColor.rgb * uGlow;
  #endif
  totalEmissiveRadiance += reflectedLight.directSpecular;
}
`;

// D130 눈 쌓임 (normal_fragment_maps 뒤 = 조명 전 바탕색): 위를 보는 면을 눈 색으로. 붓질 잡음으로 가장자리를 흩는다
const STYLE_SNOW = /* glsl */ `
#ifdef STYLE_FX_SNOW
if ( uSnowCover > 0.0 && uMatSnow > 0.0 ) {
  vec3 snN = inverseTransformDirection( normal, viewMatrix );
  float snK = smoothstep( 0.35, 0.8, snN.y + vStylePaint * 0.8 ) * uSnowCover * uMatSnow;
  #ifdef STYLE_ATTR
    snK *= 1.0 - step( 1.5, vStyleKind ) * step( vStyleKind, 2.5 );     // 합친 메시의 물(aStyle 2)은 빼고
  #endif
  diffuseColor.rgb = mix( diffuseColor.rgb, uSnowColor, snK );
  styleSnowK = snK;
}
#endif
`;
// D133 낮은 안개 (fog_fragment 뒤): 거리 안개 위에 낮은 곳일수록 안개 색을 더 (가까운 곳은 그대로)
const STYLE_HFOG = /* glsl */ `
#if defined( USE_FOG ) && defined( STYLE_FX_HFOG )
  if ( uHeightFog > 0.0 ) {
    float hfK = ( 1.0 - smoothstep( -0.3, uHeightFogTop, vStyleWorld.y ) ) * smoothstep( 6.0, 32.0, vFogDepth ) * uHeightFog;
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, hfK );
  }
#endif
`;

// 가림 투명(디더): 화면 점마다 4×4 바이어 문턱을 달리해 그만큼 구멍을 낸다 → 정렬·반투명 없이 뒤가 비친다.
// 세기 = max(재질 uniform uStyleFade (물체 하나 통째로), 꼭짓점·인스턴스 속성 aFade (배경 묶음의 칸마다)).
// 맨 끝까지 지우지 않고 FADE_MAX 만큼만 (물체가 있다는 건 보이게). 그림자(깊이 재질)에는 안 건다 → 비쳐도 그림자는 남는다.
export const FADE_MAX = 0.7;
const NO_FADE = { value: 0 };          // 물체별 값이 없는 재질이 함께 쓰는 0 (바꾸지 않는다)
const FADE_VERT = /* glsl */ `
  vStyleFadeI = aFade;
`;
const FADE_FRAG = /* glsl */ `
{
  float sf = max( uStyleFade, vStyleFadeI );
  if ( sf > 0.004 ) {
    const float STYLE_BAYER[ 16 ] = float[ 16 ]( 0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0 );
    ivec2 kp = ivec2( mod( floor( gl_FragCoord.xy ), 4.0 ) );
    if ( ( STYLE_BAYER[ kp.y * 4 + kp.x ] + 0.5 ) / 16.0 < sf * ${FADE_MAX.toFixed(2)} ) discard;
  }
}
`;

const STYLE_UNIFORM_KEYS = Object.keys(look);

// lights_fragment_begin 을 복사해 방향광 그림자 값을 따로 꺼낸다 (띠 명암 · 그림자 진하기를 따로 다루려고)
const DIR_SHADOW_FROM = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
const DIR_INFO_FROM = 'getDirectionalLightInfo( directionalLight, directLight );';
let lightsBegin = null;
function styledLightsBegin() {
  if (lightsBegin != null) return lightsBegin;
  const src = THREE.ShaderChunk.lights_fragment_begin;
  if (src.includes(DIR_SHADOW_FROM) && src.includes(DIR_INFO_FROM)) {
    // 방향광마다 그림자 값을 새로 받는다. 점·스포트 빛은 방향광보다 먼저 돌고 styleShadow = 1 그대로
    lightsBegin = src
      .replace(DIR_INFO_FROM, `${DIR_INFO_FROM}\n\t\tstyleShadow = 1.0;`)
      .replace(DIR_SHADOW_FROM, 'styleShadow = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]');
  } else {
    console.warn('[materials] three 셰이더 조각이 예상과 달라 그림자 진하기 조절을 끕니다');
    lightsBegin = '#include <lights_fragment_begin>';
  }
  return lightsBegin;
}

const OUTLINE_FRAG = /* glsl */ `
{
  vec3 olBase = uOutlineBase;
  #ifdef USE_COLOR
    olBase = vColor;
  #endif
  vec3 olDark = olBase * uOutlineDark;
  olDark = max( mix( vec3( dot( olDark, vec3( 0.2126, 0.7152, 0.0722 ) ) ), olDark, 1.3 ), 0.0 );
  diffuseColor.rgb = mix( diffuse, olDark, uOutlineTint );   // diffuse = 잉크 색 (꼭짓점 색이 곱해지기 전)
}
`;

/**
 * 셰이더 고치기. opts: { bend, outline(uniform), lit(툰 조명), wind, water, paintWorld, mat(재질별 uniform), base(외곽선 바탕색 uniform),
 *   fade(가림 투명 uniform, false = 디더 없음 — 그림자 깊이 재질) }
 */
function patch(shader, opts) {
  const { bend = true, outline = null, lit = false, wind = false, water = false, paintWorld = false, attr = false, glow = false, mat = null, base = null, fade = NO_FADE } = opts;
  Object.assign(shader.uniforms, { uCurve: curve.uCurve, uCurveOrigin: curve.uCurveOrigin, uCurveDir: curve.uCurveDir });
  for (const k of STYLE_UNIFORM_KEYS) shader.uniforms[k] = look[k];
  if (mat) Object.assign(shader.uniforms, mat);
  const varyings = lit || water;
  let defs = '';
  if (varyings) defs += '#define STYLE_VARYINGS\n';
  if (wind) defs += '#define STYLE_WIND\n';
  if (water) defs += '#define STYLE_WATER\n';
  if (paintWorld) defs += '#define STYLE_PAINT_WORLD\n';
  if (attr) defs += '#define STYLE_ATTR\n';
  if (glow) defs += '#define STYLE_GLOW\n';
  if (lit) for (const k of shaderFx) defs += `#define STYLE_FX_${k.toUpperCase()}\n`;   // 셰이더 보드 효과 (사양·날씨가 고른 것만 글자째 넣는다)

  let vs = `${defs}uniform float uCurve;\nuniform vec3 uCurveOrigin;\nuniform vec2 uCurveDir;\n${STYLE_VERT_PARS.replace('NOISE_CORE', NOISE_CORE)}` + shader.vertexShader;
  let begin = '#include <begin_vertex>\n' + WIND_GLSL;
  if (fade) {
    shader.uniforms.uStyleFade = fade;
    vs = 'attribute float aFade;\nvarying float vStyleFadeI;\n' + vs;
    begin += FADE_VERT;
  }
  if (outline) {
    shader.uniforms.uOutline = outline;
    vs = 'uniform float uOutline, uOutlineScale;\n' + vs;
    begin += '\n  transformed += normalize( normal ) * uOutline * uOutlineScale;';
  }
  // begin_vertex 표시는 남겨 둔다 (world 의 흔들림·물거품 패치가 그 뒤에 끼운다)
  vs = vs.replace('#include <begin_vertex>', begin);
  vs = vs.replace('#include <project_vertex>', (bend ? PROJECT_CURVED : PROJECT_FLAT) + STYLE_VERT_MAIN);
  shader.vertexShader = vs;

  let fs = defs + shader.fragmentShader;
  if (lit) {
    fs = fs.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${STYLE_FRAG_PARS}`)
      .replace('#include <lights_toon_pars_fragment>', STYLE_LIGHTS)
      .replace('#include <lights_fragment_begin>', styledLightsBegin())
      .replace('#include <color_fragment>', `#include <color_fragment>\n${STYLE_PAINT}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${STYLE_COMPOSE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${STYLE_SNOW}`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>\n${STYLE_HFOG}`);
  } else if (water || glow) {
    // 평면(빛 안 받는) 재질: 물(폭포 판)은 고정 밝기로 반짝임, 스스로 빛나기(반딧불·반짝이)는 작아서 세게 밝혀야 빛 번짐이 보인다
    let add = '';
    if (water) add += '\n  diffuseColor.rgb += styleWater( vec2( ( vStyleWorld.x + vStyleWorld.z ) * 1.6, ( vStyleWorld.y + uStyleTime * 1.1 ) * 0.6 ) * uWaterScale, uStyleTime * 0.8 ) * uWater * 0.22;';
    if (glow) add += '\n  diffuseColor.rgb *= 1.0 + uGlow * 3.0;';
    fs = `uniform float uStyleTime, uWater, uWaterScale, uGlow;\n${water ? 'varying vec3 vStyleWorld;\n' + NOISE_GLSL : ''}` + fs.replace('#include <map_fragment>', '#include <map_fragment>' + add);
  }
  if (outline) {
    shader.uniforms.uOutlineBase = base ?? look.uOutlineFallback;
    fs = 'uniform vec3 uOutlineBase;\nuniform float uOutlineTint, uOutlineDark;\n' + fs.replace('#include <color_fragment>', `#include <color_fragment>\n${OUTLINE_FRAG}`);
  }
  if (fade) fs = 'uniform float uStyleFade;\nvarying float vStyleFadeI;\n' + fs.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FADE_FRAG}`);
  shader.fragmentShader = fs;
}

/** 재질에 aFade 기본값 0 (속성이 없는 메시에 써도 그대로 보이게) */
const fadeDefaults = m => { m.defaultAttributeValues = { ...m.defaultAttributeValues, aFade: [0] }; };

/** 프로그램 캐시 열쇠: 셰이더 글자가 달라지는 선택지만 담는다 (값은 uniform 이라 안 들어감) */
const keyOf = (kind, o) => [kind, o.bend === false ? 'flat' : 'curved', o.wind && 'wind', o.water && 'water', o.paintWorld && 'pw', o.attr && 'attr', o.glow && 'glow'].filter(Boolean).join('-');

/** 기존 재질에 곡면 월드 패치를 건다 (같은 종류 재질끼리 셰이더 프로그램을 공유한다). */
export function curved(material) {
  material.onBeforeCompile = sh => patch(sh, {});
  material.customProgramCacheKey = () => 'curved';
  return material;
}

/** 예전 2단 툰 명암 텍스처 (편집기·Blender 렌더와 같은 값). 스타일 셰이더는 쓰지 않지만 다른 곳에서 쓸 수 있게 남겨 둔다. */
export const toonGradient = (() => {
  const t = new THREE.DataTexture(new Uint8Array([168, 168, 168, 255, 255, 255, 255, 255]), 2, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

export const OUTLINE_COLOR = '#4A3B32';

/**
 * 툰 재질. name 으로 효과가 정해진다 (STYLE_NAMES). 추가 선택지:
 *   character: 캐릭터(림 세게, 접촉 그늘·무늬는 약하게), wind / water / spec / glow: 이름과 상관없이 켜기
 *   styleAttr: 여러 재질을 합친 메시 — 꼭짓점 속성 aStyle(styleClass)로 바람·물결·하이라이트를 고른다 (world 배경 묶음)
 *   fade: 가림 투명 uniform ({ value: 0~1 }) — 같은 물체의 재질끼리 나눠 쓴다 (applyToonStyle 이 만든다). 없으면 aFade 속성만
 */
export function toonMaterial(color, { flat = false, bend = true, name = '', character = false, wind, water, spec, glow, styleAttr = false, fade = NO_FADE } = {}) {
  const o = {
    bend,
    wind: wind ?? STYLE_NAMES.wind.has(name),
    water: water ?? STYLE_NAMES.water.has(name),
    paintWorld: STYLE_NAMES.worldPaint.has(name),
    glow: glow ?? STYLE_NAMES.glow.has(name),
    attr: !flat && styleAttr,
    fade,
  };
  let m;
  if (flat) {
    m = new THREE.MeshBasicMaterial({ color });
    o.wind = false;
    m.onBeforeCompile = sh => patch(sh, o);
    m.customProgramCacheKey = () => keyOf('basic', o);
  } else {
    m = new THREE.MeshToonMaterial({ color });
    const mat = {
      uMatRim: { value: character ? 1 : 0 },
      uMatSpec: { value: spec ?? STYLE_NAMES.spec.has(name) ? 1 : 0 },
      uMatAO: { value: STYLE_NAMES.noAO.has(name) ? 0 : character ? 0.7 : 1 },
      uMatPaint: { value: character ? 0.5 : name === 'cloud' ? 0.4 : 1 },
      uMatWet: { value: STYLE_NAMES.wet.has(name) ? 1 : 0 },                       // 셰이더 보드 D132 · D130
      uMatSnow: { value: character || STYLE_NAMES.noSnow.has(name) ? 0 : 1 },
    };
    m.userData.style = mat;
    m.onBeforeCompile = sh => patch(sh, { ...o, lit: true, mat });
    m.customProgramCacheKey = () => `${keyOf('toon', o)}-${shaderKey}`;
    toonSet.add(m);
    m.addEventListener('dispose', () => toonSet.delete(m));
  }
  m.name = name;
  if (o.attr) m.defaultAttributeValues = { ...m.defaultAttributeValues, aStyle: [0] };   // aStyle 이 없는 메시에 써도 0(효과 없음)으로
  fadeDefaults(m);
  m.userData.fade = fade;
  // 바람에 흔들리는 재질: 그림자도 같이 흔들리게 (render 가 그림자 드리우는 메시에 shadowDepthMaterial 을 붙인다)
  if (o.wind || o.attr) m.userData.shadowSway = { wind: o.wind, attr: o.attr, bend };
  if (!bend && !o.water && !o.glow && flat) {   // 곡면도 효과도 없는 평면 재질은 그대로
    m.onBeforeCompile = () => {};
    m.customProgramCacheKey = () => 'plain';
  }
  return m;
}

/**
 * 그림자 깊이 재질: 바람(wind · aStyle 1)으로 흔들리는 재질의 그림자도 같이 흔들리게 (customDepthMaterial).
 * 곡면은 걸지 않는다 (그림자는 휘기 전 좌표로 그린다). 디더 가림도 없다 (비쳐도 그림자는 남는다).
 * 같은 선택지끼리 하나를 나눠 쓴다. extra(sh) 로 셰이더를 더 고칠 수 있다 (world 배경 묶음의 흔들림·흔들기) — 그때는 key 를 달리 준다.
 */
const depthCache = new Map();
export function shadowDepthMaterial({ wind = false, attr = false } = {}, { key = '', extra = null } = {}) {
  const k = `${wind}|${attr}|${key}`;
  if (depthCache.has(k)) return depthCache.get(k);
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const o = { bend: false, wind, attr, fade: false };
  m.onBeforeCompile = (sh, r) => { patch(sh, o); extra?.(sh, r); };
  m.customProgramCacheKey = () => keyOf('depth', o) + (key ? `-${key}` : '');
  if (attr) m.defaultAttributeValues = { ...m.defaultAttributeValues, aStyle: [0] };
  m.name = 'style-shadow';
  depthCache.set(k, m);
  return m;
}

/** 지금까지 만든 외곽선 재질 (스타일 'off' 때 한꺼번에 숨긴다) */
export const outlineMaterials = new Set();
const outlineState = { visible: true };
/** 외곽선 재질을 모두 켜고 끈다 (메시 visible 은 섬폰 설정 몫이라 건드리지 않는다) */
export function setOutlinesVisible(v) {
  outlineState.visible = !!v;
  for (const m of outlineMaterials) m.visible = outlineState.visible;
}

/**
 * 뒤집은 껍데기 외곽선 재질. width 는 모델 단위(타일 1칸 = 1).
 * base: 바탕색 (외곽선 'subtle' 모드에서 이 색을 어둡게 해서 쓴다. 없으면 꼭짓점 색(vertexColors), 그것도 없으면 look.uOutlineFallback)
 * wind: 바람 따라 흔들리기, styleAttr: 합친 메시의 aStyle 로 바람 (툰 재질과 같은 모양으로 흔들리게)
 */
export function outlineMaterial(width = 0.01, { color = OUTLINE_COLOR, bend = true, base = null, wind = false, styleAttr = false, fade = NO_FADE } = {}) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const uOutline = { value: width };
  const uBase = base ? { value: new THREE.Color(base) } : null;
  m.userData.uOutline = uOutline;
  if (uBase) m.userData.uOutlineBase = uBase;
  const o = { bend, wind, attr: styleAttr };
  m.onBeforeCompile = sh => patch(sh, { ...o, outline: uOutline, base: uBase, fade });
  m.customProgramCacheKey = () => keyOf('outline', o);
  m.visible = outlineState.visible;
  if (styleAttr) m.defaultAttributeValues = { ...m.defaultAttributeValues, aStyle: [0] };
  fadeDefaults(m);
  m.userData.fade = fade;
  outlineMaterials.add(m);
  return m;
}

const DEFAULT_NO_OUTLINE = ['eye', 'eyeHighlight', 'blush', 'marking', 'innerEar', 'glasses', 'glow', 'flame', 'flameCore', 'crack', 'paper',
  'waterLight', 'center', 'petalDark', 'rockDark', 'shellRib', 'flower', 'grassDark', 'pebble', 'window'];
const DEFAULT_FLAT = ['eye', 'eyeHighlight', 'blush'];

// ── 캐릭터 합치기 ──
// 캐릭터 glTF 는 메시 하나에 재질(부품)이 7~12개라 three 가 부품마다 SkinnedMesh(+ 뼈대 객체)를 만든다 → 한 명이 몸·외곽선·그림자로 20~30번 그린다.
// 같은 뼈대의 부품을 꼭짓점 색(color) + 스타일 번호(aStyle: 부리·코·껍데기 하이라이트)로 한 덩어리로 굳혀 [툰 · 평면(눈·볼) · 외곽선] 세 메시로 줄인다.
// 굳힌 모양(위치·법선·뼈 번호·무게·aStyle)은 같은 모델끼리 나눠 쓰고, 색 속성은 setColor 를 부를 때만 따로 떼어 낸다.
const bakeCache = new WeakMap();       // 첫 부품 geometry → { 'toon'|'flat'|'outline' → 굳힌 판 }

/** 부품 목록 → 굳힌 판 { attrs, index, ranges: [{ name, start, count, color }] } */
function bakeParts(parts) {
  let nv = 0, ni = 0;
  for (const { geo } of parts) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4);
  const C = new Float32Array(nv * 3), ST = new Float32Array(nv);
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const ranges = [];
  let v0 = 0, i0 = 0;
  for (const { geo, name, color } of parts) {
    const a = geo.attributes, n = a.position.count, si = a.skinIndex, sw = a.skinWeight, cls = styleClass(name);
    for (let i = 0; i < n; i++) {
      const v = v0 + i;
      P[v * 3] = a.position.getX(i); P[v * 3 + 1] = a.position.getY(i); P[v * 3 + 2] = a.position.getZ(i);
      N[v * 3] = a.normal.getX(i); N[v * 3 + 1] = a.normal.getY(i); N[v * 3 + 2] = a.normal.getZ(i);
      SI[v * 4] = si.getX(i); SI[v * 4 + 1] = si.getY(i); SI[v * 4 + 2] = si.getZ(i); SI[v * 4 + 3] = si.getW(i);
      SW[v * 4] = sw.getX(i); SW[v * 4 + 1] = sw.getY(i); SW[v * 4 + 2] = sw.getZ(i); SW[v * 4 + 3] = sw.getW(i);
      C[v * 3] = color.r; C[v * 3 + 1] = color.g; C[v * 3 + 2] = color.b;
      ST[v] = cls;
    }
    const idx = geo.index;
    const m = idx ? idx.count : n;
    for (let k = 0; k < m; k++) I[i0 + k] = v0 + (idx ? idx.getX(k) : k);
    ranges.push({ name, start: v0, count: n, color: color.clone() });
    v0 += n; i0 += m;
  }
  return {
    attrs: {
      position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3),
      skinIndex: new THREE.Uint16BufferAttribute(SI, 4), skinWeight: new THREE.BufferAttribute(SW, 4),
      color: new THREE.BufferAttribute(C, 3), aStyle: new THREE.BufferAttribute(ST, 1),
    },
    index: new THREE.BufferAttribute(I, 1),
    ranges,
  };
}

/** 굳힌 판 → 이 캐릭터의 geometry (모양 속성은 나눠 쓴다) */
function geometryOf(baked) {
  const g = new THREE.BufferGeometry();
  for (const [k, v] of Object.entries(baked.attrs)) g.setAttribute(k, v);
  g.setIndex(baked.index);
  g.computeBoundingSphere();
  g.userData.ranges = baked.ranges;
  return g;
}

/**
 * 뼈대 메시들을 뼈대(같은 부모·같은 뼈)마다 합친다. 원래 부품 메시는 빼고 합친 메시를 같은 자리에 넣는다.
 * 돌려주는 값: [{ mesh, kind: 'toon'|'flat'|'outline' }]
 */
function mergeSkinned(meshes, { flatSet, noOutlineSet, width, bend, fade }) {
  const groups = new Map();
  for (const o of meshes) {
    // 같은 부모·같은 뼈를 쓰는 것끼리 (glTF 의 메시 하나 = 부모 하나라 보통 한 묶음)
    const key = `${o.parent.uuid}|${o.skeleton.bones[0]?.uuid}|${o.skeleton.bones.length}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  const out = [];
  for (const same of groups.values()) {
    const first = same[0];
    let baked = bakeCache.get(first.geometry);
    if (!baked) {
      const part = o => ({ geo: o.geometry, name: o.material.name, color: o.material.color });
      const toon = same.filter(o => !flatSet.has(o.material.name)), flat = same.filter(o => flatSet.has(o.material.name));
      const lined = same.filter(o => !noOutlineSet.has(o.material.name));
      baked = {
        toon: toon.length ? bakeParts(toon.map(part)) : null,
        flat: flat.length ? bakeParts(flat.map(part)) : null,
        outline: lined.length && width > 0 ? bakeParts(lined.map(part)) : null,
      };
      bakeCache.set(first.geometry, baked);
    }
    const mats = {
      toon: () => toonMaterial('#ffffff', { bend, name: 'character', character: true, styleAttr: true, fade }),
      flat: () => toonMaterial('#ffffff', { flat: true, bend, name: 'face', fade }),
      outline: () => outlineMaterial(width, { bend, styleAttr: true, fade }),
    };
    for (const kind of ['toon', 'flat', 'outline']) {
      if (!baked[kind]) continue;
      const m = mats[kind]();
      m.vertexColors = true;
      const mesh = new THREE.SkinnedMesh(geometryOf(baked[kind]), m);
      mesh.name = `${first.name}:${kind}`;
      mesh.bind(first.skeleton, first.bindMatrix);
      mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
      mesh.castShadow = kind === 'toon';          // 눈·볼은 몸에 붙어 있어 그림자 몫이 없다
      mesh.receiveShadow = kind !== 'outline';
      mesh.frustumCulled = false;                 // render 의 cull.js 가 쉰 자세 구로 다시 켠다
      if (kind === 'outline') mesh.userData.outline = true;
      first.parent.add(mesh);
      out.push({ mesh, kind });
    }
    for (const o of same) o.parent.remove(o);
  }
  return out;
}

/**
 * glTF 장면의 재질을 툰 재질로 바꾸고 외곽선을 붙인다.
 * 돌려주는 값: { materials: {재질이름: [재질...]}, outlines: [메시...], setColor(name, hex), setOutlineVisible(bool), fade, setFade(v) }
 * spec(편집기 스펙)을 넘기면 style.flat / style.outlineWidth 를 그대로 따른다.
 * 뼈대가 있는 메시(캐릭터)는 가장자리 빛을 더 세게 받는다.
 * merge: true 면 뼈대 메시(캐릭터)의 부품을 합친다 (위 '캐릭터 합치기'). materials 는 이름마다 합친 재질 하나, setColor 는 꼭짓점 색을 칠한다.
 * 가림 투명: 이 모델의 재질은 uniform 하나(fade)를 나눠 쓴다 → setFade(0~1) 로 통째로 디더. root.userData.toonFade 에도 둔다
 *   (world 의 가림 투명이 장면에서 찾아 카메라와 플레이어 사이면 비치게 한다. root.userData.occluder = false 면 빠진다).
 */
export function applyToonStyle(root, { spec = null, flat = [], noOutline = [], outlineWidth, bend = true, merge = false } = {}) {
  const flatSet = new Set([...DEFAULT_FLAT, ...flat, ...(spec?.style?.flat ?? [])]);
  const noOutlineSet = new Set([...DEFAULT_NO_OUTLINE, ...noOutline, ...(spec?.style?.noOutline ?? [])]);
  const width = outlineWidth ?? spec?.style?.outlineWidth ?? 0.006;
  const fade = { value: 0 };
  root.userData.toonFade = fade;
  const olCache = new Map();          // 재질 이름별 외곽선 재질 (바탕색 = 그 재질 색, 같은 모델 안에서 나눠 쓴다)
  const outlineFor = (name, base, wind) => {
    const key = `${name}|${base.getHexString()}|${wind}`;
    if (!olCache.has(key)) olCache.set(key, outlineMaterial(width, { bend, base, wind, fade }));
    return olCache.get(key);
  };
  const materials = {};
  let meshes = [];
  root.traverse(o => { if (o.isMesh && !o.userData.outline) meshes.push(o); });
  const merged = [];
  if (merge) {
    const skinned = meshes.filter(o => o.isSkinnedMesh && o.geometry.attributes.skinIndex && !o.geometry.morphAttributes.position && !Array.isArray(o.material));
    if (skinned.length) {
      merged.push(...mergeSkinned(skinned, { flatSet, noOutlineSet, width, bend, fade }));
      meshes = meshes.filter(o => !skinned.includes(o));
      for (const { mesh, kind } of merged) {
        if (kind === 'outline') continue;
        for (const r of mesh.geometry.userData.ranges) {
          const list = (materials[r.name] ||= []);
          if (!list.includes(mesh.material)) list.push(mesh.material);
        }
      }
    }
  }
  for (const o of meshes) {
    const src = o.material;
    const m = toonMaterial(src.color.clone(), { flat: flatSet.has(src.name), bend, name: src.name, character: !!o.isSkinnedMesh, fade });
    o.material = m;
    o.castShadow = true;
    o.receiveShadow = true;
    (materials[src.name] ||= []).push(m);
  }
  const outlines = [];
  for (const o of meshes) {
    if (noOutlineSet.has(o.material.name)) continue;
    const ol = outlineFor(o.material.name, o.material.color, !o.isSkinnedMesh && STYLE_NAMES.wind.has(o.material.name));
    let hull;
    if (o.isSkinnedMesh) {
      hull = new THREE.SkinnedMesh(o.geometry, ol);
      hull.bind(o.skeleton, o.bindMatrix);
      hull.position.copy(o.position); hull.quaternion.copy(o.quaternion); hull.scale.copy(o.scale);
      o.parent.add(hull);
    } else {
      hull = new THREE.Mesh(o.geometry, ol);
      o.add(hull);
    }
    hull.userData.outline = true;
    hull.userData.outlineOf = o.material.name;
    hull.castShadow = false;
    hull.frustumCulled = !o.isSkinnedMesh;
    outlines.push(hull);
  }
  for (const o of meshes) if (o.isSkinnedMesh) o.frustumCulled = false;
  for (const { mesh, kind } of merged) if (kind === 'outline') outlines.push(mesh);
  const outlineMats = [...olCache.values(), ...merged.filter(e => e.kind === 'outline').map(e => e.mesh.material)];
  const tmp = new THREE.Color();
  return {
    materials, outlines, outlineMaterial: outlineMats[0] ?? null, outlineMaterials: outlineMats, fade,
    setColor(name, hex) {
      // 합친 메시: 그 부품의 꼭짓점 색 (나눠 쓰던 색 속성은 이 캐릭터 것으로 떼어 낸다)
      if (merged.length) {
        tmp.set(hex);
        for (const { mesh } of merged) {
          const g = mesh.geometry, rs = g.userData.ranges.filter(r => r.name === name);
          if (!rs.length) continue;
          if (!g.userData.ownColor) { g.setAttribute('color', g.attributes.color.clone()); g.userData.ownColor = true; }
          const col = g.attributes.color;
          for (const r of rs) for (let i = r.start; i < r.start + r.count; i++) col.setXYZ(i, tmp.r, tmp.g, tmp.b);
          col.needsUpdate = true;
        }
      }
      for (const m of materials[name] ?? []) if (!m.vertexColors) m.color.set(hex);
      // 외곽선 바탕색도 따라간다
      for (const h of outlines) if (h.userData.outlineOf === name) h.material.userData.uOutlineBase?.value.set(hex);
    },
    setOutlineVisible(v) { outlines.forEach(h => { h.visible = v; }); },
    /** 가림 투명 0~1 (이 모델 통째로 디더) */
    setFade(v) { fade.value = Math.max(0, Math.min(1, v)); },
  };
}
