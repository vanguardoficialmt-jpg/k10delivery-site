/* K10 Delivery · Vitrine da loja na tela inicial (12/12/2026)
   Carregado só no site dos clientes (index.html), depois do app.js e do estoque-zerado.js.
   - A tela inicial passa a ser a foto da Distribuidora K10 (assets/img/ui/loja-k10*.webp).
   - Mouse em cima de um produto: mostra a foto do produto, o preço e a promoção (campo
     "Preço antes da promoção" do ADM). Clique: o produto vai para o carrinho no piso.
   - Clique no carrinho do piso: lista com foto, quantidade (− / +) e total, e botão para finalizar.
   - Celular/tablet: a loja fica grande e arrasta para o lado; um toque abre o cartão do produto
     (com os outros produtos da mesma prateleira) e o botão "Colocar no carrinho".
   - Combos: o banner antigo ("Bebida gelada em casa") e a seção "Combos K10" só aparecem, embaixo
     da loja, quando houver pelo menos um combo ativo (ADM > Combos > Ativar). Sem combo ativo,
     somem também o botão "Combos" do menu.
   - Produto esgotado ou desativado continua visível na foto, mas não entra no carrinho.
   - Botão "Compre fácil aqui" (13/12/2026): com produto no carrinho vai direto para o pagamento;
     com o carrinho vazio mostra o aviso embaixo do botão e faz os produtos da foto piscarem. */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe') return;
  if (typeof hero !== 'function' || typeof render !== 'function' || typeof changeCart !== 'function') return;

  var W = 2576, H = 1288;
  var FOTO = 'assets/img/ui/loja-k10';
  /* [id do produto, x0, y0, x1, y1] em pixels da foto 2576×1288 */
  var SPOTS = [
    ['cx-budweiser',135,505,240,582],['cx-imperio-ultra',245,518,345,582],['cx-brahma',135,618,240,714],['cx-skol',242,618,347,714],
    ['cx-itaipava',135,746,240,837],['cx-petra',244,746,347,837],['cx-imperio',130,860,246,932],
    ['cx-heineken',248,860,350,932],['cx-amstel',128,953,235,1022],['cx-original',236,953,352,1022],
    ['stella-artois-ln',424,503,540,587],['bud-ln',541,503,652,587],['imperio-gold-ln',424,618,538,702],
    ['corona-ln',542,618,652,702],['heineken-ln',424,733,544,817],['heineken-zero-ln',546,733,652,817],
    ['cabare-ice',424,848,652,927],['kit-budweiser',420,948,496,1027],['kit-heineken',498,948,577,1027],
    ['kit-corona',579,948,652,1027],
    ['original-300',718,493,926,572],['brahma-300',722,603,818,692],['skol-300',820,603,926,692],
    ['heineken-lata',722,718,821,778],['heineken-zero-lata',823,718,926,778],['petra-lata',823,808,926,888],
    ['itaipava-300',718,918,926,1017],
    ['original-lata',988,518,1093,582],['amstel-lata',1095,518,1202,582],['skol-lata',988,613,1093,687],
    ['brahma-lata',1095,613,1202,687],['amstel-lata',988,713,1093,777],['bud-lata',1095,713,1202,777],
    ['imperio-ultra-lata',988,808,1093,872],['imperio-lata',1095,808,1202,872],
    ['itaipava-latao',988,913,1092,1002],['itaipava-lata',1094,913,1202,1002],
    ['coca-lata',1262,518,1300,567],['coca-zero-lata',1301,518,1340,567],['fanta-uva-lata',1341,518,1367,567],
    ['fanta-lata',1368,518,1402,567],['sprite-lata',1403,518,1439,567],['guarana-lata',1440,518,1475,567],
    ['delvalle-1l',1263,603,1345,677],['kapo',1346,603,1474,677],['dv-lata-uva',1263,710,1370,762],
    ['dv-lata-pessego',1372,710,1474,762],['gatorade',1262,803,1368,878],['cantina',1369,803,1421,878],
    ['cantina-15',1422,803,1475,878],['lebrinha-500',1262,926,1355,1005],['purissima',1356,926,1401,1005],
    ['lebrinha-15',1402,926,1475,1005],
    ['coca-2l',1538,503,1604,607],['fanta-2l',1605,503,1649,607],['fanta-uva-2l',1650,503,1685,607],
    ['sprite-2l',1686,503,1720,607],['guarana-2l',1721,503,1752,607],['coca-15',1538,643,1590,729],
    ['coca-zero-15',1596,643,1648,729],['coca-1l',1654,643,1696,729],['coca-600',1704,643,1742,729],
    ['sprite-2l',1538,773,1584,872],['guarana-2l',1585,773,1629,872],['sprite-2l',1630,773,1668,872],
    ['vulcano',1669,773,1709,872],['kitubaina-2l',1710,773,1752,872],['redbull',1536,922,1580,1003],
    ['monster',1581,922,1626,1003],['mansao',1627,922,1752,1003],
    ['redbull',72,128,188,252],['buchanans',298,118,397,252],['buchanans',503,118,602,252],
    ['buchanans',710,118,772,252],['redbull',773,182,808,252],['old-parr',922,118,1012,252],
    ['old-parr',1103,118,1197,252],['old-parr',1272,118,1338,252],['monster',1339,182,1372,252],
    ['red-label',1662,110,1762,252],['red-label',1872,110,1968,252],['red-label',2058,110,2122,252],
    ['redbull',2123,182,2152,252],['red-label',2252,110,2342,252],['monster',2412,122,2528,252],
    ['kislla-tradicional',2122,295,2212,432],['kislla-red-fruits',2214,295,2302,432],['cantina',2110,472,2224,582],
    ['batata-keleek',2114,612,2212,700],['keleek',2213,612,2522,700],['lamen-galinha-caipira',2120,722,2225,802],
    ['lamen-carne',2227,722,2325,802],['cup-carne-defumada',2328,722,2387,802],
    ['cup-galinha-caipira',2388,722,2447,802],['cup-galinha-picante',2448,722,2507,802],
    ['camelinho',2112,826,2320,938],['cantina',2321,820,2512,938],['mansao',2248,962,2514,1132],
    /* ainda não cadastrados: "~nome" procura pelo nome do produto; quando for cadastrado, o ponto passa a funcionar sozinho */
    ['~spaten',722,808,821,888],['~presidente',2226,472,2298,582],['~jamel',2118,966,2242,1132],
    ['~bala|jujuba|pirulito',2310,318,2505,432],['~chocolate|bombom|baton',2418,486,2512,582]
  ];
  /* lugares das unidades dentro do cesto (viewBox 400×360). O fundo do cesto vai de
     (72..300, y 232) na frente até (112..338, y 206) atrás. [centro x, base y, escala, camada, x mín, x máx] */
  function fileira(t, cent, esc, cam) {
    var y = 232 - 26 * t, xa = 74 + 40 * t, xb = 298 + 38 * t;
    return cent.map(function (f) { return [xa + (xb - xa) * f, y, esc, cam, xa, xb]; });
  }
  var ORDEM = [0.5, 0.3, 0.7, 0.1, 0.9];               /* do meio para as pontas */
  var SLOTS = [].concat(
    fileira(0.86, ORDEM, 0.86, 1),                      /* fileira de trás */
    fileira(0.48, [0.4, 0.6, 0.2, 0.8, 0.02, 0.98], 0.93, 2),  /* meio */
    fileira(0.1, ORDEM, 1, 3),                          /* frente */
    fileira(0.62, [0.35, 0.65, 0.15, 0.85], 0.95, 4).map(function (s) { s[1] -= 46; return s; }),  /* pilha por cima */
    fileira(0.4, [0.5, 0.25, 0.75], 0.95, 5).map(function (s) { s[1] -= 84; return s; })
  );
  var ROT = [-2,2,-3,3,-1,2,-2,1,-3,2,-1,3,-2,2,-3,1,2,-2,3,-1,2,-3,1,-2];
  /* tamanho de cada tipo de produto dentro do cesto [largura, altura] */
  function caixa(id) {
    var p = P(id) || {}, c = p.category || '', n = id;
    if (c === 'Caixinhas') return [96, 60];
    if (/^kit-/.test(n)) return [78, 64];
    if (/latao/.test(n)) return [38, 80];
    if (c === 'Cerveja lata' || /-lata$/.test(n) || n === 'redbull') return [38, 68];
    if (n === 'monster') return [40, 74];
    if (c === 'Long neck') return [32, 98];
    if (c === 'Garrafa') return [34, /600/.test(n) ? 112 : 96];
    if (/(2l|-15|1l|vulcano|lebrinha-15|cantina-15)$/.test(n) || /2-?l/.test(n)) return [44, 112];
    if (c === 'Refrigerante e água' || c === 'Energéticos') return [34, 88];
    if (c === 'Drinks e destilados') return [42, 106];
    if (n === 'gelo-3kg') return [76, 70];
    return [60, 66];
  }
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NARROW = window.matchMedia ? matchMedia('(max-width: 760px)') : { matches: false };
  if (/^#celular/.test(location.hash)) document.documentElement.classList.add('kl-cel');   /* prévia do celular no computador */
  function estreito() { return NARROW.matches || document.documentElement.classList.contains('kl-cel'); }

  function P(id) { try { return id ? item(id) || null : null; } catch (e) { return null; } }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  /* id real de cada ponto (os "~nome" viram o primeiro produto ativo com esse nome) */
  function rid(code) {
    if (code.charAt(0) !== '~') return code;
    try {
      var rx = new RegExp(code.slice(1), 'i'), lista = (DB.products || []).filter(function (p) { return p && rx.test(semAcento(p.name)); });
      lista.sort(function (a, b) { return (b.active !== false) - (a.active !== false); });
      return lista[0] ? lista[0].id : null;
    } catch (e) { return null; }
  }
  var IDS = [];
  function ok(p) { try { return !!p && onlineOk(p); } catch (e) { return false; } }
  function preco(p) { try { return price(p); } catch (e) { return p && (p.price10 || p.price) || 0; } }
  function foto(id) { try { return img(id); } catch (e) { return 'assets/img/produtos/' + id + '.webp'; } }
  function sabor(id) { try { return !!(typeof FLAVORS !== 'undefined' && FLAVORS[id]); } catch (e) { return false; } }
  function largo(id) { var p = P(id); return /^(cx-|kit-)/.test(id) || (p && p.category === 'Caixinhas'); }
  function qtdNo(id) { try { return cart['p:' + id] || 0; } catch (e) { return 0; } }
  function e_(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s); }
  function R$(n) { return typeof money === 'function' ? money(n) : 'R$ ' + (n / 100).toFixed(2).replace('.', ','); }
  function avisar(t, erro) { try { toast(t, !!erro); } catch (e) {} }

  /* ---------- combos: banner antigo e seção só com combo ativo ---------- */
  function temCombos() {
    try {
      return (DB.combos || []).some(function (c) {
        return c && c.enabled && !c.narg && (typeof combo !== 'function' || !!combo(c.id));
      });
    } catch (e) { return false; }
  }
  var _hero = hero;
  hero = function () {
    var on = temCombos(), velho = '';
    document.documentElement.classList.toggle('k10-sem-combos', !on);
    if (on) { try { velho = _hero.apply(this, arguments); } catch (e) { velho = ''; } }
    return '<div id="k10LojaSlot"></div>' + velho;
  };
  if (typeof combosSection === 'function') {
    var _cs = combosSection;
    combosSection = function () { return temCombos() ? _cs.apply(this, arguments) : ''; };
  }

  /* ---------- estilos ---------- */
  var css = `
html.k10-sem-combos [data-action="combos"]{display:none!important}
#k10LojaWrap{margin:0 0 26px}
.kl{position:relative;border-radius:23px;overflow:hidden;background:#140c0d;box-shadow:0 22px 50px -24px rgba(0,0,0,.75);isolation:isolate;--kh:min(70vh,540px)}
.kl-view{position:relative;overflow:hidden}
.kl-stage{position:relative;width:100%;aspect-ratio:2576/1288}
.kl-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;user-select:none;-webkit-user-drag:none}
.kl-spot{position:absolute;padding:0;margin:0;border:0;background:transparent;border-radius:7px;cursor:pointer;z-index:2;
  transition:box-shadow .18s,background-color .18s;-webkit-tap-highlight-color:transparent}
.kl-spot:hover,.kl-spot.on,.kl-spot:focus-visible{background:rgba(255,255,255,.10);box-shadow:0 0 0 2px rgba(255,255,255,.92),0 0 22px 4px rgba(120,200,255,.55);outline:0}
.kl-spot.esg:hover,.kl-spot.esg.on{box-shadow:0 0 0 2px rgba(255,120,120,.9),0 0 18px 3px rgba(255,60,60,.35)}
.kl-spot.no{animation:klNo .35s}
@keyframes klNo{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.kl-hint{position:absolute;left:50%;top:14px;transform:translateX(-50%);z-index:4;pointer-events:none;white-space:nowrap;
  background:rgba(8,10,22,.72);color:#fff;font:600 13px/1 Inter,system-ui,sans-serif;padding:9px 14px;border-radius:999px;
  border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(6px);transition:opacity .5s}
.kl.usou .kl-hint{opacity:0}
.kl-cart{position:absolute;z-index:5;left:69.3%;bottom:1.4%;width:15.2%;aspect-ratio:400/360;padding:0;border:0;background:none;cursor:pointer;
  -webkit-tap-highlight-color:transparent;transform-origin:50% 100%}
.kl-cart.bump,.kl-mini.bump{animation:klBump .5s ease}
.kl-mini{display:none}
@keyframes klBump{30%{transform:scale(1.05,.95)}60%{transform:scale(.98,1.03)}}
.kl-cart svg,.kl-load{position:absolute;inset:0;width:100%;height:100%}
.kl-load{overflow:visible;z-index:0}
.kl-u{position:absolute;object-fit:contain;object-position:50% 100%;filter:drop-shadow(0 3px 3px rgba(0,0,0,.45));transform:rotate(var(--r,0deg));transform-origin:50% 100%}
.kl-u.novo{animation:klDrop .42s cubic-bezier(.3,1.4,.6,1) both}
@keyframes klDrop{from{transform:translateY(-70%) rotate(var(--r,0deg));opacity:0}to{transform:rotate(var(--r,0deg));opacity:1}}
.kl-sombra{position:absolute;left:4%;right:2%;bottom:-3%;height:9%;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.6),rgba(0,0,0,0));filter:blur(2px)}
.kl-badge{position:absolute;right:-3%;top:-4%;min-width:26px;height:26px;padding:0 7px;border-radius:999px;background:#e3131b;color:#fff;
  font:800 14px/26px Inter,system-ui,sans-serif;text-align:center;box-shadow:0 4px 10px rgba(0,0,0,.4);border:2px solid #fff}
.kl-badge[hidden]{display:none}
.kl-pill{pointer-events:none;position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);white-space:nowrap;background:rgba(8,10,22,.82);color:#fff;
  font:700 12.5px/1 Inter,system-ui,sans-serif;padding:8px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.18);box-shadow:0 6px 16px rgba(0,0,0,.35)}
.kl-pill b{color:#ffd54a}
.kl-cart:hover .kl-pill,.kl-cart:focus-visible .kl-pill{background:#e3131b}
.kl-cart:focus-visible{outline:3px solid #fff;outline-offset:4px;border-radius:12px}
.kl-tip{position:absolute;left:0;top:0;z-index:8;width:270px;pointer-events:none;transition:opacity .12s}
.kl-tip[hidden]{display:block;opacity:0;visibility:hidden}
.kl-card{display:flex;gap:12px;align-items:center;background:#fff;color:#151a2c;border-radius:16px;padding:12px 14px 12px 10px;
  box-shadow:0 18px 40px -12px rgba(0,0,0,.6);font-family:Inter,system-ui,sans-serif;text-align:left}
.kl-card-img{position:relative;flex:0 0 84px;height:96px;display:grid;place-items:center;background:radial-gradient(circle at 50% 60%,#eef2fb,#fff 70%);border-radius:12px}
.kl-card-img img{max-width:80px;max-height:92px;object-fit:contain;filter:drop-shadow(0 4px 5px rgba(0,0,0,.25))}
.kl-off{position:absolute;left:-4px;top:-6px;background:#e3131b;color:#fff;font:800 12px/1 Inter,sans-serif;padding:5px 7px;border-radius:8px;transform:rotate(-6deg)}
.kl-card-tx{min-width:0;display:flex;flex-direction:column;gap:3px}
.kl-card-tx b{font-size:15px;line-height:1.2}
.kl-card-tx small{font-size:12px;color:#5d6580;line-height:1.25}
.kl-pr{display:flex;align-items:baseline;gap:8px;margin-top:3px}
.kl-pr strong{font:800 21px/1 Inter,sans-serif;color:#0b7a3a}
.kl-pr s{font-size:13px;color:#8a90a6}
.kl-promo{align-self:flex-start;font:800 11px/1 Inter,sans-serif;color:#b3000b;background:#ffe3e3;padding:4px 7px;border-radius:6px}
.kl-card em{font-style:normal;font-size:11.5px;font-weight:700;color:#1d4ed8;margin-top:2px}
.kl-card em.kl-esg{color:#c1121f}
.kl-card.off .kl-pr strong{color:#8a90a6}
.kl-card .kl-tem{font-size:11.5px;color:#0b7a3a;font-weight:700}
.kl-panel{position:absolute;right:1.4%;bottom:31%;z-index:9;width:min(360px,46%);max-height:66%;display:flex;flex-direction:column;background:#fff;color:#151a2c;
  border-radius:18px;box-shadow:0 24px 60px -16px rgba(0,0,0,.7);font-family:Inter,system-ui,sans-serif;overflow:hidden;transform-origin:80% 100%;animation:klPop .18s ease}
.kl-panel[hidden]{display:none}
@keyframes klPop{from{transform:scale(.94);opacity:0}}
.kl-pn-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 10px;border-bottom:1px solid #eef0f5}
.kl-pn-head b{font-size:16px}
.kl-x{border:0;background:#f1f3f8;color:#151a2c;width:32px;height:32px;border-radius:50%;font-size:20px;line-height:1;cursor:pointer}
.kl-pn-list{overflow:auto;padding:6px 12px;flex:1;min-height:0}
.kl-ln{display:grid;grid-template-columns:46px 1fr auto;gap:4px 10px;align-items:center;padding:9px 2px;border-bottom:1px solid #f1f2f6}
.kl-ln:last-child{border-bottom:0}
.kl-ln img{width:46px;height:50px;object-fit:contain;grid-row:span 2}
.kl-ln .nm{font-size:13.5px;font-weight:700;line-height:1.2;min-width:0}
.kl-ln .un{font-size:11.5px;color:#6b7290}
.kl-ln .tt{font-size:13.5px;font-weight:800;text-align:right}
.kl-q{display:flex;align-items:center;gap:2px;justify-self:end}
.kl-q button{width:30px;height:30px;border-radius:50%;border:1px solid #d9dcE6;background:#fff;color:#151a2c;font-size:18px;line-height:1;cursor:pointer}
.kl-q button:hover{background:#f1f3f8}
.kl-q b{min-width:26px;text-align:center;font-size:14px}
.kl-empty{margin:18px 6px;color:#5d6580;font-size:14px;text-align:center}
.kl-pn-foot{padding:12px 16px 16px;border-top:1px solid #eef0f5;display:flex;flex-direction:column;gap:10px}
.kl-tot{display:flex;justify-content:space-between;align-items:baseline;font-size:14px;color:#5d6580}
.kl-tot b{font:800 20px/1 Inter,sans-serif;color:#151a2c}
.kl-go,.kl-add{border:0;border-radius:14px;background:#e3131b;color:#fff;font:800 15px/1 Inter,sans-serif;padding:15px 16px;cursor:pointer;width:100%}
.kl-go:hover,.kl-add:hover{background:#c40f17}
.kl-go[disabled]{background:#c9ccd6;cursor:default}
.kl-seta{display:none}
.kl-cta{display:flex;flex-direction:column;align-items:center;gap:6px;margin:16px 0 0;text-align:center}
.kl-cta-btn{border:0;cursor:pointer;background:linear-gradient(180deg,#ff2a32,#d10f17);color:#fff;font:700 clamp(22px,3vw,30px)/1 'Saira Condensed',Inter,sans-serif;
  letter-spacing:.06em;text-transform:uppercase;padding:14px 34px;border-radius:16px;box-shadow:0 12px 26px -10px rgba(227,19,27,.8),inset 0 1px 0 rgba(255,255,255,.3)}
.kl-cta-btn:hover{filter:brightness(1.07)}
.kl-cta small{font:600 12px/1.2 Inter,sans-serif;letter-spacing:.16em;text-transform:uppercase;opacity:.72}
.kl-cta-vazio{display:flex;flex-direction:column;gap:4px;margin:8px 12px 0;max-width:520px;background:#fff;color:#151a2c;border:1px solid #e1e5ef;border-left:4px solid #e3131b;
  border-radius:14px;padding:12px 16px;box-shadow:0 12px 26px -16px rgba(10,20,60,.5);font:500 14px/1.45 Inter,system-ui,sans-serif;text-align:left;animation:klAviso .3s ease}
.kl-cta-vazio[hidden]{display:none}
.kl-cta-vazio b{font-weight:800;font-size:15px}
@keyframes klAviso{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.kl.kl-mostra .kl-spot:not(.esg){animation:klMostra 1.1s ease-in-out 3}
@keyframes klMostra{50%{background:rgba(255,255,255,.12);box-shadow:0 0 0 2px rgba(255,255,255,.92),0 0 22px 4px rgba(120,200,255,.6)}}
.kl-fly{position:fixed;left:0;top:0;width:64px;height:64px;object-fit:contain;z-index:99999;pointer-events:none;filter:drop-shadow(0 8px 8px rgba(0,0,0,.4))}
.kl-back{position:fixed;inset:0;background:rgba(5,8,20,.5);z-index:99990;opacity:0;transition:opacity .2s;pointer-events:none}
.kl-back.open{opacity:1;pointer-events:auto}
.kl-sheet{position:fixed;left:0;right:0;bottom:0;z-index:99991;background:#fff;color:#151a2c;border-radius:22px 22px 0 0;padding:10px 16px calc(16px + env(safe-area-inset-bottom));
  max-height:82vh;display:flex;flex-direction:column;gap:12px;transform:translateY(105%);transition:transform .25s cubic-bezier(.2,.8,.2,1);font-family:Inter,system-ui,sans-serif;box-shadow:0 -12px 40px rgba(0,0,0,.35)}
.kl-sheet.open{transform:none}
.kl-grab{width:44px;height:5px;border-radius:9px;background:#d7dae3;align-self:center}
.kl-sheet .kl-card{box-shadow:none;padding:4px 0}
.kl-sheet .kl-card-img{flex-basis:104px;height:118px}
.kl-sheet .kl-card-img img{max-width:98px;max-height:112px}
.kl-sheet .kl-pn-list{max-height:52vh;padding:0}
.kl-sheet .kl-pn-foot{padding:4px 0 0;border:0}
.kl-sh-btns{display:flex;gap:10px}
.kl-sh-btns .kl-x2{flex:0 0 auto;border:1px solid #d9dce6;background:#fff;color:#151a2c;border-radius:14px;font:700 15px/1 Inter,sans-serif;padding:15px 18px;cursor:pointer}
.kl-viz{display:flex;flex-direction:column;gap:7px}
.kl-viz span{font-size:12px;font-weight:700;color:#5d6580;text-transform:uppercase;letter-spacing:.06em}
.kl-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
.kl-chip{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:4px;width:76px;border:1px solid #e3e6ee;background:#fff;border-radius:12px;padding:7px 4px;cursor:pointer;color:#151a2c}
.kl-chip.at{border-color:#e3131b;box-shadow:0 0 0 2px rgba(227,19,27,.18)}
.kl-chip img{width:44px;height:44px;object-fit:contain}
.kl-chip i{font-style:normal;font-size:10.5px;line-height:1.15;text-align:center;max-height:2.3em;overflow:hidden}
@media (prefers-reduced-motion:reduce){.kl-u.novo,.kl-cart.bump,.kl-panel,.kl-cta-vazio,.kl.kl-mostra .kl-spot{animation:none}.kl-sheet{transition:none}}
`;
  var MOB = `
  #k10LojaWrap{margin:0 -4px 22px}
  .kl{border-radius:18px}
  .kl-view{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;scrollbar-width:none;overscroll-behavior-x:contain}
  .kl-view::-webkit-scrollbar{display:none}
  .kl-stage{height:var(--kh);width:calc(var(--kh) * 2);aspect-ratio:auto}
  .kl-hint{top:12px;left:12px;transform:none;font-size:12.5px;padding:8px 12px}
  .kl-mini{display:flex;align-items:center;gap:7px;position:absolute;right:10px;bottom:10px;z-index:7;border:2px solid #fff;border-radius:999px;background:#e3131b;color:#fff;font:800 13.5px/1 Inter,system-ui,sans-serif;padding:9px 13px;box-shadow:0 8px 20px rgba(0,0,0,.45);cursor:pointer;-webkit-tap-highlight-color:transparent}
  .kl-mini .kl-mn{font-weight:800;background:#fff;color:#e3131b;border-radius:999px;min-width:22px;height:22px;line-height:22px;text-align:center;padding:0 5px}
  .kl-seta{display:grid;place-items:center;position:absolute;top:42%;z-index:6;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.35);
    background:rgba(8,10,22,.55);color:#fff;font-size:22px;line-height:1;cursor:pointer;backdrop-filter:blur(4px)}
  .kl-seta.e{left:8px}.kl-seta.d{right:8px}
  .kl-seta[disabled]{opacity:0;pointer-events:none}
  .kl-panel{display:none!important}
`;
  /* regras de celular: valem até 760px de largura, ou na prévia "#celular" (html.kl-cel) */
  css += '@media (max-width:760px){' + MOB + '}' +
    MOB.replace(/(^|\})\s*([^{}@]+)\{/g, function (m, a, sel) {
      return a + sel.split(',').map(function (x) { return 'html.kl-cel ' + x.trim(); }).join(',') + '{';
    }) +
    'html.kl-cel #k10LojaWrap{width:390px;margin:0 auto 22px}html.kl-cel .kl{--kh:min(70vh,540px)}';
  var st = document.createElement('style');
  st.id = 'k10-vitrine-loja-css';
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- carrinho desenhado (fundo e frente) ---------- */
  function linhasV(x0a, x1a, x0b, x1b, ya, yb, n) {
    var s = '';
    for (var i = 1; i < n; i++) {
      var t = i / n;
      s += 'M' + (x0a + (x1a - x0a) * t).toFixed(1) + ' ' + ya + 'L' + (x0b + (x1b - x0b) * t).toFixed(1) + ' ' + yb;
    }
    return s;
  }
  function linhasH(ax, ay, bx, by, cx, cy, dx, dy, n) { /* lado esquerdo a→b, direito c→d */
    var s = '';
    for (var i = 1; i < n; i++) {
      var t = i / n;
      s += 'M' + (ax + (bx - ax) * t).toFixed(1) + ' ' + (ay + (by - ay) * t).toFixed(1) +
           'L' + (cx + (dx - cx) * t).toFixed(1) + ' ' + (cy + (dy - cy) * t).toFixed(1);
    }
    return s;
  }
  var CROMO = '<defs><linearGradient id="klCr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fb"/><stop offset=".45" stop-color="#aab3bf"/>' +
    '<stop offset=".55" stop-color="#7d8794"/><stop offset="1" stop-color="#d9dee6"/></linearGradient>' +
    '<linearGradient id="klRd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4b52"/><stop offset="1" stop-color="#b80c13"/></linearGradient></defs>';
  var FUNDO = '<svg viewBox="0 0 400 360" aria-hidden="true">' + CROMO +
    '<polygon points="78,40 368,40 338,206 112,206" fill="rgba(10,12,18,.28)"/>' +
    '<path d="' + linhasV(78, 368, 112, 338, 40, 206, 14) + linhasH(78, 40, 112, 206, 368, 40, 338, 206, 6) + '" stroke="#8d96a2" stroke-width="1.6" fill="none" opacity=".75"/>' +
    '<polygon points="112,206 338,206 300,232 72,232" fill="rgba(0,0,0,.22)"/>' +
    '<path d="' + linhasV(112, 338, 72, 300, 206, 232, 12) + '" stroke="#8d96a2" stroke-width="1.4" opacity=".6"/>' +
    '<path d="M78 40L368 40M78 40L112 206M368 40L338 206M112 206L338 206" stroke="url(#klCr)" stroke-width="4" stroke-linecap="round" fill="none"/>' +
    '</svg>';
  var FRENTE = '<svg viewBox="0 0 400 360" aria-hidden="true">' + CROMO +
    /* chassi e rodas */
    '<path d="M72 232L86 318M300 232L312 318M112 206L124 300M338 206L346 300M86 318L312 318M124 300L346 300M86 318L124 300M312 318L346 300M98 290L318 290M118 280L330 280" stroke="url(#klCr)" stroke-width="4.5" stroke-linecap="round" fill="none"/>' +
    '<g fill="#15171c"><circle cx="124" cy="314" r="11"/><circle cx="346" cy="314" r="11"/><circle cx="88" cy="334" r="15"/><circle cx="312" cy="334" r="15"/></g>' +
    '<g fill="#9aa3ad"><circle cx="124" cy="314" r="4"/><circle cx="346" cy="314" r="4"/><circle cx="88" cy="334" r="5.5"/><circle cx="312" cy="334" r="5.5"/></g>' +
    '<path d="M86 318L88 334M312 318L312 334M124 300L124 314M346 300L346 314" stroke="#6b7480" stroke-width="5"/>' +
    /* cabo e pegador vermelho */
    '<path d="M336 66L362 24M368 40L388 6" stroke="url(#klCr)" stroke-width="5" stroke-linecap="round"/>' +
    '<path d="M358 28L392 4" stroke="url(#klRd)" stroke-width="13" stroke-linecap="round"/>' +
    /* lateral (tela da frente) */
    '<polygon points="36,66 336,66 300,232 72,232" fill="rgba(235,242,250,.06)"/>' +
    '<path d="' + linhasV(36, 336, 72, 300, 66, 232, 16) + linhasH(36, 66, 72, 232, 336, 66, 300, 232, 6) + '" stroke="url(#klCr)" stroke-width="2.1" fill="none"/>' +
    /* ponta esquerda */
    '<polygon points="36,66 78,40 112,206 72,232" fill="rgba(235,242,250,.05)"/>' +
    '<path d="' + linhasH(36, 66, 72, 232, 78, 40, 112, 206, 6) + 'M50 57.3L85.3 223.3M64 48.7L98.7 214.7" stroke="url(#klCr)" stroke-width="1.8" fill="none"/>' +
    /* bordas grossas */
    '<path d="M36 66L336 66L300 232L72 232Z M36 66L78 40 M336 66L368 40 M72 232L112 206" stroke="url(#klCr)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>' +
    /* plaquinha K10 */
    '<g transform="translate(196 200) rotate(-1)"><rect x="0" y="0" width="64" height="25" rx="5" fill="url(#klRd)" stroke="#fff" stroke-width="1.5"/>' +
    '<text x="32" y="18.5" text-anchor="middle" font-family="Saira Condensed,Inter,Arial,sans-serif" font-weight="700" font-size="17" fill="#fff">K10</text></g>' +
    '</svg>';

  /* ---------- montagem ---------- */
  var wrap, sec, viewEl, stage, tip, cartBtn, load, badge, pill, panel, sheet, back, setaE, setaD, mini, ctaMsg, mostraTimer;
  var lastType = 'mouse', tipTimer = 0, panelOpen = false, downInside = false, sheetMode = '', sheetId = '';
  var lastSig = '', lastUnits = 0, prevCount = -1;

  function pct(n, d) { return (n / d * 100).toFixed(3) + '%'; }
  function spotsHTML() {
    IDS = SPOTS.map(function (s) { return rid(s[0]); });
    return SPOTS.map(function (s, i) {
      var p = P(IDS[i]);
      if (!p) return '';
      return '<button type="button" class="kl-spot" data-kl-i="' + i + '" data-id="' + e_(IDS[i]) + '" style="left:' + pct(s[1], W) + ';top:' + pct(s[2], H) +
        ';width:' + pct(s[3] - s[1], W) + ';height:' + pct(s[4] - s[2], H) + '" aria-label="' + e_(p.name) + ', ' + e_(R$(preco(p))) + '"></button>';
    }).join('');
  }
  function build() {
    wrap = document.createElement('div');
    wrap.id = 'k10LojaWrap';
    wrap.innerHTML =
      '<section class="kl" aria-label="Loja K10: escolha os produtos na foto">' +
        '<div class="kl-view"><div class="kl-stage">' +
          '<img class="kl-bg" src="' + FOTO + '-1600.webp?v=6" srcset="' + FOTO + '-1000.webp?v=6 1000w, ' + FOTO + '-1600.webp?v=6 1600w, ' + FOTO + '.webp?v=6 2576w, ' + FOTO + '-3840.webp?v=6 3840w" ' +
            'sizes="(max-width:760px) 850px, 1170px" width="2576" height="1288" fetchpriority="high" decoding="async" ' +
            'alt="Distribuidora K10 por dentro: geladeiras e prateleiras com cervejas, refrigerantes, águas, energéticos, destilados e conveniência">' +
          '<div class="kl-spots">' + spotsHTML() + '</div>' +
          '<button type="button" class="kl-cart" aria-label="Carrinho">' +
            '<span class="kl-sombra"></span>' + FUNDO + '<div class="kl-load"></div>' + FRENTE +
            '<span class="kl-badge" hidden>0</span><span class="kl-pill">🛒 Carrinho vazio</span>' +
          '</button>' +
        '</div></div>' +
        '<div class="kl-hint">' + (estreito() ? '👆 Toque no produto · arraste para ver a loja' : '🖱️ Passe o mouse nos produtos · clique para pôr no carrinho') + '</div>' +
        '<button type="button" class="kl-seta e" aria-label="Ver a parte da esquerda da loja" disabled>‹</button>' +
        '<button type="button" class="kl-seta d" aria-label="Ver a parte da direita da loja">›</button>' +
        '<button type="button" class="kl-mini" aria-label="Abrir o carrinho">🛒 <b class="kl-mn">0</b><span class="kl-mt">Carrinho</span></button>' +
        '<div class="kl-tip" role="tooltip" hidden></div>' +
        '<div class="kl-panel" role="dialog" aria-label="Seu carrinho" hidden></div>' +
      '</section>' +
      '<div class="kl-cta"><button type="button" class="kl-cta-btn">Compre fácil aqui</button><small>🛵 Entrega e retirada 🏪</small>' +
        '<div class="kl-cta-vazio" role="status" aria-live="polite" hidden></div></div>';
    sec = wrap.querySelector('.kl');
    viewEl = wrap.querySelector('.kl-view');
    stage = wrap.querySelector('.kl-stage');
    tip = wrap.querySelector('.kl-tip');
    cartBtn = wrap.querySelector('.kl-cart');
    load = wrap.querySelector('.kl-load');
    badge = wrap.querySelector('.kl-badge');
    pill = wrap.querySelector('.kl-pill');
    panel = wrap.querySelector('.kl-panel');
    setaE = wrap.querySelector('.kl-seta.e');
    setaD = wrap.querySelector('.kl-seta.d');
    mini = wrap.querySelector('.kl-mini');
    ctaMsg = wrap.querySelector('.kl-cta-vazio');
    wrap.querySelector('.kl-cta-btn').addEventListener('click', compreFacil);

    back = document.createElement('div'); back.className = 'kl-back';
    sheet = document.createElement('div'); sheet.className = 'kl-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
    document.body.appendChild(back); document.body.appendChild(sheet);

    /* mouse / toque nos produtos */
    sec.addEventListener('pointerdown', function (ev) { lastType = ev.pointerType || 'mouse'; }, true);
    sec.addEventListener('pointerover', function (ev) {
      var sp = ev.target.closest && ev.target.closest('.kl-spot');
      if (!sp || (ev.pointerType && ev.pointerType !== 'mouse')) return;
      showTip(sp);
    });
    sec.addEventListener('pointerout', function (ev) {
      var sp = ev.target.closest && ev.target.closest('.kl-spot');
      if (!sp) return;
      var to = ev.relatedTarget && ev.relatedTarget.closest && ev.relatedTarget.closest('.kl-spot');
      if (to) return;
      clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 90);
    });
    sec.addEventListener('focusin', function (ev) { if (ev.target.classList && ev.target.classList.contains('kl-spot') && lastType === 'mouse') showTip(ev.target); });
    sec.addEventListener('focusout', function (ev) { if (ev.target.classList && ev.target.classList.contains('kl-spot')) hideTip(); });
    sec.addEventListener('click', function (ev) {
      var sp = ev.target.closest('.kl-spot');
      if (sp) {
        ev.preventDefault(); ev.stopPropagation();
        sec.classList.add('usou');
        if (lastType === 'touch' || lastType === 'pen' || document.documentElement.classList.contains('kl-cel')) openProd(sp.dataset.id, sp);
        else addItem(sp.dataset.id, sp);
        return;
      }
      if (ev.target.closest('.kl-mini')) { ev.preventDefault(); ev.stopPropagation(); openCartSheet(); return; }
      if (ev.target.closest('.kl-cart')) {
        ev.preventDefault(); ev.stopPropagation();
        if (estreito() || lastType === 'touch' || lastType === 'pen') openCartSheet(); else togglePanel();
        return;
      }
      if (ev.target.closest('.kl-x')) { ev.preventDefault(); closePanel(); return; }
      var s = ev.target.closest('.kl-seta');
      if (s) { ev.preventDefault(); viewEl.scrollBy({ left: (s.classList.contains('d') ? 1 : -1) * viewEl.clientWidth * 0.7, behavior: RM ? 'auto' : 'smooth' }); }
    });
    viewEl.addEventListener('scroll', function () { sec.classList.add('usou'); setas(); }, { passive: true });
    viewEl.addEventListener('scroll', hideTip, { passive: true });

    /* fecha o painel ao clicar fora */
    document.addEventListener('pointerdown', function (ev) {
      downInside = !!(panel && (panel.contains(ev.target) || cartBtn.contains(ev.target)));
    }, true);
    document.addEventListener('click', function () { if (panelOpen && !downInside) closePanel(); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { closePanel(); closeSheet(); hideTip(); } });

    /* folha do celular */
    back.addEventListener('click', closeSheet);
    sheet.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-kl]');
      if (!b) return;
      var a = b.getAttribute('data-kl');
      if (a === 'close') { closeSheet(); return; }
      if (a === 'chip') { showProd(b.getAttribute('data-id'), +b.getAttribute('data-i')); return; }
      if (a === 'add') {
        var id = b.getAttribute('data-id'), from = wrap.querySelector('.kl-spot[data-kl-i="' + sheet.getAttribute('data-i') + '"]') || cartBtn;
        closeSheet();
        setTimeout(function () { addItem(id, from); }, RM ? 0 : 140);
      }
    });
    if (NARROW.addEventListener) NARROW.addEventListener('change', function () { closePanel(); setas(); });
  }

  function mount() {
    var slot = document.getElementById('k10LojaSlot');
    if (!slot) return false;
    if (!wrap) build();
    var sl = viewEl ? viewEl.scrollLeft : 0;
    slot.replaceWith(wrap);
    if (sl && viewEl.scrollLeft !== sl) viewEl.scrollLeft = sl;
    syncCart();
    setas();
    return true;
  }

  function setas() {
    if (!viewEl || !setaE) return;
    var max = viewEl.scrollWidth - viewEl.clientWidth;
    setaE.disabled = viewEl.scrollLeft < 8;
    setaD.disabled = max <= 8 || viewEl.scrollLeft > max - 8;
  }

  /* ---------- cartão do produto ---------- */
  function cardHTML(id, modo) {
    var p = P(id);
    if (!p) return '';
    var now = preco(p), old = Number(p.promoFrom) || 0, off = old > now ? Math.round((old - now) / old * 100) : 0;
    var pode = ok(p), q = qtdNo(id);
    var dica = pode ? (sabor(id) ? (modo === 'tip' ? 'Clique para escolher o sabor' : '') : (modo === 'tip' ? 'Clique para colocar no carrinho' : '')) : '';
    return '<div class="kl-card' + (pode ? '' : ' off') + '">' +
      '<div class="kl-card-img">' + (off ? '<span class="kl-off">-' + off + '%</span>' : '') + '<img src="' + e_(foto(id)) + '" alt=""></div>' +
      '<div class="kl-card-tx"><b>' + e_(p.name) + '</b>' + (p.description ? '<small>' + e_(p.description) + '</small>' : '') +
      '<div class="kl-pr">' + (off ? '<s>' + R$(old) + '</s>' : '') + '<strong>' + R$(now) + '</strong></div>' +
      (off ? '<span class="kl-promo">🔥 Promoção</span>' : '') +
      (pode ? (dica ? '<em>' + dica + '</em>' : '') : '<em class="kl-esg">' + (p.active === false ? 'Indisponível no momento' : 'Esgotado no momento') + '</em>') +
      (q && pode ? '<span class="kl-tem">✓ ' + q + ' no carrinho</span>' : '') +
      '</div></div>';
  }
  function showTip(sp) {
    clearTimeout(tipTimer);
    var id = sp.dataset.id;
    wrap.querySelectorAll('.kl-spot.on').forEach(function (x) { if (x !== sp) x.classList.remove('on'); });
    sp.classList.add('on');
    sp.classList.toggle('esg', !ok(P(id)));
    tip.innerHTML = cardHTML(id, 'tip');
    tip.hidden = false;
    var sr = sec.getBoundingClientRect(), r = sp.getBoundingClientRect();
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var x = r.left - sr.left + r.width / 2 - w / 2;
    x = Math.max(10, Math.min(sr.width - w - 10, x));
    var y = r.top - sr.top - h - 12;
    if (y < 10) y = r.bottom - sr.top + 12;
    if (y + h > sr.height - 6) y = Math.max(6, sr.height - h - 6);
    tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  function hideTip() {
    if (!tip) return;
    tip.hidden = true;
    wrap && wrap.querySelectorAll('.kl-spot.on').forEach(function (x) { x.classList.remove('on'); });
  }

  /* produtos da mesma prateleira (para o toque no celular) */
  /* geladeiras e prateleira da direita (x inicial, x final); a prateleira de cima usa distância */
  var MOVEIS = [[100,380],[400,680],[700,945],[970,1225],[1245,1495],[1515,1775],[2095,2540]];
  function movel(x, y) { if (y < 270) return -1; for (var k = 0; k < MOVEIS.length; k++) if (x >= MOVEIS[k][0] && x <= MOVEIS[k][1]) return k; return -2; }
  function vizinhos(i) {
    var s = SPOTS[i], cy = (s[2] + s[4]) / 2, cx = (s[1] + s[3]) / 2, m = movel(cx, cy), vistos = {}, out = [];
    SPOTS.forEach(function (o, j) {
      var oy = (o[2] + o[4]) / 2, ox = (o[1] + o[3]) / 2, oid = IDS[j];
      var junto = m >= 0 ? movel(ox, oy) === m : Math.abs(ox - cx) < 420;
      if (junto && Math.abs(oy - cy) < 45 && oid && !vistos[oid] && P(oid)) { vistos[oid] = 1; out.push([oid, j, ox]); }
    });
    out.sort(function (a, b) { return a[2] - b[2]; });
    return out;
  }
  function openProd(id, sp) { hideTip(); showProd(id, +sp.getAttribute('data-kl-i')); openSheet('prod'); }
  function showProd(id, i) {
    var p = P(id), pode = ok(p), viz = vizinhos(i);
    sheetId = id; sheet.setAttribute('data-i', i);
    sheet.innerHTML = '<div class="kl-grab"></div>' + cardHTML(id, 'sheet') +
      (viz.length > 1 ? '<div class="kl-viz"><span>Nesta prateleira</span><div class="kl-chips">' + viz.map(function (v) {
        var q = P(v[0]);
        return '<button type="button" class="kl-chip' + (v[0] === id ? ' at' : '') + '" data-kl="chip" data-id="' + e_(v[0]) + '" data-i="' + v[1] + '">' +
          '<img src="' + e_(foto(v[0])) + '" alt=""><i>' + e_(q.name) + '</i></button>';
      }).join('') + '</div></div>' : '') +
      '<div class="kl-sh-btns"><button type="button" class="kl-x2" data-kl="close">Fechar</button>' +
      (pode ? '<button type="button" class="kl-add" data-kl="add" data-id="' + e_(id) + '">' + (sabor(id) ? 'Escolher sabor' : '🛒 Colocar no carrinho') + '</button>'
            : '<button type="button" class="kl-add" disabled style="background:#c9ccd6">Indisponível</button>') + '</div>';
  }

  /* ---------- carrinho ---------- */
  function linhas() { try { return cartLines(); } catch (e) { return []; } }
  function linhaFoto(l) { try { return foto(l.photo || l.key.replace(/^[a-z]:/, '')); } catch (e) { return ''; } }
  function syncCart(force) {
    if (!wrap) return;
    var ls = linhas(), units = [];
    ls.forEach(function (l) {
      var pid = String(l.photo || l.key.replace(/^[a-z]:/, ''));
      for (var k = 0; k < l.q && units.length < SLOTS.length; k++) units.push(pid);
    });
    var n = 0; try { n = cartCount(); } catch (e) { n = units.length; }
    var tot = 0; try { tot = cartTotal(); } catch (e) {}
    var sig = units.join(',') + '|' + n + '|' + tot;
    if (sig !== lastSig || force) {
      var html = '';
      units.forEach(function (pid, k) {
        var sl = SLOTS[k], cx = caixa(pid), w = cx[0] * sl[2] * 1.3, h = cx[1] * sl[2] * 1.3;
        var x = Math.max(sl[4], Math.min(sl[5] - w, sl[0] - w / 2));   /* não sai pelas laterais do cesto */
        html += '<img class="kl-u' + (k >= lastUnits && lastSig !== '' ? ' novo' : '') + '" src="' + e_(foto(pid)) + '" alt="" style="left:' +
          (x / 4).toFixed(2) + '%;top:' + ((sl[1] - h) / 3.6).toFixed(2) + '%;width:' + (w / 4).toFixed(2) + '%;height:' + (h / 3.6).toFixed(2) +
          '%;z-index:' + (sl[3] * 10 + k) + ';--r:' + ROT[k] + 'deg;animation-delay:' + (k >= lastUnits ? (k - lastUnits) * 60 : 0) + 'ms">';
      });
      load.innerHTML = html;
      badge.hidden = !n; badge.textContent = n > 99 ? '99+' : n;
      pill.innerHTML = n ? '🛒 ' + n + (n === 1 ? ' item' : ' itens') + ' · <b>' + R$(tot) + '</b>' : '🛒 Carrinho vazio';
      if (mini) { mini.querySelector('.kl-mn').textContent = n > 99 ? '99+' : n; mini.querySelector('.kl-mt').textContent = n ? R$(tot) : 'Carrinho'; }
      cartBtn.setAttribute('aria-label', n ? 'Carrinho com ' + n + (n === 1 ? ' item' : ' itens') + ', total ' + R$(tot) + '. Ver e editar' : 'Carrinho vazio');
      if (n && ctaMsg) ctaMsg.hidden = true;
      if (prevCount >= 0 && n > prevCount) bump();
      prevCount = n; lastUnits = units.length; lastSig = sig;
    }
    if (panelOpen) fillPanel(panel);
    if (sheetMode === 'cart') fillPanel(sheet, true);
  }
  function bump() {
    if (RM || !cartBtn) return;
    [cartBtn, mini].forEach(function (b) { if (!b) return; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
  }
  function fillPanel(el, folha) {
    var ls = linhas(), tot = 0; try { tot = cartTotal(); } catch (e) {}
    el.innerHTML = (folha ? '<div class="kl-grab"></div>' : '') +
      '<div class="kl-pn-head"' + (folha ? ' style="padding:0 0 8px"' : '') + '><b>🛒 Seu carrinho</b><button type="button" class="kl-x" ' + (folha ? 'data-kl="close"' : '') + ' aria-label="Fechar">×</button></div>' +
      '<div class="kl-pn-list">' + (ls.length ? ls.map(function (l) {
        return '<div class="kl-ln"><img src="' + e_(linhaFoto(l)) + '" alt=""><span class="nm">' + e_(l.name) + '</span><span class="tt">' + R$(l.price * l.q) + '</span>' +
          '<span class="un">' + R$(l.price) + ' cada</span>' +
          '<span class="kl-q"><button type="button" data-action="qty" data-id="' + e_(l.key) + '" data-delta="-1" aria-label="Diminuir ' + e_(l.name) + '">−</button><b>' + l.q +
          '</b><button type="button" data-action="qty" data-id="' + e_(l.key) + '" data-delta="1" aria-label="Aumentar ' + e_(l.name) + '">+</button></span></div>';
      }).join('') : '<p class="kl-empty">Seu carrinho está vazio.<br>' + (estreito() ? 'Toque' : 'Clique') + ' nos produtos da loja para colocar aqui.</p>') + '</div>' +
      '<div class="kl-pn-foot"><div class="kl-tot"><span>Total dos produtos</span><b>' + R$(tot) + '</b></div>' +
      '<button type="button" class="kl-go" data-go="cart"' + (ls.length ? '' : ' disabled') + '>Finalizar pedido</button></div>';
  }
  function togglePanel() { if (panelOpen) closePanel(); else openPanel(); }
  function openPanel() { hideTip(); fillPanel(panel); panel.hidden = false; panelOpen = true; }
  function closePanel() { if (!panel) return; panel.hidden = true; panelOpen = false; }
  function openCartSheet() { hideTip(); closePanel(); fillPanel(sheet, true); openSheet('cart'); }
  function openSheet(mode) {
    sheetMode = mode;
    back.classList.add('open');
    requestAnimationFrame(function () { sheet.classList.add('open'); });
  }
  function closeSheet() {
    if (!sheet) return;
    sheetMode = '';
    sheet.classList.remove('open'); back.classList.remove('open');
  }
  /* clique em "Finalizar" / quantidade dentro da folha: o app trata (data-go / data-action);
     a folha fecha quando sai da página inicial */
  document.addEventListener('click', function (ev) {
    if (!sheet || sheetMode !== 'cart') return;
    var g = ev.target.closest && ev.target.closest('[data-go]');
    if (g && sheet.contains(g)) closeSheet();
  }, true);

  /* "Compre fácil aqui": com produto no carrinho vai direto para o pagamento;
     com o carrinho vazio mostra o aviso e aponta os produtos da foto */
  function compreFacil(ev) {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    closePanel(); closeSheet(); hideTip();
    var n = 0; try { n = cartCount(); } catch (e) { n = linhas().length; }
    if (n > 0) {
      if (document.documentElement.classList.contains('k10-pausada')) {   /* loja pausada no ADM */
        avisar('🔴 Estamos fechados agora, voltamos já! Os pedidos pelo site estão pausados. Chame a K10 no WhatsApp.', true);
        return;
      }
      try { go('checkout'); } catch (e) { console.warn('vitrine-loja', e); }
      return;
    }
    var toque = estreito() || lastType === 'touch' || lastType === 'pen' || document.documentElement.classList.contains('kl-cel');
    ctaMsg.innerHTML = '<b>🛒 Seu carrinho está vazio</b><span>' +
      (toque ? 'Toque em um produto na foto da loja e depois em “Colocar no carrinho”.'
             : 'Clique em um produto na foto da loja: ele vai direto para o carrinho.') +
      ' Depois é só ' + (toque ? 'tocar' : 'clicar') + ' em <b>Compre fácil aqui</b> para ir ao pagamento.</span>';
    ctaMsg.hidden = false;
    sec.classList.remove('usou');                     /* a dica em cima da foto volta a aparecer */
    sec.classList.remove('kl-mostra'); void sec.offsetWidth; sec.classList.add('kl-mostra');
    clearTimeout(mostraTimer); mostraTimer = setTimeout(function () { sec.classList.remove('kl-mostra'); }, 3600);
    try { wrap.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'end' }); } catch (e) {}
  }

  function addItem(id, from) {
    var p = P(id);
    if (!p) return;
    if (!ok(p)) {
      if (from && from.classList) { from.classList.remove('no'); void from.offsetWidth; from.classList.add('no'); }
      avisar(p.name + ': ' + (p.active === false ? 'indisponível no momento.' : 'esgotado no momento.'), true);
      return;
    }
    if (sabor(id) && typeof flavorModal === 'function') { hideTip(); flavorModal(id, 'cart'); return; }
    var antes = qtdNo(id);
    changeCart('p:' + id, 1);
    if (qtdNo(id) > antes) fly(from, id);
    if (tip && !tip.hidden && from && from.classList && from.classList.contains('kl-spot')) showTip(from);
  }
  function fly(from, id) {
    if (RM || !from || !cartBtn || !from.getBoundingClientRect) return;
    var alvo = cartBtn, t = cartBtn.getBoundingClientRect();
    if (estreito() && mini && viewEl) {   /* no celular o carrinho pode estar fora da tela: vai para o botão do canto */
      var v = viewEl.getBoundingClientRect();
      if (t.left + t.width * 0.5 < v.left || t.left + t.width * 0.5 > v.right) { alvo = mini; t = mini.getBoundingClientRect(); }
    }
    var r = from.getBoundingClientRect();
    if (!t.width) return;
    var x0 = r.left + r.width / 2 - 32, y0 = r.top + r.height / 2 - 32;
    var x1 = t.left + t.width * 0.48 - 32, y1 = t.top + t.height * (alvo === mini ? 0.5 : 0.22) - 32;
    var mx = (x0 + x1) / 2, my = Math.min(y0, y1) - Math.min(160, Math.abs(x1 - x0) * 0.25 + 60);
    var im = document.createElement('img');
    im.className = 'kl-fly'; im.src = foto(id); im.alt = '';
    document.body.appendChild(im);
    if (!im.animate) { im.remove(); return; }
    var a = im.animate([
      { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1.15)', opacity: 1 },
      { transform: 'translate(' + mx + 'px,' + my + 'px) scale(.95) rotate(-8deg)', opacity: 1, offset: .45 },
      { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.5) rotate(6deg)', opacity: .85 }
    ], { duration: 620, easing: 'cubic-bezier(.35,.1,.3,1)' });
    a.onfinish = a.oncancel = function () { im.remove(); };
  }

  /* ---------- liga no app ---------- */
  var _render = render;
  function tela() { try { return view; } catch (e) { return ''; } }   /* "view" é a tela atual do app */
  render = function () {
    var sl = viewEl ? viewEl.scrollLeft : 0, y0 = window.scrollY, t0 = tela();
    var r = _render.apply(this, arguments);
    try {
      if (!mount()) { closePanel(); hideTip(); }
      if (viewEl && sl && viewEl.isConnected && viewEl.scrollLeft !== sl) viewEl.scrollLeft = sl;
      /* a loja sai e volta no redesenho: não deixa a página pular */
      if (wrap && wrap.isConnected && tela() === t0 && Math.abs(window.scrollY - y0) > 1) window.scrollTo(window.scrollX, y0);
    } catch (e) { console.warn('vitrine-loja', e); }
    return r;
  };
  if (typeof saveCart === 'function') {
    var _sc = saveCart;
    saveCart = function () { var r = _sc.apply(this, arguments); setTimeout(function () { syncCart(); }, 0); return r; };
  }
  window.addEventListener('storage', function (e) { if (e.key === 'k10-carrinho') setTimeout(syncCart, 0); });
  /* caso alguma parte do app desenhe a página sem passar por render() */
  var app = document.getElementById('app');
  if (app && window.MutationObserver) {
    new MutationObserver(function () { if (document.getElementById('k10LojaSlot')) mount(); }).observe(app, { childList: true, subtree: true });
  }
  /* primeira tela: o app já desenhou antes deste arquivo carregar */
  try { render(); } catch (e) { console.warn('vitrine-loja', e); }
  window.addEventListener('resize', function () { hideTip(); setas(); });
})();
