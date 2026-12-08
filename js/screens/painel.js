// Painel: nota de 0 a 100 de cada menu na semana ou no mês, em ranking:
// primeiro o que precisa de mais atenção (da pior para a melhor), depois o que está bom.
import { get, LOJAS } from '../store.js';
import { header, bar, pctColor, icon, refresh } from '../ui.js';
import { occurrences, elegivel } from '../logic.js';
import { today, monthKey, monthName, monthLen, addDays, addMonths, weekStart, br, esc } from '../util.js';
import { monthIndicator } from './manutencao.js';
import { comprasIndicador } from './compras.js';
import { diasDe } from './agenda.js';

const ui = { per: 'semana', ref: null };
const BOM = 80; // a partir daqui está bom
const nota = (feito, tot) => (!tot ? 100 : feito >= tot ? 100 : Math.min(99, Math.floor((feito / tot) * 100)));

function periodo() {
  const t = today();
  const ref = ui.ref || t;
  if (ui.per === 'semana') { const ini = weekStart(ref); return { ini, fim: addDays(ini, 6), nome: 'Semana de ' + br(ini) + ' a ' + br(addDays(ini, 6)), atual: ini === weekStart(t) }; }
  const mk = monthKey(ref);
  return { ini: mk + '-01', fim: mk + '-' + String(monthLen(mk)).padStart(2, '0'), mk, nome: monthName(mk) + ' ' + mk.slice(0, 4), atual: mk === monthKey(t) };
}

function indicadores(p) {
  const s = get();
  const t = today();
  const { ini, fim } = p;
  const ate = fim < t ? fim : t; // o que já venceu no período
  const noPer = (d) => !!d && d >= ini && d <= fim;
  const L = [];
  const add = (rota, ic, nome, feito, tot, txt, pct) => { if (tot) L.push({ rota, ic, nome, feito, tot, txt: txt || `${feito} de ${tot}`, pct: pct ?? nota(feito, tot) }); };

  // Rotina (recorrentes) que já venceu no período
  const desde = s.createdAt && s.createdAt > ini ? s.createdAt : ini;
  const occ = desde <= ate ? occurrences(desde, ate) : [];
  add('tarefas', 'clock', 'Rotina (recorrentes)', occ.filter((o) => o.done).length, occ.length);

  // Dias encerrados: média do percentual de cada dia fechado
  const dias = Object.entries(s.dias || {}).filter(([d]) => noPer(d));
  if (dias.length) add('inicio', 'home', 'Dias encerrados', dias.length, dias.length, `${dias.length} dia${dias.length > 1 ? 's' : ''} · média do que foi feito`, Math.round(dias.reduce((a, [, f]) => a + (f.pct ?? 100), 0) / dias.length));

  // To Do com data no período
  const td = s.todos.filter((x) => noPer(x.date));
  add('todo', 'todo', 'To Do', td.filter((x) => x.done).length, td.length);

  // Manutenção e Compras: no mês, os mesmos indicadores das telas; na semana, o que vencia nela (e o atrasado)
  if (p.mk) {
    const mn = monthIndicator(p.mk);
    add('manutencao', 'wrench', 'Manutenção', mn.feitas, mn.tot, `${mn.feitas} de ${mn.tot} concluídas${mn.pend ? ' · ' + mn.pend + ' pendente' + (mn.pend > 1 ? 's' : '') : ''}`, mn.pct);
  } else {
    const ef = (m) => m.newDue || m.due;
    const mw = s.maint.filter((m) => noPer(ef(m)) || (m.state !== 'done' && ef(m) < ini) || (m.state === 'done' && noPer(m.doneAt)));
    add('manutencao', 'wrench', 'Manutenção', mw.filter((m) => m.state === 'done').length, mw.length, null);
  }
  if (p.mk && p.atual) {
    const cp = comprasIndicador('Todos');
    add('compras', 'cart', 'Compras', cp.recebidos, cp.tot, `${cp.recebidos} de ${cp.tot} recebidos`, cp.pct);
  } else {
    const cw = (s.compras || []).filter((c) => noPer(c.recebidoEm) || (c.status !== 'recebido' && (c.criado || '') <= fim) || noPer(c.criado));
    add('compras', 'cart', 'Compras', cw.filter((c) => c.status === 'recebido' && c.recebidoEm <= fim).length, cw.length, null);
  }

  // Feedbacks do mês (só quem é elegível)
  const mkFb = monthKey(p.ini > t ? t : p.ini);
  const eleg = LOJAS.flatMap((l) => s.team[l] || []).filter(elegivel);
  add('pessoas', 'chat', 'Feedbacks do mês', eleg.filter((pp) => s.fb[mkFb + '|' + pp.id]).length, eleg.length);

  // Passaporte e APE com prazo no período (e os atrasados de antes)
  const pe = (s.people || []).filter((x) => noPer(x.due) || (x.due < ini && (!x.done || noPer(x.doneAt))));
  add('pessoas', 'users', 'Passaporte e APE', pe.filter((x) => x.done).length, pe.length);

  // Extras: dias trabalhados no período já pagos
  const ex = (s.extras || []).filter((x) => x.status !== 'descartado').flatMap((x) => diasDe(x).filter((d) => noPer(d.data)).map((d) => !!(x.pago || d.pago)));
  add('agenda', 'clock', 'Extras pagos', ex.filter(Boolean).length, ex.length, `${ex.filter(Boolean).length} de ${ex.length} dias pagos`);

  // Eventos do período com nota emitida
  const ev = (s.eventos || []).filter((e) => noPer(e.data) && e.data <= t);
  add('agenda', 'cal', 'Eventos com nota emitida', ev.filter((e) => e.notaEmitida).length, ev.length);

  // Documentos em dia
  const dc = (s.docs || []).filter((d) => d.validade);
  add('documentos', 'doc', 'Documentos em dia', dc.filter((d) => d.validade >= t).length, dc.length);

  // Atas: pautas, reuniões e perguntas
  const pa = (s.pautas || []).filter((x) => noPer(x.criado) || noPer(x.discutidaEm) || (x.status !== 'discutida' && (x.criado || '') <= fim));
  add('atas', 'flag', 'Pautas conversadas', pa.filter((x) => x.status === 'discutida').length, pa.length);
  const re = (s.reunioes || []).filter((r) => noPer(r.data) && r.data <= t);
  add('atas', 'users', 'Reuniões realizadas', re.filter((r) => r.status === 'realizada').length, re.length);
  const pg = (s.perguntas || []).filter((q) => noPer(q.criado) || noPer(q.respondidaEm) || (q.status !== 'respondida' && (q.criado || '') <= fim));
  add('atas', 'help', 'Perguntas respondidas', pg.filter((q) => q.status === 'respondida').length, pg.length);

  return L;
}

