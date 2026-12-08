// Pesquisa global do topo: procura em tudo (tarefas, agenda, pessoas, manutenção,
// documentos, indicadores, recorrentes e telas) e abre o item escolhido.
// Atalhos: Ctrl+K ou "/" para focar · ↑ ↓ para escolher · Enter para abrir · Esc para fechar.
import { get, LOJAS } from './store.js';
import { icon } from './ui.js';
import { norm, esc, br } from './util.js';
import { openTask } from './screens/tasksheet.js';
import { openEvent, TYPES } from './screens/agenda.js';
import { catOf } from './ai.js';
import { plain } from './md.js';

const PAGES = [
  ['inicio', 'Início · Meu dia', 'home'], ['painel', 'Painel', 'grid'], ['agenda', 'Agenda', 'cal'], ['todo', 'To Do', 'todo'], ['compras', 'Compras', 'cart'], ['extras', 'Extras', 'clock'], ['notas', 'Notas', 'note'], ['assistente', 'Assistente IA', 'spark'],
  ['pessoas', 'Pessoas', 'users'], ['passaporte', 'Passaporte (Pessoas)', 'card'], ['ape', 'APE (Pessoas)', 'clip'], ['feedbacks', 'Feedbacks (Pessoas)', 'chat'], ['indicadores', 'Indicadores', 'chart'],
  ['manutencao', 'Manutenção', 'wrench'], ['documentos', 'Documentos', 'doc'], ['semanas', 'Progresso semanal', 'week'],
  ['atas', 'Atas, reuniões, pautas e perguntas', 'clip'], ['tarefas', 'Configurações', 'gear']
];
const PTYPE = { pass: ['Passaporte', 'passaporte'], ape35: ['APE 35 dias', 'ape'], ape85: ['APE 85 dias', 'ape'] };

let input, box, results = [], sel = 0;

// Abre depois de trocar de tela (a troca de tela fecha janelas abertas).
function go(route, then) {
  const target = '#/' + route;
  if (location.hash === target || (route === 'inicio' && !location.hash)) { then && then(); return; }
  location.hash = target;
  if (then) setTimeout(then, 60);
}

