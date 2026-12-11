// Painel: nota de 0 a 100 de cada menu na semana ou no mês, em ranking:
// primeiro o que precisa de mais atenção (da pior para a melhor), depois o que está bom.
// Tocar num indicador abre o que está pendente ou com problema (a evidência da nota).
import { get, LOJAS } from '../store.js';
import { header, bar, pctColor, icon, refresh, lojaTabs } from '../ui.js';
import { occurrences, elegivel, extStatus } from '../logic.js';
import { today, monthKey, monthName, monthLen, addDays, addMonths, weekStart, br, esc, diffDays } from '../util.js';
import { monthIndicator } from './manutencao.js';
import { comprasIndicador } from './compras.js';
import { diasDe } from './agenda.js';

const ui = { per: 'semana', ref: null, loja: 'Todos', aberto: '' };
const daLoja = (x) => ui.loja === 'Todos' || x.loja === ui.loja || x.loja === 'Ambas';
const todas = () => ui.loja === 'Todos'; // partes sem loja (rotina, dias) só aparecem em Todas as lojas
const BOM = 80; // a partir daqui está bom
const nota = (feito, tot) => (!tot ? 100 : feito >= tot ? 100 : Math.min(99, Math.floor((feito / tot) * 100)));
const nm = (x) => x.titulo || x.assunto || x.pergunta || x.texto || x.text || x.t || x.nome || x.n || x.name || x.title || '(sem título)';
const lj = (x) => (todas() && x.loja ? x.loja : '');
const junta = (...xs) => xs.filter(Boolean).join(' · ');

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
  // pend: o que está pendente ou com problema ({ t, m, grave }); atencao: vai para "Precisa de mais atenção" mesmo com nota alta
  const add = (k, rota, ic, nome, feito, tot, txt, pend, pct, atencao) => {
    if (!tot) return;
    pend = (pend || []).sort((a, b) => (b.grave ? 1 : 0) - (a.grave ? 1 : 0));
    L.push({ k, rota, ic, nome, feito, tot, txt: txt || `${feito} de ${tot}`, pct: pct ?? nota(feito, tot), atencao: !!atencao, pend });
  };

  // Rotina (recorrentes) que já venceu no período
  if (todas()) {
    const desde = s.createdAt && s.createdAt > ini ? s.createdAt : ini;
    const occ = desde <= ate ? occurrences(desde, ate) : [];
    add('rotina', 'tarefas', 'clock', 'Rotina (recorrentes)', occ.filter((o) => o.done).length, occ.length, null,
      occ.filter((o) => !o.done).map((o) => ({ t: o.r.t, m: 'não feita · era para ' + br(o.due), grave: o.due < t })));
  }

  // Dias encerrados: média do percentual de cada dia fechado
  const dias = Object.entries(s.dias || {}).filter(([d]) => noPer(d));
  if (dias.length && todas()) add('dias', 'inicio', 'home', 'Dias encerrados', dias.length, dias.length, `${dias.length} dia${dias.length > 1 ? 's' : ''} · média do que foi feito`,
    dias.filter(([, f]) => (f.pct ?? 100) < 100).map(([d, f]) => ({ t: 'Dia ' + br(d), m: (f.pct ?? 100) + '% feito' + (f.pend ? ' · ' + f.pend + ' pendente' + (f.pend > 1 ? 's' : '') : ''), grave: (f.pct ?? 100) < 50 })),
    Math.round(dias.reduce((a, [, f]) => a + (f.pct ?? 100), 0) / dias.length));

  // To Do com data no período
  const td = s.todos.filter((x) => noPer(x.date) && (todas() || daLoja(x)));
  add('todo', 'todo', 'todo', 'To Do', td.filter((x) => x.done).length, td.length, null,
    td.filter((x) => !x.done).map((x) => ({ t: x.title, m: junta(x.date < t ? 'atrasada desde ' + br(x.date) : 'para ' + br(x.date), lj(x)), grave: x.date < t })));

  // Manutenção: no mês, o mesmo indicador da tela; na semana, o que vencia nela (e o atrasado)
  const ef = (m) => m.newDue || m.due;
  const mLinha = (m) => ({ t: m.title, m: junta(m.state === 'wait' ? '⏸ ' + (m.reason || 'aguardando') : ef(m) < t ? 'atrasada desde ' + br(ef(m)) : 'prazo ' + br(ef(m)), lj(m)), grave: m.state !== 'wait' && ef(m) < t });
  if (p.mk) {
    const mn = monthIndicator(p.mk, ui.loja);
    const mp = s.maint.filter(daLoja).filter((m) => m.state !== 'done' && ((m.mes || monthKey(m.due)) <= p.mk || (m.movidas || []).includes(p.mk)));
    add('manut', 'manutencao', 'wrench', 'Manutenção', mn.feitas, mn.tot, `${mn.feitas} de ${mn.tot} concluídas${mn.pend ? ' · ' + mn.pend + ' pendente' + (mn.pend > 1 ? 's' : '') : ''}`, mp.map(mLinha), mn.pct);
  } else {
    const mw = s.maint.filter(daLoja).filter((m) => noPer(ef(m)) || (m.state !== 'done' && ef(m) < ini) || (m.state === 'done' && noPer(m.doneAt)));
    add('manut', 'manutencao', 'wrench', 'Manutenção', mw.filter((m) => m.state === 'done').length, mw.length, null, mw.filter((m) => m.state !== 'done').map(mLinha));
  }

  // Compras: o que ainda não chegou
  const cLinha = (c) => ({ t: c.item + (c.qtd ? ' · ' + String(c.qtd).replace('.', ',') + ' ' + c.un : ''), m: junta(c.status === 'pedido' ? 'pedido feito' + (c.pedidoEm ? ' em ' + br(c.pedidoEm) : '') : c.status === 'aguardando' ? '⏸ ' + (c.motivo || 'aguardando') : c.para && c.para < t ? 'atrasado desde ' + br(c.para) : c.urg ? 'urgente' : 'a comprar', lj(c)), grave: c.urg || (c.para && c.para < t) });
  if (p.mk && p.atual) {
    const cp = comprasIndicador(ui.loja);
    add('compras', 'compras', 'cart', 'Compras', cp.recebidos, cp.tot, `${cp.recebidos} de ${cp.tot} recebidos`, (s.compras || []).filter(daLoja).filter((c) => c.status !== 'recebido').map(cLinha), cp.pct);
  } else {
    const cw = (s.compras || []).filter(daLoja).filter((c) => noPer(c.recebidoEm) || (c.status !== 'recebido' && (c.criado || '') <= fim) || noPer(c.criado));
    add('compras', 'compras', 'cart', 'Compras', cw.filter((c) => c.status === 'recebido' && c.recebidoEm <= fim).length, cw.length, null, cw.filter((c) => c.status !== 'recebido').map(cLinha));
  }

  // Feedbacks do mês (só quem é elegível)
  const mkFb = monthKey(p.ini > t ? t : p.ini);
  const eleg = (todas() ? LOJAS : [ui.loja]).flatMap((l) => (s.team[l] || []).map((pp) => ({ ...pp, loja: l }))).filter(elegivel);
  add('fb', 'pessoas', 'chat', 'Feedbacks do mês', eleg.filter((pp) => s.fb[mkFb + '|' + pp.id]).length, eleg.length, null,
    eleg.filter((pp) => !s.fb[mkFb + '|' + pp.id]).map((pp) => ({ t: nm(pp), m: junta('sem feedback no mês', lj(pp)), grave: Number(t.slice(8)) >= 25 })));

  // Passaporte e APE com prazo no período (e os atrasados de antes)
  const pe = (s.people || []).filter(daLoja).filter((x) => noPer(x.due) || (x.due < ini && (!x.done || noPer(x.doneAt))));
  const tipo = (x) => (x.type === 'pass' ? 'Passaporte' : 'APE ' + (x.type === 'ape35' ? '35' : '85') + ' dias');
  add('people', 'pessoas', 'users', 'Passaporte e APE', pe.filter((x) => x.done).length, pe.length, null,
    pe.filter((x) => !x.done).map((x) => ({ t: tipo(x) + ' · ' + nm(x), m: junta(x.due < t ? 'atrasado desde ' + br(x.due) : 'vence ' + br(x.due), lj(x)), grave: x.due < t })));

  // Extras: dias trabalhados no período já pagos
  const exd = (s.extras || []).filter(daLoja).filter((x) => x.status !== 'descartado').flatMap((x) => diasDe(x).filter((d) => noPer(d.data)).map((d) => ({ x, d, pago: !!(x.pago || d.pago) })));
  add('extras', 'agenda', 'clock', 'Extras pagos', exd.filter((e) => e.pago).length, exd.length, `${exd.filter((e) => e.pago).length} de ${exd.length} dias pagos`,
    exd.filter((e) => !e.pago).map((e) => ({ t: nm(e.x), m: junta('não pago · trabalhou ' + br(e.d.data), lj(e.x)), grave: diffDays(t, e.d.data) > 7 })));

  // Eventos do período com nota emitida
  const ev = (s.eventos || []).filter(daLoja).filter((e) => noPer(e.data) && e.data <= t);
  add('eventos', 'agenda', 'cal', 'Eventos com nota emitida', ev.filter((e) => e.notaEmitida).length, ev.length, null,
    ev.filter((e) => !e.notaEmitida).map((e) => ({ t: nm(e), m: junta('sem nota · evento em ' + br(e.data), lj(e)), grave: true })));

  // Documentos como um todo (documentos e extintores), com a mesma regra da tela:
  // vencido ou vencendo em até 30 dias é pendência
  const dc = (s.docs || []).filter((d) => d.validade && daLoja(d));
  const exs = (s.extintores || []).filter((e) => daLoja(e) && extStatus(e).k !== 'sem');
  const dPend = [
    ...dc.filter((d) => diffDays(d.validade, t) <= 30).map((d) => ({ t: d.name, m: junta(d.validade < t ? 'vencido em ' + br(d.validade) : 'vence em ' + br(d.validade) + ' (' + diffDays(d.validade, t) + ' dias)', lj(d)), grave: d.validade < t })),
    ...exs.filter((e) => ['late', 'soon'].includes(extStatus(e).k)).map((e) => { const st = extStatus(e); return { t: 'Extintor · ' + e.local, m: junta(st.what + (st.k === 'late' ? ' vencida em ' : ' vence em ') + br(st.due), lj(e)), grave: st.k === 'late' }; })
  ];
  const dVenc = dPend.filter((x) => x.grave).length;
  const dTot = dc.length + exs.length;
  add('docs', 'documentos', 'doc', 'Documentos', dTot - dPend.length, dTot, `${dTot - dPend.length} de ${dTot} em dia${dPend.length ? ' · ' + dPend.length + ' pendente' + (dPend.length > 1 ? 's' : '') + (dVenc ? ' (' + dVenc + ' vencido' + (dVenc > 1 ? 's' : '') + ')' : '') : ''}`, dPend, null, dPend.length > 0);

  // Atas: pautas, reuniões e perguntas
  const pa = (s.pautas || []).filter(daLoja).filter((x) => noPer(x.criado) || noPer(x.discutidaEm) || (x.status !== 'discutida' && (x.criado || '') <= fim));
  add('pautas', 'atas', 'flag', 'Pautas conversadas', pa.filter((x) => x.status === 'discutida').length, pa.length, null,
    pa.filter((x) => x.status !== 'discutida').map((x) => ({ t: nm(x), m: junta('ainda não conversada' + (x.criado ? ' · desde ' + br(x.criado) : ''), lj(x)) })));
  const re = (s.reunioes || []).filter(daLoja).filter((r) => noPer(r.data) && r.data <= t);
  add('reunioes', 'atas', 'users', 'Reuniões realizadas', re.filter((r) => r.status === 'realizada').length, re.length, null,
    re.filter((r) => r.status !== 'realizada').map((r) => ({ t: nm(r), m: junta('não realizada · ' + br(r.data), lj(r)), grave: true })));
  const pg = (s.perguntas || []).filter(daLoja).filter((q) => noPer(q.criado) || noPer(q.respondidaEm) || (q.status !== 'respondida' && (q.criado || '') <= fim));
  add('perguntas', 'atas', 'help', 'Perguntas respondidas', pg.filter((q) => q.status === 'respondida').length, pg.length, null,
    pg.filter((q) => q.status !== 'respondida').map((q) => ({ t: nm(q), m: junta('sem resposta' + (q.prazo ? ' · prazo ' + br(q.prazo) : q.criado ? ' · desde ' + br(q.criado) : ''), lj(q)), grave: !!(q.prazo && q.prazo < t) })));

  return L;
}

