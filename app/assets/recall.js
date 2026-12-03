// Aether — Recall, a mode of the Learn screen: Questions about the Cards the user studied, answered in their own words,
// judged against a Model answer and brought back at growing intervals (docs/adr/0026). The server writes the Questions
// (with the agent), judges each Attempt (with the agent, in a lane of its own) and keeps the schedule; this module
// shows one Question at a time, the Score and the Feedback after it, the queue of the session and the scoreboard.
import { esc, api, readStream } from './common.js';
import { t, tn, cost } from './i18n.js';
import { refreshMenu } from './menu.js';

let stage = null, hooks = {};
const $ = s => stage.querySelector(s);
const enc = encodeURIComponent;
const AGAIN = 50, PASS = 70;

// the session: the Questions of today in order, where it is, and how each went
let R = null;     // { track, data, order, at, results, phase, line, out, err, build, contesting, fixing, rec, transcribing, reading }

export function initRecall(root, o) {
  stage = root; hooks = o;
  $('#r-back').addEventListener('click', close);
  $('#r-all').addEventListener('click', toggleAll);
  $('#recall').addEventListener('click', onClick);
  $('#recall').addEventListener('input', e => { if (R && e.target.id === 'r-answer') R.answer = e.target.value; });
  $('#recall').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'r-answer') { e.preventDefault(); send(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'r-reason') { e.preventDefault(); contest(); }
  });
}
export const recalling = () => !!R;

// Opens Recall on one Track, or on every Track switched on (track: null).
export async function openRecall(track) {
  R = { track: track || '', data: null, lines: new Map(), order: [], at: 0, results: [], tries: {}, phase: 'loading', line: null, out: null, err: '', build: null, contesting: false, fixing: null };
  stage.classList.add('recalling');
  draw();
  await load();
}
function close() {
  if (R && (R.phase === 'judging' || R.phase === 'building') && !confirm(t('rc.leave.busy'))) return;
  dropMic();
  clearTimeout(poll);
  R = null; stage.classList.remove('recalling');
  draw();
  hooks.onClose?.();
}

async function load(keepSession = false) {
  try {
    R.data = await api('learn/recall' + (R.track ? '?track=' + enc(R.track) : ''));
    watchCorrections();
    for (const q of R.data.queue) R.lines.set(q.id, q);       // a Question answered today leaves the queue; the session keeps it
    R.err = '';
    if (!keepSession) {
      R.order = R.data.queue.map(q => q.id); R.at = 0; R.results = []; R.tries = {};
      R.phase = R.order.length ? 'ask' : R.data.pending.length ? 'build' : 'empty';
    }
  } catch (e) { R.err = e.message; R.phase = 'error'; }
  draw();
}
const lineOf = id => R.lines.get(id) || null;

/* ---------------- writing the Questions of the Cards that have none ---------------- */
async function build() {
  if (!R || R.phase === 'building') return;
  R.phase = 'building'; R.build = { key: 'write', cards: 0 }; R.err = ''; draw();
  let added = 0, error = '', spent = 0;
  try {
    const r = await fetch('/api/learn/recall/build', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ track: R.track }) });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'phase') { R.build = { key: ev.key, cards: ev.cards }; draw(); }
      else if (ev.type === 'error') error = ev.text;
      else if (ev.type === 'done') { added = ev.added || 0; spent = ev.cost || 0; }
    });
  } catch (e) { error = e.message || t('err.server'); }
  if (!R) return;
  R.built = error ? { error } : { added, cost: spent };
  await load();
  hooks.onChange?.();
}

