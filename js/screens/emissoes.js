// Emissões de notas, em duas abas, divididas por mês e por janela (semana do mês):
// - Notas e OCs: cadastradas aqui (s.emissoes: { id, t, nf, oc, valor, forn, cnpj, loja, mes, sem, prazo, obs, emitida }); loja 'Geral' = sem loja
//   mes = 'AAAA-MM' e sem = nº da semana (0 = mês todo). O prazo é o último dia da janela.
// - Eventos: as notas dos eventos da Agenda (e.notaEmitida), na semana do evento
// Semanas do mês: segunda a domingo, cortadas no mês. Ex.: dezembro/2026 → Semana 1 = 01 a 06 (ter a dom), Semana 2 = 07 a 13…
import { get, update, LOJAS } from '../store.js';
import { header, icon, lojaTabs, chips, comDesfazer, refresh, openSheet, closeSheet, renderSheet, toast } from '../ui.js';
import { today, br, esc, uid, monthKey, monthLen, addMonths, monthName, addDays, dow } from '../util.js';
import { verAnexo } from '../anexos.js';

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
const num = (v) => { const s = String(v ?? '').trim(); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0; };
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
// listas de sugestão para os campos Código e Item
const datalistsCod = () => { const c = [...catalogo()].sort(ordCat).slice(0, 400); return `<datalist id="cat-cod">${c.filter((e) => e.cod).map((e) => `<option value="${esc(e.cod)}">${esc(e.item)}</option>`).join('')}</datalist><datalist id="cat-nome">${c.filter((e) => e.item).map((e) => `<option value="${esc(e.item)}">${esc(e.cod || '')}</option>`).join('')}</datalist>`; };
// ao digitar o código (ou o nome), preenche o outro campo e a unidade com o que já foi usado
function itensOn(d) {
  const pos = (ds, campo) => document.querySelector(`#sheet [data-in="${campo}"][data-i="${ds.i}"]`);
  return {
    itCod: (v, ds) => { const it = d.itens[ds.i]; it.cod = v; const e = porCod(v); if (e) { if (!String(it.item || '').trim() || it.auto) { it.item = e.item; it.auto = true; const el = pos(ds, 'itNome'); if (el) el.value = e.item; } if (e.un && !String(it.un || '').trim()) { it.un = e.un; const el = pos(ds, 'itUn'); if (el) el.value = e.un; } } },
    itNome: (v, ds) => { const it = d.itens[ds.i]; it.item = v; it.auto = false; const e = porNome(v); if (e && !String(it.cod || '').trim()) { it.cod = e.cod; const el = pos(ds, 'itCod'); if (el) el.value = e.cod; if (e.un && !String(it.un || '').trim()) { it.un = e.un; const u = pos(ds, 'itUn'); if (u) u.value = e.un; } } }
  };
}

// lista dos códigos com busca (usada no formulário da OC e na lista "Códigos salvos")
const catOrdenado = () => [...catalogo()].sort((a, b) => (a.item || '').localeCompare(b.item || ''));
const filtrarCat = (v) => { const k = normT(v); document.querySelectorAll('#sheet .cat-r').forEach((r) => { r.hidden = !!k && !r.dataset.q.includes(k); }); };
const listaCat = (acao, dica, apagar = false) => { const c = catOrdenado(); return `<div class="cat-p"><div class="tiny">${dica}</div>
  <input id="cat-busca" type="search" data-in="busca" placeholder="Buscar por código ou nome" aria-label="Buscar código" autocomplete="off">
  <div class="cat-l">${c.map((e, i) => `<div class="cat-r" data-q="${esc(normT(e.cod + ' ' + e.item))}">
    <button type="button" class="cat-b" data-a="${acao}" data-i="${i}"><b class="cat-c">${esc(e.cod || 'sem cód.')}</b><span class="grow">${esc(e.item || '—')}${e.un ? ` <span class="tiny">· ${esc(e.un)}</span>` : ''}</span>${e.usos ? `<span class="tiny">${e.usos}×</span>` : ''}</button>
    ${apagar ? `<button type="button" class="ibtn" data-a="delCod" data-i="${i}" aria-label="Tirar ${esc(e.item || e.cod)} da lista">${icon('trash', 15)}</button>` : ''}</div>`).join('') || '<div class="empty">Nenhum código salvo ainda. Eles entram aqui ao salvar uma OC, requisição ou nota com itens.</div>'}</div></div>`; };

