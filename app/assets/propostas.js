// Propostas: mudanças em notas suas que o Agente sugeriu numa Rotina. Só valem depois de aceitas.
import { el, esc } from './comum.js';

// desenha os cartões das Propostas pendentes em box; onChange é chamado depois de aceitar ou recusar
export function drawPropostas(box, lista, onChange) {
  box.innerHTML = '';
  const pend = lista.filter(p => p.estado === 'pendente');
  pend.forEach(p => {
    const c = el('div', 'prop', `<div class="t">${esc(p.titulo)}</div><div class="a">ACRESCENTA AO FIM DE ${esc(p.alvo.replace(/\.md$/, ''))} · ${esc(p.origem || 'rotina')}</div>
      <div>${esc(p.motivo)}</div><pre>${esc(p.texto)}</pre><div class="b"><button data-a="recusar">RECUSAR</button><button class="yes" data-a="aceitar">ACEITAR</button></div>`);
    c.addEventListener('click', async e => {
      const a = e.target.dataset.a; if (!a) return;
      const r = await fetch('/api/propostas/' + encodeURIComponent(p.id), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao: a }) });
      const out = await r.json();
      if (!r.ok) { alert(out.erro); return; }
      onChange?.(out.propostas);
    });
    box.append(c);
  });
  if (!pend.length) box.append(el('div', 'empty', 'Nenhuma proposta esperando. Quando o agente sugerir uma mudança numa nota sua, ela aparece aqui para você aceitar ou recusar.'));
  return pend.length;
}
// na tela inicial: a lista por cima da tela
export async function openPropostas(onClose) {
  const stage = document.querySelector('#stage');
  const over = el('div', 'over', '<div class="box"><button class="close">FECHAR</button><h2>PROPOSTAS DO AGENTE</h2><p class="lead">O agente não mexe sozinho nas suas notas. Cada proposta acrescenta um trecho ao fim de uma nota; aceite ou recuse.</p><div class="plist2"></div></div>');
  stage.append(over);
  const close = () => { over.remove(); onClose?.(); };
  over.addEventListener('pointerdown', e => { if (e.target === over) close(); });
  over.querySelector('.close').addEventListener('click', close);
  const list = over.querySelector(".plist2");
  const paint = lista => { if (!drawPropostas(list, lista, paint)) setTimeout(close, 900); };
  paint((await (await fetch('/api/rotinas')).json()).propostas);
}
