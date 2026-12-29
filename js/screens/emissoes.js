// Emissões de notas, em duas abas, divididas por mês e por janela (semana do mês):
// - Notas e OCs: cadastradas aqui (s.emissoes: { id, t, nf, oc, valor, forn, cnpj, loja, mes, sem, prazo, obs, emitida }); loja 'Geral' = sem loja
//   mes = 'AAAA-MM' e sem = nº da semana (0 = mês todo). O prazo é o último dia da janela.
// - Eventos: as notas dos eventos da Agenda (e.notaEmitida), na semana do evento
// Semanas do mês: segunda a domingo, cortadas no mês. Ex.: dezembro/2026 → Semana 1 = 01 a 06 (ter a dom), Semana 2 = 07 a 13…
import { get, update, LOJAS } from '../store.js';
import { header, icon, lojaTabs, chips, comDesfazer, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { today, br, esc, uid, monthKey, monthLen, addMonths, monthName, addDays, dow } from '../util.js';
import { verAnexo, salvarAnexo, removerArquivo, tamanhoTxt } from '../anexos.js';
import { lerPlanilha, dataPlanilha } from '../planilha.js';
import { tabelaEventos, marcarEvento, trazerEventosDaAgenda } from '../eventos-tabela.js';
import { abrirFesta } from './agenda.js';

const ui = { loja: 'Todos', aba: 'notas', mes: null, agr: 'semana' };
const grupos = {}; // grupo → ids das OCs (para Copiar / Autorizar / Dar entrada em todas)
const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const lista = () => get().emissoes || [];
const naLoja = (l, x) => l === 'Todos' || x.loja === l || !x.loja || x.loja === 'Geral';
const lojaTxt = (l) => (l && l !== 'Geral' ? l : '');
const eventos = (l = 'Todos') => (get().eventos || []).filter((e) => e.data && naLoja(l, e));
const evPend = (l = 'Todos') => eventos(l).filter((e) => !e.notaEmitida && e.data <= today());
const nPend = (l = 'Todos') => lista().filter((x) => !x.emitida && naLoja(l, x)).length;
const nomeEv = (e) => e.nome || e.ticket || 'Evento sem nome';
const fmtCnpj = (v) => { const d = String(v || '').replace(/\D/g, ''); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(v || '').trim(); };
const numeros = (x) => [x.nf ? `<span class="em-tp">NF ${esc(x.nf)}</span>` : '', x.oc ? `<span class="em-tp oc">OC ${esc(x.oc)}</span>` : ''].join('');
const rota = (x) => (x.de || x.para ? (x.de || '?') + ' → ' + (x.para || '?') : '');
const nItens = (x) => ((x.itens || []).length ? (x.itens.length === 1 ? '1 item' : x.itens.length + ' itens') : '');
const metaNota = (x) => [rota(x), nItens(x), x.forn, x.cnpj ? 'CNPJ ' + x.cnpj : '', Number(x.valor) ? brl(x.valor) : '', rota(x) ? '' : lojaTxt(x.loja)].filter(Boolean).join(' · ');
const num = (v) => { const s = String(v ?? '').trim(); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s) || 0; };
const totalItens = (its) => (its || []).reduce((a, i) => a + num(i.qtd) * num(i.vu), 0);
const dd = (s) => s.slice(8, 10);
const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

// Semanas do mês (segunda a domingo, cortadas no começo e no fim do mês)
export function semanasDoMes(mk) {
  const out = []; const fimM = mk + '-' + String(monthLen(mk)).padStart(2, '0');
  let ini = mk + '-01';
  while (ini <= fimM) {
    let fim = addDays(ini, 6 - dow(ini)); if (fim > fimM) fim = fimM;
    out.push({ n: out.length + 1, ini, fim });
    ini = addDays(fim, 1);
  }
  return out;
}
const semDe = (d) => semanasDoMes(monthKey(d)).find((w) => d >= w.ini && d <= w.fim)?.n || 1;
const rotSem = (w) => `Semana ${w.n} · ${dd(w.ini)} a ${dd(w.fim)}`;
const rotSemLongo = (w) => `${rotSem(w)} (${DIAS[dow(w.ini)]} a ${DIAS[dow(w.fim)]})`;
// mês e semana de uma nota (as antigas usam o prazo ou o dia em que foram criadas)
const mesDe = (x) => x.mes || (x.prazo ? monthKey(x.prazo) : monthKey(x.criado || today()));
const semNota = (x) => (x.sem !== undefined && x.mes ? Number(x.sem) : x.prazo ? semDe(x.prazo) : 0);
const prazoDe = (mk, sem) => { const ws = semanasDoMes(mk); return sem ? ws[sem - 1].fim : ws[ws.length - 1].fim; };

// Escolha da janela (mês + semana) nos formulários
function janelaCampo(d, titulo = 'Janela da nota') {
  const ws = semanasDoMes(d.mes);
  if (d.sem > ws.length) d.sem = ws.length;
  return `<div class="field"><span class="lbl">${titulo}</span>
    <div class="between em-mes"><button type="button" class="ibtn" data-a="mAnt" aria-label="Mês anterior">${icon('back', 16)}</button><b>${monthName(d.mes)} ${d.mes.slice(0, 4)}</b><button type="button" class="ibtn" data-a="mProx" aria-label="Próximo mês">${icon('next', 16)}</button></div>
    ${chips([...ws.map((w) => ({ v: String(w.n), label: `Semana ${w.n} · ${dd(w.ini)} a ${dd(w.fim)}`, on: d.sem === w.n })), { v: '0', label: 'Mês todo', on: !d.sem }], 'sem')}
    <div class="tiny">${d.sem ? `${DIAS[dow(ws[d.sem - 1].ini)]} ${br(ws[d.sem - 1].ini)} a ${DIAS[dow(ws[d.sem - 1].fim)]} ${br(ws[d.sem - 1].fim)}` : 'Até ' + br(prazoDe(d.mes, 0))}</div></div>`;
}
const janelaOn = (d) => ({
  sem: (x) => { d.sem = Number(x.v); renderSheet(); },
  mAnt: () => { d.mes = addMonths(d.mes, -1); renderSheet(); },
  mProx: () => { d.mes = addMonths(d.mes, 1); renderSheet(); }
});

// ---------- OCs e requisições (para dar entrada nas notas) ----------
// s.ocs: { id, forn, tipo: 'OC' | 'Req', num, nf, valor, loja, mes, sem, prazo, obs, entrada: data em que deu entrada }
const listaOc = () => get().ocs || [];
const nOc = (l = 'Todos') => listaOc().filter((x) => !x.entrada && naLoja(l, x)).length;
const tagOc = (x) => `<span class="em-tp oc">${x.tipo === 'Req' ? 'REQ' : 'OC'}${x.num ? ' ' + esc(x.num) : ''}</span>${x.nf ? `<span class="em-tp">NF ${esc(x.nf)}</span>` : ''}`;
const nomeOc = (x) => x.forn || (x.tipo === 'Req' ? 'Requisição ' : 'OC ') + (x.num || '');
// status da OC: aguardando autorização (amarelo), autorizada (verde) ou recusada (vermelho)
const STATUS_OC = { aguardando: { l: 'Aguardando autorização', c: 'ag', ic: '⏳' }, autorizada: { l: 'Autorizada', c: 'ok', ic: '✓' }, recusada: { l: 'Recusada', c: 'no', ic: '✕' } };
const stOc = (x) => (STATUS_OC[x.status] ? x.status : 'aguardando');
function mudarStatus(ids, st) {
  update((s) => { (s.ocs || []).forEach((x) => { if (ids.includes(x.id)) x.status = st; }); });
  toast((ids.length > 1 ? ids.length + ' OCs: ' : '') + STATUS_OC[st].l);
}
const textoOc = (x) => `${x.tipo === 'Req' ? 'Requisição' : 'OC'} ${x.num || '—'} · ${x.forn || 'sem fornecedor'} · NF ${x.nf || '—'} · ${Number(x.valor) ? brl(x.valor) : 'sem valor'}`;
const itensTxt = (x) => (x.itens || []).map((i) => `\n   - ${i.cod ? i.cod + ' · ' : ''}${i.item}${i.qtd ? ' · ' + i.qtd + (i.un ? ' ' + i.un : '') : ''}`).join('');

