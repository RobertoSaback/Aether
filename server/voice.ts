// Voice: a spoken answer of Recall turned into text on this machine (docs/adr/0027). The page records, the server
// writes the recording to a temporary folder outside the Vault, runs the transcriber and deletes the folder; the user
// reads the text and may change it before sending it to be judged. Nothing of the audio is kept, and the transcriber
// runs with the Hugging Face hub offline, so the recording never leaves the machine.
//
// The transcriber is scripts/transcribe.py with the Python environment of the video-lesson skill, which already holds
// faster-whisper and its "small" model. AETHER_TRANSCRIBE names another program in its place (the tests use a stand-in):
// it receives the file and the hint and prints {"text", "language"}.
import { mkdtemp, rm, writeFile, stat } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Fail } from './i18n.ts';

const PYTHON = join(process.env.VIDEO_LESSON_VENV || join(homedir(), '.cache', 'video-lesson', 'venv'), 'bin', 'python');
const SCRIPT = join(import.meta.dir, '..', 'scripts', 'transcribe.py');
const MODEL = join(process.env.HF_HOME || join(homedir(), '.cache', 'huggingface'), 'hub', 'models--Systran--faster-whisper-small');
export const MAX_BYTES = 8 * 1024 * 1024;            // a few minutes of speech in Opus
const LIMIT_MS = 2 * 60 * 1000;
const TYPES: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav' };

const has = async (p: string) => { try { await stat(p); return true; } catch { return false; } };
const command = () => (process.env.AETHER_TRANSCRIBE ? [process.env.AETHER_TRANSCRIBE] : [PYTHON, SCRIPT]);

// Whether a spoken answer can be turned into text here: the program, and for the real one its Python package, its
// model already downloaded and ffmpeg, which decodes the recording. Checked once; a restart checks again.
let ready: Promise<boolean> | null = null;
export function voiceReady(): Promise<boolean> {
  ready ??= (async () => {
    if (process.env.AETHER_TRANSCRIBE) return has(process.env.AETHER_TRANSCRIBE);
    if (!(await has(PYTHON)) || !(await has(MODEL)) || !Bun.which('ffmpeg')) return false;
    try { return (await Bun.spawn([PYTHON, '-c', 'import faster_whisper'], { stdout: 'ignore', stderr: 'ignore' }).exited) === 0; } catch { return false; }
  })();
  return ready;
}
export const forgetVoice = () => { ready = null; };      // for the tests

// One at a time: the model takes most of the processor while it works.
let busy = false;
export async function transcribe(audio: ArrayBuffer, type: string, hint = ''): Promise<{ text: string; language: string }> {
  const ext = TYPES[String(type).split(';')[0].trim().toLowerCase()];
  if (!ext) throw new Fail('error.voice_type');
  if (audio.byteLength > MAX_BYTES) throw new Fail('error.voice_big');
  if (audio.byteLength < 200) throw new Fail('error.voice_empty');
  if (!(await voiceReady())) throw new Fail('error.voice_off');
  if (busy) throw new Fail('error.voice_busy');
  busy = true;
  const dir = await mkdtemp(join(tmpdir(), 'aether-voice-'));
  try {
    const file = join(dir, `answer.${ext}`);
    await writeFile(file, new Uint8Array(audio), { mode: 0o600 });
    const env: Record<string, string | undefined> = { ...process.env, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' };
    delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
    const proc = Bun.spawn([...command(), file, String(hint).replace(/\s+/g, ' ').slice(0, 300)], { cwd: dir, env, stdout: 'pipe', stderr: 'pipe' });
    const timer = setTimeout(() => { try { proc.kill(); } catch {} }, LIMIT_MS);
    const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    clearTimeout(timer);
    if (code !== 0) throw new Fail('error.voice_failed');
    let data: any;
    try { data = JSON.parse(out.trim().split('\n').pop() || ''); } catch { throw new Fail('error.voice_failed'); }
    const text = String(data?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 4000);
    if (!text) throw new Fail('error.voice_empty');
    return { text, language: String(data?.language ?? '').slice(0, 5) };
  } finally {
    busy = false;
    await rm(dir, { recursive: true, force: true });
  }
}
