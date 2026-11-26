// The pages: the two languages stay in step, every text the pages ask for exists, and the parts of the page code that
// are plain functions (the Markdown of the chat, the chat's markers and sizes) do what they should.
import { test, expect, describe, beforeAll } from 'bun:test';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const APP = join(import.meta.dir, '..', 'app');
const src = (name: string) => readFileSync(join(APP, name), 'utf8');
const i18n = src('assets/i18n.js');
const keysOf = (from: string, to: string) => new Set([...i18n.slice(i18n.indexOf(from), i18n.indexOf(to)).matchAll(/'([\w.-]+)':\s/g)].map(m => m[1]));
const EN = keysOf('const en = {', 'const pt = {'), PT = keysOf('const pt = {', 'const DICTS');
// the one page, and the panels of each screen that the router puts on it
const screens = readdirSync(join(APP, 'screens')).filter(n => n.endsWith('.html')).map(n => 'screens/' + n);
const pages = ['index.html', ...screens];
const scripts = readdirSync(join(APP, 'assets')).filter(n => n.endsWith('.js') && n !== 'i18n.js');

describe('two languages', () => {
  test('English and Portuguese have the same keys', () => {
    expect([...EN].filter(k => !PT.has(k))).toEqual([]);
    expect([...PT].filter(k => !EN.has(k))).toEqual([]);
    expect(EN.size).toBeGreaterThan(300);
  });
  test('every text a page asks for by name exists', () => {
    const missing: string[] = [];
    for (const p of pages) for (const m of src(p).matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)) if (!EN.has(m[1])) missing.push(`${p}: ${m[1]}`);
    for (const s of scripts) for (const m of src('assets/' + s).matchAll(/\bt[n]?\('([a-z0-9_.]*[a-z0-9_])'\s*[,)]/g)) {
      const key = m[1];
      if (!EN.has(key) && !EN.has(key + '.one')) missing.push(`${s}: ${key}`);
    }
    expect(missing).toEqual([]);
  });
  test('the server says its own sentences in both languages', () => {
    const text = readFileSync(join(APP, '..', 'server', 'i18n.ts'), 'utf8');
    const pairs = [...text.matchAll(/^\s*'([\w.]+)':\s*\[(.+)\],?\s*$/gm)];
    expect(pairs.length).toBeGreaterThan(40);
    for (const [, key, body] of pairs) expect(`${key}: ${(body.match(/'(?:[^'\\]|\\.)*'|`[^`]*`|"(?:[^"\\]|\\.)*"/g) || []).length}`).toBe(`${key}: 2`);
    const used = new Set<string>();
    for (const f of readdirSync(join(APP, '..', 'server'))) for (const m of readFileSync(join(APP, '..', 'server', f), 'utf8').matchAll(/(?:Fail\(|\bt\(\w+, )'((?:error|log|brief|chat|skill|steps)\.[\w.]+)'/g)) used.add(m[1]);
    const known = new Set(pairs.map(p => p[1]));
    expect([...used].filter(k => !known.has(k))).toEqual([]);
  });
});

describe('the pages hang together', () => {
  test('every menu item leads to a page, and no page is left out of the menu', () => {
    const items = [...src('assets/menu.js').matchAll(/\['([a-z./]+)', 'nav\.[a-z]+'/g)].map(m => m[1]);
    expect(items).toEqual(['./', 'interviews', 'learn', 'planner', 'skills', 'travel']);
    for (const href of items) expect(existsSync(join(APP, 'screens', (href === './' ? 'home' : href) + '.html'))).toBe(true);
    expect(screens.sort()).toEqual(['screens/home.html', 'screens/interviews.html', 'screens/learn.html', 'screens/planner.html', 'screens/skills.html', 'screens/travel.html']);
    expect(readdirSync(APP).filter(n => n.endsWith('.html'))).toEqual(['index.html']);                // one page, not six
  });
  test('every file a page loads exists, and outside code comes pinned to a version', () => {
    for (const p of pages) {
      for (const m of src(p).matchAll(/(?:src|href)="\/?(assets\/[^"]+)"/g)) expect(`${p}: ${m[1]} ${existsSync(join(APP, m[1]))}`).toBe(`${p}: ${m[1]} true`);
    }
    for (const s of scripts) {
      const code = src('assets/' + s);
      for (const m of code.matchAll(/from '(\.\/[^']+)'/g)) expect(`${s}: ${m[1]} ${existsSync(join(APP, 'assets', m[1]))}`).toBe(`${s}: ${m[1]} true`);
      for (const m of code.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/([^/'"]+)/g)) expect(m[1]).toMatch(/@\d+\.\d+/);
    }
  });
  test('the three screens with a chat share one implementation', () => {
    // one panel in the page, none in the screens: it moves to the screen on show
    expect(src('index.html')).toMatch(/<section class="panel chat">[\s\S]*<div class="tools">[\s\S]*id="chat-model"[\s\S]*id="chat-clear"[\s\S]*id="msgs"[\s\S]*id="chat-form"/);
    for (const p of screens) expect(`${p}: ${src(p).includes('panel chat')}`).toBe(`${p}: false`);
    for (const s of ['app.js', 'travel.js', 'planner.js']) {
      expect(src('assets/' + s)).toContain("import { createChat } from './chat.js'");
      expect(src('assets/' + s)).toContain('chat.attach()');
      expect(src('assets/' + s)).not.toContain("'/api/chat'");
    }
  });
  test('a screen is mounted by the router: it has a stage of its own and says what to do when shown', () => {
    const router = src('assets/router.js');
    for (const [name, file] of [['home', 'app.js'], ['interviews', 'interviews.js'], ['travel', 'travel.js'], ['planner', 'planner.js'], ['skills', 'skills.js'], ['learn', 'learn.js']]) {
      const code = src('assets/' + file);
      expect(router).toContain(`import('./${file}')`);
      expect(code).toContain(`mount('${name}')`);
      expect(code).toMatch(/export function show\(/);
      expect(code).toMatch(/export const aether = /);
      // nothing that only works when the screen is the whole document, or that loads another page
      expect(`${file}: ${/document\.querySelector|location\.href\s*=|window\.aether\s*=/.test(code)}`).toBe(`${file}: false`);
      expect(src(`screens/${name}.html`)).not.toMatch(/<html|<body|<script|class="top"/);
    }
    for (const sheet of router.match(/css: \[[^\]]*\]/g)!.join().match(/'(\w+)'/g)!) expect(existsSync(join(APP, 'assets', sheet.slice(1, -1) + '.css'))).toBe(true);
  });
  test('a lesson is shown as a document of its own: the page never writes what the agent wrote into itself', () => {
    const code = src('assets/learn.js'), server = readFileSync(join(APP, '..', 'server', 'server.ts'), 'utf8');
    expect(code).toMatch(/el\('iframe'\)/);
    expect(code).not.toMatch(/srcdoc|allow-same-origin/);
    expect(server).toMatch(/'content-security-policy': 'sandbox [^']*allow-scripts[^']*'/);
    expect(server).not.toMatch(/allow-same-origin/);
    expect(src('screens/learn.html')).toMatch(/data-tab="video"/);                                  // the video has its tab
    expect(code).toMatch(/confirm\(t\(c\.video \? 'ln\.video\.confirm\.again' : 'ln\.video\.confirm'\)\)\) makeVideo\(/);   // a video costs: it starts only after a yes
  });
  test('nothing in the app mentions the screen that was removed', () => {
    for (const f of [...pages, ...scripts.map(s => 'assets/' + s), 'assets/i18n.js']) expect(`${f}: ${/opportunit|oportunidade/i.test(src(f))}`).toBe(`${f}: false`);
  });
});

describe('page code that is plain functions', () => {
  let board: any;
  let md: (text: string, link?: (title: string) => string | null) => string, markers: (text: string) => [string, string[]], nextMode: (mode: string, press: string) => string, MODES: string[];
  beforeAll(async () => {
    // the modules expect a browser; these three stand in for what they touch while loading
    const g = globalThis as any;
    g.document ??= { documentElement: {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}) };
    g.localStorage ??= { getItem: () => null, setItem: () => {} };
    const real = g.fetch; g.fetch = async () => { throw new Error('no server in this test'); };
    ({ md } = await import('../app/assets/common.js') as any);
    ({ markers, nextMode, MODES } = await import('../app/assets/chat.js') as any);
    board = await import('../app/assets/board.js') as any;
    g.fetch = real;
  });

  test('an airport is found by its code, its city, its name or its country, the busiest first', async () => {
    const { parse, find } = await import('../app/assets/airport-search.js') as any;
    const rows = parse(await Bun.file(join(import.meta.dir, '../app/assets/airports.txt')).text());
    expect(rows.length).toBeGreaterThan(5000);
    expect(new Set(rows.map((r: any) => r.code)).size).toBe(rows.length);
    const codes = (q: string, n = 6, names?: any) => find(rows, q, n, names).map((r: any) => r.code);
    expect(rows.find((r: any) => r.code === 'CWB')).toMatchObject({ city: 'Curitiba', region: 'Paraná', cc: 'BR' });
    expect(codes('cwb')).toEqual(['CWB']);
    expect(codes('curitiba')[0]).toBe('CWB');
    expect(codes('Sao Paulo').slice(0, 2).sort()).toEqual(['CGH', 'GRU']);          // no accent needed
    expect(codes('guarulhos')).toContain('GRU');                                    // a word of the airport's name
    expect(codes('heathrow')[0]).toBe('LHR');
    expect(codes('gr')).toContain('GRU');                                           // a code being typed
    expect(codes('brasil', 6, (cc: string) => (cc === 'BR' ? ['Brazil', 'Brasil'] : [cc])).length).toBe(6);
    expect(codes('')).toEqual([]);
    expect(codes('zzzzqq')).toEqual([]);
    expect(parse('bad line\nXX|a|b|c|BR|1|2\nABC|Name|City|Region|BR|x|2\nABC|Name|City|Region|BR|1.5|2')).toHaveLength(1);
  });
  test('what the agent writes cannot inject markup into the page', () => {
    const html = md('<img src=x onerror=alert(1)> **bold** `<b>` [x](javascript:alert(1)) [ok](https://a.b/c?d="e")');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('<b>bold</b>');
    expect(html).toContain('<code>&lt;b&gt;</code>');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(md('[[Note" onclick="x]]', t => t)).not.toMatch(/data-go="[^"]*" onclick/);
  });
  test('lists, task boxes, headings and note links', () => {
    expect(md('- one\n- [x] done\n- [ ] open\n\n1. first\n2. second')).toBe('<ul><li>one</li><li class="task done">done</li><li class="task">open</li></ul><ol><li>first</li><li>second</li></ol>');
    expect(md('## Title\ntext')).toBe('<p class="h h2">Title</p><p>text</p>');
    expect(md('See [[Reading list]] and [[Folder/Gone|that one]].', t => (t === 'Reading list' ? 'Reading list.md' : null))).toBe('<p>See <mark data-go="Reading list.md">Reading list</mark> and <i>that one</i>.</p>');
  });
  test('a travel marker is taken out of the reply and read into fields', () => {
    const [rest, found] = markers('I will check that.\n@@travel: origin=GRU; destinations=LIS,OPO; depart=2027-03-10; cap=4500@@');
    expect(rest.trim()).toBe('I will check that.');
    expect(Object.fromEntries(new URLSearchParams(found[0]))).toEqual({ origin: 'GRU', destinations: 'LIS,OPO', depart: '2027-03-10', cap: '4500' });
    expect(markers('No marker here, just an e-mail: a@@b.')).toEqual(['No marker here, just an e-mail: a@@b.', []]);
    expect(markers('@@opportunities: react jobs@@')[1]).toEqual([]);
    expect(markers('Done.\n@@said: Add milk to the list@@')).toEqual(['Done.\n', []]);                // the message in English is for the saved note          // the removed screen has no marker any more
  });
  test('the board: a card sits at the first step not done, and a drop marks the steps before it', () => {
    const steps = (done: number) => ['Applied', 'Screening', 'Technical'].map((name, i) => ({ name, done: i < done, when: '' }));
    const p = (done: number, outcome = '') => ({ steps: steps(done), current: done < 3 ? done : -1, outcome });
    expect([p(0), p(1), p(2), p(3)].map(board.columnOf)).toEqual([0, 1, 2, 2]);                 // all done stays in the last column
    expect(board.columnOf({ steps: [], current: -1 })).toBe(0);
    expect(board.columnCount([p(0), { steps: Array(8).fill({}) }], ['a', 'b', 'c', 'd', 'e', 'f'])).toBe(8);
    expect(board.columnCount([], [])).toBe(1);
    expect(board.dropChange(p(0), 2)).toEqual({ outcome: '', steps: [{ name: 'Applied', done: true, when: '' }, { name: 'Screening', done: true, when: '' }, { name: 'Technical', done: false, when: '' }] });
    expect(board.dropChange(p(2), 0).steps.map((s: any) => s.done)).toEqual([false, false, false]);   // a card can go back
    expect(board.dropChange(p(1), 1)).toBeNull();                                                   // dropped where it was
    expect(board.dropChange(p(1, 'rejected'), 1)).toMatchObject({ outcome: '' });                   // a drop opens an ended process again
    for (const j of [-1, 3, 1.5, NaN]) expect(board.dropChange(p(0), j)).toBeNull();
  });
  test('the openings come best fit first, and a dossier is cut into its sections', () => {
    const list = [{ fit: 'low', posted: '2026-11-20' }, { fit: 'medium', posted: '2026-11-01' }, { fit: '', posted: '' }, { fit: 'high', posted: '2026-10-01' }, { fit: 'high', posted: '2026-11-10' }];
    expect([...list].sort(board.byFit).map(o => `${o.fit}:${o.posted}`)).toEqual(['high:2026-11-10', 'high:2026-10-01', 'medium:2026-11-01', ':', 'low:2026-11-20']);
    expect(board.sections('# Dossier Acme\n\nUpdated today.\n\n## The company\n\n- It sells anvils.\n\n### Detail\n\nMore.\n\n## Empty\n\n## Salary range\nUSD 100k')).toEqual([
      { title: '', text: 'Updated today.' }, { title: 'The company', text: '- It sells anvils.\n\n### Detail\n\nMore.' }, { title: 'Salary range', text: 'USD 100k' }]);
    expect(board.sections('')).toEqual([]);
  });
  test('the chat size: wide and tall are independent switches, the whole screen replaces both', () => {
    expect(MODES).toEqual(['', 'w', 't', 'wt', 'f']);
    expect(nextMode('', 'w')).toBe('w');
    expect(nextMode('w', 't')).toBe('wt');
    expect(nextMode('wt', 'w')).toBe('t');
    expect(nextMode('t', 't')).toBe('');
    expect(nextMode('wt', 'f')).toBe('f');
    expect(nextMode('f', 'f')).toBe('');
    expect(nextMode('f', 'w')).toBe('w');
    for (const m of MODES) for (const p of ['w', 't', 'f']) expect(MODES).toContain(nextMode(m, p));
  });
});
