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

// op: { ata, quando, fixo: { id, nome } (quem vai assinar) ou null para escolher antes, pessoas: [{ id, nome }] para escolher,
//       assinaram: [nomes], salvar(assinatura) }
// 1º passo (sem fixo): quem está assinando. 2º passo: quadro na tela inteira, sempre na horizontal.
export function telaAssinar(op) {
  document.getElementById('assinar')?.remove();
  const v = document.createElement('div');
  v.id = 'assinar';
  const fechar = () => { v.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fechar(); } };
  // os gestos do app (menu ao segurar, deslizar) não valem aqui dentro
  ['touchstart', 'contextmenu'].forEach((n) => v.addEventListener(n, (e) => e.stopPropagation()));
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(v);
  if (op.fixo) quadro(op.fixo); else escolher();

  function escolher() {
    v.innerHTML = `<div class="ass-box" role="dialog" aria-modal="true" aria-label="Quem vai assinar">
        <div class="ass-topo"><button type="button" class="ass-b" data-as="cancelar">Cancelar</button><b>Quem vai assinar?</b><span></span></div>
        <div class="ass-ata">${esc(op.ata.assunto)}<small>${esc(op.quando)}</small></div>
        ${op.pessoas.length ? `<div class="ass-ps">${op.pessoas.map((p, i) => `<button type="button" data-as="pessoa" data-i="${i}">${esc(p.nome)}</button>`).join('')}</div>` : ''}
        <input type="text" maxlength="80" autocomplete="off" autocapitalize="words" placeholder="${op.pessoas.length ? 'Ou digite o nome' : 'Digite o nome'}" aria-label="Nome de quem está assinando">
        <button type="button" class="ass-ok" data-as="ok">Continuar para assinar</button></div>`;
    const campo = v.querySelector('input');
    v.onclick = (e) => {
      const b = e.target.closest('[data-as]'); if (!b) return;
      const a = b.dataset.as;
      if (a === 'cancelar') fechar();
      else if (a === 'pessoa') { campo.blur(); quadro(op.pessoas[Number(b.dataset.i)]); }
      else if (a === 'ok') {
        const nome = campo.value.trim().replace(/\s+/g, ' ');
        if (!nome) { toast('Toque no nome ou digite quem vai assinar'); return; }
        if (op.assinaram.some((n) => n.toLowerCase() === nome.toLowerCase())) { toast(nome + ' já assinou esta ata'); return; }
        campo.blur(); quadro({ id: '', nome });
      }
    };
  }

  function quadro(p) {
    const tracos = [];
    let atual = null, dedo = null;
    v.innerHTML = `<div class="ass-pad" role="dialog" aria-modal="true" aria-label="Assinatura de ${esc(p.nome)}">
        <div class="ass-area"><svg aria-label="Assine aqui com o dedo"><path fill="none" stroke="#1D1D1F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><i></i><span class="ass-dica">Assine aqui com o dedo</span></div>
        <div class="ass-barra"><button type="button" class="ass-b" data-as="cancelar">Cancelar</button><div class="ass-nome"><b>${esc(p.nome)}</b><small>${esc(op.ata.assunto)}</small></div>
          <button type="button" class="ass-b" data-as="limpar">Limpar</button><button type="button" class="ass-ok" data-as="ok">Confirmar</button></div></div>`;
    const area = v.querySelector('.ass-area'), path = v.querySelector('path'), dica = v.querySelector('.ass-dica');
    const desenhar = () => { path.setAttribute('d', tracos.map(caminho).join('')); dica.hidden = !!tracos.length; };
    // com o celular em pé, o quadro é girado 90° pelo CSS (.ass-pad): converte o toque para o lado certo
    const girado = () => matchMedia('(orientation: portrait) and (max-width: 700px)').matches;
    const ponto = (e) => {
      const b = area.getBoundingClientRect(), u = atual[atual.length - 1];
      const q = girado() ? [r1(e.clientY - b.top), r1(b.right - e.clientX)] : [r1(e.clientX - b.left), r1(e.clientY - b.top)];
      if (!u || Math.hypot(q[0] - u[0], q[1] - u[1]) >= 2) atual.push(q);
    };
    area.addEventListener('pointerdown', (e) => {
      if (dedo !== null || (e.pointerType === 'mouse' && e.button)) return;
      e.preventDefault(); dedo = e.pointerId;
      try { area.setPointerCapture(dedo); } catch (er) { /* sem captura, segue desenhando */ }
      atual = []; tracos.push(atual); ponto(e); desenhar();
    });
    area.addEventListener('pointermove', (e) => {
      if (e.pointerId !== dedo) return;
      [...(e.getCoalescedEvents ? e.getCoalescedEvents() : []), e].forEach(ponto); desenhar();
    });
    const soltar = (e) => { if (e.pointerId === dedo) { dedo = null; atual = null; } };
    area.addEventListener('pointerup', soltar);
    area.addEventListener('pointercancel', soltar);
    v.querySelector('.ass-pad').addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    v.onclick = (e) => {
      const b = e.target.closest('[data-as]'); if (!b) return;
      const a = b.dataset.as;
      if (a === 'cancelar') fechar();
      else if (a === 'limpar') { tracos.length = 0; atual = null; dedo = null; desenhar(); }
      else if (a === 'ok') {
        const tam = tracos.reduce((t, ps) => t + ps.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - ps[i - 1][0], q[1] - ps[i - 1][1]) : 0), 0), 0);
        if (tam < 40) { tracos.length = 0; desenhar(); dica.textContent = 'Falta assinar aqui, com o dedo'; dica.classList.add('falta'); return; }
        const xs = tracos.flat().map((q) => q[0]), ys = tracos.flat().map((q) => q[1]);
        const x0 = Math.min(...xs) - 6, y0 = Math.min(...ys) - 6;
        fechar();
        op.salvar({ id: uid(), pessoaId: p.id || '', nome: p.nome, em: today() + 'T' + nowTime(), tr: tracos.map(caminho).join(''), vb: [x0, y0, Math.max(...xs) + 6 - x0, Math.max(...ys) + 6 - y0].map(r1).join(' '), base: marcaDe(op.ata) });
      }
    };
  }
}
