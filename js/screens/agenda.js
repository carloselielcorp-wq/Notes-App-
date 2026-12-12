// Agenda em estilo calendário: visões Dia, Semana e Mês, mini calendário e filtros.
import { get, update, LOJAS } from '../store.js';
import { header, icon, chips, refresh, openSheet, closeSheet, renderSheet, toast, lojaEscolha, comDesfazer, bar, aoDeslizar } from '../ui.js';
import { occurrences, toggleTodo } from '../logic.js';
import { today, br, esc, monthKey, addMonths, monthName, monthLen, dow, addDays, uid, longDate, weekStart, DOW_SHORT, DOW_FULL, nowTime, fmtNum, norm } from '../util.js';
import { openTask } from './tasksheet.js';
import { programarAviso } from './avisos.js';
import { marcarAviso } from '../avisos.js';
import { salvarAnexo, removerArquivo, verAnexo, tamanhoTxt } from '../anexos.js';
import { tabelaEventos, marcarEvento, trazerEventosDaAgenda, fmtDoc } from '../eventos-tabela.js';

export const TYPES = {
  reuniao: ['Reunião', '#2F6BFF'],
  evento: ['Evento', '#8B5CF6'],
  promocao: ['Promoção', '#22A06B'],
  compromisso: ['Compromisso', '#F59E0B'],
  visita: ['Visita', '#14B8A6'],
  extra: ['Extra', '#0EA5A4'],
  tarefa: ['Tarefa do To Do', '#F97316'],
  recorrente: ['Recorrente', '#E5484D']
};
const H0 = 6, H1 = 24, HH = 48; // horas visíveis (06h–24h) e altura de cada hora em px
const ui = { view: null, sel: null, mini: null, hidden: new Set(), aba: 'cal', evMes: null, saiu: true };
// Toda vez que a Agenda é aberta, começa na visão do mês, no dia de hoje.
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/agenda')) ui.saiu = true; });
const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const lerValor = (txt) => { const s = String(txt || '').replace(/[^\d,.-]/g, ''); if (!s) return 0; const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s); return isFinite(n) ? Math.round(n * 100) / 100 : 0; };

const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const fromMin = (n) => String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

export function eventsBetween(a, b) {
  const s = get();
  const out = [];
  // evento de vários dias (e.ate): aparece em cada dia do período
  for (const e of s.agenda) {
    const fim = e.ate && e.ate > e.date ? e.ate : e.date;
    if (fim < a || e.date > b) continue;
    for (let d = e.date < a ? a : e.date, n = 0; d <= fim && d <= b && n < 400; d = addDays(d, 1), n++) out.push({ ...e, date: d, type: TYPES[e.type] ? e.type : 'compromisso', src: 'agenda', done: (e.ok || []).includes(d) });
  }
  for (const t of s.todos) if (t.date && t.time && t.date >= a && t.date <= b) out.push({ id: t.id, title: t.title, date: t.date, time: t.time, end: fromMin(Math.min(toMin(t.time) + 30, 1439)), type: 'tarefa', loja: t.loja, src: 'todo', done: t.done });
  for (const o of occurrences(a, b)) if (o.r.cal) out.push({ id: o.key, title: o.r.t, date: o.due, time: '', type: 'recorrente', src: 'rec', done: o.done });
  // eventos cadastrados na aba Eventos também aparecem no calendário
  for (const ev of s.eventos || []) if (ev.data >= a && ev.data <= b) out.push({ id: ev.id, title: ev.nome + (ev.pessoas ? ' · ' + ev.pessoas + ' pessoas' : ''), date: ev.data, time: ev.hora || '', end: ev.fim || '', type: 'evento', loja: ev.loja, src: 'eventos', done: !!ev.ok });
  // extras (diárias) também, menos os descartados
  for (const x of s.extras || []) if (x.status !== 'descartado') for (const d of diasDe(x)) if (d.data >= a && d.data <= b) out.push({ id: x.id, title: 'Extra · ' + x.nome, date: d.data, time: d.inicio || '', end: d.fim || '', type: 'extra', loja: x.loja, src: 'extras', done: false });
  return out.sort((x, y) => (x.date + (x.time || '99')).localeCompare(y.date + (y.time || '99')));
}

// Confirmar que aconteceu: compromissos (por dia, para os de vários dias) e tarefas com horário
// eventos e promoções são só informação (sem check); compromissos, reuniões, visitas e tarefas com horário têm
export const podeConfirmar = (e) => e.src === 'todo' || (e.src === 'agenda' && e.type !== 'evento' && e.type !== 'promocao' && !/promo/.test(norm(e.title || '')));
export function confirmarAconteceu(src, id, d) {
  let feito = false;
  if (src === 'todo') { const x = get().todos.find((y) => y.id === id); if (x) { feito = !x.done; toggleTodo(id); } }
  else update((st) => {
    if (src === 'agenda') { const x = st.agenda.find((y) => y.id === id); if (!x) return; const l = x.ok || []; feito = !l.includes(d); x.ok = feito ? [...l, d] : l.filter((z) => z !== d); }
    else if (src === 'eventos') { const x = (st.eventos || []).find((y) => y.id === id); if (!x) return; feito = !x.ok; x.ok = feito; }
  });
  toast(feito ? '✓ Confirmado: aconteceu' : 'Desmarcado');
}
// bolinha de confirmar ao lado do compromisso (nas listas); a linha em si continua abrindo o compromisso
export const ckEvento = (e) => (podeConfirmar(e) ? `<button class="ev-ck ${e.done ? 'on' : ''} ${!e.done && e.date < today() ? 'pend' : ''}" data-a="evOk" data-id="${e.id}" data-src="${e.src}" data-d="${e.date}" aria-pressed="${!!e.done}" aria-label="${e.done ? 'Desmarcar: não aconteceu' : 'Confirmar que aconteceu'}" title="${e.done ? 'Aconteceu ✓ (clique para desmarcar)' : 'Confirmar que aconteceu'}">${e.done ? icon('check', 12, 'stroke-width="3"') : ''}</button>` : '<span class="ev-ck-vazio"></span>');

const visible = (list) => list.filter((e) => !ui.hidden.has(e.type));
// marcar/desmarcar todos os calendários (tipos) de uma vez
const todosOn = () => ui.hidden.size === 0;
const btnTodos = () => `<button class="lnk tiny flt-todos" data-a="fltTodos">${todosOn() ? 'Desmarcar todos' : 'Marcar todos'}</button>`;
const alternarTodos = () => { if (todosOn()) Object.keys(TYPES).forEach((k) => ui.hidden.add(k)); else ui.hidden.clear(); };

// Distribui eventos que se sobrepõem lado a lado.
function layout(list) {
  const evs = list.map((e) => {
    const s = Math.max(toMin(e.time), H0 * 60);
    let en = toMin(e.end);
    if (en === null || en <= toMin(e.time)) en = toMin(e.time) + 60;
    return { e, s, en: Math.max(en, s + 20) };
  }).sort((a, b) => a.s - b.s || b.en - a.en);
  let cluster = [], lanes = [], maxEnd = -1;
  const flush = () => { cluster.forEach((x) => { x.n = lanes.length; }); cluster = []; lanes = []; };
  for (const x of evs) {
    if (x.s >= maxEnd && cluster.length) flush();
    let li = lanes.findIndex((end) => end <= x.s);
    if (li < 0) { li = lanes.length; lanes.push(0); }
    lanes[li] = x.en; x.lane = li; cluster.push(x); maxEnd = Math.max(maxEnd, x.en);
  }
  flush();
  return evs;
}

function evBlock(x) {
  const e = x.e, c = TYPES[e.type][1];
  const top = ((x.s - H0 * 60) / 60) * HH;
  const h = Math.max(((x.en - x.s) / 60) * HH - 2, 20);
  const w = 100 / x.n;
  return `<button class="ev ${e.done ? 'done' : ''}" style="--c:${c};top:${top}px;height:${h}px;left:calc(${x.lane * w}% + 3px);width:calc(${w}% - 6px);right:auto" data-a="open" data-id="${e.id}" data-src="${e.src}" title="${esc(e.title)}">
    <b>${esc(e.title)}</b>${h > 34 ? `<span>${esc(e.time)}${e.end ? '–' + esc(e.end) : ''}${e.loja ? ' · ' + esc(e.loja) : ''}</span>` : ''}</button>`;
}
const chip = (e) => `<button class="ev-chip ${e.done ? 'done' : ''}" style="--c:${TYPES[e.type][1]}" data-a="open" data-id="${e.id}" data-src="${e.src}" title="${esc(e.title)}">${e.time ? esc(e.time) + ' ' : ''}${esc(e.title)}</button>`;

function timeGrid(days) {
  const t = today();
  const evs = visible(eventsBetween(days[0], days[days.length - 1]));
  const n = days.length;
  const head = `<div class="wk-head" style="--n:${n}"><div class="tz">GMT-3</div>${days.map((d) => `<button class="wk-day ${d === t ? 'today' : ''} ${d < t ? 'past' : ''}" data-a="goDay" data-d="${d}"><div class="wd">${DOW_SHORT[dow(d)]}</div><div class="dn">${Number(d.slice(8))}</div></button>`).join('')}</div>`;
  const allDay = days.map((d) => evs.filter((e) => e.date === d && !e.time));
  const allRow = allDay.some((l) => l.length) ? `<div class="wk-all" style="--n:${n}"><div class="lb">dia todo</div>${allDay.map((l) => `<div class="c">${l.map(chip).join('')}</div>`).join('')}</div>` : '';
  const hours = Array.from({ length: H1 - H0 }, (_, i) => H0 + i);
  const nowM = toMin(nowTime());
  const cols = days.map((d) => {
    const lay = layout(evs.filter((e) => e.date === d && e.time));
    const now = d === t && nowM >= H0 * 60 ? `<div class="now" style="top:${((nowM - H0 * 60) / 60) * HH}px"></div>` : '';
    return `<div class="wk-col ${d === t ? 'today' : ''}" data-a="slot" data-d="${d}" style="height:${(H1 - H0) * HH}px">${lay.map(evBlock).join('')}${now}</div>`;
  }).join('');
  return `<div class="wk" id="wk-body" style="--hh:${HH}px"><div class="wk-sticky">${head}${allRow}</div>
    <div class="wk-grid" style="--n:${n}">
      <div class="wk-hours" style="height:${(H1 - H0) * HH}px">${hours.map((h, i) => (i ? `<span style="top:${i * HH}px">${String(h).padStart(2, '0')}:00</span>` : '')).join('')}</div>${cols}
    </div></div>`;
}

function monthGrid() {
  const t = today();
  const mk = monthKey(ui.sel);
  const first = mk + '-01';
  const last = mk + '-' + String(monthLen(mk)).padStart(2, '0');
  const start = addDays(first, -dow(first));
  const end = addDays(last, 6 - dow(last));
  const evs = visible(eventsBetween(start, end));
  let cells = '';
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const l = evs.filter((e) => e.date === d);
    cells += `<div class="mo-cell ${d.slice(0, 7) !== mk ? 'out' : ''} ${d === t ? 'today' : ''} ${d === ui.sel ? 'sel' : ''}" data-a="selDay" data-d="${d}" title="Ver os compromissos de ${br(d)}"><span class="n">${Number(d.slice(8))}</span>${l.slice(0, 3).map(chip).join('')}${l.length > 3 ? `<span class="more">+${l.length - 3} mais</span>` : ''}</div>`;
  }
  return `<div class="mo"><div class="mo-head">${DOW_SHORT.map((x) => `<div>${x}</div>`).join('')}</div><div class="mo-grid">${cells}</div></div>`;
}

