// Deixa instalar como aplicativo. Ao publicar mudança: aumente a VERSAO aqui e o ?v= no index.html.
const VERSAO = 'painel-v5';
const ARQUIVOS = ['./', 'style.css', 'config.js', 'painel.js', 'manifest.json', 'icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('painel-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Só arquivos do próprio app, nunca dados das pessoas.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
