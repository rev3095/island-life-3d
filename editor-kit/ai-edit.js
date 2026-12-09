// 편집기 공용 「✨ AI로 고치기」 (ai-edit, 2026-12-10). 말로 부탁하면 고친 칸을 바로 편집기 초안(drafts)에 넣는다 — 반영은 지금처럼 채팅 "… 반영".
// 길 셋:
//   ① 바로 고치기 — 이 편집기 아티팩트의 Claude (window.claude.use('sample'), capabilities 에 sample) 에게 묻고 답을 바로 미리보기
//   ② 다른 AI 도구 — 「프롬프트 복사」 → ChatGPT·Gemini·Claude 앱 등 아무 AI 에 붙여넣고 → 그 답(JSON)을 「AI 답 붙여넣기」
//   ③ 손으로 — 같은 JSON 모양 { "changes": { "<경로>": 값 }, "note": "…" } 을 직접 붙여넣어도 된다
// 받은 답은 미리보기(경로 · 지금 → 새 값) → 「적용」 → 편집기 apply → 한 번 「되돌리기」.
// 순수 함수(buildPrompt · parseReply · clipJSON · setPath)는 node 테스트에서도 부른다 (tests/ai-edit.test.mjs).

export const REPLY_SHAPE = '{ "changes": { "<경로>": <새 값>, ... }, "note": "무엇을 왜 바꿨는지 한국어 한두 줄" }';

/** 큰 값을 프롬프트에 넣을 만큼만 (JSON 글, max 글자) */
export function clipJSON(v, max = 24000) {
  const s = JSON.stringify(v, null, 1);
  return s.length <= max ? s : `${s.slice(0, max)}\n… (길어서 ${s.length - max}자 생략 — 위에 보이는 칸만 고쳐 주세요)`;
}

/** 프롬프트 글: 편집기 이름 · 경로 규칙(guide) · 지금 값(context) · 부탁 */
export function buildPrompt({ editor, guide, context, request }) {
  return [
    `너는 웹 게임 「포근섬 이야기」의 ${editor} 값을 고치는 도우미야. 사용자의 부탁대로 값을 바꾸고, **JSON 하나만** 답해 (설명 글·코드 울타리 없이).`,
    '',
    '## 답 모양',
    REPLY_SHAPE,
    '- changes 의 키는 아래 「경로 규칙」을 따른 경로, 값은 그 칸의 새 값 (숫자·글·배열·객체 그대로). 배열 칸은 통째로 새 배열을 준다.',
    '- 부탁과 상관없는 칸은 넣지 않는다. 지금 값과 같은 칸도 넣지 않는다. 범위·이름 규칙을 지킨다.',
    '- 할 수 없는 부탁이면 changes 를 {} 로 두고 note 에 이유를 쓴다.',
    '',
    '## 경로 규칙',
    guide,
    '',
    `## 지금 값${context?.label ? ` — ${context.label}` : ''}`,
    clipJSON(context?.data ?? {}),
    '',
    '## 부탁',
    String(request ?? '').trim() || '(부탁 없음)',
  ].join('\n');
}

