// Meu dia: as pendências de cada dia, com navegação entre os dias (‹ Hoje ›),
// sugestões para o dia seguinte e o botão "Encerrar o dia", que calcula o percentual feito
// e pergunta o que fazer com o que ficou pendente (amanhã, outra data ou janela da semana).
import { get, update, LOJAS } from '../store.js';
import { perguntasParaSugerir, colocarPerguntaNoDia } from './atas.js';
import { header, icon, refresh, bar, pctColor, openSheet, closeSheet, renderSheet, toast, tabs, toastAcao, destacar, aoDeslizar } from '../ui.js';
import { occurrences, toggleRec, recLevel, toggleTodo, todoLevel, fbPending, maintStatus, extStatus, indsToFill, weekStats, addLog, removeLog } from '../logic.js';
import { PRIO, classify, nextColor } from '../ai.js';
import { today, addDays, weekStart, longDate, br, esc, uid, norm, diffDays, monthKey, monthLen, dow, DOW_SHORT, DOW_FULL, monthName, nowTime } from '../util.js';
import { todoRow, sortTodos, menuTarefa } from './todo.js';
import { openTask } from './tasksheet.js';
import { eventsBetween, TYPES, openEvent, abrirFesta } from './agenda.js';

const ui = { dia: null, sug: [], rec: 'daily', feitas: false, lojasSel: [] };
const celular = () => matchMedia('(max-width: 620px)').matches;
const saud = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
// Atividades recorrentes do período de D: diárias (o dia), semanais (a semana) e mensais (o mês)
function periodo(D) {
  const ws = weekStart(D), mk = monthKey(D);
  return { ws, we: addDays(ws, 6), ms: mk + '-01', me: mk + '-' + String(monthLen(mk)).padStart(2, '0') };
}
export function atividades(D) {
  const p = periodo(D);
  const ord = (a, b) => a.due.localeCompare(b.due) || a.r.t.localeCompare(b.r.t);
  return { daily: occurrences(D, D, 'daily'), weekly: occurrences(p.ws, p.we, 'weekly').sort(ord), monthly: occurrences(p.ms, p.me, 'monthly').sort(ord) };
}

const rotulo = (d) => { const t = today(); return d === t ? 'Hoje' : d === addDays(t, 1) ? 'Amanhã' : d === addDays(t, -1) ? 'Ontem' : ''; };
const dc = (d) => br(d) + '/' + d.slice(2, 4);

