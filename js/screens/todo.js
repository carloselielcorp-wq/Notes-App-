// To Do: só a lista. "A fazer" (com o campo para adicionar) e "Feitas" (tarefas realizadas, por dia e por mês).
import { get, update, LOJAS } from '../store.js';
import { header, icon, refresh, tabs, comDesfazer, toast, toastAcao, destacar, openSheet, closeSheet, renderSheet, chips } from '../ui.js';
import { todoLevel, toggleTodo, removeLog } from '../logic.js';
import { PRIO } from '../ai.js';
import { today, br, esc, monthKey, addMonths, monthName, addDays, dow, DOW_SHORT, uid, weekStart, norm, janelas } from '../util.js';
import { openTask, quickTodo } from './tasksheet.js';

const ui = { view: 'pend', month: null, from: '', loja: '', q: '' };

export const sortTodos = (a, b) => PRIO[todoLevel(a)].rank - PRIO[todoLevel(b)].rank || (a.date || '9999').localeCompare(b.date || '9999');

// Uma linha da lista: caixa (com a cor da prioridade na borda), texto e data.
export function todoRow(x, t = today()) {
  const p = PRIO[todoLevel(x)];
  const semPassou = !x.done && !x.date && x.semana && x.semana < weekStart(t); // janela da semana que já passou
  const late = !x.done && ((x.date && x.date < t) || semPassou);
  const when = x.done ? br(x.doneAt) : semPassou ? 'Atrasada · semana de ' + br(x.semana) : !x.date && x.semana ? 'Na semana' : [x.date ? (x.date === t ? 'Hoje' : br(x.date)) : '', x.time || ''].filter(Boolean).join(' ');
  return `<div class="tl ${x.done ? 'done' : ''}" data-todo="${x.id}">
    <button class="tl-ck" data-a="toggle" data-id="${x.id}" style="--c:${p.color}" aria-pressed="${!!x.done}" aria-label="${x.done ? 'Desmarcar' : 'Concluir'} (prioridade ${esc(p.name.toLowerCase())})">${x.done ? icon('check', 12, 'stroke-width="3"') : ''}</button>
    <button class="tl-t" data-a="edit" data-id="${x.id}">${esc(x.title)}${x.loja && !Array.isArray(x.compras) ? `<span class="tl-loja">${icon('store', 11)} ${esc(x.loja)}</span>` : ''}${Array.isArray(x.compras) ? `<span class="tl-m">${esc((get().compras || []).filter((c) => x.compras.includes(c.id)).map((c) => c.item + (c.qtd ? ' (' + c.qtd + (c.un && c.un !== 'un' ? ' ' + c.un : '') + ')' : '')).join(' · ') || 'itens removidos')}</span>` : ''}</button>
    ${when ? `<span class="tl-d ${late ? 'late' : ''}">${esc(when)}</span>` : ''}
  </div>`;
}

