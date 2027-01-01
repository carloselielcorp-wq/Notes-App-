// Pequeno "framework" do app: telas, folhas (bottom sheets), avisos e ícones.
import { esc } from './util.js';
import { PRIO } from './ai.js';
import { opcaoAviso } from './avisos.js';

let screenH = {}, sheetH = {}, drawerH = {}, chromeH = {};
let sheetFn = null;

export const $ = (sel) => document.querySelector(sel);

let refreshFn = null;
export const setRefresh = (f) => { refreshFn = f; };
export const refresh = () => refreshFn && refreshFn();

export function setScreen(html, handlers) {
  $('#main').innerHTML = html;
  screenH = handlers || {};
  marcarEspera(); // mantém a animação das linhas que ainda podem ser desfeitas
}
export function setDrawer(html, handlers) { $('#drawer-panel').innerHTML = html; drawerH = handlers || {}; }
// Moldura (barra de ícones e topo): os mesmos atalhos data-a, com handlers próprios.
export function setChrome(handlers) { chromeH = handlers || {}; }

export function openSheet(fn) { sheetFn = fn; renderSheet(); $('#sheet-wrap').classList.add('open'); }
export function closeSheet() { sheetFn = null; $('#sheet-wrap').classList.remove('open'); $('#sheet').innerHTML = ''; }
export function renderSheet() {
  if (!sheetFn) return;
  const r = sheetFn();
  if (!r) { closeSheet(); return; }
  $('#sheet').innerHTML = `<div class="grab"></div><button class="sheet-x" data-a="__x" aria-label="Fechar">${icon('x', 20)}</button>` + r.html;
  sheetH = r.on || {};
}
export const sheetOpen = () => !!sheetFn;

export function openDrawer() { $('#drawer').classList.add('open'); }
export function closeDrawer() { $('#drawer').classList.remove('open'); }

let toastTimer, toastChave = null;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('acao');
  t.classList.add('show');
  toastChave = null;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

