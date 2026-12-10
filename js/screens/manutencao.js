// Manutenção, dividida por loja. Fluxo claro:
//   1 Aberta  →  2 Concluída     e, quando não dá para realizar, ⏸ Aguardando
// Aguardando pede sempre um motivo (predefinido ou escrito) e um novo prazo.
import { get, update, LOJAS } from '../store.js';
import { header, icon, tabs, chips, lojaTabs, lojaEscolha, opcoesDaLinha, bar, refresh, openSheet, closeSheet, renderSheet, toast, pctColor, comDesfazer } from '../ui.js';
import { maintStatus, addLog, removeLog } from '../logic.js';
import { aiPriority, aiPoints } from '../ai.js';
import { today, br, esc, uid, addDays, monthKey, addMonths, monthName, janelas, fimDoMes } from '../util.js';
import { LOJA_TABS } from './pessoas.js';

const ui = { month: null, tab: 'open', loja: 'Todos' };
const ST = { late: ['var(--red)', 'Atrasada'], soon: ['var(--amber)', 'Vence em breve'], ok: ['var(--green)', 'No prazo'], wait: ['var(--amber)', 'Aguardando'], done: ['var(--green)', 'Concluída'] };
export const MOTIVOS_MANUT = ['Não deu tempo', 'Autorização de orçamento', 'Aprovação da diretoria', 'Aguardando peça', 'Aguardando técnico', 'Aguardando fornecedor', 'Sem verba no momento'];
const ETAPAS = [
  ['open', '1', 'Abertas', 'O que precisa ser feito. Quando resolver, toque em “Concluir”. Se não der para realizar agora, toque em “Não deu” e escolha o motivo e o novo prazo.'],
  ['done', '2', 'Concluídas', 'O que foi resolvido neste mês, no prazo ou com atraso.'],
  ['wait', '⏸', 'Aguardando', 'Não deu para realizar. Cada uma mostra o motivo e o novo prazo. Quando liberar, toque em “Retomar” (volta para Abertas com o novo prazo) ou “Concluir”.']
];
const effDue = (m) => m.newDue || m.due;
// Cada manutenção pertence a um mês (m.mes). Sem data específica, o prazo é o último dia desse mês.
export const mesDe = (m) => m.mes || monthKey(m.due);
const comData = (m) => (m.mes ? !!m.dataFixa : true);
const mesCurto = (mk) => monthName(mk).slice(0, 3).toLowerCase() + '/' + mk.slice(2, 4);
const naLoja = (m, l = ui.loja) => l === 'Todos' || m.loja === l;
// Aguardando com novo prazo num mês seguinte: o registro fica no mês de origem (ex.: dezembro),
// mas a manutenção já aparece no mês do novo prazo (ex.: janeiro).
const mesNovo = (m) => (m.state === 'wait' && m.newDue ? monthKey(m.newDue) : '');
const transferida = (m) => !!mesNovo(m) && mesNovo(m) > mesDe(m);

// Indicador do mês, por loja: só chega a 100% quando tudo do mês foi concluído.
// O que ainda está aberto (mesmo no prazo), aguardando ou jogado para outra janela continua pendente
// no mês de origem até ser concluído (m.movidas guarda os meses por onde ela passou).
const passou = (m, mk) => (m.movidas || []).includes(mk);
export function monthIndicator(mk, loja = 'Todos') {
  const s = get();
  const t = today();
  const cur = monthKey(t);
  const conta = s.maint.filter((m) => naLoja(m, loja));
  // concluídas: as do mês e as que eram deste mês e foram concluídas depois
  const feitas = conta.filter((m) => m.state === 'done' && (monthKey(m.doneAt) === mk || mesDe(m) === mk || passou(m, mk)));
  // abertas do mês (no mês atual, também as que vieram de meses anteriores)
  const abertas = conta.filter((m) => m.state === 'open' && (mesDe(m) === mk || passou(m, mk) || (mk === cur && mesDe(m) < cur)));
  const aguardando = conta.filter((m) => m.state === 'wait' && (mesDe(m) === mk || mesNovo(m) === mk || passou(m, mk) || (mk === cur && mesDe(m) < cur)));
  const atrasada = (m) => mk < cur || effDue(m) < t;
  const feitasAtraso = feitas.filter((m) => m.doneAt > effDue(m)).length;
  const abertasAtraso = abertas.filter(atrasada).length;
  const tot = feitas.length + abertas.length + aguardando.length;
  const pend = abertas.length + aguardando.length;
  return { pct: !tot ? 100 : pend ? Math.min(99, Math.floor((feitas.length / tot) * 100)) : 100, emDia: feitas.length, tot, pend, abertas: abertas.length, atrasadas: abertasAtraso, aguardando: aguardando.length, comAtraso: feitasAtraso, feitas: feitas.length };
}

