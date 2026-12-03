/* K10 · service worker dos apps instaláveis (03/12/2026)
   Registrado só pelo autoatendimento (totem-4cfcdb9833.html) e pelo Portal da Equipe (equipe-c2d62835e4.html),
   cada um com o escopo da própria página. O site dos clientes não usa.
   Não guarda nada em cache: tudo continua vindo do servidor (o app atualiza sozinho quando o site muda).
   Só quando a internet cai na hora de abrir a página, mostra um aviso "Sem internet" que tenta de novo sozinho. */
'use strict';

var SEM_INTERNET = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<meta http-equiv="refresh" content="15"><title>K10 · Sem internet</title>' +
  '<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#060b1f;color:#eaf3ff;' +
  'font:16px/1.5 Inter,system-ui,-apple-system,Segoe UI,Arial,sans-serif;text-align:center;padding:24px;box-sizing:border-box}' +
  'h1{font-size:24px;margin:12px 0 6px}p{color:#9fb0d6;margin:0 0 20px}a{display:inline-block;background:#45c8ff;color:#0d1224;' +
  'font-weight:800;text-decoration:none;padding:13px 22px;border-radius:12px}</style></head><body><main>' +
  '<div style="font-size:46px">📶</div><h1>Sem internet agora</h1>' +
  '<p>Confira o Wi-Fi ou os dados móveis.<br>A tela tenta de novo sozinha a cada 15 segundos.</p>' +
  '<a href="">Tentar de novo</a></main></body></html>';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (e) {
  if (e.request.mode !== 'navigate') return;             // imagens, scripts e o banco seguem direto, sem passar por aqui
  e.respondWith(fetch(e.request).catch(function () {
    return new Response(SEM_INTERNET, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }));
});
