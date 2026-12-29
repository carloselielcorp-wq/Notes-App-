import { load, get, onChange, update, salvandoQuieto } from './store.js';
import { initPasta, aoMudarPasta, statusPasta } from './pasta.js';
import { prepararComputador, iniciarComputador, aoMudarComputador, statusComputador, foiAtualizado } from './computador.js';
import { setRefresh, setScreen, setDrawer, setChrome, openDrawer, closeDrawer, installEvents, renderSheet, openSheet, closeSheet, icon, toast, sheetOpen, temEspera } from './ui.js';
import { initBusca, abrirBusca } from './busca.js';
import { initJanela } from './janela.js';
import { avisoFeito, avisoAmanha } from './avisos.js';
import { iniciarNuvem, aoMudarNuvem, nuvemAtiva, statusNuvem } from './nuvem.js';
import { fbPending, peoplePending, dayAlerts, yesterdaySummary, maintLate, extPendentes, docsPendentes } from './logic.js';
import { today, longDate, esc } from './util.js';
import { PRIO } from './ai.js';

import * as inicio from './screens/inicio.js';
import * as todo from './screens/todo.js';
import * as notas from './screens/notas.js';
import * as dia from './screens/dia.js';
import * as compras from './screens/compras.js';
import * as agendaX from './screens/agenda.js';
import * as agenda from './screens/agenda.js';
import * as tarefas from './screens/tarefas.js';
import * as pessoas from './screens/pessoas.js';
import * as manut from './screens/manutencao.js';
import * as docs from './screens/documentos.js';
import * as semanas from './screens/semanas.js';
import * as atas from './screens/atas.js';
import * as checklist from './screens/checklist.js';
import * as folgas from './screens/folgas.js';
import * as cronograma from './screens/cronograma.js';
import * as painelRk from './screens/painel.js';
import * as avisosTela from './screens/avisos.js';
import * as perfil from './screens/perfil.js';
import * as prioridades from './screens/prioridades.js';
import * as emissoes from './screens/emissoes.js';
import * as rotinas from './screens/rotinas.js';

const ROUTES = {
  inicio: dia.render, // a tela inicial é o Meu dia
  painel: painelRk.render, // ranking de 0 a 100 da semana / mês
  avisos: avisosTela.render,
  perfil: perfil.render,
  prioridades: prioridades.render,
  emissoes: emissoes.render,
  rotinas: rotinas.render,
  todo: todo.render,
  notas: notas.render,
  dia: dia.render,
  compras: compras.render,
  extras: () => agendaX.renderExtras(),
  agenda: agenda.render,
  tarefas: tarefas.render,
  pessoas: () => pessoas.render(),
  // endereços antigos: abrem Pessoas já na parte certa
  passaporte: () => pessoas.render('pass'),
  ape: () => pessoas.render('ape'),
  feedbacks: () => pessoas.render('fb'),
  manutencao: manut.render,
  documentos: docs.render,
  semanas: semanas.render,
  atas: atas.render,
  checklist: checklist.render,
  folgas: folgas.render,
  cronograma: cronograma.render
};

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, ...rest] = h.split('/');
  return { name: ROUTES[name] ? name : 'inicio', params: rest.map(decodeURIComponent) };
}

const WIDE = ['agenda', 'notas'];
let lastRoute = '';
function render() {
  const r = route();
  const key = r.name + '/' + r.params.join('/');
  const out = ROUTES[r.name](r.params);
  document.body.classList.remove('evo-bg');
  document.body.classList.toggle('wide', WIDE.includes(r.name));
  renderRail(r.name);
  renderTopRight();
  document.getElementById('tb-titulo').textContent = (r.name === 'perfil' ? perfil.nomeMenu() : '') || TITULO[r.name] || TITULO[PESSOAS.includes(r.name) ? 'pessoas' : 'inicio'] || '';
  setScreen(out.html, { ...out.on, openMenu: () => { renderDrawer(); openDrawer(); } });
  if (key !== lastRoute) { window.scrollTo(0, 0); lastRoute = key; if (out.after) out.after(); }
  renderSheet();
}

