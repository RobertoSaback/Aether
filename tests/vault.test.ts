// The vault as the only database: reading notes, the card format, and the modules that keep their data in notes.
import { test, expect, describe, beforeEach } from 'bun:test';
import { isAbsolute } from 'node:path';
import { vault, put, read, exists, failure } from './helpers.ts';
import { VAULT, split, state, createNote, MAX_LAYERS } from '../server/vault.ts';
import { cards, section, fields, writeCard, linkKey, isLink, yaml, fileName } from '../server/cards.ts';
import { createProcess, changeProcess, process_, processes, agenda, dossierPrompt } from '../server/career.ts';
import { preferences, savePreferences } from '../server/preferences.ts';
import { skills, createSkill, changeSkill, skillsAsText, recordUse, CONNECTIONS } from '../server/skills.ts';
import { language, setLanguage, t, say, Fail } from '../server/i18n.ts';

beforeEach(() => vault({}));

describe('notes', () => {
  test('the vault path is absolute and has no trailing slash, whatever was configured', () => {
    expect(isAbsolute(VAULT)).toBe(true);
    expect(VAULT.endsWith('/')).toBe(false);
  });
  test('front matter: values, lists in both styles, quotes, and a body left as it is', () => {
    const { meta, body } = split('---\ntype: Project\ntags: [a, "b c"]\naliases:\n  - One\n  - Two\ntitle: "Quoted: yes"\n---\n# Title\n\ntext\n');
    expect(meta).toEqual({ type: 'Project', tags: ['a', 'b c'], aliases: ['One', 'Two'], title: 'Quoted: yes' });
    expect(body).toBe('# Title\n\ntext\n');
    expect(split('no header here').meta).toEqual({});
    expect(split('---\r\npinned: true\r\n---\r\nbody').meta).toEqual({ pinned: 'true' });
  });
  test('a note is read with its title, summary, tasks and links', async () => {
    put('Ideas.md', '---\npriority: high\ntags: [draft]\n---\n\n# Loose ideas\n\n- [x] done\n- [ ] open\n\nA **first** line about [[Other note|another]] thing.\n');
    const s = await state();
    expect(s.layers).toHaveLength(1);
    expect(s.layers[0]).toMatchObject({ id: 'Ideas.md', title: 'Loose ideas', summary: 'A first line about another thing.', tags: ['draft'], priority: 'high', tasks: [1, 2], links: 1 });
    expect(s.important).toEqual(['Ideas.md']);
  });
  test("the agent's own notes and the data notes of the screens stay off the prism", async () => {
    for (const n of ['Aether/Conversations/2026-11-24.md', 'Aether/Skills/Career.md', 'Aether/Planner/2026-11-24.md', 'Aether/Preferences.md', 'Travel/Routes.md', 'Opportunities/Old search.md', '.obsidian/workspace.md'])
      put(n, '# x');
    put('Aether/Routines/Brief 2026-11-24.md', '# Brief');
    put('Interviews/Wise/Process.md', '# Wise');
    expect((await state()).layers.map(n => n.id).sort()).toEqual(['Aether/Routines/Brief 2026-11-24.md', 'Interviews/Wise/Process.md']);
  });
  test('the prism holds the most recent notes and the rest becomes the base', async () => {
    for (let i = 0; i < MAX_LAYERS + 3; i++) put(`n${String(i).padStart(2, '0')}.md`, `# Note ${i}`);
    const s = await state();
    expect(s.layers).toHaveLength(MAX_LAYERS);
    expect(s.base).toHaveLength(3);
    expect(s.total).toBe(MAX_LAYERS + 3);
  });
  test('projects report the share of their tasks that is done', async () => {
    put('Site.md', '---\ntype: project\n---\n# Site\n- [x] a\n- [x] b\n- [ ] c\n- [ ] d\n- [ ] e\n');
    expect((await state()).projects).toEqual([{ id: 'Site.md', name: 'Site', done: 2, total: 5, pct: 40 }]);
  });
  test('a new note never overwrites another and its name cannot leave the vault', async () => {
    expect(await createNote('Plan: Q1/Q2?')).toBe('Plan Q1 Q2.md');
    expect(await createNote('Plan: Q1/Q2?', 'second')).toBe('Plan Q1 Q2 2.md');
    expect(read('Plan Q1 Q2.md')).toContain('# Plan Q1 Q2');
    expect(await createNote('../../etc/passwd')).toBe('etc passwd.md');
    expect(await failure(() => createNote(' ./ '))).toBe('error.note_title');
  });
});

