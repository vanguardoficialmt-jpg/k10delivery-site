/* K10 Delivery · Local exato da entrega (14/12/2026)
   Carregado depois do app.js no site dos clientes (index.html e teste-vitrine.html) e no Portal da Equipe.
   - Cliente: no pedido com entrega (formulário #checkoutForm, no carrinho ou no caixa das portas) aparece
     "Marque o local exato da entrega": botão "Usar minha localização" (GPS do celular), botão "Achar meu endereço"
     e um mapa gratuito (OpenStreetMap + Leaflet) com um pino para arrastar até o portão.
     O ponto vai junto no pedido: customer.lat, customer.lng, customer.geo (gps | mapa) e customer.geoPrec (m).
     O ponto achado só pelo endereço é aproximado: ele só vai no pedido depois que o cliente confirma (arrasta o pino ou usa o GPS).
     Sem ponto marcado o pedido segue normal, só com o endereço escrito.
   - Entregador (Portal da Equipe): a rota "Google Maps" e o "Waze" vão direto para o ponto marcado (lat,lng),
     com o aviso "Ponto exato marcado pelo cliente no mapa". Sem ponto, continua usando o endereço escrito.
   Nada aqui usa chave paga: o mapa é do OpenStreetMap e os links do Google Maps/Waze são os links públicos. */
