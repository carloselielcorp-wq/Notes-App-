// Balão do assistente: botão flutuante em todas as telas que abre uma janelinha de conversa.
// Você faz o pedido sem sair da tela em que está trabalhando (a tela se atualiza na hora).
import { get, onChange } from './store.js';
import { icon } from './ui.js';
import { esc } from './util.js';
import { enviarPedido, desfazer, podeDesfazer, OLA, crescer } from './screens/assistente.js';

const SUGESTOES = ['O que tenho hoje?', 'Criar tarefa ligar para fornecedor amanhã às 10h', 'Reunião com gerentes sexta das 9h às 10h no Parnamirim', 'Ajuda'];
let raiz, aberto = false;
try { aberto = sessionStorage.getItem('mr-balao') === '1'; } catch (e) { /* ok */ }

const naTelaAssistente = () => location.hash.startsWith('#/assistente');

function mensagens() {
  const chat = get().chat;
  const lista = chat.length ? chat.slice(-30) : [{ id: 'ola', role: 'ai', text: OLA }];
  return lista.map((m) => `<div class="msg ${m.role === 'me' ? 'me' : 'ai'}">${esc(m.text)}${m.action && podeDesfazer(m.id) ? `<button class="undo" data-desfazer="${m.id}">Desfazer</button>` : ''}</div>`).join('')
    + (chat.length ? '' : `<div class="bl-sug">${SUGESTOES.map((s) => `<button data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>`);
}

function desenhar() {
  if (!raiz) return;
  raiz.hidden = naTelaAssistente();
  raiz.classList.toggle('aberto', aberto);
  const msgs = raiz.querySelector('.bl-msgs');
  if (aberto && msgs) { msgs.innerHTML = mensagens(); msgs.scrollTop = msgs.scrollHeight; }
}

function abrir(v) {
  aberto = v;
  try { sessionStorage.setItem('mr-balao', v ? '1' : '0'); } catch (e) { /* ok */ }
  desenhar();
  if (v) setTimeout(() => raiz.querySelector('#bl-in')?.focus(), 30);
}

function enviar() {
  const inp = raiz.querySelector('#bl-in');
  const txt = inp.value.trim();
  if (!txt) return;
  inp.value = '';
  crescer(inp);
  enviarPedido(txt); // a tela de trás se atualiza sozinha
  desenhar(); // de novo, agora com o botão Desfazer disponível
  inp.focus();
}

export function initBalao() {
  raiz = document.createElement('div');
  raiz.id = 'balao';
  raiz.innerHTML = `
    <section class="bl-painel" role="dialog" aria-label="Assistente">
      <header class="bl-top">${icon('spark', 18)}<b>Assistente</b><span class="grow"></span>
        <a class="ibtn" href="#/assistente" title="Abrir em tela cheia" aria-label="Abrir em tela cheia">${icon('next', 16)}</a>
        <button class="ibtn" data-bl="fechar" title="Fechar (Esc)" aria-label="Fechar">${icon('x', 18)}</button></header>
      <div class="bl-msgs" aria-live="polite"></div>
      <form class="bl-form"><textarea id="bl-in" rows="1" placeholder="Peça algo ou descreva um compromisso…" autocomplete="off" aria-label="Pedido para o assistente" maxlength="6000"></textarea><button type="submit" aria-label="Enviar">${icon('send', 18)}</button></form>
    </section>
    <button class="bl-btn" data-bl="alternar" title="Assistente" aria-label="Abrir assistente">${icon('spark', 24)}</button>`;
  document.body.appendChild(raiz);

  raiz.addEventListener('click', (e) => {
    const b = e.target.closest('[data-bl],[data-sug],[data-desfazer]');
    if (!b) return;
    if (b.dataset.bl === 'alternar') abrir(!aberto);
    else if (b.dataset.bl === 'fechar') abrir(false);
    else if (b.dataset.sug) { raiz.querySelector('#bl-in').value = b.dataset.sug; enviar(); }
    else if (b.dataset.desfazer) desfazer(b.dataset.desfazer);
  });
  raiz.querySelector('.bl-form').addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
  // Enter envia; Shift+Enter quebra a linha (para vários compromissos de uma vez)
  const inp = raiz.querySelector('#bl-in');
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); enviar(); } });
  inp.addEventListener('input', () => crescer(inp));
  raiz.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); abrir(false); } });
  // o atalho global Esc fecha janelas do app; aqui o balão fecha só se o foco estiver nele
  onChange(desenhar);
  window.addEventListener('hashchange', desenhar);
  desenhar();
}
