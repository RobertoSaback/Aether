// O menu do topo, igual em todas as telas, com o ponto de Aviso onde há novidade.
const ITEMS = [['./', 'INÍCIO', null], ['entrevistas', 'ENTREVISTAS', null], ['oportunidades', 'OPORTUNIDADES', 'oportunidades'], ['viagens', 'VIAGENS', 'viagens'], ['rotinas', 'ROTINAS', 'rotinas'], ['habilidades', 'HABILIDADES', null]];
const nav = document.querySelector('.nav');
const here = location.pathname.replace(/\.html$/, '').split('/').pop() || './';
function draw(avisos = {}) {
  nav.innerHTML = ITEMS.map(([href, name, key]) => `<a href="${href}"${(href === './' ? here === './' || here === 'index' : here === href) ? ' class="on"' : ''}>${name}${key && avisos[key] ? '<i title="Há novidade aqui"></i>' : ''}</a>`).join('');
}
export async function refreshMenu() {
  try { const a = await (await fetch('/api/avisos')).json(); draw(a); return a; } catch { draw(); return {}; }
}
draw();
refreshMenu();
let quiet = null;
new EventSource('/api/eventos').addEventListener('mudou', () => { clearTimeout(quiet); quiet = setTimeout(refreshMenu, 800); });
