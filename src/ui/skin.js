// UI 부품 걸기 (ui-parts): assets/ui/ 의 theme·strings·images·layout 을 읽어 화면에 건다.
// 파일이 없거나 깨져도 조용히 넘어간다 → ui.css 기본값과 코드 기본 글 = 지금 모습.
// 순수 계산은 parts.js (편집기·반영 도구·테스트와 같이 씀), 여기는 DOM 에 거는 것만.
import { UI_FILES, themeVars, themeWebFonts, googleFontsHref, imageFiles, layoutCss } from './parts.js';
import { setStrings } from './text.js';

const read = (ctx, path) => (ctx.assets?.loadJSON ? ctx.assets.loadJSON(path) : fetch(path).then(r => r.json())).catch(() => null);

/** 테마 → <html> 의 CSS 변수 (ui.css :root 위에 덮임). 이미 있는 글꼴은 다시 부르지 않는다 */
export function applyTheme(theme, doc = document) {
  const el = doc.documentElement;
  for (const [k, v] of Object.entries(themeVars(theme))) el.style.setProperty(k, v);
  const have = [...doc.querySelectorAll('link[href*="fonts.googleapis.com"]')].map(l => decodeURIComponent(l.href).replace(/\+/g, ' ')).join(' ');
  const want = themeWebFonts(theme).filter(n => !have.includes(`family=${n}`));
  const href = googleFontsHref(want);
  if (href) doc.head.append(Object.assign(doc.createElement('link'), { rel: 'stylesheet', href }));
}

/** 배치 겹치기 → <style data-pk-layout> 하나 (다시 부르면 바꿔 끼움) */
export function applyLayout(layout, doc = document) {
  let st = doc.querySelector('style[data-pk-layout]');
  const css = layoutCss(layout, '.pk-root');
  if (!css) { st?.remove(); return; }
  if (!st) { st = doc.createElement('style'); st.dataset.pkLayout = ''; doc.head.append(st); }
  st.textContent = css;
}

/** 틀 그림 (frame.*) → 9칸 늘이기(border-image). 그림이 없으면 아무것도 안 건다 */
const FRAME_SEL = { 'frame.bubble': '.pk-root .pk-bubble', 'frame.button': '.pk-root .pk-btn' };
async function applyFrames(ctx, images, files) {
  const rules = [];
  for (const [slot, sel] of Object.entries(FRAME_SEL)) {
    if (!files[slot]) continue;
    const url = (await ctx.assets?.url?.(files[slot]).catch(() => null)) ?? files[slot];
    const sl = images.slots[slot].slice ?? 24;
    rules.push(`${sel} { border: ${sl / 2}px solid transparent; border-image: url("${url}") ${sl} fill / ${sl / 2}px stretch; background: none; box-shadow: none; }`);
  }
  if (!rules.length) return;
  const st = document.createElement('style'); st.dataset.pkFrames = ''; st.textContent = rules.join('\n'); document.head.append(st);
}

/** 네 파일을 읽어 건다 → { theme, strings, images, layout, image(slot) } — image 는 assets 경로(없으면 null) */
export async function loadUiParts(ctx) {
  const [theme, strings, images, layout] = await Promise.all(Object.values(UI_FILES).map(p => read(ctx, p)));
  try { if (theme) applyTheme(theme); } catch (e) { console.warn('[ui] theme', e); }
  try { setStrings(strings ?? {}); } catch (e) { console.warn('[ui] strings', e); }
  try { if (layout) applyLayout(layout); } catch (e) { console.warn('[ui] layout', e); }
  const files = imageFiles(images);
  applyFrames(ctx, images, files).catch(e => console.warn('[ui] frames', e));
  return { theme, strings, images, layout, image: slot => files[slot] ?? null };
}
