/* K10 Delivery · Visão geral do CEO · 03/12/2026
   Carregado só no Portal da Equipe, depois do app.js e do totem-painel.js. Substitui a aba "Visão geral" do CEO
   (gerente e motorista continuam como antes). Mostra, no período escolhido (hoje, um mês ou tudo):
   - vendido, já recebido, vendido no fiado (a receber) e lucro bruto;
   - autoatendimento K10 e K11 (com o que é do tablet e o que é de cada atendente) e vendas do site;
   - fiado: o que ainda falta receber (saldo real dos clientes) e o que já foi recebido;
   - notas fiscais da K11 (NFC-e) e comprovantes da maquininha que ainda estão sem nota;
   - lucro por produto vendido;
   - quanto tem de mercadoria em dinheiro (estoque × custo) na K10 e na K11.
   As vendas e o estoque vêm do próprio portal (DB). O fiado em aberto, os caixas abertos e as notas vêm das funções
   k10-totem (acao "painel") e k10-nfce (acoes "historico" e "maquininha_lista"), só leitura. */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode')) !== 'equipe') return;
  if (typeof staffDashboard !== 'function') return;

  var SB = window.K10_SB || {};
  var BASE = String(SB.url || '').replace(/\/+$/, '') + '/functions/v1/';
  var VALIDADE = 60000;               // 1 minuto de cache para o que vem do servidor
  var FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado', outro: 'Outro' };
  var LOJA = { k10: 'K10', k11: 'K11' };

  function hoje() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }); }
  var V = { per: 'mes', mes: hoje().slice(0, 7), todosProd: false, rem: {} };

  function h(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(c) { return (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function pc(x) { return Number.isFinite(x) ? (x * 100).toFixed(1).replace('.', ',') + '%' : '—'; }
  function n(x) { return Number(x || 0).toLocaleString('pt-BR'); }
  function dm(iso) { return iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function nomeMes(ym) {
    var p = String(ym || '').split('-');
    var t = new Date(Number(p[0]), Number(p[1]) - 1, 15).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  function ultimoDia(ym) { var p = ym.split('-'); return ym + '-' + String(new Date(Number(p[0]), Number(p[1]), 0).getDate()).padStart(2, '0'); }
  function diasAtras(d) { return new Date(Date.now() - d * 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }); }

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

  /* ---------------- vendas do portal ---------------- */
  function diaDo(o) {
    if (o.dateKey) return o.dateKey;
    var m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(o.created || ''));
    return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
  }
  function noPeriodo(o) {
    var d = diaDo(o);
    if (V.per === 'hoje') return d === hoje();
    if (V.per === 'mes') return d.slice(0, 7) === V.mes;
    return true;
  }
  function concluida(o) { return o && (o.status === 'entregue' || o.status === 'retirado'); }
  function emAndamento(o) { return o && ['pendente', 'aprovado', 'preparando', 'separando', 'pronto', 'saiu', 'em_rota', 'rota', 'aceito'].indexOf(o.status) >= 0; }
  function canal(o) {
    if (o.origin === 'totem') return o.unit === 'k11' ? 'auto11' : 'auto10';
    if (o.unit === 'k11') return 'k11';
    return 'site';
  }
  function fiado(o) { return !!o.fiado || o.payment === 'fiado'; }
  function forma(o) {
    if (fiado(o)) return 'fiado';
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
    var c = 0, falta = 0;
    Object.keys(o.needs || {}).forEach(function (id) {
      var q = Number(o.needs[id]) || 0, u = custoUn(o, id);
      if (u === null) falta += q; else c += u * q;
    });
    return { c: c, falta: falta };
  }
  function vazio() { return { n: 0, total: 0, recebido: 0, fiado: 0, nFiado: 0, custo: 0, lucro: 0, lucroFiado: 0, falta: 0, desc: 0, formas: {} }; }
  /** venda dividida no balcão (03/12/2026): payments = [{forma, valor}] */
  function partes(o) { return Array.isArray(o.payments) && o.payments.length ? o.payments : null; }
  function somar(g, o) {
    var c = custoPedido(o), t = Number(o.total) || 0, f = fiado(o), l = t - c.c, pts = partes(o);
    g.n++; g.total += t; g.custo += c.c; g.lucro += l; g.falta += c.falta; g.desc += Number(o.discount) || 0;
    if (pts) {
      // cada parte na sua forma; a parte do fiado conta como "no fiado" (com o lucro proporcional)
      var fv = pts.reduce(function (a, p) { return a + (p.forma === 'fiado' ? Number(p.valor) || 0 : 0); }, 0);
      if (fv) { g.fiado += fv; g.nFiado++; g.lucroFiado += t ? Math.round(l * fv / t) : 0; }
      g.recebido += t - fv;
      pts.forEach(function (p) { var k = FORMAS[p.forma] ? p.forma : 'outro'; g.formas[k] = (g.formas[k] || 0) + (Number(p.valor) || 0); });
      return;
    }
    if (f) { g.fiado += t; g.nFiado++; g.lucroFiado += l; } else g.recebido += t;
    var fm = forma(o); g.formas[fm] = (g.formas[fm] || 0) + t;
  }
  function calcular() {
    var R = { tudo: vazio(), auto10: vazio(), auto11: vazio(), site: vazio(), k11: vazio(), pessoas: {}, produtos: {}, andamento: { n: 0, total: 0 } };
    (DB.orders || []).forEach(function (o) {
      if (!noPeriodo(o)) return;
      if (!concluida(o)) { if (emAndamento(o) && canal(o) === 'site') { R.andamento.n++; R.andamento.total += Number(o.total) || 0; } return; }
      somar(R.tudo, o); somar(R[canal(o)], o);
      if (o.origin === 'totem' || o.unit === 'k11') {
        var loja = o.unit === 'k11' ? 'k11' : 'k10', nome = quem(o), k = loja + '|' + nome;
        var p = R.pessoas[k] || (R.pessoas[k] = Object.assign(vazio(), { loja: loja, nome: nome }));
        somar(p, o);
      }
      porProduto(R.produtos, o);
    });
    return R;
  }
  /** faturamento e custo de cada produto (desconto da venda repartido pelos itens; combos numa linha só) */
  function porProduto(m, o) {
    var linhas = Array.isArray(o.lines) ? o.lines : [];
    var soma = linhas.reduce(function (s, l) { return s + (Number(l.price) || 0) * (Number(l.q) || 0); }, 0);
    var fator = soma > 0 ? (Number(o.total) || 0) / soma : 1, custoP = 0, combos = [];
    linhas.forEach(function (l) {
      var q = Number(l.q) || 0, fat = Math.round((Number(l.price) || 0) * q * fator), key = String(l.key || '');
      if (key.indexOf('p:') === 0) {
        var id = key.slice(2), it = null;
        try { it = item(id); } catch (e) { it = null; }
        var r = m[id] || (m[id] = { nome: (it && it.name) || l.name || id, q: 0, fat: 0, custo: 0, falta: 0 });
        var u = custoUn(o, id);
        r.q += q; r.fat += fat;
        if (u === null) r.falta += q; else { r.custo += u * q; custoP += u * q; }
      } else combos.push({ key: key, nome: l.name || 'Combo', q: q, fat: fat });
    });
    if (!combos.length) return;
    var resto = Math.max(0, custoPedido(o).c - custoP), fatC = combos.reduce(function (s, c) { return s + c.fat; }, 0);
    combos.forEach(function (c) {
      var r = m[c.key] || (m[c.key] = { nome: '🔥 ' + c.nome, q: 0, fat: 0, custo: 0, falta: 0 });
      r.q += c.q; r.fat += c.fat; r.custo += fatC ? Math.round(resto * c.fat / fatC) : 0;
    });
  }

  /* ---------------- estoque em dinheiro ---------------- */
  function estoque(u) {
    var r = { itens: 0, un: 0, custo: 0, venda: 0, vendaComCusto: 0, semCusto: 0, zerados: 0, semContagem: 0, top: [] };
    (DB.products || []).forEach(function (p) {
      var s = u === 'k10' ? p.stock10 : p.stock11;
      if (typeof s !== 'number' || !Number.isFinite(s)) { r.semContagem++; return; }
      if (s <= 0) { r.zerados++; return; }
      var pr = 0;
      try { pr = price(p, u) || 0; } catch (e) { pr = 0; }
      r.itens++; r.un += s; r.venda += pr * s;
      if (typeof p.cost === 'number') { r.custo += p.cost * s; r.vendaComCusto += pr * s; r.top.push({ nome: p.name, loja: u, s: s, v: p.cost * s }); }
      else r.semCusto++;
    });
    return r;
  }

  /* ---------------- pedaços da tela ---------------- */
  function kpi(t, v, s, cls) { return '<article class="vg-kpi ' + (cls || '') + '"><small>' + t + '</small><strong>' + v + '</strong><span>' + (s || '') + '</span></article>'; }
  function barra(rec, fia) {
    var t = rec + fia, p = t ? Math.round(rec * 100 / t) : 100;
    return '<div class="vg-bar" title="Recebido ' + p + '% · Fiado ' + (100 - p) + '%"><i style="width:' + p + '%"></i></div>' +
      '<div class="vg-legend"><span class="vg-ok">● Recebido ' + p + '%</span><span class="vg-fi">● Fiado ' + (100 - p) + '%</span></div>';
  }
  function formasTags(g) {
    var ks = Object.keys(g.formas).sort(function (a, b) { return g.formas[b] - g.formas[a]; });
    return ks.length ? '<div class="vg-tags">' + ks.map(function (k) { return '<span class="' + (k === 'fiado' ? 'fi' : '') + '">' + (FORMAS[k] || k) + ' ' + brl(g.formas[k]) + '</span>'; }).join('') + '</div>' : '';
  }
  function linha(a, b, cls) { return '<div class="vg-row ' + (cls || '') + '"><span>' + a + '</span><b>' + b + '</b></div>'; }
  function cartao(titulo, g, extra) {
    if (!g.n) return '<section class="vg-card"><h4>' + titulo + '</h4><p class="vg-big">' + brl(0) + '</p><p class="tiny muted">Nenhuma venda concluída no período.</p>' + (extra || '') + '</section>';
    return '<section class="vg-card"><h4>' + titulo + '</h4><p class="vg-big">' + brl(g.total) + '</p>' +
      '<p class="tiny muted">' + g.n + ' venda' + (g.n > 1 ? 's' : '') + ' · ticket médio ' + brl(Math.round(g.total / g.n)) + '</p>' +
      linha('✅ Já recebido', brl(g.recebido), 'ok') +
      linha('📒 No fiado (a receber)', brl(g.fiado) + (g.nFiado ? ' <small>(' + g.nFiado + ')</small>' : ''), g.fiado ? 'fi' : '') +
      linha('💰 Lucro bruto', brl(g.lucro) + ' <small>' + pc(g.total ? g.lucro / g.total : NaN) + '</small>') +
      (g.desc ? linha('🏷️ Descontos dados', brl(g.desc)) : '') +
      barra(g.recebido, g.fiado) + formasTags(g) +
      (g.falta ? '<p class="vg-warn">⚠️ ' + g.falta + ' un. vendida(s) sem custo: o lucro aparece maior.</p>' : '') + (extra || '') + '</section>';
  }
  function carregando(x, txt) { return x.indo && !x.dados ? '<p class="vg-load">' + (txt || 'Carregando…') + '</p>' : x.erro && !x.dados ? '<p class="vg-warn">⚠️ ' + h(x.erro) + '</p>' : ''; }

  function secAtendentes(R) {
    var l = Object.keys(R.pessoas).map(function (k) { return R.pessoas[k]; })
      .sort(function (a, b) { return a.loja === b.loja ? b.total - a.total : a.loja < b.loja ? -1 : 1; });
    var corpo = l.length ? l.map(function (p) {
      return '<tr><td><span class="vg-loja ' + p.loja + '">' + LOJA[p.loja] + '</span></td><td><b>' + h(p.nome) + '</b></td><td>' + p.n + '</td><td><b>' + brl(p.total) + '</b></td>' +
        '<td class="vg-ok">' + brl(p.recebido) + '</td><td class="' + (p.fiado ? 'vg-fi' : '') + '">' + (p.fiado ? brl(p.fiado) : '—') + '</td>' +
        '<td>' + brl(p.lucro) + '</td><td>' + (p.desc ? brl(p.desc) : '—') + '</td></tr>';
    }).join('') : '<tr><td colspan="8" class="muted">Nenhuma venda no autoatendimento neste período.</td></tr>';
    return '<section class="panel vg-sec"><h3>👥 Autoatendimento por atendente</h3>' +
      '<div class="table-wrap"><table class="data-table"><tr><th>Loja</th><th>Quem vendeu</th><th>Vendas</th><th>Vendido</th><th>Recebido</th><th>Fiado</th><th>Lucro bruto</th><th>Descontos</th></tr>' + corpo + '</table></div>' +
      '<p class="tiny muted" style="margin-top:8px">"Totem (tablet)" é o cliente comprando sozinho no autoatendimento. Na K11 também entram as vendas do cupom/balcão.</p></section>';
  }

  function secFiado(R) {
    var mesP = V.per === 'mes' ? V.mes : hoje().slice(0, 7);
    var x = remoto('painel:' + mesP, function () { return api('k10-totem', 'painel', { mes: mesP }); });
    var P = x.dados, F = P && P.fiado;
    var rec = 0, recTxt = V.per === 'hoje' ? 'Recebido do fiado hoje' : 'Recebido do fiado em ' + nomeMes(mesP).toLowerCase();
    if (P) { var L = V.per === 'hoje' ? P.hoje_lojas : P.lojas; rec = ((L && L.k10 && L.k10.fiado_recebido) || 0) + ((L && L.k11 && L.k11.fiado_recebido) || 0); }
    var debts = [];
    try { debts = (DB.debts || []).filter(function (d) { return !d.paid; }); } catch (e) { debts = []; }
    var maiores = F && F.maiores && F.maiores.length ? '<div class="vg-list">' + F.maiores.slice(0, 6).map(function (c) {
      return '<div class="vg-row"><span>' + h(c.nome) + (c.saldo > c.limite && c.limite ? ' <small class="red-text">acima do limite</small>' : '') + '</span><b class="vg-fi">' + brl(c.saldo) + '</b></div>';
    }).join('') + '</div>' : '';
    return '<section class="panel vg-sec vg-fiado"><h3>📒 Fiado · o que ainda vai receber</h3>' + carregando(x, 'Buscando o saldo do fiado…') +
      '<div class="vg-kpis">' +
      kpi('Falta receber (todas as datas)', F ? brl(F.em_aberto) : '…', F ? F.devendo + ' cliente(s) devendo de ' + F.clientes : 'saldo real de cada cliente', 'fi') +
      kpi('Vendido no fiado (período)', brl(R.tudo.fiado), R.tudo.nFiado + ' venda(s) · lucro ' + brl(R.tudo.lucroFiado), 'fi') +
      kpi(recTxt, P ? brl(rec) : '…', 'pagamentos lançados no autoatendimento', 'ok') +
      (debts.length ? kpi('Pendências antigas K11', brl(debts.reduce(function (s, d) { return s + (Number(d.total) || 0); }, 0)), debts.length + ' venda(s) não paga(s)', 'fi') : '') +
      '</div>' +
      (maiores ? '<h4 class="vg-sub">Quem mais deve</h4>' + maiores : '') +
      (F && F.acima_do_limite ? '<p class="vg-warn">⚠️ ' + F.acima_do_limite + ' cliente(s) acima do limite.</p>' : '') +
      '<div class="form-actions" style="margin-top:10px"><button type="button" class="button" data-action="tab" data-id="totem">Cobrar / ver fiado</button>' +
      (debts.length ? '<button type="button" class="button dark" data-action="tab" data-id="pending">Ver pendências</button>' : '') + '</div></section>';
  }

  function secNotas() {
    var de, ate, rot;
    if (V.per === 'hoje') { de = ate = hoje(); rot = 'hoje'; }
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
    var corpo = ver.length ? ver.map(function (r) {
      return '<tr><td>' + h(r.nome) + (r.falta ? ' <small class="vg-tag-warn">sem custo</small>' : '') + '</td><td>' + n(r.q) + '</td><td>' + brl(r.fat) + '</td><td>' + brl(r.custo) + '</td>' +
        '<td><b class="' + (r.lucro < 0 ? 'red-text' : 'green-text') + '">' + brl(r.lucro) + '</b></td><td>' + pc(r.fat ? r.lucro / r.fat : NaN) + '</td></tr>';
    }).join('') + '<tr class="vg-total"><td><b>Total</b></td><td><b>' + n(tot.q) + '</b></td><td><b>' + brl(tot.fat) + '</b></td><td><b>' + brl(tot.custo) + '</b></td><td><b>' + brl(tot.fat - tot.custo) + '</b></td><td><b>' + pc(tot.fat ? (tot.fat - tot.custo) / tot.fat : NaN) + '</b></td></tr>'
      : '<tr><td colspan="6" class="muted">Nenhum produto vendido neste período.</td></tr>';
    return '<section class="panel vg-sec"><h3>💰 Lucro dos produtos vendidos</h3>' +
      '<div class="table-wrap"><table class="data-table"><tr><th>Produto</th><th>Qtd.</th><th>Vendido</th><th>Custo</th><th>Lucro bruto</th><th>Margem</th></tr>' + corpo + '</table></div>' +
      (l.length > 10 ? '<div class="form-actions" style="margin-top:10px"><button type="button" class="button dark" data-vg="prod">' + (V.todosProd ? 'Mostrar só os 10 que mais dão lucro' : 'Ver todos os ' + l.length + ' produtos') + '</button></div>' : '') +
      '<p class="tiny muted" style="margin-top:8px">Todas as vendas concluídas (site, autoatendimento e K11), inclusive as do fiado. Desconto da venda já descontado do produto.</p></section>';
  }

  function secEstoque() {
    var a = estoque('k10'), b = estoque('k11'), lp = a.vendaComCusto + b.vendaComCusto - a.custo - b.custo, vc = a.vendaComCusto + b.vendaComCusto, top = a.top.concat(b.top).sort(function (x, y) { return y.v - x.v; }).slice(0, 6);
    function cart(nome, r) {
      return '<section class="vg-card"><h4>' + nome + '</h4><p class="vg-big">' + brl(r.custo) + '</p><p class="tiny muted">pago pela mercadoria (preço de custo)</p>' +
        linha('🏷️ Vale na venda', brl(r.venda)) + linha('📈 Lucro se vender tudo', brl(r.vendaComCusto - r.custo), 'ok') +
        linha('📦 Produtos com estoque', r.itens + ' · ' + n(r.un) + ' un.') + linha('⭕ Zerados', String(r.zerados)) +
        (r.semCusto ? '<p class="vg-warn">⚠️ ' + r.semCusto + ' produto(s) com estoque e sem custo ficaram fora do valor.</p>' : '') + '</section>';
    }
    return '<section class="panel vg-sec"><h3>📦 Mercadoria em dinheiro (estoque de agora)</h3>' +
      '<div class="vg-kpis">' + kpi('Total em mercadoria (custo)', brl(a.custo + b.custo), 'K10 + K11', 'ok') + kpi('Vale na venda', brl(a.venda + b.venda), 'pelos preços de cada loja') +
      kpi('Lucro se vender tudo', brl(lp), pc(vc ? lp / vc : NaN) + ' de margem') + '</div>' +
      '<div class="vg-cards">' + cart('🏬 K10 · Matriz', a) + cart('🍻 K11 · Bar', b) + '</div>' +
      (top.length ? '<h4 class="vg-sub">Onde está mais dinheiro parado</h4><div class="vg-list">' + top.map(function (t) {
        return '<div class="vg-row"><span><span class="vg-loja ' + t.loja + '">' + LOJA[t.loja] + '</span> ' + h(t.nome) + ' <small>(' + n(t.s) + ' un.)</small></span><b>' + brl(t.v) + '</b></div>';
      }).join('') + '</div>' : '') +
      '<p class="tiny muted" style="margin-top:8px">Estoque × custo cadastrado em "Preços e margem". Produto sem contagem não entra.</p></section>';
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
    var mesP = hoje().slice(0, 7), P = V.rem['painel:' + (V.per === 'mes' ? V.mes : mesP)];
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
      return '<button type="button" data-action="tab" data-id="' + i[2] + '"><span>' + i[0] + '</span>' + i[1] + '</button>';
    }).join('') + '</div></section>';
  }

  function tela() {
    var R = calcular(), T = R.tudo;
    var rot = V.per === 'hoje' ? 'Hoje · ' + hoje().split('-').reverse().slice(0, 2).join('/') : V.per === 'mes' ? nomeMes(V.mes) : 'Todo o período';
    var chip = function (v, t) { return '<button type="button" class="vg-chip ' + (V.per === v ? 'on' : '') + '" data-vg="per" data-v="' + v + '">' + t + '</button>'; };
    var html = '<div class="vg">' +
      '<div class="vg-head"><div><h2>👑 Visão geral</h2><p class="tiny muted">' + h(rot) + ' · vendas concluídas</p></div>' +
      '<div class="vg-chips">' + chip('hoje', 'Hoje') + chip('mes', 'Mês') + '<label class="vg-mes" aria-label="Escolher o mês"><input type="month" id="vgMes" value="' + h(V.mes) + '" max="' + hoje().slice(0, 7) + '"></label>' + chip('tudo', 'Tudo') +
      '<button type="button" class="vg-chip" data-vg="atualizar" title="Buscar de novo fiado, notas e caixas">↻ Atualizar</button></div></div>' +
      '<div class="vg-kpis vg-top">' +
      kpi('Vendido', brl(T.total), T.n + ' venda(s) concluída(s)') +
      kpi('Já recebido', brl(T.recebido), 'Pix, cartão e dinheiro', 'ok') +
      kpi('No fiado (a receber)', brl(T.fiado), T.nFiado + ' venda(s) no fiado', 'fi') +
      kpi('Lucro bruto', brl(T.lucro), pc(T.total ? T.lucro / T.total : NaN) + ' de margem' + (T.lucroFiado ? ' · ' + brl(T.lucroFiado) + ' ainda no fiado' : ''), T.lucro < 0 ? 'bad' : '') +
      '</div>' +
      (T.falta ? '<p class="vg-warn">⚠️ ' + T.falta + ' unidade(s) vendida(s) sem custo cadastrado: o lucro aparece maior do que o real.</p>' : '') +
      secAtencao(R) +
      '<h3 class="dashboard-sub">🛒 Vendas por canal</h3><div class="vg-cards">' +
      cartao('🖥️ Autoatendimento K10', R.auto10) + cartao('🖥️ Autoatendimento K11', R.auto11) +
      cartao('🛵 Site (delivery e retirada)', R.site, R.andamento.n ? '<p class="tiny muted" style="margin-top:8px">⏳ Em andamento: ' + R.andamento.n + ' pedido(s) · ' + brl(R.andamento.total) + '</p>' : '') +
      (R.k11.n ? cartao('🧾 K11 · Cupom/balcão', R.k11) : '') + '</div>' +
      secAtendentes(R) + secFiado(R) + secNotas() + secProdutos(R) + secEstoque() +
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

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-vg]');
    if (!b) return;
    var a = b.getAttribute('data-vg');
    if (a === 'per') { V.per = b.getAttribute('data-v'); if (V.per === 'mes' && !V.mes) V.mes = hoje().slice(0, 7); }
    else if (a === 'prod') V.todosProd = !V.todosProd;
    else if (a === 'atualizar') { Object.keys(V.rem).forEach(function (k) { if (!V.rem[k].indo) V.rem[k].em = 0; }); try { if (typeof pull === 'function') pull(); } catch (err) { /* segue */ } }
    else return;
    e.preventDefault();
    try { render(); } catch (err) { /* fora do portal */ }
  });
  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'vgMes') return;
    if (/^\d{4}-\d{2}$/.test(e.target.value)) { V.mes = e.target.value; V.per = 'mes'; try { render(); } catch (err) { /* segue */ } }
  });

  try { if (staffTab === 'dashboard') render(); } catch (e) { /* primeira tela */ }
})();
