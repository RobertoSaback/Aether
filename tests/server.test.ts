// The real server, started as it is in production, on a throwaway vault and with the stand-in agent.
// The vault is given as a relative path with a trailing slash on purpose: that is how the README's quick start gives it.
import { test, expect, describe, beforeAll, afterAll } from 'bun:test';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { put, read, exists, agent, calls, flag, day } from './helpers.ts';
import { ruleRoot } from '../server/agent.ts';

const REPO = join(import.meta.dir, '..');
const root = mkdtempSync(join(tmpdir(), 'aether-http-')), V = join(root, 'vault'), F = join(root, 'fake');
const PORT = 20000 + Math.floor(Math.random() * 20000), URL_ = `http://localhost:${PORT}`;
let server: ReturnType<typeof Bun.spawn>;

type Answer = Omit<Response, 'json'> & { json(): Promise<any> };               // what the API returns is read loosely here
const get = (path: string, init: RequestInit = {}) => fetch(URL_ + path, { redirect: 'manual', ...init }) as unknown as Promise<Answer>;
const send = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(URL_ + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }) as unknown as Promise<Answer>;
const lines = async (r: Answer) => (await r.text()).trim().split('\n').map(l => JSON.parse(l));

beforeAll(async () => {
  mkdirSync(V); mkdirSync(F);
  put('Projects/Site.md', `---\ntype: project\n---\n# Site\n\n- [ ] Write the proposal (45m) 📅 ${day()}\n- [x] Done thing\n`, V);
  put('Reading list.md', '# Reading list\n\n- [ ] A book\n', V);
  server = Bun.spawn(['bun', 'server/server.ts'], {
    cwd: REPO, stdout: 'pipe', stderr: 'pipe',
    // TZ: bun runs tests in UTC, and the server must agree with them on what day it is (it did not, after 21:00 in Brazil)
    env: { ...process.env, TZ: 'UTC', AETHER_VAULT: relative(REPO, V) + '/', AETHER_PORT: String(PORT), AETHER_NO_ROUTINES: '1', FAKE_CLAUDE_DIR: F },
  });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(URL_ + '/api/settings')).ok) return; } catch {} await Bun.sleep(50); }
  throw new Error('the server did not start: ' + await new Response(server.stderr as any).text());
});
afterAll(() => { server?.kill(); });

describe('search', () => {
  test('the notes are searched by word, whatever the accents, and a query cannot break it', async () => {
    const found = await (await get('/api/search?q=' + encodeURIComponent('PROPÓSAL reading'))).json();
    expect(found.results.map((h: any) => h.id).sort()).toEqual(['Projects/Site.md', 'Reading list.md']);
    expect(found.results[0]).toHaveProperty('snippet');
    expect((await (await get('/api/search?q=' + encodeURIComponent('" OR ('))).json()).results).toEqual([]);
    expect((await (await get('/api/search')).json()).results).toEqual([]);
    expect((await (await get('/api/search?q=reading&limit=1')).json()).results.length).toBe(1);
  });
});

