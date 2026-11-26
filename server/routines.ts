// Routines: what the agent does alone at a set time. Also proposals and notices.
// The scheduler belongs to the server itself: every minute it checks what is due and has not run today. A routine missed
// while the computer was off runs once at start-up; whole missed days do not pile up.
import { readdir, stat } from 'node:fs/promises';
import { load, store, watching } from './files.ts';
import { join, normalize, sep } from 'node:path';
import { VAULT, state } from './vault.ts';
import { cards, section, writeCard, readDoc, writeDoc, one, fileName, metaStr } from './cards.ts';
import { alone, jsonFromReply, openConversation, busy, writeIn } from './agent.ts';
import { processes, dossierPrompt, agenda } from './career.ts';
import { routes } from './travel.ts';
import { language, t, Fail, say, type Lang } from './i18n.ts';
import { commit, OUTSIDE } from './history.ts';

const FOLDER = join(VAULT, 'Aether', 'Routines');
const CONFIG = join(FOLDER, 'Routines.md');
const LOG = join(FOLDER, 'Log.md');
const PROPOSALS = join(VAULT, 'Aether', 'Proposals');
const DAYS_BEFORE = 2;                      // a dossier is only refreshed in the days right before a dated step

const pad = (v: number) => String(v).padStart(2, '0');
const day = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clock = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);

import { draftPlan } from './planner.ts';
import { forAgent } from './connections.ts';
import { sync as syncCalendar } from './calendar.ts';
import { readBoards, unjudged, fitPrompt, receiveFits, news, watches, researchPlan, researchPrompt, saveResearch, wishes } from './openings.ts';
import { forRoutine, recordUse } from './skills.ts';

/* ---------------- the routines and each one's settings ---------------- */
// Order matters: the openings, the calendar and the dossiers run before the brief, so it can count on them.
// every: how many days apart the routine runs. The boards are read twice a week, not daily: postings stay up for weeks.
const ROUTINES = [{ id: 'openings', time: '07:30', every: 3 }, { id: 'research', time: '07:35', every: 1 }, { id: 'calendar', time: '07:40', every: 1 }, { id: 'dossier', time: '07:45', every: 1 }, { id: 'brief', time: '08:00', every: 1 }] as const;
type Id = typeof ROUTINES[number]['id'];
export type Routine = { id: Id; time: string; every: number; enabled: boolean; lastRun: string };
export type Run = { routine: string; start: string; duration: number; cost: number; result: string; summary: string; note: string };

export async function config(): Promise<Routine[]> {
  const doc = await readDoc(CONFIG);
  const read = doc ? cards(section(doc.body, 'Routines')) : [];
  return ROUTINES.map(r => {
    const f = read.find(x => x.fields['id'] === r.id)?.fields || {};
    const every = Number(f['every']);
    return { id: r.id, time: /^\d\d:\d\d$/.test(f['time'] || '') ? f['time'] : r.time, every: Number.isInteger(every) && every >= 1 && every <= 14 ? every : r.every, enabled: f['enabled'] !== 'no', lastRun: f['last run'] || '' };
  });
}
async function writeConfig(list: Routine[]) {
  await writeDoc(CONFIG, `---
tags: [aether]
---

# Routines

What Aether does alone and when. Change the time or turn a routine off from the Routines screen.

## Routines

${list.map(r => writeCard({ title: r.id, fields: { 'id': r.id, 'enabled': r.enabled ? 'yes' : 'no', 'time': r.time, 'every': String(r.every), 'last run': r.lastRun } }, ['id', 'enabled', 'time', 'every', 'last run'])).join('\n')}`);
}
export async function changeRoutine(id: string, d: any) {
  const list = await config();
  const r = list.find(x => x.id === id);
  if (!r) throw new Fail('error.routine_missing');
  if ('enabled' in d) r.enabled = !!d.enabled;
  if ('every' in d) { const n = Number(d.every); if (!Number.isInteger(n) || n < 1 || n > 14) throw new Fail('error.every'); r.every = n; }
  if ('time' in d) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(one(d.time))) throw new Fail('error.time'); r.time = one(d.time); }
  await writeConfig(list);
}

