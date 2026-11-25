// Writing notes safely: a write replaces the file in one step, and inside one piece of work the server never overwrites
// a note that changed since it read it (docs/adr/0013).
import { test, expect, describe, beforeEach } from 'bun:test';
import { readdirSync, chmodSync, statSync, symlinkSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { vault, put, read, exists, failure, day, VAULT } from './helpers.ts';
import { load, store, watching, Changed } from '../server/files.ts';
import { addTask } from '../server/planner.ts';
import { decideProposal } from '../server/routines.ts';
import { say } from '../server/i18n.ts';

const at = (rel: string) => join(VAULT, rel);
beforeEach(() => vault({}));

describe('a write replaces the note in one step', () => {
  test('the text arrives whole, folders are made on the way, and nothing temporary is left behind', async () => {
    await store(at('Deep/Folder/Note.md'), '# Note\n\ntext\n');
    expect(read('Deep/Folder/Note.md')).toBe('# Note\n\ntext\n');
    await store(at('Deep/Folder/Note.md'), '# Note\n\nother\n');
    expect(read('Deep/Folder/Note.md')).toBe('# Note\n\nother\n');
    expect(readdirSync(at('Deep/Folder'))).toEqual(['Note.md']);
  });
  test('the permissions of the note are kept, and a note that is a link stays a link', async () => {
    put('Private.md', 'a'); chmodSync(at('Private.md'), 0o600);
    await store(at('Private.md'), 'b');
    expect(statSync(at('Private.md')).mode & 0o777).toBe(0o600);
    put('Real/Target.md', 'old'); symlinkSync(at('Real/Target.md'), at('Link.md'));
    await store(at('Link.md'), 'new');
    expect(lstatSync(at('Link.md')).isSymbolicLink()).toBe(true);
    expect(read('Real/Target.md')).toBe('new');
  });
});

describe('a note that changed since it was read is not overwritten', () => {
  test('an edit made elsewhere between the read and the write stops the write', async () => {
    put('Note.md', 'as the server read it');
    const key = await watching(async () => {
      await load(at('Note.md'));
      put('Note.md', 'edited in Obsidian meanwhile');
      return failure(() => store(at('Note.md'), 'what the server wanted to write'));
    });
    expect(key).toBe('error.note_changed');
    expect(read('Note.md')).toBe('edited in Obsidian meanwhile');
  });
  test('so does a note that appeared, or went away, meanwhile', async () => {
    await watching(async () => {
      expect(await load(at('New.md'))).toBeNull();
      put('New.md', 'someone created it first');
      expect(await failure(() => store(at('New.md'), 'mine'))).toBe('error.note_changed');
    });
    expect(read('New.md')).toBe('someone created it first');
    put('Gone.md', 'here');
    await watching(async () => {
      await load(at('Gone.md'));
      vault({});
      expect(await failure(() => store(at('Gone.md'), 'back again'))).toBe('error.note_changed');
    });
    expect(exists('Gone.md')).toBe(false);
  });
  test('reading again, or writing twice, is not a conflict', async () => {
    put('Note.md', 'one');
    await watching(async () => {
      await load(at('Note.md'));
      put('Note.md', 'two');
      expect(await load(at('Note.md'))).toBe('two');                 // the newest read is the one that counts
      await store(at('Note.md'), 'three');
      await store(at('Note.md'), 'four');                            // its own write is what it last saw
    });
    expect(read('Note.md')).toBe('four');
  });
  test('each piece of work remembers only its own reads', async () => {
    put('Note.md', 'one');
    await watching(() => load(at('Note.md')));
    put('Note.md', 'two');
    await watching(() => store(at('Note.md'), 'three'));             // this one never read the note: nothing to compare with
    expect(read('Note.md')).toBe('three');
  });
  test('the refusal reaches the user as a sentence, in both languages', () => {
    expect(say('en', new Changed('x'))).toContain('changed while Aether was writing');
    expect(say('pt', new Changed('x'))).toContain('mudou enquanto o Aether escrevia');
  });
});

describe('the screens write through it', () => {
  test('a task added on the Planner and an accepted proposal leave whole notes and no stray file', async () => {
    put('Projects/Site.md', '# Site\n\ntext');
    put('Aether/Proposals/p.md', '---\ntype: proposal\ntarget: Projects/Site.md\nstate: pending\norigin: brief\ncreated: 2026-11-24T08:00:00.000Z\n---\n\n# Proposal: Next\n\n## Reason\n\nr\n\n## Append to the end of the note\n\n- [ ] Next step\n');
    await watching(() => addTask({ text: 'Buy milk', day: day() }));
    await watching(() => decideProposal('p', 'accept'));
    expect(read(`Aether/Planner/${day()}.md`)).toContain('- [ ] Buy milk');
    expect(read('Projects/Site.md')).toBe('# Site\n\ntext\n\n- [ ] Next step\n');
    for (const dir of ['Projects', 'Aether/Planner', 'Aether/Proposals']) expect(readdirSync(at(dir)).filter(n => n.startsWith('.'))).toEqual([]);
  });
});
