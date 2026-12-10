// Compras das lojas. Fluxo claro, sempre na mesma ordem:
//   1 A comprar  →  2 Pedido feito  →  3 Recebido
//   e, quando não dá para seguir, ⏸ Aguardando — sempre com um motivo (ex.: aguardando orçamento).
// Organização por loja e por etapa (a comprar, pedido, aguardando, recebido).
// Compras recorrentes (semanal, quinzenal, mensal, a cada X dias) entram sozinhas em "A comprar".
import { get, update, LOJAS } from '../store.js';
import { header, icon, tabs, chips, lojaTabs, lojaEscolha, opcoesDaLinha, refresh, openSheet, closeSheet, renderSheet, toast, comDesfazer, bar, pctColor } from '../ui.js';
import { today, br, esc, uid, norm, monthKey, addDays, addMonths, monthName, weekStart, monthLen, diffDays, dow, DOW_FULL, DOW_SHORT, janelas, fimDoMes } from '../util.js';
import { LOJA_TABS } from './pessoas.js';
import { toggleTodo } from '../logic.js';

// ---------- Categorias (padrão + personalizadas) ----------
const CATS_PADRAO = [
  ['insumos', 'Insumos', '#B07C12', ['acucar', 'farinha', 'chocolate', 'cobertura', 'pasta', 'base', 'glucose', 'leite em po', 'casquinha', 'cone', 'calda', 'avela', 'pistache', 'nutella', 'baunilha', 'essencia', 'emulsific', 'estabiliz', 'granulado', 'confeito', 'fruta congelada', 'polpa']],
  ['hortifruti', 'Hortifruti', '#2F8A4E', ['tomate', 'cebola', 'alface', 'batata', 'fruta', 'limao', 'banana', 'morango', 'abacaxi', 'laranja', 'alho', 'pimentao', 'cenoura', 'verdura', 'legume', 'manga', 'maracuja', 'uva', 'maca', 'melancia', 'coco', 'hortela']],
  ['carnes', 'Carnes', '#C9372C', ['carne', 'frango', 'peixe', 'camarao', 'bacon', 'linguica', 'presunto', 'peito', 'picanha', 'costela', 'hamburguer', 'salsicha', 'file']],
  ['laticinios', 'Laticínios e ovos', '#2F6BFF', ['leite', 'queijo', 'mussarela', 'manteiga', 'iogurte', 'creme de leite', 'requeijao', 'nata', 'ovo', 'chantilly', 'cream cheese']],
  ['bebidas', 'Bebidas', '#8B5CF6', ['refrigerante', 'suco', 'agua', 'cerveja', 'coca', 'guarana', 'cha ', 'energetico', 'vinho', 'refri']],
  ['mercearia', 'Mercearia', '#E8A317', ['arroz', 'feijao', 'oleo', 'sal ', 'macarrao', 'molho', 'tempero', 'azeite', 'vinagre', 'cafe', 'biscoito', 'pao', 'trigo']],
  ['descartaveis', 'Descartáveis e embalagens', '#0EA5A4', ['copo', 'colher', 'guardanapo', 'pote', 'tampa', 'sacola', 'embalagem', 'canudo', 'papel toalha', 'luva', 'touca', 'filme', 'aluminio', 'bobina', 'prato', 'garfo', 'faca descart', 'saco']],
  ['limpeza', 'Limpeza', '#14B8A6', ['detergente', 'sabao', 'desinfetante', 'alcool', 'sanitaria', 'esponja', 'pano', 'vassoura', 'rodo', 'lixo', 'multiuso', 'cloro', 'limpador', 'desengordurante']],
  ['outros', 'Outros', '#86868B', []]
];
const PALETA = ['#B07C12', '#2F8A4E', '#C9372C', '#2F6BFF', '#8B5CF6', '#E8A317', '#0EA5A4', '#14B8A6', '#EC4899', '#6366F1', '#F97316', '#86868B'];
// lista atual: { k, l, cor, ws } — "Outros" sempre existe e fica por último
export function cats() {
  const salvas = get().comprasCats;
  const lista = salvas && salvas.length ? salvas : CATS_PADRAO.map(([k, l, cor, ws]) => ({ k, l, cor, ws }));
  const outros = lista.find((c) => c.k === 'outros') || { k: 'outros', l: 'Outros', cor: '#86868B', ws: [] };
  return lista.filter((c) => c.k !== 'outros').concat(outros);
}
const catDe = (k) => cats().find((c) => c.k === k) || cats()[cats().length - 1];
export function adivinharCat(item) {
  const n = ' ' + norm(item) + ' ';
  for (const c of cats()) if ((c.ws || []).some((w) => n.includes(w)) || (c.k.startsWith('u_') && n.includes(norm(c.l)))) return c.k;
  return 'outros';
}
// altera as categorias (na primeira vez, copia as padrão para poder editar)
function mudarCats(fn) { update((st) => { st.comprasCats = cats().map((c) => ({ ...c, ws: [...(c.ws || [])] })); fn(st.comprasCats, st); }); }

// ---------- Ler o que foi digitado ----------
// "10 kg de carne moída", "carne moída 10kg", "2 cx copo 300ml", "pistache"
const UNS = ['un', 'kg', 'g', 'L', 'ml', 'cx', 'pct', 'fd', 'dz'];
const UN_RE = '(kg|g|gr|l|lt|litros?|ml|un|und|unid|unidades?|cx|caixas?|pct|pacotes?|fd|fardos?|dz|duzias?)';
const UN_MAP = { gr: 'g', l: 'L', lt: 'L', litro: 'L', litros: 'L', und: 'un', unid: 'un', unidade: 'un', unidades: 'un', caixa: 'cx', caixas: 'cx', pacote: 'pct', pacotes: 'pct', fardo: 'fd', fardos: 'fd', duzia: 'dz', duzias: 'dz' };
export function lerItem(txt) {
  let s = String(txt || '').trim();
  const loja = /parnamirim/i.test(s) ? 'Parnamirim' : /lagoa/i.test(s) ? 'Lagoa Mall' : '';
  const urg = /\burgente\b/i.test(s);
  s = s.replace(/\b(no|na|do|da|para|pra)?\s*(parnamirim|lagoa mall|lagoa)\b/gi, ' ').replace(/\burgente\b/gi, ' ').replace(/^\s*(comprar|compre|pedir|peca|pedido de)\s+/i, '').replace(/\s+/g, ' ').trim();
  let qtd = '', un = 'un', m;
  if ((m = s.match(new RegExp('^(\\d+(?:[.,]\\d+)?)\\s*' + UN_RE + '?\\.?\\s+(?:de\\s+)?(.+)$', 'i')))) { qtd = m[1]; un = m[2] ? (UN_MAP[norm(m[2])] || norm(m[2])) : 'un'; s = m[3]; }
  else if ((m = s.match(new RegExp('^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s*' + UN_RE + '?$', 'i')))) { s = m[1]; qtd = m[2]; un = m[3] ? (UN_MAP[norm(m[3])] || norm(m[3])) : 'un'; }
  if (un === 'l') un = 'L';
  const item = s.charAt(0).toUpperCase() + s.slice(1);
  return { item, qtd: qtd.replace(',', '.'), un, loja, urg, cat: adivinharCat(item) };
}
export function novaCompra(st, d) {
  (st.compras = st.compras || []).push({ id: uid(), loja: d.loja || LOJAS[0], item: d.item, qtd: d.qtd || '', un: d.un || 'un', cat: d.cat || adivinharCat(d.item), forn: d.forn || '', status: 'comprar', urg: !!d.urg, para: d.para || '', obs: d.obs || '', criado: today(), pedidoEm: '', recebidoEm: '', recId: d.recId || '', motivo: '', desde: '', previsao: '' });
}
export const comprasAbertas = (loja) => (get().compras || []).filter((c) => c.status !== 'recebido' && (!loja || c.loja === loja));
const qtdTxt = (c) => (c.qtd ? String(c.qtd).replace('.', ',') + ' ' + c.un : '');

