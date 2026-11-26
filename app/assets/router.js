// Aether is one page. This is what makes it so: it puts the screen the address asks for on the stage, and keeps the
// screens that were already opened alive, off the page, with their data, timers and agent jobs still running.
//
// A screen is a file in screens/ (its panels) and a module (its behaviour). The module runs once, the first time the
// screen is shown; after that the router only takes its stage off the page and puts it back. The header and the chat
// panel are single elements that move to the stage on show.
import { t, applyStatic } from './i18n.js';
import { header, setHere } from './menu.js';
import { wake } from './common.js';

// name → the class of its stage, its stylesheets (besides styles.css, in the order they cascade) and its module
const SCREENS = {
  home: { href: './', cls: '', css: ['chat'], load: () => import('./app.js') },
  interviews: { href: 'interviews', cls: '', css: ['interviews', 'flows'], load: () => import('./interviews.js') },
  travel: { href: 'travel', cls: 'travel', css: ['map', 'travel', 'chat'], load: () => import('./travel.js') },
  planner: { href: 'planner', cls: 'planner', css: ['flows', 'planner', 'chat'], load: () => import('./planner.js') },
  skills: { href: 'skills', cls: '', css: ['interviews', 'flows'], load: () => import('./skills.js') },
  learn: { href: 'learn', cls: 'learn', css: ['interviews', 'flows', 'learn'], load: () => import('./learn.js') },
};
// "/planner" → "planner"; null when the address is not a screen
export function screenOf(pathname) {
  const name = pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
  return name === '' || name === 'index' ? 'home' : Object.hasOwn(SCREENS, name) ? name : null;
}

/* ---------------- stylesheets: all loaded once, only those of the screen on show switched on ---------------- */
const SHEETS = {};
let wanted = new Set();
for (const name of ['interviews', 'flows', 'map', 'travel', 'planner', 'learn', 'chat']) {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `/assets/${name}.css` });
  const ready = new Promise(done => { link.onload = link.onerror = () => { if (link.sheet) link.sheet.disabled = !wanted.has(name); done(); }; });
  document.head.append(link);
  SHEETS[name] = { link, ready };
}
function useSheets(names) {
  wanted = new Set(names);
  for (const [name, s] of Object.entries(SHEETS)) if (s.link.sheet) s.link.sheet.disabled = !wanted.has(name);
}

/* ---------------- the stage ---------------- */
// a screen's module asks for its stage as it starts
export const mount = name => SCREENS[name].stage;
let cur = null, turn = 0;

async function stageOf(s, name) {
  if (s.stage) return;
  s.html ||= fetch(`/screens/${name}.html`).then(r => { if (!r.ok) throw new Error(name); return r.text(); });
  const html = await s.html;
  if (s.stage) return;
  s.stage = Object.assign(document.createElement('div'), { id: 'stage', className: `stage ${s.cls}`.trim(), innerHTML: html });
  applyStatic(s.stage);
}

// Shows the screen of an address ("planner", "interviews#Wise", "travel?origin=GRU&destinations=LIS").
export async function go(to, { push = true } = {}) {
  const url = new URL(to, location.href), name = screenOf(url.pathname);
  if (!name) { location.href = url.href; return; }
  const s = SCREENS[name], mine = ++turn;
  if (push && url.href !== location.href) history.pushState(null, '', url);
  await Promise.all([stageOf(s, name), ...s.css.map(c => SHEETS[c].ready)]);
  if (mine !== turn) return;                                                // another screen was asked for meanwhile
  const arrived = cur !== s;
  if (arrived) {
    cur?.stage.remove();
    useSheets(s.css);
    s.stage.prepend(header);
    document.body.append(s.stage);
    cur = s;
    setHere(s.href);
    document.title = t(`title.${name}`);
  }
  s.module ||= await (s.loading ||= s.load());                              // the first time: the screen's code runs
  if (mine !== turn) return;                                                // it will be shown when the user comes back
  window.aether = s.module.aether;                                          // for the console and the checks: the screen on show
  wake(s.stage);                                                            // the vault changed while it was away
  s.module.show?.({ arrived, params: new URLSearchParams(location.search), hash: decodeURIComponent(location.hash.slice(1)) });
  document.documentElement.dataset.screen = name;
}

// a link to another screen changes the stage instead of loading a page
addEventListener('click', e => {
  const a = e.target.closest?.('a[href]');
  if (!a || a.target || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !screenOf(url.pathname)) return;
  e.preventDefault();
  go(url.href);
});
addEventListener('popstate', () => go(location.href, { push: false }));
go(location.href, { push: false });
