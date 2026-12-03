// The chat panel: the day's Conversation with the agent. There is one panel for the whole page; it moves to whichever
// screen is on show, so a reply being written survives a change of screen. Each screen says what it has on screen
// (context), what a note link does and what to refresh afterwards; the panel does the rest.
// It also owns its own size: wider, taller or the whole screen, with the other panels making room (see chat.css).
import { $, el, esc, clock, api, readStream, md as mdBase } from './common.js';
import { t, label, applyStatic } from './i18n.js';

/* ---------------- pure pieces (tested in tests/pages.test.ts) ---------------- */
// A reply without its markers, which are never shown: "@@said: …@@" is the user's message put into English, for the
// saved conversation; "@@travel: …@@" is what older conversations kept from the removed Travel screen.
export const unmarked = text => String(text).replace(/@@\s*(said|travel)\s*:[^@]*@@/g, '');
// The size of the panel is two switches (wide, tall) or the whole screen. Stored as '', 'w', 't', 'wt' or 'f'.
export const MODES = ['', 'w', 't', 'wt', 'f'];
export function nextMode(mode, press) {
  if (press === 'f') return mode === 'f' ? '' : 'f';
  const cur = mode === 'f' ? '' : mode, has = cur.includes(press);
  const w = press === 'w' ? !has : cur.includes('w'), tall = press === 't' ? !has : cur.includes('t');
  return (w ? 'w' : '') + (tall ? 't' : '');
}
const KEY = 'aether-chat';
export const ICON = {
  w: '<svg viewBox="0 0 14 14"><path d="M1 7h12M4 4 1 7l3 3M10 4l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>',
  t: '<svg viewBox="0 0 14 14"><path d="M7 1v12M4 4l3-3 3 3M4 10l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>',
  f: '<svg viewBox="0 0 14 14"><path d="M1.5 5V1.5H5M9 1.5h3.5V5M12.5 9v3.5H9M5 12.5H1.5V9" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>',
};

/* ---------------- the panel ---------------- */
const screens = [];                 // every screen that shows the panel: { stage, o, side }
let cur = null;                     // the one it is on now
let core = null;                    // the panel itself, built the first time a screen asks for it
const opt = () => cur?.o || {};
// something every screen wants to hear about, on show or not (the agent started, read a note, finished)
const tell = (name, ...args) => screens.map(s => s.o[name]?.(...args));

