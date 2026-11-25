// The repository itself: the documentation points at files that exist, and the installer can be run twice.
import { test, expect, describe } from 'bun:test';
import { readFileSync, readdirSync, existsSync, mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const REPO = join(import.meta.dir, '..');
const read = (rel: string) => readFileSync(join(REPO, rel), 'utf8');

describe('the documentation', () => {
  const docs = [
    ...readdirSync(REPO).filter(n => n.endsWith('.md')),
    ...readdirSync(join(REPO, 'docs')).filter(n => n.endsWith('.md')).map(n => `docs/${n}`),
    ...readdirSync(join(REPO, 'docs/adr')).map(n => `docs/adr/${n}`),
    'docs/process/README.md',
  ];
  test('every link to a file of the repository leads to a file that exists', () => {
    const broken: string[] = [];
    for (const doc of docs) {
      const text = read(doc).replace(/```[\s\S]*?```/g, '');
      for (const m of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
        const target = decodeURIComponent(m[1].split('#')[0]);
        if (!target || /^[a-z]+:/i.test(target)) continue;                 // a heading of the same page, or the web
        if (!existsSync(join(REPO, dirname(doc), target))) broken.push(`${doc} → ${m[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });
  test('every decision record is listed in the README, and the list names no record that is not there', () => {
    const files = readdirSync(join(REPO, 'docs/adr')).sort();
    const listed = [...read('README.md').matchAll(/\]\(docs\/adr\/([^)]+)\)/g)].map(m => m[1]);
    expect([...new Set(listed)].sort()).toEqual(files);
  });
  test('the number of tests the documents give is the number there is', () => {
    const count = readdirSync(join(REPO, 'tests')).filter(n => n.endsWith('.test.ts'))
      .reduce((n, f) => n + (read(`tests/${f}`).match(/^\s*test\(/gm) || []).length, 0);
    for (const doc of ['README.md', 'docs/ARCHITECTURE.md', 'ROADMAP.md']) {
      for (const m of read(doc).matchAll(/(\d+) (?:automated )?tests\b/g)) expect(`${doc}: ${m[1]} tests`).toBe(`${doc}: ${count} tests`);
    }
  });
});

describe('the installer', () => {
  const home = mkdtempSync(join(tmpdir(), 'aether-install-'));
  const run = (...args: string[]) => {
    const r = Bun.spawnSync(['bash', join(REPO, 'scripts/install.sh'), '--no-start', ...args], { env: { PATH: process.env.PATH!, HOME: home } });
    return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
  };
  const unit = () => readFileSync(join(home, '.config/systemd/user/aether.service'), 'utf8');

  test('it says what it needs, in one line, and writes nothing', () => {
    const r = run();
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/^NEEDS: the folder of notes at .*Notas/m);
    expect(existsSync(join(home, '.config'))).toBe(false);
  });
  test('it writes the unit for this copy of the repository, and a second run changes nothing', () => {
    mkdirSync(join(home, 'Notas'));
    const first = run();
    expect(first.code).toBe(0);
    expect(first.out).toContain('written');
    expect(unit()).toContain(`WorkingDirectory=${REPO}\n`);
    expect(unit()).toMatch(/^ExecStart=\/.*bun server\/server\.ts$/m);
    expect(unit()).not.toContain('AETHER_VAULT');                        // the default vault needs no setting
    expect(existsSync(join(home, '.local/share/applications/aether.desktop'))).toBe(true);
    const second = run();
    expect(second.out).not.toContain('written');
    expect(second.out.match(/^ok /gm)!.length).toBe(2);
  });
  test('another vault, another port and the history are set when asked for', () => {
    mkdirSync(join(home, 'Other'));
    expect(run('--vault', join(home, 'Other'), '--port', '9000', '--history', '--no-window').code).toBe(0);
    expect(unit()).toContain(`Environment=AETHER_VAULT=${join(home, 'Other')}\nEnvironment=AETHER_PORT=9000\n\n[Install]`);
    expect(existsSync(join(home, 'Other/.git'))).toBe(true);
    expect(run('--vault', join(home, 'Other'), '--port', '9000', '--history', '--no-window').out).toContain('already a Git repository');
    expect(run('--port', 'eighty').code).toBe(2);
    expect(run('--what').code).toBe(2);
  });
});
