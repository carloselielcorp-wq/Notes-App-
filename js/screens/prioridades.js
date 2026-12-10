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
const naRotina = (s, i, t) => (s.recurring || []).some((r) => r.kind === 'weekly' && r.on && Number(r.wday) === i && norm(r.t) === norm(t));
function porNaRotina(st, i, t) {
  if (naRotina(st, i, t)) return false;
  const c = classify(t);
  if (c.newCat && !st.cats[c.newCat[0]]) st.cats[c.newCat[0]] = [c.newCat[1], nextColor(), 'ia'];
  st.recurring.push({ id: uid(), kind: 'weekly', t: t.charAt(0).toUpperCase() + t.slice(1), cat: c.cat, loja: 'Ambas', pts: 7, time: '', imp: false, on: true, cal: false, days: [true, true, true, true, true, true, true], wday: i, mday: '1' });
  return true;
}
function mexer(i, fn) {
  update((s) => {
    s.prioridades = dias(s).map((d) => ({ tema: d.tema, itens: d.itens.map((x) => ({ ...x })) }));
    fn(s.prioridades[i]);
  });
}

export function render() {
  const hoje = dow(today());
  const s = get();
  const ds = dias(s);
  const faltam = (d, i) => d.itens.filter((x) => !naRotina(s, i, x.t)).length;
  const card = (d, i) => `<section class="card pr-dia ${i === hoje ? 'hoje' : ''}" data-dia="${i}">
      <div class="pr-cab"><span class="pr-nome">${NOMES[i]}</span>${i === hoje ? '<span class="pr-hoje">Hoje</span>' : ''}
        ${faltam(d, i) > 1 ? `<button class="lnk tiny pr-tudo" data-a="rotinaDia" data-i="${i}" title="Criar uma atividade semanal de ${NOMES[i].toLowerCase()} para cada prioridade">Pôr todas na rotina</button>` : ''}
        <input class="pr-tema" value="${esc(d.tema)}" data-ch="tema" data-i="${i}" placeholder="Tema do dia · ex.: ${EX[i]}" maxlength="60" autocomplete="off" aria-label="Tema de ${NOMES[i]}"></div>
      <div class="tlist">
        ${d.itens.map((x, k) => `<div class="tl pr-it" data-id="${x.id}"><span class="pr-n">${k + 1}</span>
          <input class="pr-t" value="${esc(x.t)}" data-ch="txt" data-i="${i}" data-id="${x.id}" maxlength="140" autocomplete="off" aria-label="Prioridade ${k + 1} de ${NOMES[i]}">
          ${naRotina(s, i, x.t) ? `<span class="pr-rot on" title="Já está nas suas atividades semanais de ${NOMES[i].toLowerCase()}">${icon('check', 12)} na rotina</span>`
            : `<button class="pr-rot" data-a="rotina" data-i="${i}" data-id="${x.id}" title="Criar como atividade semanal de ${NOMES[i].toLowerCase()} (aparece no Início toda ${NOMES[i].toLowerCase()})">${icon('plus', 12)} rotina</button>`}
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
      subir: (d) => mexer(Number(d.i), (dia) => { const k = dia.itens.findIndex((x) => x.id === d.id); if (k > 0) dia.itens.splice(k - 1, 0, dia.itens.splice(k, 1)[0]); }),
      tirar: (d) => comDesfazer('prio-del:' + d.id, `[data-id="${d.id}"]`, 'excluir', () => mexer(Number(d.i), (dia) => { dia.itens = dia.itens.filter((x) => x.id !== d.id); }), 'Prioridade tirada')
    }
  };
}

// as prioridades de um dia (para consulta)
export const prioridadesHoje = () => dias(get())[dow(today())];
export const prioridadesDe = (d) => dias(get())[dow(d)];
