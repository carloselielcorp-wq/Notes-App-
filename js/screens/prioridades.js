// Prioridades dos dias: para cada dia da semana, a lista do que deve ser feito (só texto)
// e o tema do dia (ex.: segunda = dia de contagem, terça = dia de manutenção).
import { get, update } from '../store.js';
import { header, icon, comDesfazer, toast } from '../ui.js';
import { today, dow, esc, uid, norm } from '../util.js';
import { classify, nextColor } from '../ai.js';

const NOMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const EX = ['Dia de contagem', 'Dia de manutenção', 'Dia de compras', 'Dia de feedbacks', 'Dia de notas', 'Dia de escala', 'Folga'];

const dias = (s) => { const p = s.prioridades || []; return NOMES.map((_, i) => ({ tema: (p[i] && p[i].tema) || '', itens: (p[i] && p[i].itens) || [] })); };
// rotina = atividade semanal (Configurações › Semanais) no mesmo dia da semana
const naRotina = (s, i, t) => (s.recurring || []).some((r) => r.kind === 'weekly' && r.on && !r.flex && Number(r.wday) === i && norm(r.t) === norm(t));
function porNaRotina(st, i, t) {
  if (naRotina(st, i, t)) return false;
  const c = classify(t);
  if (c.newCat && !st.cats[c.newCat[0]]) st.cats[c.newCat[0]] = [c.newCat[1], nextColor(), 'ia'];
  st.recurring.push({ id: uid(), desde: today(), kind: 'weekly', t: t.charAt(0).toUpperCase() + t.slice(1), cat: c.cat, loja: 'Ambas', pts: 7, time: '', imp: false, on: true, cal: false, days: [true, true, true, true, true, true, true], wday: i, mday: '1' });
  return true;
}
function mexer(i, fn) {
  update((s) => {
    s.prioridades = dias(s).map((d) => ({ tema: d.tema, itens: d.itens.map((x) => ({ ...x })) }));
    fn(s.prioridades[i]);
  });
}