// ---------- Ordem dos cartões (arrastar e soltar) ----------
// Cada coluna guarda a sua ordem em settings.ordemDia; cartões novos entram no fim.
// (as tarefas feitas não entram aqui: ficam sempre no final da tela)
const ORDEM_PADRAO = { esq: ['pend', 'janela', 'agenda'], dir: ['fim', 'ativ', 'sug', 'hist'] };
const NOMES = { pend: 'Pendências do dia', feitas: 'Feitas', janela: 'Janela da semana', agenda: 'Agenda', fim: 'Fim do dia', ativ: 'Atividades', sug: 'Sugestões', hist: 'Dias encerrados' };
function ordemDe(col, s) {
  const salva = ((s.settings || {}).ordemDia || {})[col] || [];
  const pad = ORDEM_PADRAO[col];
  return salva.filter((k) => pad.includes(k)).concat(pad.filter((k) => !salva.includes(k)));
}
function coluna(blocos, col, s) {
  return ordemDe(col, s).filter((k) => blocos[k]).map((k) => `<div class="bloco" data-bloco="${k}">
    <button class="bloco-alca" type="button" title="Arraste para mudar a ordem (ou use as setas ↑ ↓)" aria-label="Mover o cartão ${NOMES[k]} (setas para cima e para baixo)"><i></i></button>${blocos[k]}</div>`).join('');
}
function salvarOrdem(colEl) {
  const col = colEl.dataset.col;
  const vis = [...colEl.querySelectorAll(':scope > .bloco')].map((b) => b.dataset.bloco);
  const atual = ordemDe(col, get());
  const nova = vis.slice();
  // cartões escondidos agora (ex.: Agenda sem compromissos) mantêm a posição de antes
  for (const k of atual) if (!nova.includes(k)) nova.splice(Math.min(atual.indexOf(k), nova.length), 0, k);
  if (nova.join() === atual.join()) return;
  update((st) => { st.settings.ordemDia = { ...(st.settings.ordemDia || {}), [col]: nova }; });
}
// Clique e arraste: pelo título do cartão (a faixa de cima) ou pela barrinha.
// Só começa a arrastar depois de mover uns pixels, então os cliques normais continuam funcionando.
let arr = null;
const INTERATIVO = 'button:not(.bloco-alca), a, input, select, textarea, label';
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const alca = e.target.closest('.bloco-alca');
  const topo = !alca && e.target.closest('.bloco > .card > .card-h');
  if (!alca && (!topo || e.target.closest(INTERATIVO))) return;
  const bloco = (alca || topo).closest('.bloco');
  arr = { bloco, col: bloco.parentElement, y0: e.clientY, x0: e.clientX, ativo: false, id: e.pointerId, el: alca || topo };
  if (alca) { e.preventDefault(); comecar(); }
});
function comecar() {
  arr.ativo = true;
  arr.bloco.classList.add('arrastando');
  document.body.classList.add('arrastando-bloco');
  window.getSelection()?.removeAllRanges();
  try { arr.el.setPointerCapture(arr.id); } catch (err) { /* ok */ }
}
document.addEventListener('pointermove', (e) => {
  if (!arr) return;
  if (!arr.ativo) { if (Math.abs(e.clientY - arr.y0) + Math.abs(e.clientX - arr.x0) < 6) return; comecar(); }
  e.preventDefault();
  const irmaos = [...arr.col.querySelectorAll(':scope > .bloco')].filter((b) => b !== arr.bloco);
  const antesDe = irmaos.find((b) => { const r = b.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
  if (antesDe) { if (arr.bloco.nextElementSibling !== antesDe) arr.col.insertBefore(arr.bloco, antesDe); }
  else if (arr.col.lastElementChild !== arr.bloco) arr.col.appendChild(arr.bloco);
});
const soltar = () => {
  if (!arr) return;
  const { bloco, col, ativo } = arr;
  arr = null;
  if (!ativo) return; // foi só um clique
  bloco.classList.remove('arrastando');
  document.body.classList.remove('arrastando-bloco');
  salvarOrdem(col);
};
document.addEventListener('pointerup', soltar);
document.addEventListener('pointercancel', soltar);
// teclado: foco na alça + setas ↑ ↓
document.addEventListener('keydown', (e) => {
  const h = e.target.closest && e.target.closest('.bloco-alca');
  if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const b = h.closest('.bloco'), col = b.parentElement;
  if (e.key === 'ArrowUp' && b.previousElementSibling) col.insertBefore(b, b.previousElementSibling);
  else if (e.key === 'ArrowDown' && b.nextElementSibling) col.insertBefore(b.nextElementSibling, b);
  const k = b.dataset.bloco;
  salvarOrdem(col);
  setTimeout(() => document.querySelector(`.bloco[data-bloco="${k}"] .bloco-alca`)?.focus(), 30);
});

// Tudo o que conta para o dia D (base do percentual)
export function itensDoDia(D) {
  const s = get();
  const t = today();
  const recs = occurrences(D, D).sort((a, b) => (a.r.kind === 'daily' ? 0 : 1) - (b.r.kind === 'daily' ? 0 : 1));
  const tarefas = s.todos.filter((x) => x.date === D).sort((a, b) => (a.done - b.done) || sortTodos(a, b));
  const atrasadas = D === t ? s.todos.filter((x) => !x.done && x.date && x.date < t).sort(sortTodos) : [];
  const total = recs.length + tarefas.length + atrasadas.length;
  const feitas = recs.filter((o) => o.done).length + tarefas.filter((x) => x.done).length;
  return { recs, tarefas, atrasadas, total, feitas, pct: total ? Math.round((feitas / total) * 100) : null };
}
// "Janela da semana": tarefas sem dia definido, para remanejar durante a semana
// Atividade atrasada: passou do dia dela, ou o dia dela já foi encerrado (ex.: a semanal de sexta, depois de fechar a sexta)
export const recAtrasada = (o) => !o.done && (o.due < today() || !!(get().dias || {})[o.due]);
// Tarefa da janela da semana fica atrasada quando a semana dela passou
const janAtrasada = (x) => !x.done && !x.date && x.semana && x.semana < weekStart(today());
const janela = (D) => get().todos.filter((x) => !x.done && !x.date && x.semana && x.semana <= weekStart(D));
export const pendentesHoje = () => { const i = itensDoDia(today()); return i.total - i.feitas; };

// ---------- Sugestões para o dia seguinte ----------
// Cada sugestão tem uma prioridade (urgente, alta, média, baixa); a lista vem ordenada por ela.
function sugestoes(T) {
  const s = get();
  const out = [];
  const jaTem = (title) => s.todos.some((x) => !x.done && norm(x.title) === norm(title)) || out.some((o) => norm(o.t) === norm(title));
  const jaListada = (id) => out.some((o) => o.id === id);
  const mover = (x, m, lv) => { if (!jaListada(x.id)) out.push({ id: x.id, t: x.title, m, lv: lv || todoLevel(x), run: (st) => { const y = st.todos.find((z) => z.id === x.id); if (y) { y.date = T; y.semana = ''; } } }); };
  const criar = (title, m, lv) => { if (!jaTem(title)) out.push({ t: title, m, lv, run: (st) => novaTarefa(st, title, T, lv) }); };
  const porPrazo = (due) => (due < T ? 'urgente' : due <= addDays(T, 1) ? 'alta' : 'media');

  for (const x of s.todos.filter((y) => !y.done && y.date && y.date < today()).sort(sortTodos)) mover(x, 'To Do · atrasada desde ' + br(x.date), 'urgente');
  for (const x of janela(T)) mover(x, 'To Do · na janela da semana');
  for (const x of s.todos.filter((y) => !y.done && y.date && y.date > T && y.date <= addDays(T, 5) && ['urgente', 'alta'].includes(todoLevel(y)))) mover(x, 'To Do · adiantar, prazo ' + br(x.date));
  // Pessoas (Passaporte e APE) — até 7 dias
  for (const p of s.people.filter((y) => !y.done && y.due <= addDays(T, 7))) criar((p.type === 'pass' ? 'Passaporte' : 'APE ' + (p.type === 'ape35' ? '35' : '85') + ' dias') + ' · ' + p.name, 'Pessoas · ' + (p.due < T ? 'atrasado desde ' : 'vence ') + br(p.due) + ' · ' + p.loja, p.due < T ? 'urgente' : p.due <= addDays(T, 1) ? 'alta' : p.due <= addDays(T, 3) ? 'media' : 'baixa');
  // Feedbacks do mês — sobe de prioridade conforme o mês avança
  const fb = fbPending(), dm = Number(T.slice(8));
  if (fb) criar('Fazer os feedbacks pendentes (' + fb + ')', 'Feedbacks · um por pessoa no mês', dm >= 25 ? 'alta' : dm >= 15 ? 'media' : 'baixa');
  // Perguntas que te fizeram (Atas › Perguntas): hoje ou amanhã, conforme prazo e prioridade
  for (const x of perguntasParaSugerir(T)) if (!jaTem(x.titulo)) out.push({ t: x.titulo, m: x.meta, lv: x.lv, run: (st) => { const q = (st.perguntas || []).find((y) => y.id === x.q.id); if (q) colocarPerguntaNoDia(st, q, T); } });
  // Manutenção — atrasadas, no prazo da semana e as que aguardam retorno
  for (const m of s.maint.filter((y) => y.state === 'open' && y.due <= addDays(T, 7))) criar('Manutenção · ' + m.title, 'Manutenção · ' + (maintStatus(m) === 'late' ? 'atrasada desde ' : 'prazo ') + br(m.due) + ' · ' + m.loja, maintStatus(m) === 'late' ? 'urgente' : m.due <= addDays(T, 2) ? 'alta' : 'media');
  for (const m of s.maint.filter((y) => y.state === 'wait' && y.newDue && y.newDue <= addDays(T, 2))) criar('Cobrar retorno · ' + m.title, 'Manutenção · aguardando ' + (m.reason || '') + ' · previsão ' + br(m.newDue), m.newDue < T ? 'alta' : 'media');
  // Documentos e extintores — até 30 dias
  for (const d of (s.docs || []).filter((y) => y.validade && diffDays(y.validade, T) <= 30)) criar('Renovar ' + d.name, 'Documentos · ' + (d.validade < T ? 'vencido em ' : 'vence em ') + br(d.validade), d.validade < T ? 'urgente' : diffDays(d.validade, T) <= 7 ? 'alta' : 'media');
  const extV = (s.extintores || []).filter((e) => { const st = extStatus(e); return st.n !== null && st.due && diffDays(st.due, T) <= 30; });
  for (const l of LOJAS) { const xs = extV.filter((e) => e.loja === l); if (xs.length) criar('Recarga dos extintores · ' + l, 'Extintores · ' + xs.length + ' vencido' + (xs.length > 1 ? 's' : '') + ' ou vencendo', xs.some((e) => e.recarga < T) ? 'urgente' : 'alta'); }
  // Compras: itens urgentes ou para até amanhã ainda sem pedido
  for (const l of LOJAS) { const xs = (s.compras || []).filter((c) => c.loja === l && c.status === 'comprar' && (c.urg || (c.para && c.para <= T))); if (xs.length) criar('Fazer o pedido de compras · ' + l, 'Compras · ' + xs.length + ' ite' + (xs.length > 1 ? 'ns' : 'm') + (xs.some((c) => c.urg) ? ' urgente' + (xs.length > 1 ? 's' : '') : ' para até ' + br(T)), xs.some((c) => c.urg) ? 'alta' : 'media'); }
  // Compras em Aguardando com a previsão de retomada vencendo: cobrar
  for (const c of (s.compras || []).filter((y) => y.status === 'aguardando' && y.previsao && y.previsao <= T)) criar('Cobrar: ' + c.item + ' (' + c.motivo.toLowerCase() + ')', 'Compras · ' + c.loja + ' · previsão ' + br(c.previsao), c.previsao < T ? 'alta' : 'media');
  // Indicadores do mês ainda sem preencher (começo do mês)
  const ind = indsToFill();
  if (ind && dm <= 12) criar('Preencher os indicadores do mês (' + ind + ')', 'Indicadores · ' + monthName(monthKey(T)).toLowerCase(), dm >= 5 ? 'alta' : 'media');  for (const x of s.todos.filter((y) => !y.done && !y.date && !y.semana).sort(sortTodos).slice(0, 3)) mover(x, 'To Do · sem data');
  // ordem: prioridade (urgente primeiro); dentro da mesma prioridade, a ordem acima
  return out.map((o, i) => ({ ...o, i })).sort((a, b) => PRIO[a.lv].rank - PRIO[b.lv].rank || a.i - b.i).slice(0, 14);
}
function novaTarefa(st, title, date, lv, loja) {
  const c = classify(title);
  if (loja) c.loja = loja;
  if (c.newCat && !st.cats[c.newCat[0]]) st.cats[c.newCat[0]] = [c.newCat[1], nextColor(), 'ia'];
  st.todos.push({ id: uid(), title, cat: c.cat, loja: c.loja, p: lv === 'urgente' || lv === 'alta' ? lv : null, urgent: c.urgent, auto: true, date, time: '', done: false, doneAt: '', home: true, semana: '', createdAt: today() });
}

// ---------- Topo do dia: data por extenso, anel de progresso e a semana ----------
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
const dataLonga = (d) => SEMANA[dow(d)] + ', ' + Number(d.slice(8)) + ' de ' + MESES[Number(d.slice(5, 7)) - 1] + (d.slice(0, 4) !== today().slice(0, 4) ? ' de ' + d.slice(0, 4) : '');
function anel(pct) {
  if (pct === null || pct === undefined) return '<div class="dia-anel vazio" aria-hidden="true"><span>—</span></div>';
  const r = 22, c = 2 * Math.PI * r;
  return `<div class="dia-anel" role="img" aria-label="${pct}% feito"><svg viewBox="0 0 52 52" width="56" height="56"><circle cx="26" cy="26" r="${r}" class="an-f"/><circle cx="26" cy="26" r="${r}" class="an-v" style="stroke:${pctColor(pct)};stroke-dasharray:${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}"/></svg><span>${pct}%</span></div>`;
}
// Os 7 dias da semana de D; cada um com um pontinho: verde/amarelo/vermelho se já foi encerrado, cinza se tem pendências
// Ao trocar de semana, abre a segunda-feira (ou hoje, se for a semana atual)
const alvoSemana = (d) => (weekStart(d) === weekStart(today()) ? today() : weekStart(d));
// Celular: deslizar o dedo na faixa dos dias troca de semana
aoDeslizar('.dia-semana', (dir) => { ui.anim = dir; ui.dia = alvoSemana(addDays(ui.dia || today(), 7 * dir)); refresh(); });
function semanaDe(D, t, s) {
  const ws = weekStart(D);
  const anim = ui.anim ? (ui.anim > 0 ? ' ds-in-prox' : ' ds-in-ant') : '';
  ui.anim = 0;
  return '<div class="ds-dias' + anim + '">' + Array.from({ length: 7 }, (_, i) => {
    const d = addDays(ws, i);
    const f = (s.dias || {})[d];
    const it = itensDoDia(d);
    const ponto = f ? pctColor(f.pct ?? 100) : it.total && d <= t ? 'var(--line-2)' : '';
    return `<button class="ds-d ${d === D ? 'on' : ''} ${d === t ? 'hoje' : ''}" data-a="ir" data-d="${d}" aria-label="${dataLonga(d)}" ${d === D ? 'aria-current="date"' : ''}>
      <span>${DOW_SHORT[i].slice(0, 3)}</span> <b>${Number(d.slice(8))}</b><i style="${ponto ? 'background:' + ponto : ''}"></i></button>`;
  }).join('') + '</div>';
}
// Tecla N no Início: vai direto para o campo de incluir no dia
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!/^#\/(inicio|dia)?/.test(location.hash || '#/inicio') && location.hash) return;
  const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || document.getElementById('sheet-wrap')?.classList.contains('open') || document.getElementById('relatorio')) return;
  const el = document.getElementById('incluir-dia'); if (el) { e.preventDefault(); el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
});
// ← → no teclado passam de um dia para outro no Início (quando não estiver digitando)
document.addEventListener('keydown', (e) => {
  if (!/^#\/(inicio|dia)?$/.test(location.hash || '#/inicio') && location.hash) return;
  if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.getElementById('sheet-wrap')?.classList.contains('open')) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (!document.querySelector('.dia-semana')) return;
  e.preventDefault();
  ui.dia = addDays(ui.dia || today(), e.key === 'ArrowLeft' ? -1 : 1);
  refresh();
});

