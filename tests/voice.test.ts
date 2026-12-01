// Voice: a spoken answer of Recall is turned into text on this machine; the recording stays outside the Vault and is
// deleted, and the transcriber runs offline (docs/adr/0027). A stand-in takes the place of faster-whisper.
import { test, expect, describe, beforeEach } from 'bun:test';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, chmodSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vault, failure, VAULT } from './helpers.ts';

const DIR = mkdtempSync(join(tmpdir(), 'aether-whisper-'));
const FAKE = join(DIR, 'transcribe');
// records how it was called and what it found, then prints what the test left in out.txt (or fails with code 3)
writeFileSync(FAKE, `#!/usr/bin/env bun
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const [file, hint] = process.argv.slice(2);
writeFileSync(${JSON.stringify(join(DIR, 'call.json'))}, JSON.stringify({ file, hint, bytes: readFileSync(file).length, offline: process.env.HF_HUB_OFFLINE, apiKey: 'ANTHROPIC_API_KEY' in process.env }));
const out = ${JSON.stringify(join(DIR, 'out.txt'))};
if (!existsSync(out)) process.exit(3);
if (${JSON.stringify(join(DIR, 'slow'))} && existsSync(${JSON.stringify(join(DIR, 'slow'))})) await Bun.sleep(400);
console.log('loading the model…');
console.log(readFileSync(out, 'utf8'));
`);
chmodSync(FAKE, 0o755);
process.env.AETHER_TRANSCRIBE = FAKE;
const { transcribe, voiceReady, forgetVoice, MAX_BYTES } = await import('../server/voice.ts');

const say = (o: unknown) => writeFileSync(join(DIR, 'out.txt'), typeof o === 'string' ? o : JSON.stringify(o));
const call = () => JSON.parse(readFileSync(join(DIR, 'call.json'), 'utf8'));
const audio = (n = 4000) => new Uint8Array(n).fill(7).buffer;
const leftovers = () => readdirSync(tmpdir()).filter(n => n.startsWith('aether-voice-'));

beforeEach(() => {
  vault({}); forgetVoice();
  for (const n of ['out.txt', 'call.json', 'slow']) rmSync(join(DIR, n), { force: true });
});

describe('a spoken answer', () => {
  test('becomes text, with the Question as the hint for its words, and the recording is gone afterwards', async () => {
    say({ text: '  O banco escreve   no log primeiro. ', language: 'pt' });
    const before = leftovers().length;
    expect(await transcribe(audio(), 'audio/webm;codecs=opus', 'What is a\nwrite-ahead log?')).toEqual({ text: 'O banco escreve no log primeiro.', language: 'pt' });
    const c = call();
    expect(c.file).toEndWith('answer.webm');
    expect(c.file.startsWith(VAULT)).toBe(false);                                  // never inside the Vault
    expect(c.bytes).toBe(4000);
    expect(c.hint).toBe('What is a write-ahead log?');
    expect(existsSync(c.file)).toBe(false);
    expect(leftovers().length).toBe(before);
  });
  test('the transcriber runs offline and never sees an API key', async () => {
    say({ text: 'x', language: 'en' });
    process.env.ANTHROPIC_API_KEY ||= 'test-key';
    await transcribe(audio(), 'audio/ogg');
    expect(call()).toMatchObject({ offline: '1', apiKey: false });
  });
  test('a format it cannot name, a recording too long or almost empty, and silence are plain errors', async () => {
    say({ text: '', language: 'en' });
    expect(await failure(() => transcribe(audio(), 'video/mp4'))).toBe('error.voice_type');
    expect(await failure(() => transcribe(audio(MAX_BYTES + 1), 'audio/webm'))).toBe('error.voice_big');
    expect(await failure(() => transcribe(audio(50), 'audio/webm'))).toBe('error.voice_empty');
    expect(await failure(() => transcribe(audio(), 'audio/webm'))).toBe('error.voice_empty');     // nothing was heard
  });
  test('a transcriber that fails or prints no JSON is an error, and the recording is deleted all the same', async () => {
    const before = leftovers().length;
    expect(await failure(() => transcribe(audio(), 'audio/webm'))).toBe('error.voice_failed');      // exit code 3
    say('not json');
    expect(await failure(() => transcribe(audio(), 'audio/webm'))).toBe('error.voice_failed');
    expect(leftovers().length).toBe(before);
  });
  test('one at a time', async () => {
    say({ text: 'one', language: 'en' });
    writeFileSync(join(DIR, 'slow'), '');
    const first = transcribe(audio(), 'audio/webm');
    await Bun.sleep(50);
    expect(await failure(() => transcribe(audio(), 'audio/webm'))).toBe('error.voice_busy');
    expect((await first).text).toBe('one');
  });
  test('the microphone is offered only when a transcriber is there', async () => {
    expect(await voiceReady()).toBe(true);
    forgetVoice();
    process.env.AETHER_TRANSCRIBE = join(DIR, 'nothing-here');
    expect(await voiceReady()).toBe(false);
    expect(await failure(() => transcribe(audio(), 'audio/webm'))).toBe('error.voice_off');
    process.env.AETHER_TRANSCRIBE = FAKE; forgetVoice();
  });
});
