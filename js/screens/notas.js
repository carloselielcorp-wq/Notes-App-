// Notas, igual ao app Notas da Apple: no computador como no macOS (pastas | lista | nota), no celular como no iPhone.
// - Pastas (s.notasPastas: { id, nome }; n.pasta = id ou ''), etiquetas (#etiqueta) e Apagadas recentemente (30 dias)
// - macOS: barra lateral que esconde, galeria na área toda, busca na barra, painel "Aa", arrastar a nota para a pasta, setas na lista
// - Lista agrupada por data (Fixadas, Hoje, Ontem, Últimos 7 dias, Últimos 30 dias, meses, anos), em lista ou galeria
// - Edição direta (sem modo Ler/Editar): a primeira linha vira o título
// - Formatação "Aa": Título, Subtítulo, Cabeçalho, Corpo, Monoespaçado, negrito, itálico, sublinhado, riscado,
//   lista com marcadores, com traço, numerada, recuo, checklist (toque no círculo para marcar), tabela e linha
// - Menu "…": fixar, mover para pasta, buscar na nota, compartilhar, marcar/desmarcar tudo, mover marcados para o fim, apagar
// O conteúdo fica em n.html (formatado). n.title e n.body (texto simples) são mantidos para a pesquisa e as prévias.
import { get, update, updateQuiet } from '../store.js';
import { icon, refresh, toast, abrirMenu, openSheet, closeSheet, renderSheet } from '../ui.js';
import { uid, esc, iso, today, addDays, br, norm } from '../util.js';
import { renderMd, plain } from '../md.js';

const ui = { nivel: null, pasta: 'todas', open: null, filtro: '', param: '', aa: false, renomear: null, rolL: 0, rolN: 0 };
const DIA = 86400000;
const PRAZO_APAGADAS = 30; // dias
const largo = () => matchMedia('(min-width: 900px)').matches;
const muitoLargo = () => matchMedia('(min-width: 1180px)').matches;
const nota = (id) => get().notes.find((n) => n.id === id);
const pastas = () => get().notasPastas || [];
const cfgN = () => (get().settings || {}).notas || {};
const vivas = () => get().notes.filter((n) => !n.apagada);