// ---------- Códigos de itens (histórico) ----------
// s.codItens: [{ cod, item, un, usos, ult }] — guardado ao salvar OCs, requisições e notas com itens.
// Ao digitar o código, o nome vem sozinho (e vice-versa); a lista "Códigos salvos" busca e copia.
const normT = (v) => String(v || '').trim().toLowerCase();
const chaveCod = (i) => (String(i.cod || '').trim() ? 'c:' + normT(i.cod) : 'n:' + normT(i.item));
function catalogoDe(s) {
  if (s.codItens) return s.codItens;
  const m = new Map(); // primeira vez: monta com os itens já usados nas notas e OCs
  [...(s.emissoes || []), ...(s.ocs || [])].forEach((x) => (x.itens || []).forEach((i) => juntarCod(m, i, x.criado || '', true)));
  return [...m.values()];
}
const catalogo = () => catalogoDe(get());
function juntarCod(m, i, data, contar) {
  const cod = String(i.cod || '').trim(), item = String(i.item || '').trim();
  if (!cod && !item) return;
  const k = chaveCod(i);
  let e = m.get(k);
  if (!e && cod && item && m.has('n:' + normT(item))) { e = m.get('n:' + normT(item)); m.delete('n:' + normT(item)); e.cod = cod; }
  e = e || { cod, item, un: '', usos: 0, ult: '' };
  if (item) e.item = item;
  if (String(i.un || '').trim()) e.un = String(i.un).trim();
  if (contar) e.usos = (e.usos || 0) + 1;
  if (data > (e.ult || '')) e.ult = data;
  m.set(k, e);
}
// guarda no histórico os itens salvos (só conta como "usado" o item que ainda não estava nessa OC/nota)
function guardarCodigos(s, itens, antes = []) {
  const ja = new Set(antes.map(chaveCod));
  const m = new Map(catalogoDe(s).map((e) => [chaveCod(e), { ...e }]));
  itens.forEach((i) => juntarCod(m, i, today(), !ja.has(chaveCod(i))));
  s.codItens = [...m.values()];
}
const porCod = (v) => { const k = normT(v); return k ? catalogo().find((e) => normT(e.cod) === k) : null; };
const porNome = (v) => { const k = normT(v); return k ? catalogo().find((e) => normT(e.item) === k && e.cod) : null; };
const ordCat = (a, b) => (b.usos || 0) - (a.usos || 0) || (b.ult || '').localeCompare(a.ult || '') || (a.item || '').localeCompare(b.item || '');
// busca no catálogo: cada palavra digitada precisa aparecer no código ou no nome (sem acento)
const qCache = new WeakMap(); // texto de busca de cada código (fora dos dados salvos)
// ordem: código igual > nome começa com o que foi digitado > alguma palavra começa assim > contém; depois os mais usados
function buscarCods(q, max = 60) {
  const ps = semAcento(q).split(/\s+/).filter(Boolean);
  const c = catOrdenado();
  if (!ps.length) return c.map((_, i) => i).sort((a, b) => ordCat(c[a], c[b])).slice(0, max);
  const achados = [];
  for (let i = 0; i < c.length; i++) {
    const e = c[i];
    let t = qCache.get(e); if (t === undefined) { const nm = semAcento(e.item); t = { all: semAcento(e.cod) + ' ' + nm, nm, cod: semAcento(e.cod) }; qCache.set(e, t); }
    if (!ps.every((p) => t.all.includes(p))) continue;
    const p0 = ps[0];
    const nota = t.cod === p0 ? 0 : t.cod.startsWith(p0) ? 1 : t.nm.startsWith(p0) ? 2 : (' ' + t.nm).includes(' ' + p0) ? 3 : 4;
    achados.push([nota, i]);
  }
  achados.sort((a, b) => a[0] - b[0] || (c[b[1]].usos || 0) - (c[a[1]].usos || 0) || a[1] - b[1]);
  return achados.slice(0, max).map((a) => a[1]);
}
// listas de sugestão para os campos Código e Item (mudam conforme o que é digitado)
const optsCod = (ids) => { const c = catOrdenado(); return ids.map((i) => c[i]).filter((e) => e.cod).map((e) => `<option value="${esc(e.cod)}">${esc(e.item)}</option>`).join(''); };
const optsNome = (ids) => { const c = catOrdenado(); return ids.map((i) => c[i]).filter((e) => e.item).map((e) => `<option value="${esc(e.item)}">${esc(e.cod || '')}</option>`).join(''); };
const datalistsCod = () => { const ids = buscarCods('', 60); return `<datalist id="cat-cod">${optsCod(ids)}</datalist><datalist id="cat-nome">${optsNome(ids)}</datalist>`; };
const sugerir = (lista, v) => { const el = document.getElementById(lista); if (!el) return; const ids = buscarCods(v, 40); el.innerHTML = lista === 'cat-cod' ? optsCod(ids) : optsNome(ids); };
// sugestões discretas embaixo do campo (código · nome); tocar escolhe e preenche os dois
function mostrarSug(i, q) {
  const box = document.querySelector(`#sheet [data-sug="${i}"]`); if (!box) return;
  const ids = String(q || '').trim() ? buscarCods(q, 300) : [];
  const c = catOrdenado();
  const exato = ids.length === 1 && (normT(c[ids[0]].cod) === normT(q) || normT(c[ids[0]].item) === normT(q));
  if (!ids.length || exato) { box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML = (ids.length > 6 ? `<div class="sug-n">${ids.length >= 300 ? '300+' : ids.length} itens · role para ver todos</div>` : '') + ids.map((k) => `<button type="button" class="sug-i" data-a="sugPick" data-i="${i}" data-k="${k}"><b>${esc(c[k].cod || '—')}</b><span>${esc(c[k].item || '')}</span></button>`).join('');
  box.hidden = false;
}
document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || !a.closest('.sug-w')) document.querySelectorAll('#sheet .sug').forEach((b) => { b.hidden = true; }); }, 180));
// ao digitar o código (ou o nome), preenche o outro campo e a unidade com o que já foi usado
function itensOn(d) {
  const pos = (ds, campo) => document.querySelector(`#sheet [data-in="${campo}"][data-i="${ds.i}"]`);
  return {
    itCod: (v, ds) => { mostrarSug(ds.i, v); const it = d.itens[ds.i]; it.cod = v; const e = porCod(v); if (e) { if (!String(it.item || '').trim() || it.auto) { it.item = e.item; it.auto = true; const el = pos(ds, 'itNome'); if (el) el.value = e.item; } if (e.un && !String(it.un || '').trim()) { it.un = e.un; const el = pos(ds, 'itUn'); if (el) el.value = e.un; } } },
    itNome: (v, ds) => { mostrarSug(ds.i, v); const it = d.itens[ds.i]; it.item = v; it.auto = false; const e = porNome(v); if (e && !String(it.cod || '').trim()) { it.cod = e.cod; const el = pos(ds, 'itCod'); if (el) el.value = e.cod; if (e.un && !String(it.un || '').trim()) { it.un = e.un; const u = pos(ds, 'itUn'); if (u) u.value = e.un; } } },
    sugPick: (ds) => {
      const e = catOrdenado()[ds.k], it = d.itens[ds.i]; if (!e || !it) return;
      it.cod = e.cod || ''; it.item = e.item || ''; if (e.un && 'un' in it && !String(it.un || '').trim()) it.un = e.un;
      ['itCod', 'itNome', 'itUn'].forEach((c) => { const el = pos(ds, c); if (el) el.value = c === 'itCod' ? it.cod : c === 'itNome' ? it.item : (it.un || el.value); });
      const box = document.querySelector(`#sheet [data-sug="${ds.i}"]`); if (box) { box.hidden = true; box.innerHTML = ''; }
    }
  };
}

// lista dos códigos com busca (usada no formulário da OC e na lista "Códigos salvos"); mostra até 60 resultados
let catRef = null, catSort = [];
const catOrdenado = () => { const c = catalogo(); if (c !== catRef) { catRef = c; catSort = [...c].sort((a, b) => (a.item || '').localeCompare(b.item || '')); } return catSort; };
let catModo = { acao: 'copCod', apagar: false };
const linhasCat = (q) => {
  const c = catOrdenado(), ids = buscarCods(q, 60);
  if (!c.length) return '<div class="empty">Nenhum código salvo ainda. Importe uma planilha de códigos ou salve uma OC com itens.</div>';
  if (!ids.length) return '<div class="empty">Nada encontrado com esse nome ou código.</div>';
  return ids.map((i) => { const e = c[i]; return `<div class="cat-r">
    <button type="button" class="cat-b" data-a="${catModo.acao}" data-i="${i}"><b class="cat-c">${esc(e.cod || 'sem cód.')}</b><span class="grow">${esc(e.item || '—')}${e.un ? ` <span class="tiny">· ${esc(e.un)}</span>` : ''}</span>${e.usos ? `<span class="tiny">${e.usos}×</span>` : ''}</button>
    ${catModo.apagar ? `<button type="button" class="ibtn" data-a="delCod" data-i="${i}" aria-label="Tirar ${esc(e.item || e.cod)} da lista">${icon('trash', 15)}</button>` : ''}</div>`; }).join('')
    + (ids.length >= 60 ? '<div class="tiny">Mostrando os primeiros 60. Digite mais para achar.</div>' : '');
};
const filtrarCat = (v) => { catModo.q = v; const el = document.getElementById('cat-res'); if (el) el.innerHTML = linhasCat(v); };
const listaCat = (acao, dica, apagar = false) => { catModo = { acao, apagar, q: '' }; return `<div class="cat-p"><div class="tiny">${dica}</div>
  <input id="cat-busca" type="search" data-in="busca" placeholder="Buscar pelo nome ou código" aria-label="Buscar código" autocomplete="off">
  <div class="cat-l" id="cat-res">${linhasCat('')}</div></div>`; };

// Planilha de códigos: acha as colunas de código, nome (descrição) e unidade
const COLS_COD = {
  cod: ['codigo', 'cod', 'cod.', 'codigo produto', 'cod produto', 'codigo do produto', 'cod item', 'codigo item', 'codigo do item', 'referencia', 'ref', 'sku', 'cod. produto', 'cod. item'],
  item: ['descricao', 'nome', 'produto', 'item', 'descricao produto', 'nome produto', 'descricao do produto', 'nome do produto', 'descricao item', 'descricao do item', 'mercadoria'],
  un: ['unidade', 'un', 'und', 'unid', 'unidade de medida', 'um', 'u.m.']
};
async function importarCodigos(fl) {
  let linhas;
  try { linhas = await lerPlanilha(fl); } catch (e) { toast(e.message || 'Não consegui ler a planilha'); return; }
  let hi = linhas.findIndex((l) => l.some((c) => COLS_COD.cod.includes(semAcento(c))) && l.some((c) => COLS_COD.item.includes(semAcento(c))));
  let pos;
  if (hi >= 0) { const cab = linhas[hi].map(semAcento); pos = Object.fromEntries(Object.entries(COLS_COD).map(([k, ns]) => [k, cab.findIndex((c) => ns.includes(c))])); }
  else { hi = -1; pos = { cod: 0, item: 1, un: -1 }; } // sem cabeçalho: 1ª coluna = código, 2ª = nome
  const regs = linhas.slice(hi + 1).map((l) => ({ cod: String(l[pos.cod] ?? '').trim(), item: String(l[pos.item] ?? '').trim(), un: pos.un >= 0 ? String(l[pos.un] ?? '').trim() : '' }))
    .filter((r) => r.cod && r.item && !/^total/i.test(r.cod));
  if (!regs.length) { toast('Não achei códigos e nomes na planilha (colunas Código e Descrição)'); return; }
  const ja = new Set(catalogo().map((e) => normT(e.cod)));
  const novos = regs.filter((r) => !ja.has(normT(r.cod))).length;
  openSheet(() => ({
    html: `<div class="sheet-t">Importar códigos · ${regs.length}</div>
      <div class="tiny">${esc(fl.name)} · ${novos} novos${regs.length - novos ? ` · ${regs.length - novos} já estavam salvos (ficam como estão)` : ''}</div>
      <div class="cat-p"><div class="cat-l">${regs.slice(0, 12).map((r) => `<div class="cat-r"><span class="cat-b"><b class="cat-c">${esc(r.cod)}</b><span class="grow">${esc(r.item)}${r.un ? ` <span class="tiny">· ${esc(r.un)}</span>` : ''}</span></span></div>`).join('')}${regs.length > 12 ? `<div class="tiny">… e mais ${regs.length - 12}</div>` : ''}</div></div>
      <div class="actions"><button class="btn" data-a="voltar">Cancelar</button><button class="btn primary" data-a="impCodOk">Importar ${novos} ${novos === 1 ? 'código' : 'códigos'}</button></div>`,
    on: {
      voltar: () => abrirCodigos(),
      impCodOk: () => {
        if (!novos) { toast('Todos esses códigos já estavam salvos'); abrirCodigos(); return; }
        update((s) => {
          const lista = [...catalogoDe(s)], tem = new Set(lista.map((e) => normT(e.cod)));
          regs.forEach((r) => { const k = normT(r.cod); if (tem.has(k)) return; tem.add(k); lista.push({ cod: r.cod, item: r.item, un: r.un, usos: 0, ult: '' }); });
          s.codItens = lista;
        });
        toast(novos + (novos === 1 ? ' código importado' : ' códigos importados')); abrirCodigos();
      }
    }
  }));
}

