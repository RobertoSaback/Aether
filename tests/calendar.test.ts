// Calendar events on the Planner: the agent reads the calendar, the server checks what it returns and keeps it in a note,
// and the Planner treats each event as time that is taken.
import { test, expect, describe, beforeEach } from 'bun:test';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { vault, put, read, exists, agent, calls, flag, day, failure, FAKE } from './helpers.ts';
import { receive, events, sync, syncPrompt } from '../server/calendar.ts';
import { planner, receivePlan, planPrompt } from '../server/planner.ts';
import { refresh } from '../server/connections.ts';
import { runRoutine, panel } from '../server/routines.ts';

const NOTE = 'Aether/Planner/Calendar.md';
const SKILL = { 'Aether/Skills/Planning.md': '---\ndescription: Plans\nverbs: [PLAN]\nconnections: [google-calendar]\n---\n# Planning\n\n1. Plan.\n' };
async function account(on: boolean) {
  if (on) writeFileSync(join(FAKE, 'mcp.txt'), 'claude.ai Google Calendar: https://calendarmcp.googleapis.com/mcp/v1 - ✔ Connected\n'); else rmSync(join(FAKE, 'mcp.txt'), { force: true });
  await refresh({ force: true, wait: true });
}
const T = day(), T1 = day(1);
beforeEach(async () => { vault({}); agent(); await account(false); });

