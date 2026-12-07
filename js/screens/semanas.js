// Progresso do mês: uma barrinha para cada parte do app que tem algo preenchido neste mês.
import { get, LOJAS } from '../store.js';
import { header, bar, pctColor, icon } from '../ui.js';
import { occurrences, fbKey, elegivel } from '../logic.js';
import { today, monthKey, monthName, monthLen, esc } from '../util.js';
import { monthIndicator } from './manutencao.js';
import { comprasIndicador } from './compras.js';
import { diasDe } from './agenda.js';

const pctDe = (feito, tot) => (!tot ? 100 : feito >= tot ? 100 : Math.min(99, Math.floor((feito / tot) * 100)));

function linhas() {
  const s = get();
  const t = today();
  const mk = monthKey(t);
  const ini = mk + '-01', fim = mk + '-' + String(monthLen(mk)).padStart(2, '0');
  const noMes = (d) => !!d && d.slice(0, 7) === mk;
  const L = [];
  const add = (rota, ic, nome, feito, tot, txt, pct) => { if (tot) L.push({ rota, ic, nome, feito, tot, txt: txt || `${feito} de ${tot}`, pct: pct ?? pctDe(feito, tot) }); };

  // Rotina (recorrentes): o que já venceu no mês
  const desde = s.createdAt && s.createdAt > ini ? s.createdAt : ini;
  const occ = desde <= t ? occurrences(desde, t) : [];
  add('tarefas', 'clock', 'Rotina (recorrentes)', occ.filter((o) => o.done).length, occ.length, null);

  // To Do: tarefas com data neste mês
  const td = s.todos.filter((x) => noMes(x.date));
  add('todo', 'todo', 'To Do', td.filter((x) => x.done).length, td.length);

  // Manutenção e Compras: mesmos indicadores das telas (por loja, juntando as duas)
  const mn = monthIndicator(mk);
  add('manutencao', 'wrench', 'Manutenção', mn.emDia, mn.tot, `${mn.emDia} de ${mn.tot} em dia${mn.pend ? ' · ' + mn.pend + ' pendente' + (mn.pend > 1 ? 's' : '') : ''}`, mn.pct);
  const cp = comprasIndicador('Todos');
  add('compras', 'cart', 'Compras', cp.emDia, cp.tot, `${cp.emDia} de ${cp.tot} em dia${cp.pend ? ' · ' + cp.pend + ' pendente' + (cp.pend > 1 ? 's' : '') : ''}`, cp.pct);

  // Feedbacks do mês (só quem é elegível)
  const eleg = LOJAS.flatMap((l) => s.team[l] || []).filter(elegivel);
  add('pessoas', 'chat', 'Feedbacks', eleg.filter((p) => s.fb[fbKey(p.id)]).length, eleg.length);

  // Passaporte e APE com prazo neste mês (e os atrasados de antes)
  const pe = (s.people || []).filter((p) => noMes(p.due) || (p.due < ini && (!p.done || noMes(p.doneAt))));
  add('pessoas', 'users', 'Passaporte e APE', pe.filter((p) => p.done).length, pe.length);

  // Extras: dias trabalhados no mês já pagos
  const dias = (s.extras || []).filter((x) => x.status !== 'descartado').flatMap((x) => diasDe(x).filter((d) => noMes(d.data)).map((d) => !!(x.pago || d.pago)));
  add('extras', 'clock', 'Extras pagos', dias.filter(Boolean).length, dias.length, `${dias.filter(Boolean).length} de ${dias.length} dias pagos`);

  // Eventos do mês com nota emitida
  const ev = (s.eventos || []).filter((e) => noMes(e.data) && e.data <= t);
  add('agenda', 'cal', 'Eventos com nota emitida', ev.filter((e) => e.notaEmitida).length, ev.length);

  // Indicadores preenchidos no mês
  let indT = 0, indF = 0;
  for (const ind of s.inds || []) for (const l of Object.keys(ind.v || {})) { indT++; const v = ind.v[l][mk]; if (v !== undefined && v !== null && v !== '') indF++; }
  add('indicadores', 'chart', 'Indicadores preenchidos', indF, indT);

  // Documentos em dia (não vencidos)
  const dc = (s.docs || []).filter((d) => d.validade);
  add('documentos', 'doc', 'Documentos em dia', dc.filter((d) => d.validade >= t).length, dc.length);

  // Atas: pautas, reuniões e perguntas do mês
  const pa = (s.pautas || []).filter((p) => noMes(p.criado) || noMes(p.discutidaEm) || p.status !== 'discutida');
  add('atas', 'flag', 'Pautas conversadas', pa.filter((p) => p.status === 'discutida').length, pa.length);
  const re = (s.reunioes || []).filter((r) => noMes(r.data) && r.data <= t);
  add('atas', 'users', 'Reuniões realizadas', re.filter((r) => r.status === 'realizada').length, re.length);
  const pg = (s.perguntas || []).filter((q) => noMes(q.criado) || noMes(q.respondidaEm) || q.status !== 'respondida');
  add('atas', 'help', 'Perguntas respondidas', pg.filter((q) => q.status === 'respondida').length, pg.length);

  return { mk, L };
}

export function render() {
  const { mk, L } = linhas();
  const geral = L.length ? Math.round(L.reduce((a, x) => a + x.pct, 0) / L.length) : 0;
  const ord = [...L].sort((a, b) => a.pct - b.pct);
  return {
    html: `${header('Progresso do mês', monthName(mk) + ' ' + mk.slice(0, 4))}
      <section class="card">
        <div class="between"><div><div class="t" style="font-weight:700">Geral de ${monthName(mk).toLowerCase()}</div><div class="small">Média das ${L.length} partes com algo preenchido neste mês</div></div><b style="font-size:26px;color:${pctColor(geral)}">${L.length ? geral + '%' : '—'}</b></div>
        <div class="mt8">${bar(geral, pctColor(geral), 8)}</div>
      </section>
      <section class="card">
        <div class="card-h"><span class="t">Por menu</span><span class="small">do que falta mais para o que está em dia</span></div>
        ${ord.map((x) => `<a class="pm-l" href="#/${x.rota}" title="Abrir ${esc(x.nome)}">
          <span class="pm-ic" style="color:${pctColor(x.pct)}">${icon(x.ic, 16)}</span>
          <span class="pm-t"><span class="between"><b>${esc(x.nome)}</b><span class="pm-p" style="color:${pctColor(x.pct)}">${x.pct}%</span></span>
          ${bar(x.pct, pctColor(x.pct), 6)}<span class="tiny">${esc(x.txt)}</span></span></a>`).join('') || '<div class="empty">Nada preenchido neste mês ainda.</div>'}
        <div class="tiny mt8">Só aparecem as partes que têm algo neste mês. Clique numa linha para abrir o menu.</div>
      </section>`,
    on: {}
  };
}