// Lista dos códigos salvos: buscar, copiar o código, cadastrar, importar ou tirar
function abrirCodigos() {
  const nv = { cod: '', item: '', un: '' };
  openSheet(() => ({
    html: `<div class="sheet-t">Códigos salvos · ${catalogo().length}</div>
      <div class="cat-novo"><span class="lbl">Cadastrar código</span>
        <div class="em-it-l1"><input class="em-cod" id="nv-cod" data-in="nvCod" value="${esc(nv.cod)}" placeholder="Código" maxlength="30" aria-label="Código"><input class="grow" data-in="nvItem" value="${esc(nv.item)}" placeholder="Nome do produto" maxlength="100" aria-label="Nome do produto"></div>
        <div class="em-it-l1"><input class="em-cod" data-in="nvUn" data-enter="nvAdd" value="${esc(nv.un)}" placeholder="Un (cx, kg…)" maxlength="10" aria-label="Unidade"><span class="grow"></span><button type="button" class="btn primary" data-a="nvAdd">${icon('plus', 15)} Cadastrar</button></div></div>
      <label class="btn block anexo-btn mb8" data-a="impCodLbl">${icon('table', 15)} Importar planilha de códigos (.xlsx ou .csv)<input type="file" accept=".xlsx,.csv" data-ch="codImport" hidden></label>
      ${listaCat('copCod', 'Busque pelo nome do produto e toque para copiar o código.', true)}`,
    on: {
      busca: (v) => filtrarCat(v),
      codImport: (v, ds, el) => { const fl = el.files && el.files[0]; el.value = ''; if (fl) importarCodigos(fl); },
      copCod: (ds) => { const e = catOrdenado()[ds.i]; if (e && e.cod) copiarTexto(e.cod, 'Código copiado · ' + e.cod); else toast('Esse item não tem código'); },
      delCod: (ds) => { const e = catOrdenado()[ds.i]; if (!e) return; update((s) => { s.codItens = catalogoDe(s).filter((x) => chaveCod(x) !== chaveCod(e)); }); toast('Tirado da lista · ' + (e.item || e.cod)); filtrarCat(catModo.q || ''); },
      nvCod: (v) => { nv.cod = v; }, nvItem: (v) => { nv.item = v; }, nvUn: (v) => { nv.un = v; },
      nvAdd: () => {
        if (!nv.cod.trim() || !nv.item.trim()) { toast('Preencha o código e o nome do produto'); return; }
        const ja = porCod(nv.cod);
        update((s) => guardarCodigos(s, [{ ...nv }], [{ ...nv }]));
        toast((ja ? 'Código atualizado · ' : 'Código cadastrado · ') + nv.cod.trim() + ' ' + nv.item.trim());
        nv.cod = ''; nv.item = ''; nv.un = ''; renderSheet(); setTimeout(() => document.getElementById('nv-cod')?.focus(), 40);
      }
    }
  }));
}

function copiarTexto(txt, msg) {
  const ok = () => toast(msg);
  const reserva = () => { const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('Não consegui copiar'); } a.remove(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, reserva); else reserva();
}

function darEntrada(id) {
  const x = listaOc().find((y) => y.id === id); if (!x) return;
  comDesfazer('oc:' + id, `[data-a="ocEntrada"][data-id="${id}"]`, 'concluir', () => update((s) => { s.ocs.find((y) => y.id === id).entrada = today(); }), 'Entrada dada · ' + nomeOc(x));
}

// ---------- Fornecedores das OCs (salvos pelo CNPJ, com os códigos de item usados) ----------
// s.fornOc: { [cnpj só dígitos]: { cnpj, nome, cods: [{ cod, item }] } }
const soDig = (v) => String(v || '').replace(/\D/g, '');
function juntarForn(m, x) {
  const k = soDig(x.cnpj); if (k.length < 11) return;
  const f = m[k] || (m[k] = { cnpj: fmtCnpj(x.cnpj), nome: '', cods: [] });
  f.cods = f.cods || [];
  if ((x.forn || '').trim()) f.nome = x.forn.trim();
  (x.itens || []).forEach((i) => {
    const c = String(i.cod || '').trim(); if (!c) return;
    const e = f.cods.find((y) => normT(y.cod) === normT(c));
    if (e) { if (String(i.item || '').trim()) e.item = String(i.item).trim(); } else f.cods.push({ cod: c, item: String(i.item || '').trim() });
  });
}
function fornecedoresDe(s) {
  if (s.fornOc) return s.fornOc;
  const m = {}; (s.ocs || []).forEach((x) => juntarForn(m, x)); return m;
}
const fornPorCnpj = (v) => { const k = soDig(v); return k.length >= 11 ? fornecedoresDe(get())[k] || null : null; };
const fornPorNome = (v) => { const k = normT(v); return k ? Object.values(fornecedoresDe(get())).find((f) => normT(f.nome) === k) || null : null; };

// Formulário de uma linha (OC / nota) — a loja e a semana já vêm da tela
function abrirOc(id, mkTela, lojaIni, semIni) {
  const ex = id ? listaOc().find((x) => x.id === id) : null;
  const t = today();
  const mk0 = ex ? mesDe(ex) : mkTela || monthKey(t);
  const novoIt = () => ({ id: uid(), cod: '', item: '' });
  const anexoOrig = ex ? ex.anexo || null : null;
  const d = ex ? { forn: '', cnpj: '', num: '', nf: '', loja: 'Geral', obs: '', ...ex, itens: (ex.itens || []).map((i) => ({ ...i })), mes: mk0, sem: semNota(ex) }
    : { forn: '', cnpj: '', tipo: 'OC', status: 'aguardando', num: '', nf: '', valor: '', loja: lojaIni || 'Geral', obs: '', itens: [novoIt()], mes: mk0, sem: semIni !== undefined ? semIni : (mk0 === monthKey(t) ? semDe(t) : 1) };
  if (!d.itens.length) d.itens.push(novoIt());
  const nomes = [...new Set([...Object.values(fornecedoresDe(get())).map((f) => f.nome), ...listaOc().map((x) => (x.forn || '').trim())].filter(Boolean))].sort();
  const lojaNome = (v) => (v === 'Geral' ? 'Geral / sem loja' : v);
  // códigos já usados com este fornecedor (pelo CNPJ)
  const fornCods = () => {
    const f = fornPorCnpj(d.cnpj) || fornPorNome(d.forn);
    const usados = new Set(d.itens.map((i) => normT(i.cod)));
    const cs = f ? (f.cods || []).filter((c) => !usados.has(normT(c.cod))) : [];
    return cs.length ? `<div class="tiny">Códigos já usados com ${esc(f.nome || 'este fornecedor')} · toque para colocar</div><div class="ocf-cods">${cs.map((c) => `<button type="button" class="ocf-cod" data-a="usarFc" data-cod="${esc(c.cod)}" data-item="${esc(c.item || '')}"><b>${esc(c.cod)}</b>${c.item ? ' ' + esc(c.item) : ''}</button>`).join('')}</div>` : '';
  };
  const atualizaCods = () => { const el = document.getElementById('ocf-fc'); if (el) el.innerHTML = fornCods(); };
  const itRow = (it, i) => `<div class="sug-w"><div class="em-it-l1 oc-it"><input class="em-cod" data-in="itCod" data-i="${i}" value="${esc(it.cod)}" placeholder="Cód. item" maxlength="30" autocomplete="off" aria-label="Código do item ${i + 1}"><input class="grow" data-in="itNome" data-i="${i}" value="${esc(it.item)}" placeholder="Nome do item (opcional)" maxlength="100" autocomplete="off" aria-label="Item ${i + 1}">${d.itens.length > 1 ? `<button type="button" class="ibtn" data-a="itDel" data-i="${i}" aria-label="Tirar o código ${i + 1}">${icon('trash', 15)}</button>` : ''}</div><div class="sug" data-sug="${i}" hidden></div></div>`;
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? 'Editar' : 'Nova linha'} · ${esc(lojaNome(d.loja))}</div>
      <div class="field"><label for="oc-f">Fornecedor</label><input id="oc-f" data-in="forn" list="oc-forns" value="${esc(d.forn)}" placeholder="Nome do fornecedor" maxlength="80" autocomplete="off"><datalist id="oc-forns">${nomes.map((f) => `<option value="${esc(f)}">`).join('')}</datalist></div>
      <div class="field"><label for="oc-c">CNPJ</label><input id="oc-c" data-in="cnpj" inputmode="numeric" value="${esc(d.cnpj)}" placeholder="00.000.000/0000-00" maxlength="20" autocomplete="off"></div>
      <div class="grid2"><div class="field"><label for="oc-nf">Nº da nota</label><input id="oc-nf" data-in="nf" value="${esc(d.nf)}" placeholder="Ex.: 12345" maxlength="30"></div>
        <div class="field"><label for="oc-v">Valor</label><input id="oc-v" data-in="valor" inputmode="decimal" value="${esc(String(d.valor || '').replace('.', ','))}" placeholder="Ex.: 1.250,00"></div></div>
      <div class="field"><label for="oc-em">Data de emissão</label><input id="oc-em" type="date" data-in="emissao" value="${esc(d.emissao || '')}"></div>
      <div class="field"><span class="lbl">Cód. item</span>
        <div id="ocf-fc">${fornCods()}</div>
        ${d.itens.map(itRow).join('')}
        <button type="button" class="add" data-a="itAdd">${icon('plus', 16)} Outro código</button>
        <div class="tiny">Os códigos ficam salvos no fornecedor (pelo CNPJ) e aparecem da próxima vez.</div>${datalistsCod()}</div>
      <div class="field"><div class="oc-tipo-l"><label for="oc-n">${d.tipo === 'Req' ? 'Nº da requisição' : 'Nº da OC'}</label><span class="seg oc-tipo" role="group" aria-label="OC ou requisição"><button type="button" class="${d.tipo !== 'Req' ? 'on' : ''}" data-a="ocTipo" data-v="OC" aria-pressed="${d.tipo !== 'Req'}">OC</button><button type="button" class="${d.tipo === 'Req' ? 'on' : ''}" data-a="ocTipo" data-v="Req" aria-pressed="${d.tipo === 'Req'}">Requisição</button></span></div><input id="oc-n" data-in="num" autocomplete="off" autocorrect="off" spellcheck="false" inputmode="text" value="${esc(d.num)}" placeholder="${d.tipo === 'Req' ? 'Nº da requisição · ex.: 1520' : 'Nº da OC · ex.: 4500123'}" maxlength="30"></div>
      <div class="field"><span class="lbl">Nota (arquivo)</span><div class="anexo">${d.anexo ? `<button type="button" class="pill" data-a="fVer">${icon('doc', 13)} ${esc(d.anexo.original || 'Nota')} · ${tamanhoTxt(d.anexo.tamanho || 0)}</button><button type="button" class="pill" data-a="fTirar">Remover</button>`
        : d.enviando ? '<span class="small">Enviando a nota…</span>' : `<label class="btn anexo-btn">${icon('clip', 14)} Anexar a nota (PDF, foto ou planilha)<input type="file" accept=".pdf,image/*,.xml,.xlsx,.xls,.csv" data-ch="fArq" hidden></label>`}</div></div>
      ${janelaCampo(d, 'Semana')}
      <div class="field"><span class="lbl">Loja</span>${chips([...LOJAS, 'Geral'].map((v) => ({ v, label: lojaNome(v), on: d.loja === v })), 'lj')}</div>
      <div class="field"><label for="oc-o">Observações (opcional)</label><input id="oc-o" data-in="obs" value="${esc(d.obs || '')}" placeholder="Pedido, contato…" maxlength="160"></div>
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      ocTipo: (ds) => { d.tipo = ds.v; renderSheet(); },
      forn: (v) => { d.forn = v; const f = fornPorNome(v); if (f && !soDig(d.cnpj)) { d.cnpj = f.cnpj; const el = document.getElementById('oc-c'); if (el) el.value = f.cnpj; } atualizaCods(); },
      cnpj: (v) => { d.cnpj = v; const f = fornPorCnpj(v); if (f && f.nome && !String(d.forn || '').trim()) { d.forn = f.nome; const el = document.getElementById('oc-f'); if (el) el.value = f.nome; } atualizaCods(); },
      num: (v) => { d.num = v; }, nf: (v) => { d.nf = v; }, valor: (v) => { d.valor = v; }, obs: (v) => { d.obs = v; }, emissao: (v) => { d.emissao = v; },
      lj: (x) => { d.loja = x.v; renderSheet(); },
      ...itensOn(d),
      itAdd: () => { d.itens.push(novoIt()); renderSheet(); setTimeout(() => document.querySelector(`#sheet [data-in="itCod"][data-i="${d.itens.length - 1}"]`)?.focus(), 30); },
      itDel: (ds) => { d.itens.splice(Number(ds.i), 1); renderSheet(); },
      fVer: () => d.anexo && verAnexo(d.anexo),
      fTirar: () => { if (d.anexo && d.anexo !== anexoOrig) removerArquivo(d.anexo); d.anexo = null; renderSheet(); },
      fArq: async (v, ds, el) => {
        const fl = el.files && el.files[0]; if (!fl) return;
        d.enviando = true; renderSheet();
        try { const a = await salvarAnexo(fl, 'nota-' + (d.nf || d.forn || 'oc')); if (d.anexo && d.anexo !== anexoOrig) removerArquivo(d.anexo); d.anexo = a; toast('Nota anexada'); } catch (e) { toast(e.message); }
        d.enviando = false; renderSheet();
      },
      usarFc: (ds) => {
        let it = d.itens.find((x) => !String(x.cod || '').trim() && !String(x.item || '').trim());
        if (!it) { it = novoIt(); d.itens.push(it); }
        Object.assign(it, { cod: ds.cod, item: ds.item || '' }); renderSheet();
      },
      ...janelaOn(d),
      del: () => { closeSheet(); comDesfazer('oc-del:' + id, `[data-id="${id}"]`, 'excluir', () => { removerArquivo(ex.anexo); update((s) => { s.ocs = s.ocs.filter((y) => y.id !== id); }); }, 'Excluída · ' + nomeOc(ex)); },
      save: () => { if (salvar()) { closeSheet(); toast((ex ? 'Salvo' : 'Adicionada') + ' · ' + lojaNome(d.loja) + ' · ' + (d.sem ? 'semana ' + d.sem : 'mês todo')); } }
    }
  }));
  setTimeout(() => { if (!ex) document.getElementById('oc-f')?.focus(); }, 60);
  function salvar() {
    const itens = d.itens.map((i) => ({ id: i.id || uid(), cod: String(i.cod || '').trim(), item: String(i.item || '').trim() })).filter((i) => i.cod || i.item);
    if (![d.forn, d.cnpj, d.num, d.nf].some((v) => String(v || '').trim()) && !itens.length) { toast('Preencha o fornecedor, o CNPJ, a nota ou a OC'); return false; }
    update((s) => {
      s.ocs = s.ocs || [];
      const campos = { tipo: d.tipo === 'Req' ? 'Req' : 'OC', forn: d.forn.trim(), cnpj: fmtCnpj(d.cnpj), num: d.num.trim(), nf: d.nf.trim(), emissao: d.emissao || '', valor: num(d.valor) || '', itens, anexo: d.anexo || null, loja: d.loja || 'Geral', mes: d.mes, sem: d.sem, prazo: prazoDe(d.mes, d.sem), obs: (d.obs || '').trim() };
      if (anexoOrig && d.anexo !== anexoOrig) removerArquivo(anexoOrig);
      guardarCodigos(s, itens, ex ? ex.itens || [] : []);
      s.fornOc = { ...fornecedoresDe(s) };
      juntarForn(s.fornOc, campos);
      if (ex) Object.assign(s.ocs.find((y) => y.id === id), campos);
      else s.ocs.push({ id: uid(), tipo: 'OC', status: 'aguardando', ...campos, entrada: '', criado: today() });
    });
    return true;
  }
}

