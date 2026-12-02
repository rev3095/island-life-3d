// 스토리 편집기 「호감도 반응」 탭 — 주민마다 이모티콘 대화를 0~100 호감도 기준으로 직접 설계한다.
// 판단 모델: ① 지금 호감도가 든 구간(bands) → 인사·기쁠 때 대답·처음 닿을 때 큰 이모티콘
//            ② 보낸 이모티콘을 결정표(rules)에 위에서부터 대어 처음 맞는 줄 → 판정·대답·호감도 +N·몸짓
//            ③ 맞는 줄이 없으면 기본 판정 (좋아함 +2 · 싫어함 −2 · 오늘 원하는 것 +3, 읽는 법)
// 데이터는 주민 파일 emote.bond (festival/judge.js bandOf·ruleFor·bandCross·defaultBond 가 게임과 이 탭에서 똑같이 쓴다).
// 고친 것은 주민 탭과 같은 초안 talk/<slug> 에 저장된다 (words.js saveV) → 채팅 "스토리 반영".
// 이 탭의 이벤트는 여기서 멈춘다 (words.js 가 .wrap 전체에 건 입력 처리기와 섞이지 않게) — data-b* 속성만 쓴다.

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clone = o => structuredClone(o);
const canon = o => JSON.stringify(o ?? null);
const thumb = slug => `assets/renders/${slug}_thumb.png`;
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** 구간 색 (파스텔 — 잎·모래·바다·꽃) */
const BAND_COLORS = ['#F7E2BD', '#DCEFC2', '#BFE6D6', '#C8DDF6', '#F8CCD6', '#F2B5C4', '#E3D0F3', '#FFE7A3'];
const KIND_FACE = { retreat: '💦', awkward: '😅', puzzled: '🤔', okay: '🙂', happy: '😊', delight: '🤩' };
const SFX = [['acorn', '도토리 딸랑'], ['pickup', '줍기 뽁'], ['catch', '낚았다!'], ['fruit-drop', '툭'], ['bag-open', '가방 열기'], ['menu', '메뉴 톡'], ['shake', '흔들흔들'], ['fossil', '두근 (화석)']];
const FLAG_TEXT = { more: '이어 말해서 신났어요', 'want-more': '하나만 보내서 더 듣고 싶어 해요', 'too-many': '한꺼번에 너무 많았어요', 'greet-first': '인사를 먼저 기다려요',
  'wait-first': '기다려 주길 바라요', waited: '기다려 줘서 말문을 열었어요', food: '먹을 것이라 좋아해요', answer: '물어봐 줘서 힌트를 줬어요', rain: '비가 와서 기분이 좋아요',
  echo: '따라 해 줘서 아주 기뻐요', hint: '원하는 것을 다시 보여 줘요', rule: '결정표 줄이 정했어요' };

/**
 * api = { tk() → 편집기 자료 (words.js TK), vs(slug) → 주민 초안 { doc, draft, note }, save(st) → talk/<slug> 저장, writable() }
 */
