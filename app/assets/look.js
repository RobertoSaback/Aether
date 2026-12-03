// Aether — how the page looks on this device: the theme (dark or light), the accent colour and the text size. Kept in the browser, not in
// the vault: a screen in a bright room and one at night want different things from the same notes (docs/adr/0021).
const KEY = 'aether-look', root = document.documentElement;
export const THEMES = ['dark', 'light'], SIZES = [0, 0.75, 1.5, 2.25];   // a size is the pixels added to small text; large text gets half
// the accent: the colour of what is active (a lit layer, the open item, a link). The hex is the one for black; the
// light theme has its own darker values in styles.css. Canvases always draw with this one and are inverted on paper.
export const ACCENTS = { amber: '#ffb028', red: '#ff5a43', cyan: '#4fd0e6', green: '#7bd66a', violet: '#a58bff' };
const look = { theme: 'dark', size: 0, accent: 'amber' };
try { const saved = JSON.parse(localStorage.getItem(KEY)) || {}; if (THEMES.includes(saved.theme)) look.theme = saved.theme; if (SIZES.includes(saved.size)) look.size = saved.size; if (saved.accent in ACCENTS) look.accent = saved.accent; } catch {}
const subs = [];
function apply() {
  root.dataset.theme = look.theme;
  root.dataset.accent = look.accent;
  root.style.setProperty('--ts', look.size + 'px');
  subs.forEach(fn => { try { fn(look); } catch {} });
}
export const getLook = () => ({ ...look });
export function setLook(change) {
  if (THEMES.includes(change.theme)) look.theme = change.theme;
  if (SIZES.includes(change.size)) look.size = change.size;
  if (change.accent in ACCENTS) look.accent = change.accent;
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch {}
  apply();
}
// what is drawn by a script (an inline colour, a canvas) asks for the ink of the theme, and is told when it changes
// (returns the function that stops the telling)
export const onLook = fn => { subs.push(fn); return () => { const i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); }; };
export const accentHex = () => ACCENTS[look.accent];
export const ink = () => getComputedStyle(root).getPropertyValue('--cream-c').trim().split(/\s+/).map(Number);
apply();