// Tabelinha de uma loja na semana escolhida
function tabelaOc(loja, itens, mk, sem) {
  const tot = itens.reduce((a, x) => a + (Number(x.valor) || 0), 0);
  const cods = (x) => (x.itens || []).filter((i) => i.cod || i.item).map((i) => `<span class="ocx-cod" title="${esc(i.item || '')}">${esc(i.cod || i.item)}</span>`).join('') || '<span class="ocx-nd">—</span>';
  const nd = (v) => (String(v || '').trim() ? esc(v) : '<span class="ocx-nd">—</span>');
  const clip = (x) => (x.anexo ? ` <button class="ocx-clip" data-a="ocVerNota" data-id="${x.id}" title="Ver a nota" aria-label="Ver a nota">${icon('clip', 12)}</button>` : '');
  const aut = (x) => { const ok = stOc(x) === 'autorizada'; return `<button class="ocx-st ${ok ? 'ok' : 'no'}" data-a="ocAut" data-id="${x.id}" aria-pressed="${ok}" title="Toque para mudar">${ok ? icon('check', 12) + ' Autorizado' : 'Não autorizado'}</button>`; };
  // conferência: x.conferida = dia em que a nota foi conferida
  const conf = (x) => `<button class="ocx-st ${x.conferida ? 'ok' : 'pd'}" data-a="ocConf" data-id="${x.id}" aria-pressed="${!!x.conferida}" title="${x.conferida ? 'Conferida em ' + br(x.conferida) + ' · toque para desfazer' : 'Toque quando conferir'}">${x.conferida ? icon('check', 12) + ' Conferida' : 'A conferir'}</button>`;
  const nConf = itens.filter((x) => x.conferida).length;
  const anx = (x, curto) => x.anexo ? `<button class="ocx-anx tem" data-a="ocVerNota" data-id="${x.id}" title="${esc(x.anexo.original || 'Nota')}">${icon('doc', 14)}${curto ? '' : ' Ver nota'}</button>`
    : `<label class="ocx-anx" data-a="anexarLbl" title="Anexar a nota (PDF ou foto)">${icon('clip', 14)}${curto ? '' : ' Anexar'}<input type="file" accept=".pdf,image/*,.xml,.xlsx,.xls,.csv" data-ch="ocArq" data-id="${x.id}" hidden></label>`;
  return `<section class="ocx">
    <div class="ocx-h"><span class="ocx-lj">${icon('store', 16)} ${esc(loja === 'Geral' ? 'Geral / sem loja' : loja)}</span>
      <span class="small">${itens.length ? itens.length + (itens.length === 1 ? ' nota' : ' notas') + (tot ? ' · ' + brl(tot) : '') + ` · ${nConf} de ${itens.length} conferida${itens.length === 1 ? '' : 's'}` : ''}</span><span class="grow"></span>
      <button class="pill" data-a="ocNew" data-loja="${esc(loja)}">${icon('plus', 13)} Adicionar</button></div>
    <div class="ocx-wrap"><table class="ocx-t ocx-d">
      <thead><tr><th>Fornecedor</th><th>CNPJ</th><th>Nº nota</th><th>Emissão</th><th class="num">Valor</th><th>Cód. item</th><th>OC / REQ</th><th>Status</th><th>Conferência</th></tr></thead>
      <tbody>${itens.map((x) => `<tr data-a="ocOpen" data-id="${x.id}" data-k="oc" tabindex="0">
        <td class="ocx-f">${nd(x.forn)}</td><td class="ocx-cnpj">${nd(x.cnpj)}</td><td class="ocx-dt">${nd(x.nf)}${clip(x)}</td><td class="ocx-dt">${x.emissao ? br(x.emissao) : '<span class="ocx-nd">—</span>'}</td>
        <td class="num">${Number(x.valor) ? brl(x.valor) : '<span class="ocx-nd">—</span>'}</td><td>${cods(x)}</td>
        <td>${x.num ? `<span class="ocx-oc${x.tipo === 'Req' ? ' req' : ''}" title="${x.tipo === 'Req' ? 'Requisição' : 'Ordem de compra'}">${x.tipo === 'Req' ? 'REQ ' : 'OC '}${esc(x.num)}</span>` : '<span class="ocx-nd">—</span>'}</td><td class="ocx-sc">${aut(x)}</td><td class="ocx-sc">${conf(x)}</td></tr>`).join('')
        || '<tr class="ocx-vazio"><td colspan="9">Nada nesta semana. Toque em Adicionar.</td></tr>'}</tbody>
      ${itens.length > 1 ? `<tfoot><tr><td colspan="4">Total</td><td class="num">${brl(tot)}</td><td colspan="4"></td></tr></tfoot>` : ''}
    </table>
    <table class="ocx-t ocx-m">
      <thead><tr><th>Fornecedor<small>CNPJ</small></th><th>Nº nota<small>Emissão · OC/REQ</small></th><th class="num">Valor<small>Cód. item</small></th></tr></thead>
      <tbody>${itens.map((x) => `<tr data-a="ocOpen" data-id="${x.id}" data-k="oc">
        <td><span class="ocx-f">${nd(x.forn)}</span><small class="ocx-cnpj">${nd(x.cnpj)}</small><div class="ocx-stm">${aut(x)} ${conf(x)}</div></td>
        <td>${nd(x.nf)}${clip(x)}<small>${x.emissao ? br(x.emissao).slice(0, 5) + ' ' : ''}${x.num ? `<span class="ocx-oc${x.tipo === 'Req' ? ' req' : ''}" title="${x.tipo === 'Req' ? 'Requisição' : 'Ordem de compra'}">${x.tipo === 'Req' ? 'REQ ' : 'OC '}${esc(x.num)}</span>` : '<span class="ocx-nd">—</span>'}</small></td>
        <td class="num">${Number(x.valor) ? brl(x.valor) : '<span class="ocx-nd">—</span>'}<small>${cods(x)}</small></td></tr>`).join('')
        || '<tr class="ocx-vazio"><td colspan="3">Nada nesta semana. Toque em Adicionar.</td></tr>'}</tbody>
      ${itens.length > 1 ? `<tfoot><tr><td colspan="2">Total</td><td class="num">${brl(tot)}</td></tr></tfoot>` : ''}
    </table>
    </div></section>`;
}

