// Modo computador: quando o app é aberto pelo atalho "Notes App" (servidor local),
// os dados são gravados direto em dados/minha-rotina-dados.json, sem pedir autorização.
// No GitHub Pages ou no celular este módulo fica desligado e nada muda.
import { KEY, exportJSON, onChange } from './store.js';
import { temEspera } from './ui.js';

const H = { 'X-Minha-Rotina': '1' };
let ativo = false;
let falhou = false;
let timer = null;
const ouvintes = new Set();
export const aoMudarComputador = (f) => ouvintes.add(f);
const avisar = () => ouvintes.forEach((f) => f());

export const modoComputador = () => ativo;
export const statusComputador = () => ({ ativo, falhou });

async function ping() {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 1200);
  try { return (await fetch('api/ping', { headers: H, cache: 'no-store', signal: ctl.signal })).ok; } catch (e) { return false; } finally { clearTimeout(t); }
}

const quando = (txt) => { try { return JSON.parse(txt).updatedAt || 0; } catch (e) { return -1; } };

// Roda ANTES de load(): deixa no navegador a cópia mais nova (a do arquivo ou a local).
export async function prepararComputador() {
  if (location.protocol === 'file:' || !(await ping())) return false;
  ativo = true;
  try {
    const r = await fetch('api/dados', { headers: H, cache: 'no-store' });
    if (r.ok) {
      const arq = await r.text();
      const local = localStorage.getItem(KEY);
      if (quando(arq) >= 0 && (!local || quando(arq) >= quando(local))) localStorage.setItem(KEY, arq);
    }
  } catch (e) { console.error('Falha ao ler dados do computador', e); }
  return true;
}

async function enviar() {
  clearTimeout(timer);
  const antes = falhou;
  try {
    const r = await fetch('api/dados', { method: 'PUT', headers: { ...H, 'Content-Type': 'application/json' }, body: exportJSON() });
    falhou = !r.ok;
  } catch (e) { falhou = true; }
  if (falhou !== antes) avisar();
}

// Roda DEPOIS de load(): grava a cada alteração e mantém o servidor acordado.
export function iniciarComputador() {
  if (!ativo) return;
  onChange(() => { clearTimeout(timer); timer = setTimeout(enviar, 500); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) enviar(); });
  setInterval(async () => { const ok = await ping(); if (ok && falhou) enviar(); else if (!ok && !falhou) { falhou = true; avisar(); } }, 60000);
  enviar();
  vigiarAtualizacoes();
  window.__mrFlush = () => enviar(); // o programa chama isto antes de fechar a janela
}

// Atualização imediata: quando algum arquivo do app muda na pasta, a janela recarrega sozinha.
// Se você estiver no meio de um formulário, espera você fechar antes de recarregar.
let versao = null, recarregar = false;
function ocupado() {
  const a = document.activeElement;
  const digitando = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value;
  return document.getElementById('sheet-wrap')?.classList.contains('open') || digitando || temEspera(); // espera o tempo de desfazer
}
async function aplicar() {
  if (ocupado()) { setTimeout(aplicar, 1500); return; }
  if (timer) await enviar();
  try { sessionStorage.setItem('mr-atualizado', '1'); } catch (e) { /* ok */ }
  location.reload();
}
function vigiarAtualizacoes() {
  const checar = async () => {
    if (recarregar || document.hidden) return;
    try {
      const r = await fetch('api/versao', { headers: H, cache: 'no-store' });
      if (!r.ok) return;
      const v = await r.text();
      if (versao === null) versao = v;
      else if (v !== versao) { recarregar = true; setTimeout(aplicar, 400); }
    } catch (e) { /* servidor fora: tenta de novo */ }
  };
  checar();
  setInterval(checar, 2000);
  document.addEventListener('visibilitychange', checar);
}
export function foiAtualizado() {
  try { const v = sessionStorage.getItem('mr-atualizado'); sessionStorage.removeItem('mr-atualizado'); return !!v; } catch (e) { return false; }
}