// Menu do botão direito numa tarefa (usado no Início, no To Do e no Painel)
export function excluirTarefa(id) {
  const x = get().todos.find((y) => y.id === id);
  if (!x) return;
  comDesfazer('del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s2) => { s2.todos = s2.todos.filter((y) => y.id !== id); removeLog(s2, 'todo:' + id); }), 'Tarefa excluída · ' + x.title);
}
const moverData = (id, d, msg) => { update((s2) => { const y = s2.todos.find((z) => z.id === id); if (y) { y.date = d; y.semana = ''; if (!d) y.time = ''; } }); toast(msg); };
// Novo prazo: escolhe uma janela (esta semana, próxima, mês, próximo mês) ou uma data
export function novoPrazo(id) {
  const x = get().todos.find((y) => y.id === id);
  if (!x) return;
  const t = today();
  const st = { data: x.date && x.date > t ? x.date : addDays(t, 1) };
  const ops = [[addDays(t, 1), 'Amanhã (' + br(addDays(t, 1)) + ')'], ...janelas(t).map(([, l, d]) => [d, l])];
  openSheet(() => ({
    html: `<div class="sheet-t">Novo prazo</div>
      <div class="small mb8"><b>${esc(x.title)}</b>${x.date ? ' · prazo atual ' + br(x.date) : ' · sem prazo'}</div>
      <div class="field">${chips(ops.map(([v, l]) => ({ v, label: l, on: st.data === v })), 'jan')}</div>
      <div class="field"><label for="np-d">Ou escolha a data</label><input id="np-d" type="date" data-ch="data" value="${esc(st.data)}" min="${t}" style="width:180px"></div>
      <div class="actions"><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="ok">Mudar para ${br(st.data)}</button></div>`,
    on: {
      jan: (d) => { st.data = d.v; renderSheet(); },
      data: (v) => { if (v) { st.data = v; renderSheet(); } },
      fechar: () => closeSheet(),
      ok: () => { closeSheet(); moverData(id, st.data, 'Novo prazo · ' + br(st.data)); }
    }
  }));
}
function mudarPrioridade(id, p) {
  update((s2) => { const t = s2.todos.find((y) => y.id === id); if (t) { t.p = p; if (p && p !== 'urgente') t.urgent = false; } });
  toast(p ? 'Prioridade: ' + PRIO[p].name : 'A IA decide a prioridade');
}
export function menuTarefa(alvo) {
  const row = alvo.closest('[data-todo]');
  if (!row) return null;
  const id = row.dataset.todo;
  const x = get().todos.find((y) => y.id === id);
  if (!x) return null;
  const t = today();
  return [
    { label: 'Abrir / editar', icone: 'pencil', fn: () => openTask(id) },
    { label: x.done ? 'Desmarcar (volta para a lista)' : 'Concluir', icone: 'check', fn: () => toggleTodo(id) },
    ...(x.done ? [] : ['-',
      { titulo: 'Prioridade', cores: [
        ...Object.entries(PRIO).map(([k, v]) => ({ cor: v.color, label: v.name, on: todoLevel(x) === k, fn: () => mudarPrioridade(id, k) })),
        ...(x.p ? [{ texto: 'IA', label: 'Deixar a IA decidir', fn: () => mudarPrioridade(id, null) }] : [])] },
      '-',
      { label: 'Fazer hoje', icone: 'sun', fn: () => moverData(id, t, 'Para hoje') },
      { label: 'Fazer amanhã', icone: 'next', fn: () => moverData(id, addDays(t, 1), 'Para amanhã') },
      { label: 'Novo prazo…', icone: 'clock', fn: () => novoPrazo(id) },
      { label: 'Tirar a data', icone: 'cal', fn: () => moverData(id, '', 'Sem data') }]),
    { label: 'Duplicar', icone: 'plus', fn: () => { update((s2) => { s2.todos.push({ ...x, id: uid(), done: false, doneAt: '', createdAt: t }); }); toast('Tarefa duplicada'); } },
    '-',
    { label: 'Excluir', icone: 'trash', perigo: true, fn: () => excluirTarefa(id) }
  ];
}

export const addRow = (ph = 'Nova tarefa') => `<label class="tl tl-add">${icon('plus', 16)}<input id="todo-new" data-enter="add" placeholder="${esc(ph)}" autocomplete="off" maxlength="160" aria-label="Nova tarefa"></label>`;

export function addTodo(v) {
  if (!String(v || '').trim()) return;
  const antes = new Set(get().todos.map((x) => x.id));
  quickTodo(v);
  const novo = get().todos.find((x) => !antes.has(x.id));
  setTimeout(() => document.getElementById('todo-new')?.focus({ preventScroll: true }), 30);
  if (novo) { toastAcao('Tarefa criada' + (novo.loja ? ' · ' + novo.loja : ''), 'Editar', () => openTask(novo.id)); destacar('[data-todo="' + novo.id + '"]'); }
}

// Nome do dia nas tarefas feitas: Hoje, Ontem ou "Qua · 03/12"
const diaNome = (d, t) => (d === t ? 'Hoje' : d === addDays(t, -1) ? 'Ontem' : DOW_SHORT[dow(d)] + ' · ' + br(d));

// params[0] === 'feitas' abre direto as tarefas realizadas (link do Início)
export function render(params = []) {
  const s = get();
  const t = today();
  if (params[0] === 'feitas' && ui.from !== 'link') { ui.view = 'feitas'; ui.from = 'link'; }
  if (params[0] !== 'feitas') ui.from = '';
  ui.month = ui.month || monthKey(t);
  const pendTodas = s.todos.filter((x) => !x.done).sort(sortTodos);
  // filtro por loja e busca por palavras
  const palavras = norm(ui.q || '').split(/\s+/).filter(Boolean);
  const passa = (x) => (!ui.loja || (ui.loja === '-' ? !x.loja : x.loja === ui.loja)) && palavras.every((w) => norm(x.title + ' ' + (x.loja || '')).includes(w));
  const pend = pendTodas.filter(passa);
  const nLoja = (v) => pendTodas.filter((x) => (v === '-' ? !x.loja : x.loja === v)).length;
  const filtros = `<div class="td-filtro"><div class="seg" role="group" aria-label="Filtrar por loja">${[['', 'Todas · ' + pendTodas.length], ...LOJAS.map((l) => [l, l + ' · ' + nLoja(l)]), ['-', 'Sem loja · ' + nLoja('-')]].map(([v, l]) => `<button class="${(ui.loja || '') === v ? 'on' : ''}" data-a="fLoja" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>
    <label class="td-busca">${icon('search', 14)}<input id="todo-q" data-in="busca" value="${esc(ui.q || '')}" placeholder="Procurar tarefa" autocomplete="off" aria-label="Procurar tarefa"></label></div>`;
  const feitasMes = s.todos.filter((x) => x.done && monthKey(x.doneAt || t) === ui.month).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  const feitasTotal = s.todos.filter((x) => x.done).length;

  // tarefas feitas agrupadas por dia
  const dias = [];
  for (const x of feitasMes) { const d = x.doneAt || t; let g = dias.find((y) => y.d === d); if (!g) dias.push(g = { d, itens: [] }); g.itens.push(x); }

  const seg = tabs([{ v: 'pend', label: 'A fazer · ' + pendTodas.length, on: ui.view !== 'feitas' }, { v: 'feitas', label: 'Feitas · ' + feitasTotal, on: ui.view === 'feitas' }], 'view');

  const corpo = ui.view !== 'feitas'
    ? `<section class="card">${filtros}<div class="tlist">
        ${addRow('Nova tarefa · ex.: pagar boleto amanhã às 15h')}
        ${pend.map((x) => todoRow(x, t)).join('') || `<div class="empty">${pendTodas.length ? 'Nenhuma tarefa com esse filtro.' : 'Nenhuma tarefa pendente.'}</div>`}
      </div></section>`
    : `<div class="mes-nav">
        <button class="ibtn" data-a="mPrev" aria-label="Mês anterior">${icon('back', 18)}</button>
        <div class="mes-t"><b>${monthName(ui.month)} ${ui.month.slice(0, 4)}</b><span>${feitasMes.length} ${feitasMes.length === 1 ? 'tarefa feita' : 'tarefas feitas'}</span></div>
        <button class="ibtn" data-a="mNext" aria-label="Próximo mês" ${ui.month >= monthKey(t) ? 'disabled style="opacity:.3"' : ''}>${icon('next', 18)}</button>
      </div>
      ${dias.length ? dias.map((g) => `<section class="card">
          <div class="card-h"><span class="t">${diaNome(g.d, t)}</span><span class="cnt">${g.itens.length}</span></div>
          <div class="tlist">${g.itens.map((x) => todoRow(x, t)).join('')}</div></section>`).join('')
        : '<section class="card"><div class="empty">Nenhuma tarefa feita neste mês.</div></section>'}
      <div class="tiny">Clique na caixa para desmarcar (volta para "A fazer").</div>`;

  return {
    html: `${header('To Do', ui.view === 'feitas' ? 'Tarefas realizadas' : pendTodas.length ? pendTodas.length + (pendTodas.length === 1 ? ' pendente' : ' pendentes') : 'Tudo em dia')}
      ${seg}${corpo}`,
    on: {
      add: (v) => addTodo(v),
      toggle: (d) => toggleTodo(d.id),
      edit: (d) => openTask(d.id),
      menu: menuTarefa,
      view: (d) => { ui.view = d.v; refresh(); },
      fLoja: (d) => { ui.loja = d.v; refresh(); },
      busca: (v) => { ui.q = v; refresh(); const i = document.getElementById('todo-q'); if (i) { i.focus(); i.selectionStart = i.selectionEnd = i.value.length; } },
      mPrev: () => { ui.month = addMonths(ui.month, -1); refresh(); },
      mNext: () => { if (ui.month < monthKey(today())) { ui.month = addMonths(ui.month, 1); refresh(); } }
    }
  };
}
