// Funciona offline: busca a versÃ£o mais nova quando tem internet e usa a cÃ³pia salva quando nÃ£o tem.
// Seus dados NÃƒO ficam aqui; ficam no armazenamento do navegador (localStorage) e nÃ£o sÃ£o apagados por atualizaÃ§Ãµes.
const CACHE = 'minha-rotina-v112';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/util.js', 'js/store.js', 'js/ai.js', 'js/logic.js', 'js/ui.js', 'js/version.js', 'js/pasta.js', 'js/computador.js', 'js/busca.js', 'js/janela.js', 'js/avisos.js', 'js/md.js', 'js/anexos.js', 'js/planilha.js', 'js/eventos-tabela.js', 'js/assinatura.js', 'js/frequencia.js', 'js/nuvem.js',
    'js/screens/inicio.js', 'js/screens/tasksheet.js', 'js/screens/todo.js', 'js/screens/notas.js', 'js/screens/dia.js', 'js/screens/compras.js', 'js/screens/extintores.js', 'js/screens/agenda.js', 'js/screens/tarefas.js',
  'js/screens/pessoas.js', 'js/screens/feedbacks.js', 'js/screens/manutencao.js',
  'js/screens/documentos.js', 'js/screens/emissoes.js', 'js/screens/semanas.js', 'js/screens/atas.js', 'js/screens/equipe.js', 'js/screens/checklist.js', 'js/screens/folgas.js', 'js/screens/cronograma.js', 'js/screens/painel.js', 'js/screens/avisos.js', 'js/screens/perfil.js', 'js/screens/prioridades.js', 'js/screens/rotinas.js',
  'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.includes('/api/')) return; // dados do app de computador: nunca guardar em cache
  if (url.origin === location.origin) {
    // rede primeiro (pega atualizaÃ§Ãµes), cÃ³pia salva se estiver offline
    e.respondWith(fetch(req, { cache: 'no-cache' }).then((res) => { // no-cache: confere sempre, para nunca misturar arquivo antigo com novo
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })));
  }
});
