// The history of the vault: when the vault is a Git repository, every job of the agent ends as one commit that names
// the job, and what changed outside a job is committed apart from it (docs/adr/0014).
import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { vault, put, agent, events, VAULT } from './helpers.ts';
import { commit, OUTSIDE } from '../server/history.ts';
import { ask, job } from '../server/agent.ts';
import { runRoutine } from '../server/routines.ts';

const never = new AbortController().signal;
const git = (...args: string[]) => {
  const r = Bun.spawnSync(['git', '-C', VAULT, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } });
  return r.stdout.toString().trim();
};
const subjects = () => git('log', '--format=%s').split('\n').filter(Boolean);
const filesOf = (rev: string) => git('show', '--name-only', '--format=', rev).split('\n').filter(Boolean).sort();
beforeEach(() => { vault({}); agent(); });
afterEach(() => { delete process.env.AETHER_NO_HISTORY; });

describe('a vault that is not a repository', () => {
  test('nothing is committed and nothing is created', async () => {
    put('Note.md', '# Note');
    expect(await commit('anything')).toBe('');
    await events(ask('hello', 'sonnet', never));
    expect(git('rev-parse', '--is-inside-work-tree')).not.toBe('true');
  });
});

describe('a vault that is a repository', () => {
  beforeEach(() => { git('init', '-q'); });

  test('a chat is one commit, apart from what the user changed before it', async () => {
    put('Ideas.md', '# Ideas\n\nwritten in Obsidian');
    await events(ask('add  this to\nmy list', 'opus', never));
    expect(subjects()).toEqual(['Chat: add this to my list', OUTSIDE]);
    expect(filesOf('HEAD~1')).toEqual(['Ideas.md']);
    expect(filesOf('HEAD').some(f => f.startsWith('Aether/Conversations/'))).toBe(true);
    expect(filesOf('HEAD')).not.toContain('Ideas.md');
    const body = git('log', '-1', '--format=%b');
    expect(body).toContain('Aether-Job: chat');
    expect(body).toContain('Aether-Mode: chat');
    expect(body).toContain('Aether-Model: opus');
    expect(body).toContain('Aether-Result: ok');
    expect(git('log', '-1', '--format=%an <%ae>')).toBe('Aether <aether@localhost>');
    expect(git('status', '--porcelain')).toBe('');
  });
  test('a job is named by its kind and what it was about, and a failed one says so', async () => {
    await events(job('research', never, { kind: 'dossier', about: 'Wise' }));
    expect(subjects()[0]).toBe('Dossier: Wise');
    agent({ fail: 'boom' });
    await events(job('research', never, { readOnly: true, kind: 'travel', about: 'GRU to LIS' }));
    expect(subjects()[0]).toBe('Travel: GRU to LIS');
    expect(git('log', '-1', '--format=%b')).toContain('Aether-Mode: read-only');
    expect(git('log', '-1', '--format=%b')).toContain('Aether-Result: error');
  });
  test('a routine is one commit too', async () => {
    expect(await runRoutine('dossier')).toBe(true);
    expect(subjects()[0]).toBe('Routine: dossier');
    expect(git('log', '-1', '--format=%b')).toContain('Aether-Result: nothing');
  });
  test('only notes are committed: not Obsidian\'s settings, not attachments, not what the user had staged', async () => {
    put('Note.md', '# Note'); put('.obsidian/workspace.json', '{}'); put('photo.png', 'x'); put('todo.txt', 'x');
    git('add', 'todo.txt');
    expect(await commit(OUTSIDE)).toMatch(/^[0-9a-f]{7,}$/);
    expect(filesOf('HEAD')).toEqual(['Note.md']);
    expect(git('status', '--porcelain').split('\n').sort()).toEqual(['?? .obsidian/', '?? photo.png', 'A  todo.txt'].sort());
  });
  test('a deleted note is a commit as well, so it can be brought back', async () => {
    put('Note.md', '# Note'); await commit('first');
    rmSync(join(VAULT, 'Note.md'));
    expect(await commit('second')).not.toBe('');
    expect(git('show', 'HEAD~1:Note.md')).toBe('# Note');
  });
  test('nothing changed, nothing committed; and it can be turned off', async () => {
    put('Note.md', '# Note');
    expect(await commit('one')).not.toBe('');
    expect(await commit('two')).toBe('');
    put('Other.md', '# Other');
    process.env.AETHER_NO_HISTORY = '1';
    expect(await commit('three')).toBe('');
    expect(subjects()).toEqual(['one']);
  });
  test('the subject is one line of at most 72 characters, whatever the user typed', async () => {
    await events(ask('x'.repeat(200) + '\nsecond line', 'sonnet', never));
    expect(subjects()[0].length).toBe(72);
  });
});