// Embaixo do mês: os compromissos do dia clicado, com os horários (primeiro os de dia todo)
function painelDia() {
  const d = ui.sel, t = today();
  const evs = visible(eventsBetween(d, d));
  const semHora = evs.filter((e) => !e.time), comHora = evs.filter((e) => e.time);
  const linha = (e) => `<div class="ev-row">${ckEvento(e)}<button class="ag-it ${e.done ? 'done' : ''}" data-a="open" data-id="${e.id}" data-src="${e.src}">
      <span class="ag-h">${e.time ? `<b>${esc(e.time)}</b>${e.end ? `<small>até ${esc(e.end)}</small>` : ''}` : '<b>Dia todo</b>'}</span>
      <i style="background:${TYPES[e.type][1]}"></i>
      <span class="grow"><b>${esc(e.title)}</b><small>${esc([TYPES[e.type][0], e.loja].filter(Boolean).join(' · '))}</small></span></button></div>`;
  return `<section class="card ag-dia"><div class="card-h"><span class="t">${d === t ? 'Hoje · ' : ''}${esc(longDate(d))}</span>${evs.length ? `<span class="cnt">${evs.length}</span>` : ''}
      <button class="pill" data-a="newDia">${icon('plus', 13)} Novo neste dia</button><button class="pill" data-a="verDia">Ver na grade de horários</button></div>
    ${evs.length ? `<div class="ag-lista">${semHora.map(linha).join('')}${comHora.map(linha).join('')}</div>` : '<div class="empty">Nada marcado neste dia. Use “Novo neste dia” para marcar algo.</div>'}</section>`;
}

function mini() {
  const t = today();
  const mk = ui.mini;
  const first = mk + '-01';
  const last = mk + '-' + String(monthLen(mk)).padStart(2, '0');
  const start = addDays(first, -dow(first));
  const end = addDays(last, 6 - dow(last));
  const ws = weekStart(ui.sel), we = addDays(ws, 6);
  const evs = visible(eventsBetween(start, end));
  let cells = '';
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const types = [...new Set(evs.filter((e) => e.date === d).map((e) => e.type))].slice(0, 3);
    cells += `<button class="${d.slice(0, 7) !== mk ? 'out' : ''} ${d === t ? 'today' : ''} ${d === ui.sel ? 'sel' : ''} ${ui.view === 'week' && d >= ws && d <= we ? 'inweek' : ''}" data-a="pick" data-d="${d}" aria-label="${br(d)}"><span>${Number(d.slice(8))}</span><span class="dots">${types.map((ty) => `<i style="background:${TYPES[ty][1]}"></i>`).join('')}</span></button>`;
  }
  return `<div class="between mb8"><b style="font-size:14px">${monthName(mk)} ${mk.slice(0, 4)}</b><span class="row" style="gap:2px"><button class="ibtn" data-a="miniPrev" aria-label="Mês anterior">${icon('back', 16)}</button><button class="ibtn" data-a="miniNext" aria-label="Próximo mês">${icon('next', 16)}</button></span></div>
    <div class="cal">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((x) => `<div class="wd">${x}</div>`).join('')}${cells}</div>`;
}

function title() {
  const v = ui.view, d = ui.sel;
  if (v === 'month') return monthName(d.slice(0, 7)) + ' ' + d.slice(0, 4);
  if (v === 'day') return longDate(d) + ' · ' + monthName(d.slice(0, 7)).slice(0, 3) + ' ' + d.slice(0, 4);
  const a = weekStart(d), b = addDays(a, 6);
  return a.slice(0, 7) === b.slice(0, 7) ? monthName(a.slice(0, 7)) + ' ' + a.slice(0, 4) : monthName(a.slice(0, 7)).slice(0, 3) + ' – ' + monthName(b.slice(0, 7)).slice(0, 3) + ' ' + b.slice(0, 4);
}

function scrollToWork() {
  const b = document.getElementById('wk-body');
  if (!b) return;
  const nowM = toMin(nowTime());
  const target = (ui.sel === today() || ui.view === 'week') && nowM > 9 * 60 ? nowM - 90 : 7.5 * 60;
  b.scrollTop = Math.max(0, ((target - H0 * 60) / 60) * HH);
}

export function render() {
  const t = today();
  if (ui.saiu) { ui.view = 'month'; ui.sel = t; ui.mini = monthKey(t); ui.evMes = monthKey(t); ui.saiu = false; }
  ui.sel = ui.sel || t;
  ui.mini = ui.mini || monthKey(ui.sel);
  ui.evMes = ui.evMes || monthKey(t);
  const days = ui.view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(weekStart(ui.sel), i)) : [ui.sel];
  const body = ui.view === 'month' ? monthGrid() + painelDia() : timeGrid(days);
  const abas = `<div class="seg ag-abas" role="group" aria-label="Calendário, eventos ou extras"><button class="${ui.aba === 'cal' ? 'on' : ''}" data-a="aba" data-v="cal">${icon('cal', 14)} Calendário</button><button class="${ui.aba === 'eventos' ? 'on' : ''}" data-a="aba" data-v="eventos">${icon('star', 14)} Eventos do mês</button><a class="ag-link" href="#/extras">${icon('users', 14)} Extras ›</a></div>`;
  setTimeout(trazerEventosDaAgenda, 0);
  if (ui.aba === 'eventos') return telaEventos(abas);
  const filters = Object.entries(TYPES).map(([k, v]) => `<button class="${ui.hidden.has(k) ? '' : 'on'}" style="--c:${v[1]}" data-a="flt" data-v="${k}" aria-pressed="${!ui.hidden.has(k)}"><span class="ck">${ui.hidden.has(k) ? '' : icon('check', 12, 'stroke-width="3"')}</span>${esc(v[0])}</button>`).join('');
  const mobChips = Object.entries(TYPES).map(([k, v]) => ({ v: k, label: v[0].replace(' do To Do', 's'), color: v[1], on: !ui.hidden.has(k) }));

  const out = {
    html: `${header('Agenda', 'Eventos, reuniões, compromissos e tarefas com horário')}
      ${abas}
      <div class="ag">
        <aside class="ag-side">
          <button class="btn primary create" data-a="new">${icon('plus', 18)} Criar evento</button>
          ${mini()}
          <div class="side-t flt-cab">Calendários${btnTodos()}</div>
          <div class="flt">${filters}</div>
        </aside>
        <section>
          <div class="ag-tool">
            <button class="btn" data-a="todayBtn">Hoje</button>
            <span class="navgrp"><button data-a="prev" aria-label="Anterior">${icon('back', 16)}</button><button data-a="next" aria-label="Próximo">${icon('next', 16)}</button></span>
            <span class="ttl">${esc(title())}</span>
            <div class="seg" role="group">${[['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês']].map(([v, l]) => `<button class="${ui.view === v ? 'on' : ''}" data-a="view" data-v="${v}" aria-pressed="${ui.view === v}">${l}</button>`).join('')}</div>
          </div>
          <div class="ag-mob mb8 flt-mob" style="overflow-x:auto">${btnTodos()}${chips(mobChips, 'flt')}</div>
          ${body}
        </section>
      </div>
      <button class="fab" data-a="new" aria-label="Criar evento">${icon('plus', 24)}<span class="fab-l">Criar evento</span></button>`,
    after: () => setTimeout(scrollToWork, 0),
    on: {
      prev: () => { ui.sel = ui.view === 'month' ? addMonths(ui.sel.slice(0, 7), -1) + '-01' : addDays(ui.sel, ui.view === 'week' ? -7 : -1); ui.mini = monthKey(ui.sel); refresh(); },
      next: () => { ui.sel = ui.view === 'month' ? addMonths(ui.sel.slice(0, 7), 1) + '-01' : addDays(ui.sel, ui.view === 'week' ? 7 : 1); ui.mini = monthKey(ui.sel); refresh(); },
      todayBtn: () => { ui.sel = today(); ui.mini = monthKey(ui.sel); refresh(); setTimeout(scrollToWork, 0); },
      view: (d) => { ui.view = d.v; refresh(); setTimeout(scrollToWork, 0); },
      pick: (d) => { ui.sel = d.d; ui.mini = monthKey(d.d); refresh(); },
      miniPrev: () => { ui.mini = addMonths(ui.mini, -1); refresh(); },
      miniNext: () => { ui.mini = addMonths(ui.mini, 1); refresh(); },
      goDay: (d) => { ui.sel = d.d; ui.view = 'day'; ui.mini = monthKey(d.d); refresh(); setTimeout(scrollToWork, 0); },
      selDay: (d) => { ui.sel = d.d; ui.mini = monthKey(d.d); refresh(); setTimeout(() => document.querySelector('.ag-dia')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30); },
      newDia: () => openEvent(null, ui.sel),
      verDia: () => { ui.view = 'day'; refresh(); setTimeout(scrollToWork, 0); },
      aba: (d) => { ui.aba = d.v; refresh(); },
      flt: (d) => { if (ui.hidden.has(d.v)) ui.hidden.delete(d.v); else ui.hidden.add(d.v); refresh(); },
      fltTodos: () => { alternarTodos(); refresh(); },
      slot: (d, el, e) => {
        const y = e.clientY - el.getBoundingClientRect().top;
        const m = Math.max(H0 * 60, Math.min(23 * 60, H0 * 60 + Math.floor((y / HH) * 2) * 30));
        openEvent(null, d.d, fromMin(m));
      },
      evOk: (d) => confirmarAconteceu(d.src, d.id, d.d),
      // botão direito no calendário: num compromisso, abrir/duplicar/mover/excluir; num dia, criar algo nele
      menu: (alvo) => {
        const ev = alvo.closest('[data-a="open"][data-src]');
        if (ev) {
          const { id, src } = ev.dataset;
          const abrir = () => (src === 'agenda' ? openEvent(id) : src === 'eventos' ? abrirFesta(id) : src === 'extras' ? abrirExtra(id) : src === 'todo' ? openTask(id) : toast('Tarefa recorrente: marque como feita no Início.'));
          const itens = [{ label: 'Abrir / editar', icone: 'pencil', fn: abrir }];
          const dEv = ev.closest('.ev-row')?.querySelector('.ev-ck')?.dataset.d || ev.closest('[data-d]')?.dataset.d || '';
          const oc = dEv && eventsBetween(dEv, dEv).find((x) => x.id === id && x.src === src);
          if (oc && podeConfirmar(oc)) itens.push({ label: oc.done ? 'Desmarcar (não aconteceu)' : 'Confirmar que aconteceu', icone: 'check', fn: () => confirmarAconteceu(src, id, dEv) });
          if (src === 'agenda') {
            const e = (get().agenda || []).find((x) => x.id === id);
            if (e) itens.push(
              { label: 'Duplicar', icone: 'plus', fn: () => { update((s2) => { s2.agenda.push({ ...e, id: uid(), createdAt: today() }); }); toast('Compromisso duplicado'); } },
              { label: 'Passar para o dia seguinte', icone: 'next', fn: () => { update((s2) => { const x = s2.agenda.find((y) => y.id === id); if (x) { if (x.ate && x.ate > x.date) x.ate = addDays(x.ate, 1); x.date = addDays(x.date, 1); } }); toast('Passou para ' + br(addDays(e.date, 1))); } },
              '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('agenda-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.agenda = s2.agenda.filter((x) => x.id !== id); }), 'Compromisso excluído') });
          }
          const al = alertasEvento(ev, src, id); // alertas antes do "Excluir"
          const k = itens.findIndex((x) => x && x.perigo);
          return k > 0 ? [...itens.slice(0, k - 1), '-', ...al, ...itens.slice(k - 1)] : [...itens, '-', ...al];
        }
        const dia = alvo.closest('[data-d]');
        const d = dia && /^\d{4}-\d{2}-\d{2}$/.test(dia.dataset.d) ? dia.dataset.d : '';
        if (!d) return null;
        return [{ label: 'Novo compromisso em ' + br(d), icone: 'plus', fn: () => openEvent(null, d) },
          { label: 'Novo extra em ' + br(d), icone: 'users', fn: () => abrirExtra(null, { data: d }) },
          { label: 'Ver o dia', icone: 'cal', fn: () => { ui.sel = d; ui.view = 'day'; ui.mini = monthKey(d); refresh(); setTimeout(scrollToWork, 0); } },
          '-', { label: 'Programar aviso para ' + br(d), icone: 'bell', fn: () => programarAviso(d) }];
      },
      new: () => openEvent(null, ui.sel),
      open: (d) => {
        if (d.src === 'agenda') openEvent(d.id);
        else if (d.src === 'eventos') abrirFesta(d.id);
        else if (d.src === 'extras') abrirExtra(d.id);
        else if (d.src === 'todo') openTask(d.id);
        else toast('Tarefa recorrente: marque como feita no Início. Para mudar, vá em Configurações.');
      }
    }
  };
  if (celular()) return agendaCelular(out, abas);
  return out;
}

