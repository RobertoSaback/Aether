// Runs before any test file: the server modules read these when they are first imported.
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'aether-test-'));
mkdirSync(join(root, 'vault'));
mkdirSync(join(root, 'fake'));
process.env.AETHER_VAULT = join(root, 'vault');
process.env.AETHER_CLAUDE = join(import.meta.dir, 'fake-claude.ts');
process.env.FAKE_CLAUDE_DIR = join(root, 'fake');
process.env.AETHER_NO_ROUTINES = '1';
process.env.ANTHROPIC_API_KEY = 'sk-test-must-not-reach-the-cli';