/* ---------------- one Attempt ---------------- */
async function send() {
  const box = $('#r-answer'), answer = box?.value.trim();
  if (!R || R.phase !== 'ask' || R.rec || R.transcribing || !answer) { box?.focus(); return; }
  R.answer = answer; R.phase = 'judging'; R.err = ''; draw();
  const out = await judged(`learn/recall/${enc(R.line.track)}/${enc(R.line.id)}/attempt`, { answer });
  if (!R) return;
  if (out.error) { R.phase = 'ask'; R.err = out.error; draw(); $('#r-answer').value = answer; return; }
  flip(out);
}
async function blank() {
  if (!R || R.phase !== 'ask' || R.rec || R.transcribing) return;
  R.answer = ''; R.phase = 'judging'; draw();
  try { flip(await api(`learn/recall/${enc(R.line.track)}/${enc(R.line.id)}/attempt`, 'POST', { blank: true })); }
  catch (e) { R.phase = 'ask'; R.err = e.message; draw(); }
}
// a judged Attempt arrives as a stream: its last event carries the outcome
async function judged(path, body) {
  let out = null, error = '';
  try {
    const r = await fetch('/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => { if (ev.type === 'error') error = ev.text; else if (ev.type === 'done') out = ev; });
  } catch (e) { error = e.message || t('err.server'); }
  return error || !out ? { error: error || t('err.server') } : out;
}
function flip(out) {
  R.out = out; R.phase = 'flipped'; R.contesting = false;
  R.results.push({ id: R.line.id, score: out.score, at: R.at });
  // missed badly: it comes back at the end of this session, once
  const n = (R.tries[R.line.id] || 0) + 1; R.tries[R.line.id] = n;
  if (out.score < AGAIN && n < 2) R.order.push(R.line.id);
  draw();
  $('#r-next')?.focus();
}
function nextQuestion() {
  if (!R) return;
  R.at++; R.out = null; R.err = ''; R.answer = '';
  R.phase = R.at < R.order.length ? 'ask' : 'done';
  if (R.phase === 'done') load(true);      // the scoreboard, with today's answers in it
  draw();
}
async function contest() {
  const reason = $('#r-reason')?.value.trim();
  if (!reason) { $('#r-reason')?.focus(); return; }
  R.phase = 'judging'; draw();
  const out = await judged(`learn/recall/${enc(R.line.track)}/${enc(R.line.id)}/contest`, { reason });
  if (!R) return;
  if (out.error) { R.phase = 'flipped'; R.err = out.error; draw(); return; }
  R.results[R.results.length - 1].score = out.score;
  R.out = out; R.phase = 'flipped'; R.contesting = false; draw();
}
async function report() {
  if (!confirm(t('rc.report.ask'))) return;
  try { await api(`learn/recall/${enc(R.line.track)}/${enc(R.line.id)}`, 'PATCH', { report: true }); R.data.reported.push(R.line); nextQuestion(); }
  catch (e) { R.err = e.message; draw(); }
}

/* ---------------- a spoken answer: recorded here, turned into text on this machine (docs/adr/0027) ---------------- */
// The text lands in the box, after what was typed, for the user to read and change before it is judged.
const MAX_SECONDS = 180;
async function mic() {
  if (!R || R.phase !== 'ask' || R.rec || R.transcribing) return;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { R.err = t(e?.name === 'NotFoundError' ? 'rc.mic.none' : 'rc.mic.denied'); draw(); return; }
  if (!R || R.phase !== 'ask') { stream.getTracks().forEach(x => x.stop()); return; }
  const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(x => window.MediaRecorder?.isTypeSupported?.(x)) || '';
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined), chunks = [], line = R.line;
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => { const blob = new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' }); dropMic(); heard(blob, line); };
  R.rec = { rec, stream, start: Date.now(), tick: setInterval(paintMic, 500), cut: setTimeout(stopMic, MAX_SECONDS * 1000) };
  rec.start();
  R.err = ''; draw();
}
function stopMic() { if (R?.rec && R.rec.rec.state !== 'inactive') R.rec.rec.stop(); }
// lets go of the microphone; a recording stopped this way is thrown away unless its onstop already took it
function dropMic() {
  const r = R?.rec;
  if (!r) return;
  clearInterval(r.tick); clearTimeout(r.cut);
  r.stream.getTracks().forEach(x => x.stop());
  if (r.rec.state !== 'inactive') { r.rec.onstop = null; r.rec.stop(); }
  R.rec = null;
}
function paintMic() {
  const b = $('#r-mic');
  if (!b || !R?.rec) return;
  const s = Math.floor((Date.now() - R.rec.start) / 1000);
  b.textContent = `${t('rc.mic.stop')} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
async function heard(blob, line) {
  if (!R || R.line?.id !== line.id || R.phase !== 'ask') return;
  R.transcribing = true; draw();
  try {
    const r = await fetch(`/api/learn/recall/${enc(line.track)}/${enc(line.id)}/transcribe`, { method: 'POST', headers: { 'content-type': blob.type || 'audio/webm' }, body: blob });
    const out = await r.json();
    if (!r.ok) throw new Error(out.error);
    if (R && R.line?.id === line.id && R.phase === 'ask') R.answer = [(R.answer || '').trim(), out.text].filter(Boolean).join(' ');
  } catch (e) { if (R) R.err = e.message || t('err.server'); }
  if (!R) return;
  R.transcribing = false; draw();
  const box = $('#r-answer'); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
}

/* ---------------- the Correction: a teaching page about the mistake, written only when asked for ---------------- */
// It is written by a queue on the server, one at a time when the agent is free; the page asks again every few seconds
// while one is on its way, and tells the menu when one is ready.
const corrOf = (track, id) => R?.data?.corrections.find(c => c.track === track && c.id === id)?.correction || (R?.out && R.line?.id === id ? R.out.correction : null) || null;
async function askCorrection(track, id) {
  try {
    const c = await api(`learn/recall/${enc(track)}/${enc(id)}/correction`, 'POST', {});
    if (R?.out && R.line?.id === id) R.out.correction = c;
    await load(true);
  } catch (e) { if (R) { R.err = e.message; draw(); } }
}
let poll = null;
function watchCorrections() {
  clearTimeout(poll);
  const waiting = R?.data?.corrections.some(c => c.correction.state === 'queued' || c.correction.state === 'writing');
  if (waiting) poll = setTimeout(async () => {
    if (!R) return;
    const before = new Map(R.data.corrections.map(c => [c.id, c.correction.state]));
    try { R.data = { ...R.data, ...(await api('learn/recall' + (R.track ? '?track=' + enc(R.track) : ''))) }; } catch { watchCorrections(); return; }
    for (const c of R.data.corrections) if (R.out && R.line?.id === c.id) R.out.correction = c.correction;
    const changed = R.data.corrections.some(c => before.get(c.id) !== c.correction.state);
    if (changed) { refreshMenu(); drawQueue(); if (R.phase === 'flipped' && !R.contesting) drawCard(); }
    watchCorrections();
  }, 8000);
}
// the page shown sandboxed, like a Lesson: it was written by the agent and cannot reach Aether
async function read(track, id, back) {
  const line = R.lines.get(id) || R.data.corrections.find(c => c.id === id);
  R.reading = { track, id, back, question: line?.question || '', at: corrOf(track, id)?.at || '' };
  R.phase = 'reading'; draw();
  try { await api(`learn/recall/${enc(track)}/${enc(id)}`, 'PATCH', { seen: true }); const c = R.data.corrections.find(x => x.id === id); if (c) c.correction.seen = true; refreshMenu(); drawQueue(); } catch {}
}
const correctionUrl = (track, id, at) => `/api/learn/recall/${enc(track)}/${enc(id)}/correction?v=${Date.parse(at) || 0}`;

/* ---------------- a Model answer, fixed by hand ---------------- */
async function openFix(track, id) {
  try { R.fixing = await api(`learn/recall/${enc(track)}/${enc(id)}`); R.back = R.phase; R.phase = 'fix'; draw(); $('#r-model')?.focus(); }
  catch (e) { R.err = e.message; draw(); }
}
async function saveFix() {
  const model = $('#r-model').value.trim();
  try {
    await api(`learn/recall/${enc(R.fixing.track)}/${enc(R.fixing.id)}`, 'PATCH', { model });
    if (R.out && R.line?.id === R.fixing.id) R.out.model = model;
    R.phase = R.back === 'flipped' && R.out ? 'flipped' : R.back === 'ask' ? 'ask' : 'empty'; R.fixing = null;
    await load(true);
    if (R.phase === 'empty') await load();
  } catch (e) { R.err = e.message; draw(); }
}

// a Weak point put back in the queue: it starts over, due today, at the end of this session
async function revive(track, id) {
  try {
    await api(`learn/recall/${enc(track)}/${enc(id)}`, 'PATCH', { revive: true });
    const q = R.data.weak.find(x => x.id === id);
    await load(true);
    if (q && R.phase !== 'loading') { R.lines.set(q.id, { ...q, state: 'learning' }); R.order.push(q.id); if (R.phase === 'empty' || R.phase === 'done') R.phase = 'ask'; }
    draw();
  } catch (e) { R.err = e.message; draw(); }
}
async function toggleAll() {
  const tr = R?.data?.tracks.find(x => x.id === R.track);
  if (!tr) return;
  try { await api(`learn/tracks/${enc(tr.id)}`, 'PATCH', { op: 'track', recall: !tr.recall }); await load(R.phase !== 'empty' && R.phase !== 'build'); hooks.onChange?.(); }
  catch (e) { R.err = e.message; draw(); }
}

function onClick(e) {
  const at = s => e.target.closest(s);
  if (at('#r-send')) send();
  else if (at('#r-blank')) blank();
  else if (at('#r-mic')) (R.rec ? stopMic() : mic());
  else if (at('#r-next')) nextQuestion();
  else if (at('#r-build')) build();
  else if (at('#r-contest')) { R.contesting = true; draw(); $('#r-reason')?.focus(); }
  else if (at('#r-contest-go')) contest();
  else if (at('#r-contest-no')) { R.contesting = false; draw(); }
  else if (at('#r-report')) report();
  else if (at('#r-edit')) openFix(R.line.track, R.line.id);
  else if (at('#r-fix-save')) saveFix();
  else if (at('#r-fix-no')) { R.phase = R.back; R.fixing = null; draw(); }
  else if (at('#r-again')) load();
  else if (at('#r-correct')) askCorrection(R.line.track, R.line.id);
  else if (at('#r-read')) read(R.line.track, R.line.id, R.phase);
  else if (at('#r-read-back')) { R.phase = R.reading.back; R.reading = null; draw(); }
  else if (at('[data-read]')) { const [track, id] = at('[data-read]').dataset.read.split('\n'); read(track, id, R.phase); }
  else if (at('[data-retry]')) { const [track, id] = at('[data-retry]').dataset.retry.split('\n'); askCorrection(track, id); }
  else if (at('[data-fix]')) { const [track, id] = at('[data-fix]').dataset.fix.split('\n'); openFix(track, id); }
  else if (at('[data-card]')) { const n = at('[data-card]'), [track, card] = n.dataset.card.split('\n'); close(); hooks.openCard?.(track, card, n.dataset.tab || 'lesson'); }
  else if (at('[data-revive]')) revive(...at('[data-revive]').dataset.revive.split('\n'));
}

/* ---------------- drawing ---------------- */
const band = s => (s < AGAIN ? 'again' : s < PASS ? 'hard' : s < 90 ? 'good' : 'easy');
const BANDS = { again: 'rc.band.again', hard: 'rc.band.hard', good: 'rc.band.good', easy: 'rc.band.easy' };
const KINDS = { explain: 'rc.kind.explain', apply: 'rc.kind.apply', variant: 'rc.kind.variant' };
const when = plan => (plan.interval ? tn('rc.back.days', plan.interval) : t('rc.back.now'));

function draw() {
  const panel = $('#recall');
  panel.hidden = !R;
  if (!R) return;
  const tr = R.data?.tracks.find(x => x.id === R.track);
  $('#r-sub').textContent = R.track ? (tr?.title || R.track) : t('rc.scope.all');
  const all = $('#r-all');
  all.hidden = !tr; if (tr) all.innerHTML = `<i class="box${tr.recall ? ' on' : ''}"></i>${t('rc.all')}`;
  all.title = t('rc.all.tip');
  drawQueue(); drawCard(); drawScore();
}

function drawQueue() {
  const box = $('#r-queue'), d = R.data;
  if (!d) { box.innerHTML = ''; return; }
  const items = R.order.map((id, i) => {
    const q = lineOf(id), s = R.results.find(r => r.at === i)?.score;
    return `<li class="${i === R.at && R.phase !== 'done' ? 'on' : ''}${s != null ? ' ' + band(s) : ''}${q?.interview ? ' iv' : ''}"><i></i><span>${esc(q?.question || '')}</span>${s != null ? `<b>${s}</b>` : ''}</li>`;
  }).join('');
  box.innerHTML = `${d.interviews?.length ? `<div class="rinterview"><div class="lab">${t('rc.iv.title')}</div>${d.interviews.map(v => `<p><b>${esc(v.company)}</b> · ${esc(v.step)} · <em>${daysTo(v.when)}</em></p>`).join('')}<p class="small">${t('rc.iv.text')}</p></div>` : ''}<div class="lab">${t('rc.q.today')}<span>${R.order.length ? `${Math.min(R.at + (R.phase === 'flipped' ? 1 : 0), R.order.length)} / ${R.order.length}` : '0'}</span></div>
    <ol class="rlist">${items || `<li class="none">${t('rc.q.none')}</li>`}</ol>
    <div class="lab">${t('rc.q.pending')}<span>${d.pending.length}</span></div>
    ${d.pending.length ? `<p class="small">${tn('rc.q.pending.text', d.pending.length)}</p><button type="button" class="ghost" id="r-build"${R.phase === 'building' ? ' disabled' : ''}>${t(R.phase === 'building' ? 'rc.building' : 'rc.build')}</button>` : `<p class="small">${t('rc.q.pending.none')}</p>`}
    ${d.weak.length ? `<div class="lab">${t('rc.q.weak')}<span>${d.weak.length}</span></div><p class="small">${t('rc.q.weak.tip')}</p><ul class="rlist weak">${d.weak.map(q => {
      const card = `${esc(q.track)}\n${esc(q.card)}`;
      return `<li title="${esc(q.question)}"><i></i><span>${esc(q.cardTitle || q.question)}</span><a data-card="${card}" data-tab="lesson">${t('rc.weak.lesson')}</a>${d.video ? `<a data-card="${card}" data-tab="video">${t('rc.weak.video')}</a>` : ''}<a data-revive="${esc(q.track)}\n${esc(q.id)}">${t('rc.weak.back')}</a></li>`;
    }).join('')}</ul>` : ''}
    ${d.corrections?.length ? `<div class="lab">${t('rc.q.corr')}<span>${d.corrections.length}</span></div><ul class="rlist corr">${d.corrections.map(c => {
      const s = c.correction.state, key = `${esc(c.track)}\n${esc(c.id)}`;
      const attr = s === 'ready' ? `data-read="${key}"` : s === 'error' ? `data-retry="${key}" title="${esc(c.correction.error)} · ${esc(t('rc.corr.retry'))}"` : '';
      return `<li class="${s}${s === 'ready' && !c.correction.seen ? ' new' : ''}" ${attr}><i></i><span>${esc(c.question)}</span><b>${t('rc.corr.s.' + s)}</b></li>`;
    }).join('')}</ul>` : ''}
    ${d.reported.length ? `<div class="lab">${t('rc.q.reported')}<span>${d.reported.length}</span></div><ul class="rlist rep">${d.reported.map(q => `<li data-fix="${esc(q.track)}\n${esc(q.id)}" title="${esc(t('rc.q.reported.tip'))}"><i></i><span>${esc(q.question)}</span><b>✎</b></li>`).join('')}</ul>` : ''}`;
}

// "today", "tomorrow" or "in 3 days", to the day of an interview
function daysTo(when) {
  const n = Math.round((new Date(`${String(when).slice(0, 10)}T12:00:00`) - new Date(`${R.data.today}T12:00:00`)) / 864e5);
  return n <= 0 ? t('rc.iv.today') : tn('rc.iv.in', n);
}
function head(line) {
  const iv = line.interview && R.data.interviews?.find(v => v.track === line.track);
  return `<div class="rhead"><span class="kind">${t(KINDS[line.kind] || 'rc.kind.explain')}</span>${iv ? `<span class="iv">${t('rc.iv.badge', { company: esc(iv.company) })} · ${daysTo(iv.when)}</span>` : ''}<span class="where">${esc(line.trackTitle)} · ${esc(line.cardTitle)}</span><span class="count">${Math.min(R.at + 1, R.order.length)} / ${R.order.length}</span></div>`;
}

function drawCard() {
  const box = $('#r-card'), d = R.data;
  const err = R.err ? `<p class="err">${esc(R.err)}</p>` : '';
  if (R.phase === 'loading') { box.innerHTML = `<div class="rmid"><b>${t('rc.loading')}</b></div>`; return; }
  if (R.phase === 'error') { box.innerHTML = `<div class="rmid"><b>${t('rc.error')}</b>${err}<button type="button" class="ghost" id="r-again">${t('rc.again')}</button></div>`; return; }
  if (R.phase === 'building') {
    const n = R.build?.cards || 0, k = R.build?.key === 'check' ? 'rc.build.check' : 'rc.build.write';
    box.innerHTML = `<div class="rmid"><b class="blink">${t('rc.building')}</b><p>${t(k)}${n ? ' · ' + tn('rc.cards', n) : ''}</p><p class="small">${t('rc.build.wait')}</p></div>`;
    return;
  }
  if (R.phase === 'reading') {
    const r = R.reading, url = correctionUrl(r.track, r.id, r.at);
    box.innerHTML = `<div class="rhead"><span class="kind">${t('rc.corr.title')}</span><span class="where">${esc(r.question)}</span><a class="more" href="${url}" target="_blank" rel="noopener">${t('ln.win.tab')}</a><a class="more" id="r-read-back">${t('rc.corr.back')}</a></div><div class="rview"></div>`;
    const frame = document.createElement('iframe');
    frame.referrerPolicy = 'no-referrer'; frame.title = r.question; frame.src = url;
    box.querySelector('.rview').append(frame);
    return;
  }
  if (R.phase === 'fix') {
    const f = R.fixing;
    box.innerHTML = `<div class="rfix"><div class="lab">${t('rc.fix.title')}</div><p class="rq">${esc(f.question)}</p>
      <textarea id="r-model" maxlength="1500">${esc(f.model)}</textarea>
      <p class="small">${t('rc.fix.help')}</p>${err}
      <div class="ract"><button type="button" class="ghost" id="r-fix-no">${t('common.cancel')}</button><button type="button" class="solid" id="r-fix-save">${t('common.save')}</button></div></div>`;
    return;
  }
  if (R.phase === 'build' || R.phase === 'empty' || R.phase === 'done') {
    const built = R.built ? (R.built.error ? `<p class="err">${esc(R.built.error)}</p>` : `<p class="ok">${tn('rc.built', R.built.added)} · ${t('cost.equiv.caps', { cost: cost(R.built.cost) })}</p>`) : '';
    if (R.phase === 'done') {
      const xs = R.results.map(r => r.score), avg = xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
      const fell = R.results.filter(r => r.score < PASS).length, rose = xs.length - fell;
      box.innerHTML = `<div class="rmid"><b>${t('rc.done.title')}</b><div class="rsum"><div><em>${xs.length}</em><span>${t('rc.done.answered')}</span></div><div><em>${avg}</em><span>${t('rc.done.average')}</span></div><div><em>${rose}</em><span>${t('rc.done.right')}</span></div><div><em>${fell}</em><span>${t('rc.done.missed')}</span></div></div>
        <p>${t(fell ? 'rc.done.text.missed' : 'rc.done.text')}</p>${d.pending.length ? `<button type="button" class="solid" id="r-build">${tn('rc.build.n', d.pending.length)}</button>` : ''}</div>`;
      return;
    }
    box.innerHTML = `<div class="rmid">${built}<b>${t(R.phase === 'build' ? 'rc.build.title' : 'rc.empty.title')}</b><p>${R.phase === 'build' ? tn('rc.build.text', d.pending.length) : t(R.track ? 'rc.empty.track' : 'rc.empty.all')}</p>
      ${R.phase === 'build' ? `<button type="button" class="solid" id="r-build">${tn('rc.build.n', d.pending.length)}</button><p class="small">${t('rc.build.how')}</p>` : ''}${err}</div>`;
    return;
  }
  const line = R.line = lineOf(R.order[R.at]);
  if (!line) { R.phase = 'done'; drawCard(); return; }
  if (R.phase === 'ask' || R.phase === 'judging') {
    const judging = R.phase === 'judging', still = judging || !!R.rec || !!R.transcribing, voice = !!R.data.voice;
    const hint = judging ? 'rc.judging.text' : R.rec ? 'rc.mic.hint' : R.transcribing ? 'rc.mic.wait.text' : voice ? 'rc.answer.hint.voice' : 'rc.answer.hint';
    const micBtn = voice ? `<button type="button" class="ghost mic${R.rec ? ' rec' : ''}" id="r-mic" title="${esc(t('rc.mic.tip'))}"${judging || R.transcribing ? ' disabled' : ''}>${t(R.rec ? 'rc.mic.stop' : R.transcribing ? 'rc.mic.wait' : 'rc.mic')}</button>` : '';
    box.innerHTML = `${head(line)}<p class="rq big">${esc(line.question)}</p>
      <textarea id="r-answer" maxlength="4000" placeholder="${esc(t('rc.answer.ph'))}"${still ? ' disabled' : ''}>${esc(R.answer || '')}</textarea>${err}
      <div class="ract"><span class="small">${t(hint)}</span><button type="button" class="ghost" id="r-blank"${still ? ' disabled' : ''}>${t('rc.blank')}</button>${micBtn}<button type="button" class="solid${judging ? ' busy' : ''}" id="r-send"${still ? ' disabled' : ''}>${t(judging ? 'rc.judging' : 'rc.send')}</button></div>`;
    if (R.rec) paintMic();
    else if (!still) setTimeout(() => $('#r-answer')?.focus(), 0);
    return;
  }
  // flipped: the Score with the rubric on top; the Feedback and the Model answer side by side below
  const o = R.out, f = o.feedback, b = band(o.score), blankOne = !R.answer && !f?.good && !f?.about;
  const rubric = o.points.map((p, i) => { const g = f?.points[i] || { got: 0, note: '' }, share = p.weight ? g.got / p.weight : 0; return `<li class="${share >= .99 ? 'full' : share > 0 ? 'part' : 'none'}"><i><em style="width:${Math.round(share * 100)}%"></em></i><b>${g.got}/${p.weight}</b><span>${esc(p.text)}${g.note ? `<small>${esc(g.note)}</small>` : ''}</span></li>`; }).join('');
  const part = (key, v) => (v ? `<div class="lab">${t(key)}</div><p>${esc(v)}</p>` : '');
  box.innerHTML = `${head(line)}<p class="rq">${esc(line.question)}</p>
    <div class="rres ${b}"><div class="big">${o.score}</div><div class="band"><b>${t(BANDS[b])}</b><span>${when(o.plan)}${o.contested && !blankOne ? ' · ' + t('rc.contested') : ''}</span>${o.variant === 'wanted' ? `<span class="var">${t('rc.variant.wanted')}</span>` : ''}${o.plan.state === 'weak' ? `<span class="var">${t('rc.weak.now')}</span>` : ''}</div><ul class="rub">${rubric}</ul></div>
    <div class="rcols">
      <div class="rfb">${blankOne ? `<div class="lab">${t('rc.fb.title')}</div><p class="small">${t('rc.fb.blank')}</p>` : `${part('rc.fb.good', f.good)}${part('rc.fb.missing', f.missing)}${f.wrong.length ? `<div class="lab">${t('rc.fb.wrong')}</div><ul>${f.wrong.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}${part('rc.fb.change', f.change)}${part('rc.fb.about', f.about)}${part('rc.fb.better', f.better)}`}</div>
      <div class="rmodel"><div class="lab">${t('rc.model')}<a class="more" id="r-edit">${t('rc.model.edit')}</a></div><p>${esc(o.model).replace(/\n/g, '<br>')}</p>
        ${o.mistakes?.length ? `<div class="lab">${t('rc.mistakes')}</div><ul>${o.mistakes.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}</div>
    </div>${err}
    ${R.contesting ? `<div class="rcontest"><input id="r-reason" maxlength="600" placeholder="${esc(t('rc.contest.ph'))}"><button type="button" class="ghost" id="r-contest-no">${t('common.cancel')}</button><button type="button" class="solid" id="r-contest-go">${t('rc.contest.go')}</button></div>`
      : `<div class="ract"><a class="more" id="r-report">${t('rc.report')}</a>${o.contested ? '' : `<a class="more" id="r-contest">${t('rc.contest')}</a>`}${corrButton(o)}<button type="button" class="solid" id="r-next">${t(R.at + 1 < R.order.length ? 'rc.next' : 'rc.finish')}</button></div>`}`;
}

// The Correction, after the Feedback: open when ready; on its way; or offered, in full sight after a miss.
function corrButton(o) {
  const c = corrOf(R.line.track, R.line.id) || o.correction, d = R.data.correcting || {};
  const price = d.typical ? ` · ~${cost(d.typical.cost)}` : '';
  if (c?.state === 'queued' || c?.state === 'writing') return `<button type="button" class="ghost busy" disabled>${t(c.state === 'writing' ? 'rc.corr.writing' : 'rc.corr.queued')}</button>`;
  if (!d.skill) return c?.state === 'ready' ? `<button type="button" class="ghost" id="r-read">${t('rc.corr.open')}</button>` : '';
  const again = c?.state === 'ready' ? `<button type="button" class="ghost" id="r-read">${t('rc.corr.open')}</button><a class="more" id="r-correct" title="${esc(t('rc.corr.again.tip'))}">${t('rc.corr.again')}</a>` : '';
  if (again) return again;
  return o.score < PASS ? `<button type="button" class="ghost hot" id="r-correct" title="${esc(t('rc.corr.tip'))}">${t('rc.corr.write')}${price}</button>` : `<a class="more" id="r-correct" title="${esc(t('rc.corr.tip'))}">${t('rc.corr.better')}${price}</a>`;
}

function drawScore() {
  const box = $('#r-score'), s = R.data?.stats;
  if (!s) { box.innerHTML = ''; return; }
  const today = R.results.map(r => r.score), avg = today.length ? Math.round(today.reduce((a, b) => a + b, 0) / today.length) : null;
  box.innerHTML = `<div class="stat"><em>${s.streak}</em><span>${tn('rc.s.streak', s.streak)}</span></div>
    <div class="stat"><em>${s.retention == null ? '—' : s.retention + '%'}</em><span>${t('rc.s.retention')}</span><small>${s.retention == null ? t('rc.s.retention.none') : tn('rc.s.retention.of', s.reviewed)}</small></div>
    <div class="stat"><em>${s.mastered}<i>/${s.total}</i></em><span>${t('rc.s.mastered')}</span><small>${t('rc.s.mastered.tip')}</small></div>
    <div class="stat"><em>${avg == null ? '—' : avg}</em><span>${t('rc.s.session')}</span><small>${tn('rc.s.session.n', today.length)}</small></div>
    <div class="lab">${t('rc.s.tracks')}</div>
    ${s.tracks.length ? `<ul class="ravg">${s.tracks.map(x => `<li><span>${esc(x.title)}</span><b>${x.average}</b><i><em style="width:${x.average}%"></em></i></li>`).join('')}</ul>` : `<p class="small">${t('rc.s.tracks.none')}</p>`}`;
}

export const recallState = () => R;