describe('who may talk to the server', () => {
  test('another site, or a name that only resolves to this machine, is refused', async () => {
    expect((await get('/api/state', { headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect((await get('/api/state', { headers: { origin: 'http://localhost.evil.example' } })).status).toBe(403);
    expect((await get('/api/state', { headers: { origin: 'null' } })).status).toBe(403);
    expect((await get('/api/state', { headers: { host: 'rebound.example' } })).status).toBe(403);
    expect((await send('POST', '/api/notes', { title: 'x' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect(exists('x.md', V)).toBe(false);
  });
  test('the page itself is welcome, by name or by address', async () => {
    expect((await get('/api/state', { headers: { origin: URL_ } })).status).toBe(200);
    expect((await fetch(`http://127.0.0.1:${PORT}/api/state`)).status).toBe(200);
  });
  test('only files of the app are served', async () => {
    expect((await get('/')).headers.get('content-type')).toContain('text/html');
    expect((await get('/planner')).status).toBe(200);
    // every screen is the same page; the router in it shows the one the address asks for
    const home = await (await get('/')).text();
    for (const path of ['/interviews', '/planner', '/skills']) expect(await (await get(path)).text()).toBe(home);
    expect(home).toContain('/assets/router.js');
    expect((await get('/screens/planner.html')).status).toBe(200);
    expect((await get('/planner.html')).status).toBe(404);
    expect((await get('/assets/chat.js')).status).toBe(200);
    for (const path of ['/..%2f..%2fserver/server.ts', '/%2e%2e/README.md', '/assets/..%2f..%2fREADME.md', '/nope', '/assets/'])
      expect((await get(path)).status).toBe(404);
  });
  // Regression: a path with a broken escape made the server answer 500.
  test('a malformed address is a 404, not a crash', async () => {
    expect((await get('/%E0%A4%A')).status).toBe(404);
    expect((await get('/api/processes/%E0%A4%A')).status).toBe(400);
    expect((await get('/api/settings')).status).toBe(200);
  });
  test('screens that were removed lead to where their work went', async () => {
    const a = await get('/routines'), b = await get('/opportunities'), c = await get('/travel');
    expect([a.status, a.headers.get('location')]).toEqual([302, '/planner?routines=1']);
    expect([b.status, b.headers.get('location')]).toEqual([302, '/interviews']);
    expect([c.status, c.headers.get('location')]).toEqual([302, '/']);
    expect((await get('/api/searches')).status).toBe(404);
    expect((await get('/api/travel')).status).toBe(404);
  });
});

describe('the API', () => {
  test('a body that is not JSON is refused with a reason', async () => {
    const plain = await fetch(URL_ + '/api/notes', { method: 'POST', body: 'title=x' });
    expect(plain.status).toBe(415);
    // Regression: broken JSON came back as the parser's own message.
    const broken = await fetch(URL_ + '/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"title": ' });
    expect(broken.status).toBe(400);
    expect(((await broken.json()) as any).error).toBe('Send JSON.');
  });
  test('the home screen gets the notes, the projects and the calendar', async () => {
    const s = await (await get('/api/state')).json();
    expect(s.layers.map((n: any) => n.title).sort()).toEqual(['Reading list', 'Site']);
    expect(s.projects).toEqual([{ id: 'Projects/Site.md', name: 'Site', done: 1, total: 2, pct: 50 }]);
    expect(s.agenda).toEqual([]);
    expect(s.vault.startsWith('/')).toBe(true);
  });
  test('creating a note writes a file', async () => {
    const r = await send('POST', '/api/notes', { title: 'From the test', text: 'hello' });
    expect(r.status).toBe(201);
    expect((await r.json()).created).toBe('From the test.md');
    expect(read('From the test.md', V)).toContain('# From the test\n\nhello\n');
    expect((await send('POST', '/api/notes', { title: '' })).status).toBe(400);
  });
  // Regression: with the vault given as a relative path or with a trailing slash, every task change failed as "moved".
  test('the Planner round trip works on a vault given as a relative path', async () => {
    const p = await (await get('/api/planner')).json();
    const { note, line, raw } = p.tasks.day.find((k: any) => k.text === 'Write the proposal');
    const done = await send('PATCH', '/api/planner/tasks', { note, line, raw, done: true });
    expect(done.status).toBe(200);
    expect(read('Projects/Site.md', V)).toContain(`- [x] Write the proposal (45m) 📅 ${day()} ✅ ${day()}`);
    const added = await send('POST', '/api/planner/tasks', { text: 'Buy milk', minutes: 10 });
    expect(added.status).toBe(201);
    expect((await added.json()).tasks.day.map((k: any) => k.text)).toContain('Buy milk');
    expect((await send('DELETE', '/api/planner/blocks/not-a-block')).status).toBe(400);
    expect((await send('POST', '/api/planner/plan/accept', { id: 'gone' })).status).toBe(400);
  });
  test('a note is read for the home screen, and nothing outside the notes is', async () => {
    const r = await (await get('/api/note?id=' + encodeURIComponent('Projects/Site.md'))).json();
    expect(r).toMatchObject({ id: 'Projects/Site.md', title: 'Site' });
    expect(r.text).toContain('- [x] Done thing');
    expect(r.text).not.toContain('type: project');
    put('.obsidian/secret.md', 'hidden', V); put('plain.txt', 'not a note', V);
    for (const id of ['../../../etc/passwd', '../vault/Projects/Site.md/../../../fake/reply.md', '.obsidian/secret.md', 'plain.txt', 'Gone.md', ''])
      expect((await get('/api/note?id=' + encodeURIComponent(id))).status).toBe(404);
  });
  test('openings: the list, a response on a process, and a board that is not one is refused', async () => {
    const o = await (await get('/api/openings')).json();
    expect(o).toMatchObject({ watches: [], openings: [], sources: ['greenhouse', 'ashby', 'lever'], resume: false });
    expect((await send('POST', '/api/openings/watches', { company: 'Acme', board: 'http://localhost:1/x' })).status).toBe(400);
    expect((await send('PATCH', '/api/openings/Acme/1', { state: 'dismissed' })).status).toBe(400);
    expect((await (await get('/api/notices')).json())).toHaveProperty('openings', 0);
    const made = await (await send('POST', '/api/processes', { company: 'Acme', role: 'Support' })).json();
    const back = await (await send('PATCH', `/api/processes/${encodeURIComponent(made.id)}`, { response: 'They wrote back' })).json();
    expect(back.responses).toEqual([{ when: day(), text: 'They wrote back' }]);
    expect((await (await get('/api/skills')).json()).routines.map((r: any) => r.id)).toEqual(['openings', 'research', 'calendar', 'dossier', 'brief']);
  });
  test('interviews: create, change, read, and a missing one is a 404', async () => {
    const made = await (await send('POST', '/api/processes', { company: 'Wise', role: 'Engineer' })).json();
    const id = encodeURIComponent(made.id);
    const changed = await send('PATCH', `/api/processes/${id}`, { steps: [{ name: 'Call', done: false, when: `${day(1)} 10:00` }] });
    expect((await changed.json()).steps[0].when).toBe(`${day(1)} 10:00`);
    expect((await (await get('/api/planner')).json()).appointments).toContainEqual(expect.objectContaining({ kind: 'step', start: '10:00', sub: 'Wise' }));
    expect((await get('/api/processes/Nobody')).status).toBe(404);
    expect((await get('/api/processes/..%2f..')).status).toBe(404);
  });
  test('skills and preferences are served with the connections all off', async () => {
    const s = await (await get('/api/skills')).json();
    expect(s.connections.map((c: any) => c.id)).not.toContain('upwork');
    expect(s.connections.every((c: any) => c.state === 'off')).toBe(true);
    const p = await send('PUT', '/api/preferences', { planner: { day_start: '07:00' } });
    expect((await p.json()).values.planner.day_start).toBe('07:00');
    expect((await (await get('/api/planner')).json()).prefs.start).toBe('07:00');
  });
  test('the language is kept on the server and errors follow it', async () => {
    expect((await (await send('PUT', '/api/settings', { lang: 'pt' })).json()).lang).toBe('pt');
    expect((await (await get('/api/nothing-here')).json()).error).toBe('Não existe.');
    await send('PUT', '/api/settings', { lang: 'en' });
    expect((await (await get('/api/nothing-here')).json()).error).toBe('Not found.');
  });
});

describe('the agent through the server', () => {
  test('a chat message streams the reply and lands in the conversation note', async () => {
    agent({ reply: 'You have one book to read.' }, F);
    const ev = await lines(await send('POST', '/api/chat', { text: 'What should I read?', model: 'sonnet' }));
    expect(ev.filter(e => e.type === 'text').map(e => e.delta).join('')).toBe('You have one book to read.');
    expect(ev.at(-1).type).toBe('done');
    expect((await (await get('/api/conversation')).json()).messages.map((m: any) => m.text)).toEqual(['What should I read?', 'You have one book to read.']);
    // Regression: with a relative vault the write permission pointed at a folder that does not exist.
    const c = calls(F)[0];
    expect(c.cwd).toBe(V);
    expect(flag(c.args, '--allowedTools')).toContain(`Edit(/${ruleRoot(V)}/**)`);
    expect((await send('POST', '/api/chat', { text: '   ' })).status).toBe(400);
  });
  test('a message from the Planner carries the day on screen', async () => {
    agent({}, F);
    await lines(await send('POST', '/api/chat', { text: 'move it', planner: { day: day(1) } }));
    expect(calls(F)[0].prompt).toContain(`looking at ${day(1)}`);
    expect(calls(F)[0].prompt).toEndWith('\n\nmove it');
  });
  test('asking for a plan runs read-only and writes only what passes the check', async () => {
    put('Tomorrow.md', `- [ ] Prepare slides (30m) 📅 ${day(1)}\n`, V);
    agent({ reply: '```json\n{"plan":[{"task":1,"start":"14:00","minutes":30,"why":"due"},{"task":1,"start":"03:00","minutes":30}],"note":""}\n```' }, F);
    const ev = await lines(await send('POST', `/api/planner/plan?day=${day(1)}`, {}));
    expect(ev.at(-1)).toMatchObject({ type: 'done', planned: 1 });
    expect(flag(calls(F)[0].args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch']);
    expect(read(`Aether/Planner/${day(1)}.md`, V)).toContain('- 14:00-14:30 [[Tomorrow|Prepare slides]] · due');
    const p = await (await get(`/api/planner?day=${day(1)}`)).json();
    const accepted = await (await send('POST', `/api/planner/plan/accept?day=${day(1)}`, { id: p.plan[0].id })).json();
    expect(accepted.blocks.map((b: any) => `${b.start} ${b.title}`)).toEqual(['14:00 Prepare slides']);
  });
  test('the page hears about a change in the vault', async () => {
    const ctrl = new AbortController();
    const r = await fetch(URL_ + '/api/events', { signal: ctrl.signal });
    const reader = r.body!.getReader(), dec = new TextDecoder();
    let heard = '';
    const listen = (async () => { for (;;) { const { value, done } = await reader.read(); if (done) break; heard += dec.decode(value); if (heard.includes('event: changed')) break; } })();
    await Bun.sleep(100);
    put('Edited in Obsidian.md', '# Edited', V);
    await Promise.race([listen, Bun.sleep(3000)]);
    ctrl.abort();
    expect(heard).toContain('event: changed');
  });
});

describe('learn', () => {
  test('a track is made, broken down and changed over HTTP; its lesson is served sandboxed, and a script inside one gets nothing', async () => {
    const t = await (await send('POST', '/api/learn/tracks', { source: 'Rust ownership' })).json();
    expect(t.id).toBe('Rust ownership');
    const at = '/api/learn/tracks/' + encodeURIComponent(t.id);
    agent({ reply: '```json\n{"title":"Rust","sections":[{"name":"Basics","cards":[{"title":"Borrowing"}]}]}\n```' }, F);
    expect((await lines(await send('POST', at + '/breakdown', {}))).at(-1)).toMatchObject({ type: 'done', added: 1 });
    const all = await (await get('/api/learn')).json(), card = all.tracks[0].sections[0].cards[0];
    expect([all.tracks[0].title, card.title, card.lesson]).toEqual(['Rust', 'Borrowing', null]);
    expect((await get(`${at}/cards/${card.id}/lesson`)).status).toBe(404);
    put(`Learn/${t.id}/lessons/${card.id}/lesson.html`, '<h1>Borrowing</h1>', V);
    const page = await get(`${at}/cards/${card.id}/lesson`);
    expect([page.status, await page.text()]).toEqual([200, '<h1>Borrowing</h1>']);
    expect(page.headers.get('content-type')).toContain('text/html');
    expect(page.headers.get('content-security-policy')).toMatch(/^sandbox allow-scripts/);
    expect(page.headers.get('content-security-policy')).not.toContain('allow-same-origin');
    // what a script inside a lesson would send: an origin that is no origin
    expect((await get('/api/learn', { headers: { origin: 'null' } })).status).toBe(403);
    expect((await (await send('PATCH', at, { op: 'card.change', card: card.id, done: true })).json()).done).toBe(1);
    expect((await send('PATCH', at, { op: 'card.change', card: 'c-nope', done: true })).status).toBe(400);
    expect((await (await send('DELETE', at)).json()).tracks).toEqual([]);
    expect((await get('/learn')).status).toBe(200);
  });
});
