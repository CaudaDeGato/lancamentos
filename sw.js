// Guarda o app no celular: abre na hora, até sem internet.
// A cada mudança no app, subir VERSAO aqui, VERSAO_APP no app.js e o ?v= no index.html (os três iguais).
var VERSAO = 'v2-18';
var ARQUIVOS = ['./', 'index.html', 'app.js', 'indicadores.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) {
  self.skipWaiting();
  // cache: 'reload' busca cada arquivo direto do servidor, sem a cópia de 10 min do navegador,
  // para a versão nova nunca misturar arquivo novo com arquivo velho.
  e.waitUntil(caches.open(VERSAO).then(function (c) {
    return Promise.all(ARQUIVOS.map(function (a) {
      return fetch(new Request(a, { cache: 'reload' })).then(function (r) {
        if (!r.ok) throw new Error(a + ' ' + r.status);
        return c.put(a, r);
      });
    }));
  }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSAO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // planilha e fontes: direto na rede
  // Só a cópia da versão instalada: nada é trocado no meio do caminho. Versão nova chega por um sw.js novo.
  e.respondWith(caches.open(VERSAO).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (r) { return r || fetch(e.request); });
  }));
});
