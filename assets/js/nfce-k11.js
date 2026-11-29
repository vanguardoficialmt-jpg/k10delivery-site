/* K10 Delivery · Cupom fiscal da K11 (NFC-e pela Focus NFe) · 28/11/2026
   Carregado só no Portal da Equipe, depois do app.js.
   - CEO e gerente da K11: aba "Cupom fiscal K11" com "Nova nota" e "Histórico de notas".
   - Emitir e cancelar pedem a senha do CEO para notas (conferida no servidor, nunca aqui).
   - Cancelar só até 30 minutos depois da autorização.
   - Preço, código de barras, NCM, CNPJ e endereço da K11 e o token da Focus NFe são decididos
     pela função k10-nfce no Supabase. O site só manda quais produtos e quantos.
   - Cadastro de produtos (Editar produto) ganha o campo "Código de barras". */
(function () {
  'use strict';
  if ((window.K10_MODE || document.documentElement.getAttribute('data-k10-mode')) !== 'equipe') return;

  var SB = window.K10_SB || {};
  var URL_FN = (window.K10_NFCE && window.K10_NFCE.url) ||
    (String(SB.url || '').replace(/\/+$/, '') + '/functions/v1/k10-nfce');
  var PAG = [['dinheiro', '💵 Dinheiro'], ['pix', '⚡ PIX'], ['debito', '💳 Débito'], ['credito', '💳 Crédito']];
  var PAG_TXT = { dinheiro: 'Dinheiro', pix: 'PIX', debito: 'Débito', credito: 'Crédito' };
  var MOTIVOS = ['Cliente desistiu da compra no balcão', 'Erro nos produtos ou nas quantidades',
    'Erro na forma de pagamento', 'Venda lançada em duplicidade'];
  var SIT = {
    autorizada: ['Autorizada', 'ok'], cancelada: ['Cancelada', 'bad'], recusada: ['Recusada', 'warning'],
    erro: ['Não emitida', 'warning'], processando: ['Processando', 'warning']
  };
  var DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

  var S = {
    aba: 'nova', cfg: null, prods: null, semCodigo: 0, semLista: [], carregadoEm: 0, carregando: false, erro: '', conciliado: false,
    cart: {}, busca: '', pag: 'dinheiro', recebido: '', cpf: '', ultima: null, chave: null, enviando: false,
    h: { per: 'hoje', mes: diaCuiaba().slice(0, 7), st: 'todas', busca: '', notas: null, carga: '', carregando: false, erro: '', de: '', ate: '' }
  };

  /* ---------------- utilidades ---------------- */
  function souGerente() { try { var u = user(); return !!u && u.role === 'gerente'; } catch (e) { return false; } }
  function souCeo() { try { return !!admin(); } catch (e) { return false; } }
  function podeUsar() { return souCeo() || souGerente(); }
  function novaChave() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function gtinOk(c) {
    if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(c) || /^0+$/.test(c)) return false;
    var n = c.split('').map(Number), dv = n.pop(), s = 0;
    n.reverse().forEach(function (d, i) { s += d * (i % 2 === 0 ? 3 : 1); });
    return (10 - (s % 10)) % 10 === dv;
  }
  function diaDe(iso) { return iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }) : ''; }
  function horaDe(iso) { return iso ? new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Cuiaba', hour: '2-digit', minute: '2-digit' }) : ''; }
  function somaDias(ymd, n) { var d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diaTxt(ymd) {
    var d = new Date(ymd + 'T12:00:00Z'), hoje = diaCuiaba();
    var nome = ymd === hoje ? 'Hoje' : ymd === somaDias(hoje, -1) ? 'Ontem' : DIAS[d.getUTCDay()];
    return nome.charAt(0).toUpperCase() + nome.slice(1) + ', ' + ymd.split('-').reverse().join('/');
  }
  function chaveBonita(c) { return String(c || '').replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 '); }
  function mmss(ms) { var s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function prazoMs(n) { return n && n.cancelar_ate ? new Date(n.cancelar_ate).getTime() - Date.now() : 0; }
  function linkExterno(url, txt, cls) {
    return url ? '<a class="' + (cls || 'mini-btn') + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + txt + '</a>' : '';
  }
  function rerender() {
    var a = document.activeElement, id = a && a.id, pos = null;
    try { pos = a && typeof a.selectionStart === 'number' ? a.selectionStart : null; } catch (e) { pos = null; }
    try { render(); } catch (e) { console.warn('render', e); }
    if (id) {
      var n = document.getElementById(id);
      if (n && n !== document.activeElement) { n.focus(); try { if (pos !== null) n.setSelectionRange(pos, pos); } catch (e) { /* select */ } }
    }
  }

  /* ---------------- conversa com a função k10-nfce ---------------- */
  async function api(acao, dados) {
    var T = window.K10_SB_API && window.K10_SB_API.token, tk = null;
    try { tk = T ? await T() : null; } catch (e) { tk = null; }
    if (!tk) { var e0 = new Error('Sua sessão expirou. Entre de novo no portal.'); e0.status = 401; throw e0; }
    var r;
    try {
      r = await fetch(URL_FN, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', apikey: SB.key || '', Authorization: 'Bearer ' + tk },
        body: JSON.stringify(Object.assign({ acao: acao }, dados || {}))
      });
    } catch (e) {
      var e1 = new Error('Sem conexão com a função de notas (k10-nfce). Confira a internet ou se a função foi publicada no Supabase.');
      e1.rede = true; throw e1;
    }
    var j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok) {
      var e2 = new Error((j && j.erro) || ('Erro ' + r.status + ' na função de notas.'));
      e2.status = r.status; e2.dados = j;
      if (r.status === 401 && acao !== 'papel') setTimeout(function () { if (window.k10Sair) window.k10Sair('Sessão expirada. Entre de novo.'); }, 1800);
      throw e2;
    }
    return j || {};
  }
  window.k10Nfce = {
    papel: async function () { var j = await api('papel'); return j.papel; },
    liberarGerente: function (login, nome, senha) { return api('equipe_gerente', { login: login, nome: nome, senha: senha || undefined }); }
  };

  async function carregarInicio(forcar) {
    if (S.carregando) return;
    if (!forcar && S.cfg && Date.now() - S.carregadoEm < 120000) return;
    if (!forcar && S.erro && Date.now() - (S.tentouEm || 0) < 30000) return;   // não fica repetindo quando dá erro
    S.carregando = true; S.erro = ''; S.tentouEm = Date.now();
    try {
      var j = await api('inicio');
      S.cfg = j.config || null; S.prods = j.produtos || []; S.semCodigo = j.sem_codigo || 0; S.semLista = j.sem_codigo_lista || []; S.carregadoEm = Date.now();
      // tira do cupom o que saiu da lista (ex.: código de barras apagado)
      Object.keys(S.cart).forEach(function (id) { if (!produto(id)) delete S.cart[id]; });
    } catch (e) {
      S.erro = e.message;
    } finally { S.carregando = false; rerender(); }
  }

  function periodo() {
    var hoje = diaCuiaba(), h = S.h;
    if (h.per === 'ontem') { var o = somaDias(hoje, -1); return [o, o]; }
    if (h.per === '7d') return [somaDias(hoje, -6), hoje];
    if (h.per === 'mes') return [hoje.slice(0, 8) + '01', hoje];
    if (h.per === 'escolher') {
      var m = /^\d{4}-\d{2}$/.test(h.mes) ? h.mes : hoje.slice(0, 7);
      var ult = somaDias(somaDias(m + '-01', 32).slice(0, 8) + '01', -1);
      return [m + '-01', ult > hoje ? hoje : ult];
    }
    return [hoje, hoje];
  }
  async function carregarHist(forcar) {
    var p = periodo(), chave = p.join('|');
    if (S.h.carregando || (!forcar && S.h.carga === chave && S.h.notas)) return;
    if (!forcar && S.h.erro && Date.now() - (S.h.tentouEm || 0) < 30000) return;
    S.h.carregando = true; S.h.erro = ''; S.h.tentouEm = Date.now();
    try {
      var j = await api('historico', { de: p[0], ate: p[1] });
      S.h.notas = j.notas || []; S.h.carga = chave; S.h.de = j.de; S.h.ate = j.ate;
      conciliar(S.h.notas);
    } catch (e) { S.h.erro = e.message; } finally { S.h.carregando = false; rerender(); }
  }
  function guardarNaLista(n) {
    if (!n) return;
    if (!S.h.notas) return;
    var i = S.h.notas.findIndex(function (x) { return x.id === n.id; });
    if (i >= 0) S.h.notas[i] = n; else if (diaDe(n.criado_em) >= (S.h.de || '') && diaDe(n.criado_em) <= (S.h.ate || '9999')) S.h.notas.unshift(n);
  }

  /* ---------------- cupom (nova nota) ---------------- */
  function produto(id) { return (S.prods || []).find(function (p) { return p.id === id; }) || null; }
  function linhas() {
    return Object.keys(S.cart).map(function (id) {
      var p = produto(id), q = S.cart[id];
      return p && q > 0 ? { p: p, q: q, total: p.preco * q } : null;
    }).filter(Boolean);
  }
  function totalCupom() { return linhas().reduce(function (a, l) { return a + l.total; }, 0); }
  function mexeu() { S.chave = null; }
  function somar(id, d) {
    var p = produto(id);
    if (!p) throw new Error('Produto fora da lista do cupom.');
    if (!p.pronto && d > 0) throw new Error(p.nome + ': falta ' + p.falta.join(', ') + ' no cadastro fiscal.');
    var q = Math.max(0, Math.min(999, (S.cart[id] || 0) + d));
    if (q) S.cart[id] = q; else delete S.cart[id];
    if (d > 0) S.ultima = null;
    mexeu();
  }

  function topo() {
    var c = S.cfg, amb = '';
    if (c) amb = c.ambiente === 'producao'
      ? '<span class="nf-amb prod">● Produção · nota com valor fiscal</span>'
      : '<span class="nf-amb teste">● Teste (homologação) · sem valor fiscal</span>';
    return '<div class="page-title nf-titulo"><div><h2>🧾 Cupom fiscal K11 · NFC-e</h2><p>Emitida pela Focus NFe com o CNPJ e o endereço da K11' +
      (c && c.cnpj ? ' (<b>' + esc(c.cnpj) + '</b>)' : '') + '. Só o gerente e o CEO emitem, e cada nota pede a senha do CEO.</p></div>' + amb + '</div>' +
      '<div class="nf-abas" role="tablist">' +
      '<button type="button" role="tab" data-nf="aba" data-v="nova" class="' + (S.aba === 'nova' ? 'on' : '') + '">🛒 Nova nota</button>' +
      '<button type="button" role="tab" data-nf="aba" data-v="hist" class="' + (S.aba === 'hist' ? 'on' : '') + '">📚 Histórico de notas</button></div>';
  }

  function avisosConfig() {
    var c = S.cfg, out = '';
    if (S.erro) out += notice('⚠️ ' + esc(S.erro) + ' ' + button('Tentar de novo', '', 'mini-btn', 'data-nf="recarregar"'), 'red');
    if (c && !c.pronto) {
      out += notice('⚠️ <b>A emissão ainda não está configurada no Supabase.</b> Falta: <b>' + c.faltando.map(esc).join(', ') +
        '</b>. ' + (souCeo() ? 'Veja o passo a passo no GitHub (supabase/NFCE-COMO-ATIVAR.md).' : 'Peça ao CEO para configurar.'), 'red');
    }
    return out;
  }

  function cartaoUltima() {
    var n = S.ultima;
    if (!n) return '';
    return '<section class="panel nf-ok"><div><span class="eyebrow">✅ NFC-e autorizada</span><h3>Nº ' + esc(n.numero || '—') + ' · série ' + esc(n.serie || '—') +
      ' · ' + money(n.total) + '</h3><p class="tiny muted">' + esc(PAG_TXT[n.pagamento] || n.pagamento) +
      (n.troco ? ' · <b>troco ' + money(n.troco) + '</b>' : '') + ' · ' + horaDe(n.autorizada_em || n.criado_em) +
      ' · pode cancelar até ' + horaDe(n.cancelar_ate) + '</p></div><div class="nf-acoes">' +
      linkExterno(n.danfe, '🖨️ Abrir cupom para imprimir', 'button small') +
      button('Ver no histórico', '', 'button small dark', 'data-nf="aba" data-v="hist"') +
      button('Nova venda', '', 'button small dark', 'data-nf="fechar-ultima"') + '</div></section>';
  }

  function telaNova() {
    if (!S.cfg && !S.erro) return avisosConfig() + '<section class="panel"><p class="muted">Carregando os produtos da K11…</p></section>';
    var termo = semAcentoBusca(S.busca), ls = linhas(), total = totalCupom();
    var lista = (S.prods || []).filter(function (p) {
      return !termo || semAcentoBusca(p.nome + ' ' + p.categoria).indexOf(termo) >= 0 || p.ean.indexOf(termo.replace(/\D/g, '') || '§') >= 0;
    });
    var proc = (S.h.notas || []).filter(function (n) { return n.status === 'processando'; }).length;
    var rec = S.pag === 'dinheiro' && S.recebido ? cents(S.recebido) : 0;
    var troco = rec > total ? rec - total : 0;
    var esquerda = '<section class="panel stack nf-prod"><div class="nf-cab"><h3>Produtos com código de barras</h3>' +
      button(S.carregando ? 'Atualizando…' : '↻ Atualizar', '', 'mini-btn', 'data-nf="recarregar"' + (S.carregando ? ' disabled' : '')) + '</div>' +
      '<label class="field">Leitor de código de barras<input id="nfBip" class="nf-bip" inputmode="numeric" autocomplete="off" placeholder="Passe o leitor ou digite o código e aperte Enter"></label>' +
      '<label class="field">Buscar pelo nome<input id="nfBusca" type="search" autocomplete="off" value="' + esc(S.busca) + '" placeholder="Ex.: Skol, Coca, gelo"></label>' +
      '<div class="nf-lista">' + (lista.length ? lista.map(function (p) {
        var q = S.cart[p.id] || 0;
        return '<div class="nf-item' + (p.pronto ? '' : ' off') + '"><div class="nf-nome"><b>' + esc(p.nome) + '</b><small>' + money(p.preco) +
          ' · cód. ' + esc(p.ean) + (p.estoque === null || p.estoque === undefined ? '' : ' · K11: ' + p.estoque + ' un.') +
          (p.pronto ? '' : ' · <span class="nf-falta">falta ' + esc(p.falta.join(', ')) + '</span>') + '</small></div>' +
          '<div class="nf-qtd">' + button('−', '', 'mini-btn', 'data-nf="menos" data-id="' + esc(p.id) + '"' + (q ? '' : ' disabled') + ' aria-label="Tirar 1 ' + esc(p.nome) + '"') +
          '<b>' + q + '</b>' + button('+', '', 'mini-btn', 'data-nf="mais" data-id="' + esc(p.id) + '"' + (p.pronto ? '' : ' disabled') + ' aria-label="Pôr 1 ' + esc(p.nome) + '"') + '</div></div>';
      }).join('') : '<p class="muted tiny">' + (S.prods && S.prods.length ? 'Nenhum produto com esse nome.' : 'Nenhum produto da K11 tem código de barras cadastrado ainda.') + '</p>') + '</div>' +
      listaSemCodigo() +
      '<p class="tiny muted">Cigarro e isqueiro não saem na nota da K11.</p></section>';

    var direita = '<section class="panel stack nf-cupom"><h3>Cupom</h3>' +
      (proc ? notice('⏳ Há ' + proc + ' nota(s) <b>processando</b>. Confira no Histórico antes de emitir de novo a mesma venda.', 'red') : '') +
      (ls.length ? ls.map(function (l) {
        return '<div class="nf-linha"><span>' + l.q + ' × ' + esc(l.p.nome) + '<small>' + money(l.p.preco) + ' cada</small></span><span class="nf-linha-d"><b>' + money(l.total) + '</b>' +
          button('−', '', 'mini-btn', 'data-nf="menos" data-id="' + esc(l.p.id) + '"') + button('+', '', 'mini-btn', 'data-nf="mais" data-id="' + esc(l.p.id) + '"') + '</span></div>';
      }).join('') : '<p class="muted tiny">Passe o leitor ou toque em “+” nos produtos.</p>') +
      '<div class="nf-total"><span>Total</span><b>' + money(total) + '</b></div>' +
      '<div class="nf-pags" role="radiogroup" aria-label="Forma de pagamento">' + PAG.map(function (x) {
        return '<button type="button" role="radio" aria-checked="' + (S.pag === x[0]) + '" class="' + (S.pag === x[0] ? 'on' : '') + '" data-nf="pag" data-v="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      (S.pag === 'dinheiro' ? '<label class="field">Dinheiro recebido (opcional, para o troco)<input id="nfRecebido" inputmode="decimal" autocomplete="off" value="' + esc(S.recebido) + '" placeholder="Ex.: 50,00"></label>' +
        (rec ? (rec < total ? '<p class="nf-troco bad">Faltam ' + money(total - rec) + '</p>' : '<p class="nf-troco">Troco: <b>' + money(troco) + '</b></p>') : '') : '') +
      (S.pag === 'debito' || S.pag === 'credito' ? '<p class="tiny muted">Passe na maquininha primeiro e confira se o valor é o mesmo do total.</p>' : '') +
      '<label class="field">CPF ou CNPJ na nota (só se o cliente pedir)<input id="nfCpf" inputmode="numeric" autocomplete="off" value="' + esc(S.cpf) + '" placeholder="Só números"></label>' +
      '<div class="form-actions">' + button('🧾 Emitir NFC-e', '', 'button', 'data-nf="emitir"' + (ls.length && S.cfg && S.cfg.pronto ? '' : ' disabled')) +
      (ls.length ? button('Limpar', '', 'button dark', 'data-nf="limpar"') : '') + '</div>' +
      '<p class="tiny muted">⏰ A nota sai com a data e a hora da emissão. Emita antes da mercadoria sair do balcão.</p></section>';

    return avisosConfig() + cartaoUltima() + '<div class="two-column nf-grid">' + esquerda + direita + '</div>';
  }
  /* produtos da K11 ainda sem código de barras: o CEO cadastra aqui mesmo, passando o leitor */
  function listaSemCodigo() {
    var L = S.semLista || [];
    if (!L.length) return '';
    return '<details class="nf-semcod"' + (S.semAberto ? ' open' : '') + '><summary data-nf="semcod-abrir"><b>📋 Sem código de barras (' + L.length + ')</b> <small class="muted">não aparecem no cupom</small></summary>' +
      (souCeo() ? '<p class="tiny muted">Passe o leitor no campo do produto (ou digite e aperte Enter). Ele entra no cupom em alguns segundos.</p>' : '<p class="tiny muted">Peça ao CEO para cadastrar o código de barras destes produtos.</p>') +
      '<div class="nf-semcod-lista">' + L.map(function (p) {
        return '<div class="nf-semcod-item"><span>' + esc(p.nome) + '<small>' + esc(p.categoria || '') + '</small></span>' +
          (souCeo() ? '<input class="nf-semcod-ean" data-nf-ean="' + esc(p.id) + '" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="Código de barras" aria-label="Código de barras de ' + esc(p.nome) + '">' : '') + '</div>';
      }).join('') + '</div></details>';
  }
  function salvarEanDaLista(input) {
    var pid = input.getAttribute('data-nf-ean'), v = digits(input.value), erro = eanProblema(pid, v);
    if (!v || !(S.semLista || []).some(function (x) { return x.id === pid; })) return;   // já salvo (Enter + saída do campo)
    if (erro) { toast(erro, true); input.select(); return; }
    fxInit();
    if (!DB.fiscal.produtos[pid]) DB.fiscal.produtos[pid] = { ncm: '', cest: '', csosn: '', cfop: '', pis: '', ean: '', ref: false, k11: true };
    DB.fiscal.produtos[pid].ean = v;
    save();
    var nome = ((S.semLista || []).find(function (x) { return x.id === pid; }) || {}).nome || pid;
    S.semLista = (S.semLista || []).filter(function (x) { return x.id !== pid; });
    S.semCodigo = Math.max(0, (S.semCodigo || 1) - 1);
    toast('Código salvo em ' + nome + '.');
    var prox = input.closest('.nf-semcod-item') && input.closest('.nf-semcod-item').nextElementSibling;
    var proxId = prox && prox.querySelector('[data-nf-ean]') && prox.querySelector('[data-nf-ean]').getAttribute('data-nf-ean');
    rerender();
    if (proxId) setTimeout(function () { var n = document.querySelector('[data-nf-ean="' + proxId + '"]'); if (n) n.focus(); }, 30);
    clearTimeout(S.tLista); S.tLista = setTimeout(function () { carregarInicio(true); }, 3500);
  }

  /* ---------------- nota autorizada vira venda do Balcão K11 (só CEO, só produção) ----------------
     Guarda número, série, chave e o link do XML na venda, baixa o estoque da K11 e entra no pacote do contador.
     Nota cancelada cancela a venda e devolve o estoque. Notas do gerente entram quando o CEO abre o histórico. */
  function vendaDaNota(n) { return (DB.orders || []).find(function (o) { return o.fiscal && o.fiscal.nfceId === n.id; }) || null; }
  function registrarVenda(n) {
    if (!souCeo() || !n || n.ambiente !== 'producao' || (n.status !== 'autorizada' && n.status !== 'cancelada')) return false;
    var o = vendaDaNota(n), mudou = false;
    if (!o) {
      try { fxInit(); } catch (e) { /* tabela fiscal */ }
      var lines = (n.itens || []).filter(function (i) { return item(i.id); }).map(function (i) {
        return { key: 'p:' + i.id, name: i.nome, q: i.q, price: i.preco, photo: i.id, components: [[i.id, i.q]] };
      });
      if (!lines.length) return false;
      var needs = {};
      lines.forEach(function (l) { needs[l.photo] = (needs[l.photo] || 0) + l.q; });
      Object.keys(needs).forEach(function (id) { var p = item(id); if (p && p.stock11 !== null && p.stock11 !== undefined) p.stock11 = Math.max(0, p.stock11 - needs[id]); });
      DB.fiscalSeq = (DB.fiscalSeq || 0) + 1;
      var quando = n.autorizada_em || n.criado_em, u = user() || {}, pag = FX_PAG[n.pagamento] || [n.pagamento, '', n.pagamento];
      o = {
        id: uid(), code: 'B11-' + String(DB.fiscalSeq).padStart(5, '0'),
        created: new Date(quando).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' }), dateKey: diaDe(quando),
        origin: 'balcao', unit: 'k11', delivery: 'retirada', payment: pag[2], customer: null, lines: lines, needs: needs,
        total: n.total, fee: 0, status: 'retirado', sellerId: u.id || null, shiftId: null, driverId: null,
        approvedBy: n.emitida_por || u.name || 'CEO', canceledBy: null,
        fiscal: {
          status: 'emitido', forma: n.pagamento, tPag: pag[1], cpf: n.cpf || '',
          emitente: Object.assign({}, (DB.fiscal && DB.fiscal.emitente) || {}),
          itens: lines.map(function (l) { return Object.assign({ id: l.photo }, fxProd(l.photo)); }),
          registradoEm: Date.now(), numero: n.numero, serie: n.serie, chave: n.chave, nfceId: n.id,
          xmlUrl: n.xml, danfe: n.danfe, autorizadaEm: n.autorizada_em
        }
      };
      DB.orders.unshift(o);
      mudou = true;
    }
    if (n.status === 'cancelada' && o.status !== 'cancelado') {
      Object.keys(o.needs || {}).forEach(function (pid) { var p = item(pid); if (p && p.stock11 !== null && p.stock11 !== undefined) p.stock11 += o.needs[pid]; });
      o.status = 'cancelado'; o.canceledBy = n.cancelada_por || 'CEO';
      o.canceledAt = new Date(n.cancelada_em || Date.now()).toLocaleDateString('pt-BR', { timeZone: 'America/Cuiaba' });
      o.fiscal = o.fiscal || {}; o.fiscal.canceladaNaSefaz = true; o.fiscal.justificativa = n.justificativa || ''; o.fiscal.xmlCancelUrl = n.xml_cancelamento || null;
      mudou = true;
    }
    return mudou;
  }
  function conciliar(notas) {
    if (!souCeo() || !notas || !notas.length) return;
    var mudou = false;
    notas.slice().reverse().forEach(function (n) { if (registrarVenda(n)) mudou = true; });
    if (mudou) { save(); }
  }
  /* uma vez por abertura do portal, depois que o banco carregou: confere os últimos 31 dias */
  function conciliarMes() {
    if (S.conciliado || !souCeo()) return;
    S.conciliado = true;
    setTimeout(async function () {
      if (window.__k10Bloq) return;
      try { var hoje = diaCuiaba(); var j = await api('historico', { de: somaDias(hoje, -30), ate: hoje }); conciliar(j.notas || []); } catch (e) { S.conciliado = false; }
    }, 10000);
  }

  function semAcentoBusca(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }

  /* ---------------- histórico de notas ---------------- */
  function filtradas() {
    var h = S.h, t = semAcentoBusca(h.busca), tn = t.replace(/\D/g, '');
    return (h.notas || []).filter(function (n) {
      if (h.st !== 'todas' && !(h.st === 'recusada' ? (n.status === 'recusada' || n.status === 'erro') : n.status === h.st)) return false;
      if (!t) return true;
      var txt = semAcentoBusca([n.numero, PAG_TXT[n.pagamento], n.emitida_por, (n.itens || []).map(function (i) { return i.nome; }).join(' '),
        money(n.total), n.justificativa].join(' '));
      return txt.indexOf(t) >= 0 || (tn.length >= 3 && String(n.chave || '').indexOf(tn) >= 0) || (tn && String(n.numero || '') === tn);
    });
  }

  function telaHist() {
    var h = S.h, p = periodo();
    var chips = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', '7 dias'], ['mes', 'Este mês'], ['escolher', 'Escolher mês']];
    var stChips = [['todas', 'Todas'], ['autorizada', 'Autorizadas'], ['cancelada', 'Canceladas'], ['recusada', 'Recusadas / não emitidas'], ['processando', 'Processando']];
    var todas = h.notas || [], lista = filtradas();
    var aut = todas.filter(function (n) { return n.status === 'autorizada'; }), can = todas.filter(function (n) { return n.status === 'cancelada'; });
    var rec = todas.filter(function (n) { return n.status === 'recusada' || n.status === 'erro'; });
    var soma = function (a) { return a.reduce(function (s, n) { return s + (n.total || 0); }, 0); };
    var porPag = {};
    aut.forEach(function (n) { porPag[n.pagamento] = (porPag[n.pagamento] || 0) + n.total; });

    var filtros = '<section class="panel stack nf-filtros"><div class="nf-cab"><h3>📚 Histórico de notas</h3><div class="nf-acoes">' +
      button(h.carregando ? 'Atualizando…' : '↻ Atualizar', '', 'mini-btn', 'data-nf="hist-recarregar"' + (h.carregando ? ' disabled' : '')) +
      button('⬇️ Excel do período', '', 'mini-btn', 'data-nf="hist-excel"' + (todas.length ? '' : ' disabled')) +
      (souCeo() ? button('⬇️ Vendido por produto', '', 'mini-btn', 'data-nf="hist-vendido" title="Planilha no formato do Fechamento K11 (Produto + Vendido)"' + (aut.length ? '' : ' disabled')) : '') + '</div></div>' +
      '<div class="nf-chips" aria-label="Período">' + chips.map(function (c) {
        return '<button type="button" data-nf="per" data-v="' + c[0] + '" class="' + (h.per === c[0] ? 'on' : '') + '">' + c[1] + '</button>';
      }).join('') + (h.per === 'escolher' ? '<input type="month" id="nfMes" value="' + esc(h.mes) + '" max="' + diaCuiaba().slice(0, 7) + '">' : '') + '</div>' +
      '<div class="nf-chips" aria-label="Situação">' + stChips.map(function (c) {
        var n = c[0] === 'todas' ? todas.length : c[0] === 'recusada' ? rec.length : todas.filter(function (x) { return x.status === c[0]; }).length;
        return '<button type="button" data-nf="st" data-v="' + c[0] + '" class="' + (h.st === c[0] ? 'on' : '') + '">' + c[1] + ' <small>' + n + '</small></button>';
      }).join('') + '</div>' +
      '<input id="nfHistBusca" type="search" class="input" autocomplete="off" value="' + esc(h.busca) + '" placeholder="Buscar por nº da nota, produto, valor, forma de pagamento ou chave">' +
      '<p class="tiny muted">Período: ' + p[0].split('-').reverse().join('/') + (p[1] !== p[0] ? ' a ' + p[1].split('-').reverse().join('/') : '') + '</p></section>';

    if (h.erro) return filtros + notice('⚠️ ' + esc(h.erro) + ' ' + button('Tentar de novo', '', 'mini-btn', 'data-nf="hist-recarregar"'), 'red');
    if (!h.notas) return filtros + '<section class="panel"><p class="muted">Carregando as notas…</p></section>';

    var kpis = '<div class="kpi-grid nf-kpis">' +
      kpi('Autorizadas', String(aut.length), money(soma(aut)) + ' em vendas') +
      kpi('Canceladas', String(can.length), money(soma(can))) +
      kpi('Recusadas / não emitidas', String(rec.length), rec.length ? 'veja o motivo em cada uma' : 'nenhuma') +
      kpi('Ticket médio', aut.length ? money(Math.round(soma(aut) / aut.length)) : '—', 'das autorizadas') + '</div>' +
      (aut.length ? '<p class="tiny muted nf-porpag">Autorizadas por pagamento: ' + Object.keys(porPag).map(function (k) {
        return '<b>' + esc(PAG_TXT[k] || k) + '</b> ' + money(porPag[k]);
      }).join(' · ') + '</p>' : '');

    if (!lista.length) return filtros + kpis + '<section class="panel empty-state"><strong>Nenhuma nota ' + (todas.length ? 'nesse filtro' : 'nesse período') + '</strong><p>As notas emitidas aparecem aqui, organizadas por dia.</p></section>';

    var grupos = {}, ordem = [];
    lista.forEach(function (n) { var d = diaDe(n.criado_em); if (!grupos[d]) { grupos[d] = []; ordem.push(d); } grupos[d].push(n); });
    var corpo = ordem.map(function (d) {
      var g = grupos[d], ga = g.filter(function (n) { return n.status === 'autorizada'; });
      return '<section class="nf-dia"><h3 class="nf-dia-h"><span>' + esc(diaTxt(d)) + '</span><small>' + g.length + ' nota(s) · ' + money(soma(ga)) + ' autorizado</small></h3>' +
        g.map(cartaoNota).join('') + '</section>';
    }).join('');
    return filtros + kpis + corpo;
  }

  function cartaoNota(n) {
    var s = SIT[n.status] || [n.status, ''], ms = prazoMs(n), aberto = !!S.h.abertos && S.h.abertos[n.id];
    var itens = (n.itens || []).map(function (i) { return i.q + '× ' + i.nome; }).join(', ');
    var titulo = n.numero ? 'NFC-e nº ' + esc(n.numero) + ' <small>série ' + esc(n.serie || '—') + '</small>' : 'Tentativa sem número';
    var acoes = linkExterno(n.danfe, '🖨️ Ver cupom') + linkExterno(n.xml, '⬇️ XML') +
      (n.status === 'cancelada' ? linkExterno(n.xml_cancelamento, '⬇️ XML do cancelamento') : '') +
      (n.status === 'autorizada' && ms > 0 ? button('Cancelar · <span data-nf-prazo="' + esc(n.cancelar_ate) + '">' + mmss(ms) + '</span>', '', 'mini-btn nf-cancelar', 'data-nf="cancelar" data-id="' + esc(n.id) + '"') : '') +
      (n.status === 'processando' ? button('Conferir agora', '', 'mini-btn', 'data-nf="conferir" data-id="' + esc(n.id) + '"') : '') +
      button(aberto ? 'Fechar detalhes' : 'Detalhes', '', 'mini-btn', 'data-nf="detalhes" data-id="' + esc(n.id) + '" aria-expanded="' + !!aberto + '"');
    var det = !aberto ? '' : '<div class="nf-det">' +
      '<table class="data-table"><tr><th>Produto</th><th>Qtd</th><th>Unit.</th><th>Total</th></tr>' + (n.itens || []).map(function (i) {
        return '<tr><td>' + esc(i.nome) + '<br><small class="muted">cód. ' + esc(i.ean || '') + ' · NCM ' + esc(i.ncm || '') + '</small></td><td>' + i.q + '</td><td>' + money(i.preco) + '</td><td>' + money(i.total) + '</td></tr>';
      }).join('') + '</table>' +
      '<p class="tiny">Pagamento: <b>' + esc(PAG_TXT[n.pagamento] || n.pagamento) + '</b>' + (n.recebido ? ' · recebido ' + money(n.recebido) + ' · troco ' + money(n.troco || 0) : '') +
      (n.cpf ? ' · CPF/CNPJ ' + esc(n.cpf) : ' · consumidor sem CPF') + '</p>' +
      '<p class="tiny">Emitida por <b>' + esc(n.emitida_por || '—') + '</b> em ' + esc(new Date(n.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' })) +
      (n.ambiente === 'homologacao' ? ' · <b>teste (sem valor fiscal)</b>' : '') + '</p>' +
      (n.chave ? '<p class="tiny">Chave de acesso: <code class="nf-chave">' + esc(chaveBonita(n.chave)) + '</code></p>' : '') +
      (n.status === 'cancelada' ? '<p class="tiny">Cancelada por <b>' + esc(n.cancelada_por || '—') + '</b> às ' + horaDe(n.cancelada_em) + ' · motivo: ' + esc(n.justificativa || '—') + '</p>' : '') +
      (n.mensagem ? '<p class="tiny muted">Sefaz: ' + esc(n.mensagem) + '</p>' : '') +
      (n.consulta ? '<p class="tiny">' + linkExterno(n.consulta, 'Consultar na Sefaz', 'link-btn') + '</p>' : '') + '</div>';
    return '<article class="nf-nota st-' + esc(n.status) + '"><div class="nf-nota-top"><div><b>' + titulo + '</b><small class="muted"> · ' + horaDe(n.criado_em) + '</small></div>' +
      '<span class="pill ' + s[1] + '">' + s[0] + '</span></div>' +
      '<p class="nf-itens">' + esc(itens) + '</p>' +
      ((n.status === 'recusada' || n.status === 'erro') && n.mensagem ? '<p class="nf-motivo">' + esc(n.mensagem) + '</p>' : '') +
      '<div class="nf-nota-pe"><span>' + esc(PAG_TXT[n.pagamento] || n.pagamento) + (n.troco ? ' · troco ' + money(n.troco) : '') + ' · ' + esc(n.emitida_por || '') + '</span><b>' + money(n.total) + '</b></div>' +
      '<div class="nf-acoes">' + acoes + '</div>' + det + '</article>';
  }

  async function excelHist() {
    var lista = filtradas();
    if (!lista.length) throw new Error('Nenhuma nota para exportar.');
    var cab = ['Data', 'Hora', 'Número', 'Série', 'Situação', 'Pagamento', 'Valor', 'Troco', 'CPF/CNPJ', 'Itens', 'Chave de acesso', 'Emitida por', 'Cancelada em', 'Motivo / mensagem'];
    var rows = [cab.map(function (t) { return H(t); })].concat(lista.slice().reverse().map(function (n) {
      return [diaDe(n.criado_em).split('-').reverse().join('/'), horaDe(n.criado_em), n.numero || '', n.serie || '', (SIT[n.status] || [n.status])[0],
        PAG_TXT[n.pagamento] || n.pagamento, M(n.total), M(n.troco || 0), n.cpf || '', (n.itens || []).map(function (i) { return i.q + 'x ' + i.nome; }).join(' / '),
        n.chave || '', n.emitida_por || '', n.cancelada_em ? new Date(n.cancelada_em).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' }) : '',
        n.status === 'cancelada' ? (n.justificativa || '') : (n.status === 'autorizada' ? '' : (n.mensagem || ''))];
    }));
    var p = periodo();
    await buildXlsx([{ name: 'Relação NFC-e K11', rows: rows, freeze: 1, widths: [11, 7, 9, 6, 13, 11, 11, 9, 16, 50, 50, 18, 18, 40] }], 'K11-NFCe-' + p[0] + '_a_' + p[1] + '.xlsx');
  }

  /** planilha no formato do "Fechamento K11" (colunas Produto e Vendido): só notas autorizadas do período */
  async function excelVendido() {
    var soma = {};
    (S.h.notas || []).filter(function (n) { return n.status === 'autorizada'; }).forEach(function (n) {
      (n.itens || []).forEach(function (i) {
        var k = i.id || i.nome;
        if (!soma[k]) soma[k] = { id: i.id || '', nome: i.nome, q: 0, v: 0 };
        soma[k].q += Number(i.q) || 0; soma[k].v += Number(i.total) || 0;
      });
    });
    var lista = Object.keys(soma).map(function (k) { return soma[k]; }).sort(function (a, b) { return b.q - a.q; });
    if (!lista.length) throw new Error('Nenhuma nota autorizada no período.');
    var p = periodo();
    await buildXlsx([{ name: 'Vendido K11', freeze: 1, widths: [40, 10, 14, 18],
      rows: [[H('Produto'), H('Vendido'), H('Valor'), H('ID')]].concat(lista.map(function (x) { return [x.nome, x.q, M(x.v), x.id]; })) }],
      'K11-vendido-por-produto-' + p[0] + '_a_' + p[1] + '.xlsx');
  }

  /* ---------------- janelas: emitir e cancelar ---------------- */
  function abrirEmitir() {
    var ls = linhas(), total = totalCupom();
    if (!ls.length) throw new Error('Adicione produtos ao cupom.');
    if (!S.cfg || !S.cfg.pronto) throw new Error('A emissão ainda não está configurada no Supabase.');
    var rec = S.pag === 'dinheiro' && S.recebido ? cents(S.recebido) : 0;
    if (rec && rec < total) throw new Error('O dinheiro recebido é menor que o total.');
    var doc = digits(S.cpf);
    if (doc && !(validCPF(doc) || validCNPJ(doc))) throw new Error('CPF ou CNPJ do cliente inválido.');
    if (!S.chave) S.chave = novaChave();
    popup('Emitir NFC-e da K11',
      '<form id="nfEmitirForm" class="stack" autocomplete="off">' +
      (S.cfg.ambiente !== 'producao' ? notice('Ambiente de <b>teste</b>: a nota não tem valor fiscal.') : '') +
      '<div class="nf-resumo">' + ls.map(function (l) { return '<div class="nf-linha"><span>' + l.q + ' × ' + esc(l.p.nome) + '</span><b>' + money(l.total) + '</b></div>'; }).join('') +
      '<div class="nf-total"><span>Total</span><b>' + money(total) + '</b></div>' +
      '<p class="tiny">Pagamento: <b>' + esc(PAG_TXT[S.pag]) + '</b>' + (rec ? ' · recebido ' + money(rec) + ' · troco <b>' + money(rec - total) + '</b>' : '') +
      (doc ? ' · CPF/CNPJ na nota' : ' · sem CPF') + '</p></div>' +
      campoSenha('O CEO digita aqui') +
      '<div id="nfMsg" role="alert"></div>' +
      '<button type="submit" class="button block" id="nfEmitirBtn">Autorizar e emitir</button></form>');
    setTimeout(function () { var i = document.getElementById('nfSenha'); if (i) i.focus(); }, 30);
  }

  /* campo da senha já com o "olhinho": o app não precisa mexer nele depois que a janela abre */
  function campoSenha(dica) {
    return '<label class="field">Senha do CEO para notas<span class="pw-wrap"><input type="password" name="nfSenhaCeo" id="nfSenha" required maxlength="200" autocomplete="new-password" data-eye="1"' +
      (dica ? ' placeholder="' + esc(dica) + '"' : '') + '><button type="button" class="pw-eye" data-nf="olho" aria-label="Mostrar senha">' +
      '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>';
  }

  function msgModal(html, ruim) {
    var m = document.getElementById('nfMsg');
    if (m) m.innerHTML = html ? '<div class="notice ' + (ruim ? 'red' : 'good') + '">' + html + '</div>' : '';
  }

  async function enviarEmissao(f) {
    if (S.enviando) return;
    var campo = f.querySelector('[name=nfSenhaCeo]'), senha = campo ? campo.value : '';
    if (campo) campo.value = '';
    if (!senha) { msgModal('Digite a senha do CEO.', true); if (campo) campo.focus(); return; }
    var btn = document.getElementById('nfEmitirBtn');
    S.enviando = true; if (btn) { btn.disabled = true; btn.textContent = 'Emitindo na Sefaz…'; } msgModal('');
    try {
      var j = await api('emitir', {
        chave: S.chave,
        itens: linhas().map(function (l) { return { id: l.p.id, q: l.q }; }),
        pagamento: S.pag,
        recebido: S.pag === 'dinheiro' && S.recebido ? cents(S.recebido) : undefined,
        cpf: digits(S.cpf) || undefined,
        senha: senha
      });
      var n = j.nota;
      guardarNaLista(n);
      if (n && n.status === 'autorizada') {
        if (registrarVenda(n)) save();
        closeModal();
        S.ultima = n; S.cart = {}; S.recebido = ''; S.cpf = ''; S.chave = null;
        toast('✅ NFC-e nº ' + (n.numero || '') + ' autorizada.');
        rerender();
        setTimeout(function () { var b = document.getElementById('nfBip'); if (b) b.focus(); }, 60);
        return;
      }
      if (n && n.status === 'processando') {
        msgModal('⏳ <b>A Sefaz ainda não respondeu.</b> Não faça a venda de novo: toque em “Autorizar e emitir” daqui a pouco para conferir a mesma nota, ou veja no Histórico.', true);
      } else {
        S.chave = null;
        msgModal('❌ <b>Nota não autorizada.</b> ' + esc((n && n.mensagem) || 'Sem resposta.') + '<br>Corrija e tente de novo.', true);
      }
    } catch (e) {
      msgModal('❌ ' + esc(e.message), true);
      var s2 = document.getElementById('nfSenha'); if (s2) s2.focus();
    } finally {
      S.enviando = false;
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = 'Autorizar e emitir'; }
    }
  }

  function abrirCancelar(id) {
    var n = (S.h.notas || []).find(function (x) { return x.id === id; });
    if (!n) throw new Error('Nota não encontrada. Atualize o histórico.');
    if (prazoMs(n) <= 0) throw new Error('Passou o prazo de 30 minutos para cancelar esta nota.');
    popup('Cancelar NFC-e nº ' + (n.numero || ''),
      '<form id="nfCancelarForm" class="stack" autocomplete="off"><input type="hidden" name="id" value="' + esc(n.id) + '">' +
      '<p class="page-summary">' + money(n.total) + ' · ' + esc(PAG_TXT[n.pagamento] || n.pagamento) + ' · emitida às ' + horaDe(n.autorizada_em || n.criado_em) +
      '. Prazo para cancelar: <b data-nf-prazo="' + esc(n.cancelar_ate) + '">' + mmss(prazoMs(n)) + '</b>.</p>' +
      '<fieldset class="nf-motivos"><legend>Motivo do cancelamento</legend>' + MOTIVOS.map(function (m, i) {
        return '<label><input type="radio" name="motivo" value="' + esc(m) + '"' + (i ? '' : ' checked') + '> ' + esc(m) + '</label>';
      }).join('') + '<label><input type="radio" name="motivo" value="outro"> Outro motivo</label>' +
      '<textarea name="outro" rows="2" maxlength="255" placeholder="Escreva o motivo (mínimo 15 letras)"></textarea></fieldset>' +
      (n.pagamento !== 'dinheiro' ? notice('Lembre de estornar o valor na maquininha ou no PIX, se o cliente já pagou.') : '') +
      campoSenha('') +
      '<div id="nfMsg" role="alert"></div>' +
      '<button type="submit" class="button block red" id="nfCancelarBtn">Cancelar a nota na Sefaz</button></form>');
    setTimeout(function () { var i = document.getElementById('nfSenha'); if (i) i.focus(); }, 30);
  }

  async function enviarCancelamento(f) {
    if (S.enviando) return;
    var id = f.querySelector('[name=id]').value, escolha = (f.querySelector('[name=motivo]:checked') || {}).value || '';
    var motivo = escolha === 'outro' ? String(f.querySelector('[name=outro]').value || '').trim() : escolha;
    if (motivo.length < 15) { msgModal('Escreva o motivo com pelo menos 15 letras.', true); return; }
    var campo = f.querySelector('[name=nfSenhaCeo]'), senha = campo ? campo.value : '';
    if (campo) campo.value = '';
    if (!senha) { msgModal('Digite a senha do CEO.', true); if (campo) campo.focus(); return; }
    var btn = document.getElementById('nfCancelarBtn');
    S.enviando = true; if (btn) { btn.disabled = true; btn.textContent = 'Cancelando na Sefaz…'; } msgModal('');
    try {
      var j = await api('cancelar', { id: id, motivo: motivo, senha: senha });
      guardarNaLista(j.nota);
      if (registrarVenda(j.nota)) save();
      if (S.ultima && S.ultima.id === id) S.ultima = null;
      closeModal(); toast('Nota nº ' + ((j.nota && j.nota.numero) || '') + ' cancelada.'); rerender();
    } catch (e) {
      msgModal('❌ ' + esc(e.message), true);
      var s2 = document.getElementById('nfSenha'); if (s2) s2.focus();
    } finally {
      S.enviando = false;
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = 'Cancelar a nota na Sefaz'; }
    }
  }

  /* ---------------- painel do CEO: configuração ---------------- */
  function painelConfig() {
    var c = S.cfg;
    if (!c) return '';
    var cnpjSite = digits((DB.settings && DB.settings.cnpj) || ''), cnpjFn = digits(c.cnpj || '');
    var dif = cnpjSite.length === 14 && cnpjFn.length === 14 && cnpjSite !== cnpjFn;
    return '<details class="panel nf-config"><summary><b>⚙️ Configuração da emissão (só CEO)</b> ' + (c.pronto ? '✅ pronta' : '⚠️ incompleta') + '</summary><div class="stack" style="margin-top:12px">' +
      '<div class="summary"><span>Ambiente</span><b>' + (c.ambiente === 'producao' ? 'Produção (vale como nota)' : 'Teste · homologação') + '</b></div>' +
      '<div class="summary"><span>CNPJ do emitente (K11)</span><b>' + esc(c.cnpj || 'não configurado') + '</b></div>' +
      '<div class="summary"><span>Impostos</span><b>' + esc(c.tributacao_texto || '') + '</b></div>' +
      '<div class="summary"><span>Cancelamento</span><b>até ' + (c.prazo_cancelar_min || 30) + ' minutos, com a senha do CEO</b></div>' +
      (dif ? notice('⚠️ O CNPJ dos dados da empresa no site é diferente do CNPJ configurado para as notas. As notas saem sempre com o CNPJ acima (K11).', 'red') : '') +
      notice('O token da Focus NFe, o CNPJ da K11 e a senha do CEO para notas ficam só nos <b>Secrets</b> da função <code>k10-nfce</code> no Supabase. A razão social, a inscrição estadual e o endereço da K11 vêm do cadastro da empresa no painel da Focus NFe (junto com o certificado A1 e o CSC).') +
      '</div></details>';
  }
  function notaTributacao() {
    var c = S.cfg;
    if (!c) return '';
    if (c.tributacao === 'simples') return notice('🧾 <b>Impostos no padrão simples:</b> toda nota sai com <b>CSOSN 102 e CFOP 5102</b>. Da tabela abaixo só vão para a nota o <b>NCM</b> e o <b>código de barras</b>.');
    return notice('🧾 <b>Impostos pela tabela abaixo</b> (padrão do contador: <b>CSOSN 500 · CFOP 5405 · PIS/COFINS 08</b>). Campo vazio usa esse padrão. <b>Produto sem NCM ou sem CEST não sai na nota.</b>');
  }

  /* ---------------- telas no portal ---------------- */
  function tela() {
    if (!podeUsar()) return notice('Somente o gerente e o CEO usam o cupom fiscal da K11.');
    carregarInicio(false);
    if (S.aba === 'hist') carregarHist(false);
    else if (!S.h.notas && !S.h.carregando) carregarHist(false);
    return '<div class="nf">' + topo() + (S.aba === 'hist' ? telaHist() : telaNova()) + '</div>';
  }

  var _fiscal = staffFiscal;
  staffFiscal = function () {
    if (!podeUsar()) return _fiscal.apply(this, arguments);
    var h = tela();
    if (souCeo()) {
      h += painelConfig();
      try { fxInit(); h += '<h3 class="dashboard-sub">🏷️ Cadastro fiscal dos produtos (só CEO)</h3>' + notaTributacao() + fxProdutosPanel(); } catch (e) { console.warn('fiscal', e); }
      try {
        var vendas = fxVendas(fxMonth), validas = vendas.filter(function (o) { return o.status !== 'cancelado'; });
        var soma = validas.reduce(function (a, o) { return a + o.total; }, 0);
        h += '<h3 class="dashboard-sub">📦 Pacote do contador</h3><section class="panel nf-mes"><label class="field">Mês do pacote<input type="month" id="fxMes" value="' + esc(fxMonth) + '" max="' + diaCuiaba().slice(0, 7) + '"></label>' +
          '<p class="tiny muted">' + validas.length + ' venda(s) do balcão K11 com cupom neste mês · ' + money(soma) + '. Cada NFC-e autorizada vira uma venda do balcão e baixa o estoque da K11.</p></section>' +
          fxPacotePanel(validas, soma).replace('Os XMLs oficiais dos cupons entram no pacote quando o serviço de emissão estiver conectado.', 'Os XMLs oficiais das NFC-e (e dos cancelamentos) entram no pacote automaticamente.');
      } catch (e) { console.warn('pacote', e); }
      conciliarMes();
    }
    return h;
  };

  function paginaGerente() {
    var u = user(), abas = [['fiscal', '🧾 Cupom fiscal K11'], ['security', '🔐 Segurança']];
    if (!abas.some(function (a) { return a[0] === staffTab; })) staffTab = 'fiscal';
    return '<div class="page"><div class="staff-header"><div><span class="eyebrow">' + esc(UNITS.k11) + ' · Gerente K11</span><h1>' + esc(u.name) +
      '</h1><p>Portal da equipe K10 · ' + now() + '</p></div>' + button('Sair', 'logout', 'button dark') + '</div>' +
      '<div class="tab-bar">' + abas.map(function (a) { return '<button data-action="tab" data-id="' + a[0] + '" class="' + (staffTab === a[0] ? 'active' : '') + '">' + a[1] + '</button>'; }).join('') + '</div>' +
      '<div class="staff-layout">' + (staffTab === 'security' ? staffSecurity() : staffFiscal()) + '</div></div>';
  }

  var _staff = staff;
  staff = function () {
    var u = null;
    try { u = user(); } catch (e) { u = null; }
    if (u && u.role === 'gerente') return paginaGerente();
    var h = _staff.apply(this, arguments);
    return h.replace('🧾 Balcão K11 (sem NFC-e)', '🧾 Cupom fiscal K11');
  };
  if (typeof fxPacote === 'function') {
    var _pacote = fxPacote;
    fxPacote = async function () {
      var comNota = fxVendas(fxMonth).filter(function (o) { return o.fiscal && o.fiscal.nfceId; });
      var extras = [];
      if (comNota.length) {
        var j = await api('xmls', { ids: comNota.map(function (o) { return o.fiscal.nfceId; }) });
        extras = j.xmls || [];
        var faltam = comNota.length - extras.filter(function (x) { return x.xml; }).length;
        if (faltam > 0) toast(faltam + ' XML(s) não vieram da Focus NFe agora. Gere o pacote de novo mais tarde.', true);
      }
      var porId = {};
      extras.forEach(function (x) { porId[x.id] = x; });
      var original = DB.orders, base = 'K11-contador-' + fxMonth, gerar = JSZip.prototype.generateAsync;
      DB.orders = original.map(function (o) {
        var x = o.fiscal && o.fiscal.nfceId && porId[o.fiscal.nfceId];
        return x && x.xml ? Object.assign({}, o, { fiscal: Object.assign({}, o.fiscal, { xml: x.xml }) }) : o;
      });
      JSZip.prototype.generateAsync = function () {
        var z = this;
        extras.forEach(function (x) { if (x.xml_cancelamento) z.file(base + '/' + (x.chave || x.id) + '-cancelamento.xml', x.xml_cancelamento); });
        return gerar.apply(this, arguments);
      };
      try { return await _pacote.apply(this, arguments); } finally { DB.orders = original; JSZip.prototype.generateAsync = gerar; }
    };
  }

  var _papel = roleLabel;
  roleLabel = function (r) { return r === 'gerente' ? 'Gerente K11' : _papel.apply(this, arguments); };
  try {
    if (Array.isArray(ROLE_CARDS) && !ROLE_CARDS.some(function (r) { return r[0] === 'gerente'; })) {
      ROLE_CARDS.splice(1, 0, ['gerente', '🧾', 'Gerente K11', 'Cupom fiscal (NFC-e) e histórico de notas da K11']);
    }
  } catch (e) { /* sem cartões */ }

  /* ---------------- cliques, digitação e formulários ---------------- */
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-nf]');
    if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var a = b.dataset.nf, v = b.dataset.v, id = b.dataset.id;
    try {
      if (a === 'aba') { S.aba = v === 'hist' ? 'hist' : 'nova'; if (S.aba === 'hist') carregarHist(true); rerender(); window.scrollTo({ top: 0 }); return; }
      if (a === 'olho') {
        var campo = b.parentNode && b.parentNode.querySelector('input');
        if (campo) { var mostrar = campo.type === 'password'; campo.type = mostrar ? 'text' : 'password'; b.classList.toggle('on', mostrar); b.setAttribute('aria-label', mostrar ? 'Esconder senha' : 'Mostrar senha'); campo.focus(); }
        return;
      }
      if (a === 'semcod-abrir') { S.semAberto = !S.semAberto; rerender(); return; }
      if (a === 'recarregar') { carregarInicio(true); return; }
      if (a === 'mais') { somar(id, 1); rerender(); return; }
      if (a === 'menos') { somar(id, -1); rerender(); return; }
      if (a === 'limpar') { S.cart = {}; S.recebido = ''; S.cpf = ''; mexeu(); rerender(); return; }
      if (a === 'pag') { S.pag = PAG_TXT[v] ? v : 'dinheiro'; mexeu(); rerender(); return; }
      if (a === 'emitir') { abrirEmitir(); return; }
      if (a === 'fechar-ultima') { S.ultima = null; rerender(); setTimeout(function () { var x = document.getElementById('nfBip'); if (x) x.focus(); }, 40); return; }
      if (a === 'per') { S.h.per = v; S.h.notas = null; carregarHist(true); rerender(); return; }
      if (a === 'st') { S.h.st = v; rerender(); return; }
      if (a === 'hist-recarregar') { carregarHist(true); return; }
      if (a === 'hist-excel') { await excelHist(); return; }
      if (a === 'hist-vendido') { await excelVendido(); return; }
      if (a === 'detalhes') { S.h.abertos = S.h.abertos || {}; S.h.abertos[id] = !S.h.abertos[id]; rerender(); return; }
      if (a === 'cancelar') { abrirCancelar(id); return; }
      if (a === 'conferir') {
        b.disabled = true;
        var j = await api('consultar', { id: id });
        guardarNaLista(j.nota);
        if (registrarVenda(j.nota)) save();
        toast(j.nota && j.nota.status === 'autorizada' ? '✅ Nota autorizada.' : j.nota && j.nota.status === 'processando' ? '⏳ Ainda processando. Confira de novo em instantes.' : 'Situação: ' + ((SIT[j.nota && j.nota.status] || ['—'])[0]));
        rerender(); return;
      }
    } catch (err) {
      toast(err.message || 'Algo deu errado.', true);
      if (b.isConnected) b.disabled = false;
    }
  }, true);

  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (e.key !== 'Enter' || !t) return;
    if (t.id === 'nfBip') {
      e.preventDefault();
      var cod = digits(t.value);
      t.value = '';
      if (!cod) return;
      var p = (S.prods || []).find(function (x) { return x.ean === cod; });
      if (!p) { toast('Código ' + cod + ' não está na lista do cupom (sem cadastro, cigarro, isqueiro ou produto fora da K11).', true); return; }
      try { somar(p.id, 1); toast('+1 ' + p.nome); rerender(); setTimeout(function () { var x = document.getElementById('nfBip'); if (x) x.focus(); }, 20); }
      catch (err) { toast(err.message, true); }
      return;
    }
    if (t.getAttribute && t.getAttribute('data-nf-ean')) { e.preventDefault(); salvarEanDaLista(t); return; }
    // leitor de código de barras manda Enter no fim: não deixa salvar o formulário sem querer
    if (t.name === 'ean' || (t.dataset && t.dataset.f === 'ean')) e.preventDefault();
  }, true);

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'nfBusca') { S.busca = t.value; rerender(); return; }
    if (t.id === 'nfHistBusca') { S.h.busca = t.value; rerender(); return; }
    if (t.id === 'nfRecebido') { S.recebido = t.value; mexeu(); clearTimeout(S.tRec); S.tRec = setTimeout(rerender, 400); return; }
    if (t.id === 'nfCpf') { S.cpf = t.value; mexeu(); return; }
  }, true);

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-nf-ean')) { salvarEanDaLista(t); return; }
    if (t && t.id === 'nfMes') { S.h.mes = t.value || S.h.mes; S.h.notas = null; carregarHist(true); rerender(); return; }
    // código de barras na tabela fiscal: confere antes de salvar
    if (t && t.dataset && t.dataset.fxp && t.dataset.f === 'ean') {
      var v = digits(t.value), erro = eanProblema(t.dataset.fxp, v);
      if (erro) {
        e.preventDefault(); e.stopImmediatePropagation();
        try { t.value = (DB.fiscal && DB.fiscal.produtos[t.dataset.fxp] && DB.fiscal.produtos[t.dataset.fxp].ean) || ''; } catch (x) { t.value = ''; }
        toast(erro, true); return;
      }
      setTimeout(function () { carregarInicio(true); }, 3000);
    }
  }, true);

  window.addEventListener('submit', function (e) {
    var f = e.target, id = f && f.getAttribute && f.getAttribute('id');
    if (id === 'nfEmitirForm') { e.preventDefault(); e.stopImmediatePropagation(); enviarEmissao(f); return; }
    if (id === 'nfCancelarForm') { e.preventDefault(); e.stopImmediatePropagation(); enviarCancelamento(f); return; }
  }, true);

  /* contagem regressiva do prazo de cancelamento */
  setInterval(function () {
    if (document.hidden) return;
    var acabou = false;
    document.querySelectorAll('[data-nf-prazo]').forEach(function (el) {
      var ms = new Date(el.getAttribute('data-nf-prazo')).getTime() - Date.now();
      el.textContent = mmss(ms);
      if (ms <= 0) acabou = true;
    });
    if (acabou && !document.getElementById('nfCancelarForm')) rerender();
  }, 1000);

  /* ---------------- código de barras no cadastro de produtos ---------------- */
  function eanProblema(pid, v) {
    if (!v) return '';
    if (!gtinOk(v)) return 'Código de barras inválido: confira os números (8, 12, 13 ou 14 dígitos).';
    try {
      fxInit();
      var dono = Object.keys(DB.fiscal.produtos).find(function (k) { return k !== pid && digits(DB.fiscal.produtos[k].ean) === v; });
      if (dono) return 'Esse código de barras já está em ' + ((item(dono) && item(dono).name) || dono) + '.';
    } catch (e) { /* sem cadastro fiscal ainda */ }
    return '';
  }
  new MutationObserver(function () {
    var f = document.getElementById('editProductForm');
    if (!f || f.querySelector('[name=ean]')) return;
    var idEl = f.querySelector('[name=id]'), ref = f.querySelector('[name=price11]');
    var l = ref && ref.closest('label');
    if (!idEl || !l) return;
    var atual = '';
    try { fxInit(); atual = (DB.fiscal.produtos[idEl.value] || {}).ean || ''; } catch (e) { atual = ''; }
    var n = document.createElement('label');
    n.className = 'field';
    n.innerHTML = 'Código de barras (EAN)<input name="ean" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="Passe o leitor ou digite os números" value="' + esc(atual) + '">' +
      '<small>Só produto com código de barras aparece no cupom fiscal da K11.</small>';
    l.after(n);
  }).observe(document.body, { childList: true, subtree: true });

  window.addEventListener('submit', function (e) {
    var f = e.target;
    // f.id não serve aqui: o formulário tem um campo chamado "id"
    if (!f || !f.getAttribute || f.getAttribute('id') !== 'editProductForm') return;
    var campo = f.querySelector('[name=ean]'), pid = (f.querySelector('[name=id]') || {}).value;
    if (!campo || !pid) return;
    var v = digits(campo.value), erro = eanProblema(pid, v);
    if (erro) { e.preventDefault(); e.stopImmediatePropagation(); toast(erro, true); campo.focus(); return; }
    try {
      fxInit();
      if (!DB.fiscal.produtos[pid]) DB.fiscal.produtos[pid] = { ncm: '', cest: '', csosn: '', cfop: '', pis: '', ean: '', ref: false, k11: true };
      DB.fiscal.produtos[pid].ean = v;
      setTimeout(function () { carregarInicio(true); }, 3000);
    } catch (err) { console.warn('ean', err); }
  }, true);

  /* ---------------- código de barras direto na tabela "Preços e margem" (CEO) ----------------
     Clique no campo do produto, passe o leitor: salva na hora e já pula para o próximo produto.
     O mesmo código vale para o cupom fiscal da K11 e para o leitor do totem da K10. */
  if (typeof staffProducts === 'function') {
    var _precos = staffProducts;
    staffProducts = function () {
      var h = _precos.apply(this, arguments);
      if (!souCeo()) return h;
      try { fxInit(); } catch (e) { /* sem cadastro fiscal */ }
      var fp = (window.DB && DB.fiscal && DB.fiscal.produtos) || {};
      h = h.replace('<th>Ajustar</th>', '<th>Código de barras</th><th>Ajustar</th>');
      h = h.replace(/<td><button type="button" class="mini-btn" data-action="edit-product" data-id="([^"]+)">/g, function (m, id) {
        var ean = (fp[id] && fp[id].ean) || '';
        return '<td><input class="nf-ean-tab' + (ean ? ' ok' : '') + '" data-ean-tab="' + id + '" inputmode="numeric" autocomplete="off" maxlength="14" value="' + esc(ean) + '" placeholder="passe o leitor" aria-label="Código de barras"></td>' + m;
      });
      return h.replace('</p><div class="toolbar">', ' <b>Código de barras:</b> clique no campo do produto e passe o leitor; salva na hora e vale para o cupom da K11 e para o totem da K10.</p><div class="toolbar">');
    };
  }
  function salvarEanTabela(input) {
    var pid = input.getAttribute('data-ean-tab'), v = digits(input.value);
    var atual = ''; try { fxInit(); atual = (DB.fiscal.produtos[pid] || {}).ean || ''; } catch (e) { atual = ''; }
    if (v === digits(atual)) return false;
    var erro = eanProblema(pid, v);
    if (erro) { toast(erro, true); input.value = atual; input.select(); return false; }
    if (!DB.fiscal.produtos[pid]) DB.fiscal.produtos[pid] = { ncm: '', cest: '', csosn: '', cfop: '', pis: '', ean: '', ref: false, k11: true };
    DB.fiscal.produtos[pid].ean = v;
    save();
    input.value = v; input.classList.toggle('ok', !!v);
    toast(v ? 'Código salvo em ' + ((item(pid) && item(pid).name) || pid) + '.' : 'Código de barras removido.');
    clearTimeout(S.tLista); S.tLista = setTimeout(function () { carregarInicio(true); }, 3500);
    return true;
  }
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || !t.getAttribute('data-ean-tab') || e.key !== 'Enter') return;
    e.preventDefault(); e.stopImmediatePropagation();
    salvarEanTabela(t);
    // pula para o próximo produto sem código
    var linha = t.closest('tr'), prox = linha && linha.nextElementSibling;
    while (prox) { var c = prox.querySelector('[data-ean-tab]'); if (c && !c.value) { c.focus(); break; } prox = prox.nextElementSibling; }
  }, true);
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-ean-tab')) salvarEanTabela(t);
  }, true);

  try { rerender(); } catch (e) { /* primeira tela */ }
})();
