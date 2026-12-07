// Anexos (ex.: a nota fiscal de um evento, fotos do checklist).
// No programa do computador, o arquivo vai para dados/anexos/ (até 25 MB).
// Com a nuvem ligada, vai também para a nuvem (pasta "anexos" do Supabase) e aparece nos outros aparelhos.
// No navegador/celular sem nuvem e sem o programa, fica dentro dos dados (até 1,5 MB).
import { modoComputador } from './computador.js';
import { nuvemAtiva, subirAnexo, baixarAnexo, apagarAnexo } from './nuvem.js';
import { get } from './store.js';
import { icon } from './ui.js';
import { esc } from './util.js';

const H = { 'X-Minha-Rotina': '1' };
const seguro = (s) => String(s || 'anexo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'anexo';
export const tamanhoTxt = (n) => (n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

export async function salvarAnexo(file, prefixo) {
  if (!file) return null;
  if (file.size > 25 * 1024 * 1024) throw new Error('O arquivo passa de 25 MB.');
  const ext = (file.name.match(/\.[A-Za-z0-9]{1,5}$/) || [''])[0].toLowerCase();
  const nome = seguro(prefixo) + '-' + Date.now().toString(36) + ext;
  const info = { nome, original: file.name, tipo: file.type, tamanho: file.size };
  if (modoComputador()) {
    const r = await fetch('api/anexo?nome=' + encodeURIComponent(nome), { method: 'PUT', headers: H, body: file });
    if (!r.ok) throw new Error('Não consegui salvar o anexo na pasta dados.');
    if (nuvemAtiva()) { try { await subirAnexo(nome, file, file.type); info.nuvem = true; } catch (e) { /* fica no computador; dá para enviar depois em Configurações */ } }
    return info;
  }
  if (nuvemAtiva()) { await subirAnexo(nome, file, file.type); info.nuvem = true; return info; }
  if (file.size > 1.5 * 1024 * 1024) throw new Error('No navegador, o anexo pode ter até 1,5 MB. No programa do computador ou com a nuvem ligada, até 25 MB.');
  const dataUrl = await new Promise((ok, erro) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = erro; fr.readAsDataURL(file); });
  return { nome: '', original: file.name, tipo: file.type, tamanho: file.size, dataUrl };
}

export async function removerArquivo(a) {
  if (!a || !a.nome) return;
  if (modoComputador()) { try { await fetch('api/anexo?nome=' + encodeURIComponent(a.nome), { method: 'DELETE', headers: H }); } catch (e) { /* ok */ } }
  if (nuvemAtiva()) apagarAnexo(a.nome);
}

// Endereço para mostrar o anexo: do próprio dado, da pasta do computador ou da nuvem.
const cache = new Map();
export async function urlAnexo(a) {
  if (a.dataUrl) return a.dataUrl;
  if (cache.has(a.nome)) return cache.get(a.nome);
  let blob = null;
  if (modoComputador()) { try { const r = await fetch('api/anexo?nome=' + encodeURIComponent(a.nome), { headers: H, cache: 'no-store' }); if (r.ok) blob = await r.blob(); } catch (e) { /* tenta a nuvem */ } }
  if (!blob && nuvemAtiva()) blob = await baixarAnexo(a.nome);
  if (!blob) throw new Error(modoComputador() ? 'Anexo não encontrado na pasta dados/anexos.' : 'Este anexo está só no computador. Ligue a nuvem lá e use “Enviar anexos para a nuvem”.');
  const u = URL.createObjectURL(blob);
  cache.set(a.nome, u);
  return u;
}

// Visualizador por cima de tudo (não fecha a janela do formulário que está aberta)
export async function verAnexo(a) {
  let url;
  try { url = await urlAnexo(a); } catch (e) { alert(e.message); return; }
  const v = document.createElement('div');
  v.id = 'visor';
  const img = /^image\//.test(a.tipo || '') || /\.(png|jpe?g|webp|gif)$/i.test(a.original || '');
  const pdf = /pdf/.test(a.tipo || '') || /\.pdf$/i.test(a.original || '');
  v.innerHTML = `<div class="visor-box" role="dialog" aria-label="Anexo">
      <div class="visor-top">${icon('doc', 16)}<b>${esc(a.original || 'Anexo')}</b><span class="grow"></span>
        <a class="btn" href="${url}" download="${esc(a.original || 'anexo')}">${icon('down', 15)} Baixar</a>
        <button class="ibtn" data-visor="fechar" aria-label="Fechar">${icon('x', 18)}</button></div>
      <div class="visor-corpo">${img ? `<img src="${url}" alt="${esc(a.original || '')}">` : pdf ? `<iframe src="${url}" title="${esc(a.original || '')}"></iframe>` : `<div class="empty">Não dá para mostrar este tipo de arquivo aqui. Use “Baixar”.</div>`}</div></div>`;
  const fechar = () => { v.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fechar(); } };
  v.addEventListener('click', (e) => { if (e.target === v || e.target.closest('[data-visor=fechar]')) fechar(); });
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(v);
}

// Programa do computador + nuvem: envia para a nuvem os anexos que ainda estão só na pasta dados/anexos.
export async function enviarAnexosParaNuvem(progresso) {
  if (!modoComputador() || !nuvemAtiva()) return { enviados: 0, falhas: 0 };
  const achados = [];
  const andar = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(andar); return; } if (typeof x.nome === 'string' && x.nome && 'original' in x && !x.dataUrl && !x.nuvem) achados.push(x.nome); for (const k in x) andar(x[k]); };
  andar(get());
  const nomes = [...new Set(achados)];
  let enviados = 0, falhas = 0;
  for (const nome of nomes) {
    try {
      const r = await fetch('api/anexo?nome=' + encodeURIComponent(nome), { headers: H, cache: 'no-store' });
      if (!r.ok) { falhas++; continue; }
      const b = await r.blob();
      await subirAnexo(nome, b, b.type);
      enviados++;
    } catch (e) { falhas++; }
    if (progresso) progresso(enviados + falhas, nomes.length);
  }
  return { enviados, falhas, total: nomes.length };
}
