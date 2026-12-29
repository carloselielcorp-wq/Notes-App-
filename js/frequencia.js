// Marcação das rotinas (diárias, semanais e mensais), usada no painel Rotinas e no cartão Atividades do Início.
// Feito fica em recDone (os registros de sempre); "não fiz" e "folga" ficam em recEst.
// O X vermelho de quem passou do dia sem preencher não é gravado: é calculado, então dá para corrigir depois.
import { get, update } from './store.js';
import { icon, pctColor, openSheet, closeSheet } from './ui.js';
import { occurrences, recLevel, addLog, removeLog } from './logic.js';
import { today, nowTime, addDays, weekStart, monthKey, dow, br, esc, DOW_SHORT, DOW_FULL } from './util.js';

// ---------- Situação ----------
// a contagem começa quando a rotina (ou o app) passou a existir; antes disso o dia em branco não é falta
const valia = (o) => o.due >= (get().createdAt || '') && o.due >= (o.r.desde || '');
// 'feito' | 'nao' | 'folga' | 'falta' (passou do dia sem preencher) | '' (em branco)
export const situacao = (o) => o.est || (o.due < today() && valia(o) ? 'falta' : '');
// diária: até hoje; semanal e mensal: dá para adiantar dentro da semana ou do mês atual
const liberada = (o) => o.done || (o.r.kind === 'daily' ? o.due <= today() : o.r.kind === 'weekly' ? weekStart(o.due) <= weekStart(today()) : monthKey(o.due) <= monthKey(today()));
const NOME = { feito: 'feito', nao: 'não fiz', folga: 'folga', falta: 'não preenchido no dia', '': 'em branco' };

// Conformidade: feitas ÷ (feitas + não feitas). Folga e o que ainda está no prazo não entram.
export function conformidade(l) {
  const st = l.map(situacao);
  const f = st.filter((x) => x === 'feito').length, n = f + st.filter((x) => x === 'nao' || x === 'falta').length;
  return { f, n, folgas: st.filter((x) => x === 'folga').length, pct: n ? Math.round((f / n) * 100) : null };
}

// ---------- Marcar ----------
function gravar(s, o, est) {
  s.recEst = s.recEst || {};
  delete s.recEst[o.key];
  if (est === 'feito') {
    if (s.recDone[o.key]) return;
    // marcar um período que já passou registra naquele dia, sem hora (não vira "feita hoje")
    const t = today(), k = o.r.kind;
    const antes = o.due < t && (k === 'daily' || (k === 'weekly' ? weekStart(o.due) < weekStart(t) : monthKey(o.due) < monthKey(t)));
    const quando = { date: antes ? o.due : t, time: antes ? '' : nowTime() };
    s.recDone[o.key] = quando;
    addLog(s, { id: 'rec:' + o.key, title: o.r.t, cat: o.r.cat, pts: o.r.pts, src: 'rec', due: o.due, kind: k, recId: o.r.id, level: recLevel(o.r, o.due), ...quando });
    return;
  }
  if (s.recDone[o.key]) { delete s.recDone[o.key]; removeLog(s, 'rec:' + o.key); }
  if (est) s.recEst[o.key] = est;
}
const marcar = (o, est) => update((s) => gravar(s, o, est));

// Cada toque passa para a próxima opção: em branco → feito → não fiz → folga → em branco
export function tocar(id, due) {
  const o = occurrences(due, due, null, true).find((x) => x.r.id === id);
  if (!o) return;
  const st = situacao(o), diaria = o.r.kind === 'daily';
  if (st === 'folga') { if (diaria) perguntarFolga(due, o); else marcar(o, ''); return; }
  if (!liberada(o)) { if (diaria) perguntarFolga(due, o); else marcar(o, 'folga'); return; } // ainda não chegou: só dá para programar folga
  if (st === 'feito') marcar(o, 'nao');
  else if (st === 'nao') { if (diaria) perguntarFolga(due, o); else marcar(o, 'folga'); }
  else marcar(o, 'feito');
}

// Folga vale para a coluna inteira (todas as diárias do dia) ou só para uma rotina: pergunta antes de mudar.
export function perguntarFolga(d, o = null) {
  const dia = occurrences(d, d, 'daily', true).filter((x) => !x.done);
  const emFolga = dia.filter((x) => x.est === 'folga');
  const tirar = o ? o.est === 'folga' : dia.length > 0 && emFolga.length === dia.length;
  const quando = `${DOW_FULL[dow(d)]}, ${br(d)}`;
  if (tirar && o && emFolga.length === 1) { marcar(o, ''); return; }
  const feitas = occurrences(d, d, 'daily').filter((x) => x.done).length;
  const todos = (est, l) => { update((s) => l.forEach((x) => gravar(s, x, est))); closeSheet(); };
  openSheet(() => ({
    html: `<div class="sheet-t">${tirar ? 'Tirar a folga' : 'Folga'} · ${quando}</div>
      <div class="small mb8" style="line-height:1.5">${tirar ? 'A folga sai do dia inteiro ou só desta rotina?' : o ? 'A folga vale para o dia inteiro ou só para esta rotina?' : 'Marcar folga em todas as rotinas diárias deste dia?'}${!tirar && feitas ? ' O que já está feito continua feito.' : ''}</div>
      <div class="bj-ops"><button class="btn primary" data-a="dia">${tirar ? 'Tirar do dia inteiro' : 'Dia inteiro'}</button>
        ${o ? `<button class="btn" data-a="uma">Só “${esc(o.r.t)}”</button>` : ''}
        ${o && !tirar && o.est === 'nao' ? `<button class="btn" data-a="limpar">${situacao({ ...o, est: '' }) === 'falta' ? 'Não é folga: manter como não fiz' : 'Não é folga: deixar em branco'}</button>` : ''}
        <button class="btn" data-a="cancelar">Cancelar</button></div>`,
    on: {
      dia: () => todos(tirar ? '' : 'folga', tirar ? emFolga : dia),
      uma: () => todos(tirar ? '' : 'folga', [o]),
      limpar: () => todos('', [o]),
      cancelar: () => closeSheet()
    }
  }));
}