export function render() {
  const s = get();
  const t = today();
  const cur = monthKey(t);
  ui.month = ui.month || cur;
  const mk = ui.month;
  const lojasInd = ui.loja === 'Todos' ? LOJAS : [ui.loja];
  const pend = (l) => s.maint.filter((m) => naLoja(m, l) && m.state !== 'done').length;

  const linha = (m, ro) => {
    const st = maintStatus(m);
    let tag, cls = '';
    if (st === 'done') { tag = (m.doneAt <= effDue(m) ? 'No prazo · ' : 'Com atraso · ') + br(m.doneAt); cls = m.doneAt <= effDue(m) ? '' : 'late'; }
    else if (st === 'wait') { tag = 'Novo prazo ' + br(m.newDue); cls = m.newDue < t ? 'late' : 'soon'; }
    else { const quando = comData(m) ? br(m.due) : (mesDe(m) === monthKey(t) ? 'este mês' : mesCurto(mesDe(m))); tag = (st === 'late' ? 'Atrasada · ' : comData(m) ? 'Prazo ' : 'No mês · ') + quando; cls = st === 'late' ? 'late' : st === 'soon' ? 'soon' : ''; }
    const meta = [st === 'wait' ? '⏸ ' + m.reason : '', st === 'wait' && mesDe(m) !== mk ? 'veio de ' + monthName(mesDe(m)).toLowerCase() + (mesDe(m).slice(0, 4) !== mk.slice(0, 4) ? ' de ' + mesDe(m).slice(0, 4) : '') : '', ui.loja === 'Todos' && ro ? m.loja : ''].filter(Boolean).join(' · ');
    const acoes = ro ? '' : st === 'done' ? ''
      : st === 'wait' ? `<button class="pill" data-a="resume" data-id="${m.id}" title="Liberou: volta para Abertas com o novo prazo">Retomar</button><button class="pill" data-a="done" data-id="${m.id}">Concluir</button>`
      : `<button class="pill" data-a="naoDeu" data-id="${m.id}" title="Não dá para realizar agora (motivo e novo prazo)">⏸ Não deu</button><button class="pill" data-a="done" data-id="${m.id}">Concluir</button>`;
    return `<div class="tl ${ro ? '' : 'tl-link'} ${st === 'done' ? 'done' : ''}" ${ro ? '' : `data-a="open" data-id="${m.id}"`}>
      <span class="dot" style="background:${ST[st][0]};margin:0 4px" role="img" aria-label="${ST[st][1]}"></span>
      <span class="tl-t">${esc(m.title)}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</span>
      <span class="tl-d ${cls}">${esc(tag)}</span>${acoes}</div>`;
  };
  // divide por loja (no filtro "Todos", um bloco para cada loja)
  const porLoja = (xs, vazio, novo) => {
    const lojas = ui.loja === 'Todos' ? LOJAS : [ui.loja];
    return lojas.map((l) => {
      const ys = xs.filter((m) => m.loja === l);
      return `<div class="fb-g"><span>${esc(l)} · ${ys.length}</span>${novo ? `<button class="pill" data-a="new" data-l="${esc(l)}">${icon('plus', 13)} Nova</button>` : ''}</div>
        <div class="tlist">${ys.map((m) => linha(m)).join('') || `<div class="empty">${vazio}</div>`}</div>`;
    }).join('');
  };

  const nav = `<div class="between mb8"><button class="ibtn" data-a="prev" aria-label="Mês anterior">${icon('back', 18)}</button><b>${monthName(mk)} ${mk.slice(0, 4)}</b><button class="ibtn" data-a="next" aria-label="Próximo mês" ${mk >= addMonths(cur, 12) ? 'disabled style="opacity:.3"' : ''}>${icon('next', 18)}</button></div>`;
  const indLoja = (l) => {
    const ind = monthIndicator(mk, l);
    const det = ind.tot ? [ind.feitas + ' de ' + ind.tot + ' concluída' + (ind.tot > 1 ? 's' : ''), ind.abertas ? ind.abertas + ' aberta' + (ind.abertas > 1 ? 's' : '') + (ind.atrasadas ? ' (' + ind.atrasadas + ' atrasada' + (ind.atrasadas > 1 ? 's' : '') + ')' : '') : '', ind.aguardando ? ind.aguardando + ' aguardando' : ''].filter(Boolean).join(' · ') : 'nenhuma manutenção no mês';
    return `<div class="mn-ind"><div class="between"><b class="mn-lj">${esc(l)}</b><b class="mn-pct" style="color:${pctColor(ind.pct)}">${ind.pct}%</b></div>
      <div class="mt8">${bar(ind.pct, pctColor(ind.pct), 5)}</div><div class="tiny mt8">${esc(det)}</div></div>`;
  };
  const fech = (s.fechMaint || {})[mk];
  const botaoFech = mk > cur ? '' : fech ? `<button class="pill" data-a="encerrar" title="Rever o encerramento">✓ Encerrado em ${br(fech.dia)}</button>` : `<button class="pill" data-a="encerrar">Encerrar o mês</button>`;
  const indCard = `<section class="card"><div class="between mb8"><span class="small">Concluído ${mk === cur ? 'neste mês' : 'em ' + monthName(mk).toLowerCase()} · por loja</span>${botaoFech}</div>
    <div class="mn-inds">${lojasInd.map(indLoja).join('')}</div>
    <div class="tiny mt8">Só fica em 100% quando tudo do mês for concluído. O que ficou aberto, ⏸ aguardando ou foi jogado para outra janela continua pendente até ser feito.</div></section>`;

  let body;
  if (mk === cur) {
    const lista = s.maint.filter((m) => naLoja(m));
    const por = {
      // abertas + as que ficaram aguardando em meses anteriores e cujo novo prazo já chegou neste mês
      open: lista.filter((m) => (m.state === 'open' && (mesDe(m) <= cur || passou(m, cur))) || (transferida(m) && mesNovo(m) <= cur)).sort((a, b) => effDue(a).localeCompare(effDue(b))),
      wait: lista.filter((m) => m.state === 'wait').sort((a, b) => effDue(a).localeCompare(effDue(b))),
      done: lista.filter((m) => m.state === 'done' && monthKey(m.doneAt) === cur).sort((a, b) => b.doneAt.localeCompare(a.doneAt))
    };
    const passo = ([k, n, l]) => `<button class="fx ${ui.tab === k ? 'on' : ''} ${k === 'wait' ? 'fx-esp' : ''}" data-a="tab" data-v="${k}" aria-pressed="${ui.tab === k}"><b>${n}</b><span>${l}</span><em>${por[k].length}</em></button>`;
    const etapa = ETAPAS.find((e) => e[0] === ui.tab);
    body = `<nav class="fluxo" aria-label="Etapas da manutenção">${passo(ETAPAS[0])}<i aria-hidden="true">→</i>${passo(ETAPAS[1])}<span class="fx-sep" aria-hidden="true"></span>${passo(ETAPAS[2])}</nav>
      <div class="fx-dica">${esc(etapa[3])}</div>
      <section class="card">${porLoja(por[ui.tab], { open: 'Nada aberto nesta loja.', wait: 'Nada aguardando nesta loja.', done: 'Nada concluído neste mês.' }[ui.tab], true)}</section>`;
  } else if (mk > cur) {
    const plan = s.maint.filter((m) => naLoja(m) && ((m.state === 'open' && mesDe(m) === mk) || mesNovo(m) === mk)).sort((a, b) => effDue(a).localeCompare(effDue(b)));
    const vindas = plan.filter((m) => m.state === 'wait').length;
    body = `<div class="fx-dica">Planejadas para ${monthName(mk).toLowerCase()}${vindas ? ` e ${vindas} que ${vindas > 1 ? 'ficaram' : 'ficou'} aguardando em meses anteriores com novo prazo neste mês (⏸)` : ''}. Elas entram em “Abertas” quando o mês chegar. Use “+ Nova” para planejar algo neste mês.</div>
      <section class="card">${porLoja(plan, 'Nada planejado para ' + monthName(mk).toLowerCase() + '.', true)}</section>`;
  } else {
    const resolved = s.maint.filter((m) => naLoja(m) && m.state === 'done' && monthKey(m.doneAt) === mk);
    const waits = s.maint.filter((m) => naLoja(m) && (m.hist || []).some((h) => monthKey(h.at) === mk && h.what.startsWith('Aguardando')));
    body = `<section class="card"><div class="card-h"><span class="t">Resolvidas</span><span class="small">${resolved.length}</span></div><div class="tlist">${resolved.map((m) => linha(m, true)).join('') || '<div class="empty">Nada resolvido neste mês.</div>'}</div></section>
      <section class="card"><div class="card-h"><span class="t">Aguardaram algo fora do controle</span><span class="small">${waits.length}</span></div>
      <div class="tlist">${waits.map((m) => `<div class="tl"><span class="dot" style="background:${ST.wait[0]};margin:0 4px"></span><span class="tl-t">${esc(m.title)}<span class="tl-m">${esc(m.loja)} · ${(m.hist || []).filter((h) => monthKey(h.at) === mk && h.what.startsWith('Aguardando')).map((h) => esc(h.what.replace('Aguardando: ', '')) + ' (' + br(h.at) + ')').join(', ')}</span></span></div>`).join('') || '<div class="empty">Nenhum registro.</div>'}</div></section>`;
  }
  const totPend = pend(ui.loja);
  return {
    html: `${header('Manutenção', totPend ? totPend + (totPend === 1 ? ' pendente' : ' pendentes') + ' · prazos por loja' : 'Prazos, pendências e histórico por loja')}
      ${lojaTabs(LOJAS, ui.loja, pend, 'loja')}
      ${nav}${mk > cur ? '' : indCard}${body}
      ${mk < cur ? '' : `<button class="fab" data-a="new" aria-label="Nova manutenção">${icon('plus', 24)}<span class="fab-l">Nova manutenção</span></button>`}`,
    on: {
      loja: (d) => { ui.loja = d.v; refresh(); },
      prev: () => { ui.month = addMonths(ui.month, -1); refresh(); },
      next: () => { if (ui.month < addMonths(monthKey(today()), 12)) { ui.month = addMonths(ui.month, 1); refresh(); } },
      tab: (d) => { ui.tab = d.v; refresh(); },
      encerrar: () => encerrarMes(mk),
      new: (d) => openMaint(null, d.l || (ui.loja !== 'Todos' ? ui.loja : LOJAS[0]), ui.month > monthKey(today()) ? ui.month : monthKey(today())),
      open: (d) => openMaint(d.id),
      naoDeu: (d) => naoDeu(d.id),
      resume: (d) => retomar(d.id),
      menu: (alvo) => {
        const row = alvo.closest('.tl[data-a="open"][data-id]'); if (!row) return null;
        const id = row.dataset.id; const m = get().maint.find((x) => x.id === id); if (!m) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => openMaint(id) },
          ...opcoesDaLinha(row, [['[data-a="done"]', 'Concluir', 'check'], ['[data-a="naoDeu"]', '⏸ Não deu (motivo e novo prazo)', 'clock'], ['[data-a="resume"]', 'Retomar (novo prazo)', 'back']]),
          ...(m.state === 'done' ? [{ label: 'Reabrir', icone: 'back', fn: () => update((s2) => { const x = s2.maint.find((y) => y.id === id); x.state = 'open'; x.doneAt = ''; removeLog(s2, 'maint:' + id); (x.hist = x.hist || []).push({ at: today(), what: 'Reaberta' }); }) }] : []),
          '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('maint-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.maint = s2.maint.filter((x) => x.id !== id); removeLog(s2, 'maint:' + id); }), 'Manutenção excluída') }];
      },
      done: (d) => { const m = get().maint.find((x) => x.id === d.id); if (m) comDesfazer('maint:' + d.id, `[data-a="done"][data-id="${d.id}"]`, 'concluir', () => concluir(d.id), 'Manutenção concluída · ' + m.title); }
    }
  };
}

