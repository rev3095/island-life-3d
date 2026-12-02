#!/usr/bin/env node
// "스토리 반영"의 타임라인·프롤로그·튜토리얼 몫: 스토리 편집기 저장소 문서를 파일로.
//   node tools/apply-storyline.mjs <storyline-main.json> [--tutorial <tutorial-main.json>] [--dry]
// storyline/main { milestones, prologue } → assets/storyline/storyline.json (baseline·lanes 는 그대로, version +1)
// tutorial/main { steps, stuck, reward, cards } → assets/intro/tutorial.json (version +1)
// 검사: 마일스톤 모양(rules.checkMilestone — 없는 컷신·아이템·갈래), 튜토리얼 단계 id. 문제가 있으면 쓰지 않는다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as L from '../src/gameplay/storyline/rules.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = p => JSON.parse(readFileSync(`${ROOT}/${p}`, 'utf8'));
const TUT = 'assets/intro/tutorial.json';
const BUILTIN = ['intro', 'tool', 'gather', 'catch', 'sell', 'donate', 'home'];

/** 아이템 id 모음 (items.json 표 → id) */
export function itemIds(j = read('assets/data/items.json')) {
  const cat = { fish: 'fish', bugs: 'bug', fossils: 'fossil', fruits: 'fruit', shells: 'shell', mats: 'mat', tools: 'tool', furniture: 'furn', seeds: 'seed' };
  const out = new Set();
  for (const [k, p] of Object.entries(cat)) for (const it of j[k] ?? []) if (it.slug) out.add(`${p}.${it.slug}`);
  return out;
}

/** → { files: [{ path, before, after }], errors, summary } */
export function plan({ storyline = null, tutorial = null } = {}) {
  const errors = [], files = [], summary = [];
  const scenes = read('assets/story/index.json').timeline.filter(r => r.scene).map(r => r.scene);
  const items = itemIds();
  if (storyline) {
    const before = read(L.STORYLINE_FILE);
    const after = structuredClone(before);
    if (Array.isArray(storyline.milestones)) after.milestones = storyline.milestones;
    if (storyline.prologue) after.prologue = storyline.prologue;
    for (const m of after.milestones) for (const e of L.checkMilestone(m, { scenes, items })) errors.push(`마일스톤 ${m.id}: ${e}`);
    for (const b of after.prologue?.beats ?? []) for (const e of L.checkMilestone({ ...b, at: 0 }, { scenes, items })) errors.push(`프롤로그 ${b.id}: ${e}`);
    const ids = after.milestones.map(m => m.id);
    if (new Set(ids).size !== ids.length) errors.push('마일스톤 id 가 겹쳐요');
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      after.version = (before.version ?? 0) + 1;
      files.push({ path: L.STORYLINE_FILE, before, after });
      summary.push(`타임라인 마일스톤 ${after.milestones.length}개 · 프롤로그 ${after.prologue?.on ? '켜짐' : '꺼짐'} (칸 ${(after.prologue?.beats ?? []).filter(b => b.steps?.length).length}개 씀)`);
    }
  }
  if (tutorial) {
    const before = read(TUT);
    const after = { ...structuredClone(before), steps: tutorial.steps ?? before.steps, stuck: tutorial.stuck ?? before.stuck, reward: tutorial.reward ?? before.reward, cards: tutorial.cards ?? before.cards };
    for (const s of after.steps) {
      if (!/^[a-z0-9-]+$/.test(s.id ?? '')) errors.push(`튜토리얼 단계 id ${s.id}`);
      if (!BUILTIN.includes(s.id) && !s.done?.event) errors.push(`튜토리얼 단계 ${s.id}: 끝나는 때(이벤트)가 없어요`);
    }
    if (!after.steps.some(s => s.id === 'intro' && !s.off)) errors.push('튜토리얼: 「밤톨 이야기 듣기」(intro)는 꺼지면 안 돼요');
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      after.version = (before.version ?? 0) + 1;
      files.push({ path: TUT, before, after });
      summary.push(`튜토리얼 단계 ${after.steps.filter(s => !s.off).length}개 · 소개 카드 ${(after.cards ?? []).filter(c => !c.off).length}장`);
    }
  }
  return { files, errors, summary };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('apply-storyline.mjs')) {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const ti = args.indexOf('--tutorial');
  const tutPath = ti >= 0 ? args[ti + 1] : null;
  const linePath = args.find((a, i) => !a.startsWith('--') && i !== ti + 1);
  const load = p => (p && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
  const r = plan({ storyline: load(linePath), tutorial: load(tutPath) });
  if (r.errors.length) { console.error('반영하지 않아요:\n- ' + r.errors.join('\n- ')); process.exit(1); }
  if (!r.files.length) { console.log('바뀐 것이 없어요.'); process.exit(0); }
  for (const f of r.files) {
    console.log(`${dry ? '(시험) ' : ''}${f.path} → version ${f.after.version}`);
    if (!dry) writeFileSync(`${ROOT}/${f.path}`, JSON.stringify(f.after, null, 2) + '\n');
  }
  console.log(r.summary.join('\n'));
}
