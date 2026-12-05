/* K10 Delivery · Autoatendimento K10 e K11 · 30/11/2026
   Ajuste (03/12/2026): pagamento DIVIDIDO no balcão (botão 🔀 Dividir): a mesma venda em partes, ex. Pix + débito,
   dinheiro + fiado, crédito + crédito. As partes de Pix/cartão passam uma de cada vez na maquininha; dinheiro e fiado
   entram quando a maquininha aprovar. Se uma parte não passar, a venda não se perde: tela "Falta receber".
   Ajuste (03/12/2026): GAVETA DA LOJA compartilhada no balcão: quem trabalha junto na mesma loja (ex.: Pia e Flávio)
   soma o dinheiro na mesma gaveta; quem abre depois não lança troco de novo, quem sai antes fecha o turno sem contar e
   o último a fechar conta a gaveta inteira.
   Ajuste (02/12/2026): a K11 cobra na maquininha dela (outra conta do Mercado Pago, mesmo CPF), igual à K10.
   Ajuste (01/12/2026): no balcão, Pix/débito/crédito com a maquininha da loja desconectada NÃO finaliza mais a venda:
   abre a tela "Conectar maquininha" (maquininha da loja em que o funcionário está: K10 ou K11). Lançar à mão só
   quando o atendente marca de propósito "Já cobrei em outra maquininha".
   Ajustes (30/11/2026, madrugada): busca por foto (Gemini), quantidade digitada, acréscimo com a senha de quem lança,
   fiado com cobrança pelo WhatsApp (valor + chave Pix), data do pagamento, pagamento combinado/parcelado e baixa só com a
   senha de quem recebeu; cadastro de cliente com limite até R$ 50,00; troca da senha provisória no primeiro acesso;
   escolha da loja a cada entrada; até 2 caixas de funcionário abertos por loja.
   - Usuário "totem" (tablet da K10): autoatendimento do cliente, como antes (descrito abaixo).
   - Usuário do funcionário (K10 ou K11), no computador, no celular ou no tablet: modo BALCÃO, na loja dele,
     no caixa dele, com busca, comandas e mesas, fiado com limite e desconto (acima do limite, só com a senha do CEO).
   Totem de autoatendimento (tablet na K10) · 29/11/2026
   - Login próprio do usuário "totem" (papel totem no Supabase). Sem login de cliente, sem pergunta de idade.
   - Parado: passa os anúncios (assets/img/anuncios) e as fotos dos produtos, mostrando mais os avulsos que mais vendem.
   - Um toque: tela inicial com categorias grandes (latinhas, caixinhas, long neck, refrigerantes, energéticos, gelo…).
   - Parado na loja: volta para os anúncios e limpa o carrinho.
   - Carrinho com "Finalizar compra" sempre à vista. Pagamento (Pix, débito, crédito) vai para a maquininha
     Point Pro 3 pela função k10-totem no Supabase (o Access Token do Mercado Pago nunca vem para cá).
   - Aprovado: comprovante na tela com o número do pedido; a equipe ouve o "plim" no portal. */
