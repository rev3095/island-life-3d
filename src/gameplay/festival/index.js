// 5차 Z5 축제·이모티콘 대화·엔딩 (검수 보드 z5, https://claude.ai/artifact/Cqjh9RiTwUn1CcPhCNtoWS). 설계: docs/notes/z5-festival.md
// 서비스 ctx.services.festival = { emote: { on(), session(V) }, emotes, ask(V, E), state, debug } — town/talk.js 가 대화를 열 때 쓴다.
// 이벤트 (보냄): festival:emote · festival:started · festival:part {n,total,id,name,emoji,booth} · festival:booth {id} · festival:ready ·
//               festival:start {first,day} · festival:photo {day,url} · festival:end. 광장·부스 자리는 world.places.festival (world/festival.js).
import { loadEmotes } from './emotes.js';
import { createEmoteTalk } from './talk.js';
import { createFestival } from './fest.js';
import { createBooths } from './booths.js';
import { ensureCss } from './talkui.js';
import { CONFIG_FILE } from './parts.js';
import { createHeart } from './heart.js';

let F = null;

export default {
  name: 'festival',

  async init(ctx) {
    ensureCss();
    // 보드 결정(D14–D25)은 설정 파일 하나 — 결정이 바뀌면 그 파일과 스펙만 고친다 (docs/notes/z5-festival.md 바꿀 자리)
    const [emo, cfg] = await Promise.all([loadEmotes(), fetch(CONFIG_FILE).then(r => r.json())]);
    const talk = createEmoteTalk(ctx, emo, cfg);
    const fest = createFestival(ctx, emo, cfg);
    const booths = createBooths(ctx, emo, fest, cfg);
    const gp = ctx.services.gameplay?.interactions;
    if (gp) { fest.register(gp); booths.register(gp); }
    booths.restore();
    fest.config = cfg;
    const heart = createHeart(ctx, fest);   // fest-heart-tutorial: 마음 열기 표시·먼저 부르기·보리 알림
    // 장면 동안엔 진행판을 숨긴다 (스토리 재생기가 HUD 를 숨기는 것과 같게)
    ctx.events.on('story:start', () => fest.hud.hide(true));
    ctx.events.on('story:end', () => fest.hud.hide(false));
    F = { ctx, emo, talk, fest, booths, heart };
    ctx.services.festival = {
      emotes: emo, config: cfg,
      emote: { on: () => talk.on(), session: V => talk.session(V) },
      /** 호감도 반응 놓친 큰 반응 (town/talk.js): mark(V) 대화 열 때 · missed(V, E) 인사 앞에서 한 번 */
      bond: talk.bond,
      ask: (V, E) => fest.ask(V, E),
      /** fest-heart-tutorial: 대화를 열 때 주민이 먼저 꺼낼 축제 이야기 (town/talk.js) — 말했으면 true. pre = 아직 안 한 인사 { lines, emotes } */
      greet: (V, E, pre) => fest.greet(V, E, pre),
      /** 머리 위 💭 · 🎁 · 📢 (town/index.js labels) */
      mark: slug => heart.mark(slug),
      /** 축제 준비 진행 (intro 섬폰 칸): { n, total, next: { slug, status, label } | null, ready, due } */
      prep: () => fest.prep(),
      state: fest.state,
      due: () => fest.festivalDue(),
      debug: { ...fest.debug, rhythm: () => booths.rhythm(), booth: id => booths.PLAY[id]?.(), ending: () => fest.ending(), startFestival: () => fest.startFestival() },
    };
  },

  update(dt) {
    if (!F) return;
    F.talk.update(dt);
    F.heart.update(dt);
  },
};
