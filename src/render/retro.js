// 레트로 필터 — 오래된 비디오테이프(VHS) 로 찍은 듯한 화면: 낮은 해상도로 그려 부드럽게 늘리고, 탁하고 살짝 누런 색 · 살아 움직이는 필름 노이즈 ·
// 옅은 주사선 · 위에서 아래로 흘러가는 트래킹 줄 · 가장자리 색 번짐과 그늘을 덮는다.
// 판은 페이지 맨 위에 덮여서 3D 화면뿐 아니라 HUD·창·팝업·대화·이모티콘·나레이션까지 **모든 것**이 같은 필터를 받는다 (절대 규칙: 필터 밖에 뜨는 화면 요소를 두지 않는다).
// 셰이더 패스를 쓰지 않아 모든 사양에서 같게 보이고, 그리는 화소가 줄어 오히려 가볍다. 그림은 CSS 그라데이션과 캔버스로 만든 래스터 무늬만 쓴다.
// 설정: state.settings.retro (켜기/끄기, 없으면 켬) · state.settings.retroAmount (강도 0~1, 없으면 RETRO_DEFAULT) — 섬폰 ⚙️ 설정 · 타이틀 설정.

/** 강도 기본값 */
export const RETRO_DEFAULT = 0.6;
/** 강도 0 / 1 일 때 그리는 세로 줄 수 */
export const RETRO_LINES = [720, 400];

const clamp01 = v => Math.min(1, Math.max(0, v));
const mix = (a, b, k) => a + (b - a) * k;

/** 설정 값 → 켜짐 (없으면 켬) */
export const retroOn = settings => settings?.retro !== false;
/** 설정 값 → 강도 0~1 */
export const retroAmount = settings => { const v = Number(settings?.retroAmount); return Number.isFinite(v) ? clamp01(v) : RETRO_DEFAULT; };
/** 강도 → 그릴 세로 줄 수 */
export const retroLines = k => Math.round(mix(RETRO_LINES[0], RETRO_LINES[1], clamp01(k)));

/** 레트로일 때 화소 배율: 사양이 정한 배율(base)을 넘지 않게, 세로가 retroLines(k) 줄쯤 되게 */
export function retroRatio(base, h, k = RETRO_DEFAULT) {
  if (!(h > 0)) return base;
  return Math.max(0.2, Math.min(base, Math.round(retroLines(k) / h * 1000) / 1000));
}

/** 강도 → 화면 값 (순수 — 테스트·편집기에서도 쓴다) */
export function retroLook(k) {
  k = clamp01(k);
  return {
    filter: `saturate(${mix(1, 0.62, k).toFixed(2)}) contrast(${mix(1, 1.14, k).toFixed(2)}) sepia(${mix(0, 0.2, k).toFixed(2)}) blur(${mix(0.15, 0.75, k).toFixed(2)}px)`,
    grain: mix(0.03, 0.13, k),        // 필름 노이즈 진하기
    scan: mix(0.03, 0.16, k),        // 주사선 진하기
    vignette: mix(0.15, 0.55, k),    // 가장자리 그늘
    fringe: mix(0.01, 0.07, k),      // 가장자리 색 번짐 (빨강·파랑)
    band: mix(0.15, 0.9, k),         // 트래킹 줄
  };
}