// ---------- Tela ----------
export function render() {
  const s = get();
  const t = today();
  const D = ui.dia = ui.dia || t;
  const T = addDays(D, 1);
  const it = itensDoDia(D);
  const diarias = it.recs.filter((o) => o.r.kind === 'daily');
  const outras = it.total - it.feitas - diarias.filter((o) => !o.done).length;
  const fechado = (s.dias || {})[D];
  const jan = janela(D);
  // Compromissos do dia (Agenda e Eventos): primeiro os de dia todo, depois por horário
  const evs = eventsBetween(D, D).filter((e) => e.src === 'agenda' || e.src === 'eventos').sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const agoraM = D === t ? Number(nowTime().slice(0, 2)) * 60 + Number(nowTime().slice(3, 5)) : D < t ? 1e9 : -1;
  const minDe = (h) => (h ? Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)) : null);
  const passou = (e) => e.time && minDe(e.end || e.time) + (e.end ? 0 : 60) <= agoraM;
  const proximo = evs.find((e) => e.time && !passou(e));
  const compromissos = evs.length ? `<section class="card dia-comp"><div class="card-h"><span class="t">${icon('cal', 16)} Compromissos ${rotulo(D) ? 'de ' + rotulo(D).toLowerCase() : 'em ' + br(D)}</span><span class="cnt">${evs.length}</span><a class="small" href="#/agenda">agenda</a></div>
      <div class="dc-lista">${evs.map((e) => `<button class="dc-it ${passou(e) ? 'passou' : ''} ${e === proximo && D === t ? 'prox' : ''}" data-a="abrirComp" data-id="${e.id}" data-src="${e.src}">
        <span class="dc-h">${e.time ? `<b>${esc(e.time)}</b>${e.end ? `<small>${esc(e.end)}</small>` : ''}` : '<small>dia todo</small>'}</span>
        <i style="background:${(TYPES[e.type] || ['', 'var(--accent)'])[1]}"></i>
        <span class="grow"><b>${esc(e.title)}</b>${e.loja || e.notes ? `<small>${esc([e.loja, (e.notes || '').split('\n')[0]].filter(Boolean).join(' · '))}</small>` : ''}</span>
        ${e === proximo && D === t ? '<span class="dc-tag">próximo</span>' : ''}</button>`).join('')}</div></section>` : '';
  ui.sug = D >= t ? sugestoes(T) : [];

  const recRow = (o) => `<div class="tl ${o.done ? 'done' : ''}">
      <button class="tl-ck" data-a="rec" data-k="${o.key}" style="--c:${PRIO[recLevel(o.r, o.due)].color}" aria-pressed="${o.done}" aria-label="${o.done ? 'Desmarcar' : 'Concluir'}">${o.done ? icon('check', 12, 'stroke-width="3"') : ''}</button>
      <span class="tl-t">${esc(o.r.t)}<span class="tl-m">${o.r.kind === 'daily' ? 'Diária' : o.r.kind === 'weekly' ? 'Semanal' : 'Mensal'}</span></span>
      ${recAtrasada(o) && o.r.kind !== 'daily' ? `<span class="tl-d late">Atrasada · ${DOW_SHORT[dow(o.due)]} ${br(o.due)}</span>` : o.r.time ? `<span class="tl-d">${esc(o.r.time)}</span>` : ''}</div>`;
  const janRow = (x) => `<div class="tl">
      <button class="tl-ck" data-a="toggle" data-id="${x.id}" style="--c:${PRIO[todoLevel(x)].color}" aria-label="Concluir"></button>
      <button class="tl-t" data-a="edit" data-id="${x.id}">${esc(x.title)}</button>
      ${janAtrasada(x) ? `<span class="tl-d late">Atrasada · semana de ${br(x.semana)}</span>` : ''}
      <button class="pill" data-a="paraDia" data-id="${x.id}" data-d="${D}">${D === t ? 'Hoje' : br(D)}</button>
      <button class="pill" data-a="paraDia" data-id="${x.id}" data-d="${T}">${D === t ? 'Amanhã' : br(T)}</button></div>`;
  const grupo = (titulo, html, extra = '') => html ? `<div class="fb-g"><span>${titulo}</span>${extra}</div><div class="tlist">${html}</div>` : '';

  // depois de encerrado, vale o retrato do encerramento (as pendências já foram remanejadas)
  const pctTxt = fechado ? `Encerrado com ${fechado.pct ?? 100}% · ${fechado.feitas} de ${fechado.total} feitas`
    : it.pct === null ? 'Nada previsto' : `${it.feitas} de ${it.total} feitas · ${it.pct}%`;
  const pctBar = fechado ? fechado.pct ?? 100 : it.pct;
  // Abas por loja: Geral mostra tudo; Parnamirim / Lagoa Mall mostram só o que é daquela loja
  // Seleção (pode marcar mais de uma): Parnamirim, Lagoa Mall e/ou Ambas (o que vale para as duas ou não tem loja)
  const sel = ui.lojasSel;
  const grupoDe = (l) => (LOJAS.includes(l) ? l : 'Ambas');
  const daLoja = (loja) => !sel.length || sel.includes(grupoDe(loja));
  const lojasMarcadas = sel.filter((x) => LOJAS.includes(x));
  const lojaNova = lojasMarcadas.length === 1 ? lojasMarcadas[0] : ''; // ao incluir: uma loja marcada = fica nela; senão fica para ambas
  const lojaTab = sel.join(' + ');
  const recsTodas = it.recs.filter((o) => o.r.kind !== 'daily' && !o.done), tarefasTodas = it.tarefas.filter((x) => !x.done);
  // depois de encerrar, o que foi remanejado continua aqui até meia-noite (dá para concluir ainda hoje)
  const remTodas = D === t && fechado && fechado.movidos ? fechado.movidos.map((m) => s.todos.find((x) => x.id === m.id)).filter((x) => x && !x.done) : [];
  const atAtrTodas = D === t ? [].concat(atividades(D).weekly, atividades(D).monthly).filter((o) => recAtrasada(o) && o.due !== D) : [];
  const c1 = (l, v) => !v || grupoDe(l) === v;
  const contaLoja = (v) => recsTodas.filter((o) => c1(o.r.loja, v)).length + tarefasTodas.filter((x) => c1(x.loja, v)).length + it.atrasadas.filter((x) => c1(x.loja, v)).length + remTodas.filter((x) => c1(x.loja, v)).length + atAtrTodas.filter((o) => c1(o.r.loja, v)).length;
  const recsPend = recsTodas.filter((o) => daLoja(o.r.loja)), tarefasPend = tarefasTodas.filter((x) => daLoja(x.loja));
  const remanejadas = remTodas.filter((x) => daLoja(x.loja)), atrasadasF = it.atrasadas.filter((x) => daLoja(x.loja));
  const feitasDepois = fechado && fechado.movidos ? fechado.movidos.map((m) => s.todos.find((x) => x.id === m.id)).filter((x) => x && x.done && x.doneAt === D).length : 0;
  const atAtr = atAtrTodas.filter((o) => daLoja(o.r.loja));
  const corpo = recsPend.length + tarefasPend.length + atrasadasF.length + atAtr.length + remanejadas.length
    ? grupo('Remanejadas · ainda dá para fazer hoje', remanejadas.map((x) => todoRow(x, t)).join('')) + grupo('Atividades atrasadas', atAtr.map(recRow).join('')) + grupo('Semanais e mensais', recsPend.map(recRow).join('')) + grupo('Tarefas do dia', tarefasPend.map((x) => todoRow(x, t)).join('')) + grupo('Atrasadas', atrasadasF.map((x) => todoRow(x, t)).join(''))
    : `<div class="empty">${lojaTab ? 'Nenhuma pendência de ' + esc(lojaTab) + ' para ' + (rotulo(D) ? rotulo(D).toLowerCase() : 'este dia') + '.' : 'Nenhuma outra pendência para ' + (rotulo(D) ? rotulo(D).toLowerCase() : 'este dia') + '.' + (D >= t ? ' Inclua algo pelas sugestões.' : '')}</div>`;

  const encerrar = D > t ? '' : fechado
    ? `<section class="card dia-fim ok" style="--st:${pctColor(fechado.pct ?? 100)}"><div class="card-h"><span class="t">${icon('check', 16)} Dia encerrado</span><b style="color:${pctColor(fechado.pct ?? 100)}">${fechado.pct ?? '—'}%</b></div>
        <div class="small">${fechado.feitas} de ${fechado.total} feitas${fechado.pend ? ` · ${fechado.pend} pendente${fechado.pend > 1 ? 's' : ''} remanejada${fechado.pend > 1 ? 's' : ''}` : ''}${fechado.at ? ' · às ' + new Date(fechado.at).toTimeString().slice(0, 5) : ''}</div>
        ${feitasDepois ? `<div class="small mt8">+ ${feitasDepois} feita${feitasDepois > 1 ? 's' : ''} depois do encerramento</div>` : ''}
        <button class="btn mt12 block dia-st" data-a="reabrir" title="Reabrir para concluir mais coisas; as remanejadas voltam para o dia">${icon('back', 15)} Reabrir o dia</button>${dow(D) === 6 ? `<button class="btn ${(s.semanas || {})[weekStart(D)] ? '' : 'primary'} mt8 block" data-a="fecharSemana">${(s.semanas || {})[weekStart(D)] ? 'Rever o fechamento da semana' : 'Fechar a semana'}</button>` : ''}</section>`
    : `<section class="card dia-fim"><div class="card-h"><span class="t">${icon('flag', 16)} Fim do dia</span>${it.pct !== null ? `<b style="color:${pctColor(it.pct)}">${it.pct}%</b>` : ''}</div>
        <div class="small dia-fim-txt">Ao encerrar, calculo o percentual do dia e você decide o que fazer com o que ficou pendente.</div>
        <button class="btn primary mt12 block" data-a="encerrar">Encerrar o dia</button></section>`;

  const sugCard = D < t ? '' : `<section class="card"><div class="card-h"><span class="t">${icon('spark', 16)} Sugestões para ${D === t ? 'amanhã' : br(T)}<span class="tl-m">por prioridade</span></span>${ui.sug.length > 1 ? '<button class="pill" data-a="incluirTodas">Incluir todas</button>' : ''}</div>
      <div class="tlist">${ui.sug.map((x, i) => `<div class="tl"><span class="dot" style="background:${PRIO[x.lv].color};margin:0 4px" role="img" aria-label="Prioridade ${PRIO[x.lv].name}"></span><span class="tl-t">${esc(x.t)}<span class="tl-m">${esc(PRIO[x.lv].name)} · ${esc(x.m)}</span></span><button class="pill" data-a="incluir" data-i="${i}">+ Incluir</button></div>`).join('') || '<div class="empty">Nenhuma sugestão agora. Tudo em ordem!</div>'}</div>
      <div class="tiny mt8 so-pc">As recorrentes de ${D === t ? 'amanhã' : br(T)} entram sozinhas.</div></section>`;

  // ---------- Atividades: Diárias (do dia), Semanais (da semana) e Mensais (do mês) ----------
  const at = atividades(D);
  const K = { daily: ['Diárias', 'hoje', 'no dia'], weekly: ['Semanais', 'na semana', 'na semana'], monthly: ['Mensais', 'no mês', 'no mês'] };
  const lista = at[ui.rec];
  const feitasK = lista.filter((o) => o.done).length;
  const quando = (o) => o.r.kind === 'weekly' ? DOW_SHORT[dow(o.due)] + ' ' + br(o.due) : 'Dia ' + br(o.due);
  const ativRow = (o) => o.r.kind === 'daily' ? recRow(o) : `<div class="tl ${o.done ? 'done' : ''}">
      <button class="tl-ck" data-a="rec" data-k="${o.key}" style="--c:${PRIO[recLevel(o.r, o.due)].color}" aria-pressed="${o.done}" aria-label="${o.done ? 'Desmarcar' : 'Concluir'}">${o.done ? icon('check', 12, 'stroke-width="3"') : ''}</button>
      <span class="tl-t">${esc(o.r.t)}${o.r.time ? `<span class="tl-m">${esc(o.r.time)}</span>` : ''}</span>
      <span class="tl-d ${recAtrasada(o) ? 'late' : o.due === D ? 'soon' : ''}">${o.done ? 'Feita ' + br(o.doneAt) : (recAtrasada(o) ? 'Atrasada · ' : '') + esc(quando(o))}</span></div>`;
  const ph = ui.rec === 'daily' ? 'Nova atividade diária · ex.: conferir caixa até 18h'
    : ui.rec === 'weekly' ? 'Nova atividade semanal · toda ' + DOW_FULL[dow(D)]
    : 'Nova atividade mensal · todo dia ' + Math.min(28, Number(D.slice(8)));
  const ativCard = `<section class="card"><div class="card-h"><span class="t">Atividades</span>
        ${lista.length ? `<span class="small">${feitasK} de ${lista.length} ${K[ui.rec][1]}</span>` : ''}<a class="small" href="#/tarefas">configurar</a></div>
      ${tabs(['daily', 'weekly', 'monthly'].map((k) => { const n = at[k].filter((o) => !o.done).length; const a = k === 'daily' ? 0 : at[k].filter(recAtrasada).length; return { v: k, label: K[k][0] + (n ? ' · ' + n : ' ✓') + (a ? ' (' + a + ' atrasada' + (a > 1 ? 's' : '') + ')' : ''), on: ui.rec === k, ok: !n }; }), 'recTab')}
      ${ui.rec === 'monthly' && lista.length ? `<div class="mb8">${bar((feitasK / lista.length) * 100, pctColor((feitasK / lista.length) * 100), 4)}<div class="tiny mt8">${lista.length - feitasK} pendente${lista.length - feitasK === 1 ? '' : 's'} no mês de ${monthName(monthKey(D)).toLowerCase()}</div></div>` : ''}
      <div class="tlist">${lista.filter((o) => !o.done).map(ativRow).join('') || `<div class="empty">${lista.length ? 'Tudo feito ' + K[ui.rec][1] + ' ✓' : 'Nenhuma atividade ' + K[ui.rec][0].toLowerCase().replace(/s$/, '') + ' ' + K[ui.rec][2] + '.'}</div>`}
        <label class="tl tl-add">${icon('plus', 16)}<input id="nova-diaria" data-enter="novaDiaria" placeholder="${esc(ph)}" autocomplete="off" maxlength="120" aria-label="${esc(ph)}"></label></div></section>`;

  // últimos dias encerrados
  const hist = Object.entries(s.dias || {}).filter(([d]) => d < D || d === D).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);
  const histCard = hist.length ? `<section class="card"><div class="card-h"><span class="t">Dias encerrados</span><span class="grow"></span><button class="pill" data-a="verFechados">Histórico</button></div>
      ${hist.map(([d, x]) => `<button class="dia-h" data-a="ir" data-d="${d}"><span>${esc(longDate(d))}</span><span class="grow">${bar(x.pct ?? 0, pctColor(x.pct ?? 0), 4)}</span><b>${x.pct ?? '—'}%</b></button>`).join('')}</section>` : '';

  // Cartões das duas colunas: a ordem é sua (arraste pela alça ⋮⋮ no topo de cada cartão).
  // Feitas no dia: tarefas e atividades concluídas saem das listas e ficam aqui (riscadas)
  const pAt = atividades(D);
  const feitasRec = [].concat(pAt.daily, pAt.weekly, pAt.monthly).filter((o) => o.done && (o.due === D || o.doneAt === D));
  const feitasTodo = s.todos.filter((x) => x.done && (x.date === D || x.doneAt === D));
  const nFeitas = feitasRec.length + feitasTodo.length;
  const feitasCard = nFeitas ? `<section class="card"><button class="tl-sec" data-a="verFeitas" aria-expanded="${ui.feitas}" style="padding:2px 0">${icon(ui.feitas ? 'chev' : 'next', 14)} ✓ Feitas ${rotulo(D) ? rotulo(D).toLowerCase() : 'em ' + br(D)} · ${nFeitas}</button>
      ${ui.feitas ? `<div class="tlist mt8">${feitasRec.map(recRow).join('')}${feitasTodo.map((x) => todoRow(x, t)).join('')}</div><div class="tiny mt8">Marque a caixa de novo para desfazer: volta para a lista.</div>` : ''}</section>` : '';
  const blocosEsq = {
    pend: `<section class="card"><div class="card-h"><span class="t">Pendências do dia</span>${outras ? `<span class="cnt">${outras}</span>` : ''}<button class="pill" data-a="puxar" title="Escolher tarefas do To Do para este dia">${icon('plus', 13)} Puxar do To Do</button></div>
            <div class="seg di-abas" role="group" aria-label="Mostrar pendências por loja">${[['', 'Geral'], ...LOJAS.map((l) => [l, l]), ['Ambas', 'Ambas']].map(([v, l]) => { const n = contaLoja(v); const on = v ? sel.includes(v) : !sel.length; return `<button class="${on ? 'on' : ''}" data-a="lojaInc" data-v="${esc(v)}" aria-pressed="${on}">${!v ? icon('grid', 13) + ' ' : v === 'Ambas' ? icon('users', 13) + ' ' : icon('store', 13) + ' '}${esc(l)}${n ? ` <em class="at-n">${n}</em>` : ''}</button>`; }).join('')}</div>
            <div class="dia-incluir"><span class="di-ic">${icon('plus', 18)}</span><input id="incluir-dia" data-enter="incluirNoDia" placeholder="${celular() ? (lojaNova ? 'Pendência de ' + esc(lojaNova) + '…' : 'Incluir pendência…') : lojaNova ? 'Pendência de ' + esc(lojaNova) + ' para ' + (rotulo(D) ? rotulo(D).toLowerCase() : br(D)) + ' · ex.: trocar lâmpada do balcão' : 'O que mais precisa fazer ' + (rotulo(D) ? rotulo(D).toLowerCase() : 'em ' + br(D)) + '? · das duas lojas ou outras pendências'}" autocomplete="off" maxlength="160" aria-label="Incluir tarefa neste dia"><kbd title="Atalho: tecla N">N</kbd><button class="btn primary" data-a="incluirBtn">Incluir</button></div>
            <div class="tiny di-dica">${lojaTab ? 'Mostrando ' + esc(lojaTab) + ' (dá para marcar mais de uma). ' + (lojaNova ? 'O que incluir fica marcado como ' + esc(lojaNova) + '.' : 'O que incluir fica para ambas as lojas (sem loja).') : 'Geral mostra tudo. O que incluir aqui fica sem loja (as duas lojas ou outras pendências), a não ser que você escreva o nome da loja no texto.'}</div>
            ${corpo}</section>`,
    janela: jan.length && D >= t ? `<section class="card"><div class="card-h"><span class="t">Janela da semana</span><span class="small">para remanejar</span></div><div class="tlist">${jan.map(janRow).join('')}</div>
            <div class="tiny mt8">Escolha em que dia fazer. Enquanto não escolher, fica aqui durante a semana.</div></section>` : '',
    agenda: '' // os compromissos agora ficam no topo do Início (antes dos cartões)
  };
  const blocosDir = { fim: encerrar, ativ: ativCard, sug: sugCard, hist: histCard };
  return {
    html: `${header(saud() + (s.user.name ? ', ' + s.user.name.split(' ')[0] : ''), 'Seu dia: pendências, atividades e sugestões').replace('class="top"', 'class="top dia-cab"')}
      <div class="dia-linha">
        <div class="dia-q"><span class="dia-rot">${rotulo(D) || (D < t ? 'Passado' : 'Próximo')}</span><b class="dia-data">${esc(dataLonga(D))}</b></div>
        <nav class="dia-semana" aria-label="Escolher o dia">
          <button class="ds-nav" data-a="ir" data-d="${alvoSemana(addDays(D, -7))}" data-anim="-1" aria-label="Semana anterior" title="Semana anterior">${icon('back', 13)}</button>
          ${semanaDe(D, t, s)}
          <button class="ds-nav" data-a="ir" data-d="${alvoSemana(addDays(D, 7))}" data-anim="1" aria-label="Próxima semana" title="Próxima semana">${icon('next', 13)}</button>
          <button class="ds-hoje" data-a="ir" data-d="${t}" ${D === t ? 'style="visibility:hidden" tabindex="-1" aria-hidden="true"' : ''}>Hoje</button>
        </nav>
      </div>
      <button class="dia-prog" data-a="historico" title="Ver o histórico dos dias e das semanas" aria-label="Progresso do dia. Ver o histórico dos dias e das semanas">
        <div class="dia-barra">${bar(pctBar ?? 0, pctBar === null ? 'var(--line)' : pctColor(pctBar), 6)}</div>
        <span>${esc(pctTxt)}</span>
      </button>
      ${compromissos}
      <div class="dia-grid">
        <div class="dia-col" data-col="esq">${coluna(blocosEsq, "esq", s)}</div>
        <div class="dia-col" data-col="dir">${coluna(blocosDir, "dir", s)}</div>
      </div>
      ${feitasCard ? `<div class="dia-feitas">${feitasCard}</div>` : ''}`,
    on: {
      ir: (d) => { ui.anim = Number(d.anim || 0); ui.dia = d.d; refresh(); },
      abrirComp: (d) => (d.src === 'eventos' ? abrirFesta(d.id) : openEvent(d.id)),
      rec: (d) => { const p = periodo(D); const o = occurrences(p.ws < p.ms ? p.ws : p.ms, p.we > p.me ? p.we : p.me).find((x) => x.key === d.k); if (o) toggleRec(o.r, o.due); },
      recTab: (d) => { ui.rec = d.v; refresh(); },
      incluirNoDia: (v) => { if (!String(v || '').trim()) return; incluirTexto(v, D, lojaNova); setTimeout(() => document.getElementById('incluir-dia')?.focus({ preventScroll: true }), 30); },
      incluirBtn: () => { const el = document.getElementById('incluir-dia'); const v = el ? el.value : ''; if (!String(v || '').trim()) { el?.focus(); return; } incluirTexto(v, D, lojaNova); setTimeout(() => document.getElementById('incluir-dia')?.focus({ preventScroll: true }), 30); },
      lojaInc: (d) => {
        const el = document.getElementById('incluir-dia'); const txt = el ? el.value : '';
        if (!d.v) ui.lojasSel = [];
        else { const a = ui.lojasSel; ui.lojasSel = a.includes(d.v) ? a.filter((x) => x !== d.v) : [...a, d.v]; if (ui.lojasSel.length === LOJAS.length + 1) ui.lojasSel = []; }
        refresh(); const n = document.getElementById('incluir-dia'); if (n) { n.value = txt; n.focus({ preventScroll: true }); } },
      puxar: () => puxarDoTodo(D),
      toggle: (d) => toggleTodo(d.id),
      edit: (d) => openTask(d.id),
      paraDia: (d) => { update((st) => { const x = st.todos.find((y) => y.id === d.id); if (x) { x.date = d.d; x.semana = ''; } }); toast('Colocada em ' + (rotulo(d.d) || br(d.d)).toLowerCase()); },
      incluir: (d) => { const x = ui.sug[Number(d.i)]; if (!x) return; update((st) => x.run(st)); toast('Incluída em ' + (rotulo(T) || br(T)).toLowerCase()); },
      incluirTodas: () => { const l = ui.sug.slice(); update((st) => l.forEach((x) => x.run(st))); toast(l.length + ' incluídas em ' + (rotulo(T) || br(T)).toLowerCase()); },
      novaDiaria: (v) => criarDiaria(v, ui.rec, D),
      verFeitas: () => { ui.feitas = !ui.feitas; refresh(); },
      // botão direito: tarefas, atividades recorrentes e sugestões
      menu: (alvo) => {
        const m = menuTarefa(alvo);
        if (m) return m;
        const rk = alvo.closest('.tl')?.querySelector('[data-a=rec][data-k]');
        if (rk) { const p = periodo(D); const o = occurrences(p.ws < p.ms ? p.ws : p.ms, p.we > p.me ? p.we : p.me).find((x) => x.key === rk.dataset.k); if (!o) return null; return [{ label: o.done ? 'Desmarcar (volta para a lista)' : 'Concluir', icone: 'check', fn: () => toggleRec(o.r, o.due) }, '-', { label: 'Configurar atividades recorrentes', icone: 'gear', fn: () => { location.hash = '#/tarefas'; } }]; }
        const sg = alvo.closest('.tl')?.querySelector('[data-a=incluir]');
        if (sg) { const x = ui.sug[Number(sg.dataset.i)]; if (!x) return null; return [{ label: 'Incluir em ' + (rotulo(T) || br(T)).toLowerCase(), icone: 'plus', fn: () => { update((st) => x.run(st)); toast('Incluída em ' + (rotulo(T) || br(T)).toLowerCase()); } }]; }
        return null;
      },
      encerrar: () => encerrarDia(D),
      reabrir: () => reabrirDia(D),
      fecharSemana: () => fecharSemana(D),
      historico: () => abrirHistorico(),
      verFechados: () => abrirHistorico('fdias')
    }
  };
}