// ---------- Compras recorrentes (automação) ----------
// Entram sozinhas em "A comprar" na data (ou alguns dias antes). Não duplica:
// se a anterior ainda não foi recebida, não cria outra.
const FREQS = [['semanal', 'Semanal'], ['quinzenal', 'Quinzenal'], ['mensal', 'Mensal'], ['dias', 'A cada X dias']];
const ANTES = [[0, 'No dia'], [1, '1 dia antes'], [2, '2 dias antes'], [3, '3 dias antes'], [7, '1 semana antes']];
const p2 = (n) => String(n).padStart(2, '0');
function vencDoPeriodo(r, ref) {
  if (r.freq === 'semanal') return addDays(weekStart(ref), Number(r.wday) || 0);
  if (r.freq === 'mensal') { const mk = monthKey(ref); const len = monthLen(mk); return mk + '-' + p2(r.mday === 'ultimo' ? len : Math.min(len, Number(r.mday) || 1)); }
  const passo = r.freq === 'quinzenal' ? 14 : Math.max(1, Number(r.n) || 7);
  const k = Math.floor(diffDays(ref, r.inicio) / passo);
  return addDays(r.inicio, Math.max(0, k) * passo);
}
const usaInicio = (r) => r.freq === 'quinzenal' || r.freq === 'dias';
const gerado = (r, due) => (r.gerados || []).includes(r.id + '|' + due);
export function proximaRec(r) {
  const t = today();
  for (let i = 0; i < 400; i++) {
    const d = addDays(t, i);
    if (vencDoPeriodo(r, d) !== d || d < (r.criado || t) || (usaInicio(r) && d < r.inicio)) continue;
    if (!gerado(r, d)) return d;
  }
  return '';
}
export function freqTxt(r) {
  if (r.freq === 'semanal') return 'Toda ' + DOW_FULL[Number(r.wday) || 0];
  if (r.freq === 'mensal') return r.mday === 'ultimo' ? 'Último dia do mês' : 'Todo dia ' + r.mday;
  if (r.freq === 'quinzenal') return 'A cada 15 dias';
  return 'A cada ' + r.n + ' dias';
}
export function gerarRecorrentes() {
  const s = get();
  const t = today();
  const novos = [];
  for (const r of s.comprasRec || []) {
    if (!r.ativo) continue;
    for (const ref of [t, addDays(t, Number(r.antes) || 0)]) {
      const due = vencDoPeriodo(r, ref);
      if (due < (r.criado || t) || (usaInicio(r) && due < r.inicio)) continue;
      if (addDays(due, -(Number(r.antes) || 0)) > t || gerado(r, due) || novos.some((x) => x.r.id === r.id && x.due === due)) continue;
      novos.push({ r, due });
    }
  }
  if (!novos.length) return 0;
  update((st) => {
    for (const { r, due } of novos) {
      const rr = st.comprasRec.find((x) => x.id === r.id);
      rr.gerados = (rr.gerados || []).concat(r.id + '|' + due).slice(-24);
      const aberto = (st.compras || []).some((c) => c.recId === r.id && c.status !== 'recebido');
      if (!aberto) novaCompra(st, { ...r, para: due, urg: false, obs: '', recId: r.id });
    }
  });
  return novos.length;
}

// ---------- Etapas ----------
const ETAPAS = [
  ['comprar', 'A comprar', 'Use o botão ao lado de cada item: “Comprei” quando comprar ou pedir (fica Pedido feito, aguardando chegar) e “Chegou” quando receber.'],
  ['recebido', 'Recebido', 'O que chegou neste mês. Use “Comprar de novo” para repetir um item.'],
];
export const MOTIVOS = ['Aguardando orçamento', 'Aguardando aprovação', 'Sem estoque no fornecedor', 'Fornecedor não respondeu', 'Atraso na entrega', 'Sem verba no momento', 'Aguardando melhor preço'];

const ui = { loja: 'Todos', aba: 'comprar', lojaNova: LOJAS[0] };

// Indicador do mês, por loja (igual ao da Manutenção): só fica em 100% quando tudo chegou (Recebido).
// O que ainda está para comprar, pedido, aguardando ou jogado para outra janela continua pendente.
// Prazo: a data "para"; sem data, 7 dias depois de entrar (urgente: 1 dia; pedido: 7 dias depois do pedido).
export const prazoCompra = (c) => c.para || addDays(c.status === 'pedido' && c.pedidoEm ? c.pedidoEm : c.criado || today(), c.urg ? 1 : 7);
export function comprasIndicador(loja) {
  const t = today();
  const xs = (get().compras || []).filter((c) => !loja || loja === 'Todos' || c.loja === loja);
  const recebidos = xs.filter((c) => c.status === 'recebido' && monthKey(c.recebidoEm || t) === monthKey(t));
  const abertos = xs.filter((c) => c.status !== 'recebido');
  const aguardando = abertos.filter((c) => c.status === 'aguardando').length;
  const atrasados = abertos.filter((c) => c.status !== 'aguardando' && prazoCompra(c) < t).length;
  const tot = recebidos.length + abertos.length, pend = abertos.length; // só 100% quando tudo chegou
  return { pct: !tot ? 100 : pend ? Math.min(99, Math.floor((recebidos.length / tot) * 100)) : 100, tot, pend, emDia: recebidos.length, atrasados, aguardando, recebidos: recebidos.length };
}

