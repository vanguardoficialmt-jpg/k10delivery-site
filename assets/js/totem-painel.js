/* K10 Delivery · Autoatendimento no Portal da Equipe · 30/11/2026
   Ajuste (02/12/2026): duas maquininhas, uma por loja. A da K10 (totem e balcão da K10) usa a conta do site; a da K11
   (balcão da K11) usa outra conta do Mercado Pago, com o secret MP_K11_ACCESS_TOKEN. Cada uma tem o seu "Buscar", "Usar"
   e "Ligar modo PDV".
   Ajustes (30/11/2026, madrugada): aviso com plim de todo desconto e acréscimo do balcão; acréscimos no painel;
   opções de caixas por loja, limite do fiado do funcionário e chave Pix da cobrança; fiado com parcelas, WhatsApp e
   data do pagamento; senha provisória dos funcionários.
   - CEO: aba "🖥️ Autoatendimento" com o painel do CEO (K10 e K11: vendas, formas, descontos, fiado, caixas abertos,
     vendas por funcionário e comandas), os funcionários (loja K10/K11), os limites do fiado e o desconto máximo.
   Totem no Portal da Equipe · 29/11/2026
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
  var FORMA = { pix: '⚡ Pix', debito: '💳 Débito', credito: '💳 Crédito', dinheiro: '💵 Dinheiro', fiado: '📒 Fiado', misto: '🔀 Dividido' };
  /** forma da venda; a dividida (03/12/2026) mostra as partes: "🔀 Pix R$ 20,00 + Débito R$ 30,00" */
  function formaP(c) {
    if (c && c.forma === 'misto' && c.pagamentos && c.pagamentos.length) return '🔀 ' + c.pagamentos.map(function (x) { return String(FORMA[x.forma] || x.forma).replace(/^\S+\s/, '') + ' ' + brl(x.valor); }).join(' + ');
    return FORMA[c && c.forma] || (c && c.forma) || '';
  }
  var SIT = {
    aguardando: ['Aguardando', 'warning'], cancelando: ['Cancelando', 'warning'], pago: ['Pago', 'ok'], falhou: ['Não aprovado', 'bad'],
    cancelado: ['Cancelado', 'bad'], expirado: ['Tempo esgotado', 'bad'], verificar: ['Verificar', 'warning']
  };
  var T = {
    ok: false, pendentes: [], aReceber: [], recentes: [], caixa: null, vistos: null, parado: 0, lembrete: 0, alertas: [], alertVistos: null, alertasAbertos: false,
    aberto: false, somOk: false, fechando: false, fechado: null, ocupado: false,
    cfg: null, conta: '', tokenOk: true, maqs: null, terms: {}, busc: {}, carregandoCfg: false, erroCfg: '', msgCfg: '',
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
    return '<article class="tp-card"><div class="tp-card-top"><span class="tp-cod">' + esc(c.codigo) + '</span><span class="tp-card-info"><b>' + brl(c.total) + '</b><small>' + esc(formaP(c)) + ' · pago ' + esc(ha(c.pago_em || c.criado_em)) + '</small></span></div>' +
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
    var nP = T.pendentes.length, nD = T.aReceber.length, alerta = nP + nD > 0, nA = (T.alertas || []).length;
    caixa.hidden = false;
    caixa.classList.toggle('tp-alerta-on', alerta);
    var titulo = alerta ? (nD ? nD + ' em dinheiro' : '') + (nD && nP ? ' · ' : '') + (nP ? nP + (nP === 1 ? ' pago p/ entregar' : ' pagos p/ entregar') : '') :
      (T.caixa ? 'caixa aberto · ' + brl((T.caixa.resumo || {}).total) : 'caixa fechado');
    if (nA) titulo += ' · 🏷️ ' + nA;
    caixa.innerHTML = '<div class="tp-flut-cab" data-tp="flut-abrir"><span class="tp-sino">' + (alerta ? '🔔' : '🖥️') + '</span><b>Totem · ' + esc(titulo) + '</b><span>' + (T.aberto ? '▾' : '▴') + '</span></div>' +
      (T.somOk ? '' : '<button type="button" class="tp-som" data-tp="som">🔇 Toque aqui para ligar o som do aviso</button>') +
      (function () {
        var corpo = T.aReceber.map(cartaoDinheiro).join('') + T.pendentes.map(cartaoPago).join('') + blocoAlertas() + (staffNaAba() ? '' : blocoCaixa(true));
        return T.aberto && corpo ? '<div class="tp-flut-lista">' + corpo + '</div>' : '';
      })();
  }
  function blocoAlertas() {
    var l = T.alertas || [];
    if (!l.length) return '';
    var soma = function (k) { return l.reduce(function (a, x) { return a + (x[k] || 0); }, 0); };
    return '<div class="tp-alertas"><button type="button" class="tp-alertas-cab" data-tp="alertas">🏷️ Hoje no balcão: ' +
      [soma('desconto') ? 'descontos − ' + brl(soma('desconto')) : '', soma('acrescimo') ? 'acréscimos + ' + brl(soma('acrescimo')) : ''].filter(Boolean).join(' · ') +
      ' <span>' + (T.alertasAbertos ? '▾' : '▸') + '</span></button>' +
      (T.alertasAbertos ? '<ul>' + l.map(function (x) {
        return '<li><span><b>' + esc(x.codigo || '') + '</b> · ' + esc(NOME_LOJA[x.loja] || x.loja || '') + ' · ' + hora(x.em) + ' · ' + esc(x.por || '—') + '</span>' +
          (x.desconto ? '<span class="tp-dif-v menos">− ' + brl(x.desconto) + (x.desconto_autorizado_por ? ' 🔐 ' + esc(x.desconto_autorizado_por) : '') + (x.desconto_motivo ? ' · ' + esc(x.desconto_motivo) : '') + '</span>' : '') +
          (x.acrescimo ? '<span class="tp-dif-v mais">+ ' + brl(x.acrescimo) + (x.acrescimo_motivo ? ' · ' + esc(x.acrescimo_motivo) : '') + '</span>' : '') + '</li>';
      }).join('') + '</ul>' : '') + '</div>';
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
    // todo desconto e acréscimo do balcão chega aqui para o CEO (plim + aviso)
    T.alertas = j.alertas || [];
    var primeiraA = !T.alertVistos;
    if (primeiraA) T.alertVistos = {};
    var novosA = T.alertas.filter(function (x) { return !T.alertVistos[x.id]; });
    T.alertas.forEach(function (x) { T.alertVistos[x.id] = 1; });
    if (novosA.length && !primeiraA) {
      var n0 = novosA[0];
      plim(1, true);
      aviso((n0.desconto ? '🏷️ ' + (n0.por || 'Alguém') + ' deu desconto de ' + brl(n0.desconto) : '➕ ' + (n0.acrescimo_por || n0.por || 'Alguém') + ' lançou acréscimo de ' + brl(n0.acrescimo)) +
        ' (' + (NOME_LOJA[n0.loja] || n0.loja || '') + ', pedido ' + (n0.codigo || '') + ')' + (novosA.length > 1 ? ' e mais ' + (novosA.length - 1) : ''));
    }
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
          if (c.status === 'aguardando') s = c.forma === 'dinheiro' ? ['A receber no balcão', 'warning'] : c.travado ? ['Falta receber ' + brl(c.falta || 0), 'warning'] : ['Na maquininha', 'warning'];
          return '<tr><td><b>' + esc(c.codigo) + '</b></td><td>' + hora(c.criado_em) + '</td><td>' + esc(formaP(c)) + '</td><td>' + brl(c.total) + '</td>' +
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
    return '<section class="panel stack"><div class="tp-rel-cab"><h3>🧾 Relatório dos caixas · ' + esc(mesNome(T.mes)) + '</h3><label class="field tp-mes">Loja<select id="tpRelLoja">' + [['', 'K10 e K11'], ['k10', 'K10'], ['k11', 'K11']].map(function (o) { return '<option value="' + o[0] + '"' + (T.relLoja === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" class="button small dark" data-tp="rel-excel"' + (l.length ? '' : ' disabled') + '>⬇️ Excel</button></div>' +
      (T.relErro ? '<div class="notice">⚠️ ' + esc(T.relErro) + '</div>' : '') +
      (T.relCarregando && !T.rel ? '<p class="muted">Carregando…</p>' : !l.length ? '<p class="muted tiny">Nenhum caixa neste mês.</p>' :
        '<div class="kpi-grid tp-kpis"><div class="kpi"><small>Caixas no mês</small><b>' + l.length + '</b></div><div class="kpi"><small>Vendido nos caixas</small><b>' + brl(soma.total) + '</b></div>' +
        '<div class="kpi"><small>Diferença no dinheiro</small><b class="tp-dif-v ' + (soma.dif === 0 ? 'zero' : soma.dif > 0 ? 'mais' : 'menos') + '">' + (soma.dif > 0 ? '+' : '') + brl(soma.dif) + '</b></div></div>' +
        '<div class="table-wrap"><table class="data-table tp-rel"><tr><th>Caixa</th><th>Abertura</th><th>Fechamento</th><th>Pix</th><th>Débito</th><th>Crédito</th><th>Dinheiro</th><th>Total</th><th>Troco inicial</th><th>Devia ter</th><th>Contado</th><th>Diferença</th><th></th></tr>' +
        l.map(function (cx) {
          var r = cx.resumo || {}, f = r.formas || {}, aberto = !cx.fechado_em, naGaveta = r.conferencia === 'na_gaveta';
          // gaveta da loja (03/12/2026): quem fechou antes não conta; o último conta a gaveta de todos
          var devia = brl(r.esperado_dinheiro) + (r.gaveta_caixas && r.gaveta_caixas.length > 1 ? '<br><small class="muted">gaveta: ' + esc(r.gaveta_caixas.map(function (x) { return x.nome; }).join(' + ')) + '</small>' : '');
          var contadoTd = aberto ? '—' : naGaveta ? '<small class="muted">ficou na gaveta</small>' : brl(r.contado);
          var difTd = naGaveta && !aberto ? '<small class="muted">' + (r.gaveta_contada_por ? 'contada por ' + esc(r.gaveta_contada_por) + (r.gaveta_conferencia ? ' (' + esc(r.gaveta_conferencia) + ')' : '') : 'falta contar a gaveta') + '</small>' : dif(r.diferenca || 0, aberto);
          var linha = '<tr><td><b>' + esc(NOME_LOJA[cx.loja] || 'K10') + '</b><br><small class="muted">' + esc(quemCaixa(cx)) + '</small></td><td>' + dataHora(cx.aberto_em) + '<br><small class="muted">' + esc(cx.aberto_por || '') + '</small></td><td>' + (aberto ? '<span class="pill warning">Aberto</span>' : dataHora(cx.fechado_em) + '<br><small class="muted">' + esc(cx.fechado_por || '') + '</small>') + '</td>' +
            ['pix', 'debito', 'credito', 'dinheiro'].map(function (k) { return '<td>' + brl((f[k] || {}).total || 0) + '</td>'; }).join('') +
            '<td><b>' + brl(r.total) + '</b></td><td>' + brl(r.troco_inicial) + '</td><td>' + devia + '</td><td>' + contadoTd + '</td><td>' + difTd + '</td>' +
            '<td><button type="button" class="link-btn" data-tp="vendas" data-id="' + esc(cx.id) + '">' + (T.abertos[cx.id] ? 'ocultar' : 'vendas') + '</button></td></tr>';
          if (cx.observacao) linha += '<tr class="tp-obs"><td colspan="13">📝 ' + esc(cx.observacao) + '</td></tr>';
          if (T.abertos[cx.id]) {
            var v = T.vendas[cx.id];
            linha += '<tr class="tp-vendas"><td colspan="13">' + (!v ? 'Carregando…' : !v.length ? 'Nenhuma venda.' : '<table class="data-table"><tr><th>Pedido</th><th>Hora</th><th>Pagamento</th><th>Itens</th><th>Total</th><th>Situação</th><th>Recebeu / entregou</th></tr>' + v.map(function (c) {
              var s = SIT[c.status] || [c.status, 'warning'];
              return '<tr><td><b>' + esc(c.codigo) + '</b></td><td>' + hora(c.criado_em) + '</td><td>' + esc(formaP(c)) + '</td><td>' + esc((c.itens || []).map(function (i) { return i.q + '× ' + i.nome; }).join(', ')) + '</td><td>' + brl(c.total) + '</td><td><span class="pill ' + s[1] + '">' + esc(s[0]) + '</span></td><td>' + esc(c.recebido_por || c.entregue_por || '—') + '</td></tr>';
            }).join('') + '</table>') + '</td></tr>';
          }
          return linha;
        }).join('') + '</table></div>') + '</section>';
  }
  async function carregarRelatorio() {
    T.relCarregando = true; T.relErro = ''; var mes = T.mes;
    try { T.rel = await api('caixa_relatorio', { mes: mes, loja: T.relLoja || undefined }); T.relMes = mes; } catch (e) { T.relErro = e.message; T.relMes = mes; }
    T.relCarregando = false; redesenhar();
  }
  async function excelRelatorio() {
    var l = (T.rel && T.rel.caixas) || [];
    if (!l.length) throw new Error('Nenhum caixa para exportar.');
    var cab = ['Loja', 'Caixa de', 'Abertura', 'Aberto por', 'Fechamento', 'Fechado por', 'Pix', 'Débito', 'Crédito', 'Dinheiro', 'Total vendido', 'Vendas', 'Troco inicial', 'Devia ter em dinheiro', 'Contado', 'Diferença', 'Observação'];
    var rows = [cab.map(function (t) { return H(t); })].concat(l.slice().reverse().map(function (cx) {
      var r = cx.resumo || {}, f = r.formas || {};
      return [NOME_LOJA[cx.loja] || 'K10', quemCaixa(cx), dataHora(cx.aberto_em), cx.aberto_por || '', cx.fechado_em ? dataHora(cx.fechado_em) : 'aberto', cx.fechado_por || '',
        M((f.pix || {}).total || 0), M((f.debito || {}).total || 0), M((f.credito || {}).total || 0), M((f.dinheiro || {}).total || 0), M(r.total || 0), r.vendas || 0,
        M(r.troco_inicial || 0), M(r.esperado_dinheiro || 0), cx.fechado_em ? (r.conferencia === 'na_gaveta' ? 'ficou na gaveta' : M(r.contado || 0)) : '', cx.fechado_em && r.conferencia !== 'na_gaveta' ? M(r.diferenca || 0) : '', cx.observacao || ''];
    }));
    await buildXlsx([{ name: 'Caixas do totem', rows: rows, freeze: 1, widths: [8, 22, 15, 16, 15, 16, 11, 11, 11, 11, 13, 8, 12, 16, 11, 11, 40] }], 'K10-caixas-' + T.mes + (T.relLoja ? '-' + T.relLoja : '') + '.xlsx');
  }
  var MAQ_NOME = { k10: 'Point Pro 3 · K10', k11: 'Maquininha · K11' };
  function maqInfo(loja) {
    var c = T.cfg || {}, o = c.opcoes || {};
    if (T.maqs && T.maqs[loja]) return T.maqs[loja];
    return loja === 'k11' ? { terminal_id: o.k11_terminal_id || null, terminal_nome: o.k11_terminal_nome || null, conta: '', token_ok: false }
      : { terminal_id: c.terminal_id || null, terminal_nome: c.terminal_nome || null, conta: T.conta, token_ok: T.tokenOk };
  }
  function blocoMaq(loja) {
    var m = maqInfo(loja), k11 = loja === 'k11', nomeL = k11 ? 'K11' : 'K10';
    var atual = m.terminal_id ? '<p>Maquininha da ' + nomeL + ': <b>' + esc(m.terminal_nome || m.terminal_id) + '</b><br><small class="muted"><code>' + esc(m.terminal_id) + '</code></small></p>' :
      '<p class="tp-alerta">⚠️ Nenhuma maquininha escolhida para a ' + nomeL + '. ' + (k11 ? 'Até escolher, a K11 cobra só em dinheiro, no fiado ou com "já cobrei em outra maquininha".' : 'Até escolher, o totem só aceita dinheiro.') + '</p>';
    var falta = m.token_ok ? '' : k11 ? ' <b class="tp-alerta">Falta o Access Token da conta da K11: crie o secret <code>MP_K11_ACCESS_TOKEN</code> no Supabase (Edge Functions › Secrets).</b>'
      : ' <b class="tp-alerta">Falta o Access Token nos secrets do Supabase.</b>';
    var lista = '', terms = T.terms[loja];
    if (terms) {
      lista = terms.length ? '<div class="tp-terms">' + terms.map(function (t) {
        var usando = m.terminal_id === t.id, pdv = /pdv/i.test(t.modo);
        return '<div class="tp-term' + (usando ? ' on' : '') + '"><div><b>' + esc(t.id) + '</b><small>Modo: ' + (pdv ? '✅ PDV (integrado)' : '⚠️ ' + esc(t.modo || 'não informado') + ' — precisa ligar o PDV') + '</small></div>' +
          '<div class="form-actions">' + (pdv ? '<button type="button" class="button small dark" data-tp="normal" data-loja="' + loja + '" data-id="' + esc(t.id) + '">Voltar ao modo normal</button>' : '<button type="button" class="button small dark" data-tp="pdv" data-loja="' + loja + '" data-id="' + esc(t.id) + '">Ligar modo PDV</button>') +
          (usando ? '<span class="pill ok">Em uso na ' + nomeL + '</span>' : '<button type="button" class="button small" data-tp="usar" data-loja="' + loja + '" data-id="' + esc(t.id) + '">Usar na ' + nomeL + '</button>') + '</div></div>';
      }).join('') + '</div>' : '<p class="tp-alerta">Nenhuma maquininha encontrada nesta conta do Mercado Pago. Vincule a maquininha no app do Mercado Pago ' + (k11 ? 'da conta da K11 ' : '') + '(Seu negócio › Maquininhas) e busque de novo.</p>';
    }
    return '<div class="stack"><h4>' + (k11 ? '🍺 K11 · balcão do bar' : '🏪 K10 · totem e balcão') + '</h4>' + atual +
      '<p class="tiny muted">Conta do Mercado Pago: <b>' + esc(m.conta || '—') + '</b>.' + falta + '</p>' +
      '<div class="form-actions"><button type="button" class="button small" data-tp="buscar" data-loja="' + loja + '"' + (T.busc[loja] || !m.token_ok ? ' disabled' : '') + '>' + (T.busc[loja] ? 'Buscando…' : '🔎 Buscar maquininhas da conta da ' + nomeL) + '</button></div>' + lista + '</div>';
  }
  function secMaquininha() {
    return '<section class="panel stack"><h3>💳 Maquininhas · K10 e K11</h3>' +
      '<p class="tiny muted">Cada loja cobra na maquininha dela, na conta do Mercado Pago dela. A da K10 também atende o totem.</p>' +
      '<div class="tp-duas">' + blocoMaq('k10') + blocoMaq('k11') + '</div>' +
      '<p class="tiny muted">Depois de ligar o modo PDV, desligue e ligue a maquininha. No modo PDV ela recebe as cobranças do autoatendimento.</p></section>';
  }
  function secOpcoes() {
    var o = (T.cfg && T.cfg.opcoes) || {};
    var ina = [30, 45, 60, 90, 120, 180];
    return '<section class="panel stack"><h3>⚙️ Opções do autoatendimento</h3><form id="tpOpcoes" class="stack">' +
      '<label class="field">Desconto que o funcionário dá sozinho (acima disso, só com a sua senha)<span class="tp-pct"><input name="desc_max" type="number" min="0" max="100" step="0.5" value="' + esc(o.desconto_max_pct != null ? o.desconto_max_pct : 10) + '"> %</span></label>' +
      '<label class="field">Voltar para os anúncios depois de parado por<select name="inatividade">' + ina.map(function (s) { return '<option value="' + s + '"' + (Number(o.inatividade_s || 60) === s ? ' selected' : '') + '>' + s + ' segundos</option>'; }).join('') + '</select></label>' +
      '<div class="form-grid"><label class="field">Funcionários com o caixa aberto ao mesmo tempo, em cada loja (o CEO não conta)<input name="caixas" type="number" min="1" max="10" step="1" value="' + esc(o.caixas_por_loja || 2) + '"></label>' +
      '<label class="field">Limite de fiado que o funcionário libera no cadastro (R$)<input name="lim_func" inputmode="decimal" value="' + esc(((o.fiado_limite_func != null ? o.fiado_limite_func : 5000) / 100).toFixed(2).replace('.', ',')) + '"></label></div>' +
      '<p class="tiny muted"><b>Chave Pix da cobrança do fiado</b> (vai na mensagem do WhatsApp):</p>' +
      '<div class="form-grid"><label class="field">Tipo<select name="pix_tipo">' + ['CPF', 'CNPJ', 'Telefone', 'E-mail', 'Chave aleatória'].map(function (t) { return '<option' + ((o.pix_tipo || 'CPF') === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">Chave<input name="pix_chave" maxlength="80" value="' + esc(o.pix_chave || '') + '" placeholder="vazio = mensagem sem Pix"></label>' +
      '<label class="field">Nome de quem recebe<input name="pix_nome" maxlength="60" value="' + esc(o.pix_nome || '') + '"></label></div>' +
      '<label class="check-row"><input type="checkbox" name="todos"' + (o.mostrar_todos !== false ? ' checked' : '') + '> <span><b>Todas as mercadorias</b> no totem (inclusive tabacaria e produto desativado no site), sem conferir o estoque. Use quando a equipe passa as vendas.</span></label>' +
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
  /* ======================= PAINEL DO CEO (K10 e K11) ======================= */
  var PAGINA_AUTO = PAGINA_TOTEM;
  var NOME_LOJA = { k10: 'K10', k11: 'K11', ambas: 'K10 e K11' };
  var PAPEL = { admin: 'CEO', driver: 'Motorista K10', gerente: 'Gerente K11', totem: 'Tablet do totem', caixa: 'Funcionário' };
  Object.assign(T, { pn: null, pnMes: '', pnCarregando: false, pnErro: '', relLoja: '', eq: null, eqCarregando: false, eqErro: '', eqEdita: null,
    fc: null, fcBusca: '', fcCarregando: false, fcErro: '', fcExt: {}, fcAc: {}, cxFechar: {}, secAberta: { painel: true } });
  FORMA.fiado = '📒 Fiado';
  SIT.pago = ['Pago', 'ok'];
  function mesNome(m) { try { var p = m.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, 15)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return m; } }
  function urlAuto() { return location.origin + location.pathname.replace(/[^/]*$/, '') + PAGINA_AUTO; }
  function diaBr(d) { var p = String(d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function msgCobrancaPortal(c) {
    var o = (T.cfg && T.cfg.opcoes) || {}, nome = String(c.nome || '').trim().split(/\s+/)[0] || '', px = c.acordo && c.acordo.proxima;
    var l = ['Olá, ' + nome + '! Aqui é da K10.', '', 'O seu saldo no fiado está em *' + brl(c.saldo) + '*.'];
    if (px) l.push('Parcela ' + px.n + ' de ' + c.acordo.total_parcelas + ': *' + brl(px.falta) + '*, ' + (px.vencida ? 'venceu em ' : 'vence em ') + diaBr(px.vencimento) + '.');
    if (o.pix_chave) { l.push('', 'Para pagar no Pix:', 'Chave' + (o.pix_tipo ? ' (' + o.pix_tipo + ')' : '') + ': ' + o.pix_chave); if (o.pix_nome) l.push('Nome: ' + o.pix_nome); l.push('Depois é só mandar o comprovante por aqui.'); }
    l.push('', 'Obrigado!');
    return l.join('\n').replace(/\u00a0/g, ' ');
  }
  function telFmt(t) { var d = String(t || ''); return d.length === 11 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d.length === 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6) : d; }
  function quemCaixa(cx) { return cx.tipo === 'totem' ? 'Totem (autoatendimento)' : (cx.operador || cx.aberto_por || '—'); }

  async function carregarPainel() {
    T.pnCarregando = true; T.pnErro = ''; var mes = T.mes;
    try { T.pn = await api('painel', { mes: mes }); T.pnMes = mes; } catch (e) { T.pnErro = e.message; T.pnMes = mes; }
    T.pnCarregando = false; redesenhar();
  }
  async function carregarEquipe() {
    T.eqCarregando = true; T.eqErro = '';
    try { var j = await api('equipe_lista'); T.eq = j.equipe || []; } catch (e) { T.eqErro = e.message; T.eq = T.eq || []; }
    T.eqCarregando = false; redesenhar();
  }
  var fcT = 0;
  function carregarFiado(espera) {
    clearTimeout(fcT);
    fcT = setTimeout(async function () {
      T.fcCarregando = true;
      try { var j = await api('fiado_clientes', { busca: T.fcBusca }); T.fc = j.clientes || []; T.fcErro = ''; } catch (e) { T.fcErro = e.message; T.fc = T.fc || []; }
      T.fcCarregando = false;
      var el = document.getElementById('tpFiadoLista'); if (el) el.innerHTML = tabelaFiado(); else redesenhar();
      var k = document.getElementById('tpFiadoKpis'); if (k && !T.fcBusca && T.fc) k.innerHTML = kpisFiado(resumoFiado(T.fc));
    }, espera || 0);
  }

  function linhaResumo(rot, fn, tot) {
    var P = T.pn, H = P.hoje_lojas, M = P.lojas;
    return '<tr' + (tot ? ' class="tp-tot-l"' : '') + '><td>' + rot + '</td><td>' + fn(H.k10) + '</td><td>' + fn(H.k11) + '</td><td>' + fn(M.k10) + '</td><td>' + fn(M.k11) + '</td><td><b>' + fn(somaLojas(M)) + '</b></td></tr>';
  }
  function somaLojas(o) {
    var s = { vendas: 0, total: 0, descontos: 0, acrescimos: 0, fiado_vendido: 0, fiado_recebido: 0, totem: 0, balcao: 0, formas: {} };
    ['k10', 'k11'].forEach(function (l) {
      var x = o[l] || {};
      ['vendas', 'total', 'descontos', 'acrescimos', 'fiado_vendido', 'fiado_recebido', 'totem', 'balcao'].forEach(function (k) { s[k] += x[k] || 0; });
      Object.keys(x.formas || {}).forEach(function (f) { s.formas[f] = s.formas[f] || { qtd: 0, total: 0 }; s.formas[f].qtd += x.formas[f].qtd; s.formas[f].total += x.formas[f].total; });
    });
    s.ticket = s.vendas ? Math.round(s.total / s.vendas) : 0;
    return s;
  }
  function secPainel() {
    if (T.pnMes !== T.mes && !T.pnCarregando) carregarPainel();
    var P = T.pn;
    var h = '<section class="panel stack tp-painel"><div class="tp-rel-cab"><h3>📊 Painel do CEO · K10 e K11</h3><label class="field tp-mes">Mês<input type="month" id="tpMes" value="' + esc(T.mes) + '"></label>' +
      '<button type="button" class="button small" data-tp="pn-atualizar"' + (T.pnCarregando ? ' disabled' : '') + '>🔄 Atualizar</button></div>' +
      '<p class="tiny muted">Funcionários vendem pelo autoatendimento com o próprio usuário: <b><code>' + esc(urlAuto()) + '</code></b> (computador, celular ou tablet). Cada um tem o seu caixa na sua loja.</p>';
    if (T.pnErro) h += '<div class="notice">⚠️ ' + esc(T.pnErro) + '</div>';
    if (!P) return h + '<p class="muted">Carregando…</p></section>';
    var tot = somaLojas(P.lojas), hoje = somaLojas(P.hoje_lojas);
    h += '<div class="kpi-grid tp-kpis4"><div class="kpi"><small>Vendido hoje (K10 + K11)</small><b>' + brl(hoje.total) + '</b></div>' +
      '<div class="kpi"><small>Vendido em ' + esc(mesNome(P.mes)) + '</small><b>' + brl(tot.total) + '</b></div>' +
      '<div class="kpi"><small>Fiado em aberto (a receber)</small><b>' + brl(P.fiado.em_aberto) + '</b></div>' +
      '<div class="kpi"><small>Caixas abertos agora</small><b>' + P.caixas_abertos.length + '</b></div></div>';
    var f = function (k) { return function (x) { return brl(((x.formas || {})[k] || {}).total || 0); }; };
    h += '<div class="table-wrap"><table class="data-table tp-resumo-t"><tr><th></th><th>K10 hoje</th><th>K11 hoje</th><th>K10 no mês</th><th>K11 no mês</th><th>Total no mês</th></tr>' +
      linhaResumo('<b>Vendido</b>', function (x) { return brl(x.total); }, true) +
      linhaResumo('Vendas', function (x) { return String(x.vendas || 0); }) +
      linhaResumo('Ticket médio', function (x) { return brl(x.ticket || 0); }) +
      linhaResumo('⚡ Pix', f('pix')) + linhaResumo('💳 Débito', f('debito')) + linhaResumo('💳 Crédito', f('credito')) + linhaResumo('💵 Dinheiro', f('dinheiro')) +
      linhaResumo('📒 Fiado vendido', function (x) { return brl(x.fiado_vendido || 0); }) +
      linhaResumo('📒 Fiado recebido', function (x) { return brl(x.fiado_recebido || 0); }) +
      linhaResumo('🏷️ Descontos dados', function (x) { return x.descontos ? '− ' + brl(x.descontos) : brl(0); }) +
      linhaResumo('➕ Acréscimos', function (x) { return x.acrescimos ? '+ ' + brl(x.acrescimos) : brl(0); }) +
      linhaResumo('🖥️ No totem', function (x) { return brl(x.totem || 0); }) +
      linhaResumo('🧑‍💼 No balcão', function (x) { return brl(x.balcao || 0); }) + '</table></div>';
    // caixas abertos
    h += '<h3>💰 Caixas abertos agora</h3>' + (!P.caixas_abertos.length ? '<p class="muted tiny">Nenhum caixa aberto.</p>' :
      '<div class="table-wrap"><table class="data-table"><tr><th>Loja</th><th>Caixa de</th><th>Aberto</th><th>Vendas</th><th>Vendido</th><th>Deve ter em dinheiro</th><th></th></tr>' +
      P.caixas_abertos.map(function (cx) {
        var r = cx.resumo || {}, abre = T.cxFechar[cx.id];
        var linha = '<tr><td><b>' + esc(NOME_LOJA[cx.loja] || cx.loja) + '</b></td><td>' + esc(quemCaixa(cx)) + '</td><td>' + dataHora(cx.aberto_em) + '<br><small class="muted">' + esc(ha(cx.aberto_em)) + '</small></td><td>' + (r.vendas || 0) + '</td><td>' + brl(r.total || 0) + '</td><td>' + brl(r.esperado_dinheiro || 0) + '</td>' +
          '<td><button type="button" class="link-btn" data-tp="cx-ceo" data-id="' + esc(cx.id) + '">' + (abre ? 'cancelar' : 'Fechar') + '</button></td></tr>';
        if (abre) {
          linha += '<tr class="tp-vendas"><td colspan="7"><form class="tp-inline" data-tpform="cx-ceo" data-id="' + esc(cx.id) + '" autocomplete="off"><span class="tiny">Fechar o caixa de <b>' + esc(quemCaixa(cx)) + '</b> (' + esc(NOME_LOJA[cx.loja] || '') + '). Conte o dinheiro da gaveta:</span>' +
            '<label class="field">Dinheiro contado<input name="contado" inputmode="decimal" placeholder="R$ 0,00" required></label>' +
            '<label class="field">Observação<input name="obs" maxlength="300" placeholder="opcional"></label>' +
            '<label class="field">Sua senha de CEO<input name="senha" type="password" autocomplete="current-password" required></label>' +
            '<button class="button small dark" type="submit">Fechar caixa</button></form></td></tr>';
        }
        return linha;
      }).join('') + '</table></div>');
    // por funcionário
    h += '<h3>🧑‍💼 Vendas por funcionário em ' + esc(mesNome(P.mes)) + '</h3>' + (!P.pessoas.length ? '<p class="muted tiny">Nenhuma venda no mês.</p>' :
      '<div class="table-wrap"><table class="data-table"><tr><th>Loja</th><th>Quem</th><th>Vendas</th><th>Vendido</th><th>Descontos</th><th>Acréscimos</th><th>No fiado</th></tr>' +
      P.pessoas.map(function (x) {
        return '<tr><td>' + esc(NOME_LOJA[x.loja] || x.loja) + '</td><td><b>' + esc(x.nome) + '</b></td><td>' + x.vendas + '</td><td>' + brl(x.total) + '</td><td>' + (x.descontos ? '<span class="tp-dif-v menos">− ' + brl(x.descontos) + '</span>' : '—') + '</td>' +
          '<td>' + (x.acrescimos ? '<span class="tp-dif-v mais">+ ' + brl(x.acrescimos) + '</span>' : '—') + '</td><td>' + (x.fiado ? brl(x.fiado) : '—') + '</td></tr>';
      }).join('') + '</table></div>');
    // descontos
    h += '<h3>🏷️ Descontos dados em ' + esc(mesNome(P.mes)) + '</h3>' + (!P.descontos.length ? '<p class="muted tiny">Nenhum desconto no mês.</p>' :
      '<div class="table-wrap"><table class="data-table"><tr><th>Quando</th><th>Pedido</th><th>Loja</th><th>Quem deu</th><th>Venda</th><th>Desconto</th><th>Autorizado por</th><th>Motivo</th></tr>' +
      P.descontos.map(function (d) {
        var pct = d.subtotal ? Math.round(d.desconto / d.subtotal * 1000) / 10 : 0;
        return '<tr><td>' + dataHora(d.em) + '</td><td><b>' + esc(d.codigo) + '</b></td><td>' + esc(NOME_LOJA[d.loja] || d.loja) + '</td><td>' + esc(d.por || '—') + '</td><td>' + brl(d.subtotal) + '</td>' +
          '<td><b class="tp-dif-v menos">− ' + brl(d.desconto) + '</b> <small class="muted">(' + String(pct).replace('.', ',') + '%)</small></td><td>' + (d.autorizado_por ? '🔐 ' + esc(d.autorizado_por) : '<span class="muted">dentro do limite</span>') + '</td><td>' + esc(d.motivo || '—') + '</td></tr>';
      }).join('') + '</table></div>');
    // acréscimos
    var ac = P.acrescimos || [];
    h += '<h3>➕ Acréscimos lançados em ' + esc(mesNome(P.mes)) + '</h3>' + (!ac.length ? '<p class="muted tiny">Nenhum acréscimo no mês.</p>' :
      '<div class="table-wrap"><table class="data-table"><tr><th>Quando</th><th>Pedido</th><th>Loja</th><th>Quem lançou</th><th>Venda</th><th>Acréscimo</th><th>Pagamento</th><th>Motivo</th></tr>' +
      ac.map(function (d) {
        return '<tr><td>' + dataHora(d.em) + '</td><td><b>' + esc(d.codigo) + '</b></td><td>' + esc(NOME_LOJA[d.loja] || d.loja) + '</td><td>🔐 ' + esc(d.por || '—') + '</td><td>' + brl(d.subtotal) + '</td>' +
          '<td><b class="tp-dif-v mais">+ ' + brl(d.acrescimo) + '</b></td><td>' + esc(FORMA[d.forma] || d.forma || '') + '</td><td>' + esc(d.motivo || '—') + '</td></tr>';
      }).join('') + '</table></div>');
    // comandas abertas
    h += '<h3>🍽️ Comandas abertas</h3>' + (!P.comandas.length ? '<p class="muted tiny">Nenhuma comanda aberta.</p>' :
      '<div class="tp-pend">' + P.comandas.map(function (c) {
        return '<div class="tp-com"><b>' + esc(c.nome) + '</b><small>' + esc(NOME_LOJA[c.loja] || c.loja) + ' · ' + c.itens + ' itens · aberta ' + esc(ha(c.aberta_em)) + (c.aberta_por ? ' por ' + esc(c.aberta_por) : '') + '</small></div>';
      }).join('') + '</div>');
    return h + '</section>';
  }

  /* ---------- funcionários ---------- */
  function secEquipe() {
    if (!T.eq && !T.eqCarregando && !T.eqErro) carregarEquipe();
    var e = T.eqEdita || {};
    var l = (T.eq || []).filter(function (x) { return x.papel !== 'admin'; });
    return '<section class="panel stack"><h3>👥 Funcionários · K10 e K11</h3>' +
      '<p class="tiny muted">Cada funcionário entra no autoatendimento (<code>' + esc(urlAuto()) + '</code>) com o usuário e a senha dele e vende só na loja dele, no caixa dele.</p>' +
      (T.eqErro ? '<div class="notice">⚠️ ' + esc(T.eqErro) + '</div>' : '') +
      (!T.eq ? '<p class="muted">Carregando…</p>' : !l.length ? '<p class="muted tiny">Nenhum funcionário ainda.</p>' :
        '<div class="table-wrap"><table class="data-table"><tr><th>Nome</th><th>Usuário</th><th>Função</th><th>Loja</th><th>Situação</th><th></th></tr>' + l.map(function (x) {
          return '<tr><td><b>' + esc(x.nome || x.login) + '</b></td><td><code>' + esc(x.login || '') + '</code></td><td>' + esc(PAPEL[x.papel] || x.papel) + '</td><td>' + esc(NOME_LOJA[x.loja] || x.loja || '—') + '</td>' +
            '<td>' + (x.ativo ? '<span class="pill ok">Ativo</span>' : '<span class="pill warning">Desativado</span>') + (x.senha_provisoria ? ' <span class="pill warning" title="No próximo acesso ele cria a senha dele">senha provisória</span>' : '') + '</td><td class="tp-acoes-t">' +
            (x.papel !== 'totem' ? '<button type="button" class="link-btn" data-tp="eq-editar" data-id="' + esc(x.email) + '">editar</button> ' : '') +
            '<button type="button" class="link-btn" data-tp="eq-ativo" data-id="' + esc(x.email) + '" data-v="' + (x.ativo ? 0 : 1) + '">' + (x.ativo ? 'desativar' : 'reativar') + '</button></td></tr>';
        }).join('') + '</table></div>') +
      '<h3>' + (e.login ? '✏️ Editar ' + esc(e.nome || e.login) : '➕ Novo funcionário') + '</h3>' +
      '<form class="stack" data-tpform="func" autocomplete="off"><div class="form-grid">' +
      '<label class="field">Usuário (para entrar)<input name="login" value="' + esc(e.login || '') + '" placeholder="ex.: kaleb" autocapitalize="none" spellcheck="false" required' + (e.login ? ' readonly' : '') + '></label>' +
      '<label class="field">Nome<input name="nome" value="' + esc(e.nome || '') + '" placeholder="Nome do funcionário" required></label>' +
      '<label class="field">Loja<select name="loja">' + [['k10', 'K10 (matriz)'], ['k11', 'K11 (bar)'], ['ambas', 'As duas lojas']].map(function (o) { return '<option value="' + o[0] + '"' + ((e.loja || 'k11') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="field">' + (e.login ? 'Nova senha (vazio = não muda)' : 'Senha (mínimo 8 caracteres)') + '<input name="senha" type="password" autocomplete="new-password" minlength="8"' + (e.login ? '' : ' required') + '></label></div>' +
      '<p class="tiny muted">A senha que você cria aqui é <b>provisória</b>: no primeiro acesso o funcionário é obrigado a criar uma senha só dele. Funcionário de "As duas lojas" escolhe a loja toda vez que entra. Até ' + esc(String(((T.cfg && T.cfg.opcoes) || {}).caixas_por_loja || 2)) + ' funcionários com o caixa aberto ao mesmo tempo em cada loja (muda em Opções).</p>' +
      '<div class="form-actions"><button class="button small" type="submit">' + (e.login ? 'Salvar' : 'Criar funcionário') + '</button>' + (e.login ? '<button type="button" class="button small dark" data-tp="eq-novo">Cancelar edição</button>' : '') + '</div></form></section>';
  }

  /* ---------- fiado ---------- */
  function tabelaFiado() {
    var l = T.fc;
    if (T.fcErro) return '<div class="notice">⚠️ ' + esc(T.fcErro) + '</div>';
    if (!l) return '<p class="muted">Carregando…</p>';
    if (!l.length) return '<p class="muted tiny">Nenhum cliente encontrado.</p>';
    return '<div class="table-wrap"><table class="data-table tp-fiado"><tr><th>Cliente</th><th>Deve</th><th>Limite</th><th>Disponível</th><th>Situação</th><th>Liberar limite</th><th></th></tr>' + l.map(function (c) {
      var sit = c.situacao === 'bloqueado' ? '<span class="pill bad">Bloqueado</span>' : c.situacao === 'aguardando' ? '<span class="pill warning">Aguardando você</span>' : c.saldo > c.limite ? '<span class="pill bad">Acima do limite</span>' : '<span class="pill ok">Liberado</span>';
      var px = c.acordo && c.acordo.proxima;
      if (px) sit += '<br><span class="pill ' + (px.vencida ? 'bad' : 'warning') + '">📅 ' + px.n + '/' + c.acordo.total_parcelas + (px.vencida ? ' vencida ' : ' vence ') + esc(diaBr(px.vencimento)) + ' · ' + brl(px.falta) + '</span>';
      if (c.cobrado_em) sit += '<br><small class="muted">cobrado ' + esc(dataHora(c.cobrado_em)) + (c.cobrado_por ? ' por ' + esc(c.cobrado_por) : '') + '</small>';
      var ext = T.fcExt[c.id];
      var linha = '<tr><td><b>' + esc(c.nome) + '</b><br><small class="muted">' + esc(telFmt(c.telefone)) + (c.obs ? ' · ' + esc(c.obs) : '') + (c.criado_por ? ' · cadastrado por ' + esc(c.criado_por) : '') + '</small></td>' +
        '<td><b>' + brl(c.saldo) + '</b></td><td>' + (c.limite ? brl(c.limite) : '—') + '</td><td>' + brl(c.disponivel) + '</td><td>' + sit + '</td>' +
        '<td><form class="tp-inline tp-lim" data-tpform="fiado-lim" data-id="' + esc(c.id) + '" autocomplete="off"><input name="limite" inputmode="decimal" placeholder="' + (c.limite ? (c.limite / 100).toFixed(2).replace('.', ',') : 'R$ 0,00') + '" aria-label="Limite em reais"><button class="button small" type="submit">Salvar</button></form></td>' +
        '<td class="tp-acoes-t"><button type="button" class="link-btn" data-tp="fc-ext" data-id="' + esc(c.id) + '">' + (ext ? 'ocultar' : 'extrato') + '</button> ' +
        (c.saldo > 0 && c.telefone ? '<button type="button" class="link-btn" data-tp="fc-zap" data-id="' + esc(c.id) + '">💬 WhatsApp</button> ' : '') +
        '<button type="button" class="link-btn" data-tp="fc-bloq" data-id="' + esc(c.id) + '" data-v="' + (c.bloqueado ? 0 : 1) + '">' + (c.bloqueado ? 'desbloquear' : 'bloquear') + '</button></td></tr>';
      if (ext) {
        var acd = T.fcAc[c.id];
        linha += '<tr class="tp-vendas"><td colspan="7">' + (acd && !acd.concluido ? '<p class="tiny"><b>📅 Combinado: ' + brl(acd.valor) + ' em ' + acd.total_parcelas + 'x</b> (por ' + esc(acd.criado_por || '—') + ') · ' +
          acd.parcelas.map(function (x) { return x.n + 'ª ' + esc(diaBr(x.vencimento)) + ' ' + brl(x.valor) + ' ' + (x.situacao === 'paga' ? '✅' : x.vencida ? '⚠️ vencida' : x.situacao === 'parcial' ? '(falta ' + brl(x.falta) + ')' : ''); }).join(' · ') + '</p>' : '') +
          (ext === 'carregando' ? 'Carregando…' : !ext.length ? 'Sem movimentos.' : '<table class="data-table"><tr><th>Quando</th><th>Movimento</th><th>Loja</th><th>Quem</th><th>Valor</th></tr>' + ext.map(function (m) {
          return '<tr><td>' + dataHora(m.em) + '</td><td>' + (m.tipo === 'compra' ? '🛒 Compra ' + esc(m.codigo || '') + (m.itens ? '<br><small class="muted">' + esc(m.itens.map(function (i) { return i.q + '× ' + i.nome; }).join(', ')) + '</small>' : '') : '💵 Pagamento · ' + esc((FORMA[m.forma] || m.forma || '').replace(/^\S+\s/, '')) + (m.pago_em ? '<br><small class="muted">pago em ' + esc(diaBr(m.pago_em)) + (m.senha_conferida ? ' · 🔐 senha conferida' : '') + '</small>' : '')) + '</td>' +
            '<td>' + esc(NOME_LOJA[m.loja] || '—') + '</td><td>' + esc(m.por || '—') + (m.autorizado_por ? '<br><small class="muted">acima do limite, liberado por ' + esc(m.autorizado_por) + '</small>' : '') + '</td><td><b class="tp-dif-v ' + (m.tipo === 'compra' ? 'menos' : 'zero') + '">' + (m.tipo === 'compra' ? '+' : '−') + brl(m.valor) + '</b></td></tr>';
        }).join('') + '</table>') + '</td></tr>';
      }
      return linha;
    }).join('') + '</table></div>';
  }
  function resumoFiado(l) {
    return { clientes: l.length, em_aberto: l.reduce(function (a, c) { return a + Math.max(0, c.saldo); }, 0),
      aguardando: l.filter(function (c) { return c.situacao === 'aguardando'; }).length, acima_do_limite: l.filter(function (c) { return c.saldo > c.limite; }).length };
  }
  function kpisFiado(F) {
    return '<div class="kpi"><small>Clientes</small><b>' + F.clientes + '</b></div><div class="kpi"><small>Em aberto</small><b>' + brl(F.em_aberto) + '</b></div>' +
      '<div class="kpi"><small>Aguardando você</small><b>' + F.aguardando + '</b></div><div class="kpi"><small>Acima do limite</small><b>' + F.acima_do_limite + '</b></div>';
  }
  function secFiado() {
    if (!T.fc && !T.fcCarregando && !T.fcErro) carregarFiado();
    var P = T.pn, F = T.fc && !T.fcBusca ? resumoFiado(T.fc) : P && P.fiado;
    return '<section class="panel stack"><h3>📒 Fiado · limites</h3>' +
      '<p class="tiny muted">Só você muda o limite. O funcionário cadastra o cliente com até <b>' + brl(((T.cfg && T.cfg.opcoes) || {}).fiado_limite_func != null ? T.cfg.opcoes.fiado_limite_func : 5000) + '</b> de limite (em branco, fica <b>aguardando você</b>). Venda acima do limite só passa com a sua senha, na hora. Pagamento só entra com a senha de quem recebeu.</p>' +
      (F ? '<div class="kpi-grid tp-kpis4" id="tpFiadoKpis">' + kpisFiado(F) + '</div>' : '') +
      '<label class="field">Buscar cliente<input id="tpFBusca" value="' + esc(T.fcBusca) + '" placeholder="Nome ou telefone" autocomplete="off"></label>' +
      '<div id="tpFiadoLista">' + tabelaFiado() + '</div>' +
      '<h3>➕ Novo cliente do fiado</h3><form class="stack" data-tpform="fiado-novo" autocomplete="off"><div class="form-grid">' +
      '<label class="field">Nome<input name="nome" maxlength="60" required></label><label class="field">Telefone<input name="telefone" inputmode="tel" placeholder="(65) 99999-0000"></label>' +
      '<label class="field">Limite (R$)<input name="limite" inputmode="decimal" placeholder="Ex.: 100,00"></label><label class="field">Observação<input name="obs" maxlength="200"></label></div>' +
      '<div class="form-actions"><button class="button small" type="submit">Cadastrar cliente</button></div></form></section>';
  }

  function telaTotem() {
    if (!T.cfg && !T.carregandoCfg && !T.erroCfg) carregarCfg();
    return '<div class="tp-aba"><h3 class="dashboard-sub">🖥️ Autoatendimento · K10 e K11</h3>' +
      (T.erroCfg ? '<div class="notice">⚠️ ' + esc(T.erroCfg) + ' <button type="button" class="link-btn" data-tp="recarregar">Tentar de novo</button></div>' : '') +
      (T.msgCfg ? '<div class="notice">' + esc(T.msgCfg) + '</div>' : '') +
      secPainel() +
      '<div class="tp-duas"><section class="panel stack"><h3>💰 Caixa do totem (tablet da K10)</h3><div id="tpCaixaA">' + (T.ok ? blocoCaixa(false) : '<p class="muted">Carregando…</p>') + '</div></section>' +
      '<section class="panel stack"><h3>🔔 Pedidos do totem</h3><div id="tpPedidos">' + secPedidos() + '</div></section></div>' +
      secRelatorio() + secEquipe() + secFiado() +
      (T.cfg ? secMaquininha() + secOpcoes() : T.carregandoCfg ? '<p class="muted">Carregando a configuração…</p>' : '') + secLogin() + '</div>';
  }
  async function carregarCfg() {
    T.carregandoCfg = true; T.erroCfg = '';
    try { var j = await api('config_ver'); T.cfg = j.config; T.conta = j.conta; T.tokenOk = j.token_ok !== false; T.maqs = j.maquininhas || null; }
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
    var botao = '<button data-action="tab" data-id="totem" class="' + (naAba ? 'active' : '') + '">🖥️ Autoatendimento' + (nP ? ' <b class="dot">' + nP + '</b>' : '') + '</button>';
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
    roleLabel = function (r) { return r === 'totem' ? 'Totem K10' : r === 'caixa' ? 'Funcionário (autoatendimento)' : _rl.apply(this, arguments); };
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
      if (a === 'alertas') { T.alertasAbertos = !T.alertasAbertos; desenharFlutuante(); return; }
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
      if (a === 'pn-atualizar') { T.pnMes = ''; T.fc = null; T.eq = null; redesenhar(); return; }
      if (a === 'cx-ceo') { T.cxFechar[id] = !T.cxFechar[id]; redesenhar(); return; }
      if (a === 'eq-editar') { T.eqEdita = (T.eq || []).filter(function (x) { return x.email === id; })[0] || null; redesenhar(); var fe = document.querySelector('[data-tpform="func"]'); if (fe) fe.scrollIntoView({ block: 'center' }); return; }
      if (a === 'eq-novo') { T.eqEdita = null; redesenhar(); return; }
      if (a === 'eq-ativo') { b.disabled = true; await api('funcionario_ativo', { email: id, ativo: b.dataset.v === '1' }); aviso(b.dataset.v === '1' ? '✅ Funcionário reativado.' : 'Funcionário desativado.'); await carregarEquipe(); return; }
      if (a === 'fc-ext') {
        if (T.fcExt[id]) { delete T.fcExt[id]; carregarFiado(); return; }
        T.fcExt[id] = 'carregando'; var el0 = document.getElementById('tpFiadoLista'); if (el0) el0.innerHTML = tabelaFiado();
        var ex = await api('fiado_extrato', { id: id }); T.fcExt[id] = ex.movimentos || []; T.fcAc[id] = ex.acordo || null;
        var el1 = document.getElementById('tpFiadoLista'); if (el1) el1.innerHTML = tabelaFiado(); return;
      }
      if (a === 'fc-zap') {
        var cz = (T.fc || []).filter(function (x) { return x.id === id; })[0];
        if (!cz || !cz.telefone) return;
        var url = 'https://wa.me/55' + String(cz.telefone).replace(/\D/g, '') + '?text=' + encodeURIComponent(msgCobrancaPortal(cz));
        var lk = document.createElement('a'); lk.href = url; lk.target = '_blank'; lk.rel = 'noopener noreferrer'; document.body.appendChild(lk); lk.click(); lk.remove();
        api('fiado_cobrado', { id: id }).then(function () { carregarFiado(); }).catch(function () { });
        return;
      }
      if (a === 'fc-bloq') { b.disabled = true; await api('fiado_limite', { id: id, bloqueado: b.dataset.v === '1' }); aviso(b.dataset.v === '1' ? 'Cliente bloqueado no fiado.' : '✅ Cliente desbloqueado.'); carregarFiado(); T.pnMes = ''; return; }
      if (a === 'recarregar') { T.erroCfg = ''; T.cfg = null; redesenhar(); return; }
      if (a === 'buscar') {
        var lj = b.dataset.loja === 'k11' ? 'k11' : 'k10';
        T.busc[lj] = true; T.msgCfg = ''; redesenhar();
        try { var j = await api('terminais', { loja: lj }); T.terms[lj] = j.terminais || []; if (lj === 'k10') T.conta = j.conta || T.conta; }
        catch (err) { aviso(err.message, true); }
        T.busc[lj] = false; redesenhar(); return;
      }
      if (a === 'usar') {
        var lu = b.dataset.loja === 'k11' ? 'k11' : 'k10';
        b.disabled = true;
        var r = await api('configurar', { loja: lu, terminal_id: id, terminal_nome: MAQ_NOME[lu] });
        T.cfg = r.config; T.maqs = r.maquininhas || T.maqs;
        T.msgCfg = '✅ Maquininha escolhida para a ' + (lu === 'k11' ? 'K11 (balcão do bar).' : 'K10 (totem e balcão).'); redesenhar(); return;
      }
      if (a === 'pdv' || a === 'normal') {
        var lp = b.dataset.loja === 'k11' ? 'k11' : 'k10';
        if (a === 'normal' && b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar: o autoatendimento para de cobrar nela'; return; }
        b.disabled = true;
        var p = await api(a === 'pdv' ? 'modo_pdv' : 'modo_normal', { terminal_id: id, loja: lp });
        T.msgCfg = '✅ ' + (p.aviso || 'Pronto. Reinicie a maquininha.'); aviso(T.msgCfg);
        try { var j2 = await api('terminais', { loja: lp }); T.terms[lp] = j2.terminais || []; } catch (_) { /* segue */ }
        redesenhar(); return;
      }
    } catch (err) { aviso(err.message || 'Algo deu errado.', true); b.disabled = false; buscarAvisos().catch(function () { }); }
  }, true);

  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'tpFBusca') { T.fcBusca = e.target.value; carregarFiado(350); }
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
    if (e.target && e.target.id === 'tpMes' && /^\d{4}-\d{2}$/.test(e.target.value)) { T.mes = e.target.value; T.rel = null; T.relMes = ''; T.abertos = {}; T.pnMes = ''; redesenhar(); }
    if (e.target && e.target.id === 'tpRelLoja') { T.relLoja = e.target.value; T.rel = null; T.relMes = ''; T.abertos = {}; redesenhar(); }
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
      if (f.dataset.tpform === 'cx-ceo') {
        var ct = reaisParaCentavos(f.contado.value);
        if (!f.contado.value.trim() || !Number.isFinite(ct)) throw new Error('Informe o dinheiro contado. Ex.: 120,50');
        var rc = await api('caixa_fechar', { id: f.dataset.id, contado: ct, obs: f.obs.value, senha: f.senha.value });
        var df = (rc.caixa.resumo || {}).diferenca || 0;
        delete T.cxFechar[f.dataset.id]; T.pnMes = ''; T.relMes = '';
        aviso(df === 0 ? '✅ Caixa fechado. Bateu!' : df < 0 ? '⚠️ Caixa fechado. Faltou ' + brl(-df) + '.' : '💰 Caixa fechado. Sobrou ' + brl(df) + '.');
        redesenhar(); return;
      }
      if (f.dataset.tpform === 'func') {
        var sf = f.senha.value;
        if (sf && sf.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
        var jf = await api('funcionario_salvar', { login: f.login.value.trim().toLowerCase(), nome: f.nome.value.trim(), loja: f.loja.value, senha: sf || undefined });
        T.eqEdita = null;
        aviso(jf.conta === 'criada' ? '✅ Funcionário criado. Usuário: ' + jf.login + '. No primeiro acesso ele cria a senha dele.' : jf.conta === 'senha_trocada' ? '✅ Salvo. A senha nova é provisória: ele troca no próximo acesso.' : '✅ Funcionário salvo.');
        await carregarEquipe(); return;
      }
      if (f.dataset.tpform === 'fiado-novo') {
        var lm = f.limite.value.trim() ? reaisParaCentavos(f.limite.value) : undefined;
        if (lm !== undefined && !Number.isFinite(lm)) throw new Error('Limite inválido. Ex.: 100,00');
        var jn = await api('fiado_cliente_salvar', { nome: f.nome.value, telefone: f.telefone.value, obs: f.obs.value, limite: lm });
        aviso('✅ ' + jn.cliente.nome + ' cadastrado' + (jn.cliente.limite ? ' com limite de ' + brl(jn.cliente.limite) : '') + '.');
        f.reset(); T.pnMes = ''; carregarFiado(); return;
      }
      if (f.dataset.tpform === 'fiado-lim') {
        var nl = reaisParaCentavos(f.limite.value);
        if (!f.limite.value.trim() || !Number.isFinite(nl)) throw new Error('Digite o limite em reais. Ex.: 150,00 (0 = sem fiado)');
        var jl = await api('fiado_limite', { id: f.dataset.id, limite: nl });
        aviso('✅ Limite de ' + jl.cliente.nome + ': ' + brl(jl.cliente.limite) + '.'); T.pnMes = ''; carregarFiado(); return;
      }
      if (f.id === 'tpOpcoes') {
        var limF = reaisParaCentavos(f.lim_func.value);
        if (!Number.isFinite(limF)) throw new Error('Limite do fiado do funcionário inválido. Ex.: 50,00');
        var r = await api('configurar', { opcoes: {
          inatividade_s: Number(f.inatividade.value), mostrar_todos: f.todos.checked, mostrar_sem_estoque: f.sem_estoque.checked, imprimir_itens: f.imprimir.checked,
          desconto_max_pct: Number(String(f.desc_max.value || '0').replace(',', '.')),
          caixas_por_loja: Number(f.caixas.value), fiado_limite_func: limF, pix_tipo: f.pix_tipo.value, pix_chave: f.pix_chave.value.trim(), pix_nome: f.pix_nome.value.trim()
        } });
        T.cfg = r.config; T.msgCfg = '✅ Opções salvas. O tablet e o balcão pegam as mudanças em até 3 minutos.'; aviso('✅ Opções salvas.');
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