describe('cards: structured data that stays readable', () => {
  const NOTE = '# Log\n\n## Runs\n\n### First · run\n\n- result: ok\n- summary: found: 2 things\n\n### Second\n\n- result: error\n\n## Other\n\n### Not this one\n\n- result: no\n';
  test('a section holds cards, a card holds fields', () => {
    expect(cards(section(NOTE, 'runs'))).toEqual([{ title: 'First · run', fields: { result: 'ok', summary: 'found: 2 things' } }, { title: 'Second', fields: { result: 'error' } }]);
    expect(section(NOTE, 'Missing')).toBe('');
    expect(fields('- Key Name: value\n* other: x\nnot a field')).toEqual({ 'key name': 'value', other: 'x' });
  });
  test('what is written reads back the same, and a value never breaks onto a new line', () => {
    const card = { title: '## Sneaky\nheading', fields: { a: 'one\ntwo', b: 'x' } };
    const text = writeCard(card, ['a', 'b']);
    expect(text).toBe('### Sneaky heading\n\n- a: one two\n- b: x\n');
    expect(cards(text)[0].fields).toEqual({ a: 'one two', b: 'x' });
  });
  test('two links to the same page count as one', () => {
    expect(linkKey('https://www.site.com/jobs/1/?utm_source=x&ref=y')).toBe(linkKey('http://site.com/jobs/1'));
    expect(linkKey('https://site.com/jobs?id=1')).not.toBe(linkKey('https://site.com/jobs?id=2'));
    expect(isLink('https://site.com/a b')).toBe(false);
    expect(isLink('javascript:alert(1)')).toBe(false);
    expect(isLink('https://site.com/x')).toBe(true);
  });
  test('file names and header values are made safe', () => {
    expect(fileName('  ../Acme: "Labs" / R&D  ')).toBe('Acme Labs R&D');
    expect(yaml('plain')).toBe('plain');
    expect(yaml('with: colon')).toBe('"with: colon"');
  });
});

describe('interview processes', () => {
  test('a process is a folder with a note; the same company and role twice gets its own folder', async () => {
    const a = await createProcess({ company: 'Wise', role: 'Senior Frontend Engineer', country: 'UK', currency: 'gbp', mode: 'Remote', link: 'https://wise.jobs/1' });
    const b = await createProcess({ company: 'Wise', role: 'Senior Frontend Engineer' });
    expect(a).toMatchObject({ id: 'Wise - Senior Frontend Engineer', currency: 'GBP', mode: 'remote', link: 'https://wise.jobs/1', current: 0, outcome: '' });
    expect(a.steps.map(s => s.name)).toEqual(['Applied', 'Screening', 'Technical', 'Code review', 'Final', 'Offer']);   // an application starts at "Applied"
    expect(b.id).toBe('Wise - Senior Frontend Engineer 2');
    expect(read('Interviews/Wise - Senior Frontend Engineer/Process.md')).toContain('## Steps\n\n- [ ] ');
    expect(await failure(() => createProcess({ company: '  ' }))).toBe('error.company');
  });
  // Regression: a quote in the company name came back from the note with backslashes ("Acme \"Labs\"").
  test('names with quotes, colons and hashes read back exactly as typed', async () => {
    for (const company of ['Acme "Labs"', 'Foo: Bar', "O'Neil & Sons", 'C# Shop']) {
      const p = await createProcess({ company, role: 'Dev: "Senior"' });
      expect((await process_(p.id))!.company).toBe(company);
      expect((await process_(p.id))!.role).toBe('Dev: "Senior"');
    }
  });
  test('steps keep their dates, the current step is the first not done, and the calendar gets the dated ones', async () => {
    const p = await createProcess({ company: 'Linear', role: 'Engineer' });
    const steps = [{ name: 'Call', done: true, when: '2026-11-20' }, { name: 'Tech · round', done: false, when: '2026-11-26 14:30' }, { name: 'Offer', done: false, when: 'soon' }];
    const after = await changeProcess(p.id, { steps, notes: '## My notes\ntext' });
    expect(after.current).toBe(1);
    expect(after.steps).toEqual([{ name: 'Call', done: true, when: '2026-11-20' }, { name: 'Tech - round', done: false, when: '2026-11-26 14:30' }, { name: 'Offer', done: false, when: '' }]);
    expect(after.notes).toBe('### My notes\ntext');                     // a heading in the notes cannot become a section
    expect(await agenda()).toEqual([{ day: '2026-11-26', when: '2026-11-26 14:30', step: 'Tech - round', company: 'Linear', id: p.id }]);
    await changeProcess(p.id, { outcome: 'hired' });
    expect(await agenda()).toEqual([]);                                 // a closed process leaves the calendar
    expect(await failure(() => changeProcess(p.id, { outcome: 'ghosted' }))).toBe('error.outcome');
  });
  test('an id from the URL cannot reach outside Interviews', async () => {
    put('Secret.md', '---\ncompany: nope\n---\n');
    expect(await process_('..')).toBeNull();
    expect(await process_('../Secret')).toBeNull();
    expect(await failure(() => changeProcess('../Secret', { notes: 'x' }))).toBe('error.process_missing');
    expect(await processes()).toEqual([]);
  });
  test('the dossier request names the one file the agent may write', async () => {
    const p = await createProcess({ company: 'Wise', role: 'Engineer' });
    expect(dossierPrompt(p, 'en')).toContain('"Interviews/Wise - Engineer/Dossier.md"');
  });
});

