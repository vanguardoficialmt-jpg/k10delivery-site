/* K10 · "Instalar app" só no autoatendimento e no Portal da Equipe (03/12/2026)
   - Registra o service worker (sw-app.js) com o escopo da própria página: sem isso o Chrome nem sempre oferece "Instalar app".
   - Mostra um botão "Instalar app" enquanto o app não estiver instalado:
       autoatendimento: só na tela de login (o cliente nunca vê);
       equipe: um botão pequeno no canto da tela, que dá para fechar (volta depois de 14 dias).
   - Android/computador: o botão abre a instalação do navegador. iPhone/iPad: mostra o passo a passo do Safari.
   O site dos clientes não carrega este arquivo. */
(function () {
  'use strict';
  var caminho = location.pathname;
  var APP = /\/totem-[0-9a-f]+\.html$/.test(caminho) ? 'totem' : /\/equipe-[0-9a-f]+\.html$/.test(caminho) ? 'equipe' : '';
  if (!APP) return;
  var NOME = APP === 'totem' ? 'Autoatendimento' : 'Equipe';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw-app.js', { scope: caminho }).catch(function (e) { console.warn('K10 app:', e && e.message); });
    });
  }

  function instalado() {
    try {
      return navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(function (m) { return matchMedia('(display-mode: ' + m + ')').matches; });
    } catch (e) { return false; }
  }
  if (instalado()) return;

  var ua = navigator.userAgent || '';
  var IOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var ANDROID = /android/i.test(ua);
  var CHAVE = 'k10-instalar-' + APP;
  var pedido = null;

  var css = document.createElement('style');
  css.textContent =
    '.k10i-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:12px;background:#45c8ff;color:#0d1224;' +
    'font:800 14px/1.2 Inter,system-ui,-apple-system,Segoe UI,Arial,sans-serif;padding:12px 16px;cursor:pointer;box-shadow:0 6px 18px #45c8ff40}' +
    '.k10i-btn:hover{filter:brightness(1.07)}' +
    '.k10i-login{width:100%;margin-top:12px;background:transparent;color:#bfe9ff;border:1px solid #45c8ff88;box-shadow:none}' +
    '.k10i-flutua{position:fixed;left:14px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:900;display:flex;align-items:center;gap:4px;' +
    'background:#0b1433;border:1px solid #2f5bff;border-radius:14px;padding:5px;box-shadow:0 10px 28px #0009}' +
    '.k10i-flutua .k10i-btn{padding:10px 14px;font-size:13px}' +
    '.k10i-x{border:0;background:transparent;color:#9fb0d6;font:700 16px/1 system-ui,sans-serif;padding:8px 9px;cursor:pointer;border-radius:9px}' +
    '.k10i-x:hover{background:#ffffff14;color:#fff}' +
    '.k10i-fundo{position:fixed;inset:0;z-index:10000;background:#000b;display:grid;place-items:center;padding:18px}' +
    '.k10i-caixa{max-width:380px;width:100%;background:#0b1433;border:1px solid #2f5bff;border-radius:18px;padding:22px;color:#eaf3ff;' +
    'font:15px/1.55 Inter,system-ui,-apple-system,Segoe UI,Arial,sans-serif;box-shadow:0 20px 50px #000a}' +
    '.k10i-caixa h3{margin:0 0 10px;font-size:19px}.k10i-caixa ol{margin:0 0 16px;padding-left:20px}.k10i-caixa li{margin:6px 0}' +
    '.k10i-caixa .k10i-btn{width:100%}' +
    '@media (max-width:700px){.k10i-flutua{bottom:calc(84px + env(safe-area-inset-bottom))}}';
  (document.head || document.documentElement).appendChild(css);

  function passoAPasso() {
    var f = document.createElement('div');
    f.className = 'k10i-fundo';
    f.setAttribute('role', 'dialog');
    f.setAttribute('aria-modal', 'true');
    f.innerHTML = '<div class="k10i-caixa"><h3>📲 Instalar o app K10 ' + NOME + '</h3>' + (IOS
      ? '<ol><li>Abra esta página no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li><li>Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</li></ol>'
      : '<ol><li>Abra esta página no <b>Chrome</b>.</li><li>Toque no menu <b>⋮</b> (canto de cima).</li><li>Escolha <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).</li></ol>') +
      '<button type="button" class="k10i-btn">Entendi</button></div>';
    f.addEventListener('click', function (e) { if (e.target === f || e.target.closest('.k10i-btn')) f.remove(); });
    document.body.appendChild(f);
  }
  async function instalar() {
    if (!pedido) { passoAPasso(); return; }
    var p = pedido;
    pedido = null;
    try { p.prompt(); await p.userChoice; } catch (e) { passoAPasso(); }
    desenhar();
  }
  function podeMostrar() { return !instalado() && (!!pedido || IOS || ANDROID); }
  function fechadoRecente() { try { return Date.now() - Number(localStorage.getItem(CHAVE) || 0) < 14 * 864e5; } catch (e) { return false; } }

  function desenhar() {
    var mostrar = podeMostrar();
    if (APP === 'totem') {
      var form = document.getElementById('ttLogin');
      var b = form && form.querySelector('.k10i-login');
      if (form && mostrar && !b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'k10i-btn k10i-login';
        b.textContent = '📲 Instalar app do Autoatendimento';
        form.appendChild(b);
      } else if (b && !mostrar) b.remove();
      return;
    }
    var flu = document.querySelector('.k10i-flutua');
    if (mostrar && !fechadoRecente()) {
      if (!flu && document.body) {
        flu = document.createElement('div');
        flu.className = 'k10i-flutua';
        flu.innerHTML = '<button type="button" class="k10i-btn" data-k10i="instalar">📲 Instalar app da Equipe</button><button type="button" class="k10i-x" data-k10i="fechar" aria-label="Fechar" title="Agora não">✕</button>';
        document.body.appendChild(flu);
      }
    } else if (flu) flu.remove();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.k10i-login, [data-k10i]');
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    if (t.getAttribute('data-k10i') === 'fechar') { try { localStorage.setItem(CHAVE, String(Date.now())); } catch (err) { /* sem storage */ } desenhar(); return; }
    instalar();
  }, true);

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pedido = e; desenhar(); });
  window.addEventListener('appinstalled', function () { pedido = null; desenhar(); });

  // o autoatendimento redesenha a tela de login: confere de novo quando a tela muda
  if (APP === 'totem') {
    var agendado = false;
    new MutationObserver(function () {
      if (agendado) return;
      agendado = true;
      setTimeout(function () { agendado = false; desenhar(); }, 150);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', desenhar); else desenhar();
})();