/** 캔버스 위(페이지 맨 위)에 덮는 판. set(on, h, k, calm) 으로 켜고 끄고 강도를 맞춘다. calm = 흔들림 줄이기 (노이즈·트래킹 줄을 멈춘다) */
export function createRetroOverlay(canvas) {
  if (typeof document === 'undefined' || !canvas?.parentNode) return { set() {} };
  const div = css => { const d = document.createElement('div'); d.style.cssText = `position:absolute;inset:0;${css}`; return d; };
  const el = div('');
  el.className = 'pk-retro';
  el.setAttribute('aria-hidden', 'true');
  el.hidden = true;
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden;';
  const backdrop = typeof CSS !== 'undefined' && (CSS.supports?.('backdrop-filter', 'blur(1px)') || CSS.supports?.('-webkit-backdrop-filter', 'blur(1px)'));
  const setBackdrop = (node, f) => { node.style.backdropFilter = f; node.style.webkitBackdropFilter = f; };

  // 필름 노이즈: 작은 캔버스에 흑백 잡음을 찍어 화면 가득 늘린다 (1초에 12번 새로)
  const grain = document.createElement('canvas');
  grain.width = 480; grain.height = 270;
  grain.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:overlay;';
  const gctx = grain.getContext('2d');
  const noise = gctx?.createImageData(grain.width, grain.height);
  const drawGrain = () => {
    if (!noise) return;
    const d = noise.data;
    for (let i = 0; i < d.length; i += 4) { const v = (Math.random() * 256) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    gctx.putImageData(noise, 0, 0);
  };
  const lines = div('');
  const fringe = div('mix-blend-mode:screen;');
  // 트래킹 줄: 화면을 가로지르는 띠가 위에서 아래로 흘러간다 — 띠 안은 살짝 밝고 뿌옇다
  const band = document.createElement('div');
  band.style.cssText = 'position:absolute;left:0;right:0;top:0;height:9vh;background:linear-gradient(to bottom, rgba(255,255,255,0), rgba(255,255,255,0.07) 35%, rgba(255,255,255,0.16) 50%, rgba(255,255,255,0.05) 62%, rgba(255,255,255,0));';
  if (backdrop) setBackdrop(band, 'blur(1.6px) brightness(1.08)');
  el.append(grain, fringe, band, lines);
  document.body.append(el);
  // 나중에 body 끝에 붙는 창(앨범·저장 옮기기 등)보다 늘 위에 있게 맨 끝으로 다시 옮긴다
  try { new MutationObserver(() => { if (document.body.lastElementChild !== el) document.body.append(el); }).observe(document.body, { childList: true }); } catch { /* z-index 만으로 */ }

  let timer = 0, bandAnim = null;
  const stop = () => { if (timer) { clearInterval(timer); timer = 0; } bandAnim?.cancel(); bandAnim = null; };
  return {
    el,
    set(on, h = globalThis.innerHeight ?? 720, k = RETRO_DEFAULT, calm = false) {
      el.hidden = !on;
      stop();
      if (!on) { canvas.style.filter = ''; return; }
      const L = retroLook(k);
      // 뒤에 있는 모든 것(3D·UI)에 색·살짝 흐림을 한 번에 — 못 쓰는 브라우저는 캔버스에만 색 필터
      if (backdrop) { setBackdrop(el, L.filter); canvas.style.filter = ''; }
      else canvas.style.filter = L.filter;
      grain.style.opacity = L.grain.toFixed(3);
      drawGrain();
      const px = Math.max(1, h / retroLines(k));       // 레트로 화소 하나의 화면 크기
      const period = Math.max(2, Math.round(px * 2)), half = Math.max(1, Math.floor(period / 2));
      lines.style.background = `repeating-linear-gradient(to bottom, rgba(8,10,24,${L.scan.toFixed(3)}) 0 ${half}px, rgba(0,0,0,0) ${half}px ${period}px), radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(6,6,18,${L.vignette.toFixed(3)}) 100%)`;
      fringe.style.background = `linear-gradient(to right, rgba(255,40,70,${L.fringe.toFixed(3)}), rgba(0,0,0,0) 18%, rgba(0,0,0,0) 82%, rgba(40,120,255,${L.fringe.toFixed(3)}))`;
      band.style.opacity = L.band.toFixed(2);
      band.style.display = calm ? 'none' : '';
      if (calm) return;
      timer = setInterval(() => { if (!document.hidden) drawGrain(); }, 83);
      try { bandAnim = band.animate([{ transform: 'translateY(-12vh)' }, { transform: 'translateY(112vh)' }], { duration: 6500, iterations: Infinity, easing: 'linear' }); } catch { band.style.display = 'none'; }
    },
  };
}