(function () {
  'use strict';

  var SB = window.K10_SB || {};
  var BASE = String(SB.url || '').replace(/\/+$/, ''), KEY = String(SB.key || ''), DOMAIN = SB.domain || 'k10delivery.app';
  var FN = (window.K10_TOTEM && window.K10_TOTEM.url) || (BASE + '/functions/v1/k10-totem');
  var ANUNCIOS = Array.isArray(window.K10_TOTEM_ANUNCIOS) ? window.K10_TOTEM_ANUNCIOS : [];
  var LOGO = 'assets/img/ui/logo-neon.webp';
  var SKEY = 'k10-totem-sess', CKEY = 'k10-totem-cobranca';
  var MAX_QTD = 50, MAX_QTD_BALCAO = 500, AVISO_S = 15, PAGO_S = 45, FALHA_S = 40, RECARREGA_MIN = 3;
  var root = document.getElementById('totem');

  var CATS = [
    { id: 'latas', nome: 'Latinhas', sub: 'Cerveja em lata', cor: '#f5c542', grande: 1, m: function (p) { return p.categoria === 'Cerveja lata'; } },
    { id: 'cx', nome: 'Caixinhas', sub: 'Packs de latas', cor: '#ffb020', grande: 1, m: function (p) { return p.categoria === 'Caixinhas'; } },
    { id: 'ln', nome: 'Long neck', sub: 'Bem geladas', cor: '#2bd65a', grande: 1, m: function (p) { return p.categoria === 'Long neck'; } },
    { id: 'refri', nome: 'Refrigerantes', sub: 'Refri, água e suco', cor: '#ff4058', grande: 1, m: function (p) { return p.categoria === 'Refrigerante e água'; } },
    { id: 'ene', nome: 'Energéticos', sub: 'Para a noite toda', cor: '#9dff3a', grande: 1, m: function (p) { return p.categoria === 'Energéticos'; } },
    { id: 'gelo', nome: 'Gelo', sub: 'Saquinho de gelo', cor: '#6fd8ff', grande: 1, m: function (p) { return /\bgelo\b/i.test(p.nome); } },
    { id: 'garrafa', nome: 'Garrafas', sub: '600 ml e litrão', cor: '#ffd36a', m: function (p) { return p.categoria === 'Garrafa'; } },
    { id: 'drinks', nome: 'Drinks e destilados', sub: 'Vodka, whisky, ice', cor: '#ff5cc8', m: function (p) { return p.categoria === 'Drinks e destilados'; } },
    { id: 'conv', nome: 'Conveniência', sub: 'Balas, carvão e mais', cor: '#b49bff', m: function (p) { return p.categoria === 'Conveniência' && !/\bgelo\b/i.test(p.nome); } },
    // tabacaria: aparece na loja, mas nunca nos anúncios nem na vitrine (sem propaganda de fumígenos)
    { id: 'tab', nome: 'Tabacaria', sub: 'Venda só para maiores de 18', cor: '#8c96ab', semFoto: 1, m: function (p) { return p.categoria === 'Tabacaria'; } }
  ];
  var OUTROS = { id: 'outros', nome: 'Outros produtos', sub: '', cor: '#8fb4ff' };
  var FORMAS = {
    pix: { nome: 'Pix', ico: '⚡', dica: 'Na maquininha, toque em Pix e leia o QR Code com o app do seu banco.' },
    debito: { nome: 'Débito', ico: '💳', dica: 'Aproxime, insira ou passe o seu cartão na maquininha e digite a senha se ela pedir.' },
    credito: { nome: 'Crédito', ico: '💳', dica: 'Aproxime, insira ou passe o seu cartão na maquininha e digite a senha se ela pedir.' },
    dinheiro: { nome: 'Dinheiro', ico: '💵', dica: 'Pague no balcão.' },
    fiado: { nome: 'Fiado', ico: '📒', dica: 'Fica na conta do cliente.' },
    misto: { nome: 'Dividido', ico: '🔀', dica: 'Pagamento em partes.' }
  };
  // pagamento dividido (03/12/2026)
  var FMAQ = ['pix', 'debito', 'credito'], FPARTES = ['pix', 'debito', 'credito', 'dinheiro', 'fiado'], MAX_PARTES = 6;
  function formaTxt(c) {
    if (c && c.forma === 'misto' && c.pagamentos && c.pagamentos.length) return c.pagamentos.map(function (x) { return (FORMAS[x.forma] || {}).nome || x.forma; }).join(' + ');
    return ((FORMAS[c && c.forma] || {}).nome) || (c && c.forma) || '';
  }
  function somaL(l, f) { return (l || []).filter(f || function () { return true; }).reduce(function (a, x) { return a + (Number(x.valor) || 0); }, 0); }

  var S = {
    tela: 'boot', dados: null, prods: [], porId: {}, vendidos: [], cat: null, cart: {}, cartAberto: false,
    forma: null, chave: null, cob: null, enviando: false, erroPagar: '', avisoCancelar: '', cancelando: false,
    toque: Date.now(), avisoAte: 0, slides: [], slideI: 0, slideTimer: null, carregadoEm: 0, ultimoErro: '', loginErro: '',
    fimTela: 0, usuario: { nome: '', papel: '' }, cx: null, confirmaTrocar: false,
    // balcão
    modo: 'totem', loja: 'k10', lojas: ['k10'], ov: null, busca: '', comanda: null, cmN: 0, cmLista: null, cmSuja: false, cmSalvando: false, cmErro: false,
    pg: null, cm: null, fd: null, cb: null, venda: null
  };

  /* ---------------- utilidades ---------------- */
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(c) { return (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function semAc(v) { return String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  // fotos que o site guarda com outro nome (mesmo mapa do site)
  var FOTOS = { 'coca-zero-2l': 'assets/img/produtos/coca-zero-15.webp' };
  function foto(id) { return FOTOS[id] || ('assets/img/produtos/' + encodeURIComponent(id) + '.webp'); }
  function imgProd(p, cls) {
    var c = catDe(p), il = ilustracaoUrl(c.id, c.cor);
    return '<img class="' + (cls || '') + '" src="' + foto(p.id) + '" alt="" draggable="false" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=\'' + il + '\';this.classList.add(\'sem-foto\')">';
  }
  /* ilustrações simples por categoria: para produto sem foto e para a tabacaria (sem foto de produto) */
  function ilustracao(id, cor) {
    cor = cor || '#3d9bff';
    var corpo = {
      latas: '<rect x="34" y="26" width="52" height="108" rx="12" fill="' + cor + '"/><ellipse cx="60" cy="28" rx="26" ry="7" fill="#d9dee8"/><rect x="34" y="62" width="52" height="30" fill="#fff" opacity=".85"/><ellipse cx="60" cy="132" rx="26" ry="6" fill="#0b153022"/>',
      cx: '<rect x="14" y="58" width="92" height="70" rx="8" fill="' + cor + '"/><rect x="14" y="58" width="92" height="20" fill="#fff" opacity=".6"/>' + [24, 44, 64, 84].map(function (x) { return '<ellipse cx="' + (x + 6) + '" cy="52" rx="9" ry="4" fill="#d9dee8"/><rect x="' + (x - 3) + '" y="40" width="18" height="12" fill="#c5ccd8"/>'; }).join(''),
      ln: '<path d="M52 18h16v26c0 6 12 12 12 26v58c0 6-4 10-10 10H50c-6 0-10-4-10-10V70c0-14 12-20 12-26z" fill="' + cor + '"/><rect x="40" y="84" width="40" height="26" fill="#fff" opacity=".85"/><rect x="51" y="12" width="18" height="8" rx="2" fill="#c5ccd8"/>',
      refri: '<path d="M50 14h20v16c10 6 16 16 16 30v66c0 8-6 14-14 14H48c-8 0-14-6-14-14V60c0-14 6-24 16-30z" fill="' + cor + '" opacity=".9"/><rect x="34" y="72" width="52" height="30" fill="#fff" opacity=".85"/><rect x="49" y="8" width="22" height="9" rx="2" fill="#c5ccd8"/>',
      ene: '<rect x="38" y="16" width="44" height="124" rx="10" fill="#1b2438"/><path d="M64 40 46 82h14l-6 36 22-48H62z" fill="' + cor + '"/><ellipse cx="60" cy="18" rx="22" ry="6" fill="#c5ccd8"/>',
      gelo: '<path d="M26 40h68l-6 96c0 4-4 8-8 8H40c-4 0-8-4-8-8z" fill="#e3f4ff" stroke="' + cor + '" stroke-width="4"/><rect x="44" y="70" width="18" height="18" rx="3" fill="' + cor + '" opacity=".55" transform="rotate(-12 53 79)"/><rect x="62" y="92" width="18" height="18" rx="3" fill="' + cor + '" opacity=".55" transform="rotate(10 71 101)"/><rect x="44" y="104" width="16" height="16" rx="3" fill="' + cor + '" opacity=".45"/><rect x="26" y="34" width="68" height="10" rx="3" fill="' + cor + '"/>',
      garrafa: '<path d="M52 12h16v30c0 6 16 12 16 30v62c0 6-4 10-10 10H46c-6 0-10-4-10-10V72c0-18 16-24 16-30z" fill="' + cor + '"/><rect x="36" y="88" width="48" height="28" fill="#fff" opacity=".85"/>',
      drinks: '<path d="M28 34h64L64 78v42h18v8H38v-8h18V78z" fill="' + cor + '" opacity=".9"/><circle cx="80" cy="30" r="9" fill="#ffd36a"/><path d="M36 40h48L60 64z" fill="#fff" opacity=".5"/>',
      conv: '<path d="M22 58h76l-8 74H30z" fill="' + cor + '"/><path d="M40 58c0-26 40-26 40 0" fill="none" stroke="' + cor + '" stroke-width="6"/><rect x="34" y="78" width="52" height="8" rx="4" fill="#fff" opacity=".6"/>',
      tab: '<rect x="30" y="40" width="60" height="90" rx="8" fill="#e6e9f0" stroke="#8c96ab" stroke-width="4"/><text x="60" y="96" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="900" font-size="26" fill="#5a6478">18+</text>',
      outros: '<rect x="24" y="50" width="72" height="80" rx="8" fill="' + cor + '"/><path d="M24 70h72" stroke="#fff" stroke-width="6" opacity=".6"/><rect x="50" y="50" width="20" height="30" fill="#fff" opacity=".5"/>'
    };
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160">' + (corpo[id] || corpo.outros) + '</svg>';
  }
  function ilustracaoUrl(id, cor) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ilustracao(id, cor)); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } }
  };
  function sizeLabel(p) {
    var t = (p.descricao || '') + ' ' + (p.nome || ''), m = t.match(/(\d+(?:,\d+)?)\s?(ml|l|litros?|kg|g)\b/i);
    if (m) { var u = m[2].toLowerCase(); return m[1] + (u === 'kg' ? ' kg' : u.charAt(0) === 'l' ? 'L' : ' ' + u); }
    return '';
  }
  function detalhe(p) {
    var d = String(p.descricao || '').trim();
    return d || sizeLabel(p);
  }
  function horaAgora() { return new Date().toLocaleString('pt-BR', { timeZone: 'America/Cuiaba', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }

  /* ---------------- preço no visor LCD (igual aos anúncios do site) ---------------- */
  var SEG7 = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  var SEGP = (function () {
    var w = 10, h = 18, t = 2.25, g = .32, L = t / 2, R = w - t / 2, T = t / 2, M = h / 2, B = h - t / 2, f = function (n) { return +n.toFixed(2); };
    var H = function (xl, xr, y) { return 'M' + f(xl + g) + ' ' + f(y) + 'L' + f(xl + t / 2 + g) + ' ' + f(y - t / 2) + 'H' + f(xr - t / 2 - g) + 'L' + f(xr - g) + ' ' + f(y) + 'L' + f(xr - t / 2 - g) + ' ' + f(y + t / 2) + 'H' + f(xl + t / 2 + g) + 'Z'; };
    var V = function (x, yt, yb) { return 'M' + f(x) + ' ' + f(yt + g) + 'L' + f(x + t / 2) + ' ' + f(yt + t / 2 + g) + 'V' + f(yb - t / 2 - g) + 'L' + f(x) + ' ' + f(yb - g) + 'L' + f(x - t / 2) + ' ' + f(yb - t / 2 - g) + 'V' + f(yt + t / 2 + g) + 'Z'; };
    return { a: H(L, R, T), b: V(R, T, M), c: V(R, M, B), d: H(L, R, B), e: V(L, M, B), f: V(L, T, M), g: H(L, R, M) };
  })();
  var SEG_TODOS = Object.keys(SEGP).map(function (k) { return SEGP[k]; }).join('');
  function segSvg(str, cls) {
    var n = str.length, W = n * 12.6 - 2.6, off = '', on = '';
    str.split('').forEach(function (ch, i) {
      var x = (i * 12.6).toFixed(1);
      off += '<path transform="translate(' + x + ')" d="' + SEG_TODOS + '"/>';
      on += '<path transform="translate(' + x + ')" d="' + (SEG7[ch] || '').split('').map(function (k) { return SEGP[k]; }).join('') + '"/>';
    });
    return '<svg class="' + cls + '" viewBox="-.4 -.4 ' + (W + .8).toFixed(1) + ' 18.8" aria-hidden="true"><g class="off">' + off + '</g><g class="on">' + on + '</g></svg>';
  }
  function lcdBox(cents, label, out) {
    if (out) return '<span class="lcd-box out"><b class="lcd-x">ESGOTADO</b></span>';
    var v = Math.round(cents), i = String(Math.floor(v / 100)), c = String(v % 100).padStart(2, '0');
    return '<span class="lcd-box" role="img" aria-label="' + esc(money(v)) + (label ? ' · ' + esc(label) : '') + '"><i class="lcd-rs">R$</i>' + segSvg(i, 'lcd-int') +
      '<span class="lcd-r"><span class="lcd-cr"><i class="lcd-cm"></i>' + segSvg(c, 'lcd-ct') + '</span>' +
      (label ? '<b class="lcd-lb">' + esc(String(label).replace(/(\d)\s?(ml|g)$/i, '$1 $2')) + '</b>' : '') + '</span></span>';
  }
  function lcdTag(t, s, stem) {
    var p = t.pid ? S.porId[t.pid] : null;
    var val = t.fixed != null ? t.fixed : p ? p.preco * (t.mult || 1) : 0;
    var lb = t.label != null ? t.label : (p ? sizeLabel(p) : '');
    return '<span class="lcd' + (stem ? ' stem' : '') + '" style="left:' + t.x + '%;top:' + t.y + '%;--s:' + (t.s || s) + '">' +
      (t.cap ? '<span class="lcd-cap">' + esc(t.cap) + '</span>' : '') + lcdBox(val, lb, t.fixed == null && !p) + '</span>';
  }

  /* ---------------- anúncios ---------------- */
  function adProd(a) {
    if (!a) return null;
    if (a.pid) return S.porId[a.pid] || null;
    if (/R\$/.test(a.alt || '')) return null;
    var q = semAc(a.q || ''); if (!q) return null;
    var m = S.prods.filter(function (p) { return semAc(p.nome).indexOf(q) >= 0; });
    return m.length === 1 ? m[0] : null;
  }
  function adTags(a) {
    if (a.tags) return a.tags;
    var p = adProd(a); if (!p) return null;
    var ar = a.w / a.h, pos = /^ad-mm/.test(a.img) ? { x: 78, y: 93 } : { x: 83, y: 87 };
    return { s: ar < .8 ? 17 : ar > 1.4 ? 7 : 11, t: [{ x: pos.x, y: pos.y, pid: p.id }] };
  }
  function adDisponivel(a) {
    // anúncio com várias etiquetas: só entra se pelo menos metade dos produtos estiver à venda
    if (a.tags) { var ok = a.tags.t.filter(function (t) { return t.fixed != null || !!S.porId[t.pid]; }).length; return ok > 0 && ok * 2 >= a.tags.t.length; }
    if (a.pid) return !!S.porId[a.pid];
    var q = semAc(a.q || '');
    return S.prods.some(function (p) { return q ? semAc(p.nome).indexOf(q) >= 0 : p.categoria === a.cat; });
  }
  function catDoAnuncio(a) {
    var p = adProd(a) || (a.tags && a.tags.t.map(function (t) { return S.porId[t.pid]; }).filter(Boolean)[0]);
    if (p) return catDe(p).id;
    var c = CATS.filter(function (c) { return c.m({ categoria: a.cat, nome: '' }); })[0];
    return c ? c.id : null;
  }

  /* ---------------- categorias e produtos ---------------- */
  function catDe(p) { for (var i = 0; i < CATS.length; i++) if (CATS[i].m(p)) return CATS[i]; return OUTROS; }
  function catPorId(id) { return id === 'outros' ? OUTROS : CATS.filter(function (c) { return c.id === id; })[0] || null; }
  function prodsDa(cat) {
    var l = S.prods.filter(function (p) { return catDe(p).id === cat.id; });
    var rank = {}; S.vendidos.forEach(function (id, i) { rank[id] = i; });
    return l.slice().sort(function (a, b) { return (rank[a.id] == null ? 999 : rank[a.id]) - (rank[b.id] == null ? 999 : rank[b.id]); });
  }
  function catsComProduto() {
    var l = CATS.filter(function (c) { return S.prods.some(function (p) { return catDe(p).id === c.id; }); });
    if (S.prods.some(function (p) { return catDe(p) === OUTROS; })) l.push(OUTROS);
    return l;
  }
  function limite(p) { var mx = balcao() ? MAX_QTD_BALCAO : MAX_QTD; return Math.min(mx, p.estoque == null ? mx : p.estoque); }
  function qtd(id) { return S.cart[id] || 0; }
  function linhas() {
    return Object.keys(S.cart).filter(function (id) { return S.cart[id] > 0 && S.porId[id]; }).map(function (id) {
      var p = S.porId[id]; return { p: p, q: S.cart[id], total: p.preco * S.cart[id] };
    });
  }
  function totalCarrinho() { return linhas().reduce(function (a, l) { return a + l.total; }, 0); }
  function contaItens() { return linhas().reduce(function (a, l) { return a + l.q; }, 0); }

  /* ---------------- sessão e função k10-totem ---------------- */
  var sess = LS.get(SKEY, null);
  function setSess(s) { sess = s; LS.set(SKEY, s); }
  function sessOf(j) { return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600) }; }
  async function authReq(caminho, corpo) {
    var r = await fetch(BASE + '/auth/v1/' + caminho, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) { var e = new Error(j.error_description || j.msg || j.message || 'Falha no login'); e.status = r.status; throw e; }
    return j;
  }
  async function token(forcar) {
    if (!sess) return null;
    if (forcar || sess.expires_at * 1000 < Date.now() + 120000) {
      try { setSess(sessOf(await authReq('token?grant_type=refresh_token', { refresh_token: sess.refresh_token }))); }
      catch (e) { if (e.status >= 400 && e.status < 500) setSess(null); return sess ? sess.access_token : null; }
    }
    return sess && sess.access_token;
  }
  async function api(acao, corpo, tentou) {
    var tk = await token(false);
    if (!tk) { var e0 = new Error('Sessão do totem expirada.'); e0.status = 401; throw e0; }
    var r;
    try {
      r = await fetch(FN, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + tk },
        body: JSON.stringify(Object.assign({ acao: acao }, corpo || {}))
      });
    } catch (e) { var e1 = new Error('Sem internet agora. Tentando de novo…'); e1.rede = true; throw e1; }
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (r.status === 401 && !tentou) { await token(true); if (sess) return api(acao, corpo, true); }
    if (!r.ok) { var e2 = new Error((j && j.erro) || ('Erro ' + r.status)); e2.status = r.status; e2.dados = j || {}; throw e2; }
    return j;
  }

  /* ---------------- dados (catálogo, mais vendidos, loja aberta?) ---------------- */
  async function carregar() {
    var j = await api('inicio', S.modo === 'balcao' ? { loja: S.loja } : null);
    S.dados = j; S.carregadoEm = Date.now(); S.ultimoErro = '';
    if (j.modo === 'balcao' && j.loja) S.loja = j.loja;
    S.prods = Array.isArray(j.produtos) ? j.produtos : [];
    S.porId = {}; S.porEan = {};
    S.prods.forEach(function (p) {
      S.porId[p.id] = p;
      if (p.ean) { S.porEan[p.ean] = p; if (p.ean.length === 13 && p.ean.charAt(0) === '0') S.porEan[p.ean.slice(1)] = p; if (p.ean.length === 12) S.porEan['0' + p.ean] = p; }
    });
    S.vendidos = Array.isArray(j.mais_vendidos) ? j.mais_vendidos : [];
    var mudou = false;
    Object.keys(S.cart).forEach(function (id) {
      var p = S.porId[id];
      if (!p) { delete S.cart[id]; mudou = true; } else if (S.cart[id] > limite(p)) { S.cart[id] = limite(p); mudou = true; }
    });
    montarSlides();
    return mudou;
  }

  /* ---------------- som "plim" e sensação de toque ---------------- */
  var AC = null;
  function audio() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } return AC; }
  function bip(ok) {
    var ac = audio(); if (!ac) return;
    var o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + .01;
    o.type = ok ? 'square' : 'sawtooth'; o.frequency.value = ok ? 1950 : 220;
    g.gain.setValueAtTime(ok ? .08 : .12, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (ok ? .09 : .35));
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + (ok ? .1 : .36));
  }
  function plim() {
    var ac = audio(); if (!ac) return;
    var t0 = ac.currentTime + .02;
    [[1318.5, 0], [1760, .14]].forEach(function (n) {
      [1, 2.01].forEach(function (h, k) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = n[0] * h;
        g.gain.setValueAtTime(0.0001, t0 + n[1]);
        g.gain.exponentialRampToValueAtTime(k ? .06 : .28, t0 + n[1] + .012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + 1.1);
        o.connect(g); g.connect(ac.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + 1.2);
      });
    });
  }
  function vibrar(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* sem vibração */ } }

  /* ---------------- tela cheia e tela sempre acesa ---------------- */
  var trava = null;
  function telaCheia() {
    var d = document.documentElement;
    try { if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).catch(function () { }); } catch (e) { /* sem tela cheia */ }
  }
  async function manterAcesa() {
    try { if ('wakeLock' in navigator && !trava) { trava = await navigator.wakeLock.request('screen'); trava.addEventListener('release', function () { trava = null; }); } } catch (e) { trava = null; }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) manterAcesa(); });

  var QR = (function () {
    // desenho de um QR Code (só ilustração)
    var n = 21, b = '', semente = 7;
    function canto(x, y) { return '<rect x="' + x + '" y="' + y + '" width="7" height="7" fill="none" stroke="#0b1530" stroke-width="1"/><rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="3" height="3"/>'; }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var noCanto = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      semente = (semente * 1103515245 + 12345) & 2147483647;
      if (!noCanto && semente % 100 < 46) b += 'M' + x + ' ' + y + 'h1v1h-1z';
    }
    return '<svg class="tt-qr" viewBox="-1 -1 23 23" aria-hidden="true"><rect x="-1" y="-1" width="23" height="23" fill="#fff"/><g fill="#0b1530">' + canto(.5, .5).replace('x="0.5"', 'x=".5"') + canto(13.5, .5) + canto(.5, 13.5) + '<path d="' + b + '"/></g></svg>';
  })();

  /* ---------------- telas ---------------- */
  function logoBtn(cls) { return '<button type="button" class="tt-logo ' + (cls || '') + '" data-a="logo" aria-label="K10 · início"><img src="' + LOGO + '" alt="K10 Mercearia e Distribuidora" draggable="false"></button>'; }

  function telaBoot(msg) {
    return '<div class="tt-boot"><img src="' + LOGO + '" alt="K10"><p>' + esc(msg || 'Carregando…') + '</p>' +
      (S.ultimoErro ? '<p class="tt-boot-erro">' + esc(S.ultimoErro) + '</p><button type="button" class="tt-btn" data-a="recarregar">Tentar de novo</button>' : '') + '</div>';
  }

  function telaLogin() {
    return '<div class="tt-login"><form id="ttLogin" class="tt-login-box" autocomplete="on"><img src="' + LOGO + '" alt="K10"><h1>Autoatendimento</h1>' +
      '<p>Funcionário: entre com o seu usuário para abrir o balcão da sua loja (K10 ou K11).<br>Tablet de autoatendimento: use o usuário do totem.</p>' +
      '<label>Usuário<input name="login" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>' +
      '<label>Senha<span class="tt-pw"><input name="senha" type="password" autocomplete="current-password" required><button type="button" class="tt-olho" data-a="olho" aria-label="Mostrar senha">👁</button></span></label>' +
      (S.loginErro ? '<p class="tt-erro">' + esc(S.loginErro) + '</p>' : '') +
      '<button class="tt-btn tt-btn-go" type="submit">Entrar</button></form></div>';
  }

  /* atrair: anúncios + fotos dos produtos */
  function montarSlides() {
    var ads = ANUNCIOS.filter(adDisponivel);
    var comFoto = S.prods.filter(function (p) { return catDe(p).id !== 'tab' && !/^(carvao|papel|fosforo|ficha|halls|trident|prudence|bic-)/.test(p.id); });
    var top = S.vendidos.map(function (id) { return S.porId[id]; }).filter(Boolean).filter(function (p) { return comFoto.indexOf(p) >= 0; }).slice(0, 8);
    var resto = comFoto.filter(function (p) { return top.indexOf(p) < 0; });
    for (var i = resto.length - 1; i > 0; i--) { var k = Math.floor(Math.random() * (i + 1)), x = resto[i]; resto[i] = resto[k]; resto[k] = x; }
    // os mais vendidos aparecem duas vezes por volta; completa com outros produtos
    var destaque = top.concat(top).concat(resto.slice(0, Math.max(4, 10 - top.length)));
    var lista = [], n = Math.max(ads.length, destaque.length);
    for (var j = 0; j < n; j++) {
      if (ads.length) lista.push({ t: 'ad', a: ads[j % ads.length] });
      if (destaque.length) lista.push({ t: 'p', p: destaque[j % destaque.length], top: top.indexOf(destaque[j % destaque.length]) >= 0 });
    }
    S.slides = lista; S.slideI = S.slideI % Math.max(1, lista.length);
  }
  function slideHtml(sl) {
    if (!sl) return '<div class="tt-sl tt-sl-vazio"><img src="' + LOGO + '" alt="K10"></div>';
    if (sl.t === 'ad') {
      var a = sl.a, d = adTags(a);
      return '<div class="tt-sl tt-sl-ad" style="--c:' + esc(a.c) + '" data-cat="' + esc(catDoAnuncio(a) || '') + '">' +
        '<span class="tt-adbox"><span class="adf" style="--ar:' + a.w + '/' + a.h + '"><img src="' + esc(a.src) + '" alt="' + esc(a.alt) + '" draggable="false">' +
        (d ? '<span class="adf-t">' + d.t.map(function (t) { return lcdTag(t, d.s, d.stem); }).join('') + '</span>' : '') + '</span></span></div>';
    }
    var p = sl.p, c = catDe(p);
    return '<div class="tt-sl tt-sl-p" style="--c:' + c.cor + '" data-cat="' + c.id + '" data-pid="' + esc(p.id) + '">' +
      '<span class="tt-palco3d" aria-hidden="true"><span class="tt-disco"><i></i><i></i><i></i></span></span>' +
      '<div class="tt-sl-foto">' + imgProd(p, 'tt-sl-img') + '</div>' +
      '<div class="tt-sl-info">' + (sl.top ? '<span class="tt-selo">🔥 Mais vendido</span>' : '<span class="tt-selo tt-selo-c">' + esc(c.nome) + '</span>') +
      '<h2>' + esc(p.nome) + '</h2>' + (detalhe(p) ? '<p>' + esc(detalhe(p)) + '</p>' : '') +
      '<div class="tt-sl-preco">' + lcdBox(p.preco, sizeLabel(p) || 'cada', false) + '</div></div></div>';
  }
  function telaAtrair() {
    var fechado = S.dados && S.dados.loja_pausada, semCaixa = S.dados && !S.dados.caixa_aberto;
    return '<div class="tt-atrair" data-a="entrar">' + bolhas() +
      '<div class="tt-slides" id="ttSlides">' + slideHtml(S.slides[S.slideI]) + '</div>' +
      '<div class="tt-atrair-top">' + logoBtn('tt-logo-atrair') + '<div class="tt-atrair-marca"><b>K10</b><span>Mercearia e Distribuidora</span></div></div>' +
      '<button type="button" class="tt-eq" data-a="menu" aria-label="Menu da equipe e caixa">🔒</button>' +
      (fechado ? '<div class="tt-fechado"><b>Estamos fechados agora</b><span>Voltamos já! Os pedidos voltam quando a loja abrir.</span></div>' :
        semCaixa ? '<div class="tt-fechado"><b>Totem fechado</b><span>Peça no balcão, por favor. O totem volta quando o caixa for aberto.</span></div>' :
        '<div class="tt-cta"><span class="tt-cta-mao" aria-hidden="true">👆</span><div><b>Toque na tela para comprar</b><span>Escolha, pague na maquininha e retire no balcão</span></div>' +
        '<div class="tt-cta-pag"><i>⚡ Pix</i><i>💳 Débito</i><i>💳 Crédito</i><i>💵 Dinheiro</i></div></div>') +
      '</div>';
  }
  function bolhas() {
    var h = '';
    for (var i = 0; i < 14; i++) {
      var t = 14 + Math.round(Math.random() * 46);
      h += '<i style="--x:' + Math.round(Math.random() * 100) + '%;--t:' + t + 'px;--d:' + (9 + Math.random() * 10).toFixed(1) + 's;--a:-' + (Math.random() * 18).toFixed(1) + 's"></i>';
    }
    return '<div class="tt-bolhas" aria-hidden="true">' + h + '</div>';
  }
  function proximoSlide() {
    clearTimeout(S.slideTimer);
    if (S.tela !== 'atrair') return;
    var caixa = document.getElementById('ttSlides');
    if (caixa && S.slides.length > 1) {
      S.slideI = (S.slideI + 1) % S.slides.length;
      var novo = document.createElement('div');
      novo.innerHTML = slideHtml(S.slides[S.slideI]);
      var el = novo.firstElementChild; el.classList.add('entra');
      caixa.appendChild(el);
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.remove('entra'); }); });
      var velhos = Array.prototype.slice.call(caixa.children, 0, -1);
      velhos.forEach(function (v) { v.classList.add('sai'); setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); }, 1100); });
    }
    var atual = S.slides[S.slideI];
    S.slideTimer = setTimeout(proximoSlide, atual && atual.t === 'ad' ? 7000 : 5500);
  }

  /* loja: início, categoria, carrinho */
  function cartaoProd(p, compacto) {
    return '<article class="tt-prod' + (compacto ? ' tt-prod-c' : '') + '" data-pid="' + esc(p.id) + '">' +
      '<button type="button" class="tt-prod-foto" data-a="mais" data-id="' + esc(p.id) + '" aria-label="Adicionar ' + esc(p.nome) + '">' + imgProd(p) + '</button>' +
      '<div class="tt-prod-info"><b>' + esc(p.nome) + '</b>' + (detalhe(p) ? '<small>' + esc(detalhe(p)) + '</small>' : '') +
      '<span class="tt-preco">' + money(p.preco) + '</span></div>' +
      '<div class="tt-qtd" data-ctrl="' + esc(p.id) + '">' + controles(p) + '</div></article>';
  }
  function controles(p) {
    var n = qtd(p.id);
    if (!n) return '<button type="button" class="tt-add" data-a="mais" data-id="' + esc(p.id) + '"><span>+</span> Adicionar</button>';
    var max = n >= limite(p);
    return '<div class="tt-step"><button type="button" data-a="menos" data-id="' + esc(p.id) + '" aria-label="Tirar um">−</button>' + qtdHtml(p.id, n) +
      '<button type="button" data-a="mais" data-id="' + esc(p.id) + '" aria-label="Pôr mais um"' + (max ? ' disabled' : '') + '>+</button></div>' +
      (max && p.estoque != null ? '<small class="tt-max">só temos ' + p.estoque + '</small>' : '');
  }
  // no balcão, tocar no número abre o teclado para digitar a quantidade
  function qtdHtml(id, n) { return balcao() ? '<button type="button" class="tb-qtd" data-a="b-qtd" data-id="' + esc(id) + '" aria-label="Digitar a quantidade">' + n + '</button>' : '<b>' + n + '</b>'; }
  function telaInicio() {
    var cats = catsComProduto();
    if (!cats.length) return '<div class="tt-vazio"><img src="' + LOGO + '" alt=""><h2>Estamos repondo o estoque</h2><p>Peça no balcão, por favor.</p></div>';
    var grandes = cats.filter(function (c) { return c.grande; }), outras = cats.filter(function (c) { return !c.grande; });
    var vitrinePode = function (p) { return catDe(p).id !== 'tab' && !/^(carvao|papel|fosforo|ficha|prudence|bic-)/.test(p.id); };
    var top = S.vendidos.map(function (id) { return S.porId[id]; }).filter(Boolean).filter(vitrinePode).slice(0, 10);
    if (top.length < 6) top = top.concat(S.prods.filter(function (p) { return top.indexOf(p) < 0 && vitrinePode(p); }).slice(0, 10 - top.length));
    return '<section class="tt-boas"><h1>O que vai ser hoje?</h1><p>Toque numa categoria. Tudo bem gelado, é só retirar no balcão.</p></section>' + vitrine3d(top) +
      '<section class="tt-cats-g">' + grandes.map(tileCat).join('') + '</section>' +
      (outras.length ? '<section class="tt-cats-p">' + outras.map(tileCat).join('') + '</section>' : '') +
      '';
  }
  /* vitrine 3D giratória: gira sozinha, gira com o dedo, toque adiciona */
  function vitrine3d(lista) {
    lista = lista.slice(0, 10);
    if (lista.length < 3) return '';
    // anel com 10 lugares: com poucos produtos, eles se repetem para a vitrine ficar cheia
    var n = Math.max(lista.length, 10), itens = [];
    for (var i = 0; i < n; i++) itens.push(lista[i % lista.length]);
    var r = Math.round(106 / Math.tan(Math.PI / n));
    return '<section class="tt-vitrine"><div class="tt-vit-cab"><h2>🔥 Mais pedidos na K10</h2><small>Gire com o dedo · toque para adicionar</small></div>' +
      '<div class="tt-c3d" id="ttC3d"><div class="tt-c3d-anel" style="--n:' + n + ';--r:' + r + 'px">' + itens.map(function (p, k) {
        return '<button type="button" class="tt-c3d-item" style="--i:' + k + '" data-a="mais" data-id="' + esc(p.id) + '" aria-label="Adicionar ' + esc(p.nome) + '">' +
          '<span class="tt-c3d-mais" aria-hidden="true">+</span><span class="tt-c3d-foto">' + imgProd(p) + '</span><b>' + esc(p.nome) + '</b><em>' + money(p.preco) + '</em></button>';
      }).join('') + '</div><span class="tt-c3d-chao"></span></div></section>';
  }
  // vitrine: gira um produto de cada vez e para alinhada (parada, a foto da frente fica nítida)
  var C3 = { giro: 0, alvo: 0, vel: 0, arrasta: false, x0: 0, g0: 0, movido: 0, ultimo: 0, raf: 0, ultX: 0, ultT: 0, passo: 36 };
  function girarVitrine() {
    cancelAnimationFrame(C3.raf);
    var caixa = document.getElementById('ttC3d'); if (!caixa) return;
    var anel = caixa.firstElementChild, itens = Array.prototype.slice.call(anel.children), n = itens.length;
    var r = parseFloat(anel.style.getPropertyValue('--r')) || 300;
    C3.passo = 360 / n; C3.giro = C3.alvo = Math.round(C3.giro / C3.passo) * C3.passo; C3.ultimo = Date.now();
    var ultimoDesenho = null;
    function desenhar() {
      if (ultimoDesenho === C3.giro) return;
      ultimoDesenho = C3.giro;
      anel.style.transform = 'translateZ(' + (-r) + 'px) rotateY(' + C3.giro.toFixed(3) + 'deg)';
      for (var i = 0; i < n; i++) {
        var ang = ((i * C3.passo + C3.giro) % 360 + 360) % 360, c = Math.cos(ang * Math.PI / 180);
        var it = itens[i]; it.style.opacity = (.25 + .75 * Math.max(0, (c + .35) / 1.35)).toFixed(2);
        it.style.pointerEvents = c > .55 ? 'auto' : 'none';
      }
    }
    function quadro() {
      if (!caixa.isConnected) return;
      var agora = Date.now();
      if (!C3.arrasta) {
        if (Math.abs(C3.vel) > .4) { C3.giro += C3.vel; C3.vel *= .92; C3.alvo = Math.round(C3.giro / C3.passo) * C3.passo; C3.ultimo = agora; }
        else {
          C3.vel = 0;
          if (C3.giro === C3.alvo && agora - C3.ultimo > 3200) { C3.alvo -= C3.passo; C3.ultimo = agora; }
          var d = C3.alvo - C3.giro;
          if (Math.abs(d) < .05) C3.giro = C3.alvo; else C3.giro += d * .1;
        }
      }
      desenhar();
      C3.raf = requestAnimationFrame(quadro);
    }
    quadro();
  }
  function tileCat(c) {
    var l = c.semFoto ? [] : prodsDa(c).slice(0, 3);
    var fotos = l.length === 3 ? [l[1], l[0], l[2]] : l;
    if (!fotos.length) {
      return '<button type="button" class="tt-cat' + (c.grande ? '' : ' tt-cat-p') + '" data-a="cat" data-id="' + c.id + '" style="--c:' + c.cor + '">' +
        '<span class="tt-cat-prat" aria-hidden="true"></span><span class="tt-cat-fotos n1"><img src="' + ilustracaoUrl(c.id, c.cor) + '" alt="" class="tt-ilus"></span>' +
        '<span class="tt-cat-txt"><b>' + esc(c.nome) + '</b>' + (c.sub ? '<small>' + esc(c.sub) + '</small>' : '') + '</span></button>';
    }
    return '<button type="button" class="tt-cat' + (c.grande ? '' : ' tt-cat-p') + '" data-a="cat" data-id="' + c.id + '" style="--c:' + c.cor + '">' +
      '<span class="tt-cat-prat" aria-hidden="true"></span><span class="tt-cat-fotos n' + fotos.length + '">' + fotos.map(function (p) { return imgProd(p); }).join('') + '</span>' +
      '<span class="tt-cat-txt"><b>' + esc(c.nome) + '</b>' + (c.sub ? '<small>' + esc(c.sub) + '</small>' : '') + '</span></button>';
  }
  function telaCategoria() {
    var c = catPorId(S.cat) || OUTROS, l = prodsDa(c);
    return '<div class="tt-cat-topo" style="--c:' + c.cor + '"><button type="button" class="tt-voltar" data-a="inicio">← Início</button><h1>' + esc(c.nome) + '</h1></div>' +
      '<nav class="tt-chips">' + catsComProduto().map(function (x) {
        return '<button type="button" data-a="cat" data-id="' + x.id + '" class="' + (x.id === c.id ? 'on' : '') + '" style="--c:' + x.cor + '">' + esc(x.nome) + '</button>';
      }).join('') + '</nav>' +
      (l.length ? '<section class="tt-grade">' + l.map(function (p) { return cartaoProd(p, false); }).join('') + '</section>' :
        '<div class="tt-vazio"><h2>Acabou por enquanto</h2><p>Veja as outras categorias.</p></div>');
  }
  function carrinhoHtml() {
    var ls = linhas(), n = contaItens(), tot = totalCarrinho(), b = balcao();
    return '<div class="tt-cart-cab" data-a="cart-abrir"><span class="tt-cart-ico">' + (S.comanda ? '🍽️' : '🛒') + '<i id="ttCartN">' + n + '</i></span><div><b>' +
      (S.comanda ? esc(S.comanda.nome) : b ? 'Venda' : 'Seu carrinho') + '</b><small>' +
      (n ? n + (n === 1 ? ' item' : ' itens') : 'vazio') + (S.comanda ? ' · <span id="tbCmSt">' + statusComanda() + '</span>' : '') + '</small></div><span class="tt-cart-seta">' + (S.cartAberto ? '▾' : '▴') + '</span></div>' +
      '<div class="tt-cart-lista">' + (ls.length ? ls.map(function (l) {
        return '<div class="tt-cl" data-linha="' + esc(l.p.id) + '"><img src="' + foto(l.p.id) + '" alt="" onerror="this.onerror=null;this.src=\'' + LOGO + '\'"><div class="tt-cl-t"><b>' + esc(l.p.nome) + '</b><small>' + money(l.p.preco) + ' cada</small></div>' +
          '<div class="tt-step tt-step-p"><button type="button" data-a="menos" data-id="' + esc(l.p.id) + '" aria-label="Tirar um">−</button>' + qtdHtml(l.p.id, l.q) + '<button type="button" data-a="mais" data-id="' + esc(l.p.id) + '" aria-label="Pôr mais um"' + (l.q >= limite(l.p) ? ' disabled' : '') + '>+</button></div>' +
          '<span class="tt-cl-v">' + money(l.total) + '</span></div>';
      }).join('') + (S.comanda ? '' : '<button type="button" class="tt-limpar" data-a="limpar">Esvaziar carrinho</button>') :
        '<div class="tt-cart-vazio"><span>' + (S.comanda ? '🍽️' : '🛒') + '</span><p>Toque em <b>+ Adicionar</b> nos produtos<br>ou <b>passe o código de barras</b> no leitor.</p></div>') + '</div>' +
      '<div class="tt-cart-pe"><div class="tt-total"><span>Total</span><b>' + money(tot) + '</b></div>' +
      '<button type="button" class="tt-btn tt-btn-go tt-finalizar" data-a="finalizar"' + (n ? '' : ' disabled') + '>' + (S.comanda ? 'Fechar conta' : b ? 'Receber' : 'Finalizar compra') + '</button>' +
      (b ? rodapeCarrinhoB() : '') + '</div>';
  }
  function telaLoja() {
    var b = balcao();
    return '<div class="tt-loja' + (b ? ' tb' : '') + (S.cartAberto ? ' cart-aberto' : '') + '">' +
      (b ? cabBalcao() : '<header class="tt-cab">' + logoBtn() + '<div class="tt-cab-t"><b>Autoatendimento K10</b><small>Escolha · pague na maquininha · retire no balcão</small></div>' +
      '<button type="button" class="tt-cab-ini" data-a="inicio">🏠 Início</button><button type="button" class="tt-cab-eq" data-a="menu" aria-label="Menu da equipe e caixa">🔒</button></header>') +
      '<main class="tt-main" id="ttMain">' + (b ? avisoCaixaB() : '') + (S.cat ? telaCategoria() : b ? telaInicioBalcao() : telaInicio()) + '</main>' +
      '<aside class="tt-cart" id="ttCart">' + carrinhoHtml() + '</aside>' +
      '<div class="tt-toast" id="ttToast" hidden></div></div>';
  }

  /* pagamento */
  function resumoItens(itens) {
    return '<ul class="tt-res">' + itens.map(function (i) { return '<li><span>' + i.q + '×</span><b>' + esc(i.nome) + '</b><em>' + money(i.total) + '</em></li>'; }).join('') + '</ul>';
  }
  function itensDoCarrinho() { return linhas().map(function (l) { return { nome: l.p.nome, q: l.q, total: l.total }; }); }
  function telaPagar() {
    var tot = totalCarrinho();
    return '<div class="tt-ov tt-pagar"><div class="tt-ov-box">' +
      '<h1>Como você quer pagar?</h1><p class="tt-ov-sub">Total do pedido</p><div class="tt-ov-total">' + money(tot) + '</div>' +
      '<div class="tt-formas">' + ['pix', 'debito', 'credito', 'dinheiro'].map(function (f) {
        var semMaq = f !== 'dinheiro' && S.dados && !S.dados.pronto;
        return '<button type="button" class="tt-forma f-' + f + '" data-a="forma" data-id="' + f + '"' + (S.enviando || semMaq ? ' disabled' : '') + '><span class="tt-forma-ico">' + FORMAS[f].ico + '</span><b>' + FORMAS[f].nome + '</b>' +
          '<small>' + (f === 'pix' ? 'QR Code na maquininha' : f === 'dinheiro' ? 'pague no balcão' : 'na maquininha') + '</small></button>';
      }).join('') + '</div>' +
      (S.enviando ? '<p class="tt-enviando"><span class="tt-spin"></span> Enviando para a maquininha…</p>' : '') +
      (S.erroPagar ? '<p class="tt-erro">' + esc(S.erroPagar) + '</p>' : '') +
      '<details class="tt-det"><summary>Ver itens (' + contaItens() + ')</summary>' + resumoItens(itensDoCarrinho()) + '</details>' +
      '<button type="button" class="tt-btn tt-btn-sec" data-a="voltar-cart"' + (S.enviando ? ' disabled' : '') + '>← Voltar ao carrinho</button></div></div>';
  }
  function restante() {
    if (!S.cob || !S.cob.criado_em) return '';
    var fim = S.cob.prazo_em ? new Date(S.cob.prazo_em).getTime() : new Date(S.cob.criado_em).getTime() + 5 * 60000, s = Math.max(0, Math.round((fim - Date.now()) / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function telaAguardando() {
    var c = S.cob, f = FORMAS[c.forma] || FORMAS.debito, pt = null, partesH = '';
    if (c.forma === 'misto' && c.pagamentos) {
      // venda dividida: mostra a parte que está na maquininha e como está cada parte
      var daMaq = c.pagamentos.filter(function (x) { return FMAQ.indexOf(x.forma) >= 0 && !x.manual; });
      pt = c.pagamentos[c.parte_atual] || daMaq.filter(function (x) { return x.status !== 'pago'; })[0] || null;
      if (pt) f = FORMAS[pt.forma] || FORMAS.debito;
      partesH = '<ul class="tb-mx-l tb-mx-prog">' + c.pagamentos.map(function (x, i) {
        var maq = FMAQ.indexOf(x.forma) >= 0 && !x.manual, st = x.status === 'pago' ? '✅' : i === c.parte_atual ? '⏳' : maq ? '•' : '🕒';
        return '<li class="' + (i === c.parte_atual ? 'agora' : x.status === 'pago' ? 'ok' : '') + '"><span>' + st + ' ' + FORMAS[x.forma].ico + ' ' + esc(FORMAS[x.forma].nome) + (x.manual ? ' (à mão)' : '') +
          (i === c.parte_atual ? ' <em class="tb-chip">na maquininha</em>' : !maq && x.status !== 'pago' ? ' <small>entra no fim</small>' : '') + '</span><b>' + money(x.valor) + '</b></li>';
      }).join('') + '</ul>';
      if (pt) { var n = daMaq.indexOf(pt) + 1; f = { nome: f.nome + ' · parte ' + n + ' de ' + daMaq.length, dica: f.dica }; }
    }
    return '<div class="tt-ov tt-aguarda"><div class="tt-ov-box">' +
      '<div class="tt-maq3d" aria-hidden="true"><div class="tt-maq"><span class="tt-maq-tela">' + ((pt ? pt.forma : c.forma) === 'pix' ? QR : '<i class="tt-cartao"></i>') + '</span><span class="tt-maq-teclas"></span></div></div>' +
      '<h1>Pague na maquininha</h1><p class="tt-ov-sub">' + esc(f.nome) + ' · ' + money(pt ? pt.valor : c.total) + '</p>' + partesH +
      '<p class="tt-dica">' + esc(f.dica) + '</p>' +
      '<div class="tt-aguarda-st"><span class="tt-spin"></span> <span id="ttAguardaTxt">' + (c.mp_status === 'at_terminal' ? 'A maquininha está esperando o seu pagamento…' : 'Enviando para a maquininha…') + '</span></div>' +
      '<p class="tt-tempo">Pedido <b>' + esc(c.codigo) + '</b> · tempo para pagar: <b id="ttTempo">' + restante() + '</b></p>' +
      (S.avisoCancelar ? '<p class="tt-erro">' + esc(S.avisoCancelar) + '</p>' : '') +
      '<button type="button" class="tt-btn tt-btn-sec" data-a="desistir"' + (S.cancelando ? ' disabled' : '') + '>' + (S.cancelando ? 'Cancelando…' : pt ? 'Cancelar esta parte' : 'Cancelar compra') + '</button></div></div>';
  }
  function telaPago() {
    var c = S.cob, f = FORMAS[c.forma] || FORMAS.debito;
    return '<div class="tt-ov tt-pago"><div class="tt-ov-box">' +
      '<div class="tt-ok" aria-hidden="true">✓</div><h1>Pagamento aprovado!</h1>' +
      '<div class="tt-ticket"><span class="tt-ticket-l">Número do seu pedido</span><div class="tt-ticket-n">' + esc(c.codigo) + '</div>' +
      resumoItens(c.itens || []) + '<div class="tt-ticket-tot"><span>Total · ' + esc(f.nome) + '</span><b>' + money(c.total) + '</b></div>' +
      '<small>' + esc(horaAgora()) + ' · K10 Mercearia e Distribuidora</small></div>' +
      '<p class="tt-retire">Mostre este número no <b>balcão</b> para retirar os seus produtos.<br>A maquininha imprime o comprovante com o mesmo número.</p>' +
      '<button type="button" class="tt-btn tt-btn-go" data-a="concluir">Concluir</button><p class="tt-auto">Volta sozinho em <b id="ttAuto">' + PAGO_S + '</b> s</p></div></div>';
  }
  function telaDinheiro() {
    var c = S.cob;
    return '<div class="tt-ov tt-pago tt-dinheiro"><div class="tt-ov-box">' +
      '<div class="tt-ok tt-ok-din" aria-hidden="true">💵</div><h1>Pague no balcão</h1>' +
      '<div class="tt-ticket tt-ticket-din"><span class="tt-ticket-l">Número do seu pedido</span><div class="tt-ticket-n">' + esc(c.codigo) + '</div>' +
      resumoItens(c.itens || []) + '<div class="tt-ticket-tot"><span>Total · Dinheiro</span><b>' + money(c.total) + '</b></div>' +
      '<small>' + esc(horaAgora()) + ' · K10 Mercearia e Distribuidora</small></div>' +
      '<p class="tt-retire">Mostre este número no <b>balcão</b> e pague <b>' + money(c.total) + '</b> em dinheiro.<br>Os seus produtos são entregues lá, na hora.</p>' +
      '<button type="button" class="tt-btn tt-btn-go" data-a="concluir">Concluir</button><p class="tt-auto">Volta sozinho em <b id="ttAuto">' + PAGO_S + '</b> s</p></div></div>';
  }
  function telaFalha() {
    var c = S.cob || {}, msg = c.mensagem || 'O pagamento não foi aprovado.';
    var titulo = c.status === 'expirado' ? 'O tempo para pagar acabou' : c.status === 'cancelado' ? 'Compra cancelada' : c.status === 'verificar' ? (c.forma === 'misto' && balcao() ? 'Venda cancelada · devolva ao cliente' : 'Procure o atendente') : 'Pagamento não aprovado';
    return '<div class="tt-ov tt-falha"><div class="tt-ov-box"><div class="tt-x" aria-hidden="true">!</div><h1>' + esc(titulo) + '</h1><p class="tt-dica">' + esc(msg) + '</p>' +
      '<p class="tt-ov-sub">Seu carrinho continua guardado.</p>' +
      '<div class="tt-ov-acoes"><button type="button" class="tt-btn tt-btn-go" data-a="tentar">Tentar de novo</button>' +
      '<button type="button" class="tt-btn tt-btn-sec" data-a="voltar-cart">Voltar ao carrinho</button></div></div></div>';
  }
  function telaAinda() {
    var s = Math.max(0, Math.ceil((S.avisoAte - Date.now()) / 1000));
    return '<div class="tt-ov tt-ainda" id="ttAinda"><div class="tt-ov-box"><h1>Ainda está aí?</h1><p class="tt-dica">Toque na tela para continuar comprando.</p>' +
      '<div class="tt-ainda-n" id="ttAindaN">' + s + '</div><p class="tt-ov-sub">Depois disso o carrinho é esvaziado.</p>' +
      '<button type="button" class="tt-btn tt-btn-go" data-a="continuar">Continuar comprando</button></div></div>';
  }
  function menuEquipe() {
    if (balcao()) {
      return '<div class="tt-ov tt-menu" id="ttMenu"><div class="tt-ov-box"><h1>Menu</h1>' +
        '<p class="tt-ov-sub">Conectado como <b>' + esc(S.usuario.nome || '—') + '</b> · Balcão ' + esc(nomeLoja()) + '</p>' +
        '<p class="tt-ov-sub tt-mini">' + S.prods.length + ' produtos' + (S.dados && S.dados.maquininha ? ' · maquininha ' + esc(S.dados.maquininha) : '') + '</p>' +
        '<div class="tt-ov-acoes tt-col"><button type="button" class="tt-btn tt-btn-go" data-a="b-caixa">💰 Meu caixa · abrir, conferir e fechar</button>' +
        (S.lojas.length > 1 ? '<button type="button" class="tt-btn" data-a="b-trocar-loja">🏪 Trocar de loja (agora: ' + esc(nomeLoja()) + ')</button>' : '') +
        '<button type="button" class="tt-btn" data-a="b-senha">🔑 Trocar minha senha</button>' +
        '<button type="button" class="tt-btn" data-a="m-trocar">' + (S.confirmaTrocar ? 'Toque de novo para trocar de usuário' : '👤 Trocar de usuário') + '</button>' +
        '<div class="tt-menu-lin"><button type="button" class="tt-btn tt-btn-sec" data-a="m-recarregar">🔄 Recarregar</button>' +
        '<button type="button" class="tt-btn tt-btn-sec" data-a="m-cheia">⛶ Tela cheia</button></div>' +
        '<button type="button" class="tt-btn tt-btn-sec" data-a="m-fechar">Fechar</button></div></div></div>';
    }
    return '<div class="tt-ov tt-menu" id="ttMenu"><div class="tt-ov-box"><h1>Menu da equipe</h1>' +
      '<p class="tt-ov-sub">Conectado como <b>' + esc(S.usuario.nome || '—') + '</b>' + (S.dados ? ' · caixa ' + (S.dados.caixa_aberto ? '<b class="tt-ok-t">aberto</b>' : '<b class="tt-mal-t">fechado</b>') : '') + '</p>' +
      '<p class="tt-ov-sub tt-mini">Atualizado ' + (S.carregadoEm ? new Date(S.carregadoEm).toLocaleTimeString('pt-BR', { timeZone: 'America/Cuiaba', hour: '2-digit', minute: '2-digit' }) : '—') + ' · ' + S.prods.length + ' produtos no totem' + (S.dados && !S.dados.pronto ? ' · <b>sem maquininha</b>' : '') + '</p>' +
      '<div class="tt-ov-acoes tt-col"><button type="button" class="tt-btn tt-btn-go" data-a="m-caixa">💰 Caixa · abrir, conferir e fechar</button>' +
      '<button type="button" class="tt-btn" data-a="m-trocar">' + (S.confirmaTrocar ? 'Toque de novo para trocar de usuário' : '👤 Trocar de usuário') + '</button>' +
      '<div class="tt-menu-lin"><button type="button" class="tt-btn tt-btn-sec" data-a="m-recarregar">🔄 Recarregar</button>' +
      '<button type="button" class="tt-btn tt-btn-sec" data-a="m-cheia">⛶ Tela cheia</button></div>' +
      '<button type="button" class="tt-btn tt-btn-sec" data-a="m-fechar">Fechar</button></div></div></div>';
  }

  /* ---------------- caixa no próprio totem (pede usuário e senha) ---------------- */
  function cxResumo(r) {
    var f = (r && r.formas) || {};
    return '<ul class="tt-cx-res">' + ['pix', 'debito', 'credito', 'dinheiro'].map(function (k) {
      var x = f[k] || { qtd: 0, total: 0 };
      return '<li><span>' + FORMAS[k].ico + ' ' + FORMAS[k].nome + ' <small>(' + x.qtd + ')</small></span><b>' + money(x.total) + '</b></li>';
    }).join('') + '<li class="tt-cx-tot"><span>Total vendido</span><b>' + money(r ? r.total : 0) + '</b></li>' +
      '<li><span>Troco inicial</span><b>' + money(r ? r.troco_inicial : 0) + '</b></li>' +
      '<li class="tt-cx-tot"><span>Deve ter na gaveta (dinheiro)</span><b>' + money(r ? r.esperado_dinheiro : 0) + '</b></li></ul>';
  }
  function cxConferencia(dif) {
    if (dif === null) return '<p class="tt-cx-conf">Digite quanto tem na gaveta para conferir.</p>';
    if (dif === 0) return '<p class="tt-cx-conf ok">✅ O caixa bateu!</p>';
    return '<p class="tt-cx-conf ' + (dif < 0 ? 'falta' : 'sobra') + '">' + (dif < 0 ? '⚠️ Está faltando ' + money(-dif) : '💰 Está sobrando ' + money(dif)) + '</p>';
  }
  function centavosDe(txt) {
    var t = String(txt || '').trim().replace(/[R$\s]/g, '');
    if (!t) return null;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    var n = Number(t);
    return isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
  }
  function telaCaixa() {
    var X = S.cx, h = '<div class="tt-ov tt-caixa" id="ttCaixa"><div class="tt-ov-box">';
    if (X.etapa === 'login') {
      h += '<h1>💰 Caixa do totem</h1><p class="tt-ov-sub">Entre com o seu usuário e senha (CEO ou equipe K10).</p>' +
        '<form id="ttCxLogin" class="tt-cx-form" autocomplete="off"><label>Usuário<input name="login" value="' + esc(X.login || X.loginSugerido || '') + '" autocapitalize="none" spellcheck="false" required></label>' +
        '<label>Senha<span class="tt-pw"><input name="senha" type="password" autocomplete="off" required><button type="button" class="tt-olho" data-a="olho" aria-label="Mostrar senha">👁</button></span></label>' +
        (X.erro ? '<p class="tt-erro">' + esc(X.erro) + '</p>' : '') +
        '<div class="tt-ov-acoes"><button class="tt-btn tt-btn-go" type="submit"' + (X.ocupado ? ' disabled' : '') + '>' + (X.ocupado ? 'Conferindo…' : 'Entrar no caixa') + '</button>' +
        '<button type="button" class="tt-btn tt-btn-sec" data-a="cx-sair">Voltar</button></div></form></div></div>';
      return h;
    }
    var d = X.dados || {}, cx = d.caixa;
    h += '<div class="tt-cx-cab"><h1>💰 Caixa do totem</h1><span>👤 ' + esc((d.operador || {}).nome || '') + '</span></div>';
    if (X.fechado) {
      var r = X.fechado.resumo || {}, dif = r.diferenca || 0;
      h += '<div class="tt-cx-final ' + (dif === 0 ? 'ok' : dif < 0 ? 'falta' : 'sobra') + '"><b>' + (dif === 0 ? '✅ O caixa bateu!' : dif < 0 ? '⚠️ Faltou ' + money(-dif) : '💰 Sobrou ' + money(dif)) + '</b>' +
        '<span>Devia ter ' + money(r.esperado_dinheiro) + ' em dinheiro · contado ' + money(r.contado) + '</span></div>' + cxResumo(r) +
        '<p class="tt-ov-sub">Caixa fechado. O relatório fica no portal do CEO (aba Totem K10).</p>' +
        '<div class="tt-ov-acoes"><button type="button" class="tt-btn tt-btn-go" data-a="cx-sair">Concluir</button></div></div></div>';
      return h;
    }
    if (X.erro) h += '<p class="tt-erro">' + esc(X.erro) + '</p>';
    if (!cx) {
      h += '<div class="tt-cx-bloco"><b>🔒 Caixa fechado</b><p>O totem só vende com o caixa aberto.</p>' +
        '<form id="ttCxAbrir" class="tt-cx-form"><label>Troco inicial na gaveta<input name="troco" inputmode="decimal" placeholder="R$ 0,00" autocomplete="off"></label>' +
        '<button class="tt-btn tt-btn-go" type="submit"' + (X.ocupado ? ' disabled' : '') + '>🔓 Abrir caixa</button></form></div>';
    } else {
      var r2 = cx.resumo || {}, contado = centavosDe(X.contado), difer = contado === null || isNaN(contado) ? null : contado - (r2.esperado_dinheiro || 0);
      h += '<p class="tt-ov-sub">Aberto em ' + new Date(cx.aberto_em).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' por ' + esc(cx.aberto_por || '') + '</p>' +
        cxResumo(r2) +
        ((d.a_receber || []).length ? '<h3 class="tt-cx-h">💵 Receber em dinheiro</h3>' + d.a_receber.map(function (c) {
          return '<div class="tt-cx-ped din"><div><b>' + esc(c.codigo) + '</b> · ' + money(c.total) + '<small>' + esc((c.itens || []).map(function (i) { return i.q + '× ' + i.nome; }).join(', ')) + '</small></div>' +
            '<div class="tt-cx-bts"><button type="button" class="tt-btn tt-btn-go" data-a="cx-receber" data-id="' + esc(c.id) + '">Recebi</button><button type="button" class="tt-btn tt-btn-sec" data-a="cx-cancelar" data-id="' + esc(c.id) + '">Cancelar</button></div></div>';
        }).join('') : '') +
        ((d.pendentes || []).length ? '<h3 class="tt-cx-h">✅ Pagos para entregar</h3>' + d.pendentes.map(function (c) {
          return '<div class="tt-cx-ped"><div><b>' + esc(c.codigo) + '</b> · ' + money(c.total) + ' · ' + esc(formaTxt(c)) + '<small>' + esc((c.itens || []).map(function (i) { return i.q + '× ' + i.nome; }).join(', ')) + '</small></div>' +
            '<div class="tt-cx-bts"><button type="button" class="tt-btn" data-a="cx-entregue" data-id="' + esc(c.id) + '">Entregue</button></div></div>';
        }).join('') : '') +
        '<form id="ttCxFechar" class="tt-cx-form tt-cx-fechar"><h3 class="tt-cx-h">🧮 Conferir e fechar</h3>' +
        '<label>Dinheiro contado na gaveta<input name="contado" id="ttCxContado" inputmode="decimal" placeholder="R$ 0,00" autocomplete="off" value="' + esc(X.contado || '') + '"></label>' +
        '<div id="ttCxConf">' + cxConferencia(difer) + '</div>' +
        '<label>Observação (opcional)<input name="obs" maxlength="300" autocomplete="off" value="' + esc(X.obs || '') + '"></label>' +
        '<button class="tt-btn tt-btn-perigo" type="submit"' + (X.ocupado ? ' disabled' : '') + '>' + (X.confirma ? 'Toque de novo para FECHAR o caixa' : '🔒 Fechar o caixa') + '</button></form>';
    }
    h += '<div class="tt-ov-acoes"><button type="button" class="tt-btn tt-btn-sec" data-a="cx-atualizar">🔄 Atualizar</button><button type="button" class="tt-btn tt-btn-sec" data-a="cx-sair">Sair do caixa</button></div></div></div>';
    return h;
  }
  async function cxApi(acao, extra) {
    var X = S.cx;
    return api(acao, Object.assign({ login: X.login, senha: X.senha }, extra || {}));
  }
  async function cxCarregar() {
    var X = S.cx; X.ocupado = true;
    try { X.dados = await cxApi('caixa_ver'); X.erro = ''; }
    catch (e) { X.erro = e.message; if (e.dados && e.dados.senha === false) { X.etapa = 'login'; X.senha = ''; } }
    X.ocupado = false; X.ate = Date.now() + 180000;
  }
  function cxRender() {
    var a = document.activeElement, id = a && a.id, pos = null;
    try { pos = a && typeof a.selectionStart === 'number' ? a.selectionStart : null; } catch (e) { pos = null; }
    var velho = document.getElementById('ttCaixa'), tmp = document.createElement('div'); tmp.innerHTML = telaCaixa();
    if (velho) velho.replaceWith(tmp.firstElementChild); else root.appendChild(tmp.firstElementChild);
    if (id) { var n = document.getElementById(id); if (n) { n.focus(); try { if (pos !== null) n.setSelectionRange(pos, pos); } catch (e) { /* campo */ } } }
  }
  function cxSair() {
    S.cx = null; S.menu = false;
    if (S.tela === 'atrair' || S.tela === 'loja') recarregarSilencioso().then(function () { render(); });
    render();
  }

  /* ======================= BALCÃO =======================
     Funcionário (K10 ou K11) no computador, no celular ou no tablet, com o próprio usuário:
     vende na loja dele, no caixa dele, com comandas, fiado e desconto. O totem (usuário "totem") continua igual. */
  var LKEY = 'k10-balcao-loja';
  var NOME_LOJA = { k10: 'K10', k11: 'K11' };
  var MESAS = 12;
  function balcao() { return S.modo === 'balcao'; }
  function nomeLoja(l) { return NOME_LOJA[l || S.loja] || String(l || S.loja || '').toUpperCase(); }
  function hora(iso) { return iso ? new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Cuiaba', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function dataHora(iso) { return iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function ha(iso) {
    var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 1 ? 'agora' : m < 60 ? 'há ' + m + ' min' : 'há ' + Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }
  function caixaAbertoB() { return !!(S.dados && S.dados.caixa_aberto); }
  function naPoint() { return !!(S.dados && S.dados.pronto); }   // o servidor diz se a maquininha DESTA loja está pronta
  // maquininhas por loja: cada loja tem a sua. 02/12/2026: a da K11 fica em outra conta do Mercado Pago (MP_K11_ACCESS_TOKEN).
  var MAQ_LOJA = { k10: 'Point Pro 3 · K10', k11: 'Maquininha · K11' };
  function maqDaLoja(l) { l = l || S.loja; return (l === S.loja && S.dados && S.dados.maquininha) || MAQ_LOJA[l] || ('Maquininha da ' + nomeLoja(l)); }
  function abrirMaq(forma) {
    S.mq = { forma: forma || (S.pg && S.pg.forma) || null, verificando: false, msg: '', confirmaManual: false };
    S.ov = 'maq'; render();
  }
  function telaMaq() {
    var M = S.mq || {}, lojas = ['k10', 'k11'], aqui = S.loja;
    lojas.sort(function (a, b) { return (a === aqui ? 0 : 1) - (b === aqui ? 0 : 1); });
    var cards = lojas.map(function (l) {
      var minha = l === aqui, ok = minha ? naPoint() : false;
      var st = minha ? (ok ? '✅ Conectada e pronta' : '⚠️ Não conectada') : 'Fica na ' + nomeLoja(l);
      return '<div class="tb-maq' + (minha ? ' tb-maq-aqui' : '') + '" style="border:2px solid ' + (minha ? (ok ? '#2bd65a' : '#ffb020') : 'rgba(255,255,255,.15)') + ';border-radius:14px;padding:12px 14px;margin:8px 0;' + (minha ? '' : 'opacity:.7;') + '">' +
        '<b>💳 ' + esc(maqDaLoja(l)) + '</b>' + (minha ? ' <em class="tb-chip">esta loja</em>' : '') +
        '<small style="display:block;margin-top:4px">' + esc(st) + '</small></div>';
    }).join('');
    var passos =
      '<ol class="tb-nota" style="text-align:left;margin:8px 0 8px 18px;padding:0">' +
        '<li>Confira se a maquininha da ' + esc(nomeLoja(aqui)) + ' está <b>ligada</b> e com <b>internet</b> (Wi-Fi ou chip).</li>' +
        '<li>Ela precisa estar no <b>modo PDV</b> (o CEO liga no Portal › Autoatendimento › Maquininhas' + (aqui === 'k11' ? ', no bloco da K11' : '') + '). Depois, desligue e ligue a maquininha.</li>' +
        '<li>Toque em <b>Verificar de novo</b>.</li></ol>';
    return '<div class="tt-ov tb-ov" id="tbOv"><div class="tt-ov-box tb-box"><div class="tb-box-cab"><h1>💳 Conectar maquininha</h1><button type="button" class="tb-x" data-a="b-maq-voltar" aria-label="Fechar">✕</button></div>' +
      '<p class="tb-nota">' + (M.forma && FORMAS[M.forma] ? '<b>' + esc(FORMAS[M.forma].nome) + '</b> · ' : '') + 'A venda <b>não foi finalizada</b>. Para cobrar no cartão ou no Pix, a maquininha da ' + esc(nomeLoja(aqui)) + ' precisa estar conectada.</p>' +
      cards + passos +
      (M.msg ? '<p class="tt-erro">' + esc(M.msg) + '</p>' : '') +
      '<div class="tt-ov-acoes tt-col">' +
      '<button type="button" class="tt-btn tt-btn-go" data-a="b-maq-verificar"' + (M.verificando ? ' disabled' : '') + '>' + (M.verificando ? 'Verificando…' : '🔄 Verificar de novo') + '</button>' +
      '<button type="button" class="tt-btn" data-a="b-maq-manual">' + (M.confirmaManual ? 'Toque de novo: já cobrei em outra maquininha' : '✋ Já cobrei em outra maquininha (lançar à mão)') + '</button>' +
      '<button type="button" class="tt-btn tt-btn-sec" data-a="b-maq-voltar">← Escolher outra forma</button></div></div></div>';
  }
  function hojeTxt() { return new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10); }    // data de hoje em Cuiabá
  function diasDepois(dia, n) { var d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function mesesDepois(dia, n) {
    var p = dia.split('-').map(Number), ult = new Date(Date.UTC(p[0], p[1] - 1 + n + 1, 0)).getUTCDate();
    return new Date(Date.UTC(p[0], p[1] - 1 + n, Math.min(p[2], ult), 12)).toISOString().slice(0, 10);
  }
  function diaMes(dia) { var p = String(dia || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }
  function dataBr(dia) { var p = String(dia || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function parcelasPrevia(valor, n, primeiro, intervalo) {
    var l = [], base = Math.floor(valor / n), sobra = valor - base * n;
    for (var i = 0; i < n; i++) l.push({ n: i + 1, valor: base + (i === n - 1 ? sobra : 0), vencimento: intervalo === 'mensal' ? mesesDepois(primeiro, i) : diasDepois(primeiro, i * (intervalo === 'quinzenal' ? 15 : 7)) });
    return l;
  }
  function msgCobranca(c, ac) {
    var pix = (S.dados && S.dados.pix) || {}, nome = String(c.nome || '').trim().split(/\s+/)[0] || '';
    var l = ['Olá, ' + nome + '! Aqui é da ' + nomeLoja() + '.', '', 'O seu saldo no fiado está em *' + money(c.saldo) + '*.'];
    var px = ac && ac.proxima;
    if (px) l.push('Parcela ' + px.n + ' de ' + ac.total_parcelas + ': *' + money(px.falta) + '*, ' + (px.vencida ? 'venceu em ' : 'vence em ') + dataBr(px.vencimento) + '.');
    if (pix.chave) {
      l.push('', 'Para pagar no Pix:', 'Chave' + (pix.tipo ? ' (' + pix.tipo + ')' : '') + ': ' + pix.chave);
      if (pix.nome) l.push('Nome: ' + pix.nome);
      l.push('Depois é só mandar o comprovante por aqui.');
    }
    l.push('', 'Obrigado!');
    return l.join('\n').replace(/\u00a0/g, ' ');
  }
  // abre o WhatsApp em outra aba sem sair do autoatendimento (window.open com 'noopener' devolve null e fazia a página sair)
  function abrirFora(url) { var lk = document.createElement('a'); lk.href = url; lk.target = '_blank'; lk.rel = 'noopener noreferrer'; document.body.appendChild(lk); lk.click(); lk.remove(); }
  async function cobrarWhats() {
    var F = S.fd, c = F && F.sel; if (!c || !c.telefone) return;
    var url = 'https://wa.me/55' + String(c.telefone).replace(/\D/g, '') + '?text=' + encodeURIComponent(msgCobranca(c, F.acordoRes || c.acordo));
    abrirFora(url);
    try { await api('fiado_cobrado', { id: c.id }); c.cobrado_em = new Date().toISOString(); c.cobrado_por = S.usuario.nome; ovRender(); } catch (e) { /* o WhatsApp já abriu */ }
  }
  function telefoneFmt(t) { var d = String(t || ''); return d.length === 11 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d.length === 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6) : d; }
  function trocarNo(id, html) {
    var a = document.activeElement, foco = a && a.id, pos = null;
    try { pos = a && typeof a.selectionStart === 'number' ? a.selectionStart : null; } catch (e) { pos = null; }
    var velho = document.getElementById(id), tmp = document.createElement('div'); tmp.innerHTML = html;
    var novo = tmp.firstElementChild; if (!novo) return;
    if (velho) { novo.classList.add('sem-anim'); var y = velho.querySelector('.tt-ov-box'); y = y ? y.scrollTop : 0; velho.replaceWith(novo); var nb = novo.querySelector('.tt-ov-box'); if (nb && y) nb.scrollTop = y; }
    else root.appendChild(novo);
    if (foco) { var n = document.getElementById(foco); if (n && n !== document.activeElement) { n.focus(); try { if (pos !== null) n.setSelectionRange(pos, pos); } catch (e) { /* campo */ } } }
  }
  function campoCeo(id, msg, oculto) {
    return '<div class="tb-ceo" id="' + id + '"' + (oculto ? ' hidden' : '') + '><b>🔐 Autorização do CEO</b><p class="tb-ceo-msg">' + esc(msg || 'O CEO digita o usuário e a senha dele aqui.') + '</p>' +
      '<div class="tb-ceo-g"><label>Usuário do CEO<input name="ceo_login" autocapitalize="none" spellcheck="false" autocomplete="off"></label>' +
      '<label>Senha do CEO<span class="tt-pw"><input name="ceo_senha" type="password" autocomplete="new-password"><button type="button" class="tt-olho" data-a="olho" aria-label="Mostrar senha">👁</button></span></label></div></div>';
  }
  function ceoDoForm(f) {
    var l = f && f.ceo_login ? String(f.ceo_login.value || '').trim().toLowerCase() : '', s = f && f.ceo_senha ? String(f.ceo_senha.value || '') : '';
    return l && s ? { login: l, senha: s } : null;
  }

  /* ---------- cabeçalho, aviso do caixa e busca ---------- */
  function cabBalcao() {
    var cx = S.dados && S.dados.caixa;
    return '<header class="tt-cab tb-cab">' + logoBtn() +
      '<div class="tt-cab-t"><b>Balcão ' + esc(nomeLoja()) + '</b><small>' + esc(S.usuario.nome || '') + ' · ' +
      (cx ? 'caixa aberto às ' + hora(cx.aberto_em) : '<span class="tb-fechado">caixa fechado</span>') + '</small></div>' +
      '<nav class="tb-acoes">' +
      '<button type="button" class="tb-bt" data-a="b-comandas" title="Mesas e comandas"><span class="tb-ico">🍽️</span><span class="tb-tx">Comandas</span><i id="tbCmN"' + (S.cmN ? '' : ' hidden') + '>' + S.cmN + '</i></button>' +
      '<button type="button" class="tb-bt" data-a="b-fiado" title="Fiado"><span class="tb-ico">📒</span><span class="tb-tx">Fiado</span></button>' +
      '<button type="button" class="tb-bt' + (cx ? '' : ' tb-alerta') + '" data-a="b-caixa" title="Meu caixa"><span class="tb-ico">💰</span><span class="tb-tx">Caixa</span></button>' +
      '<button type="button" class="tb-bt" data-a="menu" title="Menu" aria-label="Menu"><span class="tb-ico">☰</span></button></nav></header>';
  }
  function avisoCaixaB() {
    if (caixaAbertoB()) return '';
    return '<div class="tb-aviso"><div><b>🔒 Seu caixa da ' + esc(nomeLoja()) + ' está fechado</b><small>Abra o caixa para receber. Dá para montar o carrinho e lançar nas comandas antes.</small></div>' +
      '<button type="button" class="tt-btn tt-btn-go" data-a="b-caixa">Abrir caixa</button></div>';
  }
  function buscarProdutos(t) {
    var s = semAc(t).trim(); if (!s) return [];
    var dig = s.replace(/\D/g, ''), partes = s.split(/\s+/);
    return S.prods.filter(function (p) {
      if (dig.length >= 4 && p.ean && p.ean.indexOf(dig) >= 0) return true;
      var n = semAc(p.nome + ' ' + (p.marca || '') + ' ' + (p.descricao || ''));
      return partes.every(function (x) { return n.indexOf(x) >= 0; });
    }).slice(0, 60);
  }
  function resultadoBusca() {
    var l = buscarProdutos(S.busca || '');
    if (!S.busca) return '';
    return l.length ? '<section class="tt-grade tb-grade">' + l.map(function (p) { return cartaoProd(p, false); }).join('') + '</section>' :
      '<div class="tt-vazio tb-vazio"><h2>Nada encontrado</h2><p>Confira o nome ou passe o código de barras.</p></div>';
  }
  function telaInicioBalcao() {
    var cats = catsComProduto();
    return '<div class="tb-buscar"><span>🔎</span><input id="tbBusca" type="search" placeholder="Buscar pelo nome, código ou foto 📷" value="' + esc(S.busca || '') + '" autocomplete="off" spellcheck="false" enterkeyhint="search">' +
      (S.busca ? '<button type="button" data-a="b-limpa-busca" aria-label="Limpar busca">✕</button>' : '') +
      '<button type="button" class="tb-foto-bt" data-a="b-foto" title="Buscar por foto" aria-label="Buscar por foto">📷<span class="tb-tx">Foto</span></button>' +
      '<input type="file" id="tbFotoIn" accept="image/*" capture="environment" hidden></div>' +
      '<div id="tbRes">' + resultadoBusca() + '</div>' +
      (cats.length ? '<section class="tt-cats-g tb-cats"' + (S.busca ? ' hidden' : '') + '>' + cats.map(tileCat).join('') + '</section>' :
        '<div class="tt-vazio"><h2>Sem produtos</h2><p>Nenhum produto com preço na ' + esc(nomeLoja()) + '.</p></div>');
  }
  function rodapeCarrinhoB() {
    if (S.comanda) {
      return '<div class="tb-cart-acoes"><button type="button" class="tb-mini" data-a="b-com-sair">💾 Guardar e sair da comanda</button>' +
        '<button type="button" class="tb-mini tb-mini-perigo" data-a="b-com-cancelar">Cancelar comanda</button></div>';
    }
    return contaItens() ? '<div class="tb-cart-acoes"><button type="button" class="tb-mini" data-a="b-comandas">🍽️ Lançar numa comanda</button></div>' : '';
  }
  function statusComanda() {
    if (!S.comanda) return '';
    return S.cmSalvando ? 'salvando…' : S.cmSuja ? 'alterada' : S.cmErro ? '⚠️ não salvou' : 'salva ✓';
  }

  /* ---------- comandas ---------- */
  async function contarComandas() {
    if (!balcao()) return;
    try {
      var j = await api('comandas', { loja: S.loja });
      S.cmLista = j.comandas || []; S.cmN = S.cmLista.length;
      var i = document.getElementById('tbCmN'); if (i) { i.textContent = S.cmN; i.hidden = !S.cmN; }
      if (S.ov === 'comandas' && S.cm && !S.cm.ocupado) { S.cm.lista = S.cmLista; S.cm.carregando = false; ovRender(); }
    } catch (e) { if (S.ov === 'comandas' && S.cm) { S.cm.carregando = false; S.cm.erro = e.message; ovRender(); } }
  }
  function abrirComandas() {
    S.cm = { lista: S.cmLista || null, carregando: true, erro: '', juntar: !S.comanda && contaItens() > 0 };
    S.ov = 'comandas'; render(); contarComandas();
  }
  function telaComandas() {
    var C = S.cm || {}, l = C.lista || [], ocup = {};
    l.forEach(function (c) { ocup[semAc(c.nome)] = c; });
    var h = '<div class="tt-ov tb-ov" id="tbOv"><div class="tt-ov-box tb-box"><div class="tb-box-cab"><h1>🍽️ Comandas · ' + esc(nomeLoja()) + '</h1><button type="button" class="tb-x" data-a="b-fechar" aria-label="Fechar">✕</button></div>';
    if (C.juntar) h += '<p class="tb-nota">Escolha a comanda para lançar os <b>' + contaItens() + ' itens</b> do carrinho, ou abra uma nova.</p>';
    h += '<form id="ttBComNova" class="tb-nova" autocomplete="off"><label>Abrir comanda<input name="nome" maxlength="40" placeholder="Mesa ou nome do cliente" enterkeyhint="go"></label><button class="tt-btn" type="submit"' + (C.ocupado ? ' disabled' : '') + '>Abrir</button></form>';
    h += '<div class="tb-mesas">';
    for (var i = 1; i <= MESAS; i++) {
      var c = ocup[semAc('Mesa ' + i)];
      h += '<button type="button" class="tb-mesa' + (c ? ' ocupada' : '') + '" data-a="b-mesa" data-id="Mesa ' + i + '"><b>' + i + '</b><small>' + (c ? money(c.total) : 'livre') + '</small></button>';
    }
    h += '</div>';
    if (C.erro) h += '<p class="tt-erro">' + esc(C.erro) + '</p>';
    h += '<h3 class="tb-h">Abertas agora</h3>';
    if (C.carregando && !C.lista) h += '<p class="tb-nota"><span class="tt-spin"></span> Carregando…</p>';
    else if (!l.length) h += '<p class="tb-nota">Nenhuma comanda aberta.</p>';
    else h += '<div class="tb-coms">' + l.map(function (c) {
      return '<button type="button" class="tb-com' + (S.comanda && S.comanda.id === c.id ? ' on' : '') + '" data-a="b-com" data-id="' + esc(c.id) + '"><b>' + esc(c.nome) + '</b><span>' + c.qtd + (c.qtd === 1 ? ' item' : ' itens') + ' · <em>' + money(c.total) + '</em></span>' +
        '<small>aberta ' + esc(ha(c.aberta_em)) + (c.aberta_por ? ' por ' + esc(c.aberta_por) : '') + '</small></button>';
    }).join('') + '</div>';
    return h + '</div></div>';
  }
  function itensDaComanda(c) { var o = {}; (c.itens || []).forEach(function (i) { if (i.q > 0) o[i.id] = i.q; }); return o; }
  async function entrarComanda(c, juntar) {
    if (S.comanda && S.comanda.id !== c.id) await salvarComandaAgora();
    var base = itensDaComanda(c);
    if (juntar) Object.keys(S.cart).forEach(function (id) { if (S.cart[id] > 0) base[id] = (base[id] || 0) + S.cart[id]; });
    S.comanda = { id: c.id, nome: c.nome, versao: c.versao, codigo: c.codigo };
    S.cart = base; S.cmSuja = !!juntar; S.cmErro = false; S.ov = null; S.cm = null; S.cat = null; S.busca = '';
    render();
    if (juntar) await salvarComandaAgora();
    toast('🍽️ ' + c.nome + (juntar ? ': itens lançados' : ''));
  }
  async function abrirComandaNome(nome) {
    var C = S.cm || (S.cm = {});
    var ex = (C.lista || []).filter(function (c) { return semAc(c.nome) === semAc(nome); })[0];
    if (ex) { await entrarComanda(ex, C.juntar); return; }
    C.ocupado = true; C.erro = ''; ovRender();
    try { var j = await api('comanda_abrir', { loja: S.loja, nome: nome }); C.ocupado = false; await entrarComanda(j.comanda, C.juntar); contarComandas(); }
    catch (e) { C.ocupado = false; C.erro = e.message; ovRender(); }
  }
  function agendarComanda() {
    if (!S.comanda) return;
    S.cmSuja = true; atualizarStatusComanda();
    clearTimeout(S.cmT); S.cmT = setTimeout(function () { salvarComandaAgora(); }, 700);
  }
  function atualizarStatusComanda() { var el = document.getElementById('tbCmSt'); if (el) el.textContent = statusComanda(); }
  function salvarComandaAgora() {
    clearTimeout(S.cmT);
    S.cmP = (S.cmP || Promise.resolve()).then(async function () {
      var cm = S.comanda;
      if (!cm || !S.cmSuja) return;
      var itens = Object.keys(S.cart).filter(function (id) { return S.cart[id] > 0; }).map(function (id) { return { id: id, q: S.cart[id] }; });
      S.cmSalvando = true; S.cmSuja = false; atualizarStatusComanda();
      try {
        var j = await api('comanda_itens', { id: cm.id, versao: cm.versao, itens: itens });
        if (S.comanda && S.comanda.id === cm.id) { S.comanda.versao = j.comanda.versao; S.cmErro = false; }
      } catch (e) {
        var d = e.dados || {};
        if (d.conflito && d.comanda && S.comanda && S.comanda.id === cm.id) {
          S.comanda.versao = d.comanda.versao; S.cart = itensDaComanda(d.comanda); S.cmSuja = false; S.cmErro = false;
          if (S.tela === 'loja' && !S.ov) render(); toast(e.message);
        } else if (d.comanda_encerrada) {
          S.comanda = null; S.cart = {}; S.cmSuja = false; if (S.tela === 'loja') render(); toast(e.message);
        } else { S.cmErro = true; S.cmSuja = true; toast('⚠️ A comanda não salvou: ' + e.message); }
      }
      S.cmSalvando = false; atualizarStatusComanda();
      contarComandas();
    });
    return S.cmP;
  }
  async function sairComanda() {
    var n = S.comanda && S.comanda.nome;
    await salvarComandaAgora();
    if (S.cmErro) { toast('⚠️ A comanda ainda não salvou. Tente de novo.'); return; }
    S.comanda = null; S.cart = {}; S.cartAberto = false; render(); toast('💾 ' + (n || 'Comanda') + ' guardada');
  }
  function telaCancelarComanda() {
    var tem = contaItens() > 0;
    return '<div class="tt-ov tb-ov" id="tbOv"><form class="tt-ov-box tb-box" id="ttBComCancelar" autocomplete="off"><div class="tb-box-cab"><h1>Cancelar ' + esc(S.comanda ? S.comanda.nome : 'comanda') + '?</h1><button type="button" class="tb-x" data-a="b-fechar" aria-label="Fechar">✕</button></div>' +
      '<p class="tb-nota">' + (tem ? 'A comanda tem <b>' + contaItens() + ' itens (' + money(totalCarrinho()) + ')</b>. Cancelar uma comanda com itens precisa da senha do CEO.' : 'A comanda está vazia.') + '</p>' +
      '<label class="tb-campo">Motivo<input name="motivo" maxlength="200" placeholder="Ex.: lançada errado, cliente foi embora"></label>' +
      (tem ? campoCeo('tbCeoCm') : '') + (S.cmCancErro ? '<p class="tt-erro">' + esc(S.cmCancErro) + '</p>' : '') +
      '<div class="tt-ov-acoes"><button class="tt-btn tt-btn-perigo" type="submit">Cancelar a comanda</button><button type="button" class="tt-btn tt-btn-sec" data-a="b-fechar">Voltar</button></div></form></div>';
  }

  /* ---------- pagamento no balcão ---------- */
  function novoPg() { return { forma: null, dTipo: 'valor', dVal: '', dMotivo: '', desc: false, ac: false, aVal: '', aMotivo: '', aSenha: '', recebido: '', manual: false, fBusca: '', fLista: null, fCli: null, fVenc: '', ceo: false, erro: '', enviando: false, partes: [], mxForma: 'pix', mxVal: '', mxErro: '' }; }
  function pgCalc() {
    var pg = S.pg || novoPg(), sub = totalCarrinho(), d = 0, invalido = false;
    if (pg.desc && String(pg.dVal || '').trim()) {
      if (pg.dTipo === 'pct') { var pct = Number(String(pg.dVal).replace(',', '.')); if (isFinite(pct) && pct > 0) d = Math.round(sub * pct / 100); else invalido = true; }
      else { var v = centavosDe(pg.dVal); if (v !== null && !isNaN(v)) d = v; else invalido = true; }
    }
    if (d >= sub && d > 0) invalido = true;
    var a = 0, aInvalido = false;
    if (pg.ac && String(pg.aVal || '').trim()) { var av = centavosDe(pg.aVal); if (av !== null && !isNaN(av)) a = av; else aInvalido = true; }
    if (a > sub) aInvalido = true;
    if (aInvalido) a = 0;
    var maxPct = (S.dados && S.dados.desconto_max_pct) || 0, maxSem = Math.floor(sub * maxPct / 100);
    var total = Math.max(0, sub - (invalido ? 0 : d) + a), rec = centavosDe(pg.recebido);
    var misto = pg.forma === 'misto', pts = misto ? (pg.partes || []) : [];
    var din = misto ? somaL(pts, function (x) { return x.forma === 'dinheiro'; }) : pg.forma === 'dinheiro' ? total : 0;
    var fiadoV = misto ? somaL(pts, function (x) { return x.forma === 'fiado'; }) : pg.forma === 'fiado' ? total : 0;
    var cli = pg.fCli, fiadoCeo = fiadoV > 0 && !!cli && (cli.bloqueado || cli.limite <= 0 || cli.saldo + fiadoV > cli.limite);
    return { sub: sub, d: invalido ? 0 : d, a: a, aInvalido: aInvalido, total: total, maxPct: maxPct, maxSem: maxSem, invalido: invalido, descCeo: !invalido && d > maxSem, fiadoCeo: fiadoCeo,
      din: din, fiado: fiadoV, falta: misto ? total - somaL(pts) : 0,
      troco: din > 0 && rec !== null && !isNaN(rec) ? rec - din : null };
  }
  function rotuloConfirma(k) {
    var f = S.pg.forma, v = money(k.total);
    if (!f) return 'Escolha como o cliente vai pagar';
    if (f === 'misto') {
      var l = S.pg.partes || [];
      if (k.falta > 0) return l.length ? 'Falta dividir ' + money(k.falta) : 'Coloque as partes (forma e valor)';
      if (k.falta < 0) return 'As partes passam ' + money(-k.falta) + ' do total';
      if (l.length < 2) return 'Coloque pelo menos 2 partes';
      if (k.fiado && !S.pg.fCli) return 'Escolha o cliente do fiado';
      if (l.some(function (x) { return FMAQ.indexOf(x.forma) >= 0; }) && !S.pg.manual && !naPoint()) return '💳 Conectar a maquininha para cobrar';
      return 'Receber ' + v + ' · ' + l.map(function (x) { return FORMAS[x.forma].nome; }).join(' + ');
    }
    if (f === 'dinheiro') return 'Confirmar ' + v + ' em dinheiro';
    if (f === 'fiado') return S.pg.fCli ? 'Lançar ' + v + ' no fiado' : 'Escolha o cliente do fiado';
    if (naPoint() && !S.pg.manual) return 'Enviar ' + v + ' para a maquininha';
    if (!S.pg.manual) return '💳 Conectar a maquininha para cobrar';
    return 'Confirmar ' + v + ' no ' + FORMAS[f].nome;
  }
  function blocoFiadoPg() {
    var pg = S.pg, c = pg.fCli;
    if (c) {
      var disp = Math.max(0, c.limite - c.saldo);
      return '<div class="tb-fcli on"><div><b>' + esc(c.nome) + '</b><small>' + esc(telefoneFmt(c.telefone)) + '</small></div>' +
        '<dl><div><dt>Deve</dt><dd>' + money(c.saldo) + '</dd></div><div><dt>Limite</dt><dd>' + (c.limite ? money(c.limite) : '—') + '</dd></div><div><dt>Disponível</dt><dd>' + money(disp) + '</dd></div></dl>' +
        (c.bloqueado ? '<p class="tb-alerta-t">Bloqueado no fiado.</p>' : c.limite <= 0 ? '<p class="tb-alerta-t">Ainda sem limite liberado pelo CEO.</p>' : '') +
        campoVencFiado() +
        '<button type="button" class="tb-mini" data-a="b-ftroca">Trocar cliente</button></div>';
    }
    return '<div class="tb-fbusca"><label class="tb-campo">Cliente do fiado<input id="tbFPgBusca" data-pg="fBusca" value="' + esc(pg.fBusca) + '" placeholder="Nome ou telefone" autocomplete="off"></label>' +
      '<div id="tbFPgLista" class="tb-flista">' + listaClientesHtml(pg.fLista, 'b-fsel', true) + '</div>' +
      '<p class="tb-nota tb-mini-nota">Cliente novo? Cadastre em 📒 Fiado. O limite é liberado pelo CEO.</p></div>';
  }
  /* data de pagamento do fiado (05/12/2026): padrão = hoje + prazo do CEO; gravada logo depois da venda */
  function vencPadrao() { return diasDepois(hojeTxt(), S.prazoFiado || 30); }
  function campoVencFiado() {
    var pg = S.pg; if (!pg) return '';
    if (!pg.fVenc) pg.fVenc = vencPadrao();
    return '<label class="tb-campo tb-fvenc" style="margin-top:10px">📅 Data de pagamento<input type="date" data-pg="fVenc" value="' + esc(pg.fVenc) + '" min="' + esc(hojeTxt()) + '"></label>';
  }
  async function carregarPrazoFiado() {
    if (S.prazoFiado || S.prazoIndo) return;
    S.prazoIndo = true;
    try {
      var tk = await token(false);
      var r = await fetch(BASE + '/rest/v1/rpc/k10_fiado_prazo', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + tk }, body: '{}' });
      var j = r.ok ? await r.json() : null;
      if (typeof j === 'number' && j > 0) S.prazoFiado = j;
    } catch (e) { /* fica 30 dias */ }
    S.prazoIndo = false;
  }
  async function gravarVencFiado(cobId, dia) {
    if (!cobId || !/^\d{4}-\d{2}-\d{2}$/.test(String(dia || ''))) return;
    for (var t = 0; t < 3; t++) {
      try {
        var tk = await token(false);
        var r = await fetch(BASE + '/rest/v1/rpc/k10_fiado_vencimento', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + tk }, body: JSON.stringify({ p_ids: [cobId], p_data: dia }) });
        if (r.ok || r.status === 404) return;            // 404: banco ainda sem a função (fica o prazo padrão)
        if (r.status === 400) { var j = await r.json().catch(function () { return {}; }); if (!/não encontrado/i.test(j.message || '')) { toast('Data do fiado não gravada: ' + (j.message || 'erro')); return; } }
      } catch (e) { /* tenta de novo */ }
      await new Promise(function (ok) { setTimeout(ok, 1500); });
    }
  }
  function listaClientesHtml(l, acao, compacta) {
    if (l === null || l === undefined) return compacta ? '' : '<p class="tb-nota"><span class="tt-spin"></span> Carregando…</p>';
    if (!l.length) return '<p class="tb-nota">Nenhum cliente encontrado.</p>';
    return l.slice(0, compacta ? 8 : 300).map(function (c) {
      var chip = c.situacao === 'bloqueado' ? '<em class="tb-chip mal">bloqueado</em>' : c.situacao === 'aguardando' ? '<em class="tb-chip esp">aguardando o CEO</em>' : c.saldo > c.limite ? '<em class="tb-chip mal">acima do limite</em>' : '';
      var ac = c.acordo && c.acordo.proxima;
      if (ac) chip += ac.vencida ? '<em class="tb-chip mal">parcela vencida</em>' : '<em class="tb-chip">📅 ' + ac.n + '/' + c.acordo.total_parcelas + ' · ' + esc(diaMes(ac.vencimento)) + '</em>';
      return '<button type="button" class="tb-cli" data-a="' + acao + '" data-id="' + esc(c.id) + '"><span><b>' + esc(c.nome) + '</b><small>' + esc(telefoneFmt(c.telefone)) + '</small></span>' +
        '<span class="tb-cli-v"><small>deve</small><b>' + money(c.saldo) + '</b></span>' + chip + '</button>';
    }).join('');
  }
  function mistoPronto(k) {
    var l = (S.pg && S.pg.partes) || [];
    return k.falta === 0 && l.length >= 2 && !(k.fiado && !S.pg.fCli);
  }
  function rotuloAdd(falta) { var v = centavosDe(S.pg && S.pg.mxVal); return '➕ Adicionar ' + (v !== null && !isNaN(v) && v > 0 ? money(v) : money(falta)); }
  /** pagamento dividido: lista das partes, o que falta e a linha para adicionar outra parte */
  function blocoMisto(k) {
    var pg = S.pg, l = pg.partes || [], falta = k.falta;
    var h = '<div class="tb-mx"><div class="tb-mx-st ' + (falta === 0 && l.length ? 'ok' : falta < 0 ? 'mal' : '') + '" id="tbMxSt">' +
      (!l.length ? 'Escolha a forma, digite o valor e toque em Adicionar. Repita até fechar ' + money(k.total) + '.' :
        falta === 0 ? '✅ Fechou ' + money(k.total) + ' em ' + l.length + ' partes' :
        falta > 0 ? 'Falta dividir <b>' + money(falta) + '</b> de ' + money(k.total) : '⚠️ As partes passam <b>' + money(-falta) + '</b> do total. Tire uma parte.') + '</div>';
    if (l.length) {
      h += '<ul class="tb-mx-l">' + l.map(function (x, i) {
        return '<li><span>' + FORMAS[x.forma].ico + ' ' + esc(FORMAS[x.forma].nome) + '</span><b>' + money(x.valor) + '</b>' +
          '<button type="button" class="tb-mx-x" data-a="b-mx-tirar" data-id="' + i + '" aria-label="Tirar esta parte"' + (pg.enviando ? ' disabled' : '') + '>✕</button></li>';
      }).join('') + '</ul>';
    }
    if (falta > 0 && l.length < MAX_PARTES) {
      h += '<div class="tb-mx-add"><div class="tb-seg tb-seg-l tb-mx-seg" role="group" aria-label="Forma desta parte">' + FPARTES.map(function (x) {
        return '<button type="button" class="' + (pg.mxForma === x ? 'on' : '') + '" data-a="b-mx-forma" data-id="' + x + '">' + FORMAS[x].ico + ' ' + FORMAS[x].nome + '</button>';
      }).join('') + '</div>' +
        '<div class="tb-desc-l tb-mx-lin"><span class="tb-rs">R$</span><input id="tbMxVal" data-pg="mxVal" inputmode="decimal" value="' + esc(pg.mxVal) + '" placeholder="' + esc(money(falta).replace(/^R\$\s?/, '')) + ' (o que falta)">' +
        '<button type="button" class="tt-btn tt-btn-go tb-mx-bt" data-a="b-mx-add" id="tbMxAdd">' + esc(rotuloAdd(falta)) + '</button></div>' +
        (pg.mxErro ? '<p class="tt-erro">' + esc(pg.mxErro) + '</p>' : '<p class="tb-nota tb-mini-nota">Sem valor digitado, entra tudo o que falta.</p>') + '</div>';
    }
    if (l.some(function (x) { return x.forma === 'fiado'; })) h += '<div class="tb-det">' + blocoFiadoPg() + '</div>';
    if (k.din) {
      h += '<div class="tb-det"><label class="tb-campo">Dinheiro recebido do cliente (para o troco)<input id="tbRec" data-pg="recebido" inputmode="decimal" value="' + esc(pg.recebido) + '" placeholder="' + money(k.din) + '"></label>' +
        '<p class="tb-troco" id="tbTroco">' + trocoTxt(k) + '</p></div>';
    }
    var nMaq = l.filter(function (x) { return FMAQ.indexOf(x.forma) >= 0; }).length;
    if (nMaq) {
      h += '<div class="tb-det">' + (pg.manual ? '<p class="tb-nota">Lançar à mão: confirme só depois que o cartão/Pix passar na outra maquininha.</p>' :
        naPoint() ? '<p class="tb-nota">' + (nMaq > 1 ? 'As ' + nMaq + ' partes no cartão/Pix vão para a maquininha <b>uma de cada vez</b>.' : 'A parte no cartão/Pix vai para a maquininha.') + ' Dinheiro e fiado entram quando a maquininha aprovar.</p>' :
        '<p class="tb-nota">⚠️ A maquininha da ' + esc(nomeLoja()) + ' não está conectada. <button type="button" class="tb-link" data-a="b-maq">💳 Conectar maquininha</button></p>') +
        '<label class="tb-check"><input type="checkbox" data-pg="manual"' + (pg.manual ? ' checked' : '') + '> Já cobrei o cartão/Pix em outra maquininha (lançar à mão)</label></div>';
    }
    return h + '</div>';
  }
  function addParte() {
    var pg = S.pg; if (!pg || pg.forma !== 'misto') return;
    var k = pgCalc(), l = pg.partes, falta = k.falta, f = pg.mxForma || 'pix';
    var v = String(pg.mxVal || '').trim() ? centavosDe(pg.mxVal) : falta;
    pg.mxErro = '';
    if (v === null || isNaN(v) || v <= 0) pg.mxErro = 'Valor inválido. Ex.: 20,00';
    else if (falta <= 0) pg.mxErro = 'Já fechou o total. Tire uma parte para mudar.';
    else if (v > falta) pg.mxErro = 'Passa do que falta (' + money(falta) + ').';
    else if (l.length >= MAX_PARTES) pg.mxErro = 'No máximo ' + MAX_PARTES + ' partes.';
    if (pg.mxErro) { pgRender(); var i0 = document.getElementById('tbMxVal'); if (i0) i0.focus(); return; }
    // dinheiro e fiado: uma parte só de cada (soma); Pix e cartão: cada parte é uma cobrança na maquininha
    var igual = FMAQ.indexOf(f) < 0 ? l.filter(function (x) { return x.forma === f; })[0] : null;
    if (igual) igual.valor += v; else l.push({ forma: f, valor: v });
    pg.mxVal = ''; pg.erro = ''; S.chave = null;
    // próxima forma sugerida: a seguinte da lista que ainda não foi usada
    var usadas = l.map(function (x) { return x.forma; }), prox = FPARTES.filter(function (x) { return usadas.indexOf(x) < 0; })[0];
    if (prox) pg.mxForma = prox;
    pgRender();
    if (f === 'fiado' && !pg.fCli) { if (pg.fLista === null) buscarClientesPg(); setTimeout(function () { var i = document.getElementById('tbFPgBusca'); if (i) i.focus(); }, 30); }
    else if (f === 'dinheiro') setTimeout(function () { var i = document.getElementById('tbRec'); if (i) i.focus(); }, 30);
    else if (pgCalc().falta > 0) setTimeout(function () { var i = document.getElementById('tbMxVal'); if (i) i.focus(); }, 30);
  }
  function telaPagarBalcao() {
    var pg = S.pg, k = pgCalc(), f = pg.forma;
    var h = '<div class="tt-ov tt-pagar tb-pagar" id="tbPagarOv"><form class="tt-ov-box tb-box" id="ttBPagar" autocomplete="off">' +
      '<div class="tb-box-cab"><h1>Receber</h1><span class="tb-pg-de">' + (S.comanda ? '🍽️ ' + esc(S.comanda.nome) : contaItens() + (contaItens() === 1 ? ' item' : ' itens')) + '</span></div>' +
      '<div class="tb-pg-tot"><div><small>Subtotal</small><b id="tbSub">' + money(k.sub) + '</b></div>' +
      '<div id="tbDescL"' + (k.d ? '' : ' hidden') + '><small>Desconto</small><b class="tb-menos" id="tbDescV">− ' + money(k.d) + '</b></div>' +
      '<div id="tbAcL"' + (k.a ? '' : ' hidden') + '><small>Acréscimo</small><b class="tb-mais" id="tbAcV">+ ' + money(k.a) + '</b></div>' +
      '<div class="tb-pg-total"><small>Total</small><b id="tbTot">' + money(k.total) + '</b></div></div>';
    if (!pg.desc || !pg.ac) h += '<div class="tb-links">' + (pg.desc ? '' : '<button type="button" class="tb-link" data-a="b-desc">🏷️ Dar desconto</button>') +
      (pg.ac ? '' : '<button type="button" class="tb-link" data-a="b-ac">➕ Acréscimo (valor a mais)</button>') + '</div>';
    if (pg.desc) {
      h += '<fieldset class="tb-desc"><legend>🏷️ Desconto</legend><div class="tb-desc-l"><div class="tb-seg" role="group">' +
        '<button type="button" class="' + (pg.dTipo === 'valor' ? 'on' : '') + '" data-a="b-dtipo" data-id="valor">R$</button><button type="button" class="' + (pg.dTipo === 'pct' ? 'on' : '') + '" data-a="b-dtipo" data-id="pct">%</button></div>' +
        '<input id="tbDVal" data-pg="dVal" inputmode="decimal" value="' + esc(pg.dVal) + '" placeholder="' + (pg.dTipo === 'pct' ? 'Ex.: 5' : 'Ex.: 2,00') + '">' +
        '<button type="button" class="tb-mini" data-a="b-desc-tirar">Tirar</button></div>' +
        '<label class="tb-campo">Motivo (opcional)<input id="tbDMot" data-pg="dMotivo" maxlength="120" value="' + esc(pg.dMotivo) + '" placeholder="Ex.: cliente fiel, produto amassado"></label>' +
        '<p class="tb-nota tb-mini-nota" id="tbMax">Até ' + String(k.maxPct).replace('.', ',') + '% (' + money(k.maxSem) + ') sem senha. Acima disso, só com a senha do CEO. O CEO é avisado de todo desconto.</p></fieldset>';
    }
    if (pg.ac) {
      h += '<fieldset class="tb-desc tb-ac"><legend>➕ Acréscimo (valor a mais)</legend><div class="tb-desc-l"><span class="tb-rs">R$</span>' +
        '<input id="tbAVal" data-pg="aVal" inputmode="decimal" value="' + esc(pg.aVal) + '" placeholder="Ex.: 5,00">' +
        '<button type="button" class="tb-mini" data-a="b-ac-tirar">Tirar</button></div>' +
        '<label class="tb-campo">Motivo<input id="tbAMot" data-pg="aMotivo" maxlength="120" value="' + esc(pg.aMotivo) + '" placeholder="Ex.: taxa de entrega, juros do fiado, gelo à parte"></label>' +
        '<label class="tb-campo">Sua senha (' + esc(S.usuario.nome || '') + ') para lançar o acréscimo<span class="tt-pw"><input id="tbASenha" data-pg="aSenha" type="password" autocomplete="off" value="' + esc(pg.aSenha) + '"><button type="button" class="tt-olho" data-a="olho" aria-label="Mostrar senha">👁</button></span></label>' +
        '<p class="tb-nota tb-mini-nota">Fica registrado quem lançou. O CEO é avisado de todo acréscimo.</p></fieldset>';
    }
    h += '<div class="tt-formas tb-formas">' + ['pix', 'debito', 'credito', 'dinheiro', 'fiado', 'misto'].map(function (x) {
      return '<button type="button" class="tt-forma f-' + x + (f === x ? ' on' : '') + '" data-a="b-forma" data-id="' + x + '"' + (pg.enviando ? ' disabled' : '') + '><span class="tt-forma-ico">' + FORMAS[x].ico + '</span><b>' + (x === 'misto' ? 'Dividir' : FORMAS[x].nome) + '</b></button>';
    }).join('') + '</div>';
    if (f === 'misto') h += '<div class="tb-det" id="tbMx">' + blocoMisto(k) + '</div>';
    else if (f === 'dinheiro') {
      h += '<div class="tb-det"><label class="tb-campo">Valor recebido do cliente (para o troco)<input id="tbRec" data-pg="recebido" inputmode="decimal" value="' + esc(pg.recebido) + '" placeholder="' + money(k.total) + '"></label>' +
        '<p class="tb-troco" id="tbTroco">' + trocoTxt(k) + '</p></div>';
    } else if (f === 'fiado') h += '<div class="tb-det">' + blocoFiadoPg() + '</div>';
    else if (f) {
      h += '<div class="tb-det">' + (naPoint() ? '<p class="tb-nota">' + (pg.manual ? 'Lançar à mão: confirme só depois que o pagamento passar na outra maquininha.' : 'Vai para a maquininha <b>' + esc((S.dados && S.dados.maquininha) || 'Point Pro 3') + '</b>. O cliente paga nela.') + '</p>' +
        '<label class="tb-check"><input type="checkbox" data-pg="manual"' + (pg.manual ? ' checked' : '') + '> Já cobrei em outra maquininha (lançar à mão)</label>' :
        (pg.manual ? '<p class="tb-nota">Lançar à mão: confirme só depois que o pagamento passar na outra maquininha.</p>' +
          '<label class="tb-check"><input type="checkbox" data-pg="manual" checked> Já cobrei em outra maquininha (lançar à mão)</label>' :
          '<p class="tb-nota">⚠️ A maquininha da ' + esc(nomeLoja()) + ' não está conectada. <button type="button" class="tb-link" data-a="b-maq">💳 Conectar maquininha</button></p>')) + '</div>';
    }
    h += campoCeo('tbCeo', pg.ceoMsg || '', !(pg.ceo || k.descCeo || k.fiadoCeo));
    if (pg.erro) h += '<p class="tt-erro">' + esc(pg.erro) + '</p>';
    if (pg.enviando) h += '<p class="tt-enviando"><span class="tt-spin"></span> Registrando…</p>';
    h += '<div class="tt-ov-acoes"><button type="submit" class="tt-btn tt-btn-go tb-confirma" id="tbConfirma"' + (!f || pg.enviando || (f === 'fiado' && !pg.fCli) || (f === 'misto' && !mistoPronto(k)) ? ' disabled' : '') + '>' + esc(rotuloConfirma(k)) + '</button>' +
      '<button type="button" class="tt-btn tt-btn-sec" data-a="voltar-cart"' + (pg.enviando ? ' disabled' : '') + '>← Voltar</button></div></form></div>';
    return h;
  }
  function trocoTxt(k) {
    if (k.troco === null) return 'Sem valor digitado: entra ' + money(k.din || k.total) + ' exatos.';
    if (k.troco < 0) return '⚠️ Faltam ' + money(-k.troco);
    return 'Troco: <b>' + money(k.troco) + '</b>';
  }
  function pgRender() {
    if (S.tela === 'pagar' && balcao()) trocarNo('tbPagarOv', telaPagarBalcao());
    else if (S.tela === 'parcial' && balcao()) trocarNo('tbParcialOv', telaParcial());
  }
  function pgAtualizar() {
    var k = pgCalc(), pg = S.pg, $ = function (id) { return document.getElementById(id); };
    if ($('tbSub')) $('tbSub').textContent = money(k.sub);
    if ($('tbDescL')) { $('tbDescL').hidden = !k.d; $('tbDescV').textContent = '− ' + money(k.d); }
    if ($('tbAcL')) { $('tbAcL').hidden = !k.a; $('tbAcV').textContent = '+ ' + money(k.a); }
    if ($('tbTot')) $('tbTot').textContent = money(k.total);
    if ($('tbTroco')) $('tbTroco').innerHTML = trocoTxt(k);
    if ($('tbCeo')) $('tbCeo').hidden = !(pg.ceo || k.descCeo || k.fiadoCeo);
    if (S.tela === 'parcial') { var bp = $('tbPxOk'); if (bp) bp.textContent = rotuloParcial(); if ($('tbPxTroco')) $('tbPxTroco').innerHTML = trocoParcial(); return; }
    var b = $('tbConfirma'); if (b) { b.textContent = rotuloConfirma(k); if (pg.forma === 'misto') b.disabled = !!pg.enviando || !mistoPronto(k); }
    if ($('tbMxAdd')) $('tbMxAdd').textContent = rotuloAdd(k.falta);
  }
  var fTimer = 0;
  function buscarClientesPg() {
    clearTimeout(fTimer);
    fTimer = setTimeout(async function () {
      var pg = S.pg; if (!pg) return;
      try { var j = await api('fiado_clientes', { busca: pg.fBusca }); if (S.pg !== pg) return; pg.fLista = j.clientes || []; }
      catch (e) { pg.fLista = []; }
      var el = document.getElementById('tbFPgLista'); if (el) el.innerHTML = listaClientesHtml(pg.fLista, 'b-fsel', true);
    }, 300);
  }
  async function pagarBalcao(f) {
    var pg = S.pg, k = pgCalc();
    if (!pg || !pg.forma || pg.enviando) return;
    // Enter no valor da parte = Adicionar (não finaliza a venda)
    if (pg.forma === 'misto' && document.activeElement && document.activeElement.id === 'tbMxVal') { addParte(); return; }
    if (!caixaAbertoB()) { pg.erro = 'Abra o seu caixa antes de receber (botão 💰 Caixa).'; pgRender(); return; }
    if (k.invalido) { pg.erro = 'Confira o desconto: ele não pode ser igual ou maior que a venda.'; pgRender(); return; }
    if (k.aInvalido) { pg.erro = 'Confira o acréscimo: digite o valor em reais (até o valor da venda). Ex.: 5,00'; pgRender(); return; }
    if (k.a && !pg.aSenha) { pg.erro = 'Digite a sua senha para lançar o acréscimo.'; pgRender(); var as = document.getElementById('tbASenha'); if (as) as.focus(); return; }
    var corpo = { loja: S.loja, forma: pg.forma };
    if (S.comanda) {
      await salvarComandaAgora();
      if (S.cmErro) { pg.erro = 'A comanda não salvou. Confira a internet e tente de novo.'; pgRender(); return; }
      corpo.comanda_id = S.comanda.id;
    } else corpo.itens = linhas().map(function (l) { return { id: l.p.id, q: l.q }; });
    if (!S.comanda && !corpo.itens.length) { irPara('loja'); return; }
    if (k.d) corpo.desconto = pg.dTipo === 'pct' ? { pct: Number(String(pg.dVal).replace(',', '.')), motivo: pg.dMotivo } : { valor: k.d, motivo: pg.dMotivo };
    if (k.a) corpo.acrescimo = { valor: k.a, motivo: pg.aMotivo, senha: pg.aSenha };
    if (pg.forma === 'misto') {
      if (k.falta !== 0 || (pg.partes || []).length < 2) { pg.erro = k.falta > 0 ? 'Falta dividir ' + money(k.falta) + '.' : k.falta < 0 ? 'As partes passam ' + money(-k.falta) + ' do total. Tire uma parte.' : 'Coloque pelo menos 2 partes.'; pgRender(); return; }
      corpo.pagamentos = pg.partes.map(function (x) { return { forma: x.forma, valor: x.valor }; });
      if (k.din && String(pg.recebido || '').trim()) {
        var rm = centavosDe(pg.recebido);
        if (rm === null || isNaN(rm) || rm < k.din) { pg.erro = 'O dinheiro recebido é menor que a parte em dinheiro (' + money(k.din) + ').'; pgRender(); return; }
        corpo.recebido = rm;
      }
      if (k.fiado) { if (!pg.fCli) { pg.erro = 'Escolha o cliente do fiado.'; pgRender(); return; } corpo.fiado_cliente_id = pg.fCli.id; }
      if (pg.partes.some(function (x) { return FMAQ.indexOf(x.forma) >= 0; })) {
        if (pg.manual) corpo.manual = true;
        else if (!naPoint()) { abrirMaq('misto'); return; }
      }
    }
    if (pg.forma === 'dinheiro' && String(pg.recebido || '').trim()) {
      var r = centavosDe(pg.recebido);
      if (r === null || isNaN(r) || r < k.total) { pg.erro = 'O valor recebido é menor que o total (' + money(k.total) + ').'; pgRender(); return; }
      corpo.recebido = r;
    }
    if (pg.forma === 'fiado') { if (!pg.fCli) { pg.erro = 'Escolha o cliente do fiado.'; pgRender(); return; } corpo.fiado_cliente_id = pg.fCli.id; }
    if (['pix', 'debito', 'credito'].indexOf(pg.forma) >= 0) {
      if (pg.manual) corpo.manual = true;
      else if (!naPoint()) { abrirMaq(pg.forma); return; }   // maquininha desconectada: não finaliza a venda
    }
    var ceo = document.getElementById('tbCeo') && !document.getElementById('tbCeo').hidden ? ceoDoForm(f) : null;
    if ((k.descCeo || k.fiadoCeo || pg.ceo) && !ceo) { pg.ceo = true; pg.erro = 'Falta o usuário e a senha do CEO.'; pgRender(); return; }
    if (ceo) { corpo.autoriza = ceo; corpo.autoriza_fiado = ceo; }
    S.chave = S.chave || uuid(); corpo.chave = S.chave;
    pg.enviando = true; pg.erro = ''; pgRender();
    try {
      var j = await api('cobrar', corpo);
      pg.enviando = false; S.cob = j.cobranca;
      if (S.cob.status === 'pago') { concluirVendaB(); return; }
      if (['falhou', 'cancelado', 'expirado', 'verificar'].indexOf(S.cob.status) >= 0) { S.chave = null; irPara('falha'); return; }
      LS.set(CKEY, { id: S.cob.id, em: Date.now() });
      seguirCobranca();
    } catch (e) {
      pg.enviando = false;
      var d = e.dados || {};
      if (e.status === 401) { sairParaLogin('Sessão expirada. Entre de novo.'); return; }
      if (!e.rede) S.chave = null;
      if (d.cobranca) { S.cob = d.cobranca; S.chave = null; irPara('falha'); return; }
      if (d.precisa_ceo) { pg.ceo = true; pg.ceoMsg = e.message; pg.erro = d.senha === false ? e.message : ''; }
      else pg.erro = e.message;
      if (d.precisa_senha_acrescimo) pg.aSenha = '';
      if (d.caixa_fechado && S.dados) { S.dados.caixa_aberto = false; S.dados.caixa = null; }
      if (d.comanda_encerrada) { S.comanda = null; S.cart = {}; irPara('loja'); toast(e.message); return; }
      if (d.sem_maquininha) { abrirMaq(pg.forma); return; }
      if (d.misto_pendente) { pg.erro = e.message; pgRender(); retomarMisto(d.misto_pendente); return; }
      if (d.indisponivel) { try { await carregar(); } catch (_) { /* segue */ } }
      pgRender();
    }
  }
  function concluirVendaB() {
    LS.set(CKEY, null);
    var c0 = S.cob || {}, temFiado = c0.forma === 'fiado' || (c0.forma === 'misto' && (c0.pagamentos || []).some(function (x) { return x.forma === 'fiado'; }));
    S.venda = { cob: S.cob, fiado: temFiado && S.pg && S.pg.fCli ? S.pg.fCli.nome : temFiado ? 'cliente' : null, comanda: S.comanda ? S.comanda.nome : null, venc: temFiado && S.pg && S.pg.fVenc ? S.pg.fVenc : null };
    if (S.venda.venc && c0.id) gravarVencFiado(c0.id, S.venda.venc);
    S.px = null;
    S.cart = {}; S.chave = null; S.comanda = null; S.cmSuja = false; S.busca = '';
    plim(); vibrar([60, 40, 60]); irPara('pago'); S.fimTela = Date.now() + 30000;
    recarregarSilencioso(); contarComandas();
  }
  function telaPagoBalcao() {
    var V = S.venda || { cob: S.cob || {} }, c = V.cob || {}, f = FORMAS[c.forma] || FORMAS.dinheiro;
    return '<div class="tt-ov tt-pago tb-pago"><div class="tt-ov-box"><div class="tt-ok" aria-hidden="true">✓</div><h1>Venda concluída</h1>' +
      '<div class="tt-ticket"><span class="tt-ticket-l">Pedido</span><div class="tt-ticket-n">' + esc(c.codigo || '') + '</div>' + resumoItens(c.itens || []) +
      (c.desconto ? '<div class="tt-ticket-tot tb-tk-l"><span>Desconto' + (c.desconto_autorizado_por ? ' (autorizado por ' + esc(c.desconto_autorizado_por) + ')' : '') + '</span><b>− ' + money(c.desconto) + '</b></div>' : '') +
      (c.acrescimo ? '<div class="tt-ticket-tot tb-tk-l"><span>Acréscimo' + (c.acrescimo_motivo ? ' (' + esc(c.acrescimo_motivo) + ')' : '') + '</span><b>+ ' + money(c.acrescimo) + '</b></div>' : '') +
      '<div class="tt-ticket-tot"><span>Total · ' + esc(c.forma === 'misto' ? 'dividido' : f.nome) + (c.manual ? ' (à mão)' : '') + '</span><b>' + money(c.total) + '</b></div>' +
      (c.forma === 'misto' ? (c.pagamentos || []).map(function (x) {
        return '<div class="tt-ticket-tot tb-tk-l"><span>' + FORMAS[x.forma].ico + ' ' + esc(FORMAS[x.forma].nome) + (x.manual ? ' (à mão)' : '') + '</span><b>' + money(x.valor) + '</b></div>';
      }).join('') : '') +
      (c.troco ? '<div class="tt-ticket-tot tb-tk-l"><span>Recebido ' + money(c.recebido) + '</span><b>Troco ' + money(c.troco) + '</b></div>' : '') +
      (V.fiado ? '<p class="tb-tk-obs">📒 No fiado de <b>' + esc(V.fiado) + '</b>' + (V.venc ? ' · pagar até <b>' + esc(dataBr(V.venc)) + '</b>' : '') + '</p>' : '') +
      (V.comanda ? '<p class="tb-tk-obs">🍽️ ' + esc(V.comanda) + ' fechada</p>' : '') +
      '<small>' + esc(horaAgora()) + ' · Balcão ' + esc(nomeLoja(c.loja)) + ' · ' + esc(S.usuario.nome || '') + '</small></div>' +
      '<button type="button" class="tt-btn tt-btn-go" data-a="concluir">Nova venda</button><p class="tt-auto">Volta sozinho em <b id="ttAuto">30</b> s</p></div></div>';
  }

  /* ---------- venda dividida parada: falta receber ---------- */
  function rotuloParcial() {
    var c = S.cob || {}, P = S.px || {}, f = P.forma, v = money(c.falta || 0);
    if (!f) return 'Escolha como receber ' + v;
    if (f === 'fiado') return (S.pg && S.pg.fCli) || c.fiado_cliente_id ? 'Lançar ' + v + ' no fiado' : 'Escolha o cliente do fiado';
    if (f === 'dinheiro') return 'Receber ' + v + ' em dinheiro';
    if (S.pg && S.pg.manual) return 'Confirmar ' + v + ' no ' + FORMAS[f].nome + ' (à mão)';
    if (!naPoint()) return '💳 Conectar a maquininha para cobrar';
    return 'Enviar ' + v + ' no ' + FORMAS[f].nome + ' para a maquininha';
  }
  function trocoParcial() {
    var c = S.cob || {}, pg = S.pg || {}, din = somaL(c.pagamentos, function (x) { return x.forma === 'dinheiro' && x.status !== 'pago'; }) + (c.falta || 0), rec = centavosDe(pg.recebido);
    return rec === null || isNaN(rec) ? 'Sem valor digitado: entra ' + money(din) + ' exatos.' : rec < din ? '⚠️ Faltam ' + money(din - rec) : 'Troco: <b>' + money(rec - din) + '</b>';
  }
  function telaParcial() {
    var c = S.cob || {}, pg = S.pg || (S.pg = novoPg()), P = S.px || (S.px = { forma: null, erro: '', enviando: false, confirmaCancelar: false, ceo: false });
    var falta = c.falta || 0, f = P.forma;
    var lista = (c.pagamentos || []).map(function (x) {
      var maq = FMAQ.indexOf(x.forma) >= 0 && !x.manual;
      var st = x.status === 'pago' ? '✅' : maq ? (x.status === 'falhou' ? '❌' : '⏳') : '🕒';
      return '<li class="' + (x.status === 'pago' ? 'ok' : x.status === 'falhou' ? 'mal' : '') + '"><span>' + st + ' ' + FORMAS[x.forma].ico + ' ' + esc(FORMAS[x.forma].nome) + (x.manual ? ' (à mão)' : '') +
        (x.msg ? '<small>' + esc(x.msg) + '</small>' : x.status === 'pago' ? '<small>Pago</small>' : !maq ? '<small>Entra quando fechar a venda</small>' : '<small>Ainda não cobrado</small>') + '</span><b>' + money(x.valor) + '</b></li>';
    }).join('');
    var h = '<div class="tt-ov tt-pagar tb-pagar" id="tbParcialOv"><form class="tt-ov-box tb-box" id="ttBParcial" autocomplete="off">' +
      '<div class="tb-box-cab"><h1>Falta receber ' + money(falta) + '</h1><span class="tb-pg-de">Venda ' + esc(c.codigo || '') + ' · ' + money(c.total) + '</span></div>' +
      '<p class="tb-mx-aviso">⚠️ ' + esc(c.mensagem || 'Uma parte não passou na maquininha.') + ' O que já foi pago continua valendo.</p>' +
      '<ul class="tb-mx-l tb-mx-prog">' + lista + '</ul>' +
      '<p class="tb-mx-tit">Como receber os <b>' + money(falta) + '</b> que faltam?</p>' +
      '<div class="tt-formas tb-formas tb-formas-5">' + FPARTES.map(function (x) {
        return '<button type="button" class="tt-forma f-' + x + (f === x ? ' on' : '') + '" data-a="b-px-forma" data-id="' + x + '"' + (P.enviando ? ' disabled' : '') + '><span class="tt-forma-ico">' + FORMAS[x].ico + '</span><b>' + FORMAS[x].nome + '</b></button>';
      }).join('') + '</div>';
    if (f === 'dinheiro') {
      var din = somaL(c.pagamentos, function (x) { return x.forma === 'dinheiro' && x.status !== 'pago'; }) + falta, rec = centavosDe(pg.recebido);
      h += '<div class="tb-det"><label class="tb-campo">Dinheiro recebido do cliente (para o troco)<input id="tbRec" data-pg="recebido" inputmode="decimal" value="' + esc(pg.recebido) + '" placeholder="' + money(din) + '"></label>' +
        '<p class="tb-troco" id="tbPxTroco">' + trocoParcial() + '</p></div>';
    } else if (f === 'fiado') {
      h += '<div class="tb-det">' + (c.fiado_cliente_id && !pg.fCli ? '<p class="tb-nota">Vai para o fiado do mesmo cliente desta venda.</p>' : blocoFiadoPg()) + '</div>';
    } else if (f) {
      h += '<div class="tb-det">' + (pg.manual ? '<p class="tb-nota">Lançar à mão: confirme só depois que o pagamento passar na outra maquininha.</p>' :
        naPoint() ? '<p class="tb-nota">Vai para a maquininha <b>' + esc((S.dados && S.dados.maquininha) || 'Point') + '</b>. O cliente paga nela.</p>' :
        '<p class="tb-nota">⚠️ A maquininha da ' + esc(nomeLoja()) + ' não está conectada. <button type="button" class="tb-link" data-a="b-maq">💳 Conectar maquininha</button></p>') +
        '<label class="tb-check"><input type="checkbox" data-pg="manual"' + (pg.manual ? ' checked' : '') + '> Já cobrei em outra maquininha (lançar à mão)</label></div>';
    }
    h += campoCeo('tbCeoPx', P.ceoMsg || '', !P.ceo);
    if (P.erro) h += '<p class="tt-erro">' + esc(P.erro) + '</p>';
    if (P.enviando) h += '<p class="tt-enviando"><span class="tt-spin"></span> Registrando…</p>';
    var pagoMaq = c.pago_maquininha || 0;
    h += '<div class="tt-ov-acoes"><button type="submit" class="tt-btn tt-btn-go tb-confirma" id="tbPxOk"' + (!f || P.enviando || (f === 'fiado' && !pg.fCli && !c.fiado_cliente_id) ? ' disabled' : '') + '>' + esc(rotuloParcial()) + '</button>' +
      '<button type="button" class="tt-btn tt-btn-sec tb-px-canc" data-a="b-px-cancelar"' + (P.enviando ? ' disabled' : '') + '>' +
      (P.confirmaCancelar ? (pagoMaq ? 'Toque de novo: cancelar (devolver ' + money(pagoMaq) + ' no app do Mercado Pago)' : 'Toque de novo para cancelar a venda') : '✕ Cancelar a venda') + '</button></div></form></div>';
    return h;
  }
  async function receberParcial(f) {
    var c = S.cob, P = S.px || (S.px = {}), pg = S.pg || (S.pg = novoPg());
    if (!c || !P.forma || P.enviando) return;
    var corpo = { id: c.id, forma: P.forma };
    if (P.forma === 'dinheiro' && String(pg.recebido || '').trim()) {
      var r = centavosDe(pg.recebido); if (r === null || isNaN(r)) { P.erro = 'Valor recebido inválido. Ex.: 50,00'; pgRender(); return; }
      corpo.recebido = r;
    }
    if (P.forma === 'fiado') { if (pg.fCli) corpo.fiado_cliente_id = pg.fCli.id; else if (!c.fiado_cliente_id) { P.erro = 'Escolha o cliente do fiado.'; pgRender(); return; } }
    if (FMAQ.indexOf(P.forma) >= 0) { if (pg.manual) corpo.manual = true; else if (!naPoint()) { abrirMaq(P.forma); return; } }
    var ceo = document.getElementById('tbCeoPx') && !document.getElementById('tbCeoPx').hidden ? ceoDoForm(f) : null;
    if (P.ceo && !ceo) { P.erro = 'Falta o usuário e a senha do CEO.'; pgRender(); return; }
    if (ceo) corpo.autoriza_fiado = ceo;
    P.enviando = true; P.erro = ''; pgRender();
    try {
      var j = await api('misto_parte', corpo);
      P.enviando = false; S.cob = j.cobranca;
      if (S.cob.status === 'aguardando' && !S.cob.travado) { S.px = null; pg.manual = false; pg.recebido = ''; }
      seguirCobranca();
    } catch (e) {
      P.enviando = false; var d = e.dados || {};
      if (e.status === 401) { sairParaLogin('Sessão expirada. Entre de novo.'); return; }
      if (d.precisa_ceo) { P.ceo = true; P.ceoMsg = e.message; P.erro = d.senha === false ? e.message : ''; }
      else if (d.sem_maquininha) { abrirMaq(P.forma); return; }
      else P.erro = e.message;
      if (d.cobranca) S.cob = d.cobranca;
      pgRender();
    }
  }
  async function cancelarParcial() {
    var P = S.px || (S.px = {});
    if (!S.cob || P.enviando) return;
    if (!P.confirmaCancelar) { P.confirmaCancelar = true; pgRender(); return; }
    P.enviando = true; P.erro = ''; pgRender();
    try {
      var j = await api('misto_cancelar', { id: S.cob.id });
      P.enviando = false; S.cob = j.cobranca; S.px = null;
      LS.set(CKEY, null); S.chave = null;
      var guardou = !!S.guardado; restaurarGuardado();
      if (S.cob.status === 'cancelado') { S.cob = null; S.pg = null; irPara('loja'); toast(guardou ? 'Venda cancelada. Voltou o carrinho que estava guardado.' : 'Venda cancelada. O carrinho continua aqui.'); return; }
      irPara('falha');
    } catch (e) { P.enviando = false; P.confirmaCancelar = false; P.erro = e.message; pgRender(); }
  }
  /** voltar para uma venda dividida que ficou pela metade (ex.: ao tentar começar outra venda) */
  async function retomarMisto(id) {
    try {
      var j = await api('situacao', { id: id });
      if (!j.cobranca || j.cobranca.status !== 'aguardando') return;
      // o carrinho de agora fica guardado e volta quando a venda antiga terminar
      if (!S.guardado && (contaItens() || S.comanda)) S.guardado = { cart: S.cart, comanda: S.comanda };
      S.cart = {}; S.comanda = null; S.pg = novoPg(); S.px = null; S.cob = j.cobranca; S.chave = null;
      toast('Termine primeiro a venda ' + (S.cob.codigo || '') + '. O carrinho novo ficou guardado.');
      seguirCobranca();
    } catch (e) { /* fica na tela de pagamento com o aviso */ }
  }
  function restaurarGuardado() {
    if (!S.guardado) return;
    S.cart = S.guardado.cart || {}; S.comanda = S.guardado.comanda || null; S.guardado = null;
  }

  /* ---------- fiado (consultar, cadastrar, receber) ---------- */
  function guardarPagto() {
    var F = S.fd, f = document.getElementById('ttBFPagar'); if (!F || !f) return;
    F.valor = f.valor.value; F.data = f.data.value;
  }
  function limiteFunc() { return S.dados && S.dados.fiado_limite_func != null ? S.dados.fiado_limite_func : 5000; }
  function abrirFiado() { S.fd = { busca: '', lista: null, sel: null, extrato: null, novo: false, erro: '', msg: '', forma: 'dinheiro' }; S.ov = 'fiado'; render(); carregarClientes(); }
  var cTimer = 0;
  function carregarClientes(espera) {
    clearTimeout(cTimer);
    cTimer = setTimeout(async function () {
      var F = S.fd; if (!F) return;
      try { var j = await api('fiado_clientes', { busca: F.busca }); if (S.fd !== F) return; F.lista = j.clientes || []; F.erro = ''; }
      catch (e) { F.lista = []; F.erro = e.message; }
      var el = document.getElementById('tbFLista'); if (el && !F.sel && !F.novo) el.innerHTML = listaClientesHtml(F.lista, 'b-fver', false); else ovRender();
    }, espera || 0);
  }
  async function verCliente(id, manterMsg) {
    var F = S.fd; F.acordo = null; F.acordoRes = null; F.acForm = null; F.sel = (F.lista || []).filter(function (c) { return c.id === id; })[0] || (F.sel && F.sel.id === id ? F.sel : { id: id, nome: '…', saldo: 0, limite: 0 });
    F.extrato = null; F.erro = ''; if (!manterMsg) F.msg = ''; ovRender();
    try { var j = await api('fiado_extrato', { id: id }); if (S.fd !== F) return; F.sel = j.cliente; F.extrato = j.movimentos || []; F.acordo = j.acordo || null; F.acordoRes = j.cliente.acordo || null; }
    catch (e) { F.erro = e.message; F.extrato = []; }
    ovRender();
  }
  function blocoAcordo(A) {
    return '<div class="tb-acordo"><div class="tb-acordo-cab"><b>📅 Combinado: ' + money(A.valor) + ' em ' + A.total_parcelas + 'x</b>' +
      '<button type="button" class="tb-link tb-link-p" data-a="b-facordo-cancelar">' + (S.fd && S.fd.cancAcordo ? 'Toque de novo para cancelar' : 'cancelar') + '</button></div>' +
      '<ul class="tb-parc">' + A.parcelas.map(function (x) {
        var st = x.situacao === 'paga' ? '<em class="tb-chip ok">paga</em>' : x.vencida ? '<em class="tb-chip mal">vencida' + (x.pago ? ' · falta ' + money(x.falta) : '') + '</em>' :
          x.situacao === 'parcial' ? '<em class="tb-chip esp">falta ' + money(x.falta) + '</em>' : '<em class="tb-chip">a vencer</em>';
        return '<li class="' + (x.situacao === 'paga' ? 'paga' : x.vencida ? 'venc' : '') + '"><span><b>' + x.n + 'ª</b> · ' + esc(dataBr(x.vencimento)) + '</span><span>' + money(x.valor) + '</span>' + st + '</li>';
      }).join('') + '</ul><small>Combinado por ' + esc(A.criado_por || '—') + ' em ' + esc(dataHora(A.criado_em)) + '. Os pagamentos quitam as parcelas na ordem.</small></div>';
  }
  function formAcordo(c, A) {
    var valor = centavosDe(A.valor), v = valor === null || isNaN(valor) ? c.saldo : valor, n = Math.max(1, Math.min(12, Number(A.n) || 1));
    var prev = A.primeiro && /^\d{4}-\d{2}-\d{2}$/.test(A.primeiro) && v > 0 ? parcelasPrevia(v, n, A.primeiro, A.intervalo) : [];
    var opt = '';
    for (var i = 1; i <= 12; i++) opt += '<option value="' + i + '"' + (i === n ? ' selected' : '') + '>' + i + 'x</option>';
    return '<form id="ttBFAcordo" class="tb-form tb-acordo" autocomplete="off"><h3 class="tb-h">📅 Combinar o pagamento</h3>' +
      '<div class="tb-g2"><label class="tb-campo">Valor combinado<input name="valor" data-fac="valor" inputmode="decimal" value="' + esc(A.valor) + '" placeholder="' + money(c.saldo) + '"></label>' +
      '<label class="tb-campo">Parcelas<select name="n" data-fac="n">' + opt + '</select></label>' +
      '<label class="tb-campo">' + (n > 1 ? '1ª parcela em' : 'Paga em') + '<input name="primeiro" data-fac="primeiro" type="date" min="' + hojeTxt() + '" value="' + esc(A.primeiro) + '" required></label>' +
      '<label class="tb-campo">De quanto em quanto<select name="intervalo" data-fac="intervalo"' + (n > 1 ? '' : ' disabled') + '>' +
      [['mensal', 'Todo mês'], ['quinzenal', 'A cada 15 dias'], ['semanal', 'Toda semana']].map(function (o) { return '<option value="' + o[0] + '"' + (A.intervalo === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="tbFacPrev">' + (prev.length ? '<ul class="tb-parc">' + prev.map(function (x) { return '<li><span><b>' + x.n + 'ª</b> · ' + esc(dataBr(x.vencimento)) + '</span><span>' + money(x.valor) + '</span></li>'; }).join('') + '</ul>' : '') + '</div>' +
      (A.erro ? '<p class="tt-erro">' + esc(A.erro) + '</p>' : '') +
      '<div class="tt-ov-acoes"><button class="tt-btn tt-btn-go" type="submit"' + (A.ocupado ? ' disabled' : '') + '>Salvar o combinado</button><button type="button" class="tt-btn tt-btn-sec" data-a="b-facordo-sair">Voltar</button></div></form>';
  }
  function telaFiado() {
    var F = S.fd || {}, h = '<div class="tt-ov tb-ov" id="tbOv"><div class="tt-ov-box tb-box"><div class="tb-box-cab"><h1>📒 Fiado</h1><button type="button" class="tb-x" data-a="b-fechar" aria-label="Fechar">✕</button></div>';
    if (F.msg) h += '<p class="tb-ok-t">' + esc(F.msg) + '</p>';
    if (F.erro) h += '<p class="tt-erro">' + esc(F.erro) + '</p>';
    if (F.novo) {
      return h + '<form id="ttBFNovo" class="tb-form" autocomplete="off"><h3 class="tb-h">Novo cliente do fiado</h3>' +
        '<label class="tb-campo">Nome<input name="nome" maxlength="60" required placeholder="Nome e sobrenome ou apelido conhecido"></label>' +
        '<label class="tb-campo">Telefone (WhatsApp)<input name="telefone" inputmode="tel" placeholder="(65) 99999-0000"></label>' +
        '<label class="tb-campo">Observação<input name="obs" maxlength="200" placeholder="Ex.: mora na rua D, vizinho do bar"></label>' +
        (S.dados && S.dados.ceo ? '<label class="tb-campo">Limite do fiado (R$)<input name="limite" inputmode="decimal" placeholder="Ex.: 100,00"></label>' :
          '<label class="tb-campo">Limite do fiado (até ' + money(limiteFunc()) + ')<input name="limite" inputmode="decimal" placeholder="' + money(limiteFunc()) + '"></label>' +
          '<p class="tb-nota">Você libera até <b>' + money(limiteFunc()) + '</b>. Limite maior, só o CEO no portal. Em branco, o cliente fica <b>aguardando o CEO</b>.</p>') +
        '<div class="tt-ov-acoes"><button class="tt-btn tt-btn-go" type="submit">Cadastrar</button><button type="button" class="tt-btn tt-btn-sec" data-a="b-fvoltar">Voltar</button></div></form></div></div>';
    }
    if (F.sel) {
      var c = F.sel, disp = Math.max(0, (c.limite || 0) - (c.saldo || 0));
      h += '<button type="button" class="tb-link" data-a="b-fvoltar">← Todos os clientes</button>' +
        '<div class="tb-fcli on"><div><b>' + esc(c.nome) + '</b><small>' + esc(telefoneFmt(c.telefone)) + (c.obs ? ' · ' + esc(c.obs) : '') + '</small></div>' +
        '<dl><div><dt>Deve</dt><dd>' + money(c.saldo) + '</dd></div><div><dt>Limite</dt><dd>' + (c.limite ? money(c.limite) : '—') + '</dd></div><div><dt>Disponível</dt><dd>' + money(disp) + '</dd></div></dl>' +
        (c.situacao === 'aguardando' ? '<p class="tb-alerta-t">Aguardando o CEO liberar o limite.</p>' : c.situacao === 'bloqueado' ? '<p class="tb-alerta-t">Bloqueado no fiado pelo CEO.</p>' : '') + '</div>';
      // ações: cobrar no WhatsApp e combinar / parcelar
      if (c.saldo > 0) {
        h += '<div class="tb-f-acoes"><button type="button" class="tb-mini tb-zap" data-a="b-fzap"' + (c.telefone ? '' : ' disabled title="Cadastre o telefone do cliente"') + '>💬 Cobrar no WhatsApp</button>' +
          '<button type="button" class="tb-mini" data-a="b-facordo">📅 ' + (F.acordo && !F.acordo.concluido ? 'Refazer o combinado' : 'Combinar / parcelar') + '</button></div>' +
          (c.telefone ? '' : '<p class="tb-nota tb-mini-nota">Sem telefone cadastrado: peça ao cliente e atualize o cadastro para cobrar pelo WhatsApp.</p>') +
          (c.cobrado_em ? '<p class="tb-nota tb-mini-nota">Última cobrança pelo WhatsApp: ' + esc(dataHora(c.cobrado_em)) + (c.cobrado_por ? ' por ' + esc(c.cobrado_por) : '') + '</p>' : '');
      }
      if (F.acForm) h += formAcordo(c, F.acForm);
      else if (F.acordo && !F.acordo.concluido && c.saldo > 0) h += blocoAcordo(F.acordo);
      if (c.saldo > 0) {
        var px = F.acordo && !F.acordo.concluido && F.acordo.proxima, hj = hojeTxt();
        h += '<form id="ttBFPagar" class="tb-form" autocomplete="off"><h3 class="tb-h">Receber pagamento</h3>' +
          '<label class="tb-campo">Valor<input name="valor" id="tbFVal" inputmode="decimal" placeholder="' + money(px ? px.falta : c.saldo) + '" value="' + esc(F.valor || '') + '" required></label>' +
          '<div class="tb-sug">' + (px && px.falta < c.saldo ? '<button type="button" class="tb-mini" data-a="b-fval" data-id="' + px.falta + '">Parcela ' + px.n + ': ' + money(px.falta) + '</button>' : '') +
          '<button type="button" class="tb-mini" data-a="b-fval" data-id="' + c.saldo + '">Tudo: ' + money(c.saldo) + '</button></div>' +
          '<div class="tb-seg tb-seg-l" role="group">' + ['dinheiro', 'pix', 'debito', 'credito'].map(function (x) { return '<button type="button" class="' + (F.forma === x ? 'on' : '') + '" data-a="b-fforma" data-id="' + x + '">' + FORMAS[x].ico + ' ' + FORMAS[x].nome + '</button>'; }).join('') + '</div>' +
          '<label class="tb-campo">Data em que o cliente pagou<input name="data" type="date" value="' + esc(F.data || hj) + '" max="' + hj + '" min="' + diasDepois(hj, -60) + '" required></label>' +
          '<label class="tb-campo">Senha de quem recebeu (' + esc(S.usuario.nome || 'você') + ')<span class="tt-pw"><input name="senha" type="password" autocomplete="off"><button type="button" class="tt-olho" data-a="olho" aria-label="Mostrar senha">👁</button></span></label>' +
          '<p class="tb-nota tb-mini-nota">Sem a senha o pagamento não entra. O valor entra no seu caixa da ' + esc(nomeLoja()) + '.</p>' +
          '<button class="tt-btn tt-btn-go" type="submit"' + (caixaAbertoB() && !F.pagando ? '' : ' disabled') + '>' + (F.pagando ? 'Conferindo…' : 'Confirmar o recebimento') + '</button>' + (caixaAbertoB() ? '' : '<p class="tb-alerta-t">Abra o seu caixa para receber.</p>') + '</form>';
      }
      h += '<h3 class="tb-h">Extrato</h3>' + (F.extrato === null ? '<p class="tb-nota"><span class="tt-spin"></span> Carregando…</p>' : !F.extrato.length ? '<p class="tb-nota">Sem movimentos.</p>' :
        '<ul class="tb-ext">' + F.extrato.slice(0, 30).map(function (m) {
          var compra = m.tipo === 'compra', difData = m.pago_em && m.pago_em !== new Date(new Date(m.em).getTime() - 4 * 3600000).toISOString().slice(0, 10);
          return '<li class="' + (compra ? 'c' : 'p') + '"><span><b>' + (compra ? '🛒 Compra' + (m.codigo ? ' ' + esc(m.codigo) : '') : '💵 Pagamento · ' + esc((FORMAS[m.forma] || {}).nome || m.forma || '') + (m.pago_em ? ' · pago em ' + esc(dataBr(m.pago_em)) : '')) + '</b>' +
            '<small>' + (compra ? '' : difData ? 'lançado ' : '') + esc(dataHora(m.em)) + (m.loja ? ' · ' + nomeLoja(m.loja) : '') + (m.por ? ' · ' + (compra ? '' : 'recebeu: ') + esc(m.por) + (m.senha_conferida ? ' 🔐' : '') : '') + (m.autorizado_por ? ' · liberado por ' + esc(m.autorizado_por) : '') + '</small>' +
            (m.itens ? '<small>' + esc(m.itens.map(function (i) { return i.q + '× ' + i.nome; }).join(', ')) + '</small>' : '') + '</span><em>' + (compra ? '+' : '−') + money(m.valor) + '</em></li>';
        }).join('') + '</ul>');
      return h + '</div></div>';
    }
    h += '<div class="tb-fbar"><div class="tb-buscar"><span>🔎</span><input id="tbFBusca" type="search" placeholder="Buscar pelo nome ou telefone" value="' + esc(F.busca || '') + '" autocomplete="off"></div>' +
      '<button type="button" class="tt-btn" data-a="b-fnovo">＋ Novo cliente</button></div>' +
      '<div id="tbFLista" class="tb-flista">' + listaClientesHtml(F.lista, 'b-fver', false) + '</div>';
    return h + '</div></div>';
  }

  /* ---------- meu caixa ---------- */
  function abrirCaixaB() { S.cb = { dados: null, erro: '', ocupado: true, contado: '', obs: '', confirma: false, fechado: null }; S.ov = 'caixa'; render(); carregarCaixaB(); }
  async function carregarCaixaB() {
    var X = S.cb; if (!X) return;
    X.ocupado = true;
    try { X.dados = await api('caixa_ver', { modo: 'balcao', loja: S.loja }); X.erro = ''; }
    catch (e) { X.erro = e.message; }
    X.ocupado = false;
    if (S.dados && X.dados) { S.dados.caixa_aberto = !!X.dados.caixa; S.dados.caixa = X.dados.caixa; }
    ovRender();
  }
  function resumoCaixaB(r) {
    var f = (r && r.formas) || {}, fr = (r && r.fiado_recebido) || {};
    var lin = ['pix', 'debito', 'credito', 'dinheiro', 'fiado'].map(function (k) {
      var x = f[k] || { qtd: 0, total: 0 };
      return '<li><span>' + FORMAS[k].ico + ' ' + FORMAS[k].nome + (k === 'fiado' ? ' (a receber)' : '') + ' <small>(' + x.qtd + ')</small></span><b>' + money(x.total) + '</b></li>';
    }).join('');
    var rec = ['dinheiro', 'pix', 'debito', 'credito'].filter(function (k) { return fr[k] && fr[k].total; }).map(function (k) {
      return '<li><span>📒 Fiado recebido · ' + FORMAS[k].nome + ' <small>(' + fr[k].qtd + ')</small></span><b>' + money(fr[k].total) + '</b></li>';
    }).join('');
    return '<ul class="tt-cx-res">' + lin + '<li class="tt-cx-tot"><span>Total vendido</span><b>' + money(r ? r.total : 0) + '</b></li>' +
      (r && r.descontos ? '<li><span>🏷️ Descontos dados</span><b>− ' + money(r.descontos) + '</b></li>' : '') + rec +
      '<li><span>Troco inicial</span><b>' + money(r ? r.troco_inicial : 0) + '</b></li>' +
      '<li class="tt-cx-tot"><span>Deve ter na gaveta (dinheiro)</span><b>' + money(r ? r.esperado_dinheiro : 0) + '</b></li></ul>';
  }
  function gavetaB() { var d = (S.cb && S.cb.dados) || {}; return d.gaveta || null; }
  function esperadoConferir() {
    var d = (S.cb && S.cb.dados) || {}, cx = d.caixa, g = d.gaveta, r = (cx && cx.resumo) || {};
    return g && g.compartilhada && g.ultimo ? g.esperado : (r.esperado_dinheiro || 0);
  }
  function blocoGaveta(g) {
    if (!g || !g.compartilhada) return '';
    return '<div class="tb-gav"><b>🗄️ Gaveta da ' + esc(nomeLoja()) + ' · dinheiro de todos</b><ul>' + g.caixas.map(function (x) {
      return '<li><span>' + (x.eu ? 'Você' : esc(x.nome)) + (x.aberto ? (x.eu ? '' : ' <small>(caixa aberto)</small>') : ' <small>(fechou o turno, dinheiro ficou na gaveta)</small>') + '</span><b>' + money(x.esperado) + '</b></li>';
    }).join('') + '<li class="tb-gav-tot"><span>Deve ter na gaveta</span><b>' + money(g.esperado) + '</b></li></ul></div>';
  }
  function telaCaixaB() {
    var X = S.cb || {}, d = X.dados || {}, cx = d.caixa;
    var h = '<div class="tt-ov tb-ov tt-caixa" id="tbOv"><div class="tt-ov-box tb-box"><div class="tb-box-cab"><h1>💰 Meu caixa · ' + esc(nomeLoja()) + '</h1><button type="button" class="tb-x" data-a="b-fechar" aria-label="Fechar">✕</button></div>';
    if (X.fechado && (X.fechado.resumo || {}).gaveta === 'pendente') {
      var rp = X.fechado.resumo || {};
      return h + '<div class="tt-cx-final ok"><b>✅ Turno fechado</b><span>O seu dinheiro (' + money(rp.esperado_dinheiro) + ') ficou na gaveta. ' + esc((rp.gaveta_com || []).join(' e ') || 'Quem fechar por último') + ' conta a gaveta inteira no fechamento.</span></div>' +
        resumoCaixaB(rp) + '<p class="tt-ov-sub">O CEO vê o relatório no portal.</p><div class="tt-ov-acoes"><button type="button" class="tt-btn tt-btn-go" data-a="b-fechar">Concluir</button></div></div></div>';
    }
    if (X.fechado) {
      var r = X.fechado.resumo || {}, dif = r.diferenca || 0;
      return h + '<div class="tt-cx-final ' + (dif === 0 ? 'ok' : dif < 0 ? 'falta' : 'sobra') + '"><b>' + (dif === 0 ? '✅ O caixa bateu!' : dif < 0 ? '⚠️ Faltou ' + money(-dif) : '💰 Sobrou ' + money(dif)) + '</b>' +
        '<span>Devia ter ' + money(r.esperado_dinheiro) + ' em dinheiro' + (r.gaveta_caixas && r.gaveta_caixas.length > 1 ? ' (gaveta de ' + esc(r.gaveta_caixas.map(function (x) { return x.nome; }).join(' + ')) + ')' : '') + ' · contado ' + money(r.contado) + '</span></div>' + resumoCaixaB(r) +
        '<p class="tt-ov-sub">Caixa fechado. O CEO vê o relatório no portal.</p><div class="tt-ov-acoes"><button type="button" class="tt-btn tt-btn-go" data-a="b-fechar">Concluir</button></div></div></div>';
    }
    if (X.erro) h += '<p class="tt-erro">' + esc(X.erro) + '</p>';
    if (X.ocupado && !X.dados) return h + '<p class="tb-nota"><span class="tt-spin"></span> Carregando…</p></div></div>';
    if (!cx) {
      var g0 = d.gaveta, emUso = g0 && g0.caixas && g0.caixas.length;
      return h + '<div class="tt-cx-bloco"><b>🔒 Caixa fechado</b><p>Abra o seu caixa para receber as vendas da ' + esc(nomeLoja()) + '.</p>' +
        (emUso ? '<p class="tb-gav-info">🗄️ A gaveta da ' + esc(nomeLoja()) + ' já está em uso (' + esc(g0.caixas.map(function (x) { return x.nome; }).join(', ')) + '). O seu dinheiro soma na mesma gaveta, sem lançar troco de novo.</p>' : '') +
        '<form id="ttBCxAbrir" class="tt-cx-form" autocomplete="off">' + (emUso ? '<input type="hidden" name="troco" value="0">' : '<label>Troco inicial na gaveta<input name="troco" inputmode="decimal" placeholder="R$ 0,00"></label>') +
        '<button class="tt-btn tt-btn-go" type="submit"' + (X.ocupado ? ' disabled' : '') + '>🔓 Abrir meu caixa</button></form></div></div></div>';
    }
    var r2 = cx.resumo || {}, g = d.gaveta, contado = centavosDe(X.contado), difer = contado === null || isNaN(contado) ? null : contado - esperadoConferir();
    var semContar = !!(g && g.compartilhada && !g.ultimo);
    h += '<p class="tt-ov-sub">Aberto em ' + esc(dataHora(cx.aberto_em)) + ' · ' + (r2.vendas || 0) + ' venda(s)</p>' + resumoCaixaB(r2) + blocoGaveta(g);
    if ((d.ultimas || []).length) {
      h += '<details class="tb-ult"><summary>Últimas vendas</summary><ul>' + d.ultimas.map(function (c) {
        return '<li><span><b>' + esc(c.codigo) + '</b> ' + hora(c.criado_em) + ' · ' + esc(formaTxt(c)) + (c.desconto ? ' · desc. ' + money(c.desconto) : '') + '</span><em>' + money(c.total) + '</em></li>';
      }).join('') + '</ul></details>';
    }
    h += '<form id="ttBCxFechar" class="tt-cx-form tt-cx-fechar" autocomplete="off"' + (semContar ? ' data-gaveta="pendente"' : '') + '>' +
      (semContar ? '<h3 class="tt-cx-h">🔒 Fechar o meu turno</h3><p class="tb-gav-info">' + esc(g.outros_abertos.join(' e ')) + (g.outros_abertos.length > 1 ? ' ainda estão' : ' ainda está') + ' com o caixa aberto na mesma gaveta. ' +
          'O seu dinheiro fica na gaveta e quem fechar por último conta tudo. Não precisa contar agora.</p>' :
        '<h3 class="tt-cx-h">🧮 Conferir e fechar</h3>' +
        '<label>' + (g && g.compartilhada ? 'Dinheiro contado na gaveta (de todos)' : 'Dinheiro contado na gaveta') + '<input name="contado" id="tbCxContado" inputmode="decimal" placeholder="R$ 0,00" value="' + esc(X.contado || '') + '"></label>' +
        '<div id="tbCxConf">' + cxConferencia(difer) + '</div>') +
      '<label>Observação (opcional)<input name="obs" id="tbCxObs" maxlength="300" value="' + esc(X.obs || '') + '"></label>' +
      '<label>Sua senha<span class="tt-pw"><input name="senha" type="password" autocomplete="current-password"><button type="button" class="tt-olho" data-a="olho" aria-label="Mostrar senha">👁</button></span></label>' +
      '<button class="tt-btn tt-btn-perigo" type="submit"' + (X.ocupado ? ' disabled' : '') + '>' + (semContar ? (X.confirma ? 'Toque de novo para fechar o meu turno' : '🔒 Fechar o meu turno') : X.confirma ? 'Toque de novo para FECHAR o caixa' : '🔒 Fechar o meu caixa') + '</button></form>';
    return h + '<div class="tt-ov-acoes"><button type="button" class="tt-btn tt-btn-sec" data-a="b-cx-atualizar">🔄 Atualizar</button><button type="button" class="tt-btn tt-btn-sec" data-a="b-fechar">Voltar</button></div></div></div>';
  }

  /* ---------- trocar a senha (obrigatório quando a senha é provisória) ---------- */
  function telaSenha() {
    var Z = S.senha || {}, nome = (S.usuario && S.usuario.nome) || '';
    var olho = '<button type="button" class="tt-olho" data-a="olho" aria-label="Mostrar senha">👁</button>';
    return '<div class="tt-login tb-senha"><form id="ttBSenha" class="tt-login-box" autocomplete="off"><img src="' + LOGO + '" alt="K10"><h1>' + (Z.forcada ? 'Crie a sua senha' : 'Trocar minha senha') + '</h1>' +
      '<p>' + (Z.forcada ? esc(nome) + ', a senha que você recebeu é provisória. Crie agora uma senha só sua.' : 'Escolha uma senha nova só sua.') +
      '<br>Pelo menos <b>8 caracteres</b>, misturando letras e números. Não use 12345678, datas ou o seu nome.</p>' +
      '<label>Senha atual' + (Z.forcada ? ' (a que você recebeu)' : '') + '<span class="tt-pw"><input name="atual" type="password" autocomplete="current-password" required>' + olho + '</span></label>' +
      '<label>Senha nova<span class="tt-pw"><input name="nova" type="password" autocomplete="new-password" minlength="8" required>' + olho + '</span></label>' +
      '<label>Repita a senha nova<span class="tt-pw"><input name="nova2" type="password" autocomplete="new-password" minlength="8" required>' + olho + '</span></label>' +
      '<p class="tt-erro" id="tbSenhaErro"' + (Z.erro ? '' : ' hidden') + '>' + esc(Z.erro || '') + '</p>' +
      '<button class="tt-btn tt-btn-go" type="submit" id="tbSenhaBt">Salvar a senha nova</button>' +
      (Z.forcada ? '<button type="button" class="tt-btn tt-btn-sec" data-a="b-sair">Sair</button>' : '<button type="button" class="tt-btn tt-btn-sec" data-a="b-senha-voltar">Voltar</button>') + '</form></div>';
  }
  async function trocarSenha(f) {
    var Z = S.senha || (S.senha = {}), er = document.getElementById('tbSenhaErro'), bt = document.getElementById('tbSenhaBt');
    var msg = function (t) { Z.erro = t; if (er) { er.textContent = t; er.hidden = !t; } };
    var at = String(f.atual.value || ''), nv = String(f.nova.value || ''), n2 = String(f.nova2.value || '');
    if (nv.length < 8) { msg('A senha nova precisa ter pelo menos 8 caracteres.'); f.nova.focus(); return; }
    if (nv !== n2) { msg('A senha nova e a repetição estão diferentes.'); f.nova2.focus(); return; }
    msg(''); if (bt) { bt.disabled = true; bt.textContent = 'Salvando…'; }
    try {
      await api('minha_senha', { atual: at, nova: nv });
      var forcada = Z.forcada; S.senha = null;
      toast('🔑 Senha trocada');
      if (forcada) { await iniciar(); return; }
      irPara('loja'); toast('🔑 Senha trocada. Use a nova na próxima entrada.');
    } catch (e) {
      if (e.status === 401) { sairParaLogin('Sessão expirada. Entre de novo.'); return; }
      msg(e.message || 'Não deu para trocar a senha.');
      var campo = e.dados && e.dados.campo; if (campo && f[campo]) { f[campo].value = ''; f[campo].focus(); }
      if (bt) { bt.disabled = false; bt.textContent = 'Salvar a senha nova'; }
    }
  }

  /* ---------- escolher a loja (CEO ou quem trabalha nas duas) ---------- */
  function telaLojas() {
    return '<div class="tt-login tb-lojas"><div class="tt-login-box"><img src="' + LOGO + '" alt="K10"><h1>Onde você está?</h1><p>' + esc(S.usuario.nome || '') + ', escolha a loja desta venda. Dá para trocar depois no menu ☰.</p>' +
      '<div class="tb-lojas-g">' + S.lojas.map(function (l) {
        return '<button type="button" class="tb-loja-bt" data-a="b-loja" data-id="' + l + '"><b>' + nomeLoja(l) + '</b><small>' + (l === 'k10' ? 'Mercearia e distribuidora' : 'Bar e conveniência') + '</small></button>';
      }).join('') + '</div><button type="button" class="tt-btn tt-btn-sec" data-a="b-sair">Trocar de usuário</button></div></div>';
  }
  async function escolherLoja(l) {
    if (S.lojas.indexOf(l) < 0) return;
    if (S.comanda) await sairComanda();
    S.loja = l; LS.set(LKEY, l); S.cart = {}; S.cat = null; S.busca = ''; S.cmN = 0; S.cmLista = null;
    irPara('boot');
    try { await carregar(); } catch (e) { S.ultimoErro = e.message; irPara('boot'); return; }
    zerar(); contarComandas();
  }

  /* ---------- desenhar o que fica por cima ---------- */
  function telaOv() {
    if (S.ov === 'comandas') return telaComandas();
    if (S.ov === 'cmcancelar') return telaCancelarComanda();
    if (S.ov === 'fiado') return telaFiado();
    if (S.ov === 'caixa') return telaCaixaB();
    if (S.ov === 'qtd') return telaQtd();
    if (S.ov === 'foto') return telaFoto();
    if (S.ov === 'maq') return telaMaq();
    return '';
  }

  /* ---------- quantidade digitada ---------- */
  function abrirQtd(id) {
    var p = S.porId[id]; if (!p) return;
    S.qt = { id: id, erro: '' }; S.ov = 'qtd'; ovRender();
    setTimeout(function () { var i = document.getElementById('tbQtdN'); if (i) { i.focus(); i.select(); } }, 40);
  }
  function telaQtd() {
    var Q = S.qt || {}, p = S.porId[Q.id] || { nome: '', preco: 0 }, n = qtd(Q.id);
    return '<div class="tt-ov tb-ov" id="tbOv"><form class="tt-ov-box tb-box tb-box-p" id="ttBQtd" autocomplete="off"><div class="tb-box-cab"><h1>Quantidade</h1><button type="button" class="tb-x" data-a="b-fechar" aria-label="Fechar">✕</button></div>' +
      '<p class="tb-nota"><b>' + esc(p.nome) + '</b> · ' + money(p.preco) + ' cada</p>' +
      '<label class="tb-campo">Quantas unidades?<input id="tbQtdN" name="q" type="number" inputmode="numeric" min="0" max="' + limite(p) + '" step="1" value="' + n + '"></label>' +
      '<p class="tb-nota" id="tbQtdTot">Total: <b>' + money(p.preco * n) + '</b></p>' +
      (Q.erro ? '<p class="tt-erro">' + esc(Q.erro) + '</p>' : '') +
      '<div class="tt-ov-acoes"><button class="tt-btn tt-btn-go" type="submit">OK</button><button type="button" class="tt-btn tt-btn-sec" data-a="b-fechar">Cancelar</button></div></form></div>';
  }
  function salvarQtd(f) {
    var Q = S.qt, p = Q && S.porId[Q.id]; if (!p) { S.ov = null; render(); return; }
    var t = String(f.q.value || '').trim(), n = t === '' ? 0 : Number(t);
    if (!isFinite(n) || n < 0 || Math.floor(n) !== n) { Q.erro = 'Digite um número inteiro. Ex.: 12'; ovRender(); return; }
    if (n > limite(p)) { Q.erro = p.estoque != null && p.estoque < MAX_QTD_BALCAO ? 'Só temos ' + p.estoque + ' de ' + p.nome + '.' : 'O máximo por item é ' + limite(p) + '.'; ovRender(); return; }
    var novo = n > 0 && !qtd(p.id);
    if (n) S.cart[p.id] = n; else delete S.cart[p.id];
    S.ov = null; S.qt = null;
    var o = document.getElementById('tbOv'); if (o) o.remove();
    atualizarCard(p.id); atualizarCarrinho(novo ? p.id : null);
    if (S.comanda) agendarComanda();
    toast(n ? n + '× ' + p.nome : p.nome + ' saiu da venda');
  }

  /* ---------- busca por foto: tira a foto, o Gemini reconhece e já põe no carrinho ---------- */
  function pedirFoto() {
    if (S.dados && S.dados.foto === false) {
      S.ft = { etapa: 'erro', msg: 'A busca por foto ainda não foi ligada. O CEO precisa colocar a chave do Gemini no Supabase (veja o guia).' }; S.ov = 'foto'; render(); return;
    }
    var i = document.getElementById('tbFotoIn'); if (i) { i.value = ''; i.click(); }
  }
  function fotoParaBase64(arquivo) {
    return new Promise(function (ok, falha) {
      var url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = function () {
        try {
          var max = 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          var d = c.toDataURL('image/jpeg', .82); URL.revokeObjectURL(url); ok(d.slice(d.indexOf(',') + 1));
        } catch (e) { URL.revokeObjectURL(url); falha(new Error('Não consegui preparar a foto.')); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); falha(new Error('Não consegui abrir a foto. Tire de novo.')); };
      img.src = url;
    });
  }
  async function buscarPorFoto(arquivo) {
    if (!arquivo) return;
    if (S.ft && S.ft.previa) { try { URL.revokeObjectURL(S.ft.previa); } catch (e) { /* segue */ } }
    var F = S.ft = { etapa: 'lendo', previa: URL.createObjectURL(arquivo) };
    S.ov = 'foto'; render();
    try {
      var b64 = await fotoParaBase64(arquivo);
      var j = await api('foto', { loja: S.loja, imagem: b64, tipo: 'image/jpeg' });
      if (S.ft !== F) return;
      var postos = {};
      (j.itens || []).forEach(function (it) {
        var p = S.porId[it.id]; if (!p) return;
        var antes = qtd(p.id), n = Math.min(limite(p), antes + it.q);
        if (n > antes) { S.cart[p.id] = n; postos[p.id] = n - antes; }
      });
      F.etapa = 'ok'; F.itens = j.itens || []; F.nao = j.nao_reconhecidos || []; F.postos = postos;
      if (Object.keys(postos).length) { bip(true); if (S.comanda) agendarComanda(); } else bip(false);
    } catch (e) {
      if (S.ft !== F) return;
      F.etapa = 'erro'; F.msg = e.message || 'Não deu para reconhecer a foto.';
      if (e.status === 401) { sairParaLogin('Sessão expirada. Entre de novo.'); return; }
      bip(false);
    }
    if (S.ov === 'foto') { ovRender(); atualizarCarrinho(); }
  }
  function telaFoto() {
    var F = S.ft || {}, h = '<div class="tt-ov tb-ov" id="tbOv"><div class="tt-ov-box tb-box"><div class="tb-box-cab"><h1>📷 Busca por foto</h1>' +
      (F.etapa === 'lendo' ? '' : '<button type="button" class="tb-x" data-a="b-foto-ok" aria-label="Fechar">✕</button>') + '</div>';
    h += '<div class="tb-foto">' + (F.previa ? '<img src="' + esc(F.previa) + '" alt="Foto tirada">' : '') + '<div class="tb-foto-r">';
    if (F.etapa === 'lendo') h += '<p class="tb-nota"><span class="tt-spin"></span> Reconhecendo os produtos da foto…</p><p class="tb-nota tb-mini-nota">Leva alguns segundos.</p>';
    else if (F.etapa === 'erro') h += '<p class="tt-erro">' + esc(F.msg || '') + '</p>';
    else {
      var l = (F.itens || []).filter(function (it) { return S.porId[it.id]; });
      h += l.length ? '<p class="tb-ok-t">✅ Coloquei no carrinho:</p><ul class="tb-foto-l">' + l.map(function (it) {
        var p = S.porId[it.id], pos = F.postos[it.id] || 0;
        return '<li><b>' + it.q + '×</b> <span>' + esc(p.nome) + '</span>' + (it.certeza === 'baixa' ? ' <em class="tb-chip esp">confira</em>' : '') +
          (pos < it.q ? ' <em class="tb-chip mal">entrou ' + pos + '</em>' : '') + '<em class="tb-foto-v">' + money(p.preco * it.q) + '</em></li>';
      }).join('') + '</ul>' : '<p class="tb-alerta-t">Não reconheci nenhum produto da lista nesta foto.</p>';
      if ((F.nao || []).length) h += '<p class="tb-nota tb-mini-nota">Não está no catálogo ou não reconheci: ' + esc(F.nao.join('; ')) + '</p>';
      h += '<p class="tb-nota tb-mini-nota">Confira o carrinho: dá para corrigir, tirar ou pôr mais antes de receber.</p>';
    }
    h += '</div></div>';
    if (F.etapa !== 'lendo') {
      h += '<div class="tt-ov-acoes">' + (F.etapa === 'ok' ? '<button type="button" class="tt-btn tt-btn-go" data-a="b-foto-ok">Conferir o carrinho</button>' : '') +
        '<button type="button" class="tt-btn' + (F.etapa === 'ok' ? ' tt-btn-sec' : ' tt-btn-go') + '" data-a="b-foto">📷 Tirar outra foto</button>' +
        (F.etapa === 'ok' && Object.keys(F.postos || {}).length ? '<button type="button" class="tt-btn tt-btn-sec" data-a="b-foto-desfaz">Desfazer</button>' : '') +
        (F.etapa === 'erro' ? '<button type="button" class="tt-btn tt-btn-sec" data-a="b-foto-ok">Fechar</button>' : '') + '</div>';
    }
    return h + '</div></div>';
  }
  function fecharFoto(desfazer) {
    var F = S.ft;
    if (desfazer && F && F.postos) {
      Object.keys(F.postos).forEach(function (id) { var n = qtd(id) - F.postos[id]; if (n > 0) S.cart[id] = n; else delete S.cart[id]; });
      if (S.comanda) agendarComanda();
      toast('Desfeito');
    }
    if (F && F.previa) { try { URL.revokeObjectURL(F.previa); } catch (e) { /* segue */ } }
    S.ft = null; S.ov = null;
    S.cartAberto = !desfazer && !!(F && F.etapa === 'ok' && contaItens());
    render();
  }
  function ovRender() { if (S.ov) trocarNo('tbOv', telaOv()); }

  /* ---------- toques do balcão ---------- */
  async function acaoBalcao(a, id, b) {
    if (a === 'b-fechar') {
      if (S.ov === 'caixa') recarregarSilencioso();
      S.ov = null; S.cm = null; S.fd = null; S.cb = null; S.cmCancErro = ''; render(); return;
    }
    if (a === 'b-comandas') { S.menu = false; abrirComandas(); return; }
    if (a === 'b-maq') { abrirMaq(S.pg && S.pg.forma); return; }
    if (a === 'b-maq-voltar') { S.mq = null; S.ov = null; if (S.pg && !S.pg.manual && !naPoint() && ['pix', 'debito', 'credito'].indexOf(S.pg.forma) >= 0) S.pg.forma = null; if (S.px && !naPoint() && FMAQ.indexOf(S.px.forma) >= 0 && !(S.pg && S.pg.manual)) S.px.forma = null; render(); return; }
    if (a === 'b-maq-manual') {
      var M1 = S.mq || (S.mq = {});
      if (!M1.confirmaManual) { M1.confirmaManual = true; ovRender(); return; }
      if (S.pg) { S.pg.manual = true; if (M1.forma && S.tela === 'pagar') S.pg.forma = M1.forma; S.pg.erro = ''; }
      S.mq = null; S.ov = null; render(); return;
    }
    if (a === 'b-maq-verificar') {
      var M2 = S.mq || (S.mq = {}); M2.verificando = true; M2.msg = ''; ovRender();
      try { await carregar(); } catch (e) { M2.msg = e.message; }
      M2.verificando = false;
      if (naPoint()) { if (S.pg && M2.forma) { if (S.tela === 'pagar') S.pg.forma = M2.forma; S.pg.manual = false; } S.mq = null; S.ov = null; render(); toast('✅ Maquininha conectada'); return; }
      if (!M2.msg) M2.msg = 'A maquininha da ' + nomeLoja() + ' ainda não está conectada.';
      ovRender(); return;
    }
    if (a === 'b-qtd') { if (S.tela === 'loja') abrirQtd(id); return; }
    if (a === 'b-foto') { pedirFoto(); return; }
    if (a === 'b-foto-ok') { fecharFoto(false); return; }
    if (a === 'b-foto-desfaz') { fecharFoto(true); return; }
    if (a === 'b-senha') { S.menu = false; S.senha = { forcada: false }; irPara('senha'); return; }
    if (a === 'b-senha-voltar') { S.senha = null; irPara('loja'); return; }
    if (a === 'b-fiado') { S.menu = false; abrirFiado(); return; }
    if (a === 'b-caixa') { S.menu = false; abrirCaixaB(); return; }
    if (a === 'b-loja') { escolherLoja(id); return; }
    if (a === 'b-trocar-loja') { S.menu = false; if (S.comanda) await sairComanda(); irPara('lojas'); return; }
    if (a === 'b-sair') { try { await authReq('logout', {}); } catch (_) { /* segue */ } sairParaLogin('Entre com o novo usuário.'); return; }
    if (a === 'b-limpa-busca') { S.busca = ''; render(); var bi = document.getElementById('tbBusca'); if (bi) bi.focus(); return; }
    // comandas
    if (a === 'b-mesa') { await abrirComandaNome(id); return; }
    if (a === 'b-com') {
      var c = ((S.cm && S.cm.lista) || []).filter(function (x) { return x.id === id; })[0];
      if (c) await entrarComanda(c, S.cm && S.cm.juntar);
      return;
    }
    if (a === 'b-com-sair') { await sairComanda(); return; }
    if (a === 'b-com-cancelar') { S.cmCancErro = ''; await salvarComandaAgora(); S.ov = 'cmcancelar'; render(); return; }
    // pagamento
    if (S.tela === 'pagar' && S.pg) {
      var pg = S.pg;
      if (a === 'b-desc') { pg.desc = true; pgRender(); setTimeout(function () { var i = document.getElementById('tbDVal'); if (i) i.focus(); }, 30); return; }
      if (a === 'b-desc-tirar') { pg.desc = false; pg.dVal = ''; pg.dMotivo = ''; pgRender(); return; }
      if (a === 'b-ac') { pg.ac = true; pgRender(); setTimeout(function () { var i = document.getElementById('tbAVal'); if (i) i.focus(); }, 30); return; }
      if (a === 'b-ac-tirar') { pg.ac = false; pg.aVal = ''; pg.aMotivo = ''; pg.aSenha = ''; pgRender(); return; }
      if (a === 'b-dtipo') { pg.dTipo = id; pgRender(); var dv = document.getElementById('tbDVal'); if (dv) dv.focus(); return; }
      if (a === 'b-forma') {
        pg.forma = id; pg.erro = ''; S.chave = null;
        if (id === 'misto') { pg.mxErro = ''; pgRender(); setTimeout(function () { var i = document.getElementById('tbMxVal'); if (i) i.focus(); }, 30); return; }
        if (['pix', 'debito', 'credito'].indexOf(id) >= 0 && !naPoint() && !pg.manual) { abrirMaq(id); return; }
        pgRender();
        if (id === 'fiado' && !pg.fCli) { if (pg.fLista === null) buscarClientesPg(); setTimeout(function () { var i = document.getElementById('tbFPgBusca'); if (i) i.focus(); }, 30); }
        if (id === 'dinheiro') setTimeout(function () { var i = document.getElementById('tbRec'); if (i) i.focus(); }, 30);
        return;
      }
      if (a === 'b-fsel') { pg.fCli = (pg.fLista || []).filter(function (x) { return x.id === id; })[0] || null; pg.erro = ''; pg.fVenc = ''; pgRender(); if (!S.prazoFiado) carregarPrazoFiado().then(function () { if (S.pg === pg && pg.fVenc === diasDepois(hojeTxt(), 30) && S.prazoFiado && S.prazoFiado !== 30) { pg.fVenc = vencPadrao(); pgRender(); } }); return; }
      if (a === 'b-ftroca') { pg.fCli = null; pgRender(); buscarClientesPg(); return; }
      if (a === 'b-mx-forma') { pg.mxForma = id; pg.mxErro = ''; pgRender(); var mv = document.getElementById('tbMxVal'); if (mv) mv.focus(); return; }
      if (a === 'b-mx-add') { addParte(); return; }
      if (a === 'b-mx-tirar') {
        pg.partes.splice(Number(id), 1); pg.mxErro = ''; pg.erro = ''; S.chave = null;
        if (!pg.partes.some(function (x) { return x.forma === 'dinheiro'; })) pg.recebido = '';
        pgRender(); return;
      }
    }
    if (S.tela === 'parcial') {
      var P = S.px || (S.px = {}), pg2 = S.pg || (S.pg = novoPg());
      if (a === 'b-px-forma') {
        P.forma = id; P.erro = ''; P.confirmaCancelar = false; pgRender();
        if (id === 'fiado' && !pg2.fCli && !(S.cob && S.cob.fiado_cliente_id)) { if (pg2.fLista === null) buscarClientesPg(); setTimeout(function () { var i = document.getElementById('tbFPgBusca'); if (i) i.focus(); }, 30); }
        if (id === 'dinheiro') setTimeout(function () { var i = document.getElementById('tbRec'); if (i) i.focus(); }, 30);
        return;
      }
      if (a === 'b-px-cancelar') { await cancelarParcial(); return; }
      if (a === 'b-fsel') { pg2.fCli = (pg2.fLista || []).filter(function (x) { return x.id === id; })[0] || null; P.erro = ''; pgRender(); return; }
      if (a === 'b-ftroca') { pg2.fCli = null; pgRender(); buscarClientesPg(); return; }
    }
    // fiado
    var F = S.fd;
    if (F) {
      if (a === 'b-fnovo') { F.novo = true; F.erro = ''; F.msg = ''; ovRender(); setTimeout(function () { var i = document.querySelector('#ttBFNovo [name=nome]'); if (i) i.focus(); }, 30); return; }
      if (a === 'b-fvoltar') { F.novo = false; F.sel = null; F.erro = ''; F.msg = ''; ovRender(); carregarClientes(); return; }
      if (a === 'b-fver') { await verCliente(id); return; }
      if (a === 'b-fforma') { guardarPagto(); F.forma = id; ovRender(); return; }
      if (a === 'b-fval') { var fv = document.getElementById('tbFVal'); if (fv) { fv.value = (Number(id) / 100).toFixed(2).replace('.', ','); F.valor = fv.value; fv.focus(); } return; }
      if (a === 'b-fzap') { await cobrarWhats(); return; }
      if (a === 'b-facordo') {
        var c0 = F.sel || {}, px0 = F.acordo && F.acordo.proxima;
        F.acForm = { valor: '', n: 2, primeiro: px0 && !px0.vencida ? px0.vencimento : mesesDepois(hojeTxt(), 1), intervalo: 'mensal', erro: '' };
        if (!c0.saldo) F.acForm = null;
        ovRender(); return;
      }
      if (a === 'b-facordo-sair') { F.acForm = null; ovRender(); return; }
      if (a === 'b-facordo-cancelar') {
        if (!F.cancAcordo) { F.cancAcordo = true; ovRender(); return; }
        F.cancAcordo = false;
        try { var jc = await api('fiado_acordo_cancelar', { id: F.sel.id }); F.sel = jc.cliente; F.extrato = jc.movimentos || []; F.acordo = jc.acordo || null; F.acordoRes = null; F.msg = 'Combinado cancelado.'; F.erro = ''; }
        catch (e) { F.erro = e.message; }
        ovRender(); carregarClientes(); return;
      }
    }
    if (a === 'b-cx-atualizar' && S.cb) { await carregarCaixaB(); return; }
  }
  async function enviarFormBalcao(f) {
    var g = function (n) { return f[n] ? String(f[n].value || '').trim() : ''; };
    if (f.id === 'ttBPagar') { await pagarBalcao(f); return; }
    if (f.id === 'ttBParcial') { await receberParcial(f); return; }
    if (f.id === 'ttBQtd') { salvarQtd(f); return; }
    if (f.id === 'ttBSenha') { await trocarSenha(f); return; }
    if (f.id === 'ttBFAcordo') {
      var Fa = S.fd, A = Fa && Fa.acForm; if (!A) return;
      var va = String(A.valor || '').trim() ? centavosDe(A.valor) : null;
      if (va !== null && (isNaN(va) || !va)) { A.erro = 'Valor inválido. Ex.: 200,00'; ovRender(); return; }
      if (!A.primeiro) { A.erro = 'Escolha a data.'; ovRender(); return; }
      A.ocupado = true; A.erro = ''; ovRender();
      try {
        var ja = await api('fiado_acordo', { id: Fa.sel.id, valor: va === null ? undefined : va, parcelas: Number(A.n) || 1, primeiro: A.primeiro, intervalo: A.intervalo });
        Fa.sel = ja.cliente; Fa.extrato = ja.movimentos || []; Fa.acordo = ja.acordo || null; Fa.acordoRes = ja.cliente.acordo || null; Fa.acForm = null;
        Fa.msg = '✅ Combinado salvo: ' + (Fa.acordo ? Fa.acordo.total_parcelas + 'x, 1ª em ' + dataBr(Fa.acordo.parcelas[0].vencimento) : '') + '. Dá para mandar no WhatsApp.'; Fa.erro = '';
        carregarClientes();
      } catch (e) { A.ocupado = false; A.erro = e.message; }
      ovRender(); return;
    }
    if (f.id === 'ttBComNova') { var nm = g('nome'); if (!nm) return; await abrirComandaNome(nm); return; }
    if (f.id === 'ttBComCancelar') {
      var tem = contaItens() > 0, ceo = ceoDoForm(f);
      if (tem && !ceo) { S.cmCancErro = 'Falta o usuário e a senha do CEO.'; ovRender(); return; }
      try {
        await api('comanda_cancelar', { id: S.comanda.id, motivo: g('motivo'), autoriza: ceo || undefined });
        var n = S.comanda.nome; S.comanda = null; S.cart = {}; S.ov = null; S.cmCancErro = ''; render(); toast('Comanda ' + n + ' cancelada'); contarComandas();
      } catch (e) { S.cmCancErro = e.message; ovRender(); }
      return;
    }
    if (f.id === 'ttBFNovo') {
      var F = S.fd;
      var lim = g('limite') ? centavosDe(g('limite')) : null;
      if (lim !== null && isNaN(lim)) { F.erro = 'Limite inválido. Ex.: 50,00'; ovRender(); return; }
      if (lim && !(S.dados && S.dados.ceo) && lim > limiteFunc()) { F.erro = 'Você libera até ' + money(limiteFunc()) + '. Limite maior, só o CEO.'; ovRender(); return; }
      try {
        var j = await api('fiado_cliente_salvar', { nome: g('nome'), telefone: g('telefone'), obs: g('obs'), limite: lim || undefined });
        F.novo = false; F.msg = '✅ ' + j.cliente.nome + ' cadastrado' + (j.cliente.limite ? ' com limite de ' + money(j.cliente.limite) + '.' : '. Aguardando o CEO liberar o limite.'); F.lista = null; F.sel = null;
        ovRender(); carregarClientes(); if (S.pg) S.pg.fLista = null;
      } catch (e) { F.erro = e.message; ovRender(); }
      return;
    }
    if (f.id === 'ttBFPagar') {
      var F2 = S.fd, v = centavosDe(g('valor')), dt = g('data'), sn = f.senha ? String(f.senha.value || '') : '';
      guardarPagto();
      if (v === null || isNaN(v) || !v) { F2.erro = 'Digite o valor recebido. Ex.: 20,00'; ovRender(); return; }
      if (!sn) { F2.erro = 'Digite a sua senha para confirmar que você recebeu.'; ovRender(); var si0 = document.querySelector('#ttBFPagar [name=senha]'); if (si0) si0.focus(); return; }
      F2.pagando = true; F2.erro = ''; ovRender();
      try {
        var r = await api('fiado_pagar', { id: F2.sel.id, valor: v, forma: F2.forma, loja: S.loja, data: dt || undefined, senha: sn });
        F2.pagando = false; F2.valor = ''; F2.data = '';
        F2.msg = '✅ Recebido ' + money(v) + ' de ' + r.cliente.nome + (r.pago_em && r.pago_em !== hojeTxt() ? ' (pago em ' + dataBr(r.pago_em) + ')' : '') + '. Agora deve ' + money(r.cliente.saldo) + '.'; F2.erro = '';
        plim(); F2.sel = r.cliente; await verCliente(F2.sel.id, true);
      } catch (e) { F2.pagando = false; F2.erro = e.message; ovRender(); }
      return;
    }
    var X = S.cb;
    if (f.id === 'ttBCxAbrir' && X) {
      var troco = centavosDe(g('troco')); if (troco === null) troco = 0;
      if (isNaN(troco)) { X.erro = 'Troco inválido. Ex.: 50,00'; ovRender(); return; }
      X.ocupado = true; ovRender();
      try { await api('caixa_abrir', { modo: 'balcao', loja: S.loja, troco: troco }); toast('🔓 Caixa aberto'); X.erro = ''; } catch (e) { X.erro = e.message; }
      await carregarCaixaB(); if (S.dados && S.dados.caixa_aberto) { S.ov = null; S.cb = null; render(); recarregarSilencioso(); }
      return;
    }
    if (f.id === 'ttBCxFechar' && X) {
      var semContar = f.dataset.gaveta === 'pendente', contado = f.contado ? centavosDe(f.contado.value) : null;
      if (!semContar && (contado === null || isNaN(contado))) { X.erro = 'Digite o dinheiro contado na gaveta. Ex.: 120,50'; ovRender(); return; }
      if (!f.senha.value) { X.erro = 'Digite a sua senha para fechar o caixa.'; ovRender(); return; }
      if (!X.confirma) { X.confirma = true; X.erro = ''; var sv = f.senha.value; ovRender(); var si = document.querySelector('#ttBCxFechar [name=senha]'); if (si) si.value = sv; return; }
      X.ocupado = true; var senha = f.senha.value; ovRender();
      try { var rf = await api('caixa_fechar', { modo: 'balcao', loja: S.loja, contado: semContar ? undefined : contado, obs: f.obs.value, senha: senha }); X.fechado = rf.caixa; X.erro = ''; if (S.dados) { S.dados.caixa_aberto = false; S.dados.caixa = null; } }
      catch (e) { X.erro = e.message; X.confirma = false; }
      X.ocupado = false; ovRender(); return;
    }
  }
  function inputBalcao(t) {
    if (t.dataset && t.dataset.pg && S.pg) {
      var k = t.dataset.pg; S.pg[k] = t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'manual') { pgRender(); return; }
      if (k === 'fBusca') { buscarClientesPg(); return; }
      pgAtualizar(); return;
    }
    if (t.id === 'tbBusca') { S.busca = t.value; var r = document.getElementById('tbRes'); if (r) r.innerHTML = resultadoBusca(); var cs = document.querySelector('.tb-cats'); if (cs) cs.hidden = !!S.busca.trim(); return; }
    if (t.id === 'tbFBusca' && S.fd) { S.fd.busca = t.value; carregarClientes(300); return; }
    if (t.dataset && t.dataset.fac && S.fd && S.fd.acForm) {
      var A = S.fd.acForm; A[t.dataset.fac] = t.value; A.erro = '';
      if (t.dataset.fac === 'n') { ovRender(); return; }
      var el0 = document.getElementById('tbFacPrev'), c = S.fd.sel || {}, va = centavosDe(A.valor), v0 = va === null || isNaN(va) ? c.saldo : va;
      if (el0) el0.innerHTML = A.primeiro && v0 > 0 ? '<ul class="tb-parc">' + parcelasPrevia(v0, Math.max(1, Number(A.n) || 1), A.primeiro, A.intervalo).map(function (x) { return '<li><span><b>' + x.n + 'ª</b> · ' + esc(dataBr(x.vencimento)) + '</span><span>' + money(x.valor) + '</span></li>'; }).join('') + '</ul>' : '';
      return;
    }
    if (t.id === 'tbQtdN' && S.qt) { var pq = S.porId[S.qt.id], nq = Number(t.value) || 0, tq = document.getElementById('tbQtdTot'); if (pq && tq) tq.innerHTML = 'Total: <b>' + money(pq.preco * Math.max(0, nq)) + '</b>'; return; }
    if (t.id === 'tbCxContado' && S.cb) {
      S.cb.contado = t.value; S.cb.confirma = false;
      var r2 = S.cb.dados && S.cb.dados.caixa && S.cb.dados.caixa.resumo, v = centavosDe(t.value);
      var el = document.getElementById('tbCxConf'); if (el) el.innerHTML = cxConferencia(v === null || isNaN(v) || !r2 ? null : v - esperadoConferir());
      return;
    }
    if (t.id === 'tbCxObs' && S.cb) S.cb.obs = t.value;
  }

  /* ---------------- desenhar ---------------- */
  function render() {
    clearTimeout(S.slideTimer);
    var h;
    if (S.tela === 'boot') h = telaBoot();
    else if (S.tela === 'login') h = telaLogin();
    else if (S.tela === 'lojas') h = telaLojas();
    else if (S.tela === 'senha') h = telaSenha();
    else if (S.tela === 'atrair') h = telaAtrair();
    else {
      h = telaLoja();
      if (S.tela === 'pagar') h += balcao() ? telaPagarBalcao() : telaPagar();
      else if (S.tela === 'aguardando') h += telaAguardando();
      else if (S.tela === 'pago') h += balcao() ? telaPagoBalcao() : telaPago();
      else if (S.tela === 'dinheiro') h += telaDinheiro();
      else if (S.tela === 'falha') h += telaFalha();
      else if (S.tela === 'parcial') h += telaParcial();
    }
    if (S.avisoAte) h += telaAinda();
    if (S.ov && balcao()) h += telaOv();
    if (S.cx) h += telaCaixa();
    else if (S.menu) h += menuEquipe();
    root.innerHTML = h;
    root.className = 'tt tela-' + S.tela + (balcao() ? ' modo-balcao' : '');
    if (S.tela === 'atrair') { var at = S.slides[S.slideI]; S.slideTimer = setTimeout(proximoSlide, at && at.t === 'ad' ? 7000 : 5500); }
    if (S.tela === 'login') { var i = root.querySelector('[name=login]'); if (i) setTimeout(function () { i.focus(); }, 50); }
    if (document.getElementById('ttC3d')) girarVitrine();
  }
  function atualizarCarrinho(novoId) {
    var c = document.getElementById('ttCart'); if (c) c.innerHTML = carrinhoHtml();
    if (novoId && c) {
      var l = c.querySelector('[data-linha="' + CSS.escape(novoId) + '"]'); if (l) l.classList.add('novo');
      var ic = c.querySelector('.tt-cart-ico'); if (ic) { ic.classList.remove('pula'); void ic.offsetWidth; ic.classList.add('pula'); }
    }
    var l = root.querySelector('.tt-loja'); if (l) l.classList.toggle('cart-aberto', !!S.cartAberto);
  }
  function atualizarCard(id) {
    var p = S.porId[id]; if (!p) return;
    root.querySelectorAll('[data-ctrl="' + CSS.escape(id) + '"]').forEach(function (el) { el.innerHTML = controles(p); });
  }
  function toast(txt) {
    var t = document.getElementById('ttToast'); if (!t) return;
    t.textContent = txt; t.hidden = false; t.classList.remove('vai'); void t.offsetWidth; t.classList.add('vai');
    clearTimeout(toast.tm); toast.tm = setTimeout(function () { t.hidden = true; }, 1800);
  }
  function irPara(tela) { S.tela = tela; S.fimTela = 0; render(); }

  /* ---------------- ações ---------------- */
  function zerar() {
    S.cart = {}; S.cat = null; S.cartAberto = false; S.forma = null; S.chave = null; S.cob = null; S.erroPagar = ''; S.avisoCancelar = '';
    S.avisoAte = 0; S.enviando = false; S.cancelando = false; S.menu = false; S.confirmaSair = false; S.cx = null; S.confirmaTrocar = false;
    LS.set(CKEY, null);
    try { window.scrollTo(0, 0); } catch (e) { /* rolagem */ }
    if (balcao()) { S.pg = null; S.venda = null; S.ov = null; S.busca = ''; S.px = null; restaurarGuardado(); irPara('loja'); if (Date.now() - S.carregadoEm > 60000) recarregarSilencioso(); return; }
    irPara('atrair');
    if (Date.now() - S.carregadoEm > 60000) recarregarSilencioso();
  }
  function voar(origem) {
    try {
      var alvo = document.querySelector('.tt-cart-ico'); if (!origem || !alvo || !origem.getBoundingClientRect) return;
      var a = origem.getBoundingClientRect(), b = alvo.getBoundingClientRect(); if (!a.width) return;
      var img = document.createElement('img'); img.src = origem.currentSrc || origem.src; img.className = 'tt-voa';
      img.style.left = a.left + 'px'; img.style.top = a.top + 'px'; img.style.width = a.width + 'px'; img.style.height = a.height + 'px';
      document.body.appendChild(img);
      var dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
      var anima = img.animate([
        { transform: 'translate(0,0) scale(1) rotateY(0)', opacity: 1 },
        { transform: 'translate(' + dx * .5 + 'px,' + (dy * .5 - 140) + 'px) scale(.7) rotateY(180deg)', opacity: 1, offset: .5 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.12) rotateY(360deg)', opacity: .3 }
      ], { duration: 650, easing: 'cubic-bezier(.4,.1,.6,1)' });
      anima.onfinish = function () { img.remove(); };
      setTimeout(function () { if (img.isConnected) img.remove(); }, 1200);
    } catch (e) { /* sem animação */ }
  }
  function somar(id, d, origem) {
    var p = S.porId[id]; if (!p) return;
    var n = Math.max(0, Math.min(limite(p), qtd(id) + d));
    if (d > 0 && n === qtd(id)) { toast(p.estoque != null ? 'Só temos ' + p.estoque + ' de ' + p.nome : 'Quantidade máxima'); return; }
    var novo = d > 0 && !qtd(id);
    if (n) S.cart[id] = n; else delete S.cart[id];
    if (d > 0) { toast('+1 ' + p.nome); vibrar(15); voar(origem); }
    atualizarCard(id); atualizarCarrinho(d > 0 ? id : null);
    if (S.comanda) agendarComanda();
    if (novo) { var ln = document.querySelector('[data-linha="' + CSS.escape(id) + '"]'); if (ln) ln.classList.add('novo'); }
    var tot = document.querySelector('.tt-total b'); if (tot && d > 0) { tot.classList.remove('pulsa'); void tot.offsetWidth; tot.classList.add('pulsa'); }
  }
  async function pagarCom(forma) {
    if (S.enviando || !FORMAS[forma]) return;
    if (forma !== 'dinheiro' && (!S.dados || !S.dados.pronto)) { S.erroPagar = 'A maquininha não está ligada ao totem agora. Pague em dinheiro ou peça ajuda no balcão.'; render(); return; }
    var itens = linhas().map(function (l) { return { id: l.p.id, q: l.q }; });
    if (!itens.length) { irPara('loja'); return; }
    if (S.forma !== forma) S.chave = null;
    S.forma = forma; S.chave = S.chave || uuid(); S.enviando = true; S.erroPagar = ''; render();
    try {
      var j = await api('cobrar', { chave: S.chave, itens: itens, forma: forma });
      S.enviando = false; S.cob = j.cobranca;
      if (S.cob.forma === 'dinheiro') {
        // dinheiro: o cliente leva o número ao balcão e paga lá; o totem libera para o próximo
        S.cart = {}; S.chave = null; vibrar([40, 30, 40]); irPara('dinheiro'); S.fimTela = Date.now() + PAGO_S * 1000; recarregarSilencioso(); return;
      }
      LS.set(CKEY, { id: S.cob.id, em: Date.now() });
      seguirCobranca();
    } catch (e) {
      S.enviando = false;
      var d = e.dados || {};
      if (d.cobranca) { S.cob = d.cobranca; S.chave = null; irPara('falha'); return; }
      if (d.indisponivel) {
        try { await carregar(); } catch (_) { /* segue */ }
        S.chave = null; S.erroPagar = ''; irPara('loja'); toast(e.message); return;
      }
      if (e.status === 401) { sairParaLogin('Sessão do totem expirada. Entre de novo.'); return; }
      S.erroPagar = e.message || 'Não deu para enviar para a maquininha. Tente de novo.';
      if (e.status === 423) { S.erroPagar = e.message; S.chave = null; if (d.caixa_fechado && S.dados) S.dados.caixa_aberto = false; }
      render();
    }
  }
  function seguirCobranca() {
    var c = S.cob; if (!c) return;
    if (c.forma === 'misto' && c.status === 'aguardando') {
      LS.set(CKEY, { id: c.id, em: Date.now(), misto: true });     // volta para ela se a página recarregar
      if (c.travado) { clearTimeout(S.pollTm); S.cancelando = false; S.avisoCancelar = ''; if (S.tela !== 'parcial') irPara('parcial'); else pgRender(); return; }
      if (S.tela === 'aguardando') { var pa = document.querySelector('.tb-mx-prog'), ix = pa ? pa.querySelector('li.agora') : null; if (!pa || !ix || Number(c.parte_atual) !== Array.prototype.indexOf.call(pa.children, ix)) { render(); } }
    }
    if (c.status === 'pago' && balcao()) { concluirVendaB(); return; }
    if (c.status === 'pago') { LS.set(CKEY, null); S.cart = {}; plim(); vibrar([60, 40, 60]); irPara('pago'); confete(); S.fimTela = Date.now() + PAGO_S * 1000; recarregarSilencioso(); return; }
    if (['falhou', 'cancelado', 'expirado', 'verificar'].indexOf(c.status) >= 0) {
      LS.set(CKEY, null); S.chave = null;
      if (c.status === 'cancelado' && S.cancelando) { S.cancelando = false; S.cob = null; irPara('loja'); toast('Compra cancelada'); return; }
      S.cancelando = false; irPara('falha'); S.fimTela = Date.now() + FALHA_S * 1000; return;
    }
    if (S.tela !== 'aguardando') irPara('aguardando');
    else {
      var t = document.getElementById('ttAguardaTxt');
      if (t) t.textContent = c.mp_status === 'at_terminal' ? 'A maquininha está esperando o seu pagamento…' : c.mp_status === 'action_required' ? 'Siga as instruções na maquininha…' : 'Enviando para a maquininha…';
    }
    clearTimeout(S.pollTm);
    S.pollTm = setTimeout(conferirCobranca, 2000);
  }
  function confete() {
    try {
      var cores = ['#1e6bff', '#22c55e', '#ffb020', '#ff3d5a', '#00a3e0', '#a855f7'], h = '';
      for (var i = 0; i < 70; i++) {
        h += '<i style="--x:' + (Math.random() * 100).toFixed(1) + '%;--w:' + (7 + Math.random() * 8).toFixed(0) + 'px;--c:' + cores[i % cores.length] +
          ';--d:' + (2.2 + Math.random() * 1.8).toFixed(2) + 's;--a:' + (Math.random() * .5).toFixed(2) + 's;--dx:' + (Math.random() * 240 - 120).toFixed(0) + 'px;--rx:' +
          Math.round(Math.random() * 1080) + 'deg;--rz:' + Math.round(Math.random() * 720 - 360) + 'deg"></i>';
      }
      var el = document.createElement('div'); el.className = 'tt-confete'; el.innerHTML = h; document.body.appendChild(el);
      setTimeout(function () { el.remove(); }, 4800);
    } catch (e) { /* sem confete */ }
  }
  async function conferirCobranca() {
    if (!S.cob || S.tela !== 'aguardando') return;
    try { var j = await api('situacao', { id: S.cob.id }); if (S.cob && j.cobranca && j.cobranca.id === S.cob.id) S.cob = j.cobranca; }
    catch (e) { if (e.status === 401) { sairParaLogin('Sessão do totem expirada. Entre de novo.'); return; } }
    seguirCobranca();
  }
  async function desistir() {
    if (!S.cob || S.cancelando) return;
    S.cancelando = true; S.avisoCancelar = ''; render();
    try {
      var j = await api('desistir', { id: S.cob.id });
      S.cob = j.cobranca || S.cob;
      if (j.aviso) { S.cancelando = false; S.avisoCancelar = j.aviso; }
      if (S.cob.status === 'cancelando') { S.avisoCancelar = 'Cancelando na maquininha…'; }
    } catch (e) { S.cancelando = false; S.avisoCancelar = e.message; }
    if (S.cob.status === 'aguardando') S.cancelando = false;
    render(); seguirCobranca();
  }
  async function recarregarSilencioso() {
    try {
      var mudou = await carregar(); if (S.cx || S.menu) return;
      if (S.tela === 'atrair') render();
      else if (balcao() && S.tela === 'loja' && !S.ov && !document.querySelector('.tt-main input:focus')) { var m = document.getElementById('ttMain'), y = m ? m.scrollTop : 0; render(); m = document.getElementById('ttMain'); if (m) m.scrollTop = y; }
      else if (mudou && S.tela === 'loja') render();
    }
    catch (e) { if (e.status === 401) sairParaLogin('Sessão do totem expirada. Entre de novo.'); }
  }
  function sairParaLogin(msg) {
    setSess(null); S.loginErro = msg || ''; S.dados = null;
    S.comanda = null; S.ov = null; S.pg = null; S.cm = null; S.fd = null; S.cb = null; S.cart = {}; S.busca = ''; S.cmN = 0; S.cmLista = null; clearTimeout(S.cmT);
    irPara('login');
  }

  async function iniciar() {
    if (!BASE || !KEY) { S.ultimoErro = 'Falta o arquivo k10-config.js com o endereço do banco.'; irPara('boot'); return; }
    if (!sess) { irPara('login'); return; }
    irPara('boot');
    try {
      var pp = await api('papel');
      if (['totem', 'admin', 'driver', 'gerente', 'caixa'].indexOf(pp.papel) < 0) { sairParaLogin('Este usuário não pode abrir o autoatendimento.'); return; }
      S.usuario = { nome: pp.nome || '', papel: pp.papel, login: (S.ultimoLogin || '') };
      S.modo = pp.modo === 'balcao' ? 'balcao' : 'totem';
      S.lojas = Array.isArray(pp.lojas) && pp.lojas.length ? pp.lojas : ['k10'];
      // senha provisória (criada pelo CEO): antes de trabalhar, o funcionário cria a senha dele
      if (pp.trocar_senha) { S.senha = { forcada: true }; irPara('senha'); return; }
      if (S.modo === 'balcao') {
        var salva = LS.get(LKEY, '');
        if (S.lojas.length > 1 && S.lojas.indexOf(salva) < 0) { irPara('lojas'); return; }
        S.loja = S.lojas.indexOf(salva) >= 0 ? salva : S.lojas[0];
      }
      await carregar();
    } catch (e) {
      if (e.status === 401 || e.status === 403) { sairParaLogin(e.status === 403 ? e.message : 'Entre com o usuário do totem.'); return; }
      S.ultimoErro = e.message || 'Sem conexão.'; irPara('boot'); setTimeout(iniciar, 15000); return;
    }
    // compra que estava na maquininha quando a página recarregou
    var pend = LS.get(CKEY, null);
    if (pend && pend.id && Date.now() - pend.em < (pend.misto ? 12 * 3600000 : 15 * 60000)) {
      try { var j = await api('situacao', { id: pend.id }); S.cob = j.cobranca; if (S.cob.status === 'aguardando' || S.cob.status === 'cancelando' || (S.cob.status === 'pago' && Date.now() - pend.em < 5 * 60000)) { S.tela = 'loja'; seguirCobranca(); return; } }
      catch (e) { /* segue para os anúncios */ }
      LS.set(CKEY, null);
    }
    zerar();
    if (S.modo === 'balcao') contarComandas();
  }

  /* ---------------- toques ---------------- */
  var segurar = null;
  root.addEventListener('pointerdown', function (e) {
    S.toque = Date.now(); audio();
    if (S.cx) S.cx.ate = Date.now() + 180000;
    var card = e.target.closest && e.target.closest('.tt-prod');
    if (card) {
      var r = card.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      card.style.setProperty('--ry', (px * 18).toFixed(1) + 'deg'); card.style.setProperty('--rx', (-py * 14).toFixed(1) + 'deg'); card.classList.add('tilt');
      var solta = function () { card.classList.remove('tilt'); card.style.removeProperty('--rx'); card.style.removeProperty('--ry'); };
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { card.addEventListener(ev, solta, { once: true }); });
    }
    var vit = e.target.closest && e.target.closest('#ttC3d');
    if (vit) { C3.arrasta = true; C3.x0 = C3.ultX = e.clientX; C3.g0 = C3.giro; C3.movido = 0; C3.vel = 0; C3.ultT = Date.now(); C3.ultimo = Date.now(); }
    if (S.avisoAte) { S.avisoAte = 0; var a = document.getElementById('ttAinda'); if (a) a.remove(); }
    var lg = e.target.closest && e.target.closest('[data-a="logo"]');
    clearTimeout(segurar);
    if (lg) segurar = setTimeout(function () { S.menu = true; S.confirmaSair = false; render(); vibrar(80); }, 3000);
  }, true);
  ['pointerup', 'pointercancel'].forEach(function (ev) { root.addEventListener(ev, function () { clearTimeout(segurar); if (C3.arrasta) { C3.arrasta = false; C3.ultimo = Date.now(); C3.alvo = Math.round((C3.giro + C3.vel * 8) / C3.passo) * C3.passo; } }, true); });
  root.addEventListener('pointermove', function (e) {
    if (!C3.arrasta) return;
    var dx = e.clientX - C3.x0, agora = Date.now();
    C3.movido = Math.max(C3.movido, Math.abs(dx));
    C3.giro = C3.g0 + dx * .3;
    var dt = Math.max(1, agora - C3.ultT); C3.vel = (e.clientX - C3.ultX) * .3 * (16 / dt); C3.ultX = e.clientX; C3.ultT = agora; C3.ultimo = agora;
    S.toque = agora;
  }, true);

  root.addEventListener('click', async function (e) {
    // em pé, com o carrinho aberto: tocar fora dele fecha o carrinho
    if (S.cartAberto && S.tela === 'loja' && !S.menu && !S.ov && !(e.target.closest && e.target.closest('#ttCart')) && window.matchMedia('(max-aspect-ratio: 1/1), (max-width: 860px)').matches) { S.cartAberto = false; atualizarCarrinho(); return; }
    var b = e.target.closest && e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    var a = b.dataset.a, id = b.dataset.id;
    if (S.cx) {
      if (a === 'olho') { var cmp = b.parentNode.querySelector('input'); if (cmp) { cmp.type = cmp.type === 'password' ? 'text' : 'password'; cmp.focus(); } return; }
      if (a.indexOf('cx-') !== 0) return;
      var X = S.cx;
      if (a === 'cx-sair') { cxSair(); return; }
      if (a === 'cx-atualizar') { await cxCarregar(); cxRender(); return; }
      if (a === 'cx-receber' || a === 'cx-entregue' || a === 'cx-cancelar') {
        if (a === 'cx-cancelar' && b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar'; return; }
        b.disabled = true;
        try { await cxApi(a === 'cx-receber' ? 'receber' : a === 'cx-entregue' ? 'entregue' : 'cancelar_dinheiro', { id: id }); toast(a === 'cx-receber' ? '💵 Recebido' : a === 'cx-entregue' ? '✅ Entregue' : 'Cancelado'); }
        catch (err) { X.erro = err.message; }
        await cxCarregar(); cxRender(); return;
      }
      return;
    }
    if (a === 'menu') { S.menu = true; S.confirmaSair = false; S.confirmaTrocar = false; render(); return; }
    if (S.menu && a.indexOf('m-') !== 0 && a.indexOf('b-') !== 0) return;
    if (a.indexOf('b-') === 0) { try { await acaoBalcao(a, id, b); } catch (err) { toast(err.message || 'Algo deu errado.'); } return; }
    if (a === 'entrar' || (S.tela === 'atrair' && a === 'logo')) {
      telaCheia(); manterAcesa();
      if (S.dados && (S.dados.loja_pausada || !S.dados.caixa_aberto)) { recarregarSilencioso(); return; }
      var sl = e.target.closest('.tt-sl');
      S.cat = sl && sl.dataset.cat && catPorId(sl.dataset.cat) && prodsDa(catPorId(sl.dataset.cat)).length ? sl.dataset.cat : null;
      irPara('loja'); window.scrollTo(0, 0); return;
    }
    if (a === 'logo') { if (S.tela === 'loja') { S.cat = null; render(); } return; }
    if (a === 'inicio') { S.cat = null; render(); var m = document.getElementById('ttMain'); if (m) m.scrollTop = 0; return; }
    if (a === 'cat') { S.cat = id; render(); var m2 = document.getElementById('ttMain'); if (m2) m2.scrollTop = 0; return; }
    if (a === 'mais') {
      if (b.closest('#ttC3d') && C3.movido > 10) return;      // foi giro da vitrine, não toque
      var foto = b.closest('.tt-prod, .tt-c3d-item'); foto = foto && foto.querySelector('img');
      somar(id, 1, b.closest('#ttCart') ? null : foto); return;
    }
    if (a === 'menos') { somar(id, -1); return; }
    if (a === 'limpar') { S.cart = {}; render(); if (S.comanda) agendarComanda(); return; }
    if (a === 'cart-abrir') { S.cartAberto = !S.cartAberto; atualizarCarrinho(); return; }
    if (a === 'finalizar' && balcao()) {
      if (!contaItens()) return;
      if (!caixaAbertoB()) { toast('Abra o seu caixa antes de receber.'); abrirCaixaB(); return; }
      S.pg = novoPg(); S.chave = null; S.cartAberto = false; irPara('pagar');
      if (S.comanda) salvarComandaAgora();
      return;
    }
    if (a === 'finalizar') {
      if (!contaItens()) return;
      if (S.dados && S.dados.loja_pausada) { toast('A K10 está fechada agora.'); return; }
      if (S.dados && !S.dados.caixa_aberto) { toast('O caixa do totem está fechado. Peça no balcão.'); return; }
      S.erroPagar = ''; S.chave = null; S.cartAberto = false; irPara('pagar'); return;
    }
    if (a === 'forma') { pagarCom(id); return; }
    if (a === 'voltar-cart') { S.erroPagar = ''; S.cob = null; S.chave = null; S.pg = null; S.cartAberto = !balcao() || window.matchMedia('(max-aspect-ratio: 1/1), (max-width: 860px)').matches; irPara('loja'); return; }
    if (a === 'desistir') { desistir(); return; }
    if (a === 'tentar') { S.cob = null; S.chave = null; S.erroPagar = ''; if (balcao()) { S.pg = S.pg || novoPg(); S.pg.enviando = false; } irPara('pagar'); return; }
    if (a === 'concluir') { zerar(); return; }
    if (a === 'continuar') { S.avisoAte = 0; render(); return; }
    if (a === 'recarregar') { location.reload(); return; }
    if (a === 'olho') { var c = b.parentNode.querySelector('input'); if (c) { c.type = c.type === 'password' ? 'text' : 'password'; c.focus(); } return; }
    if (a === 'm-fechar') { S.menu = false; render(); return; }
    if (a === 'm-caixa' && balcao()) { S.menu = false; abrirCaixaB(); return; }
    if (a === 'm-caixa') {
      S.cx = { etapa: 'login', loginSugerido: S.usuario.papel !== 'totem' ? (LS.get('k10-totem-ultimo', '') || '') : '', login: '', senha: '', dados: null, erro: '', contado: '', obs: '' };
      render(); setTimeout(function () { var f = document.querySelector('#ttCxLogin [name=' + (S.cx && S.cx.loginSugerido ? 'senha' : 'login') + ']'); if (f) f.focus(); }, 60); return;
    }
    if (a === 'm-trocar') {
      if (!S.confirmaTrocar) { S.confirmaTrocar = true; render(); return; }
      try { await authReq('logout', {}); } catch (_) { /* segue */ }
      S.menu = false; S.confirmaTrocar = false; S.cart = {}; LS.set(CKEY, null); sairParaLogin('Entre com o novo usuário.'); return;
    }
    if (a === 'm-recarregar') { location.reload(); return; }
    if (a === 'm-cheia') { S.menu = false; telaCheia(); render(); return; }
    if (a === 'm-sair') {
      if (!S.confirmaSair) { S.confirmaSair = true; render(); return; }
      try { await authReq('logout', {}); } catch (_) { /* segue */ }
      S.menu = false; sairParaLogin('Tablet desconectado.'); return;
    }
  });

  // pagamento dividido: Enter no valor da parte = Adicionar (o botão de receber fica travado até fechar o total)
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'tbMxVal') { e.preventDefault(); addParte(); }
  });
  root.addEventListener('input', function (e) {
    if (balcao() && e.target && !S.cx) { inputBalcao(e.target); return; }
    if (!S.cx || !e.target) return;
    if (e.target.id === 'ttCxContado') {
      S.cx.contado = e.target.value; S.cx.confirma = false;
      var r2 = S.cx.dados && S.cx.dados.caixa && S.cx.dados.caixa.resumo, v = centavosDe(e.target.value);
      var el = document.getElementById('ttCxConf'); if (el) el.innerHTML = cxConferencia(v === null || isNaN(v) || !r2 ? null : v - (r2.esperado_dinheiro || 0));
    }
    if (e.target.name === 'obs') S.cx.obs = e.target.value;
    S.cx.ate = Date.now() + 180000;
  }, true);
  root.addEventListener('submit', async function (e) {
    var f0 = e.target;
    if (f0 && /^ttB/.test(f0.id)) { e.preventDefault(); try { await enviarFormBalcao(f0); } catch (err) { toast(err.message || 'Algo deu errado.'); } return; }
    if (f0 && S.cx && /^ttCx/.test(f0.id)) {
      e.preventDefault();
      var X = S.cx;
      if (f0.id === 'ttCxLogin') {
        X.login = String(f0.login.value || '').trim().toLowerCase(); X.senha = String(f0.senha.value || '');
        if (!X.login || !X.senha) return;
        X.ocupado = true; X.erro = ''; cxRender();
        await cxCarregar();
        if (X.dados && !X.erro) X.etapa = 'painel';
        cxRender();
        if (X.etapa === 'login') { var cs = document.querySelector('#ttCxLogin [name=senha]'); if (cs) cs.focus(); }
        return;
      }
      if (f0.id === 'ttCxAbrir') {
        var troco = centavosDe(f0.troco.value);
        if (troco === null) troco = 0;
        if (isNaN(troco)) { X.erro = 'Troco inválido. Ex.: 50,00'; cxRender(); return; }
        X.ocupado = true; cxRender();
        try { await cxApi('caixa_abrir', { troco: troco }); toast('🔓 Caixa aberto'); X.erro = ''; } catch (err) { X.erro = err.message; }
        await cxCarregar(); cxRender(); recarregarSilencioso(); return;
      }
      if (f0.id === 'ttCxFechar') {
        var contado = centavosDe(f0.contado.value);
        if (contado === null || isNaN(contado)) { X.erro = 'Digite o dinheiro contado na gaveta. Ex.: 120,50'; cxRender(); return; }
        if (!X.confirma) { X.confirma = true; X.erro = ''; cxRender(); return; }
        X.ocupado = true; cxRender();
        try { var r = await cxApi('caixa_fechar', { contado: contado, obs: f0.obs.value }); X.fechado = r.caixa; X.erro = ''; }
        catch (err) { X.erro = err.message; X.confirma = false; }
        X.ocupado = false; cxRender(); recarregarSilencioso(); return;
      }
      return;
    }
    var f = e.target; if (!f || f.id !== 'ttLogin') return;
    e.preventDefault();
    var lg = String(f.login.value || '').trim().toLowerCase(), pw = String(f.senha.value || '');
    if (!lg || !pw) return;
    var bt = f.querySelector('button[type=submit]'); bt.disabled = true; bt.textContent = 'Conferindo…';
    try {
      var email = lg.indexOf('@') >= 0 ? lg : lg + '@' + DOMAIN;
      setSess(sessOf(await authReq('token?grant_type=password', { email: email, password: pw })));
      S.ultimoLogin = lg; LS.set('k10-totem-ultimo', lg);
      LS.set(LKEY, null);              // quem trabalha nas duas lojas escolhe a loja a cada entrada
      S.loginErro = ''; telaCheia(); manterAcesa(); await iniciar();
    } catch (err) {
      S.loginErro = err.status === 400 ? 'Usuário ou senha incorretos.' : (err.message || 'Não foi possível entrar.');
      setSess(null); irPara('login');
    }
  });

  /* ---------------- leitor de código de barras ----------------
     O leitor USB ou Bluetooth funciona como um teclado: "digita" os números bem rápido e aperta Enter.
     Não precisa tocar em nada: lendo o código, o produto entra no carrinho. */
  var LEITOR = { buf: '', t0: 0, ult: 0 };
  function lerCodigo(cod) {
    var p = S.porEan && (S.porEan[cod] || (cod.length === 13 && cod.charAt(0) === '0' ? S.porEan[cod.slice(1)] : null));
    if (S.tela === 'pagar' || S.tela === 'aguardando' || S.tela === 'parcial') { bip(false); toast('Termine o pagamento antes de passar outro produto.'); return; }
    if (!balcao() && S.dados && (S.dados.loja_pausada || !S.dados.caixa_aberto)) { bip(false); if (S.tela === 'loja') toast('O caixa do totem está fechado.'); return; }
    if (balcao() && S.ov) { bip(false); toast('Feche a janela aberta para passar produtos.'); return; }
    if (!p) { bip(false); if (S.tela !== 'loja') { S.cat = null; irPara('loja'); } toast('Código ' + cod + ' não cadastrado. Cadastre em Preços e margem.'); return; }
    if (S.tela === 'pago' || S.tela === 'dinheiro' || S.tela === 'falha') { if (!(balcao() && S.tela === 'falha')) S.cart = {}; S.cob = null; S.chave = null; S.pg = null; LS.set(CKEY, null); }
    if (S.tela !== 'loja') { S.cat = null; S.avisoAte = 0; irPara('loja'); telaCheia(); manterAcesa(); }
    if (S.avisoAte) { S.avisoAte = 0; var a = document.getElementById('ttAinda'); if (a) a.remove(); }
    var antes = qtd(p.id);
    somar(p.id, 1, null);
    if (qtd(p.id) > antes) { bip(true); var l = document.querySelector('[data-linha="' + CSS.escape(p.id) + '"]'); if (l) { l.classList.remove('lido'); void l.offsetWidth; l.classList.add('lido'); } }
    else bip(false);
  }
  document.addEventListener('keydown', function (e) {
    var alvo = e.target, campo = alvo && /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName);
    if (campo || S.tela === 'login' || S.tela === 'boot' || S.tela === 'lojas' || S.cx || S.menu) return;     // digitando em um campo: não é o leitor
    var agora = Date.now();
    if (e.key === 'Enter' || e.key === 'Tab') {
      var cod = LEITOR.buf, rapido = cod.length >= 8 && (LEITOR.ult - LEITOR.t0) / Math.max(1, cod.length - 1) < 80;
      LEITOR.buf = '';
      if (cod && /^\d{8,14}$/.test(cod) && rapido) { e.preventDefault(); S.toque = agora; lerCodigo(cod); }
      return;
    }
    if (/^\d$/.test(e.key)) {
      if (agora - LEITOR.ult > 120) { LEITOR.buf = ''; LEITOR.t0 = agora; }
      LEITOR.buf += e.key; LEITOR.ult = agora;
      if (LEITOR.buf.length > 20) LEITOR.buf = '';
      e.preventDefault();
    }
  }, true);

  // busca do balcão: Enter (ou o leitor de código de barras dentro da busca) põe o produto no carrinho
  root.addEventListener('keydown', function (e) {
    var t = e.target; if (!t || t.id !== 'tbBusca' || e.key !== 'Enter') return;
    e.preventDefault();
    var txt = String(t.value || '').trim(), dig = txt.replace(/\D/g, '');
    var p = /^\d{8,14}$/.test(txt) && S.porEan ? (S.porEan[dig] || (dig.length === 13 && dig.charAt(0) === '0' ? S.porEan[dig.slice(1)] : null)) : null;
    var l = p ? [p] : buscarProdutos(txt);
    if (l.length !== 1) { if (/^\d{8,14}$/.test(txt)) { bip(false); toast('Código ' + txt + ' não cadastrado.'); } return; }
    somar(l[0].id, 1, null); bip(true);
    S.busca = ''; t.value = ''; var r = document.getElementById('tbRes'); if (r) r.innerHTML = ''; var cs = document.querySelector('.tb-cats'); if (cs) cs.hidden = false;
  });
  root.addEventListener('change', function (e) {
    if (balcao() && e.target && e.target.type === 'checkbox' && e.target.dataset.pg) inputBalcao(e.target);
    if (e.target && e.target.id === 'tbFotoIn' && e.target.files && e.target.files[0]) buscarPorFoto(e.target.files[0]);
  }, true);
  document.addEventListener('contextmenu', function (e) { if (!e.target.closest('input')) e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });

  /* ---------------- relógio: inatividade, contagem e atualização ---------------- */
  setInterval(function () {
    var agora = Date.now();
    if (S.tela === 'aguardando') { var t = document.getElementById('ttTempo'); if (t) t.textContent = restante(); }
    if ((S.tela === 'pago' || S.tela === 'falha' || S.tela === 'dinheiro') && S.fimTela) {
      var s = Math.max(0, Math.ceil((S.fimTela - agora) / 1000)), el = document.getElementById('ttAuto');
      if (el) el.textContent = s;
      if (s <= 0) { S.fimTela = 0; zerar(); return; }
    }
    if (S.cx && S.cx.ate && agora > S.cx.ate && S.cx.etapa !== 'login' && !S.cx.fechado) { cxSair(); toast('Caixa fechado por segurança (3 min parado).'); return; }
    if (S.cx || S.menu) return;
    if (balcao()) {
      // balcão: sem "Ainda está aí?"; atualiza produtos, caixa e comandas de tempos em tempos
      if (S.tela === 'loja' && !S.ov && agora - S.carregadoEm > 120000 && !S.recarregando && !document.querySelector('input:focus')) {
        S.recarregando = true; recarregarSilencioso().then(function () { S.recarregando = false; }); contarComandas();
      }
      return;
    }
    if ((S.tela === 'loja' || S.tela === 'pagar') && !S.enviando) {
      var limiteMs = ((S.dados && S.dados.inatividade_s) || 60) * 1000;
      if (!S.avisoAte && agora - S.toque > limiteMs) { S.avisoAte = agora + AVISO_S * 1000; render(); }
      else if (S.avisoAte) {
        var n = document.getElementById('ttAindaN'); if (n) n.textContent = Math.max(0, Math.ceil((S.avisoAte - agora) / 1000));
        if (agora >= S.avisoAte) zerar();
      }
    }
    if (S.tela === 'atrair' && S.dados && agora - S.carregadoEm > RECARREGA_MIN * 60000 && !S.recarregando) {
      S.recarregando = true; recarregarSilencioso().then(function () { S.recarregando = false; });
    }
  }, 1000);

  // sem a fonte condensada (internet lenta), os títulos ficam um pouco menores para caber
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!document.fonts.check('800 20px "Saira Condensed"')) document.documentElement.classList.add('sem-saira'); }); } catch (e) { /* sem API de fontes */ }
  window.K10Totem = { estado: S, plim: plim, ler: lerCodigo };   // para testes e suporte
  iniciar();
})();