// =====================================================================
// Celular: agenda no estilo do calendário do iPhone
// Mês: grade com pontinhos e a lista do dia escolhido embaixo (deslize para trocar de mês).
// Dia: faixa da semana + linha do tempo (deslize para trocar de semana ou de dia).
// =====================================================================
const celular = () => matchMedia('(max-width: 699px)').matches;
const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
let ioAnim = 0;
const animCls = () => { const c = ioAnim > 0 ? ' io-in-prox' : ioAnim < 0 ? ' io-in-ant' : ''; ioAnim = 0; return c; };
aoDeslizar('.io-grade', (dir) => { const mk = addMonths(monthKey(ui.sel), dir); ui.sel = mk === monthKey(today()) ? today() : mk + '-01'; ui.mini = mk; ioAnim = dir; refresh(); });
aoDeslizar('.io-semana', (dir) => { ui.sel = addDays(ui.sel, 7 * dir); ui.mini = monthKey(ui.sel); ioAnim = dir; refresh(); });
aoDeslizar('.io-corpo', (dir) => { ui.sel = addDays(ui.sel, dir); ui.mini = monthKey(ui.sel); refresh(); });

function ioMes() {
  const t = today(), mk = monthKey(ui.sel);
  const first = mk + '-01', last = mk + '-' + String(monthLen(mk)).padStart(2, '0');
  const evs = visible(eventsBetween(first, last));
  let cells = '<span class="io-vazio"></span>'.repeat(dow(first));
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const cores = [...new Set(evs.filter((e) => e.date === d).map((e) => TYPES[e.type][1]))].slice(0, 3);
    cells += `<button class="io-d ${d === t ? 'hoje' : ''} ${d === ui.sel ? 'sel' : ''} ${dow(d) >= 5 ? 'fds' : ''}" data-a="ioDia" data-d="${d}" aria-label="${esc(longDate(d))}"><b>${Number(d.slice(8))}</b><span class="io-pts">${cores.map((c) => `<i style="background:${c}"></i>`).join('')}</span></button>`;
  }
  return `<div class="io-mes-t"><b>${monthName(mk)}</b> <span>${mk.slice(0, 4)}</span></div>
    <div class="io-letras">${LETRAS.map((l) => `<span>${l}</span>`).join('')}</div>
    <div class="io-grade${animCls()}">${cells}</div>
    ${ioLista()}`;
}
function ioLista() {
  const d = ui.sel, t = today();
  const evs = visible(eventsBetween(d, d));
  const linha = (e) => `<div class="ev-row io">${ckEvento(e)}<button class="io-ev ${e.done ? 'done' : ''}" data-a="open" data-id="${e.id}" data-src="${e.src}">
      <i style="background:${TYPES[e.type][1]}"></i>
      <span class="grow"><b>${esc(e.title)}</b><small>${esc([TYPES[e.type][0], e.loja].filter(Boolean).join(' · '))}</small></span>
      <span class="io-h">${e.time ? `${esc(e.time)}${e.end ? `<small>${esc(e.end)}</small>` : ''}` : '<small>dia todo</small>'}</span></button></div>`;
  const semHora = evs.filter((e) => !e.time), comHora = evs.filter((e) => e.time);
  return `<div class="io-lista"><div class="io-lista-t">${d === t ? 'Hoje · ' : ''}${esc(longDate(d))}</div>
    ${evs.length ? semHora.concat(comHora).map(linha).join('') : '<div class="io-nada">Nenhum evento</div>'}</div>`;
}
function ioDiaView() {
  const t = today(), ws = weekStart(ui.sel);
  const dias = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const evs = visible(eventsBetween(dias[0], dias[6]));
  const faixa = dias.map((d, i) => `<button class="io-sd ${d === t ? 'hoje' : ''} ${d === ui.sel ? 'sel' : ''}" data-a="ioDia" data-d="${d}"><span>${LETRAS[i]}</span><b>${Number(d.slice(8))}</b><i ${evs.some((e) => e.date === d) ? '' : 'style="visibility:hidden"'}></i></button>`).join('');
  return `<div class="io-semana"><div class="io-faixa${animCls()}">${faixa}</div></div>
    <div class="io-dia-t">${DOW_FULL[dow(ui.sel)].replace(/^./, (c) => c.toUpperCase())}, ${Number(ui.sel.slice(8))} de ${monthName(monthKey(ui.sel)).toLowerCase()} de ${ui.sel.slice(0, 4)}</div>
    <div class="io-corpo">${timeGrid([ui.sel])}</div>`;
}
function calendariosCelular() {
  openSheet(() => ({
    html: `<div class="sheet-t flt-cab">Calendários${btnTodos()}</div>
      <div class="io-cals">${Object.entries(TYPES).map(([k, v]) => `<button class="io-cal" data-a="flt" data-v="${k}" aria-pressed="${!ui.hidden.has(k)}"><span class="io-ck" style="--c:${v[1]}">${ui.hidden.has(k) ? '' : icon('check', 13, 'stroke-width="3"')}</span><span class="grow">${esc(v[0])}</span></button>`).join('')}</div>
      <div class="actions"><button class="btn primary" data-a="ok">Pronto</button></div>`,
    on: { flt: (d) => { if (ui.hidden.has(d.v)) ui.hidden.delete(d.v); else ui.hidden.add(d.v); renderSheet(); refresh(); }, fltTodos: () => { alternarTodos(); renderSheet(); refresh(); }, ok: () => closeSheet() }
  }));
}
function agendaCelular(out, abas) {
  if (ui.view === 'week') ui.view = 'day';
  const mes = ui.view !== 'day';
  const mk = monthKey(ui.sel);
  out.html = `<div class="io">
      <div class="io-top">
        ${mes ? `<button class="io-txt" data-a="ioHoje">Hoje</button>` : `<button class="io-txt" data-a="ioVoltar">${icon('back', 18)} ${monthName(mk)}</button>`}
        <span class="grow"></span>
        ${mes ? '' : '<button class="io-txt" data-a="ioHoje">Hoje</button>'}
        <button class="io-ic" data-a="ioCal" aria-label="Calendários">${icon('tag', 19)}</button>
        <button class="io-ic" data-a="new" aria-label="Novo evento">${icon('plus', 24)}</button>
      </div>
      ${abas}
      ${mes ? ioMes() : ioDiaView()}
    </div>`;
  Object.assign(out.on, {
    ioDia: (d) => {
      if (ui.view !== 'day' && d.d === ui.sel) { ui.view = 'day'; refresh(); setTimeout(scrollToWork, 0); return; } // tocar de novo no dia abre a linha do tempo
      ui.sel = d.d; ui.mini = monthKey(d.d); refresh(); if (ui.view === 'day') setTimeout(scrollToWork, 0);
    },
    ioVoltar: () => { ui.view = 'month'; refresh(); },
    ioHoje: () => { ui.sel = today(); ui.mini = monthKey(ui.sel); refresh(); setTimeout(scrollToWork, 0); },
    ioCal: () => calendariosCelular()
  });
  return out;
}

