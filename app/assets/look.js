// Aether — how the page looks on this device: the theme (dark or light) and the text size. Kept in the browser, not in
// the vault: a screen in a bright room and one at night want different things from the same notes (docs/adr/0021).
const KEY = 'aether-look', root = document.documentElement;
export const THEMES = ['dark', 'light'], SIZES = [0, 0.75, 1.5, 2.25];   // a size is the pixels added to small text; large text gets half
const look = { theme: 'dark', size: 0 };
try { const saved = JSON.parse(localStorage.getItem(KEY)) || {}; if (THEMES.includes(saved.theme)) look.theme = saved.theme; if (SIZES.includes(saved.size)) look.size = saved.size; } catch {}
const subs = [];
function apply() {
  root.dataset.theme = look.theme;
  root.style.setProperty('--ts', look.size + 'px');
  subs.forEach(fn => { try { fn(look); } catch {} });
}
export const getLook = () => ({ ...look });
export function setLook(change) {
  if (THEMES.includes(change.theme)) look.theme = change.theme;
  if (SIZES.includes(change.size)) look.size = change.size;
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch {}
  apply();
}
// what is drawn by a script (an inline colour, a canvas) asks for the ink of the theme, and is told when it changes
export const onLook = fn => { subs.push(fn); };
export const ink = () => getComputedStyle(root).getPropertyValue('--cream-c').trim().split(/\s+/).map(Number);
apply();
