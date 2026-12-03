// Learn: a Track is a note of Sections and Cards the server owns, the breakdown is data the agent returns and the server
// checks, and a Lesson is the one job that writes a file that is not a note, only inside the folder of its Card.
import { test, expect, describe, beforeEach } from 'bun:test';
import { mkdirSync, writeFileSync, chmodSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { vault, put, read, exists, agent, calls, flag, events, failure, VAULT } from './helpers.ts';

// the skills folder of Claude Code and the Python environment the video skill's setup makes: throwaway ones, made by
// tests/setup.ts before any server module reads where they are. Other test files write there too, so each test here
// starts with both empty.
const SKILLS = process.env.AETHER_SKILLS_DIR!;
const VENV = process.env.VIDEO_LESSON_VENV!;
const empty = (dir: string) => { for (const n of readdirSync(dir)) rmSync(join(dir, n), { recursive: true, force: true }); };
const { tracks, track, createTrack, changeTrack, removeTrack, breakdownPrompt, receiveBreakdown, pathPrompt, receivePath, resourcesPrompt, receiveResources, cardOf, lessonPrompt, lessonFile, lessonScope, coverPrompt, coverFile, plainSvg, ACCENT_INK, skillState, jobs, linkTrack } = await import('../server/learn.ts');
const { createProcess, changeProcess, deleteProcess } = await import('../server/career.ts');
const { job, turns, ruleRoot } = await import('../server/agent.ts');
const { makeVideo, cardFile, videoAt, videoReady } = await import('../server/video.ts');
const { state } = await import('../server/vault.ts');

const never = new AbortController().signal;
const POSTING = 'https://jobs.example.com/acme/fde';
const DATA = { title: 'FDE · Acme', summary: 'Prepares for the FDE interview.', sections: [
  { name: 'Security', cards: [{ title: 'Prompt injection', about: 'Data read as orders.', practice: 'Plant a trap note.' }, { title: 'OAuth', about: 'Access without the password.', practice: 'Follow the login.' }] },
  { name: 'Platform', cards: [{ title: 'Durable Objects', about: 'State and one queue per user.', practice: 'Say why the saver is one.' }] },
] };
const titles = (t: { sections: { name: string; cards: { title: string }[] }[] }) => t.sections.map(s => `${s.name}: ${s.cards.map(c => c.title).join(', ')}`);
async function made() {
  const t = await createTrack({ source: POSTING });
  await receiveBreakdown(t.id, DATA);
  return (await track(t.id))!;
}
beforeEach(() => { vault({}); agent(); empty(SKILLS); empty(VENV); });

describe('a track is a note', () => {
  test('a link, a topic and a pasted posting each start a track; nothing starts one from nothing', async () => {
    const link = await createTrack({ source: POSTING });
    expect([link.id, link.kind, link.source, link.total]).toEqual(['jobs.example.com', 'link', POSTING, 0]);
    expect(read('Learn/jobs.example.com/Track.md')).toContain('type: track');
    const topic = await createTrack({ source: 'Kubernetes: networking (CNI)' });
    expect([topic.id, topic.kind, topic.title]).toEqual(['Kubernetes networking CNI', 'topic', 'Kubernetes: networking (CNI)']);
    const pasted = await createTrack({ source: 'Senior Engineer at Acme\n\n## Requirements\n- 5 years of Go\n- Kubernetes' });
    expect(pasted.kind).toBe('text');
    expect(read(`Learn/${pasted.id}/Posting.md`)).toContain('- 5 years of Go');
    expect((await createTrack({ source: POSTING })).id).toBe('jobs.example.com 2');                // the same posting twice: two tracks
    expect(await failure(() => createTrack({ source: '  ' }))).toBe('error.learn_source');
    expect((await tracks()).length).toBe(4);
    expect((await state()).total).toBe(0);                                                       // tracks stay off the prism
  });
  test('what the agent returns is checked item by item, and the first breakdown names the track', async () => {
    const t = await createTrack({ source: POSTING });
    const r = await receiveBreakdown(t.id, { ...DATA, sections: [...DATA.sections, { name: 'Junk', cards: [{ title: '' }, { about: 'no title' }, 'x'] }, { cards: [{ title: 'No section' }] }, 7] });
    expect(r).toEqual({ added: 3, resources: 0, course: false });
    const now = (await track(t.id))!;
    expect([now.title, now.summary]).toEqual(['FDE · Acme', 'Prepares for the FDE interview.']);
    expect(titles(now)).toEqual(['Security: Prompt injection, OAuth', 'Platform: Durable Objects']);
    expect(now.sections[0].cards[0]).toMatchObject({ about: 'Data read as orders.', practice: 'Plant a trap note.', done: false, lesson: null });
    expect(new Set(now.sections.flatMap(s => s.cards.map(c => c.id))).size).toBe(3);
    // a second breakdown adds only what is new, into the section that exists, and leaves the name alone
    await changeTrack(t.id, { op: 'track', title: 'My FDE prep' });
    expect(await receiveBreakdown(t.id, { title: 'Other', sections: [{ name: 'security', cards: [{ title: 'OAUTH' }, { title: 'Least privilege' }] }] })).toEqual({ added: 1, resources: 0, course: false });
    const later = (await track(t.id))!;
    expect(later.title).toBe('My FDE prep');
    expect(titles(later)[0]).toBe('Security: Prompt injection, OAuth, Least privilege');
    expect(await failure(() => receiveBreakdown(t.id, { sections: [{ name: 'Security', cards: [{ title: 'OAuth' }] }] }))).toBe('error.learn_nothing');
    expect(await failure(() => receiveBreakdown(t.id, { error: 'The page asked for a login.' }))).toBe('error.learn_unreadable');
    expect(await failure(() => receiveBreakdown(t.id, 'nonsense'))).toBe('error.bad_data');
  });
  test('a card written by hand in the note is read, and markup in what the agent returns stays text', async () => {
    put('Learn/Hand/Track.md', '# By hand\n\n## Basics\n\n### TCP handshake\n\n- about: Three messages before any data.\n- done: yes\n\n### TLS\n');
    const t = (await track('Hand'))!;
    expect(titles(t)).toEqual(['Basics: TCP handshake, TLS']);
    expect([t.done, t.total, t.sections[0].cards[0].done]).toEqual([1, 2, true]);
    expect((await track('Hand'))!.sections[0].cards[0].id).toBe(t.sections[0].cards[0].id);          // the same id on every read
    await receiveBreakdown('Hand', { sections: [{ name: '## Evil\n### Injected', cards: [{ title: '# Heading\n- done: yes', about: 'line one\n- id: c-stolen' }] }] });
    const now = (await track('Hand'))!;
    expect(now.sections.map(s => s.name)).toEqual(['Basics', 'Evil ### Injected']);
    expect(now.sections[1].cards).toMatchObject([{ title: 'Heading - done: yes', done: false, about: 'line one - id: c-stolen' }]);
  });
});

describe('every part of a track can be changed', () => {
  test('cards are added, edited, ticked, moved inside and across sections, and removed', async () => {
    const t = await made(), [inj, oauth] = t.sections[0].cards, dur = t.sections[1].cards[0];
    const added = await changeTrack(t.id, { op: 'card.add', section: 'Platform', title: 'Workflows', practice: 'Index with retries', link: 'https://example.com/v', to: 0 });
    expect(titles(added)[1]).toBe('Platform: Workflows, Durable Objects');
    expect(added.sections[1].cards[0]).toMatchObject({ practice: 'Index with retries', link: 'https://example.com/v' });
    const edited = await changeTrack(t.id, { op: 'card.change', card: oauth.id, title: 'OAuth 2.1', about: 'New text', link: 'javascript:alert(1)', done: true });
    expect(cardOf(edited, oauth.id)).toMatchObject({ title: 'OAuth 2.1', about: 'New text', link: '', done: true });
    expect([edited.done, edited.total]).toEqual([1, 4]);
    expect(titles(await changeTrack(t.id, { op: 'card.move', card: oauth.id, to: 0 }))[0]).toBe('Security: OAuth 2.1, Prompt injection');
    expect(titles(await changeTrack(t.id, { op: 'card.move', card: inj.id, section: 'Platform', to: 1 }))).toEqual(['Security: OAuth 2.1', 'Platform: Workflows, Prompt injection, Durable Objects']);
    expect(titles(await changeTrack(t.id, { op: 'card.remove', card: dur.id }))[1]).toBe('Platform: Workflows, Prompt injection');
    expect(await failure(() => changeTrack(t.id, { op: 'card.change', card: dur.id, done: true }))).toBe('error.card_missing');
    expect(await failure(() => changeTrack(t.id, { op: 'card.change', card: oauth.id, title: ' ' }))).toBe('error.learn_title');
    expect(await failure(() => changeTrack(t.id, { op: 'card.move', card: oauth.id, section: 'Gone' }))).toBe('error.section_missing');
    expect(await failure(() => changeTrack(t.id, { op: 'burn' }))).toBe('error.action');
    expect(await failure(() => changeTrack('../Aether', { op: 'track', title: 'x' }))).toBe('error.track_missing');
  });
  test('sections are added, renamed without clashing, reordered and removed; an empty track takes a first card', async () => {
    const t = await made();
    expect((await changeTrack(t.id, { op: 'section.add', name: 'security' })).sections.map(s => s.name)).toEqual(['Security', 'Platform', 'security 2']);
    expect((await changeTrack(t.id, { op: 'section.change', section: 'security 2', name: 'Platform' })).sections[2].name).toBe('Platform 2');
    expect((await changeTrack(t.id, { op: 'section.move', section: 'Platform 2', to: 0 })).sections.map(s => s.name)).toEqual(['Platform 2', 'Security', 'Platform']);
    const less = await changeTrack(t.id, { op: 'section.remove', section: 'Security' });
    expect([less.sections.map(s => s.name), less.total]).toEqual([['Platform 2', 'Platform'], 1]);
    const empty = await createTrack({ source: 'Rust' });
    expect(titles(await changeTrack(empty.id, { op: 'card.add', title: 'Ownership' }))).toEqual(['Concepts: Ownership']);
  });
  test('what is deleted goes to Learn/.trash: a track, and the lesson of a card', async () => {
    const t = await made(), card = t.sections[0].cards[0];
    put(`Learn/${t.id}/lessons/${card.id}/lesson.html`, '<h1>Lesson</h1>');
    expect((await track(t.id))!.sections[0].cards[0].lesson).toMatch(/^\d{4}-/);
    await changeTrack(t.id, { op: 'card.remove', card: card.id });
    expect(exists(`Learn/${t.id}/lessons/${card.id}`)).toBe(false);
    await removeTrack(t.id);
    expect(await tracks()).toEqual([]);
    expect(exists(`Learn/${t.id}`)).toBe(false);
    expect(exists('Learn/.trash')).toBe(true);
    expect(await failure(() => removeTrack(t.id))).toBe('error.track_missing');
  });
});

describe('a card can be kept, put away and moved', () => {
  test('a stored card stays in the note, off the count, and comes back as it was', async () => {
    const t = await made(), id = t.sections[0].cards[0].id;
    await changeTrack(t.id, { op: 'card.change', card: id, done: true });
    const off = await changeTrack(t.id, { op: 'card.change', card: id, stored: true });
    expect([off.total, off.done, cardOf(off, id)!.stored]).toEqual([2, 0, true]);
    expect(read(`Learn/${t.id}/Track.md`)).toContain('- stored: yes');
    const on = await changeTrack(t.id, { op: 'card.change', card: id, stored: false });
    expect([on.total, on.done, cardOf(on, id)!.stored]).toEqual([3, 1, false]);
    expect(read(`Learn/${t.id}/Track.md`)).not.toContain('stored');
  });

  test('a card goes to another track with its tick and its lesson, into the section of the same name', async () => {
    const a = await made(), b = await createTrack({ source: 'Kubernetes' });
    const c = a.sections[0].cards[1];                                                               // "OAuth", in "Security"
    await changeTrack(a.id, { op: 'card.change', card: c.id, done: true });
    put(`Learn/${a.id}/lessons/${c.id}/lesson.html`, '<h1>OAuth</h1>');
    const left = await changeTrack(a.id, { op: 'card.send', card: c.id, track: b.id });
    expect(titles(left)).toEqual(['Security: Prompt injection', 'Platform: Durable Objects']);
    const got = (await track(b.id))!;
    expect(titles(got)).toEqual(['Security: OAuth']);
    expect([got.sections[0].cards[0].done, !!got.sections[0].cards[0].lesson]).toEqual([true, true]);
    expect(exists(`Learn/${a.id}/lessons/${c.id}/lesson.html`)).toBe(false);
    expect(read(`Learn/${b.id}/lessons/${c.id}/lesson.html`)).toBe('<h1>OAuth</h1>');
    await changeTrack(a.id, { op: 'card.send', card: left.sections[1].cards[0].id, track: b.id, section: 'Security', to: 0 });
    expect(titles((await track(b.id))!)).toEqual(['Security: Durable Objects, OAuth']);
    expect(await failure(() => changeTrack(a.id, { op: 'card.send', card: left.sections[0].cards[0].id, track: 'No such track' }))).toBe('error.track_missing');
    expect(await failure(() => changeTrack(a.id, { op: 'card.send', card: left.sections[0].cards[0].id, track: a.id }))).toBe('error.action');
  });
});

describe('the agent in Learn', () => {
  test('the breakdown is a read-only job that names the material and what the track already has', async () => {
    const t = await made();
    const first = await breakdownPrompt((await createTrack({ source: 'Rust' }))!, 'pt');
    expect(first).toContain('The material is "Rust".');
    expect(first).toContain('First decide what the material is');
    expect(first).toContain('the cards and the resources in English');
    expect(first).not.toContain('already has these cards');
    const again = await breakdownPrompt(t, 'en');
    expect(again).toContain(`the page at ${POSTING} (open it with WebFetch)`);
    expect(again).toContain('do not repeat them: Prompt injection; OAuth; Durable Objects.');
    expect(await breakdownPrompt(t, 'en', 'https://other.example/job')).toContain('the page at https://other.example/job');
    agent({ reply: 'Done.\n```json\n{"sections":[{"name":"Platform","cards":[{"title":"Workflows"}]}]}\n```' });
    const { jsonFromReply } = await import('../server/agent.ts');
    const out = await events(job(l => breakdownPrompt(t, l), never, { readOnly: true, kind: 'breakdown', after: async r => receiveBreakdown(t.id, jsonFromReply(r)) }));
    expect(out.at(-1)).toMatchObject({ type: 'done', added: 1 });
    expect(flag(calls()[0].args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch']);
    expect(titles((await track(t.id))!)[1]).toBe('Platform: Durable Objects, Workflows');
  });
  test('the cover of a card is one plain SVG file, drawn by the anatomy skill and shown in the accent of the look', async () => {
    const t = await made(), card = t.sections[0].cards[0];
    expect(await failure(() => coverPrompt(t, card))).toBe('error.cover_skill');
    put('anatomy/SKILL.md', '---\nname: anatomy\n---\n\nThe object is the explanation.', SKILLS);
    put('anatomy/references/craft.md', 'Solids, not wireframes.', SKILLS);
    expect((await skillState()).cover).toBe(true);
    const prompt = await coverPrompt(t, card);
    expect(prompt).toContain('"Prompt injection"');
    expect(prompt).toContain(`"Learn/${t.id}/lessons/${card.id}/cover.svg"`);
    expect(prompt).toContain('The object is the explanation.');
    expect(prompt).toContain('Solids, not wireframes.');
    expect(prompt).not.toContain('name: anatomy');
    expect(prompt).toContain('no terminal');
    // the job writes only in the folder of the Card, with no terminal
    await events(job(() => coverPrompt(t, card), never, { only: lessonScope(t.id, card.id), kind: 'cover', about: card.title }));
    const [c] = calls(), scope = `/${ruleRoot(VAULT)}/Learn/${t.id}/lessons/${card.id}/**`;
    expect(flag(c.args, '--allowedTools')).toEqual([`Edit(${scope})`, `Write(${scope})`, 'Glob', 'Grep', 'WebSearch', 'WebFetch']);
    expect(flag(c.args, '--tools')[0]).not.toContain('Bash');
    // nothing was written: the Card has no cover
    expect(cardOf((await track(t.id))!, card.id)!.cover).toBe(null);
    expect(await coverFile(t.id, card.id)).toBe(null);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 440"><path d="M0 0L9 9" stroke="#e9dfcc"/><circle r="3" fill="${ACCENT_INK}"/></svg>`;
    put(`Learn/${t.id}/lessons/${card.id}/cover.svg`, svg);
    expect(cardOf((await track(t.id))!, card.id)!.cover).toBeTruthy();
    expect(await coverFile(t.id, card.id)).toBe(svg);
    expect(await coverFile(t.id, card.id, '4fd0e6')).toContain('fill="#4fd0e6"');
    expect(await coverFile(t.id, card.id, 'red"><script>')).toBe(svg);                           // not a colour: served as written
    expect(await coverFile(t.id, '../x')).toBe(null);
  });
  test('a drawing that could do more than be looked at is not a cover', () => {
    const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${inner}</svg>`;
    expect(plainSvg(wrap('<g><rect width="4" height="4" fill="url(#g)"/></g>'))).toBe(true);
    for (const bad of ['<script>alert(1)</script>', '<rect onload="x()"/>', '<image href="https://site.example/a.png"/>', '<a href="https://site.example"><rect/></a>', '<foreignObject><p>x</p></foreignObject>',
      '<rect style="fill:url(https://site.example/a.svg#p)"/>', '<style>@import "https://site.example/a.css";</style>', '<use href="https://site.example/a.svg#x"/>', '<animate attributeName="x"/>'])
      expect(plainSvg(wrap(bad))).toBe(false);
    expect(plainSvg('<html><svg></svg></html>')).toBe(false);
    expect(plainSvg('not a drawing')).toBe(false);
  });
  test('the diagrams of a lesson follow the diagram-design skill when it is installed', async () => {
    const t = await made(), card = t.sections[0].cards[0];
    put('lesson/SKILL.md', 'A lesson.', SKILLS);
    expect(await lessonPrompt(t, card, 'en')).not.toContain('diagram-design');
    put('diagram-design/SKILL.md', '---\nname: diagram-design\n---\n\nThe highest-quality move is usually deletion.', SKILLS);
    expect((await skillState()).diagrams).toBe(true);
    const prompt = await lessonPrompt(t, card, 'en');
    expect(prompt).toContain('The highest-quality move is usually deletion.');
    expect(prompt).toContain('inline SVG inside the lesson file');
    expect(prompt).not.toContain('name: diagram-design');
  });
  test('a lesson follows the installed skill and may write only in the folder of its card', async () => {
    const t = await made(), card = t.sections[0].cards[0];
    expect(await skillState()).toEqual({ lesson: false, video: false, videoSetup: false, cover: false, diagrams: false });
    expect(await failure(() => lessonPrompt(t, card, 'en'))).toBe('error.lesson_skill');
    put('lesson/SKILL.md', '---\nname: lesson\n---\n\nA **lesson** is one self-contained HTML file.', SKILLS);
    put('lesson/STYLE.md', 'White page, navy ink.', SKILLS);
    put('video-lesson/SKILL.md', 'A video.', SKILLS);
    expect(await skillState()).toEqual({ lesson: true, video: true, videoSetup: false, cover: false, diagrams: false });
    const prompt = await lessonPrompt(t, card, 'pt');
    expect(prompt).toContain('"Prompt injection"');
    expect(prompt).toContain(`"Learn/${t.id}/lessons/${card.id}/lesson.html"`);
    expect(prompt).toContain('A **lesson** is one self-contained HTML file.');
    expect(prompt).toContain('White page, navy ink.');
    expect(prompt).not.toContain('name: lesson');                                                // the header of the skill is not part of its text
    expect(prompt).toContain('Write the lesson in English');
    await events(job(l => lessonPrompt(t, card, l), never, { only: lessonScope(t.id, card.id), model: 'opus', kind: 'lesson', about: card.title }));
    const [c] = calls(), scope = `/${ruleRoot(VAULT)}/Learn/${t.id}/lessons/${card.id}/**`;
    expect(flag(c.args, '--allowedTools')).toEqual([`Edit(${scope})`, `Write(${scope})`, 'Glob', 'Grep', 'WebSearch', 'WebFetch']);
    expect(flag(c.args, '--model')).toEqual(['opus']);
    expect(flag(c.args, '--tools')[0]).not.toContain('Bash');
    expect(read(`Aether/Usage/${new Date().toISOString().slice(0, 7)}.md`)).toMatch(/\| lesson \| scoped \| opus \|/);
  });
  test('the lesson file is found only by a real track and card, never by a path', async () => {
    const t = await made(), card = t.sections[0].cards[0];
    expect(await lessonFile(t.id, card.id)).toBe(null);
    put(`Learn/${t.id}/lessons/${card.id}/lesson.html`, '<h1>Lesson</h1>');
    expect(await lessonFile(t.id, card.id)).toBe(join(VAULT, `Learn/${t.id}/lessons/${card.id}/lesson.html`));
    expect(await lessonFile('..', card.id)).toBe(null);
    expect(await lessonFile(t.id, '../../x')).toBe(null);
    expect(cardOf(t, 'c-nope')).toBe(null);
  });
});

describe('the Path and the Resources of a track', () => {
  const COURSE = 'https://aws.example/certification/solutions-architect-associate';
  const BOOK = { title: 'Designing Data-Intensive Applications, Martin Kleppmann', url: '', kind: 'book' as const, why: 'The trade-offs behind every storage choice in the exam.' };
  async function course() {
    const t = await createTrack({ source: COURSE });
    const r = await receiveBreakdown(t.id, { material: 'course', title: 'AWS Solutions Architect Associate', summary: 'Prepares for the SAA-C03 exam.', sections: [
      { name: 'Design Secure Architectures', weight: 30, cards: [{ title: 'IAM policies', link: 'https://docs.example/iam' }, { title: 'Encryption at rest', after: ['IAM policies'] }] },
      { name: 'Design Resilient Architectures', weight: 'a lot', cards: [{ title: 'Multi-AZ deployments', after: ['iam POLICIES', 'A card that does not exist'], link: 'javascript:alert(1)' }] },
    ], resources: [BOOK, { title: 'Exam guide', url: 'https://aws.example/saa-guide.pdf', kind: 'guide', why: 'The domains and their weights.' }, { title: 'A podcast', url: 'https://x.example', kind: 'podcast', why: '' }, { title: 'Bad address', url: 'ftp://x', kind: 'article', why: '' }] });
    return { r, t: (await track(t.id))! };
  }
  test('a course follows the domains of its guide, with their weights, the prerequisites of each card, a link each and resources', async () => {
    const { r, t } = await course();
    expect(r).toEqual({ added: 3, resources: 2, course: true });
    expect(t).toMatchObject({ title: 'AWS Solutions Architect Associate', course: true, kind: 'link' });
    expect(t.sections.map(s => [s.name, s.weight])).toEqual([['Design Secure Architectures', 30], ['Design Resilient Architectures', undefined]]);   // a weight that is not a number is never kept
    const [iam, enc] = t.sections[0].cards, multi = t.sections[1].cards[0];
    expect(enc.after).toEqual([iam.id]);
    expect(multi.after).toEqual([iam.id]);                                       // named by its title, in any case; an unknown one is dropped
    expect([iam.link, multi.link]).toEqual(['https://docs.example/iam', '']);
    expect(t.resources).toEqual([BOOK, { title: 'Exam guide', url: 'https://aws.example/saa-guide.pdf', kind: 'guide' as const, why: 'The domains and their weights.' }]);
    const note = read(`Learn/${t.id}/Track.md`);
    expect(note).toContain('material: course');
    expect(note).toContain('## Design Secure Architectures\n\nWeight: 30%\n\n### IAM policies');
    expect(note).toContain(`- after: ${iam.id}`);
    expect(note).toContain('## Resources\n\n- Designing Data-Intensive Applications, Martin Kleppmann · book · The trade-offs behind every storage choice in the exam.\n- [Exam guide](https://aws.example/saa-guide.pdf) · guide · The domains and their weights.');
    expect(note).toContain('## Path\n\nWritten by Aether from the Prerequisites of the cards: an edit made here is lost.\n\n```mermaid\nflowchart TD');
    expect(t.path).toContain('subgraph s1["Design Secure Architectures · 30%"]');
    expect(t.path).toContain('  s1 ~~~ s2');                                    // the sections one under another, in order
    expect(t.path).toContain(`n_${iam.id.replace(/-/g, '_')} --> n_${enc.id.replace(/-/g, '_')}`);
    // a later breakdown adds to the course: the resources it already has are not repeated
    await receiveBreakdown(t.id, { material: 'topic', title: 'Other', sections: [{ name: 'Design Secure Architectures', cards: [{ title: 'KMS keys', after: ['Encryption at rest'] }] }], resources: [BOOK] });
    const u = (await track(t.id))!;
    expect(u).toMatchObject({ title: 'AWS Solutions Architect Associate', course: true });
    expect(u.resources).toHaveLength(2);
    expect(u.sections[0].cards[2].after).toEqual([enc.id]);
  });
  test('a learned card is marked on the Path, and a put-away card leaves it with its arrows', async () => {
    const { t } = await course();
    const [iam, enc] = t.sections[0].cards;
    await changeTrack(t.id, { op: 'card.change', card: iam.id, done: true });
    let u = await changeTrack(t.id, { op: 'card.change', card: enc.id, stored: true });
    expect(u.path).toContain(`class n_${iam.id.replace(/-/g, '_')} learned`);
    expect(u.path).not.toContain('Encryption at rest');
    expect(u.path).not.toContain(`--> n_${enc.id.replace(/-/g, '_')}`);
    u = await changeTrack(t.id, { op: 'card.change', card: enc.id, title: 'Say "hi" <b>' });
    expect(u.sections[0].cards[1].title).toBe('Say "hi" <b>');
  });
  test('a prerequisite never closes a loop and never names a card that left', async () => {
    const t = await createTrack({ source: 'Networking' });
    await receiveBreakdown(t.id, { sections: [{ name: 'Basics', cards: [{ title: 'TCP', after: ['IP'] }, { title: 'IP', after: ['TCP'] }, { title: 'HTTP', after: ['TCP', 'TCP'] }] }] });
    let u = (await track(t.id))!;
    const [tcp, ip, http] = u.sections[0].cards;
    expect([tcp.after, ip.after, http.after]).toEqual([[ip.id], [], [tcp.id]]);  // the first one written wins
    expect(await failure(() => changeTrack(t.id, { op: 'card.change', card: ip.id, after: [http.id] }))).toBe('error.path_loop');
    expect(await failure(() => changeTrack(t.id, { op: 'card.change', card: ip.id, after: [ip.id] }))).toBe('error.path_loop');
    expect(await failure(() => changeTrack(t.id, { op: 'card.change', card: ip.id, after: ['c-nobody'] }))).toBe('error.card_missing');
    u = await changeTrack(t.id, { op: 'card.change', card: http.id, after: [ip.id, tcp.id] });
    expect(u.sections[0].cards[2].after).toEqual([ip.id, tcp.id]);
    u = await changeTrack(t.id, { op: 'card.remove', card: ip.id });
    expect(u.sections[0].cards.map(c => c.after)).toEqual([[], [tcp.id]]);
    // a loop written by hand in Obsidian is read without it
    const note = read(`Learn/${t.id}/Track.md`).replace(`### TCP\n\n- id: ${tcp.id}`, `### TCP\n\n- id: ${tcp.id}\n- after: ${http.id}`);
    put(`Learn/${t.id}/Track.md`, note);
    expect((await track(t.id))!.sections[0].cards.map(c => c.after)).toEqual([[http.id], []]);
  });
  test('the parts the server owns are never sections, and an edit to the Path in the note is not kept', async () => {
    const { t } = await course();
    const u = await changeTrack(t.id, { op: 'section.add', name: 'Resources' });
    expect(u.sections.map(s => s.name)).toEqual(['Design Secure Architectures', 'Design Resilient Architectures', 'Resources topics']);
    put(`Learn/${t.id}/Track.md`, read(`Learn/${t.id}/Track.md`).replace('flowchart TD', 'flowchart LR\n  a --> b'));
    await changeTrack(t.id, { op: 'track', summary: 'Changed.' });
    expect(read(`Learn/${t.id}/Track.md`)).not.toContain('a --> b');
    expect((await changeTrack(t.id, { op: 'resource.remove', at: 0 })).resources!.map(r => r.kind)).toEqual(['guide']);
    expect(await failure(() => changeTrack(t.id, { op: 'resource.remove', at: 5 }))).toBe('error.action');
  });
  test('a track started from a process stays a posting, whatever the agent says', async () => {
    const p = await createProcess({ company: 'Acme', role: 'Cloud Engineer' });
    const t = await createTrack({ process: p.id });
    await receiveBreakdown(t.id, { material: 'course', title: 'Something else', sections: [{ name: 'Cloud', cards: [{ title: 'VPC' }] }] });
    expect((await track(t.id))!).toMatchObject({ title: 'Cloud Engineer · Acme', course: false });
  });
  test('the path and the resources of an older track are read-only jobs that fill only what is missing', async () => {
    const t = await made();
    const [pi, oauth] = t.sections[0].cards, dobj = t.sections[1].cards[0];
    expect(pathPrompt(t)).toContain(`- ${oauth.id}: OAuth (Access without the password)`);
    agent({ reply: 'Here.\n```json\n{"after": {"' + dobj.id + '": ["' + pi.id + '", "' + oauth.id + '"], "' + pi.id + '": ["' + dobj.id + '"]}}\n```' });
    const { jsonFromReply } = await import('../server/agent.ts');
    let out = await events(job(pathPrompt(t), never, { readOnly: true, kind: 'path', after: async r => receivePath(t.id, jsonFromReply(r)) }));
    expect(out.at(-1)).toMatchObject({ type: 'done', arrows: 2 });                // the loop back is dropped
    expect(flag(calls()[0].args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch']);
    await changeTrack(t.id, { op: 'card.change', card: oauth.id, link: 'https://mine.example/oauth' });
    const u = (await track(t.id))!;
    expect(resourcesPrompt(u)).toContain(`the ones with a link: ${oauth.id}`);
    expect(resourcesPrompt(u)).not.toContain('official guide');
    expect(resourcesPrompt({ ...u, course: true })).toContain('the official guide of the course');
    agent({ reply: '```json\n{"resources": [' + JSON.stringify(BOOK) + '], "links": {"' + pi.id + '": "https://owasp.example/llm01", "' + oauth.id + '": "https://other.example", "' + dobj.id + '": "not a link"}}\n```' });
    out = await events(job(resourcesPrompt(u), never, { readOnly: true, kind: 'resources', after: async r => receiveResources(t.id, jsonFromReply(r)) }));
    expect(out.at(-1)).toMatchObject({ type: 'done', resources: 1, links: 1 });
    const v = (await track(t.id))!;
    expect(v.sections[0].cards.map(c => c.link)).toEqual(['https://owasp.example/llm01', 'https://mine.example/oauth']);
    expect(await failure(() => receiveResources(t.id, { resources: [BOOK], links: {} }))).toBe('error.learn_nothing');
    expect(await failure(() => receivePath(t.id, { after: [] }))).toBe('error.bad_data');
  });
});

describe('a job on the Interviews board becomes a track', () => {
  test('every open process is a job in Learn; switching one on makes its track, once', async () => {
    const linked = await createProcess({ company: 'Acme', role: 'Forward Deployed Engineer', link: POSTING });
    const bare = await createProcess({ company: 'Globex', role: 'Platform Engineer' });
    const ended = await createProcess({ company: 'Orbit', role: 'Designer' });
    await changeProcess(ended.id, { outcome: 'rejected' });
    expect((await jobs()).map(j => [j.company, j.link, j.track]).sort()).toEqual([['Acme', POSTING, null], ['Globex', '', null]]);

    const t = await createTrack({ process: linked.id });
    expect([t.id, t.title, t.kind, t.source, t.process, t.shown]).toEqual(['Acme Forward Deployed Engineer', 'Forward Deployed Engineer · Acme', 'link', POSTING, linked.id, true]);
    expect(read(`Learn/${t.id}/Track.md`)).toContain(`process: ${linked.id}`);
    expect((await createTrack({ process: linked.id })).id).toBe(t.id);                              // the same job twice: the same track
    expect((await tracks()).length).toBe(1);
    expect((await jobs()).find(j => j.id === linked.id)!.track).toBe(t.id);
    const b = await createTrack({ process: bare.id });
    expect([b.kind, b.source]).toEqual(['topic', 'Platform Engineer at Globex']);
    expect(await failure(() => createTrack({ process: 'Nobody - Nothing' }))).toBe('error.process_missing');

    // the process leaves the board: the track is the user's study and stays, as a track like any other
    await deleteProcess(linked.id);
    expect((await jobs()).map(j => j.company)).toEqual(['Globex']);
    expect((await track(t.id))!.process).toBe(linked.id);
  });

  test('the switch of a track is kept in its note, and switching the job on again brings the same cards back', async () => {
    const p = await createProcess({ company: 'Acme', role: 'Engineer', link: POSTING });
    const t = await createTrack({ process: p.id });
    await receiveBreakdown(t.id, DATA);
    const off = await changeTrack(t.id, { op: 'track', shown: false });
    expect([off.shown, off.total]).toEqual([false, 3]);
    expect(read(`Learn/${t.id}/Track.md`)).toContain('shown: no');
    const on = await createTrack({ process: p.id });
    expect([on.id, on.shown, on.total]).toEqual([t.id, true, 3]);
    expect(read(`Learn/${t.id}/Track.md`)).not.toContain('shown:');
    expect((await made()).shown).toBe(true);                                                        // a track from the bar starts on
  });

  test('a track made from a posting becomes the track of the process that posting turned into', async () => {
    const t = await createTrack({ source: POSTING });
    const p = await createProcess({ company: 'Acme', role: 'Engineer', link: POSTING });
    await linkTrack(t.id, p.id);
    expect((await track(t.id))!.process).toBe(p.id);
    expect((await jobs())[0].track).toBe(t.id);
    const other = await createProcess({ company: 'Globex', role: 'Engineer' });
    await linkTrack(t.id, other.id);                                                                // already tied: left as it is
    await linkTrack(t.id, 'Nobody - Nothing');
    expect((await track(t.id))!.process).toBe(p.id);
  });

  test('the breakdown of a job reads the notes of its process, and searches when there is no posting link', async () => {
    const p = await createProcess({ company: 'Globex', role: 'Platform Engineer' });
    const t = await createTrack({ process: p.id });
    const prompt = await breakdownPrompt(t, 'en');
    expect(prompt).toContain('the job "Platform Engineer" at Globex. There is no link to its posting: search the web');
    expect(prompt).toContain(`Read "Interviews/${p.id}/Process.md" as well`);
    put(`Interviews/${p.id}/Dossier.md`, '# Dossier\n\nGlobex runs on Kubernetes.\n');
    expect(await breakdownPrompt((await track(t.id))!, 'en')).toContain(`and "Interviews/${p.id}/Dossier.md"`);
    const l = await createProcess({ company: 'Acme', role: 'Engineer', link: POSTING });
    const fromJob = await breakdownPrompt(await createTrack({ process: l.id }), 'en');
    expect(fromJob).toContain(`the page at ${POSTING} (open it with WebFetch)`);
    expect(fromJob).toContain('This material is a job posting: "material" is "posting".');
  });
});

// A stand-in for the video skill: its programs leave the files the real ones leave, and say what they were given.
function videoSkill(o: { review?: string } = {}) {
  const sh = (name: string, body: string) => { put(`video-lesson/scripts/${name}`, `#!/bin/bash\n${body}\n`, SKILLS); };
  put('video-lesson/SKILL.md', '---\nname: video-lesson\n---\n\nA **video lesson** is a narrated film of one concept.', SKILLS);
  put('video-lesson/STYLE.md', 'Every object morphs.', SKILLS);
  put('video-lesson/template/scenes.tsx', 'export const Scenes = () => null;', SKILLS);
  put('video-lesson/example/durable-objects/script.json', '{"lines":[]}', SKILLS);
  sh('voice.sh', 'echo voice >> "$1/ran.txt"; echo a > "$1/voice.wav"; echo a > "$1/audio.wav"; echo a > "$1/audio.mp3"; echo "[]" > "$1/words.json"; echo "{}" > "$1/anchors.json"; echo "ok: voice.wav"');
  sh('review.sh', o.review || 'echo review >> "$1/ran.txt"; mkdir -p "$1/review"; echo a > "$1/review/strip-01.png"; echo "review ok: 1 strip"');
  sh('render.sh', 'echo render >> "$1/ran.txt"; echo film > "$1/video.mp4"; echo a > "$1/poster.jpg"');
  put('video-lesson/scripts/page.py', '', SKILLS);
  mkdirSync(join(SKILLS, 'video-lesson', 'engine', 'node_modules'), { recursive: true });
  mkdirSync(join(VENV, 'bin'), { recursive: true });
  // "python -I page.py <dir>": the page is built only from the page data the agent wrote
  writeFileSync(join(VENV, 'bin', 'python'), '#!/bin/bash\n[ -s "$3/page.json" ] || { echo "page.json is missing" >&2; exit 1; }\necho page >> "$3/ran.txt"; echo "<h1>video</h1>" > "$3/video.html"\n');
  chmodSync(join(VENV, 'bin', 'python'), 0o755);
}

describe.skipIf(process.platform === 'win32')('the video of a card', () => {
  const film = (t: { id: string }, c: { id: string; title: string }, fresh = false) =>
    events(turns(never, { only: lessonScope(t.id, c.id), kind: 'video', about: c.title }, async (tell, send) => makeVideo((await track(t.id))!, cardOf((await track(t.id))!, c.id)!, { fresh }, tell, send, never)));

  test('the agent writes in turns of one session, only in the folder of the card, and the server runs the programs between them', async () => {
    const t = await made(), c = t.sections[0].cards[0], d = `Learn/${t.id}/lessons/${c.id}`;
    expect(await videoReady()).toBe(false);
    videoSkill();
    expect(await videoReady()).toBe(true);
    expect((await skillState()).videoSetup).toBe(true);
    // what the agent would have written; the stand-in writes no file
    put(`${d}/script.json`, '{"title":"Prompt injection","lang":"en","lines":[{"text":"Data read as orders."}]}');
    put(`${d}/scenes.tsx`, 'export const Scenes = () => null;');
    put(`${d}/page.json`, '{"resumo":"x","chapters":[],"concepts":[],"quiz":[]}');
    agent({ reply: 'The strips are clean.\nREADY' });
    const out = await film(t, c);
    expect(out.at(-1)).toMatchObject({ type: 'done' });
    expect(out.filter(e => e.type === 'phase').map(e => e.key)).toEqual(['voice', 'review', 'render', 'page']);
    expect(read(`${d}/ran.txt`).trim().split('\n')).toEqual(['voice', 'review', 'render', 'page']);
    // one turn of the agent: the review. It gets the skill, the pieces of a scene and what the program printed.
    expect(calls()).toHaveLength(1);
    const { args, prompt } = calls()[0];
    expect(prompt).toContain('A **video lesson** is a narrated film of one concept.');
    expect(prompt).toContain('Every object morphs.');
    expect(prompt).toContain('review ok: 1 strip');
    expect(prompt).toContain(`"${d}/scenes.tsx"`);
    expect(flag(args, '--tools')).toEqual(['Read,Glob,Grep,Edit,Write,WebSearch,WebFetch']);
    expect(flag(args, '--allowedTools').filter(a => /^(Edit|Write)\(/.test(a))).toEqual([`Edit(/${ruleRoot(VAULT)}/${d}/**)`, `Write(/${ruleRoot(VAULT)}/${d}/**)`]);
    // the film and its page are the Card's; what only the making needed is gone
    const card = cardOf((await track(t.id))!, c.id)!;
    expect(card.video).toBe(await videoAt(t.id, c.id));
    expect(card.video).toBeTruthy();
    expect([exists(`${d}/voice.wav`), exists(`${d}/audio.wav`), exists(`${d}/review/strip-01.png`), exists(`${d}/audio.mp3`)]).toEqual([false, false, false, true]);
    // the page may be sent four files of that folder by name, and nothing else
    expect((await cardFile(t.id, c.id, 'video.mp4'))?.type).toBe('video/mp4');
    expect((await cardFile(t.id, c.id, 'video.html'))?.type).toContain('text/html');
    expect([await cardFile(t.id, c.id, 'script.json'), await cardFile(t.id, c.id, '../Track.md'), await cardFile(t.id, c.id, 'lesson.html')]).toEqual([null, null, null]);
  });

  test('a scene that fails its checks is sent back in the same session; a script the agent did not save stops the making', async () => {
    const t = await made(), c = t.sections[0].cards[0], d = `Learn/${t.id}/lessons/${c.id}`;
    // the checks fail on the first run and pass afterwards
    videoSkill({ review: 'echo review >> "$1/ran.txt"; if [ -f "$1/seen" ]; then echo "review ok"; else touch "$1/seen"; echo "error TS2304: Cannot find name Boxx"; exit 2; fi' });
    put(`${d}/script.json`, '{"lines":[{"text":"x"}]}'); put(`${d}/scenes.tsx`, 'x'); put(`${d}/page.json`, '{}');
    agent({ reply: 'Fixed.\nREADY' });
    const out = await film(t, c);
    expect(out.at(-1)).toMatchObject({ type: 'done' });
    expect(read(`${d}/ran.txt`).trim().split('\n')).toEqual(['voice', 'review', 'review', 'render', 'page']);   // READY after a failed check is not believed
    expect(calls()).toHaveLength(2);
    expect(calls()[0].prompt).toContain('error TS2304: Cannot find name Boxx');
    expect(calls()[0].prompt).toContain('exited with 2 (it failed)');
    expect(calls()[0].args).not.toContain('--resume');
    expect(flag(calls()[1].args, '--resume')).toEqual(['fake-session-1']);
    expect(calls()[1].prompt).not.toContain('A **video lesson** is a narrated film');                              // the skill is sent once

    // making it again starts from nothing: what was made goes to the trash, and with no script saved nothing runs
    agent({ reply: 'Done: 4200 characters.' });
    const again = await film(t, c, true);
    expect(again.at(-1)).toMatchObject({ type: 'error' });
    expect(String(again.at(-1)!.text)).toContain('script.json');
    expect(again.filter(e => e.type === 'phase').map(e => e.key)).toEqual(['script']);
    expect([exists(`${d}/video.mp4`), exists(`${d}/ran.txt`)]).toEqual([false, true]);
    expect(await videoAt(t.id, c.id)).toBe(null);
    expect(calls()[0].prompt).toContain('step 1 of the skill');
  });
});