function collect(q) {
  const s = get();
  const words = norm(q).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hit = (...txt) => { const n = norm(txt.filter(Boolean).join(' ')); return words.every((w) => n.includes(w)); };
  const score = (title) => { const n = norm(title); return n.startsWith(words[0]) ? 0 : n.includes(words.join(' ')) ? 1 : 2; };
  const groups = [];
  const add = (name, list) => { if (list.length) groups.push({ name, items: list.sort((a, b) => a.sc - b.sc).slice(0, 6) }); };

  add('Telas', PAGES.filter(([, l]) => hit(l)).map(([r, l, ic]) => ({ t: l, m: 'Abrir tela', ic, c: 'var(--accent)', sc: score(l), run: () => go(r) })));

  add('Tarefas do To Do', s.todos.filter((t) => hit(t.title, catOf(t.cat)[0], t.loja)).map((t) => ({
    t: t.title, m: [t.done ? 'Concluída' : 'Pendente', t.date && br(t.date), t.time, catOf(t.cat)[0], t.loja].filter(Boolean).join(' · '),
    ic: 'todo', c: catOf(t.cat)[1], sc: score(t.title) + (t.done ? 3 : 0), run: () => go('todo', () => openTask(t.id))
  })));

  add('Compras', (s.compras || []).filter((c) => hit(c.item, c.forn, c.loja)).map((c) => ({
    t: c.item, m: [c.status === 'recebido' ? 'Recebido' : c.status === 'pedido' ? 'Pedido feito' : c.status === 'aguardando' ? 'Aguardando · ' + c.motivo : 'A comprar', c.qtd && String(c.qtd).replace('.', ',') + ' ' + c.un, c.loja, c.forn].filter(Boolean).join(' · '),
    ic: 'cart', c: '#2F8A4E', sc: score(c.item) + (c.status === 'recebido' ? 3 : 0), run: () => go('compras')
  })));

  add('Eventos', (s.eventos || []).filter((e) => hit(e.nome, e.ticket, e.responsavel, e.loja)).map((e) => ({
    t: (e.ticket ? '#' + e.ticket + ' ' : '') + e.nome, m: [br(e.data), e.responsavel, e.pessoas ? e.pessoas + ' pessoas' : '', e.notaEmitida ? 'nota emitida' : 'nota pendente'].filter(Boolean).join(' · '),
    ic: 'star', c: '#8B5CF6', sc: score(e.nome), run: () => go('agenda', () => import('./screens/agenda.js').then((m) => m.abrirFesta(e.id)))
  })));
  add('Extras', (s.extras || []).filter((x) => hit(x.nome, x.loja)).map((x) => ({
    t: 'Extra · ' + x.nome, m: [x.loja, x.motivoExtra, (x.dias || []).length ? (x.dias || []).length + ' dia(s)' : br(x.data || ''), x.pago ? 'pago' : 'a pagar'].filter(Boolean).join(' · '),
    ic: 'users', c: '#0EA5A4', sc: score(x.nome), run: () => go('extras', () => import('./screens/agenda.js').then((m) => m.abrirExtra(x.id)))
  })));

  add('Notas', (s.notes || []).filter((n) => !n.apagada && hit(n.title, n.body)).map((n) => ({
    t: n.title.trim() || 'Sem título', m: plain(n.body).slice(0, 80) || 'Nota vazia',
    ic: 'note', c: '#0284C7', sc: score(n.title), run: () => go('notas/' + n.id)
  })));

  add('Agenda', s.agenda.filter((e) => hit(e.title, e.notes, e.loja, (TYPES[e.type] || [''])[0])).map((e) => ({
    t: e.title, m: [br(e.date) + '/' + e.date.slice(0, 4), e.time && (e.time + (e.end ? '–' + e.end : '')), (TYPES[e.type] || [''])[0], e.loja].filter(Boolean).join(' · '),
    ic: 'cal', c: (TYPES[e.type] || ['', '#5B9BFF'])[1], sc: score(e.title), run: () => go('agenda', () => openEvent(e.id))
  })));

  const people = s.people.filter((p) => hit(p.name, p.loja, (PTYPE[p.type] || [''])[0])).map((p) => ({
    t: p.name, m: [(PTYPE[p.type] || ['Pessoa'])[0], p.loja, p.due && 'até ' + br(p.due), p.done ? 'feito' : ''].filter(Boolean).join(' · '),
    ic: 'users', c: '#A47BFF', sc: score(p.name), run: () => go((PTYPE[p.type] || ['', 'passaporte'])[1])
  }));
  for (const l of LOJAS) for (const m of (s.team[l] || [])) if (hit(m.n, m.f, l)) people.push({ t: m.n, m: [m.f, l, 'Equipe'].filter(Boolean).join(' · '), ic: 'users', c: '#E5484D', sc: score(m.n), run: () => go('feedbacks') });
  add('Pessoas', people);

  add('Manutenção', s.maint.filter((m) => hit(m.title, m.loja, m.reason)).map((m) => ({
    t: m.title, m: [m.loja, m.due && 'prazo ' + br(m.due), m.state === 'done' ? 'concluída' : m.state === 'wait' ? 'aguardando' : 'aberta'].filter(Boolean).join(' · '),
    ic: 'wrench', c: '#2DB3A6', sc: score(m.title), run: () => go('manutencao')
  })));

  add('Extintores', (s.extintores || []).filter((e) => hit('extintor', e.local, e.loja, e.tipo)).map((e) => ({
    t: 'Extintor · ' + e.local, m: [e.loja, e.tipo, e.recarga && 'recarga até ' + br(e.recarga) + '/' + e.recarga.slice(2, 4)].filter(Boolean).join(' · '),
    ic: 'wrench', c: '#E5484D', sc: score(e.local), run: () => go('documentos', () => document.getElementById('sec-ext')?.scrollIntoView({ block: 'start' }))
  })));

  add('Documentos', s.docs.filter((d) => hit(d.name, d.loja, d.obs)).map((d) => ({
    t: d.name, m: [d.loja, d.validade ? 'validade ' + br(d.validade) + '/' + d.validade.slice(0, 4) : 'sem validade'].filter(Boolean).join(' · '),
    ic: 'doc', c: '#F2B630', sc: score(d.name), run: () => go('documentos')
  })));

  add('Indicadores', s.inds.filter((i) => hit(i.name)).map((i) => ({ t: i.name, m: 'Meta ' + (i.up ? '≥ ' : '≤ ') + i.meta + i.unit, ic: 'chart', c: '#5B9BFF', sc: score(i.name), run: () => go('indicadores/' + encodeURIComponent(i.name)) })));

  add('Tarefas recorrentes', s.recurring.filter((r) => hit(r.t)).map((r) => ({ t: r.t, m: ({ daily: 'Diária', weekly: 'Semanal', monthly: 'Mensal' })[r.kind] + (r.on ? '' : ' · desativada'), ic: 'clock', c: catOf(r.cat)[1], sc: score(r.t), run: () => go('tarefas') })));

  return groups;
}

