// PC 저장 (day-archive): 섬폰 설정 「PC에 저장 / 파일에서 불러오기」 줄 묶음.
// 쿠키·사이트 데이터를 지우면 브라우저 저장(localStorage)이 사라지므로, 저장을 PC 의 .json 파일로 받아 두고 다시 불러온다.
//  · 받기: 게시본(claude.ai 아티팩트 iframe) = `claude.use('downloads')` 의 save() (게임 capabilities 에 downloads 선언됨, 보는 사람이 확인 창에서 허락)
//          로컬·웹사이트 = <a download>. downloads 가 null 이면(공개 링크로 온 바깥 사람 등) 아래 둘로 대신한다.
//  · 대체 ① 저장 코드 복사 (save.exportText — 저장 옮기기와 같은 글) ② 아티팩트 db 백업 `data/users/<내 id>/save-backup` (나만 읽는 칸)
//  · 불러오기: 파일 고르기(<input type=file>) → savefile.peekSaveFile(형식 버전) → parseSave(저장 버전·모양·확인 값) → 「덮어쓸까요?」 → importText → 다시 열기
//  · 알림: 며칠마다 「PC에 저장해 두세요」 (gameplay/archive 가 띄움, 여기서 끄고 켜기·간격)
import { h } from './dom.js';
import { button } from './panels.js';
import { gameInfo, copyText } from './report.js';
import { parseSave } from '../data/save.js';
import { makeSaveFile, saveFileName, peekSaveFile, compareWarn, FILE_KIND } from '../data/savefile.js';
import { infoText } from './transfer.js';

const MAX_FILE = 8 * 1024 * 1024;
const BACKUP_DOC = 'save-backup';
const WAIT = 10000;

const p2 = n => String(n).padStart(2, '0');
const when = ms => { const d = new Date(ms); return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const withTimeout = p => { let t; return Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => { t = setTimeout(() => r(null), WAIT); })]).finally(() => clearTimeout(t)); };

/** 파일 받기 길: 'local' (<a download>) | downloads 이름공간 | null (막힘) */
async function downloadsApi() {
  const claude = globalThis.claude;
  if (!claude?.use) return location.protocol === 'http:' || location.protocol === 'https:' ? 'local' : null;
  return withTimeout(claude.use('downloads'));
}

/** 아티팩트 db 의 내 백업 칸 → { get, put } | null (로그인 안 함·바깥 사람·로컬) */
let backupP = null;
function backupStore() {
  return (backupP ??= (async () => {
    const claude = globalThis.claude;
    if (!claude?.use) return null;
    const [db, user] = await Promise.all([withTimeout(claude.use('db')), withTimeout(claude.use('user'))]);
    if (!db || !user?.id) return null;
    const uid = await withTimeout(user.id());
    if (!uid) return null;
    const ref = db.collection(`data/users/${uid}`).doc(BACKUP_DOC);
    return {
      async get() { const s = await ref.get(); return s.exists ? s.data() : null; },
      async put(doc) { await ref.set(doc); },
    };
  })());
}

/**
 * 설정 화면에 넣을 줄들 → 요소 배열. opts.toast(글, 아이콘)
 */
