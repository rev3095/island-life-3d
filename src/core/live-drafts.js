// 게시본에서 스토리 편집기 저장본(db) 바로 읽기.
// 스토리 편집기가 게임 아티팩트 안(#story)에 있어 같은 저장소를 쓴다. 저장소 뿌리 규칙이 read:'admin' 이라
// 주인(편집 권한)만 읽히고, 다른 사람은 거절되거나 없음 → null → 게임은 파일 그대로.
// 로컬 개발 서버(window.claude 없음)는 늘 null — 로컬은 예전처럼 ?storyline=draft.
const WAIT = 3000;
const late = ms => new Promise(r => setTimeout(() => r(null), ms));

let dbP = null;
function db() {
  if (!globalThis.claude?.use) return Promise.resolve(null);
  return (dbP ??= Promise.race([globalThis.claude.use('db').catch(() => null), late(WAIT)]));
}

/** 문서 하나 (예: 'storyline/main') → 데이터 또는 null */
export async function liveDoc(path) {
  try {
    const d = await db();
    if (!d) return null;
    const s = await Promise.race([d.doc(path).get(), late(WAIT)]);
    if (!s) return null;
    const exists = typeof s.exists === 'function' ? s.exists() : s.exists;
    return exists ? s.data() : null;
  } catch { return null; }
}

/** 편집기 「🎮 게임에서 보기」 → 게임을 다시 열 때 한 번 틀 마일스톤 (sessionStorage) */
export function takePreviewId() {
  try { const id = sessionStorage.getItem('island-tl-preview'); if (id) sessionStorage.removeItem('island-tl-preview'); return id; } catch { return null; }
}
