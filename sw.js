// Guarda o app no celular: abre na hora, até sem internet.
var VERSAO = 'v2-11';
var ARQUIVOS = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(ARQUIVOS); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSAO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // planilha e fontes: direto na rede
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (r) {
    var rede = fetch(e.request).then(function (resp) {
      if (resp.ok) caches.open(VERSAO).then(function (c) { c.put(e.request, resp.clone()); });
      return resp;
    }).catch(function () { return r; });
    return r || rede; // usa a cópia guardada e atualiza em segundo plano
  }));
});