function build() {
  const panel = document.querySelector('.panel.chat'), msgs = $('#msgs', panel), input = $('#chat-input', panel), modelEl = $('#chat-model', panel);
  applyStatic(panel);
  const chat = { panel, busy: false, model: 'sonnet', models: ['sonnet'], abort: null, count: -1, mode: '' };

  const describe = ev => (opt().describe || (e => { const a = label('step', e.action) || e.action || ''; return e.target ? `${a}: ${e.target}` : a; }))(ev);
  const md = text => mdBase(unmarked(text), opt().link);
  function fill(m, html, time) {
    m.innerHTML = `${html}${time ? `<time>${time}</time>` : ''}`;
    m.querySelectorAll('mark[data-go]').forEach(k => { k.onclick = () => opt().onGo?.(k.dataset.go); });
  }
  const bottom = () => { msgs.scrollTop = msgs.scrollHeight; };
  function say(who, html, time = clock()) { const m = el('div', `msg ${who}`); fill(m, html, time); msgs.append(m); bottom(); return m; }
  const mine = text => `<p>${esc(text).replace(/\n/g, '<br>')}</p>`;

  function setModel(m) {
    chat.model = chat.models.includes(m) ? m : chat.models[0];
    modelEl.textContent = chat.model.toLocaleUpperCase();
    try { localStorage.setItem('aether-model', chat.model); } catch {}
  }
  modelEl.onclick = () => { if (!chat.busy) setModel(chat.models[(chat.models.indexOf(chat.model) + 1) % chat.models.length]); };

  async function load() {
    if (chat.busy) return;                                             // the exchange on screen is newer than the note
    try {
      const c = await api('conversation');
      if (chat.busy || (c.messages.length === chat.count && msgs.children.length)) return;   // nothing new: do not redraw
      chat.count = c.messages.length; chat.models = c.models;
      micBtn.hidden = !c.voice;
      let saved = null; try { saved = localStorage.getItem('aether-model'); } catch {}
      setModel(saved || c.model);
      msgs.innerHTML = '';
      c.messages.forEach(m => say(m.who, m.who === 'me' ? mine(m.text) : md(m.text), m.time));
      msgs.querySelectorAll('.msg').forEach(m => { m.style.animation = 'none'; });
      if (!c.messages.length) say('ai', `<p>${t(opt().greet || 'chat.greet')}</p>`, '');
    } catch { if (!msgs.children.length) say('ai', `<p>${t('err.server')}</p>`, ''); }
  }
  function setBusy(on) { chat.busy = on; input.placeholder = t(on ? 'chat.busy' : 'chat.placeholder'); tell('onBusy', on); }

  /* ---- a spoken message: recorded here, turned into text by the server, put in the box to be read and sent ---- */
  const micBtn = $('#chat-mic', panel), MAX_SECONDS = 180;
  let rec = null, hearing = false;
  const hint = () => { input.placeholder = rec ? t('chat.mic.on', { time: (s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)(Math.floor((Date.now() - rec.start) / 1000)) }) : t(hearing ? 'chat.mic.wait' : chat.busy ? 'chat.busy' : 'chat.placeholder'); };
  const paintMic = () => { micBtn.classList.toggle('rec', !!rec); micBtn.classList.toggle('wait', hearing); micBtn.title = t(rec ? 'chat.mic.stop' : 'chat.mic'); hint(); };
  function dropMic() {
    if (!rec) return;
    clearInterval(rec.tick); clearTimeout(rec.cut);
    rec.stream.getTracks().forEach(x => x.stop());
    rec = null; paintMic();
  }
  async function heard(blob) {
    hearing = true; paintMic();
    try {
      const r = await fetch('/api/voice/transcribe', { method: 'POST', headers: { 'content-type': blob.type || 'audio/webm' }, body: blob });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error);
      input.value = [input.value.trim(), out.text].filter(Boolean).join(' ');
    } catch (e) { say('ai', `<p class="err">${esc(e.message || t('err.server'))}</p>`, ''); }
    hearing = false; paintMic();
    input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  }
  micBtn.onclick = async () => {
    if (hearing) return;
    if (rec) { if (rec.rec.state !== 'inactive') rec.rec.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { say('ai', `<p class="err">${t(e?.name === 'NotFoundError' ? 'rc.mic.none' : 'rc.mic.denied')}</p>`, ''); return; }
    const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(x => window.MediaRecorder?.isTypeSupported?.(x)) || '';
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined), chunks = [];
    r.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => { const blob = new Blob(chunks, { type: r.mimeType || type || 'audio/webm' }); dropMic(); heard(blob); };
    rec = { rec: r, stream, start: Date.now(), tick: setInterval(hint, 500), cut: setTimeout(() => { if (r.state !== 'inactive') r.stop(); }, MAX_SECONDS * 1000) };
    r.start(); paintMic();
  };

  async function ask(text) {
    if (chat.busy) return;
    const why = opt().blocked?.(); if (why) { say('ai', `<p class="err">${esc(why)}</p>`, ''); return; }
    say('me', mine(text));
    const bubble = el('div', 'msg ai typing', '<span>•</span><span>•</span><span>•</span>');
    msgs.append(bubble); bottom();
    let reply = '', step = '', error = '', done = null;
    const paint = () => {
      bubble.classList.toggle('typing', !reply);
      if (reply) fill(bubble, md(reply) + (step ? `<small class="step">${esc(step)}…</small>` : ''));
      else if (step) bubble.innerHTML = `<small class="step">${esc(step)}…</small>`;
      bottom();
    };
    setBusy(true);
    chat.abort = new AbortController();
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, model: chat.model, ...(opt().context?.() || {}) }), signal: chat.abort.signal });
      if (!r.ok) throw new Error((await r.json()).error);
      await readStream(r, ev => {
        if (ev.type === 'text') { reply += ev.delta; step = ''; }
        else if (ev.type === 'step') { step = describe(ev); tell('onStep', ev); }
        else if (ev.type === 'done') done = ev;
        else if (ev.type === 'error') error = ev.text;
        paint();
      });
    } catch (e) { error = e.name === 'AbortError' ? t('chat.stopped') : (e.message || t('err.server')); }
    chat.abort = null;
    await Promise.allSettled(tell('beforeEnd'));                       // screens reload their notes, so new ones become links
    bubble.classList.remove('typing');
    fill(bubble, (reply ? md(reply) : '') + (error ? `<p class="err">${esc(error)}</p>` : ''), done?.time || clock());
    if (done) bubble.title = t('chat.cost', { model: chat.model, cost: Number(done.cost || 0).toFixed(3) });
    chat.count += 2;                                                   // this exchange is already on screen
    setBusy(false);
    bottom();
    if (panel.isConnected) input.focus();
    tell('onEnd', bubble);
  }
  $('#chat-form', panel).addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || chat.busy) return;
    input.value = '';
    ask(text);
  });
  $('#chat-clear', panel).onclick = async () => {
    if (chat.busy) return;
    try { await api('conversation/new', 'POST'); } catch {}
    chat.count = -1;
    load();
  };

  /* ---- size: wider, taller, the whole screen ---- */
  const tools = $('.tools', panel), buttons = {};
  for (const k of ['w', 't', 'f']) {
    const b = el('button', 'xp', ICON[k]); b.type = 'button';
    b.onclick = () => setMode(nextMode(chat.mode, k));
    tools.append(b); buttons[k] = b;
  }
  // puts the size on the stage of the screen on show
  function apply() {
    for (const k of ['w', 't', 'f']) {
      const on = chat.mode.includes(k);
      cur?.stage.classList.toggle('cx-' + k, on);
      buttons[k].classList.toggle('on', on); buttons[k].setAttribute('aria-pressed', on);
      buttons[k].title = t(`chat.size.${k}${on ? '.off' : ''}`);
    }
    requestAnimationFrame(bottom); setTimeout(bottom, 450);                 // the list changed height: stay on the last message
  }
  function setMode(mode, keep = true) {
    chat.mode = MODES.includes(mode) ? mode : '';
    if (keep) { try { localStorage.setItem(KEY, chat.mode); } catch {} }
    apply();
    opt().onMode?.(chat.mode);
  }
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !panel.isConnected) return;
    if (chat.abort) chat.abort.abort();
    else if (chat.mode === 'f' && !document.querySelector('.sheet-back')) setMode('');
  });
  try { chat.mode = localStorage.getItem(KEY) || ''; } catch {}
  if (!MODES.includes(chat.mode)) chat.mode = '';

  // moves the panel to a screen: its stage gets the panel and the size, and the replies are drawn with that screen's links
  function attach(screen) {
    if (cur === screen && panel.parentNode === screen.stage) return;
    const moved = cur !== screen;
    cur = screen;
    screen.stage.classList.add('cx-still');                                 // no animation for the size a screen opens with
    screen.stage.append(panel);
    apply();
    requestAnimationFrame(() => requestAnimationFrame(() => screen.stage.classList.remove('cx-still')));
    if (moved && !chat.busy) { chat.count = -1; load(); } else bottom();
  }
  return Object.assign(chat, { load, ask, say, setMode, attach });
}