export function render() {
  const s = get();
  const t = today();
  const todas = s.compras || [];
  const naLoja = (c) => ui.loja === 'Todos' || c.loja === ui.loja;
  const lista = todas.filter(naLoja);
  const por = {
    // tudo que ainda não chegou fica em A comprar (inclusive os antigos marcados como pedido ou aguardando)
    comprar: lista.filter((c) => c.status !== 'recebido'),
    recebido: lista.filter((c) => c.status === 'recebido' && monthKey(c.recebidoEm || t) === monthKey(t)).sort((a, b) => (b.recebidoEm || '').localeCompare(a.recebidoEm || ''))
  };
  const urg = por.comprar.filter((c) => c.urg).length;
  por.rec = (s.comprasRec || []).filter((r) => ui.loja === 'Todos' || r.loja === ui.loja);
  const recs = (s.comprasRec || []).filter((r) => ui.loja === 'Todos' || r.loja === ui.loja).sort((a, b) => (b.ativo - a.ativo) || (proximaRec(a) || '9').localeCompare(proximaRec(b) || '9'));
  const abertos = (l) => todas.filter((c) => c.status !== 'recebido' && (l === 'Todos' || c.loja === l)).length;

  // carrinhos: tarefas do To Do/Meu dia com os itens que você vai comprar numa data
  const carrinhos = (s.todos || []).filter((x) => Array.isArray(x.compras) && !x.done).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  const noCarrinho = (c) => carrinhos.find((x) => x.compras.includes(c.id));
  const ordem = (a, b) => (b.urg - a.urg) || (a.para || '9').localeCompare(b.para || '9') || a.item.localeCompare(b.item);
  const linha = (c) => {
    const late = c.para && c.para < t && c.status !== 'recebido';
    const meta = [qtdTxt(c), c.forn, ui.loja === 'Todos' ? c.loja : '', c.recId ? '↻' : ''].filter(Boolean).join(' · ');
    let tag = '', cls = '';
    const car = c.status !== 'recebido' && noCarrinho(c);
    if (car) { tag = '🛒 Carrinho · ' + (car.date === t ? 'hoje' : br(car.date)); cls = car.date < t ? 'late' : 'soon'; }
    else if (c.status === 'pedido') { tag = 'Pedido feito' + (c.pedidoEm ? ' · ' + br(c.pedidoEm) : '') + ' · aguardando chegar'; cls = 'soon'; }
    else if (c.status === 'aguardando' && c.motivo) { tag = c.motivo; cls = 'soon'; }
    else if (c.status === 'recebido') tag = 'Recebido ' + br(c.recebidoEm) + (c.peloCarrinho ? ' · carrinho' : '');
    else if (c.urg) { tag = 'Urgente'; cls = 'late'; }
    else if (c.para) { tag = (late ? 'Atrasado ' : 'Para ') + br(c.para); cls = late ? 'late' : ''; }
    // botão lateral de status: A comprar → Comprei (pedido feito, aguardando chegar) → Chegou (recebido)
    const acoes = c.status === 'recebido' ? `<button class="pill cp-ac" data-a="denovo" data-id="${c.id}">Comprar de novo</button>`
      : c.status === 'pedido' ? `<button class="cp-st chegou" data-a="receber" data-id="${c.id}" title="Chegou: vai para Recebido">${icon('check', 13)} Chegou</button>`
      : `<button class="cp-st" data-a="pedir" data-id="${c.id}" title="Já comprei / pedi: fica aguardando chegar">${icon('cart', 13)} Comprei</button>`;
    const cor = c.status === 'recebido' ? 'var(--green)' : c.status === 'pedido' ? 'var(--amber)' : c.urg ? 'var(--red)' : 'var(--line-2)';
    return `<div class="tl tl-link ${c.status === 'recebido' ? 'done' : ''}" data-a="abrir" data-id="${c.id}">
      <span class="dot" style="background:${cor};margin:0 6px 0 4px" role="img" aria-label="${c.status === 'recebido' ? 'Recebido' : c.status === 'pedido' ? 'Pedido feito' : 'A comprar'}"></span>
      <span class="tl-t">${esc(c.item)}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</span>
      ${tag ? (car ? `<button class="tl-d ${cls}" data-a="carAbrir" data-id="${car.id}" title="Abrir o carrinho">${esc(tag)}</button>` : `<span class="tl-d ${cls}">${esc(tag)}</span>`) : ''}${acoes}</div>`;
  };
  // lista simples: urgentes primeiro, depois pelo prazo e pelo nome
  const agrupar = (xs) => (xs.length ? `<div class="tlist">${xs.slice().sort(ordem).map(linha).join('')}</div>` : '');

  const addRow = ui.aba === 'comprar' ? `<div class="cp-add"><label class="cp-add-l" for="compra-nova">${icon('plus', 15)} Novo item para comprar</label>
      <div class="cp-add-c"><input id="compra-nova" data-enter="add" placeholder="Digite aqui · ex.: 10 kg de pistache, 2 cx copo 300ml urgente" autocomplete="off" maxlength="140"><button class="btn primary" data-a="addBtn">Adicionar</button></div></div>
      ${ui.loja === 'Todos' ? `<div class="row compra-loja"><span class="tiny">Para a loja:</span>${lojaEscolha(LOJAS, ui.lojaNova, 'lojaNova')}</div>` : ''}` : '';
  if (ui.aba !== 'recebido') ui.aba = 'comprar';
  const vazio = { comprar: 'Nada para comprar. Adicione itens acima.', recebido: 'Nada recebido neste mês.' }[ui.aba];
  const recRow = (r) => { const px = proximaRec(r); return `<div class="tl tl-link ${r.ativo ? '' : 'done'}" data-a="recAbrir" data-id="${r.id}">
      <span class="tl-t">${esc(r.item)}<span class="tl-m">${esc([qtdTxt(r), freqTxt(r), r.forn, ui.loja === 'Todos' ? r.loja : ''].filter(Boolean).join(' · '))}</span></span>
      <span class="tl-d">${r.ativo ? (px ? 'Próxima ' + br(px) : '—') : 'Pausada'}</span></div>`; };
  const corpo = ui.aba === 'recebido' ? (por.recebido.length ? `<div class="tlist">${por.recebido.map(linha).join('')}</div>` : '')
    : agrupar(por.comprar);
  const etapa = ETAPAS.find((e) => e[0] === ui.aba) || ETAPAS[0];

  // três abas: A comprar, Recebido e Recorrentes
  const abas = `<div class="seg cp-abas" role="group" aria-label="Compras">${ETAPAS.map(([k, l]) => `<button class="${ui.aba === k ? 'on' : ''}" data-a="aba" data-v="${k}" aria-pressed="${ui.aba === k}">${esc(l)}${por[k].length ? ` <em class="at-n">${por[k].length}</em>` : ''}</button>`).join('')}</div>`;

  // em dia no mês, por loja: uma linha discreta (o detalhe fica ao passar o mouse)
  const indLoja = (l) => {
    const ind = comprasIndicador(l);
    const det = ind.tot ? [ind.recebidos + ' de ' + ind.tot + ' recebido' + (ind.tot > 1 ? 's' : ''), ind.pend ? ind.pend + ' pendente' + (ind.pend > 1 ? 's' : '') : '', ind.atrasados ? ind.atrasados + ' atrasado' + (ind.atrasados > 1 ? 's' : '') : ''].filter(Boolean).join(' · ') : 'nenhuma compra no mês';
    return `<span class="cp-ind" title="${esc(det)}"><span>${esc(l)}</span><span class="cp-ind-b">${bar(ind.pct, pctColor(ind.pct), 4)}</span><b style="color:${pctColor(ind.pct)}">${ind.pct}%</b></span>`;
  };
  const fechC = (s.fechCompras || {})[monthKey(t)];
  const indLinha = `<div class="cp-inds" title="Só fica em 100% quando tudo chegou. O que foi para outra janela continua pendente."><span class="tiny">Concluído no mês</span>${(ui.loja === 'Todos' ? LOJAS : [ui.loja]).map(indLoja).join('')}<span class="grow"></span><button class="pill" data-a="encerrar">${fechC ? '✓ Encerrado em ' + br(fechC.dia) : 'Encerrar o mês'}</button></div>`;

  return {
    html: `${header('Compras', por.comprar.length ? `${por.comprar.length} a comprar${urg ? ' · ' + urg + ' urgente' + (urg > 1 ? 's' : '') : ''}` : 'Listas de compras das lojas')}
      ${lojaTabs(LOJAS, ui.loja, abertos, 'loja')}
      ${indLinha}
      <div class="dia-grid cp-grid">
      <section class="card">
        <div class="cp-barra">${abas}<span class="grow"></span>
          ${ui.aba === 'comprar' ? `<button class="btn primary" data-a="carrinho" title="Escolher o que vai comprar e a data: vira uma tarefa no To Do e no Meu dia">${icon('cart', 15)} Montar carrinho</button><button class="btn" data-a="copiar" title="Copiar a lista para mandar no WhatsApp">${icon('text', 15)} Copiar</button>` : ''}
</div>
        ${addRow}${corpo || `<div class="empty">${vazio}</div>`}
        <div class="tiny mt8">${esc(etapa[2])}</div></section>
      <section class="card"><div class="card-h"><span class="t">↻ Recorrentes</span><button class="pill" data-a="recNova">${icon('plus', 13)} Nova</button></div>
        <div class="tlist">${recs.map(recRow).join('') || '<div class="tiny">Nenhuma ainda. Ex.: pistache todo dia 1, copos toda segunda.</div>'}</div>
        <div class="tiny mt8">Entram sozinhas em A comprar na data marcada.</div></section>
      </div>
      <button class="fab" data-a="novaCompra" aria-label="Nova compra">${icon('plus', 24)}<span class="fab-l">Nova compra</span></button>`,
    on: {
      loja: (d) => { ui.loja = d.v; if (d.v !== 'Todos') ui.lojaNova = d.v; refresh(); },
      aba: (d) => { ui.aba = d.v; refresh(); },
      lojaNova: (d) => { ui.lojaNova = d.v; refresh(); setTimeout(() => document.getElementById('compra-nova')?.focus(), 20); },
      novaCompra: () => {
        const foca = () => { const i = document.getElementById('compra-nova'); if (!i) return; i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus(); };
        if (ui.aba !== 'comprar') { ui.aba = 'comprar'; refresh(); setTimeout(foca, 30); } else foca();
      },
      addBtn: () => { const i = document.getElementById('compra-nova'); if (!i) return; if (!i.value.trim()) { i.focus(); toast('Escreva o item no campo'); return; } i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); },
      add: (v) => {
        if (!String(v || '').trim()) return;
        const d = lerItem(v);
        if (!d.item) return;
        d.loja = d.loja || (ui.loja !== 'Todos' ? ui.loja : ui.lojaNova);
        update((st) => novaCompra(st, d));
        toast(d.item + ' · ' + d.loja + (d.qtd ? ' · ' + qtdTxt(d) : '') + ' · em A comprar');
        setTimeout(() => document.getElementById('compra-nova')?.focus(), 30);
      },
      receber: (d) => {
        const c = (get().compras || []).find((x) => x.id === d.id);
        if (!c) return;
        comDesfazer('compra:' + d.id, `[data-a="receber"][data-id="${d.id}"]`, 'concluir', () => mudar(d.id, { status: 'recebido', recebidoEm: today() }), c.item + ' recebido');
      },
      pedir: (d) => { mudar(d.id, { status: 'pedido', pedidoEm: today(), motivo: '', desde: '', previsao: '' }); toast('Pedido feito · aguardando chegar'); },
      travar: (d) => pedirMotivo(d.id),
      retomar: (d) => { mudar(d.id, { status: 'comprar', motivo: '', desde: '', previsao: '' }); toast('De volta em A comprar'); },
      denovo: (d) => { const c = (get().compras || []).find((x) => x.id === d.id); if (!c) return; update((st) => novaCompra(st, { ...c, urg: false, para: '' })); toast(c.item + ' voltou para A comprar'); },
      abrir: (d) => abrirCompra(d.id),
      carrinho: () => montarCarrinho(null),
      carAbrir: (d) => montarCarrinho(d.id),
      recNova: () => abrirRec(null, { loja: ui.loja !== 'Todos' ? ui.loja : ui.lojaNova }),
      recAbrir: (d) => abrirRec(d.id),
      cats: () => abrirCats(),
      copiar: () => copiarLista(por[ui.aba]),
      encerrar: () => encerrarMesCompras(),
      adiar: (d) => adiar(d.id),
      menu: menuCompras
    }
  };
}

