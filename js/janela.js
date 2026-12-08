// Programa do computador (janela própria, sem a barra do Windows): botões fechar / minimizar / maximizar
// coloridos como no macOS, e áreas para arrastar a janela e mudar o tamanho pelas bordas.
// Só aparece dentro do programa (Notes App.exe); no celular e no navegador nada muda.
export function initJanela() {
  const wv = window.chrome && window.chrome.webview;
  if (!window.__mrJanela || !wv) return;
  const env = (m) => { try { wv.postMessage(m); } catch (e) { /* ok */ } };
  document.body.classList.add('janela-propria');

  const luzes = document.createElement('div');
  luzes.id = 'mac-luzes';
  // do lado direito, na ordem do Windows: minimizar, maximizar (enquadrar) e fechar
  luzes.innerHTML = '<button class="ml-m" data-j="min" aria-label="Minimizar" title="Minimizar"><svg viewBox="0 0 10 10"><path d="M2.4 5h5.2"/></svg></button>'
    + '<button class="ml-x" data-j="max" aria-label="Maximizar" title="Maximizar"><svg viewBox="0 0 10 10"><path class="ch" d="M2.8 7.2V3.4l3.8 3.8zM7.2 2.8v3.8L3.4 2.8z"/></svg></button>'
    + '<button class="ml-f" data-j="fechar" aria-label="Fechar" title="Fechar"><svg viewBox="0 0 10 10"><path d="M3 3l4 4M7 3l-4 4"/></svg></button>';
  document.body.appendChild(luzes);
  luzes.addEventListener('click', (e) => { const b = e.target.closest('[data-j]'); if (b) env(b.dataset.j); });

  // bordas e cantos para redimensionar (códigos de borda do Windows)
  const HT = { l: 10, r: 11, t: 12, tl: 13, tr: 14, b: 15, bl: 16, br: 17 };
  for (const k of Object.keys(HT)) {
    const d = document.createElement('div');
    d.className = 'jb jb-' + k;
    d.addEventListener('mousedown', (e) => { if (e.button === 0) { e.preventDefault(); env('borda:' + HT[k]); } });
    document.body.appendChild(d);
  }

  // arrastar pela faixa dos botões e pelas partes vazias da barra do topo; dois cliques maximizam
  const arrastavel = (e) => !!e.target.closest('#topbar, #mac-luzes') && !e.target.closest('button, a, input, textarea, select, label, [data-a], #search, [contenteditable]');
  document.addEventListener('mousedown', (e) => { if (e.button === 0 && e.detail === 1 && arrastavel(e)) { e.preventDefault(); env('arrastar'); } });
  document.addEventListener('dblclick', (e) => { if (arrastavel(e)) env('max'); });

  wv.addEventListener('message', (e) => {
    const m = String(e.data || '');
    if (m.startsWith('max:')) document.body.classList.toggle('j-max', m === 'max:1');
    else if (m.startsWith('foco:')) document.body.classList.toggle('j-sem-foco', m === 'foco:0');
  });
  env('estado');
}
