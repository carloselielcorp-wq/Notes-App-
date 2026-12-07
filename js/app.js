import { load, get, onChange, update, salvandoQuieto } from './store.js';
import { initPasta, aoMudarPasta, statusPasta } from './pasta.js';
import { prepararComputador, iniciarComputador, aoMudarComputador, statusComputador, foiAtualizado } from './computador.js';
import { setRefresh, setScreen, setDrawer, setChrome, openDrawer, closeDrawer, installEvents, renderSheet, openSheet, closeSheet, icon, toast } from './ui.js';
import { initBusca } from './busca.js';
import { initBalao } from './balao.js';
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
import * as inds from './screens/indicadores.js';
import * as docs from './screens/documentos.js';
import * as semanas from './screens/semanas.js';
import * as ia from './screens/assistente.js';
import * as atas from './screens/atas.js';
import * as checklist from './screens/checklist.js';
import * as folgas from './screens/folgas.js';

const ROUTES = {
  inicio: dia.render, // a tela inicial é o Meu dia
  painel: inicio.render, // o painel antigo (indicadores, To Do e recorrentes)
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
  indicadores: inds.render,
  documentos: docs.render,
  semanas: semanas.render,
  assistente: ia.render,
  atas: atas.render,
  checklist: checklist.render,
  folgas: folgas.render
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
  setScreen(out.html, { ...out.on, openMenu: () => { renderDrawer(); openDrawer(); } });
  if (key !== lastRoute) { window.scrollTo(0, 0); lastRoute = key; if (out.after) out.after(); }
  renderSheet();
}

// Cor do ícone de cada tela na lista
const COR = { inicio: '#E8A317', painel: '#6440E8', agenda: '#2F6BFF', todo: '#F97316', compras: '#2F8A4E', extras: '#0EA5A4', notas: '#0284C7', semanas: '#0EA5A4', assistente: '#A855F7', pessoas: '#EC4899', indicadores: '#16A34A', manutencao: '#F59E0B', documentos: '#6366F1', checklist: '#0D9488', folgas: '#E11D48', atas: '#7C3AED' };
const PESSOAS = ['pessoas', 'passaporte', 'ape', 'feedbacks'];
// Navegação em lista (barra lateral no computador, menu ☰ no celular)
// Itens do menu: [ícone, nome, contador]. "#Nome" é um título de seção.
// A ordem é sua: clique e arraste os itens (fica salva em settings.ordemMenu).
const MENU_PADRAO = ['inicio', 'painel', 'agenda', 'extras', 'todo', 'compras', 'notas', 'atas', 'pessoas', 'folgas', 'semanas', 'assistente', '#Operação', 'indicadores', 'manutencao', 'checklist', 'documentos'];
function ordemMenu() {
  const salva = ((get().settings || {}).ordemMenu || []).filter((k) => MENU_PADRAO.includes(k));
  // itens novos entram logo depois do item que vem antes deles na ordem padrão
  const out = salva.slice();
  MENU_PADRAO.forEach((k, i) => { if (out.includes(k)) return; const antes = MENU_PADRAO.slice(0, i).reverse().find((x) => out.includes(x)); out.splice(antes ? out.indexOf(antes) + 1 : 0, 0, k); });
  return out;
}
function navHTML(r) {
  const n = (v, warn) => (v ? `<span class="sb-n ${warn ? 'warn' : ''}">${v > 99 ? '99+' : v}</span>` : '');
  const it = (name, ic, label, right = '', arrasta = true) => `<a class="sb-item ${r === name || (name === 'pessoas' && PESSOAS.includes(r)) || (name === 'inicio' && r === 'dia') ? 'on' : ''}" href="#/${name}" data-a="nav" ${arrasta ? `data-menu="${name}"` : ''} draggable="false" style="--ic:${COR[name] || 'var(--dim)'}" ${r === name ? 'aria-current="page"' : ''}>${icon(ic, 16)}<span class="grow">${label}</span>${right}</a>`;
  const late = get().todos.filter((t) => !t.done && t.date && t.date < today()).length;
  const pend = get().todos.filter((t) => !t.done).length;
  const MENU = {
    inicio: ['home', 'Início', () => n(dia.pendentesHoje())],
    painel: ['grid', 'Painel'],
    agenda: ['cal', 'Agenda'],
    extras: ['clock', 'Extras', () => n(agendaX.extrasAPagar(), true)],
    todo: ['todo', 'To Do', () => (late ? n(late, true) : n(pend))],
    compras: ['cart', 'Compras', () => { const a = compras.comprasAbertas(); return n(a.length, a.some((c) => c.urg)); }],
    notas: ['note', 'Notas', () => n(get().notes.length)],
    pessoas: ['users', 'Pessoas', () => n(peoplePending(['pass', 'ape35', 'ape85']) + fbPending())],
    semanas: ['week', 'Semanas'],
    assistente: ['spark', 'Assistente'],
    indicadores: ['chart', 'Indicadores'],
    manutencao: ['wrench', 'Manutenção', () => n(maintLate(), true)],
    documentos: ['doc', 'Documentos', () => n(docsPendentes() + extPendentes(), true)],
    atas: ['clip', 'Atas', () => n(atas.perguntasAbertas())],
    checklist: ['checklist', 'Checklist', () => n(checklist.checklistsAbertos())],
    folgas: ['sun', 'Folgas', () => n(folgas.pedidosPendentes())]
  };
  const linhas = ordemMenu().map((k) => {
    if (k.startsWith('#')) return `<div class="sb-sec" data-menu="${k}">${k.slice(1)}</div>`;
    const [ic, label, cont] = MENU[k];
    return it(k, ic, label, cont ? cont() : '');
  }).join('');
  return `
    <a class="sb-head" href="#/inicio" data-a="nav"><img src="icons/icon-192.png" alt=""><span>Notes App</span></a>
    <div class="sb-scroll" title="">${linhas}</div>
    <div class="sb-foot">${it('tarefas', 'gear', 'Configurações', '', false)}</div>`;
}

