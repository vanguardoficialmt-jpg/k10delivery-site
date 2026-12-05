/* K10 Delivery · Aba "📒 Fiado" do CEO · 05/12/2026
   Carregado só no Portal da Equipe, depois do fiado-dados.js e do visao-geral.js. Só o CEO vê.
   - Quanto falta receber, o que está atrasado, o que vence nos próximos 7 dias e quanto disso é lucro.
   - Gráficos: quanto tempo o fiado demora para ser pago (com o lucro de cada faixa), o que falta receber por
     situação (em dia / vence logo / atrasado) e, semana a semana, o que saiu no fiado × o que foi pago (com o lucro).
   - Datas para receber (agenda), com WhatsApp, receber e mudar a data.
   - Clientes: quanto deve, data mais próxima ou dias de atraso, lucro dentro do fiado, média de dias para pagar,
     extrato com cada compra (data de pagamento editável) e cada pagamento.
   - Lançar fiado: cliente + produtos + VALOR A MAIS (o lucro extra do fiado) + data de pagamento. Baixa o estoque.
   - Cliente novo já devendo / dívida antiga: o cliente deve um valor à K10 sem mercadoria (não mexe no estoque).
   - Aviso ao CEO: número de atrasados na aba e um aviso quando o portal abre (uma vez por dia).
   Banco: funções k10_fiado_ceo, k10_fiado_lancar, k10_fiado_divida, k10_fiado_vencimento e k10_fiado_prazo
   (supabase/k10_fiado_gestao.sql). Receber pagamento e cadastro sem dívida usam a função k10-totem (como o balcão). */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode')) !== 'equipe') return;
  if (typeof staff !== 'function') return;
  var FI = window.K10_FIADO;
  if (!FI) return;

  var SB = window.K10_SB || {};
  var FN = String(SB.url || '').replace(/\/+$/, '') + '/functions/v1/k10-totem';
  var SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  var FORMA = { dinheiro: '💵 Dinheiro', pix: '⚡ Pix', debito: '💳 Débito', credito: '💳 Crédito' };
  var S = { busca: '', filtro: 'devendo', aberto: {}, msg: '', cfg: null, cfgIndo: false, lanc: null, semanas: 8 };

  function h(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(c) { return (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function brlC(c) {
    var v = Number(c || 0) / 100, a = Math.abs(v);
    if (a >= 1e3) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: a >= 1e4 ? 0 : 1 }) + ' mil';
    return 'R$ ' + v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  }
  function pc(x) { return Number.isFinite(x) ? (x * 100).toFixed(1).replace('.', ',') + '%' : '—'; }
  function semana(dia) { return SEMANA[new Date(dia + 'T12:00:00Z').getUTCDay()]; }
  function dataBr(dia) { var p = String(dia || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; }
  function dataBrAno(dia) { var p = String(dia || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
  function quando(dia, hj) {
    if (!dia) return '—';
    if (dia === hj) return 'Hoje';
    if (dia === FI.somarDias(hj, 1)) return 'Amanhã';
    if (dia === FI.somarDias(hj, -1)) return 'Ontem';
    return semana(dia) + ' ' + dataBr(dia);
  }
  function telFmt(t) { var d = String(t || ''); return d.length === 11 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d.length === 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6) : d; }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  /** "12,50" / "1.234,56" / "12.5" → centavos */
  function centavosDe(v) {
    var s = String(v == null ? '' : v).trim().replace(/[R$\s]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var x = Number(s);
    return Number.isFinite(x) ? Math.round(x * 100) : NaN;
  }
  function reais(c) { return c ? (c / 100).toFixed(2).replace('.', ',') : ''; }
  function aviso(t, ruim) { try { toast(t, !!ruim); } catch (e) { /* sem toast */ } }

  /** ações da função k10-totem (receber pagamento, cliente sem dívida, Pix da cobrança) */
  async function edge(acao, corpo) {
    var api = window.K10_SB_API || {}, tk = null;
    try { tk = api.token ? await api.token() : null; } catch (e) { tk = null; }
    if (!tk) throw new Error('Sessão expirada. Entre de novo no portal.');
    var r;
    try {
      r = await fetch(FN, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', apikey: SB.key || '', Authorization: 'Bearer ' + tk }, body: JSON.stringify(Object.assign({ acao: acao }, corpo || {})) });
    } catch (e) { throw new Error('Sem conexão com o servidor agora.'); }
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok) { var e2 = new Error((j && j.erro) || ('Erro ' + r.status)); e2.dados = j || {}; e2.status = r.status; throw e2; }
    return j;
  }
  function ehCeo() { try { var u = user(); return !!u && u.role === 'admin'; } catch (e) { return false; } }
  function dados() { FI.carregar(false); return FI.dados ? FI.calcular() : null; }
  function naAba() { try { return staffTab === 'fiado'; } catch (e) { return false; } }
  function modalAberto() { var m = document.getElementById('modal'); return !!(m && !m.hidden); }
  function redesenhar() { if (!naAba() || modalAberto()) return; try { render(); } catch (e) { /* fora do portal */ } }
  function depoisDeMudar() {
    FI.velho();
    try { if (typeof pull === 'function') pull(); } catch (e) { /* segue */ }
    FI.carregar(true);
  }
  FI.ouvir(function () { redesenhar(); avisoAtraso(); });

  /* ---------------- aviso de atraso para o CEO (uma vez por dia, ou quando aumenta) ---------------- */
  function avisoAtraso() {
    if (!ehCeo() || !FI.dados) return;
    var F = FI.calcular();
    if (!F || !F.nAtrasados) return;
    var chave = 'k10-fiado-aviso', marca = F.hoje + ':' + F.nAtrasados, visto = '';
    try { visto = localStorage.getItem(chave) || ''; } catch (e) { visto = ''; }
    if (visto === marca) return;
    try { localStorage.setItem(chave, marca); } catch (e) { /* segue */ }
    setTimeout(function () { aviso('⏰ Fiado atrasado: ' + F.nAtrasados + ' cliente(s) · ' + brl(F.atrasado) + '. Veja na aba 📒 Fiado.', true); }, 800);
  }

  /* ---------------- gráficos ---------------- */
  function faixasTempo(F) {
    var fx = [['No mesmo dia', 0, 0], ['1 a 7 dias', 1, 7], ['8 a 15 dias', 8, 15], ['16 a 30 dias', 16, 30], ['31 a 60 dias', 31, 60], ['Mais de 60 dias', 61, 1e9]];
    var rows = fx.map(function (f) { return { rot: f[0], de: f[1], ate: f[2], n: 0, valor: 0, lucro: 0 }; });
    F.compras.forEach(function (c) {
      if (c.dias === null || c.quitadoEm === null || c.origem === 'divida') return;
      var r = rows.filter(function (x) { return c.dias >= x.de && c.dias <= x.ate; })[0];
      if (r) { r.n++; r.valor += c.valor; r.lucro += c.lucro; }
    });
    return rows;
  }
  function situacoes(F) {
    var rows = [
      { rot: 'Atrasado há mais de 30 dias', cls: 'crit', ico: '⛔', valor: 0, cli: {} },
      { rot: 'Atrasado de 8 a 30 dias', cls: 'serio', ico: '🔴', valor: 0, cli: {} },
      { rot: 'Atrasado de 1 a 7 dias', cls: 'aviso', ico: '🟠', valor: 0, cli: {} },
      { rot: 'Vence em até 7 dias', cls: 'logo', ico: '🔵', valor: 0, cli: {} },
      { rot: 'Vence depois', cls: 'ok', ico: '🟢', valor: 0, cli: {} }
    ];
    F.agenda.forEach(function (x) {
      var d = FI.entre(x.dia, F.hoje), r = d > 30 ? rows[0] : d > 7 ? rows[1] : d > 0 ? rows[2] : FI.entre(F.hoje, x.dia) <= 7 ? rows[3] : rows[4];
      r.valor += x.valor; r.cli[x.cliente.id] = 1;
    });
    rows.forEach(function (r) { r.n = Object.keys(r.cli).length; });
    return rows;
  }
  /** barras deitadas (HTML): cada linha com rótulo, barra e valor escritos */
  function barrasDeitadas(rows, texto, cls) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.valor; }).concat([1]));
    return '<div class="fc-hbars">' + rows.map(function (r) {
      var w = r.valor ? Math.max(2, Math.round(r.valor * 100 / max)) : 0;
      return '<div class="fc-hrow" title="' + h(texto(r).replace(/<[^>]+>/g, '')) + '"><span class="fc-hlab">' + (r.ico ? r.ico + ' ' : '') + h(r.rot) + '</span>' +
        '<span class="fc-htrack"><i class="fc-hbar ' + (r.cls || cls || '') + '" style="width:' + w + '%"></i></span><span class="fc-hval">' + texto(r) + '</span></div>';
    }).join('') + '</div>';
  }
  function inicioSemana(dia) { var d = new Date(dia + 'T12:00:00Z'), w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return d.toISOString().slice(0, 10); }
  function porSemana(F, nSem) {
    var ini = inicioSemana(F.hoje), lista = [], mapa = {};
    for (var i = nSem - 1; i >= 0; i--) {
      var k = FI.somarDias(ini, -7 * i), b = { k: k, saiu: 0, pago: 0, lucro: 0, lucroSaiu: 0 };
      lista.push(b); mapa[k] = b;
    }
    F.compras.forEach(function (c) { if (c.origem === 'divida') return; var b = mapa[inicioSemana(c.dia)]; if (b) { b.saiu += c.valor; b.lucroSaiu += c.lucro; } });
    F.pecas.forEach(function (p) { if (p.estorno) return; var b = mapa[inicioSemana(p.dia)]; if (b) { b.pago += p.valor; b.lucro += p.lucro; } });
    while (lista.length > 4 && !lista[0].saiu && !lista[0].pago) lista.shift();      // sem semanas vazias no começo
    return lista;
  }
  function graficoSemanas(lista) {
    var slot = 64, esq = 54, dir = 10, cima = 16, baixo = 32, H = 190, W = Math.max(esq + dir + lista.length * slot, 320);
    var max = Math.max.apply(null, lista.map(function (b) { return Math.max(b.saiu, b.pago); }).concat([1]));
    var p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p;
    max = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    var y = function (v) { return cima + (1 - v / max) * (H - cima - baixo); }, base = y(0);
    var s = '<svg class="fc-svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Fiado por semana: saiu e foi pago">';
    [0, 0.5, 1].forEach(function (k) { var yy = y(max * k); s += '<line class="fc-grid" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + yy + '" y2="' + yy + '"/><text class="fc-ax" x="' + (esq - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + h(brlC(max * k)) + '</text>'; });
    lista.forEach(function (b, i) {
      var x0 = esq + i * slot, bw = 18, xa = x0 + slot / 2 - bw - 1, xb = x0 + slot / 2 + 1;
      var tt = 'Semana de ' + dataBr(b.k) + ': saiu no fiado ' + brl(b.saiu) + ' · pago ' + brl(b.pago) + ' (lucro ' + brl(b.lucro) + ')';
      s += '<g><title>' + h(tt) + '</title>';
      if (b.saiu) s += '<rect class="fc-b-saiu" x="' + xa + '" y="' + y(b.saiu) + '" width="' + bw + '" height="' + Math.max(1, base - y(b.saiu)) + '" rx="3"/>';
      if (b.pago) s += '<rect class="fc-b-pago" x="' + xb + '" y="' + y(b.pago) + '" width="' + bw + '" height="' + Math.max(1, base - y(b.pago)) + '" rx="3"/>';
      if (b.lucro > 0) s += '<text class="fc-lbl" x="' + (xb + bw / 2) + '" y="' + (y(b.pago) - 4) + '" text-anchor="middle">+' + h(brlC(b.lucro)) + '</text>';
      s += '<text class="fc-ax" x="' + (x0 + slot / 2) + '" y="' + (H - baixo + 16) + '" text-anchor="middle">' + h(dataBr(b.k)) + '</text>' +
        '<rect class="fc-hit" x="' + x0 + '" y="0" width="' + slot + '" height="' + H + '"/></g>';
    });
    return s + '<line class="fc-base" x1="' + esq + '" x2="' + (W - dir) + '" y1="' + base + '" y2="' + base + '"/></svg>';
  }

  /* ---------------- pedaços da tela ---------------- */
  function kpi(t, v, s, cls) { return '<article class="vg-kpi ' + (cls || '') + '"><small>' + t + '</small><strong>' + v + '</strong><span>' + (s || '') + '</span></article>'; }
  function situacaoCli(c, hj) {
    if (c.saldo <= 0) return '<span class="fc-chip ok">em dia</span>';
    if (c.atrasado > 0) return '<span class="fc-chip mal">⏰ ' + c.atrasoDias + ' dia' + (c.atrasoDias > 1 ? 's' : '') + ' de atraso</span>';
    if (c.proxima) return '<span class="fc-chip ' + (FI.entre(hj, c.proxima) <= 7 ? 'logo' : '') + '">📅 ' + h(quando(c.proxima, hj)) + '</span>';
    return '';
  }
  function botoesCli(c) {
    return '<div class="fc-acoes">' +
      '<button type="button" class="button small" data-fc="lancar" data-id="' + h(c.id) + '">➕ Lançar</button>' +
      (c.saldo > 0 ? '<button type="button" class="button small dark" data-fc="receber" data-id="' + h(c.id) + '">💸 Receber</button>' : '') +
      (c.saldo > 0 && c.telefone ? '<button type="button" class="button small dark" data-fc="zap" data-id="' + h(c.id) + '">WhatsApp</button>' : '') +
      '<button type="button" class="button small dark" data-fc="divida" data-id="' + h(c.id) + '">📜 Dívida antiga</button></div>';
  }
  function extrato(c, F) {
    var hj = F.hoje, linhas = c.compras.slice().reverse().map(function (x) {
      var st = x.aberto <= 0 && !x.quitadoEm && x.perdoado ? '<span class="fc-chip">tirado do fiado ' + h(dataBr(x.perdoadoEm)) + '</span>' :
        x.aberto <= 0 ? '<span class="fc-chip ok">pago ' + h(dataBr(x.quitadoEm)) + ' · ' + x.dias + ' dia' + (x.dias === 1 ? '' : 's') + '</span>' :
        x.pago > 0 ? '<span class="fc-chip">falta ' + brl(x.aberto) + '</span>' : '<span class="fc-chip">em aberto</span>';
      var venc = x.vencimento || '', atras = x.aberto > 0 && venc && venc < hj;
      var itens = x.origem === 'divida' ? '📜 ' + h(x.obs || 'Dívida anterior (sem mercadoria)') : x.itens ? x.itens.map(function (i) { return i.q + '× ' + h(i.nome); }).join(', ') : h(x.obs || '');
      return '<tr class="' + (atras ? 'fc-atras' : '') + '"><td>' + h(dataBr(x.dia)) + '<small>' + h(x.origem === 'divida' ? 'dívida antiga' : x.codigo || '') + '</small></td>' +
        '<td class="fc-itens">' + itens + (x.acrescimo ? ' <small class="fc-mais">+ ' + brl(x.acrescimo) + ' a mais</small>' : '') + '</td>' +
        '<td><b>' + brl(x.valor) + '</b></td><td class="' + (x.semCusto ? 'muted' : 'green-text') + '">' + (x.semCusto ? 'sem lucro informado' : brl(x.lucro)) + '</td>' +
        '<td>' + (x.aberto > 0 ? '<input type="date" class="fc-venc" data-fc-venc="' + h(x.id) + '" value="' + h(venc) + '" aria-label="Data de pagamento">' + (atras ? '<small class="red-text">' + FI.entre(venc, hj) + ' dia(s) atrasado</small>' : '') : h(venc ? dataBr(venc) : '—')) + '</td>' +
        '<td>' + st + (x.perdoado && x.aberto > 0 ? '<small>' + brl(x.perdoado) + ' tirado do fiado</small>' : '') + (x.corrigido_por ? '<small>corrigido por ' + h(x.corrigido_por) + '</small>' : '') + '</td>' +
        '<td class="fc-acoes-l"><button type="button" class="link-btn" data-fc="corrigir" data-id="' + h(x.id) + '">✏️ Corrigir</button>' +
        (x.aberto > 0 ? '<button type="button" class="link-btn red-text" data-fc="excluir" data-id="' + h(x.id) + '">🗑️ Excluir</button>' : '') + '</td></tr>';
    }).join('');
    var pg = c.pagamentos.concat(c.perdoes || []).sort(function (a, b) { return a.em < b.em ? 1 : -1; }).map(function (p) {
      return '<tr><td>' + h(dataBr(p.dia)) + '</td><td>' + (p.tipo === 'estorno' ? '↩️ ' + (p.ref ? 'Tirado do fiado (não recebido)' : 'Estorno') : h(FORMA[p.forma] || p.forma || 'Pagamento')) + (p.obs ? ' <small>' + h(p.obs) + '</small>' : '') + '</td><td><b class="green-text">' + brl(p.valor) + '</b></td><td>' + h(p.por || '') + '</td></tr>';
    }).join('');
    var ac = c.acordo ? '<p class="tiny">🤝 Acordo de ' + c.acordo.parcelas.length + ' parcela(s): ' + c.acordo.parcelas.map(function (x) { return x.n + 'ª ' + dataBr(x.vencimento) + ' ' + brl(x.valor) + (x.falta <= 0 ? ' ✅' : x.vencida ? ' ⏰' : ''); }).join(' · ') + '</p>' : '';
    return '<tr class="fc-det"><td colspan="8"><div class="fc-det-box">' + ac +
      (c.aberto > 0 ? '<div class="fc-tudo"><label>Mudar a data de pagamento de tudo o que está em aberto <input type="date" id="fcVencTudo-' + h(c.id) + '" min="' + h(hj) + '"></label><button type="button" class="button small" data-fc="venc-tudo" data-id="' + h(c.id) + '">Salvar data</button></div>' : '') +
      '<h4>🛒 Compras no fiado</h4>' + (linhas ? '<div class="table-wrap"><table class="data-table fc-tab"><tr><th>Dia</th><th>O que levou</th><th>Valor</th><th>Lucro</th><th>Data de pagamento</th><th>Situação</th><th></th></tr>' + linhas + '</table></div>' : '<p class="muted">Nenhuma compra.</p>') +
      '<h4>💸 Pagamentos</h4>' + (pg ? '<div class="table-wrap"><table class="data-table fc-tab"><tr><th>Dia</th><th>Forma</th><th>Valor</th><th>Quem recebeu</th></tr>' + pg + '</table></div>' : '<p class="muted">Nenhum pagamento ainda.</p>') +
      '<p class="tiny muted">Cada pagamento quita a compra mais antiga primeiro. O lucro de cada compra entra na Visão geral no dia em que ela é paga.</p>' + botoesCli(c) + '</div></td></tr>';
  }
  function tabelaClientes(F) {
    var b = semAcento(S.busca).trim(), hj = F.hoje;
    var l = F.clientes.filter(function (c) {
      if (S.filtro === 'atrasados' && !(c.atrasado > 0)) return false;
      if (S.filtro === 'devendo' && !(c.saldo > 0)) return false;
      return !b || semAcento(c.nome).indexOf(b) >= 0 || String(c.telefone).indexOf(b.replace(/\D/g, '') || '#') >= 0;
    }).sort(function (a, c) { return (c.atrasado > 0) - (a.atrasado > 0) || c.atrasoDias - a.atrasoDias || c.saldo - a.saldo || a.nome.localeCompare(c.nome, 'pt-BR'); });
    var corpo = l.length ? l.map(function (c) {
      var ab = !!S.aberto[c.id];
      return '<tr class="fc-cli' + (c.atrasado > 0 ? ' fc-atras' : '') + (ab ? ' on' : '') + '" data-fc="abrir" data-id="' + h(c.id) + '"><td><b>' + h(c.nome) + '</b><small>' + h(telFmt(c.telefone)) + (c.bloqueado ? ' · bloqueado' : '') + '</small></td>' +
        '<td><b class="' + (c.saldo > 0 ? 'vg-fi' : '') + '">' + brl(c.saldo) + '</b>' + (c.limite && c.saldo > c.limite ? '<small class="red-text">acima do limite</small>' : '') + '</td>' +
        '<td>' + (c.limite ? brl(c.limite) : '<small class="muted">sem limite</small>') + '</td>' +
        '<td>' + situacaoCli(c, hj) + (c.atrasado > 0 ? '<small class="red-text">' + brl(c.atrasado) + ' atrasado</small>' : '') + '</td>' +
        '<td class="green-text">' + (c.saldo > 0 ? brl(c.lucroAberto) + (c.compras.some(function (x) { return x.aberto > 0 && x.semCusto; }) ? '<small class="muted">dívida antiga sem lucro informado</small>' : '') : '—') + '</td>' +
        '<td>' + (c.mediaDias === null ? '—' : c.mediaDias + ' dia' + (c.mediaDias === 1 ? '' : 's')) + '</td>' +
        '<td>' + (c.ultimoPg ? h(dataBr(c.ultimoPg)) : '—') + '</td><td class="fc-seta">' + (ab ? '▲' : '▼') + '</td></tr>' + (ab ? extrato(c, F) : '');
    }).join('') : '<tr><td colspan="8" class="muted">Nenhum cliente ' + (S.filtro === 'atrasados' ? 'atrasado' : S.filtro === 'devendo' ? 'devendo' : 'encontrado') + '.</td></tr>';
    var chip = function (v, t) { return '<button type="button" class="vg-chip ' + (S.filtro === v ? 'on' : '') + '" data-fc="filtro" data-v="' + v + '">' + t + '</button>'; };
    return '<div class="fc-filtros"><label class="field fc-busca">Buscar cliente<input id="fcBusca" value="' + h(S.busca) + '" placeholder="Nome ou telefone" autocomplete="off"></label>' +
      '<div class="vg-chips">' + chip('devendo', 'Devendo (' + F.devendo + ')') + chip('atrasados', '⏰ Atrasados (' + F.nAtrasados + ')') + chip('todos', 'Todos (' + F.clientes.length + ')') + '</div></div>' +
      '<div class="table-wrap"><table class="data-table fc-clientes"><tr><th>Cliente</th><th>Deve</th><th>Limite</th><th>Data / atraso</th><th>Lucro dentro</th><th>Paga em média</th><th>Último pagamento</th><th></th></tr>' + corpo + '</table></div>';
  }
  function agenda(F) {
    var hj = F.hoje, ate = FI.somarDias(hj, 30), grupos = {}, ordem = [];
    F.agenda.forEach(function (x) {
      if (x.dia > ate) return;
      var k = x.dia < hj ? 'atraso' : x.dia;
      if (!grupos[k]) { grupos[k] = []; ordem.push(k); }
      grupos[k].push(x);
    });
    if (!ordem.length) return '<p class="muted">Nada para receber nos próximos 30 dias.</p>';
    ordem.sort(function (a, b) { return a === 'atraso' ? -1 : b === 'atraso' ? 1 : a < b ? -1 : 1; });
    return '<div class="fc-agenda">' + ordem.map(function (k) {
      var l = grupos[k], tot = l.reduce(function (s, x) { return s + x.valor; }, 0), at = k === 'atraso';
      var porCli = {};
      l.forEach(function (x) { var c = porCli[x.cliente.id] || (porCli[x.cliente.id] = { c: x.cliente, v: 0, dia: x.dia, parcela: x.parcela }); c.v += x.valor; if (x.dia < c.dia) c.dia = x.dia; });
      return '<div class="fc-dia' + (at ? ' atraso' : '') + '"><div class="fc-dia-h"><b>' + (at ? '⏰ Atrasados' : '📅 ' + h(quando(k, hj)) + ' <small>' + h(dataBrAno(k)) + '</small>') + '</b><b>' + brl(tot) + '</b></div>' +
        Object.keys(porCli).map(function (id) {
          var x = porCli[id], c = x.c;
          return '<div class="fc-ag-l"><span><b>' + h(c.nome) + '</b>' + (at ? ' <small class="red-text">desde ' + h(dataBr(x.dia)) + ' · ' + FI.entre(x.dia, hj) + ' dia(s)</small>' : '') + (x.parcela ? ' <small>parcela ' + h(x.parcela) + '</small>' : '') + '</span>' +
            '<span class="fc-ag-v">' + brl(x.v) + '</span><span class="fc-ag-b">' +
            (c.telefone ? '<button type="button" class="link-btn" data-fc="zap" data-id="' + h(c.id) + '">WhatsApp</button>' : '') +
            '<button type="button" class="link-btn" data-fc="receber" data-id="' + h(c.id) + '">Receber</button>' +
            '<button type="button" class="link-btn" data-fc="ver" data-id="' + h(c.id) + '">Ver</button></span></div>';
        }).join('') + '</div>';
    }).join('') + '</div>';
  }

  function tela() {
    var F = dados();
    if (!S.cfg && !S.cfgIndo) { S.cfgIndo = true; edge('config_ver').then(function (j) { S.cfg = j.config || {}; }, function () { S.cfg = {}; }); }
    var topo = '<div class="vg fc"><div class="vg-head"><div><h2>📒 Fiado</h2><p class="tiny muted">Venda no fiado só conta como venda (e lucro) no dia em que é paga.</p></div>' +
      '<div class="vg-chips"><button type="button" class="button" data-fc="lancar">➕ Lançar fiado</button><button type="button" class="button dark" data-fc="novo">👤 Cliente novo / já devendo</button>' +
      '<button type="button" class="vg-chip" data-fc="atualizar">↻ Atualizar</button></div></div>' + (S.msg ? '<div class="notice">' + S.msg + '</div>' : '');
    if (!F) {
      return topo + (FI.erro ? '<div class="notice">⚠️ ' + h(FI.erro) + (FI.semBanco ? '<br>Rode o arquivo <b>supabase/k10_fiado_gestao.sql</b> no SQL Editor do Supabase.' : '') + ' <button type="button" class="link-btn" data-fc="atualizar">Tentar de novo</button></div>' : '<p class="vg-load">Buscando o fiado…</p>') + '</div>';
    }
    var hj = F.hoje, mes = hj.slice(0, 7), rec = FI.recebidoEntre(mes + '-01', hj);
    var pagas = F.compras.filter(function (c) { return c.quitadoEm && c.origem !== 'divida'; });
    var media = pagas.length ? Math.round(pagas.reduce(function (s, c) { return s + c.dias; }, 0) / pagas.length) : null;
    var mais = F.compras.filter(function (c) { return c.dia.slice(0, 7) === mes; }).reduce(function (s, c) { return s + c.acrescimo; }, 0);
    var tempo = faixasTempo(F), sit = situacoes(F), sem = porSemana(F, S.semanas);
    var html = topo +
      (F.nAtrasados ? '<div class="fc-alerta">⏰ <b>' + F.nAtrasados + ' cliente(s) com fiado atrasado</b> · ' + brl(F.atrasado) + '. Cobre pelo WhatsApp ou combine nova data. <button type="button" class="link-btn" data-fc="filtro" data-v="atrasados">Ver atrasados</button></div>' : '') +
      '<div class="vg-kpis vg-top">' +
      kpi('Falta receber', brl(F.aReceber), F.devendo + ' cliente(s) devendo', 'fi') +
      kpi('Atrasado', brl(F.atrasado), F.nAtrasados ? F.nAtrasados + ' cliente(s) passaram da data' : 'ninguém atrasado 👍', F.atrasado ? 'bad' : 'ok') +
      kpi('Vence em 7 dias', brl(F.venceLogo), 'datas combinadas') +
      kpi('Lucro dentro do fiado', brl(F.lucroAReceber), 'entra quando pagarem', 'fi') +
      kpi('Pago em ' + h(new Date(hj + 'T12:00:00Z').toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' })), brl(rec.valor), 'lucro ' + brl(rec.lucro) + (mais ? ' · ' + brl(mais) + ' de valor a mais no mês' : ''), 'ok') +
      kpi('Tempo médio para pagar', media === null ? '—' : media + ' dia' + (media === 1 ? '' : 's'), pagas.length + ' compra(s) já quitada(s) · prazo padrão ' + F.prazo + ' dias') +
      '</div>' +
      '<div class="vg-cards fc-graficos">' +
      '<section class="vg-card"><h4>⏱️ Quanto tempo o fiado demora para pagar</h4>' +
      (pagas.length ? barrasDeitadas(tempo, function (r) { return r.n ? '<b>' + r.n + '</b> · ' + brl(r.valor) + ' <small>lucro ' + brl(r.lucro) + '</small>' : '<small>—</small>'; }, 'tempo') : '<p class="tiny muted">Ainda não tem compra no fiado quitada.</p>') +
      '<p class="tiny muted">Compras já quitadas, pelo tempo entre a compra e o último pagamento. Quanto mais embaixo, mais o dinheiro (e o lucro) ficou parado.</p></section>' +
      '<section class="vg-card"><h4>📅 O que falta receber, por situação</h4>' +
      barrasDeitadas(sit, function (r) { return r.valor ? '<b>' + brl(r.valor) + '</b> <small>' + r.n + ' cliente(s)</small>' : '<small>—</small>'; }) +
      '<p class="tiny muted">Pela data de pagamento combinada de cada compra (ou pelas parcelas do acordo).</p></section></div>' +
      '<section class="panel vg-sec"><div class="vg-sec-head"><h3>💰 Fiado semana a semana</h3><div class="vg-legend2"><span><i class="fc-sw saiu"></i>Saiu no fiado</span><span><i class="fc-sw pago"></i>Foi pago (lucro em cima)</span></div></div>' +
      '<div class="vg-chart">' + graficoSemanas(sem) + '</div><p class="tiny muted">Semanas começando na segunda. Passe o mouse/dedo numa semana para ver os números. Dívida antiga não entra em "saiu".</p></section>' +
      '<section class="panel vg-sec"><h3>📅 Datas para receber (próximos 30 dias)</h3>' + agenda(F) + '</section>' +
      '<section class="panel vg-sec"><h3>👥 Clientes do fiado</h3><div id="fcLista">' + tabelaClientes(F) + '</div>' +
      '<div class="fc-prazo"><label>Prazo padrão quando não escolhem data <input type="number" id="fcPrazo" min="1" max="365" value="' + F.prazo + '"> dias</label><button type="button" class="button small dark" data-fc="prazo">Salvar prazo</button>' +
      '<span class="tiny muted">Limites e bloqueio continuam na aba 🖥️ Autoatendimento.</span></div></section></div>';
    return html;
  }

  /* ---------------- janelas (lançar, receber, cliente novo, dívida antiga) ---------------- */
  function clienteOpcoes(F, sel) {
    return '<option value="">Escolha o cliente…</option>' + F.clientes.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); }).map(function (c) {
      return '<option value="' + h(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + h(c.nome) + (c.saldo > 0 ? ' · deve ' + brl(c.saldo) : '') + '</option>';
    }).join('');
  }
  function precoLoja(p, loja) { try { return price(p, loja) || 0; } catch (e) { return loja === 'k11' ? p.price11 || 0 : p.price10 || 0; } }
  function resultadosLanc() {
    var L = S.lanc, b = semAcento(L.busca).trim(), ps = [];
    try { ps = DB.products || []; } catch (e) { ps = []; }
    var l = ps.filter(function (p) { return p.active !== false && (!b || semAcento(p.name).indexOf(b) >= 0 || semAcento(p.category).indexOf(b) >= 0); }).slice(0, b ? 14 : 8);
    return l.map(function (p) {
      var s = L.loja === 'k11' ? p.stock11 : p.stock10;
      return '<button type="button" class="fc-prod" data-fc="add" data-id="' + h(p.id) + '"><b>' + h(p.name) + '</b><span>' + brl(precoLoja(p, L.loja)) + (typeof s === 'number' ? ' · estoque ' + s : '') + '</span></button>';
    }).join('') || '<p class="tiny muted">Nenhum produto com esse nome.</p>';
  }
  function carrinhoLanc() {
    var L = S.lanc, sub = 0, custo = 0, semCusto = 0, F = FI.calcular(), cli = F && L.cliente ? F.porId[L.cliente] : null;
    var linhas = Object.keys(L.itens).map(function (id) {
      var p = null; try { p = item(id); } catch (e) { p = null; }
      if (!p) return '';
      var q = L.itens[id], pr = precoLoja(p, L.loja);
      sub += pr * q;
      if (typeof p.cost === 'number') custo += p.cost * q; else semCusto += q;
      return '<div class="fc-carr-l"><span>' + h(p.name) + '<small>' + brl(pr) + ' cada</small></span><span class="fc-qtd"><button type="button" data-fc="menos" data-id="' + h(id) + '">−</button><b>' + q + '</b><button type="button" data-fc="mais" data-id="' + h(id) + '">+</button></span><b>' + brl(pr * q) + '</b></div>';
    }).join('');
    var acr = centavosDe(L.acr) || 0, tot = sub + acr, lucroP = sub - custo, lucro = lucroP + acr;
    var novo = cli ? cli.saldo + tot : null;
    return (linhas || '<p class="tiny muted">Toque nos produtos acima para colocar no fiado.</p>') +
      '<div class="fc-resumo">' +
      '<div><span>Produtos</span><b>' + brl(sub) + '</b></div>' +
      '<div><span>Valor a mais (lucro do fiado)</span><b class="green-text">+ ' + brl(acr) + '</b></div>' +
      '<div class="tot"><span>Vai para o fiado</span><b>' + brl(tot) + '</b></div>' +
      '<div><span>Lucro desta venda</span><b class="green-text">' + brl(lucro) + '</b> <small>' + brl(lucroP) + ' dos produtos + ' + brl(acr) + ' a mais' + (semCusto ? ' · ' + semCusto + ' un. sem custo' : '') + '</small></div>' +
      (cli ? '<div><span>' + h(cli.nome) + ' vai dever</span><b class="vg-fi">' + brl(novo) + '</b>' + (cli.limite && novo > cli.limite ? ' <small class="red-text">passa do limite de ' + brl(cli.limite) + '</small>' : '') + '</div>' : '') +
      '</div>';
  }
  function janelaLancar(cid, msg) {
    var F = FI.calcular();
    if (!F) { aviso('Espere o fiado carregar.', true); return; }
    var prazo = F.prazo || 30;
    S.lanc = S.lanc && S.lanc.aberta ? S.lanc : { aberta: true, cliente: cid || '', loja: 'k10', itens: {}, busca: '', acr: '', venc: FI.somarDias(F.hoje, prazo), obs: '' };
    if (cid) S.lanc.cliente = cid;
    var L = S.lanc;
    var corpo = (msg ? '<div class="notice">' + msg + '</div>' : '') +
      '<form class="stack fc-form" data-fcform="lancar" autocomplete="off"><div class="form-grid">' +
      '<label class="field">Cliente<select name="cliente" data-fcl="cliente" required>' + clienteOpcoes(F, L.cliente) + '</select></label>' +
      '<label class="field">Loja (preço e estoque)<select name="loja" data-fcl="loja"><option value="k10"' + (L.loja === 'k10' ? ' selected' : '') + '>K10</option><option value="k11"' + (L.loja === 'k11' ? ' selected' : '') + '>K11</option></select></label></div>' +
      '<label class="field">Produto<input data-fcl="busca" value="' + h(L.busca) + '" placeholder="Buscar: skol, gelo, carvão…"></label>' +
      '<div class="fc-res" id="fcRes">' + resultadosLanc() + '</div>' +
      '<h4>🛒 No fiado</h4><div id="fcCarr">' + carrinhoLanc() + '</div>' +
      '<div class="form-grid"><label class="field">Valor a mais (R$) <small>juros / lucro do fiado</small><input name="acr" data-fcl="acr" inputmode="decimal" value="' + h(L.acr) + '" placeholder="Ex.: 5,00"></label>' +
      '<label class="field">Data de pagamento<input type="date" name="venc" data-fcl="venc" value="' + h(L.venc) + '" min="' + h(F.hoje) + '" required></label></div>' +
      '<label class="field">Observação<input name="obs" data-fcl="obs" maxlength="200" value="' + h(L.obs) + '"></label>' +
      '<div class="form-actions"><button class="button" type="submit">Lançar no fiado</button><button class="button dark" type="button" data-action="close">Cancelar</button></div>' +
      '<p class="tiny muted">Sai do estoque da loja escolhida e entra no saldo do cliente. Só conta como venda (com o lucro e o valor a mais) quando ele pagar.</p></form>';
    try { popup('📒 Lançar fiado', '<div class="fc-modal">' + corpo + '</div>'); } catch (e) { /* fora do portal */ }
  }
  function janelaReceber(cid, msg) {
    var F = FI.calcular(), c = F && F.porId[cid];
    if (!c) return;
    var corpo = (msg ? '<div class="notice">' + msg + '</div>' : '') +
      '<p><b>' + h(c.nome) + '</b> deve <b class="vg-fi">' + brl(c.saldo) + '</b>' + (c.atrasado ? ' · <span class="red-text">' + brl(c.atrasado) + ' atrasado</span>' : '') + '</p>' +
      '<form class="stack fc-form" data-fcform="receber" data-id="' + h(c.id) + '" autocomplete="off"><div class="form-grid">' +
      '<label class="field">Valor recebido (R$)<input name="valor" inputmode="decimal" required value="' + h(reais(c.saldo)) + '"></label>' +
      '<label class="field">Forma<select name="forma"><option value="dinheiro">💵 Dinheiro</option><option value="pix">⚡ Pix</option><option value="debito">💳 Débito</option><option value="credito">💳 Crédito</option></select></label>' +
      '<label class="field">Dia em que pagou<input type="date" name="data" value="' + h(F.hoje) + '" max="' + h(F.hoje) + '" min="' + h(FI.somarDias(F.hoje, -60)) + '"></label>' +
      '<label class="field">Sua senha (confirma que recebeu)<input type="password" name="senha" required autocomplete="new-password" data-lpignore="true" data-1p-ignore readonly data-fc-senha></label></div>' +
      '<label class="field">Observação<input name="obs" maxlength="200"></label>' +
      '<div class="form-actions"><button class="button" type="submit">Dar baixa</button><button class="button dark" type="button" data-action="close">Cancelar</button></div>' +
      '<p class="tiny muted">O valor entra como venda (com o lucro) no dia em que ele pagou. Quita primeiro a compra mais antiga.</p></form>';
    try { popup('💸 Receber do fiado', '<div class="fc-modal">' + corpo + '</div>'); } catch (e) { /* fora do portal */ }
  }
  function janelaDivida(cid, msg) {
    var F = FI.calcular(), c = cid && F ? F.porId[cid] : null, prazo = (F && F.prazo) || 30, hj = (F && F.hoje) || FI.hoje();
    var corpo = (msg ? '<div class="notice">' + msg + '</div>' : '') +
      '<form class="stack fc-form" data-fcform="divida"' + (c ? ' data-id="' + h(c.id) + '"' : '') + ' autocomplete="off">' +
      (c ? '<p>Dívida antiga de <b>' + h(c.nome) + '</b> (hoje deve ' + brl(c.saldo) + ').</p>' :
        '<div class="form-grid"><label class="field">Nome<input name="nome" maxlength="60" required></label><label class="field">Telefone<input name="telefone" inputmode="tel" placeholder="(65) 99999-0000"></label>' +
        '<label class="field">Limite do fiado (R$)<input name="limite" inputmode="decimal" placeholder="Ex.: 200,00"></label><label class="field">Observação do cliente<input name="cliente_obs" maxlength="200"></label></div>' +
        '<h4>Já deve à K10? <small class="muted">(deixe em branco se não deve nada)</small></h4>') +
      '<div class="form-grid"><label class="field">Valor que deve (R$)<input name="valor" inputmode="decimal"' + (c ? ' required' : '') + ' placeholder="Ex.: 150,00"></label>' +
      '<label class="field">Quanto disso é lucro? (R$, opcional)<input name="lucro" inputmode="decimal" placeholder="Em branco = sem lucro"></label>' +
      '<label class="field">Data para pagar<input type="date" name="venc" value="' + h(FI.somarDias(hj, prazo)) + '"></label>' +
      '<label class="field">Loja<select name="loja"><option value="k10">K10</option><option value="k11">K11</option></select></label></div>' +
      '<label class="field">Do que é a dívida<input name="obs" maxlength="200" placeholder="Ex.: fiado do caderno antigo"></label>' +
      '<div class="form-actions"><button class="button" type="submit">' + (c ? 'Lançar dívida' : 'Cadastrar cliente') + '</button><button class="button dark" type="button" data-action="close">Cancelar</button></div>' +
      '<p class="tiny muted">Dívida antiga não mexe no estoque e não vira venda: entra como venda só quando ele pagar (com o lucro que você informar).</p></form>';
    try { popup(c ? '📜 Dívida antiga' : '👤 Cliente do fiado', '<div class="fc-modal">' + corpo + '</div>'); } catch (e) { /* fora do portal */ }
  }
  function compraPorId(id) { var F = FI.calcular(); return F ? F.compras.filter(function (x) { return x.id === id; })[0] || null : null; }
  function campoSenha() {
    // sem preenchimento automático do navegador: a senha tem que ser digitada na hora
    return '<label class="field fc-senha">🔒 Senha do CEO (digite)<input type="password" name="senha" required autocomplete="new-password" data-lpignore="true" data-1p-ignore readonly data-fc-senha placeholder="Digite a sua senha do portal"></label>';
  }
  function resumoCompra(x) {
    return '<div class="fc-resumo"><div><span>' + h(x.cliente.nome) + ' · ' + h(dataBrAno(x.dia)) + (x.origem === 'divida' ? ' · dívida antiga' : x.codigo ? ' · ' + h(x.codigo) : '') + '</span><b>' + brl(x.valor) + '</b></div>' +
      '<div><span>' + (x.origem === 'divida' ? h(x.obs || 'Dívida anterior (sem mercadoria)') : x.itens ? x.itens.map(function (i) { return i.q + '× ' + h(i.nome); }).join(', ') : h(x.obs || '')) + '</span></div>' +
      (x.pago ? '<div><span>Já pago desta compra</span><b class="green-text">' + brl(x.pago) + '</b></div>' : '') +
      '<div><span>Em aberto</span><b class="vg-fi">' + brl(x.aberto) + '</b></div></div>';
  }
  function janelaCorrigir(id, msg) {
    var x = compraPorId(id), F = FI.calcular();
    if (!x || !F) return;
    var div = x.origem === 'divida';
    var corpo = (msg ? '<div class="notice">' + msg + '</div>' : '') + resumoCompra(x) +
      '<form class="stack fc-form" data-fcform="corrigir" data-id="' + h(x.id) + '" autocomplete="off"><div class="form-grid">' +
      '<label class="field">Cliente<select name="cliente">' + clienteOpcoes(F, x.cliente.id) + '</select></label>' +
      (div ? '<label class="field">Valor da dívida (R$)<input name="valor" inputmode="decimal" required value="' + h(reais(x.valor)) + '"></label>' +
        '<label class="field">Quanto disso é lucro? (R$)<input name="lucro" inputmode="decimal" value="' + h(x.semCusto ? '' : reais(x.lucro)) + '" placeholder="Em branco = sem lucro"></label>' : '') +
      '<label class="field">Data de pagamento<input type="date" name="venc" value="' + h(x.vencimento || '') + '"></label></div>' +
      '<label class="field">' + (div ? 'Do que é a dívida' : 'Observação') + '<input name="obs" maxlength="200" value="' + h(x.obs || '') + '"></label>' +
      '<label class="field">Motivo da correção<input name="motivo" maxlength="200" autocomplete="off" placeholder="Ex.: lancei duplicado, valor errado…"></label>' +
      campoSenha() +
      '<div class="form-actions"><button class="button" type="submit">Salvar correção</button><button class="button dark" type="button" data-action="close">Cancelar</button></div>' +
      (div ? '' : '<p class="tiny muted">Fiado de venda com produtos: o valor não muda aqui, porque os produtos saíram do estoque. Para tirar do fiado, use Excluir.</p>') +
      '<p class="tiny muted">Fica guardado quem corrigiu, quando, e como estava antes.</p></form>';
    try { popup('✏️ Corrigir fiado', '<div class="fc-modal">' + corpo + '</div>'); } catch (e) { /* fora do portal */ }
  }
  function janelaExcluir(id, msg) {
    var x = compraPorId(id);
    if (!x) return;
    var div = x.origem === 'divida' && !x.cobranca_id;
    var corpo = (msg ? '<div class="notice">' + msg + '</div>' : '') + resumoCompra(x) +
      '<form class="stack fc-form" data-fcform="excluir" data-id="' + h(x.id) + '" autocomplete="off">' +
      '<p class="fc-aviso-ex">' + (div ? '🗑️ Apaga esta dívida. ' + h(x.cliente.nome) + ' deixa de dever ' + brl(x.valor) + '.' :
        '🗑️ Tira ' + brl(x.aberto) + ' do fiado de ' + h(x.cliente.nome) + ' sem receber. A venda continua registrada e o estoque não volta (se a mercadoria voltou, ajuste o estoque).') + '</p>' +
      '<label class="field">Motivo<input name="motivo" maxlength="200" required autocomplete="off" placeholder="Ex.: lançado em dobro, cliente errado…"></label>' +
      campoSenha() +
      '<div class="form-actions"><button class="button danger" type="submit">Excluir</button><button class="button dark" type="button" data-action="close">Cancelar</button></div>' +
      '<p class="tiny muted">Fica guardado quem excluiu, quando, o motivo e como estava antes.</p></form>';
    try { popup('🗑️ Excluir do fiado', '<div class="fc-modal">' + corpo + '</div>'); } catch (e) { /* fora do portal */ }
  }
  function msgZap(c) {
    var o = (S.cfg && S.cfg.opcoes) || {}, nome = String(c.nome || '').trim().split(/\s+/)[0] || '', hj = FI.hoje();
    var l = ['Olá, ' + nome + '! Aqui é da K10.', '', 'O seu saldo no fiado está em *' + brl(c.saldo) + '*.'];
    if (c.atrasado > 0) l.push('Desse valor, *' + brl(c.atrasado) + '* já passou da data combinada.');
    else if (c.proxima) l.push('A data combinada para pagar é ' + (c.proxima === hj ? '*hoje*' : '*' + dataBrAno(c.proxima) + '*') + '.');
    if (o.pix_chave) { l.push('', 'Para pagar no Pix:', 'Chave' + (o.pix_tipo ? ' (' + o.pix_tipo + ')' : '') + ': ' + o.pix_chave); if (o.pix_nome) l.push('Nome: ' + o.pix_nome); l.push('Depois é só mandar o comprovante por aqui.'); }
    l.push('', 'Obrigado!');
    return l.join('\n').replace(/ /g, ' ');
  }

  /* ---------------- aba no portal ---------------- */
  var _staff = staff;
  staff = function () {
    if (!ehCeo()) return _staff.apply(this, arguments);
    FI.carregar(false);
    var na = staffTab === 'fiado';
    if (na) staffTab = 'security';
    var html = _staff.apply(this, arguments);
    if (na) staffTab = 'fiado';
    var F = FI.dados ? FI.calcular() : null, nA = F ? F.nAtrasados : 0;
    var botao = '<button data-action="tab" data-id="fiado" class="' + (na ? 'active' : '') + '">📒 Fiado' + (nA ? ' <b class="dot">' + nA + '</b>' : '') + '</button>';
    var alvo = '<button data-action="tab" data-id="products"';
    html = html.indexOf(alvo) >= 0 ? html.replace(alvo, botao + alvo) : html.replace('<button data-action="tab" data-id="fiscal"', botao + '<button data-action="tab" data-id="fiscal"');
    if (na) {
      html = html.replace('<button data-action="tab" data-id="security" class="active">', '<button data-action="tab" data-id="security" class="">');
      var i = html.indexOf('<div class="staff-layout">');
      if (i >= 0) {
        var corpo;
        try { corpo = tela(); } catch (e) { console.warn('fiado-ceo', e); corpo = '<div class="notice">⚠️ Não consegui montar a aba Fiado: ' + h(e.message) + '</div>'; }
        html = html.slice(0, i) + '<div class="staff-layout">' + corpo + '</div></div>';
      }
    }
    return html;
  };

  /* ---------------- cliques ---------------- */
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-fc]');
    if (!b || b.disabled) return;
    var a = b.getAttribute('data-fc'), id = b.getAttribute('data-id') || '';
    if (a === 'abrir' && e.target.closest('input,button,a,select,label')) return;
    e.preventDefault();
    var F = FI.dados ? FI.calcular() : null;
    try {
      if (a === 'atualizar') { S.msg = ''; FI.carregar(true); try { if (typeof pull === 'function') pull(); } catch (x) { /* segue */ } return redesenhar(); }
      if (a === 'filtro') { S.filtro = b.getAttribute('data-v'); var el = document.getElementById('fcLista'); if (el && F) { el.innerHTML = tabelaClientes(F); return; } return redesenhar(); }
      if (a === 'abrir' || a === 'ver') {
        S.aberto[id] = a === 'ver' ? true : !S.aberto[id];
        if (a === 'ver') { S.filtro = 'todos'; S.busca = ''; }
        var el2 = document.getElementById('fcLista');
        if (el2 && F) el2.innerHTML = tabelaClientes(F); else redesenhar();
        if (a === 'ver') setTimeout(function () { var r = document.querySelector('.fc-cli.on'); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 30);
        return;
      }
      if (a === 'lancar') { if (S.lanc) S.lanc.aberta = false; janelaLancar(id); return; }
      if (a === 'receber') { janelaReceber(id); return; }
      if (a === 'novo') { janelaDivida(''); return; }
      if (a === 'divida') { janelaDivida(id); return; }
      if (a === 'corrigir') { janelaCorrigir(id); return; }
      if (a === 'excluir') { janelaExcluir(id); return; }
      if (a === 'zap') {
        var c = F && F.porId[id];
        if (!c || !c.telefone) { aviso('Cliente sem telefone.', true); return; }
        var lk = document.createElement('a');
        lk.href = 'https://wa.me/55' + String(c.telefone).replace(/\D/g, '') + '?text=' + encodeURIComponent(msgZap(c));
        lk.target = '_blank'; lk.rel = 'noopener noreferrer'; document.body.appendChild(lk); lk.click(); lk.remove();
        edge('fiado_cobrado', { id: id }).catch(function () { });
        return;
      }
      if (a === 'add' || a === 'mais' || a === 'menos') {
        var L = S.lanc; if (!L) return;
        L.itens[id] = Math.max(0, (L.itens[id] || 0) + (a === 'menos' ? -1 : 1));
        if (!L.itens[id]) delete L.itens[id];
        var cr = document.getElementById('fcCarr'); if (cr) cr.innerHTML = carrinhoLanc();
        return;
      }
      if (a === 'venc-tudo') {
        var inp = document.getElementById('fcVencTudo-' + id), cli = F && F.porId[id];
        if (!inp || !inp.value || !cli) { aviso('Escolha a data.', true); return; }
        var ids = cli.compras.filter(function (x) { return x.aberto > 0; }).map(function (x) { return x.id; });
        b.disabled = true; b.textContent = 'Salvando…';
        await FI.rpc('k10_fiado_vencimento', { p_ids: ids, p_data: inp.value });
        aviso('✅ Data de pagamento de ' + cli.nome + ': ' + dataBrAno(inp.value) + '.');
        FI.carregar(true); return;
      }
      if (a === 'prazo') {
        var pz = Number((document.getElementById('fcPrazo') || {}).value);
        b.disabled = true;
        var novo = await FI.rpc('k10_fiado_prazo', { p_dias: pz });
        aviso('✅ Prazo padrão: ' + novo + ' dias.'); FI.carregar(true); return;
      }
    } catch (err) {
      b.disabled = false;
      aviso('⚠️ ' + ((err && err.message) || 'Não deu certo.'), true);
    }
  });
  /* data de pagamento de uma compra (no extrato) */
  document.addEventListener('change', async function (e) {
    var t = e.target;
    if (!t) return;
    if (t.getAttribute && t.getAttribute('data-fc-venc')) {
      if (!t.value) return;
      t.disabled = true;
      try { await FI.rpc('k10_fiado_vencimento', { p_ids: [t.getAttribute('data-fc-venc')], p_data: t.value }); aviso('✅ Data de pagamento: ' + dataBrAno(t.value) + '.'); FI.carregar(true); }
      catch (err) { t.disabled = false; aviso('⚠️ ' + err.message, true); }
      return;
    }
    if (t.getAttribute && t.getAttribute('data-fcl') && S.lanc) {
      var k = t.getAttribute('data-fcl');
      S.lanc[k] = t.value;
      if (k === 'loja') { var r = document.getElementById('fcRes'); if (r) r.innerHTML = resultadosLanc(); }
      var cr = document.getElementById('fcCarr'); if (cr) cr.innerHTML = carrinhoLanc();
    }
  });
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (t && t.hasAttribute && t.hasAttribute('data-fc-senha') && t.readOnly) { t.readOnly = false; t.value = ''; }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'fcBusca') {
      S.busca = t.value;
      var F = FI.dados ? FI.calcular() : null, el = document.getElementById('fcLista');
      if (el && F) { var pos = t.selectionStart; el.innerHTML = tabelaClientes(F); var n2 = document.getElementById('fcBusca'); if (n2) { n2.focus(); try { n2.setSelectionRange(pos, pos); } catch (x) { /* segue */ } } }
      return;
    }
    if (t.getAttribute && t.getAttribute('data-fcl') && S.lanc) {
      var k = t.getAttribute('data-fcl');
      S.lanc[k] = t.value;
      if (k === 'busca') { var r = document.getElementById('fcRes'); if (r) r.innerHTML = resultadosLanc(); }
      if (k === 'acr') { var cr = document.getElementById('fcCarr'); if (cr) cr.innerHTML = carrinhoLanc(); }
    }
  });

  /* ---------------- formulários ---------------- */
  document.addEventListener('submit', async function (e) {
    var f = e.target, tipo = f && f.getAttribute && f.getAttribute('data-fcform');
    if (!tipo) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var bt = f.querySelector('button[type=submit]'), txt = bt ? bt.textContent : '';
    function erro(m) { if (bt) { bt.disabled = false; bt.textContent = txt; } var n0 = f.querySelector('.fc-erro') || document.createElement('p'); n0.className = 'fc-erro vg-warn'; n0.textContent = '⚠️ ' + m; f.insertBefore(n0, f.firstChild); }
    if (f.senha && !f.senha.value) { var n1 = f.querySelector('.fc-erro') || document.createElement('p'); n1.className = 'fc-erro vg-warn'; n1.textContent = '⚠️ Digite a senha.'; f.insertBefore(n1, f.firstChild); f.senha.focus(); return; }
    if (bt) { bt.disabled = true; bt.textContent = 'Salvando…'; }
    try {
      if (tipo === 'lancar') {
        var L = S.lanc, itens = Object.keys(L.itens).map(function (id) { return { id: id, q: L.itens[id] }; });
        var acr = centavosDe(f.acr.value);
        if (!f.cliente.value) return erro('Escolha o cliente.');
        if (!itens.length) return erro('Coloque pelo menos um produto.');
        if (acr !== null && (isNaN(acr) || acr < 0)) return erro('Valor a mais inválido. Ex.: 5,00');
        var r = await FI.rpc('k10_fiado_lancar', { p: { cliente_id: f.cliente.value, loja: f.loja.value, itens: itens, acrescimo: acr || 0, vencimento: f.venc.value, obs: f.obs.value } });
        S.lanc = null;
        try { closeModal(); } catch (x) { /* segue */ }
        S.msg = '✅ Fiado ' + h(r.codigo) + ' lançado: ' + brl(r.total) + '. Agora deve ' + brl(r.saldo) + '. Data de pagamento: ' + h(dataBrAno(f.venc.value)) + '.';
        aviso('✅ Lançado no fiado: ' + brl(r.total));
        depoisDeMudar(); redesenhar(); return;
      }
      if (tipo === 'receber') {
        var v = centavosDe(f.valor.value);
        if (!v || isNaN(v) || v <= 0) return erro('Digite o valor recebido. Ex.: 50,00');
        var rr = await edge('fiado_pagar', { id: f.getAttribute('data-id'), valor: v, forma: f.forma.value, data: f.data.value || undefined, senha: f.senha.value, obs: f.obs.value || undefined });
        try { closeModal(); } catch (x) { /* segue */ }
        S.msg = '✅ Recebido ' + brl(v) + ' de ' + h(rr.cliente.nome) + (rr.pago_em ? ' (pago em ' + h(dataBrAno(rr.pago_em)) + ')' : '') + '. Agora deve ' + brl(rr.cliente.saldo) + '.';
        aviso('✅ Baixa de ' + brl(v) + ' no fiado.');
        depoisDeMudar(); redesenhar(); return;
      }
      if (tipo === 'corrigir' || tipo === 'excluir') {
        var mid = f.getAttribute('data-id'), corpo2 = { id: mid, senha: f.senha.value, motivo: f.motivo ? f.motivo.value : '' };
        if (tipo === 'corrigir') {
          corpo2.cliente_id = f.cliente.value; corpo2.vencimento = f.venc.value; corpo2.obs = f.obs.value;
          if (f.valor) {
            var vv = centavosDe(f.valor.value), lu = centavosDe(f.lucro.value);
            if (!vv || isNaN(vv) || vv <= 0) return erro('Valor inválido. Ex.: 150,00');
            if (lu !== null && (isNaN(lu) || lu < 0 || lu > vv)) return erro('O lucro tem que ficar entre zero e o valor.');
            corpo2.valor = vv; corpo2.lucro = lu === null ? '' : lu;
          }
        }
        var res = await FI.rpc(tipo === 'corrigir' ? 'k10_fiado_compra_corrigir' : 'k10_fiado_compra_excluir', { p: corpo2 });
        if (!res || res.ok === false) { if (f.senha) f.senha.value = ''; return erro((res && res.erro) || 'Não deu certo.'); }
        try { closeModal(); } catch (x) { /* segue */ }
        S.msg = tipo === 'corrigir' ? '✅ Fiado corrigido.' : res.apagada ? '✅ Dívida excluída.' : '✅ ' + brl(res.estorno) + ' tirado do fiado.';
        aviso(S.msg);
        depoisDeMudar(); redesenhar(); return;
      }
      if (tipo === 'divida') {
        var cid = f.getAttribute('data-id') || '', val = centavosDe(f.valor.value), luc = centavosDe(f.lucro.value);
        if (val !== null && (isNaN(val) || val <= 0)) return erro('Valor da dívida inválido. Ex.: 150,00');
        if (luc !== null && (isNaN(luc) || luc < 0 || (val && luc > val))) return erro('O lucro tem que ficar entre zero e o valor da dívida.');
        var lim = f.limite ? centavosDe(f.limite.value) : null;
        if (lim !== null && (isNaN(lim) || lim < 0)) return erro('Limite inválido. Ex.: 200,00');
        if (!cid && !val) {
          // cliente novo sem dívida: cadastro normal (igual ao balcão)
          await edge('fiado_cliente_salvar', { nome: f.nome.value, telefone: f.telefone.value, limite: lim === null ? undefined : lim, obs: f.cliente_obs.value });
          try { closeModal(); } catch (x) { /* segue */ }
          S.msg = '✅ Cliente ' + h(f.nome.value) + ' cadastrado.'; aviso('✅ Cliente cadastrado.');
          depoisDeMudar(); redesenhar(); return;
        }
        if (!val) return erro('Digite o valor que ele deve.');
        var corpo = { valor: val, lucro: luc === null ? '' : luc, vencimento: f.venc.value, loja: f.loja.value, obs: f.obs.value };
        if (cid) corpo.cliente_id = cid;
        else { corpo.nome = f.nome.value; corpo.telefone = f.telefone.value; corpo.limite = lim === null ? '' : lim; corpo.cliente_obs = f.cliente_obs.value; }
        await FI.rpc('k10_fiado_divida', { p: corpo });
        try { closeModal(); } catch (x) { /* segue */ }
        S.msg = '✅ Dívida de ' + brl(val) + ' lançada' + (cid ? '' : ' no cadastro de ' + h(f.nome.value)) + '. Sem mexer no estoque.';
        aviso('✅ Dívida antiga lançada.');
        depoisDeMudar(); redesenhar(); return;
      }
    } catch (err) {
      var m = (err && err.message) || 'Não deu certo.';
      if (err && err.dados && err.dados.precisa_senha) m = m || 'Digite a sua senha.';
      erro(m);
    }
  }, true);

  // primeira carga: o CEO recebe o aviso de atraso mesmo sem abrir a aba
  setTimeout(function () { if (ehCeo()) FI.carregar(false); }, 1500);
  try { if (staffTab === 'fiado') render(); } catch (e) { /* primeira tela */ }
})();