/** AI 답 글 → { changes, note }. 코드 울타리·앞뒤 말이 섞여도 첫 JSON 객체를 찾는다. 모양이 틀리면 Error(한국어) */
export function parseReply(text) {
  let s = String(text ?? '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('답에서 JSON 을 찾지 못했어요');
  let o;
  try { o = JSON.parse(s.slice(a, b + 1)); } catch (e) { throw new Error(`JSON 을 읽지 못했어요 (${e.message})`); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('답이 { changes, note } 모양이 아니에요');
  // { changes } 가 없고 경로처럼 생긴 키만 있으면 그 자체를 changes 로
  const changes = o.changes ?? (Object.keys(o).every(k => k.includes('/')) ? o : null);
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('changes 가 { "경로": 값 } 모양이 아니에요');
  for (const k of Object.keys(changes)) if (!/^[\w.-]+(\/[\w.-]+)*$/.test(k)) throw new Error(`경로 「${k}」 모양이 이상해요 (a/b/c 꼴)`);
  return { changes, note: typeof o.note === 'string' ? o.note : '' };
}

/** 'a/b/0/c' 경로로 객체 안 값 읽기 · 쓰기 (배열은 숫자 칸) — 스타일·스토리 편집기가 쓴다 */
export function getPath(obj, path) {
  return path.split('/').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
export function setPath(obj, path, value) {
  const ks = path.split('/'), last = ks.pop();
  let o = obj;
  for (const k of ks) {
    if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(k) ? [] : {};
    o = o[k];
  }
  if (value === null && !Array.isArray(o)) delete o[last]; else o[last] = value;
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = v => { const s = v === undefined ? '(없음)' : typeof v === 'object' ? JSON.stringify(v) : String(v); return s.length > 90 ? `${s.slice(0, 88)}…` : s; };

let samplePromise = null;
/** 이 아티팩트의 Claude (capabilities 에 sample 이 없거나 로컬이면 null) */
export function getSample() {
  samplePromise ??= (async () => {
    try { if (window.claude?.use) return await Promise.race([window.claude.use('sample'), new Promise(r => setTimeout(() => r(null), 4000))]); } catch {}
    return null;
  })();
  return samplePromise;
}

/**
 * host 안에 「✨ AI로 고치기」 상자를 만든다.
 * opts = {
 *   editor: '요소 편집기', guide: 경로 규칙 글, examples?: ['진열 받침을 왼쪽으로 한 칸' …],
 *   context(): { label, data }   — 지금 보고 있는 곳의 값 (프롬프트에 넣음)
 *   get(path): 지금 값            — 미리보기 「지금 → 새 값」
 *   check?(changes): [걸린 글]    — 적용 전 검사 (경로가 없는 칸 등). 걸리면 그 칸은 빼고 적용
 *   apply(changes): void          — 편집기 초안에 넣고 다시 그리기·저장
 *   save(): token · restore(token) — 되돌리기 한 번
 *   writable(): bool
 * }
 */
export function createAiEdit(host, opts) {
  const box = document.createElement('details');
  box.className = 'ai-edit';
  box.innerHTML = `<summary>✨ AI로 고치기 <span class="ai-sub">말로 부탁 → 바로 초안에</span></summary>
    <div class="ai-body">
      <textarea data-a="req" rows="3" placeholder="${esc(opts.examples?.length ? `예) ${opts.examples[0]}` : '예) 이 값을 조금 더 크게')}"></textarea>
      <div class="ai-row">
        <button type="button" class="btn primary tiny" data-a="ask">✨ 바로 고치기</button>
        <button type="button" class="btn ghost tiny" data-a="copy" title="ChatGPT·Gemini·Claude 앱 등 다른 AI 에 붙여넣을 프롬프트">📋 다른 AI 용 프롬프트 복사</button>
        <button type="button" class="btn ghost tiny" data-a="pasteOpen">📥 AI 답 붙여넣기</button>
      </div>
      <div data-a="paste" hidden><textarea data-a="ans" rows="4" placeholder='AI 가 준 답 전체를 붙여넣으세요 — { "changes": { … }, "note": "…" }'></textarea>
        <div class="ai-row"><button type="button" class="btn tiny" data-a="read">답 읽기</button></div></div>
      <textarea data-a="prompt" rows="5" readonly hidden aria-label="복사할 프롬프트"></textarea>
      <div data-a="out" class="ai-out" aria-live="polite"></div>
    </div>`;
  host.append(box);
  const q = k => box.querySelector(`[data-a="${k}"]`);
  let pending = null, undoTok = null;
  getSample().then(sm => { if (!sm) { q('ask').disabled = true; q('ask').title = '이 링크에는 편집기 안 Claude(sample)가 없어요 — 「다른 AI 용 프롬프트 복사」를 써 주세요'; } });

  const say = (html, cls = '') => { q('out').innerHTML = `<p class="small ${cls}">${html}</p>`; };
  const prompt = () => buildPrompt({ editor: opts.editor, guide: opts.guide, context: opts.context(), request: q('req').value });

  function preview(reply, from) {
    const errs = opts.check?.(reply.changes) ?? [];
    const keys = Object.keys(reply.changes);
    pending = reply;
    if (!keys.length) { say(`바꿀 칸이 없대요${reply.note ? ` — ${esc(reply.note)}` : ''}.`); pending = null; return; }
    q('out').innerHTML = `<p class="small"><b>${esc(from)}</b>${reply.note ? ` — ${esc(reply.note)}` : ''}</p>
      <ul class="ai-list">${keys.map(k => `<li><code>${esc(k)}</code><br><span class="muted">${esc(short(opts.get(k)))}</span> → <b>${esc(short(reply.changes[k]))}</b></li>`).join('')}</ul>
      ${errs.length ? `<ul class="ai-bad">${errs.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="small muted">걸린 칸은 빼고 적용해요.</p>` : ''}
      <div class="ai-row"><button type="button" class="btn primary tiny" data-a="apply" ${opts.writable?.() === false ? 'disabled title="보기 전용이에요"' : ''}>적용 (${keys.length - errs.length}칸)</button><button type="button" class="btn ghost tiny" data-a="drop">버리기</button></div>`;
  }
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'ask') {
      if (!q('req').value.trim()) { say('무엇을 바꿀지 먼저 적어 주세요.', 'warn'); return; }
      const sm = await getSample();
      if (!sm) return;
      q('ask').disabled = true; say('Claude 에게 묻는 중…');
      try {
        const r = await sm(prompt(), { cache: false });
        preview(parseReply(r?.text ?? r), '편집기 Claude 의 답');
      } catch (err) { say(`못 고쳤어요: ${esc(err?.message ?? err)}`, 'warn'); } finally { q('ask').disabled = false; }
    }
    if (a === 'copy') {
      const text = prompt(), ta = q('prompt');
      ta.value = text; ta.hidden = false;
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch { ta.select(); try { ok = document.execCommand('copy'); } catch {} }
      say(ok ? '복사했어요 — 다른 AI 에 붙여넣고, 받은 답을 「📥 AI 답 붙여넣기」에 넣어 주세요.' : '복사가 막혀 있어요 — 아래 글을 직접 골라 복사해 주세요.');
      q('paste').hidden = false;
    }
    if (a === 'pasteOpen') { q('paste').hidden = !q('paste').hidden; if (!q('paste').hidden) q('ans').focus(); }
    if (a === 'read') { try { preview(parseReply(q('ans').value), '붙여넣은 답'); } catch (err) { say(esc(err.message), 'warn'); } }
    if (a === 'drop') { pending = null; q('out').innerHTML = ''; }
    if (a === 'apply' && pending) {
      const bad = new Set((opts.check?.(pending.changes) ?? []).map(t => t.split(':')[0]));
      const ok = Object.fromEntries(Object.entries(pending.changes).filter(([k]) => !bad.has(k)));
      undoTok = opts.save();
      try { opts.apply(ok); } catch (err) { opts.restore(undoTok); undoTok = null; say(`적용하지 못했어요: ${esc(err?.message ?? err)}`, 'warn'); return; }
      pending = null; q('ans').value = '';
      q('out').innerHTML = `<p class="small">✓ ${Object.keys(ok).length}칸을 초안에 넣었어요. 반영은 채팅으로 해 주세요.</p><div class="ai-row"><button type="button" class="btn ghost tiny" data-a="undo">↶ 되돌리기</button></div>`;
    }
    if (a === 'undo' && undoTok) { opts.restore(undoTok); undoTok = null; say('되돌렸어요.'); }
  });
  return { open() { box.open = true; q('req').focus(); }, element: box };
}

/** 상자 모양 (편집기마다 한 번 <style> 로 넣음 — 각 편집기의 --ink·--line 등이 있으면 따른다) */
export const AI_EDIT_CSS = `
.ai-edit { border: 1.5px dashed var(--line, #D8CDBA); border-radius: 12px; padding: 6px 10px; margin: 8px 0; background: var(--card, #FFFDF8); }
.ai-edit summary { cursor: pointer; font-weight: 700; }
.ai-edit .ai-sub { font-weight: 400; font-size: 12px; color: var(--muted, #8A8072); margin-left: 6px; }
.ai-edit textarea { width: 100%; box-sizing: border-box; margin: 6px 0; font: inherit; font-size: 13px; }
.ai-edit .ai-row { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0; }
.ai-edit .ai-list { margin: 4px 0; padding-left: 18px; font-size: 12px; max-height: 220px; overflow: auto; }
.ai-edit .ai-list code { font-size: 11px; }
.ai-edit .ai-bad { color: #B4532A; font-size: 12px; margin: 4px 0; padding-left: 18px; }
.ai-edit .warn { color: #B4532A; }
`;
export function injectAiEditCss(doc = document) {
  if (doc.getElementById('ai-edit-css')) return;
  const st = doc.createElement('style'); st.id = 'ai-edit-css'; st.textContent = AI_EDIT_CSS; doc.head.append(st);
}