// Tabelinha de notas de uma loja (mesmo modelo das OCs)
function tabelaNota(loja, itens, t, comAdd = true, titulo) {
  const tot = itens.reduce((a, x) => a + (Number(x.valor) || 0), 0);
  const nd = (v) => (String(v || '').trim() ? esc(v) : '<span class="ocx-nd">—</span>');
  const desc = (x) => esc(x.t || x.forn || rota(x) || 'Sem descrição');
  const sub = (x) => esc([x.t && x.forn ? x.forn : '', rota(x), nItens(x)].filter(Boolean).join(' · '));
  const prazo = (x) => x.prazo || prazoDe(mesDe(x), semNota(x));
  const st = (x) => {
    if (x.emitida) return `<button class="ocx-st ok" data-a="nEmit" data-id="${x.id}" title="Emitida em ${br(x.emitida)} · toque para voltar a pendente">${icon('check', 12)} Emitida</button>`;
    const late = prazo(x) < t;
    return `<button class="ocx-st ${late ? 'no' : 'pd'}" data-a="nEmit" data-id="${x.id}" title="Toque quando emitir">${late ? 'Atrasada' : 'Pendente'}</button>`;
  };
  const oc = (x) => (x.oc ? `<span class="ocx-oc">OC ${esc(x.oc)}</span>` : '<span class="ocx-nd">—</span>');
  const nome = titulo || (loja === 'Geral' ? 'Geral / sem loja' : loja);
  return `<section class="ocx">
    <div class="ocx-h"><span class="ocx-lj">${icon('store', 15)} ${esc(nome)}</span>
      <span class="small">${itens.length ? itens.length + (itens.length === 1 ? ' nota' : ' notas') + (tot ? ' · ' + brl(tot) : '') : ''}</span><span class="grow"></span>
      ${comAdd ? `<button class="pill" data-a="nNew" data-loja="${esc(loja)}">${icon('plus', 13)} Adicionar</button>` : ''}</div>
    <div class="ocx-wrap"><table class="ocx-t ocx-d">
      <thead><tr><th>Descrição</th><th>CNPJ</th><th>Nº nota</th><th>OC</th><th class="num">Valor</th><th>Prazo</th><th>Status</th></tr></thead>
      <tbody>${itens.map((x) => `<tr data-a="open" data-id="${x.id}" data-k="n" tabindex="0">
        <td><span class="ocx-f">${desc(x)}</span>${sub(x) ? `<small>${sub(x)}</small>` : ''}</td><td class="ocx-cnpj">${nd(x.cnpj)}</td><td class="ocx-dt">${nd(x.nf)}</td><td>${oc(x)}</td>
        <td class="num">${Number(x.valor) ? brl(x.valor) : '<span class="ocx-nd">—</span>'}</td><td class="ocx-dt">${br(prazo(x)).slice(0, 5)}</td><td class="ocx-sc">${st(x)}</td></tr>`).join('')
        || '<tr class="ocx-vazio"><td colspan="7">Nada nesta semana. Toque em Adicionar.</td></tr>'}</tbody>
      ${itens.length > 1 ? `<tfoot><tr><td colspan="4">Total</td><td class="num">${brl(tot)}</td><td colspan="2"></td></tr></tfoot>` : ''}
    </table>
    <table class="ocx-t ocx-m">
      <thead><tr><th>Descrição<small>CNPJ</small></th><th>Nº nota<small>OC · prazo</small></th><th class="num">Valor</th></tr></thead>
      <tbody>${itens.map((x) => `<tr data-a="open" data-id="${x.id}" data-k="n">
        <td><span class="ocx-f">${desc(x)}</span><small class="ocx-cnpj">${nd(x.cnpj)}</small><div class="ocx-stm">${st(x)}</div></td>
        <td>${nd(x.nf)}<small>${x.oc ? `<span class="ocx-oc">OC ${esc(x.oc)}</span> ` : ''}até ${br(prazo(x)).slice(0, 5)}</small></td>
        <td class="num">${Number(x.valor) ? brl(x.valor) : '<span class="ocx-nd">—</span>'}</td></tr>`).join('')
        || '<tr class="ocx-vazio"><td colspan="3">Nada nesta semana. Toque em Adicionar.</td></tr>'}</tbody>
      ${itens.length > 1 ? `<tfoot><tr><td colspan="2">Total</td><td class="num">${brl(tot)}</td></tr></tfoot>` : ''}
    </table>
    </div></section>`;
}

// ---------- Importar planilha de notas (ex.: DocumentCenter - DFE) ----------
// Lê Nome Emitente, CNPJ Emitente, Número Documento, Data de Emissão, Valor Total e Código Filial.
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const COLS = {
  forn: ['nome emitente', 'emitente', 'fornecedor', 'razao social', 'nome do emitente'],
  cnpj: ['cnpj emitente', 'cnpj', 'cnpj do emitente', 'cnpj fornecedor'],
  nf: ['numero documento', 'numero da nota', 'numero', 'nota', 'nf', 'n documento', 'nº documento'],
  valor: ['valor total', 'valor', 'valor da nota', 'total'],
  emissao: ['data de emissao', 'emissao', 'data emissao', 'data'],
  filial: ['codigo filial', 'filial', 'cod filial', 'loja']
};
async function importarPlanilha(fl, mk, sem) {
  let linhas;
  try { linhas = await lerPlanilha(fl); } catch (e) { toast(e.message || 'Não consegui ler a planilha'); return; }
  const hi = linhas.findIndex((l) => l.some((c) => COLS.forn.includes(semAcento(c)) || COLS.nf.includes(semAcento(c))));
  if (hi < 0) { toast('Não achei as colunas (Nome Emitente, Número Documento…) na planilha'); return; }
  const cab = linhas[hi].map(semAcento);
  const pos = Object.fromEntries(Object.entries(COLS).map(([k, nomes]) => [k, cab.findIndex((c) => nomes.includes(c))]));
  const pega = (l, k) => (pos[k] >= 0 ? l[pos[k]] : '');
  const chaveNf = (v) => String(v ?? '').trim().replace(/^0+(?=\d)/, ''); // o nº da nota é a referência
  const ja = new Map(); listaOc().forEach((x) => { const k = chaveNf(x.nf); if (k) ja.set(k, [...(ja.get(k) || []), x]); });
  // nota já cadastrada com esse nº: a do mesmo CNPJ (ou sem CNPJ para comparar); de outro fornecedor não pode ser remanejada
  const mesmoForn = (x, r) => { const a = soDig(x.cnpj), b = soDig(r.cnpj); return !a || !b || a === b; };
  const regs = linhas.slice(hi + 1).map((l) => {
    const forn = String(pega(l, 'forn') || '').trim(), nf = String(pega(l, 'nf') ?? '').trim(), cnpj = fmtCnpj(pega(l, 'cnpj'));
    const v = pega(l, 'valor');
    return { forn, nf, cnpj, valor: typeof v === 'number' ? v : num(v), emissao: dataPlanilha(pega(l, 'emissao')), filial: String(pega(l, 'filial') ?? '').trim() };
  }).filter((r) => (r.forn || r.nf) && !/^total/i.test(r.forn) && !/^total/i.test(String(r.nf)));
  if (!regs.length) { toast('A planilha não tem notas'); return; }
  const vistos = new Set();
  regs.forEach((r, i) => { const k = chaveNf(r.nf); r.i = i; const rep = !!k && vistos.has(k), xs = (k && !rep && ja.get(k)) || [];
    r.dup = rep || xs.length > 0; r.on = !r.dup; r.mv = false;
    r.ex = xs.find((x) => soDig(x.cnpj) && soDig(x.cnpj) === soDig(r.cnpj)) || xs.find((x) => mesmoForn(x, r)) || null;
    r.pq = rep ? 'repetida na planilha' : xs.length && !r.ex ? 'nº já usado por ' + (xs[0].forn || 'outro fornecedor') : '';
    if (k) vistos.add(k);
  });
  if (regs.every((r) => r.dup && !(r.ex && foraDaJanela(r.ex, mk, sem || 0)))) { toast('Todas as notas desta planilha já estão ' + (sem ? 'na semana ' + sem : 'no app')); return; }
  abrirImportacao(regs, fl.name, mk, sem);
}
const foraDaJanela = (x, mes, sem) => mesDe(x) !== mes || semNota(x) !== sem;
const nomeJanela = (mes, sem, ref) => (sem ? 'Semana ' + sem : 'Mês todo') + (mes !== ref ? ' de ' + monthName(mes).toLowerCase() : '');
function abrirImportacao(regs, nomeArq, mk, sem) {
  const mapa = { ...(get().settings?.filialLoja || {}) };
  const filiais = [...new Set(regs.filter((r) => !r.dup).map((r) => r.filial))];
  filiais.forEach((f) => { if (!mapa[f]) mapa[f] = ui.loja !== 'Todos' ? ui.loja : (filiais.length === 1 ? LOJAS[0] : 'Geral'); });
  const d = { mes: mk, sem: sem || 0 };
  // marcar uma nota não volta as listas para o topo
  const redesenhar = () => { const ls = () => [...document.querySelectorAll('#sheet .imp-l')], y = ls().map((l) => l.scrollTop); renderSheet(); ls().forEach((l, i) => { l.scrollTop = y[i] || 0; }); };
  const lojaNome = (v) => (v === 'Geral' ? 'Geral / sem loja' : v);
  openSheet(() => {
    const sel = regs.filter((r) => r.on);
    // já estão no app em outra semana: dá para remanejar para a janela escolhida
    const fora = regs.filter((r) => r.ex && foraDaJanela(r.ex, d.mes, d.sem)), mover = fora.filter((r) => r.mv);
    const aqui = regs.filter((r) => !fora.includes(r)), novas = regs.filter((r) => !r.dup).length;
    const dest = nomeJanela(d.mes, d.sem, mk), todas = fora.length > 0 && mover.length === fora.length;
    const linha = (r, on, acao, sub) => `<button type="button" class="imp-r ${on ? 'on' : ''}" data-a="${acao}" data-i="${r.i}" aria-pressed="${on}">
            <span class="imp-ck">${on ? icon('check', 14) : ''}</span>
            <span class="grow"><b>${esc(r.forn || '—')}</b><small>NF ${esc(r.nf || '—')}${sub}</small></span>
            <span class="imp-v">${r.valor ? brl(r.valor) : '—'}</span></button>`;
    const art = (n) => (n ? 'a' : 'o'); // a Semana 5 / o Mês todo
    const nt = (n) => n + (n === 1 ? ' nota' : ' notas');
    return {
      html: `<div class="sheet-t">Importar notas · ${regs.length}</div>
        <div class="tiny">${esc(nomeArq)}</div>
        ${filiais.map((f) => `<div class="field"><span class="lbl">${f ? 'Filial ' + esc(f) + ' é a loja' : 'Loja'}</span>${chips([...LOJAS, 'Geral'].map((v) => ({ v, label: lojaNome(v), on: mapa[f] === v })).map((c) => ({ ...c, v: f + '¦' + c.v })), 'impLj')}</div>`).join('')}
        ${janelaCampo(d, 'Colocar na semana')}
        ${fora.length ? `<div class="field"><span class="lbl">Já estão em outra semana · ${mover.length} de ${fora.length} para remanejar</span>
          <button type="button" class="btn block mb8" data-a="impMvTodas" aria-pressed="${todas}">${todas ? 'Deixar todas onde estão' : `Remanejar ${fora.length === 1 ? 'a nota' : 'todas'} para ${art(d.sem)} ${dest}`}</button>
          <div class="imp-l">${fora.map((r) => { const de = nomeJanela(mesDe(r.ex), semNota(r.ex), d.mes); return linha(r, r.mv, 'impMv', ` · ${esc(lojaNome(r.ex.loja || 'Geral'))} · <em>${r.mv ? `${de} → ${dest}` : `está n${art(semNota(r.ex))} ${de}`}</em>`); }).join('')}</div></div>` : ''}
        ${aqui.length ? `<div class="field"><span class="lbl">Notas novas · ${sel.length} de ${novas} marcadas${aqui.length > novas ? ` · ${aqui.length - novas} não ${aqui.length - novas === 1 ? 'entra' : 'entram'}` : ''}</span>
          <div class="imp-l">${aqui.map((r) => linha(r, r.on, 'impTog', `${r.emissao ? ' · ' + br(r.emissao) : ''}${r.cnpj ? ' · ' + esc(r.cnpj) : ''}${r.dup ? ` · <em>${esc(r.pq || 'já está nesta semana')} · não será importada</em>` : ''}`)).join('')}</div></div>` : ''}
        <div class="actions"><button class="btn primary" data-a="impOk">${mover.length ? (sel.length ? `Importar ${sel.length} e remanejar ${mover.length}` : `Remanejar ${nt(mover.length)}`) : `Importar ${nt(sel.length)}`}</button></div>`,
      on: {
        impLj: (x) => { const [f, v] = x.v.split('¦'); mapa[f] = v; renderSheet(); },
        impTog: (ds) => { const r = regs[ds.i]; if (r.dup) { toast(r.pq ? 'Não entra: ' + r.pq : 'Essa nota já está nesta semana'); return; } r.on = !r.on; redesenhar(); },
        impMv: (ds) => { const r = regs[ds.i]; r.mv = !r.mv; redesenhar(); },
        impMvTodas: () => { fora.forEach((r) => { r.mv = !todas; }); renderSheet(); },
        ...janelaOn(d),
        impOk: () => {
          const xs = sel; if (!xs.length && !mover.length) { toast('Marque ao menos uma nota'); return; }
          const ids = new Set(mover.map((r) => r.ex.id));
          update((s) => {
            s.ocs = s.ocs || []; s.settings = s.settings || {};
            s.settings.filialLoja = { ...(s.settings.filialLoja || {}), ...mapa };
            s.fornOc = { ...fornecedoresDe(s) };
            // remanejar só troca a semana: status, OC, códigos, anexo e loja ficam como estão
            s.ocs.forEach((y) => { if (ids.has(y.id)) Object.assign(y, { mes: d.mes, sem: d.sem, prazo: prazoDe(d.mes, d.sem) }); });
            xs.forEach((r) => {
              const campos = { forn: r.forn, cnpj: r.cnpj, num: '', nf: r.nf, emissao: r.emissao, valor: r.valor || '', itens: [], anexo: null, loja: mapa[r.filial] || 'Geral', mes: d.mes, sem: d.sem, prazo: prazoDe(d.mes, d.sem), obs: '' };
              juntarForn(s.fornOc, campos);
              s.ocs.push({ id: uid(), tipo: 'OC', status: 'aguardando', ...campos, entrada: '', criado: today() });
            });
          });
          closeSheet(); toast([xs.length ? nt(xs.length) + (xs.length === 1 ? ' importada' : ' importadas') : '', mover.length ? nt(mover.length) + (mover.length === 1 ? ' remanejada' : ' remanejadas') + ` para ${art(d.sem)} ${dest}` : ''].filter(Boolean).join(' · '));
        }
      }
    };
  });
}