// Cor do ícone de cada tela na lista
const COR = { inicio: '#E8A317', rotinas: '#2DA04E', painel: '#6440E8', agenda: '#2F6BFF', todo: '#F97316', compras: '#2F8A4E', extras: '#0EA5A4', notas: '#0284C7', semanas: '#0EA5A4', pessoas: '#EC4899', manutencao: '#F59E0B', documentos: '#6366F1', checklist: '#0D9488', folgas: '#E11D48', atas: '#7C3AED', cronograma: '#0891B2', avisos: '#EF4444', perfil: '#64748B', prioridades: '#4F8BF0', emissoes: '#0F9D8F' };
const PESSOAS = ['pessoas', 'passaporte', 'ape', 'feedbacks'];
// Nome da tela no topo (celular)
const TITULO = { inicio: 'Início', rotinas: 'Rotinas', dia: 'Início', painel: 'Painel', agenda: 'Agenda', extras: 'Extras', todo: 'To Do', compras: 'Compras', notas: 'Notas', atas: 'Atas', pessoas: 'Pessoas', folgas: 'Folgas', semanas: 'Semanas', manutencao: 'Manutenção', checklist: 'Checklist', documentos: 'Documentos', tarefas: 'Configurações', cronograma: 'Cronograma', avisos: 'Avisos', perfil: 'Perfil', prioridades: 'Prioridades', emissoes: 'Emissões de notas' };
// Navegação em lista (barra lateral no computador, menu ☰ no celular)
// Itens do menu: [ícone, nome, contador]. "#Nome" é um título de seção.
// A ordem é sua: clique e arraste os itens (fica salva em settings.ordemMenu).
// (Extras e Indicadores saíram do menu a pedido; as telas e os dados continuam no app.)
const MENU_PADRAO = ['inicio', 'rotinas', 'prioridades', 'cronograma', 'painel', 'avisos', 'agenda', 'todo', 'compras', 'emissoes', 'notas', 'atas', 'pessoas', 'folgas', 'semanas', '#Operação', 'manutencao', 'checklist', 'documentos'];
function ordemMenu() {
  const salva = ((get().settings || {}).ordemMenu || []).filter((k) => MENU_PADRAO.includes(k));
  // itens novos entram logo depois do item que vem antes deles na ordem padrão
  const out = salva.slice();
  MENU_PADRAO.forEach((k, i) => { if (out.includes(k)) return; const antes = MENU_PADRAO.slice(0, i).reverse().find((x) => out.includes(x)); out.splice(antes ? out.indexOf(antes) + 1 : 0, 0, k); });
  return out;
}
// perfil (com o nome do usuário) no topo do menu, logo abaixo do nome do app
const perfilItem = () => { const cg = get().user.cargo; return `<div class="sb-perfil-id"><b>${esc(perfil.nomeMenu())}</b>${cg ? `<small>${esc(cg)}</small>` : ""}</div>`; };
function navHTML(r, gaveta) {
  const n = (v, warn) => (v ? `<span class="sb-n ${warn ? 'warn' : ''}">${v > 99 ? '99+' : v}</span>` : '');
  const it = (name, ic, label, right = '', arrasta = true) => `<a class="sb-item ${r === name || (name === 'pessoas' && PESSOAS.includes(r)) || (name === 'inicio' && r === 'dia') ? 'on' : ''}" href="#/${name}" data-a="nav" ${arrasta ? `data-menu="${name}"` : ''} draggable="false" style="--ic:${COR[name] || 'var(--dim)'}" ${r === name ? 'aria-current="page"' : ''}>${icon(ic, 16)}<span class="grow">${label}</span>${right}</a>`;
  const late = get().todos.filter((t) => !t.done && t.date && t.date < today()).length;
  const pend = get().todos.filter((t) => !t.done).length;
  const MENU = {
    inicio: ['home', 'Início', () => n(dia.pendentesHoje())],
    rotinas: ['checklist', 'Rotinas'],
    painel: ['grid', 'Painel'],
    agenda: ['cal', 'Agenda'],
    extras: ['clock', 'Extras', () => n(agendaX.extrasAPagar(), true)],
    todo: ['todo', 'To Do', () => (late ? n(late, true) : n(pend))],
    compras: ['cart', 'Compras', () => { const a = compras.comprasAbertas(); return n(a.length, a.some((c) => c.urg)); }],
    notas: ['note', 'Notas', () => n(get().notes.filter((x) => !x.apagada).length)],
    pessoas: ['users', 'Pessoas', () => n(peoplePending(['pass', 'ape35', 'ape85']) + fbPending())],
    semanas: ['week', 'Semanas'],
    manutencao: ['wrench', 'Manutenção', () => n(maintLate(), true)],
    documentos: ['doc', 'Documentos', () => n(docsPendentes() + extPendentes(), true)],
    atas: ['clip', 'Atas'],
    checklist: ['checklist', 'Checklist', () => n(checklist.checklistsAbertos())],
    folgas: ['sun', 'Folgas', () => n(folgas.pedidosPendentes())],
    cronograma: ['list', 'Cronograma'],
    avisos: ['bell', 'Avisos', () => n(avisosTela.avisosHoje(), true)],
    emissoes: ['receipt', 'Emissões de notas', () => n(emissoes.emissoesPendentes(), true)],
    prioridades: ['flag', 'Prioridades']
  };
  const linhas = ordemMenu().map((k) => {
    if (k.startsWith('#')) return `<div class="sb-sec" data-menu="${k}">${k.slice(1)}</div>`;
    const [ic, label, cont] = MENU[k];
    return it(k, ic, label, cont ? cont() : '');
  }).join('');
  return `
    <a class="sb-head" href="#/inicio" data-a="nav"><img src="icons/icon-192.png" alt=""><span>Notes App</span></a>
    <div class="sb-perfil-w">${perfilItem(r)}</div>
    <button class="sb-busca" data-a="buscar">${icon('search', 16)}<span class="grow">Pesquisar</span>${gaveta ? '' : '<kbd>Ctrl K</kbd>'}</button>
    <div class="sb-scroll" title="">${linhas}</div>
    ${gaveta ? '<div class="sb-dica">Segure um item e arraste para mudar a ordem</div>' : ''}
    <div class="sb-foot">${it('tarefas', 'gear', 'Configurações', '', false)}</div>`;
}

