// Controle de frequência das atividades diárias e semanais: um quadradinho por vez que a atividade era para ser feita,
// verde quando foi feita. Usa os mesmos registros de sempre (recDone), então o que já foi marcado aparece aqui.
import { get, update } from './store.js';
import { icon, openSheet, closeSheet, renderSheet, pctColor } from './ui.js';
import { occurrences, recLevel, addLog, removeLog } from './logic.js';
import { today, nowTime, addDays, addMonths, weekStart, monthKey, monthLen, monthName, dow, br, esc, DOW_SHORT, DOW_FULL } from './util.js';

const INI = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const fimMes = (mk) => mk + '-' + String(monthLen(mk)).padStart(2, '0');
// a contagem começa quando a atividade (ou o app) passou a existir; antes disso o quadradinho não conta como falta
const conta = (o) => o.done || (o.due <= today() && o.due >= (get().createdAt || '') && o.due >= (o.r.desde || ''));
// diária: só até hoje; semanal: dá para adiantar dentro da semana atual
const liberada = (o) => o.done || (o.r.kind === 'weekly' ? weekStart(o.due) <= weekStart(today()) : o.due <= today());

export function marcarFreq(id, due) {
  const o = occurrences(due, due).find((x) => x.r.id === id);
  if (!o || !liberada(o)) return;
  // marcar um dia que já passou registra naquele dia, sem hora (não vira "feita hoje")
  const antes = due < today() && (o.r.kind === 'daily' || weekStart(due) < weekStart(today()));
  const quando = { date: antes ? due : today(), time: antes ? '' : nowTime() };
  update((s) => {
    if (s.recDone[o.key]) { delete s.recDone[o.key]; removeLog(s, 'rec:' + o.key); return; }
    s.recDone[o.key] = quando;
    addLog(s, { id: 'rec:' + o.key, title: o.r.t, cat: o.r.cat, pts: o.r.pts, src: 'rec', due, kind: o.r.kind, recId: id, level: recLevel(o.r, due), ...quando });
  });
}

function quadrado(o, txt = '') {
  if (!o) return '<i class="fq-v"></i>';
  const t = today(), cls = ['fq-q', o.done && 'on', o.due === t && 'hoje', !o.done && !conta(o) && 'fut'].filter(Boolean).join(' ');
  return `<button class="${cls}" data-a="fqMarca" data-id="${o.r.id}" data-d="${o.due}" aria-pressed="${o.done}" ${liberada(o) ? '' : 'disabled'}
    aria-label="${esc(o.r.t)}, ${DOW_FULL[dow(o.due)]} ${br(o.due)}${o.done ? ', feita' : ''}" title="${DOW_SHORT[dow(o.due)]} ${br(o.due)}${o.done ? ' · feita' : ''}">${txt || (o.done ? icon('check', 12, 'stroke-width="3"') : '')}</button>`;
}

function periodo(modo, D, off) {
  if (modo === 'mes') { const mk = addMonths(monthKey(D), off); return { a: mk + '-01', b: fimMes(mk), nome: monthName(mk) + (mk.slice(0, 4) === today().slice(0, 4) ? '' : ' ' + mk.slice(0, 4)) }; }
  const a = addDays(weekStart(D), off * 7), b = addDays(a, 6);
  return { a, b, nome: (a.slice(5, 7) === b.slice(5, 7) ? a.slice(8) : br(a)) + ' a ' + br(b) };
}
const placar = (l) => { const c = l.filter(conta); return [c.filter((o) => o.done).length, c.length]; };

