// The top menu, the same on every screen: the six items, a Notice dot where something is new, and the language switch.
import { t, lang, setLang } from './i18n.js';
import { onVaultChange } from './common.js';

// [href, i18n key, key in /api/notices that lights the dot]
const ITEMS = [['./', 'nav.home', null], ['interviews', 'nav.interviews', 'openings'], ['travel', 'nav.travel', 'travel'], ['planner', 'nav.planner', 'routines'], ['skills', 'nav.skills', null], ['learn', 'nav.learn', null]];
export const header = document.querySelector('.top');
const nav = header.querySelector('.nav');
let here = './', last = {};
const isHere = href => here === href;
// the router says which screen is on show
export function setHere(href) { here = href; draw(); }
// the light at the right of the header: whether the last request to the server worked
export function conn(ok) { header.querySelector('#conn').textContent = t(ok ? 'conn.ok' : 'conn.down'); }

function draw(notices = last) {
  last = notices;
  nav.innerHTML = ITEMS.map(([href, key, notice]) => `<a href="${href}"${isHere(href) ? ' class="on"' : ''}>${t(key)}${notice && notices[notice] ? `<i title="${t('nav.dot')}"></i>` : ''}</a>`).join('');
}
export async function refreshMenu() {
  try { const n = await (await fetch('/api/notices')).json(); draw(n); return n; } catch { draw({}); return {}; }
}

// EN | PT, next to the connection light
const top = header;
if (top && !top.querySelector('.lang')) {
  const box = document.createElement('div');
  box.className = 'lang'; box.title = t('lang.title');
  box.innerHTML = ['en', 'pt'].map(l => `<a data-lang="${l}"${l === lang ? ' class="on"' : ''}>${l.toUpperCase()}</a>`).join('<i></i>');
  box.addEventListener('click', e => { const l = e.target.dataset.lang; if (l) setLang(l); });
  top.append(box);
}

draw();
refreshMenu();
onVaultChange(refreshMenu, 800);