// Arrastar os itens do menu para mudar a ordem.
// Mouse: começa ao mover uns pixels. Dedo: segure o item (~0,4 s) e arraste; um toque normal abre a tela e
// deslizar sem segurar rola o menu. O item acompanha o dedo e os outros abrem espaço com animação.
let menuArr = null, menuArrastou = false;
function posicionarArr(a) {
  a.el.style.transform = '';
  const r = a.el.getBoundingClientRect();
  a.el.style.transform = `translateY(${a.y - a.dy - r.top}px) scale(1.03)`;
}
function reordenarArr(a) {
  const { el, lista } = a;
  const irmaos = [...lista.children].filter((b) => b !== el);
  const antesDe = irmaos.find((b) => { const q = b.getBoundingClientRect(); return a.y < q.top + q.height / 2; });
  const mudou = antesDe ? el.nextElementSibling !== antesDe : lista.lastElementChild !== el;
  if (mudou) {
    const antes = new Map(irmaos.map((b) => [b, b.getBoundingClientRect().top]));
    if (antesDe) lista.insertBefore(el, antesDe); else lista.appendChild(el);
    irmaos.forEach((b) => {
      const d = antes.get(b) - b.getBoundingClientRect().top;
      if (!d) return;
      b.style.transition = 'none'; b.style.transform = `translateY(${d}px)`;
      requestAnimationFrame(() => { b.style.transition = 'transform .18s ease'; b.style.transform = ''; });
    });
  }
  posicionarArr(a);
}
function comecarArr(a) {
  a.ativo = true;
  a.dy = a.y0 - a.el.getBoundingClientRect().top;
  a.el.classList.add('sb-arrastando');
  document.body.classList.add('arrastando-bloco');
  try { a.el.setPointerCapture(a.id); } catch (err) { /* ok */ }
  if (navigator.vibrate) navigator.vibrate(12);
  posicionarArr(a);
  // perto da borda de cima/baixo, o menu rola sozinho
  const rolar = () => {
    if (menuArr !== a) return;
    const q = a.rolagem.getBoundingClientRect();
    const v = a.y < q.top + 56 ? -7 : a.y > q.bottom - 56 ? 7 : 0;
    if (v) { a.rolagem.scrollTop += v; reordenarArr(a); }
    a.raf = requestAnimationFrame(rolar);
  };
  a.raf = requestAnimationFrame(rolar);
}
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const el = e.target.closest('.sb-scroll > [data-menu]');
  if (!el) return;
  const toque = e.pointerType !== 'mouse';
  const painel = el.closest('#drawer-panel');
  menuArr = { el, lista: el.parentElement, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, ativo: false, id: e.pointerId, toque, rolagem: painel || el.parentElement };
  if (toque) { const a = menuArr; a.timer = setTimeout(() => { if (menuArr === a && !a.ativo) comecarArr(a); }, 380); }
});
document.addEventListener('pointermove', (e) => {
  const a = menuArr;
  if (!a || e.pointerId !== a.id) return;
  a.x = e.clientX; a.y = e.clientY;
  if (!a.ativo) {
    const m = Math.abs(a.y - a.y0) + Math.abs(a.x - a.x0);
    if (a.toque) { if (m > 8) { clearTimeout(a.timer); menuArr = null; } return; } // o dedo andou antes de segurar: é rolagem
    if (m < 6) return;
    comecarArr(a);
  }
  e.preventDefault();
  reordenarArr(a);
});
// enquanto arrasta com o dedo, a tela não rola
document.addEventListener('touchmove', (e) => { if (menuArr && menuArr.ativo) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (menuArr && menuArr.toque) e.preventDefault(); });
const soltarMenu = (e) => {
  const a = menuArr;
  if (!a) return;
  menuArr = null;
  clearTimeout(a.timer);
  if (!a.ativo) return;
  cancelAnimationFrame(a.raf);
  menuArrastou = true;
  const { el, lista } = a;
  el.style.transition = 'transform .15s ease'; el.style.transform = '';
  setTimeout(() => { el.style.transition = ''; el.classList.remove('sb-arrastando'); }, 160);
  document.body.classList.remove('arrastando-bloco');
  const nova = [...lista.children].map((b) => b.dataset.menu).filter(Boolean);
  update((st) => { st.settings.ordemMenu = nova; });
  setTimeout(() => { menuArrastou = false; }, 400);
};
document.addEventListener('pointerup', soltarMenu);
document.addEventListener('pointercancel', soltarMenu);
// depois de arrastar, o clique que o navegador dispara ao soltar não abre a tela
document.addEventListener('click', (e) => { if (menuArrastou && e.target.closest('.sb-scroll')) { e.preventDefault(); e.stopPropagation(); menuArrastou = false; } }, true);
function renderRail(r) { document.getElementById('rail').innerHTML = navHTML(r); }