function mudar(id, campos) { update((st) => { const y = (st.compras || []).find((x) => x.id === id); if (y) Object.assign(y, campos); }); }

// ---------- Aguardando: sempre com motivo ----------
function pedirMotivo(id) {
  const c = (get().compras || []).find((x) => x.id === id);
  if (!c) return;
  const st = { motivo: c.motivo && !MOTIVOS.includes(c.motivo) ? 'outro' : c.motivo || '', outro: c.motivo && !MOTIVOS.includes(c.motivo) ? c.motivo : '', previsao: c.previsao || '' };
  openSheet(() => ({
    html: `<div class="sheet-t">Por que não deu para seguir?</div>
      <div class="small mb8"><b>${esc(c.item)}</b>${qtdTxt(c) ? ' · ' + esc(qtdTxt(c)) : ''} · ${esc(c.loja)}. O item continua nas pendências, na etapa ⏸ Aguardando, com o motivo à vista.</div>
      <div class="field"><span class="lbl">Motivo</span>${chips(MOTIVOS.map((m) => ({ v: m, label: m, on: st.motivo === m })).concat([{ v: 'outro', label: 'Outro…', on: st.motivo === 'outro' }]), 'mot')}</div>
      ${st.motivo === 'outro' ? `<div class="field"><input id="m-outro" data-in="outro" value="${esc(st.outro)}" placeholder="Escreva o motivo" maxlength="80"></div>` : ''}
      <div class="field"><label for="m-prev">Previsão para retomar (opcional)</label><input id="m-prev" type="date" data-in="prev" value="${esc(st.previsao)}" min="${today()}"></div>
      <div class="tiny">Se a previsão passar, o item fica em vermelho e aparece nas sugestões do Início para você cobrar.</div>
      <div class="actions"><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="ok">⏸ Colocar em Aguardando</button></div>`,
    on: {
      mot: (x) => { st.motivo = x.v; renderSheet(); if (x.v === 'outro') setTimeout(() => document.getElementById('m-outro')?.focus(), 20); },
      outro: (v) => { st.outro = v; }, prev: (v) => { st.previsao = v; },
      fechar: () => closeSheet(),
      ok: () => {
        const motivo = st.motivo === 'outro' ? st.outro.trim() : st.motivo;
        if (!motivo) { toast('Escolha ou escreva o motivo'); return; }
        mudar(id, { status: 'aguardando', motivo, desde: c.status === 'aguardando' && c.desde ? c.desde : today(), previsao: st.previsao, antes: c.status === 'aguardando' ? c.antes : c.status });
        closeSheet(); toast('⏸ Aguardando · ' + motivo);
      }
    }
  }));
}

// ---------- Copiar lista (WhatsApp) ----------
function copiarLista(xs) {
  if (!xs.length) { toast('A lista está vazia'); return; }
  const porLoja = {};
  for (const c of xs) (porLoja[c.loja] = porLoja[c.loja] || []).push(c);
  const ordemCat = cats().map((c) => c.l);
  const txt = Object.entries(porLoja).map(([l, cs]) => {
    const g = {};
    for (const c of cs) { const k = c.forn || 'Sem fornecedor'; (g[k] = g[k] || []).push(c); }
    const pos = (k) => { const i = ordemCat.indexOf(k); return i < 0 ? 99 : i; };
    return `*Compras · ${l}* (${br(today())})\n` + Object.entries(g).sort((a, b) => pos(a[0]) - pos(b[0]) || a[0].localeCompare(b[0])).map(([k, ys]) => (Object.keys(g).length === 1 && k === 'Sem fornecedor' ? '\n' : `\n_${k}_\n`) + ys.map((c) => `• ${c.item}${c.qtd ? ' — ' + qtdTxt(c) : ''}${c.urg ? ' (URGENTE)' : ''}`).join('\n')).join('\n');
  }).join('\n\n');
  const ok = () => toast('Lista copiada. É só colar no WhatsApp.');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, () => fallbackCopiar(txt, ok));
  else fallbackCopiar(txt, ok);
}
function fallbackCopiar(txt, ok) {
  const a = document.createElement('textarea'); a.value = txt; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select();
  try { document.execCommand('copy'); ok(); } catch (e) { toast('Não consegui copiar'); }
  a.remove();
}

