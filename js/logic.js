// Regras do app: recorrências, conclusão, pontos, semana, níveis e contadores.
import { get, update } from './store.js';
import { comDesfazer } from './ui.js';
import { aiPriority, aiPoints, catOf } from './ai.js';
import { today, nowTime, addDays, weekStart, dow, monthKey, monthLen, addMonths, diffDays, parse, iso, uid } from './util.js';

// ---------- To Do ----------
export const todoLevel = (t) => t.p || (t.urgent ? 'urgente' : aiPriority(t.title, t.date));
export const todoPts = (t) => t.pts || aiPoints(t.title, todoLevel(t));

export function addLog(s, e) {
  s.log = s.log.filter((x) => x.id !== e.id);
  s.log.push({ date: today(), time: nowTime(), ...e });
}
export function removeLog(s, id) { s.log = s.log.filter((x) => x.id !== id); }

export function toggleTodo(id, agora = false) {
  const t0 = get().todos.find((x) => x.id === id);
  if (!t0) return;
  // concluir: anima e espera alguns segundos (dá para desfazer); desmarcar vale na hora
  if (!t0.done && !agora) { comDesfazer('todo:' + id, `[data-a="toggle"][data-id="${id}"]`, 'concluir', () => toggleTodo(id, true), 'Tarefa concluída'); return; }
  update((s) => {
    const t = s.todos.find((x) => x.id === id);
    if (!t) return;
    t.done = !t.done;
    ligadosAoTodo(s, t);
    if (t.done) {
      t.doneAt = today();
      t.pts = aiPoints(t.title, todoLevel(t));
      addLog(s, { id: 'todo:' + t.id, title: t.title, cat: t.cat, pts: t.pts, src: 'todo', due: t.date || '', level: todoLevel(t) });
    } else {
      t.doneAt = '';
      removeLog(s, 'todo:' + t.id);
    }
  });
}

// Tarefas ligadas a outras partes do app:
//  - carrinho de compras (t.compras = ids): concluir a tarefa = itens comprados (Recebido); desmarcar = voltam para A comprar
//  - pergunta da equipe (t.perguntaId): concluir = respondida
function ligadosAoTodo(s, t) {
  if (Array.isArray(t.compras)) for (const c of (s.compras || []).filter((x) => t.compras.includes(x.id))) {
    if (t.done && c.status !== 'recebido') { c.status = 'recebido'; c.recebidoEm = today(); c.peloCarrinho = true; }
    else if (!t.done && c.peloCarrinho) { c.status = 'comprar'; c.recebidoEm = ''; c.peloCarrinho = false; }
  }
  if (t.perguntaId) { const q = (s.perguntas || []).find((x) => x.id === t.perguntaId); if (q) { q.status = t.done ? 'respondida' : 'aberta'; q.respondidaEm = t.done ? today() : ''; } }
}

// ---------- Recorrentes ----------
export function monthlyDue(r, mk) {
  const len = monthLen(mk);
  if (r.mday === 'last') return mk + '-' + String(len).padStart(2, '0');
  if (r.mday === 'lastfri') {
    for (let d = len; d > len - 7; d--) { const s = mk + '-' + String(d).padStart(2, '0'); if (dow(s) === 4) return s; }
  }
  const n = Math.min(len, Math.max(1, parseInt(r.mday, 10) || 1));
  return mk + '-' + String(n).padStart(2, '0');
}

// Dia da semana em que a semanal vence. Sem dia específico (r.flex): vale a semana toda, até domingo.
export const diaSemanal = (r) => (r.flex ? 6 : Number(r.wday) || 0);
// Trocou o dia da semanal: o que já foi marcado acompanha, dentro da mesma semana.
export function remarcarSemanal(s, id, novo) {
  const nova = (due) => addDays(weekStart(due), novo);
  for (const m of [s.recDone, s.recEst || {}]) {
    for (const k of Object.keys(m).filter((x) => x.startsWith(id + '|'))) {
      const nk = id + '|' + nova(k.slice(id.length + 1));
      if (nk !== k) { const v = m[k]; delete m[k]; m[nk] = v; }
    }
  }
  for (const l of s.log) if (l.src === 'rec' && l.recId === id && l.due) { l.due = nova(l.due); l.id = 'rec:' + id + '|' + l.due; }
}

