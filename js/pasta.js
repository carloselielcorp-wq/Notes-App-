// Pasta de dados no computador (Chrome ou Edge no PC).
// O app grava sozinho, a cada alteração, dentro da pasta "dados" que você escolher:
//   dados/minha-rotina-dados.json            → sempre a versão mais recente
//   dados/backups/minha-rotina-AAAA-MM-DD.json → uma cópia por dia (histórico)
// No celular o navegador não deixa gravar em pastas; lá continua valendo o Exportar/Importar.
import { exportJSON, importJSON, onChange } from './store.js';
import { today } from './util.js';

const ARQ = 'minha-rotina-dados.json';
const DB = 'minha-rotina-pasta';
const ST = 'h';

let dir = null;          // pasta conectada
let estado = 'off';      // 'off' | 'pendente' (precisa reautorizar) | 'ok' | 'erro'
let ultima = '';         // hora da última gravação
let timer = null;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f());
export const aoMudarPasta = (f) => ouvintes.add(f);

export const pastaSuportada = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window && window.isSecureContext;
export const statusPasta = () => ({ estado, nome: dir ? dir.name : '', ultima });

// ---- guardar a referência da pasta entre aberturas do app (IndexedDB) ----
function idb(modo, fn) {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onerror = () => falha(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction(ST, modo);
      const req = fn(tx.objectStore(ST));
      tx.oncomplete = () => ok(req && req.result);
      tx.onerror = () => falha(tx.error);
    };
  });
}
const lerHandle = () => idb('readonly', (s) => s.get('dir')).catch(() => null);
const guardarHandle = (h) => idb('readwrite', (s) => (h ? s.put(h, 'dir') : s.delete('dir'))).catch(() => {});

async function permitido(h, pedir) {
  const o = { mode: 'readwrite' };
  if ((await h.queryPermission(o)) === 'granted') return true;
  return pedir ? (await h.requestPermission(o)) === 'granted' : false;
}

async function lerArquivo(pasta, nome) {
  try { return await (await (await pasta.getFileHandle(nome)).getFile()).text(); } catch (e) { return null; }
}
async function escrever(pasta, nome, texto) {
  const fh = await pasta.getFileHandle(nome, { create: true });
  const w = await fh.createWritable();
  await w.write(texto);
  await w.close();
}

// ---- gravação ----
async function gravar() {
  if (!dir || estado !== 'ok') return;
  const antes = estado;
  try {
    const txt = exportJSON();
    await escrever(dir, ARQ, txt);
    const bk = await dir.getDirectoryHandle('backups', { create: true });
    await escrever(bk, 'minha-rotina-' + today() + '.json', txt);
    ultima = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    console.error('Falha ao gravar na pasta', e);
    estado = (await permitido(dir, false).catch(() => false)) ? 'erro' : 'pendente';
  }
  // só redesenha a tela se o estado mudou (não atrapalha quem está digitando)
  if (estado !== antes) avisar();
}
function agendar() { clearTimeout(timer); timer = setTimeout(gravar, 800); }
export const salvarAgora = () => { clearTimeout(timer); return gravar(); };

// ---- ao abrir o app ----
export async function initPasta() {
  onChange(agendar);
  if (!pastaSuportada()) return;
  const h = await lerHandle();
  if (!h) return;
  dir = h;
  estado = (await permitido(h, false).catch(() => false)) ? 'ok' : 'pendente';
  avisar();
  if (estado === 'ok') agendar();
}

// Precisa vir de um clique (o navegador pede confirmação).
export async function reativarPasta() {
  if (!dir) return conectarPasta();
  estado = (await permitido(dir, true).catch(() => false)) ? 'ok' : 'pendente';
  avisar();
  if (estado === 'ok') await gravar();
  return estado === 'ok';
}

export async function conectarPasta() {
  let h;
  try { h = await window.showDirectoryPicker({ id: 'minha-rotina-dados', mode: 'readwrite' }); } catch (e) { return false; } // cancelou
  if (!(await permitido(h, true))) return false;
  const existente = await lerArquivo(h, ARQ);
  if (existente) {
    const usarPasta = confirm('Esta pasta já tem dados salvos do Notes App.\n\nOK = carregar os dados da PASTA neste aparelho.\nCancelar = manter os dados DESTE aparelho (o arquivo da pasta é guardado em backups antes).');
    if (usarPasta) {
      try { importJSON(existente); } catch (e) { alert('O arquivo da pasta não pôde ser lido: ' + e.message); return false; }
    } else {
      const bk = await h.getDirectoryHandle('backups', { create: true });
      await escrever(bk, 'antes-de-conectar-' + today() + '-' + Date.now() + '.json', existente);
    }
  }
  dir = h; estado = 'ok';
  await guardarHandle(h);
  await gravar();
  return true;
}

export async function carregarDaPasta() {
  if (!dir || !(await permitido(dir, true))) return 'sem-pasta';
  const txt = await lerArquivo(dir, ARQ);
  if (!txt) return 'vazio';
  importJSON(txt);
  return 'ok';
}

export async function desconectarPasta() {
  clearTimeout(timer);
  dir = null; estado = 'off'; ultima = '';
  await guardarHandle(null);
  avisar();
}
