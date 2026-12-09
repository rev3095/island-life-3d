// M15 「주민과 더 가깝게」 추억 액자 (FU-71 탁상 · FU-72 벽): 섬폰 「📷 앨범」에서 사진 하나를 골라 도토리를 내고 만든다 (ui/album.js FRAMES).
// 가방 칸 변형 = '사진<사진 id>' (집에 놓으면 그 사진이 액자에 걸린다). 상점·나무 흔들기 가구에는 안 섞인다 (출처 'album').
// items.js 는 이 파일을 붙이기만 한다 (night-items.js 와 같은 방식). 가구 code 는 순번이 아니라 보드 ID.

import { furnRows } from './tables.js';

/** 가구 표(FURN)와 같은 모양 + 보드 ID: [slug, 이름, 칸, 얻는 법, emoji, 값, 살 값, 출처, 보드 ID] */
export const ALBUM_FURN = furnRows('album');   // 표 assets/data/furniture-sets.json album

// ---- M19-P2 주민 사연 ② 답례 가구 (16차 보드 wave16 D201-A): FU-105–108 — 주는 곳은 town/talk.js createBondStories (답례 표 town/bond.js BOND_STORY).
// 게시 파일 수 한도(255) 때문에 새 모듈을 만들지 않고 여기에 둔다 (줄 값은 furniture-sets.json). 출처 'story' (상점·나무 흔들기 가구에 안 섞인다).
export const STORY_FURN = furnRows('story');   // 표 furniture-sets.json story
export const STORY_FURN_IDS = STORY_FURN.map(([slug]) => `furn.${slug}`);

// ---- 주민만의 선물 (fest-bond-gifts): 친밀도 단계마다 그 주민이 다음 날 처음 말 걸 때 하나씩 준다 (town/keepsake.js KEEPSAKE).
// 친구 30 · 단짝 60 = 이미 있는 가구의 그 주민 색 변형, 절친 90 = 주민마다 새 가구 FU-113–124 (모델 assets/blender/keepsake_furniture.py).
// 출처 'keepsake' (상점·나무 흔들기 가구에 안 섞인다).
export const KEEPSAKE_FURN = furnRows('keepsake');   // 표 furniture-sets.json keepsake
export const KEEPSAKE_FURN_IDS = KEEPSAKE_FURN.map(([slug]) => `furn.${slug}`);
