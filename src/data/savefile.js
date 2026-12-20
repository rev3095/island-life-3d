// PC 저장 파일 (day-archive): 쿠키·사이트 데이터를 지워도 잃지 않게 저장을 PC 의 .json 파일로 내보내고 불러온다.
// 파일 = { kind: 'pogeun-save-file', format: 1, app, v, savedAt, exportedAt, build, day, island, player, state } — 사람이 열어 봐도 무엇인지 알게 머리 칸을 앞에 둔다.
// 불러오기는 save.js parseSave 가 그대로 읽는다 (JSON 이 '{' 로 시작하면 저장 덩어리로 본다). 더 새 format 은 거절.
// 저장 글(POGEUN-SAVE …, ui/transfer.js)·아티팩트 db 백업도 같은 parseSave 로 읽는다.
import { SAVE_VERSION, saveInfo } from './save.js';

export const FILE_KIND = 'pogeun-save-file';
export const FILE_FORMAT = 1;

/** 지금 상태 → 파일 글 (JSON). day = 지금 일차 (모르면 null) */
export function makeSaveFile(state, { now = Date.now(), savedAt = null, build = null, day = null } = {}) {
  const info = saveInfo(state);
  return JSON.stringify({
    kind: FILE_KIND, format: FILE_FORMAT, app: '세렌디피티',
    v: SAVE_VERSION, savedAt, exportedAt: now, build,
    day: Number.isFinite(day) ? day : null,
    island: info.island, player: info.player,
    state,
  });
}

/** 파일 이름: 세렌디피티-저장-3일차.json (일차를 모르면 날짜). 예전 이름 세렌디피티-저장-….json 도 불러오기는 이름을 보지 않아 그대로 된다 */
export function saveFileName({ day = null, now = Date.now() } = {}) {
  if (Number.isFinite(day) && day > 0) return `세렌디피티-저장-${day}일차.json`;
  const d = new Date(now), p2 = n => String(n).padStart(2, '0');
  return `세렌디피티-저장-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.json`;
}

/**
 * 파일 글 미리 보기 → { ok: true, file: { day, format, exportedAt } } | { ok: false, reason }.
 * 저장 파일이 아니면(저장 글 등) ok + file null — 판정은 parseSave 에 맡긴다.
 */
export function peekSaveFile(text) {
  if (typeof text !== 'string') return { ok: false, reason: '파일이 비었어요.' };
  const t = text.replace(/^﻿/, '').trim();
  if (!t.startsWith('{')) return { ok: true, file: null };
  let raw;
  try { raw = JSON.parse(t); } catch { return { ok: false, reason: '저장 파일을 읽지 못했어요. 파일이 잘리지 않았는지 확인해 주세요.' }; }
  if (raw?.kind !== FILE_KIND) return { ok: true, file: null };
  if (!Number.isFinite(raw.format) || raw.format > FILE_FORMAT) return { ok: false, reason: '더 새 버전 게임에서 만든 저장 파일이에요. 게임을 새로 고친 뒤 다시 해 주세요.' };
  return { ok: true, file: { day: Number.isFinite(raw.day) ? raw.day : null, format: raw.format, exportedAt: Number.isFinite(raw.exportedAt) ? raw.exportedAt : null } };
}

/** 지금 섬과 불러올 저장을 견줘 확인 창에 덧붙일 경고 (없으면 '') */
export function compareWarn({ curDay = null, fileDay = null, curSavedAt = null, fileSavedAt = null } = {}) {
  if (Number.isFinite(curDay) && Number.isFinite(fileDay) && fileDay < curDay) return `지금 섬(${curDay}일차)보다 앞선 ${fileDay}일차 저장이에요. 그 뒤 한 일은 사라져요.`;
  if (Number.isFinite(curSavedAt) && Number.isFinite(fileSavedAt) && fileSavedAt < curSavedAt) return '지금 섬보다 먼저 저장한 파일이에요. 그 뒤 한 일은 사라져요.';
  return '';
}