// Todas as ocorrências entre a e b (inclusive). Dia de folga não é ocorrência: não pende, não avisa e não conta
// (só o painel de rotinas pede para ver, com comFolga).
export function occurrences(a, b, filterKind, comFolga = false) {
  const s = get();
  const out = [];
  for (const r of s.recurring) {
    if (!r.on || (filterKind && r.kind !== filterKind)) continue;
    if (r.kind === 'daily') {
      for (let d = a; d <= b; d = addDays(d, 1)) if (r.days[dow(d)]) out.push(occ(r, d));
    } else if (r.kind === 'weekly') {
      for (let w = weekStart(a); w <= b; w = addDays(w, 7)) { const d = addDays(w, diaSemanal(r)); if (d >= a && d <= b) out.push(occ(r, d)); }
    } else {
      for (let mk = monthKey(a); mk <= monthKey(b); mk = addMonths(mk, 1)) { const d = monthlyDue(r, mk); if (d >= a && d <= b) out.push(occ(r, d)); }
    }
  }
  return comFolga ? out : out.filter((o) => o.est !== 'folga');
}
function occ(r, due) {
  const key = r.id + '|' + due;
  const done = get().recDone[key];
  return { r, due, key, done: !!done, est: done ? 'feito' : (get().recEst || {})[key] || '', doneAt: done ? done.date : '', doneTime: done ? done.time : '' };
}

export function toggleRec(r, due, agora = false) {
  const k = r.id + '|' + due;
  if (!get().recDone[k] && !agora) { comDesfazer('rec:' + k, `[data-k="${k}"]`, 'concluir', () => toggleRec(r, due, true), 'Atividade concluída'); return; }
  update((s) => {
    const key = r.id + '|' + due;
    if (s.recEst) delete s.recEst[key];
    if (s.recDone[key]) { delete s.recDone[key]; removeLog(s, 'rec:' + key); }
    else {
      s.recDone[key] = { date: today(), time: nowTime() };
      addLog(s, { id: 'rec:' + key, title: r.t, cat: r.cat, pts: r.pts, src: 'rec', due, kind: r.kind, recId: r.id, level: recLevel(r, due) });
    }
  });
}

export const recLevel = (r, due) => aiPriority(r.t, due, (r.imp ? 'prazo ' : '') + (r.time || ''));

// Ocorrência "da vez" para as abas do Início.
export function currentRecurring(kind) {
  const t = today();
  if (kind === 'daily') return occurrences(t, t, 'daily');
  if (kind === 'weekly') return occurrences(weekStart(t), addDays(weekStart(t), 6), 'weekly');
  const mk = monthKey(t);
  return occurrences(mk + '-01', mk + '-' + String(monthLen(mk)).padStart(2, '0'), 'monthly');
}

// ---------- Semana ----------
export function weekStats(ws) {
  const s = get();
  const we = addDays(ws, 6);
  const planned = [];
  const since = s.createdAt || ws;
  for (const o of occurrences(ws, we)) if (o.due >= since) planned.push({ id: 'rec:' + o.key, title: o.r.t, cat: o.r.cat, pts: o.r.pts, done: o.done });
  for (const t of s.todos) if (t.date && t.date >= ws && t.date <= we) planned.push({ id: 'todo:' + t.id, title: t.title, cat: t.cat, pts: todoPts(t), done: t.done });
  const plannedIds = new Set(planned.map((p) => p.id));
  const plannedPts = planned.reduce((a, p) => a + p.pts, 0);
  const earnedPlanned = planned.filter((p) => p.done).reduce((a, p) => a + p.pts, 0);
  const inWeek = s.log.filter((l) => l.date >= ws && l.date <= we && (l.src === 'todo' || l.src === 'rec'));
  const bonus = inWeek.filter((l) => !plannedIds.has(l.id)).reduce((a, l) => a + l.pts, 0);
  const pct = plannedPts ? Math.min(100, Math.round(((earnedPlanned + bonus) / plannedPts) * 100)) : (bonus ? 100 : 0);
  const byCat = {};
  for (const p of planned) { byCat[p.cat] = byCat[p.cat] || { done: 0, tot: 0 }; byCat[p.cat].tot++; if (p.done) byCat[p.cat].done++; }
  const doneList = s.log.filter((l) => l.date >= ws && l.date <= we && l.src !== 'bonus');
  return { pct, plannedCount: planned.length, doneCount: planned.filter((p) => p.done).length, byCat, doneList, plannedPts };
}

