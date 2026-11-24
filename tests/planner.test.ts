// The Planner: tasks are lines in the user's own notes, so the tests are about what a change does to the file.
import { test, expect, describe, beforeEach } from 'bun:test';
import { vault, put, read, exists, day, failure } from './helpers.ts';
import { planner, addTask, changeTask, addBlock, changeBlock, removeBlock, addFocus, addGoal, weekOf, planPrompt, receivePlan, decidePlan, plannerContext } from '../server/planner.ts';

const TODAY = day(), TOMORROW = day(1), YESTERDAY = day(-1);
const SITE = `# Site

Notes about the site, which no change may touch.

- [ ] Write the proposal (45m) #work 📅 ${TODAY}
- [ ] Fix issue #12 in the parser
- [x] Old thing ✅ 2026-01-01

## Launch #goal/launch

- [ ] Ship it
`;
// where a task is written, as the page sends it back with a change: note, line number and the line itself
const find = async (text: string, d = TODAY) => { const p = await planner(d); const k = [...p.tasks.day, ...p.tasks.week, ...p.tasks.nodate].find(k => k.text === text); return k && { note: k.note, line: k.line, raw: k.raw }; };
const seen = async (text: string, d = TODAY) => { const p = await planner(d); return [...p.tasks.day, ...p.tasks.week, ...p.tasks.nodate].find(k => k.text === text)!; };

beforeEach(() => vault({ 'Projects/Site.md': SITE }));

describe('reading tasks', () => {
  test('a checkbox line anywhere is a task, with its date, duration, tag and goal', async () => {
    const p = await planner(TODAY);
    expect(p.tasks.day.map(k => k.text)).toEqual(['Write the proposal']);
    expect(p.tasks.day[0]).toMatchObject({ note: 'Projects/Site.md', minutes: 45, tag: 'work', due: TODAY, done: false, late: 0 });
    expect((await seen('Ship it')).goal).toBe('launch');
  });
  test('notes that belong to the agent or to other screens hold no tasks', async () => {
    put('Aether/Skills/Career.md', '- [ ] not a task');
    put('Interviews/Wise/Process.md', '## Steps\n\n- [ ] Recruiter call');
    put('Travel/Routes.md', '- [ ] not a task either');
    const p = await planner(TODAY);
    expect(p.tasks.nodate.map(k => k.text).sort()).toEqual(['Fix issue #12 in the parser', 'Ship it']);
  });
  test('an overdue task shows on today, with how late it is', async () => {
    put('Late.md', `- [ ] Pay the accountant 📅 ${day(-2)}`);
    const k = (await planner(TODAY)).tasks.day.find(x => x.text === 'Pay the accountant')!;
    expect(k.late).toBe(2);
  });
  // Regression: "#12" was read as a tag and vanished from the task's text.
  test('a number after # is part of the text, not a tag', async () => {
    const k = await seen('Fix issue #12 in the parser');
    expect(k).toBeDefined();
    expect(k.tag).toBe('');
    await changeTask({ ...(await find('Fix issue #12 in the parser')), minutes: 30 });
    expect(read('Projects/Site.md')).toContain('- [ ] Fix issue #12 in the parser (30m)\n');
  });
  test('a week runs Monday to Sunday and follows the ISO numbering across years', () => {
    expect(weekOf('2026-11-25')).toMatchObject({ id: '2026-W48', number: 48 });
    expect(weekOf('2026-11-25').days[0]).toBe('2026-11-23');
    expect(weekOf('2026-11-29').id).toBe('2026-W48');                 // Sunday closes the week
    expect(weekOf('2027-01-01').id).toBe('2026-W53');                 // a Friday that still belongs to the old year
    expect(weekOf('2027-01-04').id).toBe('2027-W01');
    expect(weekOf('2024-12-30').id).toBe('2025-W01');                 // a Monday that already belongs to the next
  });
});

