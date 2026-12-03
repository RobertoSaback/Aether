// Runs before any test file: the server modules read these when they are first imported.
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'aether-test-'));
mkdirSync(join(root, 'vault'));
mkdirSync(join(root, 'fake'));
process.env.AETHER_VAULT = join(root, 'vault');
// The stand-in is a script. Windows cannot start a script as a program, so there it is compiled once, into this run's folder.
const script = join(import.meta.dir, 'fake-claude.ts'), program = join(root, 'fake-claude.exe');
const compiled = process.platform === 'win32' && Bun.spawnSync([process.execPath, 'build', '--compile', script, '--outfile', program], { cwd: root }).exitCode === 0;
process.env.AETHER_CLAUDE = compiled ? program : script;
// a program Windows has never seen is checked before its first start, which can take seconds: that start happens here, not inside a test
if (compiled) Bun.spawnSync([program, 'mcp'], { env: { ...process.env, FAKE_CLAUDE_DIR: join(root, 'fake') } });
process.env.FAKE_CLAUDE_DIR = join(root, 'fake');
process.env.AETHER_NO_ROUTINES = '1';
process.env.ANTHROPIC_API_KEY = 'sk-test-must-not-reach-the-cli';
// Claude Code's skills folder and the video skill's Python, throwaway ones: no test reads the user's own, whichever
// module happens to be imported first.
mkdirSync(join(root, 'skills'));
mkdirSync(join(root, 'venv'));
process.env.AETHER_SKILLS_DIR = join(root, 'skills');
process.env.VIDEO_LESSON_VENV = join(root, 'venv');
// No test reaches the internet: a fetch to anything but this machine fails at once. A test that needs an answer from
// outside replaces fetch with its own stand-in, and puts this one back. Without it, a place left by the weather tests
// sent the Planner tests to the real forecast service, and a slow answer made them time out.
const local = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error(`no network in tests: ${url.host}`);
  return local(input, init);
}) as typeof fetch;
