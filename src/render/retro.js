// 레트로 필터 (2000년대 초 거치형 게임기 느낌): 세로 448줄로 낮게 그려 부드럽게 늘리고, 그 위에 주사선 · 디더 무늬 · 살짝 진한 색 · 가장자리 그늘을 덮는다.
// 셰이더를 쓰지 않아 모든 사양에서 같게 보이고, 그리는 화소가 줄어 오히려 가볍다. 그림은 CSS 그라데이션과 캔버스로 만든 래스터 무늬만 쓴다.
// 설정 state.settings.retro (없으면 켬) — 섬폰 ⚙️ 설정 · 타이틀 설정의 「레트로 필터」.

/** 레트로로 그릴 세로 줄 수 */
export const RETRO_LINES = 448;

/** 레트로일 때 화소 배율: 사양이 정한 배율(base)을 넘지 않게, 세로가 RETRO_LINES 줄쯤 되게 */
export function retroRatio(base, h, lines = RETRO_LINES) {
  if (!(h > 0)) return base;
  return Math.max(0.2, Math.min(base, Math.round(lines / h * 1000) / 1000));
}

/** 설정 값 → 켜짐 (없으면 켬) */
export const retroOn = settings => settings?.retro !== false;

// 4×4 베이어 디더 무늬 (0~15)
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** 캔버스 위에 덮는 판. set(on, h) 로 켜고 끄고, 화면 높이에 맞춰 무늬 크기를 맞춘다 */
export function createRetroOverlay(canvas) {
  if (typeof document === 'undefined' || !canvas?.parentNode) return { set() {} };
  const el = document.createElement('div');
  el.className = 'pk-retro';
  el.setAttribute('aria-hidden', 'true');
  el.hidden = true;
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;';
  const lines = document.createElement('div'), dither = document.createElement('div');
  lines.style.cssText = dither.style.cssText = 'position:absolute;inset:0;';
  dither.style.mixBlendMode = 'overlay';
  dither.style.opacity = '0.07';
  dither.style.imageRendering = 'pixelated';
  el.append(dither, lines);
  canvas.after(el);
  // 디더 무늬는 캔버스로 그려 blob 주소로 (게시본 CSP 가 data: 를 막는다)
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const g = c.getContext('2d'), img = g.createImageData(4, 4);
    BAYER.forEach((v, i) => { const k = Math.round(v / 15 * 255); img.data.set([k, k, k, 255], i * 4); });
    g.putImageData(img, 0, 0);
    c.toBlob(b => { if (b) dither.style.backgroundImage = `url(${URL.createObjectURL(b)})`; }, 'image/png');
  } catch { /* 무늬 없이 */ }
  return {
    el,
    set(on, h = globalThis.innerHeight ?? 720) {
      el.hidden = !on;
      canvas.style.filter = on ? 'contrast(1.06) saturate(1.16)' : '';
      canvas.style.imageRendering = '';            // 부드럽게 늘린다 (그 시절 화면처럼 살짝 뿌옇게)
      if (!on) return;
      const px = Math.max(1, h / RETRO_LINES);     // 레트로 화소 하나의 화면 크기
      dither.style.backgroundSize = `${(px * 4).toFixed(2)}px ${(px * 4).toFixed(2)}px`;
      const period = Math.max(2, Math.round(px * 2));
      lines.style.background = `repeating-linear-gradient(to bottom, rgba(10,14,40,0.13) 0 ${Math.max(1, Math.floor(period / 2))}px, rgba(0,0,0,0) ${Math.max(1, Math.floor(period / 2))}px ${period}px), radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(12,10,36,0.22) 100%)`;
    },
  };
}