function concluir(id) {
  update((s2) => {
    const x = s2.maint.find((y) => y.id === id);
    if (!x) return;
    x.state = 'done'; x.doneAt = today(); (x.hist = x.hist || []).push({ at: today(), what: 'Concluída' });
    const lv = aiPriority(x.title, x.due);
    addLog(s2, { id: 'maint:' + x.id, title: 'Manutenção · ' + x.title, cat: 'manut', pts: aiPoints(x.title, lv), src: 'todo', due: x.newDue || x.due, level: lv });
  });
}
function retomar(id) {
  update((s2) => { const x = s2.maint.find((y) => y.id === id); if (!x) return; x.state = 'open'; if (x.newDue) { x.due = x.newDue; x.mes = monthKey(x.newDue); x.dataFixa = true; } (x.hist = x.hist || []).push({ at: today(), what: 'Retomada · prazo ' + br(x.due) }); });
  toast('Retomada · voltou para Abertas com o novo prazo');
}

// "Não deu para realizar": motivo predefinido (ou escrito) + novo prazo
function naoDeu(id) {
  const m = get().maint.find((x) => x.id === id);
  if (!m) return;
  const st = { motivo: m.reason && !MOTIVOS_MANUT.includes(m.reason) ? 'outro' : m.reason || '', outro: m.reason && !MOTIVOS_MANUT.includes(m.reason) ? m.reason : '', prazo: m.state === 'wait' && m.newDue ? m.newDue : janelas(today())[0][2] };
  openSheet(() => ({
    html: `<div class="sheet-t">Não deu para realizar</div>
      <div class="small mb8"><b>${esc(m.title)}</b> · ${esc(m.loja)} · prazo ${br(m.due)}. Fica em ⏸ Aguardando, com o motivo e o novo prazo à vista. Continua pendente no mês até ser concluída.</div>
      <div class="field"><span class="lbl">Motivo</span>${chips(MOTIVOS_MANUT.map((x) => ({ v: x, label: x, on: st.motivo === x })).concat([{ v: 'outro', label: 'Outro…', on: st.motivo === 'outro' }]), 'mot')}</div>
      ${st.motivo === 'outro' ? `<div class="field"><input id="mn-outro" data-in="outro" value="${esc(st.outro)}" placeholder="Escreva o motivo" maxlength="80"></div>` : ''}
      <div class="field"><label for="mn-prazo">Jogar para outra janela (novo prazo)</label>
        <div class="row" style="gap:6px;flex-wrap:wrap"><input id="mn-prazo" type="date" data-ch="prazo" value="${esc(st.prazo)}" min="${today()}" style="width:170px">
        ${chips(janelas(today()).map(([, l, dt]) => ({ v: dt, label: l, on: st.prazo === dt })), 'mais')}</div></div>
      <div class="actions"><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="ok">⏸ Colocar em Aguardando</button></div>`,
    on: {
      mot: (x) => { st.motivo = x.v; renderSheet(); if (x.v === 'outro') setTimeout(() => document.getElementById('mn-outro')?.focus(), 20); },
      outro: (v) => { st.outro = v; },
      prazo: (v) => { st.prazo = v; }, // sem redesenhar: o calendário não fecha nem pula
      mais: (x) => { st.prazo = x.v; renderSheet(); },
      fechar: () => closeSheet(),
      ok: () => {
        const motivo = st.motivo === 'outro' ? st.outro.trim() : st.motivo;
        if (!motivo) { toast('Escolha ou escreva o motivo'); return; }
        if (!st.prazo) { toast('Escolha o novo prazo'); return; }
        update((s2) => { const x = s2.maint.find((y) => y.id === id); x.state = 'wait'; x.waited = true; x.reason = motivo; x.newDue = st.prazo; (x.hist = x.hist || []).push({ at: today(), what: 'Aguardando: ' + motivo + ' · novo prazo ' + br(st.prazo) }); });
        closeSheet(); toast('⏸ Aguardando · ' + motivo + ' · novo prazo ' + br(st.prazo));
      }
    }
  }));
}

