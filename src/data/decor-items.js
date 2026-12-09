// 9차 섬 꾸미기 야외 가구 (검수 보드 wave9 D86-A): FU-47–50. items.js 는 이 파일을 붙이기만 한다 (event-items.js 와 같은 방식).
// 밖(섬)에 놓을 수 있는 가구 = 아이템 outdoor: true — 새 넷 + 지금 가구 중 밖에 어울리는 것(OUTDOOR). 놓기는 src/gameplay/decor/.

import { FURNITURE_SETS as F, furnRows } from './tables.js';

/** 가구 표(FURN)와 같은 모양 + 보드 ID: [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처, 보드 ID] — 표 assets/data/furniture-sets.json decor */
export const DECOR_FURN = furnRows('decor');

/**
 * 10차 M10-P5 (보드 wave10 D98-A) 새 주민 셋이 좋아하는 가구 FU-51–53 — DECOR_FURN 과 같은 줄 모양 (표 furniture-sets.json favor).
 * 상점 가구 후보(source 'shop') + 주민 선물·답례 (주민 파일 gifts·좋아하는 것에 이 id 를 넣는다). 별 망원경만 밖에도 놓는다.
 */
export const FAVOR_FURN = furnRows('favor');

/** 섬에도 놓을 수 있는 가구: 지금 가구 중 밖에 어울리는 것 (보드 wave9 RES 「실내 가구 다시 씀」, 표 outdoor) + 표 줄에 outdoor: true 인 것 (야외 가구 넷 · 별 망원경) */
export const OUTDOOR = new Set([...(F.outdoor ?? []), ...Object.values(F).filter(Array.isArray).flat().filter(r => r?.outdoor).map(r => r.slug)]);