describe('changing a task rewrites one line', () => {
  test('checking the box marks it done with the date and leaves every other byte alone', async () => {
    await changeTask({ ...(await find('Write the proposal')), done: true });
    const after = read('Projects/Site.md');
    expect(after).toBe(SITE.replace(`- [ ] Write the proposal (45m) #work 📅 ${TODAY}`, `- [x] Write the proposal (45m) #work 📅 ${TODAY} ✅ ${TODAY}`));
    await changeTask({ ...(await find('Write the proposal')), done: false });
    expect(read('Projects/Site.md')).toBe(SITE);
  });
  test('Windows line endings survive', async () => {
    put('Win.md', '# Win\r\n\r\n- [ ] One\r\n- [ ] Two\r\n');
    await changeTask({ ...(await find('One')), done: true });
    expect(read('Win.md')).toBe(`# Win\r\n\r\n- [x] One ✅ ${TODAY}\r\n- [ ] Two\r\n`);
  });
  test('a date, a duration and a goal each go to their place, with the block id last', async () => {
    put('One.md', '- [ ] Draft the talk #work ^t-abc123');
    const ref = () => find('Draft the talk', TOMORROW);
    await changeTask({ ...(await ref()), due: TOMORROW });
    await changeTask({ ...(await ref()), minutes: 30 });
    await changeTask({ ...(await ref()), goal: 'Público' });
    expect(read('One.md')).toBe(`- [ ] Draft the talk (30m) #work 📅 ${TOMORROW} #goal/publico ^t-abc123`);
    await changeTask({ ...(await ref()), due: '', minutes: 0, goal: '' });
    expect(read('One.md')).toBe('- [ ] Draft the talk #work ^t-abc123');
  });
  test('the line is found by its text when the note changed above it', async () => {
    const ref = await find('Ship it');
    put('Projects/Site.md', 'A new first line\n' + SITE);
    await changeTask({ ...ref, done: true });
    expect(read('Projects/Site.md')).toContain(`- [x] Ship it ✅ ${TODAY}`);
  });
  test('a task that is no longer there fails instead of touching another line', async () => {
    const ref = await find('Ship it');
    put('Projects/Site.md', SITE.replace('- [ ] Ship it', '- [ ] Ship it tomorrow'));
    expect(await failure(() => changeTask({ ...ref, done: true }))).toBe('error.task_moved');
    expect(read('Projects/Site.md')).toContain('- [ ] Ship it tomorrow');
  });
  test('only notes inside the vault that may hold tasks can be edited', async () => {
    put('Aether/Skills/Career.md', '- [ ] x');
    for (const note of ['../outside.md', '/etc/passwd', 'Aether/Skills/Career.md', 'Projects/Site.txt', 'Interviews/Wise/Process.md'])
      expect(await failure(() => changeTask({ note, line: 0, raw: '- [ ] x', done: true }))).toBe('error.task_moved');
  });
  test('a date that is not a date is refused', async () => {
    expect(await failure(async () => changeTask({ ...(await find('Ship it')), due: 'tomorrow' }))).toBe('error.day');
  });
});