// ---------- Desenho ----------
export const marca = (st, n = 12) => (st === 'feito' ? icon('check', n, 'stroke-width="3.2"') : st === 'nao' || st === 'falta' ? icon('x', n, 'stroke-width="3"') : st === 'folga' ? 'F' : '');
const attrs = (o, quando) => `data-a="rotMarca" data-id="${o.r.id}" data-d="${o.due}" aria-label="${esc(o.r.t)}, ${quando}: ${NOME[situacao(o)]}" title="${quando} · ${NOME[situacao(o)]}"`;

// um dia de uma diária
export function celula(o, d) {
  const c = ['bj-c', d === today() ? 'hoje' : '', dow(d) > 4 ? 'fds' : ''].join(' ');
  if (!o) return `<i class="${c}"></i>`;
  const st = situacao(o);
  return `<button class="${c}" ${attrs(o, DOW_SHORT[dow(d)] + ' ' + br(d))}><span class="bj-q ${st} ${!st && d > today() ? 'fut' : ''}">${marca(st)}</span></button>`;
}
// semanal ou mensal: uma faixa só, como uma coluna mesclada, ocupando "span" dias
export function faixa(o, span, texto) {
  const st = situacao(o), sem = o.r.kind === 'weekly';
  const quando = sem ? `semana de ${br(weekStart(o.due))} a ${br(addDays(weekStart(o.due), 6))}` : 'mês ' + o.due.slice(5, 7);
  return `<button class="bj-f" style="grid-column:span ${span}" ${attrs(o, quando)}><span class="bj-b ${st} ${!st && !liberada(o) ? 'fut' : ''}"><span class="bj-r">${marca(st)}${texto ? `<em>${texto}</em>` : ''}</span></span></button>`;
}

// ---------- Cartão Atividades do Início: sempre por semana ----------
// kind: 'daily' | 'weekly' · off: quantas semanas para trás ou para a frente a partir do dia D
export function freqHtml(kind, D, off) {
  const t = today(), ini = addDays(weekStart(D), off * 7), fim = addDays(ini, 6), atual = weekStart(t);
  const dias = Array.from({ length: 7 }, (_, i) => addDays(ini, i));
  const nome = ini === atual ? 'Esta semana' : ini === addDays(atual, -7) ? 'Semana passada' : br(ini) + ' a ' + br(fim);
  const occ = occurrences(ini, fim, kind, true);
  const rs = [...new Set(occ.map((o) => o.r))];
  if (kind === 'weekly') occ.sort((x, y) => x.due.localeCompare(y.due)), rs.sort((x, y) => occ.findIndex((o) => o.r === x) - occ.findIndex((o) => o.r === y));
  const g = conformidade(occ);
  const linha = (r) => {
    const l = occ.filter((o) => o.r === r), c = conformidade(l);
    const info = [r.time ? esc(r.time) : '', kind === 'daily' && c.n ? `${c.f} de ${c.n}` : '', kind === 'weekly' && !r.flex ? 'até ' + DOW_FULL[dow(l[0].due)] : ''].filter(Boolean).join(' · ');
    return `<div class="fq-l"><div class="fq-n"><span>${esc(r.t)}</span>${info ? `<small>${info}</small>` : ''}</div>${kind === 'weekly' ? faixa(l[0], 7, '') : dias.map((d) => celula(l.find((o) => o.due === d), d)).join('')}</div>`;
  };
  // diárias: primeiro as que são do dia escolhido, depois as dos outros dias da semana
  const doDia = kind === 'daily' && !off ? rs.filter((r) => occ.some((o) => o.r === r && o.due === D)) : rs;
  const outras = rs.filter((r) => !doDia.includes(r));
  return `<div class="fq">
      <div class="fq-top"><button class="ds-nav" data-a="fqNav" data-n="-1" aria-label="Semana anterior" title="Semana anterior">${icon('back', 12)}</button>
        <b class="fq-p" aria-live="polite">${nome}</b>
        <button class="ds-nav" data-a="fqNav" data-n="1" aria-label="Próxima semana" title="Próxima semana" ${ini >= atual ? 'disabled' : ''}>${icon('next', 12)}</button>
        ${off ? '<button class="lnk fq-volta" data-a="fqVolta">Voltar</button>' : ''}
        ${g.pct === null ? '' : `<span class="fq-pct">${g.f} de ${g.n} · <b style="color:${pctColor(g.pct)}">${g.pct}%</b></span>`}</div>
      ${rs.length ? `<div class="fq-l fq-cab" aria-hidden="true"><span></span>${dias.map((d) => `<span class="fq-d ${d === t ? 'hoje' : ''}">${d === t ? 'hoje' : DOW_SHORT[dow(d)]}<b>${Number(d.slice(8))}</b></span>`).join('')}</div>
      ${doDia.map(linha).join('')}${outras.length ? `${doDia.length ? '<div class="fq-sec">Outros dias da semana</div>' : ''}${outras.map(linha).join('')}` : ''}` : `<div class="empty">Nenhuma atividade ${kind === 'daily' ? 'diária' : 'semanal'} nesta semana.</div>`}</div>`;
}
