// Assistente: entende pedidos simples e ajusta os dados do app.
// O que for mudança no próprio aplicativo vira "pedido de melhoria".
import { get, update, snapshot, restore, LOJAS } from '../store.js';
import { header, icon, toast, refresh } from '../ui.js';
import { allCats, nextColor, PRIO, classify, WD, parseDate, parseTime, stripWhen } from '../ai.js';
import { dayAlerts, weekStats, currentRecurring } from '../logic.js';
import { today, addDays, esc, norm, uid, monthKey, addMonths, MONTHS, weekStart, DOW_FULL, fmtNum, br, diffDays } from '../util.js';
import { mdayLabel } from './tarefas.js';
import { lerItem, novaCompra } from './compras.js';

// Desfazer: só a última ação, e só se nada mais mudou depois dela.
let lastUndo = null; // { id, before, after }
const core = (snap) => { const o = JSON.parse(snap); delete o.chat; delete o.requests; return JSON.stringify(o); };
const HELP = `Posso ajustar seus dados. Exemplos:
• criar tarefa pagar fornecedor amanhã às 15h
• prioridade de pagar fornecedor para urgente
• prazo de pagar fornecedor para 20/12
• criar categoria Delivery  ·  excluir categoria Delivery
• meta do CMV para 29
• auditoria parnamirim novembro 91
• mudar revisar escala para sexta
• mudar limpeza preventiva para dia 20
• desativar sincronizar inventários
• reunião com gerentes dia 10/12 das 9h às 11h no Parnamirim
• coloque na agenda: visita da vigilância sexta 14h lagoa; treinamento 15 de dezembro 8h
  (vários compromissos de uma vez: um por linha, com Shift+Enter, ou separados por ";")
• o que tenho hoje?
• extintores do Lagoa Mall venceram em 30/11
• recarga feita nos extintores de Parnamirim
• cadastrar extintor cozinha parnamirim ABC
• alvará vence em 04/12/2027  ·  renovar ASO
• comprar 10 kg de pistache parnamirim urgente
O que for mudança no aplicativo eu anoto como pedido de melhoria.`;

const PR = { urgente: 'urgente', alta: 'alta', media: 'media', baixa: 'baixa' };
function findTodo(q) {
  const s = get();
  const nq = norm(q).trim();
  if (!nq) return null;
  const open = s.todos.filter((t) => !t.done);
  let hit = open.find((t) => norm(t.title).includes(nq));
  if (hit) return hit;
  const words = nq.split(/\s+/).filter((w) => w.length > 3);
  let best = null, sc = 0;
  for (const t of open) { const n = words.filter((w) => norm(t.title).includes(w)).length; if (n > sc) { sc = n; best = t; } }
  return sc >= Math.max(1, Math.ceil(words.length / 2)) ? best : null;
}
function findRec(q) {
  const s = get();
  const words = norm(q).split(/\s+/).filter((w) => w.length > 3);
  let best = null, sc = 0;
  for (const r of s.recurring) { const n = words.filter((w) => norm(r.t).includes(w)).length; if (n > sc) { sc = n; best = r; } }
  return sc ? best : null;
}
const findInd = (t) => get().inds.find((i) => new RegExp('\\b' + norm(i.name) + '\\b').test(t));
const findLoja = (t) => (t.includes('parnamirim') ? 'Parnamirim' : t.includes('lagoa') ? 'Lagoa Mall' : '');

