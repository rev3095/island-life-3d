// 스토리 편집기 「⏱ 타임라인」 · 「🌅 프롤로그」 · 「🧭 튜토리얼」 탭.
// 타임라인 = 플레이 시작 후 경과 시간 축(시작·5·10·15·30분·1·2시간) 위에 지금 흐름(튜토리얼·컷신·등장인물·놀이 열림)과
// 직접 등록한 마일스톤(시점 + 발동 조건 + VN 씬 스텝)을 놓는다. 프롤로그 = 처음 네 칸(옛 s01–s04 자리)을 새 VN 씬으로 갈아 끼우기.
// 튜토리얼 = 첫날 할 일 단계·문구·완료 조건·동선·막힘 시간·소개 카드.
// 저장: storyline/main { milestones, prologue } · tutorial/main { steps, stuck, reward, cards } — "스토리 반영" 때 tools/apply-storyline.mjs 가 파일로.
// 프롬프트 초안: 아티팩트면 보는 사람의 Claude(sample), 로컬은 목업(rules.mockDraft). 설계 docs/notes/story-timeline.md
import * as L from '../src/gameplay/storyline/rules.js';
import * as SR from '../src/gameplay/story/rules.js';
import { VILLAGER_FILES } from '../src/gameplay/town/files.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o ?? null));
const canon = o => JSON.stringify(o ?? null);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

const STEP_COLORS = { talk: '#E7A33E', stage: '#5C8FD6', event: '#3E8A55', flow: '#8E7A68' };
const LANE_COLORS = { tutorial: '#E7A33E', scene: '#9A6BC4', cast: '#5C8FD6', unlock: '#3E9A8C', milestone: '#C9701F' };
const PRO_SLOTS = {
  named: '이름을 정한 직후 (새 게임)',
  'guide-done': '밤톨 첫 안내 대화가 끝난 뒤',
  'firstday-done': '첫날 할 일 선물을 받은 뒤',
  'next-day': '앞 칸을 본 다음 날 아침',
  'after-beat': '앞 칸이 끝나자마자',
};
const TARGETS = { '': '화살표 없음', bamtol: '밤톨', shop: '도토리상점', museum: '박물관', home: '내 집' };
const MAP_SPOTS = { dock: [50, 88, '⛵ 선착장'], bamtol: [50, 80, '🐿️ 밤톨'], plaza: [48, 52, '🔥 광장'], shop: [28, 58, '🌰 상점'], museum: [70, 22, '🏛️ 박물관'], home: [78, 62, '🏠 내 집'], '': [36, 36, '🌳 섬 어디서나'] };

const STYLE = `
.tlx { display: grid; gap: 14px; }
.tlx h2 { font-family: var(--display); font-size: 20px; margin: 0; }
.tlx h3 { font-family: var(--display); font-size: 16px; margin: 0 0 8px; }
.tlx .muted { color: var(--muted); } .tlx .small { font-size: 13px; }
.tl-card { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; }
.tl-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tl-bar .grow { flex: 1; }
.tl-board { position: relative; overflow-x: auto; }
.tl-grid { position: relative; min-width: 860px; }
.tl-axis { position: relative; height: 34px; margin-left: 128px; border-bottom: 2px solid var(--ink); }
.tl-tick { position: absolute; bottom: 0; transform: translateX(-50%); font: 600 12px var(--mono); color: var(--muted); padding-bottom: 6px; white-space: nowrap; }
.tl-tick::after { content: ''; position: absolute; left: 50%; bottom: -2px; width: 2px; height: 8px; background: var(--ink); }
.tl-lane { position: relative; display: flex; border-bottom: 1px dashed var(--line); }
.tl-lane-name { width: 128px; flex: none; padding: 8px 6px; font-family: var(--display); font-size: 14px; display: flex; align-items: center; gap: 6px; }
.tl-lane-body { position: relative; flex: 1; }
.tl-vline { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--line); pointer-events: none; }
.tl-chip { position: absolute; transform: translateX(-6px); max-width: 190px; font-size: 12px; line-height: 1.25; padding: 3px 8px 3px 6px; border-radius: 8px; background: color-mix(in srgb, var(--c) 16%, var(--panel)); border-left: 4px solid var(--c); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: default; }
.tl-chip.est { border-left-style: dashed; }
.tl-chip.wip { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--c) 16%, var(--panel)) 0 6px, var(--panel) 6px 12px); font-style: italic; }
.tl-chip .t { font: 600 10.5px var(--mono); color: var(--muted); margin-right: 4px; }
.tl-pin { position: absolute; transform: translateX(-11px); display: flex; align-items: center; gap: 6px; cursor: grab; user-select: none; touch-action: none; background: none; border: 0; padding: 0; color: var(--ink); font: inherit; }
.tl-pin i { width: 18px; height: 18px; transform: rotate(45deg); background: var(--accent); border: 2px solid var(--ink); border-radius: 4px; flex: none; }
.tl-pin span { font-size: 13px; font-weight: 700; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 2px 8px; white-space: nowrap; max-width: 200px; overflow: hidden; text-overflow: ellipsis; }
.tl-pin.sel i { background: #FFD27A; box-shadow: 0 0 0 4px color-mix(in srgb, var(--accent) 35%, transparent); }
.tl-pin.sel span { border-color: var(--accent); }
.tl-pin.drag { cursor: grabbing; }
.tl-pin .when { font: 600 10.5px var(--mono); color: var(--muted); }
.tl-split { display: grid; grid-template-columns: minmax(250px, 320px) minmax(0, 1fr) minmax(260px, 340px); gap: 14px; align-items: start; }
@media (max-width: 1180px) { .tl-split { grid-template-columns: minmax(0, 1fr); } }
.tl-field { display: grid; gap: 4px; margin-bottom: 10px; font-size: 13px; }
.tl-field > span { color: var(--muted); font-weight: 600; }
.tlx input[type=text], .tlx input[type=number], .tlx select, .tlx textarea { font: inherit; font-size: 14px; border: 1px solid var(--line); border-radius: 10px; padding: 6px 9px; background: var(--bg); color: var(--ink); min-width: 0; }
.tlx textarea { resize: vertical; min-height: 54px; line-height: 1.45; }
.tlx input[type=number] { width: 76px; }
.tlx .row2 { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.tl-cond { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; padding: 6px 8px; border-radius: 10px; background: var(--chip); margin-bottom: 6px; font-size: 13px; }
.tl-steps { display: grid; gap: 8px; }
.tl-step { border: 1px solid var(--line); border-left: 5px solid var(--c); border-radius: 12px; background: var(--panel); }
.tl-step.sel { box-shadow: 0 0 0 2px var(--accent); }
.tl-step-head { display: flex; align-items: center; gap: 8px; padding: 7px 10px; cursor: pointer; }
.tl-step-head .ic { font-family: var(--emoji); font-size: 18px; }
.tl-step-head .sum { flex: 1; min-width: 0; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tl-step-head .sid { font: 600 10.5px var(--mono); color: var(--muted); }
.tl-step-head .tools { display: flex; gap: 2px; }
.tl-step-head .tools button, .tl-x { border: 0; background: transparent; border-radius: 8px; padding: 2px 6px; font-size: 14px; color: var(--muted); }
.tl-step-head .tools button:hover, .tl-x:hover { background: var(--chip); color: var(--ink); }
.tl-step-body { padding: 4px 12px 12px; border-top: 1px dashed var(--line); }
.tl-add { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 10px; border: 1px dashed var(--line); border-radius: 12px; }
.tl-add b { font-size: 12px; color: var(--muted); margin-left: 4px; }
.tl-add button { border: 1px solid var(--line); background: var(--bg); border-radius: 999px; padding: 4px 10px; font-size: 13px; }
.tl-add button:hover { border-color: var(--accent); }
.tl-faces { display: flex; flex-wrap: wrap; gap: 4px; }
.tl-faces button { border: 1px solid var(--line); background: var(--bg); border-radius: 10px; padding: 3px 7px; font-size: 13px; }
.tl-faces button[aria-pressed=true] { background: #FFE7B8; border-color: var(--accent); color: #3B2F28; }
.tl-stage { width: 100%; aspect-ratio: 1; background: radial-gradient(circle at 50% 50%, var(--ground), color-mix(in srgb, var(--ground) 70%, var(--sky))); border-radius: 14px; border: 1px solid var(--line); display: block; cursor: crosshair; }
.tl-vn { position: relative; border-radius: 14px; overflow: hidden; aspect-ratio: 16 / 10; background: linear-gradient(var(--skyA, #9fd3ec), var(--skyB, #e9f6ff) 55%, #b9d79a 56%, #8fbf74); border: 1px solid var(--line); }
.tl-vn .actors { position: absolute; left: 0; right: 0; bottom: 30%; display: flex; justify-content: center; gap: 4%; }
.tl-vn .actors figure { margin: 0; text-align: center; font-size: 11px; color: #3B2F28; transition: transform .2s, opacity .2s; }
.tl-vn .actors img { width: 64px; height: 64px; object-fit: contain; filter: drop-shadow(0 2px 0 rgba(0,0,0,.2)); }
.tl-vn .actors figure.dim { opacity: .55; transform: scale(.92); }
.tl-vn .actors .emo { display: block; font-family: var(--emoji); font-size: 20px; height: 24px; }
.tl-vn .box { position: absolute; left: 4%; right: 4%; bottom: 5%; background: rgba(255,251,242,.96); color: #3B2F28; border: 2px solid #3B2F28; border-radius: 14px; padding: 12px 14px 10px; font-size: 14px; line-height: 1.45; min-height: 3.2em; }
.tl-vn .box .nm { position: absolute; top: -13px; left: 12px; background: var(--nm, #C98F52); color: #fff; border: 2px solid #3B2F28; border-radius: 999px; padding: 0 10px; font-size: 12px; font-weight: 700; }
.tl-vn .cap { position: absolute; left: 0; right: 0; bottom: 0; background: rgba(46,36,32,.85); color: #FFF6E6; text-align: center; padding: 10px; font-size: 14px; }
.tl-vn .opts { position: absolute; left: 0; right: 0; top: 34%; display: flex; justify-content: center; gap: 8px; }
.tl-vn .opts span { background: #FFFDF7; color: #3B2F28; border: 2px solid #3B2F28; border-radius: 12px; padding: 6px 12px; font-weight: 700; font-size: 13px; }
.tl-vn .tag { position: absolute; top: 8px; left: 8px; font: 600 11px var(--mono); background: rgba(0,0,0,.45); color: #fff; border-radius: 6px; padding: 2px 6px; }
.tl-prompt textarea { width: 100%; min-height: 72px; }
.tl-draft { margin-top: 8px; font-size: 13px; max-height: 220px; overflow: auto; border-radius: 10px; background: var(--chip); padding: 8px 10px; }
.tl-draft ol { margin: 4px 0 0; padding-left: 20px; }
.tl-warn { color: var(--warn); font-size: 13px; margin: 4px 0; }
.tl-flow { display: flex; align-items: stretch; gap: 0; overflow-x: auto; padding: 6px 2px 10px; }
.tl-flow .node { flex: none; width: 168px; border: 2px solid var(--line); border-radius: 14px; padding: 10px; background: var(--panel); cursor: pointer; display: grid; gap: 4px; align-content: start; }
.tl-flow .node.fixed { cursor: default; background: var(--chip); border-style: dashed; }
.tl-flow .node.sel { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent); }
.tl-flow .node b { font-family: var(--display); font-size: 15px; }
.tl-flow .node .st { font-size: 12px; }
.tl-flow .node .st.new { color: var(--live); font-weight: 700; }
.tl-flow .arr { flex: none; align-self: center; width: 26px; text-align: center; color: var(--muted); font-size: 18px; }
.tl-switch { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; }
.tl-tut { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); gap: 14px; align-items: start; }
@media (max-width: 1000px) { .tl-tut { grid-template-columns: minmax(0, 1fr); } }
.tl-tstep { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 10px; align-items: start; border: 1px solid var(--line); border-radius: 14px; padding: 10px 12px; background: var(--panel); margin-bottom: 8px; }
.tl-tstep.off { opacity: .5; }
.tl-tstep .num { width: 30px; height: 30px; border-radius: 50%; background: var(--accent); color: var(--accent-ink, #fff); display: grid; place-items: center; font-weight: 800; }
.tl-tstep .grid2 { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 6px 8px; align-items: center; font-size: 13px; }
.tl-tstep .grid2 > span { color: var(--muted); font-weight: 600; }
.tl-tstep input[type=text] { width: 100%; }
.tl-map { width: 100%; aspect-ratio: 4 / 3; border-radius: 14px; border: 1px solid var(--line); background: radial-gradient(ellipse at 50% 55%, #cfe6b0 0 58%, #a9d7e8 59%); }
.tl-check { border-radius: 14px; background: rgba(255,251,242,.96); color: #3B2F28; border: 2px solid #3B2F28; padding: 10px 12px; font-size: 13px; }
.tl-check li { margin: 3px 0; }
.tl-check li.cur { font-weight: 800; }
.tl-check .where { font-size: 12px; color: #6D6259; margin-left: 18px; }
.tl-empty { padding: 30px; text-align: center; color: var(--muted); }
`;

