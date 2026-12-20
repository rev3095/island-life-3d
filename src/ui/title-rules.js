// 타이틀 화면의 순수 규칙 (DOM 없이 — tests/title.test.mjs). 화면은 ui/title.js, 끼우는 곳은 main.js.
// - 건너뛰기 판정: 개발·편집기 링크(?story= · #story · ?check/#check · ?date=/#date= · ?tl= · ?storyline= · ?demo/#demo · ?notitle/#notitle),
//   자동 플레이 봇·점검 도구(머리 없는 Chrome = navigator.webdriver), 「새 게임 · 불러오기 · 타이틀로」 뒤 다시 열 때 한 번(sessionStorage)
// - 단추 목록: 저장이 있으면 이어하기 · 새 게임 · 불러오기 · 설정 · 종료, 없으면 새 게임 · 불러오기 · 설정 · 종료
// - 저장 요약: 일차 · 섬 이름 · 내 이름 · 도토리 · 마지막 플레이

/** 게임 이름 · 섬 지명은 「세렌디피티 섬」 */
export const GAME_TITLE = '세렌디피티';
export const GAME_TITLE_EN = 'SERENDIPITY';
export const GAME_SUBTITLE = '우연히 닿은 여름 섬에서';

/** 다시 열 때 타이틀을 한 번 건너뛰는 표시 (sessionStorage 키) */
export const SKIP_ONCE_KEY = 'island:skip-title';

const hashHas = (hash, word) => new RegExp(`(?:^#|[#&?])${word}(?:[=&-]|$)`).test(hash ?? '');

/**
 * 타이틀을 건너뛸 까닭 → 글자 | null (null = 타이틀을 보인다).
 * loc = { search, hash }, webdriver = 자동화 브라우저(봇·점검), once = 다시 열기 한 번 표시, tlPreview = 스토리 편집기 「게임에서 보기」
 */
export function skipReason({ search = '', hash = '' } = {}, { webdriver = false, once = false, tlPreview = false } = {}) {
  let q;
  try { q = new URLSearchParams(search); } catch { q = new URLSearchParams(); }
  if (q.has('notitle') || hashHas(hash, 'notitle')) return 'notitle';
  if (q.has('demo') || hashHas(hash, 'demo')) return 'demo';            // 데모: 시작 화면 없이 바로 (core/demo.js)
  if (q.has('story') || /^#story(?:-|$)/.test(hash)) return 'story';    // 장면 미리 보기 · 게임 안 스토리 편집기
  if (q.has('tl') || q.has('storyline') || tlPreview) return 'storyline';
  if (q.has('check') || /^#check(?:$|[&?=])/.test(hash)) return 'check';   // 기기 점검 (render/check.js checkRequested 와 같은 판정)
  if (q.has('date') || hashHas(hash, 'date')) return 'date';            // 날짜 흉내 (core/preview.js)
  if (webdriver) return 'bot';                                          // 자동 플레이 봇 · check-*.mjs · perf-bench (머리 없는 Chrome)
  if (once) return 'once';                                              // 새 게임 · 불러오기 · 타이틀로 뒤 다시 연 그 한 번
  return null;
}

/** 이어할 섬이 있나: 이름을 정한 저장 (이름 정하기 전에 닫은 저장은 「새 게임」과 같다) */
export function hasProgress(state) {
  return typeof state?.player?.name === 'string' && state.player.name.trim() !== '';
}

/** 타이틀 단추 [{ id, label, icon, hint }] — 위에서 아래로 */
export function titleMenu({ hasSave = false, canSave = true } = {}) {
  return [
    hasSave && { id: 'continue', label: '이어하기', icon: '▶', hint: '마지막으로 저장한 섬으로 돌아가요' },
    { id: 'new', label: '새 게임', icon: '✦', hint: hasSave ? '지금 섬을 지우고 처음부터 시작해요' : '섬에 처음 도착해요' },
    { id: 'load', label: '불러오기', icon: '📂', hint: canSave ? 'PC 저장 파일·저장 코드로 섬을 불러와요' : '이 창에서는 저장·불러오기가 막혀 있어요' },
    { id: 'settings', label: '설정', icon: '⚙', hint: '소리·글자 크기·화면·그래픽 사양' },
    { id: 'quit', label: '종료', icon: '☾', hint: '저장하고 오늘은 여기까지' },
  ].filter(Boolean);
}

/** 목록 안에서 위아래로 (끝에서 반대 끝으로 돈다) */
export function moveIndex(n, i, delta) {
  if (!(n > 0)) return -1;
  const j = Number.isInteger(i) && i >= 0 ? i + delta : (delta < 0 ? n - 1 : 0);
  return ((j % n) + n) % n;
}

const p2 = n => String(n).padStart(2, '0');

/** 마지막 플레이 시각 → 「오늘 14:05」 · 「어제 21:30」 · 「12월 3일」 · 「2025년 12월 3일」 (모르면 '') */
export function lastPlayed(ms, nowMs = Date.now()) {
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms), n = new Date(nowMs);
  const day0 = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day0(n) - day0(d)) / 86400000);
  const hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  if (diff === 0) return `오늘 ${hm}`;
  if (diff === 1) return `어제 ${hm}`;
  if (d.getFullYear() === n.getFullYear()) return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 저장 요약 → { player, island, day, acorns, last } (state 는 지금 상태 · savedAt 은 마지막 저장 시각) */
export function saveSummary(state, { savedAt = null, now = Date.now() } = {}) {
  const days = state?.archive?.days;
  const day = Array.isArray(days) && Number.isFinite(days.at(-1)?.n) ? days.at(-1).n : null;
  return {
    player: typeof state?.player?.name === 'string' ? state.player.name : '',
    island: typeof state?.island?.name === 'string' ? state.island.name : '',
    day,
    acorns: Number.isFinite(state?.wallet?.acorns) ? state.wallet.acorns : 0,
    last: lastPlayed(savedAt, now),
  };
}

/** 저장 요약 한 줄 (불러오기 창 · 새 게임 확인 창): 「3일차 · 세렌디피티 섬 · 하늘 · 🌰 1,200 · 오늘 14:05」 */
export function summaryLine(s) {
  if (!s) return '';
  return [s.day ? `${s.day}일차` : '', s.island, s.player, `🌰 ${Number(s.acorns ?? 0).toLocaleString('ko-KR')}`, s.last].filter(Boolean).join(' · ');
}

/** 타이틀 카메라: t 초 뒤 자리 { x, y, z, lx, ly, lz } — 섬 가운데(cx, cz) 둘레를 천천히 돈다 */
export function orbitAt(t, { cx = 0, cz = 0, radius = 24, height = 13, speed = 0.035, start = 0.6 } = {}) {
  const a = start + t * speed;
  return { x: cx + Math.sin(a) * radius, y: height + Math.sin(t * 0.21) * 0.6, z: cz + Math.cos(a) * radius, lx: cx, ly: 1.2, lz: cz };
}