// Tema claro/escuro (fica guardado neste aparelho)
const temaAtual = () => document.documentElement.dataset.theme || 'light';
function trocarTema() {
  const t = temaAtual() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('mr-tema', t); } catch (e) { /* ok */ }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#161617' : '#E8E8ED');
  renderTopRight();
}

// Lado direito do topo: tema e avisos
function renderTopRight() {
  const al = dayAlerts().length;
  const dark = temaAtual() === 'dark';
  const nst = statusNuvem();
  const nuvemBtn = nuvemAtiva() ? `<a class="tb-btn tb-nuvem ${nst.estado}" href="#/tarefas" title="${nst.estado === 'ok' ? 'Sincronizado na nuvem' + (nst.ultimo ? ' às ' + nst.ultimo : '') : nst.estado === 'offline' ? 'Sem internet: sobe quando voltar' : nst.estado === 'erro' ? nst.erro : 'Conectando à nuvem'}" aria-label="Nuvem">${icon('cloud', 18)}</a>` : '';
  document.getElementById('tb-right').innerHTML = `
    ${nuvemBtn}
    <button class="tb-btn" data-a="tema" title="${dark ? 'Tema claro' : 'Tema escuro'}" aria-label="${dark ? 'Tema claro' : 'Tema escuro'}">${icon(dark ? 'sun' : 'moon', 18)}</button>
    <button class="tb-btn" data-a="alerts" title="Avisos" aria-label="Avisos">${icon('bell', 18)}${al ? `<span class="badge">${al}</span>` : ''}</button>`;
}

// Uma linha de aviso; os que você marcou têm "Feito" e "Amanhã de novo" e levam para onde foram marcados
const linhaAlerta = (a) => `<div class="item ${a.aviso ? 'av-marcado' : ''}"><span class="dot" style="background:${PRIO[a.level].color}"></span><div class="main" ${a.aviso && a.rota ? `data-a="avIr" data-r="${esc(a.rota)}" style="cursor:pointer"` : ''}><div class="ttl">${esc(a.title)}</div><div class="meta">${esc(a.sub)}</div></div>${a.aviso ? `<button class="pill" data-a="avAmanha" data-id="${a.aviso}" title="Mostrar de novo amanhã">Amanhã</button><button class="pill" data-a="avFeito" data-id="${a.aviso}">${icon('check', 13)} Feito</button>` : ''}</div>`;
const acoesAlerta = { avFeito: (d) => { avisoFeito(d.id); renderSheet(); }, avAmanha: (d) => { avisoAmanha(d.id); renderSheet(); toast('Volta amanhã'); }, avIr: (d) => { closeSheet(); location.hash = d.r; } };
function showAlerts() {
  openSheet(() => {
    const list = dayAlerts();
    return {
      html: `<div class="sheet-t">Avisos</div>${list.length ? list.map(linhaAlerta).join('') : '<div class="empty">Nenhum aviso agora.</div>'}
        <div class="actions"><button class="btn" data-a="close">Fechar</button></div>`,
      on: { close: () => closeSheet(), ...acoesAlerta }
    };
  });
}