export function openEvent(id, date, time) {
  const s = get();
  const ex = id ? s.agenda.find((e) => e.id === id) : null;
  if (id && !ex) return;
  const d = ex ? { end: '', ...ex } : { title: '', date: date || today(), time: time || '', end: time ? fromMin(Math.min(toMin(time) + 60, 1439)) : '', type: 'reuniao', loja: '', notes: '' };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Editar evento' : 'Novo evento'}</div>
      <div class="frow"><span class="fi">${icon('title', 20)}</span><input id="e-title" class="title-in" data-in="title" data-enter="save" value="${esc(d.title)}" placeholder="Adicionar título" maxlength="120" autocomplete="off"></div>
      <div class="frow"><span class="fi">${icon('clock', 20)}</span><div class="ftime">
        <input id="e-date" type="date" data-in="date" value="${d.date}" aria-label="Data">
        <input id="e-time" type="time" data-ch="time" value="${esc(d.time)}" aria-label="Início">
        <span class="dash">–</span>
        <input id="e-end" type="time" data-in="end" value="${esc(d.end)}" aria-label="Fim">
      </div></div>
      <div class="frow"><span class="fi">${icon('cal', 20)}</span><div class="ftime"><span class="small">Até</span><input id="e-ate" type="date" data-in="ate" value="${esc(d.ate || '')}" min="${d.date}" aria-label="Até (para evento de vários dias)"><span class="tiny">opcional · para evento de vários dias</span></div></div>
      <div class="frow"><span class="fi">${icon('tag', 20)}</span>${chips(['reuniao', 'evento', 'promocao', 'compromisso', 'visita'].map((k) => ({ v: k, label: TYPES[k][0], color: TYPES[k][1], on: d.type === k })), 'type')}</div>
      <div class="frow"><span class="fi">${icon('pin', 20)}</span>${chips([{ v: '', label: 'Sem loja', on: !d.loja }].concat(LOJAS.map((l) => ({ v: l, label: l, on: d.loja === l }))), 'loja')}</div>
      <div class="frow top-al"><span class="fi">${icon('text', 20)}</span><textarea id="e-notes" data-in="notes" placeholder="Adicionar descrição">${esc(d.notes)}</textarea></div>
      <div class="actions">${ex ? '<button class="btn danger" data-a="del" style="margin-right:auto">Excluir</button>' : ''}<button class="btn" data-a="cancel">Cancelar</button><button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      title: (v) => { d.title = v; }, date: (v) => { d.date = v; }, ate: (v) => { d.ate = v; }, notes: (v) => { d.notes = v; }, end: (v) => { d.end = v; },
      time: (v) => {
        const dur = toMin(d.end) !== null && toMin(d.time) !== null ? toMin(d.end) - toMin(d.time) : 60;
        d.time = v;
        if (v) { d.end = fromMin(Math.min(toMin(v) + Math.max(dur, 15), 1439)); const el = document.getElementById('e-end'); if (el) el.value = d.end; }
      },
      type: (x) => {
        // Evento vai para a lista de eventos (com o relatório: ticket, pessoas, valor, nota) e aparece no calendário
        if (x.v === 'evento') { closeSheet();
          if (ex) { update((s2) => { const a = s2.agenda.find((e) => e.id === id); if (a) a.type = 'evento'; }); trazerEventosDaAgenda(); abrirFesta(id); return; }
          abrirFesta(null, { nome: (document.getElementById('e-title')?.value ?? d.title).trim(), data: d.date, hora: d.time, fim: d.end, loja: d.loja || LOJA_EVENTO, obs: d.notes }); return; }
        d.type = x.v; renderSheet();
      },
      loja: (x) => { d.loja = x.v; renderSheet(); },
      cancel: () => closeSheet(),
      del: () => { if (!confirm('Excluir este evento da agenda?')) return; update((s2) => { s2.agenda = s2.agenda.filter((e) => e.id !== id); }); closeSheet(); toast('Evento excluído'); },
      save: () => {
        d.title = (document.getElementById('e-title')?.value ?? d.title).trim();
        if (!d.title || !d.date) { toast('Preencha título e data'); return; }
        if (d.time && d.end && toMin(d.end) <= toMin(d.time)) { toast('O fim precisa ser depois do início'); return; }
        if (!d.time) d.end = '';
        if (!d.ate || d.ate <= d.date) delete d.ate;
        update((s2) => {
          if (ex) { const alvo = s2.agenda.find((e) => e.id === id); Object.assign(alvo, d); if (!d.ate) delete alvo.ate; }
          else s2.agenda.push({ ...d, id: uid(), createdAt: today() });
        });
        ui.sel = d.date; ui.mini = monthKey(d.date);
        closeSheet(); toast(ex ? 'Evento atualizado' : 'Evento criado');
      }
    }
  }));
  setTimeout(() => { const el = document.getElementById('e-title'); if (el && !ex) el.focus(); }, 60);
}

// =====================================================================
// Eventos do mês e Extras (abas da Agenda)
// =====================================================================
const uberLogo = '<span class="uber-logo" aria-hidden="true">Uber</span>';
const uberTxt = (x) => [x.uberIda ? 'ida' : '', x.uberVolta ? 'volta' : ''].filter(Boolean).join(' e ');
const uberBadge = (x) => (x.uberIda || x.uberVolta ? `<span class="uber-tag" title="Uber: ${uberTxt(x)}">${uberLogo}<small>${uberTxt(x)}</small></span>` : '');
// botões Ida / Volta: ao marcar, aparece o logo da Uber
const uberBotoes = (d) => `<div class="uber-grupo">${[['uberIda', 'Ida'], ['uberVolta', 'Volta']].map(([k, l]) => `<button type="button" class="uber-tg ${d[k] ? 'on' : ''}" data-a="uber" data-k="${k}" aria-pressed="${!!d[k]}">${d[k] ? uberLogo : icon('plus', 14)}<span>${l}</span></button>`).join('')}</div>`;
const mesNav = (mk, prev, next) => `<div class="between mb8"><button class="ibtn" data-a="${prev}" aria-label="Mês anterior">${icon('back', 18)}</button><b>${monthName(mk)} ${mk.slice(0, 4)}</b><button class="ibtn" data-a="${next}" aria-label="Próximo mês">${icon('next', 18)}</button></div>`;
const resumo = (itens) => `<div class="kpis">${itens.map(([l, v, m, cor]) => `<div class="kpi"><div class="l">${l}</div><div class="v" ${cor ? `style="color:${cor}"` : ''}>${v}</div>${m ? `<div class="m">${m}</div>` : ''}</div>`).join('')}</div>`;
const quandoTxt = (data, h, f) => DOW_SHORT[dow(data)] + ' ' + br(data) + (h ? ' · ' + h + (f ? '–' + f : '') : '');

