// The history of the vault, kept in Git when the vault is a Git repository (docs/adr/0014).
// The agent can change any note in a chat, so each job ends as one commit that says which job it was. What changed
// outside a job (in Obsidian, or on a screen of Aether) is committed first, on its own, so a job's commit holds only
// what that job did and `git revert` undoes exactly one job. The agent itself never runs Git: the server does.
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { VAULT } from './vault.ts';

const NOTES = ':(glob)**/*.md';            // only notes: Obsidian's own settings and attachments stay out
export const OUTSIDE = 'Changes outside the agent';

// On when the vault is the root of a repository. Checked every time, so `git init` turns it on without a restart.
async function on(): Promise<boolean> {
  if (process.env.AETHER_NO_HISTORY) return false;
  try { await stat(join(VAULT, '.git')); return true; } catch { return false; }
}
async function git(...args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['git', '-C', VAULT,
    // an identity of its own, so the commits work on a machine with no Git set up and read as Aether's in the log;
    // no hooks and no signing: a prompt for a passphrase would hang a job that runs with nobody at the keyboard
    '-c', 'user.name=Aether', '-c', 'user.email=aether@localhost', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args],
    { stdout: 'pipe', stderr: 'ignore', stdin: 'ignore', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  return { code, out: out.trim() };
}
const line = (s: unknown, max: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Commits the notes that changed since the last commit. Returns the commit's short id, or '' when there was nothing to
// commit, history is off or Git refused. It never throws: a job must not fail because its record could not be kept.
export async function commit(subject: string, trailers: Record<string, unknown> = {}): Promise<string> {
  try {
    if (!(await on())) return '';
    if (!(await git('status', '--porcelain', '--', NOTES)).out) return '';
    if ((await git('add', '-A', '--', NOTES)).code) return '';
    const facts = Object.entries(trailers).filter(([, v]) => line(v, 200)).map(([k, v]) => `Aether-${k}: ${line(v, 200)}`).join('\n');
    // the path at the end keeps anything else the user had staged out of this commit
    const done = await git('commit', '-q', '-m', line(subject, 72) || 'Aether', ...(facts ? ['-m', facts] : []), '--', NOTES);
    return done.code ? '' : (await git('rev-parse', '--short', 'HEAD')).out;
  } catch (e) { console.error('history:', e); return ''; }
}