/* ---------------- the log of runs ---------------- */
const ORDER = ['routine', 'start', 'duration', 'cost', 'result', 'summary', 'note'];
export async function log(): Promise<Run[]> {
  const doc = await readDoc(LOG);
  if (!doc) return [];
  return cards(section(doc.body, 'Runs')).map(c => ({
    routine: c.fields['routine'] || '', start: c.fields['start'] || '', duration: Number(c.fields['duration']) || 0, cost: Number(c.fields['cost']) || 0,
    result: c.fields['result'] || '', summary: c.fields['summary'] || '', note: c.fields['note'] || '',
  })).filter(e => e.start);
}
async function record(e: Run) {
  const list = [e, ...(await log())].slice(0, 60);
  await writeDoc(LOG, `---
tags: [aether]
---

# Routine log

The latest runs, newest first. The cost is the USD-equivalent of the Claude subscription usage, not a charge.

## Runs

${list.map(x => writeCard({ title: `${x.start.slice(0, 16).replace('T', ' ')} · ${x.routine}`, fields: { 'routine': x.routine, 'start': x.start, 'duration': String(x.duration), 'cost': x.cost.toFixed(4), 'result': x.result, 'summary': x.summary, 'note': x.note } }, ORDER)).join('\n')}`);
}

/* ---------------- proposals ---------------- */
export type Proposal = { id: string; title: string; target: string; reason: string; text: string; state: string; created: string; origin: string };
const APPEND = 'Append to the end of the note';
const insideVault = (rel: string) => { const p = normalize(join(VAULT, rel)); return p.startsWith(VAULT + sep) ? p : null; };