function renderDrawer() {
  // no menu do celular, tocar num item fecha o menu (mesmo se for a tela atual)
  setDrawer(navHTML(route().name, true), { nav: (d, el) => { closeDrawer(); location.hash = el.getAttribute('href'); }, buscar: () => { closeDrawer(); abrirBusca(); } });
}

function avisos() {
  const s = get();
  if (s.settings.lastAviso === today() || s.settings.semAvisoAoAbrir) return;
  const list = dayAlerts();
  const y = yesterdaySummary();
  update((st) => { st.settings.lastAviso = today(); });
  if (!list.length && !y.tot) return;
  openSheet(() => ({
    html: `<div class="sheet-t">Avisos do dia</div>
      <div class="small mb8">${longDate(today())}${y.tot ? ` · ontem você fez ${y.done} de ${y.tot} diárias` : ''}</div>
      ${dayAlerts().length ? dayAlerts().map(linhaAlerta).join('') : '<div class="empty">Nada importante vencendo. Bom dia!</div>'}
      <div class="actions"><button class="btn primary" data-a="ok">Entendi</button></div>`,
    on: { ok: () => closeSheet(), ...acoesAlerta }
  }));
}

async function boot() {
  const pc = await prepararComputador();
  load();
  compras.gerarRecorrentes(); // compras recorrentes que venceram entram em A comprar
  installEvents();
  initJanela();
  setChrome({ openMenu: () => { renderDrawer(); openDrawer(); }, alerts: showAlerts, tema: trocarTema, buscar: () => abrirBusca() });
  initBusca();

  setRefresh(render);
  // sem zoom de pinça no celular (o iPhone ignora user-scalable=no): comporta-se como app
  if (matchMedia('(pointer: coarse)').matches) ['gesturestart', 'gesturechange'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));
  onChange(() => { if (!salvandoQuieto()) render(); });
  iniciarNuvem(); // computador e celular com os mesmos dados (se a nuvem estiver ligada)
  let avisouRelogar = false;
  aoMudarNuvem(() => {
    if (location.hash.startsWith('#/tarefas')) render(); else renderTopRight();
    // sessão da nuvem expirou: avisa uma vez, em qualquer tela
    if (statusNuvem().relogar && !avisouRelogar) { avisouRelogar = true; toast('A nuvem desconectou neste aparelho. Vá em Configurações › App e digite sua senha.'); }
    if (!statusNuvem().relogar) avisouRelogar = false;
  });
  if (pc) {
    document.documentElement.classList.add('modo-pc');
    iniciarComputador();
    aoMudarComputador(() => { render(); if (statusComputador().falhou) toast('Não consegui salvar na pasta dados. Feche e abra o app pelo atalho.'); });
  } else {
    aoMudarPasta(() => render());
    initPasta().then(() => { if (statusPasta().estado === 'pendente') toast('Pasta de dados desconectada. Reative em Configurações › App.'); });
  }
  window.addEventListener('hashchange', () => { closeDrawer(); closeSheet(); render(); });
  render();
  avisos();
  // ao voltar para o app num novo dia, mostra os avisos de novo
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { compras.gerarRecorrentes(); render(); avisos(); } });
  setInterval(() => compras.gerarRecorrentes(), 30 * 60 * 1000); // e de meia em meia hora, com o app aberto
  // virou o dia com o app aberto: redesenha (o que ficou em branco ontem vira X), sem atrapalhar quem está digitando
  let diaTela = today();
  setInterval(() => {
    const a = document.activeElement;
    if (today() === diaTela || sheetOpen() || temEspera() || (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))) return;
    diaTela = today(); render();
  }, 60 * 1000);
  if (pc) {
    // No app do computador os arquivos vêm sempre da pasta: sem cache offline, atualização na hora.
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    if (foiAtualizado()) toast('App atualizado');
  } else if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // versão nova instalada: recarrega sozinho, assim que não houver nada aberto ou sendo digitado
    let primeira = !navigator.serviceWorker.controller; // na 1ª abertura não há o que trocar
    const ocupado = () => { const a = document.activeElement; return sheetOpen() || temEspera() || document.querySelector('#assinar, #relatorio') || (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))); };
    const aplicar = () => { if (ocupado()) setTimeout(aplicar, 1500); else location.reload(); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (primeira) { primeira = false; return; } aplicar(); });
    navigator.serviceWorker.register('sw.js').then((reg) => {
      // o iPhone deixa o app aberto por dias: ao voltar para ele, procura versão nova
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }
}

boot();