function openMaint(id, lojaNova, mesNovo) {
  const s = get();
  const ex = id ? s.maint.find((m) => m.id === id) : null;
  // Mês da manutenção (padrão: o mês corrente) e, se quiser, uma data específica dentro dele
  const d = ex ? { title: ex.title, loja: ex.loja, mes: mesDe(ex), data: comData(ex) ? ex.due : '', comData: comData(ex) } : { title: '', loja: lojaNova || LOJAS[0], mes: mesNovo || monthKey(today()), data: '', comData: false };
  const prazoFinal = () => (d.comData && d.data ? d.data : fimDoMes(d.mes));
  const cur0 = monthKey(today());
  openSheet(() => {
    const m = ex ? get().maint.find((x) => x.id === id) : null;
    const st = m ? maintStatus(m) : 'open';
    const etapa = m ? (m.state === 'wait' ? '⏸ Aguardando' : m.state === 'done' ? '2 Concluída' : '1 Aberta') : '';
    return {
      html: `<div class="sheet-t">${ex ? 'Manutenção' : 'Nova manutenção'}</div>
        ${m ? `<div class="fx-atual"><b>${etapa}</b>${m.state === 'wait' ? ` · <span class="tl-d soon">${esc(m.reason)} · novo prazo ${br(m.newDue)}</span>` : st === 'late' ? ' · <span class="tl-d late">atrasada</span>' : ''}</div>` : ''}
        <div class="field"><input id="mt-t" data-in="title" value="${esc(d.title)}" placeholder="O que precisa de manutenção?" maxlength="120"></div>
        <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja)}</div>
        <div class="field"><span class="lbl">Mês</span>${chips([0, 1, 2, 3].map((n) => { const mk = addMonths(cur0, n); return { v: mk, label: (n === 0 ? 'Este mês · ' : '') + monthName(mk) + (mk.slice(0, 4) !== cur0.slice(0, 4) ? ' ' + mk.slice(0, 4) : ''), on: d.mes === mk }; }), 'mes')}
          <div class="row mt8" style="gap:8px"><span class="tiny">Outro mês:</span><input type="month" data-ch="mesOutro" value="${d.mes}" style="width:170px;min-height:30px" aria-label="Escolher outro mês"></div></div>
        <div class="field"><span class="lbl">Prazo</span>${chips([{ v: '', label: 'Até o fim do mês (' + br(fimDoMes(d.mes)) + ')', on: !d.comData }, { v: '1', label: 'Data específica', on: d.comData }], 'comData')}
          ${d.comData ? `<input id="m-d" class="mt8" type="date" data-in="data" value="${esc(d.data)}" style="width:190px" aria-label="Data específica">` : ''}</div>
        ${m && (m.hist || []).length ? `<div class="lbl mt12">Histórico</div>${m.hist.map((h) => `<div class="tiny">${br(h.at)} · ${esc(h.what)}</div>`).join('')}` : ''}
        ${m ? `<div class="actions" style="flex-wrap:wrap;justify-content:flex-start">
          ${m.state === 'open' ? '<button class="btn" data-a="naoDeu">⏸ Não deu para realizar…</button><button class="btn primary" data-a="done">Concluir</button>' : ''}
          ${m.state === 'wait' ? '<button class="btn" data-a="resume">Retomar (novo prazo)</button><button class="btn" data-a="naoDeu">Mudar motivo/prazo</button><button class="btn primary" data-a="done">Concluir</button>' : ''}
          ${m.state === 'done' ? '<button class="btn" data-a="reopen">Reabrir</button>' : ''}
        </div>` : ''}
        <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<span class="grow"></span><button class="btn ${ex ? '' : 'primary'}" data-a="save">Salvar</button></div>`,
      on: {
        title: (v) => { d.title = v; },
        mes: (x) => { d.mes = x.v; if (d.data && monthKey(d.data) !== d.mes) d.data = ''; renderSheet(); },
        mesOutro: (v) => { if (v) { d.mes = v; if (d.data && monthKey(d.data) !== d.mes) d.data = ''; renderSheet(); } },
        comData: (x) => { d.comData = !!x.v; if (d.comData && !d.data) d.data = d.mes === cur0 ? addDays(today(), 7) <= fimDoMes(d.mes) ? addDays(today(), 7) : fimDoMes(d.mes) : d.mes + '-15'; renderSheet(); setTimeout(() => document.getElementById('m-d')?.focus(), 30); },
        data: (v) => { d.data = v; }, // a data escolhida define o mês (sem redesenhar enquanto o calendário está aberto)
        loja: (x) => { d.loja = x.v; renderSheet(); },
        naoDeu: () => { salvar(); naoDeu(id); },
        resume: () => { salvar(); retomar(id); closeSheet(); },
        done: () => { salvar(); closeSheet(); comDesfazer('maint:' + id, `[data-a="done"][data-id="${id}"]`, 'concluir', () => concluir(id), 'Manutenção concluída · ' + d.title); },
        reopen: () => update((s2) => { const x = s2.maint.find((y) => y.id === id); x.state = 'open'; x.doneAt = ''; removeLog(s2, 'maint:' + x.id); (x.hist = x.hist || []).push({ at: today(), what: 'Reaberta' }); }),
        del: () => { closeSheet(); comDesfazer('maint-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.maint = s2.maint.filter((x) => x.id !== id); removeLog(s2, 'maint:' + id); }), 'Manutenção excluída'); },
        save: () => {
          if (!d.title.trim()) { toast('Escreva o que precisa de manutenção'); return; }
          if (d.comData && !d.data) { toast('Escolha a data ou use "Até o fim do mês"'); return; }
          if (ex) salvar();
          else update((s2) => { const due = prazoFinal(); s2.maint.push({ id: uid(), title: d.title.trim(), loja: d.loja, due, mes: monthKey(due), dataFixa: !!(d.comData && d.data), state: 'open', reason: '', newDue: '', doneAt: '', hist: [{ at: today(), what: 'Aberta · ' + (d.comData && d.data ? 'prazo ' + br(due) : monthName(monthKey(due)).toLowerCase()) }] }); });
          closeSheet(); toast(ex ? 'Salvo' : 'Manutenção aberta · ' + d.loja + ' · ' + (d.comData && d.data ? 'prazo ' + br(d.data) : monthName(monthKey(prazoFinal())).toLowerCase()));
        }
      }
    };
  });
  function salvar() { if (ex && d.title.trim() && !(d.comData && !d.data)) update((s2) => { const due = prazoFinal(); Object.assign(s2.maint.find((x) => x.id === id), { title: d.title.trim(), loja: d.loja, due, mes: monthKey(due), dataFixa: !!(d.comData && d.data) }); }); }
  setTimeout(() => { if (!ex) document.getElementById('mt-t')?.focus(); }, 60);
}

// ---------- Encerrar o mês (mesmo sistema do encerrar o dia e da semana) ----------
// Para cada pendência: foi feita, vai para a janela do próximo mês, outra data ou não fazer mais.
// O que vai para outra janela continua pendente no mês de origem até ser concluído.
function encerrarMes(mk) {
  const s = get();
  const t = today();
  const cur = monthKey(t);
  const prox = addMonths(mk, 1) < cur ? cur : addMonths(mk, 1);
  const pend = s.maint.filter((m) => m.state !== 'done' && (mesDe(m) <= mk || passou(m, mk))).sort((a, b) => a.loja.localeCompare(b.loja) || effDue(a).localeCompare(effDue(b)));
  const ind = monthIndicator(mk);
  const esc0 = {}; for (const m of pend) esc0[m.id] = { op: 'proxmes', data: fimDoMes(prox) };
  const OPS = [['proxmes', 'Janela de ' + monthName(prox).toLowerCase()], ['data', 'Outra data'], ['feita', 'Foi feita'], ['remover', 'Não fazer mais']];
  const fech = (s.fechMaint || {})[mk];
  openSheet(() => ({
    html: `<div class="sheet-t">Encerrar ${monthName(mk).toLowerCase()} · Manutenção</div>
      <div class="dia-pct"><b style="color:${pctColor(ind.pct)}">${ind.pct}%</b><div><div>Concluído no mês</div><div class="small">${ind.feitas} de ${ind.tot} · ${pend.length ? pend.length + ' pendente' + (pend.length > 1 ? 's' : '') : 'nada pendente'}</div></div></div>
      ${bar(ind.pct, pctColor(ind.pct), 6)}
      ${fech ? `<div class="tiny mt8">Já encerrado em ${br(fech.dia)}. Pode encerrar de novo para remanejar o que ainda ficou.</div>` : ''}
      ${pend.length ? `<div class="lbl mt12">O que ficou pendente: o que fazer com cada uma?</div>
        <div class="row mb8" style="flex-wrap:wrap;gap:6px"><button class="pill" data-a="todas" data-v="proxmes">Tudo para ${monthName(prox).toLowerCase()}</button></div>
        ${pend.map((m) => { const e = esc0[m.id]; return `<div class="fim-it"><div class="fim-t">${esc(m.title)}<span class="tl-m">${esc(m.loja)} · ${m.state === 'wait' ? '⏸ ' + esc(m.reason) : effDue(m) < t ? 'atrasada desde ' + br(effDue(m)) : 'prazo ' + br(effDue(m))}</span></div>
          <div class="chips">${OPS.map(([v, l]) => `<button class="chip ${e.op === v ? 'on' : ''} ${v === 'remover' ? 'danger' : ''}" data-a="op" data-id="${m.id}" data-v="${v}" aria-pressed="${e.op === v}">${l}</button>`).join('')}</div>
          ${e.op === 'data' ? `<input type="date" class="mt8" data-ch="data" data-id="${m.id}" value="${e.data}" min="${t}" aria-label="Novo prazo de ${esc(m.title)}">` : ''}</div>`; }).join('')}
        <div class="tiny">O que for para outra janela continua pendente em ${monthName(mk).toLowerCase()} até ser concluído.</div>` : '<div class="empty">Tudo concluído neste mês. Ótimo trabalho!</div>'}
      <div class="actions"><button class="btn" data-a="fechar">Decidir depois</button><button class="btn primary" data-a="ok">Encerrar o mês</button></div>`,
    on: {
      op: (d) => { esc0[d.id].op = d.v; renderSheet(); },
      data: (v, d) => { esc0[d.id].data = v; },
      todas: (d) => { for (const k of Object.keys(esc0)) esc0[k].op = d.v; renderSheet(); },
      fechar: () => closeSheet(),
      ok: () => {
        const itens = [];
        const conta = { proxmes: 0, data: 0, feita: 0, remover: 0 };
        update((st) => {
          for (const m of pend) {
            const e = esc0[m.id]; const x = st.maint.find((y) => y.id === m.id); if (!x) continue;
            conta[e.op]++;
            const due = e.op === 'data' && e.data && e.data >= t ? e.data : fimDoMes(prox);
            itens.push({ t: x.title, loja: x.loja, op: e.op, data: e.op === 'proxmes' || e.op === 'data' ? due : '' });
            if (e.op === 'feita') {
              x.state = 'done'; x.doneAt = t; (x.hist = x.hist || []).push({ at: t, what: 'Concluída (no encerramento do mês)' });
              const lv = aiPriority(x.title, x.due);
              addLog(st, { id: 'maint:' + x.id, title: 'Manutenção · ' + x.title, cat: 'manut', pts: aiPoints(x.title, lv), src: 'todo', due: x.newDue || x.due, level: lv });
            } else if (e.op === 'remover') {
              st.maint = st.maint.filter((y) => y.id !== m.id); removeLog(st, 'maint:' + m.id);
            } else {
              x.movidas = [...new Set([...(x.movidas || []), mesDe(x), mk])];
              x.state = 'open'; x.reason = ''; x.newDue = '';
              x.due = due; x.mes = monthKey(due); x.dataFixa = e.op === 'data';
              (x.hist = x.hist || []).push({ at: t, what: 'Encerramento de ' + monthName(mk).toLowerCase() + ' · foi para ' + (e.op === 'data' ? br(due) : monthName(monthKey(due)).toLowerCase()) });
            }
          }
          st.fechMaint = st.fechMaint || {};
          st.fechMaint[mk] = { dia: t, at: Date.now(), pct: ind.pct, tot: ind.tot, feitas: ind.feitas, ...conta, itens };
        });
        closeSheet();
        toast(monthName(mk) + ' encerrado · ' + ind.pct + '% concluído');
      }
    }
  }));
}
