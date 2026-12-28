/* K10 Delivery · Finalizar no computador (27/12/2026)
   Carregado só no site dos clientes, DEPOIS do vitrine-loja.js. Vale só no caixa que abre na parede vermelha
   (computador: classe .portas); no celular nada muda. Não troca o caixa: veste o #checkoutForm que já existe.
   - O caixa ocupa a parede vermelha inteira e as letras crescem junto com a tela.
   - Produtos do pedido com foto maior.
   - Rodapé branco com o total e um botão verde que diz a próxima etapa.
   - Pagamento: "Aproveite e leve também", com foto, preço, novo total e "+". Só produto com estoque.
     Para mudar o que aparece: COM e BARATOS (mesmas listas do finalizar-facil.js do celular).
   Para desligar: tirar a linha deste arquivo do index.html. */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe') return;
  if (typeof cartLines !== 'function' || typeof render !== 'function' || window.K10FinalizarPC) return;
  window.K10FinalizarPC = 1;

  var cx = null, obs = null, lista = null, rolo = 0;
  function modo() { try { return mode === 'retirada' ? 'retirada' : 'entrega'; } catch (e) { return 'entrega'; } }
  function H(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function novo(tag, cls, html) { var e = document.createElement(tag); e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function rotulo(prox) {
    if (prox === 'pagar') return 'Continuar para o pagamento';
    if (prox === 'dados') return modo() === 'retirada' ? 'Continuar para seus dados' : 'Continuar para o endereço';
    if (prox === 'conta') return 'Continuar para sua conta';
    return 'Continuar e conferir o pedido';
  }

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
  /* baratos de boa margem, os mesmos do celular */
  var BARATOS = ['lebrinha-500', 'copo-700ml', 'trident', 'halls', 'guarana-lata', 'gelo-sab-limao', 'purissima', 'keleek', 'coca-lata'];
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
  function dados(key) {
    if (key.indexOf('c:') === 0) return comboGelo();
    var p = prod(key.slice(2)); if (!p) return null;
    return { key: key, nome: p.name, porque: S[p.id] || 'Combina com seu pedido', preco: p.price10, de: Number(p.promoFrom) > p.price10 ? Number(p.promoFrom) : 0, foto: p.id };
  }
  function fotoDe(s) {
    var src = ''; try { src = img(s.foto); } catch (e) {}
    return !src || /^data:image\/gif/.test(src) ? 'assets/img/produtos/' + s.foto + '.webp' : src;
  }
  function totalAgora() { var t = cartTotal(); try { if (window.K10Taxa && K10Taxa.ativa()) t += K10Taxa.fee(modo()); else if (modo() === 'entrega' && t < DB.settings.freeShipping) t += Number(DB.settings.fee) || 0; } catch (e) {} return t; }
  /* reveza: um que combina com o carrinho, um barato; a lista fica parada enquanto o caixa está aberto */
  function monta() {
    var tipos = [], comb = [], out = [], i, j;
    cartLines().forEach(function (l) {
      var ids = l.key.indexOf('p:') === 0 ? [l.key.slice(2)] : (l.components || []).map(function (x) { return x[0]; });
      ids.forEach(function (d) { var p = item(d), t = p && tipo(p); if (t && tipos.indexOf(t) < 0) tipos.push(t); });
    });
    for (i = 0; i < 8; i++) for (j = 0; j < tipos.length; j++) if (COM[tipos[j]][i]) comb.push(COM[tipos[j]][i]);
    comb = comb.concat(COM.geral);
    function serve(id) {
      if (id.indexOf('c:') === 0) return comboGelo() && !cartLines().some(function (l) { return /^c:combo-gelo-sabor/.test(l.key); }) ? id : '';
      return prod(id) && !noCarrinho(id) ? 'p:' + id : '';
    }
    function tira(f) { while (f.length) { var k = serve(f.shift()); if (k && out.indexOf(k) < 0) { out.push(k); return; } } }
    var b = BARATOS.slice();
    while (out.length < 9 && (comb.length || b.length)) { tira(comb); tira(b); }
    return out.slice(0, 9);
  }
  function htmlSug() {
    if (!lista) lista = monta();
    var tot = totalAgora();
    var h = lista.map(function (k) {
      var s = dados(k), q = cart[k] || 0; if (!s) return '';
      return '<li class="fp-card' + (q ? ' tem' : '') + '"><img src="' + H(fotoDe(s)) + '" alt="" decoding="async" draggable="false">' +
        '<span class="fp-tx"><b title="' + H(s.nome) + '">' + H(s.nome) + '</b><span class="fp-pr">' + (s.de ? '<s>' + money(s.de) + '</s> ' : '') + money(s.preco) + '</span></span>' +
        '<span class="fp-pe"><small>' + (q ? '✓ No pedido' : s.escolhe ? H(s.porque) : 'Total vai para<b>' + money(tot + s.preco) + '</b>') + '</small>' +
        (q ? '<span class="fp-q"><button type="button" data-action="qty" data-id="' + H(k) + '" data-delta="-1" aria-label="Tirar um ' + H(s.nome) + '">−</button><b>' + q + '</b>' +
             '<button type="button" data-action="qty" data-id="' + H(k) + '" data-delta="1" aria-label="Mais um ' + H(s.nome) + '">+</button></span>'
           : '<button type="button" class="fp-mais" data-action="add" data-id="' + H(k) + '" aria-label="Adicionar ' + H(s.nome) + '">+</button>') + '</span></li>';
    }).join('');
    return h ? '<div class="fp-sh"><h4>Aproveite e leve também</h4><span><button type="button" data-fp="-1" aria-label="Sugestões anteriores">‹</button><button type="button" data-fp="1" aria-label="Mais sugestões">›</button></span></div><ul class="fp-lista">' + h + '</ul>' : '';
  }

  /* ---------- veste o caixa a cada redesenho ---------- */
  function veste() {
    var box = cx.querySelector('.kl-cx-box'), nav = box && box.querySelector('.kl-cx-nav');
    if (!nav || nav.querySelector('.fp-tot')) return;
    var et = box.querySelector('.kl-cx-etapa:not([hidden]):not(.velha)'); if (!et) return;
    var ks = [].map.call(box.querySelectorAll('.kl-cx-etapa:not(.velha)'), function (e) { return e.getAttribute('data-k'); });
    var k = et.getAttribute('data-k'), prox = ks[ks.indexOf(k) + 1];
    cx.setAttribute('data-fp', k);

    /* rodapé: voltar · total · próxima etapa */
    var tot = box.querySelector('.kl-cx-tv [data-k10tot]'), seg = nav.querySelector('.seg'), fim = nav.querySelector('.fim');
    var calc = modo() === 'entrega' && window.K10Taxa && K10Taxa.ativa() && !K10Taxa.cotacao();
    var t = novo('div', 'fp-tot', '<small>Total' + (calc ? ' + entrega' : '') + '</small>' + (tot ? '<b data-k10tot="' + H(tot.getAttribute('data-k10tot')) + '">' + H(tot.textContent) + '</b>' : ''));
    nav.insertBefore(t, seg || fim);
    if (seg) seg.textContent = k === 'conta' && !/^Ir para/.test(seg.textContent) ? seg.textContent.replace(/\s*›\s*$/, '') : rotulo(prox);
    if (fim && !fim.disabled) fim.textContent = /pagar/.test(fim.textContent) ? 'Confirmar e pagar' : 'Confirmar pedido';

    et.querySelectorAll('.kl-cx-nota').forEach(function (n) { if (/no passo \d/.test(n.textContent)) n.textContent = '📍 O endereço você informa daqui a pouco.'; });

    if (k === 'pagar') {
      /* título e "agora / na entrega" na mesma linha; aviso em uma linha só */
      var tt = et.querySelector('.kl-cx-tt'), sg = et.querySelector('.kl-cx-seg'), nt = et.querySelector('.kl-cx-nota');
      if (tt && tt.lastChild) tt.lastChild.textContent = 'Como quer pagar?';
      if (tt && sg) {
        var ln = novo('div', 'fp-linha'); et.insertBefore(ln, tt); ln.appendChild(tt); ln.appendChild(sg);
        [].forEach.call(sg.children, function (b) { b.textContent = b.getAttribute('data-value') === 'agora' ? 'Pagar agora' : modo() === 'retirada' ? 'Na retirada' : 'Na entrega'; });
      }
      /* pagar agora: o aviso vai para dentro do próprio botão */
      if (nt && sg && sg.querySelector('[data-value=agora].on')) {
        nt.remove();
        var px = et.querySelector('.kl-cx-op[data-value=pix] small'), ct = et.querySelector('.kl-cx-op[data-value=cartao] small');
        if (px) px.textContent = 'QR Code e copia e cola, depois de confirmar';
        if (ct) ct.textContent = 'Mercado Pago. Na fatura: K10 DELIVERY';
      }
      var h = htmlSug();
      if (h) {
        var s = novo('section', 'fp-sug', h); s.setAttribute('aria-label', 'Sugestões para o seu pedido'); et.appendChild(s);
        var ul = s.querySelector('.fp-lista'), bs = s.querySelectorAll('[data-fp]');
        var setas = function () { bs[0].disabled = ul.scrollLeft < 4; bs[1].disabled = ul.scrollLeft > ul.scrollWidth - ul.clientWidth - 4; };
        ul.scrollLeft = rolo; setas();
        ul.addEventListener('scroll', function () { if (ul.isConnected) { rolo = ul.scrollLeft; setas(); } }, { passive: true });
        [].forEach.call(bs, function (b) { b.addEventListener('click', function () { ul.scrollBy({ left: +b.getAttribute('data-fp') * ul.clientWidth, behavior: 'smooth' }); }); });
      }
    }
  }
  function sync() {
    var c = document.querySelector('.kl-cx');
    if (c && c !== cx) {
      cx = c; if (obs) obs.disconnect();
      obs = new MutationObserver(sync);
      obs.observe(cx, { childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    if (!cx || !cx.isConnected || cx.hidden) { lista = null; rolo = 0; return; }
    if (!cx.classList.contains('portas')) return;
    try { veste(); } catch (e) { console.warn('finalizar-pc', e); }
  }
  var _r = render;
  render = function () { var r = _r.apply(this, arguments); sync(); return r; };

  /* ---------- visual (tudo em em: o caixa cresce por igual com a foto da loja) ---------- */
  var R = '#app .kl-cx.portas.portas ';
  var css = [
    '#app .kl-cx.portas.portas{left:1.75%;top:32.6%;width:67.4%;height:58.2%}',
    '.kl.cx-on :is(.kl-vira,.kl-hint){opacity:0!important;pointer-events:none!important}',
    R + '.kl-cx-box{font-size:clamp(11px,1.72cqw,22px);gap:.5em;padding:.6em .8em .75em}',
    R + '.kl-cx-top{min-height:2.5em}',
    R + '.kl-cx-corpo{grid-template-columns:minmax(0,1fr) 40%;grid-template-rows:auto minmax(0,1fr) auto;gap:.55em .8em}',
    R + '.kl-cx-main{display:contents}',
    R + '.kl-cx-pausa{grid-area:1/1/2/3}' + R + '.kl-cx-etapas{grid-area:2/1/3/2}' + R + '.kl-cx-lado{grid-area:2/2/3/3;gap:.45em}',
    /* opções */
    R + '.kl-cx-tt{font-size:1.22em}',
    R + '.kl-cx-ops.rec{flex:0 1 9em;min-height:5.4em}',
    R + '.kl-cx-ops.rec .kl-cx-op{flex-direction:column;align-items:flex-start;justify-content:center;gap:.5em;padding:.7em 1em}',
    R + '.kl-cx-ops.rec .kl-cx-anel{width:2.3em;height:2.3em;font-size:1.25em}',
    R + '.kl-cx-ops.rec .kl-cx-optx b{font-size:1.2em}' + R + '.kl-cx-ops.rec .kl-cx-optx small{font-size:.86em}' + R + '.kl-cx-ops.rec .kl-cx-chip{font-size:.8em}',
    R + '.kl-cx-nota{font-size:.84em}',
    /* pedido: produtos maiores */
    R + '.kl-cx-res{padding:.6em .7em .55em}',
    R + '.kl-cx-rh b{font-size:1.1em}',
    R + '.kl-cx-itens{gap:0}' + R + '.kl-cx-frete{display:none}',
    R + '.kl-cx-itens li{display:grid;grid-template-columns:3.5em minmax(0,1fr) auto;gap:.1em .65em;align-items:center;font-size:.92em;padding:.25em 0;background:none;border:0;border-radius:0}' + R + '.kl-cx-itens li+li{border-top:1px solid #ecdfe0}',
    R + '.kl-cx-ft{grid-row:1/3;width:3.5em;height:3.5em;border:0;border-radius:.5em}',
    R + '.kl-cx-ft{position:relative}' + R + '.kl-cx-ft img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}',
    R + '.kl-cx-itens li:only-child{grid-template-columns:6em minmax(0,1fr) auto;font-size:1.02em}' + R + '.kl-cx-itens li:only-child .kl-cx-ft{width:6em;height:6em}' + R + '.kl-cx-itens li:only-child .kl-cx-inf{align-self:end}' + R + '.kl-cx-itens li:only-child :is(.kl-cx-q,.kl-cx-iv){align-self:start}',
    R + '.kl-cx-inf{grid-column:2/4;flex-direction:row;align-items:baseline;justify-content:space-between;gap:.5em}',
    R + '.kl-cx-inf .kl-cx-in{font-size:1.06em}' + R + '.kl-cx-un{flex:0 0 auto;color:#6a5f61}',
    R + '.kl-cx-q{grid-column:2;justify-self:start}' + R + '.kl-cx-q button{width:1.9em;height:1.75em}' + R + '.kl-cx-q b{min-width:1.4em;font-size:1em}',
    R + '.kl-cx-iv{grid-column:3;font-size:1.12em;font-weight:800}',
    /* aviso do pedido mínimo (pedido-minimo.js): uma linha fina para não espremer os produtos */
    R + '.k10-min{margin:0;padding:.35em .6em;border-radius:.5em;font-size:.76em;line-height:1.25}' + R + '.k10-min.ok{padding:0;border:0;background:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    R + '.kl-cx-tv{display:none}' + R + '.kl-cx-tot{display:block}' + R + '.kl-cx-sub{flex-direction:row;justify-content:space-between;gap:.8em;font-size:.84em}',
    R + '.kl-cx-mais{padding:.32em .6em}' + R + '.kl-cx-mais small{display:none}',
    /* rodapé */
    R + '.kl-cx-nav{grid-area:3/1/4/3;gap:1em;padding:.45em .5em .45em .6em;background:#fff;border-radius:.85em;box-shadow:0 .6em 1.4em -.8em rgba(0,0,0,.7)}',
    R + '.kl-cx-nav>span:empty{display:none}',
    R + '.kl-cx-btn.volta{color:#7c070d;border:0;padding:.7em .5em}' + R + '.kl-cx-btn.volta:hover{background:#fbeaea}',
    R + '.fp-tot{margin-right:auto;padding-left:.4em;display:flex;align-items:baseline;gap:.55em;color:#1b1215;white-space:nowrap}' + R + '.fp-tot small{font-size:.92em;font-weight:600;color:#5c5254}' + R + '.fp-tot b{font:800 1.55em/1 Inter,sans-serif}',
    R + '.kl-cx-btn:is(.seg,.fim){flex:0 1 auto;min-width:15em;max-width:none;display:flex;align-items:center;justify-content:center;gap:.7em;padding:.75em 1.3em;border-radius:.7em;background:#0b7f3f;color:#fff;font:800 1.12em/1.1 Inter,sans-serif;letter-spacing:0;text-transform:none;text-shadow:none;box-shadow:none;animation:none}',
    R + '.kl-cx-btn:is(.seg,.fim):hover:not([disabled]){background:#096a35;filter:none}' + R + '.kl-cx-btn.fim[disabled]{background:#5b6270}',
    R + '.kl-cx-btn.seg:not([disabled])::after{content:"";flex:0 0 .5em;width:.5em;height:.5em;border:solid #fff;border-width:.15em .15em 0 0;transform:rotate(45deg)}',
    R + '.kl-cx-nav .kl-cx-btn:focus-visible,' + R + '.fp-sug button:focus-visible{outline:3px solid #1f6feb;outline-offset:2px}',
    /* pagamento: opções mais baixas para sobrar lugar para as sugestões */
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-etapa{gap:.45em}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-seg{font-size:.92em;flex:0 0 auto;padding:.16em}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-seg button{padding:.45em .8em;white-space:nowrap}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-tt{font-size:1.12em;white-space:nowrap}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-op{padding:.35em 1.9em .35em .6em;min-height:3.3em}',
    '#app .kl-cx.portas[data-fp=pagar].portas .tres .kl-cx-op{min-height:2.35em;padding:.2em 1.9em .2em .6em}',
    '#app .kl-cx.portas[data-fp=pagar].portas .tres .kl-cx-anel{width:1.7em;height:1.7em}',
    '#app .kl-cx.portas[data-fp=pagar].portas .dois .kl-cx-anel{width:2em;height:2em}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-optx small{font-size:.74em;line-height:1.2}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-nota{font-size:.78em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-campos .kl-cx-f{grid-column:1/-1;flex-direction:row;align-items:center;gap:.6em}',
    '#app .kl-cx.portas[data-fp=pagar].portas .kl-cx-campos .kl-cx-f>span:first-child{flex:0 0 auto;text-transform:none;letter-spacing:0;font-size:.82em}',
    'html #app .kl-cx.portas[data-fp=pagar].portas .kl-cx-box .kl-cx-f input:not([type=checkbox]):not([type=radio]):not([type=range]){height:1.8em!important}',
    R + '.fp-linha{display:flex;align-items:center;justify-content:space-between;gap:.6em}',
    /* sugestões */
    R + '.fp-sug{margin-top:auto;min-width:0;padding:.35em .45em .4em;background:#fff;border-radius:.8em;color:#1b1215}',
    R + '.fp-sh{display:flex;align-items:center;justify-content:space-between;margin:0 .1em .25em}' + R + '.fp-sh h4{margin:0;font:800 1em/1.2 Inter,sans-serif;color:#1b1215;text-shadow:none}',
    R + '.fp-sh span{display:flex;gap:.3em}' + R + '.fp-sh button{width:1.5em;height:1.5em;padding:0 0 .12em;border:1px solid #d9cccd;border-radius:50%;background:#fff;color:#a00d15;font:800 1em/1 Inter,sans-serif;cursor:pointer}' + R + '.fp-sh button:disabled{opacity:.35;cursor:default}',
    R + '.fp-lista{display:flex;gap:.45em;margin:0;padding:0;list-style:none;overflow:auto hidden;scroll-snap-type:x mandatory;scrollbar-width:none}' + R + '.fp-lista::-webkit-scrollbar{display:none}',
    R + '.fp-card{flex:0 0 calc((100% - .9em)/3);scroll-snap-align:start;box-sizing:border-box;min-width:0;display:grid;grid-template-columns:2.8em minmax(0,1fr);gap:.1em .4em;align-items:center;padding:.28em .4em;border:1.5px solid #e6dcdd;border-radius:.65em}' + R + '.fp-card.tem{border-color:#0b7f3f;background:#f0faf4}',
    R + '.fp-card img{width:2.8em;height:2.8em;object-fit:contain;mix-blend-mode:multiply}',
    R + '.fp-tx{min-width:0;display:flex;flex-direction:column;gap:.15em}' + R + '.fp-tx>b{font-size:.8em;line-height:1.15;font-weight:700;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' + R + '.fp-pr{font-size:.98em;line-height:1.1;font-weight:800;color:#0b7f3f;white-space:nowrap}' + R + '.fp-pr s{font-size:.75em;font-weight:500;color:#6a5f61}',
    R + '.fp-pe{grid-column:1/3;display:flex;align-items:center;justify-content:space-between;gap:.3em;min-height:1.95em}' + R + '.fp-pe small{font-size:.74em;line-height:1.2;color:#5c5254}' + R + '.fp-pe small b{display:block;color:#1b1215}',
    R + '.fp-mais{flex:0 0 auto;width:1.55em;height:1.55em;padding:0 0 .1em;border:0;border-radius:50%;background:#0b7f3f;color:#fff;font:700 1.35em/1 Inter,sans-serif;cursor:pointer}' + R + '.fp-mais:hover{background:#096a35}',
    R + '.fp-q{flex:0 0 auto;display:inline-flex;align-items:center;border:1.5px solid #0b7f3f;border-radius:.6em;background:#fff}' + R + '.fp-q button{width:1.6em;height:1.8em;padding:0;border:0;background:none;color:#0b7f3f;font:800 1.05em/1 Inter,sans-serif;cursor:pointer}' + R + '.fp-q b{min-width:1.1em;text-align:center;font-size:.92em}'
  ].join('\n');
  var st = document.createElement('style'); st.id = 'k10-finalizar-pc'; st.textContent = '@media (min-width:761px){\n' + css + '\n}'; document.head.appendChild(st);
  sync();
})();