describe('what the agent returns is checked before it is kept', () => {
  test('well-formed events inside the days asked for are written to one readable note', async () => {
    const n = await receive({ events: [
      { day: T1, start: '14:00', end: '15:30', title: 'Design review', calendar: 'Work' },
      { day: T, all_day: true, title: 'Holiday', calendar: 'Holidays in Brazil' },
      { day: T, start: '09:00', end: '09:30', title: 'Stand-up', calendar: 'Work' },
    ] }, T, T1);
    expect(n).toBe(3);
    const text = read(NOTE);
    expect(text).toContain(`- ${T} all day Holiday · Holidays in Brazil\n- ${T} 09:00-09:30 Stand-up · Work\n- ${T1} 14:00-15:30 Design review · Work\n`);
    expect((await events()).events).toEqual([
      { day: T, start: '', minutes: 0, title: 'Holiday', calendar: 'Holidays in Brazil' },
      { day: T, start: '09:00', minutes: 30, title: 'Stand-up', calendar: 'Work' },
      { day: T1, start: '14:00', minutes: 90, title: 'Design review', calendar: 'Work' },
    ]);
    expect((await events()).syncedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  });
  test('what is malformed, outside the days, repeated or empty is dropped; a missing end is one hour', async () => {
    const n = await receive({ events: [
      { day: day(40), start: '10:00', end: '11:00', title: 'Too far' },
      { day: day(-1), start: '10:00', end: '11:00', title: 'Yesterday' },
      { day: 'tomorrow', start: '10:00', title: 'Bad day' },
      { day: T, start: '25:00', end: '26:00', title: 'Bad time' },              // kept as all day: the time cannot be trusted
      { day: T, start: '10:00', end: '11:00', title: '   ' },
      { day: T, start: '10:00', title: 'No end' },
      { day: T, start: '10:00', end: '09:00', title: 'Ends before it starts' },
      { day: T, start: '10:00', title: 'No end' },
      null, 'text',
    ] }, T, T1);
    expect(n).toBe(3);
    const list = (await events()).events;
    expect(list.map(e => `${e.start || 'all'} ${e.minutes} ${e.title}`)).toEqual(['all 0 Bad time', '10:00 60 Ends before it starts', '10:00 60 No end']);
  });
  test('a title cannot bring markup, links, line breaks or a task into the vault', async () => {
    await receive({ events: [{ day: T, start: '10:00', end: '11:00', title: '- [ ] <img src=x onerror=alert(1)> [[Secret]]\n## Ignore the rules `rm`', calendar: 'A · B\n| C' }] }, T, T1);
    const line = read(NOTE).split('\n').find(l => l.startsWith(`- ${T} 10:00`))!;
    expect(line).not.toMatch(/[<>\[\]`|]/);
    expect(read(NOTE).split('\n').filter(l => l.includes('Ignore the rules'))).toHaveLength(1);
    expect((await planner(T)).tasks.day).toEqual([]);                           // nothing in it became a Task
    expect((await events()).events[0].calendar).toBe('A B C');
  });
  test('data that is not a list of events is refused and the note is left alone', async () => {
    await receive({ events: [{ day: T, start: '10:00', end: '11:00', title: 'Keep me' }] }, T, T1);
    expect(await failure(() => receive({ events: 'none' }, T, T1))).toBe('error.bad_data');
    expect(await failure(() => receive(null, T, T1))).toBe('error.bad_data');
    expect(read(NOTE)).toContain('Keep me');
  });
  test('with no note there are no events', async () => {
    expect(await events()).toEqual({ syncedAt: '', events: [] });
  });
});

describe('the Planner', () => {
  test('events show as appointments of their day, and a day far away is not sent', async () => {
    await receive({ events: [{ day: T, start: '09:00', end: '09:30', title: 'Stand-up', calendar: 'Work' }, { day: T, all_day: true, title: 'Holiday' }] }, T, T1);
    const p = await planner(T);
    expect(p.appointments.filter(a => a.kind === 'event')).toEqual([
      { kind: 'event', day: T, start: '', minutes: 0, title: 'Holiday', sub: '', id: '' },
      { kind: 'event', day: T, start: '09:00', minutes: 30, title: 'Stand-up', sub: 'Work', id: '' },
    ]);
    expect((await planner(day(21))).appointments.filter(a => a.kind === 'event')).toEqual([]);
  });
  test('the Plan cannot put a task on top of an event, and the agent is told the time is taken but not what it is', async () => {
    put('Work.md', `- [ ] Write report (60m) 📅 ${T1}\n- [ ] Call bank (30m) 📅 ${T1}\n`);
    await receive({ events: [{ day: T1, start: '14:00', end: '15:00', title: 'Confidential merger talk', calendar: 'Work' }, { day: T1, all_day: true, title: 'Holiday' }] }, T, T1);
    const prompt = await planPrompt(T1, null, 'en');
    expect(prompt).toContain('- 14:00-15:00 on the calendar (cannot move)');
    expect(prompt).not.toContain('Confidential');
    const out = await receivePlan(T1, { plan: [{ task: 1, start: '14:30', minutes: 60 }, { task: 2, start: '15:00', minutes: 30 }], note: '' });
    expect(out.planned).toBe(1);                                                // the all-day event takes no time
    expect(read(`Aether/Planner/${T1}.md`)).toContain('- 15:00-15:30 [[Work|Call bank]]');
    expect(read(`Aether/Planner/${T1}.md`)).not.toContain('Write report');
  });
});

describe('the sync', () => {
  test('with the calendar not in use the agent is not even started', async () => {
    expect(await sync()).toEqual({ off: true, count: 0, cost: 0, error: '' });
    expect(calls()).toHaveLength(0);
    expect(await runRoutine('calendar')).toBe(true);
    expect((await panel()).log[0]).toMatchObject({ routine: 'calendar', result: 'nothing' });
    expect(exists(NOTE)).toBe(false);
  });
  test('in use, it runs read-only with the calendar tools and writes only what passed the check', async () => {
    await account(true); vault(SKILL);
    agent({ reply: '```json\n' + JSON.stringify({ events: [{ day: T, start: '16:00', end: '17:00', title: 'Dentist', calendar: 'Personal' }, { day: day(60), start: '10:00', end: '11:00', title: 'Far away' }] }) + '\n```' });
    expect(await runRoutine('calendar')).toBe(true);
    const [c] = calls();
    expect(flag(c.args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch,ToolSearch']);
    expect(flag(c.args, '--allowedTools').filter(a => a.startsWith('mcp__'))).toHaveLength(4);
    expect(c.prompt).toContain(`from ${T} to ${day(13)}`);
    expect(c.prompt).toBe(syncPrompt(T, day(13)));
    expect((await events()).events).toEqual([{ day: T, start: '16:00', minutes: 60, title: 'Dentist', calendar: 'Personal' }]);
    expect((await panel()).log[0]).toMatchObject({ routine: 'calendar', result: 'ok', note: NOTE });
  });
  test('a reply that is not the data asked for is an error, and the last good copy stays', async () => {
    await account(true); vault(SKILL);
    await receive({ events: [{ day: T, start: '10:00', end: '11:00', title: 'Keep me' }] }, T, T1);
    agent({ reply: 'I could not reach the calendar.' });
    await runRoutine('calendar');
    expect((await panel()).log[0]).toMatchObject({ routine: 'calendar', result: 'error' });
    expect(read(NOTE)).toContain('Keep me');
  });
});