// Nova atividade diária (recorrente todos os dias), criada direto de Meu dia.
// "conferir caixa até 18h" → horário "Até 18h".
function criarDiaria(v, kind = 'daily', D = today()) {
  let txt = String(v || '').trim();
  if (!txt) return;
  const n = norm(txt);
  const hm = n.match(/\b(?:ate|as)\s+(\d{1,2})(?:[:h](\d{2}))?\s*h?\b/);
  const time = hm ? 'Até ' + Number(hm[1]) + 'h' + (hm[2] && hm[2] !== '00' ? hm[2] : '') : '';
  if (hm) txt = txt.replace(/(^|\s)(até|ate|às|as)\s+\d{1,2}([:h]\d{2})?\s*h?(?=\s|$)/i, ' ').trim();
  const c = classify(txt);
  const t = txt.charAt(0).toUpperCase() + txt.slice(1);
  update((st) => {
    if (c.newCat && !st.cats[c.newCat[0]]) st.cats[c.newCat[0]] = [c.newCat[1], nextColor(), 'ia'];
    st.recurring.push({ id: uid(), kind, t, cat: c.cat, loja: 'Ambas', pts: kind === 'daily' ? 5 : 7, time, imp: false, on: true, cal: false, days: [true, true, true, true, true, true, true], wday: dow(D), mday: String(Math.min(28, Number(D.slice(8)))) });
  });
  toast(kind === 'daily' ? 'Atividade diária criada: ' + t : kind === 'weekly' ? 'Atividade semanal (toda ' + DOW_FULL[dow(D)] + ') criada: ' + t : 'Atividade mensal (todo dia ' + Math.min(28, Number(D.slice(8))) + ') criada: ' + t);
  setTimeout(() => document.getElementById('nova-diaria')?.focus(), 30);
}

