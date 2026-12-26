/* K10 Delivery · Finalizar fácil no celular (26/12/2026)
   Carregado só no site dos clientes, DEPOIS do vitrine-loja.js. Vale para telas de até 760 px; no computador nada muda.
   Não troca o caixa: só veste o caixa que já existe (form #checkoutForm). Quem valida e envia o pedido continua sendo o app.
   - A finalização ocupa a tela toda: some a barra de baixo e a barra "VER CARRINHO", que cobriam o botão de seguir.
   - Um botão verde grande, sempre à vista, dizendo qual é a próxima etapa; os números 1, 2, 3 saem.
   - "Complete seu pedido" (1ª etapa): sugestões que combinam com o carrinho, com foto, preço e um botão de "+".
   - "Leve também por pouco" (pagamento): itens baratos de boa margem, mostrando para quanto vai o total.
     As duas listas só mostram produto com estoque. Para mudar o que aparece: COM e BARATOS, logo abaixo.
   Para desligar: tirar a linha deste arquivo do index.html. */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe') return;
  if (typeof cartLines !== 'function' || typeof render !== 'function') return;

  var MINIMO = 1500;            /* pedido mínimo para entrega, em produtos (igual ao k10_criar_pedido no banco) */
  var CEL = window.matchMedia('(max-width:760px)'), root = document.documentElement;
  var cx = null, aberto = false, lista = null, baratos = null, rolo = 0, verPedido = false, etapaAntes = '', obs = null;

  var ETAPA = {
    receber:   { t: 'Entrega ou retirada', d: 'Toque na opção que você prefere.' },
    pagar:     { t: 'Pagamento',           d: 'Toque na forma de pagamento.' },
    dados:     { t: 'Seus dados',          d: 'Preencha para a gente achar você.' },
    conta:     { t: 'Sua conta',           d: 'É rápido e só precisa fazer uma vez.' },
    confirmar: { t: 'Conferir e confirmar', d: 'Está tudo certo? É só confirmar.' }
  };
  function rotulo(prox) {
    if (prox === 'pagar') return 'Continuar para o pagamento';
    if (prox === 'dados') return modo() === 'retirada' ? 'Continuar para seus dados' : 'Continuar para o endereço';
    if (prox === 'conta') return 'Continuar para sua conta';
    return 'Continuar e conferir o pedido';
  }
  function modo() { try { return mode === 'retirada' ? 'retirada' : 'entrega'; } catch (e) { return 'entrega'; } }
  function H(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- sugestões ---------- */
  var S = {   /* código do produto → por que ele aparece */
    'gelo-3kg': 'Para gelar', 'carvao-3kg': 'Para o churrasco', 'doritos': 'Para beliscar', 'batata-keleek': 'Para beliscar',
    'cheetos-requeijao': 'Para beliscar', 'cheetos-parmesao': 'Para beliscar', 'keleek': 'Para beliscar', 'coca-2l': 'Para a turma', 'coca-lata': 'Bem gelada',
    'guarana-2l': 'Para a turma', 'redbull': 'Para dar energia', 'monster': 'Para dar energia', 'vulcano': 'Para misturar',
    'gelo-sab-cozumel': 'Gelo de sabor', 'gelo-sab-limao': 'Gelo de sabor', 'gelo-sab-agua-de-coco': 'Gelo de sabor', 'gelo-sab-melancia': 'Gelo de sabor',
    'copo-700ml': 'Para servir', 'lebrinha-500': 'Para hidratar', 'halls': 'Para refrescar', 'bolacha-mousse': 'Um docinho',
    'bic-pequeno': 'Não esqueça o fogo', 'fosforo': 'Não esqueça o fogo', 'carvao-narguile': 'Para o narguilé', 'papel-aluminio': 'Para o narguilé'
  };
  var COM = {
    cerveja:   ['gelo-3kg', 'gelo-sab-limao', 'doritos', 'carvao-3kg', 'coca-2l', 'cheetos-requeijao', 'batata-keleek', 'redbull'],
    destilado: ['c:combo-gelo-sabor', 'gelo-sab-agua-de-coco', 'redbull', 'vulcano', 'gelo-sab-cozumel', 'coca-2l', 'doritos', 'gelo-3kg'],
    refri:     ['gelo-3kg', 'doritos', 'cheetos-requeijao', 'batata-keleek', 'bolacha-mousse', 'keleek'],
    carvao:    ['fosforo', 'gelo-3kg', 'coca-2l', 'doritos', 'guarana-2l'],
    narguile:  ['carvao-narguile', 'papel-aluminio', 'redbull', 'coca-lata', 'bic-pequeno', 'doritos'],
    cigarro:   ['bic-pequeno', 'halls', 'redbull', 'coca-lata', 'lebrinha-500'],
    lanche:    ['coca-lata', 'coca-2l', 'guarana-2l', 'bolacha-mousse', 'redbull'],
    geral:     ['gelo-3kg', 'doritos', 'coca-2l', 'redbull', 'batata-keleek', 'cheetos-requeijao']
  };
  /* etapa do pagamento: até R$ 5, do que deixa mais margem para o que deixa menos */
  var BARATOS = ['lebrinha-500', 'copo-700ml', 'trident', 'halls', 'guarana-lata', 'gelo-sab-limao', 'purissima', 'keleek', 'coca-lata'], QTOS = 3;
  function tipo(p) {
    var id = String(p.id), c = String(p.category || '');
    if (/^ess-|narguile|^papel-aluminio/.test(id)) return 'narguile';
    if (/^carvao/.test(id)) return 'carvao';
    if (/^gelo/.test(id)) return 'geral';
    if (/caixinha|cerveja|long neck|garrafa/i.test(c)) return 'cerveja';
    if (/destilado/i.test(c)) return 'destilado';
    if (/tabacaria/i.test(c)) return 'cigarro';
    if (/refriger|energ|água/i.test(c)) return 'refri';
    return 'lanche';
  }
  function prod(id) { try { var p = item(id); return p && onlineOk(p) ? p : null; } catch (e) { return null; } }
  function noCarrinho(id) { return cartLines().some(function (l) { return l.key === 'p:' + id || (l.components || []).some(function (x) { return x[0] === id; }); }); }
  function comboGelo() {
    try {
      var c = combo('combo-gelo-sabor'); if (!c || !c.escolha) return null;
      var ps = DB.products.filter(function (p) { return String(p.id).indexOf(c.escolha.prefixo) === 0 && prod(p.id); });
      var tem = ps.reduce(function (t, p) { return t + (Number(p.stock10) || 0); }, 0);
      if (tem < c.escolha.n) return null;
      var de = Math.min.apply(null, ps.map(function (p) { return p.price10; })) * c.escolha.n;
      return { key: 'c:' + c.id, nome: c.name, porque: 'Escolha os sabores', preco: c.price, de: de > c.price ? de : 0, foto: ps[0].id, escolhe: true };
    } catch (e) { return null; }
  }
  function monta() {
    var tipos = [], out = [], visto = {};
    cartLines().forEach(function (l) {
      var ids = l.key.indexOf('p:') === 0 ? [l.key.slice(2)] : (l.components || []).map(function (x) { return x[0]; });
      ids.forEach(function (i) { var p = item(i), t = p && tipo(p); if (t && tipos.indexOf(t) < 0) tipos.push(t); });
    });
    var filas = tipos.map(function (t) { return COM[t]; }).concat([COM.geral]);
    function poe(id) {
      if (visto[id] || out.length >= 8) return; visto[id] = 1;
      if (id.indexOf('c:') === 0) { var c = comboGelo(); if (c && !cartLines().some(function (l) { return /^c:combo-gelo-sabor/.test(l.key); })) out.push(c.key); return; }
      if (prod(id) && !noCarrinho(id)) out.push('p:' + id);
    }
    /* reveza entre os tipos do carrinho; o geral só completa */
    var esp = filas.slice(0, -1), max = Math.max.apply(null, [0].concat(esp.map(function (f) { return f.length; })));
    for (var i = 0; i < max; i++) esp.forEach(function (f) { if (f[i]) poe(f[i]); });
    if (out.length < 4) COM.geral.forEach(poe);
    return out;
  }
  function dados(key) {
    if (key.indexOf('c:') === 0) return comboGelo();
    var p = prod(key.slice(2)); if (!p) return null;
    return { key: key, nome: p.name, porque: S[p.id] || 'Combina com seu pedido', preco: p.price10, de: Number(p.promoFrom) > p.price10 ? Number(p.promoFrom) : 0, foto: p.id };
  }
  function botao(k, s, q) {
    if (!q) return '<button type="button" class="ff-mais" data-action="add" data-id="' + H(k) + '" aria-label="Adicionar ' + H(s.nome) + '">+</button>';
    return '<span class="ff-q"><button type="button" data-action="qty" data-id="' + H(k) + '" data-delta="-1" aria-label="Tirar um ' + H(s.nome) + '">−</button><b>' + q + '</b>' +
      '<button type="button" data-action="qty" data-id="' + H(k) + '" data-delta="1" aria-label="Mais um ' + H(s.nome) + '">+</button></span>';
  }
  function fotoDe(s) {
    var src = ''; try { src = img(s.foto); } catch (e) {}
    return !src || /^data:image\/gif/.test(src) ? 'assets/img/produtos/' + s.foto + '.webp' : src;
  }
  function totalAgora() { var t = cartTotal(); try { if (window.K10Taxa && K10Taxa.ativa()) t += K10Taxa.fee(modo()); else if (modo() === 'entrega' && t < DB.settings.freeShipping) t += Number(DB.settings.fee) || 0; } catch (e) {} return t; }
  /* pagamento: "+ R$ 4,00 · seu total vai para R$ 52,00" */
  function htmlBaratos() {
    if (!baratos) baratos = BARATOS.filter(function (id) { return prod(id) && !noCarrinho(id); }).slice(0, QTOS).map(function (id) { return 'p:' + id; });
    var tot = totalAgora();
    var h = baratos.map(function (k) {
      var s = dados(k), q = cart[k] || 0; if (!s) return '';
      return '<li class="ff-lin' + (q ? ' tem' : '') + '"><img src="' + H(fotoDe(s)) + '" alt="" decoding="async"><span class="ff-ltx"><b>' + H(s.nome) + '</b>' +
        (q ? '<span class="ff-so">' + money(s.preco * q) + '</span><small>✓ No seu pedido</small>'
           : '<span class="ff-so">+ ' + money(s.preco) + '</span><small>Total vai para <b>' + money(tot + s.preco) + '</b></small>') +
        '</span>' + botao(k, s, q) + '</li>';
    }).join('');
    return h ? '<h4>Leve também por pouco</h4><ul class="ff-linhas">' + h + '</ul>' : '';
  }
  function htmlSug() {
    if (!lista) lista = monta();
    var h = lista.map(function (k) {
      var s = dados(k); if (!s) return '';
      var q = cart[k] || 0, src = fotoDe(s);
      return '<li class="ff-card' + (q ? ' tem' : '') + '">' + (s.de ? '<em class="ff-off">-' + Math.round((1 - s.preco / s.de) * 100) + '%</em>' : '') +
        '<img src="' + H(src) + '" alt="" loading="lazy" decoding="async"><small>' + H(s.porque) + '</small><b class="ff-nome">' + H(s.nome) + '</b>' +
        '<span class="ff-pe"><span class="ff-preco">' + (s.de ? '<s>' + money(s.de) + '</s>' : '') + money(q ? s.preco * q : s.preco) + '</span>' + (q ? '' : botao(k, s, 0)) + '</span>' + (q ? botao(k, s, q) : '') + '</li>';
    }).join('');
    return h ? '<h4>Complete seu pedido</h4><ul class="ff-lista">' + h + '</ul>' : '';
  }

  /* ---------- veste o caixa a cada redesenho ---------- */
  function novo(tag, cls, html) { var e = document.createElement(tag); e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function falta() { return modo() === 'entrega' ? Math.max(0, MINIMO - cartTotal()) : 0; }
  function veste() {
    var box = cx.querySelector('.kl-cx-box'); if (!box || box.querySelector('.ff-top')) return;
    var et = box.querySelector('.kl-cx-etapa:not([hidden]):not(.velha)'); if (!et) return;
    var ks = [].map.call(box.querySelectorAll('.kl-cx-etapa:not(.velha)'), function (e) { return e.getAttribute('data-k'); });
    var k = et.getAttribute('data-k'), i = ks.indexOf(k), E = ETAPA[k] || { t: '', d: '' }, prox = ks[i + 1];
    if (k !== etapaAntes) { verPedido = false; if (etapaAntes) et.classList.add('ff-entra'); etapaAntes = k; }
    cx.setAttribute('data-ff', k);

    /* topo: voltar + nome da etapa + barrinha */
    var top = novo('div', 'ff-top',
      '<button type="button" class="ff-volta" data-kc="' + (i ? 'ant' : 'voltar') + '" aria-label="' + (i ? 'Voltar para ' + H((ETAPA[ks[i - 1]] || {}).t) : 'Voltar para a loja') + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<span class="ff-tit"><b>' + H(E.t) + '</b><small>Etapa ' + (i + 1) + ' de ' + ks.length + '</small></span>' +
      '<span class="ff-barra" aria-hidden="true">' + ks.map(function (x, n) { return '<i' + (n <= i ? ' class="on"' : '') + '></i>'; }).join('') + '</span>');
    box.insertBefore(top, box.firstChild);

    /* explicação curta embaixo da pergunta */
    var tt = et.querySelector('.kl-cx-tt');
    if (tt) tt.insertAdjacentElement('afterend', novo('p', 'ff-dica', H(E.d)));
    et.querySelectorAll('.kl-cx-nota').forEach(function (n) { if (/no passo \d/.test(n.textContent)) n.textContent = '📍 O endereço você informa daqui a pouco.'; });

    /* rodapé: total + um botão só */
    var nav = box.querySelector('.kl-cx-nav');
    if (nav) {
      var tot = box.querySelector('.kl-cx-tv [data-k10tot]'), f = k === 'receber' ? falta() : 0;
      var calc = modo() === 'entrega' && window.K10Taxa && K10Taxa.ativa() && !K10Taxa.cotacao();
      if (tot) nav.insertBefore(novo('div', 'ff-tot', '<span>Total' + (calc ? ' <small>+ entrega</small>' : '') + '</span><b data-k10tot="' + H(tot.getAttribute('data-k10tot')) + '">' + H(tot.textContent) + '</b>'), nav.firstChild);
      if (f) nav.insertBefore(novo('p', 'ff-min', 'Faltam <b>' + money(f) + '</b> para o pedido mínimo de entrega (' + money(MINIMO) + ').'), nav.firstChild);
      var seg = nav.querySelector('.seg'), fim = nav.querySelector('.fim');
      if (seg && !(k === 'conta' && /conta|Entrar/i.test(seg.textContent) && !/^Ir para/.test(seg.textContent))) seg.textContent = rotulo(prox);
      else if (seg) seg.textContent = seg.textContent.replace(/\s*›\s*$/, '');
      if (fim && !fim.disabled) { var s = fim.querySelector('span'); fim.textContent = s && /pagar/.test(fim.textContent) ? 'Confirmar e pagar' : 'Confirmar pedido'; }
    }

    /* resumo do pedido: aberto no começo e no fim; no meio fica recolhido */
    var lado = box.querySelector('.kl-cx-lado');
    if (lado) {
      var meio = k !== 'receber' && k !== 'confirmar';
      if (meio) {
        var n = box.querySelector('.kl-cx-rh span');
        var bt = novo('button', 'ff-ver', '<span>🛒 Ver meu pedido <small>' + H(n ? n.textContent : '') + '</small></span><i aria-hidden="true">⌄</i>');
        bt.type = 'button'; bt.setAttribute('aria-expanded', String(verPedido));
        bt.addEventListener('click', function () { verPedido = !verPedido; lado.classList.toggle('ff-fechado', !verPedido); bt.setAttribute('aria-expanded', String(verPedido)); });
        lado.insertBefore(bt, lado.firstChild); lado.classList.toggle('ff-fechado', !verPedido);
      }
      var mais = lado.querySelector('.kl-cx-mais');
      if (mais) { mais.querySelector('.kl-cx-mtx').innerHTML = '<b>Adicionar mais produtos</b>'; }
      /* desconto de cada item, quando tem preço antigo cadastrado */
      var ls = cartLines();
      lado.querySelectorAll('.kl-cx-itens > li').forEach(function (li, j) {
        var l = ls[j], p = l && l.key.indexOf('p:') === 0 && item(l.key.slice(2));
        if (p && Number(p.promoFrom) > l.price) { var un = li.querySelector('.kl-cx-un'); if (un) un.innerHTML = '<s>' + money(+p.promoFrom) + '</s> <b class="ff-verde">' + money(l.price) + ' / un.</b>'; }
      });
      if (k === 'pagar') {
        var hb = htmlBaratos();
        if (hb) { var sb = novo('section', 'ff-sug', hb); sb.setAttribute('aria-label', 'Leve também'); et.appendChild(sb); }
      }
      if (k === 'receber') {
        var h = htmlSug();
        if (h) {
          var sg = novo('section', 'ff-sug', h); sg.setAttribute('aria-label', 'Sugestões para o seu pedido');
          lado.insertBefore(sg, lado.firstChild);
          var ul = sg.querySelector('.ff-lista'); ul.scrollLeft = rolo;
          ul.addEventListener('scroll', function () { rolo = ul.scrollLeft; }, { passive: true });
        }
      }
    }
  }
  function acabaAnimacao() {   /* no celular a troca é direta, sem o giro em 3D */
    try { cx.getAnimations({ subtree: true }).forEach(function (a) { if (!(window.CSSAnimation && a instanceof CSSAnimation)) a.finish(); }); } catch (e) {}
  }
  function sync() {
    var c = document.querySelector('.kl-cx');
    if (c && c !== cx) {
      cx = c; if (obs) obs.disconnect();
      obs = new MutationObserver(sync);
      obs.observe(cx, { childList: true, attributes: true, attributeFilter: ['hidden'] });
      if (cx.parentNode) obs.observe(cx.parentNode, { attributes: true, attributeFilter: ['class'] });
      cx.addEventListener('click', trava, true);
    }
    var on = !!(cx && cx.isConnected && !cx.hidden && CEL.matches && cx.querySelector('.kl-cx-box'));
    if (cx && CEL.matches) acabaAnimacao();
    if (on && cx.hidden) on = false;            /* terminar a animação de fechar esconde o caixa na hora */
    if (on !== aberto) { aberto = on; root.classList.toggle('k10-ff', on); if (on) { lista = baratos = null; rolo = 0; etapaAntes = ''; } }
    if (on) veste();
  }
  /* pedido abaixo do mínimo: avisa aqui, em vez de deixar o cliente chegar no fim para descobrir */
  function trava(ev) {
    var b = ev.target.closest && ev.target.closest('[data-kc="prox"]');
    if (!b || !aberto) return;
    var k = cx.getAttribute('data-ff');
    if (k === 'dados') { travaMapa(ev); return; }
    if (k !== 'receber' || !falta()) return;
    ev.preventDefault(); ev.stopPropagation();
    try { toast('Faltam ' + money(falta()) + ' para o pedido mínimo de entrega. Escolha mais um produto ou retire na loja.', true); } catch (e) {}
    var s = cx.querySelector('.ff-sug'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* endereço preenchido, mas sem o ponto no mapa: o pedido seria recusado só no último botão; avisa já aqui */
  function travaMapa(ev) {
    if (window.K10_PREVIA || modo() !== 'entrega' || !window.K10Taxa || !K10Taxa.ativa()) return;
    var et = cx.querySelector('.kl-cx-etapa[data-k="dados"]'), geo = cx.querySelector('.k10-geo');
    if (!geo || !et || [].some.call(et.querySelectorAll('input'), function (i) { return !i.checkValidity(); })) return;   /* campo faltando: o caixa já avisa */
    var q = K10Taxa.cotacao(); if (q && !q.fora) return;
    ev.preventDefault(); ev.stopPropagation();
    var m = q ? 'Esse local fica fora da área de entrega. Volte e escolha Retirar na loja.'
      : /calculando/.test(K10Taxa.texto()) ? 'Calculando a taxa de entrega. Toque de novo em instantes.'
      : 'Falta marcar no mapa o local da entrega. Toque em "Usar minha localização" ou arraste o pino até o portão.';
    try { toast(m, true); } catch (e) {}
    geo.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  /* aqui o "+" já vira quantidade na hora: só aparecem os avisos de erro */
  if (typeof toast === 'function') {
    var _t = toast;
    toast = function (m, erro) { var r = _t.apply(this, arguments), el = document.getElementById('toast'); if (el) el.classList.toggle('ff-erro', !!erro); return r; };
  }

  var _r = render;
  render = function () { var r = _r.apply(this, arguments); try { sync(); } catch (e) { console.warn('finalizar-facil', e); } return r; };
  if (CEL.addEventListener) CEL.addEventListener('change', function () {
    /* girou a tela: tira a roupa e deixa o caixa se redesenhar */
    if (aberto || (cx && !cx.hidden)) { try { render(); } catch (e) {} }
  });

  /* ---------- visual ---------- */
  var R = 'html.k10-ff #app .kl-cx.kl-cx.kl-cx ';
  var css = [
    'html.k10-ff,html.k10-ff body{overflow:hidden!important}',
    'html.k10-ff :is(header.top,.nav,.mobile-nav,#k10Barra,footer.footer,.kl-seta,.kl-hint,.kl-mini,.kl-vira,.kl-cta){visibility:hidden!important}',
    'html.k10-ff .toast{bottom:auto!important;top:calc(76px + env(safe-area-inset-top))!important;left:16px!important;right:16px!important;max-width:none!important}',
    'html.k10-ff #app .kl-cx.kl-cx.kl-cx{position:fixed;inset:0;z-index:70;container-type:normal;perspective:none;background:#f2f3f5;--v:#0b7f3f;--t:#1b1e25;--c:#5b6270;--l:#dfe2e8;--k:#c40d16}',
    R + ':is(.kl-cx-brilho,.kl-cx-aura,.kl-cx-led,.kl-cx-top,.kl-cx-num,.kl-cx-frete,.kl-cx-btn.volta,.kl-cx-nav>span:empty,.velha){display:none!important}',
    R + '.kl-cx-box{position:absolute;inset:0;padding:0;gap:0;border:0;border-radius:0;box-shadow:none;background:#f2f3f5;color:var(--t);font:400 16px/1.4 Inter,system-ui,sans-serif;transform:none}',
    R + ':is(.kl-cx-box,.kl-cx-res)::before{display:none}',
    R + 'input{color-scheme:light}',
    'html.k10-ff .toast:not(.ff-erro){display:none!important}',
    R + 'button{touch-action:manipulation;-webkit-tap-highlight-color:transparent;text-shadow:none}',
    R + ':is(button,input):focus-visible{outline:3px solid #1f6feb;outline-offset:2px}',
    /* topo */
    R + '.ff-top{flex:0 0 auto;display:grid;grid-template-columns:48px 1fr;align-items:center;gap:0 6px;padding:calc(8px + env(safe-area-inset-top)) 16px 12px 6px;background:var(--k);color:#fff}',
    R + '.ff-volta{width:48px;height:48px;padding:0;border:0;background:none;color:#fff;border-radius:50%;display:grid;place-items:center}',
    R + '.ff-volta svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}',
    R + '.ff-tit b{display:block;font-size:19px;line-height:1.2;font-weight:800}',
    R + '.ff-tit small{font-size:13.5px;color:#fff}',
    R + '.ff-barra{grid-column:1/-1;display:flex;gap:6px;margin:8px 0 0 10px}',
    R + '.ff-barra i{flex:1;height:5px;border-radius:3px;background:rgba(255,255,255,.32)}' + R + '.ff-barra i.on{background:#fff}',
    /* miolo */
    R + '.kl-cx-corpo{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px;margin:0;padding:18px 16px 20px;overflow:hidden auto;overscroll-behavior:contain}',
    R + '.kl-cx-etapas{order:1;flex:0 0 auto;overflow:visible;perspective:none}',
    R + '.kl-cx-etapa{gap:12px;min-height:0;transform:none}',
    '@media (prefers-reduced-motion:no-preference){' + R + '.ff-entra{animation:ffEntra .24s ease-out}}@keyframes ffEntra{from{opacity:0;transform:translateX(22px)}}',
    R + '.kl-cx-tt{margin:0;display:block;font:800 22px/1.2 Inter,system-ui,sans-serif;color:var(--t);text-shadow:none}',
    R + '.ff-dica{margin:-6px 0 2px;color:var(--c);font-size:15.5px}',
    R + '.kl-cx-nota{margin:0;padding:0;background:none;border:0;color:var(--c);font-size:14.5px;line-height:1.4}' + R + '.kl-cx-nota b{color:var(--t)}',
    /* opções: linhas grandes com bolinha de escolha */
    R + '.kl-cx-ops{display:flex!important;flex-direction:column;gap:10px;flex:0 0 auto}',
    R + '.kl-cx-op{display:flex!important;flex-direction:row!important;align-items:center;justify-content:flex-start!important;gap:14px!important;width:100%;min-height:76px;padding:12px 52px 12px 14px!important;text-align:left!important;background:#fff;color:var(--t);border:2px solid var(--l);border-radius:14px;box-shadow:none;transform:none;position:relative}',
    R + '.kl-cx-op.on{border-color:var(--v);background:#f0faf4}',
    R + '.kl-cx-op::after,' + R + '.kl-cx-op.on::after{content:"";position:absolute;top:50%!important;right:14px!important;left:auto;bottom:auto;width:26px;height:26px;margin:-13px 0 0;box-sizing:border-box;border:2px solid #aab0bc;border-radius:50%;background:#fff;box-shadow:none;transform:none;opacity:1;animation:none}',
    R + '.kl-cx-op.on::after{border-color:var(--v);background:var(--v) url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23fff\' stroke-width=\'3.6\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M5 12.5l4.5 4.5L19 7.5\'/%3E%3C/svg%3E") center/18px no-repeat}',
    R + '.kl-cx-anel{flex:0 0 46px;width:46px;height:46px;display:grid;place-items:center;font-size:25px;background:#f2f3f5;border:0;border-radius:12px;box-shadow:none;color:var(--v)}',
    R + '.kl-cx-optx{text-align:left;display:flex;flex-direction:row;justify-content:flex-start;flex-wrap:wrap;align-items:center;gap:2px 8px;min-width:0;flex:1}',
    R + '.kl-cx-optx b{flex:0 0 auto;width:auto;text-align:left;font-size:18px;font-weight:800;color:var(--t);line-height:1.2}',
    R + '.kl-cx-optx small{text-align:left;order:3;flex:0 0 100%;font-size:14.5px;color:var(--c);line-height:1.3;opacity:1}',
    R + '.kl-cx-chip{font-size:13px;font-weight:700;line-height:1;padding:5px 8px;border-radius:7px;border:0;background:#e8eaee;color:var(--t);white-space:nowrap;box-shadow:none}' + R + '.kl-cx-chip.livre{background:#d8f2e2;color:#075c2c}' + R + '.kl-cx-chip.k10-tx-fora{background:#fee2e2;color:#991b1b}',
    /* pagar agora / na entrega · criar conta / já tenho */
    R + '.kl-cx-ttl{display:flex;flex-direction:column;align-items:stretch;gap:12px}',
    R + '.kl-cx-seg{display:grid!important;grid-template-columns:1fr 1fr;gap:4px;width:100%;max-width:none;margin:0;padding:4px;box-sizing:border-box;background:#e2e5ea;border:0;border-radius:13px;box-shadow:none}',
    R + '.kl-cx-seg button{min-height:50px;padding:6px;border:0;border-radius:10px;background:none;color:#3c424e;font-size:15px;font-weight:700;line-height:1.2;box-shadow:none}',
    R + '.kl-cx-seg button.on{background:#fff;color:var(--t);box-shadow:0 1px 3px rgba(20,25,40,.22)}',
    /* campos */
    R + '.kl-cx-campos{display:grid;grid-template-columns:repeat(6,1fr);gap:14px 10px}',
    R + '.kl-cx-f{display:flex;flex-direction:column;gap:6px;min-width:0}',
    R + '.kl-cx-f>span{font-size:15px;font-weight:700;color:var(--t);opacity:1;text-transform:none;letter-spacing:0}' + R + '.kl-cx-f em{font-style:normal;font-weight:400;color:var(--c)}',
    R + '.kl-cx-box .kl-cx-f input:not([type=checkbox]):not([type=radio]):not([type=range]){width:100%;height:54px!important;padding:0 14px!important;font-size:17px!important;background:#fff!important;color:var(--t)!important;border:1.5px solid #aab0bc!important;border-radius:12px!important;box-shadow:none!important;box-sizing:border-box}',
    R + '.kl-cx-f input::placeholder{color:#737a87!important;opacity:1}',
    R + '.kl-cx-chk{display:flex;align-items:flex-start;gap:12px;margin:0;padding:14px;background:#fff;border:1.5px solid var(--l);border-radius:12px;font-size:15px;line-height:1.4;color:var(--t)}',
    R + '.kl-cx-chk input{flex:0 0 26px;width:26px;height:26px;margin:0;accent-color:var(--v)}',
    R + '.kl-cx-link{color:#0b57c4;font:inherit;font-weight:700;text-decoration:underline;padding:0;border:0;background:none}',
    R + '.kl-cx-mod{margin:0;text-align:center;font-size:13.5px;color:var(--c)}',
    R + '.kl-cx-pausa{margin:0;padding:12px 14px;border-radius:12px;background:#fdecec;color:#8c1118;font-size:15px;border:0}',
    R + '.kl-cx-contaok{display:flex;gap:14px;align-items:center;padding:14px;background:#fff;border:2px solid var(--v);border-radius:14px;color:var(--t)}' + R + '.kl-cx-contaok :is(b,small){display:block;color:inherit}',
    /* conferir */
    R + '.kl-cx-rev{display:flex;flex-direction:column;gap:0;margin:0;padding:0 14px;list-style:none;background:#fff;border:1.5px solid var(--l);border-radius:14px}',
    R + '.kl-cx-rev li{padding:12px 0;background:none;border:0;border-radius:0;box-shadow:none}' + R + '.kl-cx-rev li+li{border-top:1px solid var(--l)}',
    R + '.kl-cx-rh4{display:flex;align-items:center;justify-content:flex-start;font-size:14.5px;font-weight:600;color:var(--c);text-transform:none;letter-spacing:0}',
    R + '.kl-cx-rt{display:block;font-size:16.5px;font-weight:700;color:var(--t);overflow-wrap:anywhere;white-space:normal}',
    R + '.kl-cx-alt{margin-left:auto;min-height:44px;padding:0 0 0 14px;border:0;background:none;color:#0b57c4;font-size:15px;font-weight:700;text-transform:none;text-decoration:none}' + R + '.kl-cx-alt::first-letter{text-transform:uppercase}',
    /* resumo */
    R + '.kl-cx-lado{order:2;display:flex;flex-direction:column;gap:14px;flex:0 0 auto;width:auto}',
    R + '.kl-cx-lado.ff-fechado>:not(.ff-ver){display:none}',
    R + '.ff-ver{display:flex;align-items:center;justify-content:space-between;min-height:52px;padding:0 16px;background:#fff;border:1.5px solid var(--l);border-radius:14px;color:var(--t);font-size:16px;font-weight:700}' + R + '.ff-ver small{font-size:14.5px;font-weight:400;color:var(--c)}' + R + '.ff-ver i{font-style:normal;font-size:20px;line-height:1}' + R + '.ff-ver[aria-expanded=true] i{transform:rotate(180deg)}',
    R + '.kl-cx-res{padding:14px;background:#fff;border:1.5px solid var(--l);border-radius:14px;box-shadow:none;color:var(--t)}',
    R + '.kl-cx-rh{display:flex;justify-content:space-between;align-items:baseline;border:0;padding:0 0 4px;color:var(--t)}' + R + '.kl-cx-rh b{font-size:18px;font-weight:800;color:var(--t)}' + R + '.kl-cx-rh span{font-size:14.5px;color:var(--c)}',
    R + '.kl-cx-itens{max-height:none;margin:0;padding:0;overflow:visible;display:block;list-style:none}',
    R + '.kl-cx-itens li{display:grid;grid-template-columns:54px 1fr auto;gap:4px 12px;align-items:center;padding:12px 0;margin:0;background:none;border:0;border-radius:0;box-shadow:none}' + R + '.kl-cx-itens li+li{border-top:1px solid var(--l)}',
    R + '.kl-cx-ft{grid-row:1/3;width:54px;height:54px;background:#fff;border:0;border-radius:10px;box-shadow:none}' + R + '.kl-cx-ft img{width:100%;height:100%;object-fit:contain}',
    R + '.kl-cx-inf{grid-column:2/4;min-width:0}',
    R + '.kl-cx-in{display:block;font-size:16px;font-weight:700;line-height:1.25;color:var(--t);white-space:normal;overflow:visible}',
    R + '.kl-cx-un{display:block;font-size:14px;color:var(--c)}' + R + '.ff-verde{color:var(--v)}',
    R + '.kl-cx-q{grid-column:2;justify-self:start}' + R + '.kl-cx-iv{grid-column:3;font-size:17px;font-weight:800;color:var(--t);text-align:right}',
    R + ':is(.kl-cx-q,.ff-q){display:inline-flex;align-items:center;gap:0;padding:0;background:#fff;border:1.5px solid #c3c8d1;border-radius:11px;box-shadow:none}',
    R + ':is(.kl-cx-q,.ff-q) button{width:44px;height:42px;padding:0;border:0;background:none;color:var(--k);font-size:24px;font-weight:600;line-height:1;box-shadow:none}',
    R + ':is(.kl-cx-q,.ff-q) b{min-width:24px;text-align:center;font-size:17px;font-weight:800;color:var(--t)}',
    R + '.kl-cx-tot{display:block;margin-top:2px;padding-top:12px;border-top:1px solid var(--l);background:none}',
    R + '.kl-cx-sub{display:flex;flex-direction:column;gap:4px}' + R + '.kl-cx-sub>span{display:flex;justify-content:space-between;font-size:15.5px;color:var(--c)}' + R + '.kl-cx-sub b{color:var(--t)}' + R + '.kl-cx-sub b.g{color:var(--v)}',
    R + '.kl-cx-tv{display:none}',
    R + '.kl-cx-mais{display:flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:8px 14px;background:#fff;border:1.5px solid var(--k);border-radius:14px;box-shadow:none;color:var(--k);animation:none}' + R + '.kl-cx-mais::before,' + R + '.kl-cx-mais::after,' + R + '.kl-cx-mseta{display:none}',
    R + '.kl-cx-mic{width:auto;height:auto;flex:0 0 auto;background:none;border:0;box-shadow:none;color:var(--k);font-size:24px;line-height:1}' + R + '.kl-cx-mtx{flex:0 1 auto}' + R + '.kl-cx-mtx b{font-size:16px;font-weight:700;color:var(--k);text-transform:none;letter-spacing:0}',
    /* sugestões */
    R + '.ff-sug{min-width:0}' + R + '.ff-sug h4{margin:4px 0 10px;font:800 19px/1.2 Inter,system-ui,sans-serif;color:var(--t)}',
    R + '.ff-lista{display:flex;gap:10px;margin:0 -16px;padding:2px 16px 6px;list-style:none;overflow:auto hidden;scroll-snap-type:x proximity;scroll-padding-left:16px;scrollbar-width:none}' + R + '.ff-lista::-webkit-scrollbar{display:none}',
    R + '.ff-card{position:relative;flex:0 0 148px;scroll-snap-align:start;display:flex;flex-direction:column;box-sizing:border-box;padding:10px;background:#fff;border:1.5px solid var(--l);border-radius:14px}' + R + '.ff-card.tem{border-color:var(--v)}',
    R + '.ff-card img{width:100%;height:92px;object-fit:contain;margin-bottom:8px}',
    R + '.ff-card small{font-size:13px;color:var(--c);line-height:1.2}',
    R + '.ff-nome{font-size:15px;font-weight:700;line-height:1.25;color:var(--t);margin:2px 0 6px}',
    R + '.ff-pe{margin-top:auto;display:flex;align-items:flex-end;justify-content:space-between;gap:4px}',
    R + '.ff-preco{font-size:17px;font-weight:800;color:var(--t);line-height:1.2;padding-bottom:3px}' + R + '.ff-preco s{display:block;font-size:13.5px;font-weight:400;color:var(--c)}',
    R + '.ff-off{position:absolute;top:8px;left:8px;padding:4px 7px;border-radius:7px;background:var(--v);color:#fff;font:800 13px/1 Inter,system-ui,sans-serif}',
    R + '.ff-mais{flex:0 0 48px;width:48px;height:48px;padding:0 0 3px;border:0;border-radius:50%;background:var(--v);color:#fff;font:600 31px/1 Inter,system-ui,sans-serif;box-shadow:0 2px 6px rgba(11,127,63,.3)}' + R + '.ff-mais:active{background:#075c2c;transform:scale(.94)}',
    R + '.ff-card .ff-q{margin-top:8px;height:48px;box-sizing:border-box;justify-content:space-between;border-color:var(--v)}',
    R + '.ff-linhas{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px}',
    R + '.ff-lin{display:flex;align-items:center;gap:12px;padding:10px 12px;background:#fff;border:1.5px solid var(--l);border-radius:14px}' + R + '.ff-lin.tem{border-color:var(--v);background:#f0faf4}',
    R + '.ff-lin img{flex:0 0 58px;width:58px;height:58px;object-fit:contain;mix-blend-mode:multiply}',
    R + '.ff-ltx{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}' + R + '.ff-ltx>b{font-size:15.5px;line-height:1.25}' + R + '.ff-so{font-size:17px;font-weight:800;color:var(--v)}' + R + '.ff-ltx small{font-size:14px;color:var(--c)}' + R + '.ff-ltx small b{color:var(--t)}',
    R + '.ff-lin .ff-q button{width:40px;height:46px}',
    /* rodapé */
    R + '.kl-cx-main{display:flex!important;flex-direction:column;gap:12px;flex:0 0 auto;order:1;overflow:visible;min-width:0}',
    R + '.kl-cx-nav{position:fixed;left:0;right:0;bottom:0;z-index:5;margin:0;display:grid;grid-template-columns:1fr;gap:8px;padding:10px 16px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid var(--l);box-shadow:0 -4px 14px rgba(20,25,40,.08)}',
    R + '.ff-tot{display:flex;justify-content:space-between;align-items:baseline;font-size:16px;color:var(--t)}' + R + '.ff-tot b{font-size:22px;font-weight:800}' + R + '.ff-tot small{font-size:14px;color:var(--c)}',
    R + '.ff-min{margin:0;padding:9px 12px;border-radius:10px;background:#fff3d6;color:#694400;font-size:14.5px}',
    R + '.kl-cx-btn:is(.seg,.fim){display:flex;align-items:center;justify-content:center;gap:10px;width:100%;max-width:none;min-height:60px;padding:8px 14px;border:0;border-radius:14px;background:var(--v);color:#fff;font:800 18.5px/1.15 Inter,system-ui,sans-serif;letter-spacing:0;text-transform:none;box-shadow:none;animation:none;transform:none}',
    R + '.kl-cx-btn:is(.seg,.fim):active{background:#075c2c}' + R + '.kl-cx-btn:disabled{background:#5b6270;opacity:1}',
    R + '.kl-cx-btn::before{display:none}',
    R + '.kl-cx-btn:is(.seg,.fim)::after{content:none}' + R + '.kl-cx-btn.seg:not(:disabled)::after{content:"";position:static;flex:0 0 11px;width:11px;height:11px;border:solid #fff;border-width:3px 3px 0 0;transform:rotate(45deg);background:none;opacity:1;animation:none}',
    R + '.kl-cx-corpo{padding-bottom:var(--ffpe,150px)}'
  ].join('\n');
  var st = document.createElement('style'); st.id = 'k10-finalizar-facil'; st.textContent = css; document.head.appendChild(st);
  /* o miolo sempre deixa espaço para o rodapé inteiro */
  setInterval(function () { if (!aberto) return; var n = cx.querySelector('.kl-cx-nav'); if (n) cx.style.setProperty('--ffpe', (n.offsetHeight + 20) + 'px'); }, 300);

  try { sync(); } catch (e) { console.warn('finalizar-facil', e); }
})();
