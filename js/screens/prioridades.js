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

// níveis de prioridade: cada item tem um (toque no selo para trocar); a coluna ordena Alta > Média > Baixa
const NIV = { alta: ['Alta', 0], media: ['Média', 1], baixa: ['Baixa', 2] };
const nivel = (x) => (NIV[x.nv] ? x.nv : 'media');
const PROX = { alta: 'media', media: 'baixa', baixa: 'alta' };

export function render() {
  const hoje = dow(today());
  const s = get();
  const ds = dias(s);
  const faltam = (d, i) => d.itens.filter((x) => !naRotina(s, i, x.t)).length;
  const conta = (d) => ['alta', 'media', 'baixa'].map((n) => [n, d.itens.filter((x) => nivel(x) === n).length]).filter(([, c]) => c);
  const col = (d, i) => {
    const itens = d.itens.map((x, k) => ({ x, k })).sort((a, b) => NIV[nivel(a.x)][1] - NIV[nivel(b.x)][1] || a.k - b.k);
    return `<section class="prc ${i === hoje ? 'hoje' : ''}" data-dia="${i}">
      <div class="prc-cab"><div class="prc-l1"><span class="prc-nome">${NOMES[i]}</span>${i === hoje ? '<span class="pr-hoje">Hoje</span>' : ''}<span class="grow"></span>
        ${conta(d).map(([n, c]) => `<span class="prc-q n-${n}" title="${c} de prioridade ${NIV[n][0].toLowerCase()}">${c}</span>`).join('')}</div>
        <input class="pr-tema" value="${esc(d.tema)}" data-ch="tema" data-i="${i}" placeholder="Tema · ex.: ${EX[i]}" maxlength="60" autocomplete="off" aria-label="Tema de ${NOMES[i]}"></div>
      <div class="prc-l">
        ${itens.map(({ x }) => { const n = nivel(x); return `<div class="prc-it n-${n}" data-id="${x.id}">
          <div class="prc-top"><button class="prc-nv n-${n}" data-a="nivel" data-i="${i}" data-id="${x.id}" title="Toque para mudar a prioridade">${NIV[n][0]}</button><span class="grow"></span>
            ${naRotina(s, i, x.t) ? `<span class="prc-rot on" title="Já está nas suas atividades semanais de ${NOMES[i].toLowerCase()}">${icon('check', 11)} rotina</span>`
              : `<button class="prc-rot" data-a="rotina" data-i="${i}" data-id="${x.id}" title="Criar como atividade semanal de ${NOMES[i].toLowerCase()}">${icon('plus', 11)} rotina</button>`}
            <button class="ibtn pr-b" data-a="tirar" data-i="${i}" data-id="${x.id}" title="Tirar" aria-label="Tirar">${icon('x', 12)}</button></div>
          <textarea class="prc-t" rows="1" data-ch="txt" data-i="${i}" data-id="${x.id}" maxlength="140" aria-label="Prioridade de ${NOMES[i]}">${esc(x.t)}</textarea></div>`; }).join('')
        || '<div class="prc-vz">Sem prioridades</div>'}
      </div>
      <label class="prc-add">${icon('plus', 14)}<input data-enter="add" data-i="${i}" placeholder="Adicionar" maxlength="140" autocomplete="off" aria-label="Nova prioridade de ${NOMES[i]}"></label>
      ${faltam(d, i) > 1 ? `<button class="lnk tiny prc-tudo" data-a="rotinaDia" data-i="${i}" title="Criar uma atividade semanal de ${NOMES[i].toLowerCase()} para cada prioridade">Pôr todas na rotina</button>` : ''}
    </section>`;
  };
  // ajusta a altura dos textos e, no celular, já mostra a coluna de hoje
  setTimeout(() => {
    document.querySelectorAll('.prc-t').forEach((t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; });
    const g = document.querySelector('.prc-grid'), h = document.querySelector('.prc.hoje');
    if (g && h && g.scrollWidth > g.clientWidth && !g.dataset.ok) { g.dataset.ok = 1; g.scrollLeft = h.offsetLeft - g.offsetLeft - 8; }
  }, 0);
  return {
    html: `${header('Prioridades', 'O que é prioridade em cada dia da semana')}
      <div class="prc-leg"><span class="prc-nv n-alta">Alta</span><span class="prc-nv n-media">Média</span><span class="prc-nv n-baixa">Baixa</span><span class="tiny">Toque no selo para mudar a prioridade</span></div>
      <div class="prc-grid">${[0, 1, 2, 3, 4, 5, 6].map((i) => col(ds[i], i)).join('')}</div>`,
    on: {
      add: (v, d) => {
        const t = String(v || '').trim();
        if (!t) return;
        mexer(Number(d.i), (dia) => { dia.itens.push({ id: uid(), t, nv: 'media' }); });
        setTimeout(() => document.querySelector(`[data-dia="${d.i}"] .prc-add input`)?.focus(), 80);
      },
      nivel: (d) => mexer(Number(d.i), (dia) => { const x = dia.itens.find((y) => y.id === d.id); if (x) x.nv = PROX[nivel(x)]; }),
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