// Incluir no dia: digita e aperte Enter (a IA entende horário: "ligar para fornecedor às 15h")
function incluirTexto(v, D, loja) {
  const n = norm(v);
  const m = n.match(/\bas (\d{1,2})(?:[:h](\d{2}))?\s*h?\b/) || n.match(/\b(\d{1,2})h(\d{2})?\b/);
  const time = m && Number(m[1]) < 24 ? String(Number(m[1])).padStart(2, '0') + ':' + (m[2] || '00') : '';
  const title = String(v).replace(/(^|\s)(às|as)\s+\d{1,2}([:h]\d{2})?\s*h?(?=\s|$)/i, ' ').replace(/\s*\b\d{1,2}h(\d{2})?\b/i, '').trim() || String(v).trim();
  let novo = null;
  update((st) => { novaTarefa(st, title.charAt(0).toUpperCase() + title.slice(1), D, null, loja); novo = st.todos[st.todos.length - 1]; if (time) novo.time = time; });
  if (!novo) return;
  toastAcao('Incluída em ' + (rotulo(D) || br(D)).toLowerCase() + (novo.loja ? ' · ' + novo.loja : ''), 'Editar', () => openTask(novo.id));
  destacar('[data-todo="' + novo.id + '"]');
}

// Puxar do To Do: escolhe tarefas pendentes (sem data ou de outros dias) para fazer neste dia
function puxarDoTodo(D) {
  const st = { q: '' };
  openSheet(() => {
    const lista = get().todos.filter((x) => !x.done && x.date !== D).sort(sortTodos);
    const ws = norm(st.q).split(/\s+/).filter(Boolean);
    const vis = lista.filter((x) => ws.every((w) => norm(x.title).includes(w)));
    return {
      html: `<div class="sheet-t">Incluir em ${(rotulo(D) || br(D)).toLowerCase()}</div>
        <div class="field"><input id="puxar-q" data-in="q" value="${esc(st.q)}" placeholder="Filtrar tarefas do To Do" autocomplete="off"></div>
        <div class="tlist" style="max-height:52vh;overflow-y:auto">${vis.map((x) => `<div class="tl"><span class="dot" style="background:${PRIO[todoLevel(x)].color};margin:0 4px"></span>
            <span class="tl-t">${esc(x.title)}<span class="tl-m">${x.date ? (x.date < today() ? 'atrasada · ' : '') + br(x.date) : x.semana ? 'na semana' : 'sem data'}</span></span>
            <button class="pill" data-a="pega" data-id="${x.id}">+ Incluir</button></div>`).join('') || '<div class="empty">Nenhuma tarefa pendente fora deste dia.</div>'}</div>
        <div class="actions"><button class="btn" data-a="fechar">Fechar</button></div>`,
      on: {
        q: (v) => { st.q = v; renderSheet(); const i = document.getElementById('puxar-q'); if (i) { i.focus(); i.selectionStart = i.selectionEnd = i.value.length; } },
        pega: (d) => { update((s2) => { const y = s2.todos.find((z) => z.id === d.id); if (y) { y.date = D; y.semana = ''; } }); renderSheet(); toast('Incluída em ' + (rotulo(D) || br(D)).toLowerCase()); },
        fechar: () => closeSheet()
      }
    };
  });
  setTimeout(() => document.getElementById('puxar-q')?.focus(), 60);
}