export function createBondTab(api) {
  let sel = null, bandSel = 0, sim = null, pop = null, drag = null;
  const simCtx = { weather: 'clear', slot: 'afternoon' };   // 대화 시험 날씨·때 (다시 그려도 남게)
  const TK = () => api.tk();
  const J = () => TK().J;
  const st = () => api.vs(sel);
  const svg = (k, label = false) => TK().emo.svg(k, label);
  const ename = k => TK().emo.name(k);
  const villagers = () => TK().order.map(api.vs).filter(x => x.doc.role === 'villager' && x.doc.emote);
  const bondOf = s => s.draft.emote.bond ?? J().defaultBond(TK().R.TIERS);
  const changed = s => canon(s.draft.emote.bond) !== canon(s.doc.emote.bond);
  const rulesFor = () => ({ ...TK().talk, villagers: { [sel]: st().draft.emote } });
  const kindName = k => `${KIND_FACE[k] ?? ''} ${J().KIND_NAME[k] ?? k}`;
  const gestureName = g => (!g ? '주민 몸짓 그대로' : TK().Tr.GESTURES[g] ?? g);
  const colorOf = i => BAND_COLORS[i % BAND_COLORS.length];

  /** 고치기: bond 가 없으면 지금 보이는 처음 값으로 만든 뒤 고친다 */
  function mut(fn, { rerender = true } = {}) {
    const s = st();
    if (!s.draft.emote.bond) s.draft.emote.bond = clone(bondOf(s));
    fn(s.draft.emote.bond);
    tidy(s.draft.emote.bond);
    api.save(s);
    if (rerender) render();
  }
  function tidy(b) {
    b.bands.sort((x, y) => x.from - y.from);
    if (b.bands.length) b.bands[0].from = 0;
    bandSel = Math.max(0, Math.min(b.bands.length - 1, bandSel));
  }
  const newId = p => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 36).toString(36)}`;

  /* ================= 그리기 ================= */
  function render() {
    const host = $('pane-bond');
    if (!host || !TK()) return;
    const list = villagers();
    if (!list.some(x => x.doc.slug === sel)) sel = list[0]?.doc.slug;
    if (!sel) { host.innerHTML = '<div class="empty">이모티콘 대화를 하는 주민이 없어요.</div>'; return; }
    const s = st(), d = s.draft, b = bondOf(s);
    bandSel = Math.min(bandSel, b.bands.length - 1);
    if (!sim || sim.slug !== sel) resetSim(false);
    host.innerHTML = `
      <section class="bd-intro">
        <div class="bd-intro-text"><h2>호감도 반응 설계</h2>
          <p>주민은 말을 「판단」만 해요. 내가 보낸 이모티콘을 아래 순서대로 읽고, 처음 맞는 것대로 대답하고 호감도를 올려요. 칸을 고치면 왼쪽 <b>대화 시험</b>이 바로 같은 판정 코드로 움직여요.</p></div>
        <ol class="bd-flow" aria-label="판단 순서">
          <li><span class="bd-step">1</span><b>지금 호감도</b><small>0~100 중 어느 구간인지 → 인사 · 기쁠 때 대답</small></li>
          <li><span class="bd-step">2</span><b>결정표</b><small>위에서부터 읽어 처음 맞는 줄이 정해요</small></li>
          <li><span class="bd-step">3</span><b>기본 판정</b><small>맞는 줄이 없으면 좋아함 +2 · 싫어함 −2 · 원하는 것 +3</small></li>
        </ol>
      </section>
      <div class="bd-layout">
        <aside class="bd-side">
          <div class="box bd-pick"><h3>주민 고르기</h3><div class="bd-vlist">${list.map(x => `<button type="button" class="bd-vbtn" data-bv="${esc(x.doc.slug)}" aria-pressed="${x.doc.slug === sel}" style="--c:${esc(x.draft.color ?? '#F2B36B')}">
            <img src="${thumb(x.doc.slug)}" alt="" onerror="this.style.visibility='hidden'"><span>${esc(x.draft.name)}</span>${changed(x) ? '<i class="dot" title="반영 뒤 바뀜"></i>' : ''}</button>`).join('')}</div></div>
          ${simHTML()}
        </aside>
        <div class="bd-main">
          <div class="box bd-hero" style="--c:${esc(d.color ?? '#F2B36B')}">
            <img class="face" src="${thumb(d.slug)}" alt="" onerror="this.style.visibility='hidden'">
            <div class="bd-hero-text"><h2>${esc(d.name)} <span class="small muted">${esc(d.traits?.species ?? '')}</span></h2>
              <p class="small">${esc(d.traits?.personality ?? '')}</p>
              <p class="bd-likes small">좋아함 ${d.emote.likes.map(k => `<span class="bd-mini">${svg(k)}</span>`).join('')} <span class="muted">·</span> 싫어함 ${d.emote.dislikes.length ? d.emote.dislikes.map(k => `<span class="bd-mini">${svg(k)}</span>`).join('') : '<span class="muted">없음</span>'}
                <span class="muted">(주민 탭 「이모티콘」에서 고쳐요)</span></p></div>
            <span class="chip ${changed(s) ? 'changed' : ''}">${changed(s) ? '반영 뒤 바뀜' : s.doc.emote.bond ? '게임에 든 설계' : '아직 설계 없음 — 지금 게임과 같은 처음 값'}</span>
          </div>
          ${trackHTML(b)}
          ${bandHTML(b)}
          ${rulesHTML(b)}
          ${growthHTML(b)}
          <div class="box bd-foot">
            <p class="small">${changed(s) ? `<b>${esc(d.name)}</b>의 호감도 반응을 고쳤어요 — 바로 저장돼요. 게임에 넣으려면 맨 위 「반영 요청 표시」 뒤 채팅에 <b>"스토리 반영"</b>.` : '고치면 바로 저장되고, 반영하기 전까지 게임은 그대로예요.'}</p>
            <div class="actions edit-only"><button type="button" class="btn ghost tiny" data-bact="reset"${changed(s) ? '' : ' disabled'}>이 주민 처음 값으로</button></div>
          </div>
        </div>
      </div>`;
    drawSim();
  }

  /* ----- 1 호감도 길 (0~100 구간 띠 + 끌어서 옮기는 경계) ----- */
  function trackHTML(b) {
    const segs = b.bands.map((x, i) => {
      const to = b.bands[i + 1]?.from ?? 101;
      return `<button type="button" class="bd-seg" data-bband="${i}" aria-pressed="${i === bandSel}" style="left:${x.from}%;width:${to - x.from}%;--bc:${colorOf(i)}">
        <span class="bd-seg-name">${esc(x.name)}</span><span class="bd-seg-range">${x.from}–${to - 1}</span>${x.reach ? `<span class="bd-seg-reach" aria-hidden="true">${svg(x.reach.emote)}</span>` : ''}</button>`;
    }).join('');
    const handles = b.bands.slice(1).map((x, j) => `<button type="button" class="bd-handle edit-only" data-bhandle="${j + 1}" style="left:${x.from}%"
      aria-label="${esc(x.name)} 시작 호감도 ${x.from} — 끌거나 화살표 키로 옮기기"><span>${x.from}</span></button>`).join('');
    const tiers = TK().R.TIERS.filter(([, m]) => m > 0).map(([id, m]) => `<span class="bd-tier" style="left:${m}%" title="섬 전체 친밀도 단계 (요소 편집기 숫자 표)">${esc(J().BAND_NAME[id] ?? id)} ${m}</span>`).join('');
    const f = sim?.f ?? 0;
    return `<div class="box bd-card">
      <div class="bd-head"><span class="bd-num">1</span><h3>호감도 길 <span class="small muted">0~100 을 구간으로 나눠요 · 경계 동그라미를 끌어 옮기고, 구간을 누르면 아래에서 고쳐요</span></h3></div>
      <div class="bd-track" id="bd-track">${segs}${handles}<span class="bd-me" id="bd-me" style="left:${f}%" title="대화 시험의 지금 호감도"><b>${f}</b></span></div>
      <div class="bd-scale" aria-hidden="true">${[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(n => `<span style="left:${n}%">${n}</span>`).join('')}</div>
      <div class="bd-tiers" aria-label="섬 전체 친밀도 단계 (편지·같이 하기·사연 장면이 쓰는 기준 — 여기서는 안 바뀌어요)">${tiers}</div>
      <p class="small muted">점선 표시는 섬 전체 친밀도 단계(편지·같이 놀기·사연 장면 기준)예요. 이 주민의 이모티콘 반응 구간은 그것과 달라도 돼요.</p>
    </div>`;
  }

  /* ----- 2 고른 구간 ----- */
  function emoSlots(path, list, { max = 3, empty = '' } = {}) {
    const chips = list.map((k, i) => `<span class="bd-chip">${svg(k)}<span>${esc(ename(k))}</span><button type="button" class="edit-only" data-brm="${path}" data-bi="${i}" aria-label="${esc(ename(k))} 빼기">✕</button></span>`).join('');
    const add = list.length < max ? `<button type="button" class="bd-add edit-only" data-bpick="${path}" aria-label="이모티콘 더하기">＋</button>` : '';
    return `<div class="bd-slots">${chips || (empty ? `<span class="bd-empty">${empty}</span>` : '')}${add}</div>`;
  }
  function bandHTML(b) {
    const x = b.bands[bandSel], i = bandSel, to = (b.bands[i + 1]?.from ?? 101) - 1;
    const pal = st().draft.emote.reply.slice(0, 2);
    return `<div class="box bd-card bd-band" style="--bc:${colorOf(i)}">
      <div class="bd-head"><span class="bd-num">2</span><h3>구간 「${esc(x.name)}」 <span class="small muted">호감도 ${x.from}~${to} 일 때</span></h3></div>
      <div class="bd-band-grid">
        <label class="f">구간 이름<input type="text" maxlength="12" data-bfield="name" value="${esc(x.name)}"></label>
        <label class="f">시작 호감도<input type="number" min="0" max="100" step="1" data-bfield="from" value="${x.from}"${i === 0 ? ' disabled title="첫 구간은 0 에서 시작해요"' : ''}></label>
      </div>
      <div class="bd-row"><div class="bd-label"><b>먼저 건네는 인사</b><small>말 걸었을 때 머리 위에 (3개까지)</small></div>${emoSlots('greet', x.greet ?? [], { empty: '비우면 시간대·날씨 인사 (☀️👋 · 🌙💤 …)' })}</div>
      <div class="bd-row"><div class="bd-label"><b>기쁠 때 대답</b><small>판정이 기쁨·아주 기쁨일 때</small></div>${emoSlots('joy', x.joy ?? [], { empty: `비우면 대답 팔레트 (${pal.map(k => esc(ename(k))).join(' · ')} …)` })}</div>
      <div class="bd-row"><div class="bd-label"><b>이 구간에 처음 닿을 때</b><small>머리 위 큰 이모티콘 + 효과음</small></div>
        <div class="bd-reach">${i === 0 ? '<span class="bd-empty">첫 구간은 처음부터라 없어요</span>' : `
          <label class="bd-switch edit-only"><input type="checkbox" data-bfield="reach"${x.reach ? ' checked' : ''}> 큰 반응</label>
          ${x.reach ? `<button type="button" class="bd-big" data-bpick="reach" aria-label="큰 이모티콘 바꾸기 (${esc(ename(x.reach.emote))})">${svg(x.reach.emote)}</button>
          <label class="f">효과음<select data-bfield="sfx">${SFX.map(([k, n]) => `<option value="${k}"${x.reach.sfx === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}`}</div></div>
      <div class="actions edit-only"><button type="button" class="btn ghost tiny" data-bact="split">이 구간 반으로 나누기</button>${i > 0 ? '<button type="button" class="btn ghost tiny" data-bact="delband">이 구간 빼기 (앞 구간과 합치기)</button>' : ''}</div>
    </div>`;
  }

  /* ----- 3 결정표 ----- */
  function rulesHTML(b) {
    const rows = b.rules.map((r, i) => ruleRow(r, i, b)).join('');
    const likes = st().draft.emote.likes, dislikes = st().draft.emote.dislikes;
    const ex = [
      likes[0] && ['like', `${ename(likes[0])} + 친구(30) 이상이면 아주 기쁨`],
      dislikes[0] && ['dislike', `${ename(dislikes[0])} 은 처음(0~29)엔 물러남`],
      ['wantclose', '오늘 원하는 것 + 단짝(60) 이상이면 반짝 대답 +4'],
    ].filter(Boolean);
    return `<div class="box bd-card">
      <div class="bd-head"><span class="bd-num">3</span><h3>대화 결정표 <span class="small muted">위에서부터 읽어 <b>처음 맞는 줄</b>대로 반응해요 · 맞는 줄이 없으면 기본 판정</span></h3></div>
      ${rows ? `<ol class="bd-rules">${rows}</ol>` : `<div class="bd-none"><p>아직 줄이 없어요 — 지금은 모든 대화가 기본 판정(좋아함 +2 · 싫어함 −2 · 오늘 원하는 것 +3 · 읽는 법)대로예요.</p></div>`}
      <div class="actions edit-only"><button type="button" class="btn primary tiny" data-bact="addrule">＋ 새 줄</button>
        <span class="small muted">예시로 시작:</span>${ex.map(([k, t]) => `<button type="button" class="btn ghost tiny" data-bex="${k}">${esc(t)}</button>`).join('')}</div>
    </div>`;
  }
  function ruleRow(r, i, b) {
    const w = r.when ?? {}, t = r.then ?? {};
    const min = w.min ?? 0, max = w.max ?? 100;
    const fired = sim?.last?.rule === i;
    const bands = b.bands.map((x, j) => { const to = (b.bands[j + 1]?.from ?? 101) - 1; const lo = Math.max(min, x.from), hi = Math.min(max, to); return hi >= lo ? `<i style="left:${lo}%;width:${hi - lo + 1}%;background:${colorOf(j)}"></i>` : ''; }).join('');
    const pts = Number.isInteger(t.points) ? t.points : null;
    return `<li class="bd-rule${fired ? ' fired' : ''}" data-bri="${i}">
      <div class="bd-rule-no"><span>${i + 1}</span>${fired ? '<small>방금!</small>' : ''}</div>
      <div class="bd-if"><b class="bd-tag if">만약</b>
        ${emoSlots(`r${i}/keys`, w.keys ?? [], { empty: '아무 이모티콘이나' })}<span class="small">을(를) 보내고</span>
        <span class="bd-range">호감도 <input type="number" min="0" max="100" data-brf="${i}/min" value="${min}" aria-label="${i + 1}번째 줄 호감도 최소"> ~ <input type="number" min="0" max="100" data-brf="${i}/max" value="${max}" aria-label="${i + 1}번째 줄 호감도 최대"></span>
        <label class="bd-switch"><input type="checkbox" data-brf="${i}/want"${w.want ? ' checked' : ''}> 오늘 원하는 것을 보냈을 때만</label>
        <div class="bd-minibar" aria-hidden="true">${bands}</div></div>
      <div class="bd-then"><b class="bd-tag then">그러면</b>
        <div class="bd-kinds" role="group" aria-label="판정">${J().KINDS.slice().reverse().map(k => `<button type="button" data-brk="${i}/${k}" aria-pressed="${t.kind === k}">${kindName(k)}</button>`).join('')}</div>
        <div class="bd-then-row"><span class="small">대답</span>${emoSlots(`r${i}/reply`, t.reply ?? [], { empty: '구간·팔레트대로' })}</div>
        <div class="bd-then-row"><span class="small">호감도</span><span class="bd-step-n"><button type="button" data-brp="${i}/-1" aria-label="호감도 덜">−</button><output>+${pts ?? TK().talk.points[t.kind] ?? 0}</output><button type="button" data-brp="${i}/1" aria-label="호감도 더">＋</button></span>
          ${pts == null ? '<span class="small muted">판정 기본값</span>' : ''}
          <label class="f bd-gesture">몸짓<select data-brf="${i}/gesture"><option value="">${esc(gestureName(''))}</option>${Object.entries(TK().Tr.GESTURES).map(([g, n]) => `<option value="${g}"${t.gesture === g ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
      </div>
      <div class="bd-rowtools edit-only"><button type="button" data-brm2="${i}/up" aria-label="위로"${i ? '' : ' disabled'}>▲</button><button type="button" data-brm2="${i}/down" aria-label="아래로"${i < b.rules.length - 1 ? '' : ' disabled'}>▼</button>
        <button type="button" data-brm2="${i}/copy" aria-label="복제">⧉</button><button type="button" data-brm2="${i}/del" aria-label="줄 빼기">✕</button></div>
    </li>`;
  }

  /* ----- 4 호감도가 오르는 길 (공용 숫자 + 며칠 걸리나) ----- */
  function growthHTML(b) {
    const T = TK().RULES.town, P = TK().talk.points, n = TK().talk.countedPerDay;
    const ruleMax = Math.max(0, ...b.rules.map(r => (Number.isInteger(r.then?.points) ? r.then.points : P[r.then?.kind] ?? 0)));
    const best = Math.max(P.delight, ruleMax);
    const styles = [
      ['🌱 가볍게', '하루 한 번 인사 + 기쁜 대화 1번', T.talkBonus + P.happy],
      ['🍎 보통', '인사 + 기쁜 대화 3번 + 좋아하는 선물 1', T.talkBonus + P.happy * n + T.giftPoints.like],
      ['⭐ 열심히', `인사 + 아주 기쁜 대화 3번(+${best}) + 아주 좋아하는 선물 2 + 부탁 1`, T.talkBonus + best * n + T.giftPoints.love * T.giftsCountedPerDay + T.requestPoints],
    ];
    const cols = b.bands.filter(x => x.from > 0);
    return `<div class="box bd-card">
      <div class="bd-head"><span class="bd-num">4</span><h3>호감도가 오르는 길 <span class="small muted">섬 전체 숫자 (요소 편집기 「주민」 표에서 고쳐요) · 하루에 오르는 양</span></h3></div>
      <div class="bd-ways">
        <div><b>👋 그날 처음 말 걸기</b><span>+${T.talkBonus}</span></div>
        <div><b>💬 이모티콘 대화</b><span>하루 ${n}번까지 · 아주 기쁨 +${P.delight} · 기쁨 +${P.happy} · 그냥 +${P.okay}</span></div>
        <div><b>🎁 선물</b><span>하루 ${T.giftsCountedPerDay}개까지 · 아주 좋아함 +${T.giftPoints.love} · 좋아함 +${T.giftPoints.like} · 보통 +${T.giftPoints.normal}</span></div>
        <div><b>📝 부탁 들어주기</b><span>+${T.requestPoints}</span></div>
      </div>
      <div class="react-wrap"><table class="react bd-days"><thead><tr><th>이렇게 놀면</th><th>하루</th>${cols.map(x => `<th>${esc(x.name)} ${x.from}</th>`).join('')}</tr></thead>
        <tbody>${styles.map(([name, how, per]) => `<tr><td><b>${name}</b><br><span class="small muted">${esc(how)}</span></td><td class="pts">+${per}</td>${cols.map(x => `<td>${Math.ceil(x.from / per)}일</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="small muted">결정표 줄의 「호감도 +N」은 이모티콘 대화 점수만 바꿔요 (하루 ${n}번까지 세는 것은 그대로).</p>
    </div>`;
  }

  /* ================= 대화 시험 ================= */
  function simHTML() {
    return `<div class="box bd-sim"><div style="display:grid;gap:2px"><h3>대화 시험</h3><p class="small muted">고친 설계로 바로 판정해요 — 게임과 같은 코드(<code>festival/judge.js</code>).</p></div>
      <label class="bd-fslider"><span>지금 호감도 <b id="bd-fv">${sim?.f ?? 0}</b> <span class="chip" id="bd-fband"></span></span>
        <input type="range" min="0" max="100" step="1" id="bd-f" value="${sim?.f ?? 0}" aria-label="대화 시험 호감도"></label>
      <div class="try-ctx">
        <label class="f">날씨<select id="bd-weather">${[['clear', '맑음'], ['cloudy', '흐림'], ['rain', '비'], ['snow', '눈']].map(([k, n]) => `<option value="${k}"${simCtx.weather === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="f">때<select id="bd-slot">${[['dawn', '새벽'], ['morning', '아침'], ['afternoon', '낮'], ['evening', '저녁'], ['night', '밤']].map(([k, n]) => `<option value="${k}"${simCtx.slot === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <div class="want" id="bd-want"></div>
      <div class="tlog bd-log" id="bd-log" aria-live="polite"></div>
      <div class="tray" id="bd-tray" aria-label="보낼 이모티콘 (세 개까지)"></div>
      <div class="actions"><button type="button" class="btn primary tiny" data-bsim="send">보내기</button><button type="button" class="btn ghost tiny" data-bsim="wait">⏳ 기다리기</button>
        <button type="button" class="btn ghost tiny" data-bsim="day">다음 날</button><button type="button" class="btn ghost tiny" data-bsim="reset">처음부터</button></div>
      <div class="emo-grid" id="bd-grid">${TK().emo.player.map(e => `<button type="button" class="emo-btn" data-bk="${e.key}" title="${esc(e.name)}">${svg(e.key)}<span>${esc(e.name)}</span></button>`).join('')}</div>
      <div class="bd-trace" id="bd-trace"><b>판정 과정</b><p class="small muted">이모티콘을 보내면 주민이 어떻게 판단했는지 여기 차례로 보여요.</p></div>
    </div>`;
  }
  const ctxNow = () => ({ dayKey: sim?.day ?? todayKey(), weather: simCtx.weather, slot: simCtx.slot });
  function resetSim(draw = true) {
    const f = sim?.slug === sel ? sim.f : 0;
    sim = { slug: sel, f, day: sim?.day ?? todayKey(), log: [], tray: [], greeted: false, waited: false, lastSaid: [], v: {}, wantDone: false, last: null };
    greet();
    if (draw) drawSim();
  }
  function greet() {
    const c = ctxNow();
    const g = J().greetOf(rulesFor(), sel, { slot: c.slot, weather: c.weather, tier: TK().R.tierOf(sim.f), friendship: sim.f });
    sim.log.push({ who: 'them', keys: g, note: '인사' });
    sim.lastSaid = g;
  }
  function drawSim() {
    if (!$('bd-log')) return;
    const b = bondOf(st()), band = J().bandOf(b, sim.f);
    $('bd-fv').textContent = sim.f; $('bd-f').value = sim.f;
    $('bd-fband').textContent = band?.name ?? '';
    $('bd-fband').style.background = colorOf(b.bands.indexOf(band));
    const me = $('bd-me'); if (me) { me.style.left = `${sim.f}%`; me.querySelector('b').textContent = sim.f; }
    const want = J().wantOf(st().draft.emote, sel, sim.day);
    $('bd-want').innerHTML = want ? `<span class="emo-chip">${svg(want, true)}</span><span>${esc(sim.day)} 원하는 것: <b>${esc(ename(want))}</b>${sim.wantDone ? ' (들어줬어요)' : ''}</span>` : '';
    const name = st().draft.name;
    $('bd-log').innerHTML = sim.log.map(m => {
      if (m.who === 'err') return `<p class="small" style="color:var(--warn)">${esc(m.text)}</p>`;
      if (m.who === 'reach') return `<div class="say bd-reachlog"><div class="bub big">${svg(m.keys[0], true)}</div><span class="meta">✨ 「${esc(m.name)}」 구간에 처음 닿았어요 · 효과음 ${esc(SFX.find(x => x[0] === m.sfx)?.[1] ?? m.sfx)}</span></div>`;
      const bub = `<div class="bub">${m.keys.map(k => svg(k, true)).join('')}</div>`;
      if (m.who === 'me') return `<div class="say me">${bub}<span class="meta">나</span></div>`;
      const r = m.res;
      const meta = r ? `<b>${esc(kindName(r.kind))}</b> · 호감도 +${m.pts}${m.pts < r.points ? ' (오늘 대화로 오르는 횟수를 다 썼어요)' : ''}` : esc(m.note ?? '');
      return `<div class="say">${bub}<span class="meta">${esc(name)} — ${meta}</span></div>`;
    }).join('');
    $('bd-log').scrollTop = $('bd-log').scrollHeight;
    $('bd-tray').innerHTML = [0, 1, 2].map(i => { const k = sim.tray[i]; return `<button type="button" class="slot${k ? ' full' : ''}" data-bslot="${i}" aria-label="${k ? `${esc(ename(k))} 빼기` : '빈 칸'}">${k ? svg(k) : ''}</button>`; }).join('')
      + `<span class="small muted">${sim.tray.length ? `${sim.tray.length}/3` : '아래에서 골라 담아요'}</span>`;
    drawTrace();
    for (const li of document.querySelectorAll('.bd-rule')) {
      const on = sim.last?.rule === +li.dataset.bri;
      li.classList.toggle('fired', on);
      const no = li.querySelector('.bd-rule-no');
      if (no) no.innerHTML = `<span>${+li.dataset.bri + 1}</span>${on ? '<small>방금!</small>' : ''}`;
    }
  }
  function drawTrace() {
    const r = sim.last, el = $('bd-trace');
    if (!el || !r) return;
    const steps = [];
    const band = r.trace.find(t => t.step === 'band');
    if (band) steps.push(`<li><span class="bd-step">1</span>호감도 <b>${band.f}</b> → 구간 「${esc(band.name)}」</li>`);
    const rule = r.trace.find(t => t.step === 'rule');
    if (rule) steps.push(`<li class="hit"><span class="bd-step">2</span>결정표 <b>${rule.index + 1}번째 줄</b>이 맞았어요 → ${esc(kindName(rule.kind))}</li>`);
    else {
      steps.push(`<li><span class="bd-step">2</span>결정표: ${bondOf(st()).rules.length ? '맞는 줄이 없어요' : '줄이 없어요'} → 기본 판정</li>`);
      const sc = r.trace.filter(t => t.step === 'score' || t.step === 'want').map(t => `${svg(t.key)}${t.step === 'want' ? '원하는 것 ' : ''}${t.d > 0 ? '+' : ''}${t.d}`).join(' ');
      const base = r.trace.find(t => t.step === 'base'), sk = r.trace.find(t => t.step === 'scoreKind');
      steps.push(`<li><span class="bd-step">3</span>점수 ${sc || '0 (좋아함·싫어함 없음)'} = <b>${base?.score ?? 0}</b> → ${esc(kindName(sk?.kind))}${base && base.kind !== sk?.kind ? ` → 읽는 법으로 <b>${esc(kindName(base.kind))}</b>` : ''}</li>`);
    }
    const why = r.flags.filter(f => f !== 'rule').map(f => FLAG_TEXT[f] ?? f);
    if (why.length) steps.push(`<li><span class="bd-step">·</span>${esc(why.join(' · '))}</li>`);
    steps.push(`<li class="end"><span class="bd-step">✓</span>대답 ${r.reply.map(k => svg(k)).join('')} · 몸짓 ${esc(gestureName(r.gesture))} · 호감도 +${sim.lastPts}</li>`);
    el.innerHTML = `<b>판정 과정</b><ol>${steps.join('')}</ol>`;
  }
  function send(keys) {
    const c = ctxNow(), rules = rulesFor(), E = st().draft.emote;
    const want = J().wantOf(E, sel, c.dayKey);
    sim.log.push({ who: 'me', keys: J().normalize(keys) });
    let res;
    try { res = J().judge(rules, sel, keys, { dayKey: c.dayKey, weather: c.weather, want: sim.wantDone ? null : want, friendship: sim.f, greeted: sim.greeted, waited: sim.waited, lastSaid: sim.lastSaid }); }
    catch (e) { sim.log.push({ who: 'err', text: `판정할 수 없어요 (${e.message}). 주민 탭 「고칠 것」을 봐 주세요.` }); sim.tray = []; drawSim(); return; }
    sim.greeted = res.greeted; sim.waited = res.waited;
    const pts = J().countPoints(rules, sim.v, c.dayKey, res.points);
    if (res.matchedWant && (res.kind === 'delight' || res.kind === 'happy')) sim.wantDone = true;
    sim.lastSaid = res.reply;
    sim.log.push({ who: 'them', keys: res.reply, res, pts });
    const before = sim.f;
    sim.f = Math.min(100, sim.f + pts);
    const cross = J().bandCross(bondOf(st()), before, sim.f);
    if (cross) sim.log.push({ who: 'reach', keys: [cross.reach.emote], name: cross.name, sfx: cross.reach.sfx });
    sim.last = res; sim.lastPts = pts;
    sim.tray = [];
    drawSim();
    if (cross) { const i = bondOf(st()).bands.indexOf(cross); if (i >= 0 && i !== bandSel) { bandSel = i; render(); } }
  }

  /* ================= 이모티콘 고르기 판 ================= */
  function openPicker(anchor, path) {
    closePicker();
    const sendOnly = /\/keys$/.test(path);
    const list = sendOnly ? TK().emo.player : TK().emo.set.emotes;
    const cats = TK().emo.set.cats.filter(c => list.some(e => e.cat === c.key));
    pop = document.createElement('div');
    pop.className = 'bd-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '이모티콘 고르기');
    pop.innerHTML = cats.map(c => `<div class="bd-pop-cat"><span>${esc(c.name)}</span><div>${list.filter(e => e.cat === c.key).map(e => `<button type="button" data-bput="${e.key}" title="${esc(e.name)}">${svg(e.key)}<small>${esc(e.name)}</small></button>`).join('')}</div></div>`).join('')
      + `<button type="button" class="btn ghost tiny" data-bput="">닫기</button>`;
    pop.dataset.path = path;
    document.body.append(pop);
    const r = anchor.getBoundingClientRect(), w = Math.min(380, innerWidth - 24);
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, r.left))}px`;
    const below = r.bottom + 8, h = pop.offsetHeight;
    pop.style.top = `${below + h > innerHeight - 8 ? Math.max(8, r.top - h - 8) : below}px`;
    pop.addEventListener('click', e => {
      const btn = e.target.closest('[data-bput]');
      if (!btn) return;
      const k = btn.dataset.bput, p = pop.dataset.path;
      closePicker();
      if (k) put(p, k);
      anchor.isConnected && anchor.focus();
    });
    pop.querySelector('button')?.focus();
  }
  function closePicker() { pop?.remove(); pop = null; }
  addEventListener('keydown', e => { if (e.key === 'Escape' && pop) closePicker(); });
  addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target) && !e.target.closest('[data-bpick]')) closePicker(); }, true);
  addEventListener('scroll', () => closePicker(), { passive: true });

  /** path: greet · joy · reach (고른 구간) / r<i>/keys · r<i>/reply (결정표 줄) */
  function listAt(b, path) {
    const m = /^r(\d+)\/(keys|reply)$/.exec(path);
    if (m) { const r = b.rules[+m[1]]; return m[2] === 'keys' ? ((r.when ??= {}).keys ??= []) : ((r.then ??= {}).reply ??= []); }
    const x = b.bands[bandSel];
    return (x[path] ??= []);
  }
  function put(path, k) {
    mut(b => {
      if (path === 'reach') { b.bands[bandSel].reach = { ...(b.bands[bandSel].reach ?? { sfx: 'acorn' }), emote: k }; return; }
      const list = listAt(b, path);
      if (list.length < 3 && !(path.endsWith('/keys') && list.includes(k))) list.push(k);
    });
  }

  /* ================= 입력 ================= */
  function onClick(e) {
    const t = e.target.closest('button, [data-bband]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.bv) { sel = ds.bv; bandSel = 0; try { localStorage.setItem('story-editor-bond', sel); } catch {} sim = null; render(); return; }
    if (ds.bband != null) { bandSel = +ds.bband; render(); return; }
    if (ds.bk) { if (sim.tray.length < 3) sim.tray.push(ds.bk); drawSim(); return; }
    if (ds.bslot != null) { sim.tray.splice(+ds.bslot, 1); drawSim(); return; }
    if (ds.bsim) {
      if (ds.bsim === 'send') send(sim.tray.slice());
      else if (ds.bsim === 'wait') send([]);
      else if (ds.bsim === 'reset') { sim.last = null; resetSim(); render(); }
      else if (ds.bsim === 'day') { const d = new Date(`${sim.day}T12:00:00`); d.setDate(d.getDate() + 1); sim.day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; sim.v = {}; sim.wantDone = false; sim.greeted = false; sim.waited = false; sim.log.push({ who: 'them', keys: ['sun'], note: `${sim.day} — 다음 날` }); greet(); drawSim(); }
      return;
    }
    if (!api.writable()) return;
    if (ds.bpick) { openPicker(t, ds.bpick); return; }
    if (ds.brm) { const i = +ds.bi; mut(b => { listAt(b, ds.brm).splice(i, 1); }); return; }
    if (ds.brk) { const [i, k] = ds.brk.split('/'); mut(b => { b.rules[+i].then = { ...(b.rules[+i].then ?? {}), kind: k }; }); return; }
    if (ds.brp) {
      const [i, d] = ds.brp.split('/').map(Number);
      mut(b => { const th = b.rules[i].then; const cur = Number.isInteger(th.points) ? th.points : TK().talk.points[th.kind] ?? 0; th.points = Math.max(0, Math.min(5, cur + d)); });
      return;
    }
    if (ds.brm2) {
      const [si, op] = ds.brm2.split('/'), i = +si;
      mut(b => {
        const L = b.rules;
        if (op === 'up' && i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]];
        else if (op === 'down' && i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]];
        else if (op === 'copy') L.splice(i + 1, 0, { ...clone(L[i]), id: newId('r') });
        else if (op === 'del') L.splice(i, 1);
      });
      if (sim) sim.last = null;
      return;
    }
    if (ds.bex) { addExample(ds.bex); return; }
    if (ds.bact === 'addrule') { mut(b => { b.rules.push({ id: newId('r'), when: { keys: [], min: 0, max: 100 }, then: { kind: 'happy', reply: [] } }); }); return; }
    if (ds.bact === 'split') {
      mut(b => {
        const x = b.bands[bandSel], to = b.bands[bandSel + 1]?.from ?? 101;
        const mid = Math.round((x.from + to) / 2);
        if (mid <= x.from || mid >= to) return;
        b.bands.splice(bandSel + 1, 0, { id: newId('b'), name: `${x.name} 2`, from: mid, greet: [], joy: [], reach: { emote: 'sparkle', sfx: 'acorn' } });
        bandSel++;
      });
      return;
    }
    if (ds.bact === 'delband') { mut(b => { if (bandSel > 0) { b.bands.splice(bandSel, 1); bandSel--; } }); return; }
    if (ds.bact === 'reset') {
      const s = st();
      if (s.doc.emote.bond) s.draft.emote.bond = clone(s.doc.emote.bond); else delete s.draft.emote.bond;
      bandSel = 0; api.save(s); render();
    }
  }
  function addExample(k) {
    const E = st().draft.emote;
    mut(b => {
      const tier = id => TK().R.TIERS.find(([x]) => x === id)?.[1] ?? 0;
      if (k === 'like') b.rules.push({ id: newId('r'), when: { keys: [E.likes[0]], min: tier('friend'), max: 100 }, then: { kind: 'delight', reply: [], points: 3 } });
      if (k === 'dislike') b.rules.push({ id: newId('r'), when: { keys: [E.dislikes[0]], min: 0, max: tier('friend') - 1 }, then: { kind: 'retreat', reply: ['sweat', 'dots'], points: 0, gesture: 'back' } });
      if (k === 'wantclose') b.rules.push({ id: newId('r'), when: { keys: [], min: tier('close'), max: 100, want: true }, then: { kind: 'delight', reply: ['sparkle', 'love'], points: 4 } });
    });
  }
  function onInput(e) {
    const t = e.target;
    if (t.id === 'bd-f') { sim.f = +t.value; sim.last = null; drawSim(); return; }
    if (t.id === 'bd-weather' || t.id === 'bd-slot') return;
    if (!api.writable()) return;
    if (t.dataset.bfield === 'name') { mut(b => { b.bands[bandSel].name = t.value; }, { rerender: false }); const seg = document.querySelector(`.bd-seg[data-bband="${bandSel}"] .bd-seg-name`); if (seg) seg.textContent = t.value; }
  }
  function onChange(e) {
    const t = e.target;
    if (t.id === 'bd-weather' || t.id === 'bd-slot') { simCtx[t.id === 'bd-weather' ? 'weather' : 'slot'] = t.value; sim.last = null; resetSim(); return; }
    if (!api.writable()) return;
    const f = t.dataset.bfield;
    if (f === 'name') { render(); return; }
    if (f === 'from') {
      mut(b => {
        const lo = (b.bands[bandSel - 1]?.from ?? -1) + 1, hi = (b.bands[bandSel + 1]?.from ?? 101) - 1;
        b.bands[bandSel].from = Math.max(lo, Math.min(hi, Math.round(+t.value || 0)));
      });
      return;
    }
    if (f === 'reach') { mut(b => { b.bands[bandSel].reach = t.checked ? { emote: 'heart', sfx: 'acorn' } : null; }); return; }
    if (f === 'sfx') { mut(b => { b.bands[bandSel].reach.sfx = t.value; }); return; }
    if (t.dataset.brf) {
      const [si, key] = t.dataset.brf.split('/'), i = +si;
      mut(b => {
        const r = b.rules[i];
        if (key === 'want') { r.when.want = t.checked || undefined; if (!t.checked) delete r.when.want; }
        else if (key === 'gesture') { if (t.value) r.then.gesture = t.value; else delete r.then.gesture; }
        else {
          const v = Math.max(0, Math.min(100, Math.round(+t.value || 0)));
          r.when[key] = v;
          if (r.when.min > r.when.max) { if (key === 'min') r.when.max = v; else r.when.min = v; }
        }
      });
    }
  }
  /* 경계 끌기 (띠 위 동그라미) · 화살표 키 */
  function onPointerDown(e) {
    const h = e.target.closest('[data-bhandle]');
    if (!h || !api.writable()) return;
    e.preventDefault();
    const i = +h.dataset.bhandle, b = bondOf(st());
    drag = { i, h, lo: b.bands[i - 1].from + 1, hi: (b.bands[i + 1]?.from ?? 101) - 1, v: b.bands[i].from };
    h.setPointerCapture(e.pointerId);
    h.classList.add('dragging');
  }
  function onPointerMove(e) {
    if (!drag) return;
    const r = $('bd-track').getBoundingClientRect();
    drag.v = Math.max(drag.lo, Math.min(drag.hi, Math.round((e.clientX - r.left) / r.width * 100)));
    drag.h.style.left = `${drag.v}%`;
    drag.h.querySelector('span').textContent = drag.v;
    const seg = document.querySelector(`.bd-seg[data-bband="${drag.i}"]`), prev = document.querySelector(`.bd-seg[data-bband="${drag.i - 1}"]`);
    const b = bondOf(st()), to = b.bands[drag.i + 1]?.from ?? 101;
    if (seg) { seg.style.left = `${drag.v}%`; seg.style.width = `${to - drag.v}%`; }
    if (prev) prev.style.width = `${drag.v - b.bands[drag.i - 1].from}%`;
  }
  function onPointerUp() {
    if (!drag) return;
    const { i, v } = drag;
    drag = null;
    mut(b => { b.bands[i].from = v; });
  }
  function onKey(e) {
    const h = e.target.closest?.('[data-bhandle]');
    if (!h || !['ArrowLeft', 'ArrowRight'].includes(e.key) || !api.writable()) return;
    e.preventDefault();
    const i = +h.dataset.bhandle, d = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 5 : 1);
    mut(b => {
      const lo = b.bands[i - 1].from + 1, hi = (b.bands[i + 1]?.from ?? 101) - 1;
      b.bands[i].from = Math.max(lo, Math.min(hi, b.bands[i].from + d));
    });
    document.querySelector(`[data-bhandle="${i}"]`)?.focus();
  }

  return {
    start(host) {
      try { sel = localStorage.getItem('story-editor-bond'); } catch {}
      const stop = fn => e => { e.stopPropagation(); fn(e); };
      host.addEventListener('click', stop(onClick));
      host.addEventListener('input', stop(onInput));
      host.addEventListener('change', stop(onChange));
      host.addEventListener('keydown', onKey);
      host.addEventListener('pointerdown', onPointerDown);
      host.addEventListener('pointermove', onPointerMove);
      host.addEventListener('pointerup', onPointerUp);
      host.addEventListener('pointercancel', onPointerUp);
      render();
    },
    render,
    select(slug) { if (villagers().some(x => x.doc.slug === slug)) { sel = slug; sim = null; render(); } },
  };
}