// Aviso com um botão (ex.: "Editar" logo depois de incluir uma tarefa)
export function toastAcao(msg, rotulo, fn, ms = 6000) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span><button class="toast-btn" type="button">${esc(rotulo)}</button>`;
  t.classList.add('show', 'acao');
  toastChave = null;
  t.querySelector('.toast-btn').onclick = () => { t.classList.remove('show', 'acao'); fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show', 'acao'), ms);
}
// Destaca a linha de uma tarefa recém-criada e rola até ela
export function destacar(sel, rolar = true) {
  setTimeout(() => { const el = document.querySelector(sel); if (!el) return; el.classList.add('recem'); if (rolar) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => el.classList.remove('recem'), 5000); }, 120);
}

// ---------- Ações com tempo para desfazer (concluir ou excluir sem querer) ----------
// A linha anima, aparece o aviso com "Desfazer" e só depois de alguns segundos a ação vale.
// Clicar de novo na mesma caixinha (ou em Desfazer) cancela.
export const TEMPO_DESFAZER = 1000;
const espera = new Map(); // chave -> { timer, sel, tipo, aplicar }
export const temEspera = () => espera.size > 0;
const linhaDe = (el) => el.closest('.tl, .item, .nt-it');
export function marcarEspera() {
  for (const p of espera.values()) document.querySelectorAll(p.sel).forEach((el) => linhaDe(el)?.classList.add(p.tipo === 'excluir' ? 'excluindo' : 'saindo'));
}
export function comDesfazer(chave, sel, tipo, aplicar, msg) {
  if (espera.has(chave)) { desfazerEspera(chave); return; }
  const timer = setTimeout(() => { espera.delete(chave); fecharToastSe(chave); aplicar(); }, TEMPO_DESFAZER);
  espera.set(chave, { timer, sel, tipo, aplicar });
  marcarEspera();
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span><button class="toast-btn" type="button">Desfazer</button><i class="toast-bar"></i>`;
  t.classList.add('show', 'acao');
  toastChave = chave;
  t.querySelector('.toast-btn').onclick = () => desfazerEspera(chave);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (toastChave === chave) { t.classList.remove('show', 'acao'); toastChave = null; } }, TEMPO_DESFAZER + 200);
}
function desfazerEspera(chave) {
  const p = espera.get(chave);
  if (!p) return;
  clearTimeout(p.timer);
  espera.delete(chave);
  document.querySelectorAll(p.sel).forEach((el) => linhaDe(el)?.classList.remove('saindo', 'excluindo'));
  fecharToastSe(chave);
}
function fecharToastSe(chave) { if (toastChave === chave) { $('#toast').classList.remove('show', 'acao'); toastChave = null; } }
// ---------- Menu do botão direito ----------
// Cada tela pode ter um handler "menu(alvo)" que devolve as opções do item clicado:
// [{ label, icone, fn, perigo }] e '-' para separar. Em campos de texto (ou com texto selecionado) vale o menu normal.
let ctxEl = null;
// Monta opções a partir dos botões que já existem na linha: [[seletor, rótulo, ícone], …]
export function opcoesDaLinha(row, lista) {
  return lista.map((o) => { if (o === '-') return '-'; const b = row.querySelector(o[0]) || (row.matches(o[0]) ? row : null); return b ? { label: o[1], icone: o[2], fn: () => b.click() } : null; }).filter(Boolean);
}
export function fecharMenu() { if (ctxEl) { ctxEl.remove(); ctxEl = null; } }
export function abrirMenu(x, y, itens) {
  fecharMenu();
  if (!itens || !itens.length) return false;
  ctxEl = document.createElement('div');
  ctxEl.id = 'ctx';
  ctxEl.setAttribute('role', 'menu');
  // item { titulo, cores: [{ cor | texto, label, on, fn }] }: uma linha de bolinhas (ex.: prioridade por cor)
  const linhaCores = (it, i) => `<div class="ctx-cores">${it.titulo ? `<span>${esc(it.titulo)}</span>` : ''}${it.cores.map((c, k) => `<button type="button" role="menuitemradio" aria-checked="${!!c.on}" data-i="${i}" data-c="${k}" class="${c.on ? 'on' : ''} ${c.texto ? 'txt' : ''}" ${c.cor ? `style="--c:${c.cor}"` : ''} title="${esc(c.label)}" aria-label="${esc(c.label)}">${c.texto ? esc(c.texto) : ''}</button>`).join('')}</div>`;
  ctxEl.innerHTML = itens.map((it, i) => (it === '-' ? '<hr>' : it.cores ? linhaCores(it, i) : `<button type="button" role="menuitem" data-i="${i}" class="${it.perigo ? 'perigo' : ''}">${it.icone ? icon(it.icone, 15) : '<i></i>'}<span>${esc(it.label)}</span></button>`)).join('');
  document.body.appendChild(ctxEl);
  const r = ctxEl.getBoundingClientRect();
  ctxEl.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  ctxEl.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  ctxEl.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const it = itens[Number(b.dataset.i)]; const fn = b.dataset.c != null ? it.cores[Number(b.dataset.c)].fn : it.fn; fecharMenu(); fn(); });
  ctxEl.addEventListener('keydown', (e) => {
    const bs = [...ctxEl.querySelectorAll('button')]; const i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharMenu(); }
  });
  ctxEl.querySelector('button')?.focus({ preventScroll: true });
  return true;
}
// Itens do menu de uma linha: os da tela + "Me avisar amanhã" (vale para qualquer pendência)
function menuDe(alvo) {
  const fn = screenH.menu;
  let itens = fn ? fn(alvo) : null;
  const av = opcaoAviso(alvo);
  if (av) itens = [...(itens || []), ...(itens && itens.length ? ['-'] : []), av];
  return itens;
}
document.addEventListener('contextmenu', (e) => {
  if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (String(window.getSelection ? window.getSelection() : '').trim()) return; // há texto selecionado: menu normal (copiar)
  if (e.target.closest('#sheet, #rail, #topbar, #drawer, #balao') || !e.target.closest('#main')) return;
  const itens = menuDe(e.target);
  if (itens && itens.length) { e.preventDefault(); abrirMenu(e.clientX, e.clientY, itens); }
});
document.addEventListener('mousedown', (e) => { if (ctxEl && !ctxEl.contains(e.target)) fecharMenu(); }, true);
['scroll', 'resize', 'hashchange'].forEach((ev) => window.addEventListener(ev, fecharMenu, true));
window.addEventListener('blur', (e) => { if (e.target === window) fecharMenu(); }); // só quando a janela do app perde o foco

// ao fechar o programa ou recarregar, o que estava esperando vale na hora
export function aplicarEsperas() { for (const [k, p] of [...espera]) { clearTimeout(p.timer); espera.delete(k); p.aplicar(); } }
window.addEventListener('pagehide', aplicarEsperas);

function pick(el) {
  if (el.closest('#sheet')) return sheetH;
  if (el.closest('#drawer')) return drawerH;
  if (el.closest('#rail') || el.closest('#topbar')) return chromeH;
  return screenH;
}