// ---------- Pessoas, equipe, manutenção ----------
export const fbKey = (pid) => monthKey(today()) + '|' + pid;
// Elegível para feedback? Não elegível (marcado por você) ou em experiência (90 dias da admissão) não conta.
export function statusEquipe(p) {
  if (p.eleg === 'nao') return { k: 'nao', txt: 'Não elegível' + (p.motivoEleg ? ' · ' + p.motivoEleg : '') };
  if (p.adm) { const ate = addDays(p.adm, 89); if (today() <= ate) return { k: 'exp', ate, txt: 'Em experiência até ' + ate.slice(8) + '/' + ate.slice(5, 7) }; }
  return { k: 'eleg', txt: 'Elegível' };
}
export const elegivel = (p) => statusEquipe(p).k === 'eleg';
export function fbPending(loja) {
  const s = get();
  const lojas = loja ? [loja] : Object.keys(s.team);
  let n = 0;
  for (const l of lojas) for (const p of s.team[l]) if (elegivel(p) && !s.fb[fbKey(p.id)]) n++;
  return n;
}
export const peoplePending = (types) => get().people.filter((p) => types.includes(p.type) && !p.done).length;

export function maintStatus(m) {
  if (m.state === 'done') return 'done';
  if (m.state === 'wait') return 'wait';
  const n = diffDays(m.due, today());
  return n < 0 ? 'late' : n <= 7 ? 'soon' : 'ok';
}
// Extintores: o prazo controlado é a recarga, que vale 1 ano. "Vence em breve" = até 30 dias.
export function extStatus(e) {
  const t = today();
  const prazos = [['Recarga', e.recarga]].filter(([, d]) => d);
  if (!prazos.length) return { k: 'sem', what: 'Sem prazo', due: '', n: null };
  const [what, due] = prazos[0];
  const n = diffDays(due, t);
  return { k: n < 0 ? 'late' : n <= 30 ? 'soon' : 'ok', what, due, n };
}
// Documentos vencidos ou vencendo em até 30 dias
export const docsPendentes = () => (get().docs || []).filter((d) => d.validade && diffDays(d.validade, today()) <= 30).length;
export const extPendentes = () => (get().extintores || []).filter((e) => ['late', 'soon'].includes(extStatus(e).k)).length;

export const maintLate = () => get().maint.filter((m) => maintStatus(m) === 'late').length;

export function indsToFill() {
  const s = get();
  const mk = monthKey(today());
  let n = 0;
  for (const ind of s.inds) for (const l of Object.keys(ind.v)) if (ind.v[l][mk] === undefined || ind.v[l][mk] === null || ind.v[l][mk] === '') n++;
  return n;
}

