// The video of a Card: the "video-lesson" skill installed for Claude Code, run in turns (docs/adr/0024). The agent
// writes the script, the scene and the page data into the Card's folder; the server runs the skill's own programs
// between those turns (the narration, the review, the render), because the agent has no tool that runs anything.
import { stat, mkdir, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { VAULT, split } from './vault.ts';
import { load } from './files.ts';
import { Fail, type Lang } from './i18n.ts';
import type { Tell, Send } from './agent.ts';
import type { Track, Card } from './learn.ts';

const SKILLS = process.env.AETHER_SKILLS_DIR || join(homedir(), '.claude', 'skills');
const SKILL = join(SKILLS, 'video-lesson');
const PYTHON = join(process.env.VIDEO_LESSON_VENV || join(homedir(), '.cache', 'video-lesson', 'venv'), 'bin', 'python');
const ROUNDS = 3;                                       // how many times the scene is reviewed and corrected before giving up
// what the page of a Card may be sent from its folder, and as what
const SERVED: Record<string, string> = { 'lesson.html': 'text/html; charset=utf-8', 'video.html': 'text/html; charset=utf-8', 'video.mp4': 'video/mp4', 'poster.jpg': 'image/jpeg' };
// what a video leaves in the folder; "make again" moves these away
const MADE = ['script.json', 'voice.wav', 'audio.wav', 'audio.mp3', 'words.json', 'anchors.json', 'scenes.tsx', 'review', 'video.mp4', 'poster.jpg', 'page.json', 'video.html'];
export const PHASES = ['script', 'voice', 'scene', 'review', 'render', 'page'];

const rel = (id: string, card: string) => `Learn/${id}/lessons/${card}`;
const dirOf = (id: string, card: string) => join(VAULT, rel(id, card));
const has = async (path: string) => { try { return (await stat(path)).size > 0; } catch { return false; } };
const isDir = async (path: string) => { try { return (await stat(path)).isDirectory(); } catch { return false; } };

// when the video of a Card was made, or null: it counts only with its page and its film both there
export async function videoAt(id: string, card: string): Promise<string | null> {
  const d = dirOf(id, card);
  try { const s = await stat(join(d, 'video.html')); return s.size > 0 && (await has(join(d, 'video.mp4'))) ? s.mtime.toISOString() : null; } catch { return null; }
}
// a file of the Card's folder the page may show: one of four names, never a path
export async function cardFile(id: string, card: string, name: string): Promise<{ path: string; type: string } | null> {
  if (!Object.hasOwn(SERVED, name)) return null;
  const path = join(dirOf(id, card), name);
  return (await has(path)) ? { path, type: SERVED[name] } : null;
}
// whether the skill can run here: its folder, the Python environment of its setup, and the engine's packages
export async function videoReady(): Promise<boolean> {
  return (await has(join(SKILL, 'SKILL.md'))) && (await has(PYTHON)) && (await isDir(join(SKILL, 'engine', 'node_modules')));
}

/* ---------------- a program of the skill, run by the server ---------------- */
// Returns its exit code and what it printed. The page is told every few seconds that it is still running.
async function program(cmd: string[], cwd: string, signal: AbortSignal, beat: () => void): Promise<{ code: number; out: string }> {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  const proc = Bun.spawn(cmd, { cwd, env, stdout: 'pipe', stderr: 'pipe' });
  const kill = () => { try { proc.kill(); } catch {} };
  signal.addEventListener('abort', kill);
  const timer = setInterval(beat, 5000);
  try {
    const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
    if (signal.aborted) throw new Fail('error.stopped');
    return { code, out: `${out}\n${err}`.trim() };
  } finally { clearInterval(timer); signal.removeEventListener('abort', kill); }
}
const tail = (text: string, lines: number) => text.split('\n').filter(l => l.trim()).slice(-lines).join('\n').slice(-3000);
const script = (name: string, dir: string) => ['bash', join(SKILL, 'scripts', name), dir];

/* ---------------- what the agent is told, turn by turn ---------------- */
const file = async (path: string) => (await load(join(SKILL, path))) || '';
// The skill as its author wrote it, and how it runs here. Sent once: the turns share one session.
async function opening(t: Track, c: Card): Promise<string> {
  const skill = await load(join(SKILL, 'SKILL.md'));
  if (skill === null) throw new Fail('error.video_skill', { path: SKILL });
  const d = rel(t.id, c.id);
  return `You are making a video lesson by following the skill below, the way its author wrote it. You are running inside Aether, so five things change:

- The concept is already chosen: "${c.title}"${c.about ? `, described as: ${c.about.replace(/[.\s]+$/, '')}` : ''}. Do not ask anything. It is one card of the study track "${t.title}".
- The lesson folder is "${d}" in the Vault, not ./lessons/. You may write only inside that folder.${c.lesson ? ` The written lesson "${d}/lesson.html" exists: it is your source, read it first.` : ' There is no written lesson: research the concept as the skill says.'}
- You have no terminal. You never run a script: Aether runs voice.sh, review.sh, render.sh and page.py itself, between your turns, and tells you what they printed. Each turn asks you for one thing; do only that and stop.
- The files of the skill are not on a disk you can read. The ones you need are given to you in full, below and in the turns that need them.
- Write everything in English, with "lang": "en" in script.json.

===== SKILL.md =====
${split(skill).body.trim()}

===== example/durable-objects/script.json (the approved bar for a script) =====
${await file('example/durable-objects/script.json')}`;
}
const scriptTurn = (d: string) => `Turn 1 of the video: step 1 of the skill. Write "${d}/script.json" and nothing else. When it is saved, answer in one line with its character count.`;
// the rules and the pieces a scene is built from; sent with the scene turn, or with the first review of a scene from an earlier run
async function kit(): Promise<string> {
  return `===== STYLE.md =====
${await file('STYLE.md')}

===== template/scenes.tsx (start from this) =====
${await file('template/scenes.tsx')}

===== engine/src/kit.tsx =====
${await file('engine/src/kit.tsx')}

===== engine/src/ds.tsx =====
${await file('engine/src/ds.tsx')}

===== engine/src/logos.ts =====
${await file('engine/src/logos.ts')}

===== example/durable-objects/scenes.tsx (the bar for how much happens on screen; do not copy its subject or positions) =====
${await file('example/durable-objects/scenes.tsx')}`;
}
const sceneTurn = (d: string, pieces: string) => `The narration is recorded. "${d}/words.json" has the time of every word and "${d}/anchors.json" the start of every line: read them.

Now step 3 of the skill: write "${d}/scenes.tsx". It is copied to the engine as src/eps/current.tsx, so keep the imports of the template exactly as they are. Everything you need is here:

${pieces}

When the file is saved, answer in two lines: what the drawing is and how it morphs.`;
const reviewTurn = (d: string, round: number, r: { code: number; out: string }) => `Review round ${round} of ${ROUNDS}. Aether ran scripts/review.sh; it exited with ${r.code}${r.code ? ' (it failed)' : ''} and printed:

"""
${tail(r.out, 40)}
"""
${r.code ? `Fix "${d}/scenes.tsx" so that these checks pass.` : `The automatic checks passed. Now read every strip "${d}/review/strip-NN.png" (15 seconds each) against the checklist of STYLE.md, and fix "${d}/scenes.tsx" where a strip misses an item.`}
End your answer with one last line that is exactly READY when the checks passed and you changed nothing in this turn, or exactly CHANGED when you edited the file.`;
const pageTurn = (d: string, error = '') => `${error ? `scripts/page.py refused the file:\n"""\n${error}\n"""\nCorrect it.` : 'The video is rendered.'} Step 6 of the skill: write "${d}/page.json" and nothing else, in this format ("at" is an exact phrase of the narration, as in scenes.tsx; the first chapter starts at 0):

{"resumo": "1–2 sentences", "chapters": [{"at": "phrase", "label": "Chapter"}], "concepts": [{"at": "phrase", "term": "Term", "def": "One line."}], "quiz": [{"q": "", "opts": ["", "", ""], "ok": 0, "why": ""}]}

4 to 6 chapters, 4 to 8 concepts, 3 questions that make the viewer apply the concept to a new case. When it is saved, answer in two or three lines: what the video covers.`;

/* ---------------- the whole making, from what the folder already holds ---------------- */
// fresh: start over (what was made before goes to Learn/.trash). Otherwise a step whose result is in the folder is not
// done again, so a making that stopped halfway goes on from there.
export async function makeVideo(t: Track, c: Card, o: { fresh?: boolean }, tell: Tell, send: Send, signal: AbortSignal): Promise<{ video: string | null }> {
  if (!(await has(join(SKILL, 'SKILL.md')))) throw new Fail('error.video_skill', { path: SKILL });
  if (!(await videoReady())) throw new Fail('error.video_setup', { cmd: `bash ${join(SKILL, 'scripts', 'setup.sh')}` });
  const d = rel(t.id, c.id), dir = dirOf(t.id, c.id), at = (name: string) => join(dir, name);
  await mkdir(dir, { recursive: true });
  if (o.fresh) {
    const bin = join(VAULT, 'Learn', '.trash', `${new Date().toISOString().replace(/[:.]/g, '-')} ${t.id} ${c.id} video`);
    for (const name of MADE) if (await has(at(name)) || await isDir(at(name))) { await mkdir(bin, { recursive: true }); await rename(at(name), join(bin, name)); }
  }
  const phase = (key: string) => send({ type: 'phase', key, n: PHASES.indexOf(key) + 1, of: PHASES.length });
  const beat = (key: string) => () => send({ type: 'step', action: `video_${key}` });
  let first = true, shown = false;                       // whether this session was given the opening, and the pieces of a scene
  const say = async (text: string) => { const intro = first ? `${await opening(t, c)}\n\n==========\n\n` : ''; first = false; return tell(intro + text); };

  // 1. the script, by the agent
  if (!(await has(at('script.json')))) {
    phase('script');
    await say(scriptTurn(d));
    let spec: any; try { spec = JSON.parse((await load(at('script.json'))) || ''); } catch {}
    if (!spec || !Array.isArray(spec.lines) || !spec.lines.length) throw new Fail('error.video_step', { step: 'script.json', why: '' });
  }
  // 2. the narration and the time of every word, by the skill's programs
  if (!(await has(at('audio.mp3'))) || !(await has(at('words.json'))) || !(await has(at('anchors.json')))) {
    phase('voice'); beat('voice')();
    const r = await program(script('voice.sh', dir), dir, signal, beat('voice'));
    if (r.code || !(await has(at('audio.mp3')))) throw new Fail('error.video_step', { step: 'voice.sh', why: tail(r.out, 3) });
  }
  // 3. the scene, by the agent
  if (!(await has(at('scenes.tsx')))) {
    phase('scene');
    await say(sceneTurn(d, await kit())); shown = true;
    if (!(await has(at('scenes.tsx')))) throw new Fail('error.video_step', { step: 'scenes.tsx', why: '' });
  }
  // 4. review and correct, a few rounds; the render waits for a round whose checks pass
  if (!(await has(at('video.mp4')))) {
    let passed = false;
    for (let round = 1; round <= ROUNDS && !passed; round++) {
      phase('review'); beat('review')();
      const r = await program(script('review.sh', dir), dir, signal, beat('review'));
      const before = shown ? '' : `The scene "${d}/scenes.tsx" was written in an earlier run: read it, with "${d}/script.json". The rules and the pieces it is built from:\n\n${await kit()}\n\n==========\n\n`;
      shown = true;
      const reply = await say(before + reviewTurn(d, round, r));
      passed = r.code === 0 && /\bREADY\s*$/.test(reply.trim());
      if (round === ROUNDS && !passed) {
        // the last correction is checked once more by the programs alone
        const last = await program(script('review.sh', dir), dir, signal, beat('review'));
        if (last.code) throw new Fail('error.video_review', { n: ROUNDS, why: tail(last.out, 3) });
        passed = true;
      }
    }
    // 5. the film
    phase('render'); beat('render')();
    const r = await program(script('render.sh', dir), dir, signal, beat('render'));
    if (r.code || !(await has(at('video.mp4')))) throw new Fail('error.video_step', { step: 'render.sh', why: tail(r.out, 3) });
  }
  // 6. the page around the film: data by the agent, the page by the skill's program
  phase('page');
  for (let attempt = 1, error = ''; ; attempt++) {
    if (attempt > 1 || !(await has(at('page.json')))) await say(pageTurn(d, error));
    const r = await program([PYTHON, '-I', join(SKILL, 'scripts', 'page.py'), dir], dir, signal, beat('page'));
    if (!r.code && (await has(at('video.html')))) break;
    if (attempt >= 2) throw new Fail('error.video_step', { step: 'page.py', why: tail(r.out, 3) });
    error = tail(r.out, 6);
  }
  // what only the making needed: the raw takes and the review frames
  for (const name of ['voice.wav', 'audio.wav', 'review']) await rm(at(name), { recursive: true, force: true });
  return { video: await videoAt(t.id, c.id) };
}
