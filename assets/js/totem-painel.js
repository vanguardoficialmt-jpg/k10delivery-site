/* K10 Delivery · Totem no Portal da Equipe · 29/11/2026
   Carregado só no Portal da Equipe, depois do app.js.
   - Equipe da K10 (CEO e motoristas logados): painel do totem no canto da tela, com "plim" quando o cliente
     paga na maquininha ou pede para pagar em dinheiro. Mostra o número do pedido e os itens, com os botões
     "Entregue", "Recebi o dinheiro" e "Cancelar". Também abre e fecha o caixa do totem.
   - CEO: aba "🖥️ Totem K10" com o caixa, o relatório dos caixas (Pix, débito, crédito, dinheiro, contado e
     diferença), os pedidos do dia, a maquininha (Point Pro 3), as opções e o login do tablet.
   Tudo passa pela função k10-totem no Supabase (o Access Token do Mercado Pago nunca vem para cá). */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode')) !== 'equipe') return;

  var SB = window.K10_SB || {};
  var FN = (window.K10_TOTEM && window.K10_TOTEM.url) || (String(SB.url || '').replace(/\/+$/, '') + '/functions/v1/k10-totem');
  var PAGINA_TOTEM = 'totem-4cfcdb9833.html';
  var FORMA = { pix: '⚡ Pix', debito: '💳 Débito', credito: '💳 Crédito', dinheiro: '💵 Dinheiro' };
  var SIT = {
    aguardando: ['Aguardando', 'warning'], cancelando: ['Cancelando', 'warning'], pago: ['Pago', 'ok'], falhou: ['Não aprovado', 'bad'],
    cancelado: ['Cancelado', 'bad'], expirado: ['Tempo esgotado', 'bad'], verificar: ['Verificar', 'warning']
  };
  var T = {
    ok: false, pendentes: [], aReceber: [], recentes: [], caixa: null, vistos: null, parado: 0, lembrete: 0,
    aberto: false, somOk: false, fechando: false, fechado: null, ocupado: false,
    cfg: null, conta: '', tokenOk: true, terminais: null, carregandoCfg: false, buscando: false, erroCfg: '', msgCfg: '',
    mes: new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 7), rel: null, relMes: '', relCarregando: false, relErro: '', vendas: {}, abertos: {}
  };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(c) { return (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function hora(iso) { return iso ? new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Cuiaba', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function dataHora(iso) { return iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function ha(iso) {
    var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 1 ? 'agora' : m === 1 ? 'há 1 min' : m < 90 ? 'há ' + m + ' min' : 'há ' + Math.round(m / 60) + ' h';
  }
  function reaisParaCentavos(txt) {
    var t = String(txt || '').trim().replace(/[R$\s]/g, '');
    if (!t) return 0;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    var n = Number(t);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
  }
  function souCeo() { try { return !!admin(); } catch (e) { return false; } }
  function aviso(msg, erro) { try { toast(msg, !!erro); } catch (e) { /* sem toast */ } }

  async function api(acao, dados) {
    var F = window.K10_SB_API && window.K10_SB_API.token, tk = null;
    try { tk = F ? await F() : null; } catch (e) { tk = null; }
    if (!tk) { var e0 = new Error('Sessão expirada.'); e0.status = 401; throw e0; }
    var r;
    try {
      r = await fetch(FN, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', apikey: SB.key || '', Authorization: 'Bearer ' + tk }, body: JSON.stringify(Object.assign({ acao: acao }, dados || {})) });
    } catch (e) { var e1 = new Error('Sem conexão com a função do totem (k10-totem).'); e1.rede = true; throw e1; }
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok) { var e2 = new Error((j && j.erro) || ('Erro ' + r.status + ' na função do totem.')); e2.status = r.status; throw e2; }
    return j;
  }

  /* ---------------- som ---------------- */
  var AC = null;
  function audio() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); T.somOk = AC.state === 'running'; } catch (e) { AC = null; } return AC; }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, function () { var antes = T.somOk; audio(); if (T.somOk !== antes) desenharFlutuante(); }, { capture: true, passive: true });
  });
  function plim(vezes, grave) {
    var ac = audio(); if (!ac) return;
    var t0 = ac.currentTime + .03, notas = grave ? [[987.8, 0], [1318.5, .15]] : [[1318.5, 0], [1760, .15]];
    for (var v = 0; v < (vezes || 1); v++) {
      notas.forEach(function (n) {
        [1, 2.01].forEach(function (h, k) {
          var o = ac.createOscillator(), g = ac.createGain(), ini = t0 + v * 1.1 + n[1];
          o.type = 'sine'; o.frequency.value = n[0] * h;
          g.gain.setValueAtTime(0.0001, ini);
          g.gain.exponentialRampToValueAtTime(k ? .07 : .32, ini + .012);
          g.gain.exponentialRampToValueAtTime(0.0001, ini + 1.05);
          o.connect(g); g.connect(ac.destination); o.start(ini); o.stop(ini + 1.1);
        });
      });
    }
  }

  /* ---------------- cartões ---------------- */
  function itensHtml(c) { return '<ul class="tp-itens">' + (c.itens || []).map(function (i) { return '<li><b>' + i.q + '×</b> ' + esc(i.nome) + '</li>'; }).join('') + '</ul>'; }
  function cartaoPago(c) {
    return '<article class="tp-card"><div class="tp-card-top"><span class="tp-cod">' + esc(c.codigo) + '</span><span class="tp-card-info"><b>' + brl(c.total) + '</b><small>' + esc(FORMA[c.forma] || c.forma) + ' · pago ' + esc(ha(c.pago_em || c.criado_em)) + '</small></span></div>' +
      itensHtml(c) + '<button type="button" class="tp-entregue" data-tp="entregue" data-id="' + esc(c.id) + '">✅ Entregue ao cliente</button></article>';
  }
  function cartaoDinheiro(c) {
    return '<article class="tp-card tp-card-din"><div class="tp-card-top"><span class="tp-cod">' + esc(c.codigo) + '</span><span class="tp-card-info"><b>' + brl(c.total) + '</b><small>💵 receber em dinheiro · ' + esc(ha(c.criado_em)) + '</small></span></div>' +
      itensHtml(c) + '<div class="tp-acoes"><button type="button" class="tp-entregue tp-receber" data-tp="receber" data-id="' + esc(c.id) + '">💵 Recebi ' + brl(c.total) + ' e entreguei</button>' +
      '<button type="button" class="tp-cancelar" data-tp="cancelar-din" data-id="' + esc(c.id) + '">Cancelar</button></div></article>';
  }
  function resumoLinhas(r) {
    var f = (r && r.formas) || {};
    return ['pix', 'debito', 'credito', 'dinheiro'].map(function (k) {
      var x = f[k] || { qtd: 0, total: 0 };
      return '<li><span>' + FORMA[k] + ' <small>(' + x.qtd + ')</small></span><b>' + brl(x.total) + '</b></li>';
    }).join('') + '<li class="tp-tot"><span>Total vendido</span><b>' + brl(r ? r.total : 0) + '</b></li>';
  }
  function blocoCaixa(compacto) {
    var cx = T.caixa;
    if (T.fechado) {
      var r = T.fechado.resumo || {}, dif = r.diferenca || 0;
      return '<div class="tp-caixa tp-caixa-ok"><b>' + (dif === 0 ? '✅ Caixa fechado · bateu!' : dif < 0 ? '⚠️ Caixa fechado · faltou ' + brl(-dif) : '💰 Caixa fechado · sobrou ' + brl(dif)) + '</b><ul class="tp-resumo">' + resumoLinhas(r) +
        '<li><span>Troco inicial</span><b>' + brl(r.troco_inicial) + '</b></li><li><span>Devia ter em dinheiro</span><b>' + brl(r.esperado_dinheiro) + '</b></li>' +
        '<li><span>Contado</span><b>' + brl(r.contado) + '</b></li><li class="tp-dif ' + (dif === 0 ? 'zero' : dif > 0 ? 'mais' : 'menos') + '"><span>Diferença</span><b>' + (dif > 0 ? '+' : '') + brl(dif) + '</b></li></ul>' +
        '<button type="button" class="button small" data-tp="fechado-ok">OK</button></div>';
    }
    if (!cx) {
      return '<form class="tp-caixa" id="' + (compacto ? 'tpAbrirF' : 'tpAbrirA') + '" data-tpform="abrir"><b>🔒 Caixa do totem fechado</b><p class="tiny muted">O totem só vende com o caixa aberto.</p>' +
        '<label class="tp-campo">Troco inicial na gaveta<input name="troco" inputmode="decimal" placeholder="R$ 0,00" autocomplete="off"></label>' +
        '<button class="tp-entregue" type="submit">🔓 Abrir caixa do totem</button></form>';
    }
    var r2 = cx.resumo || {};
    if (T.fechando) {
      return '<form class="tp-caixa" id="' + (compacto ? 'tpFecharF' : 'tpFecharA') + '" data-tpform="fechar"><b>Fechar o caixa do totem</b><ul class="tp-resumo">' + resumoLinhas(r2) +
        '<li><span>Troco inicial</span><b>' + brl(r2.troco_inicial) + '</b></li><li class="tp-tot"><span>Deve ter em dinheiro</span><b>' + brl(r2.esperado_dinheiro) + '</b></li></ul>' +
        (r2.a_receber ? '<p class="tp-alerta">⚠️ ' + r2.a_receber + ' pedido(s) em dinheiro sem receber. Receba ou cancele antes de fechar.</p>' : '') +
        '<label class="tp-campo">Dinheiro contado na gaveta<input name="contado" data-tpconf="' + (r2.esperado_dinheiro || 0) + '" inputmode="decimal" placeholder="R$ 0,00" autocomplete="off" required></label>' +
        '<p class="tp-conf">Digite o valor contado para conferir.</p>' +
        '<label class="tp-campo">Observação (opcional)<input name="obs" maxlength="300" autocomplete="off"></label>' +
        '<label class="tp-campo">Sua senha (para fechar)<input name="senha" type="password" autocomplete="current-password" required></label>' +
        '<div class="tp-acoes"><button class="tp-entregue" type="submit">Confirmar fechamento</button><button type="button" class="tp-cancelar" data-tp="fechar-nao">Voltar</button></div></form>';
    }
    return '<div class="tp-caixa"><div class="tp-caixa-lin"><span><b>🔓 Caixa aberto</b><small>desde ' + dataHora(cx.aberto_em) + ' · ' + esc(cx.aberto_por || '') + '</small></span>' +
      '<span class="tp-caixa-v"><small>' + (r2.vendas || 0) + ' venda(s)</small><b>' + brl(r2.total) + '</b></span></div>' +
      '<button type="button" class="tp-fechar" data-tp="fechar-sim">Fechar caixa</button></div>';
  }

  /* ---------------- painel no canto (toda a equipe) ---------------- */
  var caixa = null;
  function digitando(el) { var a = document.activeElement; return !!(el && a && el.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)); }
  function desenharFlutuante(seNaoDigitando) {
    if (!caixa) { caixa = document.createElement('div'); caixa.id = 'tpFlut'; caixa.className = 'tp-flut'; document.body.appendChild(caixa); }
    if (seNaoDigitando && digitando(caixa)) return;
    if (!T.ok) { caixa.hidden = true; caixa.innerHTML = ''; return; }
    var nP = T.pendentes.length, nD = T.aReceber.length, alerta = nP + nD > 0;
    caixa.hidden = false;
    caixa.classList.toggle('tp-alerta-on', alerta);
    var titulo = alerta ? (nD ? nD + ' em dinheiro' : '') + (nD && nP ? ' · ' : '') + (nP ? nP + (nP === 1 ? ' pago p/ entregar' : ' pagos p/ entregar') : '') :
      (T.caixa ? 'caixa aberto · ' + brl((T.caixa.resumo || {}).total) : 'caixa fechado');
    caixa.innerHTML = '<div class="tp-flut-cab" data-tp="flut-abrir"><span class="tp-sino">' + (alerta ? '🔔' : '🖥️') + '</span><b>Totem · ' + esc(titulo) + '</b><span>' + (T.aberto ? '▾' : '▴') + '</span></div>' +
      (T.somOk ? '' : '<button type="button" class="tp-som" data-tp="som">🔇 Toque aqui para ligar o som do aviso</button>') +
      (function () {
        var corpo = T.aReceber.map(cartaoDinheiro).join('') + T.pendentes.map(cartaoPago).join('') + (staffNaAba() ? '' : blocoCaixa(true));
        return T.aberto && corpo ? '<div class="tp-flut-lista">' + corpo + '</div>' : '';
      })();
  }
  function staffNaAba() { try { return staffTab === 'totem' && souCeo() && !!document.querySelector('.tp-aba'); } catch (e) { return false; } }

  async function buscarAvisos() {
    var j = await api('avisos');
    var ids = (j.pendentes || []).concat(j.a_receber || []).map(function (c) { return c.id; });
    var primeira = !T.vistos;
    if (primeira) T.vistos = {};
    var novosPagos = (j.pendentes || []).filter(function (c) { return !T.vistos[c.id]; });
    var novosDin = (j.a_receber || []).filter(function (c) { return !T.vistos[c.id]; });
    ids.forEach(function (id) { T.vistos[id] = 1; });
    T.ok = true; T.pendentes = j.pendentes || []; T.aReceber = j.a_receber || []; T.recentes = j.recentes || []; T.caixa = j.caixa || null;
    if (novosPagos.length || novosDin.length) {
      T.aberto = true; plim(2, !novosPagos.length); T.lembrete = Date.now();
      try { if (navigator.vibrate) navigator.vibrate([120, 80, 120]); } catch (e) { /* sem vibração */ }
    } else if ((T.pendentes.length || T.aReceber.length) && Date.now() - T.lembrete > 90000) { plim(1); T.lembrete = Date.now(); }
    if (!T.ocupado) desenharFlutuante(true);
    var sec = document.getElementById('tpPedidos'); if (sec) sec.innerHTML = secPedidos();
    var sc = document.getElementById('tpCaixaA'); if (sc && !T.ocupado && !digitando(sc)) sc.innerHTML = blocoCaixa(false);
  }
  async function ciclo() {
    var espera = document.hidden ? 12000 : 4000;
    try {
      var F = window.K10_SB_API && window.K10_SB_API.token, tk = F ? await F() : null;
      if (tk && Date.now() > T.parado) await buscarAvisos();
      else if (!tk) { T.ok = false; T.pendentes = []; T.aReceber = []; T.vistos = null; T.caixa = null; desenharFlutuante(); }
    } catch (e) {
      if (e.status === 403) { T.parado = Date.now() + 10 * 60000; T.ok = false; desenharFlutuante(); }
      else espera = 10000;
    }
    setTimeout(ciclo, espera);
  }
  setTimeout(ciclo, 2500);

  /* ---------------- aba do CEO ---------------- */
  function secPedidos() {
    var hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' });
    var doDia = T.recentes.filter(function (c) { return new Date(c.criado_em).toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }) === hoje; });
    var pagos = doDia.filter(function (c) { return c.status === 'pago'; });
    var soma = pagos.reduce(function (a, c) { return a + c.total; }, 0);
    return '<div class="kpi-grid tp-kpis"><div class="kpi"><small>Vendas no totem hoje</small><b>' + pagos.length + '</b></div><div class="kpi"><small>Faturado hoje</small><b>' + brl(soma) + '</b></div>' +
      '<div class="kpi"><small>Esperando no balcão</small><b>' + (T.pendentes.length + T.aReceber.length) + '</b></div></div>' +
      (T.aReceber.length || T.pendentes.length ? '<div class="tp-pend">' + T.aReceber.map(cartaoDinheiro).join('') + T.pendentes.map(cartaoPago).join('') + '</div>' : '<p class="muted tiny">Nenhum pedido esperando no balcão.</p>') +
      (T.recentes.length ? '<div class="table-wrap"><table class="data-table"><tr><th>Pedido</th><th>Hora</th><th>Pagamento</th><th>Total</th><th>Situação</th><th>Entrega</th></tr>' +
        T.recentes.map(function (c) {
          var s = SIT[c.status] || [c.status, 'warning'];
          if (c.status === 'aguardando') s = c.forma === 'dinheiro' ? ['A receber no balcão', 'warning'] : ['Na maquininha', 'warning'];
          return '<tr><td><b>' + esc(c.codigo) + '</b></td><td>' + hora(c.criado_em) + '</td><td>' + esc(FORMA[c.forma] || c.forma) + '</td><td>' + brl(c.total) + '</td>' +
            '<td><span class="pill ' + s[1] + '">' + esc(s[0]) + '</span>' + (c.mensagem && c.status !== 'pago' ? '<br><small class="muted">' + esc(c.mensagem) + '</small>' : '') + '</td>' +
            '<td>' + (c.entregue_em ? '✅ ' + hora(c.entregue_em) + (c.entregue_por ? ' · ' + esc(c.entregue_por) : '') : c.status === 'pago' ? '⏳ falta entregar' : '—') + '</td></tr>';
        }).join('') + '</table></div>' : '');
  }
  function secRelatorio() {
    if (T.relMes !== T.mes && !T.relCarregando) carregarRelatorio();
    var l = (T.rel && T.rel.caixas) || [];
    var soma = { pix: 0, debito: 0, credito: 0, dinheiro: 0, total: 0, dif: 0 };
    l.forEach(function (cx) { var r = cx.resumo || {}, f = r.formas || {}; ['pix', 'debito', 'credito', 'dinheiro'].forEach(function (k) { soma[k] += (f[k] || {}).total || 0; }); soma.total += r.total || 0; if (cx.fechado_em) soma.dif += r.diferenca || 0; });
    var dif = function (v, aberto) { return aberto ? '<span class="muted">aberto</span>' : '<b class="tp-dif-v ' + (v === 0 ? 'zero' : v > 0 ? 'mais' : 'menos') + '">' + (v === 0 ? '✅ bateu' : (v > 0 ? 'sobrou +' : 'faltou ') + brl(v)) + '</b>'; };
    return '<section class="panel stack"><div class="tp-rel-cab"><h3>📊 Relatório dos caixas do totem</h3><label class="field tp-mes">Mês<input type="month" id="tpMes" value="' + esc(T.mes) + '"></label>' +
      '<button type="button" class="button small dark" data-tp="rel-excel"' + (l.length ? '' : ' disabled') + '>⬇️ Excel</button></div>' +
      (T.relErro ? '<div class="notice">⚠️ ' + esc(T.relErro) + '</div>' : '') +
      (T.relCarregando && !T.rel ? '<p class="muted">Carregando…</p>' : !l.length ? '<p class="muted tiny">Nenhum caixa do totem neste mês.</p>' :
        '<div class="kpi-grid tp-kpis"><div class="kpi"><small>Caixas no mês</small><b>' + l.length + '</b></div><div class="kpi"><small>Vendido no totem</small><b>' + brl(soma.total) + '</b></div>' +
        '<div class="kpi"><small>Diferença no dinheiro</small><b class="tp-dif-v ' + (soma.dif === 0 ? 'zero' : soma.dif > 0 ? 'mais' : 'menos') + '">' + (soma.dif > 0 ? '+' : '') + brl(soma.dif) + '</b></div></div>' +
        '<div class="table-wrap"><table class="data-table tp-rel"><tr><th>Abertura</th><th>Fechamento</th><th>Pix</th><th>Débito</th><th>Crédito</th><th>Dinheiro</th><th>Total</th><th>Troco inicial</th><th>Devia ter</th><th>Contado</th><th>Diferença</th><th></th></tr>' +
        l.map(function (cx) {
          var r = cx.resumo || {}, f = r.formas || {}, aberto = !cx.fechado_em;
          var linha = '<tr><td>' + dataHora(cx.aberto_em) + '<br><small class="muted">' + esc(cx.aberto_por || '') + '</small></td><td>' + (aberto ? '<span class="pill warning">Aberto</span>' : dataHora(cx.fechado_em) + '<br><small class="muted">' + esc(cx.fechado_por || '') + '</small>') + '</td>' +
            ['pix', 'debito', 'credito', 'dinheiro'].map(function (k) { return '<td>' + brl((f[k] || {}).total || 0) + '</td>'; }).join('') +
            '<td><b>' + brl(r.total) + '</b></td><td>' + brl(r.troco_inicial) + '</td><td>' + brl(r.esperado_dinheiro) + '</td><td>' + (aberto ? '—' : brl(r.contado)) + '</td><td>' + dif(r.diferenca || 0, aberto) + '</td>' +
            '<td><button type="button" class="link-btn" data-tp="vendas" data-id="' + esc(cx.id) + '">' + (T.abertos[cx.id] ? 'ocultar' : 'vendas') + '</button></td></tr>';
          if (cx.observacao) linha += '<tr class="tp-obs"><td colspan="12">📝 ' + esc(cx.observacao) + '</td></tr>';
          if (T.abertos[cx.id]) {
            var v = T.vendas[cx.id];
            linha += '<tr class="tp-vendas"><td colspan="12">' + (!v ? 'Carregando…' : !v.length ? 'Nenhuma venda.' : '<table class="data-table"><tr><th>Pedido</th><th>Hora</th><th>Pagamento</th><th>Itens</th><th>Total</th><th>Situação</th><th>Recebeu / entregou</th></tr>' + v.map(function (c) {
              var s = SIT[c.status] || [c.status, 'warning'];
              return '<tr><td><b>' + esc(c.codigo) + '</b></td><td>' + hora(c.criado_em) + '</td><td>' + esc(FORMA[c.forma] || c.forma) + '</td><td>' + esc((c.itens || []).map(function (i) { return i.q + '× ' + i.nome; }).join(', ')) + '</td><td>' + brl(c.total) + '</td><td><span class="pill ' + s[1] + '">' + esc(s[0]) + '</span></td><td>' + esc(c.recebido_por || c.entregue_por || '—') + '</td></tr>';
            }).join('') + '</table>') + '</td></tr>';
          }
          return linha;
        }).join('') + '</table></div>') + '</section>';
  }
  async function carregarRelatorio() {
    T.relCarregando = true; T.relErro = ''; var mes = T.mes;
    try { T.rel = await api('caixa_relatorio', { mes: mes }); T.relMes = mes; } catch (e) { T.relErro = e.message; T.relMes = mes; }
    T.relCarregando = false; redesenhar();
  }
  async function excelRelatorio() {
    var l = (T.rel && T.rel.caixas) || [];
    if (!l.length) throw new Error('Nenhum caixa para exportar.');
    var cab = ['Abertura', 'Aberto por', 'Fechamento', 'Fechado por', 'Pix', 'Débito', 'Crédito', 'Dinheiro', 'Total vendido', 'Vendas', 'Troco inicial', 'Devia ter em dinheiro', 'Contado', 'Diferença', 'Observação'];
    var rows = [cab.map(function (t) { return H(t); })].concat(l.slice().reverse().map(function (cx) {
      var r = cx.resumo || {}, f = r.formas || {};
      return [dataHora(cx.aberto_em), cx.aberto_por || '', cx.fechado_em ? dataHora(cx.fechado_em) : 'aberto', cx.fechado_por || '',
        M((f.pix || {}).total || 0), M((f.debito || {}).total || 0), M((f.credito || {}).total || 0), M((f.dinheiro || {}).total || 0), M(r.total || 0), r.vendas || 0,
        M(r.troco_inicial || 0), M(r.esperado_dinheiro || 0), cx.fechado_em ? M(r.contado || 0) : '', cx.fechado_em ? M(r.diferenca || 0) : '', cx.observacao || ''];
    }));
    await buildXlsx([{ name: 'Caixas do totem', rows: rows, freeze: 1, widths: [15, 16, 15, 16, 11, 11, 11, 11, 13, 8, 12, 16, 11, 11, 40] }], 'K10-totem-caixas-' + T.mes + '.xlsx');
  }
  function secMaquininha() {
    var c = T.cfg;
    var atual = c && c.terminal_id ? '<p>Maquininha do totem: <b>' + esc(c.terminal_nome || c.terminal_id) + '</b><br><small class="muted"><code>' + esc(c.terminal_id) + '</code></small></p>' :
      '<p class="tp-alerta">⚠️ Nenhuma maquininha escolhida. Até escolher, o totem só aceita dinheiro.</p>';
    var lista = '';
    if (T.terminais) {
      lista = T.terminais.length ? '<div class="tp-terms">' + T.terminais.map(function (t) {
        var usando = c && c.terminal_id === t.id, pdv = /pdv/i.test(t.modo);
        return '<div class="tp-term' + (usando ? ' on' : '') + '"><div><b>' + esc(t.id) + '</b><small>Modo: ' + (pdv ? '✅ PDV (integrado)' : '⚠️ ' + esc(t.modo || 'não informado') + ' — precisa ligar o PDV') + '</small></div>' +
          '<div class="form-actions">' + (pdv ? '<button type="button" class="button small dark" data-tp="normal" data-id="' + esc(t.id) + '">Voltar ao modo normal</button>' : '<button type="button" class="button small dark" data-tp="pdv" data-id="' + esc(t.id) + '">Ligar modo PDV</button>') +
          (usando ? '<span class="pill ok">Em uso no totem</span>' : '<button type="button" class="button small" data-tp="usar" data-id="' + esc(t.id) + '">Usar no totem</button>') + '</div></div>';
      }).join('') + '</div>' : '<p class="tp-alerta">Nenhuma maquininha encontrada nesta conta do Mercado Pago. Vincule a Point Pro 3 no app do Mercado Pago (Seu negócio › Maquininhas) e busque de novo.</p>';
    }
    return '<section class="panel stack"><h3>💳 Maquininha (Point Pro 3)</h3>' + atual +
      '<p class="tiny muted">Conta do Mercado Pago em uso: <b>' + esc(T.conta || '—') + '</b>.' + (T.tokenOk ? '' : ' <b class="tp-alerta">Falta o Access Token nos secrets do Supabase.</b>') + '</p>' +
      '<div class="form-actions"><button type="button" class="button small" data-tp="buscar"' + (T.buscando ? ' disabled' : '') + '>' + (T.buscando ? 'Buscando…' : '🔎 Buscar maquininhas da conta') + '</button></div>' + lista +
      '<p class="tiny muted">Depois de ligar o modo PDV, desligue e ligue a maquininha. No modo PDV ela recebe as cobranças do totem.</p></section>';
  }
  function secOpcoes() {
    var o = (T.cfg && T.cfg.opcoes) || {};
    var ina = [30, 45, 60, 90, 120, 180];
    return '<section class="panel stack"><h3>⚙️ Opções do totem</h3><form id="tpOpcoes" class="stack">' +
      '<label class="field">Voltar para os anúncios depois de parado por<select name="inatividade">' + ina.map(function (s) { return '<option value="' + s + '"' + (Number(o.inatividade_s || 60) === s ? ' selected' : '') + '>' + s + ' segundos</option>'; }).join('') + '</select></label>' +
      '<label class="check-row"><input type="checkbox" name="todos"' + (o.mostrar_todos !== false ? ' checked' : '') + '> <span><b>Todas as mercadorias</b> no totem (inclusive tabacaria), sem conferir o estoque. Use quando a equipe passa as vendas.</span></label>' +
      '<label class="check-row"><input type="checkbox" name="sem_estoque"' + (o.mostrar_sem_estoque ? ' checked' : '') + '> Se a opção acima estiver desligada: mostrar também produtos <b>sem estoque lançado</b> (estoque em branco).</label>' +
      '<label class="check-row"><input type="checkbox" name="imprimir"' + (o.imprimir_itens ? ' checked' : '') + '> Imprimir também a lista de itens na maquininha (teste: a Point Pro 3 pode não aceitar).</label>' +
      '<div class="form-actions"><button class="button small" type="submit">Salvar opções</button><button type="button" class="button small dark" data-tp="som-teste">🔊 Testar o plim</button></div></form></section>';
  }
  function secLogin() {
    var url = location.origin + location.pathname.replace(/[^/]*$/, '') + PAGINA_TOTEM;
    return '<section class="panel stack"><h3>📱 Login do tablet</h3><p class="tiny muted">O usuário do totem só abre a tela do totem. Abra no tablet: <b><code>' + esc(url) + '</code></b></p>' +
      '<form id="tpLogin" class="stack" autocomplete="off"><div class="form-grid"><label class="field">Usuário<input name="login" value="totem" autocapitalize="none" spellcheck="false" required></label>' +
      '<label class="field">Nome<input name="nome" value="Totem K10" required></label></div>' +
      '<label class="field">Senha (mínimo 10 caracteres)<input name="senha" type="password" autocomplete="new-password" minlength="10" placeholder="deixe vazio para só reativar um login que já existe"></label>' +
      '<div class="form-actions"><button class="button small" type="submit">Criar / liberar login do totem</button></div></form></section>';
  }
  function telaTotem() {
    if (!T.cfg && !T.carregandoCfg && !T.erroCfg) carregarCfg();
    return '<div class="tp-aba"><h3 class="dashboard-sub">🖥️ Totem de autoatendimento · K10</h3>' +
      (T.erroCfg ? '<div class="notice">⚠️ ' + esc(T.erroCfg) + ' <button type="button" class="link-btn" data-tp="recarregar">Tentar de novo</button></div>' : '') +
      (T.msgCfg ? '<div class="notice">' + esc(T.msgCfg) + '</div>' : '') +
      '<div class="tp-duas"><section class="panel stack"><h3>💰 Caixa do totem</h3><div id="tpCaixaA">' + (T.ok ? blocoCaixa(false) : '<p class="muted">Carregando…</p>') + '</div></section>' +
      '<section class="panel stack"><h3>🔔 Pedidos do totem</h3><div id="tpPedidos">' + secPedidos() + '</div></section></div>' +
      secRelatorio() +
      (T.cfg ? secMaquininha() + secOpcoes() : T.carregandoCfg ? '<p class="muted">Carregando a configuração do totem…</p>' : '') + secLogin() + '</div>';
  }
  async function carregarCfg() {
    T.carregandoCfg = true; T.erroCfg = '';
    try { var j = await api('config_ver'); T.cfg = j.config; T.conta = j.conta; T.tokenOk = j.token_ok !== false; }
    catch (e) { T.erroCfg = e.message; }
    T.carregandoCfg = false; redesenhar();
  }
  function redesenhar() { try { if (staffTab === 'totem') render(); } catch (e) { /* fora do portal */ } desenharFlutuante(); }

  var _staff = staff;
  staff = function () {
    var u = null;
    try { u = user(); } catch (e) { u = null; }
    if (!u || u.role !== 'admin') return _staff.apply(this, arguments);
    var naAba = staffTab === 'totem';
    if (naAba) staffTab = 'security';
    var h = _staff.apply(this, arguments);
    if (naAba) staffTab = 'totem';
    var nP = T.pendentes.length + T.aReceber.length;
    var botao = '<button data-action="tab" data-id="totem" class="' + (naAba ? 'active' : '') + '">🖥️ Totem K10' + (nP ? ' <b class="dot">' + nP + '</b>' : '') + '</button>';
    h = h.replace('<button data-action="tab" data-id="fiscal"', botao + '<button data-action="tab" data-id="fiscal"');
    if (naAba) {
      h = h.replace('<button data-action="tab" data-id="security" class="active">', '<button data-action="tab" data-id="security" class="">');
      var i = h.indexOf('<div class="staff-layout">');
      if (i >= 0) h = h.slice(0, i) + '<div class="staff-layout">' + telaTotem() + '</div></div>';
    }
    setTimeout(function () { desenharFlutuante(true); }, 0);
    return h;
  };
  try {
    var _rl = roleLabel;
    roleLabel = function (r) { return r === 'totem' ? 'Totem K10' : _rl.apply(this, arguments); };
  } catch (e) { /* sem rótulos */ }

  /* ---------------- cliques e formulários ---------------- */
  async function acaoCaixa(fn) {
    T.ocupado = true;
    try { await fn(); } finally { T.ocupado = false; }
    try { await buscarAvisos(); } catch (e) { /* segue */ }
    if (T.relMes === T.mes) carregarRelatorio();
    redesenhar();
  }
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-tp]');
    if (!b || b.disabled) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var a = b.dataset.tp, id = b.dataset.id;
    try {
      if (a === 'flut-abrir') { T.aberto = !T.aberto; desenharFlutuante(); return; }
      if (a === 'som') { audio(); plim(1); desenharFlutuante(); return; }
      if (a === 'som-teste') { audio(); plim(2); return; }
      if (a === 'entregue') {
        b.disabled = true; b.textContent = 'Salvando…';
        await api('entregue', { id: id }); T.pendentes = T.pendentes.filter(function (c) { return c.id !== id; });
        aviso('✅ Pedido entregue.'); desenharFlutuante(); buscarAvisos().catch(function () { }); return;
      }
      if (a === 'receber') {
        b.disabled = true; b.textContent = 'Salvando…';
        await api('receber', { id: id }); T.aReceber = T.aReceber.filter(function (c) { return c.id !== id; });
        aviso('💵 Dinheiro recebido. Venda registrada.'); desenharFlutuante(); buscarAvisos().catch(function () { }); return;
      }
      if (a === 'cancelar-din') {
        if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar cancelamento'; return; }
        b.disabled = true;
        await api('cancelar_dinheiro', { id: id }); T.aReceber = T.aReceber.filter(function (c) { return c.id !== id; });
        aviso('Pedido em dinheiro cancelado.'); desenharFlutuante(); buscarAvisos().catch(function () { }); return;
      }
      if (a === 'fechar-sim') { T.fechando = true; T.aberto = true; desenharFlutuante(); var sc = document.getElementById('tpCaixaA'); if (sc) sc.innerHTML = blocoCaixa(false); return; }
      if (a === 'fechar-nao') { T.fechando = false; desenharFlutuante(); var sc2 = document.getElementById('tpCaixaA'); if (sc2) sc2.innerHTML = blocoCaixa(false); return; }
      if (a === 'fechado-ok') { T.fechado = null; desenharFlutuante(); var sc3 = document.getElementById('tpCaixaA'); if (sc3) sc3.innerHTML = blocoCaixa(false); return; }
      if (a === 'vendas') {
        T.abertos[id] = !T.abertos[id]; redesenhar();
        if (T.abertos[id] && !T.vendas[id]) { var v = await api('caixa_vendas', { id: id }); T.vendas[id] = v.vendas || []; redesenhar(); }
        return;
      }
      if (a === 'rel-excel') { b.disabled = true; await excelRelatorio(); b.disabled = false; return; }
      if (a === 'recarregar') { T.erroCfg = ''; T.cfg = null; redesenhar(); return; }
      if (a === 'buscar') {
        T.buscando = true; T.msgCfg = ''; redesenhar();
        try { var j = await api('terminais'); T.terminais = j.terminais || []; T.conta = j.conta || T.conta; }
        catch (err) { aviso(err.message, true); }
        T.buscando = false; redesenhar(); return;
      }
      if (a === 'usar') {
        b.disabled = true;
        var r = await api('configurar', { terminal_id: id, terminal_nome: 'Point Pro 3 · K10' });
        T.cfg = r.config; T.msgCfg = '✅ Maquininha escolhida para o totem.'; redesenhar(); return;
      }
      if (a === 'pdv' || a === 'normal') {
        if (a === 'normal' && b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar: o totem para de cobrar nela'; return; }
        b.disabled = true;
        var p = await api(a === 'pdv' ? 'modo_pdv' : 'modo_normal', { terminal_id: id });
        T.msgCfg = '✅ ' + (p.aviso || 'Pronto. Reinicie a maquininha.'); aviso(T.msgCfg);
        try { var j2 = await api('terminais'); T.terminais = j2.terminais || []; } catch (_) { /* segue */ }
        redesenhar(); return;
      }
    } catch (err) { aviso(err.message || 'Algo deu errado.', true); b.disabled = false; buscarAvisos().catch(function () { }); }
  }, true);

  // conferência ao vivo: bateu / faltando / sobrando
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t || !t.dataset || t.dataset.tpconf === undefined) return;
    var esp = Number(t.dataset.tpconf) || 0, v = reaisParaCentavos(t.value), el = t.closest('form') && t.closest('form').querySelector('.tp-conf');
    if (!el) return;
    if (!t.value.trim() || !Number.isFinite(v)) { el.className = 'tp-conf'; el.textContent = 'Digite o valor contado para conferir.'; return; }
    var d = v - esp;
    el.className = 'tp-conf ' + (d === 0 ? 'ok' : d < 0 ? 'falta' : 'sobra');
    el.textContent = d === 0 ? '✅ O caixa bateu!' : d < 0 ? '⚠️ Está faltando ' + brl(-d) : '💰 Está sobrando ' + brl(d);
  }, true);
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'tpMes' && /^\d{4}-\d{2}$/.test(e.target.value)) { T.mes = e.target.value; T.rel = null; T.relMes = ''; T.abertos = {}; redesenhar(); }
  }, true);

  document.addEventListener('submit', async function (e) {
    var f = e.target;
    if (!f || !(f.id === 'tpOpcoes' || f.id === 'tpLogin' || f.dataset.tpform)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var bt = f.querySelector('button[type=submit]'); if (bt) bt.disabled = true;
    try {
      if (f.dataset.tpform === 'abrir') {
        var troco = reaisParaCentavos(f.troco.value);
        if (!Number.isFinite(troco)) throw new Error('Troco inicial inválido. Ex.: 50,00');
        await acaoCaixa(async function () { await api('caixa_abrir', { troco: troco }); });
        aviso('🔓 Caixa do totem aberto com ' + brl(troco) + ' de troco.'); return;
      }
      if (f.dataset.tpform === 'fechar') {
        var contado = reaisParaCentavos(f.contado.value);
        if (!f.contado.value.trim() || !Number.isFinite(contado)) throw new Error('Informe o dinheiro contado na gaveta. Ex.: 120,50');
        if (!f.senha.value) throw new Error('Digite a sua senha para fechar o caixa.');
        var r0;
        await acaoCaixa(async function () { r0 = await api('caixa_fechar', { contado: contado, obs: f.obs.value, senha: f.senha.value }); });
        T.fechando = false; T.fechado = r0.caixa; T.aberto = true; redesenhar();
        aviso('✅ Caixa do totem fechado.'); return;
      }
      if (f.id === 'tpOpcoes') {
        var r = await api('configurar', { opcoes: { inatividade_s: Number(f.inatividade.value), mostrar_todos: f.todos.checked, mostrar_sem_estoque: f.sem_estoque.checked, imprimir_itens: f.imprimir.checked } });
        T.cfg = r.config; T.msgCfg = '✅ Opções do totem salvas. O tablet pega as mudanças em até 3 minutos.'; aviso('✅ Opções salvas.');
      } else {
        var s = f.senha.value;
        if (s && s.length < 10) throw new Error('A senha do totem precisa ter pelo menos 10 caracteres.');
        var j = await api('equipe_totem', { login: f.login.value.trim().toLowerCase(), nome: f.nome.value.trim(), senha: s || undefined });
        T.msgCfg = j.conta === 'criada' ? '✅ Login do totem criado: usuário "' + j.login + '". Entre com ele no tablet.' : '✅ Login "' + j.login + '" liberado como totem.';
        aviso(T.msgCfg);
      }
      redesenhar();
    } catch (err) { aviso(err.message, true); }
    if (bt && bt.isConnected) bt.disabled = false;
  }, true);

  window.k10TotemPainel = { estado: T, plim: plim, buscar: buscarAvisos };
})();
