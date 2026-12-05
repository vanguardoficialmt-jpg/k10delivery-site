/* K10 Delivery · Visão geral do CEO · 03/12/2026 · refeita em 05/12/2026
   Carregado só no Portal da Equipe, depois do app.js, do totem-painel.js e do fiado-dados.js. Substitui a aba
   "Visão geral" do CEO (gerente e motorista continuam como antes).

   05/12/2026:
   - Abre no dia de HOJE. Setas ◀ ▶ e calendário para ver qualquer dia; "Mês" e "Tudo" continuam.
   - Fiado NÃO conta no dia em que saiu: aparece separado ("Saiu no fiado") e só entra na venda e no lucro no dia em
     que o cliente paga (cada pagamento quita as compras mais antigas, com o lucro proporcional · fiado-dados.js).
   - Gráfico dia a dia: custo da mercadoria + lucro de cada dia (passe o dedo/mouse para ver, toque para abrir o dia).
     Usa o custo de "Preços e margem": preencheu um custo, o gráfico já se ajusta.
   - Fiado aqui é só resumo (falta receber, atrasado, datas para receber). O detalhe fica na aba "📒 Fiado".
   - Estoque em dinheiro conta caixinha + lata uma vez só (k10_embalagens): Skol lata e Caixinha Skol viram uma linha.
   - "Resultado do mês com gastos" também passa a contar o fiado só quando pago.

   Mostra também: vendas por canal (autoatendimento K10/K11, site, cupom K11), por atendente, notas da K11 e lucro
   por produto. As vendas e o estoque vêm do próprio portal (DB). Caixas abertos e notas vêm das funções k10-totem
   e k10-nfce (só leitura). */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode')) !== 'equipe') return;
  if (typeof staffDashboard !== 'function') return;

  var SB = window.K10_SB || {};
  var BASE = String(SB.url || '').replace(/\/+$/, '') + '/functions/v1/';
  var VALIDADE = 60000;               // 1 minuto de cache para o que vem do servidor
  var FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado', outro: 'Outro' };
  var LOJA = { k10: 'K10', k11: 'K11' };
  var FI = window.K10_FIADO || null;
  var SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

  function hojeLocal() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }); }
  function hoje() { return hojeLocal(); }
  var V = { per: 'dia', dia: hoje(), mes: hoje().slice(0, 7), todosProd: false, rem: {}, tabela: false };

  function h(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(c) { return (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function brlC(c) {          // curto, para o eixo e os rótulos do gráfico
    var v = Number(c || 0) / 100, a = Math.abs(v);
    if (a >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
    if (a >= 1e3) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: a >= 1e4 ? 0 : 2 }) + ' mil';
    return 'R$ ' + v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  }
  function pc(x) { return Number.isFinite(x) ? (x * 100).toFixed(1).replace('.', ',') + '%' : '—'; }
  function n(x) { return Number(x || 0).toLocaleString('pt-BR'); }
  function dm(iso) { return iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function nomeMes(ym) {
    var p = String(ym || '').split('-');
    var t = new Date(Number(p[0]), Number(p[1]) - 1, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function mesCurto(ym) { var p = String(ym).split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, 15).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''); }
  function ultimoDia(ym) { var p = ym.split('-'); return ym + '-' + String(new Date(Number(p[0]), Number(p[1]), 0).getDate()).padStart(2, '0'); }
  function diasAtras(d) { return new Date(Date.now() - d * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }); }
  function somarDias(dia, k) { var d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); }
  function semana(dia) { return SEMANA[new Date(dia + 'T12:00:00Z').getUTCDay()]; }
  function dataBr(dia) { var p = String(dia || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }
  function dataLonga(dia) {
    var t = semana(dia) + ', ' + dataBr(dia) + '/' + dia.slice(0, 4);
    if (dia === hoje()) return 'Hoje · ' + t;
    if (dia === somarDias(hoje(), -1)) return 'Ontem · ' + t;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  /* ---------------- servidor (só leitura) ---------------- */
  async function api(fn, acao, dados) {
    var F = window.K10_SB_API && window.K10_SB_API.token, tk = null;
    try { tk = F ? await F() : null; } catch (e) { tk = null; }
    if (!tk) throw new Error('Sessão expirada. Entre de novo no portal.');
    var r;
    try {
      r = await fetch(BASE + fn, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', apikey: SB.key || '', Authorization: 'Bearer ' + tk }, body: JSON.stringify(Object.assign({ acao: acao }, dados || {})) });
    } catch (e) { throw new Error('Sem conexão com o servidor agora.'); }
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok) throw new Error((j && j.erro) || ('Erro ' + r.status));
    return j;
  }
  /** pede ao servidor só quando o dado ficou velho; quando chega, redesenha a Visão geral */
  function remoto(chave, carregar) {
    var x = V.rem[chave] || (V.rem[chave] = { dados: null, erro: '', em: 0, indo: false });
    if (!x.indo && Date.now() - x.em > VALIDADE) {
      x.indo = true;
      carregar().then(function (d) { x.dados = d; x.erro = ''; }, function (e) { x.erro = (e && e.message) || 'Não consegui carregar.'; })
        .then(function () { x.indo = false; x.em = Date.now(); redesenhar(); });
    }
    return x;
  }
  function naTela() { try { return staffTab === 'dashboard' && !!document.querySelector('.vg'); } catch (e) { return false; } }
  function redesenhar() { if (!naTela()) return; try { if (document.getElementById('modal') && !document.getElementById('modal').hidden) return; render(); } catch (e) { /* fora do portal */ } }
  function fiado() {             // dados do fiado (busca de novo quando ficou velho)
    if (!FI) return null;
    FI.carregar(false);
    return FI.dados ? FI.calcular() : null;
  }
  if (FI) FI.ouvir(redesenhar);

  /* ---------------- período escolhido ---------------- */
  function intervalo() {
    if (V.per === 'dia') return { de: V.dia, ate: V.dia, rot: dataLonga(V.dia) };
    if (V.per === 'mes') return { de: V.mes + '-01', ate: ultimoDia(V.mes), rot: nomeMes(V.mes) };
    return { de: '0000-00-00', ate: '9999-99-99', rot: 'Todo o período' };
  }

  /* ---------------- vendas do portal ---------------- */
  function diaDo(o) {
    if (o.dateKey) return o.dateKey;
    var m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(o.created || ''));
    return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
  }
  /** dívida antiga lançada como produto no balcão (ex.: 30/11): não é venda */
  function divida(o) { return !!(FI && o && FI.ehDivida(o.id)); }
  function concluida(o) { return o && (o.status === 'entregue' || o.status === 'retirado'); }
  function emAndamento(o) { return o && ['pendente', 'aprovado', 'preparando', 'separando', 'pronto', 'saiu', 'em_rota', 'rota', 'aceito'].indexOf(o.status) >= 0; }
  function canal(o) {
    if (o.origin === 'totem') return o.unit === 'k11' ? 'auto11' : 'auto10';
    if (o.unit === 'k11') return 'k11';
    return 'site';
  }
  function eFiado(o) { return !!o.fiado || o.payment === 'fiado'; }
  function forma(o) {
    if (eFiado(o)) return 'fiado';
    var t = o.totem && typeof o.totem === 'object' ? o.totem.forma : '';
    if (t === 'debito' || t === 'credito') return t;
    return FORMAS[o.payment] ? o.payment : 'outro';
  }
  function quem(o) {
    if (o.origin === 'totem') return o.canal === 'balcao' ? (o.sellerName || 'Atendente') : 'Totem (tablet)';
    var u = null;
    try { u = o.sellerId ? DB.users.find(function (x) { return x.id === o.sellerId; }) : null; } catch (e) { u = null; }
    return o.sellerName || (u && u.name) || 'Cupom/balcão';
  }
  /** custo de 1 unidade: o custo cadastrado hoje (igual ao resto do portal); sem ele, o custo gravado na venda */
  function custoUn(o, id) {
    var p = null;
    try { p = item(id); } catch (e) { p = null; }
    if (p && typeof p.cost === 'number') return p.cost;
    var c = o.costs && o.costs[id];
    return typeof c === 'number' ? c : null;
  }
  function custoPedido(o) {
    if (FI) return FI.custoPedido(o);
    var c = 0, falta = 0;
    Object.keys(o.needs || {}).forEach(function (id) {
      var q = Number(o.needs[id]) || 0, u = custoUn(o, id);
      if (u === null) falta += q; else c += u * q;
    });
    return { c: c, falta: falta };
  }
  /** quanto desta venda foi para o fiado (toda, ou a parte do fiado da venda dividida) */
  function parteFiado(o) {
    if (FI) return FI.parteFiado(o);
    var t = Number(o.total) || 0;
    if (Array.isArray(o.payments) && o.payments.length) return Math.min(t, o.payments.reduce(function (a, p) { return a + (p.forma === 'fiado' ? Number(p.valor) || 0 : 0); }, 0));
    return eFiado(o) ? t : 0;
  }
  function vazio() { return { n: 0, nPagas: 0, total: 0, custo: 0, lucro: 0, falta: 0, desc: 0, formas: {}, fiado: 0, nFiado: 0, lucroFiado: 0, custoFiado: 0 }; }
  /** soma uma venda: só a parte paga na hora conta; a parte do fiado fica separada (entra quando for paga) */
  function somar(g, o) {
    var t = Number(o.total) || 0, cp = custoPedido(o), fv = parteFiado(o), ns = t - fv;
    var custoNs = t ? Math.round(cp.c * ns / t) : 0, lucroNs = ns - custoNs;
    g.n++; g.total += ns; g.custo += custoNs; g.lucro += lucroNs; g.desc += Number(o.discount) || 0;
    if (ns > 0) { g.nPagas++; g.falta += cp.falta; }
    if (fv) { g.fiado += fv; g.nFiado++; g.custoFiado += cp.c - custoNs; g.lucroFiado += (t - cp.c) - lucroNs; }
    var pts = Array.isArray(o.payments) && o.payments.length ? o.payments : null;
    if (pts) {
      pts.forEach(function (p) { if (p.forma === 'fiado') return; var k = FORMAS[p.forma] ? p.forma : 'outro'; g.formas[k] = (g.formas[k] || 0) + (Number(p.valor) || 0); });
    } else if (!fv) { var fm = forma(o); g.formas[fm] = (g.formas[fm] || 0) + t; }
  }
  function calcular(I) {
    var R = { tudo: vazio(), auto10: vazio(), auto11: vazio(), site: vazio(), k11: vazio(), pessoas: {}, produtos: {}, andamento: { n: 0, total: 0 } };
    (DB.orders || []).forEach(function (o) {
      var d = diaDo(o);
      if (d < I.de || d > I.ate || divida(o)) return;
      if (!concluida(o)) { if (emAndamento(o) && canal(o) === 'site') { R.andamento.n++; R.andamento.total += Number(o.total) || 0; } return; }
      somar(R.tudo, o); somar(R[canal(o)], o);
      if (o.origin === 'totem' || o.unit === 'k11') {
        var loja = o.unit === 'k11' ? 'k11' : 'k10', nome = quem(o), k = loja + '|' + nome;
        var p = R.pessoas[k] || (R.pessoas[k] = Object.assign(vazio(), { loja: loja, nome: nome }));
        somar(p, o);
      }
      porProduto(R.produtos, o);
    });
    // fiado pago no período: entra na venda e no lucro agora
    R.rec = FI && FI.dados ? FI.recebidoEntre(I.de, I.ate) : null;
    var r = R.rec || { valor: 0, custo: 0, lucro: 0, n: 0 };
    R.conta = { total: R.tudo.total + r.valor, custo: R.tudo.custo + r.custo, lucro: R.tudo.lucro + r.lucro };
    return R;
  }
  /** faturamento e custo de cada produto (só a parte paga na hora; desconto repartido pelos itens; combos numa linha) */
  function porProduto(m, o) {
    var t = Number(o.total) || 0, fv = parteFiado(o), parte = t ? (t - fv) / t : 0;
    if (parte <= 0) return;
    var linhas = Array.isArray(o.lines) ? o.lines : [];
    var soma = linhas.reduce(function (s, l) { return s + (Number(l.price) || 0) * (Number(l.q) || 0); }, 0);
    var fator = soma > 0 ? t / soma : 1, custoP = 0, combos = [];
    linhas.forEach(function (l) {
      var q = Number(l.q) || 0, fat = Math.round((Number(l.price) || 0) * q * fator * parte), key = String(l.key || '');
      if (key.indexOf('p:') === 0) {
        var id = key.slice(2), it = null;
        try { it = item(id); } catch (e) { it = null; }
        var r = m[id] || (m[id] = { nome: (it && it.name) || l.name || id, q: 0, fat: 0, custo: 0, falta: 0 });
        var u = custoUn(o, id);
        r.q += q * parte; r.fat += fat;
        if (u === null) r.falta += q; else { r.custo += Math.round(u * q * parte); custoP += u * q; }
      } else combos.push({ key: key, nome: l.name || 'Combo', q: q, fat: fat });
    });
    if (!combos.length) return;
    var resto = Math.max(0, custoPedido(o).c - custoP) * parte, fatC = combos.reduce(function (s, c) { return s + c.fat; }, 0);
    combos.forEach(function (c) {
      var r = m[c.key] || (m[c.key] = { nome: '🔥 ' + c.nome, q: 0, fat: 0, custo: 0, falta: 0 });
      r.q += c.q * parte; r.fat += c.fat; r.custo += fatC ? Math.round(resto * c.fat / fatC) : 0;
    });
  }

  /* ---------------- dia a dia (gráfico) ---------------- */
  function barrasDoMes(ym) {
    var ult = Number(ultimoDia(ym).slice(8)), hj = hoje(), lista = [], porDia = {};
    for (var d = 1; d <= ult; d++) {
      var k = ym + '-' + String(d).padStart(2, '0');
      if (k > hj) break;
      var b = { k: k, rot: String(d), sub: semana(k), total: 0, custo: 0, lucro: 0, fiado: 0, fiadoPago: 0, n: 0 };
      lista.push(b); porDia[k] = b;
    }
    (DB.orders || []).forEach(function (o) {
      if (!concluida(o) || divida(o)) return;
      var b = porDia[diaDo(o)];
      if (!b) return;
      var g = vazio(); somar(g, o);
      b.total += g.total; b.custo += g.custo; b.lucro += g.lucro; b.fiado += g.fiado; b.n++;
    });
    if (FI && FI.dados) {
      var R = FI.calcular();
      (R ? R.pecas : []).forEach(function (p) {
        var b = porDia[p.dia];
        if (!b || p.estorno) return;
        b.total += p.valor; b.custo += p.custo; b.lucro += p.lucro; b.fiadoPago += p.valor;
      });
    }
    return lista;
  }
  function barrasDosMeses() {
    var hj = hoje().slice(0, 7), meses = {}, lista = [];
    (DB.orders || []).forEach(function (o) {
      if (!concluida(o) || divida(o)) return;
      var ym = diaDo(o).slice(0, 7);
      if (!ym) return;
      var b = meses[ym] || (meses[ym] = { k: ym, total: 0, custo: 0, lucro: 0, fiado: 0, fiadoPago: 0, n: 0 });
      var g = vazio(); somar(g, o);
      b.total += g.total; b.custo += g.custo; b.lucro += g.lucro; b.fiado += g.fiado; b.n++;
    });
    if (FI && FI.dados) {
      var R = FI.calcular();
      (R ? R.pecas : []).forEach(function (p) {
        if (p.estorno) return;
        var ym = p.dia.slice(0, 7), b = meses[ym] || (meses[ym] = { k: ym, total: 0, custo: 0, lucro: 0, fiado: 0, fiadoPago: 0, n: 0 });
        b.total += p.valor; b.custo += p.custo; b.lucro += p.lucro; b.fiadoPago += p.valor;
      });
    }
    Object.keys(meses).sort().forEach(function (k) { if (k <= hj) { var b = meses[k]; b.rot = mesCurto(k); b.sub = k.slice(2, 4); lista.push(b); } });
    return lista.slice(-12);
  }
  function teto(v) {                 // escala "redonda" do eixo
    if (v <= 0) return 10000;
    var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  var BARRAS = {};
  function grafico(lista, sel, porMes) {
    BARRAS = {};
    if (!lista.length) return '<p class="tiny muted">Sem dias para mostrar.</p>';
    var slot = Math.max(porMes ? 44 : 26, Math.min(70, Math.floor(900 / lista.length))), esq = 68, dir = 10, cima = 18, baixo = 34, alt = 200;
    var W = Math.max(esq + dir + lista.length * slot, 320), H = alt;
    var max = teto(Math.max.apply(null, lista.map(function (b) { return Math.max(b.custo + Math.max(0, b.lucro), b.total); })));
    var y = function (v) { return cima + (1 - Math.max(0, v) / max) * (H - cima - baixo); }, base = y(0);
    var s = '<svg class="vg-svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Custo e lucro ' + (porMes ? 'por mês' : 'por dia') + '">';
    [0, 0.5, 1].forEach(function (f) {
      var v = max * f, yy = y(v);
      s += '<line class="vg-grid" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + yy + '" y2="' + yy + '"/>' +
        '<text class="vg-ax" x="' + (esq - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + h(brlC(v)) + '</text>';
    });
    lista.forEach(function (b, i) {
      BARRAS[b.k] = b;
      var x0 = esq + i * slot, bw = Math.min(porMes ? 26 : 22, slot - 8), x = x0 + (slot - bw) / 2, on = b.k === sel;
      if (on) s += '<rect class="vg-selbg" x="' + (x0 + 1) + '" y="' + (cima - 8) + '" width="' + (slot - 2) + '" height="' + (H - cima - baixo + 8 + 30) + '" rx="6"/>';
      var custoAlto = b.lucro < 0 ? b.total : b.custo, yc = y(custoAlto);
      if (custoAlto > 0) s += '<rect class="vg-b-custo" x="' + x + '" y="' + yc + '" width="' + bw + '" height="' + Math.max(1, base - yc) + '" rx="2"/>';
      if (b.lucro > 0) {
        var yl = y(b.custo + b.lucro), hl = Math.max(1, yc - yl - (custoAlto > 0 ? 2 : 0));
        s += '<rect class="vg-b-lucro" x="' + x + '" y="' + yl + '" width="' + bw + '" height="' + hl + '" rx="3"/>';
      }
      if (b.fiado > 0) s += '<circle class="vg-b-fiado" cx="' + (x + bw / 2) + '" cy="' + (base + 6) + '" r="2.5"/>';
      if (on && b.total > 0) s += '<text class="vg-lbl" x="' + (x + bw / 2) + '" y="' + (y(Math.max(b.total, b.custo + b.lucro)) - 5) + '" text-anchor="middle">' + h(brlC(b.total)) + '</text>';
      s += '<text class="vg-ax' + (on ? ' on' : '') + '" x="' + (x0 + slot / 2) + '" y="' + (H - baixo + 18) + '" text-anchor="middle">' + h(b.rot) + '</text>' +
        '<text class="vg-ax2" x="' + (x0 + slot / 2) + '" y="' + (H - baixo + 30) + '" text-anchor="middle">' + h(b.sub || '') + '</text>' +
        '<rect class="vg-hit" data-vgd="' + h(b.k) + '" data-mes="' + (porMes ? '1' : '') + '" x="' + x0 + '" y="0" width="' + slot + '" height="' + H + '"/>';
    });
    s += '<line class="vg-base" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + base + '" y2="' + base + '"/></svg>';
    return s;
  }
  function textoBarra(b, porMes) {
    var marg = b.total ? b.lucro / b.total : NaN, sobre = b.custo ? b.lucro / b.custo : NaN;
    return '<b>' + h(porMes ? nomeMes(b.k) : dataLonga(b.k)) + '</b>' +
      '<span>Vendido (conta) <b>' + brl(b.total) + '</b></span>' +
      '<span><i class="vg-sw custo"></i>Custo <b>' + brl(b.custo) + '</b></span>' +
      '<span><i class="vg-sw lucro"></i>Lucro <b>' + brl(b.lucro) + '</b></span>' +
      '<span>Margem ' + pc(marg) + ' · sobre o custo ' + pc(sobre) + '</span>' +
      (b.fiadoPago ? '<span>📒 Fiado pago: ' + brl(b.fiadoPago) + '</span>' : '') +
      (b.fiado ? '<span class="vg-fi">📒 Saiu no fiado (não conta): ' + brl(b.fiado) + '</span>' : '') +
      '<small>' + (porMes ? 'Toque para ver o mês' : 'Toque para ver o dia') + '</small>';
  }
  function secGrafico() {
    var porMes = V.per === 'tudo', ym = V.per === 'dia' ? V.dia.slice(0, 7) : V.mes;
    var lista = porMes ? barrasDosMeses() : barrasDoMes(ym), sel = porMes ? '' : (V.per === 'dia' ? V.dia : '');
    var tab = V.tabela ? '<div class="table-wrap" style="margin-top:10px"><table class="data-table"><tr><th>' + (porMes ? 'Mês' : 'Dia') + '</th><th>Vendido (conta)</th><th>Custo</th><th>Lucro</th><th>Margem</th><th>Sobre o custo</th><th>Saiu no fiado</th></tr>' +
      lista.slice().reverse().map(function (b) {
        return '<tr><td>' + h(porMes ? nomeMes(b.k) : semana(b.k) + ' ' + dataBr(b.k)) + '</td><td><b>' + brl(b.total) + '</b></td><td>' + brl(b.custo) + '</td><td class="' + (b.lucro < 0 ? 'red-text' : 'green-text') + '">' + brl(b.lucro) + '</td>' +
          '<td>' + pc(b.total ? b.lucro / b.total : NaN) + '</td><td>' + pc(b.custo ? b.lucro / b.custo : NaN) + '</td><td class="vg-fi">' + (b.fiado ? brl(b.fiado) : '—') + '</td></tr>';
      }).join('') + '</table></div>' : '';
    return '<section class="panel vg-sec"><div class="vg-sec-head"><h3>📊 Lucro e custo ' + (porMes ? 'mês a mês' : 'dia a dia · ' + h(nomeMes(ym).toLowerCase())) + '</h3>' +
      '<div class="vg-legend2"><span><i class="vg-sw custo"></i>Custo da mercadoria</span><span><i class="vg-sw lucro"></i>Lucro</span><span><i class="vg-dot"></i>teve fiado (não conta)</span></div></div>' +
      '<div class="vg-chart" id="vgChart">' + grafico(lista, sel, porMes) + '<div class="vg-tip" id="vgTip" hidden></div></div>' +
      '<div class="vg-chart-foot"><p class="tiny muted">A barra inteira é o que entrou de venda; a parte azul é o lucro. Usa o custo de "Preços e margem": preencheu um custo, o gráfico já se ajusta. Fiado entra no dia em que é pago.</p>' +
      '<button type="button" class="vg-chip" data-vg="tabela">' + (V.tabela ? 'Esconder tabela' : 'Ver em tabela') + '</button></div>' + tab + '</section>';
  }

  /* ---------------- estoque em dinheiro (caixinha + lata contam uma vez) ---------------- */
  function embalagens() {
    var x = remoto('emb', function () { return window.K10_SB_API.rest('k10_embalagens?select=pack_id,base_id,qtd'); });
    if (!Array.isArray(x.dados)) return null;
    var m = { pack: {}, base: {} };
    x.dados.forEach(function (e) { m.pack[e.pack_id] = e; (m.base[e.base_id] = m.base[e.base_id] || []).push(e); });
    return m;
  }
  function unidadeDe(p) {
    var c = String((p && p.category) || '').toLowerCase();
    return c.indexOf('lata') >= 0 ? ['lata', 'latas'] : c.indexOf('long') >= 0 ? ['garrafa', 'garrafas'] : ['un.', 'un.'];
  }
  function estoque(u, emb) {
    var r = { itens: 0, un: 0, custo: 0, venda: 0, vendaComCusto: 0, semCusto: 0, zerados: 0, semContagem: 0, top: [], juntos: 0 };
    function pr(p) { try { return price(p, u) || 0; } catch (e) { return 0; } }
    (DB.products || []).forEach(function (p) {
      if (emb && emb.pack[p.id]) return;        // a caixinha entra junto com a unidade
      var s = u === 'k10' ? p.stock10 : p.stock11;
      if (typeof s !== 'number' || !Number.isFinite(s)) { r.semContagem++; return; }
      if (s <= 0) { r.zerados++; return; }
      var packs = emb && emb.base[p.id], ps = packs && packs[0], pk = null;
      try { pk = ps ? item(ps.pack_id) : null; } catch (e) { pk = null; }
      if (ps && pk) {
        var q = ps.qtd, cx = Math.floor(s / q), av = s - cx * q, nomes = unidadeDe(p);
        var cCx = typeof pk.cost === 'number' ? pk.cost : typeof p.cost === 'number' ? p.cost * q : null;
        var cAv = typeof p.cost === 'number' ? p.cost : cCx !== null ? Math.round(cCx / q) : null;
        var venda = pr(pk) * cx + pr(p) * av;
        r.itens++; r.un += s; r.venda += venda; r.juntos++;
        if (cCx !== null && cAv !== null) {
          var v = cCx * cx + cAv * av;
          r.custo += v; r.vendaComCusto += venda;
          r.top.push({ nome: p.name + ' + caixinha', loja: u, s: s, v: v, det: n(s) + ' ' + nomes[1] + ' = ' + n(cx) + ' cx de ' + q + (av ? ' + ' + n(av) + ' avulsa' + (av > 1 ? 's' : '') : '') });
        } else r.semCusto++;
        return;
      }
      var vv = pr(p) * s;
      r.itens++; r.un += s; r.venda += vv;
      if (typeof p.cost === 'number') { r.custo += p.cost * s; r.vendaComCusto += vv; r.top.push({ nome: p.name, loja: u, s: s, v: p.cost * s, det: n(s) + ' un.' }); }
      else r.semCusto++;
    });
    return r;
  }

  /* ---------------- pedaços da tela ---------------- */
  function kpi(t, v, s, cls) { return '<article class="vg-kpi ' + (cls || '') + '"><small>' + t + '</small><strong>' + v + '</strong><span>' + (s || '') + '</span></article>'; }
  function formasTags(g) {
    var ks = Object.keys(g.formas).sort(function (a, b) { return g.formas[b] - g.formas[a]; });
    var t = ks.map(function (k) { return '<span>' + (FORMAS[k] || k) + ' ' + brl(g.formas[k]) + '</span>'; });
    if (g.fiado) t.push('<span class="fi">Fiado ' + brl(g.fiado) + ' (não conta)</span>');
    return t.length ? '<div class="vg-tags">' + t.join('') + '</div>' : '';
  }
  function linha(a, b, cls) { return '<div class="vg-row ' + (cls || '') + '"><span>' + a + '</span><b>' + b + '</b></div>'; }
  function cartao(titulo, g, extra) {
    if (!g.n) return '<section class="vg-card"><h4>' + titulo + '</h4><p class="vg-big">' + brl(0) + '</p><p class="tiny muted">Nenhuma venda concluída no período.</p>' + (extra || '') + '</section>';
    return '<section class="vg-card"><h4>' + titulo + '</h4><p class="vg-big">' + brl(g.total) + '</p>' +
      '<p class="tiny muted">' + g.n + ' venda' + (g.n > 1 ? 's' : '') + (g.nFiado ? ' (' + g.nFiado + ' no fiado)' : '') + (g.nPagas ? ' · ticket médio ' + brl(Math.round(g.total / g.nPagas)) : '') + '</p>' +
      linha('📦 Custo da mercadoria', brl(g.custo)) +
      linha('💰 Lucro bruto', brl(g.lucro) + ' <small>' + pc(g.total ? g.lucro / g.total : NaN) + '</small>', 'ok') +
      (g.fiado ? linha('📒 Saiu no fiado (não conta ainda)', brl(g.fiado) + ' <small>(' + g.nFiado + ')</small>', 'fi') : '') +
      (g.desc ? linha('🏷️ Descontos dados', brl(g.desc)) : '') +
      formasTags(g) +
      (g.falta ? '<p class="vg-warn">⚠️ ' + g.falta + ' un. vendida(s) sem custo: o lucro aparece maior.</p>' : '') + (extra || '') + '</section>';
  }
  function cartaoFiadoPago(R) {
    var r = R.rec;
    if (!r) return '<section class="vg-card"><h4>📒 Fiado pago</h4><p class="vg-big">…</p><p class="tiny muted">' + h((FI && FI.erro) || 'Buscando os pagamentos do fiado…') + '</p></section>';
    var quem = {};
    r.pecas.forEach(function (p) { quem[p.cliente.nome] = (quem[p.cliente.nome] || 0) + p.valor; });
    var l = Object.keys(quem).sort(function (a, b) { return quem[b] - quem[a]; }).slice(0, 5);
    return '<section class="vg-card"><h4>📒 Fiado pago (entra na conta)</h4><p class="vg-big vg-ok">' + brl(r.valor) + '</p>' +
      '<p class="tiny muted">' + r.n + ' pagamento(s) quitando compras do fiado</p>' +
      linha('📦 Custo do que foi pago', brl(r.custo)) + linha('💰 Lucro que entrou', brl(r.lucro) + ' <small>' + pc(r.valor ? r.lucro / r.valor : NaN) + '</small>', 'ok') +
      (l.length ? '<div class="vg-tags">' + l.map(function (k) { return '<span>' + h(k) + ' ' + brl(quem[k]) + '</span>'; }).join('') + '</div>' : '') +
      (r.semCusto ? '<p class="vg-warn">⚠️ ' + brl(r.semCusto) + ' veio de dívida antiga sem lucro informado (entra sem lucro).</p>' : '') + '</section>';
  }
  function carregando(x, txt) { return x.indo && !x.dados ? '<p class="vg-load">' + (txt || 'Carregando…') + '</p>' : x.erro && !x.dados ? '<p class="vg-warn">⚠️ ' + h(x.erro) + '</p>' : ''; }

  function secAtendentes(R) {
    var l = Object.keys(R.pessoas).map(function (k) { return R.pessoas[k]; })
      .sort(function (a, b) { return a.loja === b.loja ? (b.total + b.fiado) - (a.total + a.fiado) : a.loja < b.loja ? -1 : 1; });
    var corpo = l.length ? l.map(function (p) {
      return '<tr><td><span class="vg-loja ' + p.loja + '">' + LOJA[p.loja] + '</span></td><td><b>' + h(p.nome) + '</b></td><td>' + p.n + '</td><td><b>' + brl(p.total) + '</b></td>' +
        '<td class="' + (p.fiado ? 'vg-fi' : '') + '">' + (p.fiado ? brl(p.fiado) : '—') + '</td>' +
        '<td>' + brl(p.lucro) + '</td><td>' + (p.desc ? brl(p.desc) : '—') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="muted">Nenhuma venda no autoatendimento neste período.</td></tr>';
    return '<section class="panel vg-sec"><h3>👥 Autoatendimento por atendente</h3>' +
      '<div class="table-wrap"><table class="data-table"><tr><th>Loja</th><th>Quem vendeu</th><th>Vendas</th><th>Vendido (conta)</th><th>Saiu no fiado</th><th>Lucro bruto</th><th>Descontos</th></tr>' + corpo + '</table></div>' +
      '<p class="tiny muted" style="margin-top:8px">"Totem (tablet)" é o cliente comprando sozinho no autoatendimento. Na K11 também entram as vendas do cupom/balcão. O fiado de cada atendente entra na conta quando o cliente pagar.</p></section>';
  }

  /** fiado na Visão geral: só o resumo e as datas para receber (o resto fica na aba 📒 Fiado) */
  function secFiado(R, I) {
    var F = fiado();
    if (!F) {
      var txt = FI && FI.erro ? '⚠️ ' + h(FI.erro) : 'Buscando o fiado…';
      return '<section class="panel vg-sec vg-fiado"><h3>📒 Fiado · resumo</h3><p class="' + (FI && FI.erro ? 'vg-warn' : 'vg-load') + '">' + txt + '</p>' +
        '<div class="form-actions" style="margin-top:10px"><button type="button" class="button" data-action="tab" data-id="fiado">📒 Abrir aba Fiado</button></div></section>';
    }
    var rec = R.rec || { valor: 0, lucro: 0 }, hj = F.hoje, atras = [], proximos = {}, ordem = [];
    F.agenda.forEach(function (x) {
      if (x.dia < hj) { atras.push(x); return; }
      if (!proximos[x.dia]) { if (ordem.length >= 6) return; proximos[x.dia] = []; ordem.push(x.dia); }
      proximos[x.dia].push(x);
    });
    function nomes(l) {
      var m = {}; l.forEach(function (x) { m[x.cliente.nome] = 1; });
      var k = Object.keys(m);
      return k.slice(0, 3).map(h).join(', ') + (k.length > 3 ? ' e mais ' + (k.length - 3) : '');
    }
    var linhas = '';
    if (atras.length) {
      var cli = {}; atras.forEach(function (x) { cli[x.cliente.id] = 1; });
      linhas += '<div class="vg-row vg-atraso"><span>⏰ <b>Atrasado</b> · ' + Object.keys(cli).length + ' cliente(s): ' + nomes(atras) + '</span><b>' + brl(atras.reduce(function (s, x) { return s + x.valor; }, 0)) + '</b></div>';
    }
    ordem.forEach(function (d) {
      var l = proximos[d], quando = d === hj ? 'Hoje' : d === somarDias(hj, 1) ? 'Amanhã' : semana(d) + ' ' + dataBr(d);
      linhas += '<div class="vg-row"><span>📅 <b>' + h(quando) + '</b> · ' + nomes(l) + '</span><b class="vg-fi">' + brl(l.reduce(function (s, x) { return s + x.valor; }, 0)) + '</b></div>';
    });
    var per = V.per === 'dia' ? (V.dia === hj ? 'hoje' : 'no dia') : V.per === 'mes' ? 'no mês' : 'no total';
    return '<section class="panel vg-sec vg-fiado"><h3>📒 Fiado · resumo</h3>' +
      '<div class="vg-kpis">' +
      kpi('Falta receber', brl(F.aReceber), F.devendo + ' cliente(s) devendo · ' + brl(F.lucroAReceber) + ' é lucro', 'fi') +
      kpi('Atrasado', brl(F.atrasado), F.nAtrasados ? F.nAtrasados + ' cliente(s) passaram da data' : 'ninguém atrasado', F.atrasado ? 'bad' : 'ok') +
      kpi('Vence em 7 dias', brl(F.venceLogo), 'datas combinadas', '') +
      kpi('Pago ' + per, brl(rec.valor), 'lucro ' + brl(rec.lucro) + ' (já está na conta)', 'ok') +
      '</div>' +
      '<h4 class="vg-sub">Datas para receber</h4>' + (linhas ? '<div class="vg-list">' + linhas + '</div>' : '<p class="tiny muted">Nenhum fiado em aberto. 🎉</p>') +
      '<div class="form-actions" style="margin-top:10px"><button type="button" class="button" data-action="tab" data-id="fiado">📒 Abrir aba Fiado</button></div></section>';
  }

  function secNotas() {
    var de, ate, rot;
    if (V.per === 'dia') { de = ate = V.dia; rot = dataLonga(V.dia).toLowerCase(); }
    else if (V.per === 'mes') { de = V.mes + '-01'; ate = ultimoDia(V.mes); if (ate > hoje()) ate = hoje(); rot = nomeMes(V.mes).toLowerCase(); }
    else { de = diasAtras(90); ate = hoje(); rot = 'últimos 90 dias'; }
    var futuro = de > hoje();
    var xn = futuro ? { dados: { notas: [] } } : remoto('notas:' + de + ':' + ate, function () { return api('k10-nfce', 'historico', { de: de, ate: ate }); });
    var xm = remoto('maq', function () { return api('k10-nfce', 'maquininha_lista'); });
    var ns = ((xn.dados && xn.dados.notas) || []).filter(function (x) { return x.ambiente !== 'homologacao'; });
    var cont = { autorizada: [0, 0], cancelada: [0, 0], problema: [0, 0], processando: [0, 0] };
    ns.forEach(function (x) {
      var k = x.status === 'autorizada' ? 'autorizada' : x.status === 'cancelada' ? 'cancelada' : x.status === 'processando' ? 'processando' : 'problema';
      cont[k][0]++; cont[k][1] += Number(x.total) || 0;
    });
    var vs = (xm.dados && xm.dados.vendas) || [], est = { pendente: [], com_nota: [], processando: [], ignorada: [] };
    vs.forEach(function (v) { (est[v.estado] || est.pendente).push(v); });
    var falta = est.pendente.reduce(function (s, v) { return s + (Number(v.valor) || 0); }, 0);
    var pend = est.pendente.slice(0, 6).map(function (v) {
      return '<div class="vg-row"><span>' + dm(v.recebido_em) + ' · ' + h(FORMAS[v.forma] || v.forma || 'Maquininha') + '</span><b class="vg-fi">' + brl(v.valor) + '</b></div>';
    }).join('');
    var maqTxt = xm.dados && xm.dados.ligada === false
      ? '<p class="tiny muted">A leitura dos comprovantes da maquininha pelo Gmail ainda não está ligada.</p>'
      : '<div class="vg-kpis">' +
        kpi('Faltam emitir nota', est.pendente.length + ' comprovante(s)', brl(falta) + ' sem nota', est.pendente.length ? 'fi' : 'ok') +
        kpi('Já com nota', String(est.com_nota.length), est.processando.length ? est.processando.length + ' processando' : 'comprovantes', 'ok') +
        kpi('Ignorados', String(est.ignorada.length), 'marcados como sem nota', '') + '</div>' +
        (pend ? '<h4 class="vg-sub">Comprovantes esperando nota</h4><div class="vg-list">' + pend + '</div>' : '');
    return '<section class="panel vg-sec"><h3>🧾 Notas fiscais da K11 (NFC-e)</h3>' + carregando(xn, 'Buscando as notas…') +
      '<p class="tiny muted">Notas de ' + h(rot) + ' (só produção, sem os testes).</p>' +
      '<div class="vg-kpis">' +
      kpi('Emitidas', cont.autorizada[0] + ' nota(s)', brl(cont.autorizada[1]), 'ok') +
      kpi('Canceladas', String(cont.cancelada[0]), brl(cont.cancelada[1]), '') +
      kpi('Com problema', String(cont.problema[0]), cont.problema[0] ? 'recusadas ou com erro' : 'nenhuma', cont.problema[0] ? 'bad' : '') +
      (cont.processando[0] ? kpi('Processando', String(cont.processando[0]), brl(cont.processando[1]), 'fi') : '') +
      '</div><h4 class="vg-sub">💳 Comprovantes da maquininha da K11 (últimos 3 dias)</h4>' + carregando(xm, 'Buscando os comprovantes…') + maqTxt +
      '<div class="form-actions" style="margin-top:10px"><button type="button" class="button" data-action="tab" data-id="fiscal">Emitir as notas que faltam</button></div></section>';
  }

  function secProdutos(R) {
    var l = Object.keys(R.produtos).map(function (k) { var r = R.produtos[k]; r.lucro = r.fat - r.custo; return r; })
      .sort(function (a, b) { return b.lucro - a.lucro; });
    var ver = V.todosProd ? l : l.slice(0, 10);
    var tot = l.reduce(function (s, r) { s.q += r.q; s.fat += r.fat; s.custo += r.custo; return s; }, { q: 0, fat: 0, custo: 0 });
    var rec = R.rec;
    if (rec && rec.valor) { tot.fat += rec.valor; tot.custo += rec.custo; }
    function qtd(x) { return n(Math.round(x * 10) / 10); }
    var corpo = ver.length || (rec && rec.valor) ? ver.map(function (r) {
      return '<tr><td>' + h(r.nome) + (r.falta ? ' <small class="vg-tag-warn">sem custo</small>' : '') + '</td><td>' + qtd(r.q) + '</td><td>' + brl(r.fat) + '</td><td>' + brl(r.custo) + '</td>' +
        '<td><b class="' + (r.lucro < 0 ? 'red-text' : 'green-text') + '">' + brl(r.lucro) + '</b></td><td>' + pc(r.fat ? r.lucro / r.fat : NaN) + '</td></tr>';
    }).join('') +
      (rec && rec.valor ? '<tr class="vg-fiado-row"><td>📒 Fiado pago (vários produtos)</td><td>—</td><td>' + brl(rec.valor) + '</td><td>' + brl(rec.custo) + '</td><td><b class="green-text">' + brl(rec.lucro) + '</b></td><td>' + pc(rec.valor ? rec.lucro / rec.valor : NaN) + '</td></tr>' : '') +
      '<tr class="vg-total"><td><b>Total</b></td><td><b>' + qtd(tot.q) + '</b></td><td><b>' + brl(tot.fat) + '</b></td><td><b>' + brl(tot.custo) + '</b></td><td><b>' + brl(tot.fat - tot.custo) + '</b></td><td><b>' + pc(tot.fat ? (tot.fat - tot.custo) / tot.fat : NaN) + '</b></td></tr>'
      : '<tr><td colspan="6" class="muted">Nenhum produto vendido neste período.</td></tr>';
    return '<section class="panel vg-sec"><h3>💰 Lucro dos produtos vendidos</h3>' +
      '<div class="table-wrap"><table class="data-table"><tr><th>Produto</th><th>Qtd.</th><th>Vendido</th><th>Custo</th><th>Lucro bruto</th><th>Margem</th></tr>' + corpo + '</table></div>' +
      (l.length > 10 ? '<div class="form-actions" style="margin-top:10px"><button type="button" class="button dark" data-vg="prod">' + (V.todosProd ? 'Mostrar só os 10 que mais dão lucro' : 'Ver todos os ' + l.length + ' produtos') + '</button></div>' : '') +
      '<p class="tiny muted" style="margin-top:8px">Só o que foi pago (site, autoatendimento e K11). Produto que saiu no fiado entra aqui no dia em que o cliente paga, na linha "Fiado pago". Desconto da venda já descontado do produto.</p></section>';
  }

  function secEstoque() {
    var emb = embalagens(), xe = V.rem.emb || {};
    var a = estoque('k10', emb), b = estoque('k11', emb), lp = a.vendaComCusto + b.vendaComCusto - a.custo - b.custo, vc = a.vendaComCusto + b.vendaComCusto, top = a.top.concat(b.top).sort(function (x, y) { return y.v - x.v; }).slice(0, 8);
    function cart(nome, r) {
      return '<section class="vg-card"><h4>' + nome + '</h4><p class="vg-big">' + brl(r.custo) + '</p><p class="tiny muted">pago pela mercadoria (preço de custo)</p>' +
        linha('🏷️ Vale na venda', brl(r.venda)) + linha('📈 Lucro se vender tudo', brl(r.vendaComCusto - r.custo), 'ok') +
        linha('📦 Produtos com estoque', r.itens + ' · ' + n(r.un) + ' un.') + linha('⭕ Zerados', String(r.zerados)) +
        (r.semCusto ? '<p class="vg-warn">⚠️ ' + r.semCusto + ' produto(s) com estoque e sem custo ficaram fora do valor.</p>' : '') + '</section>';
    }
    var nLig = emb ? Object.keys(emb.pack).length : 0;
    return '<section class="panel vg-sec"><div class="vg-sec-head"><h3>📦 Mercadoria em dinheiro (estoque de agora)</h3>' +
      '<button type="button" class="vg-chip" data-vg="emb">🔗 Caixinha ↔ lata' + (nLig ? ' (' + nLig + ')' : '') + '</button></div>' +
      (emb ? '' : xe.erro ? '<p class="vg-warn">⚠️ Não li as caixinhas ligadas (' + h(xe.erro) + '): caixinha e lata podem estar contadas duas vezes.</p>' : '<p class="vg-load">Buscando as caixinhas ligadas às latas…</p>') +
      '<div class="vg-kpis">' + kpi('Total em mercadoria (custo)', brl(a.custo + b.custo), 'K10 + K11', 'ok') + kpi('Vale na venda', brl(a.venda + b.venda), 'pelos preços de cada loja') +
      kpi('Lucro se vender tudo', brl(lp), pc(vc ? lp / vc : NaN) + ' de margem') + '</div>' +
      '<div class="vg-cards">' + cart('🏬 K10 · Matriz', a) + cart('🍻 K11 · Bar', b) + '</div>' +
      (top.length ? '<h4 class="vg-sub">Onde está mais dinheiro parado</h4><div class="vg-list">' + top.map(function (t) {
        return '<div class="vg-row"><span><span class="vg-loja ' + t.loja + '">' + LOJA[t.loja] + '</span> ' + h(t.nome) + ' <small>(' + h(t.det) + ')</small></span><b>' + brl(t.v) + '</b></div>';
      }).join('') + '</div>' : '') +
      '<p class="tiny muted" style="margin-top:8px">Estoque × custo cadastrado em "Preços e margem". Caixinha e lata ligadas são a mesma mercadoria: contam uma vez só (caixinhas fechadas pelo custo da caixinha, avulsas pelo custo da lata). Vender 15 latas avulsas tira 1 caixinha do estoque. Produto sem contagem não entra.</p></section>';
  }

  /** janela para ver, ligar e desligar caixinha ↔ lata */
  function janelaEmb(msg) {
    var emb = embalagens(), ps = [];
    try { ps = (DB.products || []).slice().sort(function (x, y) { return String(x.name).localeCompare(String(y.name), 'pt-BR'); }); } catch (e) { ps = []; }
    function nome(id) { var p = null; try { p = item(id); } catch (e) { p = null; } return p ? p.name : id; }
    var lig = emb ? Object.keys(emb.pack).map(function (k) { return emb.pack[k]; }).sort(function (x, y) { return nome(x.pack_id).localeCompare(nome(y.pack_id), 'pt-BR'); }) : [];
    var opt = function (sel) { return '<option value="">Escolha…</option>' + ps.map(function (p) { return '<option value="' + h(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + h(p.name) + '</option>'; }).join(''); };
    var corpo = (msg ? '<div class="notice">' + msg + '</div>' : '') +
      '<p class="tiny muted">Caixinha ligada à lata = mesma mercadoria. O estoque fica todo na lata (em unidades) e a caixinha mostra quantas caixas fechadas dá: vendeu 15 Skol avulsas, sai 1 Caixinha Skol. No dinheiro parado conta uma vez só.</p>' +
      (lig.length ? '<div class="table-wrap"><table class="data-table"><tr><th>Caixinha / pack</th><th>Unidade</th><th>Qtd.</th><th></th></tr>' + lig.map(function (e) {
        return '<tr><td><b>' + h(nome(e.pack_id)) + '</b></td><td>' + h(nome(e.base_id)) + '</td><td>' + e.qtd + '</td><td><button type="button" class="link-btn" data-vg="emb-del" data-id="' + h(e.pack_id) + '">Desligar</button></td></tr>';
      }).join('') + '</table></div>' : '<p class="muted">Nenhuma caixinha ligada ainda.</p>') +
      '<h3 style="margin-top:14px">➕ Ligar mais uma</h3><form class="stack" data-vgform="emb" autocomplete="off"><div class="form-grid">' +
      '<label class="field">Caixinha / pack (o que tem várias)<select name="pack" required>' + opt('') + '</select></label>' +
      '<label class="field">Unidade avulsa (a lata)<select name="base" required>' + opt('') + '</select></label>' +
      '<label class="field">Quantas unidades vêm na caixinha<input name="qtd" type="number" min="2" max="200" required placeholder="Ex.: 15"></label>' +
      '<label class="field">Como está contado hoje<select name="modo"><option value="total">A lata já tem o total (caixinhas inclusas)</option><option value="separado">Contei separado: latas avulsas + caixinhas</option></select></label></div>' +
      '<p class="tiny muted">"Contei separado" soma as caixinhas na lata (ex.: 10 avulsas + 2 caixinhas de 15 = 40 latas).</p>' +
      '<div class="form-actions"><button class="button" type="submit">Ligar</button></div></form>';
    try { popup('🔗 Caixinha ↔ lata', '<div class="vg-modal">' + corpo + '</div>'); } catch (e) { /* fora do portal */ }
  }

  function secAtencao(R) {
    var itens = [];
    try {
      var ped = DB.orders.filter(function (o) { return o.status === 'pendente'; }).length;
      if (ped) itens.push(['🛵', ped + ' pedido(s) do site aguardando aprovação', 'orders']);
      var cli = (DB.customers || []).filter(function (c) { return c.status === 'pendente'; }).length;
      if (cli) itens.push(['👤', cli + ' cliente(s) aguardando validação', 'customers']);
      var sc = (DB.products || []).filter(function (p) { return p.cost === null || p.cost === undefined; }).length;
      if (sc) itens.push(['🏷️', sc + ' produto(s) sem custo de compra', 'products']);
    } catch (e) { /* segue */ }
    var F = FI && FI.dados ? FI.calcular() : null;
    if (F && F.nAtrasados) itens.unshift(['⏰', F.nAtrasados + ' cliente(s) com fiado atrasado · ' + brl(F.atrasado), 'fiado']);
    var mesP = hoje().slice(0, 7), P = V.rem['painel:' + mesP];
    P = P && P.dados;
    if (P && P.caixas_abertos) P.caixas_abertos.forEach(function (c) {
      itens.push(['🧾', 'Caixa aberto · ' + LOJA[c.loja === 'k11' ? 'k11' : 'k10'] + ' · ' + h(c.tipo === 'totem' ? 'Totem' : (c.operador || c.aberto_por || 'balcão')) + ' · desde ' + dm(c.aberto_em), 'totem']);
    });
    if (P && P.comandas && P.comandas.length) itens.push(['🍽️', P.comandas.length + ' comanda(s)/mesa(s) aberta(s)', 'totem']);
    var M = V.rem.maq && V.rem.maq.dados;
    var pend = M && M.vendas ? M.vendas.filter(function (v) { return v.estado === 'pendente'; }).length : 0;
    if (pend) itens.push(['💳', pend + ' comprovante(s) da maquininha sem nota', 'fiscal']);
    if (!itens.length) return '';
    return '<section class="panel vg-sec vg-atencao"><h3>📌 Atenção</h3><div class="vg-alerts">' + itens.map(function (i) {
      return '<button type="button" data-action="tab" data-id="' + i[2] + '"' + (i[2] === 'fiado' ? ' class="bad"' : '') + '><span>' + i[0] + '</span>' + i[1] + '</button>';
    }).join('') + '</div></section>';
  }

  function cabecalho(I) {
    var hj = hoje(), chip = function (v, t) { return '<button type="button" class="vg-chip ' + (V.per === v ? 'on' : '') + '" data-vg="per" data-v="' + v + '">' + t + '</button>'; };
    var dia = '<div class="vg-dia' + (V.per === 'dia' ? ' on' : '') + '"><button type="button" class="vg-seta" data-vg="dia" data-v="-1" aria-label="Dia anterior">◀</button>' +
      '<label aria-label="Escolher o dia"><input type="date" id="vgDia" value="' + h(V.per === 'dia' ? V.dia : hj) + '" max="' + hj + '"></label>' +
      '<button type="button" class="vg-seta" data-vg="dia" data-v="1" aria-label="Próximo dia"' + (V.per === 'dia' && V.dia >= hj ? ' disabled' : '') + '>▶</button></div>';
    return '<div class="vg-head"><div><h2>👑 Visão geral</h2><p class="tiny muted">' + h(I.rot) + ' · vendas pagas (fiado entra quando é pago)</p></div>' +
      '<div class="vg-chips">' + dia + '<button type="button" class="vg-chip ' + (V.per === 'dia' && V.dia === hj ? 'on' : '') + '" data-vg="hoje">Hoje</button>' +
      chip('mes', 'Mês') + '<label class="vg-mes" aria-label="Escolher o mês"><input type="month" id="vgMes" value="' + h(V.mes) + '" max="' + hj.slice(0, 7) + '"></label>' + chip('tudo', 'Tudo') +
      '<button type="button" class="vg-chip" data-vg="atualizar" title="Buscar de novo fiado, notas e caixas">↻ Atualizar</button></div></div>';
  }

  function tela() {
    var I = intervalo(), R = calcular(I), T = R.tudo, C = R.conta, rec = R.rec;
    fiado();
    remoto('painel:' + hoje().slice(0, 7), function () { return api('k10-totem', 'painel', { mes: hoje().slice(0, 7) }); });
    var subVend = T.nPagas + ' venda(s) paga(s) na hora' + (rec && rec.valor ? ' + ' + brl(rec.valor) + ' de fiado pago' : '');
    var html = '<div class="vg">' + cabecalho(I) +
      '<div class="vg-kpis vg-top">' +
      kpi('Vendido (conta no caixa)', brl(C.total), subVend, 'ok') +
      kpi('Lucro bruto', brl(C.lucro), pc(C.total ? C.lucro / C.total : NaN) + ' de margem · ' + pc(C.custo ? C.lucro / C.custo : NaN) + ' sobre o custo', C.lucro < 0 ? 'bad' : '') +
      kpi('Custo da mercadoria', brl(C.custo), 'o que você pagou no que foi vendido') +
      kpi('Saiu no fiado (não conta ainda)', brl(T.fiado), T.nFiado ? T.nFiado + ' venda(s) · ' + brl(T.lucroFiado) + ' de lucro entra quando pagar' : 'nenhuma venda no fiado', 'fi') +
      '</div>' +
      (FI && FI.erro && !FI.dados ? '<p class="vg-warn">⚠️ Fiado pago ainda não entrou na conta: ' + h(FI.erro) + '</p>' : '') +
      (T.falta ? '<p class="vg-warn">⚠️ ' + T.falta + ' unidade(s) vendida(s) sem custo cadastrado: o lucro aparece maior do que o real. Preencha em "Preços e margem".</p>' : '') +
      secAtencao(R) + secGrafico() +
      '<h3 class="dashboard-sub">🛒 Vendas por canal</h3><div class="vg-cards">' +
      cartao('🖥️ Autoatendimento K10', R.auto10) + cartao('🖥️ Autoatendimento K11', R.auto11) +
      cartao('🛵 Site (delivery e retirada)', R.site, R.andamento.n ? '<p class="tiny muted" style="margin-top:8px">⏳ Em andamento: ' + R.andamento.n + ' pedido(s) · ' + brl(R.andamento.total) + '</p>' : '') +
      (R.k11.n ? cartao('🧾 K11 · Cupom/balcão', R.k11) : '') + cartaoFiadoPago(R) + '</div>' +
      secFiado(R, I) + secAtendentes(R) + secProdutos(R) + secEstoque() + secNotas() +
      '<h3 class="dashboard-sub">📒 Resultado do mês com gastos</h3></div>';
    var fin = '';
    try { fin = staffFinance(); } catch (e) { fin = ''; }
    return html + fin;
  }

  /* ---------------- ligação com o portal ---------------- */
  var _dash = staffDashboard;
  staffDashboard = function () {
    var u = null;
    try { u = user(); } catch (e) { u = null; }
    if (!u || u.role !== 'admin') return _dash.apply(this, arguments);
    try { return tela(); } catch (e) { console.warn('visao-geral', e); return _dash.apply(this, arguments); }
  };

  /* "Resultado do mês com gastos" (app.js): o fiado sai do mês em que foi vendido e entra no mês em que foi pago */
  if (typeof monthStats === 'function') {
    var _ms = monthStats;
    monthStats = function (u, ym) {
      var r = _ms.apply(this, arguments);
      try {
        var tirar = 0, tirarCusto = 0;
        (DB.orders || []).forEach(function (o) {
          if (o.unit !== u || !concluida(o) || String(o.dateKey || '').indexOf(ym) !== 0) return;
          var fv = parteFiado(o), t = Number(o.total) || 0;
          if (!fv || !t) return;
          var c = typeof orderCostInfo === 'function' ? orderCostInfo(o).cost : custoPedido(o).c;
          tirar += fv; tirarCusto += Math.round(c * fv / t);
        });
        var rec = FI && FI.dados ? FI.recebidoEntre(ym + '-01', ultimoDia(ym), u) : { valor: 0, custo: 0 };
        r.rev += rec.valor - tirar; r.cost += rec.custo - tirarCusto;
        r.gross = r.rev - r.cost; r.net = r.gross + r.fees - r.exp;
        r.margin = r.rev ? r.gross / r.rev : 0; r.netMargin = r.rev ? r.net / r.rev : 0; r.ticket = r.n ? Math.round(r.rev / r.n) : 0;
      } catch (e) { /* fica como o app.js calculou */ }
      return r;
    };
  }

  function mudarDia(d) {
    var hj = hoje();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    V.per = 'dia'; V.dia = d > hj ? hj : d; V.mes = V.dia.slice(0, 7);
  }
  document.addEventListener('click', function (e) {
    var hit = e.target.closest && e.target.closest('[data-vgd]');
    if (hit) {
      var k = hit.getAttribute('data-vgd');
      if (hit.getAttribute('data-mes')) { V.per = 'mes'; V.mes = k; } else mudarDia(k);
      e.preventDefault(); try { render(); } catch (err) { /* segue */ }
      return;
    }
    var b = e.target.closest && e.target.closest('[data-vg]');
    if (!b) return;
    var a = b.getAttribute('data-vg');
    if (a === 'per') { V.per = b.getAttribute('data-v'); if (V.per === 'mes' && !V.mes) V.mes = hoje().slice(0, 7); }
    else if (a === 'hoje') mudarDia(hoje());
    else if (a === 'dia') mudarDia(somarDias(V.per === 'dia' ? V.dia : hoje(), Number(b.getAttribute('data-v')) || 0));
    else if (a === 'prod') V.todosProd = !V.todosProd;
    else if (a === 'tabela') V.tabela = !V.tabela;
    else if (a === 'atualizar') { Object.keys(V.rem).forEach(function (k) { if (!V.rem[k].indo) V.rem[k].em = 0; }); if (FI) FI.carregar(true); try { if (typeof pull === 'function') pull(); } catch (err) { /* segue */ } }
    else if (a === 'emb') { e.preventDefault(); janelaEmb(); return; }
    else if (a === 'emb-del') {
      e.preventDefault();
      if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar'; return; }
      b.disabled = true;
      FI.rpc('k10_embalagem_desligar', { p_pack: b.getAttribute('data-id') }).then(function () {
        V.rem.emb && (V.rem.emb.em = 0); embalagens();
        setTimeout(function () { janelaEmb('✅ Desligada. O estoque da caixinha e da lata fica como está agora.'); }, 600);
      }, function (err) { janelaEmb('⚠️ ' + h(err.message)); });
      return;
    }
    else return;
    e.preventDefault();
    try { render(); } catch (err) { /* fora do portal */ }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.getAttribute('data-vgform') !== 'emb') return;
    e.preventDefault(); e.stopImmediatePropagation();
    var bt = f.querySelector('button[type=submit]'); if (bt) { bt.disabled = true; bt.textContent = 'Ligando…'; }
    FI.rpc('k10_embalagem_ligar', { p_pack: f.pack.value, p_base: f.base.value, p_qtd: Number(f.qtd.value), p_modo: f.modo.value }).then(function (r) {
      V.rem.emb && (V.rem.emb.em = 0);
      try { if (typeof pull === 'function') pull(); } catch (err) { /* segue */ }
      embalagens();
      setTimeout(function () { janelaEmb('✅ Ligada: 1 caixinha = ' + r.qtd + ' unidades.' + (r.unidades_k10 != null ? ' Estoque K10: ' + n(r.unidades_k10) + ' unidades = ' + n(Math.floor(r.unidades_k10 / r.qtd)) + ' caixinhas.' : '')); }, 600);
    }, function (err) { if (bt) { bt.disabled = false; bt.textContent = 'Ligar'; } janelaEmb('⚠️ ' + h(err.message)); });
  }, true);
  document.addEventListener('change', function (e) {
    if (!e.target) return;
    if (e.target.id === 'vgMes' && /^\d{4}-\d{2}$/.test(e.target.value)) { V.mes = e.target.value; V.per = 'mes'; try { render(); } catch (err) { /* segue */ } }
    if (e.target.id === 'vgDia' && /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { mudarDia(e.target.value); try { render(); } catch (err) { /* segue */ } }
  });
  /* dica do gráfico: passa o mouse (ou o dedo) e mostra o dia */
  function dica(e) {
    var hit = e.target.closest && e.target.closest('[data-vgd]'), tip = document.getElementById('vgTip'), box = document.getElementById('vgChart');
    if (!tip || !box) return;
    if (!hit) { tip.hidden = true; return; }
    var b = BARRAS[hit.getAttribute('data-vgd')];
    if (!b) { tip.hidden = true; return; }
    tip.innerHTML = textoBarra(b, !!hit.getAttribute('data-mes'));
    tip.hidden = false;
    var r = box.getBoundingClientRect(), x = e.clientX - r.left + box.scrollLeft, w = tip.offsetWidth;
    var esq = Math.min(Math.max(4, x + 14), box.scrollLeft + box.clientWidth - w - 4);
    if (x + 14 + w > box.scrollLeft + box.clientWidth) esq = Math.max(box.scrollLeft + 4, x - w - 14);
    tip.style.left = esq + 'px';
  }
  document.addEventListener('mousemove', dica);
  document.addEventListener('mouseleave', function (e) { if (!e.target || e.target.id !== 'vgChart') return; var t = document.getElementById('vgTip'); if (t) t.hidden = true; }, true);

  try { if (staffTab === 'dashboard') render(); } catch (e) { /* primeira tela */ }
})();
