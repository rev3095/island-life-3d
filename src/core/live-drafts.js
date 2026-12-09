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

/** 컬렉션 전체 (예: 'drafts') → [{ id, ...data }] 또는 null */
export async function liveCol(col) {
  try {
    const d = await db();
    if (!d) return null;
    return await Promise.race([new Promise(res => {
      let un = null, done = false;
      const end = v => { if (done) return; done = true; try { un?.(); } catch {} res(v); };
      un = d.collection(col).onSnapshot(qs => end(qs.docs.map(x => ({ id: x.id, ...x.data() }))), () => end(null));
      if (done) try { un?.(); } catch {}
    }), late(WAIT)]);
  } catch { return null; }
}

/** 게임 안 편집기 화면이면 true — 편집기는 파일 그대로를 기준으로 고친 칸을 셈하므로 저장본을 얹지 않는다 */
export const inEditor = () => !!globalThis.__storyEmbed;

// 편집기 「주민」 탭 초안(talk/<slug>.changes, 경로 → 값)을 주민 파일에 얹기 — tools/edits.mjs applyChanges 와 같은 규칙
// (배열 줄은 이름표 slug·kind·result 로, 없으면 번호 · 값 {$delete:true} = 칸 지우기 · 줄 경로에 null = 줄 빼기).
// 게임 묶음(src/)에 tools/ 를 넣지 않으려고 따로 둔다 — 같은지는 tests/live-drafts.test.mjs 가 본다.
const ROW_KEYS = ['slug', 'kind', 'result'];
const rowKey = r => (r && typeof r === 'object' && !Array.isArray(r) ? ROW_KEYS.find(k => typeof r[k] === 'string') ?? null : null);
const isDel = v => !!v && typeof v === 'object' && v.$delete === true;
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
export const EDITABLE = ['name', 'traits', 'color', 'pace', 'schedule', 'roam', 'gifts', 'requests', 'emote', 'lines', 'linesOff'];

export function applyEdits(root, changes) {
  const out = copy(root);
  for (const [path, raw] of Object.entries(changes ?? {})) {
    const segs = String(path).split('/').filter(Boolean);
    if (!segs.length) continue;
    let parent = null, key = null, cur = out, missingRow = null, broken = false;
    for (const s of segs) {
      if (cur == null || typeof cur !== 'object') { broken = true; break; }
      parent = cur;
      if (Array.isArray(cur)) {
        const k = rowKey(cur[0]) && cur.every(r => rowKey(r) === rowKey(cur[0])) ? rowKey(cur[0]) : null;
        key = k ? cur.findIndex(r => r[k] === s) : /^\d+$/.test(s) ? Number(s) : -1;
        if (k && key < 0) { missingRow = { k, s }; cur = undefined; break; }
        if (key < 0) { broken = true; break; }
      } else key = s;
      cur = parent[key];
    }
    if (broken || !parent) continue;
    if (missingRow) {
      if (segs[segs.length - 1] !== missingRow.s || raw === null || isDel(raw)) continue;
      if (raw && typeof raw === 'object' && raw[missingRow.k] === missingRow.s) parent.push(copy(raw));
      continue;
    }
    if (Array.isArray(parent) && rowKey(cur) && (raw === null || isDel(raw))) { parent.splice(key, 1); continue; }
    if (isDel(raw)) { if (!Array.isArray(parent)) delete parent[key]; continue; }
    parent[key] = copy(raw);
  }
  return out;
}

/** 주민 파일 하나 + 초안 → 얹은 파일 (편집기가 고칠 수 있는 칸만) */
export function applyTalk(file, draft) {
  const ch = {};
  for (const [p, v] of Object.entries(draft?.changes ?? {})) if (EDITABLE.includes(String(p).split('/')[0])) ch[p] = v;
  return Object.keys(ch).length ? applyEdits(file, ch) : file;
}