export function emissoesPendentes(l = 'Todos') { return nPend(l) + evPend(l).length + nOc(l); }

export function render() {
  const t = today(), cur = monthKey(t);
  const mk = ui.mes || cur;
  const ws = semanasDoMes(mk);
  const abas = `<div class="seg ag-abas" role="group" aria-label="Notas, OCs ou eventos">${[['notas', 'receipt', 'Notas', nPend(ui.loja)], ['ocs', 'clip', 'OCs', nOc(ui.loja)], ['eventos', 'cal', 'Notas de eventos', evPend(ui.loja).length]].map(([k, ic, l, n]) => `<button class="${ui.aba === k ? 'on' : ''}" data-a="aba" data-v="${k}" aria-pressed="${ui.aba === k}">${icon(ic, 14)} ${l}${n ? ` <em class="at-n">${n}</em>` : ''}</button>`).join('')}</div>`;
  const nav = `<div class="between mb8 em-nav"><button class="ibtn" data-a="prev" aria-label="Mês anterior">${icon('back', 18)}</button><b>${monthName(mk)} ${mk.slice(0, 4)}</b><button class="ibtn" data-a="next" aria-label="Próximo mês">${icon('next', 18)}</button></div>${mk !== cur ? '<div class="em-hoje"><button class="lnk small" data-a="hoje">voltar para o mês atual</button></div>' : ''}`;
  const total = emissoesPendentes(ui.loja);
  // um bloco por janela: título com as datas, "esta semana" e quantos itens
  const bloco = (titulo, itens, linha, atual, vazio = 'Nada nesta janela', extra = '') => `<div class="em-jan ${atual ? 'atual' : ''}"><div class="em-jan-h"><b>${titulo}</b>${atual ? '<span class="em-agora">esta semana</span>' : ''}<span class="em-jan-n">${itens.length}</span></div>${extra}
      <div class="tlist">${itens.map(linha).join('') || `<div class="em-vazio">${vazio}</div>`}</div></div>`;
  let corpo;

  if (ui.aba === 'notas') {
    // janela da semana escolhida (abre na semana de hoje) e uma tabelinha por loja, como nas OCs
    if (ui.semNMes !== mk) { ui.semN = mk === cur ? semDe(t) : 1; ui.semNMes = mk; }
    const sel = ui.semN;
    const doMes = lista().filter((x) => mesDe(x) === mk);
    const daSem = doMes.filter((x) => (sel ? semNota(x) === sel : true));
    const nSem = (n) => doMes.filter((x) => semNota(x) === n && !x.emitida).length;
    const antigas = mk === cur ? lista().filter((x) => naLoja(ui.loja, x) && !x.emitida && mesDe(x) < cur) : [];
    const janelas = `<div class="ocs-sem" role="group" aria-label="Janela da semana">${ws.map((w) => `<button class="${sel === w.n ? 'on' : ''}" data-a="nSem" data-v="${w.n}" aria-pressed="${sel === w.n}"><b>Semana ${w.n}</b><small>${dd(w.ini)} a ${dd(w.fim)}${t >= w.ini && t <= w.fim ? ' · hoje' : ''}</small>${nSem(w.n) ? `<i>${nSem(w.n)}</i>` : ''}</button>`).join('')}<button class="${!sel ? 'on' : ''}" data-a="nSem" data-v="0" aria-pressed="${!sel}"><b>Mês todo</b><small>${doMes.length} ${doMes.length === 1 ? 'nota' : 'notas'}</small></button></div>`;
    const lojas = ui.loja === 'Todos' ? [...LOJAS, 'Geral'] : [ui.loja, 'Geral'];
    const ordN = (a, b) => (!!a.emitida - !!b.emitida) || (a.prazo || '9').localeCompare(b.prazo || '9');
    const porLj = (l) => daSem.filter((x) => (lojaTxt(x.loja) || 'Geral') === l).sort(ordN);
    const w = sel ? ws[sel - 1] : null;
    corpo = `${nav}
      ${janelas}
      <div class="ocs-tit"><b>${w ? `Semana ${w.n} · ${DIAS[dow(w.ini)]} ${br(w.ini).slice(0, 5)} a ${DIAS[dow(w.fim)]} ${br(w.fim).slice(0, 5)}` : monthName(mk) + ' · mês todo'}</b><span class="grow"></span><button class="pill" data-a="codigos">${icon('search', 13)} Códigos salvos</button></div>
      ${antigas.length ? tabelaNota('Geral', antigas.sort(ordN), t, false, 'Ficaram de meses anteriores') : ''}
      ${lojas.filter((l) => l !== 'Geral' || porLj('Geral').length).map((l) => tabelaNota(l, porLj(l), t)).join('')}
      <div class="tiny mt8">Toque numa linha para editar. Toque no status quando a nota for emitida.</div>`;
  } else if (ui.aba === 'ocs') {
    // janela da semana escolhida (abre na semana de hoje) e uma tabelinha por loja
    if (ui.semOcMes !== mk) { ui.semOc = mk === cur ? semDe(t) : 1; ui.semOcMes = mk; }
    const doMes = listaOc().filter((x) => mesDe(x) === mk);
    const sel = ui.semOc;
    const daSem = doMes.filter((x) => (sel ? semNota(x) === sel : true));
    const nSem = (n) => doMes.filter((x) => semNota(x) === n).length;
    const janelas = `<div class="ocs-sem" role="group" aria-label="Janela da semana">${ws.map((w) => `<button class="${sel === w.n ? 'on' : ''}" data-a="ocSem" data-v="${w.n}" aria-pressed="${sel === w.n}"><b>Semana ${w.n}</b><small>${dd(w.ini)} a ${dd(w.fim)}${t >= w.ini && t <= w.fim ? ' · hoje' : ''}</small>${nSem(w.n) ? `<i>${nSem(w.n)}</i>` : ''}</button>`).join('')}<button class="${!sel ? 'on' : ''}" data-a="ocSem" data-v="0" aria-pressed="${!sel}"><b>Mês todo</b><small>${doMes.length} ${doMes.length === 1 ? 'nota' : 'notas'}</small></button></div>`;
    const lojas = ui.loja === 'Todos' ? [...LOJAS, 'Geral'] : [ui.loja, 'Geral'];
    const porLj = (l) => daSem.filter((x) => (lojaTxt(x.loja) || 'Geral') === l).sort((a, b) => (a.forn || '').localeCompare(b.forn || ''));
    const w = sel ? ws[sel - 1] : null;
    corpo = `${nav}
      ${janelas}
      <div class="ocs-tit"><b>${w ? `Semana ${w.n} · ${DIAS[dow(w.ini)]} ${br(w.ini).slice(0, 5)} a ${DIAS[dow(w.fim)]} ${br(w.fim).slice(0, 5)}` : monthName(mk) + ' · mês todo'}</b><span class="grow"></span><label class="pill" data-a="importarLbl" title="Planilha do DocumentCenter (.xlsx ou .csv)">${icon('table', 13)} Importar planilha<input type="file" accept=".xlsx,.csv" data-ch="ocImport" hidden></label><button class="pill" data-a="codigos">${icon('search', 13)} Códigos salvos</button></div>
      ${lojas.filter((l) => l !== 'Geral' || porLj('Geral').length).map((l) => tabelaOc(l, porLj(l), mk, sel)).join('')}
      <div class="tiny mt8">Toque numa linha para editar. Os códigos de item ficam salvos no fornecedor, pelo CNPJ.</div>`;
  } else {
    // lista de tudo que teve de eventos no mês (mesmo estilo das OCs)
    setTimeout(trazerEventosDaAgenda, 0);
    const ord = (a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || ''));
    const doMes = eventos(ui.loja).filter((e) => monthKey(e.data) === mk).sort(ord);
    const antigos = mk === cur ? eventos(ui.loja).filter((e) => !e.notaEmitida && monthKey(e.data) < cur).sort(ord) : [];
    corpo = `${nav}
      ${antigos.length ? tabelaEventos(antigos, t, 'Meses anteriores, ainda sem nota') : ''}
      ${tabelaEventos(doMes, t, 'Eventos de ' + monthName(mk).toLowerCase())}
      <div class="tiny mt8">Os eventos aparecem também no calendário da Agenda, e o que você marcar como Evento no calendário aparece aqui. Toque numa linha para abrir o relatório do evento.</div>`;
  }

  return {
    html: `${header('Emissões de notas', (total ? total + (total === 1 ? ' pendente · ' : ' pendentes · ') : '') + 'notas, OCs e eventos')}
      ${lojaTabs(LOJAS, ui.loja, emissoesPendentes, 'loja')}
      ${abas}${corpo}`,
    on: {
      loja: (d) => { ui.loja = d.v; refresh(); },
      aba: (d) => { ui.aba = d.v; refresh(); },
      prev: () => { ui.mes = addMonths(mk, -1); refresh(); },
      next: () => { ui.mes = addMonths(mk, 1); refresh(); },
      hoje: () => { ui.mes = null; refresh(); },
      new: () => abrir(null, mk),
      nNew: (d) => abrir(null, mk, d.loja || (ui.loja !== 'Todos' ? ui.loja : 'Geral'), ui.semN),
      nSem: (d) => { ui.semN = Number(d.v); refresh(); },
      nEmit: (d) => { const x = lista().find((y) => y.id === d.id); if (!x) return; const nv = x.emitida ? '' : today(); update((s) => { const y = s.emissoes.find((z) => z.id === d.id); if (y) y.emitida = nv; }); toast((nv ? 'Emitida · ' : 'Voltou para pendente · ') + (x.t || x.forn || x.nf || '')); },
      ocNew: (d) => abrirOc(null, mk, d.loja || (ui.loja !== 'Todos' ? ui.loja : 'Geral'), ui.aba === 'ocs' ? ui.semOc : undefined),
      ocSem: (d) => { ui.semOc = Number(d.v); refresh(); },
      ocAut: (d) => { const x = listaOc().find((y) => y.id === d.id); if (!x) return; const nv = stOc(x) === 'autorizada' ? 'aguardando' : 'autorizada'; update((s) => { const y = s.ocs.find((z) => z.id === d.id); if (y) y.status = nv; }); toast(nv === 'autorizada' ? 'Autorizado · ' + (x.forn || x.nf) : 'Não autorizado · ' + (x.forn || x.nf)); },
      ocConf: (d) => { const x = listaOc().find((y) => y.id === d.id); if (!x) return; const nv = x.conferida ? '' : today(); update((s) => { const y = s.ocs.find((z) => z.id === d.id); if (y) y.conferida = nv; }); toast((nv ? 'Conferida · ' : 'Voltou para a conferir · ') + (x.forn || x.nf || '')); },
      ocImport: (v, ds, el) => { const fl = el.files && el.files[0]; el.value = ''; if (fl) importarPlanilha(fl, mk, ui.semOc); },
      ocVerNota: (d) => { const x = listaOc().find((y) => y.id === d.id); if (x && x.anexo) verAnexo(x.anexo); },
      ocArq: async (v, ds, el) => {
        const fl = el.files && el.files[0]; const x = listaOc().find((y) => y.id === ds.id); if (!fl || !x) return;
        toast('Enviando a nota…');
        try { const a = await salvarAnexo(fl, 'nota-' + (x.nf || x.forn || 'oc')); update((s) => { const y = s.ocs.find((z) => z.id === ds.id); if (y) y.anexo = a; }); toast('Nota anexada · ' + fl.name); }
        catch (e) { toast(e.message); }
      },
      ocOpen: (d) => abrirOc(d.id),
      ocEntrada: (d) => darEntrada(d.id),
      ocAutorizar: (d) => mudarStatus([d.id], 'autorizada'),
      ocAgr: (d) => { ui.agr = d.v; refresh(); },
      codigos: () => abrirCodigos(),
      ocCopiar: (d) => {
        const xs = (grupos[d.g] || []).map((id) => listaOc().find((y) => y.id === id)).filter(Boolean);
        const tit = d.g === 'antigas' ? 'meses anteriores' : d.g === 's0' ? monthName(mk) + ' (mês todo)' : /^s\d/.test(d.g) ? rotSem(ws[Number(d.g.slice(1)) - 1]) + '/' + mk.slice(5, 7) : d.g.split(':').slice(1).join(':') || 'sem fornecedor';
        copiarTexto(['Entrada de notas · ' + tit, ...xs.map((x, i) => `${i + 1}. ${textoOc(x)} · ${lojaTxt(x.loja) || 'Geral'} · ${x.entrada ? 'entrada dada' : STATUS_OC[stOc(x)].l}${itensTxt(x)}`), 'Total: ' + brl(xs.reduce((a, x) => a + (Number(x.valor) || 0), 0))].join('\n'), 'Copiado · ' + xs.length + (xs.length === 1 ? ' nota' : ' notas'));
      },
      ocAutLote: (d) => {
        const ids = (grupos[d.g] || []).filter((id) => { const x = listaOc().find((y) => y.id === id); return x && !x.entrada && stOc(x) === 'aguardando'; });
        if (ids.length) mudarStatus(ids, 'autorizada');
      },
      ocEntradaLote: (d) => {
        const ids = (grupos[d.g] || []).filter((id) => { const x = listaOc().find((y) => y.id === id); return x && !x.entrada; });
        if (!ids.length) return;
        comDesfazer('oc-lote:' + mk + ':' + d.g, `[data-a="ocEntradaLote"][data-g="${CSS.escape(d.g)}"]`, 'concluir', () => update((s) => { s.ocs.forEach((x) => { if (ids.includes(x.id)) x.entrada = today(); }); }), 'Entrada dada em ' + ids.length + ' notas');
      },
      open: (d) => abrir(d.id),
      abrirEv: () => { location.hash = '#/agenda'; },
      evAbrir: (d) => abrirFesta(d.id),
      evNovo: () => abrirFesta(null, { data: mk === cur ? t : mk + '-01' }),
      evNota: (d) => marcarEvento(d.id, 'notaEmitida'),
      evTicket: (d) => marcarEvento(d.id, 'anexoTicket'),
      evAut: (d) => marcarEvento(d.id, 'ticketAut'),
      evVerAnexo: (d) => { const e = (get().eventos || []).find((x) => x.id === d.id); if (e && e.anexo) verAnexo(e.anexo); },
      anexo: (d) => { const e = (get().eventos || []).find((x) => x.id === d.id); if (e && e.anexo) verAnexo(e.anexo); },
      emitir: (d) => emitir(d.id, d.k),
      menu: (alvo) => {
        const row = alvo.closest('.tl-link[data-id]'); if (!row) return null;
        const { id, k } = row.dataset;
        if (k === 'oc') {
          const x = listaOc().find((y) => y.id === id); if (!x) return null;
          return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrirOc(id) },
            { label: 'Copiar dados', icone: 'text', fn: () => copiarTexto(textoOc(x), 'Copiado') },
            ...Object.entries(STATUS_OC).filter(([k]) => k !== stOc(x)).map(([k, s]) => ({ label: 'Marcar como ' + s.l.toLowerCase(), icone: k === 'autorizada' ? 'check' : k === 'recusada' ? 'x' : 'clock', fn: () => mudarStatus([id], k) })),
            x.entrada ? { label: 'Voltar para sem entrada', icone: 'back', fn: () => update((s) => { s.ocs.find((y) => y.id === id).entrada = ''; }) } : { label: 'Dar entrada', icone: 'check', fn: () => darEntrada(id) },
            '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('oc-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.ocs = s.ocs.filter((y) => y.id !== id); }), 'Excluída · ' + nomeOc(x)) }];
        }
        if (k === 'ev') {
          const e = (get().eventos || []).find((x) => x.id === id); if (!e) return null;
          return [e.notaEmitida ? { label: 'Marcar nota como pendente', icone: 'back', fn: () => update((s) => { s.eventos.find((x) => x.id === id).notaEmitida = false; }) } : { label: 'Marcar nota como emitida', icone: 'check', fn: () => emitir(id, 'ev') },
            ...(e.anexo ? [{ label: 'Ver a nota anexada', icone: 'doc', fn: () => verAnexo(e.anexo) }] : []),
            { label: 'Abrir na Agenda', icone: 'cal', fn: () => { location.hash = '#/agenda'; } }];
        }
        const x = lista().find((y) => y.id === id); if (!x) return null;
        return [{ label: 'Abrir / editar', icone: 'pencil', fn: () => abrir(id) },
          { label: 'Copiar dados da nota', icone: 'text', fn: () => copiar(x) },
          x.emitida ? { label: 'Voltar para pendente', icone: 'back', fn: () => update((s) => { s.emissoes.find((y) => y.id === id).emitida = ''; }) } : { label: 'Marcar como emitida', icone: 'check', fn: () => emitir(id, 'n') },
          '-', { label: 'Excluir', icone: 'trash', perigo: true, fn: () => comDesfazer('emi-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.emissoes = s.emissoes.filter((y) => y.id !== id); }), 'Excluída · ' + (x.t || x.forn || '')) }];
      }
    }
  };
}

