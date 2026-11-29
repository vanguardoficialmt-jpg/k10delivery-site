/* K10 Delivery · Estoque zerado some do site dos clientes (28/11/2026)
   Carregado só no site dos clientes (index.html), depois do app.js.
   - Produto com estoque K10 igual a 0 não aparece no catálogo, na busca, nas categorias,
     na página inicial nem nos anúncios, e não entra no carrinho.
   - Combo que leva algum produto com estoque 0 também some (não teria como entregar).
   - Estoque "não informado" (vazio) continua aparecendo, como antes.
   - O Portal da Equipe continua mostrando tudo. */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe') return;

  function zerado(p) { return !!p && p.stock10 !== null && p.stock10 !== undefined && p.stock10 !== '' && Number(p.stock10) <= 0; }
  function comboZerado(c) {
    return !!c && Array.isArray(c.items) && c.items.some(function (it) { return zerado(item(it[0])); });
  }

  /* produtos: tudo que lista produto no site passa por onlineOk */
  var _ok = onlineOk;
  onlineOk = function (p) { return zerado(p) ? false : _ok.apply(this, arguments); };

  /* combos */
  var _combo = combo;
  combo = function () { var c = _combo.apply(this, arguments); return c && comboZerado(c) ? undefined : c; };
  if (typeof stageCombos === 'function') {
    var _st = stageCombos;
    stageCombos = function () { return _st.apply(this, arguments).filter(function (c) { return !comboZerado(c); }); };
  }
  if (typeof combosSection === 'function') {
    var _cs = combosSection;
    combosSection = function () {
      var todos = DB.combos;
      DB.combos = todos.filter(function (c) { return !comboZerado(c); });
      try { return _cs.apply(this, arguments); } finally { DB.combos = todos; }
    };
  }
  if (typeof hcList === 'function') {
    var _hc = hcList;
    hcList = function () { return _hc.apply(this, arguments).filter(function (x) { return !zerado(x.p) && !comboZerado(x.cb); }); };
  }

  /* anúncios: pula a arte de produto com estoque 0 (o carrossel passa para a próxima) */
  function produtoDoAnuncio(a) {
    if (!a) return null;
    if (a.pid) return DB.products.find(function (p) { return p.id === a.pid; }) || null;
    if (/R\$/.test(a.alt || '')) return null;
    var termo = String(a.q || '').toLowerCase();
    if (!termo) return null;
    var achados = DB.products.filter(function (p) { return p.active && String(p.name || '').toLowerCase().indexOf(termo) >= 0; });
    return achados.length === 1 ? achados[0] : null;
  }
  function anuncioZerado(a) { return zerado(produtoDoAnuncio(a)); }
  var direcao = 1;
  if (typeof adShow === 'function') {
    var _show = adShow;
    adShow = function (onde, passo) { direcao = Number(passo) < 0 ? -1 : 1; try { return _show.apply(this, arguments); } finally { direcao = 1; } };
  }
  if (typeof adsStrip === 'function' && typeof ADS17 === 'object' && typeof adIdx === 'object') {
    var _strip = adsStrip;
    adsStrip = function (onde) {
      var lista = ADS17[onde] || [];
      if (!lista.length) return _strip.apply(this, arguments);
      var n = lista.length, i = ((adIdx[onde] || 0) % n + n) % n;
      for (var k = 0; k < n; k++) {
        var j = ((i + k * direcao) % n + n) % n;
        if (!anuncioZerado(lista[j])) { adIdx[onde] = j; return _strip.apply(this, arguments); }
      }
      return '';
    };
  }

  /* o carrinho guardado não pode ficar com produto que acabou */
  try {
    var mudou = false;
    Object.keys(cart).forEach(function (k) {
      if ((k.indexOf('p:') === 0 && zerado(item(k.slice(2)))) || (k.indexOf('c:') === 0 && !combo(k.slice(2)))) { delete cart[k]; mudou = true; }
    });
    if (mudou) saveCart();
  } catch (e) { /* carrinho vazio */ }

  try { render(); } catch (e) { /* primeira tela */ }
})();
