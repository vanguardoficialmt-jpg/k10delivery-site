/* K10 Delivery · Fiado: dados e contas do CEO · 05/12/2026
   Carregado só no Portal da Equipe, depois do app.js e antes do visao-geral.js e do fiado-ceo.js.
   - Busca no banco (função k10_fiado_ceo, só o CEO) os clientes, as compras e os pagamentos do fiado.
   - Regra do dinheiro: venda no fiado NÃO conta no dia em que saiu. Ela conta no dia em que é paga.
     Cada pagamento quita as compras mais antigas do cliente primeiro; o lucro entra junto, na mesma proporção
     (pagou metade de uma compra de R$ 100 com R$ 30 de lucro → entra R$ 50 de venda e R$ 15 de lucro naquele dia).
   - Lucro de cada compra: venda do balcão = total − custo de hoje dos produtos (igual ao resto do portal), já com o
     "valor a mais"; dívida antiga = o lucro que o CEO informou (sem lucro informado, entra sem lucro).
   - Data de pagamento (vencimento) de cada compra; com acordo de parcelas ativo, valem as parcelas.
   Tudo aqui é só leitura e conta. Quem desenha é o visao-geral.js e o fiado-ceo.js (window.K10_FIADO). */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode')) !== 'equipe') return;

  var SB = window.K10_SB || {};
  var RPC = String(SB.url || '').replace(/\/+$/, '') + '/rest/v1/rpc/';
  var VALIDADE = 60000;

  function hojeLocal() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }); }
  function diaDe(iso) { return iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }) : ''; }
  function somarDias(dia, n) { var d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function entre(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }

  var F = window.K10_FIADO = {
    dados: null, erro: '', semBanco: false, em: 0, indo: false, promessa: null, ouvintes: [], versao: 0,
    hoje: function () { return (F.dados && F.dados.hoje) || hojeLocal(); },
    somarDias: somarDias, entre: entre, diaDe: diaDe
  };

  /** chama uma função do banco com o login do portal */
  F.rpc = async function (nome, corpo) {
    var api = window.K10_SB_API || {}, tk = null;
    try { tk = api.token ? await api.token() : null; } catch (e) { tk = null; }
    if (!tk) { var e0 = new Error('Sessão expirada. Entre de novo no portal.'); e0.status = 401; throw e0; }
    var r;
    try {
      r = await fetch(RPC + nome, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', apikey: SB.key || '', Authorization: 'Bearer ' + tk }, body: JSON.stringify(corpo || {}) });
    } catch (e) { var e1 = new Error('Sem conexão com o servidor agora.'); e1.rede = true; throw e1; }
    var tx = await r.text(), j = null;
    try { j = tx ? JSON.parse(tx) : null; } catch (e) { j = null; }
    if (!r.ok) {
      var msg = (j && (j.message || j.hint)) || ('Erro ' + r.status);
      var semFuncao = r.status === 404 || (j && j.code === 'PGRST202');
      if (semFuncao) msg = 'A atualização do fiado ainda não foi instalada no banco (supabase/k10_fiado_gestao.sql).';
      var e2 = new Error(msg); e2.status = r.status; e2.semFuncao = semFuncao; throw e2;
    }
    return j;
  };

  /** venda do balcão que na verdade era dívida antiga lançada como produto: não é venda nem "saiu no fiado" */
  F.ehDivida = function (id) { return !!(id && F._dividas && F._dividas[id]); };
  F.ouvir = function (fn) { if (typeof fn === 'function') F.ouvintes.push(fn); };
  function avisar() { F.ouvintes.forEach(function (fn) { try { fn(); } catch (e) { /* segue */ } }); }

  /** busca de novo quando o dado ficou velho (ou quando pedir forçado) */
  F.carregar = function (forcar) {
    if (F.indo) return F.promessa;
    if (!forcar && F.em && Date.now() - F.em < VALIDADE) return Promise.resolve(F.dados);
    F.indo = true;
    F.promessa = F.rpc('k10_fiado_ceo', {}).then(function (d) {
      F.dados = d; F.erro = ''; F.semBanco = false; F.versao++; F._calc = null;
      F._dividas = {};
      (d && d.movimentos || []).forEach(function (m) { if (m.tipo === 'compra' && m.origem === 'divida' && m.cobranca_id) F._dividas[m.cobranca_id] = 1; });
    }, function (e) {
      F.erro = (e && e.message) || 'Não consegui carregar o fiado.';
      F.semBanco = !!(e && e.semFuncao);
    }).then(function () { F.indo = false; F.em = Date.now(); avisar(); return F.dados; });
    return F.promessa;
  };
  /** pede para buscar de novo na próxima vez (depois de lançar ou receber) */
  F.velho = function () { F.em = 0; F._calc = null; };

  /* ---------------- custo e lucro de cada compra ---------------- */
  function produto(id) { try { return typeof item === 'function' ? item(id) : null; } catch (e) { return null; } }
  function custoUn(o, id) {
    var p = produto(id);
    if (p && typeof p.cost === 'number') return p.cost;
    var c = o && o.costs && o.costs[id];
    return typeof c === 'number' ? c : null;
  }
  /** custo da mercadoria de um pedido do portal (custo de hoje; sem ele, o gravado na venda) */
  F.custoPedido = function (o) {
    var c = 0, falta = 0;
    Object.keys((o && o.needs) || {}).forEach(function (id) {
      var q = Number(o.needs[id]) || 0, u = custoUn(o, id);
      if (u === null) falta += q; else c += u * q;
    });
    return { c: c, falta: falta };
  };
  /** parte de um pedido que foi para o fiado (venda toda no fiado ou a parte do fiado da venda dividida) */
  F.parteFiado = function (o) {
    if (!o) return 0;
    var t = Number(o.total) || 0;
    if (Array.isArray(o.payments) && o.payments.length) {
      var v = o.payments.reduce(function (a, p) { return a + (p && p.forma === 'fiado' ? Number(p.valor) || 0 : 0); }, 0);
      return Math.min(t, v);
    }
    return (o.fiado || o.payment === 'fiado') ? t : 0;
  };

  function pedidosPorId() {
    var m = {};
    try { (DB.orders || []).forEach(function (o) { if (o && o.id) m[o.id] = o; }); } catch (e) { /* sem pedidos */ }
    return m;
  }
  /** custo de uma compra do fiado. semCusto = não dá para saber (lucro fica zero) */
  function custoCompra(c, peds) {
    var v = Number(c.valor) || 0;
    if (c.origem === 'divida' || !c.cobranca_id) {
      return typeof c.custo === 'number' ? { custo: c.custo, semCusto: false, falta: 0 } : { custo: v, semCusto: true, falta: 0 };
    }
    var o = peds[c.cobranca_id];
    if (o) {
      var t = Number(o.total) || v, cp = F.custoPedido(o);
      return { custo: t ? Math.round(cp.c * v / t) : 0, semCusto: false, falta: cp.falta };
    }
    if (Array.isArray(c.itens) && c.itens.length) {
      var tot = Number(c.total) || v, cc = 0, falta = 0;
      c.itens.forEach(function (i) { var u = custoUn(null, i.id), q = Number(i.q) || 0; if (u === null) falta += q; else cc += u * q; });
      return { custo: tot ? Math.round(cc * v / tot) : 0, semCusto: false, falta: falta };
    }
    return { custo: v, semCusto: true, falta: 0 };
  }

  /* ---------------- acordo de parcelas (mesma conta da função k10-totem) ---------------- */
  function situacaoAcordo(a, pagoDepois, saldo, hoje) {
    var resta = Math.max(0, pagoDepois), quitado = saldo <= 0;
    var parcelas = (Array.isArray(a.parcelas) ? a.parcelas : []).map(function (x) {
      var valor = Math.round(Number(x.valor) || 0), pago = quitado ? valor : Math.min(valor, resta);
      resta -= Math.min(valor, resta);
      var venc = String(x.vencimento || '');
      return { n: Number(x.n) || 0, valor: valor, pago: pago, falta: valor - pago, vencimento: venc, vencida: pago < valor && venc < hoje };
    });
    var abertas = parcelas.filter(function (x) { return x.falta > 0; });
    return { id: a.id, valor: a.valor, criado_em: a.criado_em, parcelas: parcelas, abertas: abertas, proxima: abertas[0] || null, concluido: !abertas.length };
  }

  /* ---------------- a conta toda ---------------- */
  F.calcular = function () {
    if (!F.dados) return null;
    var nPed = 0, assin = 0;
    try {
      nPed = (DB.orders || []).length;
      (DB.products || []).forEach(function (p, i) { if (typeof p.cost === 'number') assin = (assin + p.cost * (i + 7)) % 2147483647; });
    } catch (e) { nPed = 0; }
    var chave = F.versao + ':' + nPed + ':' + assin;     // refaz quando chega fiado novo, pedido novo ou muda um custo
    if (F._calc && F._calc.chave === chave) return F._calc;

    var D = F.dados, hoje = F.hoje(), peds = pedidosPorId();
    var clientes = {}, compras = [], pecas = [], sobras = [];
    (D.clientes || []).forEach(function (c) {
      clientes[c.id] = {
        id: c.id, nome: c.nome, telefone: c.telefone || '', limite: c.limite || 0, bloqueado: !!c.bloqueado, obs: c.obs || '',
        saldo: c.saldo || 0, comprado: c.comprado || 0, pago: c.pago || 0, cobrado_em: c.cobrado_em || null,
        compras: [], pagamentos: [], perdoes: [], acordo: null, aberto: 0, lucroAberto: 0, atrasado: 0, atrasoDias: 0, venceLogo: 0,
        proxima: null, quitadas: 0, somaDias: 0, mediaDias: null, ultimoPg: null
      };
    });
    var movs = (D.movimentos || []).slice();
    movs.forEach(function (m) {
      var cli = clientes[m.cliente_id];
      if (!cli) return;
      if (m.tipo === 'compra') {
        var cc = custoCompra(m, peds), v = Number(m.valor) || 0;
        var o = m.cobranca_id ? peds[m.cobranca_id] : null;
        var comp = {
          id: m.id, cliente: cli, cobranca_id: m.cobranca_id || null, codigo: m.codigo || (o && o.code) || null, dia: m.dia || diaDe(m.em), em: m.em,
          valor: v, custo: cc.custo, lucro: v - cc.custo, semCusto: cc.semCusto, falta: cc.falta, loja: m.loja === 'k11' ? 'k11' : 'k10',
          origem: m.origem || (m.cobranca_id ? 'venda' : 'divida'), vencimento: m.vencimento || null, acrescimo: Number(m.acrescimo) || 0,
          itens: Array.isArray(m.itens) ? m.itens : null, obs: m.obs || '', por: m.por || '',
          aberto: v, quitadoEm: null, dias: null, pago: 0, perdoado: 0, corrigido_por: m.corrigido_por || null
        };
        cli.compras.push(comp); compras.push(comp);
      } else if (m.tipo === 'pagamento' || m.tipo === 'estorno') {
        var pg = { id: m.id, tipo: m.tipo, valor: Number(m.valor) || 0, dia: m.pago_em || m.dia || diaDe(m.em), em: m.em, forma: m.forma, loja: m.loja, por: m.por, obs: m.obs || '', ref: m.ref_id || null };
        // "tirado do fiado" pelo CEO (estorno de uma compra): sai daquela compra, sem virar venda
        if (m.tipo === 'estorno' && m.ref_id) cli.perdoes.push(pg); else cli.pagamentos.push(pg);
      }
    });

    Object.keys(clientes).forEach(function (k) {
      var cli = clientes[k];
      cli.compras.sort(function (a, b) { return a.em < b.em ? -1 : a.em > b.em ? 1 : 0; });
      cli.pagamentos.sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : (a.em < b.em ? -1 : 1); });
      cli.perdoes.forEach(function (p) {
        var c = cli.compras.filter(function (x) { return x.id === p.ref; })[0];
        if (!c) { cli.pagamentos.push(p); return; }
        var x = Math.min(c.aberto, p.valor);
        c.aberto -= x; c.perdoado += x; c.perdoadoEm = p.dia;
        if (p.valor > x) cli.pagamentos.push(Object.assign({}, p, { valor: p.valor - x }));
      });
      cli.pagamentos.sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : (a.em < b.em ? -1 : 1); });
      var i = 0;
      cli.pagamentos.forEach(function (p) {
        var resta = p.valor;
        cli.ultimoPg = p.dia;
        while (resta > 0 && i < cli.compras.length) {
          var c = cli.compras[i];
          if (c.aberto <= 0) { i++; continue; }
          var x = Math.min(c.aberto, resta), custo = c.valor ? Math.round(c.custo * x / c.valor) : 0;
          c.aberto -= x; c.pago += x; resta -= x;
          pecas.push({ dia: p.dia, valor: x, custo: custo, lucro: x - custo, loja: c.loja, compra: c, cliente: cli, estorno: p.tipo === 'estorno', forma: p.forma, semCusto: c.semCusto, origem: c.origem });
          if (c.aberto <= 0) {
            c.quitadoEm = p.dia; c.dias = Math.max(0, entre(c.dia, p.dia));
            if (p.tipo !== 'estorno') { cli.quitadas++; cli.somaDias += c.dias; }
            i++;
          }
        }
        if (resta > 0) sobras.push({ dia: p.dia, valor: resta, cliente: cli });
      });
      cli.mediaDias = cli.quitadas ? Math.round(cli.somaDias / cli.quitadas) : null;

      // em aberto, atraso e próxima data
      cli.compras.forEach(function (c) {
        if (c.aberto <= 0) return;
        cli.aberto += c.aberto;
        cli.lucroAberto += c.valor ? Math.round(c.lucro * c.aberto / c.valor) : 0;
      });
    });

    // acordos ativos (parcelas) mandam nas datas do cliente
    (D.acordos || []).forEach(function (a) {
      var cli = clientes[a.cliente_id];
      if (!cli) return;
      var pago = cli.pagamentos.filter(function (p) { return p.em >= a.criado_em; }).reduce(function (s, p) { return s + p.valor; }, 0);
      var s = situacaoAcordo(a, pago, cli.saldo, hoje);
      if (!s.concluido) cli.acordo = s;
    });

    var agenda = [];
    Object.keys(clientes).forEach(function (k) {
      var cli = clientes[k];
      if (cli.saldo <= 0) return;
      var itens = [];
      if (cli.acordo) {
        cli.acordo.abertas.forEach(function (x) { itens.push({ dia: x.vencimento, valor: x.falta, parcela: x.n + 'ª de ' + cli.acordo.parcelas.length }); });
        // o que passa do acordo (comprou de novo depois) fica nas datas das compras
        var fora = cli.saldo - cli.acordo.abertas.reduce(function (s, x) { return s + x.falta; }, 0);
        if (fora > 0) {
          var rest = fora;
          cli.compras.slice().reverse().forEach(function (c) {
            if (rest <= 0 || c.aberto <= 0) return;
            var x = Math.min(rest, c.aberto); rest -= x;
            itens.push({ dia: c.vencimento || somarDias(c.dia, (D.prazo || 30)), valor: x, compra: c });
          });
        }
      } else {
        cli.compras.forEach(function (c) { if (c.aberto > 0) itens.push({ dia: c.vencimento || somarDias(c.dia, (D.prazo || 30)), valor: c.aberto, compra: c }); });
      }
      itens.forEach(function (x) {
        x.cliente = cli;
        var d = entre(x.dia, hoje);
        if (d > 0) { cli.atrasado += x.valor; cli.atrasoDias = Math.max(cli.atrasoDias, d); }
        else if (entre(hoje, x.dia) <= 7) cli.venceLogo += x.valor;
        if (d <= 0 && (!cli.proxima || x.dia < cli.proxima)) cli.proxima = x.dia;
        agenda.push(x);
      });
    });
    agenda.sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : b.valor - a.valor; });

    var lista = Object.keys(clientes).map(function (k) { return clientes[k]; });
    var R = {
      chave: chave, hoje: hoje, prazo: D.prazo || 30, clientes: lista, porId: clientes, compras: compras, pecas: pecas, sobras: sobras, agenda: agenda,
      aReceber: lista.reduce(function (s, c) { return s + Math.max(0, c.saldo); }, 0),
      lucroAReceber: lista.reduce(function (s, c) { return s + (c.saldo > 0 ? c.lucroAberto : 0); }, 0),
      atrasado: lista.reduce(function (s, c) { return s + c.atrasado; }, 0),
      nAtrasados: lista.filter(function (c) { return c.atrasado > 0; }).length,
      venceLogo: lista.reduce(function (s, c) { return s + c.venceLogo; }, 0),
      devendo: lista.filter(function (c) { return c.saldo > 0; }).length
    };
    F._calc = R;
    return R;
  };

  /** o que o fiado entregou num intervalo de dias (de..ate inclusive): pagamentos já com custo e lucro */
  F.recebidoEntre = function (de, ate, loja) {
    var R = F.calcular(), r = { valor: 0, custo: 0, lucro: 0, n: 0, semCusto: 0, pecas: [] };
    if (!R) return r;
    R.pecas.forEach(function (p) {
      if (p.estorno || p.dia < de || p.dia > ate || (loja && p.loja !== loja)) return;
      r.valor += p.valor; r.custo += p.custo; r.lucro += p.lucro; r.n++; r.pecas.push(p);
      if (p.semCusto) r.semCusto += p.valor;
    });
    R.sobras.forEach(function (s) { if (s.dia >= de && s.dia <= ate && !loja) { r.valor += s.valor; r.custo += s.valor; } });
    return r;
  };
})();