export function render() {
  const p = periodo();
  const L = indicadores(p);
  const geral = L.length ? Math.round(L.reduce((a, x) => a + x.pct, 0) / L.length) : null;
  const atencao = L.filter((x) => x.pct < BOM || x.atencao).sort((a, b) => a.pct - b.pct || b.tot - a.tot);
  const bom = L.filter((x) => x.pct >= BOM && !x.atencao).sort((a, b) => b.pct - a.pct || b.tot - a.tot);
  const MAX = 8;
  const detalhe = (x) => `<div class="rk-det">
      ${x.pend.length ? `<div class="rk-det-h">${x.pend.length} pendente${x.pend.length > 1 ? 's' : ''}${x.pend.some((y) => y.grave) ? ' · ' + x.pend.filter((y) => y.grave).length + ' com problema' : ''}</div>
        ${x.pend.slice(0, MAX).map((y) => `<div class="rk-ev ${y.grave ? 'grave' : ''}"><span class="rk-ev-d"></span><span class="rk-ev-t"><b>${esc(y.t)}</b><span>${esc(y.m)}</span></span></div>`).join('')}
        ${x.pend.length > MAX ? `<div class="rk-mais">e mais ${x.pend.length - MAX}</div>` : ''}`
      : '<div class="rk-ok">Nada pendente. Tudo concluído no período.</div>'}
      <a class="rk-abrir" href="#/${x.rota}">Abrir ${esc(x.nome)} ${icon('next', 13)}</a></div>`;
  const linha = (x, i) => `<div class="rk-item ${ui.aberto === x.k ? 'aberto' : ''}">
      <button class="rk-l" data-a="abrir" data-k="${x.k}" aria-expanded="${ui.aberto === x.k}">
      <span class="rk-n">${i + 1}º</span>
      <span class="rk-ic">${icon(x.ic, 17)}</span>
      <span class="rk-t"><b class="rk-nome">${esc(x.nome)}</b><span class="rk-m">${esc(x.txt)}</span>${bar(x.pct, pctColor(x.pct), 6)}</span>
      <span class="rk-p ${x.pct >= 80 ? 'bom' : x.pct >= 50 ? 'medio' : 'ruim'}" aria-label="Nota ${x.pct}">${x.pct}</span>
      <span class="rk-seta">${icon('next', 16)}</span></button>
      ${ui.aberto === x.k ? detalhe(x) : ''}</div>`;
  const nav = `<div class="rk-nav"><button class="ibtn" data-a="ant" aria-label="Período anterior">${icon('back', 16)}</button><b>${esc(p.nome)}</b><button class="ibtn" data-a="prox" aria-label="Próximo período" ${p.atual ? 'disabled style="opacity:.3"' : ''}>${icon('next', 16)}</button>${p.atual ? '' : '<button class="lnk small" data-a="hoje">voltar para agora</button>'}</div>`;
  return {
    html: `${header('Painel', 'Nota de 0 a 100 de cada parte, em ranking')}
      <div class="seg rk-seg" role="group" aria-label="Período">${[['semana', 'Semana'], ['mes', 'Mês']].map(([v, l]) => `<button class="${ui.per === v ? 'on' : ''}" data-a="per" data-v="${v}" aria-pressed="${ui.per === v}">${l}</button>`).join('')}</div>
      ${lojaTabs(LOJAS, ui.loja, null, 'loja')}
      ${nav}
      <section class="card rk-geral"><div><div class="small">Nota geral ${ui.per === 'semana' ? 'da semana' : 'do mês'}${todas() ? '' : ' · ' + esc(ui.loja)}</div><div class="tiny">média de ${L.length} parte${L.length === 1 ? '' : 's'} com algo no período</div></div>
        <b class="rk-g" style="color:${geral === null ? 'var(--dim)' : pctColor(geral)}">${geral === null ? '—' : geral}</b></section>
      <div class="rk-cols">
        <section class="card rk-card rk-atn"><div class="card-h"><span class="t">⚠ Precisa de mais atenção</span><span class="rk-cnt">${atencao.length}</span></div>
          ${atencao.map(linha).join('') || '<div class="empty">Nada abaixo de ' + BOM + '. Tudo em ordem!</div>'}</section>
        <section class="card rk-card rk-ok-c"><div class="card-h"><span class="t">✓ Está bom</span><span class="rk-cnt">${bom.length}</span></div>
          ${bom.map(linha).join('') || '<div class="empty">Nada chegou a ' + BOM + ' ainda.</div>'}</section>
      </div>
      <div class="tiny mt8">Está bom a partir de ${BOM}, sem nada vencendo. Toque num indicador para ver o que está pendente.</div>`,
    on: {
      abrir: (d) => { ui.aberto = ui.aberto === d.k ? '' : d.k; refresh(); },
      per: (d) => { ui.per = d.v; ui.ref = null; refresh(); },
      loja: (d) => { ui.loja = d.v; refresh(); },
      ant: () => { const p0 = periodo(); ui.ref = ui.per === 'semana' ? addDays(p0.ini, -7) : addMonths(p0.mk, -1) + '-01'; refresh(); },
      prox: () => { const p0 = periodo(); if (p0.atual) return; ui.ref = ui.per === 'semana' ? addDays(p0.ini, 7) : addMonths(p0.mk, 1) + '-01'; if (ui.ref >= (ui.per === 'semana' ? weekStart(today()) : monthKey(today()) + '-01')) ui.ref = null; refresh(); },
      hoje: () => { ui.ref = null; refresh(); }
    }
  };
}