// Destaca o trecho encontrado, ignorando acentos.
function mark(title, q) {
  const w = norm(q).trim().split(/\s+/)[0];
  if (!w) return esc(title);
  const chars = [...title];
  const parts = chars.map((c) => norm(c));
  const joined = parts.join('');
  const at = joined.indexOf(w);
  if (at < 0) return esc(title);
  let pos = 0, a = -1, b = -1;
  for (let i = 0; i < chars.length; i++) {
    if (a < 0 && pos >= at) a = i;
    pos += parts[i].length;
    if (a >= 0 && pos >= at + w.length) { b = i + 1; break; }
  }
  if (a < 0 || b < 0) return esc(title);
  return esc(chars.slice(0, a).join('')) + '<mark>' + esc(chars.slice(a, b).join('')) + '</mark>' + esc(chars.slice(b).join(''));
}

function draw() {
  const q = input.value;
  if (!q.trim()) {
    results = PAGES.slice(0, 8).map(([r, l, ic]) => ({ t: l, m: 'Abrir tela', ic, c: 'var(--accent)', run: () => go(r) }));
    box.innerHTML = '<div class="sr-g">Ir para</div>' + results.map(row).join('') + foot();
  } else {
    const groups = collect(q);
    results = groups.flatMap((g) => g.items);
    let i = 0;
    box.innerHTML = groups.length
      ? groups.map((g) => `<div class="sr-g">${esc(g.name)}</div>` + g.items.map((it) => row(it, i++, q)).join('')).join('') + foot()
      : `<div class="sr-empty">${icon('search', 22)}<div class="mt8">Nada encontrado para “${esc(q)}”.</div></div>`;
  }
  sel = Math.min(sel, Math.max(0, results.length - 1));
  paint();
  box.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}
const row = (it, i, q) => `<button class="sr-it" role="option" data-i="${i ?? ''}"><span class="sr-ic" style="background:color-mix(in srgb, ${it.c} 14%, var(--panel));color:${it.c}">${icon(it.ic, 17)}</span><span class="grow"><div class="sr-t">${q ? mark(it.t, q) : esc(it.t)}</div><div class="sr-m">${esc(it.m)}</div></span></button>`;
const foot = () => '<div class="sr-foot"><span>↑ ↓ escolher</span><span>Enter abrir</span><span>Esc fechar</span></div>';

function paint() {
  box.querySelectorAll('.sr-it').forEach((el, k) => { el.classList.toggle('on', k === sel); el.setAttribute('aria-selected', k === sel); });
  const on = box.querySelector('.sr-it.on');
  if (on) on.scrollIntoView({ block: 'nearest' });
}

function close() { box.hidden = true; input.setAttribute('aria-expanded', 'false'); document.body.classList.remove('busca-aberta'); }
// Celular: a pesquisa fica no menu; ao tocar, ela abre no topo da tela.
export function abrirBusca() { document.body.classList.add('busca-aberta'); input.value = ''; input.focus(); }
function openResult(k) {
  const it = results[k];
  if (!it) return;
  close(); input.value = ''; input.blur();
  it.run();
}

export function initBusca() {
  input = document.getElementById('search-in');
  box = document.getElementById('search-res');
  input.addEventListener('focus', () => { sel = 0; draw(); });
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(results.length - 1, sel + 1); paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); openResult(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); input.blur(); }
  });
  box.addEventListener('mousedown', (e) => e.preventDefault()); // não perde o foco antes do clique
  box.addEventListener('click', (e) => {
    const el = e.target.closest('.sr-it');
    if (!el) return;
    const k = [...box.querySelectorAll('.sr-it')].indexOf(el);
    openResult(k);
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  window.addEventListener('hashchange', () => { if (document.body.classList.contains('busca-aberta')) { close(); input.blur(); } });
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.focus(); input.select(); }
    else if (e.key === '/' && !typing) { e.preventDefault(); input.focus(); }
  });
}