export function createTimeline(ctx) {
  // ctx = { saveSoon, busy, writable, onChange, scenes: () => base.scenes, cast: () => CAST, thumb, colors }
  const S = {
    file: null, tutFile: null,              // 게임에 들어간 것 (파일)
    work: null, tut: null,                  // 고치는 것
    names: { player: '주인공', narrator: '해설' }, colors: { player: '#5C8FD6' },
    items: [], itemNames: {},
    sel: null, stepSel: null, open: new Set(),
    proSel: null, ready: false, panes: {},
    draft: null, drafting: false, sample: undefined,
    max: false,
  };

  // ---------- 불러오기 ----------
  async function load() {
    const [file, tut, itemsJson, ...vs] = await Promise.all([
      fetch(L.STORYLINE_FILE).then(r => r.json()),
      fetch('assets/intro/tutorial.json').then(r => r.json()),
      fetch('assets/data/items.json').then(r => r.json()).catch(() => ({})),
      ...VILLAGER_FILES.map(f => fetch(f).then(r => r.json()).catch(() => null)),
    ]);
    S.file = file; S.tutFile = tut;
    S.work = { milestones: clone(file.milestones ?? []), prologue: clone(file.prologue ?? { on: false, beats: [] }) };
    S.tut = clone({ steps: tut.steps, stuck: tut.stuck, reward: tut.reward, cards: tut.cards });
    for (const v of vs) if (v?.slug) { S.names[v.slug] = v.name; if (v.color) S.colors[v.slug] = v.color; }
    const cat = { fish: 'fish', bugs: 'bug', fossils: 'fossil', fruits: 'fruit', shells: 'shell', mats: 'mat', tools: 'tool', furniture: 'furn', seeds: 'seed' };
    for (const [k, p] of Object.entries(cat)) for (const it of itemsJson[k] ?? []) if (it.slug) { const id = `${p}.${it.slug}`; S.items.push(id); S.itemNames[id] = `${it.emoji ?? ''} ${it.name}`.trim(); }
    S.sel = S.work.milestones[0]?.id ?? null;
    S.proSel = S.work.prologue.beats?.[0]?.id ?? null;
    S.ready = true;
  }
  const cast = () => [{ slug: 'player', name: '주인공' }, ...Object.entries(S.names).filter(([k]) => k !== 'player' && k !== 'narrator').map(([slug, name]) => ({ slug, name }))];
  const sceneList = () => Object.values(ctx.scenes?.() ?? {}).map(s => ({ id: s.id, title: s.title }));
  const sceneTitle = id => ctx.scenes?.()?.[id]?.title ?? id;

  // ---------- 저장 ----------
  const saveLine = () => ctx.saveSoon('storyline/main', () => ({ milestones: S.work.milestones, prologue: S.work.prologue, status: 'editing' }));
  const saveTut = () => ctx.saveSoon('tutorial/main', () => ({ ...S.tut, status: 'editing' }));
  function touched(which = 'line') { (which === 'tut' ? saveTut : saveLine)(); ctx.onChange?.(); }

  /** 반영 뒤 바뀐 것 → [{ key, label, what }] (편집기 머리 상태 칸) */
  function changes() {
    if (!S.ready) return [];
    const out = [];
    const fm = Object.fromEntries((S.file.milestones ?? []).map(m => [m.id, m]));
    const wm = Object.fromEntries(S.work.milestones.map(m => [m.id, m]));
    for (const id of new Set([...Object.keys(fm), ...Object.keys(wm)])) {
      const what = !fm[id] ? '새 마일스톤' : !wm[id] ? '뺌' : canon(fm[id]) !== canon(wm[id]) ? '고침' : null;
      if (what) out.push({ key: `storyline/${id}`, label: `⏱ ${wm[id]?.title ?? fm[id]?.title ?? id}`, what, tab: 'timeline' });
    }
    if (canon(S.file.prologue) !== canon(S.work.prologue)) out.push({ key: 'storyline/prologue', label: '🌅 프롤로그', what: '고침', tab: 'prologue' });
    const ft = { steps: S.tutFile.steps, stuck: S.tutFile.stuck, reward: S.tutFile.reward, cards: S.tutFile.cards };
    if (canon(ft) !== canon(S.tut)) out.push({ key: 'tutorial/main', label: '🧭 튜토리얼', what: '고침', tab: 'tutorial' });
    return out;
  }

  /** 저장소 문서가 오면 (다른 창에서 고친 것 · 다시 열었을 때) */
  function fromStore(path, d) {
    if (!S.ready || !d || ctx.busy()) return;
    if (path === 'storyline/main' && d.milestones) {
      const next = { milestones: d.milestones, prologue: d.prologue ?? S.work.prologue };
      if (canon(next) === canon(S.work)) return;
      S.work = clone(next);
      if (!S.work.milestones.some(m => m.id === S.sel)) S.sel = S.work.milestones[0]?.id ?? null;
      renderTimeline(); renderPrologue();
    }
    if (path === 'tutorial/main' && d.steps) {
      const next = { steps: d.steps, stuck: d.stuck, reward: d.reward, cards: d.cards };
      if (canon(next) === canon(S.tut)) return;
      S.tut = clone(next); renderTutorial();
    }
  }

  // ================= 공용 VN 스텝 편집기 =================
  /** host 에 스텝 편집기를 그린다. scene = { steps, place }, onEdit = 고친 뒤 부름 */
  function stepEditor(host, scene, onEdit) {
    const steps = scene.steps ??= [];
    const ids = () => steps.map(s => s.id);
    const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
    const whoOpts = (cur, extra = '') => `${extra}${cast().map(c => opt(c.slug, c.name, cur)).join('')}`;
    const stepLabel = s => `${L.STEP_KINDS[s.kind]?.icon ?? ''} ${s.id}`;
    const targetOpts = cur => opt('place', '기준 자리', cur) + opt('group', '모인 배우 가운데', cur) + cast().map(c => opt(c.slug, c.name, cur)).join('');
    function summary(s) {
      const n = w => S.names[w] ?? w;
      switch (s.kind) {
        case 'say': return `<b>${esc(n(s.who))}</b> ${L.FACES[s.face]?.emoji ?? ''} 「${esc(s.text || '…')}」`;
        case 'narrate': return `<i>${esc(s.text || '…')}</i>`;
        case 'choice': return `${esc(s.prompt || '고르기')} → ${(s.options ?? []).map(o => `[${esc(o.label)}]`).join(' ')}`;
        case 'actor': return `<b>${esc(n(s.who))}</b> ${s.hide ? '퇴장' : s.to ? `${s.at ? `(${s.at}) → ` : ''}(${s.to}) ${SR.MOTIONS[s.do] ?? '걷기'}` : s.at ? `(${s.at}) 에 ${SR.MOTIONS[s.do ?? 'idle']}` : SR.MOTIONS[s.do ?? 'idle'] ?? ''}`;
        case 'camera': return `${SR.CAM_SIZES[s.size]?.label ?? s.size} · ${esc(n(s.target) ?? '')} · ${SR.CAM_MOVES[s.move] ?? ''}${s.angle ? ` · ${s.angle}°` : ''}`;
        case 'effect': return [s.transition && SR.TRANSITIONS[s.transition], s.music && `🎵 ${SR.MUSIC[s.music] ?? s.music}`, s.sfx && `🔊 ${s.sfx}`, Number(s.wait) > 0 && `⏸ ${s.wait}초`].filter(Boolean).join(' · ') || '연출';
        case 'quest': return s.op === 'done' ? `끝내기 ${esc(s.quest?.id ?? '')}` : `📌 「${esc(s.quest?.title ?? '')}」 ${L.GOALS[s.quest?.goal?.type]?.label ?? ''} ${s.quest?.goal?.n ?? ''}`;
        case 'give': return `${s.item ? esc(S.itemNames[s.item] ?? s.item) + ` ×${s.n ?? 1}` : ''}${s.acorns ? ` 🌰 ${s.acorns}` : ''}`;
        case 'scene': return `🎬 ${esc(s.scene ?? '')} ${esc(sceneTitle(s.scene))}`;
        case 'jump': return `↪ ${esc(s.to ?? '')}`;
        case 'memo': return `<span class="muted">${esc(s.text || '메모')}</span>`;
        default: return s.kind;
      }
    }
    function xz(label, key, s) {
      const v = Array.isArray(s[key]) ? s[key] : null;
      return `<label class="tl-field"><span>${label}</span><span class="row2"><label class="row2"><input type="checkbox" data-xz-on="${key}" ${v ? 'checked' : ''}> 쓰기</label>
        x <input type="number" step="0.5" data-xz="${key}" data-i="0" value="${v?.[0] ?? 0}" ${v ? '' : 'disabled'}> z <input type="number" step="0.5" data-xz="${key}" data-i="1" value="${v?.[1] ?? 0}" ${v ? '' : 'disabled'}></span></label>`;
    }
    function body(s) {
      const f = (label, html) => `<label class="tl-field"><span>${label}</span>${html}</label>`;
      switch (s.kind) {
        case 'say': return `<div class="row2">${f('누가', `<select data-k="who">${whoOpts(s.who)}</select>`)}${f('이름표 (비우면 이름)', `<input type="text" data-k="name" value="${esc(s.name ?? '')}" placeholder="${esc(S.names[s.who] ?? '')}">`)}</div>
          <div class="tl-field"><span>표정</span><div class="tl-faces">${Object.entries(L.FACES).map(([k, v]) => `<button type="button" data-face="${k}" aria-pressed="${(s.face ?? 'normal') === k}">${v.emoji} ${v.label}</button>`).join('')}</div></div>
          ${f('대사 <small class="muted">({player} · {island} 자리 채우기)</small>', `<textarea data-k="text" rows="2">${esc(s.text ?? '')}</textarea>`)}`;
        case 'narrate': return f('해설 글', `<textarea data-k="text" rows="2">${esc(s.text ?? '')}</textarea>`);
        case 'choice': return `${f('묻는 말 (비워도 됨)', `<input type="text" data-k="prompt" value="${esc(s.prompt ?? '')}">`)}
          <div class="tl-field"><span>선택지 (2~4) → 고르면 갈 스텝</span>${(s.options ?? []).map((o, i) => `<div class="row2" style="margin-bottom:4px"><input type="text" data-opt="${i}" value="${esc(o.label ?? '')}" placeholder="답 ${i + 1}">
            <select data-opt-to="${i}">${opt('', '바로 다음', o.to)}${opt('end', '씬 끝', o.to)}${steps.filter(x => x !== s).map(x => opt(x.id, stepLabel(x), o.to)).join('')}</select>
            <button type="button" class="tl-x" data-opt-del="${i}" title="빼기">✕</button></div>`).join('')}
            ${(s.options ?? []).length < 4 ? '<button type="button" class="btn ghost" data-opt-add>+ 선택지</button>' : ''}</div>`;
        case 'actor': return `<div class="row2">${f('배우', `<select data-k="who">${whoOpts(s.who)}</select>`)}${f('동작', `<select data-k="do">${Object.entries(SR.MOTIONS).map(([k, v]) => opt(k, v, s.do ?? 'idle')).join('')}</select>`)}
            ${f('바라보기', `<select data-k="face">${opt('', '그대로', s.face)}${opt('player', '주인공', s.face)}${opt('camera', '카메라', s.face)}${cast().filter(c => c.slug !== 'player').map(c => opt(c.slug, c.name, s.face)).join('')}${opt('180', '남(앞)', s.face)}${opt('0', '북(뒤)', s.face)}${opt('-90', '동', s.face)}${opt('90', '서', s.face)}</select>`)}</div>
          ${xz('서는 자리 (기준 자리에서 칸 — x 동쪽+, z 남쪽+)', 'at', s)}${xz('걸어갈 곳', 'to', s)}
          <div class="row2"><label class="row2"><input type="checkbox" data-k="hide" ${s.hide ? 'checked' : ''}> 퇴장 (사라지기)</label>
            ${f('이모티콘', `<input type="text" data-k="emote" value="${esc(s.emote ?? '')}" style="width:60px">`)}
            ${f('여기서 멈춰 보기(초)', `<input type="number" step="0.5" min="0" data-k="hold" value="${s.hold ?? ''}">`)}</div>
          <p class="small muted">오른쪽 무대 판을 누르면 서는 자리, Shift+누르기 = 걸어갈 곳.</p>`;
        case 'camera': return `<div class="row2">${f('구도', `<select data-k="size">${Object.entries(SR.CAM_SIZES).map(([k, v]) => opt(k, v.label, s.size)).join('')}</select>`)}
            ${f('대상', `<select data-k="target">${targetOpts(s.target)}</select>`)}${f('움직임', `<select data-k="move">${Object.entries(SR.CAM_MOVES).map(([k, v]) => opt(k, v, s.move)).join('')}</select>`)}</div>
          <label class="tl-field"><span>각도 ${s.angle ?? 0}° (0 = 남쪽에서 · 180 = 북쪽에서)</span><input type="range" min="-180" max="180" step="5" data-k="angle" data-num value="${s.angle ?? 0}"></label>
          <div class="row2">${f('높이', `<input type="number" step="0.5" data-k="height" data-num value="${s.height ?? 0}">`)}${f('거리(칸, 비우면 구도 기본)', `<input type="number" step="0.5" data-k="dist" data-num value="${s.dist ?? ''}">`)}</div>`;
        case 'effect': return `<div class="row2">${f('화면 전환', `<select data-k="transition">${opt('', '없음', s.transition)}${Object.entries(SR.TRANSITIONS).filter(([k]) => k !== 'cut').map(([k, v]) => opt(k, v, s.transition)).join('')}</select>`)}
            ${f('음악', `<select data-k="music">${Object.entries(SR.MUSIC).map(([k, v]) => opt(k, v, s.music ?? '')).join('')}</select>`)}
            ${f('효과음', `<input type="text" data-k="sfx" value="${esc(s.sfx ?? '')}" placeholder="door · shake · menu …" style="width:130px">`)}
            ${f('멈춤(초)', `<input type="number" min="0" step="0.5" data-k="wait" data-num value="${s.wait ?? ''}">`)}</div>`;
        case 'quest': {
          const q = s.quest ?? {}, g = q.goal ?? {}, rw = q.reward ?? {};
          return `<div class="row2">${f('할 일', `<select data-k="op">${opt('start', '주기', s.op)}${opt('done', '끝내기', s.op)}</select>`)}${f('퀘스트 id', `<input type="text" data-q="id" value="${esc(q.id ?? '')}" placeholder="q-…">`)}</div>
          ${s.op === 'done' ? '' : `${f('제목 (화면 오른쪽 위 📌)', `<input type="text" data-q="title" value="${esc(q.title ?? '')}">`)}
          <div class="row2">${f('목표', `<select data-g="type">${Object.entries(L.GOALS).map(([k, v]) => opt(k, v.label, g.type)).join('')}</select>`)}
            ${f('대상', `<input type="text" data-g="target" list="tl-items" value="${esc(g.target ?? '')}" placeholder="${esc(L.GOALS[g.type]?.hint ?? '')}">`)}${f('몇 번', `<input type="number" min="1" data-g="n" value="${g.n ?? 1}">`)}</div>
          <div class="row2">${f('보상 아이템', `<input type="text" data-r="item" list="tl-items" value="${esc(rw.item ?? '')}">`)}${f('개수', `<input type="number" min="1" data-r="n" value="${rw.n ?? 1}">`)}${f('🌰 도토리', `<input type="number" min="0" step="50" data-r="acorns" value="${rw.acorns ?? ''}">`)}</div>`}`;
        }
        case 'give': return `<div class="row2">${f('아이템', `<input type="text" data-k="item" list="tl-items" value="${esc(s.item ?? '')}" placeholder="tool.rod">`)}${f('개수', `<input type="number" min="1" data-k="n" data-num value="${s.n ?? 1}">`)}${f('🌰 도토리', `<input type="number" min="0" step="50" data-k="acorns" data-num value="${s.acorns ?? ''}">`)}</div>
          <p class="small muted">${esc(S.itemNames[s.item] ?? '')}</p>`;
        case 'scene': return `${f('컷신', `<select data-k="scene">${opt('', '고르기…', s.scene)}${sceneList().map(c => opt(c.id, `${c.id} ${c.title}`, s.scene)).join('')}</select>`)}${f('연출안 (비우면 게임에 든 것)', `<input type="text" data-k="take" value="${esc(s.take ?? '')}" style="width:60px">`)}`;
        case 'jump': return f('어디로', `<select data-k="to">${opt('end', '씬 끝', s.to)}${steps.filter(x => x !== s).map(x => opt(x.id, stepLabel(x), s.to)).join('')}</select>`);
        case 'memo': return f('메모 (게임에 안 나옴)', `<textarea data-k="text" rows="3">${esc(s.text ?? '')}</textarea>`);
      }
      return '';
    }
    function draw() {
      const warn = L.checkMilestone({ id: 'x', title: 'x', at: 0, ...scene, steps }, { scenes: Object.keys(ctx.scenes?.() ?? {}), items: new Set(S.items) });
      host.innerHTML = `<datalist id="tl-items">${S.items.map(id => `<option value="${id}">${esc(S.itemNames[id])}</option>`).join('')}<option value="fish">물고기 모두</option><option value="bug">곤충 모두</option></datalist>
        ${warn.length ? `<p class="tl-warn">⚠ ${warn.map(esc).join(' · ')}</p>` : ''}
        <div class="tl-steps">${steps.map((s, i) => {
          const k = L.STEP_KINDS[s.kind] ?? {};
          const open = S.open.has(s.id);
          return `<div class="tl-step ${S.stepSel === s.id ? 'sel' : ''}" style="--c:${STEP_COLORS[k.group] ?? '#999'}" data-step="${esc(s.id)}">
            <div class="tl-step-head" data-toggle><span class="ic">${k.icon ?? '?'}</span><span class="sum">${summary(s)}</span><span class="sid">${i + 1} · ${esc(s.id)}</span>
              <span class="tools edit-only"><button type="button" data-mv="-1" title="위로">↑</button><button type="button" data-mv="1" title="아래로">↓</button><button type="button" data-dup title="복제">⧉</button><button type="button" data-del title="빼기">✕</button></span></div>
            ${open ? `<div class="tl-step-body">${body(s)}</div>` : ''}</div>`;
        }).join('') || '<div class="tl-empty">스텝이 없어요. 아래에서 더하거나 ✨ 프롬프트로 초안을 만들어 보세요.</div>'}</div>
        <div class="tl-add edit-only" style="margin-top:10px">${Object.entries(L.STEP_GROUPS).map(([g, gl]) => `<b>${gl}</b>${Object.entries(L.STEP_KINDS).filter(([, v]) => v.group === g).map(([k, v]) => `<button type="button" data-add="${k}" title="${esc(v.desc)}">${v.icon} ${v.label}</button>`).join('')}`).join('')}</div>`;
    }
    const find = el => steps.find(s => s.id === el.closest('[data-step]')?.dataset.step);
    const changed = (redraw = false) => { onEdit(); if (redraw) draw(); };
    host.onclick = e => {
      const s = find(e.target);
      const add = e.target.closest('[data-add]');
      if (add) {
        const kind = add.dataset.add;
        const ns = { id: L.newId(), kind, ...({ say: { who: steps.findLast(x => x.kind === 'say')?.who ?? 'bamtol', face: 'normal', text: '' }, camera: { size: 'medium', target: 'group', angle: 0, move: 'static' }, actor: { who: 'player', at: [0, 0], do: 'idle' }, choice: { prompt: '', options: [{ label: '응!' }, { label: '글쎄…' }] }, quest: { op: 'start', quest: { id: `q-${L.newId('')}`, title: '', goal: { type: 'catch', target: 'fish', n: 1 }, reward: { acorns: 100 } } }, give: { item: '', n: 1 }, jump: { to: 'end' } }[kind] ?? {}) };
        const at = S.stepSel ? steps.findIndex(x => x.id === S.stepSel) + 1 : steps.length;
        steps.splice(at > 0 ? at : steps.length, 0, ns);
        S.stepSel = ns.id; S.open.add(ns.id);
        changed(true);
        host.querySelector(`[data-step="${ns.id}"] textarea, [data-step="${ns.id}"] input[type=text]`)?.focus();
        return;
      }
      if (!s) return;
      const i = steps.indexOf(s);
      if (e.target.closest('[data-mv]')) { const d = Number(e.target.closest('[data-mv]').dataset.mv), j = i + d; if (j >= 0 && j < steps.length) { steps.splice(i, 1); steps.splice(j, 0, s); changed(true); } return; }
      if (e.target.closest('[data-dup]')) { const c = { ...clone(s), id: L.newId() }; steps.splice(i + 1, 0, c); S.stepSel = c.id; changed(true); return; }
      if (e.target.closest('[data-del]')) { steps.splice(i, 1); changed(true); return; }
      const face = e.target.closest('[data-face]');
      if (face) { s.face = face.dataset.face; changed(true); return; }
      if (e.target.closest('[data-opt-add]')) { (s.options ??= []).push({ label: '' }); changed(true); return; }
      const od = e.target.closest('[data-opt-del]');
      if (od) { s.options.splice(Number(od.dataset.optDel), 1); changed(true); return; }
      if (e.target.closest('[data-toggle]')) {
        if (S.open.has(s.id) && S.stepSel === s.id) S.open.delete(s.id); else S.open.add(s.id);
        S.stepSel = s.id; draw(); onEdit(true);
      }
    };
    host.oninput = host.onchange = e => {
      const t = e.target, s = find(t);
      if (!s) return;
      const v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.k) {
        const k = t.dataset.k;
        if (t.type === 'checkbox') { if (v) s[k] = true; else delete s[k]; }
        else if (t.dataset.num || t.type === 'number') { if (v === '') delete s[k]; else s[k] = Number(v); }
        else if (v === '' && k !== 'text') delete s[k]; else s[k] = v;
      } else if (t.dataset.xzOn) {
        const k = t.dataset.xzOn;
        if (v) s[k] = s[k] ?? [0, 0]; else delete s[k];
      } else if (t.dataset.xz) { const k = t.dataset.xz; (s[k] ??= [0, 0])[Number(t.dataset.i)] = Number(v); }
      else if (t.dataset.opt != null) s.options[Number(t.dataset.opt)].label = v;
      else if (t.dataset.optTo != null) { const o = s.options[Number(t.dataset.optTo)]; if (v) o.to = v; else delete o.to; }
      else if (t.dataset.q) (s.quest ??= {})[t.dataset.q] = v;
      else if (t.dataset.g) { const g = ((s.quest ??= {}).goal ??= {}); g[t.dataset.g] = t.type === 'number' ? Number(v) : v; }
      else if (t.dataset.r) { const r = ((s.quest ??= {}).reward ??= {}); if (v === '') delete r[t.dataset.r]; else r[t.dataset.r] = t.type === 'number' ? Number(v) : v; }
      const redraw = e.type === 'change' && (t.tagName === 'SELECT' || t.type === 'checkbox');
      // 머리 요약만 바로 고친다 (입력 중 포커스 유지)
      const head = host.querySelector(`[data-step="${CSS.escape(s.id)}"] .sum`);
      if (head) head.innerHTML = summary(s);
      changed(redraw);
    };
    draw();
    return {
      draw,
      /** 무대 판을 눌러 배우 자리 넣기 */
      setXZ(x, z, to) { const s = steps.find(q => q.id === S.stepSel); if (s?.kind !== 'actor') return false; s[to ? 'to' : 'at'] = [x, z]; onEdit(); draw(); return true; },
    };
  }

  // ---------- 무대 판 (위에서 본 자리) · VN 미리 보기 ----------
  /** steps[0..upto] 를 쌓아 배우 자리·카메라·대사 */
  function stateAt(steps, upto) {
    const actors = {}; let cam = { size: 'medium', target: 'group', angle: 0 }, say = null, cap = null, choice = null, music = '';
    for (let i = 0; i <= upto && i < steps.length; i++) {
      const s = steps[i];
      if (s.kind === 'actor') { const a = (actors[s.who] ??= { at: [0, 0] }); if (s.at) a.at = s.at; if (s.to) a.to = s.to; else delete a.to; a.hide = !!s.hide; if (s.emote) a.emote = s.emote; }
      if (s.kind === 'camera') cam = { ...cam, ...s };
      if (s.kind === 'effect' && s.music) music = s.music;
      if (s.kind === 'say') { say = s; cap = null; choice = null; if (s.who !== 'narrator') { const a = (actors[s.who] ??= { at: [0, 0] }); a.emote = L.FACES[s.face]?.emoji ?? ''; } }
      if (s.kind === 'narrate') { cap = s.text; say = null; choice = null; }
      if (s.kind === 'choice') { choice = s; }
    }
    for (const a of Object.values(actors)) if (a.to) { a.at = a.to; }
    return { actors, cam, say, cap, choice, music };
  }
  const SKIES = { dawn: ['#C9B6E4', '#FFE2C8'], morning: ['#9FD3EC', '#E9F6FF'], afternoon: ['#7EC3EA', '#DFF2FF'], evening: ['#F2A65A', '#FFE0B0'], night: ['#1C2547', '#4A4F7A'], '': ['#9FD3EC', '#E9F6FF'] };
  function drawStage(svg, steps, sel, place) {
    const i = Math.max(0, steps.findIndex(s => s.id === sel));
    const st = stateAt(steps, i);
    const R = 7, P = v => ((v + R) / (2 * R)) * 100;
    const ang = ((st.cam.angle ?? 0) * Math.PI) / 180, cd = (SR.CAM_SIZES[st.cam.size]?.dist ?? 6) / 2.2;
    const tgt = st.actors[st.cam.target]?.at ?? [0, 0];
    const cx = tgt[0] + Math.sin(ang) * cd, cz = tgt[1] + Math.cos(ang) * cd;
    let html = '';
    for (let g = -R; g <= R; g++) html += `<line x1="${P(g)}" y1="0" x2="${P(g)}" y2="100" stroke="rgba(0,0,0,.06)" stroke-width=".3"/><line y1="${P(g)}" x1="0" y2="${P(g)}" x2="100" stroke="rgba(0,0,0,.06)" stroke-width=".3"/>`;
    html += `<circle cx="50" cy="50" r="2" fill="none" stroke="#3B2F28" stroke-width=".5" stroke-dasharray="1 1"/><text x="52" y="48" font-size="3" fill="#3B2F28">${esc(SR.PLACES[place] ?? place ?? '')}</text>`;
    html += `<line x1="${P(cx)}" y1="${P(cz)}" x2="${P(tgt[0])}" y2="${P(tgt[1])}" stroke="#C9701F" stroke-width=".6" stroke-dasharray="1.5 1"/><text x="${P(cx)}" y="${P(cz)}" font-size="5" text-anchor="middle" dominant-baseline="middle">🎥</text>`;
    for (const s of steps.slice(0, i + 1)) if (s.kind === 'actor' && s.at && s.to) html += `<line x1="${P(s.at[0])}" y1="${P(s.at[1])}" x2="${P(s.to[0])}" y2="${P(s.to[1])}" stroke="${S.colors[s.who] ?? '#555'}" stroke-width=".7" marker-end="url(#tl-arr)" opacity=".7"/>`;
    for (const [who, a] of Object.entries(st.actors)) {
      if (a.hide) continue;
      html += `<g><circle cx="${P(a.at[0])}" cy="${P(a.at[1])}" r="3.2" fill="${S.colors[who] ?? '#999'}" stroke="#3B2F28" stroke-width=".5"/><text x="${P(a.at[0])}" y="${P(a.at[1]) + 7}" font-size="3.2" text-anchor="middle" fill="#3B2F28" font-weight="700">${esc(S.names[who] ?? who)}</text>${a.emote ? `<text x="${P(a.at[0])}" y="${P(a.at[1]) - 4.5}" font-size="4" text-anchor="middle">${esc(a.emote)}</text>` : ''}</g>`;
    }
    svg.innerHTML = `<defs><marker id="tl-arr" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#3B2F28"/></marker></defs>${html}<text x="2" y="4" font-size="3" fill="#6D6259">북 ↑ · 한 칸 = 격자 1</text>`;
    return st;
  }
  function drawVN(box, steps, sel) {
    const i = Math.max(0, steps.findIndex(s => s.id === sel));
    const st = stateAt(steps, i);
    const [a, b] = SKIES[st.music] ?? SKIES[''];
    box.style.setProperty('--skyA', a); box.style.setProperty('--skyB', b);
    const shown = Object.entries(st.actors).filter(([, x]) => !x.hide).slice(0, 5);
    const thumb = w => w === 'player' ? 'assets/renders/player_thumb.png' : `assets/renders/${w}_thumb.png`;
    box.innerHTML = `<span class="tag">${i + 1}/${steps.length} · ${esc(SR.CAM_SIZES[st.cam.size]?.label ?? '')}</span>
      <div class="actors">${shown.map(([w, x]) => `<figure class="${st.say && st.say.who !== w ? 'dim' : ''}"><span class="emo">${esc(x.emote ?? '')}</span><img src="${thumb(w)}" alt="" onerror="this.style.visibility='hidden'"><figcaption>${esc(S.names[w] ?? w)}</figcaption></figure>`).join('')}</div>
      ${st.choice && steps[i]?.kind === 'choice' ? `<div class="opts">${(st.choice.options ?? []).map(o => `<span>${esc(o.label)}</span>`).join('')}</div>` : ''}
      ${st.say ? `<div class="box" style="--nm:${S.colors[st.say.who] ?? '#C98F52'}"><span class="nm">${esc(st.say.name || S.names[st.say.who] || st.say.who)}</span>${esc(fillPreview(st.say.text))}</div>` : st.cap ? `<div class="cap">${esc(fillPreview(st.cap))}</div>` : ''}`;
  }
  const fillPreview = t => String(t ?? '').replace(/\{player(?::[^}]*)?\}/g, '여름').replace(/\{island(?::[^}]*)?\}/g, '세렌디피티 섬');

  // ---------- 오른쪽 칸: 미리 보기 + 프롬프트 ----------
  function sidePanel(host, scene, { onApply, at = 10 }) {
    host.innerHTML = `<div class="tl-card"><h3>👀 미리 보기</h3>
        <div class="tl-vn" data-vn></div>
        <div class="row2" style="margin:8px 0"><button type="button" class="btn ghost" data-prev>◀</button><button type="button" class="btn" data-play>▶ 차례로 보기</button><button type="button" class="btn ghost" data-next>▶</button>
          ${globalThis.__storyEmbed ? `<button type="button" class="btn ghost" data-game-live title="저장된 이 씬을 게임에서 바로 틀어요 (주인 계정)">🎮 게임에서 보기</button>` : location.protocol.startsWith('http') && !window.claude ? `<a class="btn ghost" data-game target="_blank" rel="noopener">🎮 게임에서 보기</a>` : ''}</div>
        <svg class="tl-stage" viewBox="0 0 100 100" data-stage aria-label="위에서 본 무대 — 누르면 고른 배우 스텝의 자리"></svg>
        <p class="small muted">위에서 본 무대: 배우 자리 · 걷는 길 · 🎥 카메라 쪽. 배우 스텝을 고르고 누르면 자리, Shift+누르기 = 걸어갈 곳.</p></div>
      <div class="tl-card tl-prompt"><h3>✨ 프롬프트로 바로 연출</h3>
        <textarea data-prompt placeholder="예: 해질녘 부두에서 두부가 처음 등장, 낚싯대를 건네준다">${esc(S.lastPrompt ?? '')}</textarea>
        <div class="row2" style="margin-top:6px"><button type="button" class="btn primary edit-only" data-draft>초안 만들기</button><span class="small muted" data-how></span></div>
        <div data-out></div></div>`;
    const steps = () => scene.steps ?? [];
    const vn = host.querySelector('[data-vn]'), stage = host.querySelector('[data-stage]');
    let timer = null;
    const redraw = () => { drawVN(vn, steps(), S.stepSel); drawStage(stage, steps(), S.stepSel, scene.place); const g = host.querySelector('[data-game]'); if (g) g.href = `index.html?tl=${encodeURIComponent(scene.id ?? '')}&storyline=draft`; };
    const go = d => { const i = steps().findIndex(s => s.id === S.stepSel); const n = steps()[Math.max(0, Math.min(steps().length - 1, i + d))]; if (n) { S.stepSel = n.id; onApply('select'); } };
    host.querySelector('[data-prev]').onclick = () => go(-1);
    // 게임 안 편집기: 저장이 끝난 뒤 이 씬 id 를 남기고 게임으로 (storyline 이 takePreviewId 로 한 번 튼다)
    const live = host.querySelector('[data-game-live]');
    if (live) live.onclick = () => { try { sessionStorage.setItem('island-tl-preview', scene.id ?? ''); } catch {} setTimeout(() => { location.hash = ''; }, 900); };
    host.querySelector('[data-next]').onclick = () => go(1);
    host.querySelector('[data-play]').onclick = e => {
      if (timer) { clearInterval(timer); timer = null; e.target.textContent = '▶ 차례로 보기'; return; }
      S.stepSel = steps()[0]?.id; onApply('select');
      e.target.textContent = '⏸ 멈춤';
      timer = setInterval(() => {
        const i = steps().findIndex(s => s.id === S.stepSel);
        let j = i + 1; while (j < steps().length && !['say', 'narrate', 'choice', 'actor', 'camera'].includes(steps()[j].kind)) j++;
        if (j >= steps().length) { clearInterval(timer); timer = null; e.target.textContent = '▶ 차례로 보기'; return; }
        S.stepSel = steps()[j].id; onApply('select');
      }, 1600);
    };
    stage.onclick = e => {
      const r = stage.getBoundingClientRect();
      const x = Math.round((((e.clientX - r.left) / r.width) * 14 - 7) * 2) / 2, z = Math.round((((e.clientY - r.top) / r.height) * 14 - 7) * 2) / 2;
      onApply('xz', { x, z, to: e.shiftKey });
    };
    const how = host.querySelector('[data-how]');
    getSample().then(sm => { how.textContent = sm ? '보는 사람의 Claude 로 만들어요' : '로컬 — 목업 초안 (낱말로 짐작)'; });
    host.querySelector('[data-draft]').onclick = async () => {
      const p = host.querySelector('[data-prompt]').value.trim();
      if (!p || S.drafting) return;
      S.lastPrompt = p; S.drafting = true;
      const out = host.querySelector('[data-out]');
      out.innerHTML = '<p class="small muted">초안을 만드는 중…</p>';
      try { S.draft = await makeDraft(p, at); }
      catch (err) { out.innerHTML = `<p class="tl-warn">초안을 못 만들었어요 (${esc(err.message)}). 목업으로 다시 만들어요.</p>`; S.draft = L.mockDraft(p, { cast: cast(), at }); }
      S.drafting = false;
      const d = S.draft;
      out.innerHTML = `<div class="tl-draft"><b>${esc(d.title)}</b> · ${esc(SR.PLACES[d.place] ?? d.place ?? '')} · ${d.when.map(c => esc(L.condText(c))).join(', ') || '조건 없음'}
        ${d.memo ? `<p class="small muted" style="margin:4px 0">${esc(d.memo)}</p>` : ''}
        <ol>${d.steps.map(s => `<li>${L.STEP_KINDS[s.kind].icon} ${esc(s.kind === 'say' ? `${S.names[s.who] ?? s.who}: ${s.text}` : s.kind === 'give' ? `${S.itemNames[s.item] ?? s.item ?? ''}${s.acorns ? ` 🌰${s.acorns}` : ''}` : s.kind === 'quest' ? `📌 ${s.quest?.title ?? ''}` : s.text ?? L.STEP_KINDS[s.kind].label)}</li>`).join('')}</ol></div>
        <div class="row2 edit-only" style="margin-top:6px"><button type="button" class="btn primary" data-use="replace">이 씬에 덮어쓰기</button><button type="button" class="btn" data-use="append">뒤에 붙이기</button>${onApply.canNew ? '<button type="button" class="btn ghost" data-use="new">새 마일스톤으로</button>' : ''}</div>`;
    };
    host.querySelector('[data-out]').onclick = e => { const u = e.target.closest('[data-use]'); if (u && S.draft) onApply('draft', { mode: u.dataset.use, draft: S.draft }); };
    redraw();
    return { redraw };
  }
  async function getSample() {
    if (S.sample !== undefined) return S.sample;
    S.sample = null;
    try { if (window.claude?.use) S.sample = await Promise.race([window.claude.use('sample'), new Promise(r => setTimeout(() => r(null), 4000))]); } catch { S.sample = null; }
    return S.sample;
  }
  async function makeDraft(prompt, at) {
    const sm = await getSample();
    if (!sm) return L.mockDraft(prompt, { cast: cast(), at });
    const ask = L.draftPrompt(prompt, { cast: cast(), places: SR.PLACES, items: S.items, scenes: sceneList().map(s => `${s.id}(${s.title})`) });
    const r = await sm(ask, { modelTier: 'quick', cache: false });
    return { ...L.parseDraft(r?.text ?? r), at };
  }
  function applyDraft(scene, { mode, draft }) {
    if (mode === 'append') scene.steps.push(...clone(draft.steps));
    else { scene.steps = clone(draft.steps); if (draft.place) scene.place = draft.place; if (draft.memo) scene.memo = draft.memo; }
    if (mode === 'replace' && draft.when?.length && 'when' in scene && !scene.when.length) scene.when = clone(draft.when);
    S.stepSel = scene.steps[0]?.id ?? null;
  }

  // ================= ⏱ 타임라인 탭 =================
  const msSel = () => S.work.milestones.find(m => m.id === S.sel) ?? null;
  function renderTimeline() {
    const pane = S.panes.timeline;
    if (!pane || !S.ready) return;
    const ms = S.work.milestones;
    const maxAt = Math.max(120, ...S.file.baseline.map(b => b.at), ...ms.map(m => Number(m.at) || 0));
    const ticks = S.max ? L.ticksFor(maxAt) : L.TICKS;
    const pos = m => `${L.axisPos(m, ticks) * 100}%`;
    const lanes = [...S.file.lanes, { id: 'milestone', label: '마일스톤', icon: '📍' }];
    const rows = lanes.map(ln => {
      if (ln.id === 'milestone') {
        const pins = ms.map((m, i) => ({ m, i })).sort((a, b) => a.m.at - b.m.at);
        const stack = []; const top = {};
        for (const { m } of pins) { const u = L.axisPos(m.at, ticks); let k = 0; while (stack[k] != null && u - stack[k] < 0.13) k++; stack[k] = u; top[m.id] = k; }
        const H = Math.max(1, stack.length) * 30 + 14;
        return `<div class="tl-lane" style="min-height:${H}px"><div class="tl-lane-name">📍 마일스톤<br><span class="small muted">끌어서 옮겨요</span></div><div class="tl-lane-body" data-pins>
          ${ms.map(m => `<button type="button" class="tl-pin ${m.id === S.sel ? 'sel' : ''}" data-pin="${esc(m.id)}" style="left:${pos(m.at)};top:${8 + top[m.id] * 30}px" title="${esc(m.title)} — ${L.fmtMin(m.at)}${(m.when ?? []).length ? ' · ' + m.when.map(c => L.condText(c, { ...S.names })).join(', ') : ''}">
            <i></i><span>${esc(m.title)} <span class="when">${L.fmtMin(m.at)}${(m.when ?? []).length ? ' +조건' : ''}</span></span></button>`).join('')}</div></div>`;
      }
      const items = S.file.baseline.filter(b => b.lane === ln.id && (S.max || b.at <= ticks.at(-1)));
      const stack = []; const rowOf = items.map(b => { const u = L.axisPos(b.at, ticks); let k = 0; while (stack[k] != null && u - stack[k] < 0.16) k++; stack[k] = u; return k; });
      const over = S.max ? 0 : S.file.baseline.filter(b => b.lane === ln.id && b.at > ticks.at(-1)).length;
      return `<div class="tl-lane" style="min-height:${Math.max(1, stack.length) * 26 + 10}px"><div class="tl-lane-name">${ln.icon} ${esc(ln.label)}${over ? `<span class="small muted">+${over} 뒤</span>` : ''}</div><div class="tl-lane-body">
        ${items.map((b, i) => `<span class="tl-chip ${b.est ? 'est' : ''} ${b.wip ? 'wip' : ''}" style="--c:${LANE_COLORS[ln.id]};left:${pos(b.at)};top:${5 + rowOf[i] * 26}px" title="${esc(b.label)} · ${b.est ? '약 ' : ''}${L.fmtMin(b.at)}${b.ref ? ` · ${b.ref}` : ''}${b.wip ? ` · 진행 중인 트랙 ${b.wip} — 여기서 겹쳐 고치지 않음` : ''}"><span class="t">${b.est ? '≈' : ''}${L.fmtMin(b.at)}</span>${esc(b.label)}</span>`).join('')}</div></div>`;
    }).join('');
    pane.innerHTML = `<div class="tlx">
      <div class="tl-card"><div class="tl-bar"><h2>⏱ 플레이어 기준 리얼타임 타임라인</h2><span class="grow"></span>
        <label class="small row2"><input type="checkbox" data-max ${S.max ? 'checked' : ''}> 2시간 뒤까지 (며칠째)</label>
        <button type="button" class="btn primary edit-only" data-new>+ 마일스톤</button></div>
        <p class="small muted" style="margin:6px 0 10px">가로축 = 게임을 처음 연 뒤 실제로 흐른 플레이 시간 (빠르기 ×12 — 게임 1시간 = 5분, 둘째 날 아침 ≈ 1시간 50분). 점선 칸(≈)은 코드에서 뽑은 어림값이고, 📍 마일스톤은 직접 등록한 것 — 그 시점이 지나고 발동 조건이 모두 맞으면 씬이 재생돼요.</p>
        <div class="tl-board"><div class="tl-grid">
          <div class="tl-axis">${ticks.map(t => `<span class="tl-tick" style="left:${pos(t)}">${L.tickLabel(t)}</span>`).join('')}</div>
          <div style="position:relative">${ticks.map(t => `<span class="tl-vline" style="left:calc(128px + (100% - 128px) * ${L.axisPos(t, ticks)})"></span>`).join('')}${rows}</div>
        </div></div></div>
      ${msSel() ? `<div class="tl-split"><div data-meta></div><div class="tl-card"><div class="tl-bar"><h3>🎞 씬 스텝 — ${esc(msSel().title)}</h3></div><div data-steps></div></div><div data-side></div></div>` : '<div class="tl-card tl-empty">마일스톤을 더하거나 위에서 하나를 골라 주세요.</div>'}
    </div>`;
    pane.querySelector('[data-max]').onchange = e => { S.max = e.target.checked; renderTimeline(); };
    pane.querySelector('[data-new]').onclick = () => addMilestone();
    bindPins(pane, ticks);
    const m = msSel();
    if (m) {
      renderMeta(pane.querySelector('[data-meta]'), m);
      mountScene(pane.querySelector('[data-steps]'), pane.querySelector('[data-side]'), m, { canNew: true, at: m.at });
    }
  }
  function addMilestone(draft) {
    const id = `m-${L.newId('')}`;
    const m = { id, title: draft?.title ?? '새 마일스톤', at: draft?.at ?? 10, when: clone(draft?.when ?? []), place: draft?.place ?? 'plaza', once: true, status: 'draft', memo: draft?.memo ?? '', steps: clone(draft?.steps ?? []) };
    S.work.milestones.push(m);
    S.sel = id; S.stepSel = m.steps[0]?.id ?? null;
    touched(); renderTimeline();
  }
  function bindPins(pane, ticks) {
    const body = pane.querySelector('[data-pins]');
    if (!body) return;
    let drag = null;
    body.onpointerdown = e => {
      const pin = e.target.closest('[data-pin]');
      if (!pin) return;
      const m = S.work.milestones.find(x => x.id === pin.dataset.pin);
      if (m.id !== S.sel) { S.sel = m.id; S.stepSel = null; }
      if (!ctx.writable()) { renderTimeline(); return; }
      drag = { m, pin, x0: e.clientX, moved: false };
      pin.setPointerCapture(e.pointerId); pin.classList.add('drag');
    };
    body.onpointermove = e => {
      if (!drag) return;
      if (Math.abs(e.clientX - drag.x0) > 3) drag.moved = true;
      if (!drag.moved) return;
      const r = body.getBoundingClientRect();
      const at = Math.round(L.axisMin((e.clientX - r.left) / r.width, ticks) * 2) / 2;
      drag.m.at = at;
      drag.pin.style.left = `${L.axisPos(at, ticks) * 100}%`;
      drag.pin.querySelector('.when').textContent = L.fmtMin(at);
    };
    body.onpointerup = () => { if (!drag) return; const moved = drag.moved; drag = null; if (moved) touched(); renderTimeline(); };
  }
  function renderMeta(host, m) {
    const opt = (v, l, c) => `<option value="${esc(v)}" ${String(c ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
    const tutSteps = S.tut.steps.map(s => [s.id, `${s.icon} ${s.label}`]);
    const argHtml = (c, i) => {
      switch (L.CONDITIONS[c.kind]?.arg) {
        case 'step': return `<select data-c="${i}" data-a="step">${tutSteps.map(([k, l]) => opt(k, l, c.step)).join('')}</select>`;
        case 'scene': return `<select data-c="${i}" data-a="scene">${sceneList().map(s => opt(s.id, `${s.id} ${s.title}`, c.scene)).join('')}</select>`;
        case 'milestone': return `<select data-c="${i}" data-a="milestone">${S.work.milestones.filter(x => x.id !== m.id).map(x => opt(x.id, x.title, c.milestone)).join('')}</select>`;
        case 'quest': return `<input type="text" data-c="${i}" data-a="quest" value="${esc(c.quest ?? '')}" placeholder="q-…" style="width:120px">`;
        case 'event': return `<select data-c="${i}" data-a="event">${Object.entries(L.EVENTS).map(([k, l]) => opt(k, l, c.event)).join('')}</select>`;
        case 'n': return `<input type="number" min="1" data-c="${i}" data-a="n" value="${c.n ?? 1}">일째`;
        case 'range': return `<input type="number" min="5" max="29" data-c="${i}" data-a="r0" value="${c.range?.[0] ?? 17}">–<input type="number" min="5" max="29" data-c="${i}" data-a="r1" value="${c.range?.[1] ?? 20}">시`;
        case 'place': return `<select data-c="${i}" data-a="place">${Object.entries(SR.PLACES).map(([k, l]) => opt(k, l, c.place)).join('')}</select> <input type="number" min="1" data-c="${i}" data-a="r" value="${c.r ?? 6}" title="칸">칸`;
        case 'item': return `<input type="text" list="tl-items" data-c="${i}" data-a="item" value="${esc(c.item ?? '')}" style="width:130px">`;
      }
      return '';
    };
    host.innerHTML = `<div class="tl-card"><h3>📍 마일스톤</h3>
      <label class="tl-field"><span>제목</span><input type="text" data-m="title" value="${esc(m.title)}"></label>
      <label class="tl-field"><span>시점 — 플레이 ${esc(L.fmtMin(m.at))} 이 지나면</span><span class="row2"><input type="number" min="0" step="0.5" data-m="at" value="${m.at}"> 분 <input type="range" min="0" max="${Math.max(120, m.at)}" step="0.5" data-m="at" value="${m.at}" style="flex:1"></span></label>
      <div class="tl-field"><span>발동 조건 (모두 맞아야 해요)</span>
        ${(m.when ?? []).map((c, i) => `<div class="tl-cond"><select data-c="${i}" data-a="kind">${Object.entries(L.CONDITIONS).map(([k, v]) => opt(k, v.label, c.kind)).join('')}</select>${argHtml(c, i)}<button type="button" class="tl-x edit-only" data-cdel="${i}" title="빼기">✕</button></div>`).join('') || '<p class="small muted" style="margin:0">조건 없음 — 시점만 지나면 (창·장면이 없을 때) 재생</p>'}
        <button type="button" class="btn ghost edit-only" data-cadd>+ 조건</button></div>
      <label class="tl-field"><span>기준 자리 (배우·카메라 좌표의 가운데)</span><select data-m="place">${Object.entries(SR.PLACES).map(([k, l]) => opt(k, l, m.place)).join('')}</select></label>
      <label class="row2 small"><input type="checkbox" data-m="once" ${m.once !== false ? 'checked' : ''}> 한 번만</label>
      <label class="row2 small"><input type="checkbox" data-m="off" ${m.off ? 'checked' : ''}> 잠시 끄기 (게임에서 안 나옴)</label>
      <label class="tl-field" style="margin-top:8px"><span>📝 스토리 메모</span><textarea data-m="memo" rows="3">${esc(m.memo ?? '')}</textarea></label>
      <div class="row2 edit-only"><button type="button" class="btn ghost" data-mdup>⧉ 복제</button><button type="button" class="btn ghost" data-mdel>🗑 지우기</button></div>
      <p class="small muted">id <code>${esc(m.id)}</code></p></div>`;
    host.oninput = host.onchange = e => {
      const t = e.target;
      if (t.dataset.m) {
        const k = t.dataset.m;
        if (t.type === 'checkbox') { if (k === 'once') m.once = t.checked; else if (t.checked) m[k] = true; else delete m[k]; }
        else m[k] = k === 'at' ? Math.max(0, Number(t.value) || 0) : t.value;
        touched();
        if (e.type === 'change' || k === 'at') { if (k === 'at') { host.querySelectorAll('[data-m=at]').forEach(x => { if (x !== t) x.value = m.at; }); renderPinsOnly(); } else if (k === 'title' || k === 'place') renderPinsOnly(); }
        return;
      }
      if (t.dataset.c != null) {
        const c = m.when[Number(t.dataset.c)], a = t.dataset.a, v = t.value;
        if (a === 'kind') { m.when[Number(t.dataset.c)] = { kind: v }; touched(); renderMeta(host, m); return; }
        if (a === 'r0' || a === 'r1') { c.range = c.range ?? [17, 20]; c.range[a === 'r0' ? 0 : 1] = Number(v); }
        else c[a] = ['n', 'r'].includes(a) ? Number(v) : v;
        touched();
      }
    };
    host.onclick = e => {
      if (e.target.closest('[data-cadd]')) { (m.when ??= []).push({ kind: 'tutorial', step: 'intro' }); touched(); renderMeta(host, m); }
      const cd = e.target.closest('[data-cdel]');
      if (cd) { m.when.splice(Number(cd.dataset.cdel), 1); touched(); renderMeta(host, m); }
      if (e.target.closest('[data-mdel]') && confirm(`「${m.title}」 마일스톤을 지울까요?`)) { S.work.milestones = S.work.milestones.filter(x => x !== m); S.sel = S.work.milestones[0]?.id ?? null; touched(); renderTimeline(); }
      if (e.target.closest('[data-mdup]')) { const c = { ...clone(m), id: `m-${L.newId('')}`, title: `${m.title} (복제)` }; S.work.milestones.push(c); S.sel = c.id; touched(); renderTimeline(); }
    };
  }
  function renderPinsOnly() { const pane = S.panes.timeline; const keep = pane.querySelector('[data-meta]'); const y = scrollY; renderTimelineKeepMeta(keep); scrollTo(0, y); }
  function renderTimelineKeepMeta(meta) {
    // 메타 칸(입력 중)은 그대로 두고 판만 다시 그린다
    const pane = S.panes.timeline;
    const board = pane.querySelector('.tl-board');
    if (!board) return;
    const tmp = document.createElement('div');
    S.panes.timeline = tmp; renderTimeline(); S.panes.timeline = pane;
    board.replaceWith(tmp.querySelector('.tl-board'));
    const maxAt = Math.max(120, ...S.file.baseline.map(b => b.at), ...S.work.milestones.map(m => Number(m.at) || 0));
    bindPins(pane, S.max ? L.ticksFor(maxAt) : L.TICKS);
  }

  /** 스텝 편집기 + 오른쪽 칸을 한 씬에 붙인다 */
  function mountScene(stepsHost, sideHost, scene, { canNew = false, at = 10, which = 'line' } = {}) {
    let side = null, ed = null;
    const onEdit = (selOnly) => { if (!selOnly) touched(which); side?.redraw(); };
    ed = stepEditor(stepsHost, scene, onEdit);
    const apply = (what, a) => {
      if (what === 'select') { ed.draw(); side.redraw(); stepsHost.querySelector('.tl-step.sel')?.scrollIntoView({ block: 'nearest' }); return; }
      if (what === 'xz') { if (!ed.setXZ(a.x, a.z, a.to)) ctx.toast?.('먼저 🧍 배우 스텝을 골라 주세요'); side.redraw(); return; }
      if (what === 'draft') {
        if (a.mode === 'new') { addMilestone(a.draft); return; }
        applyDraft(scene, a); touched(which);
        if (which === 'line') renderTimeline(); else renderPrologue();
      }
    };
    apply.canNew = canNew;
    side = sidePanel(sideHost, scene, { onApply: apply, at });
  }

  // ================= 🌅 프롤로그 탭 =================
  function renderPrologue() {
    const pane = S.panes.prologue;
    if (!pane || !S.ready) return;
    const P = S.work.prologue;
    const beats = P.beats ?? [];
    const b = beats.find(x => x.id === S.proSel) ?? beats[0];
    const live = x => (x.steps ?? []).some(s => s.kind !== 'memo');
    const fixed = (t, sub, link) => `<div class="node fixed"><b>${t}</b><span class="st muted">${sub}</span>${link ? `<a class="small" href="${link}">고치러 가기 →</a>` : ''}</div><span class="arr">→</span>`;
    const node = x => `<div class="node ${x === b ? 'sel' : ''}" data-beat="${esc(x.id)}"><b>${esc(x.title)}</b><span class="small muted">${esc(PRO_SLOTS[x.slot] ?? x.slot)}</span>
      <span class="st ${live(x) ? 'new' : ''}">${live(x) ? `✍ 새 씬 ${x.steps.length}스텝` : `옛 컷신 ${esc(x.replaces ?? '')} 그대로`}</span></div>`;
    // 고정 흐름(이름 창·밤톨 안내·첫날 할 일) 사이에 칸을 slot 순서대로 끼운다
    const bySlot = k => beats.filter(x => x.slot === k);
    const rest = beats.filter(x => !['named', 'guide-done', 'firstday-done'].includes(x.slot));
    const arr = t => `<span class="arr">${t ?? '→'}</span>`;
    const flow = [fixed('이름 정하기', '이름·섬 이름 창 (고정)'), ...bySlot('named').map(x => node(x) + arr()), fixed('밤톨 첫 안내', '주민 탭 밤톨 대사', '#villager/bamtol'),
      ...bySlot('guide-done').map(x => node(x) + arr()), fixed('첫날 할 일', '튜토리얼 탭', '#tutorial'), ...bySlot('firstday-done').map(x => node(x) + arr('→ 🌙 →')),
      ...rest.map((x, i) => `${i ? arr() : ''}${node(x)}`)].join('');
    pane.innerHTML = `<div class="tlx">
      <div class="tl-card"><div class="tl-bar"><h2>🌅 프롤로그</h2><span class="grow"></span>
        <label class="tl-switch edit-only"><input type="checkbox" data-on ${P.on ? 'checked' : ''}> 새 프롤로그 켜기</label>
        <button type="button" class="btn ghost edit-only" data-badd>+ 칸 더하기</button></div>
        <p class="small muted" style="margin:6px 0 10px">처음 하는 사람이 보는 첫 흐름. 칸에 스텝을 쓰고 「새 프롤로그 켜기」를 하면 그 칸의 옛 컷신 대신 이 씬이 재생돼요. 스텝이 빈 칸은 옛 컷신 그대로라, 한 칸씩 고쳐 나가도 돼요. ${P.on ? '<b style="color:var(--live)">지금 켜져 있어요.</b>' : '<b>지금 꺼져 있어요</b> — 게임엔 옛 컷신.'}</p>
        <div class="tl-flow">${flow}</div></div>
      ${b ? `<div class="tl-split"><div class="tl-card" data-bmeta></div><div class="tl-card"><h3>🎞 씬 스텝 — ${esc(b.title)}</h3><div data-steps></div></div><div data-side></div></div>` : ''}</div>`;
    pane.querySelector('[data-on]')?.addEventListener('change', e => { P.on = e.target.checked; touched(); renderPrologue(); });
    pane.querySelector('[data-badd]')?.addEventListener('click', () => { const x = { id: `p-${L.newId('')}`, title: '새 칸', slot: 'after-beat', after: beats.at(-1)?.id, place: 'plaza', memo: '', steps: [] }; beats.push(x); S.proSel = x.id; touched(); renderPrologue(); });
    pane.querySelector('.tl-flow').onclick = e => { const n = e.target.closest('[data-beat]'); if (n) { S.proSel = n.dataset.beat; S.stepSel = null; renderPrologue(); } };
    if (!b) return;
    const opt = (v, l, c) => `<option value="${esc(v)}" ${String(c ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
    const meta = pane.querySelector('[data-bmeta]');
    meta.innerHTML = `<h3>칸 정보</h3>
      <label class="tl-field"><span>제목</span><input type="text" data-b="title" value="${esc(b.title)}"></label>
      <label class="tl-field"><span>언제</span><select data-b="slot">${Object.entries(PRO_SLOTS).map(([k, l]) => opt(k, l, b.slot)).join('')}</select></label>
      ${['next-day', 'after-beat'].includes(b.slot) ? `<label class="tl-field"><span>앞 칸</span><select data-b="after">${beats.filter(x => x !== b).map(x => opt(x.id, x.title, b.after)).join('')}</select></label>` : ''}
      <label class="tl-field"><span>갈아 끼울 옛 컷신</span><select data-b="replaces">${opt('', '없음 (새로 더하는 칸)', b.replaces)}${sceneList().map(s => opt(s.id, `${s.id} ${s.title}`, b.replaces)).join('')}</select></label>
      <label class="tl-field"><span>기준 자리</span><select data-b="place">${Object.entries(SR.PLACES).map(([k, l]) => opt(k, l, b.place)).join('')}</select></label>
      <label class="tl-field"><span>📝 스토리 메모 (개정 방향)</span><textarea data-b="memo" rows="4">${esc(b.memo ?? '')}</textarea></label>
      <div class="row2 edit-only">${b.replaces ? `<button type="button" class="btn ghost" data-ref title="옛 컷신 컷을 스텝으로 옮겨 와서 고쳐 쓰기">옛 컷신을 스텝으로 가져오기</button>` : ''}<button type="button" class="btn ghost" data-bdel>🗑 칸 지우기</button></div>`;
    meta.oninput = meta.onchange = e => {
      const k = e.target.dataset.b; if (!k) return;
      if (e.target.value === '' && k !== 'memo' && k !== 'title') delete b[k]; else b[k] = e.target.value;
      touched();
      if (e.type === 'change' && k !== 'memo' && k !== 'title') renderPrologue();
    };
    meta.onclick = e => {
      if (e.target.closest('[data-bdel]') && confirm(`「${b.title}」 칸을 지울까요?`)) { P.beats = beats.filter(x => x !== b); S.proSel = P.beats[0]?.id; touched(); renderPrologue(); }
      if (e.target.closest('[data-ref]')) {
        if ((b.steps ?? []).length && !confirm('지금 스텝 뒤에 옛 컷신 내용을 붙일까요?')) return;
        b.steps = [...(b.steps ?? []), ...sceneToSteps(ctx.scenes?.()?.[b.replaces])];
        touched(); renderPrologue();
      }
    };
    b.id ??= `p-${L.newId('')}`;
    mountScene(pane.querySelector('[data-steps]'), pane.querySelector('[data-side]'), b, { at: 0 });
  }
  /** 옛 컷신(장면 파일 pick 연출안) → VN 스텝 (카메라·배우·이모티콘·자막을 옮겨 고쳐 쓰기 좋게) */
  function sceneToSteps(sc) {
    if (!sc) return [];
    const take = SR.takeOf(sc);
    const out = [{ id: L.newId(), kind: 'memo', text: `옛 컷신 ${sc.id} 「${sc.title}」 연출안 ${take?.key} 에서 가져옴 — ${sc.summary ?? ''}` }];
    for (const sh of take?.shots ?? []) {
      if (sh.transition || sh.music || sh.sfx) out.push({ id: L.newId(), kind: 'effect', ...(sh.transition ? { transition: sh.transition } : {}), ...(sh.music ? { music: sh.music } : {}), ...(sh.sfx ? { sfx: sh.sfx } : {}) });
      if (sh.cam) out.push({ id: L.newId(), kind: 'camera', size: sh.cam.size, target: sh.cam.target, angle: sh.cam.angle ?? 0, move: sh.cam.move ?? 'static', ...(sh.cam.dist ? { dist: sh.cam.dist } : {}) });
      for (const a of sh.actors ?? []) out.push({ id: L.newId(), kind: 'actor', who: a.who, ...(a.at ? { at: a.at } : {}), ...(a.to ? { to: a.to } : {}), ...(a.do ? { do: a.do } : {}), ...(a.face != null ? { face: String(a.face) } : {}), ...(a.hide ? { hide: true } : {}), ...(a.emote ? { emote: a.emote } : {}) });
      if (sh.caption) out.push({ id: L.newId(), kind: 'narrate', text: sh.caption });
      else out.push({ id: L.newId(), kind: 'effect', wait: sh.dur ?? 2 });
      if (sh.note) out.push({ id: L.newId(), kind: 'memo', text: `컷 ${sh.id}: ${sh.note}` });
    }
    return out;
  }

  // ================= 🧭 튜토리얼 탭 =================
  function renderTutorial() {
    const pane = S.panes.tutorial;
    if (!pane || !S.ready) return;
    const T = S.tut;
    const opt = (v, l, c) => `<option value="${esc(v)}" ${String(c ?? '') === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
    const BUILTIN = { intro: '밤톨 첫 안내를 들으면', tool: '도구를 들면', gather: '흔들기·줍기를 하면', catch: '물고기·곤충을 잡으면', sell: '상점에서 팔면', donate: '박물관에 기증하면', home: '집에 들어가면' };
    const on = T.steps.filter(s => !s.off);
    pane.innerHTML = `<div class="tlx"><div class="tl-card"><div class="tl-bar"><h2>🧭 튜토리얼 — 첫날 할 일</h2><span class="grow"></span>
        <button type="button" class="btn ghost edit-only" data-reset>코드 기본값으로</button><button type="button" class="btn primary edit-only" data-sadd>+ 단계</button></div>
        <p class="small muted" style="margin:6px 0 0">왼쪽 「첫날 할 일」 목록의 단계·순서·문구·화살표·완료 조건. 끈 단계는 목록에서 빠져요. 「밤톨 이야기 듣기」는 첫 안내 대화와 묶여 있어 늘 첫 단계예요. 지금 켠 단계 <b>${on.length}</b>개 · 밤톨 선물 ${esc(T.reward?.text ?? '')}</p></div>
      <div class="tl-tut"><div>
        ${T.steps.map((s, i) => `<div class="tl-tstep ${s.off ? 'off' : ''}" data-ts="${i}"><span class="num">${s.off ? '–' : on.indexOf(s) + 1}</span>
          <div class="grid2"><span>이름</span><span class="row2"><input type="text" data-t="icon" value="${esc(s.icon)}" style="width:46px;text-align:center"><input type="text" data-t="label" value="${esc(s.label)}" style="flex:1"></span>
            <span>어디로</span><input type="text" data-t="where" value="${esc(s.where ?? '')}">
            <span>하는 법</span><input type="text" data-th="keys" value="${esc(s.hint?.keys ?? '')}" placeholder="키보드">
            <span>(휴대폰)</span><input type="text" data-th="touch" value="${esc(s.hint?.touch ?? '')}" placeholder="휴대폰">
            <span>화살표</span><select data-t="target">${Object.entries(TARGETS).map(([k, l]) => opt(k, l, s.target ?? '')).join('')}</select>
            <span>끝나는 때</span>${BUILTIN[s.id] ? `<span class="small">${BUILTIN[s.id]} <span class="muted">(코드가 알아챔)</span></span>` : `<span class="row2"><select data-td="event">${Object.entries(L.EVENTS).map(([k, l]) => opt(k, l, s.done?.event)).join('')}</select><input type="text" data-td="field" value="${esc(s.done?.field ?? '')}" placeholder="칸(선택)" style="width:70px">=<input type="text" data-td="value" value="${esc(s.done?.value ?? '')}" placeholder="값" style="width:80px"></span>`}</div>
          <div class="tools edit-only" style="display:grid;gap:2px">${s.id === 'intro' ? '' : `<button type="button" class="tl-x" data-tmv="-1" title="위로">↑</button><button type="button" class="tl-x" data-tmv="1" title="아래로">↓</button>
            <button type="button" class="tl-x" data-toff title="${s.off ? '켜기' : '끄기'}">${s.off ? '👁‍🗨' : '🚫'}</button>${BUILTIN[s.id] ? '' : '<button type="button" class="tl-x" data-tdel title="지우기">✕</button>'}`}</div></div>`).join('')}
        <div class="tl-card"><h3>⏲ 막혔을 때 다시 알려 주기</h3><div class="row2 small">같은 단계에서 <input type="number" min="30" step="10" data-stuck="after" value="${T.stuck?.after ?? 150}">초 머물면 힌트 카드, 그 뒤 <input type="number" min="30" step="10" data-stuck="again" value="${T.stuck?.again ?? 240}">초마다, 최대 <input type="number" min="0" max="9" data-stuck="max" value="${T.stuck?.max ?? 3}">번</div></div>
        <div class="tl-card"><h3>🃏 처음 소개 카드 (하루 하나)</h3>
          ${(T.cards ?? []).map((c, i) => `<div class="tl-cond" style="display:grid;grid-template-columns:auto 1fr auto;gap:6px" data-tc="${i}"><span class="row2"><input type="text" data-c="icon" value="${esc(c.icon)}" style="width:42px;text-align:center"><input type="number" min="1" data-c="day" value="${c.day}" title="첫날 안내 뒤 n일째">일째 <input type="number" min="0" max="29" data-c="from" value="${c.from ?? ''}" placeholder="시" title="이 시각 뒤">시~</span>
            <span style="display:grid;gap:4px"><input type="text" data-c="title" value="${esc(c.title)}"><textarea data-c="text" rows="2">${esc(c.text)}</textarea></span><span><label class="small"><input type="checkbox" data-c="off" ${c.off ? 'checked' : ''}> 끄기</label></span></div>`).join('')}
          <button type="button" class="btn ghost edit-only" data-cadd>+ 카드</button></div>
      </div><div>
        <div class="tl-card"><h3>🗺 동선 (유저 플로우)</h3><svg class="tl-map" viewBox="0 0 100 75" data-map></svg>
          <p class="small muted">켠 단계를 순서대로 이은 길. 화살표가 없는 단계는 「섬 어디서나」. 왔다 갔다 하는 길이 길면 순서를 바꿔 보세요.</p></div>
        <div class="tl-card"><h3>📋 게임 목록 미리 보기</h3><ol class="tl-check">${on.map((s, i) => `<li class="${i === 1 ? 'cur' : ''}">${i < 1 ? '✅' : '⬜'} ${esc(s.icon)} ${esc(s.label)}${i === 1 ? `<div class="where">📍 ${esc(s.where ?? '')}</div>` : ''}</li>`).join('')}<li style="list-style:none;margin-top:6px">🎁 다 하면 밤톨의 선물: ${esc(T.reward?.text ?? '')}</li></ol></div>
        <div class="tl-card"><h3>⏱ 어림 시간</h3><p class="small">단계마다 평균 2–4분 → 켠 단계 ${on.length}개면 첫날 할 일 ≈ <b>${on.length * 3}분</b> (지금 코드 7단계 ≈ 21분). 타임라인 탭의 「튜토리얼」 줄과 같이 보세요.</p></div>
      </div></div></div>`;
    drawMap(pane.querySelector('[data-map]'), on);
    pane.oninput = pane.onchange = e => {
      const t = e.target, row = t.closest('[data-ts]'), crow = t.closest('[data-tc]');
      if (row) {
        const s = T.steps[Number(row.dataset.ts)];
        if (t.dataset.t) { if (t.value === '' && t.dataset.t === 'target') delete s.target; else s[t.dataset.t] = t.value; }
        if (t.dataset.th) (s.hint ??= {})[t.dataset.th] = t.value;
        if (t.dataset.td) { s.done ??= { event: 'gather:catch' }; if (t.value === '' && t.dataset.td !== 'event') delete s.done[t.dataset.td]; else s.done[t.dataset.td] = t.value; }
        touched('tut');
        if (e.type === 'change' && t.tagName === 'SELECT') renderTutorial();
      } else if (t.dataset.stuck) { (T.stuck ??= {})[t.dataset.stuck] = Number(t.value); touched('tut'); }
      else if (crow) {
        const c = T.cards[Number(crow.dataset.tc)], k = t.dataset.c;
        if (k === 'off') { if (t.checked) c.off = true; else delete c.off; }
        else if (k === 'day' || k === 'from') { if (t.value === '') delete c[k]; else c[k] = Number(t.value); }
        else c[k] = t.value;
        touched('tut');
      }
    };
    pane.onclick = e => {
      const row = e.target.closest('[data-ts]');
      if (row) {
        const i = Number(row.dataset.ts), s = T.steps[i];
        const mv = e.target.closest('[data-tmv]');
        if (mv) { const j = i + Number(mv.dataset.tmv); if (j >= 1 && j < T.steps.length) { T.steps.splice(i, 1); T.steps.splice(j, 0, s); touched('tut'); renderTutorial(); } return; }
        if (e.target.closest('[data-toff]')) { if (s.off) delete s.off; else s.off = true; touched('tut'); renderTutorial(); return; }
        if (e.target.closest('[data-tdel]') && confirm(`「${s.label}」 단계를 지울까요?`)) { T.steps.splice(i, 1); touched('tut'); renderTutorial(); return; }
      }
      if (e.target.closest('[data-sadd]')) { T.steps.push({ id: `t-${L.newId('')}`, label: '새 단계', icon: '⭐', where: '', hint: { keys: '', touch: '' }, done: { event: 'gather:catch' } }); touched('tut'); renderTutorial(); }
      if (e.target.closest('[data-cadd]')) { (T.cards ??= []).push({ id: `card-${L.newId('')}`, day: 1, icon: '💡', title: '새 소개 카드', text: '' }); touched('tut'); renderTutorial(); }
      if (e.target.closest('[data-reset]') && confirm('튜토리얼을 지금 게임 파일 값으로 되돌릴까요? (고친 것은 사라져요)')) { S.tut = clone({ steps: S.tutFile.steps, stuck: S.tutFile.stuck, reward: S.tutFile.reward, cards: S.tutFile.cards }); touched('tut'); renderTutorial(); }
    };
  }
  function drawMap(svg, steps) {
    const P = k => MAP_SPOTS[k] ?? MAP_SPOTS[''];
    let html = `<path d="M8,40 Q20,8 50,10 Q85,8 92,38 Q96,66 60,70 Q25,74 8,40z" fill="#BFDF9E" stroke="#8FB96E" stroke-width=".6"/><path d="M42,68 L58,68 L56,74 L44,74z" fill="#C9A36B"/>`;
    for (const [k, [x, y, l]] of Object.entries(MAP_SPOTS)) if (k !== 'bamtol') html += `<text x="${x}" y="${y * 0.75}" font-size="3.4" text-anchor="middle" fill="#3B2F28" opacity=".8">${l}</text>`;
    const pts = steps.map(s => { const [x, y] = P(s.target ?? (s.id === 'intro' ? 'bamtol' : '')); return [x, y * 0.75]; });
    let len = 0;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]; len += Math.hypot(b[0] - a[0], b[1] - a[1]);
      const mx = (a[0] + b[0]) / 2 + (i % 2 ? 4 : -4), my = (a[1] + b[1]) / 2 - 3;
      html += `<path d="M${a[0]},${a[1]} Q${mx},${my} ${b[0]},${b[1]}" fill="none" stroke="#C9701F" stroke-width=".8" stroke-dasharray="2 1.2" marker-end="url(#tl-arr2)"/>`;
    }
    pts.forEach(([x, y], i) => { html += `<circle cx="${x + (i % 3 - 1) * 2.2}" cy="${y + 3}" r="2.6" fill="#C9701F" stroke="#fff" stroke-width=".5"/><text x="${x + (i % 3 - 1) * 2.2}" y="${y + 4.1}" font-size="3" text-anchor="middle" fill="#fff" font-weight="800">${i + 1}</text>`; });
    svg.innerHTML = `<defs><marker id="tl-arr2" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="3" markerHeight="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#C9701F"/></marker></defs>${html}<text x="3" y="72" font-size="3" fill="#3B2F28">걷는 길 어림 ${Math.round(len)} (그림 단위)</text>`;
  }

  // ---------- 시작 ----------
  return {
    get ready() { return S.ready; },
    changes,
    fromStore,
    async start(panes) {
      if (!document.querySelector('style[data-tl]')) { const st = document.createElement('style'); st.dataset.tl = ''; st.textContent = STYLE; document.head.append(st); }
      S.panes = panes;
      await load();
      renderTimeline(); renderPrologue(); renderTutorial();
    },
    render() { renderTimeline(); renderPrologue(); renderTutorial(); },
  };
}