// ---------- Editar item ----------
function abrirCompra(id) {
  const ex = (get().compras || []).find((c) => c.id === id);
  if (!ex) return;
  const d = { ...ex };
  const forns = [...new Set((get().compras || []).map((c) => c.forn).filter(Boolean))].sort();
  const stTxt = d.status === 'recebido' ? 'Recebido' + (d.recebidoEm ? ' em ' + br(d.recebidoEm) : '') : d.status === 'pedido' ? 'Pedido feito' + (d.pedidoEm ? ' em ' + br(d.pedidoEm) : '') + ' · aguardando chegar' : 'A comprar';
  openSheet(() => ({
    html: `<div class="sheet-t">Item de compra</div>
      <div class="fx-atual"><b>Status:</b> ${esc(stTxt)}</div>
      <div class="field"><input id="c-item" data-in="item" value="${esc(d.item)}" placeholder="O que comprar" maxlength="100"></div>
      <div class="grid2"><div class="field"><label for="c-q">Quantidade</label><input id="c-q" data-in="qtd" inputmode="decimal" value="${esc(String(d.qtd || '').replace('.', ','))}" placeholder="Ex.: 10"></div>
        <div class="field"><span class="lbl">Unidade</span>${chips(UNS.map((u) => ({ v: u, label: u, on: d.un === u })), 'un')}</div></div>
      <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja)}</div>
      <div class="grid2"><div class="field"><label for="c-f">Fornecedor</label><input id="c-f" data-in="forn" list="c-forns" value="${esc(d.forn)}" placeholder="Opcional"><datalist id="c-forns">${forns.map((f) => `<option value="${esc(f)}">`).join('')}</datalist></div>
        <div class="field"><label for="c-p">Precisa até</label><input id="c-p" type="date" data-in="para" value="${esc(d.para)}"></div></div>
      <div class="field"><span class="lbl">Prioridade</span>${chips([{ v: '', label: 'Normal', on: !d.urg }, { v: '1', label: 'Urgente', on: d.urg, danger: true }], 'urg')}</div>
      <div class="field"><label for="c-o">Observações</label><input id="c-o" data-in="obs" value="${esc(d.obs)}" placeholder="Marca, tamanho, preço combinado…"></div>
      <div class="actions" style="flex-wrap:wrap;justify-content:flex-start">
        ${d.status === 'comprar' || d.status === 'aguardando' ? '<button class="btn" data-a="pedir">Comprei (pedido feito)</button>' : ''}
        ${d.status === 'pedido' ? '<button class="btn" data-a="chegou">Chegou</button><button class="btn" data-a="voltar">Voltar para A comprar</button>' : ''}
        ${d.status === 'recebido' ? '<button class="btn" data-a="voltar">Voltar para A comprar</button>' : ''}
        ${d.status !== 'recebido' ? '<button class="btn" data-a="adiar">Não deu · outra janela</button>' : ''}
        ${!d.recId ? '<button class="btn" data-a="tornarRec">↻ Tornar recorrente</button>' : ''}
      </div>
      <div class="actions"><button class="btn danger" data-a="del">Excluir</button><span class="grow"></span><button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      item: (v) => { d.item = v; }, qtd: (v) => { d.qtd = v.replace(',', '.'); }, forn: (v) => { d.forn = v; }, para: (v) => { d.para = v; }, obs: (v) => { d.obs = v; },
      un: (x) => { d.un = x.v; renderSheet(); }, cat: (x) => { d.cat = x.v; renderSheet(); }, loja: (x) => { d.loja = x.v; renderSheet(); }, urg: (x) => { d.urg = !!x.v; renderSheet(); },
      pedir: () => { salvar(); mudar(id, { status: 'pedido', pedidoEm: today(), motivo: '', desde: '', previsao: '' }); closeSheet(); toast('Pedido feito · aguardando chegar'); },
      chegou: () => { salvar(); mudar(id, { status: 'recebido', recebidoEm: today() }); closeSheet(); toast(d.item + ' recebido'); },
      adiar: () => { salvar(); adiar(id); },
      tornarRec: () => abrirRec(null, { item: d.item, qtd: d.qtd, un: d.un, cat: d.cat, loja: d.loja, forn: d.forn }),
      voltar: () => { salvar(); mudar(id, { status: 'comprar', pedidoEm: '', recebidoEm: '', motivo: '', desde: '', previsao: '' }); closeSheet(); toast('De volta em A comprar'); },
      del: () => { closeSheet(); comDesfazer('compra-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { st.compras = st.compras.filter((c) => c.id !== id); }), d.item + ' excluído'); },
      save: () => { if (!d.item.trim()) { toast('Escreva o item'); return; } salvar(); closeSheet(); toast('Salvo'); }
    }
  }));
  function salvar() { if (d.item.trim()) mudar(id, { item: d.item.trim(), qtd: d.qtd, un: d.un, cat: d.cat, loja: d.loja, forn: (d.forn || '').trim(), para: d.para, urg: d.urg, obs: d.obs }); }
}

// ---------- Compra recorrente ----------
function abrirRec(id, preset = {}) {
  const ex = id ? (get().comprasRec || []).find((r) => r.id === id) : null;
  const t = today();
  const d = ex ? { ...ex } : { item: '', qtd: '', un: 'un', cat: '', loja: LOJAS[0], forn: '', freq: 'mensal', wday: dow(t), mday: String(Math.min(28, Number(t.slice(8)))), n: 7, inicio: t, antes: 1, ativo: true, ...preset };
  if (!d.cat && d.item) d.cat = adivinharCat(d.item);
  openSheet(() => {
    const prev = d.item ? proximaRec({ ...d, id: d.id || 'previa', criado: ex ? ex.criado : t, gerados: ex ? ex.gerados : [] }) : '';
    return {
      html: `<div class="sheet-t">${ex ? 'Compra recorrente' : 'Nova compra recorrente'}</div>
        <div class="field"><input id="r-item" data-in="item" value="${esc(d.item)}" placeholder="O que comprar · ex.: 10 kg de pistache" maxlength="100"></div>
        <div class="grid2"><div class="field"><label for="r-q">Quantidade</label><input id="r-q" data-in="qtd" inputmode="decimal" value="${esc(String(d.qtd || '').replace('.', ','))}" placeholder="Ex.: 10"></div>
          <div class="field"><span class="lbl">Unidade</span>${chips(UNS.map((u) => ({ v: u, label: u, on: d.un === u })), 'un')}</div></div>
        <div class="field"><span class="lbl">Loja</span>${lojaEscolha(LOJAS, d.loja)}</div>
        <div class="field"><label for="r-f">Fornecedor (opcional)</label><input id="r-f" data-in="forn" value="${esc(d.forn)}"></div>
        <div class="field"><span class="lbl">Repete</span>${chips(FREQS.map(([v, l]) => ({ v, label: l, on: d.freq === v })), 'freq')}</div>
        ${d.freq === 'semanal' ? `<div class="field"><span class="lbl">Dia da semana</span>${chips(DOW_SHORT.map((l, i) => ({ v: String(i), label: l, on: Number(d.wday) === i })), 'wday')}</div>` : ''}
        ${d.freq === 'mensal' ? `<div class="field"><span class="lbl">Dia do mês</span><div class="row" style="gap:8px;flex-wrap:wrap"><input type="number" min="1" max="28" data-ch="mday" value="${d.mday === 'ultimo' ? '' : esc(d.mday)}" style="width:90px" aria-label="Dia do mês">${chips([{ v: 'ultimo', label: 'Último dia do mês', on: d.mday === 'ultimo' }], 'ultimo')}</div></div>` : ''}
        ${d.freq === 'dias' ? `<div class="field"><label for="r-n">A cada quantos dias</label><input id="r-n" type="number" min="1" max="120" data-ch="n" value="${esc(d.n)}" style="width:110px"></div>` : ''}
        ${usaInicio(d) ? `<div class="field"><label for="r-i">Primeira data</label><input id="r-i" type="date" data-ch="inicio" value="${esc(d.inicio)}"></div>` : ''}
        <div class="field"><span class="lbl">Entrar na lista</span>${chips(ANTES.map(([v, l]) => ({ v: String(v), label: l, on: Number(d.antes) === v })), 'antes')}</div>
        ${prev ? `<div class="fx-atual">↻ ${esc(freqTxt(d))} · próxima entrada em <b>${br(addDays(prev, -(Number(d.antes) || 0)))}</b> (para ${br(prev)})</div>` : ''}
        ${ex ? `<div class="field"><span class="lbl">Situação</span>${chips([{ v: '1', label: 'Ativa', on: d.ativo }, { v: '', label: 'Pausada', on: !d.ativo }], 'ativo')}</div>` : ''}
        <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<span class="grow"></span><button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        item: (v) => { d.item = v; }, qtd: (v) => { d.qtd = v.replace(',', '.'); }, forn: (v) => { d.forn = v; },
        un: (x) => { d.un = x.v; renderSheet(); }, loja: (x) => { d.loja = x.v; renderSheet(); }, cat: (x) => { d.cat = x.v; renderSheet(); },
        freq: (x) => { d.freq = x.v; renderSheet(); }, wday: (x) => { d.wday = Number(x.v); renderSheet(); },
        mday: (v) => { const n = Math.max(1, Math.min(28, Number(v) || 1)); d.mday = String(n); renderSheet(); },
        ultimo: () => { d.mday = d.mday === 'ultimo' ? '1' : 'ultimo'; renderSheet(); },
        n: (v) => { d.n = Math.max(1, Math.min(120, Number(v) || 7)); renderSheet(); }, inicio: (v) => { d.inicio = v || today(); },
        antes: (x) => { d.antes = Number(x.v); renderSheet(); }, ativo: (x) => { d.ativo = !!x.v; renderSheet(); },
        del: () => { if (!confirm('Excluir esta compra recorrente? Os itens que já entraram na lista continuam.')) return; update((st) => { st.comprasRec = st.comprasRec.filter((r) => r.id !== id); }); closeSheet(); toast('Recorrente excluída'); },
        save: () => {
          let item = String(d.item || '').trim();
          if (!item) { toast('Escreva o item'); return; }
          if (!d.qtd) { const l = lerItem(item); item = l.item; d.qtd = l.qtd; if (l.qtd) d.un = l.un; }
          const cat = d.cat || adivinharCat(item);
          update((st) => {
            st.comprasRec = st.comprasRec || [];
            if (ex) Object.assign(st.comprasRec.find((r) => r.id === id), { ...d, item, cat });
            else st.comprasRec.push({ ...d, item, cat, id: uid(), criado: today(), gerados: [] });
          });
          closeSheet();
          const n = gerarRecorrentes();
          toast(ex ? 'Recorrente salva' : 'Recorrente criada' + (n ? ' · já entrou em A comprar' : ''));
        }
      }
    };
  });
  setTimeout(() => { if (!ex) document.getElementById('r-item')?.focus(); }, 60);
}