export function render() {
  const p = periodo();
  const L = indicadores(p);
  const geral = L.length ? Math.round(L.reduce((a, x) => a + x.pct, 0) / L.length) : null;
  const atencao = L.filter((x) => x.pct < BOM).sort((a, b) => a.pct - b.pct || b.tot - a.tot);
  const bom = L.filter((x) => x.pct >= BOM).sort((a, b) => b.pct - a.pct || b.tot - a.tot);
  const linha = (x, i) => `<a class="rk-l" href="#/${x.rota}" title="Abrir ${esc(x.nome)}">
      <span class="rk-n">${i + 1}</span>
      <span class="rk-ic" style="color:${pctColor(x.pct)}">${icon(x.ic, 15)}</span>
      <span class="rk-t"><span class="rk-top"><b>${esc(x.nome)}</b><span class="rk-p" style="color:${pctColor(x.pct)}">${x.pct}</span></span>
        ${bar(x.pct, pctColor(x.pct), 4)}<span class="rk-m">${esc(x.txt)}</span></span></a>`;
  const nav = `<div class="rk-nav"><button class="ibtn" data-a="ant" aria-label="Período anterior">${icon('back', 16)}</button><b>${esc(p.nome)}</b><button class="ibtn" data-a="prox" aria-label="Próximo período" ${p.atual ? 'disabled style="opacity:.3"' : ''}>${icon('next', 16)}</button>${p.atual ? '' : '<button class="lnk small" data-a="hoje">voltar para agora</button>'}</div>`;
  return {
    html: `${header('Painel', 'Nota de 0 a 100 de cada parte, em ranking')}
      <div class="seg rk-seg" role="group" aria-label="Período">${[['semana', 'Semana'], ['mes', 'Mês']].map(([v, l]) => `<button class="${ui.per === v ? 'on' : ''}" data-a="per" data-v="${v}" aria-pressed="${ui.per === v}">${l}</button>`).join('')}</div>
      ${nav}
      <section class="card rk-geral"><div><div class="small">Nota geral ${ui.per === 'semana' ? 'da semana' : 'do mês'}</div><div class="tiny">média de ${L.length} parte${L.length === 1 ? '' : 's'} com algo no período</div></div>
        <b class="rk-g" style="color:${geral === null ? 'var(--dim)' : pctColor(geral)}">${geral === null ? '—' : geral}</b></section>
      <div class="rk-cols">
        <section class="card"><div class="card-h"><span class="t">Precisa de mais atenção</span><span class="small">${atencao.length}</span></div>
          ${atencao.map(linha).join('') || '<div class="empty">Nada abaixo de ' + BOM + '. Tudo em ordem!</div>'}</section>
        <section class="card"><div class="card-h"><span class="t">Está bom</span><span class="small">${bom.length}</span></div>
          ${bom.map(linha).join('') || '<div class="empty">Nada chegou a ' + BOM + ' ainda.</div>'}</section>
      </div>
      <div class="tiny mt8">Está bom a partir de ${BOM}. Clique numa linha para abrir o menu.</div>`,
    on: {
      per: (d) => { ui.per = d.v; ui.ref = null; refresh(); },
      ant: () => { const p0 = periodo(); ui.ref = ui.per === 'semana' ? addDays(p0.ini, -7) : addMonths(p0.mk, -1) + '-01'; refresh(); },
      prox: () => { const p0 = periodo(); if (p0.atual) return; ui.ref = ui.per === 'semana' ? addDays(p0.ini, 7) : addMonths(p0.mk, 1) + '-01'; if (ui.ref >= (ui.per === 'semana' ? weekStart(today()) : monthKey(today()) + '-01')) ui.ref = null; refresh(); },
      hoje: () => { ui.ref = null; refresh(); }
    }
  };
}
