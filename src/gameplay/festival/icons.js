// 축제 부품 그림 (FP-01–05). 진행판 화면(UI-05)·알림이 쓴다.
// ui-mood: 예전 SVG 그림 대신 이모지 글자 — 아직 못 모은 부품은 흐린 실루엣(.is-empty, festival.css).
export const PART_ICONS = { 'FP-01': '🏮', 'FP-02': '🥁', 'FP-03': '🎏', 'FP-04': '🍲', 'FP-05': '🚩' };
/** 부품 그림 (got = 모았나 — 아직이면 흐린 실루엣). 이름은 예전 그대로 */
export const partSvg = (id, got = true, label = '') =>
  `<span class="fe-part${got ? '' : ' is-empty'}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${PART_ICONS[id] ?? '🎁'}</span>`;
