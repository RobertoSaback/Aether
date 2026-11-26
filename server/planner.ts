// The Planner: Tasks are checkbox lines in any note, in the Obsidian Tasks format; Blocks, focus time and Goals live in
// the day and week notes of Aether/Planner. Nothing is cached and there is no data file: see docs/adr/0009.
import { readFile } from 'node:fs/promises';
import { load, store } from './files.ts';
import { join, relative, basename, dirname, normalize, sep } from 'node:path';
import { VAULT, files } from './vault.ts';
import { one } from './cards.ts';
import { agenda } from './career.ts';
import { events as calendarEvents } from './calendar.ts';
import { config as routines } from './routines.ts';
import { preferences } from './preferences.ts';
import { weather, lastPlace } from './weather.ts';
import { alone, writeIn } from './agent.ts';
import { Fail, type Lang } from './i18n.ts';

const DIR = join(VAULT, 'Aether', 'Planner');
const MAX_GOALS = 5;
const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s: string, n: number) => { const d = fromYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(fromYmd(s).getTime());
const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
const toTime = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

// Monday to Sunday, with the ISO week number
export function weekOf(day: string) {
  const mon = addDays(day, -((fromYmd(day).getDay() + 6) % 7)), thu = fromYmd(addDays(mon, 3));
  const jan4 = new Date(thu.getFullYear(), 0, 4), first = new Date(jan4); first.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7));
  const number = 1 + Math.round((fromYmd(mon).getTime() - first.getTime()) / (7 * 864e5));
  return { id: `${thu.getFullYear()}-W${pad(number)}`, number, days: Array.from({ length: 7 }, (_, i) => addDays(mon, i)) };
}

