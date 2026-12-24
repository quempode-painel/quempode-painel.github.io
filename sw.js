// Deixa instalar como aplicativo. Ao publicar mudança: aumente a VERSAO aqui e o ?v= no index.html.
const VERSAO = 'painel-v12';
const ARQUIVOS = ['./', 'style.css', 'config.js', 'painel.js', 'manifest.json', 'icone-192.png', 'aviso.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('painel-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Só arquivos do próprio app, nunca dados das pessoas.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
// Aviso de anúncio, pagamento ou empresa nova, enviado pela função avisar-vaga do Supabase.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { }
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(abas => {
    const aberto = abas.filter(a => a.visibilityState === 'visible'); aberto.forEach(a => a.postMessage({ chegou: true })); // o painel aberto toca o som dele e atualiza
    return self.registration.showNotification(d.titulo || 'Painel Trampo Certo', { body: d.corpo || 'Tem novidade no painel.', tag: d.tag, icon: 'icone-192.png', badge: 'aviso.png', silent: aberto.length > 0, ...(aberto.length ? {} : { vibrate: [90, 60, 140] }), timestamp: Date.now(), actions: [{ action: 'abrir', title: 'Abrir painel' }] });
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(abas => { const a = abas.find(x => x.url.startsWith(self.registration.scope)); return a ? a.focus() : self.clients.openWindow(self.registration.scope); }));
});