// Lista dos códigos salvos: buscar, copiar o código, cadastrar ou tirar
function abrirCodigos() {
  const nv = { cod: '', item: '' };
  openSheet(() => ({
    html: `<div class="sheet-t">Códigos salvos · ${catalogo().length}</div>
      ${listaCat('copCod', 'Toque num item para copiar o código. Os itens das OCs, requisições e notas entram aqui sozinhos ao salvar.', true)}
      <div class="field mt12"><span class="lbl">Cadastrar código</span><div class="em-it-l1"><input class="em-cod" data-in="nvCod" value="${esc(nv.cod)}" placeholder="Código" maxlength="30" aria-label="Código"><input class="grow" data-in="nvItem" data-enter="nvAdd" value="${esc(nv.item)}" placeholder="Nome do item" maxlength="100" aria-label="Nome do item"><button type="button" class="btn" data-a="nvAdd">Salvar</button></div></div>`,
    on: {
      busca: (v) => filtrarCat(v),
      copCod: (ds) => { const e = catOrdenado()[ds.i]; if (e && e.cod) copiarTexto(e.cod, 'Código copiado · ' + e.cod); else toast('Esse item não tem código'); },
      delCod: (ds) => { const e = catOrdenado()[ds.i]; if (!e) return; update((s) => { s.codItens = catalogoDe(s).filter((x) => chaveCod(x) !== chaveCod(e)); }); toast('Tirado da lista · ' + (e.item || e.cod)); renderSheet(); },
      nvCod: (v) => { nv.cod = v; }, nvItem: (v) => { nv.item = v; },
      nvAdd: () => { if (!nv.cod.trim() || !nv.item.trim()) { toast('Preencha o código e o nome'); return; } update((s) => guardarCodigos(s, [{ ...nv }], [{ ...nv }])); toast('Código salvo · ' + nv.cod.trim()); nv.cod = ''; nv.item = ''; renderSheet(); }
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

function abrirOc(id, mkTela) {
  const ex = id ? listaOc().find((x) => x.id === id) : null;
  const t = today();
  const mk0 = ex ? mesDe(ex) : mkTela || monthKey(t);
  const novoIt = () => ({ id: uid(), cod: '', item: '', qtd: '', un: '' });
  const d = ex ? { forn: '', tipo: 'OC', num: '', nf: '', loja: 'Geral', obs: '', ...ex, itens: (ex.itens || []).map((i) => ({ ...i })), status: stOc(ex), mes: mk0, sem: semNota(ex) } : { forn: '', tipo: 'OC', status: 'aguardando', num: '', nf: '', valor: '', loja: ui.loja !== 'Todos' ? ui.loja : 'Geral', obs: '', itens: [novoIt()], mes: mk0, sem: mk0 === monthKey(t) ? semDe(t) : 1 };
  const forns = [...new Set([...listaOc(), ...lista()].map((x) => (x.forn || '').trim()).filter(Boolean))].sort();
  const itRow = (it, i) => `<div class="em-it">
      <div class="em-it-l1"><span class="em-it-n">${i + 1}</span><input class="em-cod" data-in="itCod" data-i="${i}" list="cat-cod" value="${esc(it.cod)}" placeholder="Cód. item" maxlength="30" autocomplete="off" aria-label="Código do item ${i + 1}"><input class="grow" data-in="itNome" data-i="${i}" list="cat-nome" value="${esc(it.item)}" placeholder="Nome do item" maxlength="100" autocomplete="off" aria-label="Nome do item ${i + 1}"></div>
      <div class="em-it-l2"><input data-in="itQtd" data-i="${i}" inputmode="decimal" value="${esc(it.qtd)}" placeholder="Qtd" aria-label="Quantidade"><input data-in="itUn" data-i="${i}" data-enter="itAdd" value="${esc(it.un)}" placeholder="Un (cx, kg…)" maxlength="10" aria-label="Unidade">
        <button type="button" class="ibtn" data-a="itDel" data-i="${i}" aria-label="Tirar o item ${i + 1}">${icon('trash', 15)}</button></div></div>`;
  openSheet(() => ({
    html: `<div class="sheet-t">${ex ? (d.tipo === 'Req' ? 'Requisição' : 'OC') : 'Nova OC / requisição'}</div>
      <div class="field"><label for="oc-f">Fornecedor</label><input id="oc-f" data-in="forn" list="oc-forns" value="${esc(d.forn)}" placeholder="Nome do fornecedor" maxlength="80"><datalist id="oc-forns">${forns.map((f) => `<option value="${esc(f)}">`).join('')}</datalist></div>
      <div class="field"><span class="lbl">É uma</span>${chips([{ v: 'OC', label: 'OC (ordem de compra)', on: d.tipo !== 'Req' }, { v: 'Req', label: 'Requisição', on: d.tipo === 'Req' }], 'tipo')}</div>
      <div class="field"><span class="lbl">Status</span>${chips(Object.entries(STATUS_OC).map(([v, s]) => ({ v, label: s.ic + ' ' + s.l, on: d.status === v, color: v === 'autorizada' ? '#1E8E4E' : v === 'recusada' ? '#E0244F' : '#F2B630' })), 'st')}</div>
      <div class="grid2"><div class="field"><label for="oc-n">Nº da ${d.tipo === 'Req' ? 'requisição' : 'OC'}</label><input id="oc-n" data-in="num" value="${esc(d.num)}" placeholder="Ex.: 4500123" maxlength="30"></div>
        <div class="field"><label for="oc-nf">Nº da nota</label><input id="oc-nf" data-in="nf" value="${esc(d.nf)}" placeholder="Ex.: 12345" maxlength="30"></div></div>
      <div class="field"><label for="oc-v">Valor da nota</label><input id="oc-v" data-in="valor" inputmode="decimal" value="${esc(String(d.valor || '').replace('.', ','))}" placeholder="Ex.: 1.250,00"></div>
      <div class="field"><div class="between"><span class="lbl">Itens · código e nome${d.itens.length > 1 ? ' · ' + d.itens.length : ''}</span><button type="button" class="pill" data-a="codigos" aria-expanded="${!!d.verCod}">${icon('search', 13)} ${d.verCod ? 'Fechar códigos' : 'Códigos salvos'}</button></div>
        ${d.verCod ? listaCat('usarCod', 'Toque num item para colocar nesta ' + (d.tipo === 'Req' ? 'requisição' : 'OC') + '.') : ''}
        ${d.itens.map(itRow).join('')}
        <button type="button" class="add" data-a="itAdd">${icon('plus', 16)} Adicionar item</button>
        <div class="tiny">Digite o código e o nome vem sozinho (ou o contrário), com o que você já usou antes.</div>${datalistsCod()}</div>
      ${janelaCampo(d, 'Janela (semana da entrada)')}
      <div class="field"><span class="lbl">Loja (opcional)</span>${chips(['Geral', ...LOJAS].map((v) => ({ v, label: v === 'Geral' ? 'Geral / sem loja' : v, on: d.loja === v })), 'lj')}</div>
      <div class="field"><label for="oc-o">Observações</label><input id="oc-o" data-in="obs" value="${esc(d.obs || '')}" placeholder="Pedido, contato…" maxlength="160"></div>
      ${ex && ex.entrada ? `<div class="tiny">Entrada dada em ${br(ex.entrada)}</div>` : ''}
      <div class="actions">${ex ? '<button class="btn danger" data-a="del">Excluir</button>' : ''}${ex && !ex.entrada ? '<button class="btn" data-a="entrada">Dar entrada</button>' : ''}<button class="btn primary" data-a="save">Salvar</button></div>`,
    on: {
      forn: (v) => { d.forn = v; }, num: (v) => { d.num = v; }, nf: (v) => { d.nf = v; }, valor: (v) => { d.valor = v; }, obs: (v) => { d.obs = v; },
      tipo: (x) => { d.tipo = x.v; renderSheet(); },
      st: (x) => { d.status = x.v; renderSheet(); },
      lj: (x) => { d.loja = x.v; renderSheet(); },
      ...itensOn(d),
      itQtd: (v, ds) => { d.itens[ds.i].qtd = v; }, itUn: (v, ds) => { d.itens[ds.i].un = v; },
      itAdd: () => { d.itens.push(novoIt()); renderSheet(); setTimeout(() => document.querySelector(`#sheet [data-in="itCod"][data-i="${d.itens.length - 1}"]`)?.focus(), 30); },
      itDel: (ds) => { d.itens.splice(Number(ds.i), 1); renderSheet(); },
      codigos: () => { d.verCod = !d.verCod; renderSheet(); if (d.verCod) setTimeout(() => document.getElementById('cat-busca')?.focus(), 30); },
      busca: (v) => filtrarCat(v),
      usarCod: (ds) => {
        const e = catOrdenado()[ds.i]; if (!e) return;
        let it = d.itens.find((x) => !String(x.cod || '').trim() && !String(x.item || '').trim());
        if (!it) { it = novoIt(); d.itens.push(it); }
        Object.assign(it, { cod: e.cod || '', item: e.item || '', un: it.un || e.un || '' });
        d.verCod = false; renderSheet(); toast('Item adicionado · ' + (e.cod ? e.cod + ' ' : '') + e.item);
      },
      ...janelaOn(d),
      del: () => { closeSheet(); comDesfazer('oc-del:' + id, `[data-id="${id}"]`, 'excluir', () => update((s) => { s.ocs = s.ocs.filter((y) => y.id !== id); }), 'Excluída · ' + nomeOc(ex)); },
      entrada: () => { if (!salvar()) return; closeSheet(); darEntrada(id); },
      save: () => { if (salvar()) { closeSheet(); toast((ex ? 'Salvo' : 'Adicionada') + ' · ' + (d.sem ? 'semana ' + d.sem : 'mês todo') + ' de ' + monthName(d.mes).toLowerCase()); } }
    }
  }));
  setTimeout(() => { if (!ex) document.getElementById('oc-f')?.focus(); }, 60);
  function salvar() {
    const itens = d.itens.map((i) => ({ id: i.id || uid(), cod: String(i.cod || '').trim(), item: String(i.item || '').trim(), qtd: String(i.qtd || '').trim(), un: String(i.un || '').trim() })).filter((i) => i.cod || i.item);
    if (![d.forn, d.num, d.nf].some((v) => String(v || '').trim()) && !itens.length) { toast('Preencha o fornecedor, o nº da OC/requisição, o nº da nota ou os itens'); return false; }
    update((s) => {
      s.ocs = s.ocs || [];
      const campos = { forn: d.forn.trim(), tipo: d.tipo === 'Req' ? 'Req' : 'OC', status: d.status, num: d.num.trim(), nf: d.nf.trim(), valor: num(d.valor) || '', itens, loja: d.loja, mes: d.mes, sem: d.sem, prazo: prazoDe(d.mes, d.sem), obs: (d.obs || '').trim() };
      guardarCodigos(s, itens, ex ? ex.itens || [] : []);
      if (ex) Object.assign(s.ocs.find((y) => y.id === id), campos);
      else s.ocs.push({ id: uid(), ...campos, entrada: '', criado: today() });
    });
    return true;
  }
}


// Tabela das OCs/requisições para print (modelo planilha): Nº · Fornecedor · Loja · Status, sem valores
// Separa os itens por loja (ordem: lojas cadastradas, depois Geral)
function porLoja(itens) {
  const ord = [...LOJAS, 'Geral'], m = new Map();
  itens.forEach((x) => { const k = lojaTxt(x.loja) || 'Geral'; if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  return [...m].sort((a, b) => (ord.indexOf(a[0]) + 1 || 99) - (ord.indexOf(b[0]) + 1 || 99));
}
function tabelaOc(G, mk) {
  const com = G.filter((g) => g.itens.length);
  const todos = com.flatMap((g) => g.itens);
  const n = todos.length, geral = todos.reduce((a, x) => a + (Number(x.valor) || 0), 0);
  const v = (x) => (Number(x.valor) ? Number(x.valor).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '');
  const cel = (x) => x.entrada ? `<td class="pl-st pl-ok">✓ Entrada ${br(x.entrada).slice(0, 5)}</td>` : `<td class="pl-st pl-${STATUS_OC[stOc(x)].c}">${STATUS_OC[stOc(x)].ic} ${stOc(x) === 'aguardando' ? 'Aguardando' : STATUS_OC[stOc(x)].l}</td>`;
  let r = 0; // nº da linha, como na planilha
  const ln = () => `<th class="pl-i" scope="row">${++r}</th>`;
  const cabN = ln();
  const linhas = com.map((g) => `<tr class="pl-g">${ln()}<td colspan="5">${esc(g.titulo.replace(/^[⏳✓✕] /, ''))}</td></tr>`
    + porLoja(g.itens).map(([lj, its]) => (ui.agr === 'loja' ? '' : `<tr class="pl-sg">${ln()}<td colspan="5">${icon('store', 11)} ${esc(lj)}</td></tr>`)
      + its.map((x) => `<tr class="pl-row" data-a="ocOpen" data-id="${x.id}" data-k="oc" tabindex="0">${ln()}
          <td><span class="pl-tp">${x.tipo === 'Req' ? 'Req.' : 'OC'}</span> ${esc(x.num || '—')}</td>
          <td>${esc(x.nf || '')}</td>
          <td class="pl-f">${esc(x.forn || '—')}${(x.itens || []).length ? `<span class="pl-its">${esc(x.itens.map((i) => (i.cod ? i.cod + ' ' : '') + i.item + (i.qtd ? ' (' + i.qtd + (i.un ? ' ' + i.un : '') + ')' : '')).join(' · '))}</span>` : ''}</td>
          <td class="pl-v">${v(x)}</td>${cel(x)}</tr>`).join('')).join('')).join('');
  return `<div class="oc-print pl">
    <div class="pl-h"><b>OCs e requisições · ${monthName(mk)} ${mk.slice(0, 4)}</b><span>${ui.loja === 'Todos' ? 'Todas as lojas' : esc(ui.loja)} · ${n} ${n === 1 ? 'linha' : 'linhas'}</span></div>
    <div class="pl-w"><table class="pl-tb">
      <thead><tr class="pl-abc"><th class="pl-i"></th><th>A</th><th>B</th><th>C</th><th>D</th><th>E</th></tr>
      <tr class="pl-cab">${cabN}<th>OC / Req.</th><th>Nº nota</th><th class="pl-f">Fornecedor</th><th class="pl-v">Valor (R$)</th><th>Status</th></tr></thead>
      <tbody>${linhas || `<tr>${ln()}<td colspan="5" class="pl-vazio">Nenhuma OC ou requisição neste mês. Toque em "Nova OC / requisição".</td></tr>`}</tbody>
      ${n ? `<tfoot><tr class="pl-tot">${ln()}<td colspan="3">Total · ${n} ${n === 1 ? 'linha' : 'linhas'}</td><td class="pl-v">${geral.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}</td><td></td></tr></tfoot>` : ''}
    </table></div>
    <div class="oc-print-p">Gerado em ${br(today())}</div></div>`;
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
    const doMes = lista().filter((x) => naLoja(ui.loja, x) && mesDe(x) === mk);
    const pend = doMes.filter((x) => !x.emitida).sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9'));
    const antigas = mk === cur ? lista().filter((x) => naLoja(ui.loja, x) && !x.emitida && mesDe(x) < cur) : [];
    const feitas = lista().filter((x) => x.emitida && monthKey(x.emitida) === mk && naLoja(ui.loja, x)).sort((a, b) => b.emitida.localeCompare(a.emitida));
    const linha = (x) => {
      const fimJ = x.prazo || prazoDe(mesDe(x), semNota(x));
      const late = fimJ < t;
      const meta = metaNota(x);
      return `<div class="tl tl-link" data-a="open" data-id="${x.id}" data-k="n">
        <span class="dot" style="background:${late ? 'var(--red)' : 'var(--amber)'};margin:0 4px"></span>
        <span class="tl-t">${numeros(x)}${esc(x.t || x.forn || rota(x) || 'Sem descrição')}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</span>
        <span class="tl-d ${late ? 'late' : 'soon'}">${late ? 'Atrasada · ' : 'Até '}${br(fimJ)}</span>
        <button class="pill" data-a="emitir" data-id="${x.id}" data-k="n">${icon('check', 13)} Emitida</button></div>`;
    };
    const linhaFeita = (x) => `<div class="tl tl-link done" data-a="open" data-id="${x.id}" data-k="n">
        <span class="dot" style="background:var(--green);margin:0 4px"></span>
        <span class="tl-t">${numeros(x)}${esc(x.t || x.forn || rota(x) || 'Sem descrição')}<span class="tl-m">${esc(metaNota(x))}</span></span>
        <span class="tl-d">Emitida ${br(x.emitida)}</span></div>`;
    const mesTodo = pend.filter((x) => !semNota(x));
    corpo = `${nav}
      <section class="card"><div class="card-h"><span class="t">Para emitir em ${monthName(mk).toLowerCase()}</span><span class="small">${pend.length + antigas.length}</span></div>
        ${antigas.length ? bloco('Ficaram de meses anteriores', antigas, linha, false) : ''}
        ${ws.map((w) => bloco(rotSemLongo(w), pend.filter((x) => semNota(x) === w.n), linha, t >= w.ini && t <= w.fim)).join('')}
        ${mesTodo.length ? bloco('Mês todo (sem semana definida)', mesTodo, linha, false) : ''}
        <div class="tiny mt8">Cada semana vai de segunda a domingo; a primeira começa no dia 1. Toque numa linha para editar nº da nota, nº da OC, valor, CNPJ e a janela.</div></section>
      <section class="card"><div class="card-h"><span class="t">Emitidas em ${monthName(mk).toLowerCase()}</span><span class="small">${feitas.length}</span></div>
        <div class="tlist">${feitas.map(linhaFeita).join('') || '<div class="empty">Nenhuma ainda.</div>'}</div></section>
      <button class="fab" data-a="new" aria-label="Nova nota ou OC">${icon('plus', 24)}<span class="fab-l">Nova nota / OC</span></button>`;
  } else if (ui.aba === 'ocs') {
    const doMes = listaOc().filter((x) => naLoja(ui.loja, x) && mesDe(x) === mk);
    const antigas = mk === cur ? listaOc().filter((x) => naLoja(ui.loja, x) && !x.entrada && mesDe(x) < cur) : [];
    const ordOc = (a, b) => (!!a.entrada - !!b.entrada) || (a.forn || '').localeCompare(b.forn || '');
    const linhaOc = (x) => {
      const fimJ = x.prazo || prazoDe(mesDe(x), semNota(x));
      const late = !x.entrada && fimJ < t;
      const st = STATUS_OC[stOc(x)];
      const meta = [nItens(x), Number(x.valor) ? brl(x.valor) : 'sem valor', ui.agr === 'semana' ? '' : 'semana ' + (semNota(x) || '—') + '/' + mesDe(x).slice(5, 7), x.obs].filter(Boolean).join(' · ');
      return `<div class="tl tl-link ${x.entrada ? 'done' : ''}" data-a="ocOpen" data-id="${x.id}" data-k="oc">
        <span class="dot" style="background:${x.entrada ? 'var(--green)' : late ? 'var(--red)' : 'var(--amber)'};margin:0 4px"></span>
        <span class="tl-t">${tagOc(x)}${esc(nomeOc(x))}<span class="tl-m"><span class="oc-st ${st.c}">${st.ic} ${st.l}</span><span class="oc-lj">${icon('store', 11)} ${esc(lojaTxt(x.loja) || 'Geral')}</span>${esc(meta)}</span></span>
        <span class="tl-d ${late ? 'late' : ''}">${x.entrada ? '✓ Entrada ' + br(x.entrada) : (late ? 'Atrasada · ' : 'Até ') + br(fimJ)}</span>
        ${x.entrada ? '' : stOc(x) === 'aguardando' ? `<button class="pill" data-a="ocAutorizar" data-id="${x.id}">${icon('check', 13)} Autorizar</button>` : `<button class="pill" data-a="ocEntrada" data-id="${x.id}">${icon('check', 13)} Dar entrada</button>`}</div>`;
    };
    // resumo e ações do grupo: total, copiar a lista, autorizar todas e dar entrada em todas
    const lote = (xs, g) => {
      if (!xs.length) return '';
      const tot = xs.reduce((a, x) => a + (Number(x.valor) || 0), 0), pend = xs.filter((x) => !x.entrada).length, aguard = xs.filter((x) => !x.entrada && stOc(x) === 'aguardando').length;
      return `<div class="em-lote"><span>${xs.length} ${xs.length === 1 ? 'nota' : 'notas'} · <b>${brl(tot)}</b>${aguard ? ` · ${aguard} a autorizar` : ''}${pend ? ` · ${pend} sem entrada` : ' · todas com entrada ✓'}</span>
        <button class="pill" data-a="ocCopiar" data-g="${esc(g)}">${icon('text', 13)} Copiar</button>${aguard > 1 ? `<button class="pill" data-a="ocAutLote" data-g="${esc(g)}">${icon('check', 13)} Autorizar todas</button>` : ''}${pend > 1 ? `<button class="pill" data-a="ocEntradaLote" data-g="${esc(g)}">${icon('check', 13)} Dar entrada em todas</button>` : ''}</div>`;
    };
    // grupos conforme "Agrupar por"
    const todos = [...antigas, ...doMes];
    const G = [];
    Object.keys(grupos).forEach((k) => delete grupos[k]);
    const add = (g, titulo, itens, atual = false, vazio = 'Nada nesta janela', mostrarVazio = false) => { if (itens.length || mostrarVazio) G.push({ g, titulo, itens: itens.sort(ordOc), atual, vazio }); };
    if (ui.agr === 'semana') {
      add('antigas', 'Ficaram de meses anteriores, sem entrada', antigas);
      ws.forEach((w) => add('s' + w.n, rotSemLongo(w), doMes.filter((x) => semNota(x) === w.n), t >= w.ini && t <= w.fim, 'Nada nesta janela', true));
      add('s0', 'Mês todo (sem semana definida)', doMes.filter((x) => !semNota(x)));
    } else if (ui.agr === 'loja') {
      ['Geral', ...LOJAS].forEach((l) => add('l:' + l, l === 'Geral' ? 'Geral / sem loja' : l, todos.filter((x) => (lojaTxt(x.loja) || 'Geral') === l)));
    } else if (ui.agr === 'forn') {
      [...new Set(todos.map((x) => (x.forn || '').trim()))].sort((a, b) => (a || '~').localeCompare(b || '~')).forEach((f) => add('f:' + f, f || 'Sem fornecedor', todos.filter((x) => (x.forn || '').trim() === f)));
    } else {
      add('st:aguardando', '⏳ Aguardando autorização', todos.filter((x) => !x.entrada && stOc(x) === 'aguardando'));
      add('st:autorizada', '✓ Autorizadas, falta dar entrada', todos.filter((x) => !x.entrada && stOc(x) === 'autorizada'));
      add('st:recusada', '✕ Recusadas', todos.filter((x) => !x.entrada && stOc(x) === 'recusada'));
      add('st:entrada', 'Com entrada dada', todos.filter((x) => x.entrada));
    }
    G.forEach((x) => { grupos[x.g] = x.itens.map((y) => y.id); });
    const totMes = doMes.reduce((a, x) => a + (Number(x.valor) || 0), 0);
    const agrupar = `<div class="oc-agr"><span class="small">Agrupar por</span><div class="seg" role="group" aria-label="Agrupar por">${[['semana', 'Semana'], ['loja', 'Loja'], ['forn', 'Fornecedor'], ['status', 'Status']].map(([v, l]) => `<button class="${ui.agr === v ? 'on' : ''}" data-a="ocAgr" data-v="${v}" aria-pressed="${ui.agr === v}">${l}</button>`).join('')}</div>
      <button class="pill" data-a="codigos">${icon('search', 13)} Códigos salvos · ${catalogo().length}</button></div>`;
    corpo = `${nav}
      <div class="oc-topo">${agrupar}<button class="btn primary" data-a="ocNew">${icon('plus', 16)} Nova OC / requisição</button></div>
      ${tabelaOc(G, mk)}
      <div class="tiny mt8">Toque numa linha para editar, autorizar ou dar entrada. Segure (ou clique com o botão direito) para mudar o status rápido.</div>`;
  } else {
    const doMes = eventos(ui.loja).filter((e) => monthKey(e.data) === mk);
    const antigos = mk === cur ? eventos(ui.loja).filter((e) => !e.notaEmitida && monthKey(e.data) < cur) : [];
    const linhaEv = (e) => {
      const tipo = e.notaEmitida ? 'feita' : e.data <= t ? 'pend' : 'prox';
      const meta = [e.ticket && e.nome ? 'Ticket ' + e.ticket : '', Number(e.valor) ? brl(e.valor) : '', Number(e.pessoas) ? e.pessoas + ' pessoas' : '', lojaTxt(e.loja)].filter(Boolean).join(' · ');
      const cor = tipo === 'feita' ? 'var(--green)' : tipo === 'pend' ? 'var(--red)' : 'var(--dim)';
      return `<div class="tl tl-link ${tipo === 'feita' ? 'done' : ''}" data-a="abrirEv" data-id="${e.id}" data-k="ev">
        <span class="dot" style="background:${cor};margin:0 4px"></span>
        <span class="tl-t">${esc(nomeEv(e))}${meta ? `<span class="tl-m">${esc(meta)}</span>` : ''}</span>
        ${e.anexo ? `<button class="pill" data-a="anexo" data-id="${e.id}" title="Ver a nota anexada">${icon('doc', 13)} Nota</button>` : ''}
        <span class="tl-d ${tipo === 'pend' ? 'late' : ''}">${tipo === 'feita' ? '✓ Nota emitida · ' : tipo === 'pend' ? 'Sem nota · ' : 'Evento '}${br(e.data)}</span>
        ${tipo === 'feita' ? '' : `<button class="pill" data-a="emitir" data-id="${e.id}" data-k="ev">${icon('check', 13)} Emitida</button>`}</div>`;
    };
    const ord = (a, b) => a.data.localeCompare(b.data);
    const semNotaMes = doMes.filter((e) => !e.notaEmitida && e.data <= t).length;
    corpo = `${nav}
      <section class="card"><div class="card-h"><span class="t">Eventos de ${monthName(mk).toLowerCase()}</span><span class="small">${doMes.length}${semNotaMes ? ' · ' + semNotaMes + ' sem nota' : ''}</span></div>
        ${antigos.length ? bloco('Meses anteriores, ainda sem nota', antigos.sort(ord), linhaEv, false) : ''}
        ${ws.map((w) => bloco(rotSemLongo(w), doMes.filter((e) => e.data >= w.ini && e.data <= w.fim).sort(ord), linhaEv, t >= w.ini && t <= w.fim, 'Nenhum evento')).join('')}
        <div class="tiny mt8">Os eventos vêm da Agenda (aba Eventos). Toque num evento para abrir a Agenda e anexar a nota.</div></section>`;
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
      ocNew: () => abrirOc(null, mk),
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

function abrir(id, mkTela) {
  const ex = id ? lista().find((x) => x.id === id) : null;
  const t = today();
  // janela padrão: a semana de hoje (no mês atual) ou a semana 1 (em outro mês)
  const mk0 = ex ? mesDe(ex) : mkTela || monthKey(t);
  const d = ex ? { nf: '', oc: '', forn: '', cnpj: '', loja: 'Geral', de: '', para: '', ...ex, itens: (ex.itens || []).map((i) => ({ ...i })), mes: mk0, sem: semNota(ex) } : { t: '', nf: '', oc: '', valor: '', forn: '', cnpj: '', loja: ui.loja !== 'Todos' ? ui.loja : 'Geral', de: '', para: '', itens: [], mes: mk0, sem: mk0 === monthKey(t) ? semDe(t) : 1, obs: '' };
  const novoItem = () => ({ id: uid(), cod: '', item: '', qtd: '', un: '', vu: '' });
  const focar = (sel) => setTimeout(() => document.querySelector(sel)?.focus(), 30);
  openSheet(() => {
    const ws = semanasDoMes(d.mes);
    if (d.sem > ws.length) d.sem = ws.length;
    const tot = totalItens(d.itens);
    const itemRow = (it, i) => `<div class="em-it">
        <div class="em-it-l1"><span class="em-it-n">${i + 1}</span><input class="em-cod" data-in="itCod" data-i="${i}" list="cat-cod" autocomplete="off" value="${esc(it.cod)}" placeholder="Código" maxlength="30" aria-label="Código do item ${i + 1}"><input class="grow" data-in="itNome" data-i="${i}" list="cat-nome" autocomplete="off" value="${esc(it.item)}" placeholder="Item" maxlength="100" aria-label="Item ${i + 1}"></div>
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