export function pcSaveRows(ctx, { toast = () => {} } = {}) {
  const S = () => ctx.services;
  const save = S().data?.save;
  if (!save) return [];
  const archive = () => S().archive;
  const ui = () => S().ui;
  const dayN = () => archive()?.today?.()?.n ?? null;
  const result = h('p', { class: 'pk-muted pk-small', 'aria-live': 'polite' });
  const say = msg => { result.textContent = msg; };
  const last = h('p', { class: 'pk-muted pk-small' });
  const drawLast = () => {
    const b = archive()?.backup?.();
    last.textContent = b?.at ? `마지막 PC 저장: ${b.n ? `${b.n}일차 · ` : ''}${when(b.at)}` : '아직 PC에 저장한 적이 없어요. 쿠키·사이트 데이터를 지우면 섬이 처음으로 돌아가요.';
  };
  const marked = () => { archive()?.markBackup?.(Date.now()); drawLast(); };

  function fileText() {
    save.save();
    return makeSaveFile(ctx.state, { now: Date.now(), savedAt: save.lastSavedAt, build: gameInfo().build, day: dayN() });
  }

  // ----- PC에 저장 -----
  const saveBtn = button('💾 PC에 저장', { primary: true, onclick: async () => {
    const text = fileText();
    const name = saveFileName({ day: dayN() });
    const api = await downloadsApi();
    if (!api) { say('이 창에서는 파일 받기가 막혀 있어요. 「저장 코드 복사」나 「계정에 백업」을 써 주세요.'); copyBtn.focus(); return; }
    try {
      if (api === 'local') {
        const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } else {
        await api.save({ filename: name, data: text });
      }
      marked();
      say(`${name} 로 PC에 저장했어요. 쿠키를 지운 뒤엔 「파일에서 불러오기」로 되살려요.`);
      toast('PC에 저장했어요', '💾');
    } catch (e) {
      const code = e?.code;
      say(code === 'declined' ? '파일 받기를 그만뒀어요.'
        : code === 'rate_limited' ? '받기 창이 이미 열려 있어요. 잠시 뒤 다시 눌러 주세요.'
        : code === 'host_unavailable' ? '이 앱에서는 파일을 받을 수 없어요. 컴퓨터 브라우저에서 열거나 「저장 코드 복사」를 써 주세요.'
        : '파일로 받지 못했어요. 「저장 코드 복사」나 「계정에 백업」을 써 주세요.');
    }
  } });

  // ----- 저장 코드 복사 (대체 ①) -----
  const codeBox = h('textarea', { class: 'pk-transfer-text', readonly: true, rows: '4', hidden: true, 'aria-label': '저장 코드', style: { width: '100%', fontSize: '11px' } });
  const copyBtn = button('📋 저장 코드 복사', { onclick: async () => {
    const text = save.exportText({ build: gameInfo().build });
    codeBox.value = text;
    codeBox.hidden = false;
    const ok = await copyText(text, codeBox);
    if (ok) marked();
    say(ok ? '저장 코드를 복사했어요. 메모장에 붙여 .txt 로 남겨 두면 「파일에서 불러오기」로 되살릴 수 있어요.'
      : '복사가 막힌 창이에요. 아래 글 상자를 길게 눌러(또는 Ctrl+A, Ctrl+C) 복사해 주세요.');
  } });

  // ----- 계정에 백업 (대체 ②, 게시본만) -----
  const cloudBtn = button('☁️ 계정에 백업', { hidden: true, onclick: async () => {
    const store = await backupStore();
    if (!store) { say('지금은 계정 백업을 쓸 수 없어요.'); return; }
    cloudBtn.disabled = true;
    try {
      const text = fileText();
      await store.put({ kind: FILE_KIND, at: Date.now(), day: dayN(), text });
      marked();
      say('Claude 계정의 이 게임 저장소에 백업했어요 (나만 볼 수 있어요). 쿠키를 지워도 「계정에서 되살리기」로 돌아와요.');
      toast('계정에 백업했어요', '☁️');
    } catch { say('백업하지 못했어요. 「PC에 저장」이나 「저장 코드 복사」를 써 주세요.'); }
    cloudBtn.disabled = false;
  } });
  const restoreBtn = button('☁️ 계정에서 되살리기', { hidden: true, onclick: async () => {
    const store = await backupStore();
    let doc = null;
    try { doc = await store?.get(); } catch { doc = null; }
    if (!doc?.text) { say('계정에 백업해 둔 저장이 없어요.'); return; }
    await loadText(doc.text, '계정 백업');
  } });
  backupStore().then(s => { if (s) { cloudBtn.hidden = false; restoreBtn.hidden = false; } });

  // ----- 파일에서 불러오기 -----
  const fileInput = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', tabindex: '-1', 'aria-hidden': 'true', style: { position: 'absolute', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' } });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (!f) return;
    if (f.size > MAX_FILE) { say('파일이 너무 커요. 세렌디피티 저장 파일이 맞는지 확인해 주세요.'); return; }
    let text;
    try { text = await f.text(); } catch { say('파일을 읽지 못했어요.'); return; }
    await loadText(text, f.name);
  });
  const loadBtn = button('📂 파일에서 불러오기', { disabled: save.available === false, onclick: () => fileInput.click() });

  async function loadText(text, from) {
    const peek = peekSaveFile(text);
    if (!peek.ok) { say(`${peek.reason} 지금 섬은 그대로예요.`); return; }
    const parsed = parseSave(text);
    if (!parsed.ok) { say(`${parsed.reason} 지금 섬은 그대로예요.`); return; }
    const cur = archive()?.today?.();
    const fileDay = peek.file?.day ?? parsed.data.state?.archive?.days?.at?.(-1)?.n ?? null;
    const warn = compareWarn({ curDay: cur?.n ?? null, fileDay, curSavedAt: save.lastSavedAt, fileSavedAt: parsed.info.savedAt ?? parsed.info.exportedAt });
    const yes = await ui()?.confirm?.({
      title: '이 저장으로 덮어쓸까요?', icon: '📂',
      text: `${from}${fileDay ? ` · ${fileDay}일차` : ''}\n${infoText(parsed.info)}${warn ? `\n\n⚠️ ${warn}` : ''}\n\n지금 이 브라우저의 섬은 이 저장으로 바뀌고, 게임을 다시 열어요.\n(지금 저장은 사본으로 남겨 둬요)`,
      buttons: [{ label: '덮어쓰고 다시 열기', value: true, primary: true }, { label: '그만두기', value: false }],
      cancelValue: false,
    });
    if (!yes) { say('그만뒀어요. 지금 섬은 그대로예요.'); return; }
    const r = save.importText(text);
    if (!r.ok) { say(`${r.reason} 지금 섬은 그대로예요.`); return; }
    ctx.events?.emit('save:imported', { info: r.info, from: 'file' });
    say('불러왔어요! 게임을 다시 여는 중…');
    toast('저장을 불러왔어요. 다시 여는 중…', '📂');
    setTimeout(() => {
      try { location.reload(); } catch { /* 막힘 */ }
      setTimeout(() => say('불러왔어요. 페이지를 새로 고치면 이 저장으로 시작해요.'), 3000);
    }, 700);
  }

  // ----- 알림 -----
  const b = archive()?.backup?.();
  const remindId = 'pk-set-pcremind';
  const sw = h('button', { type: 'button', role: 'switch', class: 'pk-switch', 'aria-labelledby': remindId, 'aria-checked': String(b?.remind !== false), disabled: !archive() }, h('span', { class: 'pk-switch-knob' }));
  const every = h('select', { 'aria-label': '알림 간격', disabled: !archive() || b?.remind === false },
    ...[1, 3, 7].map(n => h('option', { value: String(n), selected: (b?.every ?? 3) === n }, `${n}일마다`)));
  sw.addEventListener('click', () => {
    const on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', String(on));
    every.disabled = !on;
    archive()?.setRemind?.(on);
    toast(on ? 'PC 저장 알림을 켰어요' : 'PC 저장 알림을 껐어요', '💾');
  });
  every.addEventListener('change', () => archive()?.setRemind?.(undefined, Number(every.value)));

  drawLast();
  return [
    h('h3', { class: 'pk-set-head' }, 'PC에 저장'),
    h('p', { class: 'pk-muted pk-small' }, '섬은 이 브라우저에 저장돼요. 쿠키·사이트 데이터를 지우면 사라지니, 가끔 PC에 파일로 받아 두세요.'),
    h('div', { class: 'pk-btn-row', style: { flexWrap: 'wrap' } }, saveBtn, loadBtn, fileInput),
    h('div', { class: 'pk-btn-row', style: { flexWrap: 'wrap' } }, copyBtn, cloudBtn, restoreBtn),
    codeBox, result, last,
    h('div', { class: 'pk-set-row' }, h('span', { id: remindId }, '며칠마다 PC 저장 알림'), every, sw),
  ];
}