// ---------- Personalizar categorias ----------
function abrirCats() {
  const st = { nova: '' };
  openSheet(() => {
    const lista = cats();
    return {
      html: `<div class="sheet-t">Categorias de compras</div>
        <div class="small mb8">Renomeie, troque a cor (clique na bolinha), exclua ou crie categorias. Ao excluir, os itens vão para “Outros”.</div>
        <div class="tlist">${lista.map((c) => `<div class="tl">
            <button class="cat-cor" data-a="cor" data-k="${c.k}" style="background:${c.cor}" title="Trocar a cor" aria-label="Trocar a cor de ${esc(c.l)}"></button>
            <input class="cat-nome" data-ch="nome" data-k="${c.k}" value="${esc(c.l)}" maxlength="40" aria-label="Nome da categoria">
            ${c.k === 'outros' ? '<span class="tiny">fixa</span>' : `<button class="ibtn" data-a="del" data-k="${c.k}" aria-label="Excluir ${esc(c.l)}">${icon('x', 16)}</button>`}</div>`).join('')}
          <label class="tl tl-add">${icon('plus', 16)}<input id="cat-nova" data-in="nova" data-enter="add" value="${esc(st.nova)}" placeholder="Nova categoria · ex.: Escritório, Gás, Manutenção" maxlength="40" aria-label="Nova categoria"></label></div>
        ${get().comprasCats ? '<div class="actions" style="justify-content:flex-start"><button class="btn" data-a="padrao">Voltar às categorias padrão</button></div>' : ''}
        <div class="actions"><button class="btn primary" data-a="fechar">Pronto</button></div>`,
      on: {
        nova: (v) => { st.nova = v; },
        add: () => {
          const l = st.nova.trim();
          if (!l) return;
          if (cats().some((c) => norm(c.l) === norm(l))) { toast('Essa categoria já existe'); return; }
          const usadas = cats().map((c) => c.cor);
          const cor = PALETA.find((p) => !usadas.includes(p)) || PALETA[cats().length % PALETA.length];
          mudarCats((cs) => { cs.splice(cs.length - 1, 0, { k: 'u_' + uid(), l, cor, ws: [norm(l)] }); });
          st.nova = ''; renderSheet(); setTimeout(() => document.getElementById('cat-nova')?.focus(), 20);
          toast('Categoria criada: ' + l);
        },
        nome: (v, ds) => { const l = String(v || '').trim(); if (!l) { renderSheet(); return; } mudarCats((cs) => { const c = cs.find((x) => x.k === ds.k); if (c) c.l = l; }); },
        cor: (ds) => { mudarCats((cs) => { const c = cs.find((x) => x.k === ds.k); if (c) c.cor = PALETA[(PALETA.indexOf(c.cor) + 1) % PALETA.length]; }); renderSheet(); },
        del: (ds) => {
          const c = cats().find((x) => x.k === ds.k);
          if (!c || !confirm('Excluir a categoria "' + c.l + '"? Os itens dela vão para Outros.')) return;
          mudarCats((cs, s2) => { cs.splice(cs.findIndex((x) => x.k === ds.k), 1); for (const it of (s2.compras || []).concat(s2.comprasRec || [])) if (it.cat === ds.k) it.cat = 'outros'; });
          renderSheet(); toast('Categoria excluída');
        },
        padrao: () => { if (!confirm('Voltar às categorias padrão? As categorias criadas por você deixam de existir (os itens delas vão para Outros).')) return; update((s2) => { const ks = CATS_PADRAO.map((c) => c[0]); for (const it of (s2.compras || []).concat(s2.comprasRec || [])) if (!ks.includes(it.cat)) it.cat = 'outros'; s2.comprasCats = null; }); renderSheet(); },
        fechar: () => closeSheet()
      }
    };
  });
}