let downFora = false; // o clique começou no fundo escuro, fora da janela
export function installEvents() {
  document.addEventListener('pointerdown', (e) => { downFora = e.target.id === 'sheet-wrap'; }, true);
  document.addEventListener('click', (e) => {
    // Clique normal fora da janela (apertar e soltar no fundo) fecha sem salvar.
    // Selecionar texto dentro dela e soltar o mouse fora não fecha.

    if (e.target.id === 'sheet-wrap') { if (downFora) closeSheet(); return; }
    if (e.target.id === 'drawer') { closeDrawer(); return; }
    const el = e.target.closest('[data-a]');
    if (!el) return;
    if (el.dataset.a === '__x') { e.preventDefault(); closeSheet(); return; }
    const fn = pick(el)[el.dataset.a];
    if (fn) { e.preventDefault(); fn(el.dataset, el, e); }
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-in]');
    if (!el) return;
    const fn = pick(el)[el.dataset.in];
    if (fn) fn(el.value, el.dataset, el);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-ch]');
    if (!el) return;
    const fn = pick(el)[el.dataset.ch];
    if (fn) fn(el.value, el.dataset, el);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (sheetFn) closeSheet(); else closeDrawer(); return; }
    if (e.key !== 'Enter') return;
    if (e.shiftKey && e.target.tagName === 'TEXTAREA') return; // Shift+Enter = nova linha
    const el = e.target.closest('[data-enter]');
    if (el) {
      const fn = pick(el)[el.dataset.enter];
      if (fn) { e.preventDefault(); fn(el.value, el.dataset, el); }
      return;
    }
    // Enter num campo de uma janela = confirmar (o botão principal: Salvar, Criar, Colocar em Aguardando…).
    // Em textos longos (várias linhas) use Ctrl+Enter, para o Enter continuar pulando linha.
    const campo = e.target;
    if (!campo.closest || !campo.closest('#sheet') || e.isComposing) return;
    const ehTexto = campo.tagName === 'TEXTAREA';
    if ((campo.tagName !== 'INPUT' && !ehTexto) || (ehTexto && !(e.ctrlKey || e.metaKey)) || /^(checkbox|radio|button|submit)$/.test(campo.type)) return;
    const principal = [...document.querySelectorAll('#sheet .btn.primary')].pop();
    if (principal) { e.preventDefault(); campo.dispatchEvent(new Event('change', { bubbles: true })); principal.click(); }
  });
}

