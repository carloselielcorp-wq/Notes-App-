// Assinatura com o dedo (Atas). Abre uma tela branca por cima de tudo; a pessoa lê a orientação, assina e confirma.
// Guardada na ata: { id, pessoaId, nome, em: 'AAAA-MM-DDTHH:MM', tr (traço em SVG), vb (viewBox), base (marca do texto assinado) }
import { toast } from './ui.js';
import { esc, uid, today, nowTime, brY } from './util.js';

const r1 = (n) => Math.round(n * 10) / 10;
export const quandoAssinou = (x) => brY(x.em.slice(0, 10)) + ' às ' + x.em.slice(11, 16);
export const assinaturaSvg = (x) => `<svg class="ass-img" viewBox="${esc(x.vb)}" role="img" aria-label="Assinatura de ${esc(x.nome)}"><path d="${esc(x.tr)}" fill="none" stroke="#1D1D1F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// marca do conteúdo assinado: se a pauta ou a orientação mudar depois, o app avisa
export const marcaDe = (a) => { let h = 5381; for (const c of String(a.assunto || '').trim() + '\n' + String(a.texto || '').trim()) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

// traço suave passando pelos pontos (um toque só vira um ponto)
function caminho(ps) {
  if (ps.length === 1) return `M${ps[0][0]} ${ps[0][1]}l.1 0`;
  let d = `M${ps[0][0]} ${ps[0][1]}`;
  for (let i = 1; i < ps.length - 1; i++) d += `Q${ps[i][0]} ${ps[i][1]} ${r1((ps[i][0] + ps[i + 1][0]) / 2)} ${r1((ps[i][1] + ps[i + 1][1]) / 2)}`;
  const u = ps[ps.length - 1];
  return d + `L${u[0]} ${u[1]}`;
}

// op: { ata, quando, fixo: { id, nome } (quem vai assinar) ou null para escolher/digitar, pessoas: [{ id, nome }] para escolher, assinaram: [nomes], salvar(assinatura) }
export function telaAssinar(op) {
  document.getElementById('assinar')?.remove();
  const tracos = [];
  let atual = null, dedo = null;
  let sel = -1;
  const v = document.createElement('div');
  v.id = 'assinar';
  v.innerHTML = `<div class="ass-box" role="dialog" aria-modal="true" aria-label="Assinar a ata">
      <div class="ass-topo"><button type="button" class="ass-b" data-as="cancelar">Cancelar</button><b>${esc(op.fixo ? op.fixo.nome : 'Assinatura')}</b><button type="button" class="ass-b" data-as="limpar">Limpar</button></div>
      <div class="ass-ata">${esc(op.ata.assunto)}<small>${esc(op.quando)}</small></div>
      ${op.fixo ? '' : `<div class="ass-quem"><span>Quem está assinando</span>
        ${op.pessoas.length ? `<div class="ass-ps">${op.pessoas.map((p, i) => `<button type="button" data-as="pessoa" data-i="${i}" aria-pressed="${i === sel}">${esc(p.nome)}</button>`).join('')}</div>` : ''}
        <input type="text" maxlength="80" autocomplete="off" autocapitalize="words" placeholder="${op.pessoas.length ? 'Ou digite o nome' : 'Digite o nome'}" aria-label="Nome de quem está assinando"></div>`}
      <div class="ass-area"><svg aria-label="Assine aqui com o dedo"><path fill="none" stroke="#1D1D1F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="ass-dica">Assine aqui com o dedo</span><i></i></div>
      <button type="button" class="ass-ok" data-as="ok">Confirmar assinatura</button></div>`;
  const area = v.querySelector('.ass-area'), path = v.querySelector('path'), dica = v.querySelector('.ass-dica'), campo = v.querySelector('input');
  const desenhar = () => { path.setAttribute('d', tracos.map(caminho).join('')); dica.hidden = !!tracos.length; };
  const ponto = (e) => {
    const b = area.getBoundingClientRect(), p = [r1(e.clientX - b.left), r1(e.clientY - b.top)], u = atual[atual.length - 1];
    if (!u || Math.hypot(p[0] - u[0], p[1] - u[1]) >= 2) atual.push(p);
  };
  area.addEventListener('pointerdown', (e) => {
    if (dedo !== null || (e.pointerType === 'mouse' && e.button)) return;
    e.preventDefault(); if (campo) campo.blur(); dedo = e.pointerId;
    try { area.setPointerCapture(dedo); } catch (er) { /* sem captura, segue desenhando */ }
    atual = []; tracos.push(atual); ponto(e); desenhar();
  });
  area.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dedo) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    [...evs, e].forEach(ponto); desenhar();
  });
  const soltar = (e) => { if (e.pointerId === dedo) { dedo = null; atual = null; } };
  area.addEventListener('pointerup', soltar);
  area.addEventListener('pointercancel', soltar);
  area.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  // os gestos do app (menu ao segurar, deslizar) não valem aqui dentro
  ['touchstart', 'contextmenu'].forEach((n) => v.addEventListener(n, (e) => e.stopPropagation()));

  const marcar = () => v.querySelectorAll('[data-as="pessoa"]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === sel)));
  if (campo) campo.addEventListener('input', () => { if (campo.value.trim()) { sel = -1; marcar(); } });
  const fechar = () => { v.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fechar(); } };
  const confirmar = () => {
    const p = op.fixo || op.pessoas[sel], nome = p ? p.nome : campo.value.trim().replace(/\s+/g, ' ');
    if (!nome) { toast('Marque a pessoa ou digite o nome'); return; }
    if (!p && op.assinaram.some((n) => n.toLowerCase() === nome.toLowerCase())) { toast(nome + ' já assinou esta ata'); return; }
    const tam = tracos.reduce((t, ps) => t + ps.reduce((a, q, i) => a + (i ? Math.hypot(q[0] - ps[i - 1][0], q[1] - ps[i - 1][1]) : 0), 0), 0);
    if (tam < 40) { toast('Falta a assinatura no quadro'); return; }
    const xs = tracos.flat().map((q) => q[0]), ys = tracos.flat().map((q) => q[1]);
    const x0 = Math.min(...xs) - 6, y0 = Math.min(...ys) - 6;
    fechar();
    op.salvar({ id: uid(), pessoaId: (p && p.id) || '', nome, em: today() + 'T' + nowTime(), tr: tracos.map(caminho).join(''), vb: [x0, y0, Math.max(...xs) + 6 - x0, Math.max(...ys) + 6 - y0].map(r1).join(' '), base: marcaDe(op.ata) });
  };
  v.addEventListener('click', (e) => {
    const b = e.target.closest('[data-as]'); if (!b) return;
    const a = b.dataset.as;
    if (a === 'cancelar') fechar();
    else if (a === 'limpar') { tracos.length = 0; atual = null; dedo = null; desenhar(); }
    else if (a === 'pessoa') { sel = Number(b.dataset.i); campo.value = ''; marcar(); }
    else if (a === 'ok') confirmar();
  });
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(v);
}