// ---------- Botão direito em Compras ----------
function menuCompras(alvo) {
  const row = alvo.closest('.tl');
  if (!row) return null;
  if (row.matches('[data-a="recAbrir"]')) {
    const id = row.dataset.id; const r = (get().comprasRec || []).find((x) => x.id === id);
    if (!r) return null;
    return [{ label: 'Editar recorrente', icone: 'pencil', fn: () => abrirRec(id) },
      { label: r.ativo ? 'Pausar' : 'Ativar', icone: r.ativo ? 'clock' : 'check', fn: () => { update((st) => { const y = st.comprasRec.find((x) => x.id === id); if (y) y.ativo = !y.ativo; }); toast(r.ativo ? 'Recorrente pausada' : 'Recorrente ativada'); } },
      '-', { label: 'Excluir recorrente', icone: 'trash', perigo: true, fn: () => { update((st) => { st.comprasRec = st.comprasRec.filter((x) => x.id !== id); }); toast('Recorrente excluída'); } }];
  }
  if (!row.matches('[data-a="abrir"][data-id]')) return null;
  const id = row.dataset.id; const c = (get().compras || []).find((x) => x.id === id);
  if (!c) return null;
  return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrirCompra(id) },
    ...opcoesDaLinha(row, [['[data-a="pedir"]', 'Comprei (pedido feito)', 'cart'], ['[data-a="receber"]', 'Chegou (recebido)', 'check'], ['[data-a="travar"]', '⏸ Aguardando… (com motivo)', 'clock'], ['[data-a="retomar"]', 'Retomar (A comprar)', 'back'], ['[data-a="denovo"]', 'Comprar de novo', 'plus']]),
    ...(c.status !== 'recebido' ? [{ label: 'Não deu · jogar para outra janela', icone: 'clock', fn: () => adiar(id) }] : []),
    ...(c.recId ? [] : [{ label: '↻ Tornar recorrente', icone: 'clock', fn: () => abrirRec(null, { item: c.item, qtd: c.qtd, un: c.un, cat: c.cat, loja: c.loja, forn: c.forn }) }]),
    '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('compra-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((st) => { st.compras = st.compras.filter((x) => x.id !== id); }), c.item + ' excluído') }];
}
// ---------- Carrinho ----------
// Escolha os itens pendentes que você vai comprar e QUANDO: vira uma tarefa no To Do e no Meu dia, na data.
// Concluir a tarefa = itens comprados (vão para Recebido). Desmarcar a tarefa = voltam para A comprar.
function montarCarrinho(todoId) {
  const s0 = get();
  const ex = todoId ? s0.todos.find((x) => x.id === todoId) : null;
  if (todoId && !ex) return;
  const t = today();
  const outros = () => get().todos.filter((x) => Array.isArray(x.compras) && !x.done && x.id !== todoId);
  const emOutro = (c) => outros().find((x) => x.compras.includes(c.id));
  const pend = () => (get().compras || []).filter((c) => (c.status === 'comprar' || c.status === 'aguardando' || (ex && ex.compras.includes(c.id) && c.status !== 'recebido')) && (ui.loja === 'Todos' || c.loja === ui.loja || (ex && ex.compras.includes(c.id))));
  const sel = new Set(ex ? ex.compras : pend().filter((c) => c.status === 'comprar' && !emOutro(c)).map((c) => c.id));
  const d = { date: ex ? ex.date : '', time: ex ? ex.time || '' : '', escolher: false };
  const qual = () => (!d.date ? '' : d.date === t ? 'hoje' : d.date === addDays(t, 1) ? 'amanha' : 'data');
  openSheet(() => {
    const xs = pend();
    const lojas = LOJAS.filter((l) => xs.some((c) => c.loja === l));
    return {
      html: `<div class="sheet-t">${icon('cart', 18)} ${ex ? 'Carrinho' : 'Montar carrinho'}</div>
        <div class="field"><span class="lbl">Quando você vai comprar?</span>${chips([['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['data', 'Escolher data']].map(([v, l]) => ({ v, label: l, on: qual() === v || (v === 'data' && d.escolher) })), 'quando')}
          ${qual() === 'data' || d.escolher ? `<input class="mt8" type="date" data-ch="dia" value="${esc(d.date)}" min="${t}" style="width:190px" aria-label="Data da compra">` : ''}
          <div class="row mt8" style="gap:8px"><span class="tiny">Horário (opcional):</span><input type="time" data-ch="hora" value="${esc(d.time)}" style="width:120px"></div></div>
        <div class="field"><div class="between"><span class="lbl">Itens · <span id="car-n">${sel.size}</span> no carrinho</span><span class="row" style="gap:4px"><button class="pill" data-a="todos">Todos</button><button class="pill" data-a="nenhum">Nenhum</button></span></div>
          ${xs.length ? `<div class="car-lista"><div class="car-cab"><span></span><span>Item</span><span>Qtd.</span><span>Fornecedor</span></div>
          ${lojas.map((l) => `${lojas.length > 1 ? `<div class="car-loja">${icon('store', 13)} ${esc(l)}</div>` : ''}${xs.filter((c) => c.loja === l).map((c) => { const o = emOutro(c); const obs = [c.status === 'aguardando' ? '⏸ aguardando' + (c.motivo ? ': ' + c.motivo : '') : '', o ? 'já no carrinho de ' + br(o.date) + ' (marcar move para este)' : ''].filter(Boolean).join(' · '); return `<label class="car-l ${sel.has(c.id) ? 'on' : ''}"><input type="checkbox" data-ch="ck" data-id="${c.id}" ${sel.has(c.id) ? 'checked' : ''}>
            <span class="car-it"><span class="dot sm" style="background:${c.urg ? 'var(--red)' : 'var(--line-2)'}"></span><b>${esc(c.item)}</b>${c.urg ? '<em class="car-urg">Urgente</em>' : ''}${obs ? `<small>${esc(obs)}</small>` : ''}</span>
            <span class="car-q">${esc(qtdTxt(c) || '—')}</span><span class="car-f">${esc(c.forn || '—')}</span></label>`; }).join('')}`).join('')}</div>` : '<div class="empty">Nada pendente para comprar.</div>'}</div>
        <div class="tiny">Vira uma tarefa no To Do e aparece no Meu dia da data. Quando concluir a tarefa, os itens vão para “Recebido”.</div>
        <div class="actions" style="flex-wrap:wrap">${ex ? '<button class="btn danger" data-a="desfazer">Desfazer carrinho</button><button class="btn" data-a="comprado">✓ Comprei tudo</button>' : ''}<span class="grow"></span><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="ok">${ex ? 'Salvar' : 'Criar carrinho'}</button></div>`,
      on: {
        quando: (x) => { d.escolher = x.v === 'data'; d.date = x.v === 'hoje' ? t : x.v === 'amanha' ? addDays(t, 1) : d.date && d.date > addDays(t, 1) ? d.date : ''; renderSheet(); },
        dia: (v) => { d.date = v; },
        hora: (v) => { d.time = v; },
        ck: (v, ds, el) => { if (el.checked) sel.add(ds.id); else sel.delete(ds.id); el.closest('.car-l')?.classList.toggle('on', el.checked); const n = document.getElementById('car-n'); if (n) n.textContent = sel.size; },
        todos: () => { pend().forEach((c) => sel.add(c.id)); renderSheet(); },
        nenhum: () => { sel.clear(); renderSheet(); },
        fechar: () => closeSheet(),
        desfazer: () => { closeSheet(); update((st) => { st.todos = st.todos.filter((x) => x.id !== todoId); }); toast('Carrinho desfeito · os itens continuam em A comprar'); },
        comprado: () => { closeSheet(); toggleTodo(todoId, true); toast('Comprado · itens em Recebido'); },
        ok: () => {
          if (!d.date) { toast('Escolha quando vai comprar'); return; }
          if (!sel.size) { toast('Marque ao menos um item'); return; }
          const ids = [...sel];
          const itens = (get().compras || []).filter((c) => sel.has(c.id));
          const ls = [...new Set(itens.map((c) => c.loja))];
          const title = '🛒 Comprar · ' + ls.join(' e ') + ' · ' + ids.length + (ids.length === 1 ? ' item' : ' itens');
          update((st) => {
            // um item fica num carrinho só
            for (const x of st.todos.filter((y) => Array.isArray(y.compras) && !y.done && y.id !== todoId)) x.compras = x.compras.filter((id) => !sel.has(id));
            st.todos = st.todos.filter((y) => !(Array.isArray(y.compras) && !y.done && y.id !== todoId && !y.compras.length));
            const dados = { title, date: d.date, time: d.time, loja: ls.length === 1 ? ls[0] : '', compras: ids };
            if (ex) Object.assign(st.todos.find((x) => x.id === todoId), dados);
            else st.todos.push({ id: uid(), cat: 'lojas', p: itens.some((c) => c.urg) ? 'alta' : null, auto: true, done: false, doneAt: '', home: true, semana: '', createdAt: t, ...dados });
          });
          closeSheet();
          toast((ex ? 'Carrinho salvo' : 'Carrinho criado') + ' · no To Do e no Meu dia de ' + (d.date === t ? 'hoje' : br(d.date)));
        }
      }
    };
  });
}
// ---------- Não deu: jogar para outra janela (novo prazo) ----------
function adiar(id) {
  const c = (get().compras || []).find((x) => x.id === id);
  if (!c) return;
  const t = today();
  const st = { prazo: janelas(t)[0][2] };
  openSheet(() => ({
    html: `<div class="sheet-t">Não deu · jogar para outra janela</div>
      <div class="small mb8"><b>${esc(c.item)}</b>${qtdTxt(c) ? ' · ' + esc(qtdTxt(c)) : ''} · ${esc(c.loja)}${c.para ? ' · era para ' + br(c.para) : ''}. Continua pendente no mês até chegar.</div>
      <div class="field"><span class="lbl">Nova janela</span>${chips(janelas(t).map(([, l, dt]) => ({ v: dt, label: l, on: st.prazo === dt })), 'jan')}</div>
      <div class="field"><label for="cp-prazo">Ou outra data</label><input id="cp-prazo" type="date" data-ch="prazo" value="${esc(st.prazo)}" min="${t}" style="width:170px"></div>
      <div class="actions"><button class="btn" data-a="fechar">Cancelar</button><button class="btn primary" data-a="ok">Jogar para ${br(st.prazo)}</button></div>`,
    on: {
      jan: (x) => { st.prazo = x.v; renderSheet(); },
      prazo: (v) => { if (v) { st.prazo = v; renderSheet(); } },
      fechar: () => closeSheet(),
      ok: () => { mudar(id, { para: st.prazo, adiada: (c.adiada || 0) + 1 }); closeSheet(); toast(c.item + ' · nova janela até ' + br(st.prazo)); }
    }
  }));
}

