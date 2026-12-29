// Estado do app, salvo no próprio aparelho (localStorage).
// Ao publicar uma versão nova no GitHub, os dados continuam: a chave abaixo não muda
// e migrate() só ACRESCENTA campos novos, nunca apaga.
import { uid, today, addDays } from './util.js';

export const KEY = 'minha-rotina:dados';
export const SCHEMA = 1;

export const BASE_CATS = {
  equipe: ['Equipe', '#E5484D'],
  notas: ['Notas e financeiro', '#5B9BFF'],
  lojas: ['Lojas', '#F2B630'],
  manut: ['Manutenção', '#2DB3A6'],
  agenda: ['Agenda', '#A47BFF'],
  geral: ['Geral', '#8A909B']
};

export const LOJAS = ['Parnamirim', 'Lagoa Mall'];

const rec = (kind, t, cat, pts, extra) => ({ id: uid(), kind, t, cat, loja: 'Ambas', pts, time: '', imp: false, on: true, cal: false, days: [true, true, true, true, true, true, true], wday: 0, mday: '1', ...extra });

export function defaults() {
  return {
    schema: SCHEMA,
    createdAt: today(),
    user: { initials: 'MR', name: '' },
    todos: [],
    cats: {},
    removedCats: [],
    corrections: [],
    recurring: [
      rec('daily', 'Lançar PCP', 'lojas', 8, { time: 'Até 10h', imp: true }),
      rec('daily', 'Sincronizar inventários das lojas', 'lojas', 7, { time: 'Até 23h' }),
      rec('weekly', 'Conferir CMV semanal', 'notas', 7, { wday: 0, time: 'Até 12h' }),
      rec('weekly', 'Revisar escala da semana seguinte', 'equipe', 7, { wday: 3, time: 'Até 18h', imp: true }),
      rec('monthly', 'Importação de todas as notas', 'notas', 9, { mday: '3', time: 'Até 18h', imp: true }),
      rec('monthly', 'Limpeza preventiva dos equipamentos', 'manut', 7, { mday: '15', time: 'Até 18h' }),
      rec('monthly', 'Realização de todos os feedbacks', 'equipe', 10, { mday: '25', time: 'Até 18h', imp: true }),
      rec('monthly', 'Conecta', 'agenda', 6, { mday: 'lastfri', imp: true, cal: true }),
      rec('monthly', 'Emissão de todas as notas pendentes', 'notas', 9, { mday: 'last', time: 'Até 18h', imp: true }),
      rec('monthly', 'Emissão de todas as notas de eventos', 'notas', 8, { mday: 'last', time: 'Até 18h', imp: true })
    ],
    recDone: {},
    recEst: {}, // rotinas que não foram feitas ou em folga: { 'idDaRotina|AAAA-MM-DD': 'nao' | 'folga' }
    agenda: [],
    people: [],
    team: { 'Parnamirim': [], 'Lagoa Mall': [] },
    roles: ['Gerente', 'Garçom', 'Caixa', 'Cozinheiro', 'Auxiliar de cozinha'],
    fb: {},
    maint: [],
    docs: [],
    docsRenewed: 0,
    manual: {},
    inds: [
      { id: uid(), name: 'Auditoria', unit: '%', meta: 90, up: true, v: { 'Parnamirim': {}, 'Lagoa Mall': {} } },
      { id: uid(), name: 'CMV', unit: '%', meta: 30, up: false, v: { 'Parnamirim': {}, 'Lagoa Mall': {} } },
      { id: uid(), name: 'NPS', unit: '', meta: 75, up: true, v: { 'Parnamirim': {}, 'Lagoa Mall': {} } }
    ],
    log: [],
    levelChecks: {},
    skills: [],
    featured: [],
    missionsDone: {},
    chat: [],
    requests: [],
    rewards: [],
    extintores: [], // { id, loja, local, tipo, cap, recarga (válida até), hist }
    eventos: [], // eventos do mês: { id, ticket, nome, data, hora, fim, loja, local, doc, pessoas, valor, notaEmitida, anexo, uberIda, uberVolta, obs }
    extras: [], // extras (diárias): { id, nome, loja, data, inicio, fim, intervalo, uberIda, uberVolta, valorHora, eventoId, status: 'ok'|'descartado', motivo, obs }
    comprasCats: null, // categorias de compras personalizadas (null = as padrão)
    comprasRec: [], // compras recorrentes: { id, loja, item, qtd, un, cat, forn, freq: 'semanal'|'quinzenal'|'mensal'|'dias', wday, mday, n, inicio, antes, ativo, criado, gerados }
    compras: [], // { id, loja, item, qtd, un, cat, forn, status: 'comprar'|'pedido'|'recebido', urg, para, obs, criado, pedidoEm, recebidoEm }
    dias: {}, // dias encerrados: { 'AAAA-MM-DD': { pct, total, feitas, pend, at, amanha, data, semana } }
    notes: [], // anotações: { id, title, body (Markdown), created, updated }
    atas: [], // atas: { id, assunto, data, hora, loja ('Ambas' ou a loja), presentes: [ids da equipe], convidados, texto (Markdown), reuniaoId, criado, assinaturas: [{ id, pessoaId, nome, em, tr, vb, base }] (js/assinatura.js) }
    pautas: [], // pautas: { id, texto, loja, pessoaId (pauta para o feedback de alguém), status: 'aberta'|'discutida', criado, discutidaEm, onde }
    reunioes: [], // reuniões: { id, titulo, data, hora, loja, itens: [{ id, pautaId, texto, nota }], status: 'planejada'|'realizada', ataId, criado }
    perguntas: [], // perguntas recebidas: { id, texto, quem: { pessoaId, pessoas:[ids], nome }, prazo, prio, status: 'aberta'|'respondida', resposta, criado, respondidaEm }
    fbHist: [], // feedbacks registrados: { id, pessoaId, nome, loja, funcao, mes, data, aval, evol, resumo, combinados, pautas:[texto], testemunhas:{ids,outros} }
    advertencias: [], // { id, pessoaId, nome, loja, data, tipo, motivo, obs, testemunhas:{ids,outros}, anexo, criado }
    exEquipe: [], // quem saiu da equipe: { ...pessoa, loja, saiuEm, motivoSaida }
    pedidosFolga: [], // folgas e pontualidade: { id, pessoaId, nome, loja, tipo, data, ate, hora, horas, motivo, status:'pendente'|'aprovado'|'negado'|'registrado', criado, respondidoEm }
    domingos: {}, // escala dos domingos: { 'AAAA-MM-DD': { pessoaId: 'T' (trabalha) | 'F' (folga) } }
    checkModelos: [], // seus checklists: [{ id, nome, itens:[{ id, sec, t }] }] (vazio = só o padrão)
    checkModelo: null, // itens do checklist operacional: [{ id, sec, t }] (null = usar o padrão)
    checklists: [], // checklists feitos: { id, loja, data, hora, itens:[{ id, sec, t, r:'ok'|'nc'|'na'|'', obs, fotos:[anexo] }], fotos:[anexo], obs, status:'aberto'|'concluido', concluidoEm, criado }
    settings: { lastAviso: '' }
  };
}