describe('the day note', () => {
  test('a new task is written under Tasks of its day, in the Obsidian Tasks format', async () => {
    await addTask({ text: '  Buy [milk]  ', minutes: 10, day: TOMORROW });
    expect(read(`Aether/Planner/${TOMORROW}.md`)).toContain(`## Tasks\n\n- [ ] Buy milk (10m) 📅 ${TOMORROW}\n`);
    expect(await failure(() => addTask({ text: '   ' }))).toBe('error.task_text');
  });
  test('a block gives the task an id and points to it; removing the block keeps the task', async () => {
    await addBlock({ ...(await find('Write the proposal')), day: TODAY, start: '23:00' });
    const line = read('Projects/Site.md').split('\n').find(l => l.includes('Write the proposal'))!;
    const id = line.match(/ \^(t-[a-z0-9]{6})$/)![1];
    expect(read(`Aether/Planner/${TODAY}.md`)).toContain(`- 23:00-23:45 [[Projects/Site#^${id}|Write the proposal]]`);
    const p = await planner(TODAY);
    expect(p.blocks).toHaveLength(1);
    expect(p.blocks[0]).toMatchObject({ day: TODAY, start: '23:00', minutes: 45, title: 'Write the proposal' });
    await removeBlock(p.blocks[0].id);
    expect((await planner(TODAY)).blocks).toHaveLength(0);
    expect(read('Projects/Site.md')).toContain(line);
  });
  test('a block follows its task after the text changes', async () => {
    await addBlock({ ...(await find('Write the proposal')), day: TODAY, start: '22:00' });
    put('Projects/Site.md', read('Projects/Site.md').replace('Write the proposal', 'Write the whole proposal'));
    expect((await planner(TODAY)).blocks[0].title).toBe('Write the whole proposal');
  });
  test('a block moves in time and between days, one line each', async () => {
    await addBlock({ ...(await find('Write the proposal')), day: TODAY, start: '21:00', minutes: 30 });
    let b = (await planner(TODAY)).blocks[0];
    await changeBlock(b.id, { start: '21:30' });
    b = (await planner(TODAY)).blocks[0];
    expect(b.start).toBe('21:30');
    await changeBlock(b.id, { day: TOMORROW });
    expect(read(`Aether/Planner/${TODAY}.md`)).not.toContain('21:30');
    expect(read(`Aether/Planner/${TOMORROW}.md`)).toContain('- 21:30-22:00 [[Projects/Site#^t-');
  });
  test('the past is a record: no block is added, moved or removed there', async () => {
    const ref = await find('Write the proposal');
    expect(await failure(() => addBlock({ ...ref, day: YESTERDAY, start: '10:00' }))).toBe('error.past_day');
    put(`Aether/Planner/${YESTERDAY}.md`, '## Blocks\n\n- 10:00-10:30 [[Projects/Site#^t-aaaaaa|Old]]\n');
    expect(await failure(() => changeBlock(`${YESTERDAY}@10:00@t-aaaaaa`, { start: '11:00' }))).toBe('error.past_day');
    expect(await failure(() => removeBlock(`${YESTERDAY}@10:00@t-aaaaaa`))).toBe('error.past_day');
    expect(await failure(() => removeBlock('not-an-id'))).toBe('error.block_missing');
  });
  test('focus time is logged on the day, with the task', async () => {
    await addFocus({ ...(await find('Ship it')), minutes: 25 });
    await addFocus({ minutes: 5 });
    await addFocus({ minutes: 0 });
    const note = read(`Aether/Planner/${TODAY}.md`);
    expect(note).toMatch(/- \d\d:\d\d 25m \[\[Projects\/Site#\^t-[a-z0-9]{6}\|Ship it\]\]/);
    expect(note).toMatch(/- \d\d:\d\d 5m free focus/);
    expect((await planner(TODAY)).progress.focus).toBe(30);
  });
  test('a week holds at most five goals, and a goal counts its tasks', async () => {
    for (const name of ['One', 'Two', 'Three', 'Four']) await addGoal({ name, day: TODAY });
    await addGoal({ name: 'Launch', day: TODAY });
    await addGoal({ name: 'Launch', day: TODAY });                     // the same goal twice is one goal
    expect(await failure(() => addGoal({ name: 'Six', day: TODAY }))).toBe('error.goals_full');
    const p = await planner(TODAY);
    expect(p.goals).toHaveLength(5);
    expect(p.goals.find(g => g.slug === 'launch')).toMatchObject({ done: 0, total: 1 });
  });
});

describe("the agent's plan is a draft the server checks", () => {
  const DAY = TOMORROW;
  beforeEach(() => vault({
    'Work.md': `- [ ] Write the proposal (45m) 📅 ${DAY}\n- [ ] Review the PR (30m) 📅 ${DAY}\n- [ ] Call the bank 📅 ${DAY}\n- [ ] Booked already (60m) 📅 ${DAY}\n`,
    'Aether/Preferences.md': '## Planner\n\n- day_start: 09:00\n- day_end: 18:00\n',
  }));
  const offer = async () => {
    await addBlock({ ...(await find('Booked already', DAY)), day: DAY, start: '10:00' });
    return planPrompt(DAY, null, 'en');
  };

  test('the agent is given numbered tasks and what is already on the day, never file paths to write', async () => {
    const prompt = await offer();
    expect(prompt).toContain('1. Write the proposal (45 min)');
    expect(prompt).toContain('3. Call the bank (no estimate)');
    expect(prompt).not.toContain('Booked already (60 min)');            // it has its time already
    expect(prompt).toContain('- 10:00-11:00 Booked already');
    expect(prompt).toContain('room from 09:00 to 18:00');
    expect(prompt).toContain('read-only mode');
  });
  test('items that overlap, fall outside the day, repeat a task or name an unknown one are dropped', async () => {
    await offer();
    const before = read('Work.md');
    const r = await receivePlan(DAY, { note: 'One did not fit.', plan: [
      { task: 1, start: '09:00', minutes: 45, why: 'due today' },
      { task: 2, start: '10:30', minutes: 30, why: 'overlaps the block' },
      { task: 3, start: '17:45', minutes: 30, why: 'ends after the day' },
      { task: 1, start: '14:00', minutes: 45, why: 'the same task again' },
      { task: 9, start: '15:00', minutes: 30, why: 'no such task' },
      { task: 2, start: '8:00', minutes: 30, why: 'not a time' },
      { task: 3, start: '09:30', minutes: 20, why: 'overlaps the first item' },
      { task: 3, start: '11:02', minutes: 20, why: 'fits [after] the block' },
    ] });
    expect(r).toEqual({ planned: 2, note: 'One did not fit.' });
    expect(read(`Aether/Planner/${DAY}.md`)).toContain(`## Plan\n\n- 09:00-09:45 [[Work|Write the proposal]] · due today\n- 11:00-11:20 [[Work|Call the bank]] · fits after the block\n`);
    expect(read('Work.md')).toBe(before);                               // a draft touches no task
    expect((await planner(DAY)).plan.map(x => x.text)).toEqual(['Write the proposal', 'Call the bank']);
  });
  test('accepting an item makes it a block; declining only drops it', async () => {
    await offer();
    await receivePlan(DAY, { plan: [{ task: 1, start: '09:00', minutes: 45 }, { task: 3, start: '12:00', minutes: 20 }] });
    let p = await planner(DAY);
    await decidePlan('decline', { id: p.plan[1].id }, DAY);
    await decidePlan('accept', { id: p.plan[0].id }, DAY);
    p = await planner(DAY);
    expect(p.plan).toHaveLength(0);
    expect(p.blocks.map(b => `${b.start} ${b.title}`)).toEqual(['09:00 Write the proposal', '10:00 Booked already']);
    expect(read('Work.md')).toMatch(/- \[ \] Write the proposal \(45m\) 📅 \d{4}-\d\d-\d\d \^t-[a-z0-9]{6}\n/);
    expect(read('Work.md')).toContain(`- [ ] Call the bank 📅 ${DAY}\n`);
    expect(await failure(() => decidePlan('accept', { id: 'gone' }, DAY))).toBe('error.plan_missing');
    expect(await failure(() => decidePlan('erase', { all: true }, DAY))).toBe('error.action');
  });
  test('an item whose task was finished in the meantime leaves the draft by itself', async () => {
    await offer();
    await receivePlan(DAY, { plan: [{ task: 2, start: '13:00', minutes: 30 }] });
    await changeTask({ ...(await find('Review the PR', DAY)), done: true });
    expect((await planner(DAY)).plan).toHaveLength(0);
  });
  test('what is not a plan is refused, and so is planning the past', async () => {
    await offer();
    expect(await failure(() => receivePlan(DAY, { plan: 'do everything' }))).toBe('error.bad_data');
    expect(await failure(() => planPrompt(YESTERDAY, null, 'en'))).toBe('error.past_day');
    vault({});
    expect(await failure(() => planPrompt(DAY, null, 'en'))).toBe('error.plan_nothing');
  });
  test('the chat is told the day on screen and how planning is written', async () => {
    const text = await plannerContext(DAY);
    expect(text).toContain(`looking at ${DAY}`);
    expect(text).toContain('- [ ] Write the proposal (45m)');
    expect(text).toContain('file Work.md, line 1');
    expect(text).toContain('Obsidian Tasks format');
  });
});

test('the day note is created with its four sections and never loses one', async () => {
  vault({});
  await addTask({ text: 'First', day: TODAY });
  await addTask({ text: 'Second', day: TODAY });
  expect(exists(`Aether/Planner/${TODAY}.md`)).toBe(true);
  expect(read(`Aether/Planner/${TODAY}.md`)).toBe(`---\ntags: [aether, planner]\n---\n\n# ${TODAY}\n\n## Tasks\n\n- [ ] First 📅 ${TODAY}\n- [ ] Second 📅 ${TODAY}\n\n## Blocks\n\n## Focus\n\n## Plan\n`);
});