// kind: 'daily' | 'weekly' · modo: 'semana' | 'mes' · off: quantos períodos para trás a partir do dia D
export function freqHtml(kind, D, modo, off) {
  const p = periodo(modo, D, off), t = today(), mes = modo === 'mes';
  const occ = occurrences(p.a, p.b, kind);
  const rs = [...new Set(occ.map((o) => o.r))];
  const doDia = new Set(occ.filter((o) => o.due === D).map((o) => o.r.id));
  rs.sort((x, y) => (kind === 'weekly' ? x.wday - y.wday : doDia.has(y.id) - doDia.has(x.id))); // diárias: primeiro as que são do dia escolhido
  // colunas: dias da semana, dias do mês ou semanas do mês (semanais no mês)
  let cols, cab;
  if (mes && kind === 'weekly') {
    cols = []; for (let w = weekStart(p.a); w <= p.b; w = addDays(w, 7)) cols.push([w, addDays(w, 6)]);
    cab = cols.map((c, i) => [(i + 1) + 'ª', t >= c[0] && t <= c[1]]);
  } else {
    cols = []; for (let d = p.a; d <= p.b; d = addDays(d, 1)) cols.push([d, d]);
    cab = cols.map((c, i) => [mes ? (i % 7 === 0 ? String(i + 1) : '') : INI[i], c[0] === t]);
  }
  const fino = mes && kind === 'daily'; // mês das diárias: quadradinhos pequenos, a linha abre o calendário para marcar
  const [f, n] = placar(occ), pct = n ? Math.round((f / n) * 100) : null;
  const linha = (r) => {
    const l = occ.filter((o) => o.r === r), [a, b] = placar(l);
    const atr = kind === 'weekly' && !off && l.find((o) => !o.done && o.due < t && conta(o) && o.due >= weekStart(D));
    const info = [kind === 'weekly' ? DOW_SHORT[r.wday] : '', r.time || ''].filter(Boolean).join(' · ');
    const cel = cols.map(([de, ate]) => { const o = l.find((x) => x.due >= de && x.due <= ate); return fino ? (o ? `<i class="fq-q ${o.done ? 'on' : conta(o) ? '' : 'fut'} ${o.due === t ? 'hoje' : ''}"></i>` : '<i class="fq-v"></i>') : quadrado(o); }).join('');
    return `<div class="fq-l"><button class="fq-n" data-a="fqAbrir" data-id="${r.id}" title="Ver o calendário desta atividade"><span>${esc(r.t)}</span><small>${atr ? '<em>Atrasada</em> · ' : ''}${info ? esc(info) + ' · ' : ''}${a} de ${b}</small></button>
      ${fino ? `<button class="fq-g" data-a="fqAbrir" data-id="${r.id}" aria-label="${esc(r.t)}: ${a} de ${b}. Abrir o calendário">${cel}</button>` : `<div class="fq-g">${cel}</div>`}</div>`;
  };
  return `<div class="fq ${mes ? 'mes' : 'sem'} ${fino ? 'fino' : ''}" style="--n:${cols.length}">
      <div class="fq-top"><div class="fq-m" role="group" aria-label="Período">${[['semana', 'Semana'], ['mes', 'Mês']].map(([v, l]) => `<button class="${modo === v ? 'on' : ''}" data-a="fqModo" data-v="${v}" aria-pressed="${modo === v}">${l}</button>`).join('')}</div>
        <button class="ds-nav" data-a="fqNav" data-n="-1" aria-label="Período anterior">${icon('back', 13)}</button><b class="fq-p">${esc(p.nome)}</b>
        <button class="ds-nav" data-a="fqNav" data-n="1" aria-label="Próximo período" ${p.b >= t ? 'disabled' : ''}>${icon('next', 13)}</button>
        ${pct === null ? '' : `<span class="fq-pct"><b style="color:${pctColor(pct)}">${pct}%</b> ${f} de ${n}</span>`}</div>
      ${rs.length ? `<div class="fq-l fq-cab" aria-hidden="true"><span></span><div class="fq-g">${cab.map(([x, h]) => `<span class="${h ? 'hoje' : ''}">${x}</span>`).join('')}</div></div>${rs.map(linha).join('')}` : `<div class="empty">Nenhuma atividade ${kind === 'daily' ? 'diária' : 'semanal'} neste período.</div>`}</div>`;
}

// Calendário do mês de uma atividade, com quadradinhos grandes para marcar ou corrigir
export function abrirFreq(id, mk0) {
  let mk = mk0 || monthKey(today());
  openSheet(() => {
    const r = get().recurring.find((x) => x.id === id); if (!r) return null;
    const l = occurrences(mk + '-01', fimMes(mk)).filter((o) => o.r.id === id), [a, b] = placar(l);
    const dias = Array.from({ length: monthLen(mk) }, (_, i) => {
      const o = l.find((x) => Number(x.due.slice(8)) === i + 1);
      return o ? quadrado(o, String(i + 1)) : `<i class="fq-v">${i + 1}</i>`;
    }).join('');
    return {
      html: `<div class="sheet-t">${esc(r.t)}</div>
        <div class="fq-top"><button class="ds-nav" data-a="nav" data-n="-1" aria-label="Mês anterior">${icon('back', 13)}</button><b class="fq-p">${monthName(mk)} ${mk.slice(0, 4)}</b><button class="ds-nav" data-a="nav" data-n="1" aria-label="Próximo mês" ${mk >= monthKey(today()) ? 'disabled' : ''}>${icon('next', 13)}</button>
          <span class="fq-pct">${b ? `<b style="color:${pctColor((a / b) * 100)}">${Math.round((a / b) * 100)}%</b> ${a} de ${b}` : ''}</span></div>
        <div class="fq-cal">${INI.map((x) => `<span>${x}</span>`).join('')}${'<span></span>'.repeat(dow(mk + '-01'))}${dias}</div>
        <div class="actions"><button class="btn" data-a="fim">Fechar</button></div>`,
      on: {
        nav: (d) => { mk = addMonths(mk, Number(d.n)); renderSheet(); },
        fqMarca: (d) => { marcarFreq(d.id, d.d); renderSheet(); },
        fim: () => closeSheet()
      }
    };
  });
}