// ---------- Avisos do dia ----------
export function dayAlerts() {
  const s = get();
  const t = today();
  const out = [];
  // avisos que você marcou ("Me avisar amanhã") vêm primeiro
  for (const a of s.avisos || []) if (!a.feito && a.dia <= t) out.push({ title: a.t, sub: '🔔 Você marcou' + (a.origem ? ' · ' + a.origem : ''), level: 'alta', aviso: a.id, rota: a.rota });
  for (const o of occurrences(t, addDays(t, 2))) {
    if (o.done || o.est || !o.r.imp || (o.r.kind === 'daily' && o.due !== t)) continue;
    out.push({ title: o.r.t, sub: o.due === t ? 'Hoje' + (o.r.time ? ' · ' + o.r.time.toLowerCase() : '') : 'Até ' + o.due.slice(8, 10) + '/' + o.due.slice(5, 7), level: o.due === t ? 'urgente' : 'alta' });
  }
  for (const td of s.todos) {
    if (td.done) continue;
    const lv = todoLevel(td);
    if (lv === 'urgente' || (td.date && td.date <= addDays(t, 1))) out.push({ title: td.title, sub: td.date ? (td.date < t ? 'Atrasada' : td.date === t ? 'Hoje' + (td.time ? ' · ' + td.time : '') : 'Amanhã') : 'Urgente', level: lv });
  }
  for (const p of s.people) {
    if (p.done) continue;
    const n = diffDays(p.due, t);
    if (n <= 2) out.push({ title: (p.type === 'pass' ? 'Passaporte' : 'APE ' + (p.type === 'ape35' ? '35' : '85') + ' dias') + ' · ' + p.name, sub: n < 0 ? 'Atrasada' : n === 0 ? 'Vence hoje' : 'Vence em ' + n + ' dia' + (n > 1 ? 's' : ''), level: n <= 0 ? 'urgente' : 'alta' });
  }
  for (const m of s.maint) {
    const st = maintStatus(m);
    if (st === 'late') out.push({ title: 'Manutenção · ' + m.title, sub: 'Atrasada · ' + m.loja, level: 'alta' });
  }
  for (const e of s.extintores || []) {
    const st = extStatus(e);
    if (st.n !== null && st.n <= 15) out.push({ title: 'Extintor · ' + e.local + ' (' + e.loja + ')', sub: st.what + (st.n < 0 ? ' vencida' : st.n === 0 ? ' vence hoje' : ' vence em ' + st.n + ' dia' + (st.n > 1 ? 's' : '')), level: st.n <= 0 ? 'urgente' : 'alta' });
  }
  for (const d of s.docs || []) {
    if (!d.validade) continue;
    const n = diffDays(d.validade, t);
    if (n <= 15) out.push({ title: 'Documento · ' + d.name, sub: n < 0 ? 'Vencido' : n === 0 ? 'Vence hoje' : 'Vence em ' + n + ' dias', level: n <= 3 ? 'urgente' : 'alta' });
  }
  const order = { urgente: 0, alta: 1, media: 2, baixa: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]).slice(0, 8);
}

export function yesterdaySummary() {
  const y = addDays(today(), -1);
  if (y < (get().createdAt || today())) return { done: 0, tot: 0 };
  const occ = occurrences(y, y, 'daily');
  return { done: occ.filter((o) => o.done).length, tot: occ.length };
}

// ---------- XP, níveis ----------
export const CUM = [0, 100, 250, 500, 900, 1450, 2150, 3000, 4000, 5200, 6600, 8200, 10000, 12100, 14500, 17200, 20200, 23600, 27400, 31600];
export const RANKS = ['Supervisor Iniciante', 'Supervisor', 'Supervisor Sênior', 'Gestor de Operações', 'Mestre da Gestão'];
export const xpTotal = () => get().log.reduce((a, l) => a + (l.pts || 0), 0);

export function levelInfo(LEVELS) {
  const s = get();
  const xp = xpTotal();
  let lvl = 1;
  while (lvl < 20 && xp >= CUM[lvl]) {
    const checks = s.levelChecks[lvl] || {};
    const need = LEVELS[lvl - 1].acts.length + LEVELS[lvl - 1].vacts.length;
    const got = Object.values(checks).filter(Boolean).length;
    if (got < need) break;
    lvl++;
  }
  const lo = CUM[lvl - 1], hi = lvl < 20 ? CUM[lvl] : CUM[19];
  return { xp, lvl, inLevel: xp - lo, span: hi - lo, toNext: Math.max(0, hi - xp), rank: RANKS[Math.floor((lvl - 1) / 4)] + ' ' + ['I', 'II', 'III', 'IV'][(lvl - 1) % 4], xpReady: xp >= hi };
}