// Acrescenta o que faltar sem tocar no que existe.
function migrate(s) {
  const d = defaults();
  for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  for (const l of LOJAS) if (!s.team[l]) s.team[l] = [];
  s.schema = SCHEMA;
  return s;
}

let state;
const listeners = new Set();

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? migrate(JSON.parse(raw)) : defaults();
  } catch (e) {
    console.error('Falha ao ler dados', e);
    state = defaults();
  }
  return state;
}

export const get = () => state;

export function save() {
  state.updatedAt = Date.now(); // usado para saber qual cópia é a mais nova
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.error('Falha ao salvar', e); }
  listeners.forEach((f) => f());
}

export function update(fn) { fn(state); save(); }
export const onChange = (f) => listeners.add(f);

// Salva sem redesenhar a tela (usado enquanto você digita uma nota, para não perder o cursor).
// O arquivo da pasta dados continua sendo gravado normalmente.
let quieto = false;
export const salvandoQuieto = () => quieto;
export function updateQuiet(fn) { quieto = true; try { update(fn); } finally { quieto = false; } }

export function exportJSON() { return JSON.stringify(state, null, 1); }

export function importJSON(text) {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.todos)) throw new Error('Arquivo não parece um backup do Notes App.');
  state = migrate(parsed);
  save();
}

export function resetAll() { state = defaults(); save(); }

// Dados que chegaram da nuvem (outro aparelho): troca o estado sem mandar de volta para a nuvem.
let remoto = false;
export const vindoDaNuvem = () => remoto;
export function aplicarRemoto(obj) {
  state = migrate(obj);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.error('Falha ao salvar', e); }
  remoto = true;
  try { listeners.forEach((f) => f()); } finally { remoto = false; }
}