(function () {
  'use strict';
  var STAFF = (window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe';
  var CDN = 'assets/js/vendor/leaflet/';   /* Leaflet 1.9.4 hospedado no próprio site (a trava de segurança não deixa carregar de fora) */
  var CUIABA = [-15.6014, -56.0979];
  var KEY = 'k10-local-entrega';

  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : null; }
  function geoDe(o) {
    var c = o && o.customer; if (!c) return null;
    var la = num(c.lat), ln = num(c.lng);
    if (la === null || ln === null || Math.abs(la) > 90 || Math.abs(ln) > 180 || (la === 0 && ln === 0)) return null;
    return { lat: la, lng: ln };
  }

  /* ---------------- entregador: rota para o ponto exato ---------------- */
  try {
    if (typeof routeButtons === 'function') {
      var rota0 = routeButtons;
      routeButtons = function (o) {
        var h = rota0.apply(this, arguments), p = geoDe(o);
        if (!p) return h;
        var ll = p.lat.toFixed(6) + ',' + p.lng.toFixed(6);
        h = h.replace(/(https:\/\/www\.google\.com\/maps\/dir\/\?api=1[^"]*?&destination=)[^&"]*/, '$1' + encodeURIComponent(ll));
        h = h.replace(/https:\/\/waze\.com\/ul\?q=[^"]*?&navigate=yes/, 'https://waze.com/ul?ll=' + encodeURIComponent(ll) + '&navigate=yes');
        h = h.replace('<p class="tiny muted">📍 ', '<p class="tiny muted"><b style="color:#15803d">📌 Ponto exato marcado pelo cliente no mapa</b> · ');
        return h;
      };
    }
  } catch (e) { /* segue sem mexer na rota */ }

  if (STAFF || typeof sell !== 'function') return;

  /* ---------------- cliente: ponto marcado ---------------- */
  var G = ler(), nesta = false;            // nesta = o cliente mexeu no ponto nesta visita
  function ler() {
    try { var g = JSON.parse(localStorage.getItem(KEY) || 'null'); return g && num(g.lat) !== null && num(g.lng) !== null ? g : null; }
    catch (e) { return null; }
  }
  function gravar() { try { if (G) localStorage.setItem(KEY, JSON.stringify(G)); else localStorage.removeItem(KEY); } catch (e) { /* sem armazenamento */ } }
  function campo(f, n) { var i = f && f.querySelector('[name="' + n + '"]'); return i ? String(i.value || '').trim() : ''; }
  function endDe(c) { return [c.street, c.number, c.neighborhood].map(function (x) { return String(x || '').trim().toLowerCase(); }).join('|'); }
  function endForm(f) { return endDe({ street: campo(f, 'street'), number: campo(f, 'number'), neighborhood: campo(f, 'neighborhood') }); }

  /* o ponto vai junto no pedido (o pedido é montado pelo app em sell()) */
  var venda0 = sell;
  sell = function (o) {
    try {
      if (o && o.origin === 'site' && o.delivery === 'entrega' && o.customer && G && G.fonte !== 'endereco' && (nesta || G.end === endDe(o.customer))) {
        o.customer.lat = Number(G.lat).toFixed(6);
        o.customer.lng = Number(G.lng).toFixed(6);
        o.customer.geo = G.fonte || 'mapa';
        if (G.prec) o.customer.geoPrec = String(Math.round(G.prec));
      }
    } catch (e) { /* pedido segue só com o endereço */ }
    return venda0.apply(this, arguments);
  };

  /* ---------------- mapa (Leaflet, carregado só quando precisa) ---------------- */
  var carregando = null;
  function leaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (carregando) return carregando;
    carregando = new Promise(function (ok, erro) {
      var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = CDN + 'leaflet.css?v=1.9.4'; document.head.appendChild(css);
      var js = document.createElement('script'); js.src = CDN + 'leaflet.js?v=1.9.4'; js.async = true;
      js.onload = function () { window.L ? ok(window.L) : erro(new Error('mapa')); };
      js.onerror = function () { carregando = null; erro(new Error('mapa')); };
      document.head.appendChild(js);
    });
    return carregando;
  }

  var ESTILO = '.k10-geo{grid-column:1/-1;margin:4px 0 2px;padding:10px;border-radius:14px;background:#fff;color:#1f2937;' +
    'border:2px solid #e3262e;box-shadow:0 6px 18px rgba(0,0,0,.18);text-align:left;font-size:14px;line-height:1.3}' +
    '.k10-geo b.k10-geo-t{display:block;font-size:15px;color:#b91c1c}' +
    '.k10-geo small{display:block;color:#4b5563;margin-top:2px}' +
    '.k10-geo-ac{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}' +
    '.k10-geo-ac button{flex:1 1 140px;border:0;border-radius:10px;padding:9px 8px;font-weight:700;font-size:13px;cursor:pointer;' +
    'background:#e3262e;color:#fff;box-shadow:0 2px 0 #9b1219}' +
    '.k10-geo-ac button.sec{background:#f3f4f6;color:#111827;box-shadow:0 2px 0 #d1d5db}' +
    '.k10-geo-ac button:disabled{opacity:.6;cursor:wait}' +
    '.k10-geo-mapa{height:190px;border-radius:10px;overflow:hidden;background:#e5e7eb;position:relative;z-index:0}' +
    '.k10-geo-mapa .leaflet-control-attribution{font-size:9px}' +
    '.k10-geo-st{margin:7px 0 0;font-size:12.5px;color:#374151}' +
    '.k10-geo-st.ok{color:#15803d;font-weight:700}.k10-geo-st.av{color:#b45309;font-weight:700}' +
    '.k10-geo-pin{width:30px;height:40px;margin:-40px 0 0 -15px;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))}' +
    '@media (max-width:520px){.k10-geo-mapa{height:220px}}';
  function estilo() {
    if (document.getElementById('k10-geo-css')) return;
    var s = document.createElement('style'); s.id = 'k10-geo-css'; s.textContent = ESTILO; document.head.appendChild(s);
  }
  var PIN = '<svg class="k10-geo-pin" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg"><path d="M15 39C15 39 28 24.5 28 14A13 13 0 0 0 2 14C2 24.5 15 39 15 39Z" fill="#e3262e" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#fff"/></svg>';

  var atual = null;   // { box, form, map, pin, circ }
  function status(t, cls) {
    if (!atual) return;
    var p = atual.box.querySelector('.k10-geo-st'); if (!p) return;
    p.textContent = t; p.className = 'k10-geo-st' + (cls ? ' ' + cls : '');
  }
  function marcar(lat, lng, fonte, prec, zoom) {
    G = { lat: +lat, lng: +lng, fonte: fonte, prec: prec || null, end: atual ? endForm(atual.form) : (G && G.end) || '' };
    nesta = true; gravar();
    if (!atual || !atual.map) return;
    var L = window.L, ll = [G.lat, G.lng];
    if (!atual.pin) {
      atual.pin = L.marker(ll, { draggable: true, autoPan: true, icon: L.divIcon({ className: '', html: PIN, iconSize: [0, 0] }) }).addTo(atual.map);
      atual.pin.on('dragend', function () { var p = atual.pin.getLatLng(); marcar(p.lat, p.lng, 'mapa', null); okMsg(); });
    } else atual.pin.setLatLng(ll);
    if (atual.circ) { atual.map.removeLayer(atual.circ); atual.circ = null; }
    if (prec && prec > 15 && prec < 2000) atual.circ = L.circle(ll, { radius: prec, color: '#e3262e', weight: 1, fillOpacity: 0.08 }).addTo(atual.map);
    atual.map.setView(ll, zoom || Math.max(atual.map.getZoom(), 17));
  }
  function okMsg() {
    if (!G) return;
    if (G.fonte === 'endereco') { status('Achei a rua. Arraste o pino até o seu portão (ou toque no ponto certo) para confirmar.', 'av'); return; }
    if (G.fonte === 'gps' && G.prec > 60) status('Localização aproximada (cerca de ' + Math.round(G.prec) + ' m). Arraste o pino até o seu portão.', 'av');
    else status('✅ Local marcado. Se precisar, arraste o pino até o portão certo.', 'ok');
  }

  function usarGps(btn) {
    if (!navigator.geolocation) { status('Este aparelho não informa a localização. Arraste o pino até o seu portão.', 'av'); return; }
    btn.disabled = true; status('Pegando a localização do celular…');
    navigator.geolocation.getCurrentPosition(function (pos) {
      btn.disabled = false;
      marcar(pos.coords.latitude, pos.coords.longitude, 'gps', pos.coords.accuracy, 18); okMsg();
    }, function (err) {
      btn.disabled = false;
      status(err && err.code === 1 ? 'Localização bloqueada. Libere a localização para o site ou arraste o pino até o seu portão.'
        : 'Não consegui pegar a localização agora. Tente de novo ou arraste o pino até o seu portão.', 'av');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  var ultimaBusca = 0;
  function acharEndereco(btn, auto) {
    if (!atual) return;
    var f = atual.form, rua = campo(f, 'street'), n = campo(f, 'number'), b = campo(f, 'neighborhood');
    if (!rua) { if (!auto) status('Preencha a rua (e o número) para eu achar no mapa.', 'av'); return; }
    if (Date.now() - ultimaBusca < 1500) return;
    ultimaBusca = Date.now();
    if (btn) btn.disabled = true;
    if (!auto) status('Procurando o endereço no mapa…');
    var q = rua + (n ? ' ' + n : '') + (b ? ', ' + b : '') + ', Cuiabá, MT, Brasil';
    fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&q=' + encodeURIComponent(q))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (btn) btn.disabled = false;
        var r = j && j[0], la = r && num(r.lat), ln = r && num(r.lon);
        if (la === null || ln === null || Math.abs(la - CUIABA[0]) > 0.5 || Math.abs(ln - CUIABA[1]) > 0.5) {
          if (!auto) status('Não achei esse endereço no mapa. Use "Usar minha localização" ou arraste o pino até o seu portão.', 'av');
          return;
        }
        marcar(la, ln, 'endereco', null, 17); okMsg();
      })
      .catch(function () { if (btn) btn.disabled = false; if (!auto) status('Não consegui buscar o endereço agora. Arraste o pino até o seu portão.', 'av'); });
  }

  function montar(form) {
    var ref = form.querySelector('[name="reference"]'), nb = form.querySelector('[name="neighborhood"]');
    var ancora = (ref && (ref.closest('label') || ref)) || (nb && (nb.closest('.grid2') || nb.closest('label') || nb));
    if (!ancora || !ancora.parentNode) return;
    estilo();
    var box = document.createElement('div');
    box.className = 'k10-geo'; box.setAttribute('data-k10geo', '1');
    box.innerHTML = '<b class="k10-geo-t">📍 Marque o local exato da entrega</b>' +
      '<small>O entregador vai direto para o ponto que você marcar.</small>' +
      '<div class="k10-geo-ac"><button type="button" data-geo="gps">📡 Usar minha localização</button>' +
      '<button type="button" class="sec" data-geo="end">🔎 Achar meu endereço</button></div>' +
      '<div class="k10-geo-mapa"></div><p class="k10-geo-st">Toque no mapa ou arraste o pino até o seu portão.</p>';
    ancora.parentNode.insertBefore(box, ancora.nextSibling);
    if (atual && atual.map) { try { atual.map.remove(); } catch (e) { /* já saiu */ } }
    atual = { box: box, form: form, map: null, pin: null, circ: null };
    var eu = atual;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-geo]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      if (b.getAttribute('data-geo') === 'gps') usarGps(b); else acharEndereco(b, false);
    });
    leaflet().then(function (L) {
      if (atual !== eu || !document.body.contains(box)) return;
      var el = box.querySelector('.k10-geo-mapa');
      var m = L.map(el, { zoomControl: true, scrollWheelZoom: false, tap: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      eu.map = m;
      var mesmo = G && (nesta || G.end === endForm(form) || !endForm(form).replace(/\|/g, ''));
      if (mesmo) { m.setView([G.lat, G.lng], 18); marcar(G.lat, G.lng, G.fonte, G.prec, 18); nesta = false; okMsg(); }
      else { m.setView(CUIABA, 13); acharEndereco(null, true); }
      m.on('click', function (ev) { marcar(ev.latlng.lat, ev.latlng.lng, 'mapa', null); okMsg(); });
      /* o caixa anima e muda de tamanho: reajusta o mapa quando ele aparece */
      var fix = function () { try { m.invalidateSize(); } catch (e) { /* mapa removido */ } };
      setTimeout(fix, 250); setTimeout(fix, 900);
      if (window.ResizeObserver) new ResizeObserver(fix).observe(el);
    }).catch(function () {
      var el = box.querySelector('.k10-geo-mapa'); if (el) el.style.display = 'none';
      status('O mapa não abriu agora. Use "Usar minha localização" — o ponto vai do mesmo jeito para o entregador.', 'av');
    });
  }

  /* endereço mudou depois de marcar nesta visita: o ponto acompanha o endereço novo */
  document.addEventListener('input', function (e) {
    var f = e.target && e.target.form;
    if (!f || f.id !== 'checkoutForm' || !G || !nesta) return;
    if (/^(street|number|neighborhood)$/.test(e.target.name || '')) { G.end = endForm(f); gravar(); }
  }, true);

  var agendado = 0;
  function procurar() {
    agendado = 0;
    var fs = document.querySelectorAll('form#checkoutForm');
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (f.querySelector('[name="street"]') && !f.querySelector('[data-k10geo]')) { try { montar(f); } catch (e) { /* segue sem mapa */ } }
    }
  }
  new MutationObserver(function () { if (!agendado) agendado = requestAnimationFrame(procurar); })
    .observe(document.documentElement, { childList: true, subtree: true });
  procurar();
})();