// ---------- HTML seguro ----------
// Só as marcações do editor passam; scripts, estilos e atributos estranhos são removidos.
const PERMITIDAS = new Set(['DIV', 'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'H1', 'H2', 'H3', 'UL', 'OL', 'LI', 'PRE', 'CODE', 'BLOCKQUOTE', 'HR', 'A', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH', 'SPAN', 'MARK']);
const DESCARTAR = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TITLE', 'HEAD', 'svg', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'IMG', 'VIDEO', 'AUDIO', 'TEMPLATE']);
const CLASSES = new Set(['ck', 'on', 'traco']);
function limparNo(el) {
  for (const c of [...el.childNodes]) {
    if (c.nodeType === 3) continue;
    if (c.nodeType !== 1) { c.remove(); continue; }
    if (DESCARTAR.has(c.tagName)) { c.remove(); continue; }
    if (!PERMITIDAS.has(c.tagName)) { limparNo(c); c.replaceWith(...c.childNodes); continue; }
    for (const a of [...c.attributes]) {
      if (a.name === 'class') { const ok = a.value.split(/\s+/).filter((x) => CLASSES.has(x)); if (ok.length) c.setAttribute('class', ok.join(' ')); else c.removeAttribute('class'); }
      else if (a.name === 'href' && c.tagName === 'A' && /^https?:\/\//i.test(a.value)) { /* fica */ }
      else c.removeAttribute(a.name);
    }
    if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener'); }
    limparNo(c);
  }
  return el;
}
export function limparHtml(html) { const d = document.createElement('div'); d.innerHTML = String(html || ''); return limparNo(d).innerHTML; }

// Notas antigas (Markdown) viram HTML do editor na primeira vez que são abertas.
function mdParaHtml(n) {
  const d = document.createElement('div');
  d.innerHTML = renderMd(n.body || '');
  d.querySelectorAll('li.task').forEach((li) => {
    const novo = document.createElement('li');
    if (li.classList.contains('on')) novo.className = 'on';
    novo.innerHTML = (li.querySelector('span') || li).innerHTML;
    li.parentElement.classList.add('ck');
    li.replaceWith(novo);
  });
  const titulo = (n.title || '').trim();
  return limparHtml((titulo ? `<h1>${esc(titulo)}</h1>` : '') + d.innerHTML);
}
const htmlDe = (n) => (n.html != null ? n.html : mdParaHtml(n));

// Texto simples a partir do HTML: primeira linha = título, o resto = corpo (para pesquisa e prévia).
function textoDe(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const linhas = [];
  const bloco = (el) => {
    for (const c of el.childNodes) {
      if (c.nodeType === 3) { if (c.textContent.trim()) linhas.push(c.textContent.trim()); continue; }
      if (c.nodeType !== 1) continue;
      if (c.tagName === 'LI') { const ck = c.parentElement && c.parentElement.classList.contains('ck'); linhas.push((ck ? (c.classList.contains('on') ? '☑ ' : '☐ ') : '• ') + c.textContent.trim()); continue; }
      if (c.tagName === 'TR') { linhas.push([...c.children].map((td) => td.textContent.trim()).join(' | ')); continue; }
      if (/^(UL|OL|TABLE|TBODY|THEAD|BLOCKQUOTE)$/.test(c.tagName) || (c.tagName === 'DIV' && c.querySelector('div,p,ul,ol,h1,h2,h3,pre,table'))) { bloco(c); continue; }
      if (c.tagName === 'BR' || c.tagName === 'HR') continue;
      const t = c.innerText !== undefined ? c.textContent : '';
      if (t.trim()) linhas.push(t.trim());
    }
  };
  bloco(d);
  return { title: (linhas[0] || '').replace(/^[☐☑•]\s/, '').slice(0, 140), body: linhas.slice(1).join('\n') };
}

const tituloDe = (n) => (n.title || '').trim() || (n.html ? textoDe(n.html).title : '') || 'Nova nota';
const previa = (n) => (n.html == null ? plain(n.body) : (n.body || (n.title ? '' : textoDe(n.html).body)).replace(/\s+/g, ' ').trim()).slice(0, 120) || 'Nenhum texto adicional';
const busca = (n) => norm((n.title || '') + ' ' + (n.body || ''));
const etiquetas = (n) => [...new Set([...((n.title || '') + ' ' + (n.body || '')).matchAll(/(^|\s)#([\p{L}\d_-]{2,})/gu)].map((m) => m[2].toLowerCase()))];

// ---------- Datas ----------
const hm = (ts) => new Date(ts).toTimeString().slice(0, 5);
const inicioHoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function quandoCurto(ts) {
  const d = iso(new Date(ts)), t = today();
  if (d === t) return hm(ts);
  if (d === addDays(t, -1)) return 'Ontem';
  if (ts > inicioHoje() - 6 * DIA) return cap(new Date(ts).toLocaleDateString('pt-BR', { weekday: 'long' }));
  return br(d) + '/' + d.slice(2, 4);
}
function grupo(ts) {
  const d = iso(new Date(ts)), t = today(), h = inicioHoje();
  if (d === t) return 'Hoje';
  if (d === addDays(t, -1)) return 'Ontem';
  if (ts >= h - 7 * DIA) return 'Últimos 7 dias';
  if (ts >= h - 30 * DIA) return 'Últimos 30 dias';
  const dt = new Date(ts);
  return dt.getFullYear() === new Date().getFullYear() ? cap(dt.toLocaleDateString('pt-BR', { month: 'long' })) : String(dt.getFullYear());
}
const dataLonga = (ts) => new Date(ts).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) + ' às ' + hm(ts);

// ---------- Listas ----------
function notasDaPasta(p) {
  const todas = get().notes;
  if (p === 'apagadas') return todas.filter((n) => n.apagada);
  const v = todas.filter((n) => !n.apagada);
  if (p === 'todas') return v;
  if (p.startsWith('#')) return v.filter((n) => etiquetas(n).includes(p.slice(1)));
  if (p === 'semPasta') return v.filter((n) => !n.pasta || !pastas().some((x) => x.id === n.pasta));
  return v.filter((n) => n.pasta === p);
}
function nomePasta(p) {
  if (p === 'todas') return pastas().length ? 'Todas as notas' : 'Notas';
  if (p === 'apagadas') return 'Apagadas recentemente';
  if (p === 'semPasta') return 'Notas';
  if (p.startsWith('#')) return p;
  return (pastas().find((x) => x.id === p) || {}).nome || 'Notas';
}
function ordenar(lista) {
  const o = cfgN().ordem || 'editada';
  const f = o === 'titulo' ? (a, b) => tituloDe(a).localeCompare(tituloDe(b), 'pt-BR') : o === 'criada' ? (a, b) => (b.created || 0) - (a.created || 0) : (a, b) => (b.updated || 0) - (a.updated || 0);
  return [...lista].sort(f);
}
// Apagadas há mais de 30 dias somem de vez.
function limparApagadas() {
  const limite = Date.now() - PRAZO_APAGADAS * DIA;
  if (get().notes.some((n) => n.apagada && n.apagada < limite)) updateQuiet((s) => { s.notes = s.notes.filter((n) => !n.apagada || n.apagada >= limite); });
}

// ---------- Telas ----------
const pastaOk = (p) => p === 'todas' || p === 'apagadas' || (p === 'semPasta' && pastas().length > 0) || (p.startsWith('#') ? vivas().some((n) => etiquetas(n).includes(p.slice(1))) : pastas().some((x) => x.id === p));
const pastaDaNota = (n) => (pastas().find((x) => x.id === n.pasta) || {}).nome || 'Notas';
// Pastas: coluna da esquerda no computador, tela "Pastas" no celular
function listaPastas(cls) {
  const ps = pastas(), apag = get().notes.some((n) => n.apagada);
  const tags = [...new Set(vivas().flatMap(etiquetas))].sort();
  const linha = (p, nome, ic, extra = '') => (ui.renomear === p
    ? `<div class="${cls} on">${icon(ic, 17)}<input id="nn-ren" value="${esc(nome)}" maxlength="60" aria-label="Nome da pasta" autocomplete="off"></div>`
    : `<button class="${cls} ${ui.pasta === p && largo() ? 'on' : ''}" data-a="pasta" data-p="${esc(p)}" ${extra}>${icon(ic, 17)}<span class="grow">${esc(nome)}</span><em>${notasDaPasta(p).length}</em></button>`);
  return { pastas: [ps.length ? linha('todas', 'Todas as notas', 'folder') + linha('semPasta', 'Notas', 'folder') : linha('todas', 'Notas', 'folder'),
    ...ps.map((x) => linha(x.id, x.nome, 'folder', `data-pasta="${x.id}"`)), apag || ui.pasta === 'apagadas' ? linha('apagadas', 'Apagadas recentemente', 'trash') : ''].join(''),
  tags: tags.map((t) => `<button class="nn-tag ${ui.pasta === '#' + t ? 'on' : ''}" data-a="pasta" data-p="#${esc(t)}">#${esc(t)}</button>`).join('') };
}
function telaLado() {
  const l = listaPastas('nn-f');
  return `<aside class="nn-col nn-lado" aria-label="Pastas"><div class="nn-lado-r"><div class="nn-lado-t">Notes App</div>${l.pastas}${l.tags ? `<div class="nn-lado-t">Etiquetas</div><div class="nn-tags">${l.tags}</div>` : ''}</div>
    <button class="nn-novap" data-a="novaPasta">${icon('plus', 15)} Nova pasta</button></aside>`;
}
function telaPastas() {
  const l = listaPastas('nn-pasta');
  return `<div class="nn-col nn-pastas"><div class="nn-cab"></div><h2 class="nn-h">Pastas</h2><div class="nn-grupo">${l.pastas}</div>${l.tags ? `<div class="nn-sub">Etiquetas</div><div class="nn-tags">${l.tags}</div>` : ''}
    <div class="nn-pe"><button class="nn-ib" data-a="novaPasta" aria-label="Nova pasta" title="Nova pasta">${icon('folder', 22)}</button><span class="grow"></span><button class="nn-ib" data-a="nova" aria-label="Nova nota">${icon('compose', 22)}</button></div></div>`;
}
const campoBusca = () => `<div class="nn-busca">${icon('search', 14)}<input id="nn-q" type="search" data-in="filtro" value="${esc(ui.filtro)}" placeholder="Buscar" autocomplete="off" aria-label="Buscar notas"></div>`;

function telaLista(mac = false) {
  const p = ui.pasta;
  const apag = p === 'apagadas';
  const ws = norm(ui.filtro).trim().split(/\s+/).filter(Boolean);
  const lista = ordenar(notasDaPasta(p)).filter((x) => ws.every((w) => busca(x).includes(w)));
  const galeria = cfgN().vista === 'galeria' && !apag;
  const porData = (cfgN().ordem || 'editada') !== 'titulo';
  const fix = apag ? [] : lista.filter((x) => x.fixada);
  const resto = apag ? lista : lista.filter((x) => !x.fixada);
  const grupos = [];
  if (fix.length) grupos.push(['Fixadas', fix]);
  if (porData && !ws.length) {
    for (const x of resto) { const g = grupo((cfgN().ordem === 'criada' ? x.created : x.updated) || Date.now()); const ult = grupos[grupos.length - 1]; if (ult && ult[0] === g && ult[1] !== fix) ult[1].push(x); else grupos.push([g, [x]]); }
  } else if (resto.length) grupos.push([ws.length ? 'Resultados' : 'Notas', resto]);

  const item = (x) => {
    const sub = apag ? `${Math.max(0, PRAZO_APAGADAS - Math.floor((Date.now() - x.apagada) / DIA))} dias restantes` : quandoCurto(x.updated || Date.now());
    if (galeria) return `<button class="nn-card ${x.id === ui.open ? 'on' : ''}" data-a="abrir" data-id="${x.id}"><div class="nn-card-p">${x.html != null ? limparHtml(x.html) : esc(x.body || '')}</div><b>${x.fixada ? icon('pinFill', 11) + ' ' : ''}${esc(tituloDe(x))}</b><em>${esc(sub)}</em></button>`;
    const onde = pastas().length && !apag && (p === 'todas' || p.startsWith('#')) ? `<small>${icon('folder', 12)} ${esc(pastaDaNota(x))}</small>` : '';
    return `<button class="nn-it ${x.id === ui.open ? 'on' : ''}" data-a="abrir" data-id="${x.id}" ${mac ? 'draggable="true"' : ''}><b>${esc(tituloDe(x))}</b><span><em>${esc(sub)}</em> ${esc(previa(x))}</span>${onde}</button>`;
  };
  const corpo = grupos.map(([g, xs]) => `<div class="nn-sub">${esc(g)}</div><div class="${galeria ? 'nn-gal' : 'nn-grupo'}">${xs.map(item).join('')}</div>`).join('');
  const vazio = `<div class="empty">${ws.length ? 'Nada encontrado.' : apag ? 'Nenhuma nota apagada.' : 'Nenhuma nota.'}</div>`;
  const conta = `${lista.length} ${lista.length === 1 ? 'nota' : 'notas'}`;
  if (mac) {
    const gal = cfgN().vista === 'galeria';
    return `<div class="nn-col nn-lista ${galeria ? 'nn-lista-gal' : ''}">
      <div class="nn-tb"><button class="nn-t" data-a="lado" title="Mostrar ou esconder as pastas" aria-label="Mostrar ou esconder as pastas">${icon('lado', 18)}</button>
        <div class="nn-tt"><b>${esc(nomePasta(p))}</b><small>${conta}</small></div>
        <div class="nn-seg" role="group" aria-label="Visualização"><button class="nn-t ${gal ? '' : 'on'}" data-a="vista" data-v="lista" title="Lista" aria-label="Ver como lista" aria-pressed="${!gal}">${icon('list', 16)}</button><button class="nn-t ${gal ? 'on' : ''}" data-a="vista" data-v="galeria" title="Galeria" aria-label="Ver como galeria" aria-pressed="${gal}">${icon('grid', 16)}</button></div>
        <button class="nn-t" data-a="opcoesLista" title="Ordenar" aria-label="Ordenar e outras opções">${icon('dots', 17)}</button>
        ${galeria ? `<button class="nn-t" data-a="nova" title="Nova nota (Ctrl+Alt+N)" aria-label="Nova nota">${icon('compose', 18)}</button>${campoBusca()}` : `<button class="nn-t" data-a="lixo" title="Apagar a nota" aria-label="Apagar a nota" ${ui.open ? '' : 'disabled'}>${icon('trash', 17)}</button>`}</div>
      ${apag && lista.length ? '<div class="nn-aviso">As notas ficam aqui por 30 dias e depois são apagadas de vez. <button class="lnk" data-a="esvaziar">Apagar tudo</button></div>' : ''}
      <div class="nn-itens">${corpo || vazio}</div></div>`;
  }
  return `<div class="nn-col nn-lista">
    <div class="nn-cab"><button class="nn-volta" data-a="verPastas">${icon('back', 18)}<span>Pastas</span></button><span class="grow"></span>
      ${apag ? '' : `<button class="nn-ib" data-a="opcoesLista" title="Opções" aria-label="Opções da lista">${icon('dots', 20)}</button>`}</div>
    <h2 class="nn-h">${esc(nomePasta(p))}</h2>
    ${campoBusca()}
    ${apag && lista.length ? '<div class="tiny nn-aviso">As notas ficam aqui por 30 dias e depois são apagadas de vez. Toque numa nota para recuperar.</div>' : ''}
    <div class="nn-itens">${corpo || vazio}</div>
    <div class="nn-pe"><span class="grow nn-conta">${conta}</span>${apag ? (lista.length ? '<button class="lnk" data-a="esvaziar">Apagar tudo</button>' : '') : `<button class="nn-ib" data-a="nova" aria-label="Nova nota">${icon('compose', 22)}</button>`}</div>
  </div>`;
}

const ESTILOS = [['h1', 'Título'], ['h2', 'Cabeçalho'], ['h3', 'Subtítulo'], ['div', 'Corpo'], ['pre', 'Monoespaçado']];
// Nota no computador: barra de ferramentas do macOS em cima, data no centro e o texto
function telaNotaMac(volta) {
  const n = ui.open && nota(ui.open);
  const apag = !!(n && n.apagada), edita = n && !apag;
  const b = (a, ic, t, extra = '', on = edita) => `<button class="nn-t" data-a="${a}" ${extra} title="${t}" aria-label="${t}" ${on ? '' : 'disabled'}>${icon(ic, 18)}</button>`;
  const op = (c, l, v = '', cls = '') => `<button class="nn-op ${cls}" data-a="cmd" data-c="${c}" ${v ? `data-v="${v}"` : ''}><i>✓</i><span>${l}</span></button>`;
  const tb = `<div class="nn-tb">${volta ? b('fecharNota', 'back', 'Voltar para a galeria', '', true) : ''}${b('nova', 'compose', 'Nova nota (Ctrl+Alt+N)', '', true)}<span class="grow"></span>
      <div class="nn-aa-c"><button class="nn-t" data-a="aa" title="Formatação" aria-label="Formatação" aria-haspopup="true" ${edita ? '' : 'disabled'}><b class="nn-aa-l">Aa</b></button>
        <div class="nn-pop" id="nn-pop" role="menu" aria-label="Formatação" ${ui.aa ? '' : 'hidden'}>
          <div class="nn-bius"><button data-a="cmd" data-c="bold" aria-label="Negrito" title="Negrito (Ctrl+B)"><b>B</b></button><button data-a="cmd" data-c="italic" aria-label="Itálico" title="Itálico (Ctrl+I)"><i>I</i></button><button data-a="cmd" data-c="underline" aria-label="Sublinhado" title="Sublinhado (Ctrl+U)"><u>U</u></button><button data-a="cmd" data-c="strikeThrough" aria-label="Riscado" title="Riscado"><s>S</s></button></div>
          ${ESTILOS.map(([t, l]) => op('bloco', l, t, 'nn-st-' + t)).join('')}<hr>
          ${op('ul', '•&ensp;Lista com marcadores')}${op('traco', '–&ensp;Lista com traços')}${op('ol', '1.&ensp;Lista numerada')}<hr>${op('citacao', 'Bloco de citação')}<hr>
          <div class="nn-bius"><button data-a="cmd" data-c="outdent" aria-label="Diminuir recuo" title="Diminuir recuo (Shift+Tab)">${icon('back', 15)}</button><button data-a="cmd" data-c="indent" aria-label="Aumentar recuo" title="Aumentar recuo (Tab)">${icon('next', 15)}</button><button data-a="cmd" data-c="hr" aria-label="Linha" title="Inserir linha">${icon('hr', 16)}</button></div>
        </div></div>
      ${b('cmd', 'checkCircle', 'Checklist (Ctrl+Shift+L)', 'data-c="ck"')}${b('tabela', 'table', 'Tabela')}${b('elo', 'elo', 'Adicionar link')}<span class="grow"></span>
      ${b('compartilhar', 'share', 'Compartilhar')}${b('opcoesNota', 'dots', 'Mais opções', '', !!n)}${campoBusca()}</div>`;
  return `<div class="nn-col nn-nota">${tb}${!n ? '<div class="nn-vazio">Nenhuma nota selecionada</div>'
    : `<div class="nn-rola">${apag ? '<div class="nn-aviso nn-rec">Esta nota está em Apagadas recentemente. <button class="lnk" data-a="recuperar">Recuperar</button></div>' : ''}<div class="nn-data">${esc(dataLonga(n.updated || n.created || Date.now()))}</div>
      <div id="nn-ed" class="nn-ed" ${apag ? '' : 'contenteditable="true"'} spellcheck="true" data-vazio="">${limparHtml(htmlDe(n))}</div></div>`}</div>`;
}
function telaNota() {
  const n = ui.open && nota(ui.open);
  if (!n) return `<div class="nn-col nn-nota nn-vazio">${icon('note', 40)}<div>Nenhuma nota selecionada</div><button class="btn primary" data-a="nova">${icon('compose', 16)} Nova nota</button></div>`;
  const apag = !!n.apagada;
  const barra = apag ? '' : `<div class="nn-rodape"><div class="nn-ferr" role="toolbar" aria-label="Formatação">
      <button data-a="aa" class="${ui.aa ? 'on' : ''}" title="Formatar texto" aria-label="Formatar texto"><b class="nn-aa-l">Aa</b></button>
      <button data-a="cmd" data-c="ck" title="Checklist" aria-label="Checklist">${icon('checkCircle', 20)}</button>
      <button data-a="cmd" data-c="tabela" title="Tabela" aria-label="Inserir tabela">${icon('table', 20)}</button>
      <button data-a="cmd" data-c="hr" title="Linha" aria-label="Inserir linha">${icon('hr', 20)}</button>
      <span class="grow"></span>
      <button data-a="desfazer" title="Desfazer" aria-label="Desfazer">${icon('undo', 19)}</button>
      <button data-a="refazer" title="Refazer" aria-label="Refazer">${icon('redo', 19)}</button>
    </div>
    ${`<div class="nn-aa" id="nn-pop" role="toolbar" aria-label="Estilos" ${ui.aa ? '' : 'hidden'}>
      <div class="nn-aa-estilos">${ESTILOS.map(([t, l]) => `<button data-a="cmd" data-c="bloco" data-v="${t}" class="nn-st-${t}">${l}</button>`).join('')}</div>
      <div class="nn-aa-linha">
        <button data-a="cmd" data-c="bold" aria-label="Negrito"><b>B</b></button><button data-a="cmd" data-c="italic" aria-label="Itálico"><i>I</i></button><button data-a="cmd" data-c="underline" aria-label="Sublinhado"><u>U</u></button><button data-a="cmd" data-c="strikeThrough" aria-label="Riscado"><s>S</s></button>
        <span class="nn-sep"></span>
        <button data-a="cmd" data-c="ul" aria-label="Lista com marcadores">${icon('list', 18)}</button><button data-a="cmd" data-c="traco" aria-label="Lista com traços"><b>–</b></button><button data-a="cmd" data-c="ol" aria-label="Lista numerada"><b>1.</b></button>
        <span class="nn-sep"></span>
        <button data-a="cmd" data-c="outdent" aria-label="Diminuir recuo">${icon('back', 16)}</button><button data-a="cmd" data-c="indent" aria-label="Aumentar recuo">${icon('next', 16)}</button>
      </div>
      <div class="nn-aa-tab tiny">Na tabela: <button class="lnk" data-a="cmd" data-c="linhaTab">+ linha</button> · <button class="lnk" data-a="cmd" data-c="colTab">+ coluna</button> · <button class="lnk" data-a="cmd" data-c="apagaTab">apagar tabela</button></div>
    </div>`}</div>`;
  return `<div class="nn-col nn-nota">
    <div class="nn-cab">${!largo() ? `<button class="nn-volta" data-a="fecharNota">${icon('back', 18)}<span>${esc(nomePasta(ui.pasta))}</span></button>` : ''}<span class="grow nn-data">${n.fixada ? icon('pinFill', 11) + ' ' : ''}${esc(dataLonga(n.updated || n.created || Date.now()))}</span>
      ${apag ? '<button class="btn" data-a="recuperar">Recuperar</button>' : `<button class="nn-ib" data-a="compartilhar" title="Compartilhar" aria-label="Compartilhar">${icon('share', 20)}</button><button class="nn-ib" data-a="opcoesNota" title="Mais opções" aria-label="Mais opções">${icon('dots', 20)}</button>`}
      ${!largo() && !apag ? '<button class="lnk nn-ok" data-a="ok">OK</button>' : ''}</div>
    ${apag ? '<div class="nn-aviso">Esta nota está em Apagadas recentemente. Recupere para editar.</div>' : ''}
    <div id="nn-ed" class="nn-ed" ${apag ? '' : 'contenteditable="true"'} spellcheck="true" data-vazio="Comece a escrever…">${limparHtml(htmlDe(n))}</div>
    ${barra}
  </div>`;
}

export function render(params = []) {
  limparApagadas();
  // link direto para uma nota (pesquisa do topo): #/notas/<id>
  if (params[0] && params[0] !== ui.param && nota(params[0])) { ui.open = params[0]; ui.nivel = 'nota'; const x = nota(params[0]); ui.pasta = x.apagada ? 'apagadas' : 'todas'; }
  ui.param = params[0] || '';
  if (!ui.nivel) ui.nivel = 'lista';
  if (!pastaOk(ui.pasta)) ui.pasta = 'todas';
  const gal = largo() && cfgN().vista === 'galeria' && ui.pasta !== 'apagadas';
  if (ui.open && !nota(ui.open)) { ui.open = null; if (ui.nivel === 'nota') ui.nivel = 'lista'; }
  if (!ui.open && largo() && !gal) { const prim = ordenar(notasDaPasta(ui.pasta)).sort((a, b) => (b.fixada ? 1 : 0) - (a.fixada ? 1 : 0))[0]; if (prim) ui.open = prim.id; }

  const naNota = ui.nivel === 'nota' && ui.open;
  const lado = largo() && (cfgN().lado ?? muitoLargo());
  const cols = largo()
    ? (lado ? telaLado() : '') + (gal ? (naNota ? telaNotaMac(true) : telaLista(true)) : telaLista(true) + telaNotaMac(false))
    : naNota ? telaNota() : ui.nivel === 'pastas' ? telaPastas() : telaLista();
  queueMicrotask(ligarEditor);
  return {
    html: `<div class="nn ${largo() ? `nn-mac ${lado ? 'com-lado' : ''} ${gal ? 'so-gal' : ''}` : 'nn-uma'} ${ui.nivel === 'nota' ? 'nn-em-nota' : ''}">${cols}</div>`,
    on: handlers()
  };
}

// ---------- Ações ----------
function handlers() {
  return {
    filtro: (v) => { ui.filtro = v; const pos = document.getElementById('nn-q')?.selectionStart; refresh(); const i = document.getElementById('nn-q'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) { /* ok */ } } },
    pasta: (d) => { salvarJa(); limparVazia(); ui.pasta = d.p; ui.nivel = 'lista'; ui.filtro = ''; ui.rolL = ui.rolN = 0; if (largo()) ui.open = null; refresh(); },
    verPastas: () => { ui.nivel = 'pastas'; ui.filtro = ''; refresh(); window.scrollTo(0, 0); },
    novaPasta: () => { salvarJa(); const id = uid(); ui.renomear = id; update((s) => { s.notasPastas = [...(s.notasPastas || []), { id, nome: 'Nova pasta' }]; }); },
    lado: () => { salvarJa(); gravarCfgN('lado', !document.querySelector('.nn-lado')); },
    vista: (d) => { salvarJa(); ui.nivel = 'lista'; ui.rolL = ui.rolN = 0; gravarCfgN('vista', d.v); },
    lixo: () => { salvarJa(); apagar(nota(ui.open)); },
    tabela: (_, el) => { if (!blocoAtual('table')) { comando('tabela'); return; } const r = el.getBoundingClientRect(); abrirMenu(r.left, r.bottom + 4, [{ label: 'Adicionar linha', icone: 'plus', fn: () => comando('linhaTab') }, { label: 'Adicionar coluna', icone: 'plus', fn: () => comando('colTab') }, '-', { label: 'Apagar tabela', icone: 'trash', perigo: true, fn: () => comando('apagaTab') }]); },
    elo: () => {
      lembrarSelecao(); const sel = String(getSelection());
      let u = (prompt('Endereço do link', /^https?:\/\//i.test(sel) ? sel : 'https://') || '').trim();
      if (!u || u === 'https://') return;
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      restaurarSelecao();
      if (getSelection().isCollapsed) document.execCommand('insertHTML', false, `<a href="${esc(u)}">${esc(u)}</a>&nbsp;`); else document.execCommand('createLink', false, u);
      salvarJa();
    },
    abrir: (d) => { salvarJa(); limparVazia(); if (ui.open !== d.id) ui.rolN = 0; ui.open = d.id; ui.nivel = 'nota'; ui.aa = false; refresh(); if (!largo()) window.scrollTo(0, 0); },
    fecharNota: () => { salvarJa(); limparVazia(); ui.nivel = 'lista'; ui.aa = false; if (!largo()) ui.open = null; refresh(); },
    ok: () => { salvarJa(); document.activeElement && document.activeElement.blur(); ui.aa = false; refresh(); },
    nova: () => novaNota(),
    esvaziar: () => {
      const n = notasDaPasta('apagadas').length;
      if (!n || !confirm(`Apagar de vez ${n} nota${n > 1 ? 's' : ''}? Isso não pode ser desfeito.`)) return;
      ui.open = null; update((s) => { s.notes = s.notes.filter((x) => !x.apagada); }); toast('Notas apagadas de vez');
    },
    recuperar: () => { const id = ui.open; ui.pasta = 'todas'; update((s) => { const x = s.notes.find((y) => y.id === id); if (x) delete x.apagada; }); toast('Nota recuperada'); },
    aa: (_, el) => { lembrarSelecao(); ui.aa = !ui.aa; const p = document.getElementById('nn-pop'); if (p) p.hidden = !ui.aa; el.classList.toggle('on', ui.aa); restaurarSelecao(); marcarEstilos(); },
    cmd: (d) => comando(d.c, d.v),
    desfazer: () => { restaurarSelecao(); document.execCommand('undo'); salvarJa(); },
    refazer: () => { restaurarSelecao(); document.execCommand('redo'); salvarJa(); },
    compartilhar: () => compartilhar(nota(ui.open)),
    opcoesNota: (_, el) => { const r = el.getBoundingClientRect(); abrirMenu(r.left - 180, r.bottom + 4, menuNota(nota(ui.open))); },
    opcoesLista: (_, el) => { const r = el.getBoundingClientRect(); abrirMenu(r.left - 190, r.bottom + 4, menuLista()); },
    menu: (alvo) => {
      const f = alvo.closest('[data-pasta]');
      if (f) return menuPasta(f.dataset.pasta);
      const it = alvo.closest('[data-id]');
      if (it && nota(it.dataset.id)) return menuNota(nota(it.dataset.id));
      return null;
    }
  };
}

function novaNota() {
  salvarJa(); limparVazia();
  const id = uid();
  const pasta = pastas().some((x) => x.id === ui.pasta) ? ui.pasta : '';
  const html = '<h1><br></h1>';
  if (ui.pasta === 'apagadas' || ui.pasta.startsWith('#')) ui.pasta = 'todas';
  ui.filtro = ''; ui.rolL = ui.rolN = 0;
  ui.open = id; ui.nivel = 'nota'; ui.aa = false;
  update((st) => { st.notes.push({ id, title: '', body: '', html, pasta, created: Date.now(), updated: Date.now() }); });
  setTimeout(() => { const ed = document.getElementById('nn-ed'); if (ed) { ed.focus(); const r = document.createRange(); r.setStart(ed.firstChild || ed, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }, 40);
}

// Nota sem nada escrito não fica guardada.
function limparVazia() {
  const n = ui.open && nota(ui.open);
  if (n && !n.apagada && !(n.title || '').trim() && !(n.body || '').trim()) { const id = n.id; updateQuiet((s) => { s.notes = s.notes.filter((x) => x.id !== id); }); ui.open = null; }
}

function apagar(n) {
  if (!n) return;
  if (n.apagada) {
    if (!confirm('Apagar "' + tituloDe(n) + '" de vez? Isso não pode ser desfeito.')) return;
    if (ui.open === n.id) ui.open = null;
    update((s) => { s.notes = s.notes.filter((y) => y.id !== n.id); });
    return;
  }
  if (ui.open === n.id) { ui.open = null; if (!largo()) ui.nivel = 'lista'; }
  update((s) => { const x = s.notes.find((y) => y.id === n.id); if (x) { x.apagada = Date.now(); x.fixada = false; } });
  toast('Nota movida para Apagadas recentemente');
}
const gravarCfgN = (k, v) => update((s) => { s.settings = s.settings || {}; s.settings.notas = { ...(s.settings.notas || {}), [k]: v }; });
function moverPara(id, p) {
  const n = nota(id); if (!n || (!n.apagada && (n.pasta || '') === p)) return;
  salvarJa();
  update((s) => { const x = s.notes.find((y) => y.id === id); if (x) { x.pasta = p; delete x.apagada; } });
  toast('Movida para ' + (p ? pastaDaNota(nota(id)) : 'Notas'));
}
function menuPasta(id) {
  const x = pastas().find((y) => y.id === id); if (!x) return [];
  return [
    { label: 'Renomear pasta', icone: 'text', fn: () => { salvarJa(); ui.renomear = id; refresh(); } },
    '-',
    { label: 'Apagar pasta', icone: 'trash', perigo: true, fn: () => {
      const q = notasDaPasta(id).length;
      if (!confirm(`Apagar a pasta "${x.nome}"?${q ? ` ${q === 1 ? 'A nota dela não é apagada: volta' : `As ${q} notas dela não são apagadas: voltam`} para Notas.` : ''}`)) return;
      salvarJa();
      if (ui.pasta === id) ui.pasta = 'todas';
      update((s) => { s.notasPastas = (s.notasPastas || []).filter((y) => y.id !== id); s.notes.forEach((y) => { if (y.pasta === id) y.pasta = ''; }); });
    } }
  ];
}
function menuMover(n) {
  const r = (document.querySelector('.nn-it.on, .nn-card.on') || document.querySelector('.nn')).getBoundingClientRect();
  const atual = pastas().some((x) => x.id === n.pasta) ? n.pasta : '';
  abrirMenu(Math.max(r.left + 40, 20), Math.max(r.top, 90), [{ id: '', nome: 'Notas' }, ...pastas()].map((x) => ({ label: (x.id === atual ? '✓ ' : '') + x.nome, icone: 'folder', fn: () => moverPara(n.id, x.id) })));
}
const fixar = (n) => update((s) => { const x = s.notes.find((y) => y.id === n.id); if (x) x.fixada = !x.fixada; });

function menuNota(n) {
  if (!n) return [];
  if (n.apagada) return [{ label: 'Recuperar', icone: 'undo', fn: () => { update((s) => { const x = s.notes.find((y) => y.id === n.id); if (x) delete x.apagada; }); toast('Nota recuperada'); } }, '-', { label: 'Apagar de vez', icone: 'trash', perigo: true, fn: () => apagar(n) }];
  const aberta = ui.open === n.id && document.getElementById('nn-ed');
  return [
    { label: n.fixada ? 'Desafixar nota' : 'Fixar nota', icone: 'pin', fn: () => fixar(n) },
    ...(aberta ? [{ label: 'Buscar na nota', icone: 'search', fn: buscarNaNota }] : []),
    ...(pastas().length ? [{ label: 'Mover para…', icone: 'folder', fn: () => setTimeout(() => menuMover(n), 0) }] : []),
    { label: 'Compartilhar / copiar', icone: 'share', fn: () => compartilhar(n) },
    { label: 'Duplicar', icone: 'note', fn: () => { const id = uid(); update((s) => { s.notes.push({ ...JSON.parse(JSON.stringify(n)), id, fixada: false, created: Date.now(), updated: Date.now() }); }); toast('Nota duplicada'); } },
    ...(aberta && document.querySelector('#nn-ed ul.ck') ? ['-',
      { label: 'Marcar todos os itens', icone: 'check', fn: () => marcarTodos(true) },
      { label: 'Desmarcar todos os itens', icone: 'checkCircle', fn: () => marcarTodos(false) },
      { label: 'Mover marcados para o fim', icone: 'down', fn: marcadosParaOFim }] : []),
    '-',
    { label: 'Apagar nota', icone: 'trash', perigo: true, fn: () => apagar(n) }
  ];
}
function menuLista() {
  const c = cfgN();
  const set = (k, v) => { salvarJa(); gravarCfgN(k, v); };
  const o = c.ordem || 'editada';
  return [
    { label: (c.vista === 'galeria' ? '✓ ' : '') + 'Ver como galeria', icone: 'grid', fn: () => set('vista', 'galeria') },
    { label: (c.vista !== 'galeria' ? '✓ ' : '') + 'Ver como lista', icone: 'list', fn: () => set('vista', 'lista') },
    '-',
    { label: (o === 'editada' ? '✓ ' : '') + 'Ordenar por data de edição', icone: 'clock', fn: () => set('ordem', 'editada') },
    { label: (o === 'criada' ? '✓ ' : '') + 'Ordenar por data de criação', icone: 'cal', fn: () => set('ordem', 'criada') },
    { label: (o === 'titulo' ? '✓ ' : '') + 'Ordenar por título', icone: 'text', fn: () => set('ordem', 'titulo') },
    '-',
    { label: 'Apagadas recentemente', icone: 'trash', fn: () => { salvarJa(); ui.pasta = 'apagadas'; ui.nivel = 'lista'; ui.filtro = ''; ui.open = null; refresh(); } }
  ];
}
async function compartilhar(n) {
  if (!n) return;
  salvarJa();
  const x = nota(n.id);
  const texto = tituloDe(x) + (x.body ? '\n\n' + x.body : '');
  if (navigator.share) { try { await navigator.share({ title: tituloDe(x), text: texto }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(texto); toast('Nota copiada'); } catch (e) { prompt('Copie a nota:', texto); }
}
function buscarNaNota() {
  const q = prompt('Buscar na nota');
  if (!q) return;
  const ed = document.getElementById('nn-ed');
  ed.focus();
  const r = document.createRange(); r.setStart(ed, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  const achou = window.find ? window.find(q, false, false, false) : false;
  if (!achou || !ed.contains(getSelection().anchorNode)) toast('Não encontrado nesta nota');
}
function marcarTodos(on) { document.querySelectorAll('#nn-ed ul.ck > li').forEach((li) => li.classList.toggle('on', on)); salvarJa(); }
function marcadosParaOFim() { document.querySelectorAll('#nn-ed ul.ck').forEach((ul) => { [...ul.children].filter((li) => li.classList.contains('on')).forEach((li) => ul.appendChild(li)); }); salvarJa(); }

// ---------- Editor ----------
let faixa = null, timerSalvar = null;
function lembrarSelecao() {
  const s = getSelection(); const ed = document.getElementById('nn-ed');
  if (ed && s.rangeCount && ed.contains(s.anchorNode)) faixa = s.getRangeAt(0).cloneRange();
}
function restaurarSelecao() {
  const ed = document.getElementById('nn-ed');
  if (!ed) return null;
  ed.focus({ preventScroll: true });
  if (faixa && ed.contains(faixa.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(faixa); }
  return ed;
}
const blocoAtual = (sel) => { let n = getSelection().anchorNode; while (n && n.id !== 'nn-ed') { if (n.nodeType === 1 && n.matches(sel)) return n; n = n.parentNode; } return null; };

function comando(c, v) {
  const ed = restaurarSelecao();
  if (!ed) return;
  const ex = (cmd, val) => document.execCommand(cmd, false, val);
  if (c === 'bloco') {
    if (blocoAtual('li')) { const ul = blocoAtual('ul,ol'); ex(ul && ul.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList'); }
    ex('formatBlock', v === 'div' ? 'div' : v);
  } else if (c === 'ck' || c === 'traco' || c === 'ul') {
    const ul = blocoAtual('ul');
    const quer = c === 'ck' ? 'ck' : c === 'traco' ? 'traco' : '';
    if (ul && (quer ? ul.classList.contains(quer) : !ul.classList.contains('ck') && !ul.classList.contains('traco'))) ex('insertUnorderedList'); // já é: desliga
    else if (ul) { ul.classList.remove('ck', 'traco'); if (quer) ul.classList.add(quer); }
    else { ex('insertUnorderedList'); const novo = blocoAtual('ul'); if (novo && quer) novo.classList.add(quer); }
  } else if (c === 'ol') ex('insertOrderedList');
  else if (c === 'citacao') ex('formatBlock', blocoAtual('blockquote') ? 'div' : 'blockquote');
  else if (c === 'hr') ex('insertHorizontalRule');
  else if (c === 'tabela') ex('insertHTML', '<table><tbody><tr><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td></tr></tbody></table><div><br></div>');
  else if (c === 'linhaTab' || c === 'colTab' || c === 'apagaTab') {
    const tab = blocoAtual('table'), td = blocoAtual('td,th');
    if (!tab) { toast('Toque dentro de uma tabela primeiro'); return; }
    if (c === 'apagaTab') tab.remove();
    else if (c === 'linhaTab') { const tr = (td ? td.parentElement : tab.querySelector('tr')); const novo = tr.cloneNode(true); novo.querySelectorAll('td,th').forEach((x) => { x.innerHTML = '<br>'; }); tr.after(novo); }
    else { const i = td ? [...td.parentElement.children].indexOf(td) : 0; tab.querySelectorAll('tr').forEach((tr) => { const ref = tr.children[i]; const novo = document.createElement(ref ? ref.tagName.toLowerCase() : 'td'); novo.innerHTML = '<br>'; if (ref) ref.after(novo); else tr.appendChild(novo); }); }
  } else ex(c);
  // depois de virar lista/checklist, o cursor fica no fim do item (como no iPhone)
  if (/^(ck|traco|ul|ol)$/.test(c)) {
    const li = blocoAtual('li'), sel = getSelection();
    if (li && sel.isCollapsed && li.textContent) { const r = document.createRange(); r.selectNodeContents(li); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
  }
  lembrarSelecao();
  salvarJa();
  marcarEstilos();
}
// No painel "Aa", mostra o que está ligado no lugar do cursor
function marcarEstilos() {
  const p = document.getElementById('nn-pop');
  if (!p || p.hidden) return;
  const ul = blocoAtual('ul'), li = blocoAtual('li'), bl = blocoAtual('h1,h2,h3,pre');
  const lista = li ? (li.parentElement.tagName === 'OL' ? 'ol' : ul && ul.classList.contains('traco') ? 'traco' : ul && ul.classList.contains('ck') ? 'ck' : 'ul') : '';
  const cit = !!blocoAtual('blockquote');
  p.querySelectorAll('[data-c]').forEach((b) => {
    const { c, v } = b.dataset;
    let on = false;
    if (c === 'bloco') on = !lista && !cit && (bl ? bl.tagName.toLowerCase() : 'div') === v;
    else if (c === 'citacao') on = cit;
    else if (/^(ul|ol|traco)$/.test(c)) on = lista === c;
    else if (/^(bold|italic|underline|strikeThrough)$/.test(c)) on = document.queryCommandState(c);
    b.classList.toggle('on', on);
  });
}

function salvarJa() {
  clearTimeout(timerSalvar); timerSalvar = null;
  const ed = document.getElementById('nn-ed');
  if (!ed || !ed.isContentEditable || !ui.open) return;
  const id = ui.open;
  const n = nota(id);
  if (!n) return;
  const html = limparHtml(ed.innerHTML);
  if (html === n.html) return;
  const { title, body } = textoDe(html);
  updateQuiet((st) => { const x = st.notes.find((y) => y.id === id); if (x) Object.assign(x, { html, title, body, updated: Date.now() }); });
  // atualiza a linha da lista sem redesenhar a tela (não perde o cursor)
  const x = nota(id);
  const el = document.querySelector(`.nn-it[data-id="${id}"], .nn-card[data-id="${id}"]`);
  if (el && x) {
    const b = el.querySelector('b'); if (b) b.lastChild.textContent = tituloDe(x);
    const sp = el.querySelector('span'); if (sp) sp.innerHTML = `<em>${esc(quandoCurto(x.updated))}</em> ${esc(previa(x))}`;
  }
  const d = document.querySelector('.nn-data'); if (d && x) d.lastChild && (d.textContent = dataLonga(x.updated));
}

function ligarEditor() {
  const ed = document.getElementById('nn-ed');
  // a lista e a nota continuam na mesma altura quando a tela é redesenhada
  const rl = document.querySelector('.nn-mac .nn-itens'), rn = document.querySelector('.nn-mac .nn-rola');
  if (rl) { rl.scrollTop = ui.rolL; rl.addEventListener('scroll', () => { ui.rolL = rl.scrollTop; }, { passive: true }); }
  if (rn) { rn.scrollTop = ui.rolN; rn.addEventListener('scroll', () => { ui.rolN = rn.scrollTop; }, { passive: true }); }
  ligarPastas();
  // segurar o dedo numa nota da lista abre o menu (como no iPhone)
  document.querySelectorAll('.nn-it, .nn-card, .nn-pasta[data-pasta]').forEach((el) => {
    let t = null, x0 = 0, y0 = 0;
    el.addEventListener('touchstart', (e) => { const p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; t = setTimeout(() => { t = null; const it = handlers().menu(el); if (it && it.length) { el.dataset.segurou = '1'; abrirMenu(x0, y0, it); } }, 480); }, { passive: true });
    el.addEventListener('touchmove', (e) => { const p = e.touches[0]; if (Math.abs(p.clientX - x0) + Math.abs(p.clientY - y0) > 10) { clearTimeout(t); t = null; } }, { passive: true });
    el.addEventListener('touchend', () => { clearTimeout(t); t = null; });
    el.addEventListener('click', (e) => { if (el.dataset.segurou) { delete el.dataset.segurou; e.stopPropagation(); e.preventDefault(); } }, true);
  });
  // botões da barra não tiram o foco do texto (no computador)
  document.querySelectorAll('.nn-ferr button, .nn-aa button, .nn-nota .nn-tb button').forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault()));
  if (!ed || !ed.isContentEditable) return;
  try { document.execCommand('defaultParagraphSeparator', false, 'div'); } catch (e) { /* ok */ }
  ed.addEventListener('input', () => { clearTimeout(timerSalvar); timerSalvar = setTimeout(salvarJa, 350); marcarVazio(ed); });
  ed.addEventListener('blur', () => { lembrarSelecao(); salvarJa(); });
  ed.addEventListener('keyup', lembrarSelecao);
  ed.addEventListener('mouseup', lembrarSelecao);
  ed.addEventListener('touchend', () => setTimeout(lembrarSelecao, 0));
  // colar sempre como texto (sem trazer formatação ou código de outros sites)
  ed.addEventListener('paste', (e) => {
    const txt = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (txt == null) return;
    e.preventDefault();
    document.execCommand('insertText', false, txt);
  });
  ed.addEventListener('beforeinput', (e) => {
    // "- ", "* " e "1. " no começo da linha viram lista (como no macOS)
    if (e.inputType !== 'insertText' || e.data !== ' ' || blocoAtual('li,pre,td,h1') || !getSelection().isCollapsed) return;
    const s = getSelection(), no = s.anchorNode, ini = no && no.nodeType === 3 ? no.textContent.slice(0, s.anchorOffset) : '';
    const m = no && !no.previousSibling && { '-': 'traco', '*': 'ul', '1.': 'ol' }[ini];
    if (!m) return;
    e.preventDefault();
    const r = document.createRange(); r.setStart(no, 0); r.setEnd(no, ini.length); s.removeAllRanges(); s.addRange(r);
    document.execCommand('delete'); lembrarSelecao(); comando(m);
  });
  ed.addEventListener('keydown', (e) => {
    // Enter num item marcado da checklist: o novo item começa desmarcado
    if (e.key === 'Enter' && blocoAtual('ul.ck > li')) setTimeout(() => { const li = blocoAtual('ul.ck > li'); if (li) li.classList.remove('on'); }, 0);
    const atalho = (e.ctrlKey || e.metaKey) && e.shiftKey && { l: ['ck'], h: ['bloco', 'h2'], j: ['bloco', 'h3'] }[e.key.toLowerCase()];
    if (atalho) { e.preventDefault(); lembrarSelecao(); comando(...atalho); return; }
    // Tab / Shift+Tab: recuo nas listas
    if (e.key === 'Tab' && blocoAtual('li')) { e.preventDefault(); document.execCommand(e.shiftKey ? 'outdent' : 'indent'); }
  });
  // tocar no círculo da checklist marca/desmarca
  ed.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (a && /^https?:/i.test(a.href)) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); return; }
    const li = e.target.closest('ul.ck > li');
    if (!li || !ed.contains(li)) return;
    const r = li.getBoundingClientRect();
    if (e.clientX - r.left > 30) return;
    e.preventDefault();
    li.classList.toggle('on');
    salvarJa();
  });
  marcarVazio(ed);
}
// Nome da pasta na própria linha, arrastar a nota para uma pasta e setas / Delete na lista
function ligarPastas() {
  const ren = document.getElementById('nn-ren');
  if (ren) {
    const id = ui.renomear; let fim = false;
    const salvar = (ok) => { if (fim) return; fim = true; ui.renomear = null; const nome = ren.value.trim(); if (ok && nome) update((s) => { const x = (s.notasPastas || []).find((y) => y.id === id); if (x) x.nome = nome; }); else refresh(); };
    ren.focus(); ren.select();
    ren.addEventListener('blur', () => { if (ren.isConnected) salvar(true); });
    ren.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); salvar(true); } else if (e.key === 'Escape') { e.stopPropagation(); salvar(false); } });
  }
  document.querySelectorAll('.nn-mac .nn-it').forEach((el) => {
    el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', el.dataset.id); e.dataTransfer.effectAllowed = 'move'; ui.arrasta = el.dataset.id; });
    el.addEventListener('dragend', () => { ui.arrasta = null; });
  });
  document.querySelectorAll('.nn-lado .nn-f[data-p]').forEach((el) => {
    el.addEventListener('dragover', (e) => { if (ui.arrasta) { e.preventDefault(); el.classList.add('solta'); } });
    el.addEventListener('dragleave', () => el.classList.remove('solta'));
    el.addEventListener('drop', (e) => { const id = ui.arrasta, p = el.dataset.p; el.classList.remove('solta'); if (!id) return; e.preventDefault(); ui.arrasta = null; if (p === 'apagadas') { const n = nota(id); if (n && !n.apagada) apagar(n); } else moverPara(id, p === 'todas' || p === 'semPasta' ? '' : p); });
  });
  const itens = document.querySelector('.nn-mac .nn-itens');
  if (itens) itens.addEventListener('keydown', (e) => {
    const xs = [...itens.querySelectorAll('[data-id]')], i = xs.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === 'Delete') { e.preventDefault(); apagar(nota(xs[i].dataset.id)); return; }
    const alvo = xs[i + ({ ArrowDown: 1, ArrowUp: -1 }[e.key] || 0)];
    if (!/^Arrow(Down|Up)$/.test(e.key)) return;
    e.preventDefault();
    if (!alvo) return;
    const id = alvo.dataset.id;
    if (alvo.classList.contains('nn-it')) { alvo.click(); setTimeout(() => document.querySelector(`.nn-it[data-id="${id}"]`)?.focus(), 0); } else alvo.focus();
  });
}
const marcarVazio = (ed) => ed.classList.toggle('vazio', !ed.textContent.trim() && !ed.querySelector('li,table,hr'));

// Guarda sempre onde está o cursor no texto (no iPhone, tocar num botão da barra tira o foco do texto).
document.addEventListener('selectionchange', () => { if (location.hash.startsWith('#/notas')) { lembrarSelecao(); if (ui.aa) marcarEstilos(); } });
// Clicar fora (ou Esc) fecha o painel "Aa" no computador
const fecharAa = () => { const p = document.querySelector('.nn-mac #nn-pop'); if (!p || p.hidden) return; ui.aa = false; p.hidden = true; document.querySelector('.nn-aa-c > .nn-t')?.classList.remove('on'); };
document.addEventListener('mousedown', (e) => { if (ui.aa && !e.target.closest('.nn-aa-c')) fecharAa(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.aa) fecharAa(); });
// Janela mudou entre os formatos de computador e de celular
matchMedia('(min-width: 900px)').addEventListener('change', () => { if (location.hash.startsWith('#/notas')) { salvarJa(); refresh(); } });
// Atalhos: Ctrl+Alt+N nova nota (com a tela de notas aberta)
document.addEventListener('keydown', (e) => {
  if (!location.hash.startsWith('#/notas')) return;
  if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); novaNota(); }
});
// Ao sair da tela de notas (ou fechar o app), grava o que estiver pendente.
window.addEventListener('hashchange', () => salvarJa());
window.addEventListener('pagehide', () => salvarJa());
document.addEventListener('visibilitychange', () => { if (document.hidden) salvarJa(); });