// ---------- Arrastar para ordenar: segura a linha e solta no lugar (também em outro dia) ----------
// Mouse: pela linha toda (um clique parado edita o texto). Celular: pelos pontinhos, para não atrapalhar a rolagem.
let arr = null;
const numerar = (l) => l.querySelectorAll('.prd-it').forEach((x, k) => { const n = x.querySelector('.prd-n'); if (n) n.textContent = k + 1; });
document.addEventListener('pointerdown', (e) => {
  const it = e.target.closest('.prd-it'); if (!it || e.button > 0) return;
  const naAlca = !!e.target.closest('.prd-g');
  if (!naAlca && (e.target.closest('button') || (e.target.closest('input, textarea') && e.pointerType !== 'mouse'))) return;
  arr = { it, l: it.parentElement, x0: e.clientX, y0: e.clientY, mov: false, id: e.pointerId };
  if (naAlca) e.preventDefault();
});
document.addEventListener('pointermove', (e) => {
  if (!arr || e.pointerId !== arr.id) return;
  const dx = e.clientX - arr.x0, dy = e.clientY - arr.y0;
  if (!arr.mov) {
    if (Math.hypot(dx, dy) < 6) return;
    arr.mov = true; document.activeElement?.blur?.(); window.getSelection()?.removeAllRanges();
    arr.it.classList.add('arrastando'); document.body.classList.add('prd-arrastando');
    try { arr.it.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
  }
  e.preventDefault();
  // em cima de qual dia está o ponteiro?
  arr.it.style.visibility = 'hidden';
  const sob = document.elementFromPoint(e.clientX, e.clientY);
  arr.it.style.visibility = '';
  const alvo = sob && sob.closest('.prc') && sob.closest('.prc').querySelector('.prd-l');
  const l = alvo || arr.l;
  const irmaos = [...l.querySelectorAll('.prd-it')].filter((x) => x !== arr.it);
  let antes = null;
  for (const x of irmaos) { const b = x.getBoundingClientRect(); if (e.clientY < b.top + b.height / 2) { antes = x; break; } }
  if (l !== arr.l || arr.it.nextElementSibling !== antes) {
    const r0 = arr.it.getBoundingClientRect();
    const tx = r0.left - (arr.it._tx || 0), ty = r0.top - (arr.it._ty || 0); // posição natural antes
    const vazio = l.querySelector('.prc-vz'); if (vazio) vazio.remove();
    l.insertBefore(arr.it, antes);
    arr.it.style.transform = '';
    const r1 = arr.it.getBoundingClientRect();
    arr.x0 += r1.left - tx; arr.y0 += r1.top - ty;
    const velho = arr.l; arr.l = l; numerar(velho); numerar(l);
  }
  arr.it._tx = e.clientX - arr.x0; arr.it._ty = e.clientY - arr.y0;
  arr.it.style.transform = `translate(${arr.it._tx}px, ${arr.it._ty}px)`;
}, { passive: false });
const soltar = () => {
  if (!arr) return;
  const { it, mov } = arr; arr = null;
  if (!mov) return;
  it.style.transform = ''; it._tx = it._ty = 0; it.classList.remove('arrastando'); document.body.classList.remove('prd-arrastando');
  const ordem = [...document.querySelectorAll('.prd-l[data-dia]')].map((l) => [Number(l.dataset.dia), [...l.querySelectorAll('.prd-it')].map((x) => x.dataset.id)]);
  update((s) => {
    const atual = dias(s), por = new Map();
    atual.forEach((d) => d.itens.forEach((x) => por.set(x.id, x)));
    s.prioridades = atual.map((d, i) => { const o = ordem.find(([k]) => k === i); return { tema: d.tema, itens: o ? o[1].map((id) => por.get(id)).filter(Boolean) : d.itens }; });
  });
};
document.addEventListener('pointerup', soltar);
document.addEventListener('pointercancel', soltar);

export function render() {
  const hoje = dow(today());
  const s = get();
  const ds = dias(s);
  const faltam = (d, i) => d.itens.filter((x) => !naRotina(s, i, x.t)).length;
  const col = (d, i) => `<section class="prc ${i === hoje ? 'hoje' : ''}" data-dia="${i}">
      <div class="prc-cab"><div class="prc-l1"><span class="prc-nome">${NOMES[i]}</span>${i === hoje ? '<span class="pr-hoje">Hoje</span>' : ''}<span class="grow"></span>${d.itens.length ? `<span class="prd-q">${d.itens.length}</span>` : ''}</div>
        <input class="pr-tema" value="${esc(d.tema)}" data-ch="tema" data-i="${i}" placeholder="Tema · ex.: ${EX[i]}" maxlength="60" autocomplete="off" aria-label="Tema de ${NOMES[i]}"></div>
      <div class="prd-l" data-dia="${i}">
        ${d.itens.map((x, k) => `<div class="prd-it" data-id="${x.id}" title="${esc(x.t)}">
          <span class="prd-g" aria-hidden="true">${icon('grip', 12)}</span><span class="prd-n">${k + 1}</span>
          <textarea class="prd-t" rows="1" data-ch="txt" data-i="${i}" data-id="${x.id}" maxlength="140" aria-label="Prioridade ${k + 1} de ${NOMES[i]}">${esc(x.t)}</textarea><span class="prd-acs">
          ${naRotina(s, i, x.t) ? `<span class="prd-rot on" title="Já está nas suas atividades semanais de ${NOMES[i].toLowerCase()}">${icon('check', 11)}</span>`
            : `<button class="prd-rot" data-a="rotina" data-i="${i}" data-id="${x.id}" title="Pôr na rotina: atividade semanal de ${NOMES[i].toLowerCase()}" aria-label="Pôr na rotina">${icon('plus', 11)}</button>`}
          <button class="ibtn pr-b" data-a="tirar" data-i="${i}" data-id="${x.id}" title="Tirar" aria-label="Tirar">${icon('x', 11)}</button></span></div>`).join('')
        || '<div class="prc-vz">Sem prioridades</div>'}
      </div>
      <label class="prc-add">${icon('plus', 12)}<input data-enter="add" data-i="${i}" placeholder="Adicionar" maxlength="140" autocomplete="off" aria-label="Nova prioridade de ${NOMES[i]}"></label>
      ${faltam(d, i) > 1 ? `<button class="lnk tiny prc-tudo" data-a="rotinaDia" data-i="${i}" title="Criar uma atividade semanal de ${NOMES[i].toLowerCase()} para cada prioridade">Pôr todas na rotina</button>` : ''}
    </section>`;
  // altura do texto conforme o conteúdo e, no celular, já mostra a coluna de hoje
  setTimeout(() => {
    document.querySelectorAll('.prd-t').forEach((t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; });
    const g = document.querySelector('.prc-grid'), h = document.querySelector('.prc.hoje');
    if (g && h && g.scrollWidth > g.clientWidth && !g.dataset.ok) { g.dataset.ok = 1; g.scrollLeft = h.offsetLeft - g.offsetLeft - 8; }
  }, 0);
  return {
    html: `${header('Prioridades', 'O que é prioridade em cada dia da semana · arraste para mudar a ordem (o 1 é o mais importante)')}
      <div class="prc-grid">${[0, 1, 2, 3, 4, 5, 6].map((i) => col(ds[i], i)).join('')}</div>`,
    on: {
      add: (v, d) => {
        const t = String(v || '').trim();
        if (!t) return;
        mexer(Number(d.i), (dia) => { dia.itens.push({ id: uid(), t }); });
        setTimeout(() => document.querySelector(`.prc[data-dia="${d.i}"] .prc-add input`)?.focus(), 80);
      },
      rotina: (d) => {
        const i = Number(d.i); const x = dias(get())[i].itens.find((y) => y.id === d.id); if (!x) return;
        update((st) => { porNaRotina(st, i, x.t); });
        toast('Na rotina: toda ' + NOMES[i].toLowerCase() + ' · ' + x.t);
      },
      rotinaDia: (d) => {
        const i = Number(d.i); const itens = dias(get())[i].itens; let n = 0;
        update((st) => { itens.forEach((x) => { if (porNaRotina(st, i, x.t)) n++; }); });
        toast(n + ' prioridade' + (n === 1 ? '' : 's') + ' na rotina de ' + NOMES[i].toLowerCase());
      },
      tema: (v, d) => mexer(Number(d.i), (dia) => { dia.tema = String(v).trim(); }),
      txt: (v, d) => {
        const t = String(v).trim();
        if (!t) { mexer(Number(d.i), (dia) => { dia.itens = dia.itens.filter((x) => x.id !== d.id); }); return; }
        mexer(Number(d.i), (dia) => { const x = dia.itens.find((y) => y.id === d.id); if (x) x.t = t; });
      },
      tirar: (d) => comDesfazer('prio-del:' + d.id, `[data-id="${d.id}"]`, 'excluir', () => mexer(Number(d.i), (dia) => { dia.itens = dia.itens.filter((x) => x.id !== d.id); }), 'Prioridade tirada')
    }
  };
}

// as prioridades de um dia (para consulta)
export const prioridadesHoje = () => dias(get())[dow(today())];
export const prioridadesDe = (d) => dias(get())[dow(d)];
