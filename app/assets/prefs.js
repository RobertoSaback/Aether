// A folha de Preferências: mostra uma seção da nota Aether/Preferências.md como formulário.
import { $, el, esc } from './comum.js';

const TITLES = { trabalho: 'PREFERÊNCIAS DE TRABALHO', viagens: 'PREFERÊNCIAS DE VIAGEM' };
const HELP = {
  trabalho: 'Toda busca de oportunidades parte daqui. Cada busca pode ter ajustes próprios, que valem mais que estes.',
  viagens: 'Toda consulta de passagens nasce com estes valores preenchidos. Você muda o que quiser em cada consulta.',
};
export async function loadPrefs() { return (await (await fetch('/api/preferencias')).json()); }
// abre a folha; onSave recebe as preferências novas
export async function openPrefs(section, onSave) {
  const { valores, campos } = await loadPrefs();
  const back = el('div', 'sheet-back');
  const form = el('form', 'sheet', `<h2>${TITLES[section]}</h2><p>${HELP[section]} Fica guardado na nota <i>Aether/Preferências</i> do cofre.</p>`);
  form.autocomplete = 'off';
  Object.keys(campos[section]).forEach(k => {
    const f = el('label', 'f', `<span>${esc(k)}</span><input name="${esc(k)}" value="${esc(valores[section][k] || '')}" placeholder="${esc(campos[section][k])}" maxlength="300">`);
    form.append(f);
  });
  form.append(el('div', 'duo', '<button type="button" class="ghost">CANCELAR</button><button class="solid">SALVAR</button>'));
  back.append(form);
  $('#stage').append(back);
  const close = () => back.remove();
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
  $('.ghost', form).addEventListener('click', close);
  form.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const r = await fetch('/api/preferencias', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ [section]: Object.fromEntries(new FormData(form)) }) });
    const out = await r.json();
    close();
    onSave?.(out.valores);
  });
  $('input', form).focus();
}