// Texto da nota para colar no sistema, no e-mail ou no WhatsApp
function copiar(x) {
  const L = [x.t || x.forn || 'Nota', x.nf ? 'Nº da nota: ' + x.nf : '', x.oc ? 'Nº da OC: ' + x.oc : '', rota(x) ? 'Transferência: ' + rota(x) : '',
    x.forn ? 'Fornecedor: ' + x.forn : '', x.cnpj ? 'CNPJ: ' + x.cnpj : '', Number(x.valor) ? 'Valor: ' + brl(x.valor) : ''].filter(Boolean);
  if ((x.itens || []).length) {
    L.push('', 'Itens:');
    x.itens.forEach((i, n) => L.push(`${n + 1}. ${i.cod ? '[' + i.cod + '] ' : ''}${i.item}${i.qtd ? ' · ' + i.qtd + (i.un ? ' ' + i.un : '') : ''}${num(i.vu) ? ' · ' + brl(num(i.vu)) + ' cada' : ''}`));
  }
  if (x.obs) L.push('', 'Obs.: ' + x.obs);
  const txt = L.join('\n');
  const ok = () => toast('Dados da nota copiados');
  const reserva = () => { const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('Não consegui copiar'); } a.remove(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, reserva); else reserva();
}

function emitir(id, k) {
  if (k === 'ev') {
    const e = (get().eventos || []).find((x) => x.id === id); if (!e) return;
    comDesfazer('emi:' + id, `[data-a="emitir"][data-id="${id}"]`, 'concluir', () => update((s) => { s.eventos.find((x) => x.id === id).notaEmitida = true; }), 'Nota emitida · ' + nomeEv(e));
    return;
  }
  const x = lista().find((y) => y.id === id); if (!x) return;
  comDesfazer('emi:' + id, `[data-a="emitir"][data-id="${id}"]`, 'concluir', () => update((s) => { s.emissoes.find((y) => y.id === id).emitida = today(); }), 'Nota emitida · ' + (x.t || x.forn || ''));
}