describe('preferences, skills and settings', () => {
  test('preferences are one note with a section per area', async () => {
    put('Aether/Preferences.md', '# Preferences\n\n## Work\n\n- skills: Go\n\n## Travel\n\n- origin: GRU\n');
    expect(Object.keys(await preferences())).toEqual(['work', 'planner']);
    await savePreferences({ planner: { day_start: '07:30', city: 'Lisbon\nPorto', hack: 'ignored' }, work: { skills: 'x'.repeat(400) } });
    const p = await preferences();
    expect(p.planner).toMatchObject({ day_start: '07:30', city: 'Lisbon Porto', day_end: '' });
    expect(p.work.skills).toHaveLength(300);
    expect(read('Aether/Preferences.md')).toContain('## Planner\n\n- day_start: 07:30\n');
    expect(read('Aether/Preferences.md')).not.toContain('hack');
    expect(read('Aether/Preferences.md')).toContain('## Travel\n\n- origin: GRU\n');      // a section Aether no longer reads is kept
  });
  test('a skill is a file; its id cannot leave the folder and only known connections are kept', async () => {
    const id = await createSkill({ name: 'Career', description: 'Jobs: prep & follow-up' });
    await changeSkill(id, { verbs: ['prepare', 'assess', 'follow', 'extra'], connections: ['gmail', 'upwork', 'made-up'], instructions: '# Big heading\n1. Do it' });
    const [s] = await skills();
    expect(s).toMatchObject({ id: 'Career', description: 'Jobs: prep & follow-up', verbs: ['PREPARE', 'ASSESS', 'FOLLOW'], connections: ['gmail'], instructions: '## Big heading\n1. Do it', uses: 0 });
    expect(await failure(() => createSkill({ name: 'Career' }))).toBe('error.skill_exists');
    expect(await failure(() => createSkill({ name: '../Uses' }))).toBe('error.skill_name');
    expect(await failure(() => changeSkill('../../Site', { description: 'x' }))).toBe('error.skill_missing');
    expect(await failure(() => changeSkill('Uses', { description: 'x' }))).toBe('error.skill_missing');
  });
  // Regression guard for the decision in docs/adr/0010: Upwork is not something Aether can be connected to.
  test('Upwork is not among the connections', () => {
    expect(CONNECTIONS.map(c => c.id)).toEqual(['google-calendar', 'gmail', 'firecrawl']);
    expect(CONNECTIONS.every(c => c.state === 'off')).toBe(true);
  });
  test('each use of a skill is recorded with the notes of that job, and the agent gets the list', async () => {
    await createSkill({ name: 'Research', description: 'Look things up' });
    await recordUse(['Research', 'Research'], ['A.md', 'A.md', 'B.md']);
    const [s] = await skills();
    expect(s.uses).toBe(1);
    expect(s.notes).toEqual(['A.md', 'B.md']);
    expect(await skillsAsText()).toContain('Research');
    expect(exists('Aether/Skills/Uses.md')).toBe(true);
    expect((await skills()).map(k => k.id)).toEqual(['Research']);      // the log of uses is not a skill
  });
  test('the language is a line in a note, and errors are said in it', async () => {
    expect(await language()).toBe('en');
    expect(await setLanguage('pt')).toBe('pt');
    expect(await language()).toBe('pt');
    expect(await setLanguage('klingon')).toBe('en');
    expect(say('pt', new Fail('error.goals_full', { n: 5 }))).toContain('5');
    expect(t('en', 'a plain sentence')).toBe('a plain sentence');
    expect(say('en', new Error('error.note_title'))).toBe('The note needs a title.');
  });
});
