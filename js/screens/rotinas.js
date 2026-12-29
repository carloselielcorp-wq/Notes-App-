// Rotinas: painel do mês no estilo bullet journal. Uma coluna por dia; diárias em quadradinhos,
// semanais e mensais em faixas (colunas mescladas). Em cima, a conformidade de cada tipo.
import { header, icon, refresh, bar, pctColor } from '../ui.js';
import { occurrences } from '../logic.js';
import { today, addDays, weekStart, monthKey, monthLen, addMonths, monthName, dow, br, esc, DOW_SHORT, DOW_FULL } from '../util.js';
import { tocar, perguntarFolga, conformidade, situacao, celula, faixa } from '../frequencia.js';
import { openRec } from './tarefas.js';

const ui = { off: 0, x: null, mes: '' }; // x: posição da rolagem lateral (a tela é redesenhada a cada toque)
const KIND = [['daily', 'Diárias'], ['weekly', 'Semanais'], ['monthly', 'Mensais']];

export function render() {
  const t = today(), mk = addMonths(monthKey(t), ui.off);
  const n = monthLen(mk), ini = mk + '-01', fim = mk + '-' + String(n).padStart(2, '0');
  const dias = Array.from({ length: n }, (_, i) => addDays(ini, i));
  if (ui.mes !== mk) { ui.mes = mk; ui.x = null; }

  // as semanas da ponta aparecem nos dois meses, mas contam só naquele em que têm mais dias (o da quinta-feira)
  const occ = {
    daily: occurrences(ini, fim, 'daily', true),
    weekly: occurrences(weekStart(ini), addDays(weekStart(fim), 6), 'weekly', true),
    monthly: occurrences(ini, fim, 'monthly', true)
  };
  const doMes = (l) => l.filter((o) => monthKey(o.r.kind === 'weekly' ? addDays(weekStart(o.due), 3) : o.due) === mk);

  const kpi = ([k, nome]) => {
    const c = conformidade(doMes(occ[k]));
    return `<div class="bj-k"><span>${nome}</span><b style="color:${c.pct === null ? 'var(--dim)' : pctColor(c.pct)}">${c.pct === null ? '—' : c.pct + '%'}</b>
      ${bar(c.pct ?? 0, pctColor(c.pct ?? 0), 4)}<small>${c.n ? `${c.f} de ${c.n} feitas` : 'nada vencido ainda'}${c.folgas ? ` · ${c.folgas} folga${c.folgas > 1 ? 's' : ''}` : ''}</small></div>`;
  };

  const nome = (r, l) => {
    const c = conformidade(doMes(l));
    const info = [r.kind === 'weekly' && !r.flex ? 'até ' + DOW_SHORT[r.wday].toLowerCase() : '', r.kind === 'monthly' ? 'até dia ' + Number(l[0].due.slice(8)) : '', r.kind !== 'monthly' && c.n ? `${c.f} de ${c.n}` : ''].filter(Boolean).join(' · ');
    return `<button class="bj-n" data-a="rotEditar" data-id="${r.id}" title="Editar ${esc(r.t)}"><span>${esc(r.t)}</span>${info ? `<small>${info}</small>` : ''}</button>`;
  };
  const TXT = { feito: 'Feito', nao: 'Não fiz', falta: 'Não preenchido', folga: 'Folga' };
  const celulas = (k, l) => {
    if (k === 'daily') { const por = new Map(l.map((o) => [o.due, o])); return dias.map((d) => celula(por.get(d), d)).join(''); }
    if (k === 'monthly') { const st = situacao(l[0]); return faixa(l[0], n, TXT[st] || 'Toque para marcar'); }
    let h = '';
    for (let w = weekStart(ini); w <= fim; w = addDays(w, 7)) {
      const a = w < ini ? ini : w, b = addDays(w, 6) > fim ? fim : addDays(w, 6), span = Number(b.slice(8)) - Number(a.slice(8)) + 1;
      const o = l.find((x) => weekStart(x.due) === w);
      h += o ? faixa(o, span, span > 4 ? TXT[situacao(o)] || '' : '') : `<i style="grid-column:span ${span}"></i>`;
    }
    return h;
  };
  const secao = ([k, titulo]) => {
    const rs = [...new Set(occ[k].map((o) => o.r))];
    if (k === 'monthly') rs.sort((a, b) => occ[k].find((o) => o.r === a).due.localeCompare(occ[k].find((o) => o.r === b).due));
    return `<div class="bj-s"><div class="bj-st"><b>${titulo}</b><button class="lnk" data-a="rotNova" data-k="${k}" aria-label="Nova rotina: ${titulo.toLowerCase()}">+ nova</button></div></div>
      ${rs.map((r) => { const l = occ[k].filter((o) => o.r === r); return `<div class="bj-l">${nome(r, l)}${celulas(k, l)}</div>`; }).join('') || '<div class="bj-s"><div class="bj-st tiny">Nenhuma rotina aqui.</div></div>'}`;
  };
  const folgaDia = (d) => { const l = occ.daily.filter((o) => o.due === d && !o.done); return l.length > 0 && l.every((o) => o.est === 'folga'); };
  const cab = `<div class="bj-l bj-cab"><span class="bj-n"></span>${dias.map((d) => `<button class="bj-d ${d === t ? 'hoje' : ''} ${dow(d) > 4 ? 'fds' : ''} ${folgaDia(d) ? 'folga' : ''}" data-a="rotDia" data-d="${d}" title="Folga em ${DOW_FULL[dow(d)]}, ${br(d)}" aria-label="Folga em ${DOW_FULL[dow(d)]}, ${br(d)}">${DOW_SHORT[dow(d)][0]}<b>${Number(d.slice(8))}</b></button>`).join('')}</div>`;

  // depois de desenhar: mantém a rolagem lateral; ao abrir o mês, deixa o dia de hoje à vista
  queueMicrotask(() => {
    const el = document.querySelector('.bj-rola');
    if (!el) return;
    if (ui.x === null) { const h = el.querySelector('.bj-d.hoje'), nm = el.querySelector('.bj-cab .bj-n'); ui.x = h ? Math.max(0, h.offsetLeft - nm.offsetWidth - h.offsetWidth * 3) : 0; }
    el.scrollLeft = ui.x;
    el.addEventListener('scroll', () => { ui.x = el.scrollLeft; }, { passive: true });
  });

  return {
    html: `${header('Rotinas', '')}
      <div class="bj-top"><button class="ds-nav" data-a="rotMes" data-n="-1" aria-label="Mês anterior">${icon('back', 14)}</button>
        <b aria-live="polite">${monthName(mk)} ${mk.slice(0, 4)}</b>
        <button class="ds-nav" data-a="rotMes" data-n="1" aria-label="Próximo mês" ${ui.off >= 1 ? 'disabled' : ''}>${icon('next', 14)}</button>
        ${ui.off ? '<button class="lnk small" data-a="rotHoje">Mês atual</button>' : ''}</div>
      <div class="bj-ks">${KIND.map(kpi).join('')}</div>
      <section class="card bj"><div class="bj-rola" style="--n:${n}"><div class="bj-g">${cab}${KIND.map(secao).join('')}</div></div>
        <div class="bj-leg"><span><i class="bj-q feito">${icon('check', 9, 'stroke-width="3.2"')}</i>Feito</span><span><i class="bj-q nao">${icon('x', 9, 'stroke-width="3"')}</i>Não fiz ou não preenchido</span><span><i class="bj-q folga">F</i>Folga (não conta)</span><span>Toque de novo para trocar. Toque no dia, em cima, para dar folga nele todo.</span></div></section>`,
    on: {
      rotMarca: (d) => tocar(d.id, d.d),
      rotDia: (d) => { if (occurrences(d.d, d.d, 'daily', true).some((o) => !o.done)) perguntarFolga(d.d); },
      rotMes: (d) => { ui.off = Math.min(1, ui.off + Number(d.n)); refresh(); },
      rotHoje: () => { ui.off = 0; refresh(); },
      rotEditar: (d) => openRec(d.id),
      rotNova: (d) => openRec(null, d.k)
    }
  };
}
