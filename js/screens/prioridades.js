// Prioridades dos dias: para cada dia da semana, a lista do que deve ser feito (só texto)
// e o tema do dia (ex.: segunda = dia de contagem, terça = dia de manutenção).
import { get, update } from '../store.js';
import { header, icon, comDesfazer } from '../ui.js';
import { today, dow, esc, uid } from '../util.js';

const NOMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const EX = ['Dia de contagem', 'Dia de manutenção', 'Dia de compras', 'Dia de feedbacks', 'Dia de notas', 'Dia de escala', 'Folga'];

const dias = (s) => { const p = s.prioridades || []; return NOMES.map((_, i) => ({ tema: (p[i] && p[i].tema) || '', itens: (p[i] && p[i].itens) || [] })); };
function mexer(i, fn) {
  update((s) => {
    s.prioridades = dias(s).map((d) => ({ tema: d.tema, itens: d.itens.map((x) => ({ ...x })) }));
    fn(s.prioridades[i]);
  });
}

export function render() {
  const hoje = dow(today());
  const ds = dias(get());
  const card = (d, i) => `<section class="card pr-dia ${i === hoje ? 'hoje' : ''}" data-dia="${i}">
      <div class="pr-cab"><span class="pr-nome">${NOMES[i]}</span>${i === hoje ? '<span class="pr-hoje">Hoje</span>' : ''}
        <input class="pr-tema" value="${esc(d.tema)}" data-ch="tema" data-i="${i}" placeholder="Tema do dia · ex.: ${EX[i]}" maxlength="60" autocomplete="off" aria-label="Tema de ${NOMES[i]}"></div>
      <div class="tlist">
        ${d.itens.map((x, k) => `<div class="tl pr-it" data-id="${x.id}"><span class="pr-n">${k + 1}</span>
          <input class="pr-t" value="${esc(x.t)}" data-ch="txt" data-i="${i}" data-id="${x.id}" maxlength="140" autocomplete="off" aria-label="Prioridade ${k + 1} de ${NOMES[i]}">
          ${k ? `<button class="ibtn pr-b" data-a="subir" data-i="${i}" data-id="${x.id}" title="Subir" aria-label="Subir">${icon('chev', 13)}</button>` : ''}
          <button class="ibtn pr-b" data-a="tirar" data-i="${i}" data-id="${x.id}" title="Tirar" aria-label="Tirar">${icon('x', 13)}</button></div>`).join('')}
        <label class="tl tl-add">${icon('plus', 15)}<input data-enter="add" data-i="${i}" placeholder="Adicionar prioridade" maxlength="140" autocomplete="off" aria-label="Nova prioridade de ${NOMES[i]}"></label>
      </div></section>`;
  const ordem = [0, 1, 2, 3, 4, 5, 6]; // segunda a domingo; o dia de hoje fica destacado
  return {
    html: `${header('Prioridades', 'O que é prioridade em cada dia da semana')}
      <div class="pr-grid">${ordem.map((i) => card(ds[i], i)).join('')}</div>`,
    on: {
      add: (v, d) => {
        const t = String(v || '').trim();
        if (!t) return;
        mexer(Number(d.i), (dia) => { dia.itens.push({ id: uid(), t }); });
        setTimeout(() => document.querySelector(`[data-dia="${d.i}"] .tl-add input`)?.focus(), 80);
      },
      tema: (v, d) => mexer(Number(d.i), (dia) => { dia.tema = String(v).trim(); }),
      txt: (v, d) => {
        const t = String(v).trim();
        if (!t) { mexer(Number(d.i), (dia) => { dia.itens = dia.itens.filter((x) => x.id !== d.id); }); return; }
        mexer(Number(d.i), (dia) => { const x = dia.itens.find((y) => y.id === d.id); if (x) x.t = t; });
      },
      subir: (d) => mexer(Number(d.i), (dia) => { const k = dia.itens.findIndex((x) => x.id === d.id); if (k > 0) dia.itens.splice(k - 1, 0, dia.itens.splice(k, 1)[0]); }),
      tirar: (d) => comDesfazer('prio-del:' + d.id, `[data-id="${d.id}"]`, 'excluir', () => mexer(Number(d.i), (dia) => { dia.itens = dia.itens.filter((x) => x.id !== d.id); }), 'Prioridade tirada')
    }
  };
}

// para o Início / avisos: as prioridades de hoje
export const prioridadesHoje = () => dias(get())[dow(today())];
export const prioridadesDe = (d) => dias(get())[dow(d)];
// faixa do Início com as prioridades do dia que está aberto (some se o dia não tiver nada)
export function faixaPrioridades(d, rotulo) {
  const p = prioridadesDe(d);
  if (!p.tema && !p.itens.length) return '';
  return `<a class="pr-faixa" href="#/prioridades" title="Editar as prioridades dos dias">
      <div class="pr-fx-cab">${icon('flag', 14)}<b>Prioridades ${esc(rotulo)}</b>${p.tema ? `<span class="pr-fx-tema">${esc(p.tema)}</span>` : ''}</div>
      ${p.itens.length ? `<ol class="pr-fx-l">${p.itens.map((x) => `<li>${esc(x.t)}</li>`).join('')}</ol>` : ''}</a>`;
}