// ---------- Histórico (clique na barra de progresso) ----------
// Dias: percentual de cada dia (o do encerramento, se foi encerrado). Semanas: o "sucesso da semana".
const pctDoDia = (d) => { const f = (get().dias || {})[d]; if (!f && get().createdAt && d < get().createdAt) return { pct: null, feitas: 0, total: 0, fechado: false, antes: true }; if (f) return { pct: f.pct ?? 100, feitas: f.feitas, total: f.total, fechado: true }; const it = itensDoDia(d); return { pct: it.pct, feitas: it.feitas, total: it.total, fechado: false }; };
const media = (xs) => { const v = xs.filter((x) => x !== null && x !== undefined); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
// Fechamentos: o que aconteceu em cada dia encerrado e em cada semana fechada
const DEST_DIA = { hoje: 'para', amanha: 'para', data: 'para', semana: 'janela da semana' };
const DEST_SEM = { janela: 'janela da semana seguinte', segunda: 'para', data: 'para', remover: 'não fazer mais' };
const destino = (mapa, p) => { const l = mapa[p.op] || ''; return l === 'para' ? 'para ' + br(p.data) : l; };
const lista = (titulo, itens) => itens.length ? `<div class="fech-l">${titulo}</div><ul class="fech-ul">${itens.join('')}</ul>` : '';
function fechamentosDias() {
  const s = get();
  const ds = Object.entries(s.dias || {}).sort((a, b) => b[0].localeCompare(a[0]));
  if (!ds.length) return '<div class="empty">Nenhum dia encerrado ainda.</div>';
  return ds.map(([d, f]) => {
    const it = f.itens;
    // dias encerrados antes desta versão: só dá para mostrar o que foi remanejado
    const pend = it ? it.pendentes : (f.movidos || []).map((m) => { const y = s.todos.find((z) => z.id === m.id); return y ? { t: y.title, op: y.date ? 'data' : 'semana', data: y.date } : null; }).filter(Boolean);
    const corpo = lista('✓ Feitas', (it ? it.feitas : []).map((x) => `<li>${esc(x)}</li>`))
      + lista('→ Remanejadas', pend.map((p) => `<li>${esc(p.t)} <span class="tl-m">${esc(destino(DEST_DIA, p))}</span></li>`))
      + lista('Recorrentes não feitas', (it ? it.recPend : []).map((x) => `<li>${esc(x)}</li>`));
    return `<details class="fech"><summary><span class="hist-n">${esc(DOW_SHORT[dow(d)] + ' ' + br(d))}</span><span class="hist-m">${f.feitas} de ${f.total}${f.at ? ' · às ' + new Date(f.at).toTimeString().slice(0, 5) : ''}</span><span class="grow">${bar(f.pct ?? 100, pctColor(f.pct ?? 100), 5)}</span><b>${f.pct ?? 100}%</b></summary>
      <div class="fech-c">${corpo || '<div class="tiny">Sem detalhes (dia encerrado antes do histórico detalhado).</div>'}<button class="lnk tiny" data-a="irDia" data-d="${d}">Abrir este dia</button></div></details>`;
  }).join('');
}
function fechamentosSemanas() {
  const ss = Object.entries(get().semanas || {}).sort((a, b) => b[0].localeCompare(a[0]));
  if (!ss.length) return '<div class="empty">Nenhuma semana fechada ainda. A semana é fechada ao encerrar o domingo.</div>';
  return ss.map(([ws, f]) => {
    const it = f.itens;
    const resumo = [f.janela && f.janela + ' para a janela seguinte', f.segunda && f.segunda + ' para segunda', f.data && f.data + ' com outra data', f.remover && f.remover + ' removida' + (f.remover > 1 ? 's' : ''), f.feitas && f.feitas + ' atividade' + (f.feitas > 1 ? 's' : '') + ' marcada' + (f.feitas > 1 ? 's' : '') + ' como feita' + (f.feitas > 1 ? 's' : '')].filter(Boolean).join(' · ');
    const corpo = it
      ? lista('Tarefas pendentes', it.tarefas.map((p) => `<li>${esc(p.t)} <span class="tl-m">${esc(destino(DEST_SEM, p))}</span></li>`))
        + lista('Atividades da semana', it.recs.map((r) => `<li>${esc(r.t)} <span class="tl-m">${r.op === 'feita' ? 'feita' : 'ficou sem fazer'}</span></li>`))
      : '';
    return `<details class="fech"><summary><span class="hist-n">${br(ws)} – ${br(addDays(ws, 6))}</span><span class="hist-m">${f.pend ? f.pend + ' pendência' + (f.pend > 1 ? 's' : '') : 'nada pendente'}</span><span class="grow">${bar(f.pct ?? 0, pctColor(f.pct ?? 0), 5)}</span><b>${f.pct ?? 0}%</b></summary>
      <div class="fech-c">${corpo || (resumo ? `<div class="small">${esc(resumo)}</div>` : '<div class="tiny">Nada ficou pendente nesta semana.</div>')}<button class="lnk tiny" data-a="irSemana" data-d="${ws}">Abrir esta semana</button></div></details>`;
  }).join('');
}
function abrirHistorico(aba = 'dias') {
  const st = { aba };
  openSheet(() => {
    const t = today();
    const dias = Array.from({ length: 28 }, (_, i) => addDays(t, -i)).map((d) => ({ d, ...pctDoDia(d) }));
    const semanas = Array.from({ length: 12 }, (_, i) => addDays(weekStart(t), -7 * i)).map((ws) => ({ ws, ...weekStats(ws) }));
    const m7 = media(dias.slice(0, 7).map((x) => x.pct)), m28 = media(dias.map((x) => x.pct));
    const linhaBar = (pct) => `<span class="grow">${bar(pct ?? 0, pct === null ? 'var(--line)' : pctColor(pct), 5)}</span><b>${pct === null ? '—' : pct + '%'}</b>`;
    const corpo = st.aba === 'fdias' ? fechamentosDias() : st.aba === 'fsem' ? fechamentosSemanas() : st.aba === 'dias'
      ? dias.map((x) => `<button class="hist-l" data-a="irDia" data-d="${x.d}"><span class="hist-n">${x.d === t ? 'Hoje' : x.d === addDays(t, -1) ? 'Ontem' : esc(DOW_SHORT[dow(x.d)] + ' ' + br(x.d))}</span>
          <span class="hist-m">${x.antes ? 'antes do app' : x.total ? x.feitas + ' de ' + x.total : 'nada previsto'}${x.fechado ? ' · encerrado' : ''}</span>${linhaBar(x.pct)}</button>`).join('')
      : semanas.map((x) => `<button class="hist-l" data-a="irSemana" data-d="${x.ws}"><span class="hist-n">${x.ws === weekStart(t) ? 'Esta semana' : br(x.ws) + ' – ' + br(addDays(x.ws, 6))}</span>
          <span class="hist-m">${x.plannedCount ? x.doneCount + ' de ' + x.plannedCount : 'nada previsto'}</span>${linhaBar(x.plannedCount || x.pct ? x.pct : null)}</button>`).join('');
    return {
      html: `<div class="sheet-t">Histórico</div>
        <div class="hist-resumo">
          <div><b>${m7 === null ? '—' : m7 + '%'}</b><span>média dos últimos 7 dias</span></div>
          <div><b>${m28 === null ? '—' : m28 + '%'}</b><span>média de 4 semanas</span></div>
          <div><b>${semanas[0].pct}%</b><span>sucesso desta semana</span></div>
        </div>
        ${tabs([{ v: 'dias', label: 'Dias', on: st.aba === 'dias' }, { v: 'semanas', label: 'Semanas', on: st.aba === 'semanas' }, { v: 'fdias', label: 'Dias fechados', on: st.aba === 'fdias' }, { v: 'fsem', label: 'Semanas fechadas', on: st.aba === 'fsem' }], 'aba')}
        <div class="hist-lista">${corpo}</div>
        <div class="tiny mt8">${st.aba === 'fdias' ? 'Toque num dia encerrado para ver o que foi feito e para onde foi cada pendência.' : st.aba === 'fsem' ? 'Toque numa semana fechada para ver o que foi decidido com cada pendência.' : st.aba === 'dias' ? 'Clique num dia para abri-lo. Dias encerrados mostram o percentual do encerramento.' : 'O sucesso da semana conta as recorrentes e as tarefas com data na semana. Clique para abrir a semana.'}</div>`,
      on: {
        aba: (d) => { st.aba = d.v; renderSheet(); },
        irDia: (d) => { ui.dia = d.d; closeSheet(); refresh(); },
        irSemana: (d) => { ui.dia = d.d === weekStart(today()) ? today() : d.d; closeSheet(); refresh(); }
      }
    };
  });
}

// Reabrir o dia: tira o encerramento e traz de volta para o dia o que tinha sido remanejado (e ainda não foi feito)
function reabrirDia(D) {
  const f = (get().dias || {})[D];
  if (!f) return;
  update((st) => {
    for (const m of f.movidos || []) { const y = st.todos.find((z) => z.id === m.id); if (y && !y.done) { y.date = D; y.semana = ''; } }
    delete st.dias[D];
  });
  toast('Dia reaberto · conclua o que der e encerre de novo');
}

// ---------- Encerrar o dia ----------
function encerrarDia(D) {
  const t = today();
  const it = itensDoDia(D);
  const diarias = it.recs.filter((o) => o.r.kind === 'daily');
  const outras = it.total - it.feitas - diarias.filter((o) => !o.done).length;
  const pend = it.tarefas.filter((x) => !x.done).concat(it.atrasadas);
  const recPend = it.recs.filter((o) => !o.done);
  const amanha = addDays(D, 1);
  const semanaJanela = weekStart(amanha); // se o dia for domingo, a janela é a próxima semana
  const esc_ = {}; // id -> { op: 'hoje' | 'amanha' | 'data' | 'semana', data }
  for (const x of pend) esc_[x.id] = { op: 'amanha', data: addDays(D, 2) };
  // "Hoje" = a data real de hoje (quando você encerra um dia passado, a tarefa vem para hoje;
  // ao encerrar o próprio dia de hoje, ela continua hoje). Se hoje já é o "amanhã" do dia encerrado, não repete.
  const OPS_DIA = [...(t !== amanha ? [['hoje', 'Hoje (' + br(t) + ')']] : []), ['amanha', 'Amanhã (' + br(amanha) + ')'], ['data', 'Outra data'], ['semana', 'Janela da semana']];

  openSheet(() => ({
    html: `<div class="sheet-t">Encerrar ${D === t ? 'o dia' : br(D)}</div>
      <div class="dia-pct"><b style="color:${pctColor(it.pct ?? 100)}">${it.pct ?? 100}%</b><div><div>${it.feitas} de ${it.total} feitas</div><div class="small">${it.total - it.feitas ? (it.total - it.feitas) + ' ficaram pendentes' : 'Nada ficou pendente. Ótimo dia!'}</div></div></div>
      ${bar(it.pct ?? 100, pctColor(it.pct ?? 100), 6)}
      ${pend.length ? `<div class="lbl mt12">Para o que ficou pendente, qual o novo prazo?</div>
        <div class="row mb8" style="flex-wrap:wrap;gap:6px">${t !== amanha ? '<button class="pill" data-a="todas" data-v="hoje">Tudo para hoje</button>' : ''}<button class="pill" data-a="todas" data-v="amanha">Tudo para amanhã</button><button class="pill" data-a="todas" data-v="semana">Tudo para a janela da semana</button></div>
        ${pend.map((x) => { const e = esc_[x.id]; return `<div class="fim-it"><div class="fim-t">${esc(x.title)}${x.date && x.date < D ? `<span class="tl-m">atrasada desde ${br(x.date)}</span>` : ''}</div>
          <div class="chips">${OPS_DIA.map(([v, l]) => `<button class="chip ${e.op === v ? 'on' : ''}" data-a="op" data-id="${x.id}" data-v="${v}" aria-pressed="${e.op === v}">${l}</button>`).join('')}</div>
          ${e.op === 'data' ? `<input type="date" class="mt8" data-ch="data" data-id="${x.id}" value="${e.data}" min="${amanha}" aria-label="Novo prazo de ${esc(x.title)}">` : ''}</div>`; }).join('')}
        <div class="tiny">"Janela da semana" deixa a tarefa sem dia marcado, em Meu dia, para você remanejar durante a semana.</div>` : ''}
      ${recPend.length ? `<div class="tiny mt12">${recPend.length} recorrente${recPend.length > 1 ? 's' : ''} não feita${recPend.length > 1 ? 's' : ''} (${recPend.map((o) => esc(o.r.t)).join(', ')}) — elas voltam sozinhas na próxima vez.</div>` : ''}
      <div class="actions"><button class="btn" data-a="cancelar">Cancelar</button><button class="btn primary" data-a="confirmar">Encerrar o dia</button></div>`,
    on: {
      op: (d) => { esc_[d.id].op = d.v; renderSheet(); },
      data: (v, d) => { esc_[d.id].data = v; },
      todas: (d) => { for (const k of Object.keys(esc_)) esc_[k].op = d.v; renderSheet(); },
      cancelar: () => closeSheet(),
      confirmar: () => {
        const conta = { hoje: 0, amanha: 0, data: 0, semana: 0 };
        const movidos = [];
        // retrato do dia, para o histórico de fechamentos
        const itens = {
          feitas: it.tarefas.filter((x) => x.done).map((x) => x.title).concat(it.recs.filter((o) => o.done).map((o) => o.r.t)),
          pendentes: [],
          recPend: recPend.map((o) => o.r.t)
        };
        update((st) => {
          for (const x of pend) {
            const e = esc_[x.id];
            const y = st.todos.find((z) => z.id === x.id);
            if (!y) continue;
            conta[e.op]++;
            movidos.push({ id: x.id, de: x.date || '', deSemana: x.semana || '' });
            if (e.op === 'hoje') { y.date = t; y.semana = ''; }
            else if (e.op === 'amanha') { y.date = amanha; y.semana = ''; }
            else if (e.op === 'data') { y.date = e.data && e.data > D ? e.data : amanha; y.semana = ''; }
            else { y.date = ''; y.time = ''; y.semana = semanaJanela; }
            itens.pendentes.push({ t: x.title, op: e.op, data: y.date || y.semana });
          }
          st.dias = st.dias || {};
          st.dias[D] = { pct: it.pct, total: it.total, feitas: it.feitas, pend: pend.length, at: Date.now(), ...conta, movidos, itens };
        });
        closeSheet();
        toast('Dia encerrado · ' + (it.pct ?? 100) + '% feito');
        if (dow(D) === 6) setTimeout(() => fecharSemana(D), 350); // domingo: fecha também a semana
      }
    }
  }));
}

// ---------- Fechamento da semana (ao encerrar o domingo) ----------
// Pergunta o que fazer com o que ficou pendente na semana: tarefas (atrasadas ou da janela) e atividades recorrentes não feitas.
export function fecharSemana(D) {
  const ws = weekStart(D), we = addDays(ws, 6), seg = addDays(we, 1);
  const s = get();
  const stats = weekStats(ws);
  const recs = occurrences(ws, we).filter((o) => !o.done && o.r.kind !== 'daily');
  const tarefas = s.todos.filter((x) => !x.done && ((x.date && x.date <= we) || (!x.date && x.semana && x.semana <= ws))).sort(sortTodos);
  const escT = {}; for (const x of tarefas) escT[x.id] = { op: 'janela', data: addDays(seg, 1) };
  const escR = {}; for (const o of recs) escR[o.key] = 'nao';
  const OPS = [['janela', 'Janela da próxima semana'], ['segunda', 'Segunda (' + br(seg) + ')'], ['data', 'Outra data'], ['remover', 'Não fazer mais']];
  openSheet(() => ({
    html: `<div class="sheet-t">Fechamento da semana · ${br(ws)} a ${br(we)}</div>
      <div class="dia-pct"><b style="color:${pctColor(stats.pct)}">${stats.pct}%</b><div><div>Sucesso da semana</div><div class="small">${stats.doneCount} de ${stats.plannedCount} previstas · ${tarefas.length + recs.length ? (tarefas.length + recs.length) + ' pendência' + (tarefas.length + recs.length > 1 ? 's' : '') : 'nada pendente'}</div></div></div>
      ${bar(stats.pct, pctColor(stats.pct), 6)}
      ${tarefas.length ? `<div class="lbl mt12">Tarefas que ficaram pendentes — o que fazer com cada uma?</div>
        <div class="row mb8" style="flex-wrap:wrap;gap:6px"><button class="pill" data-a="todasT" data-v="janela">Tudo para a janela da próxima semana</button><button class="pill" data-a="todasT" data-v="segunda">Tudo para segunda</button></div>
        ${tarefas.map((x) => { const e = escT[x.id]; return `<div class="fim-it"><div class="fim-t">${esc(x.title)}<span class="tl-m">${x.date ? (x.date < we ? 'atrasada desde ' : 'para ') + br(x.date) : 'estava na janela da semana'}</span></div>
          <div class="chips">${OPS.map(([v, l]) => `<button class="chip ${e.op === v ? 'on' : ''} ${v === 'remover' ? 'danger' : ''}" data-a="opT" data-id="${x.id}" data-v="${v}" aria-pressed="${e.op === v}">${l}</button>`).join('')}</div>
          ${e.op === 'data' ? `<input type="date" class="mt8" data-ch="dataT" data-id="${x.id}" value="${e.data}" min="${seg}" aria-label="Nova data de ${esc(x.title)}">` : ''}</div>`; }).join('')}` : ''}
      ${recs.length ? `<div class="lbl mt12">Atividades da semana que não foram marcadas</div>
        ${recs.map((o) => `<div class="fim-it"><div class="fim-t">${esc(o.r.t)}<span class="tl-m">${o.r.kind === 'weekly' ? 'semanal' : 'mensal'} · era para ${DOW_SHORT[dow(o.due)]} ${br(o.due)}</span></div>
          <div class="chips">${[['nao', 'Ficou sem fazer'], ['feita', 'Foi feita (marcar agora)']].map(([v, l]) => `<button class="chip ${escR[o.key] === v ? 'on' : ''}" data-a="opR" data-k="${o.key}" data-v="${v}" aria-pressed="${escR[o.key] === v}">${l}</button>`).join('')}</div></div>`).join('')}
        <div class="tiny">As que ficaram sem fazer continuam registradas como atrasadas nesta semana; na próxima, voltam sozinhas.</div>` : ''}
      ${!tarefas.length && !recs.length ? '<div class="empty">Nada ficou pendente nesta semana. Ótima semana!</div>' : ''}
      <div class="actions"><button class="btn" data-a="depois">Decidir depois</button><button class="btn primary" data-a="ok">Fechar a semana</button></div>`,
    on: {
      opT: (d) => { escT[d.id].op = d.v; renderSheet(); },
      dataT: (v, d) => { escT[d.id].data = v; },
      todasT: (d) => { for (const k of Object.keys(escT)) escT[k].op = d.v; renderSheet(); },
      opR: (d) => { escR[d.k] = d.v; renderSheet(); },
      depois: () => { closeSheet(); toast('Dá para fechar a semana depois, no cartão do domingo'); },
      ok: () => {
        const conta = { janela: 0, segunda: 0, data: 0, remover: 0, feitas: 0 };
        const itens = { tarefas: [], recs: recs.map((o) => ({ t: o.r.t, op: escR[o.key] })) };
        update((st) => {
          for (const x of tarefas) {
            const e = escT[x.id]; const y = st.todos.find((z) => z.id === x.id); if (!y) continue;
            conta[e.op]++;
            itens.tarefas.push({ t: x.title, op: e.op, data: e.op === 'segunda' ? seg : e.op === 'data' ? (e.data && e.data >= seg ? e.data : seg) : '' });
            if (e.op === 'janela') { y.date = ''; y.time = ''; y.semana = seg; }
            else if (e.op === 'segunda') { y.date = seg; y.semana = ''; }
            else if (e.op === 'data') { y.date = e.data && e.data >= seg ? e.data : seg; y.semana = ''; }
            else { st.todos = st.todos.filter((z) => z.id !== x.id); removeLog(st, 'todo:' + x.id); }
          }
          for (const o of recs) {
            if (escR[o.key] !== 'feita') continue;
            conta.feitas++;
            st.recDone[o.key] = { date: today(), time: nowTime() };
            addLog(st, { id: 'rec:' + o.key, title: o.r.t, cat: o.r.cat, pts: o.r.pts, src: 'rec', due: o.due, kind: o.r.kind, recId: o.r.id, level: recLevel(o.r, o.due) });
          }
          st.semanas = st.semanas || {};
          st.semanas[ws] = { pct: stats.pct, prev: stats.plannedCount, feitasN: stats.doneCount, pend: tarefas.length + recs.length, at: Date.now(), ...conta, itens };
        });
        closeSheet();
        toast('Semana fechada · ' + stats.pct + '% de sucesso');
      }
    }
  }));
}