export async function proposals(): Promise<Proposal[]> {
  let names: string[] = [];
  try { names = (await readdir(PROPOSALS)).filter(n => n.endsWith('.md')); } catch {}
  const out: Proposal[] = [];
  for (const n of names) {
    const doc = await readDoc(join(PROPOSALS, n));
    if (!doc) continue;
    const h1 = doc.body.match(/^# (?:Proposal: )?(.+)$/m);
    const state = metaStr(doc.meta, 'state');
    out.push({ id: n.slice(0, -3), title: h1 ? h1[1].trim() : n.slice(0, -3), target: metaStr(doc.meta, 'target'), reason: section(doc.body, 'Reason').trim(), text: section(doc.body, APPEND).trim(), state: ['accepted', 'rejected'].includes(state) ? state : 'pending', created: metaStr(doc.meta, 'created'), origin: metaStr(doc.meta, 'origin') });
  }
  return out.sort((a, b) => b.created.localeCompare(a.created));
}
async function writeProposal(p: Proposal) {
  await writeDoc(join(PROPOSALS, p.id + '.md'), `---
type: proposal
target: ${p.target}
state: ${p.state}
origin: ${p.origin}
created: ${p.created}
tags: [aether]
---

# Proposal: ${p.title}

## Reason

${p.reason}

## ${APPEND}

${p.text}
`);
}
// The agent suggested it; here we check that the target is an existing note of the user.
async function createProposal(d: any, origin: string): Promise<boolean> {
  const target = one(d?.target).replace(/^\/+/, ''), text = String(d?.text ?? '').replace(/\r/g, '').replace(/^#{1,2} /gm, '### ').trim().slice(0, 2000), title = one(d?.title).slice(0, 80);
  if (!target.toLowerCase().endsWith('.md') || !text || !title || target.startsWith('Aether/')) return false;
  const path = insideVault(target);
  if (!path) return false;
  try { if (!(await stat(path)).isFile()) return false; } catch { return false; }
  const pending = (await proposals()).filter(p => p.state === 'pending');
  if (pending.length >= 6 || pending.some(p => p.target === target && p.text === text)) return false;
  const id = fileName(`${day()} ${title}`) + (pending.some(p => p.title === title) ? ' ' + Math.random().toString(36).slice(2, 5) : '');
  await writeProposal({ id, title, target, reason: one(d?.reason).slice(0, 400), text, state: 'pending', created: new Date().toISOString(), origin });
  return true;
}
// Accepting applies the change to the user's note (it only appends; it never deletes or rewrites); rejecting only marks it.
export async function decideProposal(id: string, action: string) {
  const p = (await proposals()).find(x => x.id === id);
  if (!p) throw new Fail('error.proposal_missing');
  if (p.state !== 'pending') throw new Fail('error.proposal_decided');
  if (action === 'accept') {
    const path = insideVault(p.target);
    if (!path || p.target.startsWith('Aether/')) throw new Fail('error.proposal_target');
    const current = await load(path);
    if (current === null) throw new Fail('error.target_gone');
    await store(path, `${current}${current.endsWith('\n') ? '' : '\n'}\n${p.text}\n`);
    p.state = 'accepted';
  } else if (action === 'reject') p.state = 'rejected';
  else throw new Fail('error.action');
  await writeProposal(p);
}

/* ---------------- notices: what is new, for the menu and for the brief ---------------- */
export async function notices() {
  const pending = (await proposals()).filter(p => p.state === 'pending').length;
  const last = (await log())[0];
  return { travel: 0, openings: (await news()).length, proposals: pending, routines: pending + (last && last.result === 'error' ? 1 : 0) };
}

/* ---------------- what each routine does ---------------- */
type Out = { result: 'ok' | 'error' | 'nothing'; summary: string; cost: number; note: string } | null;   // null = agent busy

async function runDossiers(lang: Lang): Promise<Out> {
  const today = day(), limit = day(new Date(Date.now() + DAYS_BEFORE * 864e5));
  const due = (await processes()).filter(p => {
    if (p.outcome || p.current < 0) return false;
    const when = p.steps[p.current].when.slice(0, 10);
    return when && when >= today && when <= limit && (!p.dossierAt || day(new Date(p.dossierAt)) !== today);
  }).slice(0, 3);
  if (!due.length) return { result: 'nothing', summary: t(lang, 'log.no_steps', { n: DAYS_BEFORE }), cost: 0, note: '' };
  let cost = 0; const done: string[] = [], errors: string[] = [];
  const skill = await forRoutine('dossier');
  for (const p of due) {
    const r = await alone(dossierPrompt(p, lang, skill?.instructions, await wishes(p.company)), { kind: 'dossier' });
    if (!r) return cost ? { result: 'error', summary: t(lang, 'log.busy_mid'), cost, note: '' } : null;
    cost += r.cost;
    (r.error ? errors : done).push(r.error ? `${p.company}: ${r.error}` : p.company);
  }
  return { result: done.length ? 'ok' : 'error', summary: ((done.length ? t(lang, 'log.dossier', { list: done.join(', ') }) : '') + (errors.length ? t(lang, 'log.failures', { list: errors.join(' | ') }) : '')).trim().slice(0, 400), cost, note: `Interviews/${due[0].id}/Dossier.md` };
}

// Reads the boards of the Watches (no agent, no usage), then asks the agent once about the Openings not yet judged.
const MAX_BATCHES = 6;                      // at most this many runs of the agent in one run of the routine
async function runOpenings(lang: Lang): Promise<Out> {
  if (!(await watches()).some(w => w.state === 'active')) return { result: 'nothing', summary: t(lang, 'log.openings_off'), cost: 0, note: '' };
  const b = await readBoards(), offered = await unjudged();
  const boards = t(lang, 'log.openings_read', { n: b.read, fresh: b.fresh }) + (b.failed.length ? t(lang, 'log.failures', { list: b.failed.join(', ') }) : '');
  if (!offered.length) return { result: b.failed.length && !b.read ? 'error' : b.read ? 'ok' : 'nothing', summary: boards.slice(0, 400), cost: 0, note: 'Openings/Watches.md' };
  const j = await judge(offered, lang);
  if (j.busy) return null;
  if (j.error) return { result: 'error', summary: `${boards} ${j.error}`.slice(0, 400), cost: j.cost, note: 'Openings/Watches.md' };
  return { result: 'ok', summary: `${boards}${t(lang, 'log.openings_fit', { n: j.n, high: j.high, medium: j.medium })}`.slice(0, 400), cost: j.cost, note: 'Openings/Watches.md' };
}
// The agent judges what waits, a batch at a time, until nothing waits: a new résumé or a new company can leave several hundred.
async function judge(offered: Awaited<ReturnType<typeof unjudged>>, lang: Lang) {
  const skill = await forRoutine('openings');
  const total = { n: 0, high: 0, medium: 0, cost: 0, error: '', busy: false }, touched = new Set<string>();
  for (let batch = offered, turn = 0; batch.length && turn < MAX_BATCHES; batch = await unjudged(), turn++) {
    const r = await alone(await fitPrompt(batch, lang, skill?.instructions), { readOnly: true, kind: 'openings' });
    if (!r) { total.busy = !turn; break; }
    total.cost += r.cost;
    if (r.error) { total.error = r.error; break; }
    try { const fits = await receiveFits(batch, jsonFromReply(r.reply)); total.high += fits.high; total.medium += fits.medium; total.n += batch.length; }
    catch (e: any) { total.error = say(lang, e); break; }
    batch.forEach(o => touched.add(`Openings/${o.company}.md`));
  }
  if (skill && touched.size) { try { await recordUse([skill.id], [...touched]); } catch {} }
  return total;
}

// The tagged companies, as often as their Tag says: their boards are read, the agent researches each company whose Tag
// asks for it, and what is new on the boards is judged. Started by hand it does all of it now.
const MAX_RESEARCH = 8;                     // at most this many companies researched in one run
async function runResearch(lang: Lang, byHand = false): Promise<Out> {
  const plan = await researchPlan(byHand);
  if (!plan.tagged) return { result: 'nothing', summary: t(lang, 'log.research_off'), cost: 0, note: '' };
  if (!plan.boards.length && !plan.companies.length) return { result: 'nothing', summary: t(lang, 'log.research_rested'), cost: 0, note: '' };
  const skill = await forRoutine('dossier');
  let cost = 0; const done: string[] = [], errors: string[] = [];
  for (const company of plan.companies.slice(0, MAX_RESEARCH)) {
    const r = await alone(await researchPrompt(company, lang, skill?.instructions), { readOnly: true, kind: 'research' });
    if (!r) { if (!done.length && !errors.length) return null; errors.push(t(lang, 'log.busy_mid')); break; }
    cost += r.cost;
    if (r.error) { errors.push(`${company}: ${r.error}`); continue; }
    try { await saveResearch(company, r.reply); done.push(company); } catch (e: any) { errors.push(`${company}: ${say(lang, e)}`); }
  }
  if (skill && done.length) { try { await recordUse([skill.id], done.map(c => `Openings/Research/${c}.md`)); } catch {} }
  const b = plan.boards.length ? await readBoards(plan.boards) : { read: 0, fresh: 0, failed: [] as string[] };
  const offered = b.read ? await unjudged() : [], j = offered.length ? await judge(offered, lang) : null;
  if (j) cost += j.cost;
  const summary = [t(lang, 'log.openings_read', { n: b.read, fresh: b.fresh }).trim(), j && !j.error && !j.busy ? t(lang, 'log.openings_fit', { n: j.n, high: j.high, medium: j.medium }).trim() : '',
    done.length ? t(lang, 'log.research', { list: done.join(', ') }) : '', [...b.failed, ...errors, j?.error || ''].filter(Boolean).length ? t(lang, 'log.failures', { list: [...b.failed, ...errors, j?.error || ''].filter(Boolean).join(' | ') }).trim() : ''].filter(Boolean).join(' ');
  return { result: done.length || b.read ? 'ok' : 'error', summary: summary.slice(0, 400), cost, note: done.length ? `Openings/Research/${done[0]}.md` : 'Openings/Watches.md' };
}

async function runBrief(lang: Lang): Promise<Out> {
  const [s, ag, rs, ps, fresh] = [await state(), await agenda(), await routes(), await processes(), await news()];
  const all = [...s.layers, ...s.base];
  const in7 = day(new Date(Date.now() + 7 * 864e5));
  const steps = ag.filter(x => x.day <= in7).map(x => `- ${x.company}: ${x.step} on ${x.when}${x.day < day() ? ' (the date has passed and the step is not marked done)' : ''}`);
  const important = s.important.map(id => all.find(n => n.id === id)).filter(Boolean).map(n => `- [[${n!.title}]] (${n!.priority || 'pinned'}; last changed ${daysSince(n!.modified)} days ago) — file: ${n!.id}`);
  const projects = s.projects.map(p => { const n = all.find(x => x.id === p.id); return `- [[${p.name}]]: ${p.done} of ${p.total} tasks (${p.pct}%); last changed ${n ? daysSince(n.modified) : '?'} days ago — file: ${p.id}`; });
  const undated = ps.filter(p => !p.outcome && p.current >= 0 && !p.steps[p.current].when).map(p => `- ${p.company}: current step "${p.steps[p.current].name}" has no date`);
  const prompt = `Write the user's morning brief. You are in read-only mode: do not write files; return only the data. The server already gathered the facts below; use them, and read a note only if you need a detail to say something useful.

Today is ${day()}, ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()]}.

Interview steps in the next 7 days:
${steps.join('\n') || '- none'}

Active processes with no date on the current step:
${undated.join('\n') || '- none'}

New openings worth a look, from the boards of the companies the user watches (they are on the Interviews screen):
${fresh.slice(0, 6).map(o => `- ${o.company}: ${o.title} (fit ${o.fit})`).join('\n') || '- none'}${fresh.length > 6 ? `\n- and ${fresh.length - 6} more` : ''}

Important notes:
${important.join('\n') || '- none'}

Projects:
${projects.join('\n') || '- none'}

Tracked flight routes:
${rs.filter(r => r.state === 'active').map(r => `- ${r.origin} → ${r.destination}, cap ${r.currency} ${r.cap}: ${r.source === 'waiting' ? 'waiting for a price source' : r.source}`).join('\n') || '- none'}

${(await forAgent()).ids.includes('google-calendar') ? 'Google Calendar is connected: read today\'s events and those of the next 2 days there, and mention the ones that matter. Say nothing about the calendar when it has nothing.' : 'There is no calendar connected: do not talk about meetings or appointments.'}

Answer ONLY with a \`\`\`json block holding an object:
{
  "brief": "the text of the brief, in Markdown",
  "proposals": [ { "target": "path of the note file, as shown above", "title": "what changes, in a few words", "reason": "one sentence", "text": "what to append to the end of the note" } ]
}
Rules for the brief: at most 9 lines, for a narrow panel. Start with what has a date (steps today and in the next days), then what has been stalled the longest. Short paragraphs and lists; no headings or tables. Mention notes as [[Title]]. End with one suggestion of what to do first today. If there is almost nothing to say, say so in two lines: do not pad.
Rules for the proposals: 0 to 2, only when there is something clearly useful and small (for example, adding to a stalled project a "- [ ]" list with the next step, or linking two notes with [[...]]). The target must be one of the files listed above. A proposal only appends text to the end of the note; never ask to delete or rewrite. When in doubt, return [].
${writeIn()}`;
  const r = await alone(prompt, { readOnly: true, kind: 'brief' });
  if (!r) return null;
  if (r.error) return { result: 'error', summary: r.error.slice(0, 400), cost: r.cost, note: '' };
  let data: any;
  try { data = jsonFromReply(r.reply); } catch (e: any) { return { result: 'error', summary: say(lang, e), cost: r.cost, note: '' }; }
  const text = String(data?.brief ?? '').trim().slice(0, 3000);
  if (!text) return { result: 'error', summary: t(lang, 'error.empty_brief'), cost: r.cost, note: '' };
  let made = 0;
  for (const p of (Array.isArray(data.proposals) ? data.proposals : []).slice(0, 2)) if (await createProposal(p, 'brief')) made++;
  const name = `Brief ${day()}`;
  await writeDoc(join(FOLDER, name + '.md'), `---\ntype: brief\ntags: [aether]\n---\n\n# ${name}\n\n${text}\n`);
  // the brief also leaves the draft of the day on the Planner, for the user to accept
  let planned = '', extra = 0;
  try { const p = await draftPlan(lang); if (p) { extra = p.cost; if (!p.error && p.planned) planned = t(lang, 'log.plan', { n: p.planned }); } } catch {}
  await openConversation(`**${t(lang, 'brief.title')}**\n\n${text}${made ? `\n\n${t(lang, 'brief.proposals', { n: made })}` : ''}`);
  return { result: 'ok', summary: (made ? t(lang, 'log.brief_proposals', { n: made }) : t(lang, 'log.brief')) + planned, cost: r.cost + extra, note: `Aether/Routines/${name}.md` };
}
// Copies the events of the coming days from Google Calendar into the note the Planner reads.
async function runCalendar(lang: Lang): Promise<Out> {
  const r = await syncCalendar();
  if (!r) return null;
  if (r.off) return { result: 'nothing', summary: t(lang, 'log.calendar_off'), cost: 0, note: '' };
  if (r.error) return { result: 'error', summary: t(lang, r.error).slice(0, 400), cost: r.cost, note: '' };
  return { result: 'ok', summary: t(lang, 'log.calendar', { n: r.count }), cost: r.cost, note: 'Aether/Planner/Calendar.md' };
}
const DO: Record<Id, (lang: Lang, byHand?: boolean) => Promise<Out>> = { openings: runOpenings, research: runResearch, calendar: runCalendar, dossier: runDossiers, brief: runBrief };

/* ---------------- running and scheduling ---------------- */
export let running = '';                    // the id of the routine in progress, or ''
// A scheduled run that fails is tried again later the same day, twice at most: a dropped connection or a busy service
// should not cost the day's brief, and three failures in a row are not going to be fixed by a fourth.
export const RETRY_MINUTES = [5, 15];
const failed = new Map<string, { day: string; times: number; next: number }>();   // kept in memory: a restart runs what is due anyway
export const forgetFailures = () => failed.clear();
// Returns false when it could not start (agent busy or another routine running).
export async function runRoutine(id: string, { silent = false } = {}): Promise<boolean> {
  const r = (await config()).find(x => x.id === id);
  if (!r) throw new Fail('error.routine_missing');
  if (running || busy) return false;
  running = r.id;
  const start = new Date(), lang = await language();
  try {
    await commit(OUTSIDE);
    return await watching(async () => {
      let out: Out;
      try { out = await DO[r.id](lang, !silent); } catch (e: any) { out = { result: 'error', summary: say(lang, e).slice(0, 400), cost: 0, note: '' }; }
      if (!out) return false;
      // only a scheduled run is tried again: one started by hand has the user there to see it fail
      const before = failed.get(r.id), times = before?.day === day(start) ? before.times : 0;
      const again = silent && out.result === 'error' && times < RETRY_MINUTES.length ? new Date(Date.now() + RETRY_MINUTES[times] * 60_000) : null;
      if (again) {
        failed.set(r.id, { day: day(start), times: times + 1, next: again.getTime() });
        out.summary = `${out.summary} ${t(lang, 'log.retry', { time: clock(again) })}`.trim().slice(0, 400);
      } else {
        failed.delete(r.id);
        const list = await config();
        list.find(x => x.id === r.id)!.lastRun = start.toISOString();
        await writeConfig(list);
      }
      // A scheduled run with nothing to do stays out of the log, so it does not fill up with empty lines.
      if (!(silent && out.result === 'nothing')) await record({ routine: r.id, start: start.toISOString(), duration: Math.round((Date.now() - start.getTime()) / 1000), cost: out.cost, result: out.result, summary: out.summary, note: out.note });
      await commit(`Routine: ${r.id}`, { Job: r.id, Mode: 'routine', Result: out.result });
      return true;
    });
  } finally { running = ''; }
}
// How many whole days ago a routine last ran; a routine is due again when that reaches its "every".
const daysAgo = (iso: string) => Math.round((new Date(day() + 'T00:00').getTime() - new Date(day(new Date(iso)) + 'T00:00').getTime()) / 864e5);
const rested = (r: Routine) => !r.lastRun || daysAgo(r.lastRun) >= r.every;
// Every minute: the first enabled routine that is past its time and has not run for as many days as it waits between runs.
export async function tick() {
  if (running || busy) return;
  try {
    const now = clock(), today = day();
    for (const r of await config()) {
      if (!r.enabled || now < r.time || !rested(r)) continue;
      const f = failed.get(r.id);
      if (f && f.day === today && Date.now() < f.next) continue;   // waiting to be tried again: the next ones go ahead
      await runRoutine(r.id, { silent: true });
      return;                                // one per minute, in order
    }
  } catch (e) { console.error('scheduler:', e); }
}
export function schedule() {
  if (process.env.AETHER_NO_ROUTINES) return;
  setTimeout(tick, 20_000);
  setInterval(tick, 60_000);
}
export async function panel() {
  const now = clock(), today = day();
  return {
    running,
    routines: (await config()).map(r => {
      const ranToday = !!r.lastRun && day(new Date(r.lastRun)) === today;
      // the day it is next due: today when it has rested long enough, else its last run plus its interval
      const wait = r.lastRun ? r.every - daysAgo(r.lastRun) : 0;
      return { ...r, ranToday, next: !r.enabled ? 'off' : wait > 1 ? 'later' : wait === 1 ? 'tomorrow' : now < r.time ? 'today' : 'now', nextDay: day(new Date(Date.now() + Math.max(0, wait) * 864e5)) };
    }),
    log: await log(),
    proposals: await proposals(),
  };
}
