// What every Aether screen shares: DOM shortcuts, the 1536×864 stage, the API client and the Markdown the agent writes.
import { MON3 } from './i18n.js';

export const $ = (s, el = document) => el.querySelector(s);
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// lower case, no accents: for comparing titles and tags
export const plain = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const pad2 = v => String(v).padStart(2, '0');
export const clock = (d = new Date()) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
// an ISO timestamp as "24 NOV · 14:20"
export const stamp = iso => { if (!iso) return ''; const d = new Date(iso); return `${pad2(d.getDate())} ${MON3[d.getMonth()]} · ${clock(d)}`; };

// the stage has the fixed size of the design and is scaled to fit the window; returns a getter for the current scale
export function fitStage(stage, onScale) {
  let scale = 1;
  const fit = () => {
    scale = Math.min(innerWidth / 1536, innerHeight / 864);
    stage.style.transform = `translate(${(innerWidth - 1536 * scale) / 2}px, ${(innerHeight - 864 * scale) / 2}px) scale(${scale})`;
    onScale?.(scale);
  };
  addEventListener('resize', fit); fit();
  return () => scale;
}

// JSON in, JSON out; throws with the server's message on a 4xx/5xx
export async function api(path, method = 'GET', body) {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const out = await r.json();
  if (!r.ok) throw new Error(out.error || 'Request failed.');
  return out;
}

// The Markdown the agent uses: bold, code, links, [[notes]], lists, task boxes and headings.
// link(title) returns the note id to turn into <mark data-go>, or null.
export function md(text, link = () => null) {
  const inline = t => esc(t)
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => { const id = link(a); return id ? `<mark data-go="${esc(id)}">${b || a}</mark>` : `<i>${b || a.split('/').pop()}</i>`; })
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/(^|[\s(])_([^_\s][^_]*)_(?=$|[\s.,;:)!?])/g, '$1<em>$2</em>');
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const l = raw.trim();
    const task = l.match(/^[-*]\s*\[( |x|X)\]\s+(.*)$/), ul = l.match(/^[-*•]\s+(.*)$/), ol = l.match(/^\d+[.)]\s+(.*)$/), h = l.match(/^(#{1,6})\s+(.*)$/);
    if (task || ul || ol) {
      const kind = ol ? 'ol' : 'ul';
      if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; }
      out.push(task ? `<li class="task${task[1] !== ' ' ? ' done' : ''}">${inline(task[2])}</li>` : `<li>${inline((ul || ol)[1])}</li>`);
      continue;
    }
    close();
    if (!l) continue;
    out.push(h ? `<p class="h h${h[1].length}">${inline(h[2])}</p>` : `<p>${inline(l)}</p>`);
  }
  close();
  return out.join('');
}

// reads an NDJSON stream from the server (the agent at work) and calls onEvent for each line
export async function readStream(response, onEvent) {
  const reader = response.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (line.trim()) onEvent(JSON.parse(line));
    }
  }
}

// one vault-change listener per page: calls fn (debounced) whenever a file in the vault changes
export function onVaultChange(fn, wait = 500) {
  let quiet = null;
  const es = new EventSource('/api/events');
  es.addEventListener('changed', () => { clearTimeout(quiet); quiet = setTimeout(fn, wait); });
  return es;
}