// ---------- Estatísticas para emblemas e missões ----------
let statsCache = null, statsKey = '';
export function stats() {
  const s = get();
  const key = s.log.length + '|' + Object.keys(s.recDone).length + '|' + JSON.stringify(s.recEst || {}).length + '|' + Object.keys(s.fb).length + '|' + today() + '|' + JSON.stringify(s.inds).length + '|' + s.maint.length + '|' + s.docsRenewed + '|' + Object.keys(s.missionsDone).length + '|' + s.agenda.length;
  if (statsCache && key === statsKey) return statsCache;
  const log = s.log;
  const work = log.filter((l) => l.src === 'todo' || l.src === 'rec');
  const recOn = (rx, extra) => work.filter((l) => l.src === 'rec' && rx.test(l.title.toLowerCase()) && (!l.due || l.date <= l.due) && (!extra || extra(l))).length;
  const st = {
    doneTotal: work.length,
    cat: {},
    highDone: work.filter((l) => l.level === 'urgente' || l.level === 'alta').length,
    onTime: work.filter((l) => l.due && l.date <= l.due).length,
    fbGiven: Object.keys(s.fb).length,
    maintOnTime: s.maint.filter((m) => m.state === 'done' && m.doneAt <= (m.newDue || m.due)).length,
    escalaOnTime: recOn(/escala/), importaOnTime: recOn(/importa/), emissaoOnTime: recOn(/emiss/), cmvOnTime: recOn(/cmv/),
    limpezaOnTime: recOn(/limpeza/), conecta: recOn(/conecta/), inventarioOnTime: recOn(/invent/),
    pcpEarly: recOn(/pcp/, (l) => l.date === l.due && (l.time || '99') <= '10:00'),
    docsRenewed: s.docsRenewed || 0,
    agendaPast: s.agenda.filter((e) => e.date < today()).length,
    points: xpTotal(),
    chests: Object.keys(s.missionsDone).filter((k) => k.startsWith('chest|')).length,
    indMeta: {},
    fbFullMonths: 0,
    weeks80: 0, weeks100: 0, streak: 0, early: 0
  };
  for (const l of work) st.cat[l.cat] = (st.cat[l.cat] || 0) + 1;
  for (const ind of s.inds) {
    let n = 0;
    for (const l of Object.keys(ind.v)) for (const v of Object.values(ind.v[l])) {
      if (v === null || v === '' || v === undefined) continue;
      if (ind.up ? Number(v) >= ind.meta : Number(v) <= ind.meta) n++;
    }
    st.indMeta[ind.name] = n;
  }
  const people = Object.values(s.team).flat();
  if (people.length) {
    const months = new Set(Object.keys(s.fb).map((k) => k.split('|')[0]));
    for (const mk of months) if (people.every((p) => s.fb[mk + '|' + p.id])) st.fbFullMonths++;
  }
  const start = weekStart(s.createdAt || today());
  for (let w = start; w < weekStart(today()); w = addDays(w, 7)) {
    const ws = weekStats(w);
    if (ws.plannedCount && ws.pct >= 80) st.weeks80++;
    if (ws.plannedCount && ws.pct >= 100) st.weeks100++;
  }
  let run = 0, best = 0;
  for (let d = s.createdAt || today(); d <= today(); d = addDays(d, 1)) {
    const o = occurrences(d, d, 'daily');
    if (!o.length) continue;
    if (o.every((x) => x.done)) {
      run++; best = Math.max(best, run);
      if (o.every((x) => x.doneAt === d && x.doneTime && x.doneTime <= '10:00')) st.early++;
    } else if (d < today()) run = 0;
  }
  st.streak = best;
  statsCache = st; statsKey = key;
  return st;
}

export const chestCount = () => Object.keys(get().missionsDone).filter((k) => k.startsWith('chest|')).length;
export const skillPoints = (lvl) => Math.max(0, lvl - 1) + Math.floor(chestCount() / 7);