/* ---------------- Tasks: every checkbox line of the user's notes ---------------- */
export type Task = {
  note: string; line: number; raw: string;      // where it is written: the three together find the line again
  title: string;                                // the note it comes from
  text: string; done: boolean; due: string; doneOn: string; minutes: number; tags: string[]; id: string; goal: string;
};
// Agent-owned notes and the data notes of other screens hold no Tasks; an interview's checkboxes are Steps.
const skip = (note: string) => (note.startsWith('Aether/') && !note.startsWith('Aether/Planner/')) || /^(Opportunities|Openings|Travel|Interviews)\//.test(note);
const TASK = /^\s*[-*]\s*\[( |x|X)\]\s+(.*)$/;
const ID_END = /\s\^(t-[a-z0-9]+)\s*$/;
const DUE = /\s*📅\s*(\d{4}-\d{2}-\d{2})/, DONE = /\s*✅\s*(\d{4}-\d{2}-\d{2})/;
// a tag has at least one character that is not a digit: "#12" is an issue number, not a tag (the same rule Obsidian uses)
const TAG = /(^|\s)#(?!\d+(?!\S))([\p{L}\d_/-]+)/gu;
// the run of tags, dates and the block id that closes a task line
const TAIL = /(?:\s+(?:#(?!\d+(?!\S))[\p{L}\d_/-]+|📅\s*\d{4}-\d{2}-\d{2}|✅\s*\d{4}-\d{2}-\d{2}|\^t-[a-z0-9]+))+\s*$/u;
const DUR = /\s*\((?=\d)(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\)/;

function parse(note: string, title: string, line: number, raw: string, heading: string): Task | null {
  const m = raw.match(TASK); if (!m) return null;
  let text = m[2];
  const grab = (re: RegExp) => { const x = text.match(re); if (x) text = text.replace(re, ' '); return x; };
  const id = grab(ID_END)?.[1] ?? '', due = grab(DUE)?.[1] ?? '', doneOn = grab(DONE)?.[1] ?? '', dur = grab(DUR);
  const tags: string[] = [];
  text = text.replace(TAG, (_, s, tag) => { tags.push(tag.toLowerCase()); return s; });
  text = text.replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a.split('/').pop()).replace(/\s+/g, ' ').trim();
  const goal = tags.find(t => t.startsWith('goal/'))?.slice(5) ?? heading.match(/#goal\/([\p{L}\d_-]+)/u)?.[1]?.toLowerCase() ?? '';
  return { note, line, raw, title, text, done: m[1] !== ' ', due, doneOn, minutes: dur ? +(dur[1] || 0) * 60 + +(dur[2] || 0) : 0, tags: tags.filter(t => !t.startsWith('goal/')), id, goal };
}
async function scan(): Promise<Task[]> {
  const out: Task[] = [];
  await Promise.all((await files(VAULT)).map(async path => {
    const note = relative(VAULT, path).split(sep).join('/');
    if (skip(note)) return;
    const text = await readFile(path, 'utf8');
    if (!text.includes('[')) return;
    let heading = '';
    text.split(/\r?\n/).forEach((l, i) => {
      const h = l.match(/^#{1,6}\s+(.*)$/); if (h) { heading = h[1]; return; }
      const t = parse(note, basename(path, '.md'), i, l, heading); if (t) out.push(t);
    });
  }));
  return out.sort((a, b) => a.note.localeCompare(b.note) || a.line - b.line);
}

// Rewrites one task line and nothing else. The line is found by its number and, if the note changed meanwhile, by its text.
function notePath(note: unknown): string {
  const n = one(note), p = normalize(join(VAULT, n));
  if (!n.toLowerCase().endsWith('.md') || !p.startsWith(VAULT + sep) || skip(n)) throw new Fail('error.task_moved');
  return p;
}
async function editLine(ref: any, change: (raw: string) => string): Promise<string> {
  const path = notePath(ref?.note), raw = String(ref?.raw ?? '');
  const text = await load(path);
  if (text === null) throw new Fail('error.task_moved');
  const eol = text.includes('\r\n') ? '\r\n' : '\n', lines = text.split(/\r?\n/);
  const i = lines[Number(ref?.line)] === raw ? Number(ref.line) : lines.indexOf(raw);
  if (i < 0 || !TASK.test(lines[i])) throw new Fail('error.task_moved');
  lines[i] = change(lines[i]);
  await store(path, lines.join(eol));
  return lines[i];
}
// puts a token (a date, a duration, a tag) at the end of the line, before the block id, replacing the one matched by re
function put(raw: string, re: RegExp, token: string): string {
  let id = '';
  raw = raw.replace(ID_END, x => { id = ' ' + x.trim(); return ''; }).replace(re, '').replace(/\s+$/, '');
  return raw + (token ? ' ' + token : '') + id;
}
const withId = (raw: string) => (ID_END.test(raw) ? raw : `${raw.replace(/\s+$/, '')} ^t-${Math.random().toString(36).slice(2, 6)}${Math.random().toString(36).slice(2, 4)}`);
const idOf = (raw: string) => raw.match(ID_END)?.[1] ?? '';
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/* ---------------- the day note: new Tasks, Blocks, focus time (and, later, the Plan) ---------------- */
const dayFile = (day: string) => join(DIR, `${day}.md`);
const weekFile = (id: string) => join(DIR, `${id}.md`);
const read = async (path: string) => (await load(path)) ?? '';
const dayTemplate = (day: string) => `---\ntags: [aether, planner]\n---\n\n# ${day}\n\n## Tasks\n\n## Blocks\n\n## Focus\n\n## Plan\n`;
const weekTemplate = (w: { id: string; number: number }) => `---\ntags: [aether, planner]\n---\n\n# Week ${w.number} · ${w.id.slice(0, 4)}\n\nEach heading with a #goal/ tag is a Goal of this week. Tasks below it, or anywhere in the vault with the same tag, count for it.\n`;
const save = (path: string, text: string) => store(path, text.replace(/\n{3,}/g, '\n\n').replace(/\s*$/, '\n'));

// the non-empty lines of a "## name" section
function lines(text: string, name: string): string[] {
  const out: string[] = []; let inside = false;
  for (const l of text.split(/\r?\n/)) {
    const h = l.match(/^## (.+?)\s*$/);
    if (h) { inside = h[1].trim().toLowerCase() === name.toLowerCase(); continue; }
    if (inside && l.trim()) out.push(l);
  }
  return out;
}
function setLines(text: string, name: string, body: string[]): string {
  const all = text.split(/\r?\n/), out: string[] = []; let inside = false, found = false;
  for (const l of all) {
    const h = l.match(/^## (.+?)\s*$/);
    if (h) {
      inside = h[1].trim().toLowerCase() === name.toLowerCase();
      out.push(l);
      if (inside) { found = true; out.push('', ...body, ''); }
      continue;
    }
    if (!inside) out.push(l);
  }
  if (!found) out.push('', `## ${name}`, '', ...body, '');
  return out.join('\n');
}

type BlockLine = { start: string; end: string; note: string; task: string; title: string };
const BLOCK = /^\s*-\s+(\d\d:\d\d)\s*[-–]\s*(\d\d:\d\d)\s+\[\[([^#\]|]+)#\^(t-[a-z0-9]+)(?:\|([^\]]*))?\]\]/;
const readBlocks = (text: string): BlockLine[] => lines(text, 'Blocks').map(l => l.match(BLOCK)).filter(Boolean)
  .map(m => ({ start: m![1], end: m![2], note: m![3], task: m![4], title: m![5] || '' })).sort((a, b) => a.start.localeCompare(b.start));
const link = (note: string, id: string, title: string) => `[[${note.replace(/\.md$/, '')}#^${id}|${title.replace(/[\[\]|]/g, ' ').trim()}]]`;
const blockLine = (b: BlockLine) => `- ${b.start}-${b.end} ${link(b.note, b.task, b.title)}`;
const writeBlocks = (text: string, list: BlockLine[]) => setLines(text, 'Blocks', [...list].sort((a, b) => a.start.localeCompare(b.start)).map(blockLine));
const FOCUS = /^\s*-\s+(\d\d:\d\d)\s+(\d+)m\b/;
const focusOf = (text: string) => lines(text, 'Focus').reduce((s, l) => s + +(l.match(FOCUS)?.[2] ?? 0), 0);

/* ---------------- the Plan: the Agent's draft of the day, in the day note until each item is accepted ---------------- */
type PlanLine = { start: string; minutes: number; note: string; text: string; why: string };
const PLANLINE = /^\s*-\s+(\d\d:\d\d)\s*[-–]\s*(\d\d:\d\d)\s+\[\[([^\]|#]+)\|([^\]]*)\]\](?:\s+·\s+(.*))?$/;
const clean = (s: string) => s.replace(/[\[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
const readPlan = (text: string): PlanLine[] => lines(text, 'Plan').map(l => l.match(PLANLINE)).filter(Boolean)
  .map(m => ({ start: m![1], minutes: Math.max(5, toMin(m![2]) - toMin(m![1])), note: m![3], text: m![4], why: m![5] || '' }));
const planLine = (p: PlanLine) => `- ${p.start}-${toTime(toMin(p.start) + p.minutes)} [[${p.note}|${clean(p.text)}]]${p.why ? ' · ' + one(p.why).slice(0, 90) : ''}`;
const planId = (p: PlanLine) => `${p.start}|${p.note}|${p.text}`;
// a Plan item names its Task by note and text: the Task line is not touched until the item is accepted
const taskOf = (all: Task[], p: PlanLine) => all.find(t => !t.done && t.note.replace(/\.md$/, '') === p.note && clean(t.text) === p.text);

/* ---------------- Goals: the headings of the week note that carry a #goal/ tag ---------------- */
type GoalLine = { name: string; slug: string };
const GOAL = /^##\s+(.*?)\s*#goal\/([\p{L}\d_-]+)\s*$/u;
const readGoals = (text: string): GoalLine[] => text.split(/\r?\n/).map(l => l.match(GOAL)).filter(Boolean).map(m => ({ name: m![1].trim(), slug: m![2].toLowerCase() }));

/* ---------------- what the screen shows ---------------- */
const pub = (t: Task, today: string) => ({
  note: t.note, line: t.line, raw: t.raw, title: t.title, text: t.text, done: t.done, due: t.due, minutes: t.minutes, tag: t.tags[0] || '', id: t.id, goal: t.goal,
  late: !t.done && t.due && t.due < today ? Math.round((fromYmd(today).getTime() - fromYmd(t.due).getTime()) / 864e5) : 0,
});
export async function planner(dayArg?: unknown) {
  const today = ymd(), day = isDay(dayArg) ? dayArg : today, week = weekOf(day), [first, last] = [week.days[0], week.days[6]];
  const [all, prefs, steps, rts, cal] = await Promise.all([scan(), preferences(), agenda(), routines(), calendarEvents()]);
  const byId = new Map(all.filter(t => t.id).map(t => [t.id, t]));

  // the Blocks and the focus time of the week on screen
  const blocks: any[] = []; let focus = 0; const blockDays = new Map<string, Set<string>>();
  for (const d of week.days) {
    const text = await read(dayFile(d)); if (!text) continue;
    focus += focusOf(text);
    for (const b of readBlocks(text)) {
      const t = byId.get(b.task);
      blocks.push({ id: `${d}@${b.start}@${b.task}`, day: d, start: b.start, minutes: Math.max(5, toMin(b.end) - toMin(b.start)), title: t?.text ?? b.title, done: !!t?.done, goal: t?.goal ?? '', task: t ? pub(t, today) : null });
      if (!blockDays.has(b.task)) blockDays.set(b.task, new Set()); blockDays.get(b.task)!.add(d);
    }
  }
  const on = (t: Task, d: string) => t.due === d || t.doneOn === d || !!(t.id && blockDays.get(t.id)?.has(d)) || (d === today && !t.done && !!t.due && t.due < today);
  const inWeek = (t: Task) => week.days.some(d => on(t, d));
  const order = (a: Task, b: Task) => +a.done - +b.done || (a.due || '9').localeCompare(b.due || '9') || a.note.localeCompare(b.note) || a.line - b.line;

  // Goals of this week, and the unfinished ones of the last that were not brought over
  const count = (g: GoalLine) => { const l = all.filter(t => t.goal === g.slug); return { name: g.name, slug: g.slug, done: l.filter(t => t.done).length, total: l.length }; };
  const goals = readGoals(await read(weekFile(week.id))).map(count);
  const before = readGoals(await read(weekFile(weekOf(addDays(first, -7)).id))).map(count);
  const carry = week.days.includes(today) ? before.filter(g => g.done < g.total && !goals.some(x => x.slug === g.slug)) : [];

  const planned = all.filter(inWeek);
  // the draft: items whose Task was finished, removed or given a Block that day drop out by themselves
  const plan = day < today ? [] : readPlan(await read(dayFile(day))).map(p => ({ p, t: taskOf(all, p) }))
    .filter(x => x.t && !(x.t.id && blockDays.get(x.t.id)?.has(day)))
    .map(x => ({ id: planId(x.p), start: x.p.start, minutes: x.p.minutes, text: x.t!.text, why: x.p.why, task: pub(x.t!, today) }));
  const p = prefs.planner;
  return {
    today, day, week,
    tasks: {
      day: all.filter(t => on(t, day)).sort(order).map(t => pub(t, today)),
      week: planned.sort(order).map(t => pub(t, today)),
      nodate: all.filter(t => !t.done && !t.due && !(t.id && blockDays.has(t.id)) && !t.note.startsWith('Aether/Planner/')).slice(0, 120).map(t => pub(t, today)),
    },
    blocks, plan,
    appointments: [
      ...steps.filter(s => s.day >= first && s.day <= last).map(s => ({ kind: 'step', day: s.day, start: isTime(s.when.slice(11, 16)) ? s.when.slice(11, 16) : '', minutes: 60, title: s.step, sub: s.company, id: s.id })),
      // what the calendar Routine copied from Google Calendar; start '' is an all-day event
      ...cal.events.filter(e => e.day >= first && e.day <= last).map(e => ({ kind: 'event', day: e.day, start: e.start, minutes: e.minutes, title: e.title, sub: e.calendar, id: '' })),
      // the line of routines on the schedule is the daily ones; one that waits days between runs is on the Routines sheet
      ...rts.filter(r => r.enabled && r.every === 1).map(r => ({ kind: 'routine', day: '', start: r.time, minutes: 0, title: r.id, sub: '', id: r.id })),
    ],
    goals, carry, maxGoals: MAX_GOALS,
    progress: {
      days: week.days.map(d => { const l = all.filter(t => on(t, d)); return { day: d, done: l.filter(t => t.done).length, planned: l.length }; }),
      focus, done: planned.filter(t => t.done).length, total: planned.length,
    },
    prefs: { start: isTime(p.day_start) ? p.day_start : '08:00', end: isTime(p.day_end) ? p.day_end : '20:00', focus: Math.min(120, Math.max(5, parseInt(p.focus_minutes) || 25)), rest: Math.min(60, Math.max(1, parseInt(p.break_minutes) || 5)), city: p.city || '' },
  };
}

/* ---------------- changes ---------------- */
const minutesOf = (v: unknown, fallback = 30) => { const n = Math.round(Number(v)); return n >= 5 && n <= 720 ? n : fallback; };
const future = (day: unknown): string => { if (!isDay(day)) throw new Fail('error.day'); if (day < ymd()) throw new Fail('error.past_day'); return day; };

// A new Task goes to the day note of the day it is for.
export async function addTask(d: any) {
  const text = one(d?.text).replace(/[\[\]^]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  if (!text) throw new Fail('error.task_text');
  const day = isDay(d?.day) ? d.day : ymd(), min = d?.minutes ? minutesOf(d.minutes, 0) : 0;
  const text0 = (await read(dayFile(day))) || dayTemplate(day);
  await save(dayFile(day), setLines(text0, 'Tasks', [...lines(text0, 'Tasks'), `- [ ] ${text}${min ? ` (${min}m)` : ''} 📅 ${day}`]));
}
// Checking the box, giving a date or a duration, linking to a Goal: each one edits the line where the Task is written.
export async function changeTask(d: any) {
  await editLine(d, raw => {
    if ('done' in d) {
      raw = raw.replace(/\[( |x|X)\]/, d.done ? '[x]' : '[ ]');
      raw = put(raw, DONE, d.done ? `✅ ${ymd()}` : '');
    }
    if ('due' in d) { if (d.due && !isDay(d.due)) throw new Fail('error.day'); raw = put(raw, DUE, d.due ? `📅 ${d.due}` : ''); }
    if ('minutes' in d) {                                        // the duration sits right after the text, where the user would write it
      const min = d.minutes ? minutesOf(d.minutes) : 0;
      raw = raw.replace(DUR, '');
      const cut = raw.search(TAIL), at = cut < 0 ? raw.replace(/\s+$/, '').length : cut;
      raw = raw.slice(0, at).replace(/\s+$/, '') + (min ? ` (${min}m)` : '') + raw.slice(at);
    }
    if ('goal' in d) raw = put(raw, /\s*#goal\/[\p{L}\d_-]+/u, d.goal ? `#goal/${slug(one(d.goal))}` : '');
    return raw;
  });
}
// A Block reserves time on a day for a Task. The Task line gets an Obsidian block id so the Block still finds it after its text changes.
export async function addBlock(d: any) {
  const day = future(d?.day);
  if (!isTime(d?.start)) throw new Fail('error.time');
  const raw = await editLine(d, withId), t = parse(one(d.note), '', 0, raw, '')!;
  const min = minutesOf(d?.minutes, t.minutes || 30), start = Math.min(toMin(d.start), 24 * 60 - min);
  const text = (await read(dayFile(day))) || dayTemplate(day);
  await save(dayFile(day), writeBlocks(text, [...readBlocks(text), { start: toTime(start), end: toTime(start + min), note: one(d.note), task: idOf(raw), title: t.text }]));
}
function splitId(id: unknown) { const m = one(id).match(/^(\d{4}-\d{2}-\d{2})@(\d\d:\d\d)@(t-[a-z0-9]+)$/); if (!m) throw new Fail('error.block_missing'); return { day: m[1], start: m[2], task: m[3] }; }
export async function changeBlock(id: string, d: any) {
  const k = splitId(id); future(k.day);
  const text = await read(dayFile(k.day)), list = readBlocks(text), i = list.findIndex(b => b.start === k.start && b.task === k.task);
  if (i < 0) throw new Fail('error.block_missing');
  const [b] = list.splice(i, 1), len = 'minutes' in d ? minutesOf(d.minutes) : Math.max(5, toMin(b.end) - toMin(b.start));
  if ('start' in d && !isTime(d.start)) throw new Fail('error.time');
  const start = Math.min(toMin('start' in d ? d.start : b.start), 24 * 60 - len), to = 'day' in d ? future(d.day) : k.day;
  const moved = { ...b, start: toTime(start), end: toTime(start + len) };
  if (to === k.day) return save(dayFile(k.day), writeBlocks(text, [...list, moved]));
  await save(dayFile(k.day), writeBlocks(text, list));
  const other = (await read(dayFile(to))) || dayTemplate(to);
  await save(dayFile(to), writeBlocks(other, [...readBlocks(other), moved]));
}
export async function removeBlock(id: string) {
  const k = splitId(id); future(k.day);
  const text = await read(dayFile(k.day)), list = readBlocks(text), i = list.findIndex(b => b.start === k.start && b.task === k.task);
  if (i < 0) throw new Fail('error.block_missing');
  list.splice(i, 1);
  await save(dayFile(k.day), writeBlocks(text, list));
}
// Focus time: the minutes really spent, logged on the day they happened, with the Task when there was one.
export async function addFocus(d: any) {
  const min = Math.round(Number(d?.minutes)); if (!(min >= 1 && min <= 600)) return;
  const day = ymd(), now = new Date(), at = toTime(Math.max(0, now.getHours() * 60 + now.getMinutes() - min));
  let what = 'free focus';
  if (d?.note) { try { const raw = await editLine(d, withId); what = link(one(d.note), idOf(raw), parse(one(d.note), '', 0, raw, '')!.text); } catch { /* the Task is gone: the time still counts */ } }
  const text = (await read(dayFile(day))) || dayTemplate(day);
  await save(dayFile(day), setLines(text, 'Focus', [...lines(text, 'Focus'), `- ${at} ${min}m ${what}`]));
}
// A Goal is a heading of the week note with its tag.
export async function addGoal(d: any) {
  const name = one(d?.name).replace(/[#\[\]^]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60), tag = slug(one(d?.slug) || name);
  if (!name || !tag) throw new Fail('error.goal_name');
  const week = weekOf(isDay(d?.day) ? d.day : ymd()), text = (await read(weekFile(week.id))) || weekTemplate(week), have = readGoals(text);
  if (have.some(g => g.slug === tag)) return;
  if (have.length >= MAX_GOALS) throw new Fail('error.goals_full', { n: MAX_GOALS });
  await save(weekFile(week.id), `${text.replace(/\s*$/, '')}\n\n## ${name} #goal/${tag}\n`);
}

/* ---------------- the Plan: asking the Agent, receiving the draft, accepting and declining ---------------- */
const drafts = new Map<string, { note: string; line: number; raw: string; text: string; minutes: number }[]>();   // the Tasks offered to the Agent, by day, in the order it saw them
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
// when the day on screen still has room: from now (today) or from the start of the day
const opens = (day: string, start: string) => (day === ymd() ? Math.max(toMin(start), Math.ceil((nowMin() + 5) / 15) * 15) : toMin(start));

async function forecastText(day: string, from: number, to: number, where: any): Promise<string> {
  try {
    const prefs = (await preferences()).planner, last = lastPlace();
    const q = prefs.city ? { city: prefs.city } : where?.lat != null ? { lat: String(where.lat), lon: String(where.lon) } : where?.city ? { city: String(where.city) } : last ? { lat: String(last.lat), lon: String(last.lon) } : null;
    const d = q ? (await weather(q)).days[day] : null;
    if (!d || d.hours.length < 24) return '- no forecast available';
    const out: string[] = [];
    for (let h = Math.floor(from / 60); h <= Math.min(23, Math.ceil(to / 60)); h += 2) out.push(`- ${pad(h)}:00: ${d.hours[h].temp}°C, rain ${d.hours[h].rain}%, wind ${d.hours[h].wind} km/h`);
    return out.join('\n');
  } catch { return '- no forecast available'; }
}
// What the Agent needs to draft the day. It answers with data; the server checks it and writes the Plan.
export async function planPrompt(dayArg: unknown, where: any, lang: Lang): Promise<string> {
  const day = future(isDay(dayArg) ? dayArg : ymd()), p = await planner(day), from = opens(day, p.prefs.start), to = toMin(p.prefs.end);
  if (to - from < 15) throw new Fail('error.plan_late');
  const blocked = (k: any) => p.blocks.some(b => b.task && b.task.note === k.note && b.task.text === k.text && (b.day === day || b.day > day));
  const same = (a: any, b: any) => a.note === b.note && a.text === b.text;
  const today = p.tasks.day.filter(k => !k.done && !blocked(k));
  const week = p.tasks.week.filter(k => !k.done && !blocked(k) && k.due > day && !today.some(x => same(x, k))).slice(0, 10);
  const loose = p.tasks.nodate.filter(k => !today.some(x => same(x, k))).slice(0, 8);
  const offered = [...today, ...week, ...loose];
  if (!offered.length) throw new Fail('error.plan_nothing');
  drafts.set(day, offered.map(k => ({ note: k.note, line: k.line, raw: k.raw, text: k.text, minutes: k.minutes })));
  const row = (k: any) => `${offered.indexOf(k) + 1}. ${k.text}${k.minutes ? ` (${k.minutes} min)` : ' (no estimate)'}${k.late ? `; OVERDUE ${k.late} day(s)` : k.due ? `; for ${k.due}` : ''}${k.goal ? `; goal "${p.goals.find(g => g.slug === k.goal)?.name || k.goal}"` : ''}${k.tag ? `; #${k.tag}` : ''} — note ${k.title}`;
  const busy = [
    ...p.blocks.filter(b => b.day === day).map(b => `- ${b.start}-${toTime(toMin(b.start) + b.minutes)} ${b.title}${b.done ? ' (done)' : ''}`),
    ...p.appointments.filter(a => a.kind === 'step' && a.day === day && a.start).map(a => `- ${a.start}-${toTime(toMin(a.start) + a.minutes)} interview: ${a.title}, ${a.sub} (cannot move)`),
    ...p.appointments.filter(a => a.kind === 'event' && a.day === day && a.start).map(a => `- ${a.start}-${toTime(toMin(a.start) + a.minutes)} on the calendar (cannot move)`),
  ];
  return `Draft the user's plan for ${day} (${WEEKDAY[fromYmd(day).getDay()]}). You are in read-only mode: do not write files; return only the data. The server gathered the facts below; do not read notes unless a task is impossible to judge without it.

The day has room from ${toTime(from)} to ${p.prefs.end}. A focus cycle is ${p.prefs.focus} minutes with a ${p.prefs.rest} minute break.

Already on the day (do not overlap):
${busy.join('\n') || '- nothing'}

Tasks of the day, not yet on the schedule:
${today.map(row).join('\n') || '- none'}

Tasks dated later this week (bring one forward only if the day has room and it helps a goal):
${week.map(row).join('\n') || '- none'}

Tasks with no date (at most two, and only if the day has room):
${loose.map(row).join('\n') || '- none'}

Goals of the week:
${p.goals.map(g => `- ${g.name}: ${g.done} of ${g.total} tasks done`).join('\n') || '- none'}

Weather:
${await forecastText(day, from, to, where)}

Answer ONLY with a \`\`\`json block holding an object:
{ "plan": [ { "task": the number of the task in the lists above, "start": "HH:MM", "minutes": how long, "why": "a reason in at most 8 words" } ], "note": "one short sentence for the user, only if something did not fit or needs attention; else empty" }
Rules: overdue tasks first, then what moves a goal, then the rest. Times on quarter hours, inside the room of the day, never overlapping each other or what is already on the day; leave a short breath between items. Use the task's estimate; with no estimate, choose a sensible length. Put outdoor or exercise tasks where the weather is kindest. Do not fill the day: it is fine to leave tasks out, and say so in the note. Each task appears at most once.
${writeIn(lang)}`;
}
// Checks what the Agent returned against the day and writes it as the new draft, replacing the old one. Accepted items are Blocks already and stay.
export async function receivePlan(dayArg: unknown, data: any): Promise<{ planned: number; note: string }> {
  const day = future(isDay(dayArg) ? dayArg : ymd()), offered = drafts.get(day) || [], p = await planner(day);
  if (!Array.isArray(data?.plan)) throw new Fail('error.bad_data');
  const from = opens(day, p.prefs.start), to = toMin(p.prefs.end);
  const busy: [number, number][] = [
    ...p.blocks.filter(b => b.day === day && !b.done).map(b => [toMin(b.start), toMin(b.start) + b.minutes] as [number, number]),
    ...p.appointments.filter(a => (a.kind === 'step' || a.kind === 'event') && a.day === day && a.start).map(a => [toMin(a.start), toMin(a.start) + a.minutes] as [number, number]),
  ];
  const out: PlanLine[] = [], used = new Set<number>();
  for (const x of data.plan.slice(0, 12)) {
    const i = Math.round(Number(x?.task)) - 1, k = offered[i];
    if (!k || used.has(i) || !isTime(x?.start)) continue;
    const min = minutesOf(x?.minutes, k.minutes || 30), start = Math.round(toMin(x.start) / 5) * 5, end = start + min;
    if (start < from || end > to || busy.some(([a, b]) => start < b && end > a)) continue;
    used.add(i); busy.push([start, end]);
    out.push({ start: toTime(start), minutes: min, note: k.note.replace(/\.md$/, ''), text: clean(k.text), why: one(x?.why).replace(/[\[\]]/g, '') });
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  const text = (await read(dayFile(day))) || dayTemplate(day);
  await save(dayFile(day), setLines(text, 'Plan', out.map(planLine)));
  return { planned: out.length, note: one(data?.note).slice(0, 200) };
}
// Accepting an item makes it a Block; declining removes it from the draft. Either way the Task itself stays as it was.
export async function decidePlan(action: string, d: any, dayArg: unknown) {
  if (action !== 'accept' && action !== 'decline') throw new Fail('error.action');
  const day = future(isDay(dayArg) ? dayArg : ymd()), list = readPlan(await read(dayFile(day)));
  const chosen = d?.all ? list : list.filter(p => planId(p) === String(d?.id ?? ''));
  if (!chosen.length) throw new Fail('error.plan_missing');
  if (action === 'accept') {
    for (const p of chosen) {
      const t = taskOf(await scan(), p);                          // read again: accepting the one before may have changed a line
      if (t) await addBlock({ note: t.note, line: t.line, raw: t.raw, day, start: p.start, minutes: p.minutes });
    }
  }
  const text = await read(dayFile(day)), gone = new Set(chosen.map(planId));
  await save(dayFile(day), setLines(text, 'Plan', readPlan(text).filter(p => !gone.has(planId(p))).map(planLine)));
}
// The morning routine drafts today's Plan when there is none. undefined: nothing to do; null: the Agent is busy.
export async function draftPlan(lang: Lang): Promise<{ cost: number; planned: number; error: string } | null | undefined> {
  const day = ymd();
  if (readPlan(await read(dayFile(day))).length) return undefined;
  let prompt: string;
  try { prompt = await planPrompt(day, null, lang); } catch { return undefined; }
  const r = await alone(prompt, { readOnly: true, kind: 'plan' });
  if (!r) return null;
  if (r.error) return { cost: r.cost, planned: 0, error: r.error };
  try { return { cost: r.cost, planned: (await receivePlan(day, parseReply(r.reply))).planned, error: '' }; }
  catch { return { cost: r.cost, planned: 0, error: 'error.bad_data' }; }
}
function parseReply(reply: string): any {
  const fenced = [...reply.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].map(m => m[1]);
  for (const c of [...fenced.reverse(), reply.slice(Math.max(0, reply.search(/[\[{]/)))]) { try { return JSON.parse(c.trim()); } catch {} }
  throw new Fail('error.bad_data');
}

// What the chat is told when the user writes from the Planner: the day on screen and how planning is written in notes.
export async function plannerContext(dayArg: unknown): Promise<string> {
  const p = await planner(isDay(dayArg) ? dayArg : ymd());
  const task = (k: any) => `- [${k.done ? 'x' : ' '}] ${k.text}${k.minutes ? ` (${k.minutes}m)` : ''}${k.due ? `, for ${k.due}` : ''}${k.late ? `, overdue ${k.late} day(s)` : ''}${k.goal ? `, goal ${k.goal}` : ''} — file ${k.note}, line ${k.line + 1}`;
  return `[Context, not written by the user: they are on the Planner screen, looking at ${p.day} (today is ${p.today}, week ${p.week.id}).
Tasks of that day:
${p.tasks.day.map(task).join('\n') || '- none'}
Other tasks of the week:
${p.tasks.week.filter(k => !p.tasks.day.some(x => x.note === k.note && x.text === k.text)).slice(0, 15).map(task).join('\n') || '- none'}
Blocks of the week (time reserved for a task):
${p.blocks.map(b => `- ${b.day} ${b.start}, ${b.minutes} min: ${b.title}${b.done ? ' (done)' : ''}`).join('\n') || '- none'}
Interview steps of the week: ${p.appointments.filter(a => a.kind === 'step').map(a => `${a.day} ${a.start} ${a.title} at ${a.sub}`).join('; ') || 'none'}
Your draft plan waiting for the user to accept: ${p.plan.map(x => `${x.start} ${x.text} (${x.minutes} min)`).join('; ') || 'none'}
Goals of the week: ${p.goals.map(g => `${g.name} #goal/${g.slug} ${g.done}/${g.total}`).join('; ') || 'none'}
Focus time this week: ${p.progress.focus} min. The day runs ${p.prefs.start} to ${p.prefs.end}.
How planning is written, if the user asks you to change it (edit the files; the screen follows):
- A task is one checkbox line in the Obsidian Tasks format: "- [ ] Text (45m) #tag #goal/slug 📅 YYYY-MM-DD". Change only that line; keep a trailing "^t-..." id as it is. Completing: "[x]" plus " ✅ YYYY-MM-DD" before the id.
- New tasks go under "## Tasks" in Aether/Planner/YYYY-MM-DD.md of their day (create the file with the sections ## Tasks, ## Blocks, ## Focus, ## Plan if it is missing).
- A block is a line under "## Blocks" of that day's file: "- HH:MM-HH:MM [[note path without .md#^t-id|task text]]". The task line must end with that same " ^t-id" (six letters or digits after "t-"); add one if it has none. To move a block, change its time or move the line to another day's file.
- A goal is a heading "## Name #goal/slug" in Aether/Planner/${p.week.id}.md.
Days before ${p.today} are a record: do not change their files, except to complete or re-date a task that is still open. Say briefly what you changed.]`;
}
