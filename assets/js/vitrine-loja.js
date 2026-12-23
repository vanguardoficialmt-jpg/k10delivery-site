/* SITE OFICIAL · 22/12/2026 (noite): vitrine completa — foto loja-k10-t16 e parede-dir-v9, com os 23 produtos que tinham estoque e não apareciam.
   Cópia da versão anterior no servidor: vitrine-loja.js.20261222-antes-t16.bak */
/* SITE OFICIAL · 15/12/2026: no celular a rolagem anda pela loja e vira em 3D para a parede da direita (igual ao computador);
   caixa com foto e preço de cada produto. Cópia da versão anterior no servidor: vitrine-loja.js.20261215-antes-cel3d.bak */
/* SITE OFICIAL · 14/12/2026: tudo o que estava na página de teste — foto t15 da loja, câmera 3D que vira para a parede da
   direita (parede-dir-v5: armário original nivelado, acima do rodapé, nítido e sem o neon antigo), pontos da tabacaria conferidos, tela de anúncios na porta (sem cigarro)
   e catálogo com os subgrupos na mesma grade. Cópia da versão anterior no servidor: vitrine-loja.js.20261214-antes-oficial.bak */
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
     "Faltou alguma coisa?" fecha o caixa e as geladeiras voltam. Quem envia o pedido é o app (form #checkoutForm).
   - Conta só na hora de pagar (13/12/2026): entrada direta na loja depois da idade; sem conta, o caixa ganha o
     passo "Sua conta" (criar ou entrar, pelo cadastro oficial do site) antes de confirmar. */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe') return;
  if (typeof hero !== 'function' || typeof render !== 'function' || typeof changeCart !== 'function') return;

  var W = 2576, H = 1288;
  var FOTO = 'assets/img/ui/loja-k10-t16';
  /* [id do produto, x0, y0, x1, y1] em pixels da foto 2576×1288 */
  var SPOTS = [
    ['cx-budweiser',135,505,240,582],['cx-imperio-ultra',245,518,345,582],['cx-brahma',135,618,240,714],['cx-skol',242,618,347,714],
    ['cx-itaipava',133,738,242,783],['cx-itaipava-latao',133,784,242,836],['cx-petra',244,746,347,837],['cx-imperio',130,860,246,932],
    ['cx-heineken',248,860,350,932],['cx-amstel',128,953,235,1022],['cx-original',236,953,352,1022],
    ['stella-artois-ln',424,503,496,587],['stella-ln',497,503,540,587],['bud-ln',541,503,652,587],['imperio-gold-ln',424,618,499,702],['imperio-ultra-ln',500,618,541,702],
    ['corona-ln',542,618,652,702],['heineken-ln',424,733,544,817],['heineken-zero-ln',546,733,652,817],
    ['cabare-ice',424,848,652,927],['kit-heineken',428,942,502,1017],
    ['kit-corona',503,942,577,1017],['kit-imperio-gold',582,940,648,1017],
    ['original-300',718,493,833,572],['skol-600',834,480,926,572],['brahma-300',722,603,818,692],['skol-300',820,603,926,692],
    ['heineken-lata',722,718,786,778],['heineken-lata-350',788,700,853,778],['heineken-zero-lata',855,718,926,778],['petra-lata',823,808,926,888],
    ['itaipava-300',718,918,862,1017],['brahma-zero-ln',863,912,926,1017],
    ['original-lata',988,518,1093,582],['amstel-lata',1095,518,1202,582],['skol-lata',988,613,1093,687],
    ['brahma-lata',1095,613,1202,687],['amstel-lata',988,713,1093,777],['bud-lata',1095,713,1202,777],
    ['imperio-ultra-lata',988,808,1093,872],['imperio-lata',1095,808,1202,872],
    ['itaipava-latao',988,913,1092,1002],['itaipava-lata',1094,913,1202,1002],
    ['coca-lata',1262,518,1314,567],['coca-zero-lata',1314,518,1354,567],['fanta-lata',1354,518,1391,567],['fanta-uva-lata',1391,518,1428,567],['sprite-lata',1428,518,1475,567],
    ['guarana-lata',1263,625,1316,677],['dv-lata-uva',1316,625,1365,677],['dv-lata-pessego',1365,625,1413,677],['tonica-lata',1413,625,1431,677],['schweppes-citrus',1432,625,1475,677],['delvalle-1l',1262,688,1367,762],['kapo',1367,688,1475,762],['gatorade',1262,803,1475,878],
    
    
    ['cantina',1263,925,1316,1005],['cantina-15',1316,910,1378,1005],['catuaba',1378,944,1438,1005],['vulcano',1438,907,1475,1005],
    ['coca-2l',1538,503,1576,607],['coca-zero-2l',1577,503,1615,607],['coca-15',1616,526,1652,607],
    ['coca-zero-15',1653,526,1688,607],['coca-1l',1689,531,1720,607],['coca-600',1721,540,1752,607],
    ['fanta-2l',1538,629,1567,729],['sukita-2l',1568,629,1598,729],['fanta-uva-2l',1599,629,1628,729],
    ['sprite-2l',1629,629,1658,729],['guarana-2l',1659,629,1689,729],['kitubaina-2l',1690,629,1719,729],['pepsi-2l',1720,629,1752,729],
    ['lebrinha-15',1537,794,1565,873],['h2oh-limao',1566,806,1592,873],['lebrinha-500',1592,810,1634,873],['purissima',1634,810,1676,873],['redbull',1676,814,1700,873],
    ['monster',1700,812,1724,873],['monster-mango-loco',1724,812,1749,873],['mansao',1540,906,1746,1004],
    ['redbull',72,128,188,252],['buchanans',260,130,441,254],['buchanans',464,130,648,254],
    ['old-parr',670,130,858,254],['old-parr',878,130,1062,254],
    ['red-label',1090,124,1212,254],['red-label',1268,124,1390,254],
    ['gin-rocks-1l',1436,128,1578,254],['campari-998',1622,126,1810,254],['mansao',1848,130,2002,254],['mansao',2032,130,2188,254],
    ['mansao',2220,130,2376,254],['monster',2412,122,2528,252],
    ['kislla-tradicional',2122,295,2212,432],['kislla-red-fruits',2214,295,2302,432],['vinho-campo-largo',2110,472,2226,582],
    ['batata-keleek',2114,612,2254,700],['keleek',2256,612,2522,700],['lamen-galinha-caipira',2120,722,2225,802],
    ['lamen-carne',2227,722,2325,802],['cup-carne-defumada',2328,722,2387,802],
    ['cup-galinha-caipira',2388,722,2447,802],['cup-galinha-picante',2448,722,2507,802],
    ['camelinho',2112,826,2320,938],['cantina',2321,820,2427,938],['cantina-15',2428,820,2512,938],['carvao-3kg',2250,990,2372,1134],['copo-700ml',2378,1018,2516,1134],
    /* ainda não cadastrados: "~nome" procura pelo nome do produto; quando for cadastrado, o ponto passa a funcionar sozinho */
    ['spaten',722,808,821,888],['~presidente',2226,472,2298,582],['~jamel',2118,966,2242,1132],
    ['doritos',2312,338,2379,432],['cheetos-requeijao',2380,338,2446,432],['cheetos-parmesao',2447,338,2516,432],['leite-piracanjuba-1l',2304,486,2422,582],['bolacha-mousse',2423,486,2514,582]
  ];
  /* PAREDE DA DIREITA (15/12/2026, v7): estante melhorada pelo cliente (maior), com a estante preta de LED da foto real
     chegando no canto esquerdo, troféu real nítido, fotos reais dos produtos nos nichos, placa de proibição e rodapé.
     [id, x0, y0, x1, y1, 1] — o 1 no fim diz que o ponto é da parede da direita. */
  var FOTO2 = 'assets/img/ui/parede-dir-v10';   /* v8 (22/12/2026): freezer 065 Gelo sob a placa e freezer do gelo 3 kg com a porta aberta */
  var SPOTS2 = [
    ['ess-zomo-alphis',753,362,901,466,1],['ess-ziggy-menta',948,362,1096,466,1],['ess-ziggy-yogurt',1133,362,1281,466,1],['ess-ziggy-uva',1317,362,1465,466,1],
    ['ess-zomo-strong-mint',1506,362,1654,466,1],['ess-ziggy-fruti',1693,362,1841,466,1],['rothmans-silver',878,498,959,608,1],['rothmans-red',983,498,1064,608,1],
    ['ny-azul',1087,498,1168,608,1],['palheiro-santropez',1192,498,1273,608,1],['rothmans-blue',1311,498,1392,608,1],['rothmans-azul',1414,498,1495,608,1],
    ['marlboro-gold',1517,498,1598,608,1],['marlboro-forest',1620,498,1701,608,1],['marlboro-melancia',878,640,959,750,1],['marlboro-blue',983,640,1064,750,1],
    ['marlboro-red',1087,640,1168,750,1],['lucky-double',1192,640,1273,750,1],['carlton',1311,640,1392,750,1],['kent-blue',1414,640,1495,750,1],
    ['kent-prata',1517,640,1598,750,1],['kent-red',1620,640,1701,750,1],['camelinho',741,494,841,606,1],['catuaba',741,634,841,752,1],
    ['seda',742,778,840,876,1],['carvao-narguile',736,903,846,957,1],['prudence-morango',1751,494,1832,606,1],['prudence-uva',1751,636,1832,752,1],
    ['prudence',1751,770,1832,876,1],['seda-unidade',1743,896,1842,957,1],['halls',880,772,1270,845,1],['halls',1314,772,1697,845,1],
    ['trident',884,884,1268,951,1],['trident',1309,884,1413,951,1],['bic-grande',1420,880,1520,952,1],['bic-pequeno',1530,896,1620,952,1],
    ['fosforo',1628,868,1704,952,1],['ess-adalya-love66',745,990,893,1095,1],['ess-ziggy-banana',935,990,1083,1095,1],['ess-ziggy-melancia',1126,990,1274,1095,1],
    ['ess-ziggy-frutas-roxas',1317,990,1465,1095,1],['ess-ziggy-goiaba',1513,990,1661,1095,1],['papel-aluminio',1716,988,1830,1095,1],
    /* freezers (22/12/2026) */
    ['gelo-sab-maracuja',326,505,414,704,1],['gelo-sab-morango',418,505,504,704,1],['gelo-sab-melancia',507,505,596,704,1],['gelo-sab-limao',326,711,414,906,1],['gelo-sab-maca-verde',418,711,504,906,1],['gelo-sab-agua-de-coco',507,711,596,906,1],['gelo-sab-cozumel',326,912,414,1117,1],['gelo-sab-tadala',418,912,504,1117,1],['gelo-sab-ice-brisa',507,912,596,1117,1],['gelo-3kg',1986,481,2269,1130,1]

  ];
  SPOTS2.forEach(function (s) { SPOTS.push(s); });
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
      var rx = new RegExp(code.slice(1), 'i'), lista = (DB.products || []).filter(function (p) { return p && p.active !== false && rx.test(semAcento(p.name)); });  /* 14/12: só produto à venda no site (bala, pirulito e palheiro são só do balcão) */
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
.kl-trilho{position:relative}
.kl.klado{position:sticky;top:var(--kl-top,70px)}
.kl-cam{position:relative}
.kl-vira{display:none}
.kl.k3d{position:sticky;top:var(--kl-top,92px)}
.kl.k3d .kl-view{aspect-ratio:2576/1288;perspective:var(--kp,585px);perspective-origin:50% 50%}
.kl.k3d .kl-cam{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform}
.kl.k3d .kl-stage{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:auto;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.kl.k3d .kl-frente{transform:translateZ(calc(-1 * var(--kp,585px)))}
.kl.k3d .kl-dir{transform:rotateY(-90deg) translateZ(calc(-1 * var(--kp,585px)))}
.kl.k3d.plano .kl-cam,.kl.k3d.plano .kl-frente{transform:none!important;clip-path:none!important}
.kl.k3d.plano .kl-dir{visibility:hidden}
.kl.k3d .kl-vira{display:flex;flex-direction:column;align-items:center;gap:1px;position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:4;pointer-events:none;
  background:rgba(8,10,22,.72);color:#fff;font:600 12.5px/1.2 Inter,system-ui,sans-serif;padding:8px 14px 5px;border-radius:14px;border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(6px);transition:opacity .35s}
.kl.k3d .kl-vira i{font-style:normal;font-size:17px;line-height:1;animation:klVira 1.4s ease-in-out infinite}
@keyframes klVira{50%{transform:translateY(4px)}}
.kl.k3d.virando .kl-vira,.kl.k3d.virado .kl-vira{opacity:0}
.kl.k3d.virando .kl-hint,.kl.k3d.virado .kl-hint{opacity:0}
.kl.k3d::after{content:"";position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:inherit;
  background:radial-gradient(ellipse 75% 70% at 50% 50%,transparent 58%,rgba(0,0,0,.38));opacity:0;transition:opacity .25s}
.kl.k3d.virando::after{opacity:1}
.kl.k3d.virado .kl-mini{display:flex;align-items:center;gap:7px;position:absolute;right:14px;bottom:14px;z-index:7;border:2px solid #fff;border-radius:999px;background:#e3131b;color:#fff;
  font:800 13.5px/1 Inter,system-ui,sans-serif;padding:9px 13px;box-shadow:0 8px 20px rgba(0,0,0,.45);cursor:pointer}
.kl.k3d.virado .kl-mini .kl-mn{font-weight:800;background:#fff;color:#e3131b;border-radius:999px;min-width:22px;height:22px;line-height:22px;text-align:center;padding:0 5px}
.kl.k3d.virado .kl-panel{left:auto;right:14px;bottom:64px;top:auto}
.kl-piso,.kl-teto{display:none}
.kl.k3d .kl-piso,.kl.k3d .kl-teto{display:block;position:absolute;left:50%;top:50%;width:var(--kw,1170px);height:var(--kw,1170px);
  margin:calc(var(--kw,1170px) / -2) 0 0 calc(var(--kw,1170px) / -2);backface-visibility:hidden;-webkit-backface-visibility:hidden;pointer-events:none}
.kl.k3d .kl-piso{transform:translateY(var(--kh2,292px)) rotateX(90deg);background-color:#d7ae98;
  background-image:radial-gradient(ellipse 60% 60% at 50% 50%,rgba(255,236,220,.35),transparent 70%),
    linear-gradient(rgba(96,58,44,.34) 2px,transparent 2px),linear-gradient(90deg,rgba(96,58,44,.34) 2px,transparent 2px);
  background-size:100% 100%,calc(var(--kw,1170px) / 9) calc(var(--kw,1170px) / 9),calc(var(--kw,1170px) / 9) calc(var(--kw,1170px) / 9)}
.kl.k3d .kl-teto{transform:translateY(calc(-1 * var(--kh2,292px))) rotateX(-90deg);background:#171112;
  background-image:linear-gradient(90deg,transparent 49.6%,rgba(255,170,90,.18) 49.8%,rgba(255,170,90,.18) 50.2%,transparent 50.4%)}
.kl.k3d.plano .kl-piso,.kl.k3d.plano .kl-teto{visibility:hidden}
@media (prefers-reduced-motion:reduce){.kl-u.novo,.kl-cart.bump,.kl-panel,.kl-cta-vazio,.kl.kl-mostra .kl-spot{animation:none}.kl-sheet{transition:none}}
`;
  var MOB = `
  #k10LojaWrap{margin:0 -4px 22px}
  .kl{border-radius:18px}
  .kl-view{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;scrollbar-width:none;overscroll-behavior-x:contain}
  .kl-view::-webkit-scrollbar{display:none}
  .kl-stage{height:var(--kh);width:calc(var(--kh) * 2);aspect-ratio:auto;flex:0 0 auto}
  .kl-cam{display:flex;width:max-content}
  .kl-hint{top:12px;left:12px;transform:none;font-size:12.5px;padding:8px 12px}
  .kl-mini{display:flex;align-items:center;gap:7px;position:absolute;right:10px;bottom:10px;z-index:7;border:2px solid #fff;border-radius:999px;background:#e3131b;color:#fff;font:800 13.5px/1 Inter,system-ui,sans-serif;padding:9px 13px;box-shadow:0 8px 20px rgba(0,0,0,.45);cursor:pointer;-webkit-tap-highlight-color:transparent}
  .kl-mini .kl-mn{font-weight:800;background:#fff;color:#e3131b;border-radius:999px;min-width:22px;height:22px;line-height:22px;text-align:center;padding:0 5px}
  .kl-seta{display:grid;place-items:center;position:absolute;top:42%;z-index:6;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.35);
    background:rgba(8,10,22,.55);color:#fff;font-size:22px;line-height:1;cursor:pointer;backdrop-filter:blur(4px)}
  .kl-seta.e{left:8px}.kl-seta.d{right:8px}
  .kl-seta[disabled]{opacity:0;pointer-events:none}
  .kl-panel{display:none!important}
  .kl.k3d .kl-view{overflow:hidden;aspect-ratio:auto;height:var(--kh);touch-action:pan-y}
  .kl.k3d .kl-view *{touch-action:pan-y}
  .kl.k3d .kl-cam{display:block;width:auto}
  .kl.k3d .kl-stage{inset:auto;left:0;top:0;width:calc(var(--kh) * 2);height:var(--kh)}
  .kl.k3d .kl-vira{display:none}
`;
  /* regras de celular: valem até 760px de largura, ou na prévia "#celular" (html.kl-cel) */
  css += '@media (max-width:760px){' + MOB + '}' +
    MOB.replace(/(^|\})\s*([^{}@]+)\{/g, function (m, a, sel) {
      return a + sel.split(',').map(function (x) { return 'html.kl-cel ' + x.trim(); }).join(',') + '{';
    }) +
    'html.kl-cel #k10LojaWrap{width:390px;margin:0 auto 22px}html.kl-cel .kl{--kh:min(70vh,540px)}';
  /* logo oficial da K10 (PNG transparente, 13/12/2026): no caixa e no topo do site junto com a vitrine */
  var LOGO_K10 = 'assets/img/ui/logo-k10.png';
  function trocaLogo() {
    document.querySelectorAll('img.k10-logo-img').forEach(function (i) {
      if (i.getAttribute('src') === LOGO_K10) return;
      i.setAttribute('src', LOGO_K10);
      i.alt = 'K10 Mercearia e Distribuidora';
      i.classList.add('k10-logo-nova');
    });
  }
  /* caixa nas portas (13/12/2026) */
  var CXCSS = `
@property --kla{syntax:'<angle>';inherits:false;initial-value:0deg}
.brand-title.has-logo .k10-logo-img.k10-logo-nova,html.k10-cli .top .brand-title.has-logo .k10-logo-img.k10-logo-nova{filter:drop-shadow(0 2px 5px rgba(0,0,0,.55))!important}
.hero-logo{background-image:url("assets/img/ui/logo-k10.png")!important;aspect-ratio:640/513!important;filter:drop-shadow(0 6px 10px #000a)!important}
.kl .kl-bg{transition:filter .6s ease}
.kl.cx-on .kl-bg{filter:brightness(.5) saturate(.85)}
.kl.cx-on .kl-hint,.kl.cx-on .kl-mini,.kl.cx-on .kl-seta{opacity:0!important;pointer-events:none!important}
.kl-cx{position:absolute;z-index:6;container-type:size;perspective:1000px;perspective-origin:50% 45%}
.kl-cx[hidden]{display:none}
.kl-cx.portas{left:3.69%;top:33.07%;width:65.34%;height:48.94%}
.kl-cx.cheio{inset:0;z-index:9;perspective:1000px}
.kl-cx-brilho{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:14px;z-index:4}
.kl-cx-luz{position:absolute;top:-15%;bottom:-15%;left:0;width:34%;opacity:0;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.6),rgba(255,255,255,0));mix-blend-mode:screen}
/* painel vermelho (o tom da parede da câmara fria, mais vivo) com borda branca */
.kl-cx-box{position:absolute;inset:0;z-index:1;margin:0;display:flex;flex-direction:column;gap:.55em;padding:.7em .85em .8em;border-radius:14px;box-sizing:border-box;
  transform-origin:50% 0;backface-visibility:hidden;
  font:500 12.5px/1.35 Inter,system-ui,sans-serif;font-size:clamp(10px,1.72cqw,14px);color:#fff;text-align:left;
  background:radial-gradient(120% 80% at 50% -10%,rgba(255,255,255,.16),rgba(255,255,255,0) 55%),linear-gradient(180deg,#c3141d 0%,#a00d15 45%,#7c070d 100%);
  border:1.5px solid rgba(255,255,255,.42);box-shadow:0 0 0 1px rgba(90,0,5,.7),0 0 10px rgba(255,255,255,.08),0 26px 50px -18px rgba(0,0,0,.85),inset 0 0 0 3px rgba(255,255,255,.05),inset 0 -30px 40px -30px rgba(0,0,0,.35)}
.kl-cx-box::before{content:'';position:absolute;left:0;right:0;top:0;height:45%;border-radius:12px 12px 0 0;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,0))}
.kl-cx-aura{position:absolute;inset:-1.5px;border-radius:inherit;pointer-events:none;z-index:3;border:1.5px solid rgba(255,255,255,.5);
  box-shadow:0 0 6px rgba(255,255,255,.18),0 0 18px rgba(255,90,90,.18),inset 0 0 6px rgba(255,255,255,.08)}
.kl-cx-led{position:absolute;left:5%;right:5%;top:-2px;height:2px;z-index:3;pointer-events:none;border-radius:2px;
  background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.6) 15%,rgba(255,255,255,.6) 85%,rgba(255,255,255,0));
  box-shadow:0 0 4px rgba(255,255,255,.35),0 0 10px 2px rgba(255,200,200,.15)}
.kl-cx-top{position:relative;z-index:4}
.kl-cx-corpo{position:relative;z-index:1}
.kl-cx button{font-family:inherit}
.kl-cx button:focus-visible,.kl-cx input:focus-visible{outline:2px solid #fff;outline-offset:2px}
/* topo: selo da logo encaixado no canto + trilha dos passos */
.kl-cx-top{display:flex;align-items:center;gap:.9em;min-height:2.75em;padding-left:7.4em}
/* a logo foi feita para fundo branco: fica numa plaquinha branca presa na borda, como uma etiqueta */
.kl-cx-selo{position:absolute;left:-.1em;top:-2.4em;display:block;padding:.3em .55em .35em;z-index:5;background:#fff;border-radius:.85em;
  box-shadow:0 0 0 1.5px rgba(195,20,29,.18),0 6px 14px rgba(0,0,0,.4),0 0 16px rgba(255,255,255,.35)}
.kl-cx-logo{display:block;height:4.65em;width:auto;max-width:none}
.kl-cx-marca{display:flex;align-items:center;gap:.5em;flex:0 0 auto;min-width:0}
.kl-cx-marca small{display:block;max-width:8.5em;font-size:.76em;line-height:1.2;color:rgba(255,255,255,.88);letter-spacing:.02em}
.kl-cx-trilha{position:relative;flex:1;max-width:29em;margin:0 0 0 auto;padding:0;list-style:none;display:grid;grid-template-columns:repeat(var(--n,4),1fr)}
.kl-cx-fio{position:absolute;left:calc(50% / var(--n,4));right:calc(50% / var(--n,4));top:.78em;height:2px;margin-top:-1px;background:rgba(255,255,255,.25);border-radius:2px;overflow:visible}
.kl-cx-fio b{position:absolute;left:0;top:0;bottom:0;width:var(--pct,0%);border-radius:2px;background:#fff;
  box-shadow:0 0 6px rgba(255,255,255,.95),0 0 14px rgba(255,255,255,.5);transition:width .75s cubic-bezier(.45,.05,.2,1)}
.kl-cx-no{position:relative;display:flex;justify-content:center}
.kl-cx-no button{display:flex;flex-direction:column;align-items:center;gap:.28em;border:0;background:none;padding:0;cursor:pointer;color:rgba(255,255,255,.65)}
.kl-cx-no i{display:grid;place-items:center;width:1.56em;height:1.56em;border-radius:50%;font:800 .86em/1 Inter,sans-serif;font-style:normal;
  background:rgba(0,0,0,.22);border:1.5px solid rgba(255,255,255,.45);color:rgba(255,255,255,.8);
  transition:background .35s .45s,border-color .35s .45s,color .35s .45s,box-shadow .35s .45s}
.kl-cx-no span{font:700 .66em/1 Inter,sans-serif;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;transition:color .35s .45s}
.kl-cx-no.ok i{background:#fff;border-color:#fff;color:#b10f18;box-shadow:0 0 8px rgba(255,255,255,.6)}
.kl-cx-no.ok span{color:rgba(255,255,255,.9)}
.kl-cx-no.at i{background:#b10f18;border-color:#fff;color:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.25),0 0 12px rgba(255,255,255,.8);animation:klPulso 1.8s ease-in-out infinite}
.kl-cx-no.at span{color:#fff;text-shadow:0 0 8px rgba(255,255,255,.5)}
@keyframes klPulso{50%{box-shadow:0 0 0 5px rgba(255,255,255,.12),0 0 18px rgba(255,255,255,.95)}}
.kl-cx-px{display:none;margin-left:auto;font-size:.8em;font-weight:700;color:#fff;white-space:nowrap}
.kl-cx-x{flex:0 0 auto;width:2.1em;height:2.1em;padding:0;border-radius:50%;border:1.5px solid rgba(255,255,255,.7);background:rgba(0,0,0,.18);color:#fff;font-size:.95em;cursor:pointer;transition:background .2s,box-shadow .2s}
.kl-cx-x:hover{background:#fff;color:#b10f18;box-shadow:0 0 10px rgba(255,255,255,.6)}
/* corpo */
.kl-cx-corpo{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 42%;gap:.7em}
.kl-cx-main{min-height:0;display:flex;flex-direction:column;gap:.5em}
.kl-cx-etapas{position:relative;flex:1;min-height:0;perspective:1100px;overflow-x:hidden;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.45) transparent}
.kl-cx-etapas.cubo{overflow:visible}
.kl-cx-etapa{display:flex;flex-direction:column;gap:.5em;min-height:100%;box-sizing:border-box;backface-visibility:hidden;transform-style:preserve-3d}
.kl-cx-etapa[hidden]{display:none}
.kl-cx-etapa.velha{position:absolute;left:0;right:0;top:0;pointer-events:none}
.kl-cx-tt{display:flex;align-items:center;gap:.5em;margin:0;font:700 1.12em/1.2 Inter,sans-serif;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.25)}
.kl-cx-num{flex:0 0 auto;font:700 1.05em/1 'Saira Condensed',Inter,sans-serif;letter-spacing:.06em;color:#b10f18;padding:.2em .45em;border-radius:.35em;background:#fff;text-shadow:none;box-shadow:0 2px 6px rgba(0,0,0,.25)}
.kl-cx-ops{display:grid;gap:.6em}
.kl-cx-ops.dois{grid-template-columns:1fr 1fr}
.kl-cx-ops.tres{grid-template-columns:repeat(3,1fr)}
.kl-cx-ops.alto{flex:1;min-height:0}
.kl-cx-op{position:relative;display:flex;align-items:center;gap:.65em;text-align:left;border:1.5px solid rgba(255,255,255,.35);
  background:rgba(60,0,4,.28);color:#fff;border-radius:.8em;padding:.65em 1.9em .65em .75em;cursor:pointer;font-size:1em;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 6px 14px -10px rgba(0,0,0,.7);transition:border-color .25s,background .25s,box-shadow .25s,transform .2s,color .25s}
.kl-cx-op:hover{border-color:#fff;transform:translateY(-2px);background:rgba(60,0,4,.38)}
.kl-cx-op:active{transform:translateY(0) scale(.985)}
.kl-cx-op.on{border-color:#fff;background:#fff;color:#7c070d;box-shadow:0 0 0 2px rgba(255,255,255,.35),0 10px 22px -10px rgba(0,0,0,.7),0 0 16px rgba(255,255,255,.35)}
.kl-cx-op.on::after{content:'✓';position:absolute;top:.5em;right:.55em;width:1.45em;height:1.45em;border-radius:50%;background:#c3141d;color:#fff;
  font:900 .74em/1.45em Inter,sans-serif;text-align:center;box-shadow:0 2px 6px rgba(195,20,29,.5)}
.kl-cx-anel{display:grid;place-items:center;flex:0 0 auto;width:2.35em;height:2.35em;border-radius:50%;font-size:1.05em;line-height:1;
  background:rgba(255,255,255,.14);border:1.5px solid rgba(255,255,255,.55)}
.kl-cx-op.on .kl-cx-anel{background:#fff1f1;border-color:#c3141d}
.kl-cx-optx{display:flex;flex-direction:column;gap:.2em;min-width:0}
.kl-cx-optx b{font-weight:800;font-size:1.02em;color:inherit}
.kl-cx-optx small{font-size:.8em;color:rgba(255,255,255,.82);line-height:1.3}
.kl-cx-op.on .kl-cx-optx small{color:#6a4a4c}
.kl-cx-chip{display:inline-block;align-self:flex-start;margin-top:.25em;padding:.22em .6em;border-radius:999px;font:800 .78em/1 Inter,sans-serif;color:#fff;border:1.5px solid rgba(255,255,255,.75)}
.kl-cx-op.on .kl-cx-chip{color:#c3141d;border-color:#c3141d}
.kl-cx-chip.livre{color:#fff;background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.75)}
.kl-cx-op.on .kl-cx-chip.livre{color:#15803d;border-color:#22c55e;background:#effaf3}
.kl-cx-ops.alto .kl-cx-op{flex-direction:column;align-items:flex-start;justify-content:center;gap:.45em;padding:.75em .9em}
/* 15/12/2026: Entrega e Retirar na loja compactos (título e preço na mesma linha) */
.kl-cx-ops.rec .kl-cx-op{padding:.45em 1.9em .45em .6em;gap:.55em}
.kl-cx-ops.rec .kl-cx-anel{width:1.95em;height:1.95em;font-size:.95em}
.kl-cx-ops.rec .kl-cx-optx{display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:.45em;row-gap:.12em}
.kl-cx-ops.rec .kl-cx-optx small{grid-column:1/-1;grid-row:2;font-size:.76em}
.kl-cx-ops.rec .kl-cx-chip{margin:0;justify-self:start;font-size:.74em}
.kl-cx-seg{display:grid;grid-template-columns:1fr 1fr;padding:.22em;border-radius:999px;background:rgba(60,0,4,.35);border:1.5px solid rgba(255,255,255,.3)}
.kl-cx-seg button{border:0;background:transparent;color:rgba(255,255,255,.88);font:700 .88em/1 Inter,sans-serif;padding:.62em .6em;border-radius:999px;cursor:pointer;transition:background .25s,color .25s,box-shadow .25s}
.kl-cx-seg button.on{background:#fff;color:#a00d15;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.kl-cx-ttl{display:flex;align-items:center;justify-content:space-between;gap:.6em;flex-wrap:wrap}
.kl-cx-seg.mini{flex:0 0 auto;font-size:.9em}
.kl-cx-seg.mini button{padding:.5em .8em;white-space:nowrap}
.kl-cx-nota{margin:0;font-size:.82em;color:rgba(255,255,255,.85);line-height:1.35}
.kl-cx-nota b{color:#fff}
.kl-cx-campos{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.4em .55em}
.kl-cx-f{display:flex;flex-direction:column;gap:.2em;min-width:0;margin:0}
.kl-cx-f.c1{grid-column:span 1}.kl-cx-f.c2{grid-column:span 2}.kl-cx-f.c3{grid-column:span 3}.kl-cx-f.c6{grid-column:span 6}
.kl-cx-f > span:first-child{font-size:.74em;font-weight:700;color:rgba(255,255,255,.9);letter-spacing:.03em;text-transform:uppercase}
.kl-cx-f .pw-wrap{display:block;font-size:1em}
.kl-cx-f em{font-style:normal;font-weight:500;text-transform:none;opacity:.75}
.kl-cx-f input{width:100%;box-sizing:border-box;height:2.2em;margin:0;font:500 .95em Inter,sans-serif;padding:0 .7em;outline:0}
html #app .kl-cx .kl-cx-box .kl-cx-f input:not([type=checkbox]):not([type=radio]):not([type=range]),.kl-cx .kl-cx-box .kl-cx-f input{background:#fff!important;color:#1b1215!important;font-size:.95em!important;height:2.2em!important;
  border:1.5px solid #fff!important;border-radius:.55em!important;box-shadow:inset 0 2px 4px rgba(0,0,0,.12)!important;transition:border-color .2s,box-shadow .2s!important}
.kl-cx-f input::placeholder{color:#9a8f91}
html #app .kl-cx .kl-cx-box .kl-cx-f input:not([type=checkbox]):not([type=radio]):not([type=range]):focus,.kl-cx .kl-cx-box .kl-cx-f input:focus{border-color:#fff!important;
  box-shadow:inset 0 2px 4px rgba(0,0,0,.12),0 0 0 3px rgba(255,255,255,.45),0 0 14px rgba(255,255,255,.45)!important}
.kl-cx .kl-cx-f input:-webkit-autofill{-webkit-text-fill-color:#1b1215;-webkit-box-shadow:0 0 0 40px #fff inset!important}
/* passo de confirmar */
.kl-cx-rev{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5em}
.kl-cx-rev li{display:flex;flex-direction:column;gap:.25em;min-width:0;background:rgba(60,0,4,.3);border:1.5px solid rgba(255,255,255,.3);border-top:3px solid #fff;border-radius:.65em;padding:.45em .6em .5em}
.kl-cx-rh4{display:flex;align-items:center;justify-content:space-between;gap:.4em;font:800 .68em/1 Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#fff}
.kl-cx-rt{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:.84em;line-height:1.3;color:rgba(255,255,255,.95)}
.kl-cx-alt{flex:0 0 auto;border:0;background:none;color:#fff;font:700 .95em Inter,sans-serif;letter-spacing:0;text-transform:none;cursor:pointer;text-decoration:underline;padding:0;opacity:.9}
.kl-cx-chk{display:flex;align-items:flex-start;gap:.5em;font-size:.8em;line-height:1.3;color:#fff;cursor:pointer;margin:0}
.kl-cx-chk input{width:1.15em;height:1.15em;margin:.05em 0 0;accent-color:#fff;flex:0 0 auto}
.kl-cx-link{border:0;background:none;color:#fff;font:inherit;font-weight:700;text-decoration:underline;padding:0;cursor:pointer}
.kl-cx-mod{margin:0;font-size:.72em;color:rgba(255,255,255,.7)}
.kl-cx-contaok{display:flex;align-items:center;gap:.8em;padding:.8em .9em;border-radius:.8em;border:2px solid #fff;background:#fff;color:#7c070d;box-shadow:0 0 14px rgba(255,255,255,.3)}
.kl-cx-contaok .kl-cx-anel{background:#c3141d;border-color:#c3141d;color:#fff;font-weight:900}
.kl-cx-contaok > span:last-child{display:flex;flex-direction:column;gap:.2em}
.kl-cx-contaok b{color:#7c070d;font-size:1.02em}
.kl-cx-contaok small{color:#6a4a4c;font-size:.82em}
.kl-cx-pausa{margin:0;padding:.42em .7em;border-radius:.6em;background:#fff;border:1px solid #fff;font-size:.76em;color:#a00d15;font-weight:700}
/* botões */
.kl-cx-nav{display:flex;justify-content:space-between;align-items:center;gap:.6em}
.kl-cx-btn{border:0;border-radius:.7em;font:800 .93em/1 Inter,sans-serif;padding:.75em 1.15em;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;transition:filter .15s,transform .15s,box-shadow .2s}
.kl-cx-btn:active{transform:scale(.98)}
.kl-cx-btn.volta{background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,.7)}
.kl-cx-btn.volta:hover{background:rgba(255,255,255,.12)}
.kl-cx-btn.seg{min-width:10em;background:#fff;color:#a00d15;box-shadow:0 8px 18px -8px rgba(0,0,0,.6),0 0 14px rgba(255,255,255,.35)}
.kl-cx-btn.fim{flex:1;max-width:22em;background:linear-gradient(180deg,#ffffff,#f1f1f4);color:#b10f18;
  box-shadow:0 0 0 2px rgba(255,255,255,.5),0 10px 24px -10px rgba(0,0,0,.7),0 0 20px rgba(255,255,255,.45);
  font:700 1.15em/1 'Saira Condensed',Inter,sans-serif;letter-spacing:.05em;text-transform:uppercase}
.kl-cx-btn.fim[disabled]{background:rgba(255,255,255,.35);box-shadow:none;cursor:not-allowed;text-transform:none;font:700 .9em/1 Inter,sans-serif;letter-spacing:0;color:#fff}
.kl-cx-btn:hover:not([disabled]){filter:brightness(1.05)}
/* resumo + faltou alguma coisa */
.kl-cx-lado{min-height:0;display:flex;flex-direction:column;gap:.55em}
.kl-cx-res{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:.28em;
  background:#fff;color:#1b1215;border:2px solid #fff;border-radius:.8em;padding:.55em .65em .5em;box-shadow:0 10px 22px -12px rgba(0,0,0,.7)}
.kl-cx-res::before{content:'';position:absolute;left:0;right:0;top:0;height:3px;background:linear-gradient(90deg,#c3141d,#e3131b,#c3141d)}
.kl-cx-res > *{flex:0 0 auto}
.kl-cx-rh{display:flex;justify-content:space-between;align-items:baseline;font-size:.9em}
.kl-cx-rh b{font-weight:800;color:#1b1215}
.kl-cx-rh span{font-size:.85em;color:#7a6f71}
.kl-cx-res > .kl-cx-itens{flex:1 1 auto;min-height:0}
/* 15/12/2026: cada produto do pedido com foto, preço da unidade, quantidade e valor */
.kl-cx-itens{list-style:none;margin:0;padding:0 .15em .1em 0;overflow:auto;display:flex;flex-direction:column;gap:.3em;scrollbar-width:thin}
.kl-cx-itens li{flex:0 0 auto;display:flex;align-items:center;gap:.5em;font-size:.84em;padding:.15em .3em .15em .15em;border-radius:.6em;background:#faf6f6;border:1px solid #f1e6e7}
.kl-cx-ft{flex:0 0 auto;width:2.8em;height:2.8em;border-radius:.45em;background:#fff;border:1px solid #eee3e4;display:grid;place-items:center;overflow:hidden}
.kl-cx-ft img{width:100%;height:100%;object-fit:contain;display:block}
.kl-cx-ft.logo img{width:82%;height:82%}
.kl-cx-inf{flex:1;min-width:0;display:flex;flex-direction:column;gap:.1em}
.kl-cx-un{font-size:.86em;line-height:1.1;color:#8a7d7f}
.kl-cx-q{display:inline-flex;align-items:center;border:1.5px solid #f0c9cb;border-radius:999px;flex:0 0 auto;background:#fff}
.kl-cx-q button{border:0;background:none;width:1.45em;height:1.45em;font:800 1em/1 Inter,sans-serif;color:#c3141d;cursor:pointer;padding:0}
.kl-cx-q b{min-width:1.1em;text-align:center;font-size:.92em;color:#1b1215}
.kl-cx-in{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#3b2f31}
.kl-cx-inf .kl-cx-in{font-weight:700;line-height:1.2;color:#1b1215}
.kl-cx-iv{flex:0 0 auto;font-weight:700;color:#1b1215}
.kl-cx-itens .kl-cx-iv{min-width:4.3em;text-align:right}
.kl-cx-l{display:flex;justify-content:space-between;font-size:.82em;color:#6a5f61}
.kl-cx-l b{color:#1b1215}
.kl-cx-l b.g{color:#15803d}
.kl-cx-frete{height:.3em;border-radius:9px;background:#f1e4e5;overflow:hidden;flex:0 0 auto}
.kl-cx-frete i{display:block;height:100%;background:linear-gradient(90deg,#e3131b,#ff4d55);border-radius:inherit}
/* produtos e entrega pequenos à esquerda, total grande à direita (uma linha só) */
.kl-cx-tot{display:flex;justify-content:space-between;align-items:flex-end;gap:.6em;border-top:1px solid #ecdfe0;padding-top:.3em;margin-top:.05em}
.kl-cx-sub{display:flex;flex-direction:column;gap:.08em;min-width:0;font-size:.78em;line-height:1.25;color:#6a5f61}
.kl-cx-sub b{font-weight:700;color:#1b1215}
.kl-cx-sub b.g{color:#15803d}
.kl-cx-tv{display:flex;align-items:baseline;gap:.45em;flex:0 0 auto}
.kl-cx-tv small{font-weight:800;font-size:.82em;letter-spacing:.04em;text-transform:uppercase;color:#1b1215}
.kl-cx-tv b{font:700 1.5em/1 'Saira Condensed',Inter,sans-serif;letter-spacing:.03em;color:#c3141d}
.kl-cx-mais{position:relative;flex:0 0 auto;display:flex;align-items:center;gap:.5em;text-align:left;border:0;
  background:linear-gradient(135deg,#5e0409,#3f0206);color:#fff;border-radius:.8em;padding:.42em .6em;cursor:pointer;font-size:1em;
  box-shadow:0 0 16px rgba(255,255,255,.25),inset 0 0 14px rgba(0,0,0,.25);transition:transform .2s,box-shadow .2s}
.kl-cx-mais::before{content:'';position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;
  background:conic-gradient(from var(--kla),rgba(255,255,255,.35) 0 55%,#ffffff 72%,#ffb3b6 82%,rgba(255,255,255,.35) 100%);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:klGira 3.2s linear infinite}
@keyframes klGira{to{--kla:360deg}}
.kl-cx-mais:hover{transform:translateY(-2px);box-shadow:0 0 24px rgba(255,255,255,.45),inset 0 0 14px rgba(0,0,0,.25)}
.kl-cx-mais:active{transform:scale(.98)}
.kl-cx-mic{display:grid;place-items:center;flex:0 0 auto;width:1.55em;height:1.55em;border-radius:50%;background:#fff;color:#c3141d;
  font:900 1.05em/1 Inter,sans-serif;box-shadow:0 0 12px rgba(255,255,255,.7)}
.kl-cx-mtx{flex:1;display:flex;flex-direction:column;gap:.05em;min-width:0}
.kl-cx-mtx b{font:800 .92em/1.15 Inter,sans-serif;color:#fff}
.kl-cx-mtx small{font-size:.72em;line-height:1.25;color:rgba(255,255,255,.88);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kl-cx-mseta{flex:0 0 auto;font:800 1.35em/1 Inter,sans-serif;color:#fff;padding-left:.15em}
.kl-cx-mtx small b{font:inherit;font-weight:800;color:#fff}
.kl-cx-mtx em{font-style:normal;font-weight:800;font-size:.76em;letter-spacing:.05em;text-transform:uppercase;color:#fff;margin-top:.1em;text-decoration:underline;text-underline-offset:2px}
@media (prefers-reduced-motion:reduce){.kl-cx-mais::before,.kl-cx-no.at i{animation:none}.kl-cx-fio b{transition:none}}
/* caixa cobrindo a loja toda (telas menores e celular) */
.kl-cx.cheio .kl-cx-box{border-radius:0;border-width:0;font-size:13.5px;padding:12px;gap:10px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.42)}
.kl-cx.cheio .kl-cx-box::before,.kl-cx.cheio .kl-cx-brilho{border-radius:0}
.kl-cx.cheio .kl-cx-aura{inset:0;border-radius:0;box-shadow:none}
.kl-cx.cheio .kl-cx-top{padding-left:5.6em}
.kl-cx.cheio .kl-cx-selo{left:0;top:-.2em;padding:.2em .4em .25em;border-radius:.7em}
.kl-cx.cheio .kl-cx-logo{height:3.6em}
.kl-cx.cheio .kl-cx-f input,html #app .kl-cx.cheio .kl-cx-box .kl-cx-f input:not([type=checkbox]):not([type=radio]):not([type=range]){font-size:16px!important;height:40px!important}
.kl-cx.uma .kl-cx-top{flex-wrap:wrap;row-gap:.6em}
.kl-cx.uma .kl-cx-px{display:block}
.kl-cx.uma .kl-cx-trilha{order:5;flex:0 0 100%;max-width:none;margin:0}
.kl-cx.uma .kl-cx-no span{font-size:.62em}
.kl-cx.uma .kl-cx-no:not(.at) span{visibility:hidden}
.kl-cx.uma .kl-cx-corpo{display:flex;flex-direction:column;gap:10px;overflow:auto;overscroll-behavior:contain;margin:0 -12px -12px;padding:0 12px}
.kl-cx.uma .kl-cx-main{display:contents}
.kl-cx.uma .kl-cx-pausa{order:0}
.kl-cx.uma .kl-cx-etapas{order:1;flex:0 0 auto;overflow:visible}
.kl-cx.uma .kl-cx-etapa{min-height:0}
.kl-cx.uma .kl-cx-ops.alto{flex:0 0 auto}
.kl-cx.uma .kl-cx-lado{order:2;flex:0 0 auto}
.kl-cx.uma .kl-cx-res{flex:0 0 auto}
.kl-cx.uma .kl-cx-itens{max-height:12.5em}
.kl-cx.uma .kl-cx-mtx small{white-space:normal}
.kl-cx.uma .kl-cx-nav{order:3;position:sticky;bottom:0;z-index:2;margin:0 -12px;padding:12px;background:linear-gradient(180deg,rgba(124,7,13,0),#7c070d 32%)}
.kl-cx.uma .kl-cx-btn.seg{flex:1}
.kl-cx.uma .kl-cx-btn.fim{max-width:none;font-size:1em;letter-spacing:.03em}
.kl-cx.uma .kl-cx-btn{padding:.8em .9em}
.kl-cx.uma .kl-cx-ops.tres .kl-cx-op{flex-direction:column;justify-content:center;text-align:center;gap:.35em;padding:.7em .4em}
.kl-cx.uma .kl-cx-ops.tres .kl-cx-op.on::after{top:.35em;right:.35em}
.kl-cx.uma .kl-cx-f.c3{grid-column:span 6}
.kl-cx.uma .kl-cx-f.c1{grid-column:span 2}
.kl-cx.uma .kl-cx-f.c2{grid-column:span 4}
.kl-cx.uma .kl-cx-rev{grid-template-columns:1fr}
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
  function spotsHTML(face) {
    face = face || 0;
    if (!face) IDS = SPOTS.map(function (s) { return rid(s[0]); });
    return SPOTS.map(function (s, i) {
      if ((s[5] || 0) !== face) return '';
      var p = P(IDS[i]);
      if (!p) return '';
      return '<button type="button" class="kl-spot" data-kl-i="' + i + '" data-id="' + e_(IDS[i]) + '" style="left:' + pct(s[1], W) + ';top:' + pct(s[2], H) +
        ';width:' + pct(s[3] - s[1], W) + ';height:' + pct(s[4] - s[2], H) + '" aria-label="' + e_(p.name) + ', ' + e_(R$(preco(p))) + '"></button>';
    }).join('');
  }
  function parede2() {
    return '<div class="kl-stage kl-dir">' +
      '<img class="kl-bg" src="' + FOTO2 + '-1600.webp?v=10" srcset="' + FOTO2 + '-1000.webp?v=10 1000w, ' + FOTO2 + '-1170.webp?v=10 1170w, ' + FOTO2 + '-1600.webp?v=10 1600w, ' + FOTO2 + '.webp?v=10 2576w, ' + FOTO2 + '-3840.webp?v=10 3840w" ' +
        'sizes="(max-width:760px) 850px, 1170px" width="2576" height="1288" decoding="async" ' +
        'alt="Parede da direita da K10: tabacaria, balas, chicletes, preservativos e os freezers de gelo saborizado e gelo 3 kg">' +
      '<div class="kl-frio" aria-hidden="true">' + [[-6,0,-26],[10,1.1,14],[24,2.2,-10],[2,3.3,30],[18,4.4,-34]].map(function (f) { return '<i style="--x:' + f[0] + '%;--a:-' + f[1] + 's;--d:' + f[2] + '%"></i>'; }).join('') + '</div><div class="kl-spots">' + spotsHTML(1) + '</div>' +
      '<button type="button" class="kl-tv larga" hidden><span class="kl-tv-luz"></span><span class="kl-tv-mon"><span class="kl-tv-tela"></span></span></button></div>';
  }
  function build() {
    wrap = document.createElement('div');
    wrap.id = 'k10LojaWrap';
    wrap.innerHTML =
      '<div class="kl-trilho"><section class="kl" aria-label="Loja K10: escolha os produtos na foto">' +
        '<div class="kl-view"><div class="kl-cam"><div class="kl-piso" aria-hidden="true"></div><div class="kl-teto" aria-hidden="true"></div><div class="kl-stage kl-frente">' +
          '<img class="kl-bg" src="' + FOTO + '-1600.webp?v=t16" srcset="' + FOTO + '-1000.webp?v=t16 1000w, ' + FOTO + '-1600.webp?v=t16 1600w, ' + FOTO + '.webp?v=t16 2576w, ' + FOTO + '-3840.webp?v=t16 3840w" ' +
            'sizes="(max-width:760px) 850px, 1170px" width="2576" height="1288" fetchpriority="high" decoding="async" ' +
            'alt="Distribuidora K10 por dentro: geladeiras e prateleiras com cervejas, refrigerantes, águas, energéticos, destilados e conveniência">' +
          '<div class="kl-spots">' + spotsHTML(0) + '</div>' +
          '<button type="button" class="kl-tv" hidden><span class="kl-tv-luz"></span><span class="kl-tv-mon"><span class="kl-tv-tela"></span></span></button>' +
          '<button type="button" class="kl-cart" aria-label="Carrinho">' +
            '<span class="kl-sombra"></span>' + FUNDO + '<div class="kl-load"></div>' + FRENTE +
            '<span class="kl-badge" hidden>0</span><span class="kl-pill">🛒 Carrinho vazio</span>' +
          '</button>' +
        '</div>' + parede2() + '</div></div>' +
        '<div class="kl-hint">' + (estreito() ? (RM ? '👆 Toque no produto · arraste para ver a loja' : '👆 Toque no produto · role para andar na loja') : '🖱️ Passe o mouse nos produtos · clique para pôr no carrinho') + '</div>' +
        '<button type="button" class="kl-seta e" aria-label="Ver a parte da esquerda da loja" disabled>‹</button>' +
        '<button type="button" class="kl-seta d" aria-label="Ver a parte da direita da loja">›</button>' +
        '<button type="button" class="kl-mini" aria-label="Abrir o carrinho">🛒 <b class="kl-mn">0</b><span class="kl-mt">Carrinho</span></button>' +
        '<div class="kl-tip" role="tooltip" hidden></div>' +
        '<div class="kl-panel" role="dialog" aria-label="Seu carrinho" hidden></div>' +
        '<div class="kl-vira" aria-hidden="true"><span>Role para ver a parede da direita</span><i>⌄</i></div>' +
      '</section></div>' +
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
    cx.addEventListener('error', function (ev) {   /* foto do produto que não abriu: logo da K10 */
      var im = ev.target, ft = im && im.parentNode;
      if (!im || im.tagName !== 'IMG' || !ft || !ft.classList || !ft.classList.contains('kl-cx-ft') || im.getAttribute('src') === cxLogo()) return;
      ft.classList.add('logo'); im.src = cxLogo();
    }, true);
    cx.addEventListener('keydown', cxKey);
    cx.addEventListener('input', function (ev) { if (ev.target && ev.target.name === 'phone') ev.target.setCustomValidity(''); if (cxK() === 'confirmar') cxRev(); });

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
      if (ev.target.closest('.kl-mini')) { ev.preventDefault(); ev.stopPropagation(); if (sec.classList.contains('k3d') && !estreito()) togglePanel(); else openCartSheet(); return; }
      if (ev.target.closest('.kl-cart')) {
        ev.preventDefault(); ev.stopPropagation();
        if (estreito() || lastType === 'touch' || lastType === 'pen') openCartSheet(); else togglePanel();
        return;
      }
      if (ev.target.closest('.kl-x')) { ev.preventDefault(); closePanel(); return; }
      var s = ev.target.closest('.kl-seta');
      if (s) { ev.preventDefault(); if (k3d && celOn) { celSeta(s.classList.contains('d') ? 1 : -1); return; } viewEl.scrollBy({ left: (s.classList.contains('d') ? 1 : -1) * viewEl.clientWidth * 0.7, behavior: RM ? 'auto' : 'smooth' }); }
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
    camLiga();
    tvLiga();
    nitLiga();
    return true;
  }

  function setas() {
    if (!viewEl || !setaE) return;
    if (k3d && celOn) { var pc = progresso(); setaE.disabled = pc < 0.005; setaD.disabled = pc > 0.995; return; }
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
    var s = SPOTS[i], cy = (s[2] + s[4]) / 2, cx = (s[1] + s[3]) / 2, m = s[5] ? -2 : movel(cx, cy), vistos = {}, out = [];
    SPOTS.forEach(function (o, j) {
      if ((o[5] || 0) !== (s[5] || 0)) return;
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
      '<button type="button" class="kl-go" data-kl="caixa"' + (ls.length ? '' : ' disabled') + '>Finalizar pedido</button></div>';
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
     (receber → pagamento → seus dados → confirmar). Painel vermelho (tom da parede da câmara fria, mais vivo) com borda branca e a logo num selo no canto.
     O formulário é o mesmo do site (id checkoutForm): quem envia o pedido continua sendo o app
     (Mercado Pago, pausa da loja etc.). "Faltou alguma coisa?" fecha o caixa e as geladeiras voltam;
     o caixa fica guardado. Animações: o painel desce girando em 3D e a borda branca acende; cada troca de
     passo gira como um cubo e a trilha de LED do topo acende até o passo atual. */
  /* passos do caixa: quem ainda não tem conta passa por "Sua conta" antes de confirmar (conta só na hora de pagar) */
  var CX_BASE = [['receber', 'Receber'], ['pagar', 'Pagamento'], ['dados', 'Seus dados'], ['confirmar', 'Confirmar']];
  var CX_COM_CONTA = [['receber', 'Receber'], ['pagar', 'Pagamento'], ['dados', 'Seus dados'], ['conta', 'Sua conta'], ['confirmar', 'Confirmar']];
  var cxVisto = 0, cxAtraso = 0, cxContaFeita = false, cxContaModo = 'criar', cxIndoConta = false, cxContaBusy = false;
  function cxPassos() { return (!cliente() || cxContaFeita) ? CX_COM_CONTA : CX_BASE; }
  function cxN() { return cxPassos().length; }
  function cxK(p) { var ps = cxPassos(); return (ps[(p || cxStep) - 1] || ps[0])[0]; }
  function cxIdx(k) { var ps = cxPassos(); for (var i = 0; i < ps.length; i++) if (ps[i][0] === k) return i + 1; return 0; }
  function gMode() { try { return mode === 'retirada' ? 'retirada' : 'entrega'; } catch (e) { return 'entrega'; } }
  function gPay() { try { return payment || 'pix'; } catch (e) { return 'pix'; } }
  function onlineOn() { try { return !!pagamentoOnlineAtivo(); } catch (e) { return false; } }
  function agoraOn() { try { return !!pagarAgora(); } catch (e) { return false; } }
  function pausada() { return document.documentElement.classList.contains('k10-pausada'); }
  function cliente() { try { return custUser() || null; } catch (e) { return null; } }
  function cxLogo() { return LOGO_K10; }
  function cxConta() {
    var ls = linhas(), sub = 0, fs = 0, tx = 0;
    try { sub = cartTotal(); } catch (e) {}
    try { fs = Number(DB.settings.freeShipping) || 0; tx = Number(DB.settings.fee) || 0; } catch (e) {}
    var md = gMode(), feeE = sub < fs ? tx : 0;
    try { if (window.K10Taxa && K10Taxa.ativa()) feeE = K10Taxa.fee('entrega'); } catch (e) {}
    var fee = md === 'entrega' ? feeE : 0;
    return { ls: ls, sub: sub, fs: fs, tx: tx, feeE: feeE, fee: fee, md: md, tot: sub + fee, falta: md === 'entrega' && fs ? Math.max(0, fs - sub) : 0 };
  }
  function cxLayout() {
    if (!cx || !sec) return;
    var w = sec.clientWidth, portas = !estreito() && w >= 980;
    cx.classList.toggle('portas', portas);
    cx.classList.toggle('cheio', !portas);
    cx.classList.toggle('uma', !portas && w < 640);
  }
  function op(acao, valor, on, ic, tit, sub, chip) {
    return '<button type="button" class="kl-cx-op' + (on ? ' on' : '') + '" data-action="' + acao + '" data-value="' + valor + '" aria-pressed="' + on + '">' +
      '<span class="kl-cx-anel" aria-hidden="true">' + ic + '</span><span class="kl-cx-optx"><b>' + tit + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + (chip || '') + '</span></button>';
  }
  function campo(cls, rot, nome, extra, val) {
    return '<label class="kl-cx-f ' + cls + '"><span>' + rot + '</span><input name="' + nome + '" value="' + e_(val || '') + '" ' + extra + '></label>';
  }
  function tt(k, t) { return '<h4 class="kl-cx-tt"><span class="kl-cx-num" aria-hidden="true">0' + k + '</span>' + t + '</h4>'; }
  function cxHTML(de) {
    var c = cxConta(), md = c.md, pay = gPay(), on = onlineOn(), ag = agoraOn(), cu = cliente(), n = 0;
    var v = function (k) { return cu && cu[k] ? cu[k] : ''; };
    try { n = cartCount(); } catch (e) { n = c.ls.length; }
    var ps = cxPassos(), N = ps.length;
    if (cxStep > N) cxStep = N;
    var passo = cxStep, fechada = pausada();
    de = Math.min(de || passo, N);
    var nk = function (k) { return cxIdx(k); };

    /* trilha de LED dos passos (desenhada no passo anterior; acende até o atual logo depois) */
    var nos = ps.map(function (x, i) {
      var k = i + 1, t = x[1];
      return '<li class="kl-cx-no' + (k < de ? ' ok' : k === de ? ' at' : '') + '"><button type="button" data-kc="passo" data-p="' + k + '"' +
        (k === passo ? ' aria-current="step"' : '') + ' aria-label="Passo ' + k + ': ' + t + '"><i>' + (k < de ? '✓' : k) + '</i><span>' + t + '</span></button></li>';
    }).join('');
    var trilha = '<ol class="kl-cx-trilha" style="--pct:' + ((de - 1) / (N - 1) * 100) + '%;--n:' + N + '"><li class="kl-cx-fio" aria-hidden="true"><b></b></li>' + nos + '</ol>';

    /* 1 · receber */
    var chipE = (window.K10Taxa && K10Taxa.ativa()) ? K10Taxa.chip() : c.feeE ? '<span class="kl-cx-chip">' + R$(c.feeE) + '</span>' : '<span class="kl-cx-chip livre">Grátis</span>';
    var subE = (window.K10Taxa && K10Taxa.ativa()) ? K10Taxa.subEntrega() : c.fs ? (c.feeE ? 'Grátis acima de ' + R$(c.fs) + '.' : 'Seu pedido ganhou frete grátis 🎉') : 'Pediu, chegou gelada!';
    var ender = '';
    try { ender = DB.settings.address || ''; } catch (e) {}
    var nota1 = md === 'retirada' ? '📍 Retire na K10: ' + e_(ender)
      : (cu && cu.street ? '📍 Entregar em: <b>' + e_(cu.street) + ', ' + e_(cu.number || '') + '</b> · ' + e_(cu.neighborhood || '') : '📍 O endereço você confirma no passo 3.');
    var e1 = tt(nk('receber'), 'Como você quer receber?') +
      '<div class="kl-cx-ops dois rec">' +
        op('choose-mode', 'entrega', md === 'entrega', '🛵', 'Entrega', subE, chipE) +
        op('choose-mode', 'retirada', md === 'retirada', '🏪', 'Retirar na loja', 'Você busca na K10, sem taxa.', '<span class="kl-cx-chip livre">Grátis</span>') +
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
        op('choose-pay', 'cartao', sel === 'cartao', '💳', 'Cartão de crédito', 'Ambiente seguro do Mercado Pago') + '</div>';
      nota2 = sel === 'cartao' ? '🔒 Depois de confirmar, abre o formulário seguro do Mercado Pago. Na fatura aparece K10 DELIVERY.'
        : '🔒 Depois de confirmar, aparece o QR Code do Pix e o Pix copia e cola. A confirmação é automática.';
    } else {
      formas = '<div class="kl-cx-ops tres">' + op('choose-pay', 'pix', pay === 'pix', '⚡', 'PIX', '') +
        op('choose-pay', 'cartao', pay === 'cartao', '💳', 'Cartão', '') + op('choose-pay', 'dinheiro', pay === 'dinheiro', '💵', 'Dinheiro', '') + '</div>';
      nota2 = pay === 'dinheiro' ? '' : pay === 'cartao' ? '💳 O entregador leva a maquininha. Pagamento no ato da ' + (md === 'retirada' ? 'retirada.' : 'entrega.')
        : '📲 PIX na ' + (md === 'retirada' ? 'retirada' : 'entrega') + ': mostramos o QR Code ou a chave.';
    }
    var troco = !ag && pay === 'dinheiro' ? '<div class="kl-cx-campos">' + campo('c3', 'Troco para quanto? <em>(vazio se não precisar)</em>', 'changeFor', 'inputmode="decimal" placeholder="Ex.: 100,00" autocomplete="off"', '') + '</div>' : '';
    var e2 = tt(nk('pagar'), 'Como você quer pagar?') + quando + formas + (nota2 ? '<p class="kl-cx-nota">' + nota2 + '</p>' : '') + troco;

    /* 3 · seus dados */
    var e3 = tt(nk('dados'), md === 'retirada' ? 'Quem vem buscar?' : 'Para quem é a entrega?') + '<div class="kl-cx-campos">' +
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
    var cartao = function (rot, p, rev) {
      return '<li><span class="kl-cx-rh4">' + rot + '<button type="button" class="kl-cx-alt" data-kc="passo" data-p="' + p + '">alterar</button></span>' +
        '<span class="kl-cx-rt" data-rev="' + rev + '"></span></li>';
    };
    var e4 = tt(nk('confirmar'), 'Confira e finalize') +
      '<ul class="kl-cx-rev">' + cartao(md === 'retirada' ? '🏪 Retirada' : '🛵 Entrega', nk('receber'), 'receber') + cartao('💳 Pagamento', nk('pagar'), 'pagar') + cartao('👤 Cliente', nk('dados'), 'quem') + '</ul>' +
      '<label class="kl-cx-chk"><input type="checkbox" name="age" required><span>Sou maior de 18 anos e vou apresentar documento com foto na ' + (md === 'retirada' ? 'retirada.' : 'entrega.') + '</span></label>' +
      '<label class="kl-cx-chk"><input type="checkbox" name="terms" required><span>Li e aceito os <button type="button" class="kl-cx-link" data-action="terms">Termos de uso</button>.</span></label>' +
      '<p class="kl-cx-mod">Beba com moderação. Se beber, não dirija.</p>';

    /* sua conta: criar ou entrar, só na hora de pagar */
    var eConta = '';
    if (nk('conta')) {
      if (cu) {
        eConta = tt(nk('conta'), 'Sua conta') +
          '<div class="kl-cx-contaok"><span class="kl-cx-anel" aria-hidden="true">✓</span><span><b>Você está na sua conta</b><small>' + e_(cu.name || '') + (cu.code ? ' · cliente nº ' + e_(String(cu.code)) : '') +
          '</small><small>Seus pedidos ficam guardados em “Minha conta”.</small></span></div>';
      } else {
        var entrar = cxContaModo === 'entrar';
        eConta = '<div class="kl-cx-ttl">' + tt(nk('conta'), entrar ? 'Entre na sua conta' : 'Crie sua conta para pagar') +
          '<div class="kl-cx-seg mini" role="group" aria-label="Conta">' +
            '<button type="button" class="' + (entrar ? '' : 'on') + '" data-kc="cmodo" data-v="criar" aria-pressed="' + !entrar + '">⭐ Criar conta</button>' +
            '<button type="button" class="' + (entrar ? 'on' : '') + '" data-kc="cmodo" data-v="entrar" aria-pressed="' + entrar + '">🔑 Já tenho conta</button>' +
          '</div></div>' +
          (entrar
            ? '<div class="kl-cx-campos">' +
                campo('c3', 'WhatsApp do cadastro', 'lphone', 'type="tel" inputmode="tel" autocomplete="tel" placeholder="(65) 99999-9999"', '') +
                '<label class="kl-cx-f c3"><span>Senha</span><input name="lpass" type="password" autocomplete="current-password" placeholder="Sua senha"></label>' +
              '</div><p class="kl-cx-nota">Esqueceu a senha? Chame a K10 no WhatsApp.</p>'
            : '<div class="kl-cx-campos">' +
                campo('c3', 'CPF ou CNPJ', 'doc', 'inputmode="numeric" autocomplete="off" placeholder="Somente números"', '') +
                campo('c3', 'Data de nascimento', 'birth', 'type="date" max="' + hojeISO() + '"', '') +
                '<label class="kl-cx-f c3"><span>Senha <em>(mín. 6)</em></span><input name="pass" type="password" minlength="6" autocomplete="new-password" placeholder="Crie uma senha"></label>' +
                '<label class="kl-cx-f c3"><span>Repita a senha</span><input name="pass2" type="password" minlength="6" autocomplete="new-password" placeholder="Repita a senha"></label>' +
              '</div>' +
              '<label class="kl-cx-chk"><input type="checkbox" name="lgpd"><span>Autorizo o uso dos meus dados para entregas, conferência de idade e o Programa K10, conforme a <button type="button" class="kl-cx-link" data-action="terms">Política de Privacidade</button>.</span></label>');
      }
    }
    var htmlDe = { receber: e1, pagar: e2, dados: e3, conta: eConta, confirmar: e4 };
    var etapas = ps.map(function (x, i) {
      return '<div class="kl-cx-etapa" data-e="' + (i + 1) + '" data-k="' + x[0] + '"' + (i + 1 === passo ? '' : ' hidden') + '>' + htmlDe[x[0]] + '</div>';
    }).join('');

    var btnFim = fechada
      ? '<button type="button" class="kl-cx-btn fim" disabled>🔴 Loja fechada no momento</button>'
      : '<button type="button" class="kl-cx-btn fim" data-kc="enviar">' + (ag ? 'Confirmar e pagar' : 'Confirmar pedido') + ' · <span data-k10tot="' + c.sub + '">' + R$(c.tot) + '</span></button>';
    var rotProx = passo < N ? 'Ir para ' + ps[passo][1] + ' ›' : '';
    if (ps[passo - 1][0] === 'conta' && !cu) rotProx = cxContaModo === 'entrar' ? 'Entrar e continuar ›' : 'Criar conta e continuar ›';
    var nav = '<div class="kl-cx-nav">' +
      (passo > 1 ? '<button type="button" class="kl-cx-btn volta" data-kc="ant">‹ Voltar</button>' : '<span></span>') +
      (passo < N ? '<button type="button" class="kl-cx-btn seg" data-kc="prox">' + rotProx + '</button>' : btnFim) +
      '</div>';

    /* resumo + "faltou alguma coisa?" */
    var itens = c.ls.map(function (l) {
      var pts = l.key.indexOf('r:') === 0, val = '', un = '', src = '';
      try { val = pts ? rewardCost(l.key.slice(2)) + ' pts' : R$(l.price * l.q); un = pts ? 'Resgate com pontos' : R$(l.price) + ' / un.'; } catch (e) { val = ''; }
      try { src = foto(l.photo); } catch (e) {}
      if (!src || /^data:image\/gif/.test(src)) src = l.photo ? 'assets/img/produtos/' + l.photo + '.webp' : cxLogo();
      return '<li><span class="kl-cx-ft"><img src="' + e_(src) + '" alt="" decoding="async" draggable="false"></span>' +
        '<span class="kl-cx-inf"><span class="kl-cx-in" title="' + e_(l.name) + '">' + e_(l.name) + '</span>' + (un ? '<small class="kl-cx-un">' + un + '</small>' : '') + '</span>' +
        '<span class="kl-cx-q">' +
          '<button type="button" data-action="qty" data-id="' + e_(l.key) + '" data-delta="-1" aria-label="Tirar um">−</button>' +
          '<b>' + l.q + '</b>' +
          '<button type="button" data-action="qty" data-id="' + e_(l.key) + '" data-delta="1" aria-label="Pôr mais um">+</button></span>' +
        '<b class="kl-cx-iv">' + val + '</b></li>';
    }).join('');
    var linhaTaxa = md === 'retirada'
      ? '<span>Retirada na loja <b class="g">Grátis</b></span>'
      : (window.K10Taxa && K10Taxa.ativa()) ? '<span>Entrega <b data-k10taxa="1">' + K10Taxa.texto() + '</b></span>'
      : '<span>Entrega <b' + (c.fee ? '>' + R$(c.fee) : ' class="g">Grátis') + '</b></span>';
    var barra = c.falta > 0 && c.fs ? '<div class="kl-cx-frete"><i style="width:' + Math.min(100, Math.round(c.sub / c.fs * 100)) + '%"></i></div>' : '';
    var maisTx = c.falta > 0
      ? 'Faltam <b>' + R$(c.falta) + '</b> para o frete grátis.'
      : 'Gelo, energético, mais uma gelada… Seu caixa fica guardado.';

    return '<span class="kl-cx-brilho" aria-hidden="true"><i class="kl-cx-luz"></i></span>' +
      '<form class="kl-cx-box" id="checkoutForm" autocomplete="on">' +
        '<span class="kl-cx-aura" aria-hidden="true"></span><span class="kl-cx-led" aria-hidden="true"></span>' +
        '<header class="kl-cx-top">' +
          '<div class="kl-cx-marca"><span class="kl-cx-selo"><img class="kl-cx-logo" src="' + e_(cxLogo()) + '" alt="K10 Mercearia e Distribuidora" width="640" height="513" decoding="async" draggable="false"></span>' +
            '<small>Seu pedido sem sair da loja</small></div>' +
          trilha +
          '<span class="kl-cx-px">Passo ' + passo + ' de ' + N + '</span>' +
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
              barra +
              '<div class="kl-cx-tot"><span class="kl-cx-sub"><span>Produtos <b>' + R$(c.sub) + '</b></span>' + linhaTaxa + '</span>' +
                '<span class="kl-cx-tv"><small>Total</small><b data-k10tot="' + c.sub + '">' + R$(c.tot) + '</b></span></div>' +
            '</div>' +
            '<button type="button" class="kl-cx-mais" data-kc="voltar">' +
              '<span class="kl-cx-mic" aria-hidden="true">+</span>' +
              '<span class="kl-cx-mtx"><b>Faltou alguma coisa?</b><small>' + maisTx + '</small></span><span class="kl-cx-mseta" aria-hidden="true">›</span>' +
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
    var rec = md === 'retirada' ? 'Na K10' + (ender ? ' · ' + ender.split('·')[0].trim() : '')
      : (g('street') ? g('street') + ', ' + g('number') + (g('neighborhood') ? ' · ' + g('neighborhood') : '') : 'Endereço no passo 3');
    var pg = (nomes[ag && pay === 'dinheiro' ? 'pix' : pay] || 'PIX') + ' · ' + (ag ? 'agora, pelo Mercado Pago' : (md === 'retirada' ? 'na retirada' : 'na entrega')) +
      (!ag && pay === 'dinheiro' && g('changeFor') ? ' · troco para R$ ' + g('changeFor') : '');
    var qm = (g('name') || 'Seu nome no passo 3') + (g('phone') ? ' · ' + g('phone') : '');
    var put = function (k, t) { var el = cx.querySelector('[data-rev="' + k + '"]'); if (el) el.textContent = t; };
    put('receber', rec); put('pagar', pg); put('quem', qm);
  }
  /* acende a trilha de LED até o passo p */
  function cxTrilha(p) {
    var tr = cx && cx.querySelector('.kl-cx-trilha');
    if (!tr) return;
    tr.style.setProperty('--pct', ((p - 1) / (cxN() - 1) * 100) + '%');
    tr.querySelectorAll('.kl-cx-no').forEach(function (li, i) {
      var k = i + 1, ic = li.querySelector('i');
      li.classList.toggle('ok', k < p);
      li.classList.toggle('at', k === p);
      if (ic) ic.textContent = k < p ? '✓' : String(k);
    });
  }
  function cxFill() {
    if (!cx) return;
    var foco = document.activeElement, chave = '';
    if (foco && cx.contains(foco)) chave = foco.name ? '[name="' + foco.name + '"]'
      : foco.getAttribute('data-action') ? '[data-action="' + foco.getAttribute('data-action') + '"][data-value="' + (foco.getAttribute('data-value') || '') + '"]'
      : foco.getAttribute('data-kc') ? '[data-kc="' + foco.getAttribute('data-kc') + '"]' : '';
    var corpo = cx.querySelector('.kl-cx-corpo'), rol = corpo ? corpo.scrollTop : 0;
    var senhas = {};
    cx.querySelectorAll('input[type=password]').forEach(function (i) { if (i.name && i.value) senhas[i.name] = i.value; });
    var de = cxVisto || cxStep, alvo = cxStep, atraso = cxAtraso;
    cxVisto = cxStep; cxAtraso = 0;
    cx.innerHTML = cxHTML(de);
    try { restoreDrafts(); } catch (e) {}
    Object.keys(senhas).forEach(function (n) { var i = cx.querySelector('input[type=password][name="' + n + '"]'); if (i) i.value = senhas[n]; });
    var lp = cx.querySelector('[name=lphone]'), fp = cx.querySelector('[name=phone]');
    if (lp && !lp.value && fp && fp.value) lp.value = fp.value;
    cxRev();
    corpo = cx.querySelector('.kl-cx-corpo');
    if (corpo && rol) corpo.scrollTop = rol;
    var de2 = null;
    if (chave) { try { de2 = cx.querySelector(chave); if (de2) de2.focus({ preventScroll: true }); } catch (e) {} }
    if (de !== alvo) {
      if (RM) cxTrilha(alvo);
      else setTimeout(function () { requestAnimationFrame(function () { cxTrilha(alvo); }); }, atraso || 30);
    }
    /* toque 3D no cartão que acabou de ser escolhido */
    if (de2 && de2.classList.contains('kl-cx-op') && /choose-/.test(chave)) {
      cxAnimar(de2, [{ transform: 'perspective(600px) translateZ(-22px) rotateX(8deg)' }, { transform: 'perspective(600px) translateZ(6px) rotateX(-2deg)', offset: 0.55 }, { transform: 'none' }],
        { duration: 460, easing: 'cubic-bezier(.3,.7,.3,1)' });
      var anel = de2.querySelector('.kl-cx-anel');
      cxAnimar(anel, [{ transform: 'scale(.7) rotateY(180deg)', boxShadow: '0 0 0 rgba(255,160,40,0)' }, { transform: 'scale(1.12) rotateY(360deg)', boxShadow: '0 0 22px rgba(255,160,40,.95)', offset: 0.6 }, { transform: 'none' }],
        { duration: 560, easing: 'cubic-bezier(.3,.7,.3,1)' });
    }
  }
  /* troca de passo girando como um cubo em 3D */
  function cxIr(p, dir) {
    var et0 = cx.querySelector('.kl-cx-etapas'), velha = cx.querySelector('.kl-cx-etapa:not([hidden])');
    var w = et0 ? et0.clientWidth : 0, clone = null;
    if (velha && !RM && velha.animate) {
      clone = velha.cloneNode(true);
      clone.classList.add('velha');
      clone.removeAttribute('data-e');
      clone.setAttribute('aria-hidden', 'true');
      clone.inert = true;
      clone.querySelectorAll('[name],[id],[data-kc],[data-action]').forEach(function (e) { ['name', 'id', 'data-kc', 'data-action'].forEach(function (a) { e.removeAttribute(a); }); });
    }
    cxStep = p;
    cxFill();
    if (!clone) return;
    var et = cx.querySelector('.kl-cx-etapas'), nova = cx.querySelector('.kl-cx-etapa:not([hidden])');
    if (!et || !nova) return;
    et.appendChild(clone);
    et.classList.add('cubo');
    var h = Math.max(110, (w || et.clientWidth) / 2), s = dir > 0 ? 1 : -1;
    var T = function (a) { return 'translateZ(-' + h + 'px) rotateY(' + a + 'deg) translateZ(' + h + 'px)'; };
    var tempo = { duration: 700, easing: 'cubic-bezier(.5,.05,.2,1)' };
    cxAnimar(clone, [{ transform: T(0), opacity: 1, filter: 'brightness(1)' }, { transform: T(-90 * s), opacity: 0.3, filter: 'brightness(.35)' }],
      { duration: tempo.duration, easing: tempo.easing, fill: 'forwards' });
    var a = cxAnimar(nova, [{ transform: T(90 * s), opacity: 0.3, filter: 'brightness(.35)' }, { transform: T(0), opacity: 1, filter: 'brightness(1)' }], tempo);
    var feito = false;
    var fim = function () { if (feito) return; feito = true; if (clone.parentNode) clone.remove(); et.classList.remove('cubo'); };
    if (a) { a.onfinish = fim; a.oncancel = fim; }
    setTimeout(fim, 950);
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
      var et = f.querySelector('.kl-cx-etapa[data-k="dados"]');
      if (et) et.querySelectorAll('input').forEach(function (i) { if (!ruim && !i.checkValidity()) ruim = i; });
      return ruim;
    };
    var ruim = achar();
    if (!ruim) return true;
    var iD = cxIdx('dados'), jaLa = cxStep === iD;
    if (!jaLa) { cxIr(iD, iD > cxStep ? 1 : -1); ruim = achar(); }
    if (ruim) { try { ruim.focus({ preventScroll: true }); } catch (e) {} setTimeout(function () { if (ruim.isConnected) ruim.reportValidity(); }, jaLa ? 0 : 720); }
    return false;
  }
  function cxPasso(p) {
    var N = cxN();
    p = Math.max(1, Math.min(N, p));
    if (p === cxStep || cxContaBusy) return;
    if (p > cxIdx('dados') && !cxDadosOk()) return;
    var iC = cxIdx('conta');
    if (iC && !cliente() && p > iC) {              /* sem conta: cria ou entra antes de confirmar */
      if (cxStep === iC) { cxCriarConta(); return; }
      p = iC;
    }
    cxIr(p, p > cxStep ? 1 : -1);
    var b = cx.querySelector('.kl-cx-etapa:not([hidden]) input, .kl-cx-nav .seg, .kl-cx-nav .fim');
    if (b && !estreito()) { try { b.focus({ preventScroll: true }); } catch (e) {} }
    var corpo = cx.querySelector('.kl-cx-corpo');
    if (corpo && cx.classList.contains('cheio')) corpo.scrollTop = 0;
  }
  function hojeISO() { try { return diaCuiaba(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function cxMarca(el, msg) { if (!el) return false; el.setCustomValidity(msg); try { el.focus({ preventScroll: true }); } catch (e) {} el.reportValidity(); el.addEventListener('input', function lim() { el.setCustomValidity(''); el.removeEventListener('input', lim); }); return false; }
  function cxCriarConta() {
    var f = cx.querySelector('form');
    if (!f || cxContaBusy) return;
    var el = function (n) { return f.elements[n]; }, g = function (n) { var e = el(n); return e && e.value ? String(e.value).trim() : ''; };
    var dig = function (v) { return String(v || '').replace(/\D/g, ''); };
    var dados, tipo;
    if (cxContaModo === 'entrar') {
      if (dig(g('lphone')).length < 10) return cxMarca(el('lphone'), 'Informe o WhatsApp com DDD.');
      if (!g('lpass')) return cxMarca(el('lpass'), 'Informe a senha.');
      tipo = 'custLoginForm';
      dados = { phone: g('lphone'), pass: g('lpass') };
    } else {
      var doc = dig(g('doc')), okDoc = false;
      try { okDoc = validCPF(doc) || validCNPJ(doc); } catch (e) { okDoc = doc.length === 11 || doc.length === 14; }
      if (!okDoc) return cxMarca(el('doc'), 'CPF ou CNPJ inválido.');
      var idade = 99; try { idade = ageOf(g('birth')); } catch (e) {}
      if (!g('birth')) return cxMarca(el('birth'), 'Informe a data de nascimento.');
      if (idade < 18) return cxMarca(el('birth'), 'O cadastro é permitido somente para maiores de 18 anos.');
      if (g('pass').length < 6) return cxMarca(el('pass'), 'A senha precisa ter pelo menos 6 caracteres.');
      if (g('pass') !== g('pass2')) return cxMarca(el('pass2'), 'As senhas não conferem.');
      if (!el('lgpd') || !el('lgpd').checked) return cxMarca(el('lgpd'), 'Autorize o uso dos dados para continuar.');
      tipo = 'custSignupForm';
      dados = { name: g('name'), doc: doc, birth: g('birth'), phone: g('phone'), street: g('street'), number: g('number'), neighborhood: g('neighborhood'),
        reference: g('reference'), pass: g('pass'), pass2: g('pass2'), lgpd: 'on' };
    }
    /* manda pelo formulário oficial de cadastro/entrada do site (mesmas regras e mesmo banco) */
    var hf = document.createElement('form');
    hf.id = tipo; hf.hidden = true; hf.setAttribute('aria-hidden', 'true'); hf.noValidate = true;
    Object.keys(dados).forEach(function (k) {
      var i = document.createElement('input');
      if (k === 'lgpd') { i.type = 'checkbox'; i.checked = true; i.value = 'on'; } else { i.type = 'hidden'; i.value = dados[k]; }
      i.name = k; hf.appendChild(i);
    });
    var sb = document.createElement('button'); sb.type = 'submit'; hf.appendChild(sb);
    document.body.appendChild(hf);
    var btn = cx.querySelector('.kl-cx-nav .seg'), rot = btn && btn.textContent;
    if (btn) { btn.disabled = true; btn.textContent = tipo === 'custLoginForm' ? 'Entrando…' : 'Criando sua conta…'; }
    cxContaBusy = true; cxIndoConta = true; cxContaFeita = true;   /* mantém o passo "Sua conta" na trilha depois de entrar */
    var t0 = Date.now();
    try { if (hf.requestSubmit) hf.requestSubmit(); else sb.click(); } catch (e) { sb.click(); }
    var tm = setInterval(function () {
      var ok = !!cliente(), acabou = Date.now() - t0 > 500 && !sb.disabled, demorou = Date.now() - t0 > 30000;
      if (!ok && !acabou && !demorou) return;
      clearInterval(tm);
      cxContaBusy = false; cxIndoConta = false;
      if (hf.parentNode) hf.remove();
      if (ok) {
        cxContaFeita = true;
        if (!cxOpen) return;
        cxFill();
        cxIr(cxIdx('confirmar'), 1);
      } else {
        if (demorou) avisar('Não deu para falar com o cadastro agora. Tente de novo em instantes.', true);
        var b2 = cx.querySelector('.kl-cx-nav .seg');
        if (b2) { b2.disabled = false; b2.textContent = rot || 'Continuar ›'; }
      }
    }, 150);
  }
  function cxEnviar(btn) {
    var f = cx.querySelector('form');
    if (!f || pausada()) { avisar('🔴 Estamos fechados agora, voltamos já! Os pedidos pelo site estão pausados. Chame a K10 no WhatsApp.', true); return; }
    if (!cxDadosOk()) return;
    if (!cliente()) { cxPasso(cxIdx('conta') || cxStep); return; }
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
    if (a === 'cmodo') { var v = b.getAttribute('data-v'); if (v !== cxContaModo) { cxContaModo = v; cxFill(); var i1 = cx.querySelector('.kl-cx-etapa:not([hidden]) input'); if (i1 && !estreito()) i1.focus({ preventScroll: true }); } return; }
    if (a === 'enviar') cxEnviar(b);
  }
  function cxKey(ev) {
    if (ev.key !== 'Enter' || !ev.target || ev.target.tagName !== 'INPUT' || ev.target.type === 'checkbox') return;
    ev.preventDefault();   /* Enter não envia o formulário escondido: vai para o próximo passo */
    if (cxStep < cxN()) cxPasso(cxStep + 1);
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
    if (!jaAberto) { cxLimpaAnim(); cxVisto = 1; cxAtraso = 1150; }   /* ao abrir, a trilha de LED corre do 1 até o passo guardado */
    cxFill();
    cx.hidden = false;
    sec.classList.add('cx-on', 'usou');
    if (estreito() && viewEl && viewEl.scrollLeft) { try { viewEl.scrollTo({ left: 0, behavior: RM ? 'auto' : 'smooth' }); } catch (e) { viewEl.scrollLeft = 0; } }
    var r = sec.getBoundingClientRect();
    if (r.top < 60 || r.bottom > window.innerHeight) { try { sec.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }); } catch (e) {} }
    if (jaAberto) return;
    /* animação 3D: luz passa nas portas, o painel desce girando, o LED acende piscando e o conteúdo entra em cascata */
    var box = cx.querySelector('.kl-cx-box'), luz = cx.querySelector('.kl-cx-luz'), aura = cx.querySelector('.kl-cx-aura'), led = cx.querySelector('.kl-cx-led');
    cxAnimar(luz, [{ transform: 'translateX(-60%) skewX(-16deg)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'translateX(220%) skewX(-16deg)', opacity: 0 }],
      { duration: 760, easing: 'cubic-bezier(.4,0,.2,1)' });
    cxAnimar(box, [
      { transform: 'rotateX(-96deg)', opacity: 0 },
      { transform: 'rotateX(-62deg)', opacity: 1, offset: 0.2 },
      { transform: 'rotateX(7deg)', offset: 0.68 },
      { transform: 'rotateX(-2.5deg)', offset: 0.85 },
      { transform: 'rotateX(0deg)', opacity: 1 }
    ], { duration: 980, delay: 140, easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'backwards' });
    cxAnimar(aura, [{ opacity: 0 }, { opacity: 0, offset: 0.42 }, { opacity: 0.95, offset: 0.48 }, { opacity: 0.1, offset: 0.54 }, { opacity: 1, offset: 0.62 }, { opacity: 0.35, offset: 0.68 }, { opacity: 1 }],
      { duration: 1400, delay: 140, fill: 'backwards' });
    cxAnimar(led, [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(0)', opacity: 0, offset: 0.38 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.72 }, { opacity: 0.3, offset: 0.8 }, { opacity: 1 }],
      { duration: 1400, delay: 140, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'backwards' });
    cx.querySelectorAll('.kl-cx-marca, .kl-cx-trilha, .kl-cx-px, .kl-cx-x, .kl-cx-pausa, .kl-cx-etapa:not([hidden]) > *, .kl-cx-nav, .kl-cx-res, .kl-cx-mais').forEach(function (el, i) {
      cxAnimar(el, [{ opacity: 0, transform: 'perspective(700px) translateY(10px) rotateX(-32deg)' }, { opacity: 1, transform: 'none' }],
        { duration: 500, delay: 760 + i * 55, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
    /* sem barra de rolagem aparecendo enquanto o conteúdo entra */
    var ets = cx.querySelector('.kl-cx-etapas');
    if (ets) { ets.classList.add('cubo'); setTimeout(function () { if (ets.isConnected) ets.classList.remove('cubo'); }, 1900); }
  }
  function cxReset() {
    if (!cx) return;
    cxLimpaAnim();
    cxOpen = false;
    cx.hidden = true;
    cx.innerHTML = '';
    cxVisto = 0;
    cxContaFeita = false;
    if (sec) sec.classList.remove('cx-on');
  }
  function fecharCaixa() {
    if (!cx || !cxOpen) return;
    cxOpen = false;
    var box = cx.querySelector('.kl-cx-box'), aura = cx.querySelector('.kl-cx-aura'), led = cx.querySelector('.kl-cx-led');
    var fim = function () { cxLimpaAnim(); if (!cxOpen) { cx.hidden = true; piscarProdutos(); } };
    sec.classList.remove('cx-on');
    if (RM || !box || !box.animate) { fim(); return; }
    cx.querySelectorAll('.kl-cx-top, .kl-cx-corpo').forEach(function (el) {
      cxAnimar(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
    });
    [aura, led].forEach(function (el) {
      cxAnimar(el, [{ opacity: 1 }, { opacity: 0.15, offset: 0.25 }, { opacity: 0.9, offset: 0.4 }, { opacity: 0 }], { duration: 420, fill: 'forwards' });
    });
    var a = cxAnimar(box, [{ transform: 'rotateX(0deg)', opacity: 1 }, { transform: 'rotateX(6deg)', opacity: 1, offset: 0.18 }, { transform: 'rotateX(-96deg)', opacity: 0.85, offset: 0.92 }, { transform: 'rotateX(-96deg)', opacity: 0 }],
      { duration: 760, delay: 120, easing: 'cubic-bezier(.55,0,.7,.4)', fill: 'forwards' });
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
    if (sec && sec.classList.contains('virado') && mini) { alvo = mini; t = mini.getBoundingClientRect(); }
    else if (estreito() && mini && viewEl) {   /* no celular o carrinho pode estar fora da tela: vai para o botão do canto */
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


  /* ---------- câmera 3D (14/12/2026): no computador, ao rolar a página a loja fica parada na tela e a câmera
     vira para a parede da direita (tabacaria, balas, chicletes). Passar o mouse mostra o produto; 1 clique põe no
     carrinho. No celular (15/12/2026) a rolagem também anda pela loja: primeiro passa pela parede da frente da esquerda
     para a direita, depois a câmera vira no canto para a parede da direita e passa por ela; arrastar para o lado e as
     setas fazem o mesmo caminho. Com "reduzir movimento" do sistema, o celular volta ao arrastar com as paredes lado a lado. ---------- */
  var GIRO = 0.9, ANG_MAX = 90, k3d = false, rafCam = 0, ultimoAng = -1, roCam = null, celOn = false, CEL = null, ultimoCel = '', celArrOk = false, celW = 0;
  function pode3d() {
    try { return !RM && CSS.supports('transform-style', 'preserve-3d') && CSS.supports('clip-path', 'inset(0px 0px 0px 1px)'); }
    catch (e) { return false; }
  }
  function giroPx() { if (celOn && CEL) return cxOpen ? 0 : CEL.tot; return Math.round(Math.max(420, window.innerHeight * GIRO)); }
  function camEls() { return { cam: wrap.querySelector('.kl-cam'), fr: wrap.querySelector('.kl-frente'), dr: wrap.querySelector('.kl-dir'), tr: wrap.querySelector('.kl-trilho'),
    pi: wrap.querySelector('.kl-piso'), te: wrap.querySelector('.kl-teto') }; }
  /* recorta um quadrado (lado 2d, centro 0,0) pelo semiplano a·u + b·v > n e devolve o polygon() em px do canto */
  function corte(d, a, b, n) {
    var q = [[-d, -d], [d, -d], [d, d], [-d, d]], out = [];
    for (var i = 0; i < 4; i++) {
      var p = q[i], r = q[(i + 1) % 4], fp = a * p[0] + b * p[1] - n, fr = a * r[0] + b * r[1] - n;
      if (fp > 0) out.push(p);
      if ((fp > 0) !== (fr > 0)) { var t = fp / (fp - fr); out.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t]); }
    }
    if (out.length < 3) return null;
    return 'polygon(' + out.map(function (p) { return (p[0] + d).toFixed(1) + 'px ' + (p[1] + d).toFixed(1) + 'px'; }).join(',') + ')';
  }
  function limpaCam() {
    var e = camEls();
    [e.cam, e.fr, e.dr, e.pi, e.te].forEach(function (x) { if (x) { x.style.transform = ''; x.style.clipPath = ''; x.style.visibility = ''; } });
    [e.fr, e.dr].forEach(function (x) { if (x) { x.style.left = ''; x.style.transformOrigin = ''; } });
    if (e.tr) e.tr.style.height = '';
    sec.classList.remove('plano', 'virando', 'virado', 'fim3d');
    ultimoAng = -1; ultimoCel = '';
  }
  function camLiga() {
    if (!wrap || !sec || !viewEl) return;
    var on = pode3d(), cel = on && estreito();
    if (on !== k3d || cel !== celOn) { if (celOn && !cel) { sec.style.removeProperty('--kh'); celW = 0; } limpaCam(); k3d = on; celOn = cel; sec.classList.toggle('k3d', on); dica(); setas(); }
    if (!on) return;
    var hd = document.querySelector('header.top'), topo = 0;
    if (hd) { var cs = getComputedStyle(hd); if (cs.position === 'sticky' || cs.position === 'fixed') topo = hd.offsetHeight; }
    sec.style.setProperty('--kl-top', Math.round(topo + 8) + 'px');
    sec.style.setProperty('--kp', Math.round(viewEl.clientWidth / 2) + 'px');
    sec.style.setProperty('--kw', Math.round(viewEl.clientWidth) + 'px');
    sec.style.setProperty('--kh2', Math.round(viewEl.clientHeight / 2) + 'px');
    if (celOn) {
      if (window.innerWidth !== celW) {
        celW = window.innerWidth;
        var kh = Math.round(Math.min(window.innerHeight * 0.7, 540, window.innerHeight - topo - 16));
        if (kh >= 240) sec.style.setProperty('--kh', kh + 'px'); else sec.style.removeProperty('--kh');
        sec.style.setProperty('--kh2', Math.round(viewEl.clientHeight / 2) + 'px');
      }
      celMede(); celArrasto();
    }
    camEls().tr.style.height = Math.round(sec.offsetHeight + giroPx()) + 'px';
    if (!roCam && window.ResizeObserver) { roCam = new ResizeObserver(function () { camLiga(); }); roCam.observe(sec); }
    ultimoAng = -1; camFrame();
  }
  function progresso() {
    var tr = camEls().tr, g = giroPx(); if (!tr || g <= 0) return 0;
    var topo = parseFloat(sec.style.getPropertyValue('--kl-top')) || 0;
    return Math.max(0, Math.min(1, (topo - tr.getBoundingClientRect().top) / g));
  }
  function suave(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function camFrame() {
    rafCam = 0;
    if (!k3d || !wrap || !wrap.isConnected) return;
    if (celOn) return camFrameCel();
    var ang = cxOpen ? 0 : ANG_MAX * suave(progresso());
    if (Math.abs(ang - ultimoAng) < 0.03) return;
    var antes = ultimoAng; ultimoAng = ang;
    var e = camEls(), W = viewEl.clientWidth, d = W / 2, n = 4;
    sec.classList.toggle('plano', ang < 0.05);
    sec.classList.toggle('virando', ang >= 0.05 && ang < 62);
    sec.classList.toggle('virado', ang >= 62);
    if (ang < 0.05) { e.cam.style.transform = ''; e.fr.style.clipPath = ''; e.fr.style.visibility = ''; e.dr.style.clipPath = ''; return; }
    if (antes >= 0 && Math.abs(ang - antes) > 0.4) hideTip();
    if (panelOpen && ang > 5 && ang < 62) closePanel();
    /* câmera parada de frente para a parede da direita: desenha sem 3D (imagem nítida) */
    var fim = ang > 89.95;
    sec.classList.toggle('fim3d', fim);
    if (fim) { e.cam.style.transform = 'none'; e.dr.style.transform = 'none'; e.dr.style.clipPath = ''; e.dr.style.visibility = ''; e.fr.style.visibility = 'hidden';
      if (e.pi) e.pi.style.visibility = 'hidden'; if (e.te) e.te.style.visibility = 'hidden'; return; }
    e.dr.style.transform = '';
    var t = ang * Math.PI / 180, si = Math.sin(t), co = Math.cos(t);
    e.cam.style.transform = 'translateZ(' + d.toFixed(1) + 'px) rotateY(' + ang.toFixed(3) + 'deg)';
    /* o que fica atrás da câmera é cortado (senão o navegador desenha esticado) */
    var xlim = (n - d * co) / si;                                  /* parede da frente: aparece onde x > xlim */
    var cl = Math.max(0, Math.min(W, xlim + W / 2));
    e.fr.style.clipPath = cl > 0.5 ? 'inset(0px 0px 0px ' + cl.toFixed(1) + 'px)' : '';
    e.fr.style.visibility = cl >= W - 1 ? 'hidden' : '';
    var cr = co > 1e-4 ? Math.max(0, Math.min(W, W / 2 - (d * si - n) / co)) : 0;   /* parede da direita: aparece onde u < (d·sen − n)/cos */
    e.dr.style.clipPath = cr > 0.5 ? 'inset(0px ' + cr.toFixed(1) + 'px 0px 0px)' : '';
    e.dr.style.visibility = cr >= W - 1 ? 'hidden' : '';
    /* chão e teto entre as paredes: só a parte na frente da câmera */
    var cp = corte(d, si, -co, n), ct = corte(d, si, co, n);
    if (e.pi) { e.pi.style.clipPath = cp || ''; e.pi.style.visibility = cp ? '' : 'hidden'; }
    if (e.te) { e.te.style.clipPath = ct || ''; e.te.style.visibility = ct ? '' : 'hidden'; }
  }

  /* ---- celular: a parede (2× a altura) é mais larga que a tela; o "cubo" da virada tem o lado da largura da tela,
     no canto entre as duas paredes (a parte da direita da parede da frente e a parte da esquerda da parede nova) ---- */
  function dica() {
    var h = wrap && wrap.querySelector('.kl-hint'); if (!h) return;
    h.textContent = celOn ? '👆 Toque no produto · role para andar pela loja' :
      (estreito() ? (RM ? '👆 Toque no produto · arraste para ver a loja' : '👆 Toque no produto · role para andar na loja') : '🖱️ Passe o mouse nos produtos · clique para pôr no carrinho');
  }
  function celMede() {
    var e = camEls(), Vw = viewEl.clientWidth, Sw = e.fr.offsetWidth || Vw * 2;
    var pan = Math.round(Math.max(0, Sw - Vw) * 0.8), vira = 380;   /* px de rolagem: andar 1,25 px por px rolado; virar em 380 px */
    CEL = { Vw: Vw, Sw: Sw, pan: pan, vira: vira, tot: pan * 2 + vira };
    e.fr.style.transformOrigin = (Sw - Vw / 2).toFixed(1) + 'px 50%';
    e.dr.style.transformOrigin = (Vw / 2).toFixed(1) + 'px 50%';
    ultimoCel = '';
  }
  function celParadas() { var t = CEL.tot || 1; return [0, CEL.pan / t, (CEL.pan + CEL.vira) / t, 1]; }
  function camFrameCel() {
    if (!CEL) return;
    var e = camEls(), C = CEL, p = cxOpen ? 0 : progresso(), st = celParadas(), a1 = st[1], a2 = st[2], ang = 0, x = 0, x2 = -1;
    if (p <= a1) x = a1 > 0 ? (C.Sw - C.Vw) * p / a1 : 0;
    else if (p < a2) { x = C.Sw - C.Vw; ang = ANG_MAX * suave((p - a1) / (a2 - a1)); if (ang > 89.95) { ang = ANG_MAX; x2 = 0; } }
    else { ang = ANG_MAX; x2 = a2 < 1 ? (C.Sw - C.Vw) * (p - a2) / (1 - a2) : 0; }
    var chave = ang.toFixed(2) + '|' + Math.round(x) + '|' + Math.round(x2);
    if (chave === ultimoCel) return;
    var antes = ultimoAng; ultimoCel = chave; ultimoAng = ang;
    if (p > 0.02) sec.classList.add('usou');
    setas();
    sec.classList.toggle('plano', ang < 0.05);
    sec.classList.toggle('virando', ang >= 0.05 && ang < 62);
    sec.classList.toggle('virado', ang >= 62);
    if (antes >= 0 && Math.abs(ang - antes) > 0.4) hideTip();
    var fim = x2 >= 0;
    sec.classList.toggle('fim3d', fim);
    if (ang < 0.05) {                                   /* andando pela parede da frente (sem 3D: nítido) */
      e.cam.style.transform = ''; e.fr.style.clipPath = ''; e.fr.style.visibility = ''; e.dr.style.clipPath = ''; e.dr.style.transform = '';
      e.fr.style.left = -Math.round(x) + 'px'; e.dr.style.left = '0px';
      return;
    }
    if (fim) {                                          /* andando pela parede da direita (sem 3D: nítido) */
      e.cam.style.transform = 'none'; e.dr.style.transform = 'none'; e.dr.style.clipPath = ''; e.dr.style.visibility = ''; e.fr.style.visibility = 'hidden';
      e.dr.style.left = -Math.round(x2) + 'px';
      if (e.pi) e.pi.style.visibility = 'hidden'; if (e.te) e.te.style.visibility = 'hidden';
      return;
    }
    e.dr.style.transform = ''; e.dr.style.left = '0px'; e.fr.style.left = (C.Vw - C.Sw) + 'px';
    var W = C.Vw, d = W / 2, n = 4, t = ang * Math.PI / 180, si = Math.sin(t), co = Math.cos(t);
    e.cam.style.transform = 'translateZ(' + d.toFixed(1) + 'px) rotateY(' + ang.toFixed(3) + 'deg)';
    var xlim = (n - d * co) / si;
    var cl = Math.max(0, Math.min(C.Sw, C.Sw - W / 2 + xlim));
    e.fr.style.clipPath = cl > 0.5 ? 'inset(0px 0px 0px ' + cl.toFixed(1) + 'px)' : '';
    e.fr.style.visibility = cl >= C.Sw - 1 ? 'hidden' : '';
    var cr = co > 1e-4 ? Math.max(0, Math.min(C.Sw, C.Sw - W / 2 - (d * si - n) / co)) : 0;
    e.dr.style.clipPath = cr > 0.5 ? 'inset(0px ' + cr.toFixed(1) + 'px 0px 0px)' : '';
    e.dr.style.visibility = cr >= C.Sw - 1 ? 'hidden' : '';
    var cp = corte(d, si, -co, n), ct = corte(d, si, co, n);
    if (e.pi) { e.pi.style.clipPath = cp || ''; e.pi.style.visibility = cp ? '' : 'hidden'; }
    if (e.te) { e.te.style.clipPath = ct || ''; e.te.style.visibility = ct ? '' : 'hidden'; }
  }
  function celLimites() {
    var tr = camEls().tr, topo = parseFloat(sec.style.getPropertyValue('--kl-top')) || 0;
    var y0 = window.scrollY + tr.getBoundingClientRect().top - topo; return [y0, y0 + giroPx()];
  }
  function celRola(dy) {
    var l = celLimites(), y = Math.max(l[0], Math.min(l[1], window.scrollY + dy));
    if (Math.abs(y - window.scrollY) >= 0.5) {   /* o site usa rolagem suave no html: aqui tem que ser na hora, senão o arrasto atrasa */
      var de = document.documentElement, sb = de.style.scrollBehavior; de.style.scrollBehavior = 'auto';
      try { window.scrollTo({ top: y, left: window.scrollX, behavior: 'instant' }); } catch (e) { window.scrollTo(window.scrollX, y); }
      de.style.scrollBehavior = sb;
    }
    return y > l[0] + 0.5 && y < l[1] - 0.5;
  }
  function celSeta(dir) {
    if (!CEL) return;
    var st = celParadas(), p = progresso(), alvo = null, i;
    if (dir > 0) { for (i = 0; i < st.length; i++) if (st[i] > p + 0.01) { alvo = st[i]; break; } }
    else { for (i = st.length - 1; i >= 0; i--) if (st[i] < p - 0.01) { alvo = st[i]; break; } }
    if (alvo === null) return;
    sec.classList.add('usou'); hideTip();
    var l = celLimites();
    try { window.scrollTo({ top: Math.round(l[0] + alvo * giroPx()), behavior: RM ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, Math.round(l[0] + alvo * giroPx())); }
  }
  /* arrastar para o lado com o dedo = andar pela loja (move a rolagem da página, com embalo no fim) */
  function celArrasto() {
    if (celArrOk) return; celArrOk = true;
    var arr = null, solto = 0, emb = 0, K = 0.8;
    viewEl.addEventListener('pointerdown', function (ev) {
      if (!k3d || !celOn || cxOpen || ev.pointerType === 'mouse') return;
      if (emb) { cancelAnimationFrame(emb); emb = 0; }
      arr = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, lx: ev.clientX, h: null, v: 0, t: performance.now() };
    }, { passive: true });
    viewEl.addEventListener('pointermove', function (ev) {
      if (!arr || ev.pointerId !== arr.id) return;
      if (arr.h === null) {
        var dx = ev.clientX - arr.x, dy = ev.clientY - arr.y;
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) <= Math.abs(dy)) { arr = null; return; }
        arr.h = true; arr.lx = ev.clientX; hideTip(); sec.classList.add('usou'); return;
      }
      var ddx = ev.clientX - arr.lx, now = performance.now(), dt = Math.max(1, now - arr.t);
      arr.v = 0.7 * arr.v + 0.3 * (ddx / dt); arr.lx = ev.clientX; arr.t = now;
      celRola(-ddx * K);
    }, { passive: true });
    function solta(ev) {
      if (!arr || (ev && ev.pointerId !== arr.id)) return;
      var foi = arr.h, v = arr.v, parado = performance.now() - arr.t > 90; arr = null;
      if (!foi) return;
      solto = Date.now();
      if (RM || parado) return;
      var vel = -v * K * 16;
      (function passo() { if (Math.abs(vel) < 0.4) { emb = 0; return; } if (!celRola(vel)) { emb = 0; return; } vel *= 0.94; emb = requestAnimationFrame(passo); })();
    }
    viewEl.addEventListener('pointerup', solta);
    viewEl.addEventListener('pointercancel', solta);
    viewEl.addEventListener('click', function (ev) { if (Date.now() - solto < 400) { ev.preventDefault(); ev.stopPropagation(); } }, true);
  }
  function camAgenda() { if (k3d && !rafCam) rafCam = requestAnimationFrame(camFrame); }
  window.addEventListener('scroll', camAgenda, { passive: true });
  window.addEventListener('resize', function () { camLiga(); });
  if (NARROW.addEventListener) NARROW.addEventListener('change', function () { camLiga(); });
  /* com o caixa aberto a câmera volta para a frente (o caixa fica nas portas das geladeiras) */
  var _abrirCx = abrirCaixa, _fecharCx = fecharCaixa;
  abrirCaixa = function () {
    if (k3d && progresso() > 0) { var tr = camEls().tr, topo = parseFloat(sec.style.getPropertyValue('--kl-top')) || 0;
      window.scrollTo({ top: window.scrollY + tr.getBoundingClientRect().top - topo, behavior: 'auto' }); }
    var r = _abrirCx.apply(this, arguments); ultimoAng = -1; ultimoCel = ''; if (celOn) camLiga(); camAgenda(); return r;
  };
  fecharCaixa = function () { var r = _fecharCx.apply(this, arguments); ultimoAng = -1; ultimoCel = ''; if (celOn) camLiga(); camAgenda(); return r; };

  /* ---------- celular (15/12/2026): ao rolar a página para baixo a loja fica parada na tela e anda de lado
     (geladeiras → parede da direita) até o fim da parede; só depois sobe o "Compre fácil aqui" e o resto do site.
     Rolar para cima volta. Arrastar de lado continua funcionando. Com "reduzir movimento" do sistema: só arrastar. ---------- */
  var lado = false, rafLado = 0, ladoUlt = -1, ladoW = 0;
  function podeLado() { return !!(viewEl && estreito() && !RM && !k3d); }
  function ladoMax() { return viewEl ? Math.max(0, viewEl.scrollWidth - viewEl.clientWidth) : 0; }
  function ladoTopo() { return parseFloat(sec.style.getPropertyValue('--kl-top')) || 0; }
  function ladoLiga() {
    if (!wrap || !sec || !viewEl) return;
    var tr = wrap.querySelector('.kl-trilho'), on = podeLado();
    if (on !== lado) {
      lado = on; sec.classList.toggle('klado', on);
      if (!on) { if (tr) tr.style.height = ''; sec.style.removeProperty('--kh'); ladoW = 0; }
    }
    if (!on || !tr) return;
    var hd = document.querySelector('header.top'), topo = 0;
    if (hd) { var cs = getComputedStyle(hd); if (cs.position === 'sticky' || cs.position === 'fixed') topo = hd.offsetHeight; }
    sec.style.setProperty('--kl-top', Math.round(topo + 6) + 'px');
    /* a loja inteira cabe na tela enquanto anda de lado (só recalcula quando a largura muda, p/ não pular com a barra do navegador) */
    if (window.innerWidth !== ladoW) {
      ladoW = window.innerWidth;
      var kh = Math.round(Math.min(window.innerHeight * 0.7, 540, window.innerHeight - topo - 16));
      if (kh >= 240) sec.style.setProperty('--kh', kh + 'px'); else sec.style.removeProperty('--kh');
    }
    tr.style.height = cxOpen ? '' : Math.round(sec.offsetHeight + ladoMax()) + 'px';
    ladoUlt = -1; ladoFrame();
  }
  function ladoFrame() {
    rafLado = 0;
    if (!lado || cxOpen || !wrap.isConnected) return;
    var tr = wrap.querySelector('.kl-trilho'), max = ladoMax();
    if (!tr || !max) return;
    var p = Math.max(0, Math.min(1, (ladoTopo() - tr.getBoundingClientRect().top) / max));
    if (Math.abs(p - ladoUlt) < 0.0005) return;
    ladoUlt = p;
    viewEl.scrollLeft = Math.round(p * max);
  }
  window.addEventListener('scroll', function () { if (lado && !rafLado) rafLado = requestAnimationFrame(ladoFrame); }, { passive: true });
  var _camLiga = camLiga;
  camLiga = function () { var r = _camLiga.apply(this, arguments); ladoLiga(); return r; };
  /* caixa aberto no celular: a página volta para o começo da loja e a rolagem de lado pausa */
  var _abrirCx2 = abrirCaixa, _fecharCx2 = fecharCaixa;
  abrirCaixa = function () {
    if (lado) { var tr = wrap.querySelector('.kl-trilho'), y = tr ? tr.getBoundingClientRect().top - ladoTopo() : 0;
      if (y < 0) window.scrollTo({ top: window.scrollY + y, behavior: 'auto' }); }
    var r = _abrirCx2.apply(this, arguments); ladoLiga(); return r;
  };
  fecharCaixa = function () { var r = _fecharCx2.apply(this, arguments); ladoLiga(); return r; };

  /* ---------- tela de anúncios na porta (14/12/2026): uma tela de verdade presa na porta preta, acima do
     "Carrinho vazio", passando os MESMOS anúncios do site (banner das Caixinhas, Long neck, Refrigerantes,
     Energéticos e Drinks), com as etiquetas de preço de visor do app (adFrame). Um anúncio de cada categoria por vez;
     sem tabacaria/essência e sem 600 ml; anúncio de produto esgotado não entra. Clique abre o anúncio ampliado.
     Segunda tela, maior e na horizontal, na parede da estante (direita do armário): mesmos anúncios, começando
     em outro ponto da lista para as duas não mostrarem o mesmo anúncio ao mesmo tempo. ---------- */
  var TV_CATS = [
    { w: 'c-cx', nome: 'Caixinhas', luz: 'rgba(255,70,60,.7)' },
    { w: 'c-ln', nome: 'Long neck', luz: 'rgba(255,214,60,.7)' },
    { w: 'c-refri', nome: 'Refrigerantes', luz: 'rgba(255,60,60,.7)' },
    { w: 'c-ene', nome: 'Energéticos', luz: 'rgba(110,255,80,.6)' },
    { w: 'c-drk', nome: 'Drinks', luz: 'rgba(190,110,255,.65)' }
  ];
  var TV_MS = 5600, TELAS = [];
  var css2 = `
.kl-tv{position:absolute;z-index:3;left:71.27%;top:23.45%;width:9.01%;height:38.35%;padding:0;margin:0;border:0;background:none;cursor:zoom-in;
  -webkit-tap-highlight-color:transparent;display:block;--luz:rgba(255,214,40,.7)}
.kl-tv[hidden]{display:none}
.kl-tv-luz{position:absolute;left:-46%;right:-46%;top:-16%;bottom:-16%;border-radius:50%;pointer-events:none;
  background:radial-gradient(closest-side,var(--luz),transparent);opacity:.5;mix-blend-mode:screen;transition:background 1s}
.kl-tv-mon{position:absolute;inset:0;box-sizing:border-box;padding:4.2% 4.2% 9%;border-radius:5px;
  background:linear-gradient(160deg,#34353a,#111214 38%,#08080a);
  box-shadow:0 0 0 1px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.18),inset 0 -1px 0 rgba(255,255,255,.05),
    3px 7px 12px rgba(0,0,0,.6),1px 2px 3px rgba(0,0,0,.7)}
.kl-tv-mon::after{content:"";position:absolute;left:50%;bottom:3.2%;width:14%;height:1.6%;transform:translateX(-50%);border-radius:2px;
  background:linear-gradient(90deg,#3a3b40,#8a8b90,#3a3b40);opacity:.55}
.kl-tv-tela{position:relative;display:block;width:100%;height:100%;overflow:hidden;border-radius:1px;background:#000;container-type:size}
.kl-tv-s{position:absolute;inset:0;display:block;opacity:0;transition:opacity .7s ease;background:#000;overflow:hidden}
.kl-tv-s.on{opacity:1;z-index:1}
.kl-tv-g{position:absolute;left:0;top:0;display:flex;flex-direction:row;will-change:transform}
.kl-tv-g.col{flex-direction:column}
.kl-tv-g .adf{flex:0 0 auto!important;transition:none!important;margin:0!important}
.kl-tv-bar{position:absolute;left:0;right:0;bottom:0;height:.9cqh;background:rgba(255,255,255,.18);z-index:3;display:block}
.kl-tv-bar i{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);background:rgba(255,255,255,.85)}
.kl-tv.roda .kl-tv-bar i{animation:klTvBar var(--ms,5600ms) linear forwards}
.kl-tv.pausa .kl-tv-bar i{animation-play-state:paused}
@keyframes klTvBar{to{transform:scaleX(1)}}
.kl-tv-vidro{position:absolute;inset:0;z-index:4;pointer-events:none;display:block;
  background:linear-gradient(118deg,rgba(255,255,255,.14) 0,rgba(255,255,255,.04) 26%,transparent 27%,transparent 100%)}
/* tela larga na parede da estante (horizontal) */
.kl-tv.larga{left:75.4%;top:2.4%;width:18.5%;height:20.8%}
.kl-frio{position:absolute;left:73.5%;top:52%;width:21%;height:48%;overflow:hidden;pointer-events:none;z-index:1}
.kl-frio i{position:absolute;left:var(--x);top:0;width:52%;height:62%;border-radius:50%;opacity:0;background:radial-gradient(closest-side,rgba(240,250,255,.62),rgba(232,246,255,.26) 55%,rgba(232,246,255,0));animation:klFrio 5.5s linear var(--a) infinite;will-change:transform,opacity}
@keyframes klFrio{0%{transform:translate(0,-12%) scale(.55,.5);opacity:0}22%{opacity:.8}65%{opacity:.6}100%{transform:translate(var(--d),86%) scale(1.5,.62);opacity:0}}
@media (prefers-reduced-motion:reduce){.kl-frio{display:none}}
.kl-tv.larga .kl-tv-mon{padding:2.2% 2.2% 3.6%;border-radius:6px}
.kl-tv.larga .kl-tv-mon::after{bottom:1.2%;width:6%;height:1.2%}
.kl-tv.larga .kl-tv-luz{left:-22%;right:-22%;top:-30%;bottom:-30%;opacity:.42}
.kl-tv.larga .kl-tv-bar{height:1cqh}
@media (prefers-reduced-motion:reduce){.kl-tv-s{transition:none}.kl-tv.roda .kl-tv-bar i{animation:none}}
`;
  function tvAr(a) { var sz = null; try { sz = ADSZ[a.img]; } catch (e) {} sz = sz || [16, 9]; return sz[0] / sz[1]; }
  function tvTipo(a) { var ar = tvAr(a); return ar > 1.3 ? 'L' : ar < 0.8 ? 'P' : 'S'; }
  /* anúncios que entram (mesmos do site, sem tabacaria/essência, sem 600 ml, sem produto esgotado) */
  function tvAnuncios() {
    return TV_CATS.map(function (c) {
      var L = [];
      try { L = (ADS17[c.w] || []).map(function (a, i) { return { c: c, a: a, i: i }; }); } catch (e) { L = []; }
      return L.filter(function (o) {
        var a = o.a;
        if (!a || !a.img || /^ad-(ess|dunhill|kent|marlboro|rothmans|combo-narguile)/.test(a.img) || a.cat === 'Tabacaria') return false;
        if (/600/.test((a.alt || '') + ' ' + (a.q || '') + ' ' + a.img)) return false;
        try { if (typeof ADS !== 'undefined' && !ADS[a.img]) return false; } catch (e) { return false; }
        if (c.w === 'c-cx') return true;
        var p = null; try { p = adProd(a); } catch (e) {}
        return !p || (p.category !== 'Tabacaria' && ok(p));
      });
    });
  }
  /* cada tela recebe "grupos" que preenchem o quadro: porta (em pé) = 2 quadrados um em cima do outro,
     Mansão sozinho, deitados sozinhos (passam na horizontal); parede (deitada) = deitados sozinhos,
     2 quadrados lado a lado, 3 Mansão lado a lado. Uma volta = um grupo de cada categoria. */
  function tvEscolhe(larga) {
    var grupos = tvAnuncios().map(function (l) {
      var out = [], cur = null;
      l.forEach(function (o) {
        var tp = tvTipo(o.a), n = larga ? (tp === 'S' ? 2 : tp === 'P' ? 3 : 1) : (tp === 'S' ? 2 : 1);
        if (cur && cur.tp === tp && cur.itens.length < cur.n) cur.itens.push(o);
        else { cur = { c: o.c, tp: tp, n: n, itens: [o], col: !larga && tp === 'S' }; out.push(cur); }
      });
      return out;
    });
    var out = [], max = Math.max.apply(null, grupos.map(function (l) { return l.length; }).concat([0]));
    for (var r = 0; r < Math.max(max, 2); r++) {
      grupos.forEach(function (l, k) {
        if (!l.length) return;
        if (TV_CATS[k].w === 'c-cx') { if (r % 2 === 0) out.push(l[(r / 2) % l.length]); return; }
        if (r < l.length) out.push(l[r]);
      });
    }
    return out;
  }
  function tvSlideHTML(g) {
    return '<span class="kl-tv-s"><span class="kl-tv-g' + (g.col ? ' col' : '') + '">' + g.itens.map(function (o) {
      try { return adFrame(o.a); } catch (e) { var src = ''; try { src = ADS[o.a.img]; } catch (e2) {}
        return '<span class="adf" style="--ar:' + tvAr(o.a).toFixed(4) + '"><img src="' + e_(src) + '" alt=""></span>'; }
    }).join('') + '</span></span>';
  }
  function tvLiga() {
    if (!wrap) return;
    if (!document.getElementById('kl-tv-css')) { var st = document.createElement('style'); st.id = 'kl-tv-css'; st.textContent = css2; document.head.appendChild(st); }
    wrap.querySelectorAll('.kl-tv').forEach(function (el, n) {
      var lista = tvEscolhe(el.classList.contains('larga'));
      var sig = lista.map(function (g) { return g.itens.map(function (o) { var p = null; try { p = adProd(o.a); } catch (e) {} return o.a.img + (p ? ':' + preco(p) + ':' + (ok(p) ? 1 : 0) : ''); }).join('+'); }).join('|');
      var t = null;
      TELAS.forEach(function (x) { if (x.el === el) t = x; });
      if (!t) { t = tvNova(el, n); TELAS.push(t); }
      if (sig === t.sig) return;
      t.sig = sig; t.lista = lista;
      if (!lista.length) { el.hidden = true; return; }
      if (t.i >= lista.length || !t.ja) t.i = n ? Math.floor(lista.length / 2) : 0;
      t.ja = 1;
      el.hidden = false;
      el.querySelector('.kl-tv-tela').innerHTML = '<span class="kl-tv-vidro"></span><span class="kl-tv-bar"><i></i></span>';
      tvMostra(t, t.i);
    });
    TELAS = TELAS.filter(function (x) { return x.el.isConnected || wrap.contains(x.el); });
  }
  function tvNova(el, n) {
    var t = { el: el, lista: [], i: 0, timer: 0, sig: '', vis: true, hover: false, resto: TV_MS, t0: 0 };
    el.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var g = t.lista[t.i]; if (!g) return;
      var fs = [].slice.call(t.el.querySelectorAll('.kl-tv-s.on .adf')), j = fs.indexOf(ev.target.closest && ev.target.closest('.adf'));
      var o = g.itens[j >= 0 ? j : 0];
      try { openAdZoom(o.c.w, o.i); }
      catch (e) {
        try { category = o.a.cat; search = ''; subLastCat = o.a.cat; subcat = 'Todos'; go('catalog'); window.scrollTo({ top: 0 }); } catch (e2) { console.warn('tela de anúncios', e2); }
      }
    });
    el.addEventListener('pointerenter', function (ev) { if (!ev.pointerType || ev.pointerType === 'mouse') { t.hover = true; tvRoda(t); } });
    el.addEventListener('pointerleave', function () { t.hover = false; tvRoda(t); });
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (es) { t.vis = es[es.length - 1].isIntersecting; tvRoda(t); }, { threshold: 0.2 }).observe(el);
    }
    return t;
  }
  /* só o anúncio atual fica montado (as fotos não pesam todas de uma vez); o próximo é pré-carregado */
  /* só o grupo atual fica montado; ele preenche o quadro todo e, se sobrar de um lado, passa devagar */
  function tvMostra(t, k) {
    if (!t.lista.length) return;
    t.i = (k + t.lista.length) % t.lista.length;
    var g = t.lista[t.i], tela = t.el.querySelector('.kl-tv-tela');
    var tmp = document.createElement('span'); tmp.innerHTML = tvSlideHTML(g);
    var s = tmp.firstChild, velhos = tela.querySelectorAll('.kl-tv-s');
    tela.insertBefore(s, tela.querySelector('.kl-tv-vidro'));
    t.dur = TV_MS; t.anim = null;
    try {
      var grp = s.querySelector('.kl-tv-g'), fs = s.querySelectorAll('.adf'), bw = tela.clientWidth, bh = tela.clientHeight;
      var ars = g.itens.map(function (o) { return tvAr(o.a); });
      var gar = g.col ? 1 / ars.reduce(function (x, a) { return x + 1 / a; }, 0) : ars.reduce(function (x, a) { return x + a; }, 0);
      var W, H;
      if (gar >= bw / bh) { H = bh; W = bh * gar; } else { W = bw; H = bw / gar; }
      for (var j = 0; j < fs.length; j++) fs[j].style.width = (g.col ? W : H * ars[j]).toFixed(2) + 'px';
      var dx = bw - W, dy = bh - H, panX = dx < -bw * 0.03, panY = dy < -bh * 0.03;
      var x0 = panX ? 0 : dx / 2, y0 = panY ? 0 : dy / 2, x1 = panX ? dx : x0, y1 = panY ? dy : y0;
      var A = 'translate(' + x0.toFixed(1) + 'px,' + y0.toFixed(1) + 'px)', B = 'translate(' + x1.toFixed(1) + 'px,' + y1.toFixed(1) + 'px)';
      grp.style.transform = A;
      if ((panX || panY) && grp.animate && !RM) {
        var telas = panX ? -dx / bw : -dy / bh, pausa = 1400, viagem = Math.max(2600, telas * 4200);
        t.dur = Math.max(TV_MS, pausa * 2 + viagem);
        var h = pausa / t.dur;
        t.anim = grp.animate([{ transform: A, offset: 0 }, { transform: A, offset: h, easing: 'ease-in-out' }, { transform: B, offset: 1 - h }, { transform: B, offset: 1 }],
          { duration: t.dur, fill: 'forwards' });
      }
    } catch (e) {}
    void s.offsetWidth; s.classList.add('on');
    velhos.forEach(function (v) { v.classList.remove('on'); setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); }, 800); });
    var o = g.itens[0], nomes = g.itens.map(function (x) { return x.a.alt || x.c.nome; }).join(' · ');
    t.el.style.setProperty('--luz', (o.a && o.a.c) || o.c.luz);
    t.el.setAttribute('aria-label', 'Tela de ofertas: ' + nomes + '. Clique para ampliar');
    t.el.title = nomes;
    var nx = t.lista[(t.i + 1) % t.lista.length]; try { if (nx) nx.itens.forEach(function (x) { var im = new Image(); im.src = ADS[x.a.img]; }); } catch (e) {}
    clearTimeout(t.timer); t.timer = 0;
    t.el.classList.remove('roda'); void t.el.offsetWidth;
    t.resto = t.dur;
    tvRoda(t);
  }
  function tvRoda(t) {
    var anda = t.vis && !t.hover && !document.hidden && t.lista.length > 0 && t.el.isConnected && !document.getElementById('adZoom');
    var dur = t.dur || TV_MS;
    if (t.timer) { clearTimeout(t.timer); t.timer = 0; if (t.el.classList.contains('roda') && !t.el.classList.contains('pausa') && t.t0) t.resto = Math.max(300, t.resto - (Date.now() - t.t0)); }
    t.el.style.setProperty('--ms', dur + 'ms');
    t.el.classList.toggle('pausa', !anda);
    if (t.anim) { try { if (anda) t.anim.play(); else t.anim.pause(); } catch (e) {} }
    if (!anda) { if (t.el.isConnected && t.lista.length) t.timer = setTimeout(function () { tvRoda(t); }, 1500); return; }
    if (!t.el.classList.contains('roda')) { t.el.classList.add('roda'); t.resto = dur; }
    t.t0 = Date.now();
    if (t.lista.length < 2 && !t.anim) return;
    t.timer = setTimeout(function () { t.timer = 0; tvMostra(t, t.i + 1); }, t.resto || dur);
  }
  document.addEventListener('visibilitychange', function () { TELAS.forEach(function (t) { tvRoda(t); }); });

  /* ---------- nitidez (14/12/2026): no computador, cada parede é desenhada num canvas do tamanho EXATO de pixels
     da tela (redução de alta qualidade + leve nitidez), em vez de o navegador esticar/reduzir a foto e posicionar
     em meio pixel (o que embaçava o armário). Celular continua com a foto normal. ---------- */
  var nitTimer = 0, nitRO = null;
  function nitFonte(base, v, alvo, tams) {
    var w = tams.filter(function (x) { return x >= alvo * 1.3; })[0] || 3840;
    return base + (w === 2576 ? '' : '-' + w) + '.webp?v=' + v;
  }
  function nitAfiar(ctx, W, H, q) {
    try {
      var d = ctx.getImageData(0, 0, W, H), s = d.data, o = new Uint8ClampedArray(s), r = W * 4;
      for (var y = 1; y < H - 1; y++) for (var x = 1; x < W - 1; x++) {
        var i = y * r + x * 4;
        for (var c = 0; c < 3; c++) {
          var m = (o[i - r + c] + o[i + r + c] + o[i - 4 + c] + o[i + 4 + c]) * 0.25;
          s[i + c] = o[i + c] + q * (o[i + c] - m);
        }
      }
      ctx.putImageData(d, 0, 0);
    } catch (e) {}
  }
  function nitDesenha() {
    nitTimer = 0;
    if (!wrap || !wrap.isConnected) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2), liga = !estreito() && !RM;
    [['.kl-frente', FOTO, 't16', [1000, 1600, 2576, 3840]], ['.kl-dir', FOTO2, '10', [1000, 1170, 1600, 2576, 3840]]].forEach(function (p) {
      var st = wrap.querySelector(p[0]); if (!st) return;
      var img = st.querySelector('img.kl-bg'), cv = st.querySelector('canvas.kl-cv');
      if (!liga) { if (cv) cv.style.display = 'none'; if (img) img.style.visibility = ''; return; }
      var W = Math.round(st.clientWidth * dpr), H = Math.round(st.clientHeight * dpr);
      if (W < 50 || H < 25) return;
      if (!cv) { cv = document.createElement('canvas'); cv.className = 'kl-cv'; cv.setAttribute('aria-hidden', 'true'); img.parentNode.insertBefore(cv, img.nextSibling); }
      var url = nitFonte(p[1], p[2], W, p[3]);
      if (cv._w === W && cv._h === H && cv._u === url) { cv.style.display = ''; return; }
      var fonte = new Image(); fonte.decoding = 'async'; fonte.src = url;
      (fonte.decode ? fonte.decode() : new Promise(function (ok) { fonte.onload = ok; })).then(function () {
        var pronto = (window.createImageBitmap ? createImageBitmap(fonte, { resizeWidth: W, resizeHeight: H, resizeQuality: 'high' }) : Promise.reject())
          .catch(function () { return null; });
        return pronto.then(function (bm) {
          cv.width = W; cv.height = H;
          cv.style.width = (W / dpr) + 'px'; cv.style.height = (H / dpr) + 'px';
          var ctx = cv.getContext('2d');
          if (bm) { ctx.drawImage(bm, 0, 0); if (bm.close) bm.close(); }
          else {   /* sem createImageBitmap com redimensionamento: reduz em etapas */
            var tmp = fonte, tw = fonte.naturalWidth, th = fonte.naturalHeight;
            while (tw / 2 >= W) { var c2 = document.createElement('canvas'); tw = Math.round(tw / 2); th = Math.round(th / 2); c2.width = tw; c2.height = th;
              var x2 = c2.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(tmp, 0, 0, tw, th); tmp = c2; }
            ctx.imageSmoothingQuality = 'high'; ctx.drawImage(tmp, 0, 0, W, H);
          }
          nitAfiar(ctx, W, H, 0.32);
          cv._w = W; cv._h = H; cv._u = url;
          cv.style.display = ''; img.style.visibility = 'hidden';
        });
      }).catch(function () { if (img) img.style.visibility = ''; });
    });
  }
  function nitAgenda() { clearTimeout(nitTimer); nitTimer = setTimeout(nitDesenha, 250); }
  function nitLiga() {
    nitAgenda();
    if (!nitRO && window.ResizeObserver && viewEl) { nitRO = new ResizeObserver(nitAgenda); nitRO.observe(viewEl); }
  }
  (function () {
    var st = document.createElement('style');
    st.textContent = '.kl-cv{position:absolute;left:0;top:0;display:block;pointer-events:none;user-select:none}' +
      '.kl.k3d.fim3d .kl-cam,.kl.k3d.plano .kl-cam{will-change:auto}';   /* parado: sem camada flutuando em meio pixel */
    document.head.appendChild(st);
  })();
  window.addEventListener('resize', nitAgenda);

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
      trocaLogo();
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
  /* conta só na hora de pagar (13/12/2026):
     - depois de confirmar a idade, o cliente entra direto na loja (sem a tela "Sou cliente / Cadastre-se");
     - "Finalizar pedido" (no carrinho da foto ou na página do carrinho) abre o caixa nas portas;
     - o cadastro feito pelo caixa não leva para "Minha conta": volta para o caixa. */
  if (typeof go === 'function') {
    var _goCx = go;
    go = function (v) {
      if (cxIndoConta && v === 'account') { cxIndoConta = false; try { render(); } catch (e) {} return; }
      if (v === 'checkout' && wrap) {
        _goCx.call(this, 'home');
        setTimeout(function () { compreFacil(); }, 90);
        return;
      }
      return _goCx.apply(this, arguments);
    };
  }
  if (typeof renderGate === 'function') {
    var _rgCx = renderGate;
    renderGate = function () {
      var st = ''; try { st = gateStep; } catch (e) {}
      if (st === 'terms' || st === 'minor' || st === 'who' || st === 'client') { try { finishGate('home'); return; } catch (e) {} }
      return _rgCx.apply(this, arguments);
    };
    /* 19/12/2026: sem idade na entrada; a data de nascimento fica só na criação da conta */
    try { if (gateStep !== 'done') renderGate(); } catch (e) {}
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-kl="caixa"]');
    if (!b || b.disabled) return;
    ev.preventDefault(); ev.stopPropagation();
    closePanel(); closeSheet();
    compreFacil();
  }, true);
  /* primeira tela: o app já desenhou antes deste arquivo carregar */
  try { render(); } catch (e) { console.warn('vitrine-loja', e); }
  window.addEventListener('resize', function () { hideTip(); setas(); });
})();

/* 14/12/2026 · Catálogo: em "Todos", os subgrupos (ex.: Latão 473 ml e Latinhas 269 ml nas Caixinhas) seguem na
   mesma grade, um atrás do outro, sem deixar o resto da linha vazio. O nome do subgrupo vai no alto de cada cartão
   (no lugar do nome da categoria) e os botões de subgrupo continuam em cima para filtrar. */
(function () {
  'use strict';
  if (typeof catalog !== 'function' || window.__k10SubJunto) return;
  window.__k10SubJunto = 1;
  var antes = catalog;
  catalog = function () {
    var h = antes.apply(this, arguments);
    try {
      if (typeof subcat !== 'undefined' && subcat !== 'Todos') return h;
      if (h.indexOf('sub-sec') < 0) return h;
      var doc = document.createElement('div'); doc.innerHTML = h;
      var secs = doc.querySelectorAll('.sub-sec'); if (secs.length < 2) return h;
      var grade = document.createElement('div'); grade.className = 'products sub-junto';
      for (var i = 0; i < secs.length; i++) {
        var t = secs[i].querySelector('.sub-h'), nome = t && t.firstChild ? String(t.firstChild.textContent || '').trim() : '';
        var cards = secs[i].querySelectorAll('.product-card');
        for (var j = 0; j < cards.length; j++) {
          var sm = cards[j].querySelector('.product-content > small');
          if (sm && nome) sm.textContent = nome;
          grade.appendChild(cards[j]);
        }
      }
      secs[0].parentNode.insertBefore(grade, secs[0]);
      for (var k = 0; k < secs.length; k++) secs[k].parentNode.removeChild(secs[k]);
      return doc.innerHTML;
    } catch (e) { return h; }
  };
})();