// ---------- Missões diárias ----------
export const MISSION_POOL = [
  { id: 'todo3', t: 'Conclua 3 tarefas do To Do', tag: 'Foco', color: '#F07A2B', goal: 3, xp: 20, icon: 'bolt', prog: (c) => c.todoToday },
  { id: 'daily10', t: 'Faça todas as diárias antes das 10h', tag: 'Virtude · Disciplina', color: '#A47BFF', goal: 1, xp: 15, icon: 'sun', prog: (c) => (c.dailyEarly ? 1 : 0) },
  { id: 'high1', t: 'Conclua 1 tarefa urgente ou alta', tag: 'Prioridade', color: '#FF3B6B', goal: 1, xp: 20, icon: 'fire', prog: (c) => c.highToday },
  { id: 'fb2', t: 'Dê 2 feedbacks na equipe', tag: 'Equipe', color: '#E5484D', goal: 2, xp: 20, icon: 'chat', prog: (c) => c.fbToday, need: (s) => Object.values(s.team).flat().length >= 2 },
  { id: 'pts40', t: 'Some 40 pontos hoje', tag: 'Produtividade', color: '#F2C94C', goal: 40, xp: 15, icon: 'coin', prog: (c) => c.ptsToday },
  { id: 'man1', t: 'Conclua 1 manutenção', tag: 'Manutenção', color: '#2DB3A6', goal: 1, xp: 20, icon: 'wrench', prog: (c) => c.maintToday, need: (s) => s.maint.some((m) => m.state === 'open') },
  { id: 'notas1', t: 'Conclua 1 tarefa de Notas e financeiro', tag: 'Notas', color: '#5B9BFF', goal: 1, xp: 15, icon: 'receipt', prog: (c) => c.notasToday },
  { id: 'recall', t: 'Zere as recorrentes de hoje', tag: 'Rotina', color: '#2DB36A', goal: 1, xp: 20, icon: 'clipboard', prog: (c) => (c.recAll ? 1 : 0) },
  { id: 'plan', t: 'Planeje: crie 2 tarefas com data', tag: 'Planejamento', color: '#A47BFF', goal: 2, xp: 15, icon: 'calendar', prog: (c) => c.planned }
];

export function todayMissions() {
  const s = get();
  const d = today();
  const pool = MISSION_POOL.filter((m) => !m.need || m.need(s));
  let h = 0;
  for (const ch of d) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const out = [];
  const p = pool.slice();
  while (out.length < 3 && p.length) { const i = h % p.length; out.push(p.splice(i, 1)[0]); h = Math.floor(h / 7) + 13; }
  const logT = s.log.filter((l) => l.date === d);
  const occ = occurrences(d, d);
  const daily = occ.filter((o) => o.r.kind === 'daily');
  const c = {
    todoToday: logT.filter((l) => l.src === 'todo').length,
    dailyEarly: daily.length > 0 && daily.every((o) => o.done && o.doneAt === d && o.doneTime <= '10:00'),
    highToday: logT.filter((l) => (l.src === 'todo' || l.src === 'rec') && (l.level === 'urgente' || l.level === 'alta')).length,
    fbToday: Object.values(s.fb).filter((v) => v === d).length,
    ptsToday: logT.filter((l) => l.src === 'todo' || l.src === 'rec').reduce((a, l) => a + l.pts, 0),
    maintToday: s.maint.filter((m) => m.state === 'done' && m.doneAt === d).length,
    notasToday: logT.filter((l) => (l.src === 'todo' || l.src === 'rec') && l.cat === 'notas').length,
    recAll: occ.length > 0 && occ.every((o) => o.done),
    planned: s.todos.filter((t) => t.createdAt === d && t.date).length
  };
  return out.map((m) => {
    const prog = Math.min(m.goal, m.prog(c));
    return { ...m, prog, done: prog >= m.goal, claimed: !!s.missionsDone['m|' + d + '|' + m.id] };
  });
}

export function claimMission(m) {
  const d = today();
  update((s) => {
    if (s.missionsDone['m|' + d + '|' + m.id]) return;
    s.missionsDone['m|' + d + '|' + m.id] = true;
    addLog(s, { id: 'mis:' + d + ':' + m.id, title: 'Missão: ' + m.t, cat: 'prod', pts: m.xp, src: 'mission' });
  });
}
export function openChest() {
  const d = today();
  update((s) => {
    if (s.missionsDone['chest|' + d]) return;
    s.missionsDone['chest|' + d] = true;
    addLog(s, { id: 'chest:' + d, title: 'Baú das missões do dia', cat: 'prod', pts: 50, src: 'mission' });
  });
}
export function chestStreak() {
  const s = get();
  let d = s.missionsDone['chest|' + today()] ? today() : addDays(today(), -1);
  let n = 0;
  while (s.missionsDone['chest|' + d]) { n++; d = addDays(d, -1); }
  return n;
}

export function setLevelCheck(lvl, key, val) { update((s) => { s.levelChecks[lvl] = s.levelChecks[lvl] || {}; s.levelChecks[lvl][key] = val; }); }

export { uid, iso, parse };
export const catName = (k) => catOf(k)[0];