function telaEventos(abas) {
  const s = get();
  const t = today();
  const mk = ui.evMes;
  const lista = (s.eventos || []).filter((e) => monthKey(e.data) === mk).sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
  const pend = lista.filter((e) => !e.notaEmitida);
  const linha = (e) => `<div class="tl tl-link ev-l" data-a="evAbrir" data-id="${e.id}">
      <span class="ev-data"><b>${Number(e.data.slice(8))}</b><small>${DOW_SHORT[dow(e.data)]}</small></span>
      <span class="tl-t">${e.ticket ? `<span class="ev-ticket">#${esc(e.ticket)}</span> ` : ''}${esc(e.nome)}
        <span class="tl-m">${esc([e.hora ? e.hora + (e.fim ? '–' + e.fim : '') : '', e.local, e.loja, e.pessoas ? e.pessoas + ' pessoas' : '', e.pessoas && e.valor ? brl(e.valor / e.pessoas) + ' por pessoa/pote' : ''].filter(Boolean).join(' · '))}</span></span>
      ${uberBadge(e)}
      <span class="ev-valor">${e.valor ? brl(e.valor) : ''}</span>
      ${e.anexo ? `<button class="pill" data-a="evVerAnexo" data-id="${e.id}" title="Ver a nota anexada">${icon('doc', 13)} Nota</button>` : ''}
      <button class="tl-d ${e.notaEmitida ? '' : e.data < t ? 'late' : 'soon'} nota-tg" data-a="evNota" data-id="${e.id}" title="Clique para marcar/desmarcar">${e.notaEmitida ? '✓ Nota emitida' : 'Nota pendente'}</button></div>`;
  return {
    html: `${header('Agenda', 'Eventos do mês: ticket, valores, pessoas e notas')}
      ${abas}
      ${mesNav(mk, 'evPrev', 'evNext')}
      ${resumo([['Eventos', lista.length], ['Pessoas', lista.reduce((a, e) => a + (Number(e.pessoas) || 0), 0)], ['Valor total', brl(lista.reduce((a, e) => a + (Number(e.valor) || 0), 0)), (() => { const c = lista.filter((e) => Number(e.pessoas) && Number(e.valor)); const p = c.reduce((a, e) => a + Number(e.pessoas), 0); return p ? 'média ' + brl(c.reduce((a, e) => a + Number(e.valor), 0) / p) + ' por pessoa/pote' : ''; })()], ['Notas pendentes', pend.length, pend.length ? 'para emitir' : 'tudo emitido', pend.length ? 'var(--red)' : 'var(--green)']])}
      ${tabelaEventos(lista, t, 'Eventos de ' + monthName(mk).toLowerCase())}
      <div class="tiny mt8">Os eventos aparecem também no calendário, e o que você marcar como Evento no calendário aparece aqui. Toque numa linha para abrir o relatório.</div>`,
    on: {
      aba: (d) => { ui.aba = d.v; refresh(); },
      evPrev: () => { ui.evMes = addMonths(ui.evMes, -1); refresh(); },
      evNext: () => { ui.evMes = addMonths(ui.evMes, 1); refresh(); },
      evNovo: () => abrirFesta(null),
      evAbrir: (d) => abrirFesta(d.id),
      evVerAnexo: (d) => { const e = (get().eventos || []).find((x) => x.id === d.id); if (e && e.anexo) verAnexo(e.anexo); },
      evNota: (d) => marcarEvento(d.id, 'notaEmitida'),
      evTicket: (d) => marcarEvento(d.id, 'anexoTicket'),
      evAut: (d) => marcarEvento(d.id, 'ticketAut'),
      menu: (alvo) => {
        const row = alvo.closest('[data-a="evAbrir"]'); if (!row) return null;
        const id = row.dataset.id; const e = (get().eventos || []).find((x) => x.id === id); if (!e) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrirFesta(id) },
          { label: e.notaEmitida ? 'Marcar nota como pendente' : 'Marcar nota como emitida', icone: 'check', fn: () => update((st) => { const x = st.eventos.find((y) => y.id === id); x.notaEmitida = !x.notaEmitida; }) },
          ...(e.anexo ? [{ label: 'Ver a nota anexada', icone: 'doc', fn: () => verAnexo(e.anexo) }] : []),
          { label: 'Criar extra para este evento', icone: 'users', fn: () => abrirExtra(null, { eventoId: id, data: e.data, loja: e.loja, inicio: e.hora, fim: e.fim }) },
          '-', { label: 'Excluir evento', icone: 'trash', perigo: true, fn: () => excluirFesta(id) }];
      }
    }
  };
}

function excluirFesta(id) {
  const e = (get().eventos || []).find((x) => x.id === id);
  if (!e) return;
  comDesfazer('evento-del:' + id, `[data-id="${id}"]`, 'excluir', () => { removerArquivo(e.anexo); update((st) => { st.eventos = st.eventos.filter((x) => x.id !== id); (st.extras || []).forEach((x) => { if (x.eventoId === id) x.eventoId = ''; }); }); }, 'Evento excluído · ' + e.nome);
}

// todo evento novo já vem com a loja Lagoa Mall marcada
const LOJA_EVENTO = 'Lagoa Mall';
export function abrirFesta(id, preset = {}) {
  const ex = id ? (get().eventos || []).find((e) => e.id === id) : null;
  if (id && !ex) return;
  const d = ex ? { ...ex } : { ticket: '', nome: '', data: ui.aba === 'eventos' && monthKey(ui.sel || today()) !== ui.evMes ? ui.evMes + '-01' : (ui.sel || today()), hora: '', fim: '', loja: LOJA_EVENTO, local: '', pessoas: '', valor: 0, notaEmitida: false, anexo: null, uberIda: false, uberVolta: false, obs: '', ...preset };
  const anexoOriginal = ex ? ex.anexo : null;
  const st = { enviando: false, valorTxt: d.valor ? String(d.valor).replace('.', ',') : '' };
  // custo por pessoa/pote, calculado sozinho enquanto digita (sem redesenhar o formulário)
  const ppTxt = () => { const n = Number(d.pessoas) || 0, v = Number(d.valor) || 0; return n && v ? `${icon('users', 14)}<span>Custo por pessoa/pote</span><b>${brl(v / n)}</b><small>${brl(v)} ÷ ${n}</small>` : `${icon('users', 14)}<span>Custo por pessoa/pote</span><small>preencha pessoas e valor</small>`; };
  const atualizarPP = () => { const el = document.getElementById('f-pp'); if (el) el.innerHTML = ppTxt(); };
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Evento' : 'Novo evento'}</div>
      <div class="grid2"><div class="field"><label for="f-tk">Ticket</label><input id="f-tk" data-in="ticket" value="${esc(d.ticket)}" placeholder="Ex.: 10234" maxlength="30"></div>
        <div class="field"><label for="f-dt">Data</label><input id="f-dt" type="date" data-in="data" value="${esc(d.data)}"></div></div>
      <div class="grid2"><div class="field"><label for="f-nm">Nome de quem fechou</label><input id="f-nm" data-in="nome" value="${esc(d.nome)}" placeholder="Ex.: Ana Souza" maxlength="100"></div>
        <div class="field"><label for="f-doc">CPF ou CNPJ do cliente</label><input id="f-doc" data-in="doc" inputmode="numeric" value="${esc(fmtDoc(d.doc))}" placeholder="000.000.000-00" maxlength="20" autocomplete="off"></div></div>
      <div class="grid2"><div class="field"><label for="f-lc">Local do evento</label><input id="f-lc" data-in="local" value="${esc(d.local || '')}" placeholder="Ex.: Salão do condomínio" maxlength="80"></div>
        <div class="field"><label for="f-ps">Quantidade de pessoas</label><input id="f-ps" type="number" min="0" data-in="pessoas" value="${esc(d.pessoas)}" placeholder="Ex.: 40"></div></div>
      <div class="grid2"><div class="field"><label for="f-vl">Valor (R$)</label><input id="f-vl" inputmode="decimal" data-in="valor" value="${esc(st.valorTxt)}" placeholder="Ex.: 1.250,00"></div>
        <div class="field"><span class="lbl">Horário (opcional)</span><div class="ftime"><input type="time" data-in="hora" value="${esc(d.hora)}" aria-label="Início"><span class="dash">–</span><input type="time" data-in="fim" value="${esc(d.fim)}" aria-label="Fim"></div></div></div>
      <div class="ev-pp" id="f-pp" aria-live="polite">${ppTxt()}</div>
      <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja)}</div>
      <div class="field"><span class="lbl">Uber</span>${uberBotoes(d)}</div>
      <div class="field nota-box"><div class="nota-cks"><label class="nota-ck"><input type="checkbox" data-ch="tkAut" ${d.ticketAut ? 'checked' : ''}> <b>Ticket visível (já autorizado)</b></label><label class="nota-ck"><input type="checkbox" data-ch="nota" ${d.notaEmitida ? 'checked' : ''}> <b>Nota emitida</b></label><label class="nota-ck"><input type="checkbox" data-ch="tkAnexo" ${d.anexoTicket ? 'checked' : ''}> <b>Anexado no ticket</b></label></div>
        <div class="anexo">${d.anexo ? `<button type="button" class="pill" data-a="verAnexo">${icon('doc', 13)} ${esc(d.anexo.original)} · ${tamanhoTxt(d.anexo.tamanho)}</button><button type="button" class="pill" data-a="tirarAnexo">Remover anexo</button>`
          : st.enviando ? '<span class="small">Enviando o anexo…</span>' : `<label class="btn anexo-btn">${icon('plus', 14)} Anexar a nota (PDF ou foto)<input type="file" accept=".pdf,image/*,.xml" data-ch="arquivo" hidden></label>`}</div></div>
      <div class="field"><label for="f-ob">Observações</label><input id="f-ob" data-in="obs" value="${esc(d.obs)}" placeholder="Cardápio, decoração, contato…"></div>
      <div class="field"><span class="lbl">Extras deste evento</span>
        ${ex ? (() => { const xs = (get().extras || []).filter((x) => x.status !== 'descartado' && (x.eventoId === id || diasDe(x).some((y) => y.eventoId === id))); return `${xs.length ? `<div class="tlist">${xs.map((x) => { const dd = diasDe(x).find((y) => y.eventoId === id) || diasDe(x).find((y) => y.data === d.data) || diasDe(x)[0] || {}; return `<button type="button" class="tl tl-link" data-a="exAbr" data-id="${x.id}" style="width:100%"><span class="ex-av">${esc(x.nome.charAt(0).toUpperCase())}</span><span class="tl-t">${esc(x.nome)}<span class="tl-m">${esc([dd.inicio ? dd.inicio + '–' + (dd.fim || '?') : '', dd.intervalo ? dd.intervalo + ' min de intervalo' : ''].filter(Boolean).join(' · '))}</span></span>${pagoBtn(x).replace('<button', '<span').replace('</button>', '</span>')}</button>`; }).join('')}</div>` : '<div class="tiny mb8">Nenhum extra ainda.</div>'}
          <button type="button" class="btn mt8" data-a="exEv">${icon('plus', 14)} Extra para este evento</button>`; })() : '<div class="tiny">Salve o evento para programar os extras dele (ou faça isso depois, na aba Extras).</div>'}</div>
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn" data-a="virarPromo" title="Tira da lista de eventos e deixa no calendário como Promoção">É promoção</button><span class="grow"></span><button class="btn" data-a="cancelar">Cancelar</button><button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      ticket: (v) => { d.ticket = v; }, doc: (v) => { d.doc = v; }, data: (v) => { d.data = v; }, nome: (v) => { d.nome = v; }, local: (v) => { d.local = v; },
      pessoas: (v) => { d.pessoas = v; atualizarPP(); }, valor: (v) => { st.valorTxt = v; d.valor = lerValor(v); atualizarPP(); }, hora: (v) => { d.hora = v; }, fim: (v) => { d.fim = v; }, obs: (v) => { d.obs = v; },
      loja: (x) => { d.loja = x.v; renderSheet(); },
      uber: (x) => { d[x.k] = !d[x.k]; renderSheet(); },
      nota: (v, ds, el) => { d.notaEmitida = el.checked; },
      tkAnexo: (v, ds, el) => { d.anexoTicket = el.checked; },
      tkAut: (v, ds, el) => { d.ticketAut = el.checked; },
      arquivo: async (v, ds, el) => {
        const f = el.files && el.files[0]; if (!f) return;
        st.enviando = true; renderSheet();
        try { const novo = await salvarAnexo(f, 'evento-' + (d.ticket || d.nome || 'nota')); if (d.anexo && d.anexo !== anexoOriginal) removerArquivo(d.anexo); d.anexo = novo; d.notaEmitida = true; toast('Nota anexada'); }
        catch (e) { toast(e.message); }
        st.enviando = false; renderSheet();
      },
      verAnexo: () => d.anexo && verAnexo(d.anexo),
      exEv: () => { closeSheet(); abrirExtra(null, { eventoId: id, data: d.data, loja: d.loja, inicio: d.hora, fim: d.fim }); },
      exAbr: (x) => { closeSheet(); abrirExtra(x.id); },
      tirarAnexo: () => { if (d.anexo && d.anexo !== anexoOriginal) removerArquivo(d.anexo); d.anexo = null; renderSheet(); },
      cancelar: () => { if (d.anexo && d.anexo !== anexoOriginal) removerArquivo(d.anexo); closeSheet(); },
      del: () => { closeSheet(); excluirFesta(id); },
      virarPromo: () => {
        // vira um item do calendário na categoria Promoção (sai da lista de eventos e das notas de eventos)
        if (!String(d.nome || '').trim() || !d.data) { toast('Preencha o nome e a data'); return; }
        if (d.anexo && d.anexo !== anexoOriginal) removerArquivo(d.anexo);
        const nova = { id: ex ? id : uid(), title: d.nome.trim(), date: d.data, time: d.hora || '', end: d.hora ? d.fim || '' : '', type: 'promocao', loja: d.loja || '', notes: d.obs || '', createdAt: (ex && ex.criado) || today() };
        update((s2) => { if (ex) s2.eventos = (s2.eventos || []).filter((e) => e.id !== id); s2.agenda.push(nova); });
        closeSheet(); toast('Agora é Promoção no calendário · ' + nova.title);
      },
      save: () => {
        if (!String(d.nome || '').trim() || !d.data) { toast('Preencha o nome de quem fechou e a data'); return; }
        if (anexoOriginal && d.anexo !== anexoOriginal) removerArquivo(anexoOriginal);
        const dados = { ...d, nome: d.nome.trim(), ticket: String(d.ticket || '').trim(), doc: fmtDoc(d.doc), local: String(d.local || '').trim(), pessoas: d.pessoas === '' ? '' : Math.max(0, Number(d.pessoas) || 0) };
        update((s2) => { s2.eventos = s2.eventos || []; if (ex) Object.assign(s2.eventos.find((e) => e.id === id), dados); else s2.eventos.push({ ...dados, id: uid(), criado: today() }); });
        ui.evMes = monthKey(d.data);
        closeSheet(); toast(ex ? 'Evento salvo' : 'Evento criado · aparece no calendário');
      }
    }
  }));
  setTimeout(() => { if (!ex) document.getElementById(d.data ? 'f-tk' : 'f-dt')?.focus(); }, 60);
}

// ---------- Extras ----------
// Um extra = uma pessoa, com um ou mais dias (cada dia: data, entrada, saída, intervalo e Uber ida/volta),
// valor da hora e se já foi pago. Clique no nome para ver ou adicionar mais dias.
const diaVazio = (base = {}) => ({ id: uid(), data: today(), inicio: '', fim: '', intervalo: 60, uberIda: false, uberVolta: false, ...base });
// compatibilidade: extras antigos (um dia só) viram a lista de dias
export const diasDe = (x) => (x.dias && x.dias.length ? x.dias : x.data ? [{ id: x.id + '-1', data: x.data, inicio: x.inicio || '', fim: x.fim || '', intervalo: x.intervalo ?? 60, uberIda: !!x.uberIda, uberVolta: !!x.uberVolta }] : []);
export function horasDia(d) {
  const a = toMin(d.inicio), b = toMin(d.fim);
  if (a === null || b === null) return 0;
  return Math.max(0, (b > a ? b - a : b + 1440 - a) - (Number(d.intervalo) || 0)) / 60;
}
// Valor de um dia: horas × valor da hora DO DIA (se vazio, o padrão da pessoa) + valor a mais do dia
export const vhDia = (x, d) => (d.valorHora !== '' && d.valorHora !== undefined && d.valorHora !== null ? Number(d.valorHora) || 0 : Number(x.valorHora) || 0);
export const valorDia = (x, d) => horasDia(d) * vhDia(x, d) + (Number(d.adicional) || 0);
export const horasExtra = (x, mk) => diasDe(x).filter((d) => !mk || monthKey(d.data) === mk).reduce((a, d) => a + horasDia(d), 0);
const ubersExtra = (x, mk) => diasDe(x).filter((d) => !mk || monthKey(d.data) === mk).reduce((a, d) => a + (d.uberIda ? 1 : 0) + (d.uberVolta ? 1 : 0), 0);
const horasTxt = (h) => { const m = Math.round(h * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''); };
// Pago por pessoa (tudo) ou por dia: "Parcial" quando só alguns dias foram pagos
const parcial = (x) => !x.pago && diasDe(x).some((d) => d.pago);
const pagoBtn = (x) => `<button class="pago-tg ${x.pago ? 'pago' : parcial(x) ? 'parcial' : 'apagar'}" data-a="exPago" data-id="${x.id}" title="${x.pago ? 'Pago' + (x.pagoEm ? ' em ' + br(x.pagoEm) : '') + ' · clique para marcar como a pagar' : parcial(x) ? 'Alguns dias pagos · clique para marcar tudo como pago' : 'Clique quando pagar'}">${x.pago ? '✓ Pago' : parcial(x) ? '◐ Parcial' : 'A pagar'}</button>`;
function marcarPago(x) {
  if (!x) return false;
  x.pago = !x.pago; x.pagoEm = x.pago ? today() : '';
  (x.dias || []).forEach((d) => { d.pago = x.pago; d.pagoEm = x.pago ? (d.pagoEm || today()) : ''; });
  return x.pago;
}

export const MOTIVOS_EXTRA = ['Evento', 'Cobrir folga', 'Cobrir falta', 'Férias de alguém', 'Alta demanda', 'Inventário', 'Treinamento'];
const valorExtra = (x, mk, loja) => diasDe(x).filter((d) => (!mk || monthKey(d.data) === mk)).reduce((a, d) => a + valorDia(x, d), 0) * (!loja || x.loja === loja ? 1 : 0);
export const extrasAPagar = () => (get().extras || []).filter((x) => x.status !== 'descartado' && !x.pago && diasDe(x).length).length;

// Tela própria (menu lateral "Extras")
export function renderExtras() {
  const s = get();
  ui.exMes = ui.exMes || monthKey(today());
  ui.exAberto = ui.exAberto || new Set();
  const mk = ui.exMes;
  const doMes = (s.extras || []).filter((x) => diasDe(x).some((d) => monthKey(d.data) === mk));
  const ord = ui.exOrd || (ui.exOrd = { k: 'pago', dir: 1 });
  const chave = { nome: (x) => norm(x.nome), horas: (x) => horasExtra(x, mk), valor: (x) => valorExtra(x, mk), pago: (x) => (x.pago ? 1 : 0), loja: (x) => x.loja };
  const ativos = doMes.filter((x) => x.status !== 'descartado').sort((a, b) => { const ka = chave[ord.k](a), kb = chave[ord.k](b); return (ka < kb ? -1 : ka > kb ? 1 : 0) * ord.dir || a.nome.localeCompare(b.nome); });
  const desc = doMes.filter((x) => x.status === 'descartado');
  const evNome = (id) => ((s.eventos || []).find((e) => e.id === id) || {}).nome || '';
  const linha = (x) => {
    const ds = diasDe(x).filter((d) => monthKey(d.data) === mk).sort((a, b) => a.data.localeCompare(b.data));
    const h = horasExtra(x, mk), ub = ubersExtra(x, mk);
    const evs = [...new Set(ds.map((d) => d.eventoId || x.eventoId).filter(Boolean))].map(evNome).filter(Boolean);
    const v = valorExtra(x, mk);
    // colunas fixas: pessoa | Uber | horas | valor | pagamento | + dias
    const aberto = ui.exAberto.has(x.id);
    return `<div class="ex-bloco ${aberto ? 'aberto' : ''}"><div class="ex-row tl-link ${x.status === 'descartado' ? 'done' : ''}" data-a="exAbrir" data-id="${x.id}" title="${aberto ? 'Recolher' : 'Ver os dias, status e valores'}">
      <span class="ex-av">${esc((x.nome || '?').trim().charAt(0).toUpperCase())}</span>
      <span class="ex-pes"><b>${esc(x.nome)}</b>${icon('chev', 13).replace('<svg', '<svg class="ex-seta"')}${x.motivoExtra ? `<span class="ex-mot">${esc(x.motivoExtra)}</span>` : ''}
        <small>${esc([x.loja, ds.length + (ds.length === 1 ? ' dia' : ' dias') + ': ' + ds.map((d) => br(d.data)).join(', '), evs.length ? 'evento: ' + evs.join(', ') : '', x.status === 'descartado' ? 'descartado' + (x.motivo ? ' (' + x.motivo + ')' : '') : ''].filter(Boolean).join(' · '))}</small></span>
      <span class="ex-c ex-ub">${ub ? `<span class="uber-tag" title="${ub} Uber(s) no mês">${uberLogo}<small>${ub}</small></span>` : '<small class="ex-nada">—</small>'}</span>
      <span class="ex-c ex-hr" title="Horas líquidas (sem os intervalos)">${horasTxt(h)}</span>
      <span class="ex-c ex-vl">${v ? brl(v) : '<small class="ex-nada">—</small>'}</span>
      <span class="ex-c ex-pg">${x.status === 'descartado' ? '<small class="ex-nada">descartado</small>' : pagoBtn(x)}</span>
      <span class="ex-c ex-ac"><button class="pill" data-a="exMaisDia" data-id="${x.id}" title="Adicionar mais dias para ${esc(x.nome)}">${icon('plus', 13)} Dias</button></span></div>${aberto ? detalhe(x, ds, h, ub, v) : ''}</div>`;
  };
  // Detalhe que abre embaixo da pessoa: cada dia com status, horário, horas, valor e pagamento + resumo
  const detalhe = (x, ds, h, ub, v) => {
    const t = today();
    const pg = (d) => !!(x.pago || d.pago);
    const ST = (d) => (d.data < t ? ['Realizado', 'st-ok'] : d.data === t ? ['Hoje', 'st-hj'] : ['Agendado', 'st-ag']);
    const dia = (d) => {
      const [st, c] = ST(d); const ev = evNome(d.eventoId || ''); const ad = Number(d.adicional) || 0;
      return `<div class="exd-l ${pg(d) ? 'pg' : ''}">
        <span class="exd-dt"><b>${DOW_SHORT[dow(d.data)]}</b> ${br(d.data)}</span>
        <span class="exd-st ${c}">${st}</span>
        <span class="exd-h">${d.inicio ? esc(d.inicio + '–' + (d.fim || '?')) : '<i>sem horário</i>'}<small>${esc([d.intervalo ? d.intervalo + ' min de intervalo' : 'sem intervalo', ev ? 'evento: ' + ev : ''].filter(Boolean).join(' · '))}</small></span>
        <span class="exd-u">${d.uberIda || d.uberVolta ? `<span class="uber-tag">${uberLogo}<small>${[d.uberIda ? 'ida' : '', d.uberVolta ? 'volta' : ''].filter(Boolean).join('+')}</small></span>` : ''}</span>
        <span class="exd-n">${horasTxt(horasDia(d))}</span>
        <span class="exd-n exd-vh">${brl(vhDia(x, d))}/h${ad ? `<small>+ ${brl(ad)}</small>` : ''}</span>
        <b class="exd-v">${brl(valorDia(x, d))}</b>
        ${x.status === 'descartado' ? '<span></span>' : `<button class="pago-tg sm ${pg(d) ? 'pago' : 'apagar'}" data-a="exDiaPago" data-id="${x.id}" data-d="${d.id}" title="Pagamento deste dia">${pg(d) ? '✓ Pago' : 'A pagar'}</button>`}</div>`;
    };
    const feitos = ds.filter((d) => d.data < t).length, prox = ds.filter((d) => d.data >= t).length;
    const pago = ds.filter(pg).reduce((a, d) => a + valorDia(x, d), 0);
    const res = [['Dias', ds.length, `${feitos} realizado${feitos === 1 ? '' : 's'} · ${prox} por vir`], ['Horas', horasTxt(h), 'sem os intervalos'], ['Total', brl(v), h ? 'média ' + brl(v / h) + '/h' : ''], ['Pago', brl(pago), ''], ['A pagar', brl(v - pago), '', v - pago > 0.004 ? 'var(--red)' : 'var(--green)'], ['Uber', ub, ub ? 'corrida' + (ub > 1 ? 's' : '') : 'nenhuma']];
    return `<div class="ex-det">
      <div class="exd-res">${res.map(([l, n, sub, cor]) => `<div><small>${l}</small><b${cor ? ` style="color:${cor}"` : ''}>${n}</b>${sub ? `<em>${sub}</em>` : ''}</div>`).join('')}</div>
      <div class="exd-lista">${ds.map(dia).join('') || '<div class="empty">Sem dias neste mês.</div>'}</div>
      <div class="exd-ac">${x.obs ? `<span class="tiny">Obs.: ${esc(x.obs)}</span>` : ''}<span class="grow"></span>
        <button class="btn" data-a="exEditar" data-id="${x.id}">${icon('pencil', 14)} Editar</button>
        <button class="btn" data-a="exMaisDia" data-id="${x.id}">${icon('plus', 14)} Adicionar dias</button></div></div>`;
  };
  const horas = ativos.reduce((a, x) => a + horasExtra(x, mk), 0);
  const valor = ativos.reduce((a, x) => a + valorExtra(x, mk), 0);
  const aPagar = ativos.filter((x) => !x.pago).reduce((a, x) => a + diasDe(x).filter((d) => monthKey(d.data) === mk && !d.pago).reduce((b, d) => b + valorDia(x, d), 0), 0);
  // gasto por loja no mês e nos últimos 6 meses
  const porLoja = LOJAS.map((l) => [l, ativos.reduce((a, x) => a + valorExtra(x, mk, l), 0), ativos.filter((x) => x.loja === l).reduce((a, x) => a + horasExtra(x, mk), 0)]);
  const maxL = Math.max(1, ...porLoja.map((p) => p[1]));
  const meses = Array.from({ length: 6 }, (_, k) => addMonths(mk, -5 + k)).map((m) => [m, (s.extras || []).filter((x) => x.status !== 'descartado').reduce((a, x) => a + valorExtra(x, m), 0)]);
  const maxM = Math.max(1, ...meses.map((m) => m[1]));
  const porMotivo = {};
  for (const x of ativos) { const k = x.motivoExtra || 'Sem motivo'; porMotivo[k] = (porMotivo[k] || 0) + valorExtra(x, mk); }
  return {
    html: `${header('Extras', 'Quem, onde, dias, horários, intervalos, Uber, valores e pagamento')}
      ${mesNav(mk, 'exPrev', 'exNext')}
      ${resumo([['Gasto no mês', brl(valor), horasTxt(horas) + ' trabalhadas'], ['A pagar', brl(aPagar), aPagar ? ativos.filter((x) => !x.pago).length + ' pessoa(s)' : 'tudo pago', aPagar ? 'var(--red)' : 'var(--green)'], ['Extras', ativos.length, desc.length ? desc.length + ' descartado' + (desc.length > 1 ? 's' : '') : 'pessoas no mês'], ['Ubers', ativos.reduce((a, x) => a + ubersExtra(x, mk), 0), 'idas e voltas']])}
      <div class="dia-grid">
        <div><section class="card ex-card"><div class="card-h"><span class="t">Extras de ${monthName(mk).toLowerCase()}</span><button class="btn primary" data-a="exNovo">${icon('plus', 15)} Novo extra</button></div>
          ${ativos.length ? `<div class="ex-row ex-cab">${[['nome', 'Pessoa', 'ex-pes2'], ['', 'Uber', 'ex-ub'], ['horas', 'Horas', 'ex-hr'], ['valor', 'Valor', 'ex-vl'], ['pago', 'Pagamento', 'ex-pg']].map(([k, l, c]) => k ? `<button class="ex-c ${c} ${ord.k === k ? 'on' : ''}" data-a="exOrd" data-v="${k}" title="Ordenar por ${l.toLowerCase()}">${l}${ord.k === k ? (ord.dir > 0 ? ' ↑' : ' ↓') : ''}</button>` : `<span class="ex-c ${c}">${l}</span>`).join('')}<span class="ex-c ex-ac"></span></div>` : ''}
          <div class="ex-lista">${ativos.map(linha).join('') || '<div class="empty">Nenhum extra neste mês. Clique em “Novo extra”.</div>'}</div>
          ${desc.length ? `<div class="fb-g"><span>Descartados · ${desc.length}</span></div><div class="ex-lista">${desc.map(linha).join('')}</div>` : ''}
          <div class="tiny mt8">Clique no nome para ver ou adicionar dias. Clique nos títulos das colunas para ordenar. Valor de cada dia = horas (sem o intervalo) × valor da hora do dia (ou o padrão) + valor a mais. “A pagar” (vermelho) vira “✓ Pago” (verde) com um clique.</div></section></div>
        <div>
          <section class="card"><div class="card-h"><span class="t">Gasto por loja · ${monthName(mk).toLowerCase()}</span></div>
            ${porLoja.map(([l, v, h]) => `<div class="gasto-l"><span>${esc(l)}</span><span class="grow">${bar((v / maxL) * 100, 'var(--accent)', 6)}</span><b>${brl(v)}</b><small>${horasTxt(h)}</small></div>`).join('')}
            <div class="gasto-l total"><span>Total</span><span class="grow"></span><b>${brl(valor)}</b><small>${horasTxt(horas)}</small></div></section>
          ${Object.keys(porMotivo).length ? `<section class="card"><div class="card-h"><span class="t">Por motivo</span></div>${Object.entries(porMotivo).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="gasto-l"><span>${esc(k)}</span><span class="grow"></span><b>${brl(v)}</b></div>`).join('')}</section>` : ''}
          <section class="card"><div class="card-h"><span class="t">Últimos 6 meses</span></div>
            ${meses.map(([m, v]) => `<button class="gasto-l mes ${m === mk ? 'on' : ''}" data-a="exIrMes" data-m="${m}"><span>${monthName(m).slice(0, 3)}/${m.slice(2, 4)}</span><span class="grow">${bar((v / maxM) * 100, m === mk ? 'var(--accent)' : 'var(--line-2)', 6)}</span><b>${brl(v)}</b></button>`).join('')}</section>
        </div>
      </div>`,
    on: {
      exPrev: () => { ui.exMes = addMonths(ui.exMes, -1); refresh(); },
      exNext: () => { ui.exMes = addMonths(ui.exMes, 1); refresh(); },
      exIrMes: (d) => { ui.exMes = d.m; refresh(); },
      exOrd: (d) => { const o = ui.exOrd; if (o.k === d.v) o.dir = -o.dir; else { o.k = d.v; o.dir = d.v === 'valor' || d.v === 'horas' ? -1 : 1; } refresh(); },
      exNovo: () => abrirExtra(null),
      exAbrir: (d) => { if (ui.exAberto.has(d.id)) ui.exAberto.delete(d.id); else ui.exAberto.add(d.id); refresh(); },
      exEditar: (d) => abrirExtra(d.id),
      exMaisDia: (d) => abrirExtra(d.id, { maisUmDia: true }),
      exPago: (d) => { let on; update((st) => { on = marcarPago(st.extras.find((y) => y.id === d.id)); }); toast(on ? 'Marcado como pago' : 'Marcado como a pagar'); },
      exDiaPago: (d) => {
        let on;
        update((st) => {
          const x = st.extras.find((y) => y.id === d.id); if (!x) return;
          if (!x.dias || !x.dias.length) x.dias = diasDe(x).map((y) => ({ ...y }));
          if (x.pago) x.dias.forEach((y) => { if (!y.pago) { y.pago = true; y.pagoEm = x.pagoEm || today(); } });
          const y = x.dias.find((z) => z.id === d.d); if (!y) return;
          y.pago = !y.pago; y.pagoEm = y.pago ? today() : ''; on = y.pago;
          x.pago = x.dias.every((z) => z.pago); x.pagoEm = x.pago ? today() : '';
        });
        toast(on ? 'Dia marcado como pago' : 'Dia marcado como a pagar');
      },
      menu: (alvo) => {
        const row = alvo.closest('[data-a="exAbrir"]'); if (!row) return null;
        const id = row.dataset.id; const x = (get().extras || []).find((y) => y.id === id); if (!x) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrirExtra(id) },
          { label: 'Adicionar dias', icone: 'plus', fn: () => abrirExtra(id, { maisUmDia: true }) },
          { label: x.pago ? 'Marcar como a pagar' : 'Marcar tudo como pago', icone: 'check', fn: () => update((st) => { marcarPago(st.extras.find((z) => z.id === id)); }) },
          x.status === 'descartado' ? { label: 'Reativar', icone: 'back', fn: () => update((st) => { const y = st.extras.find((z) => z.id === id); y.status = 'ok'; y.motivo = ''; }) } : { label: 'Descartar', icone: 'x', fn: () => descartarExtra(id) },
          '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('extra-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { st.extras = st.extras.filter((y) => y.id !== id); }), 'Extra excluído · ' + x.nome) }];
      }
    }
  };
}
function descartarExtra(id) {
  const motivo = prompt('Motivo para descartar este extra (opcional):', '');
  if (motivo === null) return;
  update((st) => { const x = st.extras.find((y) => y.id === id); if (x) { x.status = 'descartado'; x.motivo = motivo.trim(); } });
  toast('Extra descartado');
}

