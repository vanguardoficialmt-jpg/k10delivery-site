/* K10 Delivery · Combos com escolha de sabor (22/12/2026)
   Carregado só no site dos clientes, depois do app.js e ANTES do estoque-zerado.js.
   - O combo no catálogo tem o campo "escolha": { n, prefixo, titulo, extra }.
       n       = quantos sabores o cliente escolhe
       prefixo = começo do código dos produtos que entram (gelo-sab-, ess-); sabor novo cadastrado entra sozinho
       extra   = valor a mais por sabor, em centavos (ex.: { "ess-adalya": 300 })
   - No carrinho a chave fica c:<combo>~<sabor>+<sabor>. Preço, sabores e estoque são conferidos no banco (k10_criar_pedido). */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe') return;
  if (typeof combo !== 'function' || typeof changeCart !== 'function') return;

  function curto(p) { return String(p.name || '').replace(/^(Gelo Saborizado|Essência)\s+/i, ''); }
  function estoque(p) { return p && p.stock10 !== null && p.stock10 !== undefined && p.stock10 !== '' ? Math.max(0, Number(p.stock10) || 0) : 0; }
  function sabores(c) {
    return DB.products.filter(function (p) { return p && p.active !== false && String(p.id).indexOf(c.escolha.prefixo) === 0; })
      .sort(function (a, b) { return (estoque(b) > 0) - (estoque(a) > 0) || extra(c, a.id) - extra(c, b.id) || curto(a).localeCompare(curto(b), 'pt-BR'); });
  }
  function extra(c, id) {
    var e = c.escolha.extra || {}, m = 0;
    Object.keys(e).forEach(function (k) { if (id.indexOf(k) === 0) m = Math.max(m, Number(e[k]) || 0); });
    return m;
  }
  function resumo(ids) {
    var m = {}, o = [];
    ids.forEach(function (i) { if (!m[i]) o.push(i); m[i] = (m[i] || 0) + 1; });
    return o.map(function (i) { return [i, m[i]]; });
  }

  /* combo já escolhido: vira um combo normal, com os sabores dentro */
  var _combo = combo;
  combo = function (id) {
    id = String(id || '');
    var k = id.indexOf('~');
    if (k < 0) return _combo.apply(this, arguments);
    var c = _combo(id.slice(0, k)), ids = id.slice(k + 1).split('+');
    if (!c || !c.escolha || ids.length !== c.escolha.n) return undefined;
    var v = c.price, ruim = ids.some(function (i) {
      var p = item(i); v += extra(c, i);
      return !p || p.active === false || i.indexOf(c.escolha.prefixo) !== 0;
    });
    if (ruim) return undefined;
    var r = resumo(ids);
    return Object.assign({}, c, {
      id: id, price: v, escolha: null, items: r.concat(c.items || []),
      name: c.name + ' (' + r.map(function (x) { return (x[1] > 1 ? x[1] + ' ' : '') + curto(item(x[0])); }).join(', ') + ')'
    });
  };

  /* no cartão do combo aparecem fotos de sabores que têm estoque */
  function mostra(c) {
    if (!c || !c.escolha) return c;
    var tem = sabores(c).filter(function (p) { return estoque(p) > 0; }), n = c.escolha.n, it = [], t = 0;
    tem.forEach(function (p) { t += estoque(p); });
    if (t < n) return null;
    for (var i = 0; i < n; i++) it.push([tem[i % tem.length].id, 1]);
    return Object.assign({}, c, { items: it.concat(c.items || []) });
  }
  function comMostra(fn) {
    return function () {
      var todos = DB.combos;
      DB.combos = todos.map(mostra).filter(Boolean);
      try { return fn.apply(this, arguments); } finally { DB.combos = todos; }
    };
  }
  if (typeof combosSection === 'function') combosSection = comMostra(combosSection);
  if (typeof stageCombos === 'function') stageCombos = comMostra(stageCombos);
  if (typeof comboCard === 'function') {
    var _card = comboCard;
    comboCard = function (c) {
      var h = _card.apply(this, arguments);
      return c && c.escolha ? h.replace('➕ Colocar no carrinho', c.escolha.n > 1 ? '🧊 Escolher sabores' : '💨 Escolher essência') : h;
    };
  }

  /* ---------- janela de escolha ---------- */
  var css = document.createElement('style');
  css.textContent = '.ce-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px;margin:12px 0}' +
    '.ce{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border:2px solid #d9deea;border-radius:14px;background:#fff;color:#151a2c;text-align:center;font:inherit;cursor:pointer}' +
    '.ce img{height:92px;max-width:100%;object-fit:contain}.ce b{font-size:13.5px;line-height:1.2}.ce small{font-size:12px;font-weight:700;color:#0b7a3a}' +
    '.ce.on{border-color:#e3131b;box-shadow:0 0 0 2px rgba(227,19,27,.18)}.ce.fim{opacity:.45;filter:grayscale(1);cursor:not-allowed}.ce.fim small{color:#c1121f}' +
    '.ce-q{display:flex;align-items:center;gap:10px;margin-top:auto}.ce-q button{width:38px;height:38px;border-radius:50%;border:0;background:#e3131b;color:#fff;font-size:20px;line-height:1;cursor:pointer}' +
    '.ce-q button:disabled{background:#c9cfdd;cursor:not-allowed}.ce-q i{font-style:normal;font-weight:800;min-width:16px}' +
    '.ce-pe{position:sticky;bottom:-24px;margin-bottom:-24px;background:#fff;padding:8px 0 24px;z-index:2}.ce-pe .button:disabled{opacity:.5;cursor:not-allowed}';
  document.head.appendChild(css);
  var esc_ = null;   /* { id, qt: { produto: quantidade } } */
  function soma() { return Object.keys(esc_.qt).reduce(function (t, k) { return t + esc_.qt[k]; }, 0); }
  function reservado(id) {   /* o que já está no carrinho conta no estoque */
    var t = 0;
    Object.keys(cart).forEach(function (k) { try { expanded(k, cart[k]).forEach(function (x) { if (x[0] === id) t += x[1]; }); } catch (e) {} });
    return t;
  }
  function desenha() {
    var c = _combo(esc_.id); if (!c) { closeModal(); return; }
    var n = c.escolha.n, s = soma(), v = c.price;
    Object.keys(esc_.qt).forEach(function (k) { v += extra(c, k) * esc_.qt[k]; });
    var rolo = document.querySelector('#modal .modal'), topo = rolo ? rolo.scrollTop : 0;
    popup(c.name + ' · ' + (c.escolha.titulo || 'Escolha o sabor'),
      '<p class="page-summary" style="margin-top:0">' + esc(c.description) + '</p><div class="ce-grid">' + sabores(c).map(function (p) {
        var q = esc_.qt[p.id] || 0, sobra = estoque(p) - reservado(p.id), fim = sobra <= 0, x = extra(c, p.id);
        var nota = fim ? '<small>Esgotado</small>' : x ? '<small>+ ' + money(x) + '</small>' : '';
        var corpo = '<img src="' + img(p.id) + '" alt=""><b>' + esc(curto(p)) + '</b>' + nota;
        if (n === 1) return '<button type="button" class="ce' + (q ? ' on' : '') + (fim ? ' fim' : '') + '" data-ce="um" data-p="' + esc(p.id) + '"' + (fim ? ' disabled' : '') + ' aria-pressed="' + !!q + '">' + corpo + '</button>';
        return '<div class="ce' + (q ? ' on' : '') + (fim ? ' fim' : '') + '" style="cursor:default">' + corpo + '<div class="ce-q"><button type="button" data-ce="menos" data-p="' + esc(p.id) + '"' + (q ? '' : ' disabled') + ' aria-label="Menos ' + esc(curto(p)) + '">−</button><i>' + q +
          '</i><button type="button" data-ce="mais" data-p="' + esc(p.id) + '"' + (s >= n || q >= sobra ? ' disabled' : '') + ' aria-label="Mais ' + esc(curto(p)) + '">+</button></div></div>';
      }).join('') + '</div><div class="ce-pe"><div class="summary total"><span>' + (n > 1 ? s + ' de ' + n + ' escolhidos' : s ? 'Essência escolhida' : 'Escolha uma essência') + '</span><b>' + money(v) + '</b></div>' +
      '<button type="button" class="button red block" data-ce="ok"' + (s === n ? '' : ' disabled') + '>🛒 Colocar no carrinho</button></div>');
    rolo = document.querySelector('#modal .modal'); if (rolo) rolo.scrollTop = topo;
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('#modal [data-ce]');
    if (!b || !esc_ || b.disabled) return;
    ev.preventDefault(); ev.stopPropagation();
    var a = b.getAttribute('data-ce'), p = b.getAttribute('data-p'), c = _combo(esc_.id);
    if (!c) { closeModal(); return; }
    if (a === 'um') { esc_.qt = {}; esc_.qt[p] = 1; }
    if (a === 'mais' && soma() < c.escolha.n) esc_.qt[p] = (esc_.qt[p] || 0) + 1;
    if (a === 'menos' && esc_.qt[p]) { esc_.qt[p]--; if (!esc_.qt[p]) delete esc_.qt[p]; }
    if (a === 'ok') {
      if (soma() !== c.escolha.n) return;
      var ids = [];
      Object.keys(esc_.qt).sort().forEach(function (k) { for (var i = 0; i < esc_.qt[k]; i++) ids.push(k); });
      var chave = 'c:' + esc_.id + '~' + ids.join('+');
      esc_ = null; closeModal(); changeCart(chave, 1); return;
    }
    desenha();
  }, true);

  /* clicar em "colocar no carrinho" num combo com escolha abre a janela */
  var _change = changeCart;
  changeCart = function (key, delta) {
    if (String(key).indexOf('c:') === 0 && key.indexOf('~') < 0) {
      var c = _combo(key.slice(2));
      if (c && c.escolha) {
        if (delta > 0) { esc_ = { id: c.id, qt: {} }; desenha(); } else { delete cart[key]; saveCart(); render(); }
        return;
      }
    }
    return _change.apply(this, arguments);
  };
})();