// Clicar e arrastar os itens do menu (só começa depois de mover uns pixels; clique normal continua abrindo a tela)
let menuArr = null, menuArrastou = false;
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const el = e.target.closest('.sb-scroll > [data-menu]');
  if (!el) return;
  menuArr = { el, lista: el.parentElement, x0: e.clientX, y0: e.clientY, ativo: false, id: e.pointerId };
});
document.addEventListener('pointermove', (e) => {
  if (!menuArr) return;
  if (!menuArr.ativo) {
    if (Math.abs(e.clientY - menuArr.y0) + Math.abs(e.clientX - menuArr.x0) < 6) return;
    menuArr.ativo = true;
    menuArr.el.classList.add('sb-arrastando');
    document.body.classList.add('arrastando-bloco');
    try { menuArr.el.setPointerCapture(menuArr.id); } catch (err) { /* ok */ }
  }
  e.preventDefault();
  const { el, lista } = menuArr;
  const irmaos = [...lista.children].filter((b) => b !== el);
  const antesDe = irmaos.find((b) => { const q = b.getBoundingClientRect(); return e.clientY < q.top + q.height / 2; });
  if (antesDe) { if (el.nextElementSibling !== antesDe) lista.insertBefore(el, antesDe); }
  else if (lista.lastElementChild !== el) lista.appendChild(el);
});
const soltarMenu = (e) => {
  if (!menuArr) return;
  const { el, lista, ativo } = menuArr;
  menuArr = null;
  if (!ativo) return;
  menuArrastou = e.type === 'pointerup';
  el.classList.remove('sb-arrastando');
  document.body.classList.remove('arrastando-bloco');
  const nova = [...lista.children].map((b) => b.dataset.menu).filter(Boolean);
  update((st) => { st.settings.ordemMenu = nova; });
  setTimeout(() => { menuArrastou = false; }, 300);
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

function showAlerts() {
  openSheet(() => {
    const list = dayAlerts();
    return {
      html: `<div class="sheet-t">Avisos</div>${list.length ? list.map((a) => `<div class="item"><span class="dot" style="background:${PRIO[a.level].color}"></span><div class="main"><div class="ttl">${esc(a.title)}</div><div class="meta">${esc(a.sub)}</div></div></div>`).join('') : '<div class="empty">Nenhum aviso agora.</div>'}
        <div class="actions"><button class="btn" data-a="close">Fechar</button></div>`,
      on: { close: () => closeSheet() }
    };
  });
}

function renderDrawer() {
  // no menu do celular, tocar num item fecha o menu (mesmo se for a tela atual)
  setDrawer(navHTML(route().name), { nav: (d, el) => { closeDrawer(); location.hash = el.getAttribute('href'); } });
}

function avisos() {
  const s = get();
  if (s.settings.lastAviso === today()) return;
  const list = dayAlerts();
  const y = yesterdaySummary();
  update((st) => { st.settings.lastAviso = today(); });
  if (!list.length && !y.tot) return;
  openSheet(() => ({
    html: `<div class="sheet-t">Avisos do dia</div>
      <div class="small mb8">${longDate(today())}${y.tot ? ` · ontem você fez ${y.done} de ${y.tot} diárias` : ''}</div>
      ${list.length ? list.map((a) => `<div class="item"><span class="dot" style="background:${PRIO[a.level].color}"></span><div class="main"><div class="ttl">${esc(a.title)}</div><div class="meta">${esc(a.sub)}</div></div></div>`).join('') : '<div class="empty">Nada importante vencendo. Bom dia!</div>'}
      <div class="actions"><button class="btn primary" data-a="ok">Entendi</button></div>`,
    on: { ok: () => closeSheet() }
  }));
}

async function boot() {
  const pc = await prepararComputador();
  load();
  compras.gerarRecorrentes(); // compras recorrentes que venceram entram em A comprar
  installEvents();
  setChrome({ openMenu: () => { renderDrawer(); openDrawer(); }, alerts: showAlerts, tema: trocarTema });
  initBusca();
  initBalao();
  setRefresh(render);
  // sem zoom de pinça no celular (o iPhone ignora user-scalable=no): comporta-se como app
  if (matchMedia('(pointer: coarse)').matches) ['gesturestart', 'gesturechange'].forEach((ev) => document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));
  onChange(() => { if (!salvandoQuieto()) render(); });
  iniciarNuvem(); // computador e celular com os mesmos dados (se a nuvem estiver ligada)
  aoMudarNuvem(() => { if (location.hash.startsWith('#/tarefas')) render(); else renderTopRight(); });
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
  if (pc) {
    // No app do computador os arquivos vêm sempre da pasta: sem cache offline, atualização na hora.
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    if (foiAtualizado()) toast('App atualizado');
  } else if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw && nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Nova versão instalada. Feche e abra o app para usar.'); });
      });
    }).catch(() => {});
  }
}

boot();