// ---------- Peças visuais ----------
export const I = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  checklist: '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17"/><path d="M11 6h9M11 12h9M11 18h9"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.5 1.7-2 3-2s2.4.5 3 2M14 10h4M14 13h3"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M9 13l2 2 4-4"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5z"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M9 20h6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  down: '<path d="M12 4v10M7 9l5 5 5-5"/><path d="M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  send: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  text: '<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  tag: '<path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z"/><circle cx="8" cy="8" r="1.4"/>',
  title: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M12 9v7"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.7-3 2.9-4.6 5.5-4.6s4.8 1.6 5.5 4.6"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.6c1.4.6 2.3 2 2.6 4.4"/>',
  todo: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>',
  week: '<path d="M7 14l3-3 3 3 4-5"/><rect x="3.5" y="4" width="17" height="16" rx="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  cart: '<path d="M3 4h2l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L20.5 8H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  store: '<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5 11.5V20h14v-8.5"/><path d="M10 20v-5h4v5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  note: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  folder: '<path d="M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v8.3A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  folderPlus: '<path d="M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v8.3A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M12 10.5v5M9.5 13h5"/>',
  compose: '<path d="M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="M18.5 3.5l2 2L12 14l-3 1 1-3z"/>',
  dots: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="2.4"/>',
  share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v9h14v-9h-1"/>',
  lado: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9.5 5v14M5.8 8.5h1.4M5.8 11h1.4"/>',
  elo: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  pinFill: '<path d="M9 3h6l-1 6 3 3H7l3-3zM12 12v9" fill="currentColor"/>',
  checkCircle: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  table: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M3.5 14.5h17M9.5 5v14M15 5v14"/>',
  hr: '<path d="M4 12h16"/><path d="M8 7h8M8 17h8" opacity=".4"/>',
  undo: '<path d="M9 8H5V4"/><path d="M5.5 8A8 8 0 1 1 6 16"/>',
  redo: '<path d="M15 8h4V4"/><path d="M18.5 8A8 8 0 1 0 18 16"/>'
};
export const icon = (name, size = 22, extra = '') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${I[name] || ''}</svg>`;

export function header(title, sub, opts = {}) {
  const left = opts.back
    ? `<a class="ibtn" href="${opts.back}" aria-label="Voltar">${icon('back')}</a>`
    : `<button class="ibtn" data-a="openMenu" aria-label="Abrir menu">${icon('menu')}</button>`;
  return `<header class="top">${left}<div class="grow"><div class="h1">${esc(title)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div>${opts.right || ''}</header>`;
}

export const dot = (color, label) => `<span class="dot" style="background:${color}" role="img" aria-label="${esc(label || '')}"></span>`;
export const prioDot = (level, done) => dot(done ? '#C9CED6' : PRIO[level].color, 'Prioridade ' + PRIO[level].name);

export const circle = (done, action, dataset, label) => `<button class="circle ${done ? 'on' : ''}" data-a="${action}" ${dataset} aria-pressed="${done}" aria-label="${esc(label)}">${done ? icon('check', 13, 'stroke-width="3"') : ''}</button>`;

export function tabs(items, action) {
  return `<div class="seg" role="group">${items.map((t) => `<button class="${t.on ? 'on' : ''} ${t.ok ? 'ok' : ''}" data-a="${action}" data-v="${esc(t.v)}" aria-pressed="${!!t.on}">${esc(t.label)}</button>`).join('')}</div>`;
}

export function chips(items, action) {
  return `<div class="chips">${items.map((t) => `<button class="chip ${t.on ? 'on' : ''} ${t.danger ? 'danger' : ''}" data-a="${action}" data-v="${esc(t.v)}" aria-pressed="${!!t.on}">${t.color ? `<span class="dot sm" style="background:${t.color}"></span>` : ''}${esc(t.label)}${t.x ? ' <span aria-hidden="true">×</span>' : ''}</button>`).join('')}</div>`;
}

export const bar = (pct, color = '#2DB36A', h = 6) => `<div class="bar" style="height:${h}px"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${color}"></i></div>`;
export const pctColor = (p) => (p >= 80 ? '#2DB36A' : p >= 50 ? '#F2C94C' : '#FF3B6B');

export const sw = (on, action, label, extra = '') => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-a="${action}" ${extra}><i></i></button>`;

// ---------- Seletor de loja (filtro das telas e escolha nos formulários) ----------
// Filtro: "Todas as lojas" primeiro, depois cada loja, com ícone e o número de pendências.
export function lojaTabs(lojas, sel, contar, action = 'loja') {
  const ops = [['Todos', 'Todas as lojas']].concat(lojas.map((l) => [l, l]));
  return `<div class="lojas" role="group" aria-label="Filtrar por loja">${ops.map(([v, l]) => { const n = contar ? contar(v) : 0; return `<button class="lj ${sel === v ? 'on' : ''}" data-a="${action}" data-v="${esc(v)}" aria-pressed="${sel === v}">${icon(v === 'Todos' ? 'grid' : 'store', 15)}<span>${esc(l)}</span>${contar ? (n ? `<em title="${n} pendente${n > 1 ? 's' : ''}">${n}</em>` : `<i class="lj-ok" title="Tudo em dia">${icon('check', 12, 'stroke-width="3"')}</i>`) : ''}</button>`; }).join('')}</div>`;
}
// Escolha de loja num formulário (uma loja)
export const lojaEscolha = (lojas, sel, action = 'loja') => `<div class="lojas lojas-f" role="group" aria-label="Loja">${lojas.map((l) => `<button type="button" class="lj ${sel === l ? 'on' : ''}" data-a="${action}" data-v="${esc(l)}" aria-pressed="${sel === l}">${icon('store', 15)}<span>${esc(l)}</span></button>`).join('')}</div>`;

export const legendPrio = () => `<div class="legend">${Object.values(PRIO).map((p) => `<span>${dot(p.color)}${p.name}</span>`).join('')}</div>`;

// Deslizar o dedo para os lados (celular): fn(1) = próximo (deslizou para a esquerda), fn(-1) = anterior.
// Vale para qualquer elemento que combine com o seletor, mesmo os redesenhados depois.
export function aoDeslizar(seletor, fn) {
  let x0 = 0, y0 = 0, alvo = null, t0 = 0;
  document.addEventListener('touchstart', (e) => { alvo = e.target.closest(seletor); if (!alvo || e.touches.length > 1) { alvo = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!alvo) return;
    const el = alvo; alvo = null;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - t0 < 700) fn(dx < 0 ? 1 : -1, el);
  }, { passive: true });
}
// Celular: segurar o dedo numa linha abre o mesmo menu do botão direito (as Notas têm o seu próprio)
(() => {
  let tm = null, x0 = 0, y0 = 0, engolir = false;
  const cancelar = () => { clearTimeout(tm); tm = null; };
  document.addEventListener('touchstart', (e) => {
    cancelar();
    if (e.touches.length > 1) return;
    const alvo = e.target;
    if (!alvo.closest || !alvo.closest('#main') || alvo.closest('input, textarea, select, [contenteditable="true"], .nn, #sheet')) return;
    if (!alvo.closest('.tl:not(.tl-add), .item, .fim-it')) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    tm = setTimeout(() => {
      tm = null;
      const itens = menuDe(alvo);
      if (itens && itens.length) { engolir = true; abrirMenu(x0, y0, itens); if (navigator.vibrate) navigator.vibrate(10); }
    }, 550);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => { if (tm && Math.hypot(e.touches[0].clientX - x0, e.touches[0].clientY - y0) > 10) cancelar(); }, { passive: true });
  document.addEventListener('touchend', (e) => { cancelar(); if (engolir) { engolir = false; e.preventDefault(); } }, { passive: false });
})();