// o.stage: the stage of the screen
// o.greet: i18n key of the first line of an empty conversation
// o.context(): what the screen adds to the request ({ planner: { day } })
// o.link(title): the id of the note with that title, or null; o.onGo(id): the user clicked a note in a reply
// o.onBusy(on), o.onStep(ev), o.describe(ev): the agent at work
// o.beforeEnd(): awaited before the final reply is drawn (reload the notes, so new ones become links)
// o.onEnd(bubble): the exchange is over
// o.blocked(): a reason not to send now, or ''
// o.zones: { left, mid, side } selectors of the panels that make room when the chat grows
export function createChat(o = {}) {
  core ||= build();
  const stage = o.stage, zones = o.zones || {};
  for (const [zone, sel] of Object.entries(zones)) stage.querySelectorAll(sel).forEach(n => n.classList.add('z-' + zone));
  const screen = { stage, o, side: zones.side ? stage.querySelector(zones.side) : null };
  screens.push(screen);
  const here = () => cur === screen;
  // the panel folded by "taller" opens again with a click on what is left of it
  screen.side?.addEventListener('click', e => { if (core.mode.includes('t') && core.mode !== 'f') { e.stopPropagation(); core.setMode(nextMode(core.mode, 't')); } }, true);

  return {
    load: core.load, ask: core.ask, say: core.say, setMode: core.setMode,
    // called by the screen when the router puts it on the stage
    attach: () => core.attach(screen),
    get busy() { return core.busy; }, get mode() { return core.mode; },
    // how far the middle of the screen has moved to the left, in stage pixels: canvases that read the pointer add it back
    shift: () => (here() && core.mode.includes('w') ? parseFloat(getComputedStyle(stage).getPropertyValue('--cx-shift')) || 0 : 0),
  };
}