// preset: { maisUmDia } abre já com o calendário para marcar mais dias;
// { eventoId, data, loja, inicio, fim } vem de um evento (o dia do evento já entra marcado)
export function abrirExtra(id, preset = {}) {
  const ex = id ? (get().extras || []).find((x) => x.id === id) : null;
  if (id && !ex) return;
  const d = ex ? { ...ex, dias: diasDe(ex).map((x) => ({ ...x, eventoId: x.eventoId || (ex.eventoId && x.data === ((get().eventos || []).find((e) => e.id === ex.eventoId) || {}).data ? ex.eventoId : '') })) }
    : { nome: '', loja: preset.loja || LOJAS[0], valorHora: 0, motivoExtra: preset.eventoId ? 'Evento' : '', pago: false, pagoEm: '', status: 'ok', motivo: '', obs: '', dias: [diaVazio({ data: preset.data || ui.sel || today(), inicio: preset.inicio || '', fim: preset.fim || '', eventoId: preset.eventoId || '' })] };
  ['id', 'data', 'inicio', 'fim', 'intervalo', 'uberIda', 'uberVolta', 'eventoId'].forEach((k) => delete d[k]);
  const st = { valorTxt: d.valorHora ? String(d.valorHora).replace('.', ',') : '', cal: !!(ex && preset.maisUmDia), calMes: monthKey(d.dias[d.dias.length - 1]?.data || today()), outroMot: d.motivoExtra && !MOTIVOS_EXTRA.includes(d.motivoExtra) };
  const nomes = [...new Set((get().extras || []).map((x) => x.nome).filter(Boolean))].sort();
  const modelo = () => { const u = d.dias[d.dias.length - 1] || {}; return { inicio: u.inicio || '', fim: u.fim || '', intervalo: u.intervalo ?? 60, uberIda: !!u.uberIda, uberVolta: !!u.uberVolta, valorHora: u.valorHora ?? '' }; };
  const ordenar = () => d.dias.sort((a, b) => a.data.localeCompare(b.data));
  const evDe = (eid) => (get().eventos || []).find((e) => e.id === eid);
  openSheet(() => {
    const eventos = (get().eventos || []).filter((e) => e.data >= addDays(today(), -31)).sort((a, b) => a.data.localeCompare(b.data));
    const h = d.dias.reduce((a, x) => a + horasDia(x), 0);
    const marcadas = new Set(d.dias.map((x) => x.data));
    // calendário para marcar vários dias de uma vez
    const cm = st.calMes, ini = cm + '-01', fimM = cm + '-' + String(monthLen(cm)).padStart(2, '0');
    let cel = '';
    for (let x = addDays(ini, -dow(ini)); x <= addDays(fimM, 6 - dow(fimM)); x = addDays(x, 1)) cel += `<button type="button" class="${x.slice(0, 7) !== cm ? 'out' : ''} ${x === today() ? 'today' : ''} ${marcadas.has(x) ? 'sel' : ''}" data-a="calDia" data-d="${x}" aria-pressed="${marcadas.has(x)}" aria-label="${br(x)}"><span>${Number(x.slice(8))}</span></button>`;
    const calendario = st.cal ? `<div class="ex-cal"><div class="between mb8"><button type="button" class="ibtn" data-a="calPrev" aria-label="Mês anterior">${icon('back', 16)}</button><b>${monthName(cm)} ${cm.slice(0, 4)}</b><button type="button" class="ibtn" data-a="calNext" aria-label="Próximo mês">${icon('next', 16)}</button></div>
        <div class="cal">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((x) => `<div class="wd">${x}</div>`).join('')}${cel}</div>
        <div class="row mt8" style="justify-content:space-between"><span class="tiny">Clique nos dias para marcar ou desmarcar. Os novos dias copiam o horário do último.</span><button type="button" class="btn" data-a="calOk">Pronto</button></div></div>` : '';
    const dias = d.dias.map((x, i) => `<div class="ex-dia ${x.eventoId ? 'ev' : ''}">
        <span class="ex-n">${i + 1}</span>
        <input type="date" data-ch="dData" data-i="${i}" value="${esc(x.data)}" aria-label="Data do dia ${i + 1}">
        <span class="ftime"><input type="time" data-ch="dIni" data-i="${i}" value="${esc(x.inicio)}" aria-label="Entrada"><span class="dash">–</span><input type="time" data-ch="dFim" data-i="${i}" value="${esc(x.fim)}" aria-label="Saída"></span>
        <label class="ex-iv" title="Intervalo deste dia"><input type="number" min="0" step="5" data-ch="dInt" data-i="${i}" value="${esc(x.intervalo)}" aria-label="Intervalo em minutos"><small>min</small></label>
        <label class="ex-iv ex-vh" title="Valor da hora deste dia (vazio = o padrão)"><small>R$/h</small><input inputmode="decimal" data-ch="dVh" data-i="${i}" value="${x.valorHora === '' || x.valorHora === undefined ? '' : esc(String(x.valorHora).replace('.', ','))}" placeholder="${esc(String(d.valorHora || 0).replace('.', ','))}" aria-label="Valor da hora do dia ${i + 1}"></label>
        <label class="ex-iv ex-vh" title="Valor a mais neste dia (bônus, ajuda de custo…)"><small>+ R$</small><input inputmode="decimal" data-ch="dAd" data-i="${i}" value="${x.adicional ? esc(String(x.adicional).replace('.', ',')) : ''}" placeholder="0" aria-label="Valor a mais no dia ${i + 1}"></label>
        <span class="uber-grupo mini">${[['uberIda', 'Ida'], ['uberVolta', 'Volta']].map(([k, l]) => `<button type="button" class="uber-tg ${x[k] ? 'on' : ''}" data-a="dUber" data-i="${i}" data-k="${k}" aria-pressed="${!!x[k]}" title="Uber ${l.toLowerCase()}">${x[k] ? uberLogo : ''}<span>${l}</span></button>`).join('')}</span>
        <b class="ex-h" title="${horasTxt(horasDia(x))} trabalhadas">${horasTxt(horasDia(x))} · ${brl(valorDia(d, x))}</b>
        ${d.dias.length > 1 ? `<button type="button" class="ibtn" data-a="dTirar" data-i="${i}" aria-label="Tirar o dia ${i + 1}">${icon('x', 15)}</button>` : ''}
        ${x.eventoId && evDe(x.eventoId) ? `<span class="ex-evtag">${icon('star', 12)} Evento: ${esc(evDe(x.eventoId).nome)} <button type="button" data-a="dSemEv" data-i="${i}" aria-label="Desvincular do evento">×</button></span>` : ''}</div>`).join('');
    return {
      html: `<div class="sheet-t">${ex ? esc(ex.nome) : 'Novo extra'}</div>
        ${ex && ex.status === 'descartado' ? `<div class="fx-atual"><b>Descartado</b>${ex.motivo ? ' · ' + esc(ex.motivo) : ''}</div>` : ''}
        <div class="grid2"><div class="field"><label for="x-nm">Nome</label><input id="x-nm" data-in="nome" list="x-nomes" value="${esc(d.nome)}" placeholder="Nome da pessoa" maxlength="60"><datalist id="x-nomes">${nomes.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>
          <div class="field"><label for="x-vh">Valor da hora padrão (R$)</label><input id="x-vh" inputmode="decimal" data-ch="valorHora" value="${esc(st.valorTxt)}" placeholder="Ex.: 15,00"></div></div>
        <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja)}</div>
        <div class="field"><span class="lbl">Motivo do extra</span><div class="balao-mot">${MOTIVOS_EXTRA.map((m) => `<button type="button" class="bm ${d.motivoExtra === m && !st.outroMot ? 'on' : ''}" data-a="mot" data-v="${esc(m)}">${esc(m)}</button>`).join('')}<button type="button" class="bm ${st.outroMot ? 'on' : ''}" data-a="mot" data-v="__outro">Outro…</button></div>
          ${st.outroMot ? `<input class="mt8" data-in="motOutro" value="${esc(d.motivoExtra)}" placeholder="Escreva o motivo" maxlength="60">` : ''}</div>
        <div class="field"><span class="lbl">Extra para um evento? (o dia do evento entra marcado)</span>${chips([{ v: '', label: 'Não', on: !d.dias.some((x) => x.eventoId) }].concat(eventos.map((e) => ({ v: e.id, label: DOW_SHORT[dow(e.data)] + ' ' + br(e.data) + ' · ' + e.nome, on: d.dias.some((x) => x.eventoId === e.id) }))), 'evento')}</div>
        <div class="field"><div class="between"><span class="lbl" style="margin:0">Dias · cada dia pode ter horário e intervalo diferentes</span>
            ${d.dias.length > 1 ? '<button type="button" class="pill" data-a="dTodos" title="Copiar entrada, saída, intervalo e Uber do 1º dia para os outros">Repetir o 1º dia em todos</button>' : ''}</div>
          <div class="ex-dias mt8">${dias}</div>
          <div class="row mt8" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-a="dMais">${icon('plus', 14)} Adicionar dia</button><button type="button" class="btn ${st.cal ? 'primary' : ''}" data-a="calAbrir">${icon('cal', 14)} Selecionar vários dias</button></div>
          ${calendario}</div>
        <div class="fx-atual">${icon('clock', 14)} <b>${d.dias.length} ${d.dias.length === 1 ? 'dia' : 'dias'}</b> · <b>${horasTxt(h)}</b> trabalhadas · <b>${brl(d.dias.reduce((a, x) => a + valorDia(d, x), 0))}</b> no total${d.dias.some((x) => Number(x.adicional)) ? ' (com valores a mais)' : ''}</div>
        <div class="field"><span class="lbl">Pagamento</span><div class="row" style="gap:8px">${pagoBtn({ ...d, id: '' }).replace('data-a="exPago" data-id=""', 'data-a="pagoTg"')}${d.pago && d.pagoEm ? `<span class="small">pago em ${br(d.pagoEm)}</span>` : ''}</div></div>
        <div class="field"><label for="x-ob">Observações</label><input id="x-ob" data-in="obs" value="${esc(d.obs)}" placeholder="Função, contato, pix…"></div>
        <div class="actions">${ex ? (ex.status === 'descartado' ? '<button class="btn" data-a="reativar">Reativar</button>' : '<button class="btn" data-a="descartar">Descartar</button>') : ''}<span class="grow"></span><button class="btn" data-a="cancelar">Cancelar</button><button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        nome: (v) => { d.nome = v; }, obs: (v) => { d.obs = v; }, motOutro: (v) => { d.motivoExtra = v; },
        valorHora: (v) => { st.valorTxt = v; d.valorHora = lerValor(v); renderSheet(); },
        loja: (x) => { d.loja = x.v; renderSheet(); },
        mot: (x) => { if (x.v === '__outro') { st.outroMot = true; if (MOTIVOS_EXTRA.includes(d.motivoExtra)) d.motivoExtra = ''; } else { st.outroMot = false; d.motivoExtra = d.motivoExtra === x.v ? '' : x.v; } renderSheet(); },
        dData: (v, ds) => { if (v) d.dias[ds.i].data = v; ordenar(); renderSheet(); },
        dIni: (v, ds) => { d.dias[ds.i].inicio = v; renderSheet(); },
        dFim: (v, ds) => { d.dias[ds.i].fim = v; renderSheet(); },
        dInt: (v, ds) => { d.dias[ds.i].intervalo = Math.max(0, Number(v) || 0); renderSheet(); },
        dVh: (v, ds) => { d.dias[ds.i].valorHora = String(v).trim() === '' ? '' : lerValor(v); renderSheet(); },
        dAd: (v, ds) => { d.dias[ds.i].adicional = lerValor(v); renderSheet(); },
        dUber: (x) => { const dia = d.dias[x.i]; dia[x.k] = !dia[x.k]; renderSheet(); },
        dTirar: (x) => { d.dias.splice(Number(x.i), 1); renderSheet(); },
        dSemEv: (x) => { d.dias[x.i].eventoId = ''; renderSheet(); },
        dTodos: () => { const p = d.dias[0]; d.dias.forEach((x) => { x.inicio = p.inicio; x.fim = p.fim; x.intervalo = p.intervalo; x.uberIda = p.uberIda; x.uberVolta = p.uberVolta; x.valorHora = p.valorHora ?? ''; }); renderSheet(); toast('Horário, intervalo, Uber e valor da hora do 1º dia repetidos em todos'); },
        dMais: () => { const u = d.dias[d.dias.length - 1]; let nd = u ? addDays(u.data, 1) : today(); while (marcadasAgora().has(nd)) nd = addDays(nd, 1); d.dias.push(diaVazio({ data: nd, ...modelo() })); ordenar(); renderSheet(); },
        calAbrir: () => { st.cal = !st.cal; renderSheet(); },
        calOk: () => { st.cal = false; renderSheet(); },
        calPrev: () => { st.calMes = addMonths(st.calMes, -1); renderSheet(); },
        calNext: () => { st.calMes = addMonths(st.calMes, 1); renderSheet(); },
        calDia: (x) => {
          const k = d.dias.findIndex((y) => y.data === x.d);
          if (k >= 0) { if (d.dias.length > 1) d.dias.splice(k, 1); else toast('Precisa ter pelo menos um dia'); }
          else { d.dias.push(diaVazio({ data: x.d, ...modelo() })); ordenar(); }
          renderSheet();
        },
        // extra para evento: o dia do evento entra marcado (ou o dia já marcado vira "dia do evento")
        evento: (x) => {
          if (!x.v) { d.dias.forEach((y) => { y.eventoId = ''; }); renderSheet(); return; }
          const e = evDe(x.v); if (!e) return;
          d.loja = e.loja || d.loja;
          if (!d.motivoExtra) d.motivoExtra = 'Evento';
          const ja = d.dias.find((y) => y.data === e.data);
          if (ja) { ja.eventoId = e.id; if (!ja.inicio) { ja.inicio = e.hora || ''; ja.fim = e.fim || ''; } }
          else if (d.dias.length === 1 && !d.dias[0].inicio && !ex) { Object.assign(d.dias[0], { data: e.data, inicio: e.hora || '', fim: e.fim || '', eventoId: e.id }); }
          else { d.dias.push(diaVazio({ ...modelo(), data: e.data, inicio: e.hora || modelo().inicio, fim: e.fim || modelo().fim, eventoId: e.id })); ordenar(); }
          toast('Dia do evento: ' + DOW_SHORT[dow(e.data)] + ' ' + br(e.data));
          renderSheet();
        },
        pagoTg: () => { marcarPago(d); renderSheet(); },
        descartar: () => { closeSheet(); descartarExtra(id); },
        reativar: () => { update((s2) => { const x = s2.extras.find((y) => y.id === id); x.status = 'ok'; x.motivo = ''; }); closeSheet(); toast('Extra reativado'); },
        cancelar: () => closeSheet(),
        save: () => {
          if (!String(d.nome || '').trim()) { toast('Escreva o nome da pessoa'); return; }
          if (!d.dias.length || d.dias.some((x) => !x.data)) { toast('Cada dia precisa de uma data'); return; }
          ordenar();
          const dados = { ...d, nome: d.nome.trim(), motivoExtra: String(d.motivoExtra || '').trim(), eventoId: (d.dias.find((x) => x.eventoId) || {}).eventoId || '' };
          update((s2) => { s2.extras = s2.extras || []; if (ex) { const y = s2.extras.find((x) => x.id === id); ['data', 'inicio', 'fim', 'intervalo', 'uberIda', 'uberVolta'].forEach((k) => delete y[k]); Object.assign(y, dados); } else s2.extras.push({ ...dados, id: uid(), criado: today() }); });
          ui.exMes = monthKey(dados.dias[0].data);
          closeSheet(); toast(ex ? 'Extra salvo' : 'Extra cadastrado · ' + dados.dias.length + (dados.dias.length === 1 ? ' dia' : ' dias') + ' no calendário');
        }
      }
    };
  });
  function marcadasAgora() { return new Set(d.dias.map((x) => x.data)); }
  setTimeout(() => { if (!ex) document.getElementById('x-nm')?.focus(); }, 60);
}
// botão direito num compromisso: alerta para amanhã, na véspera ou no próprio dia
function alertasEvento(el, src, id) {
  const e = src === 'agenda' ? (get().agenda || []).find((x) => x.id === id) : null;
  const nome = String((e && e.title) || el.getAttribute('title') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!nome) return [];
  const col = el.closest('[data-d]');
  const dia = e ? e.date : (col && /^\d{4}-\d{2}-\d{2}$/.test(col.dataset.d) ? col.dataset.d : '');
  const t = (e && e.time ? e.time + ' · ' : '') + nome + (dia ? ' (' + br(dia) + ')' : '');
  const amanha = addDays(today(), 1);
  const avisar = (d) => () => marcarAviso(t, 'Agenda', '#/agenda', d);
  const itens = [{ label: 'Me avisar amanhã', icone: 'bell', fn: avisar(amanha) }];
  if (dia && addDays(dia, -1) > amanha) itens.push({ label: 'Avisar na véspera · ' + br(addDays(dia, -1)), icone: 'bell', fn: avisar(addDays(dia, -1)) });
  if (dia && dia > amanha) itens.push({ label: 'Avisar no dia · ' + br(dia), icone: 'bell', fn: avisar(dia) });
  return itens;
}
