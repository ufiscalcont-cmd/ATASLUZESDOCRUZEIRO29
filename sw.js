// Service worker do Gerador de Atas.
// - Com internet: busca sempre a versão mais nova dos arquivos (rede primeiro) e guarda uma cópia.
// - Sem internet: usa a cópia guardada, então o formulário abre mesmo offline.
// - O conversor de áudio (32 MB) fica guardado e só é baixado de novo quando mudar de versão.
// A linha abaixo é atualizada automaticamente por scripts/versionar.py a cada publicação.
const VERSAO = 'f9d92f6c';
const CACHE = `atas-${VERSAO}`;
const CACHE_PESADO = 'atas-ffmpeg-0.12.10';

const ESSENCIAIS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/versao.js', 'js/antimoldura.js', 'js/cofre.js', 'js/extenso.js', 'js/ata.js', 'js/conversor.js', 'js/ia.js', 'js/export.js', 'js/drive.js',
  'js/app/nucleo.js', 'js/app/formulario.js', 'js/app/previa.js', 'js/app/sessao.js', 'js/app/drive-ui.js',
  'js/app/historico.js', 'js/app/config-ui.js', 'js/app/ia-ui.js', 'js/app/pdfs-ui.js', 'js/app/gravacao.js',
  'js/app/exportar-ui.js', 'js/app/quadro.js', 'js/app/desfazer.js', 'js/app/reescrever.js', 'js/app/livro.js',
  'js/app/atualizacao.js', 'js/app/seguranca.js', 'js/app/main.js',
  'lib/docx.iife.js', 'lib/ffmpeg/ffmpeg.js', 'lib/ffmpeg/814.ffmpeg.js',
  'assets/logo-120.png', 'assets/favicon.png', 'assets/luzes.png', 'assets/timbre.jpg', 'assets/timbre-moderno.jpg',
  'assets/marca-classico.png', 'assets/icone-192.png',
];

self.addEventListener('install', (e) => {
  // guarda um por um: se algum falhar, os outros continuam guardados
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(ESSENCIAIS.map((u) => c.add(new Request(u, { cache: 'reload' }))))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((n) => n.startsWith('atas-') && n !== CACHE && n !== CACHE_PESADO).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'ATUALIZAR') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // Google, IA etc. passam direto

  if (url.pathname.includes('/lib/ffmpeg/core/')) { // arquivos grandes e fixos: guardado primeiro
    e.respondWith(caches.open(CACHE_PESADO).then(async (c) => {
      const salvo = await c.match(req);
      if (salvo) return salvo;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    }));
    return;
  }

  e.respondWith((async () => { // rede primeiro, cópia guardada se estiver offline
    try {
      const r = await fetch(req, { cache: 'no-cache' });
      if (r.ok && r.type === 'basic') { const c = await caches.open(CACHE); c.put(req, r.clone()); }
      return r;
    } catch (err) {
      const salvo = await caches.match(req, { ignoreSearch: true });
      if (salvo) return salvo;
      if (req.mode === 'navigate') return caches.match('index.html');
      throw err;
    }
  })());
});
