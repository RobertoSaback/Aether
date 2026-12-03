// Aether's local server: serves the pages (app/) and the vault API. It only listens on 127.0.0.1. See docs/API.md.
import { watch } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { VAULT, state, createNote, split, titleOf } from './vault.ts';
import { conversation, newConversation, ask, job, turns, series, judge, jsonFromReply, MODELS } from './agent.ts';
import { recall, nextBatch, buildPrompt, checkPrompt, readDrafts, applyChecks, keepDrafts, question, judgePrompt, keepAttempt, contestable, keepContest, keepBlank, changeQuestion, forPage, WHO } from './recall.ts';
import { makeVideo, cardFile, videoReady } from './video.ts';
import { preferences, savePreferences, FIELDS } from './preferences.ts';
import { skills, createSkill, changeSkill, uses, forRoutine } from './skills.ts';
import { panel as openingsPanel, saveResume, release, readBoards, changeTag, wishes, researchPrompt, saveResearch, addWatch, changeWatch, removeWatch, changeOpening, apply, markViewed, postingAt } from './openings.ts';
import { connections, refresh as refreshConnections } from './connections.ts';
import { panel, changeRoutine, runRoutine, running, decideProposal, notices, schedule } from './routines.ts';
import { processes, process_, createProcess, changeProcess, deleteProcess, processByLink, postingPrompt, processFromPosting, agenda, dossierPrompt, DEFAULT_STEPS, OUTCOMES, MODES } from './career.ts';
import { planner, addTask, changeTask, addBlock, changeBlock, removeBlock, addFocus, addGoal, planPrompt, receivePlan, decidePlan, plannerContext } from './planner.ts';
import { weather } from './weather.ts';
import { language, setLanguage, say, Fail } from './i18n.ts';
import { one } from './cards.ts';
import { voiceReady, transcribe, MAX_BYTES } from './voice.ts';
import { requestCorrection, correctionFile, typicalCost, lessonSkill, resumeCorrections } from './correction.ts';
import { kickVariants } from './variant.ts';
import { watching, Changed, load } from './files.ts';
import { search } from './search.ts';
import { tracks, track, createTrack, changeTrack, removeTrack, breakdownPrompt, receiveBreakdown, pathPrompt, receivePath, resourcesPrompt, receiveResources, cardOf, lessonPrompt, lessonFile, lessonScope, coverPrompt, coverFile, skillState, jobs, linkTrack } from './learn.ts';

const PORT = Number(process.env.AETHER_PORT || 8731);
const APP = join(import.meta.dir, '..', 'app');

try { if (!(await stat(VAULT)).isDirectory()) throw 0; }
catch { console.error(`Vault not found at ${VAULT}. Create the folder or set AETHER_VAULT.`); process.exit(1); }

/* ---- tell the page when the vault changes (for example, a note edited in Obsidian) ---- */
const listeners = new Set<ReadableStreamDefaultController>();
const enc = new TextEncoder();
let wait: Timer | null = null;
const tell = (text: string) => { for (const c of listeners) { try { c.enqueue(enc.encode(text)); } catch { listeners.delete(c); } } };
watch(VAULT, { recursive: true }, (_ev, name) => {
  if (name && String(name).split(sep).some(p => p.startsWith('.'))) return;   // .obsidian and the like
  if (wait) clearTimeout(wait);
  wait = setTimeout(() => tell('event: changed\ndata: 1\n\n'), 250);
});
setInterval(() => tell(': alive\n\n'), 25000);

const isJson = (req: Request) => (req.headers.get('content-type') || '').includes('application/json');
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const ndjson = (s: ReadableStream) => new Response(s, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });

// Only the page itself may talk to the API: this blocks other sites and DNS rebinding.
function local(req: Request): boolean {
  const host = (req.headers.get('host') || '').replace(/:\d+$/, '');
  if (host !== 'localhost' && host !== '127.0.0.1') return false;
  const origin = req.headers.get('origin');
  if (origin) { try { const h = new URL(origin).hostname; if (h !== 'localhost' && h !== '127.0.0.1') return false; } catch { return false; } }
  return true;
}

