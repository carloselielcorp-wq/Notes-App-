import { get } from '../store.js';
import { refresh, icon, bar, tabs, openSheet, closeSheet, pctColor } from '../ui.js';
import { weekStats, toggleTodo, currentRecurring, toggleRec, recLevel, fbPending, maintStatus, dayAlerts } from '../logic.js';
import { PRIO } from '../ai.js';
import { today, weekStart, longDate, br, esc, fmtNum, DOW_FULL } from '../util.js';
import { openTask } from './tasksheet.js';
import { todoRow, addRow, addTodo, sortTodos, menuTarefa } from './todo.js';

const ui = { rec: 'daily' };

export function latestInd(name) {
  const ind = get().inds.find((i) => i.name === name);
  if (!ind) return null;
  const months = new Set();
  Object.values(ind.v).forEach((m) => Object.keys(m).forEach((k) => { if (m[k] !== null && m[k] !== '') months.add(k); }));
  const last = [...months].sort().pop();
  if (!last) return { ind, val: null };
  const vals = Object.values(ind.v).map((m) => m[last]).filter((v) => v !== null && v !== '' && v !== undefined).map(Number);
  const val = vals.reduce((a, b) => a + b, 0) / vals.length;
  return { ind, val, month: last, ok: ind.up ? val >= ind.meta : val <= ind.meta };
}

function recMeta(o) {
  const r = o.r;
  if (r.kind === 'daily') return r.time || '';
  if (r.kind === 'weekly') return (o.due < today() ? 'Atrasada · ' : '') + DOW_FULL[r.wday] + (r.time ? ' · ' + r.time.toLowerCase() : '');
  return (o.due < today() ? 'Atrasada · ' : '') + 'Dia ' + br(o.due) + (r.time ? ' · ' + r.time.toLowerCase() : '');
}

export function render() {
  const s = get();
  const t = today();
  const ws = weekStats(weekStart(t));
  const alerts = dayAlerts();

  // KPIs
  const cmv = latestInd('CMV'), nps = latestInd('NPS');
  const fbp = fbPending();
  const late = s.maint.filter((m) => maintStatus(m) === 'late').length;
  const kpi = (label, val, meta, color, href) => `<a class="kpi" href="${href}"><div class="l">${label}</div><div class="v" style="color:${color}">${val}</div><div class="m">${meta}</div></a>`;
  const indK = (x, unit) => x && x.val !== null ? [fmtNum(x.val) + unit, 'meta ' + (x.ind.up ? '≥' : '≤') + fmtNum(x.ind.meta) + unit, x.ok ? '#2DB36A' : '#FF8A3D'] : ['—', 'preencher', '#9AA0AA'];
  const [cv, cm, cc] = indK(cmv, '%');
  const [nv, nm, nc] = indK(nps, '');

  // To Do: só a lista (as tarefas marcadas para o Início)
  const pend = s.todos.filter((x) => x.home && !x.done).sort(sortTodos);
  const doneToday = s.todos.filter((x) => x.done && x.doneAt === t).length;
  const rows = pend.map((x) => todoRow(x, t)).join('');

  // Recorrentes
  const recAll = currentRecurring(ui.rec).sort((a, b) => a.due.localeCompare(b.due));
  const recPend = recAll.filter((o) => !o.done);
  const recRows = recPend.map((o) => `<div class="tl">
      <button class="tl-ck" data-a="rec" data-k="${o.key}" style="--c:${PRIO[recLevel(o.r, o.due)].color}" aria-label="Concluir"></button>
      <span class="tl-t">${esc(o.r.t)}</span>${recMeta(o) ? `<span class="tl-d ${o.due < t ? 'late' : ''}">${esc(recMeta(o))}</span>` : ''}</div>`).join('');
  const recCount = (k) => currentRecurring(k).filter((o) => !o.done).length;

  return {
    html: `
      <header class="top"><button class="ibtn" data-a="openMenu" aria-label="Abrir menu">${icon('menu')}</button>
        <div class="grow"><div class="h1">Painel</div><div class="sub">${longDate(t)}</div></div>
      </header>
      <a class="success" href="#/semanas"><span>Sucesso da semana</span><span class="grow">${bar(ws.pct, pctColor(ws.pct), 4)}</span><b>${ws.pct}%</b></a>
      ${new Date().getHours() >= 17 && !(s.dias || {})[t] ? `<a class="card dia-aviso" href="#/inicio">${icon('flag', 18)}<span class="grow"><b>Hora de encerrar o dia</b><span class="small"> · veja o percentual e remaneje o que ficou pendente</span></span>${icon('next', 16)}</a>` : ''}
      <div class="kpis">
        ${kpi('CMV', cv, cm, cc, '#/indicadores/CMV')}
        ${kpi('NPS', nv, nm, nc, '#/indicadores/NPS')}
        ${kpi('Feedbacks', fbp ? fbp : icon('check', 18), fbp ? 'pendentes' : 'tudo ok', fbp ? 'var(--text)' : '#2DB36A', '#/feedbacks')}
        ${kpi('Manut.', late ? late : icon('check', 18), late ? 'atrasadas' : 'em dia', late ? '#FF8A3D' : '#2DB36A', '#/manutencao')}
      </div>

      <div class="cols">
      <section class="card">
        <div class="card-h"><a class="t" href="#/todo">To Do</a><a class="small" href="#/todo/feitas" title="Ver tarefas realizadas">${doneToday ? doneToday + (doneToday === 1 ? ' feita hoje' : ' feitas hoje') : 'Ver feitas'} ${icon('next', 12)}</a></div>
        <div class="tlist">${addRow()}${rows || '<div class="empty">Nada pendente.</div>'}</div>
      </section>

      <section class="card">
        <div class="card-h"><span class="t">Recorrentes</span><a class="small" href="#/tarefas">Configurar</a></div>
        ${tabs([['daily', 'Diárias'], ['weekly', 'Semanais'], ['monthly', 'Mensais']].map(([v, l]) => { const n = recCount(v); return { v, label: l + (n ? ' · ' + n : ' ✓'), on: ui.rec === v, ok: !n }; }), 'recTab')}
        <div>${recRows || `<div class="empty green">${icon('check', 16)} Tudo feito ${ui.rec === 'daily' ? 'hoje' : ui.rec === 'weekly' ? 'nesta semana' : 'neste mês'}</div>`}</div>
      </section>
      </div>`,
    on: {
      recTab: (d) => { ui.rec = d.v; rerender(); },
      toggle: (d) => toggleTodo(d.id),
      edit: (d) => openTask(d.id),
      menu: menuTarefa,
      add: (v) => addTodo(v),
      rec: (d) => { const o = currentRecurring(ui.rec).find((x) => x.key === d.k); if (o) toggleRec(o.r, o.due); },
      bell: () => openSheet(() => {
        const list2 = dayAlerts();
        return {
          html: `<div class="sheet-t">Avisos</div>${list2.length ? list2.map((a) => `<div class="item"><span class="dot" style="background:${PRIO[a.level].color}"></span><div class="main"><div class="ttl">${esc(a.title)}</div><div class="meta">${esc(a.sub)}</div></div></div>`).join('') : '<div class="empty">Nenhum aviso agora.</div>'}
            <div class="actions"><button class="btn" data-a="close">Fechar</button></div>`,
          on: { close: () => closeSheet() }
        };
      })
    }
  };
}

const rerender = refresh;
const saud = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