// ---------- Extintores e documentos ----------
// Data escrita no pedido. "venceu 30/11" sem ano = este ano; "vence 30/11" já passado = ano que vem.
function dataPedido(t) {
  if (/\bhoje\b/.test(t)) return today();
  const m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (!m) return '';
  const ano = new Date().getFullYear();
  let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : ano;
  const iso = (yy) => `${yy}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (!m[3] && !/(venceu|vencid|venceram|passou)/.test(t) && iso(y) < today()) y++;
  return iso(y);
}
const dc = (d) => br(d) + '/' + d.slice(2, 4);
const maisUmAno = (d) => (Number(d.slice(0, 4)) + 1) + d.slice(4).replace('-02-29', '-02-28');
const TIPOS_EXT = [['classe k', 'Classe K'], ['co2', 'CO2'], ['abc', 'ABC'], ['bc', 'BC'], ['agua', 'Água']];

function extintorPedido(t) {
  t = t.replace(/\b(exint|extit|extent|estint)/g, 'extint'); // aceita erros comuns de digitação
  if (!/extint/.test(t)) return null;
  const todos = get().extintores || [];
  const loja = findLoja(t);
  const daLoja = todos.filter((e) => !loja || e.loja === loja);
  const porLocal = daLoja.filter((e) => e.local && t.includes(norm(e.local)));
  const alvo = porLocal.length ? porLocal : daLoja;
  const nome = (e) => e.local + ' (' + e.loja + ')';
  const lista = (xs) => xs.map(nome).join(', ');

  // cadastrar
  if (/^(cadastrar|cadastre|criar|crie|adicionar|adicione|novo|nova|incluir|inclua)\b/.test(t)) {
    if (!loja) return { text: 'De qual loja é o extintor? Ex.: "cadastrar extintor cozinha parnamirim ABC 30/11/2027".' };
    const tipo = (TIPOS_EXT.find(([k]) => new RegExp('\\b' + k + '\\b').test(t)) || [, 'ABC'])[1];
    const local = t.replace(/^\S+\s+(um\s+|o\s+)?extintor(es)?\s*/, '').replace(/\b(no|na|do|da|em)?\s*(parnamirim|lagoa mall|lagoa)\b/g, ' ')
      .replace(/\b(classe k|co2|abc|bc|agua)\b/g, ' ').replace(/\b(\d{1,2}\/\d{1,2}(\/\d{2,4})?)\b/g, ' ').replace(/\b(com|recarga|vence|vencimento|ate|em|tipo)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!local) return { text: 'Onde fica o extintor? Ex.: "cadastrar extintor cozinha parnamirim ABC".' };
    const recarga = dataPedido(t) || maisUmAno(today());
    const Local = local.charAt(0).toUpperCase() + local.slice(1);
    return { text: `Cadastrei o extintor ${Local} (${loja}), ${tipo}, recarga até ${dc(recarga)}.`, action: (s) => { (s.extintores = s.extintores || []).push({ id: uid(), loja, local: Local, tipo, cap: '', recarga, hist: [{ at: today(), what: 'Cadastrado pelo assistente' }] }); } };
  }

  if (!todos.length) return { text: 'Ainda não há extintores cadastrados. Cadastre em Documentos › Extintores, ou me peça: "cadastrar extintor cozinha parnamirim ABC 30/11/2027".' };

  // consultar
  if (/(quais|qual|como estao|status|situacao|lista|mostrar|mostre|ver os)/.test(t) && !dataPedido(t)) {
    const venc = alvo.filter((e) => e.recarga && e.recarga < today());
    const breve = alvo.filter((e) => e.recarga && e.recarga >= today() && diffDays(e.recarga, today()) <= 30);
    return { text: (venc.length ? 'Vencidos: ' + venc.map((e) => nome(e) + ' desde ' + dc(e.recarga)).join('; ') + '.' : 'Nenhum vencido.') + (breve.length ? '\nVencem em até 30 dias: ' + breve.map((e) => nome(e) + ' em ' + dc(e.recarga)).join('; ') + '.' : '') };
  }

  // "venceu na mesma data dos outros": iguala à data mais comum entre os outros
  if (/mesma data|mesmo dia|igual (aos|as|dos|das) outr|mesmo vencimento/.test(t)) {
    const grupo = daLoja.length ? daLoja : todos;
    const conta = {};
    for (const e of grupo) if (e.recarga) conta[e.recarga] = (conta[e.recarga] || 0) + 1;
    const ref = Object.entries(conta).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (!ref || ref[1] < 2) return { text: 'Não achei uma data em comum entre os extintores' + (loja ? ' do ' + loja : '') + '. Diga a data, por exemplo: "extintores do ' + (loja || 'Lagoa Mall') + ' venceram em 30/11".' };
    const muda = (porLocal.length ? porLocal : grupo).filter((e) => e.recarga !== ref[0]);
    if (!muda.length) return { text: 'Os extintores' + (loja ? ' do ' + loja : '') + ' já estão todos com a recarga em ' + dc(ref[0]) + '.' };
    return { text: `Pronto: ${lista(muda)} agora ${muda.length === 1 ? 'tem' : 'têm'} a recarga ${ref[0] < today() ? 'vencida em' : 'até'} ${dc(ref[0])}, igual aos outros.`, action: (s) => { for (const e of s.extintores) if (muda.some((x) => x.id === e.id)) { e.recarga = ref[0]; (e.hist = e.hist || []).push({ at: today(), what: 'Data da recarga ajustada pelo assistente: ' + dc(ref[0]) }); } } };
  }

  // recarga feita
  if (/(recarga feita|recarregad|recarreguei|recarregamos|fizemos a recarga|fiz a recarga|foram recarregados)/.test(t)) {
    if (!loja && !porLocal.length && todos.length > 1) return { text: 'De qual loja (ou qual extintor) foi a recarga? Ex.: "recarga feita nos extintores do Lagoa Mall".' };
    const ate = maisUmAno(dataPedido(t) || today());
    return { text: `Recarga registrada: ${lista(alvo)}. Válida até ${dc(ate)}.`, action: (s) => { for (const e of s.extintores) if (alvo.some((x) => x.id === e.id)) { e.recarga = ate; (e.hist = e.hist || []).push({ at: today(), what: 'Recarga feita · válida até ' + dc(ate) }); } } };
  }

  // data de vencimento informada
  const d = dataPedido(t);
  if (d) {
    if (!loja && !porLocal.length && todos.length > 1) return { text: 'De qual loja (ou qual extintor)? Ex.: "extintores do Lagoa Mall vencem em ' + dc(d) + '".' };
    return { text: `Pronto: ${lista(alvo)} com a recarga ${d < today() ? 'vencida em' : 'até'} ${dc(d)}.`, action: (s) => { for (const e of s.extintores) if (alvo.some((x) => x.id === e.id)) { e.recarga = d; (e.hist = e.hist || []).push({ at: today(), what: 'Data da recarga ajustada pelo assistente: ' + dc(d) }); } } };
  }
  return { text: 'Sobre extintores eu entendo, por exemplo:\n• extintores do Lagoa Mall venceram em 30/11\n• extintor do corredor venceu na mesma data dos outros\n• recarga feita nos extintores de Parnamirim\n• cadastrar extintor cozinha parnamirim ABC\n• quais extintores estão vencidos?' };
}

function documentoPedido(t) {
  const docs = get().docs || [];
  if (!docs.length || !/(venc|validade|valido|renov)/.test(t)) return null;
  const hit = docs.filter((x) => norm(x.name).split(/\s+/).filter((w) => w.length > 2 && !['de', 'da', 'do'].includes(w)).some((w) => new RegExp('\\b' + w + '\\b').test(t)));
  if (!hit.length) return null;
  const loja = findLoja(t);
  const alvo = loja ? hit.filter((x) => x.loja === loja || x.loja === 'Ambas') : hit;
  if (!alvo.length) return null;
  const d = dataPedido(t);
  const renov = /renov/.test(t);
  if (!d && !renov) return null;
  const nova = d || maisUmAno(today());
  const nomes = alvo.map((x) => x.name + (x.loja !== 'Ambas' ? ' (' + x.loja + ')' : '')).join(', ');
  return { text: `${renov ? 'Renovado' : 'Pronto'}: ${nomes} com validade ${nova < today() ? 'vencida em' : 'até'} ${dc(nova)}.`, action: (s) => { for (const x of s.docs) if (alvo.some((y) => y.id === x.id)) { (x.hist = x.hist || []).push({ at: today(), what: (renov ? 'Renovado' : 'Validade ajustada') + ' pelo assistente · ' + dc(nova) }); x.validade = nova; } } };
}

// ---------- Agenda: compromissos descritos com as suas palavras ----------
// Ex.: "reunião com gerentes dia 10/12 das 9h às 11h no Parnamirim"
//      "coloque na agenda: visita da vigilância sexta 14h lagoa; treinamento 15 de dezembro 8h"
// Vários de uma vez: um por linha ou separados por ";".
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const PALAVRAS_AGENDA = /(reuni|visita|evento|compromisso|consulta|treinamento|palestra|inaugura|aniversari|festa|\bcall\b|entrevista|vistoria|inspec|fiscaliz|\bcurso\b|workshop|\bfeira\b|apresentac|degusta|confraterniza|alinhamento|encontro|audiencia|exame|dentista|medico|promoc|campanha|lancamento)/;
const PREFIXO_AGENDA = /^\s*(?:por favor,?\s*)?(?:(?:marcar|marque|marca|agendar|agende)(?:\s+(?:na|no)\s+agenda)?|agenda\s*:|(?:anotar|anote|anota|colocar|coloque|coloca|p[oô]r|p[oõ]e|incluir|inclua|inclui|adicionar|adicione|adiciona|lan[cç]ar|lance|lan[cç]a|cadastrar|cadastre|criar|crie)\s+(?:isso\s+|isto\s+|(?:os|as|estes|estas|esses|essas)\s+(?:seguintes\s+)?\S+\s+)?(?:na|no|[àa]|em)\s+(?:minha\s+)?agenda)\s*[:\-–]?\s*/i;
const NA_AGENDA = /(?:^|\s)(?:na|[àa]|para a|pra)\s+(?:minha\s+)?agenda(?=[\s:.,;)]|$)/i;
export const AJUDA_AGENDA = `Para colocar na agenda, escreva do seu jeito: o quê, quando, horário e loja (se tiver). Exemplos:
• reunião com gerentes dia 10/12 das 9h às 11h no Parnamirim
• visita da vigilância sexta 14h lagoa
• 02/12 a 06/12 – Promoções Semana 1 (evento de vários dias)
Para vários de uma vez, um por linha (Shift+Enter) ou separados por ";". Pode começar com "Adicione na agenda:".
As linhas sem data logo abaixo de um item (começando com "-") viram a descrição dele.`;
const dowDe = (d) => DOW_FULL[(new Date(d + 'T12:00').getDay() + 6) % 7];
const hm = (h, m) => (Number(h) <= 23 && Number(m || 0) <= 59 ? String(Number(h)).padStart(2, '0') + ':' + String(m || '00').padStart(2, '0') : '');
const minDe = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const deMin = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

function dataLivre(n) {
  const d = parseDate(n);
  if (d) return d;
  const hoje = today();
  let m = n.match(new RegExp('\\b(\\d{1,2})(?:o)?\\s+de\\s+(' + MESES.join('|') + ')(?:\\s+(?:de\\s+)?(\\d{4}))?'));
  if (m) {
    const mm = String(MESES.indexOf(m[2]) + 1).padStart(2, '0'), dd = m[1].padStart(2, '0');
    const y = m[3] ? Number(m[3]) : Number(hoje.slice(0, 4));
    const iso = `${y}-${mm}-${dd}`;
    return !m[3] && iso < hoje ? `${y + 1}-${mm}-${dd}` : iso;
  }
  m = n.match(/\b(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira)?\b/);
  if (m) { const w = WD.indexOf(m[1]); for (let i = 0; i <= 6; i++) { const d2 = addDays(hoje, i); if ((new Date(d2 + 'T12:00').getDay() + 6) % 7 === w) return d2; } }
  m = n.match(/\bdia (\d{1,2})\b(?!\s*\/)/);
  if (m) {
    const dd = Number(m[1]);
    let mk = monthKey(hoje);
    if (`${mk}-${m[1].padStart(2, '0')}` < hoje) mk = addMonths(mk, 1);
    const iso = `${mk}-${m[1].padStart(2, '0')}`;
    if (dd >= 1 && new Date(iso + 'T12:00').getDate() === dd) return iso;
  }
  return '';
}

// Período: "02/12/2026 a 06/12/2026", "de 2 a 6/12", "de 21 a 25 de dezembro"
function periodoLivre(n) {
  const hoje = today();
  const iso = (d, m, y) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const ano = (y) => (y ? Number(String(y).length === 2 ? '20' + y : y) : 0);
  const valido = (s) => { const [y, m, d] = s.split('-').map(Number); const dt = new Date(y, m - 1, d); return dt.getMonth() === m - 1 && dt.getDate() === d; };
  let d1, m1, y1, d2, m2, y2, m;
  if ((m = n.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*(?:a|ate|ao|-|–)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) [, d1, m1, y1, d2, m2, y2] = m;
  else if ((m = n.match(/\b(?:de\s+|dia\s+|dias\s+)?(\d{1,2})\s*(?:a|ate|ao|-|–)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) { [, d1, d2, m2, y2] = m; m1 = m2; }
  else if ((m = n.match(new RegExp('\\b(?:de\\s+|dia\\s+|dias\\s+)?(\\d{1,2})\\s*(?:a|ate|ao|-|–)\\s*(\\d{1,2})\\s+de\\s+(' + MESES.join('|') + ')(?:\\s+(?:de\\s+)?(\\d{4}))?')))) { [, d1, d2, , y2] = m; m1 = m2 = MESES.indexOf(m[3]) + 1; }
  else return null;
  const temAno = !!(ano(y1) || ano(y2));
  let a1 = ano(y1) || ano(y2) || Number(hoje.slice(0, 4));
  let ini = iso(d1, m1, a1), fim = iso(d2, m2, ano(y2) || a1);
  if (fim < ini) fim = iso(d2, m2, (ano(y2) || a1) + 1);
  if (!temAno && fim < hoje) { ini = iso(d1, m1, a1 + 1); fim = iso(d2, m2, Number(fim.slice(0, 4)) + 1); }
  return valido(ini) && valido(fim) && fim >= ini ? { ini, fim: fim > ini ? fim : '' } : null;
}

function horarioLivre(n) {
  const m = n.match(/\b(?:das?|de)\s+(\d{1,2})(?:[:h](\d{2}))?\s*h?\s*(?:as|a|ate|-|–)\s*(\d{1,2})(?:[:h](\d{2}))?\s*h?(?![\d/])/)
    || n.match(/\b(\d{1,2})(?:h|:)(\d{2})?\s*(?:as|a|ate|-|–)\s*(\d{1,2})(?:[:h](\d{2}))?\s*h?(?![\d/])/);
  if (m) {
    const ini = hm(m[1], m[2]), fim = hm(m[3], m[4]);
    if (ini && fim && minDe(fim) > minDe(ini)) return { time: ini, end: fim };
    if (ini) return { time: ini, end: '' };
  }
  let time = parseTime(n);
  if (!time) { const h = n.match(/\b(\d{1,2})\s*(?:horas|hrs|hr)\b/); if (h) time = hm(h[1], '00'); }
  return { time, end: '' };
}

function tituloLivre(txt) {
  let x = txt.replace(PREFIXO_AGENDA, '').replace(/\s*(?:na|no|para a|pra)\s+agenda\b\s*:?/gi, ' ')
    .replace(/\b(?:de\s+|dias?\s+)?\d{1,2}(?:\/\d{1,2}(?:\/\d{2,4})?)?\s*(?:a|até|ate|ao|-|–)\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/gi, ' ')
    .replace(/\b(?:de\s+|dias?\s+)?\d{1,2}\s*(?:a|até|ate|ao|-|–)\s*\d{1,2}\s+de\s+(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+(?:de\s+)?\d{4})?/gi, ' ')
    .replace(/\b(?:d[ae]s?)\s+\d{1,2}(?:[:h]\d{2})?\s*h?\s*(?:às|as|a|até|ate|-|–)\s*\d{1,2}(?:[:h]\d{2})?\s*h?(?![\d/])/gi, ' ')
    .replace(/\b\d{1,2}(?:h|:)(?:\d{2})?\s*(?:às|as|a|até|ate|-|–)\s*\d{1,2}(?:[:h]\d{2})?\s*h?(?![\d/])/gi, ' ')
    .replace(/\b(?:dia\s+)?\d{1,2}º?\s+de\s+(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+(?:de\s+)?\d{4})?/gi, ' ')
    .replace(/(?:\b(?:na|no|nesta|nessa|esta|essa|pr[oó]xima|pr[oó]ximo)\s+)?\b(segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)(?:-feira)?(?=[\s,.;:]|$)/gi, ' ')
    .replace(/\bdia\s+\d{1,2}\b(?!\s*\/)/gi, ' ')
    .replace(/\b\d{1,2}\s*(?:horas|hrs|hr)\b/gi, ' ');
  x = stripWhen(x)
    .replace(/(?:^|\s)(?:n[oa]s?|d[oa]s?|em|para|pra|com)?\s*(?:as\s+)?(?:duas\s+lojas|ambas(?:\s+as\s+lojas)?)(?=[\s,.;]|$)/gi, ' ')
    .replace(/(?:^|\s)(?:n[oa]|d[oa]|em|para|pra)?\s*(?:loja\s+(?:d[oa]\s+)?)?(?:parnamirim|lagoa\s+mall|lagoa)(?=[\s,.;]|$)/gi, ' ')
    .replace(/^(?:[\s\-–•*·:,.]+|\d{1,2}[.)](?!\d)\s*)+/, '')
    .replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) x = x.replace(/[\s,.;:\-–·]+$/, '').replace(/\s+(às|as|de|do|da|no|na|em|para|pra|dia|e|com|a|o)$/i, '').trim();
  return x.charAt(0).toUpperCase() + x.slice(1);
}

function agendaPedido(raw) {
  const pergunta = /\?\s*$/.test(raw) || /^(o que|quais|qual|quando|tem |tenho|como|quantos|quantas)/.test(norm(raw).trim());
  if (pergunta && !PREFIXO_AGENDA.test(raw)) return null;
  const temPrefixo = PREFIXO_AGENDA.test(raw) || NA_AGENDA.test(raw);
  const pedacos = raw.replace(PREFIXO_AGENDA, '').split(/\n|;/).map((p) => p.trim()).filter((p) => p && !/^[\s\-–•*·:,.]+$/.test(p));
  if (!pedacos.length) return temPrefixo ? { text: AJUDA_AGENDA } : null;
  if (/^(criar|crie|cria|nova|novo|adicionar|adicione)\s+tarefa\b|^tarefa\b/i.test(norm(raw).trim())) return null;
  const diaInteiro = /dia inteiro|dia todo|o dia todo|sem horario/.test(norm(raw));

  const itens = [], semData = [];
  for (const p of pedacos) {
    const n = norm(p);
    const per = periodoLivre(n);
    const d = per ? per.ini : dataLivre(n);
    const semPeriodo = per ? n.replace(/\b(?:de\s+|dias?\s+)?\d{1,2}(?:\/\d{1,2}(?:\/\d{2,4})?)?\s*(?:a|ate|ao|-|–)\s*\d{1,2}(?:\/\d{1,2}(?:\/\d{2,4})?|\s+de\s+[a-z]+(?:\s+(?:de\s+)?\d{4})?)/g, ' ') : n;
    const h = diaInteiro ? { time: '', end: '' } : horarioLivre(semPeriodo);
    if (!d && !h.time) {
      // linha sem data logo abaixo de um item = detalhe dele (vai para a descrição)
      if (itens.length && pedacos.length > 1) { const ult = itens[itens.length - 1]; ult.notes = (ult.notes ? ult.notes + '\n' : '') + '• ' + p.replace(/^[\s\-–•*·]+/, ''); continue; }
      // primeira linha sem data (ex.: "Adicione os seguintes eventos…:") = cabeçalho
      if (!itens.length && pedacos.length > 1 && (temPrefixo || /:\s*$/.test(p) || /agenda|evento|calendario|promoc/.test(n))) continue;
      if (temPrefixo || PALAVRAS_AGENDA.test(n)) semData.push(p);
      continue;
    }
    const qualifica = temPrefixo || (PALAVRAS_AGENDA.test(n) && d) || (per && pedacos.length > 1);
    if (!qualifica) continue;
    const title = tituloLivre(p);
    if (!title) { semData.push(p); continue; }
    const date = d || today();
    const end = h.end || (h.time ? deMin(Math.min(minDe(h.time) + 60, 1439)) : '');
    const type = /reuni|\bcall\b|conecta|alinhamento/.test(n) ? 'reuniao' : /visita|vistoria|inspec|fiscaliz|auditoria/.test(n) ? 'visita' : /evento|festa|aniversari|inaugura|palestra|treinamento|\bcurso\b|workshop|\bfeira\b|confraterniza|degusta|promoc|campanha|lancamento|natal|black friday/.test(n) ? 'evento' : 'compromisso';
    const loja = /\b(ambas|duas lojas)\b/.test(n) ? '' : findLoja(n);
    const e = { title, date, time: h.time, end, type, loja, notes: '' };
    if (per && per.fim) { e.ate = per.fim; if (type === 'compromisso') e.type = 'evento'; }
    itens.push(e);
  }
  if (!itens.length) return semData.length ? { text: 'Não achei a data de: ' + semData.join(' | ') + '.\n\n' + AJUDA_AGENDA } : null;

  const ag = get().agenda;
  const repetido = (e) => ag.some((a) => a.date === e.date && (a.ate || '') === (e.ate || '') && norm(a.title) === norm(e.title) && (a.time || '') === (e.time || ''));
  const novos = itens.filter((e) => !repetido(e));
  const rep = itens.filter(repetido);
  const linha = (e) => `${e.title} · ${e.ate ? br(e.date) + ' a ' + br(e.ate) : dowDe(e.date) + ', ' + br(e.date)}${e.time ? ' · ' + e.time + (e.end ? '–' + e.end : '') : ''}${e.loja ? ' · ' + e.loja : ''}${e.notes ? ' (com descrição)' : ''}`;
  let text = novos.length === 1 ? 'Coloquei na agenda: ' + linha(novos[0]) + '.' : novos.length ? `Coloquei ${novos.length} compromissos na agenda:\n` + novos.map((e) => '• ' + linha(e)).join('\n') : '';
  if (rep.length) text += (text ? '\n' : '') + 'Já estava na agenda: ' + rep.map(linha).join('; ') + '.';
  if (semData.length) text += '\nNão achei a data de: ' + semData.join(' | ') + '.';
  if (!novos.length) return { text };
  return { text, action: (s) => { for (const e of novos) s.agenda.push({ ...e, id: uid(), createdAt: today(), via: 'assistente' }); } };
}

// Devolve { text, action } ; action = função que altera o estado
function interpret(raw) {
  const t = norm(raw).replace(/[?!.]+$/, '').trim();
  if (!t) return null;
  if (/^(ajuda|help|o que (voce|vc) faz|comandos)/.test(t)) return { text: HELP };
  if (/(qual|que|em qual|de que) (padrao|formato|jeito|modelo)|como (eu )?(devo |posso |tenho que )?(envi|mand|escrev|coloc|adicion)/.test(t)) return { text: AJUDA_AGENDA + '\n\nPara outras coisas, escreva "ajuda".' };

  if (/(o que tenho|resumo|como estou|minha semana)/.test(t)) {
    const a = dayAlerts();
    const ws = weekStats(weekStart(today()));
    const d = currentRecurring('daily').filter((o) => !o.done).length;
    const pend = get().todos.filter((x) => !x.done && x.home).length;
    return { text: `Semana em ${ws.pct}% (${ws.doneCount} de ${ws.plannedCount} previstas).\nHoje: ${d} diária${d === 1 ? '' : 's'} pendente${d === 1 ? '' : 's'} e ${pend} tarefa${pend === 1 ? '' : 's'} no To Do.` + (a.length ? '\nAtenção: ' + a.slice(0, 4).map((x) => x.title + ' (' + x.sub.toLowerCase() + ')').join('; ') + '.' : '') };
  }

  // compromissos para a agenda (antes dos outros: "visita para vistoria dos extintores sexta 9h" é agenda)
  const ag = agendaPedido(raw);
  if (ag) return ag;

  const ext = extintorPedido(t);
  if (ext) return ext;
  const doc = documentoPedido(t);
  if (doc) return doc;

  let m = t.match(/^(?:criar|crie|cria|nova|novo|adicionar|adicione) categoria (.+)$/);
  if (m) {
    const name = raw.trim().split(/\s+/).slice(2).join(' ').replace(/^categoria\s+/i, '');
    const key = 'u_' + norm(name).replace(/[^a-z0-9]+/g, '_');
    if (allCats()[key]) return { text: 'A categoria "' + name + '" já existe.' };
    return { text: 'Criei a categoria "' + name + '".', action: (s) => { s.cats[key] = [name, nextColor()]; s.removedCats = s.removedCats.filter((k) => k !== key); } };
  }
  m = t.match(/^(?:excluir|exclua|apagar|apague|remover|remova|deletar) (?:a )?categoria (.+)$/);
  if (m) {
    const e = Object.entries(allCats()).find(([, v]) => norm(v[0]) === m[1].trim()) || Object.entries(allCats()).find(([, v]) => norm(v[0]).includes(m[1].trim()));
    if (!e) return { text: 'Não achei a categoria "' + m[1] + '".' };
    if (e[0] === 'geral') return { text: 'A categoria Geral não pode ser excluída.' };
    return { text: 'Excluí a categoria "' + e[1][0] + '". As tarefas dela foram para Geral.', action: (s) => { delete s.cats[e[0]]; if (!s.removedCats.includes(e[0])) s.removedCats.push(e[0]); s.todos.forEach((x) => { if (x.cat === e[0]) x.cat = 'geral'; }); s.recurring.forEach((x) => { if (x.cat === e[0]) x.cat = 'geral'; }); } };
  }

  m = t.match(/meta (?:do |da |de )?(.+?) (?:para|pra|em|=|de) ?(\d+(?:[.,]\d+)?)/);
  if (m) {
    const ind = findInd(m[1]);
    if (ind) { const v = parseFloat(m[2].replace(',', '.')); return { text: `Meta de ${ind.name} agora é ${fmtNum(v)}${ind.unit}.`, action: (s) => { s.inds.find((i) => i.id === ind.id).meta = v; } }; }
  }

  m = t.match(/prioridade (?:de |da |do )?(.+?) (?:para|pra|como|=) (urgente|alta|media|baixa)/);
  if (m) {
    const td = findTodo(m[1]);
    if (!td) return { text: 'Não achei a tarefa "' + m[1] + '" entre as pendentes.' };
    return { text: `Prioridade de "${td.title}" agora é ${PRIO[PR[m[2]]].name.toLowerCase()}.`, action: (s) => { s.todos.find((x) => x.id === td.id).p = PR[m[2]]; } };
  }
  m = t.match(/prazo (?:de |da |do )?(.+?) (?:para|pra|=) (.+)/);
  if (m) {
    const td = findTodo(m[1]);
    const d = parseDate(m[2]);
    if (!td) return { text: 'Não achei a tarefa "' + m[1] + '" entre as pendentes.' };
    if (!d) return { text: 'Não entendi a data. Use, por exemplo, 20/12 ou amanhã.' };
    const tm = parseTime(m[2]);
    return { text: `Prazo de "${td.title}" agora é ${br(d)}${tm ? ' às ' + tm : ''}.`, action: (s) => { const x = s.todos.find((y) => y.id === td.id); x.date = d; if (tm) x.time = tm; } };
  }

  m = t.match(/^(?:desativar|desative|pausar|pause|ativar|ative|reativar) (.+)$/);
  if (m) {
    const r = findRec(m[1]);
    if (r) { const on = !/^(desativ|paus)/.test(t); return { text: `"${r.t}" ${on ? 'ativada' : 'desativada'}.`, action: (s) => { s.recurring.find((x) => x.id === r.id).on = on; } }; }
  }
  m = t.match(/^(?:mudar|mude|muda|passar|passe|trocar|troque|mover|mova) (.+?) para (.+)$/);
  if (m) {
    const r = findRec(m[1]);
    if (r) {
      const w = WD.findIndex((x) => m[2].startsWith(x));
      if (w >= 0 && r.kind === 'weekly') return { text: `"${r.t}" agora é toda ${DOW_FULL[w]}.`, action: (s) => { s.recurring.find((x) => x.id === r.id).wday = w; } };
      const md = /ultim[ao] sexta/.test(m[2]) ? 'lastfri' : /ultimo dia/.test(m[2]) ? 'last' : (m[2].match(/dia (\d{1,2})/) || [])[1];
      if (md && r.kind === 'monthly' && (md === 'last' || md === 'lastfri' || (Number(md) >= 1 && Number(md) <= 28))) return { text: `"${r.t}" agora é: ${mdayLabel(md).toLowerCase()}.`, action: (s) => { s.recurring.find((x) => x.id === r.id).mday = String(md); } };
      const tm = parseTime(m[2]);
      if (tm) return { text: `"${r.t}" agora vai até ${tm}.`, action: (s) => { s.recurring.find((x) => x.id === r.id).time = 'Até ' + tm.replace(':00', 'h').replace(':', 'h'); } };
    }
  }

  // valor de indicador: "auditoria parnamirim novembro 91"
  const ind = findInd(t);
  const loja = findLoja(t);
  const num = t.match(/(\d+(?:[.,]\d+)?)\s*%?\s*$/);
  if (ind && loja && num && !/meta/.test(t)) {
    const mi = MONTHS.findIndex((x) => t.includes(norm(x)));
    let mk = monthKey(today());
    if (mi >= 0) { mk = mk.slice(0, 4) + '-' + String(mi + 1).padStart(2, '0'); if (mk > monthKey(today())) mk = addMonths(mk, -12); }
    const v = parseFloat(num[1].replace(',', '.'));
    return { text: `${ind.name} de ${loja} em ${MONTHS[Number(mk.slice(5)) - 1].toLowerCase()}: ${fmtNum(v)}${ind.unit}.`, action: (s) => { const i = s.inds.find((x) => x.id === ind.id); i.v[loja] = i.v[loja] || {}; i.v[loja][mk] = v; } };
  }

  // compras: "comprar 10 kg de pistache parnamirim", "lista de compras lagoa: 2 cx copo" 
  m = raw.match(/^\s*(?:comprar|compre|lista de compras(?:\s+d[aeo])?|adicionar (?:na|à|a) lista de compras|incluir nas compras)\s*:?\s+(.+)$/i);
  if (m) {
    const d = lerItem(m[1]);
    if (!d.item) return { text: 'O que é para comprar? Ex.: "comprar 10 kg de pistache parnamirim".' };
    if (!d.loja) return { text: 'Para qual loja? Repita com o nome da loja, ex.: "comprar ' + m[1].trim() + ' parnamirim" ou "… lagoa".' };
    return { text: `Na lista de compras de ${d.loja}: ${d.item}${d.qtd ? ' — ' + d.qtd.replace('.', ',') + ' ' + d.un : ''}${d.urg ? ' (urgente)' : ''}.`, action: (s) => novaCompra(s, d) };
  }


  m = raw.match(/^\s*(?:criar|crie|cria|nova|adicionar|adicione|anotar|anote|lembrar de|me lembre de)\s+(?:uma\s+)?(?:tarefa\s*:?\s*)?(.+)$/i);
  if (m && !/categoria/i.test(m[1]) && !/(aplicativo|app|tela|botao|botão|campo|menu|cor )/i.test(m[1])) {
    const n = norm(m[1]);
    const d = parseDate(n);
    const tm = parseTime(n);
    const title = stripWhen(m[1]);
    const c = classify(title);
    return { text: `Tarefa criada: "${title}"${d ? ', prazo ' + br(d) : ''}${tm ? ' às ' + tm : ''}. Categoria: ${(allCats()[c.cat] || [c.newCat ? c.newCat[1] : 'Geral'])[0]}.`, action: (s) => {
      if (c.newCat && !s.cats[c.newCat[0]]) s.cats[c.newCat[0]] = [c.newCat[1], nextColor(), 'ia'];
      s.todos.push({ id: uid(), title: title.charAt(0).toUpperCase() + title.slice(1), cat: c.cat, loja: c.loja, p: null, urgent: c.urgent, auto: true, date: d, time: tm, done: false, doneAt: '', home: true, createdAt: today() });
    } };
  }

  return { text: 'Isso eu não consigo mudar sozinho. Anotei como pedido de melhoria (Configurações › App). Quando quiser, copie a lista e traga para o Claude.', request: raw.trim() };
}

// Envia um pedido ao assistente (usado na tela Assistente e no balão flutuante).
export function enviarPedido(txt) {
  txt = String(txt || '').trim();
  if (!txt) return;
  const r = interpret(txt) || { text: HELP };
  const snap = r.action ? snapshot() : null;
  const id = uid();
  update((s2) => {
    if (r.action) r.action(s2);
    if (r.request) s2.requests.push({ text: r.request, date: today() });
    s2.chat.push({ id: uid(), role: 'me', text: txt }, { id, role: 'ai', text: r.text, action: !!r.action });
    s2.chat = s2.chat.slice(-60);
  });
  lastUndo = snap ? { id, before: snap, after: core(snapshot()) } : lastUndo;
}
export const podeDesfazer = (id) => !!(lastUndo && lastUndo.id === id);
export function desfazer(id) {
  if (!lastUndo || lastUndo.id !== id) return;
  const { chat, requests } = get();
  if (core(snapshot()) !== lastUndo.after) { lastUndo = null; toast('Não dá para desfazer: houve outras mudanças depois.'); refresh(); return; }
  restore(lastUndo.before);
  lastUndo = null;
  update((s2) => { s2.requests = requests; s2.chat = chat.concat([{ id: uid(), role: 'ai', text: 'Desfeito.' }]).slice(-60); });
  toast('Desfeito');
}
export const OLA = 'Oi! Eu ajusto categorias, prazos, prioridades, metas, indicadores e tarefas recorrentes, crio tarefas e coloco compromissos na agenda: é só descrever (o quê, dia, hora e loja). Escreva "ajuda" para ver exemplos.';

let draft = '';
// a caixa de texto cresce até ~6 linhas (Shift+Enter quebra a linha; Enter envia)
export const crescer = (el) => { if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 150) + 'px'; };
export function render() {
  const s = get();
  const msgs = s.chat.length ? s.chat : [{ id: 'hello', role: 'ai', text: OLA }];
  return {
    html: `${header('Assistente IA', 'Ajusta seus dados · pedidos viram melhorias')}
      <div class="chat" id="chat">${msgs.map((m) => `<div class="msg ${m.role === 'me' ? 'me' : 'ai'}">${esc(m.text)}${m.action && lastUndo && lastUndo.id === m.id ? `<button class="undo" data-a="undo" data-id="${m.id}">Desfazer</button>` : ''}</div>`).join('')}</div>
      <div class="composer"><textarea id="ask" rows="1" data-in="draft" data-enter="send" placeholder="Peça um ajuste ou descreva um compromisso…" autocomplete="off" aria-label="Mensagem" maxlength="6000">${esc(draft)}</textarea><button data-a="send" aria-label="Enviar">${icon('send', 20)}</button></div>`,
    after: () => { window.scrollTo(0, document.body.scrollHeight); },
    on: {
      draft: (v, _d, el) => { draft = v; crescer(el); },
      send: () => {
        const txt = (document.getElementById('ask')?.value || draft).trim();
        if (!txt) return;
        draft = '';
        enviarPedido(txt);
        refresh(); // de novo, agora com o botão Desfazer
        setTimeout(() => { window.scrollTo(0, document.body.scrollHeight); document.getElementById('ask')?.focus(); }, 30);
      },
      undo: (d) => desfazer(d.id)
    }
  };
}
export { LOJAS };
