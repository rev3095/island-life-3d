// home-housing 집 넓히기(증축) 튜토리얼: 첫날 할 일이 끝나고 이틀이 지났거나 집에 가구를 처음 놓으면 밤톨이 먼저 「집을 넓힐 수 있어요」.
// 단계 (housing.json tutorial.steps): 밤톨에게 듣기 → 「방 넓히기」 신청(도토리 빚) → 하룻밤 자고 완공 → 우편함에서 갚기 → (2층을 지으면) 계단으로 2층.
// 화면 왼쪽 「🏠 집 넓히기」 안내 칸 (UI-45, src/ui/housing.js createGrowGuide) · 단계가 바뀌면 팁 한 줄 알림.
// 처음 한 번 장면: house:tutorial { kind } → 스토리 트리거 home-grow (s79 hint · s80 built · s81 upstairs). 장면이 없거나 꺼져 있어도 대화·안내 칸은 돈다.
// 상태 state.house.tutorial = { days, placed, shown, heard, upstairs, collapsed, step, built }
import { tutorialStep, tutorialReady } from './rules.js';
import { createGrowGuide } from '../../../ui/housing.js';

export const HINT_SCENE = 's79-home-grow-hint';
const CHECK_EVERY = 1.5;   // 초 — 알려 줄 때인지 볼 간격

export function createGrowTutorial(ctx, { house, grow, cfg, afterIntro, isBusy }) {
  const { events, state } = ctx;
  const S = () => ctx.services;
  const T = (house.tutorial && typeof house.tutorial === 'object') ? house.tutorial : (house.tutorial = {});
  T.days = Number.isFinite(T.days) ? T.days : 0;
  const steps = cfg.tutorial?.steps ?? [];
  const guide = createGrowGuide(ctx, { steps, onToggle: () => { T.collapsed = !T.collapsed; draw(); } });
  let checkT = 0, hinting = false;
  const toast = (t, i) => S().ui?.toast?.(t, i);
  const bamtol = lines => S().ui?.dialog?.open?.({ speaker: '밤톨', color: '#C98F52', lines });

  const step = () => tutorialStep(grow(), T);
  function draw() {
    const g = grow(), n = step();
    const done = n >= steps.length || (n === 5);
    guide.render({ step: n, show: !!T.shown && !done && !S().story?.playing, collapsed: !!T.collapsed, upstairs: g.stage >= 2 });
  }
  /** 단계가 바뀌었으면 팁 한 줄 */
  function advance() {
    const n = step();
    if (!T.shown || n === T.step) return draw();
    const was = T.step;
    T.step = n;
    if (was != null && n > was) events.emit('sfx', { name: 'menu' });
    const s = steps[n];
    if (s && was != null) toast(`🏠 ${s.text} — ${s.tip}`, '💡');
    if (n >= 5 && was != null && was < 5) toast('집 넓히기를 다 배웠어요! 더 넓히고 싶으면 밤톨에게 또 물어봐요', '🏠');
    draw();
  }

  async function hint() {
    if (hinting) return;
    hinting = true;
    T.shown = true;
    events.emit('house:tutorial', { kind: 'hint' });
    // 장면(s79)이 줄 서면 끝난 뒤에, 없으면 바로 밤톨이 말한다
    await new Promise(res => {
      let started = false;
      const off1 = events.on?.('story:start', p => { if (p?.id === HINT_SCENE) started = true; });
      const off2 = events.on?.('story:end', p => { if (p?.id === HINT_SCENE) { off1?.(); off2?.(); res(); } });
      setTimeout(() => { if (!started && !S().story?.queue?.includes?.(HINT_SCENE)) { off1?.(); off2?.(); res(); } }, 900);
    });
    try {
      await bamtol(['저기요, 잠깐만요! 섬 생활은 좀 익숙해졌어요?', '집이 조금 좁지 않나 해서요. 집은 넓힐 수 있어요!', '도토리상점 계산대에서 저한테 「집을 넓히고 싶어요」라고 말해 주세요. 도토리는 빌려 드리고, 천천히 갚으면 돼요.']);
    } finally { hinting = false; }
    T.step = step();
    draw();
    toast(`🏠 ${steps[T.step]?.text ?? ''} — ${steps[T.step]?.tip ?? ''}`, '💡');
  }

  events.on('data:newday', () => { if (afterIntro()) T.days++; });
  events.on('house:place', () => { T.placed = true; });
  events.on('house:build', () => { T.heard = true; advance(); });
  events.on('house:repay', () => advance());
  events.on('house:paid', () => advance());
  events.on('house:grown', p => {
    if (!T.built && (p?.stage ?? 0) >= 1) { T.built = true; events.emit('house:tutorial', { kind: 'built' }); }
    advance();
  });
  events.on('house:floor', p => {
    if ((p?.floor ?? 0) >= 1 && !T.upstairs) { T.upstairs = true; events.emit('house:tutorial', { kind: 'upstairs' }); advance(); }
  });
  events.on('story:end', () => draw());

  return {
    get state() { return T; },
    /** 밤톨 「집을 넓히고 싶어요」 대화를 열었을 때 (house.grow.ask) */
    heard() { if (!T.heard) { T.heard = true; T.shown = true; advance(); } },
    /** 개발·점검: 바로 알려 주기 */
    hint: () => hint(),
    update(dt) {
      if ((checkT -= dt) > 0) return;
      checkT = CHECK_EVERY;
      const g = grow();
      if (!T.shown && g.stage > 0) { T.shown = true; T.heard = true; }   // 예전 저장: 이미 넓힌 집이면 안내 칸만 이어서
      if (tutorialReady({ days: T.days, placed: !!T.placed, finishedIntro: afterIntro(), shown: !!T.shown, stage: g.stage }, cfg)
        && !S().ui?.isBlocking?.() && !isBusy() && !S().story?.playing && !S().house?.inside && !S().world?.islet?.active) hint();
      advance();
    },
  };
}
