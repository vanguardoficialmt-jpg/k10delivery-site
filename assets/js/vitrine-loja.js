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
     com o carrinho vazio mostra o aviso embaixo do botão e faz os produtos da foto piscarem.
   - Caixa nas portas (13/12/2026): com produto no carrinho, "Compre fácil aqui" abre o caixa dentro do
     retângulo das 6 portas (no celular, cobrindo a loja): receber → pagamento → seus dados → confirmar.
     "Faltou alguma coisa?" fecha o caixa e as geladeiras voltam. Quem envia o pedido é o app (form #checkoutForm). */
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
  /* caixa nas portas (13/12/2026) */
  var CXCSS = `
.kl .kl-bg{transition:filter .6s ease}
.kl.cx-on .kl-bg{filter:brightness(.55) saturate(.85)}
.kl.cx-on .kl-hint,.kl.cx-on .kl-mini,.kl.cx-on .kl-seta{opacity:0!important;pointer-events:none!important}
.kl-cx{position:absolute;z-index:6;container-type:size}
.kl-cx[hidden]{display:none}
.kl-cx.portas{left:3.69%;top:33.07%;width:65.34%;height:48.94%}
.kl-cx.cheio{inset:0;z-index:9}
.kl-cx-brilho{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:14px;z-index:2}
.kl-cx-luz{position:absolute;top:-15%;bottom:-15%;left:0;width:36%;opacity:0;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(214,236,255,.6),rgba(255,255,255,0));mix-blend-mode:screen}
.kl-cx-linha{position:absolute;left:0;right:0;top:50%;height:2px;margin-top:-1px;z-index:3;opacity:0;pointer-events:none;
  background:linear-gradient(90deg,rgba(120,190,255,0),#9fd0ff 18%,#fff 50%,#9fd0ff 82%,rgba(120,190,255,0));
  box-shadow:0 0 12px 2px rgba(120,190,255,.75),0 0 30px 6px rgba(43,140,255,.35)}
.kl-cx-box{position:absolute;inset:0;z-index:1;margin:0;display:flex;flex-direction:column;gap:.6em;padding:.75em .85em .8em;border-radius:14px;box-sizing:border-box;
  font:500 12.5px/1.35 Inter,system-ui,sans-serif;font-size:clamp(10px,1.72cqw,14px);color:#eef3ff;text-align:left;
  background:linear-gradient(180deg,rgba(10,22,58,.9),rgba(5,11,32,.95));border:1px solid rgba(120,170,255,.4);
  box-shadow:0 24px 50px -16px rgba(0,0,0,.75),inset 0 1px 0 rgba(255,255,255,.08);
  -webkit-backdrop-filter:blur(12px) saturate(1.25);backdrop-filter:blur(12px) saturate(1.25)}
.kl-cx button{font-family:inherit}
.kl-cx button:focus-visible,.kl-cx input:focus-visible{outline:2px solid #9fd0ff;outline-offset:2px}
.kl-cx-top{display:flex;align-items:center;gap:.8em;min-height:2.4em}
.kl-cx-marca{display:flex;align-items:center;gap:.55em;flex:0 0 auto}
.kl-cx-selo{display:grid;place-items:center;width:2.3em;height:2.3em;border-radius:.6em;background:linear-gradient(180deg,#ff2a32,#c40f17);color:#fff;
  font:700 1.05em/1 'Saira Condensed',Inter,sans-serif;letter-spacing:.04em;box-shadow:0 4px 12px -4px rgba(227,19,27,.8)}
.kl-cx-marca b{display:block;font:700 1.25em/1 'Saira Condensed',Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#fff}
.kl-cx-marca small{display:block;font-size:.76em;color:#9fb0d6;margin-top:.2em}
.kl-cx-pills{display:flex;gap:.3em;margin:0 0 0 auto;padding:0;list-style:none}
.kl-cx-pill{display:flex;align-items:center;gap:.4em;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#b9c6e6;border-radius:999px;
  padding:.3em .7em .3em .3em;font:600 .8em/1 Inter,sans-serif;cursor:pointer;white-space:nowrap;transition:background .25s,border-color .25s,color .25s}
.kl-cx-pill i{display:grid;place-items:center;width:1.6em;height:1.6em;border-radius:50%;background:rgba(255,255,255,.1);font-style:normal;font-size:.92em;font-weight:800}
.kl-cx-pill:hover{border-color:rgba(120,170,255,.5)}
.kl-cx-pill.at{background:linear-gradient(180deg,#2b8cff,#1258d8);border-color:#63aaff;color:#fff}
.kl-cx-pill.at i{background:#fff;color:#1258d8}
.kl-cx-pill.ok{color:#dfe8ff}
.kl-cx-pill.ok i{background:#22c55e;color:#062b14}
.kl-cx-px{display:none;margin-left:auto;font-size:.82em;font-weight:700;color:#9fc6ff;white-space:nowrap}
.kl-cx-x{flex:0 0 auto;width:2.1em;height:2.1em;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#fff;font-size:.95em;cursor:pointer}
.kl-cx-x:hover{background:rgba(255,255,255,.16)}
.kl-cx-corpo{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 34%;gap:.8em}
.kl-cx-main{min-height:0;display:flex;flex-direction:column;gap:.5em}
.kl-cx-etapas{flex:1;min-height:0;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent}
.kl-cx-etapa{display:flex;flex-direction:column;gap:.55em}
.kl-cx-etapa[hidden]{display:none}
.kl-cx-tt{margin:0;font:700 1.12em/1.2 Inter,sans-serif;color:#fff}
.kl-cx-ops{display:grid;gap:.55em}
.kl-cx-ops.dois{grid-template-columns:1fr 1fr}
.kl-cx-ops.tres{grid-template-columns:repeat(3,1fr)}
.kl-cx-op{position:relative;display:flex;align-items:center;gap:.65em;text-align:left;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#eef3ff;
  border-radius:.8em;padding:.7em 1.9em .7em .8em;cursor:pointer;font-size:1em;transition:border-color .2s,background .2s,transform .15s,box-shadow .2s}
.kl-cx-op:hover{border-color:rgba(120,170,255,.6);background:rgba(255,255,255,.08)}
.kl-cx-op:active{transform:scale(.98)}
.kl-cx-op.on{border-color:#4d9dff;background:linear-gradient(180deg,rgba(43,140,255,.32),rgba(18,88,216,.22));box-shadow:inset 0 0 0 1px #4d9dff,0 8px 18px -10px rgba(43,140,255,.9)}
.kl-cx-op.on::after{content:'✓';position:absolute;top:.5em;right:.55em;width:1.4em;height:1.4em;border-radius:50%;background:#2b8cff;color:#fff;font:800 .74em/1.4em Inter,sans-serif;text-align:center}
.kl-cx-ic{font-size:1.5em;line-height:1;flex:0 0 auto}
.kl-cx-optx{display:flex;flex-direction:column;gap:.15em;min-width:0}
.kl-cx-optx b{font-weight:800;font-size:1em;color:#fff}
.kl-cx-optx small{font-size:.8em;color:#b9c6e6;line-height:1.25}
.kl-cx-seg{display:grid;grid-template-columns:1fr 1fr;padding:.22em;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1)}
.kl-cx-seg button{border:0;background:transparent;color:#c9d5f2;font:700 .88em/1 Inter,sans-serif;padding:.62em .6em;border-radius:999px;cursor:pointer;transition:background .2s,color .2s}
.kl-cx-seg button.on{background:#fff;color:#0a1a44;box-shadow:0 4px 10px -4px rgba(0,0,0,.5)}
.kl-cx-nota{margin:0;font-size:.82em;color:#b9c6e6;line-height:1.35}
.kl-cx-nota b{color:#fff}
.kl-cx-campos{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.45em .55em}
.kl-cx-f{display:flex;flex-direction:column;gap:.22em;min-width:0;margin:0}
.kl-cx-f.c1{grid-column:span 1}.kl-cx-f.c2{grid-column:span 2}.kl-cx-f.c3{grid-column:span 3}.kl-cx-f.c6{grid-column:span 6}
.kl-cx-f span{font-size:.76em;font-weight:700;color:#a9bbe2;letter-spacing:.02em}
.kl-cx-f em{font-style:normal;font-weight:500;opacity:.75}
.kl-cx-f input{width:100%;box-sizing:border-box;height:2.25em;margin:0;border-radius:.55em;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.96);color:#0f1730;
  font:500 .95em Inter,sans-serif;padding:0 .7em;outline:0}
.kl-cx-f input:focus{border-color:#4d9dff;box-shadow:0 0 0 3px rgba(43,140,255,.35)}
.kl-cx-rev{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.3em}
.kl-cx-rev li{display:flex;align-items:center;gap:.55em;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);border-radius:.6em;padding:.35em .6em}
.kl-cx-ri{flex:0 0 auto}
.kl-cx-rt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:.9em}
.kl-cx-alt{flex:0 0 auto;border:0;background:none;color:#7fb6ff;font:700 .78em Inter,sans-serif;cursor:pointer;text-decoration:underline;padding:0}
.kl-cx-chk{display:flex;align-items:flex-start;gap:.5em;font-size:.84em;line-height:1.3;color:#dbe4fb;cursor:pointer;margin:0}
.kl-cx-chk input{width:1.15em;height:1.15em;margin:.05em 0 0;accent-color:#2b8cff;flex:0 0 auto}
.kl-cx-link{border:0;background:none;color:#7fb6ff;font:inherit;text-decoration:underline;padding:0;cursor:pointer}
.kl-cx-mod{margin:0;font-size:.72em;color:#8fa0c8}
.kl-cx-pausa{margin:0;padding:.45em .7em;border-radius:.6em;background:rgba(127,29,29,.55);border:1px solid rgba(239,68,68,.6);font-size:.82em;color:#ffe1e1}
.kl-cx-nav{display:flex;justify-content:space-between;align-items:center;gap:.6em}
.kl-cx-btn{border:0;border-radius:.7em;font:800 .95em/1 Inter,sans-serif;padding:.75em 1.2em;cursor:pointer;transition:filter .15s,transform .15s}
.kl-cx-btn:active{transform:scale(.98)}
.kl-cx-btn.volta{background:transparent;color:#c9d5f2;border:1px solid rgba(255,255,255,.18)}
.kl-cx-btn.seg{background:linear-gradient(180deg,#2b8cff,#1258d8);color:#fff;box-shadow:0 8px 18px -8px rgba(43,140,255,.9);min-width:9em}
.kl-cx-btn.fim{flex:1;max-width:22em;background:linear-gradient(180deg,#ff2a32,#d10f17);color:#fff;box-shadow:0 10px 22px -10px rgba(227,19,27,.95);
  font:700 1.15em/1 'Saira Condensed',Inter,sans-serif;letter-spacing:.05em;text-transform:uppercase}
.kl-cx-btn.fim[disabled]{background:#4b5468;box-shadow:none;cursor:not-allowed;text-transform:none;font:700 .9em/1 Inter,sans-serif;letter-spacing:0}
.kl-cx-btn:hover:not([disabled]){filter:brightness(1.08)}
.kl-cx-lado{min-height:0;display:flex;flex-direction:column;gap:.55em}
.kl-cx-res{flex:1 1 auto;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:.3em;background:rgba(255,255,255,.97);color:#141b33;border-radius:.8em;padding:.6em .7em;box-shadow:0 10px 24px -14px rgba(0,0,0,.8)}
.kl-cx-res > *{flex:0 0 auto}
.kl-cx-rh{display:flex;justify-content:space-between;align-items:baseline;font-size:.9em}
.kl-cx-rh b{font-weight:800}
.kl-cx-rh span{font-size:.85em;color:#5d6580}
.kl-cx-res > .kl-cx-itens{flex:1 1 auto;min-height:0}
.kl-cx-itens{list-style:none;margin:0;padding:0 0 .25em;overflow:auto;border-bottom:1px dashed #d5d9e4;scrollbar-width:thin}
.kl-cx-itens li{display:flex;align-items:center;gap:.4em;font-size:.8em;padding:.16em 0}
.kl-cx-q{display:inline-flex;align-items:center;border:1px solid #d9dce6;border-radius:999px;flex:0 0 auto}
.kl-cx-q button{border:0;background:none;width:1.45em;height:1.45em;font:800 1em/1 Inter,sans-serif;color:#1258d8;cursor:pointer;padding:0}
.kl-cx-q b{min-width:1.1em;text-align:center;font-size:.92em}
.kl-cx-in{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kl-cx-iv{flex:0 0 auto;font-weight:700}
.kl-cx-l{display:flex;justify-content:space-between;font-size:.82em;color:#3d4560}
.kl-cx-l b{color:#141b33}
.kl-cx-l b.g{color:#15803d}
.kl-cx-frete{height:.32em;border-radius:9px;background:#e6e9f1;overflow:hidden;flex:0 0 auto}
.kl-cx-frete i{display:block;height:100%;background:linear-gradient(90deg,#22c55e,#16a34a);border-radius:inherit}
.kl-cx-tot{display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid #e3e6ee;padding-top:.3em;margin-top:.1em}
.kl-cx-tot span{font-weight:800;font-size:.9em}
.kl-cx-tot b{font:800 1.35em/1 Inter,sans-serif;color:#0a1a44}
.kl-cx-mais{flex:0 0 auto;display:flex;align-items:flex-start;gap:.6em;text-align:left;border:1px solid rgba(245,197,66,.75);background:linear-gradient(135deg,rgba(245,197,66,.2),rgba(245,197,66,.06));
  color:#fff3cf;border-radius:.8em;padding:.6em .7em;cursor:pointer;font-size:1em;transition:background .2s,transform .15s}
.kl-cx-mais:hover{background:linear-gradient(135deg,rgba(245,197,66,.32),rgba(245,197,66,.1))}
.kl-cx-mais:active{transform:scale(.98)}
.kl-cx-mic{display:grid;place-items:center;flex:0 0 auto;width:1.9em;height:1.9em;border-radius:50%;background:linear-gradient(180deg,#ffd76a,#e9a91c);color:#3a2500;
  font:800 1.2em/1 Inter,sans-serif;box-shadow:0 4px 12px -4px rgba(245,197,66,.8)}
.kl-cx-mtx{display:flex;flex-direction:column;gap:.2em;min-width:0}
.kl-cx-mtx b{font:700 1em/1.15 Inter,sans-serif;color:#ffd76a}
.kl-cx-mtx small{font-size:.76em;line-height:1.3;color:#f3e6c2}
.kl-cx-mtx small b{font:inherit;font-weight:800;color:#fff}
.kl-cx-mtx em{font-style:normal;font-weight:800;font-size:.78em;letter-spacing:.04em;text-transform:uppercase;color:#ffd76a;margin-top:.1em}
.kl-cx-mais:hover .kl-cx-mtx em{text-decoration:underline}
/* caixa cobrindo a loja toda (telas menores e celular) */
.kl-cx.cheio .kl-cx-box{border-radius:0;border:0;font-size:13.5px;padding:12px;gap:10px}
.kl-cx.cheio .kl-cx-brilho{border-radius:0}
.kl-cx.cheio .kl-cx-f input{font-size:16px;height:40px}
.kl-cx.uma .kl-cx-pills,.kl-cx.uma .kl-cx-marca small{display:none}
.kl-cx.uma .kl-cx-px{display:block}
.kl-cx.uma .kl-cx-corpo{display:flex;flex-direction:column;gap:10px;overflow:auto;overscroll-behavior:contain;margin:0 -12px -12px;padding:0 12px}
.kl-cx.uma .kl-cx-main{display:contents}
.kl-cx.uma .kl-cx-pausa{order:0}
.kl-cx.uma .kl-cx-etapas{order:1;flex:0 0 auto;overflow:visible}
.kl-cx.uma .kl-cx-lado{order:2;flex:0 0 auto}
.kl-cx.uma .kl-cx-res{flex:0 0 auto}
.kl-cx.uma .kl-cx-itens{max-height:7.6em}
.kl-cx.uma .kl-cx-nav{order:3;position:sticky;bottom:0;z-index:2;margin:0 -12px;padding:12px;background:linear-gradient(180deg,rgba(6,12,34,0),#071029 30%)}
.kl-cx.uma .kl-cx-btn.seg{flex:1}
.kl-cx.uma .kl-cx-btn.fim{max-width:none;font-size:1.05em}
.kl-cx.uma .kl-cx-ops.tres .kl-cx-op{flex-direction:column;justify-content:center;text-align:center;gap:.3em;padding:.7em .4em}
.kl-cx.uma .kl-cx-ops.tres .kl-cx-op.on::after{top:.35em;right:.35em}
.kl-cx.uma .kl-cx-f.c3{grid-column:span 6}
.kl-cx.uma .kl-cx-f.c1{grid-column:span 2}
.kl-cx.uma .kl-cx-f.c2{grid-column:span 4}
.kl-cx.uma .kl-cx-rt{white-space:normal}
`;
  css += CXCSS;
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
  var wrap, sec, viewEl, stage, tip, cartBtn, load, badge, pill, panel, sheet, back, setaE, setaD, mini, ctaMsg, mostraTimer, cx, cxOpen = false, cxStep = 1;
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
    cx = document.createElement('div');
    cx.className = 'kl-cx';
    cx.hidden = true;
    cx.setAttribute('role', 'region');
    cx.setAttribute('aria-label', 'Caixa K10: finalizar o pedido');
    sec.appendChild(cx);
    cx.addEventListener('click', cxClick);
    cx.addEventListener('keydown', cxKey);
    cx.addEventListener('input', function (ev) { if (ev.target && ev.target.name === 'phone') ev.target.setCustomValidity(''); if (cxStep === 4) cxRev(); });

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
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      var md = document.getElementById('modal');
      if (cxOpen && !(md && !md.hidden)) fecharCaixa();
      closePanel(); closeSheet(); hideTip();
    });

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
    if (n > 0) { abrirCaixa(); return; }   /* o caixa abre nas portas das geladeiras */
    var toque = estreito() || lastType === 'touch' || lastType === 'pen' || document.documentElement.classList.contains('kl-cel');
    ctaMsg.innerHTML = '<b>🛒 Seu carrinho está vazio</b><span>' +
      (toque ? 'Toque em um produto na foto da loja e depois em “Colocar no carrinho”.'
             : 'Clique em um produto na foto da loja: ele vai direto para o carrinho.') +
      ' Depois é só ' + (toque ? 'tocar' : 'clicar') + ' em <b>Compre fácil aqui</b> para ir ao pagamento.</span>';
    ctaMsg.hidden = false;
    piscarProdutos();
    try { wrap.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'end' }); } catch (e) {}
  }

  /* ---------- caixa nas portas das geladeiras (13/12/2026) ----------
     "Compre fácil aqui" com produto no carrinho: o retângulo das 6 portas vira o caixa
     (receber → pagamento → seus dados → confirmar). O formulário é o mesmo do site
     (id checkoutForm): quem envia o pedido continua sendo o app (Mercado Pago, pausa da loja etc.).
     "Faltou alguma coisa?" fecha o caixa e as geladeiras voltam; o caixa fica guardado. */
  var CX_PASSOS = ['Receber', 'Pagamento', 'Seus dados', 'Confirmar'];
  function gMode() { try { return mode === 'retirada' ? 'retirada' : 'entrega'; } catch (e) { return 'entrega'; } }
  function gPay() { try { return payment || 'pix'; } catch (e) { return 'pix'; } }
  function onlineOn() { try { return !!pagamentoOnlineAtivo(); } catch (e) { return false; } }
  function agoraOn() { try { return !!pagarAgora(); } catch (e) { return false; } }
  function pausada() { return document.documentElement.classList.contains('k10-pausada'); }
  function cliente() { try { return custUser() || null; } catch (e) { return null; } }
  function cxConta() {
    var ls = linhas(), sub = 0, fs = 0, tx = 0;
    try { sub = cartTotal(); } catch (e) {}
    try { fs = Number(DB.settings.freeShipping) || 0; tx = Number(DB.settings.fee) || 0; } catch (e) {}
    var md = gMode(), fee = md === 'entrega' && sub < fs ? tx : 0;
    return { ls: ls, sub: sub, fs: fs, tx: tx, fee: fee, md: md, tot: sub + fee, falta: md === 'entrega' && fs ? Math.max(0, fs - sub) : 0 };
  }
  function cxLayout() {
    if (!cx || !sec) return;
    var w = sec.clientWidth, portas = !estreito() && w >= 980;
    cx.classList.toggle('portas', portas);
    cx.classList.toggle('cheio', !portas);
    cx.classList.toggle('uma', !portas && w < 640);
  }
  function op(acao, valor, on, ic, tit, sub) {
    return '<button type="button" class="kl-cx-op' + (on ? ' on' : '') + '" data-action="' + acao + '" data-value="' + valor + '" aria-pressed="' + on + '">' +
      '<span class="kl-cx-ic">' + ic + '</span><span class="kl-cx-optx"><b>' + tit + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>';
  }
  function campo(cls, rot, nome, extra, val) {
    return '<label class="kl-cx-f ' + cls + '"><span>' + rot + '</span><input name="' + nome + '" value="' + e_(val || '') + '" ' + extra + '></label>';
  }
  function cxHTML() {
    var c = cxConta(), md = c.md, pay = gPay(), on = onlineOn(), ag = agoraOn(), cu = cliente(), n = 0;
    var v = function (k) { return cu && cu[k] ? cu[k] : ''; };
    try { n = cartCount(); } catch (e) { n = c.ls.length; }
    var passo = cxStep, fechada = pausada();

    var pills = CX_PASSOS.map(function (t, i) {
      var k = i + 1, cl = k === passo ? ' at' : (k < passo ? ' ok' : '');
      return '<li><button type="button" class="kl-cx-pill' + cl + '" data-kc="passo" data-p="' + k + '"' + (k === passo ? ' aria-current="step"' : '') + '>' +
        '<i>' + (k < passo ? '✓' : k) + '</i><span>' + t + '</span></button></li>';
    }).join('');

    /* 1 · receber */
    var taxaTx = c.tx ? (c.fs ? 'Taxa ' + R$(c.tx) + ' · grátis acima de ' + R$(c.fs) : 'Taxa ' + R$(c.tx)) : 'Sem taxa de entrega';
    if (md === 'entrega' && c.fs && c.sub >= c.fs) taxaTx = 'Frete grátis no seu pedido 🎉';
    var ender = '';
    try { ender = DB.settings.address || ''; } catch (e) {}
    var nota1 = md === 'retirada' ? '📍 Retire na K10: ' + e_(ender)
      : (cu && cu.street ? '📍 Entregar em: <b>' + e_(cu.street) + ', ' + e_(cu.number || '') + '</b> · ' + e_(cu.neighborhood || '') : '📍 O endereço você confirma no passo 3.');
    var e1 = '<h4 class="kl-cx-tt">Como você quer receber?</h4>' +
      '<div class="kl-cx-ops dois">' +
        op('choose-mode', 'entrega', md === 'entrega', '🛵', 'Entrega', taxaTx) +
        op('choose-mode', 'retirada', md === 'retirada', '🏪', 'Retirar na loja', 'Grátis · você busca na K10') +
      '</div><p class="kl-cx-nota">' + nota1 + '</p>';

    /* 2 · pagamento */
    var quando = on ? '<div class="kl-cx-seg" role="group" aria-label="Quando você quer pagar?">' +
        '<button type="button" class="' + (ag ? 'on' : '') + '" data-action="choose-paywhen" data-value="agora" aria-pressed="' + ag + '">💳 Pagar agora</button>' +
        '<button type="button" class="' + (ag ? '' : 'on') + '" data-action="choose-paywhen" data-value="entrega" aria-pressed="' + !ag + '">' + (md === 'retirada' ? '🏪 Pagar na retirada' : '🛵 Pagar na entrega') + '</button>' +
      '</div>' : '';
    var formas, nota2;
    if (ag) {
      var sel = pay === 'cartao' ? 'cartao' : 'pix';
      formas = '<div class="kl-cx-ops dois">' + op('choose-pay', 'pix', sel === 'pix', '⚡', 'PIX', 'QR Code e copia e cola') +
        op('choose-pay', 'cartao', sel === 'cartao', '💳', 'Cartão de crédito', 'Formulário seguro do Mercado Pago') + '</div>';
      nota2 = sel === 'cartao' ? '🔒 Depois de confirmar, abre o formulário seguro do Mercado Pago. Na fatura aparece K10 DELIVERY.'
        : '🔒 Depois de confirmar, aparece o QR Code do Pix e o Pix copia e cola. A confirmação é automática.';
    } else {
      formas = '<div class="kl-cx-ops tres">' + op('choose-pay', 'pix', pay === 'pix', '⚡', 'PIX', '') +
        op('choose-pay', 'cartao', pay === 'cartao', '💳', 'Cartão', '') + op('choose-pay', 'dinheiro', pay === 'dinheiro', '💵', 'Dinheiro', '') + '</div>';
      nota2 = pay === 'dinheiro' ? '' : pay === 'cartao' ? '💳 O entregador leva a maquininha. Pagamento no ato da ' + (md === 'retirada' ? 'retirada.' : 'entrega.')
        : '📲 PIX na ' + (md === 'retirada' ? 'retirada' : 'entrega') + ': mostramos o QR Code ou a chave.';
    }
    var troco = !ag && pay === 'dinheiro' ? '<div class="kl-cx-campos">' + campo('c3', 'Troco para quanto? <em>(deixe vazio se não precisar)</em>', 'changeFor', 'inputmode="decimal" placeholder="Ex.: 100,00" autocomplete="off"', '') + '</div>' : '';
    var e2 = '<h4 class="kl-cx-tt">Forma de pagamento</h4>' + quando + formas + (nota2 ? '<p class="kl-cx-nota">' + nota2 + '</p>' : '') + troco;

    /* 3 · seus dados */
    var e3 = '<h4 class="kl-cx-tt">Seus dados' + (md === 'retirada' ? ' para a retirada' : ' para a entrega') + '</h4><div class="kl-cx-campos">' +
      campo('c3', 'Nome completo', 'name', 'required autocomplete="name" placeholder="Seu nome"', v('name')) +
      campo('c3', 'WhatsApp com DDD', 'phone', 'required type="tel" inputmode="tel" autocomplete="tel" placeholder="(65) 99999-9999"', v('phone')) +
      (md === 'entrega'
        ? campo('c3', 'Rua / avenida', 'street', 'required autocomplete="address-line1" placeholder="Endereço da entrega"', v('street')) +
          campo('c1', 'Número', 'number', 'required inputmode="numeric" placeholder="Nº"', v('number')) +
          campo('c2', 'Bairro', 'neighborhood', 'required autocomplete="address-level3" placeholder="Bairro"', v('neighborhood'))
        : '') +
      campo('c6', 'Referência <em>(opcional)</em>', 'reference', 'placeholder="Próximo de..."', v('reference')) +
      '</div>';

    /* 4 · confirmar */
    var e4 = '<h4 class="kl-cx-tt">Confira e finalize</h4>' +
      '<ul class="kl-cx-rev">' +
        '<li><span class="kl-cx-ri">' + (md === 'retirada' ? '🏪' : '🛵') + '</span><span class="kl-cx-rt" data-rev="receber"></span><button type="button" class="kl-cx-alt" data-kc="passo" data-p="1">alterar</button></li>' +
        '<li><span class="kl-cx-ri">' + (ag ? '💳' : '🤝') + '</span><span class="kl-cx-rt" data-rev="pagar"></span><button type="button" class="kl-cx-alt" data-kc="passo" data-p="2">alterar</button></li>' +
        '<li><span class="kl-cx-ri">👤</span><span class="kl-cx-rt" data-rev="quem"></span><button type="button" class="kl-cx-alt" data-kc="passo" data-p="3">alterar</button></li>' +
      '</ul>' +
      '<label class="kl-cx-chk"><input type="checkbox" name="age" required><span>Sou maior de 18 anos e vou apresentar documento com foto na ' + (md === 'retirada' ? 'retirada.' : 'entrega.') + '</span></label>' +
      '<label class="kl-cx-chk"><input type="checkbox" name="terms" required><span>Li e aceito os <button type="button" class="kl-cx-link" data-action="terms">Termos de uso</button>.</span></label>' +
      '<p class="kl-cx-mod">Beba com moderação. Se beber, não dirija.</p>';

    var etapas = [e1, e2, e3, e4].map(function (h, i) {
      return '<div class="kl-cx-etapa" data-e="' + (i + 1) + '"' + (i + 1 === passo ? '' : ' hidden') + '>' + h + '</div>';
    }).join('');

    var btnFim = fechada
      ? '<button type="button" class="kl-cx-btn fim" disabled>🔴 Loja fechada no momento</button>'
      : '<button type="button" class="kl-cx-btn fim" data-kc="enviar">' + (ag ? 'Confirmar e pagar' : 'Confirmar pedido') + ' · ' + R$(c.tot) + '</button>';
    var nav = '<div class="kl-cx-nav">' +
      (passo > 1 ? '<button type="button" class="kl-cx-btn volta" data-kc="ant">‹ Voltar</button>' : '<span></span>') +
      (passo < 4 ? '<button type="button" class="kl-cx-btn seg" data-kc="prox">Continuar ›</button>' : btnFim) +
      '</div>';

    /* resumo + "faltou alguma coisa?" */
    var itens = c.ls.map(function (l) {
      var pts = l.key.indexOf('r:') === 0, val = '';
      try { val = pts ? rewardCost(l.key.slice(2)) + ' pts' : R$(l.price * l.q); } catch (e) { val = ''; }
      return '<li><span class="kl-cx-q">' +
          '<button type="button" data-action="qty" data-id="' + e_(l.key) + '" data-delta="-1" aria-label="Tirar um">−</button>' +
          '<b>' + l.q + '</b>' +
          '<button type="button" data-action="qty" data-id="' + e_(l.key) + '" data-delta="1" aria-label="Pôr mais um">+</button></span>' +
        '<span class="kl-cx-in">' + e_(l.name) + '</span><b class="kl-cx-iv">' + val + '</b></li>';
    }).join('');
    var linhaTaxa = md === 'retirada'
      ? '<div class="kl-cx-l"><span>Retirada na loja</span><b class="g">Grátis</b></div>'
      : '<div class="kl-cx-l"><span>Entrega</span><b' + (c.fee ? '>' + R$(c.fee) : ' class="g">Grátis') + '</b></div>';
    var barra = c.falta > 0 && c.fs ? '<div class="kl-cx-frete"><i style="width:' + Math.min(100, Math.round(c.sub / c.fs * 100)) + '%"></i></div>' : '';
    var maisTx = c.falta > 0
      ? 'Faltam <b>' + R$(c.falta) + '</b> para o frete grátis. Seu caixa fica guardado.'
      : 'Gelo, energético, mais uma gelada… Seu caixa fica guardado.';

    return '<span class="kl-cx-brilho" aria-hidden="true"><i class="kl-cx-luz"></i></span><span class="kl-cx-linha" aria-hidden="true"></span>' +
      '<form class="kl-cx-box" id="checkoutForm" autocomplete="on">' +
        '<header class="kl-cx-top">' +
          '<div class="kl-cx-marca"><span class="kl-cx-selo">K10</span><span><b>Caixa K10</b><small>Seu pedido sem sair da loja</small></span></div>' +
          '<ol class="kl-cx-pills">' + pills + '</ol>' +
          '<span class="kl-cx-px">Passo ' + passo + ' de 4 · ' + CX_PASSOS[passo - 1] + '</span>' +
          '<button type="button" class="kl-cx-x" data-kc="voltar" aria-label="Fechar o caixa e voltar às geladeiras" title="Voltar às geladeiras">✕</button>' +
        '</header>' +
        '<div class="kl-cx-corpo">' +
          '<section class="kl-cx-main">' +
            (fechada ? '<p class="kl-cx-pausa">🔴 Estamos fechados agora. Você pode montar o pedido; o envio volta quando a K10 abrir.</p>' : '') +
            '<div class="kl-cx-etapas">' + etapas + '</div>' + nav +
          '</section>' +
          '<aside class="kl-cx-lado">' +
            '<div class="kl-cx-res">' +
              '<div class="kl-cx-rh"><b>Seu pedido</b><span>' + n + (n === 1 ? ' item' : ' itens') + '</span></div>' +
              '<ul class="kl-cx-itens">' + itens + '</ul>' +
              '<div class="kl-cx-l"><span>Produtos</span><b>' + R$(c.sub) + '</b></div>' + linhaTaxa + barra +
              '<div class="kl-cx-tot"><span>Total</span><b>' + R$(c.tot) + '</b></div>' +
            '</div>' +
            '<button type="button" class="kl-cx-mais" data-kc="voltar">' +
              '<span class="kl-cx-mic" aria-hidden="true">+</span>' +
              '<span class="kl-cx-mtx"><b>Faltou alguma coisa?</b><small>' + maisTx + '</small><em>Acrescentar ao pedido ›</em></span>' +
            '</button>' +
          '</aside>' +
        '</div>' +
      '</form>';
  }
  /* textos do passo 4 com o que a pessoa digitou */
  function cxRev() {
    if (!cx) return;
    var f = cx.querySelector('form');
    if (!f) return;
    var g = function (n) { var el = f.elements[n]; return el && el.value ? String(el.value).trim() : ''; };
    var md = gMode(), ag = agoraOn(), pay = gPay(), ender = '';
    try { ender = DB.settings.address || ''; } catch (e) {}
    var nomes = { pix: 'PIX', cartao: ag ? 'Cartão de crédito' : 'Cartão', dinheiro: 'Dinheiro' };
    var rec = md === 'retirada' ? 'Retirada na K10' + (ender ? ' · ' + ender.split('·')[0].trim() : '')
      : 'Entrega em ' + (g('street') ? g('street') + ', ' + g('number') + (g('neighborhood') ? ' · ' + g('neighborhood') : '') : '(endereço no passo 3)');
    var pg = (nomes[ag && pay === 'dinheiro' ? 'pix' : pay] || 'PIX') + ' · ' + (ag ? 'pagar agora pelo Mercado Pago' : (md === 'retirada' ? 'pagar na retirada' : 'pagar na entrega')) +
      (!ag && pay === 'dinheiro' && g('changeFor') ? ' · troco para R$ ' + g('changeFor') : '');
    var qm = (g('name') || '(seu nome)') + (g('phone') ? ' · ' + g('phone') : '');
    var put = function (k, t) { var el = cx.querySelector('[data-rev="' + k + '"]'); if (el) el.textContent = t; };
    put('receber', rec); put('pagar', pg); put('quem', qm);
  }
  function cxFill(anim) {
    if (!cx) return;
    var foco = document.activeElement, chave = '';
    if (foco && cx.contains(foco)) chave = foco.name ? '[name="' + foco.name + '"]'
      : foco.getAttribute('data-action') ? '[data-action="' + foco.getAttribute('data-action') + '"][data-value="' + (foco.getAttribute('data-value') || '') + '"]'
      : foco.getAttribute('data-kc') ? '[data-kc="' + foco.getAttribute('data-kc') + '"]' : '';
    var corpo = cx.querySelector('.kl-cx-corpo'), rol = corpo ? corpo.scrollTop : 0;
    cx.innerHTML = cxHTML();
    try { restoreDrafts(); } catch (e) {}
    cxRev();
    corpo = cx.querySelector('.kl-cx-corpo');
    if (corpo && rol) corpo.scrollTop = rol;
    if (chave) { try { var de = cx.querySelector(chave); if (de) de.focus({ preventScroll: true }); } catch (e) {} }
    if (anim && !RM) {
      var et = cx.querySelector('.kl-cx-etapa:not([hidden])');
      if (et && et.animate) et.animate([{ opacity: 0, transform: 'translateX(' + (anim > 0 ? 18 : -18) + 'px)' }, { opacity: 1, transform: 'none' }],
        { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  function cxDadosOk() {
    var achar = function () {
      var f = cx && cx.querySelector('form');
      if (!f) return null;
      var tel = f.elements.phone, ruim = null;
      if (tel) {
        var d = String(tel.value || '').replace(/\D/g, '');
        tel.setCustomValidity(tel.value && (d.length < 10 || d.length > 11) ? 'Informe o WhatsApp com DDD (10 ou 11 números).' : '');
      }
      var et = f.querySelector('.kl-cx-etapa[data-e="3"]');
      if (et) et.querySelectorAll('input').forEach(function (i) { if (!ruim && !i.checkValidity()) ruim = i; });
      return ruim;
    };
    var ruim = achar();
    if (!ruim) return true;
    if (cxStep !== 3) { cxStep = 3; cxFill(-1); ruim = achar(); }
    if (ruim) { try { ruim.focus(); } catch (e) {} ruim.reportValidity(); }
    return false;
  }
  function cxPasso(p) {
    p = Math.max(1, Math.min(4, p));
    if (p === cxStep) return;
    if (p === 4 && !cxDadosOk()) return;
    var dir = p > cxStep ? 1 : -1;
    cxStep = p;
    cxFill(dir);
    var b = cx.querySelector('.kl-cx-etapa:not([hidden]) input, .kl-cx-nav .seg, .kl-cx-nav .fim');
    if (b && !estreito()) { try { b.focus({ preventScroll: true }); } catch (e) {} }
    var corpo = cx.querySelector('.kl-cx-corpo');
    if (corpo && cx.classList.contains('cheio')) corpo.scrollTop = 0;
  }
  function cxEnviar(btn) {
    var f = cx.querySelector('form');
    if (!f || pausada()) { avisar('🔴 Estamos fechados agora, voltamos já! Os pedidos pelo site estão pausados. Chame a K10 no WhatsApp.', true); return; }
    if (!cxDadosOk()) return;
    if (!f.reportValidity()) return;
    if (btn) { btn.disabled = true; setTimeout(function () { if (btn.isConnected) btn.disabled = false; }, 4000); }
    if (f.requestSubmit) f.requestSubmit();
    else { var s = document.createElement('button'); s.type = 'submit'; s.hidden = true; f.appendChild(s); s.click(); s.remove(); }
  }
  function cxClick(ev) {
    var b = ev.target.closest && ev.target.closest('[data-kc]');
    if (!b || !cx.contains(b)) return;
    ev.preventDefault();
    var a = b.getAttribute('data-kc');
    if (a === 'voltar') { fecharCaixa(); return; }
    if (a === 'prox') { cxPasso(cxStep + 1); return; }
    if (a === 'ant') { cxPasso(cxStep - 1); return; }
    if (a === 'passo') { cxPasso(+b.getAttribute('data-p')); return; }
    if (a === 'enviar') cxEnviar(b);
  }
  function cxKey(ev) {
    if (ev.key !== 'Enter' || !ev.target || ev.target.tagName !== 'INPUT' || ev.target.type === 'checkbox') return;
    ev.preventDefault();   /* Enter não envia o formulário escondido: vai para o próximo passo */
    if (cxStep < 4) cxPasso(cxStep + 1);
    else cxEnviar(cx.querySelector('[data-kc="enviar"]'));
  }
  function cxAnimar(el, quadros, op) {
    if (RM || !el || !el.animate) return null;
    try { return el.animate(quadros, op); } catch (e) { return null; }
  }
  function cxLimpaAnim() { try { cx.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); }); } catch (e) {} }
  function abrirCaixa() {
    if (!cx) return;
    var n = 0; try { n = cartCount(); } catch (e) {}
    if (!n) return;
    hideTip(); closePanel(); closeSheet();
    if (ctaMsg) ctaMsg.hidden = true;
    var jaAberto = cxOpen;
    cxOpen = true;
    cxLayout();
    cxLimpaAnim();
    cxFill(0);
    cx.hidden = false;
    sec.classList.add('cx-on', 'usou');
    if (estreito() && viewEl && viewEl.scrollLeft) { try { viewEl.scrollTo({ left: 0, behavior: RM ? 'auto' : 'smooth' }); } catch (e) { viewEl.scrollLeft = 0; } }
    var r = sec.getBoundingClientRect();
    if (r.top < 60 || r.bottom > window.innerHeight) { try { sec.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }); } catch (e) {} }
    if (jaAberto) return;
    /* animação: luz passa nas portas, uma linha acende no meio e o caixa abre a partir dela */
    var box = cx.querySelector('.kl-cx-box'), linha = cx.querySelector('.kl-cx-linha'), luz = cx.querySelector('.kl-cx-luz');
    if (luz) cxAnimar(luz, [{ transform: 'translateX(-60%) skewX(-16deg)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'translateX(160%) skewX(-16deg)', opacity: 0 }],
      { duration: 760, easing: 'cubic-bezier(.4,0,.2,1)' });
    cxAnimar(linha, [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.4 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.62 }, { transform: 'scaleX(1)', opacity: 0 }],
      { duration: 820, easing: 'cubic-bezier(.3,0,.2,1)' });
    cxAnimar(box, [{ clipPath: 'inset(49.6% 0 49.6% 0 round 14px)', opacity: 0 }, { clipPath: 'inset(49.6% 0 49.6% 0 round 14px)', opacity: 1, offset: 0.12 }, { clipPath: 'inset(0 0 0 0 round 14px)', opacity: 1 }],
      { duration: 640, delay: 260, easing: 'cubic-bezier(.22,.9,.24,1)', fill: 'backwards' });
    cx.querySelectorAll('.kl-cx-top > *, .kl-cx-pausa, .kl-cx-etapa:not([hidden]) > *, .kl-cx-nav, .kl-cx-res, .kl-cx-mais').forEach(function (el, i) {
      cxAnimar(el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
        { duration: 420, delay: 560 + i * 45, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
    var mais = cx.querySelector('.kl-cx-mais');
    cxAnimar(mais, [{ boxShadow: '0 0 0 0 rgba(245,197,66,0)' }, { boxShadow: '0 0 0 6px rgba(245,197,66,.28)', offset: 0.5 }, { boxShadow: '0 0 0 0 rgba(245,197,66,0)' }],
      { duration: 1100, delay: 1250, easing: 'ease-out' });
  }
  function cxReset() {
    if (!cx) return;
    cxLimpaAnim();
    cxOpen = false;
    cx.hidden = true;
    cx.innerHTML = '';
    if (sec) sec.classList.remove('cx-on');
  }
  function fecharCaixa() {
    if (!cx || !cxOpen) return;
    cxOpen = false;
    var box = cx.querySelector('.kl-cx-box'), linha = cx.querySelector('.kl-cx-linha');
    var fim = function () { cxLimpaAnim(); if (!cxOpen) { cx.hidden = true; piscarProdutos(); } };
    sec.classList.remove('cx-on');
    if (RM || !box || !box.animate) { fim(); return; }
    cx.querySelectorAll('.kl-cx-top, .kl-cx-corpo').forEach(function (el) {
      cxAnimar(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
    });
    var a = cxAnimar(box, [{ clipPath: 'inset(0 0 0 0 round 14px)', opacity: 1 }, { clipPath: 'inset(49.6% 0 49.6% 0 round 14px)', opacity: 1, offset: 0.78 }, { clipPath: 'inset(49.6% 0 49.6% 0 round 14px)', opacity: 0 }],
      { duration: 560, delay: 90, easing: 'cubic-bezier(.6,0,.35,1)', fill: 'forwards' });
    cxAnimar(linha, [{ transform: 'scaleX(1)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.6 }, { transform: 'scaleX(0)', opacity: 0 }],
      { duration: 820, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
    if (a) a.onfinish = fim; else fim();
  }
  function piscarProdutos() {
    if (!sec) return;
    sec.classList.remove('usou');                     /* a dica em cima da foto volta a aparecer */
    sec.classList.remove('kl-mostra'); void sec.offsetWidth; sec.classList.add('kl-mostra');
    clearTimeout(mostraTimer); mostraTimer = setTimeout(function () { sec.classList.remove('kl-mostra'); }, 3600);
  }
  /* depois de cada redesenho do app: atualiza o caixa aberto (ou fecha se o carrinho esvaziou / saiu da página inicial) */
  function cxSync() {
    if (!cx || !cxOpen) return;
    var n = 0; try { n = cartCount(); } catch (e) {}
    if (!wrap || !wrap.isConnected || tela() !== 'home') { cxReset(); cxStep = 1; return; }
    if (!n) { cxStep = 1; fecharCaixa(); return; }   /* tirou tudo do carrinho no caixa */
    cxLayout();
    cxFill(0);
  }
  window.addEventListener('resize', function () { if (cxOpen) cxLayout(); });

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
      cxSync();
    } catch (e) { console.warn('vitrine-loja', e); }
    return r;
  };
  if (typeof saveCart === 'function') {
    var _sc = saveCart;
    saveCart = function () { var r = _sc.apply(this, arguments); setTimeout(function () { syncCart(); }, 0); return r; };
  }
  window.addEventListener('storage', function (e) { if (e.key === 'k10-carrinho') setTimeout(function () { syncCart(); cxSync(); }, 0); });
  /* caso alguma parte do app desenhe a página sem passar por render() */
  var app = document.getElementById('app');
  if (app && window.MutationObserver) {
    new MutationObserver(function () { if (document.getElementById('k10LojaSlot')) mount(); }).observe(app, { childList: true, subtree: true });
  }
  /* primeira tela: o app já desenhou antes deste arquivo carregar */
  try { render(); } catch (e) { console.warn('vitrine-loja', e); }
  window.addEventListener('resize', function () { hideTip(); setas(); });
})();