async function api(req: Request, url: URL): Promise<Response> {
  const lang = await language();
  const path = url.pathname, method = req.method;
  const body = async (): Promise<any> => { if (!isJson(req)) throw new Fail('error.json'); try { return await req.json(); } catch { throw new Fail('error.json'); } };
  const missing = (key: string) => json({ error: say(lang, new Fail(key)) }, 404);
  const id = (s: string) => decodeURIComponent(s);
  let m: RegExpMatchArray | null;

  // vault and home screen
  if (path === '/api/state' && method === 'GET') return json({ ...(await state()), agenda: await agenda(), skills: (await skills()).slice(0, 3).map(s => ({ id: s.id, name: s.name, verbs: s.verbs, uses: s.uses, notes: s.notes })) });
  if (path === '/api/notes' && method === 'POST') { const d = await body(); const created = await createNote(String(d.title ?? ''), String(d.text ?? '')); return json({ created, state: await state() }, 201); }
  if (path === '/api/note' && method === 'GET') {
    // the text of one note, for reading on the home screen: a Markdown file inside the vault, never a hidden one
    const rel = url.searchParams.get('id') || '', file = normalize(join(VAULT, rel));
    const ok = rel.toLowerCase().endsWith('.md') && file.startsWith(VAULT + sep) && !rel.split('/').some(p => p.startsWith('.'));
    const raw = ok ? await load(file).catch(() => null) : null;
    if (raw === null) return missing('error.not_found');
    const { meta, body } = split(raw);
    return json({ id: rel, title: titleOf(meta, body, file), text: body.slice(0, 200000) });
  }
  if (path === '/api/search' && method === 'GET') return json({ results: await search(url.searchParams.get('q') || '', Number(url.searchParams.get('limit')) || 8) });
  if (path === '/api/notices' && method === 'GET') return json(await notices());
  if (path === '/api/settings' && method === 'GET') return json({ lang });
  if (path === '/api/settings' && method === 'PUT') return json({ lang: await setLanguage((await body()).lang) });
  if (path === '/api/events' && method === 'GET') {
    let ctrl: ReadableStreamDefaultController;
    const s = new ReadableStream({ start(c) { ctrl = c; listeners.add(c); c.enqueue(enc.encode(': connected\n\n')); }, cancel() { listeners.delete(ctrl); } });
    return new Response(s, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
  }

  // chat
  // voice: whether a spoken message can be turned into text here, so the chat shows its microphone
  if (path === '/api/conversation' && method === 'GET') return json({ ...(await conversation()), voice: await voiceReady() });
  // A spoken message for the chat: turned into text on this machine and handed back to the box, where the user reads
  // it before sending. The recording is not kept (docs/adr/0027).
  if (path === '/api/voice/transcribe' && method === 'POST') {
    if (Number(req.headers.get('content-length') || 0) > MAX_BYTES) throw new Fail('error.voice_big');
    return json(await transcribe(await req.arrayBuffer(), req.headers.get('content-type') || '', 'Aether, Obsidian, vault, notes, interviews, planner.'));
  }
  if (path === '/api/conversation/new' && method === 'POST') { await newConversation(); return json(await conversation()); }
  if (path === '/api/chat' && method === 'POST') {
    const d = await body();
    if (!String(d.text ?? '').trim()) throw new Fail('error.empty_message');
    const context = d.planner ? await plannerContext(d.planner.day) : '';
    return ndjson(ask(String(d.text).slice(0, 8000), String(d.model ?? ''), req.signal, context));
  }

  // interviews
  if (path === '/api/processes' && method === 'GET') return json({ processes: await processes(), defaults: DEFAULT_STEPS, outcomes: OUTCOMES, modes: MODES });
  if (path === '/api/processes' && method === 'POST') return json(await createProcess(await body()), 201);
  // The link of a posting becomes a Process. A posting on a known board is read from the board, at once; any other page
  // is read by the agent, read-only, and the server makes the Process from the data it returns. "track": the Track of
  // Learn the link came from, which then becomes the Track of this Process.
  if (path === '/api/processes/link' && method === 'POST') {
    const d = await body(), link = String(d.link ?? '').trim().slice(0, 300);
    if (!/^https?:\/\/\S+$/.test(link)) throw new Fail('error.posting_link');
    const had = await processByLink(link);
    if (had) throw new Fail('error.posting_dup', { name: [had.company, had.role].filter(Boolean).join(' · ') });
    const make = async (data: any) => { const p = await processFromPosting(link, data); if (d.track) await linkTrack(String(d.track), p.id); return p; };
    const known = await postingAt(link);
    if (known) return json({ process: await make(known) }, 201);
    return ndjson(job(() => postingPrompt(link), req.signal, { readOnly: true, kind: 'posting', about: new URL(link).hostname.replace(/^www\./, ''), after: async r => ({ process: (await make(jsonFromReply(r))).id }) }));
  }
  if ((m = path.match(/^\/api\/processes\/([^/]+)(\/dossier)?$/))) {
    if (!m[2] && method === 'GET') { const p = await process_(id(m[1])); return p ? json(p) : missing('error.process_missing'); }
    if (!m[2] && method === 'PATCH') return json(await changeProcess(id(m[1]), await body()));
    if (!m[2] && method === 'DELETE') { await deleteProcess(id(m[1])); await release(id(m[1])); return json({ deleted: id(m[1]) }); }
    if (m[2] && method === 'POST') {
      const p = await process_(id(m[1]));
      return p ? ndjson(job(async l => dossierPrompt(p, l, (await forRoutine('dossier'))?.instructions, await wishes(p.company)), req.signal, { kind: 'dossier', about: p.company })) : missing('error.process_missing');
    }
  }

  // openings: the Watches and what their boards list
  if (path === '/api/openings' && method === 'GET') return json(await openingsPanel());
  if (path === '/api/openings/resume' && method === 'PUT') { const reset = await saveResume(await body()); return json({ reset, ...(await openingsPanel()) }); }
  if (path === '/api/openings/viewed' && method === 'POST') { await markViewed(); return json(await openingsPanel()); }
  if (path === '/api/openings/watches' && method === 'POST') { await addWatch(await body()); return json(await openingsPanel(), 201); }
  if ((m = path.match(/^\/api\/openings\/tags\/([^/]+)$/)) && method === 'PUT') { await changeTag(id(m[1]), await body()); return json(await openingsPanel()); }
  if ((m = path.match(/^\/api\/openings\/watches\/([^/]+)\/read$/)) && method === 'POST') { const r = await readBoards([id(m[1])]); return json({ ...r, ...(await openingsPanel()) }); }
  if ((m = path.match(/^\/api\/openings\/watches\/([^/]+)\/research$/)) && method === 'POST') {
    const company = id(m[1]);
    const first = await researchPrompt(company, 'en');           // an unknown company is refused before the job starts
    return ndjson(job(async l => (first && researchPrompt(company, l, (await forRoutine('dossier'))?.instructions)), req.signal, { readOnly: true, kind: 'research', about: company, after: async r => { await saveResearch(company, r); } }));
  }
  if ((m = path.match(/^\/api\/openings\/watches\/([^/]+)$/))) {
    if (method === 'PATCH') { await changeWatch(id(m[1]), await body()); return json(await openingsPanel()); }
    if (method === 'DELETE') { await removeWatch(id(m[1])); return json(await openingsPanel()); }
  }
  if ((m = path.match(/^\/api\/openings\/([^/]+)\/([^/]+)(\/apply)?$/))) {
    if (!m[3] && method === 'PATCH') { await changeOpening(id(m[1]), id(m[2]), await body()); return json(await openingsPanel()); }
    if (m[3] && method === 'POST') return json({ process: await apply(id(m[1]), id(m[2])), ...(await openingsPanel()) }, 201);
  }

  // learn: Tracks of Cards, and the Lesson of a Card
  if (path === '/api/learn' && method === 'GET') return json({ tracks: await tracks(), jobs: await jobs(), skills: await skillState(), models: MODELS });
  if (path === '/api/learn/tracks' && method === 'POST') return json(await createTrack(await body()), 201);
  if ((m = path.match(/^\/api\/learn\/tracks\/([^/]+)$/))) {
    if (method === 'PATCH') return json(await changeTrack(id(m[1]), await body()));
    if (method === 'DELETE') { await removeTrack(id(m[1])); return json({ tracks: await tracks(), jobs: await jobs() }); }
  }
  if ((m = path.match(/^\/api\/learn\/tracks\/([^/]+)\/breakdown$/)) && method === 'POST') {
    const tid = id(m[1]), tr = await track(tid), d = await body();
    return tr ? ndjson(job(l => breakdownPrompt(tr, l, String(d.source ?? '')), req.signal, { readOnly: true, kind: 'breakdown', about: tr.title, after: async r => receiveBreakdown(tid, jsonFromReply(r)) })) : missing('error.track_missing');
  }
  // the Path and the Resources of a Track made before them: read-only jobs, the server writes (docs/adr/0028)
  if ((m = path.match(/^\/api\/learn\/tracks\/([^/]+)\/(path|resources)$/)) && method === 'POST') {
    const tid = id(m[1]), tr = await track(tid);
    if (!tr) return missing('error.track_missing');
    if (!tr.total) return json({ error: say(lang, new Fail('error.learn_empty')) }, 400);
    return m[2] === 'path'
      ? ndjson(job(pathPrompt(tr), req.signal, { readOnly: true, kind: 'path', about: tr.title, after: async r => receivePath(tid, jsonFromReply(r)) }))
      : ndjson(job(resourcesPrompt(tr), req.signal, { readOnly: true, kind: 'resources', about: tr.title, after: async r => receiveResources(tid, jsonFromReply(r)) }));
  }
  // A file of a Card's folder, by one of four names: the Lesson and the video page link to each other and to the film
  // with plain relative addresses. The two pages are documents the agent wrote: sandboxed, as below (docs/adr/0020).
  if ((m = path.match(/^\/api\/learn\/tracks\/([^/]+)\/cards\/([^/]+)\/(lesson\.html|video\.html|video\.mp4|poster\.jpg)$/)) && method === 'GET') {
    const tr = await track(id(m[1])), card = tr && cardOf(tr, id(m[2])), f = card ? await cardFile(tr!.id, card.id, m[3]) : null;
    if (!f) return missing(m[3].startsWith('video') || m[3] === 'poster.jpg' ? 'error.video_missing' : 'error.lesson_missing');
    const head: Record<string, string> = { 'content-type': f.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    if (f.type.startsWith('text/html')) head['content-security-policy'] = 'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals';
    const whole = Bun.file(f.path), size = whole.size, range = (req.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/);
    if (!range || (!range[1] && !range[2])) return new Response(whole, { headers: { ...head, 'accept-ranges': 'bytes' } });
    // a film is asked for in pieces, so that it can be played from any point
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2])), end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    return new Response(whole.slice(start, end + 1), { status: 206, headers: { ...head, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
  }
  // The video of a Card: several turns of the agent, writing only in the Card's folder, with the skill's programs run by
  // the server between them (docs/adr/0024).
  if ((m = path.match(/^\/api\/learn\/tracks\/([^/]+)\/cards\/([^/]+)\/video$/)) && method === 'POST') {
    const tr = await track(id(m[1])), card = tr && cardOf(tr, id(m[2]));
    if (!tr || !card) return missing(tr ? 'error.card_missing' : 'error.track_missing');
    const d = await body();
    return ndjson(turns(req.signal, { only: lessonScope(tr.id, card.id), model: String(d.model ?? ''), limitMs: 25 * 60 * 1000, kind: 'video', about: card.title }, (tell, send) => makeVideo(tr, card, { fresh: !!d.fresh }, tell, send, req.signal)));
  }
  // The Cover of a Card: a drawing the agent writes as one SVG file in the Card's folder, by the "anatomy" skill. The
  // page shows it as an image; opened on its own it is sandboxed and may load nothing.
  if ((m = path.match(/^\/api\/learn\/tracks\/([^/]+)\/cards\/([^/]+)\/cover$/))) {
    const tr = await track(id(m[1])), card = tr && cardOf(tr, id(m[2]));
    if (!tr || !card) return missing(tr ? 'error.card_missing' : 'error.track_missing');
    if (method === 'GET') {
      const svg = await coverFile(tr.id, card.id, url.searchParams.get('accent') || '');
      return svg ? new Response(svg, { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'", 'x-content-type-options': 'nosniff' } }) : missing('error.cover_missing');
    }
    if (method === 'POST') {
      const d = await body();
      return ndjson(job(() => coverPrompt(tr, card), req.signal, { only: lessonScope(tr.id, card.id), model: String(d.model ?? ''), limitMs: 20 * 60 * 1000, kind: 'cover', about: card.title }));
    }
  }
  if ((m = path.match(/^\/api\/learn\/tracks\/([^/]+)\/cards\/([^/]+)\/lesson$/))) {
    const tr = await track(id(m[1])), card = tr && cardOf(tr, id(m[2]));
    if (!tr || !card) return missing(tr ? 'error.card_missing' : 'error.track_missing');
    if (method === 'GET') {
      // What the agent wrote is shown as a document of its own, with no way back into Aether: the sandbox gives it an
      // origin of its own, so a script in it cannot call this API (docs/adr/0020).
      const file = await lessonFile(tr.id, card.id);
      return file ? new Response(Bun.file(file), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': 'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals', 'x-content-type-options': 'nosniff' } }) : missing('error.lesson_missing');
    }
    if (method === 'POST') {
      const d = await body();
      // the Lesson is the one job that writes a file that is not a note: only inside the folder of this Card
      return ndjson(job(l => lessonPrompt(tr, card, l), req.signal, { only: lessonScope(tr.id, card.id), model: String(d.model ?? ''), limitMs: 20 * 60 * 1000, kind: 'lesson', about: card.title }));
    }
  }

  // Recall (docs/adr/0026): the Questions are written in batches by two read-only runs, one writing and one checking;
  // each Attempt is judged by a run with no tool, in a lane of its own, and the server computes the Score and the schedule.
  if (path === '/api/learn/recall' && method === 'GET') return json({ ...(await recall(url.searchParams.get('track') || '')), voice: await voiceReady(), video: await videoReady(), correcting: { skill: await lessonSkill(), typical: await typicalCost() } });
  // The Correction of a Question: asked for here, written by the queue when the agent is free, shown sandboxed like a Lesson.
  if ((m = path.match(/^\/api\/learn\/recall\/([^/]+)\/(q-[a-z0-9]+)\/correction$/))) {
    const tid = id(m[1]), qid = m[2];
    if (method === 'POST') return json(await requestCorrection(tid, qid));
    if (method === 'GET') {
      const file = await correctionFile(tid, qid);
      return file ? new Response(Bun.file(file), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': 'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals', 'x-content-type-options': 'nosniff' } }) : missing('error.correction_missing');
    }
  }
  // A spoken answer, as the browser recorded it: turned into text on this machine and handed back for the user to read
  // before it is judged; the recording is not kept (docs/adr/0027). The Question is the hint for its technical words.
  if ((m = path.match(/^\/api\/learn\/recall\/([^/]+)\/(q-[a-z0-9]+)\/transcribe$/)) && method === 'POST') {
    if (Number(req.headers.get('content-length') || 0) > MAX_BYTES) throw new Fail('error.voice_big');
    const q = await question(id(m[1]), m[2]);
    if (!q) return missing('error.question_missing');
    return json(await transcribe(await req.arrayBuffer(), req.headers.get('content-type') || '', q.question));
  }
  if (path === '/api/learn/recall/build' && method === 'POST') {
    const only = String((await body()).track ?? ''), batch = await nextBatch(only);
    if (!batch.length) throw new Fail('error.recall_nothing');
    return ndjson(series(req.signal, { kind: 'questions', about: batch[0].t.title }, async (ask, send) => {
      send({ type: 'phase', key: 'write', n: 1, of: 2, cards: batch.length });
      const drafts = readDrafts(jsonFromReply(await ask(buildPrompt(batch), WHO.write)), new Set(batch.map(b => b.c.id)));
      if (!drafts.length) throw new Fail('error.recall_none');
      send({ type: 'phase', key: 'check', n: 2, of: 2, cards: batch.length });
      const checked = applyChecks(drafts, jsonFromReply(await ask(checkPrompt(drafts), WHO.check)));
      const added = await keepDrafts(checked, new Map(batch.map(b => [b.c.id, b.t.id])));
      return { added, left: (await recall(only)).pending.length };
    }));
  }
  if ((m = path.match(/^\/api\/learn\/recall\/([^/]+)\/(q-[a-z0-9]+)(?:\/(attempt|contest))?$/))) {
    const tid = id(m[1]), qid = m[2];
    if (!m[3] && method === 'GET') { const q = await question(tid, qid); return q ? json(forPage(q)) : missing('error.question_missing'); }
    if (!m[3] && method === 'PATCH') return json(forPage(await changeQuestion(tid, qid, await body())));
    if (m[3] === 'attempt' && method === 'POST') {
      const d = await body();
      if (d.blank) return json(await keepBlank(tid, qid));
      const answer = String(d.answer ?? '').replace(/\r/g, '').trim().slice(0, 4000);
      if (!answer) throw new Fail('error.empty_answer');
      const q = await question(tid, qid);
      if (!q) return missing('error.question_missing');
      if (q.state === 'reported') throw new Fail('error.question_reported');
      return ndjson(judge(judgePrompt(q, answer), req.signal, { kind: 'grade', model: WHO.judge, after: async r => recovered(await keepAttempt(tid, qid, answer, jsonFromReply(r))) }));
    }
    if (m[3] === 'contest' && method === 'POST') {
      const reason = one((await body()).reason).slice(0, 600);
      if (!reason) throw new Fail('error.contest_reason');
      const { q, answer, previous } = await contestable(tid, qid);
      return ndjson(judge(judgePrompt(q, answer, { previous, reason }), req.signal, { kind: 'grade', model: WHO.judge, after: async r => recovered(await keepContest(tid, qid, jsonFromReply(r))) }));
    }
  }

  // preferences
  if (path === '/api/preferences' && method === 'GET') return json({ values: await preferences(), fields: FIELDS });
  if (path === '/api/preferences' && method === 'PUT') return json({ values: await savePreferences(await body()), fields: FIELDS });

  // planner
  if (path === '/api/planner' && method === 'GET') return json(await planner(url.searchParams.get('day')));
  if (path === '/api/planner/weather' && method === 'GET') return json(await weather({ lat: url.searchParams.get('lat'), lon: url.searchParams.get('lon'), city: url.searchParams.get('city') }));
  if (path.startsWith('/api/planner/') && method !== 'GET') {
    const d = method === 'DELETE' ? {} : await body(), back = async (status = 200) => json(await planner(url.searchParams.get('day')), status);
    if (path === '/api/planner/tasks' && method === 'POST') { await addTask(d); return back(201); }
    if (path === '/api/planner/tasks' && method === 'PATCH') { await changeTask(d); return back(); }
    if (path === '/api/planner/blocks' && method === 'POST') { await addBlock(d); return back(201); }
    if ((m = path.match(/^\/api\/planner\/blocks\/([^/]+)$/)) && method === 'PATCH') { await changeBlock(id(m[1]), d); return back(); }
    if ((m = path.match(/^\/api\/planner\/blocks\/([^/]+)$/)) && method === 'DELETE') { await removeBlock(id(m[1])); return back(); }
    if (path === '/api/planner/focus' && method === 'POST') { await addFocus(d); return back(201); }
    if (path === '/api/planner/goals' && method === 'POST') { await addGoal(d); return back(201); }
    if (path === '/api/planner/plan' && method === 'POST') { const day = url.searchParams.get('day'); return ndjson(job(l => planPrompt(day, d, l), req.signal, { readOnly: true, kind: 'plan', about: day || '', after: async r => receivePlan(day, jsonFromReply(r)) })); }
    if ((m = path.match(/^\/api\/planner\/plan\/([a-z]+)$/)) && method === 'POST') { await decidePlan(m[1], d, url.searchParams.get('day')); return back(); }
  }

  // routines and proposals
  if (path === '/api/routines' && method === 'GET') return json(await panel());
  if ((m = path.match(/^\/api\/routines\/([a-z]+)(\/run)?$/))) {
    if (!m[2] && method === 'PATCH') { await changeRoutine(m[1], await body()); return json(await panel()); }
    if (m[2] && method === 'POST') {
      if (running) return json({ error: say(lang, new Fail('error.routine_running')) }, 409);
      // Runs in the background; the page follows it through the vault-changed event.
      runRoutine(m[1]).then(ok => { if (!ok) console.error('routine did not start: agent busy'); }).catch(e => console.error('routine:', e));
      await new Promise(r => setTimeout(r, 150));
      return json(await panel(), 202);
    }
  }
  if ((m = path.match(/^\/api\/proposals\/([^/]+)$/)) && method === 'POST') { await decideProposal(id(m[1]), String((await body()).action || '')); return json(await panel()); }

  // skills
  if (path === '/api/skills' && method === 'GET') return json({ skills: await skills(), connections: await connections(), uses: (await uses()).slice(0, 30), routines: (await panel()).routines });
  if (path === '/api/connections/check' && method === 'POST') { await refreshConnections({ wait: true, force: true }); return json({ connections: await connections() }); }
  if (path === '/api/skills' && method === 'POST') return json({ id: await createSkill(await body()) }, 201);
  if ((m = path.match(/^\/api\/skills\/([^/]+)$/)) && method === 'PUT') { await changeSkill(id(m[1]), await body()); return json({ ok: true }); }

  return missing('error.not_found');
}

// A miss recovered asks for a Variant: the queue writes it when the agent is free (docs/adr/0026).
const recovered = <T extends { variant?: string }>(out: T): T => { if (out.variant === 'wanted') kickVariants().catch(e => console.error('variants:', e)); return out; };
const SCREENS = new Set(['/', '/interviews', '/planner', '/skills', '/learn']);
Bun.serve({
  hostname: '127.0.0.1',
  port: PORT,
  idleTimeout: 0,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      if (!local(req)) return json({ error: say('en', new Fail('error.origin')) }, 403);
      try { return await watching(() => api(req, url)); }
      catch (e: any) { return json({ error: say(await language().catch(() => 'en' as const), e) }, e instanceof Changed ? 409 : e instanceof Fail && e.key === 'error.json' && !isJson(req) ? 415 : 400); }
    }
    // Routines now live inside the Planner; the Opportunities and Travel screens are gone (docs/adr/0011, 0025)
    if (/^\/opportunities(\.html)?$/.test(url.pathname)) return Response.redirect('/interviews', 302);
    if (/^\/travel(\.html)?$/.test(url.pathname)) return Response.redirect('/', 302);
    if (/^\/routines(\.html)?$/.test(url.pathname)) return Response.redirect('/planner?routines=1', 302);
    // one page for every screen: the router in the page (app/assets/router.js) shows the one the address asks for
    if (SCREENS.has(url.pathname)) return new Response(Bun.file(join(APP, 'index.html')), { headers: { 'cache-control': 'no-cache' } });
    let path: string;
    try { path = decodeURIComponent(url.pathname); } catch { return new Response('Not found.', { status: 404 }); }
    if (path.endsWith('/')) path += 'index.html';
    else if (!/\.[a-z0-9]+$/i.test(path)) path += '.html';
    const target = normalize(join(APP, path));
    if (!target.startsWith(APP + sep)) return new Response('Not found.', { status: 404 });
    const file = Bun.file(target);
    if (!(await file.exists())) return new Response('Not found.', { status: 404 });
    return new Response(file, { headers: { 'cache-control': 'no-cache' } });
  },
});
refreshConnections();                                  // ask the CLI which connectors the account has, in the background
schedule();
// a Correction asked for before a restart is written now
resumeCorrections().catch(e => console.error('corrections:', e));
kickVariants().catch(e => console.error('variants:', e));
console.log(`Aether at http://localhost:${PORT}  ·  vault: ${VAULT}`);