function abrir(id, mkTela, lojaIni, semIni) {
  const ex = id ? lista().find((x) => x.id === id) : null;
  const t = today();
  // janela padrão: a semana de hoje (no mês atual) ou a semana 1 (em outro mês)
  const mk0 = ex ? mesDe(ex) : mkTela || monthKey(t);
  const d = ex ? { nf: '', oc: '', forn: '', cnpj: '', loja: 'Geral', de: '', para: '', ...ex, itens: (ex.itens || []).map((i) => ({ ...i })), mes: mk0, sem: semNota(ex) } : { t: '', nf: '', oc: '', valor: '', forn: '', cnpj: '', loja: lojaIni || (ui.loja !== 'Todos' ? ui.loja : 'Geral'), de: '', para: '', itens: [], mes: mk0, sem: semIni !== undefined ? semIni : (mk0 === monthKey(t) ? semDe(t) : 1), obs: '' };
  const novoItem = () => ({ id: uid(), cod: '', item: '', qtd: '', un: '', vu: '' });
  const focar = (sel) => setTimeout(() => document.querySelector(sel)?.focus(), 30);
  openSheet(() => {
    const ws = semanasDoMes(d.mes);
    if (d.sem > ws.length) d.sem = ws.length;
    const tot = totalItens(d.itens);
    const itemRow = (it, i) => `<div class="em-it">
        <div class="em-it-l1"><span class="em-it-n">${i + 1}</span><input class="em-cod" data-in="itCod" data-i="${i}" autocomplete="off" value="${esc(it.cod)}" placeholder="Código" maxlength="30" aria-label="Código do item ${i + 1}"><input class="grow" data-in="itNome" data-i="${i}" autocomplete="off" value="${esc(it.item)}" placeholder="Item" maxlength="100" aria-label="Item ${i + 1}"></div><div class="sug" data-sug="${i}" hidden></div>
        <div class="em-it-l2"><input data-in="itQtd" data-i="${i}" inputmode="decimal" value="${esc(it.qtd)}" placeholder="Qtd" aria-label="Quantidade"><input data-in="itUn" data-i="${i}" value="${esc(it.un)}" placeholder="Un (cx, kg…)" maxlength="10" aria-label="Unidade"><input data-in="itVu" data-i="${i}" data-enter="itAdd" inputmode="decimal" value="${esc(it.vu)}" placeholder="Valor unit." aria-label="Valor unitário">
          <button type="button" class="ibtn" data-a="itDel" data-i="${i}" aria-label="Tirar o item ${i + 1}">${icon('trash', 15)}</button></div></div>`;
    return {
      html: `<div class="sheet-t">${ex ? 'Nota / OC' : 'Nova nota / OC'}</div>
      <div class="field"><label for="em-t">Descrição</label><input id="em-t" data-in="t" value="${esc(d.t || '')}" placeholder="Do que é? · ex.: Embalagens, manutenção do freezer" maxlength="120"></div>
      <div class="grid2"><div class="field"><label for="em-nf">Nº da nota</label><input id="em-nf" data-in="nf" value="${esc(d.nf)}" placeholder="Ex.: 12345" maxlength="30"></div>
        <div class="field"><label for="em-oc">Nº da OC</label><input id="em-oc" data-in="oc" value="${esc(d.oc)}" placeholder="Ex.: 4500123" maxlength="30"></div></div>
      <div class="grid2"><div class="field"><label for="em-v">Valor</label><input id="em-v" data-in="valor" inputmode="decimal" value="${esc(String(d.valor || '').replace('.', ','))}" placeholder="Ex.: 1.250,00"></div>
        <div class="field"><label for="em-c">CNPJ do fornecedor</label><input id="em-c" data-in="cnpj" inputmode="numeric" value="${esc(d.cnpj)}" placeholder="00.000.000/0000-00" maxlength="20"></div></div>
      <div class="field"><label for="em-f">Fornecedor (opcional)</label><input id="em-f" data-in="forn" value="${esc(d.forn)}" placeholder="Nome do fornecedor" maxlength="80"></div>
      <div class="field"><span class="lbl">Transferência (opcional) · de qual loja para qual loja</span>
        <div class="em-rota"><input id="em-de" data-in="de" list="em-lojas" value="${esc(d.de)}" placeholder="De · ex.: Parnamirim" maxlength="60" aria-label="De qual loja"><span aria-hidden="true">→</span><input id="em-para" data-in="para" list="em-lojas" value="${esc(d.para)}" placeholder="Para · ex.: Lagoa Mall" maxlength="60" aria-label="Para qual loja"></div>
        <datalist id="em-lojas">${LOJAS.map((l) => `<option value="${esc(l)}">`).join('')}</datalist></div>
      <div class="field"><span class="lbl">Itens da nota${d.itens.length ? ' · ' + d.itens.length : ''}</span>
        ${d.itens.map(itemRow).join('')}
        <button type="button" class="add" data-a="itAdd">${icon('plus', 16)} Adicionar item</button>${datalistsCod()}
        ${tot ? `<div class="tiny em-tot">Total dos itens: <b>${brl(tot)}</b>${String(d.valor || '').trim() ? '' : ' · vira o valor da nota'}</div>` : ''}</div>
      ${janelaCampo(d)}
      <div class="field"><span class="lbl">Loja (opcional)</span>${chips(['Geral', ...LOJAS].map((v) => ({ v, label: v === 'Geral' ? 'Geral / sem loja' : v, on: d.loja === v })), 'lj')}</div>
      <div class="field"><label for="em-o">Observações</label><input id="em-o" data-in="obs" value="${esc(d.obs || '')}" placeholder="E-mail, pedido…" maxlength="160"></div>
      ${ex && ex.emitida ? `<div class="tiny">Emitida em ${br(ex.emitida)}</div>` : ''}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}${ex && !ex.emitida ? '<button class="btn" data-a="emit">Marcar como emitida</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
      on: {
        t: (v) => { d.t = v; }, nf: (v) => { d.nf = v; }, oc: (v) => { d.oc = v; }, valor: (v) => { d.valor = v; }, cnpj: (v) => { d.cnpj = v; }, forn: (v) => { d.forn = v; }, obs: (v) => { d.obs = v; },
        de: (v) => { d.de = v; }, para: (v) => { d.para = v; },
        ...itensOn(d), itQtd: (v, ds) => { d.itens[ds.i].qtd = v; },
        itUn: (v, ds) => { d.itens[ds.i].un = v; }, itVu: (v, ds) => { d.itens[ds.i].vu = v; },
        itAdd: () => { d.itens.push(novoItem()); renderSheet(); focar(`#sheet [data-in="itCod"][data-i="${d.itens.length - 1}"]`); },
        itDel: (ds) => { d.itens.splice(Number(ds.i), 1); renderSheet(); },
        lj: (x) => { d.loja = x.v; renderSheet(); },
        ...janelaOn(d),
        del: () => { closeSheet(); comDesfazer('emi-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.emissoes = s.emissoes.filter((y) => y.id !== id); }), 'Excluída · ' + (ex.t || ex.forn || '')); },
        emit: () => { if (!salvar()) return; closeSheet(); emitir(id, 'n'); },
        save: () => { if (salvar()) { closeSheet(); toast((ex ? 'Salvo' : 'Adicionada') + ' · ' + (d.sem ? 'semana ' + d.sem : 'mês todo') + ' de ' + monthName(d.mes).toLowerCase()); } }
      }
    };
  });
  setTimeout(() => { if (!ex) document.getElementById('em-t')?.focus(); }, 60);
  function salvar() {
    const itens = d.itens.map((i) => ({ id: i.id || uid(), cod: String(i.cod || '').trim(), item: String(i.item || '').trim(), qtd: String(i.qtd || '').trim(), un: String(i.un || '').trim(), vu: String(i.vu || '').trim() })).filter((i) => i.cod || i.item);
    if (![d.t, d.nf, d.oc, d.forn, d.de, d.para].some((v) => String(v || '').trim()) && !itens.length) { toast('Preencha a descrição, o nº da nota, o nº da OC ou os itens'); return false; }
    const valor = num(d.valor) || totalItens(itens) || '';
    update((s) => {
      s.emissoes = s.emissoes || [];
      guardarCodigos(s, itens, ex ? ex.itens || [] : []);
      const campos = { t: (d.t || '').trim(), nf: d.nf.trim(), oc: d.oc.trim(), valor, forn: d.forn.trim(), de: d.de.trim(), para: d.para.trim(), itens, cnpj: fmtCnpj(d.cnpj), loja: d.loja, mes: d.mes, sem: d.sem, prazo: prazoDe(d.mes, d.sem), obs: (d.obs || '').trim() };
      if (ex) Object.assign(s.emissoes.find((y) => y.id === id), campos);
      else s.emissoes.push({ id: uid(), ...campos, emitida: '', criado: today() });
    });
    return true;
  }
}