// ---------- Encerrar o mês (mesmo sistema do encerrar o dia e da semana) ----------
// Para cada item que não chegou: chegou (marcar agora), janela do próximo mês, outra data ou não comprar mais.
function encerrarMesCompras() {
  const t = today();
  const mk = monthKey(t), prox = addMonths(mk, 1);
  const pend = (get().compras || []).filter((c) => c.status !== 'recebido').sort((a, b) => a.loja.localeCompare(b.loja) || a.item.localeCompare(b.item));
  const ind = comprasIndicador('Todos');
  const fech = (get().fechCompras || {})[mk];
  const esc0 = {}; for (const c of pend) esc0[c.id] = { op: 'proxmes', data: fimDoMes(prox) };
  const OPS = [['proxmes', 'Janela de ' + monthName(prox).toLowerCase()], ['data', 'Outra data'], ['chegou', 'Chegou'], ['remover', 'Não comprar mais']];
  const stTxt = (c) => (c.status === 'pedido' ? 'pedido feito' + (c.pedidoEm ? ' em ' + br(c.pedidoEm) : '') : c.status === 'aguardando' ? '⏸ ' + (c.motivo || 'aguardando') : c.para ? (c.para < t ? 'atrasado desde ' : 'para ') + br(c.para) : 'a comprar');
  openSheet(() => ({
    html: `<div class="sheet-t">Encerrar ${monthName(mk).toLowerCase()} · Compras</div>
      <div class="dia-pct"><b style="color:${pctColor(ind.pct)}">${ind.pct}%</b><div><div>Concluído no mês</div><div class="small">${ind.recebidos} de ${ind.tot} recebidos · ${pend.length ? pend.length + ' pendente' + (pend.length > 1 ? 's' : '') : 'nada pendente'}</div></div></div>
      ${bar(ind.pct, pctColor(ind.pct), 6)}
      ${fech ? `<div class="tiny mt8">Já encerrado em ${br(fech.dia)}. Pode encerrar de novo para remanejar o que ainda ficou.</div>` : ''}
      ${pend.length ? `<div class="lbl mt12">O que não chegou: o que fazer com cada item?</div>
        <div class="row mb8" style="flex-wrap:wrap;gap:6px"><button class="pill" data-a="todas" data-v="proxmes">Tudo para ${monthName(prox).toLowerCase()}</button></div>
        ${pend.map((c) => { const e = esc0[c.id]; return `<div class="fim-it"><div class="fim-t">${esc(c.item)}<span class="tl-m">${esc([qtdTxt(c), c.loja, stTxt(c)].filter(Boolean).join(' · '))}</span></div>
          <div class="chips">${OPS.map(([v, l]) => `<button class="chip ${e.op === v ? 'on' : ''} ${v === 'remover' ? 'danger' : ''}" data-a="op" data-id="${c.id}" data-v="${v}" aria-pressed="${e.op === v}">${l}</button>`).join('')}</div>
          ${e.op === 'data' ? `<input type="date" class="mt8" data-ch="data" data-id="${c.id}" value="${e.data}" min="${t}" aria-label="Nova data de ${esc(c.item)}">` : ''}</div>`; }).join('')}` : '<div class="empty">Tudo chegou neste mês. Ótimo trabalho!</div>'}
      <div class="actions"><button class="btn" data-a="fechar">Decidir depois</button><button class="btn primary" data-a="ok">Encerrar o mês</button></div>`,
    on: {
      op: (d) => { esc0[d.id].op = d.v; renderSheet(); },
      data: (v, d) => { esc0[d.id].data = v; },
      todas: (d) => { for (const k of Object.keys(esc0)) esc0[k].op = d.v; renderSheet(); },
      fechar: () => closeSheet(),
      ok: () => {
        const itens = [];
        const conta = { proxmes: 0, data: 0, chegou: 0, remover: 0 };
        update((st) => {
          for (const c of pend) {
            const e = esc0[c.id]; const y = (st.compras || []).find((x) => x.id === c.id); if (!y) continue;
            conta[e.op]++;
            const para = e.op === 'data' && e.data && e.data >= t ? e.data : fimDoMes(prox);
            itens.push({ t: y.item, loja: y.loja, op: e.op, data: e.op === 'proxmes' || e.op === 'data' ? para : '' });
            if (e.op === 'chegou') Object.assign(y, { status: 'recebido', recebidoEm: t });
            else if (e.op === 'remover') st.compras = st.compras.filter((x) => x.id !== c.id);
            else Object.assign(y, { para, adiada: (y.adiada || 0) + 1 });
          }
          st.fechCompras = st.fechCompras || {};
          st.fechCompras[mk] = { dia: t, at: Date.now(), pct: ind.pct, tot: ind.tot, recebidos: ind.recebidos, ...conta, itens };
        });
        closeSheet();
        toast(monthName(mk) + ' encerrado · ' + ind.pct + '% concluído');
      }
    }
  }));
}