export function snapshot() { return JSON.stringify(state); }
export function restore(snap) { state = migrate(JSON.parse(snap)); save(); }

// Dados de exemplo para conhecer o app (não apagam nada; só acrescentam).
export function addSample() {
  const t = today();
  update((s) => {
    const T = (title, cat, extra) => ({ id: uid(), title, cat, loja: '', p: null, auto: true, date: '', time: '', done: false, doneAt: '', home: true, createdAt: t, ...extra });
    s.todos.push(
      T('Repor guardanapos em Parnamirim', 'lojas', { loja: 'Parnamirim', p: 'urgente' }),
      T('Pagar boleto do fornecedor de carnes', 'notas', {}),
      T('Ligar para o técnico do freezer da Lagoa', 'manut', { loja: 'Lagoa Mall', date: t, time: '10:00' }),
      T('Conversar com a Carla sobre os atrasos', 'equipe', {}),
      T('Renovar alvará de Parnamirim', 'manut', { loja: 'Parnamirim', home: false })
    );
    const P = (n, f) => ({ id: uid(), n, f });
    if (!s.team['Parnamirim'].length) s.team['Parnamirim'].push(P('Ana Souza', 'Gerente'), P('Bruno Lima', 'Garçom'), P('Carla Dias', 'Caixa'), P('Diego Alves', 'Cozinheiro'));
    if (!s.team['Lagoa Mall'].length) s.team['Lagoa Mall'].push(P('Gabriela Melo', 'Gerente'), P('Henrique Costa', 'Garçom'), P('João Pedro', 'Cozinheiro'));
    s.people.push(
      { id: uid(), type: 'pass', name: 'Rafael Gomes', loja: 'Parnamirim', due: addDays(t, 2), adm: '', done: false, doneAt: '' },
      { id: uid(), type: 'pass', name: 'Bianca Torres', loja: 'Lagoa Mall', due: addDays(t, 1), adm: '', done: false, doneAt: '' },
      { id: uid(), type: 'ape35', name: 'Lucas Prado', loja: 'Lagoa Mall', adm: addDays(t, -31), due: addDays(t, 4), done: false, doneAt: '' }
    );
    s.maint.push(
      { id: uid(), title: 'Ar-condicionado · limpeza do filtro', loja: 'Parnamirim', due: addDays(t, -5), state: 'open', reason: '', newDue: '', doneAt: '', hist: [] },
      { id: uid(), title: 'Forno combinado · preventiva', loja: 'Lagoa Mall', due: addDays(t, 5), state: 'open', reason: '', newDue: '', doneAt: '', hist: [] },
      { id: uid(), title: 'Freezer · trocar compressor', loja: 'Lagoa Mall', due: addDays(t, -3), state: 'wait', waited: true, reason: 'Peça em falta', newDue: addDays(t, 38), doneAt: '', hist: [{ at: addDays(t, -3), what: 'Aguardando: Peça em falta' }] }
    );
    s.docs.push(
      { id: uid(), name: 'Alvará de funcionamento', loja: 'Parnamirim', validade: addDays(t, 12), obs: '', hist: [] },
      { id: uid(), name: 'Licença da vigilância sanitária', loja: 'Lagoa Mall', validade: addDays(t, 140), obs: '', hist: [] },
      { id: uid(), name: 'AVCB (bombeiros)', loja: 'Ambas', validade: addDays(t, 60), obs: '', hist: [] }
    );
    const mk = (n) => { const d = new Date(); d.setMonth(d.getMonth() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    const fill = (name, loja, vals) => { const ind = s.inds.find((x) => x.name === name); if (!ind) return; vals.forEach((v, i) => { if (v !== null) ind.v[loja][mk(5 - i)] = v; }); };
    fill('Auditoria', 'Parnamirim', [82, 85, 79, 88, 91, null]);
    fill('Auditoria', 'Lagoa Mall', [76, 80, 84, 83, 87, null]);
    fill('CMV', 'Parnamirim', [32.4, 31.8, 31.1, 30.6, 31.2, null]);
    fill('CMV', 'Lagoa Mall', [33.1, 32.5, 31.9, 31.4, 30.8, null]);
    fill('NPS', 'Parnamirim', [68, 70, 71, 74, 72, null]);
    fill('NPS', 'Lagoa Mall', [64, 66, 69, 70, 73, null]);
  });
}
