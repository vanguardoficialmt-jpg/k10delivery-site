/* K10 Delivery · Taxa de entrega pela distância (19/12/2026)
   Carregado depois do app.js e do local-entrega.js no site dos clientes (index.html e teste-vitrine.html)
   e no Portal da Equipe.
   - Cliente: a taxa sai da tabela do CEO (faixas de km × Dia parado / Normal / Movimentado), pela distância
     PELA RUA da K10 até o ponto marcado no mapa (função k10-taxa-entrega no Supabase). Sem frete grátis.
     Entrega exige o ponto marcado (GPS ou pino arrastado); acima do limite (10 km) o pedido não segue.
     O valor que o cliente vê é uma cotação gravada no banco; o pedido (k10_criar_pedido) aceita essa
     cotação por 30 minutos para o mesmo ponto, e calcula de novo se ela venceu.
   - Portal (só CEO): aba "🛵 Taxa de entrega" com a tabela editável, o modo do momento (automático pelo
     movimento ou fixo) e os limites do movimento.
   O app.js e o vitrine-loja.js do servidor chamam window.K10Taxa (com volta à regra antiga se este arquivo faltar). */
(function () {
  'use strict';
  var STAFF = (window.K10_MODE || document.documentElement.getAttribute('data-k10-mode') || 'cliente') === 'equipe';
  var SB = window.K10_SB || {};
  var BASE = String(SB.url || '').replace(/\/+$/, '');

  function R(n) { try { return money(n); } catch (e) { return 'R$ ' + (Number(n || 0) / 100).toFixed(2).replace('.', ','); } }
  function H(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function KM(n) { var v = Math.round(Number(n || 0) * 10) / 10; return String(v).replace('.', ','); }
  function lerLS(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function gravarLS(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } }

  if (STAFF) { portal(); return; }

  /* ================= cliente ================= */
  var LS_INFO = 'k10-taxa-info', LS_COT = 'k10-taxa-cot', LS_PINO = 'k10-local-entrega';
  var VALIDADE = 25 * 60000;                       // o banco aceita a cotação por 30 min
  var INFO = lerLS(LS_INFO) || { ativo: true, maxKm: 10 };
  var Q = lerLS(LS_COT);
  var estado = 'sem', pedindo = null, erroMsg = '';

  function pino() {
    var g = lerLS(LS_PINO);
    if (!g || !isFinite(+g.lat) || !isFinite(+g.lng)) return null;
    return g;
  }
  function confirmado(g) { return !!g && g.fonte !== 'endereco'; }
  function dist(a, b) {
    var r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
    var s = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function valeAgora() {                            // cotação que vale para o ponto marcado agora
    var g = pino();
    if (!confirmado(g) || !Q || !Q.id || Date.now() - (Q.em || 0) > VALIDADE) return null;
    return dist({ lat: +Q.lat, lng: +Q.lng }, { lat: +g.lat, lng: +g.lng }) <= 0.015 ? Q : null;
  }
  function modoAtual() { try { return mode === 'retirada' ? 'retirada' : 'entrega'; } catch (e) { return 'entrega'; } }
  function maxKm() { return (Q && Q.maxKm) || INFO.maxKm || 10; }
  function endDe(c) { return [c.street, c.number, c.neighborhood].map(function (x) { return String(x || '').trim().toLowerCase(); }).join('|'); }
  function whats() {
    var d = ''; try { d = String(DB.settings.whatsapp || '').replace(/\D/g, ''); } catch (e) { d = ''; }
    if (d.length === 10 || d.length === 11) d = '55' + d;
    return d ? 'https://wa.me/' + d + '?text=' + encodeURIComponent('Olá! Quero fazer um pedido com entrega, mas o site diz que estou fora da área.') : '';
  }

  var K = window.K10Taxa = {
    ativa: function () { return INFO.ativo !== false; },
    fee: function (md) {
      if ((md || modoAtual()) === 'retirada') return 0;
      var q = valeAgora();
      return q && !q.fora ? (q.taxa || 0) : 0;
    },
    texto: function () {
      var q = valeAgora();
      if (q) return q.fora ? 'fora da área' : R(q.taxa);
      return estado === 'calculando' ? 'calculando…' : 'a calcular';
    },
    chip: function () {
      var q = valeAgora();
      return '<span class="kl-cx-chip' + (q && q.fora ? ' k10-tx-fora' : '') + '" data-k10taxa="chip">' + H(K.texto()) + '</span>';
    },
    subEntrega: function () { return 'Taxa pela distância, até ' + KM(maxKm()) + ' km.'; },
    textoPdp: function () { return '<b>Entrega em até ' + KM(maxKm()) + ' km</b> · taxa pela distância'; },
    feeBox: function () {
      var q = valeAgora(), det;
      if (q && q.fora) det = '🚫 O local marcado fica a ' + KM(q.km) + ' km, fora da área de entrega (até ' + KM(maxKm()) + ' km).';
      else if (q) det = '🛵 Entrega até o local marcado: <b>' + KM(q.km) + ' km</b>.';
      else det = '🛵 A taxa sai pela distância até o seu endereço (entregamos até ' + KM(maxKm()) + ' km). Você marca o local no mapa ao finalizar.';
      return '<div class="summary"><span>Taxa de entrega</span><b data-k10taxa="1">' + H(K.texto()) + '</b></div>' +
        '<div class="fee-detail"><p data-k10taxa-det="1">' + det + '</p></div>';
    },
    cotacao: function () { return valeAgora(); }
  };

  /* ---------------- informações do servidor ---------------- */
  function rpc(fn, body) {
    return fetch(BASE + '/rest/v1/rpc/' + fn, {
      method: 'POST', cache: 'no-store',
      headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok) throw new Error((j && (j.message || j.erro)) || 'Erro ' + r.status);
        return j;
      });
    });
  }
  function carregarInfo() {
    if (!BASE) return;
    rpc('k10_taxa_entrega_info').then(function (j) {
      if (!j) return;
      var mudou = (INFO.ativo !== false) !== (j.ativo !== false);
      INFO = { ativo: j.ativo !== false, maxKm: j.maxKm || 10 }; gravarLS(LS_INFO, INFO);
      if (mudou) { try { softRender(); } catch (e) { /* segue */ } }
      atualizar();
    }).catch(function () { /* mantém o último conhecido */ });
  }

  /* ---------------- cotação ---------------- */
  function cotar(g) {
    if (pedindo) return pedindo;
    estado = 'calculando'; erroMsg = ''; atualizar();
    var corpo = { lat: +g.lat, lng: +g.lng };
    pedindo = fetch(BASE + '/functions/v1/k10-taxa-entrega', {
      method: 'POST', cache: 'no-store',
      headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok || !j || j.ok === false) { var e = new Error((j && j.erro) || 'rota'); e.status = r.status; throw e; }
        return j;
      });
    }).catch(function (e) {
      if (e && e.status === 400) throw e;            // ponto inválido: não adianta a reserva
      return rpc('k10_taxa_entrega_cotar', { p_lat: corpo.lat, p_lng: corpo.lng });   // reserva: linha reta × margem
    }).then(function (j) {
      if (j && j.ativo === false) { INFO = { ativo: false, maxKm: INFO.maxKm }; gravarLS(LS_INFO, INFO); Q = null; gravarLS(LS_COT, null); estado = 'sem'; try { softRender(); } catch (e) { /* segue */ } return; }
      Q = { id: j.id, lat: corpo.lat, lng: corpo.lng, km: +j.km, taxa: j.taxa == null ? null : +j.taxa, fora: !!j.fora, fonte: j.fonte, maxKm: +j.maxKm || INFO.maxKm, em: Date.now() };
      gravarLS(LS_COT, Q);
      estado = Q.fora ? 'fora' : 'ok';
    }).catch(function (e) {
      estado = 'erro'; erroMsg = (e && e.message && e.message !== 'rota') ? e.message : 'Não consegui calcular a taxa agora.';
    }).then(function () { pedindo = null; atualizar(); });
    return pedindo;
  }

  function vigia() {
    if (!K.ativa()) return;
    var g = pino();
    if (!confirmado(g)) { if (estado !== 'sem' && estado !== 'calculando') { estado = 'sem'; atualizar(); } return; }
    if (valeAgora()) { var e = Q.fora ? 'fora' : 'ok'; if (estado !== e) { estado = e; atualizar(); } return; }
    if (estado === 'erro' || pedindo) return;          // depois de erro, só tenta de novo pelo botão ou se o ponto mudar
    if (!document.querySelector('form#checkoutForm')) return;
    cotar(g);
  }
  var ultimoPino = '';
  setInterval(function () {
    var g = pino(), s = g ? (+g.lat).toFixed(6) + ',' + (+g.lng).toFixed(6) + ',' + g.fonte : '';
    if (s !== ultimoPino) { ultimoPino = s; if (estado === 'erro') estado = 'sem'; }
    vigia();
  }, 700);

  /* ---------------- tela: valores, totais e aviso no mapa ---------------- */
  var ESTILO = '.k10-tx-st{margin:8px 0 0;padding:8px 10px;border-radius:10px;font-size:13.5px;line-height:1.35;background:#f3f4f6;color:#111827}' +
    '.k10-tx-st.ok{background:#ecfdf5;color:#065f46}.k10-tx-st.fora{background:#fef2f2;color:#991b1b}.k10-tx-st.av{background:#fffbeb;color:#92400e}' +
    '.k10-tx-st a,.k10-tx-st button{display:inline-block;margin-top:6px;border:0;border-radius:8px;padding:7px 10px;font-weight:700;font-size:12.5px;cursor:pointer;text-decoration:none;background:#16a34a;color:#fff}' +
    '.k10-tx-st button{background:#e3262e}.kl-cx-chip.k10-tx-fora{background:#fee2e2;color:#991b1b}';
  function estilo() {
    if (document.getElementById('k10-tx-css')) return;
    var s = document.createElement('style'); s.id = 'k10-tx-css'; s.textContent = ESTILO; document.head.appendChild(s);
  }
  function aviso() {
    var q = valeAgora(), g = pino();
    if (q && q.fora) {
      var w = whats();
      return ['fora', '🚫 <b>Fora da área de entrega.</b> O local marcado fica a ' + KM(q.km) + ' km da K10, e a entrega vai até ' + KM(maxKm()) + ' km. ' +
        'Você pode escolher <b>Retirar na loja</b>' + (w ? ' ou chamar a K10 no WhatsApp.<br><a href="' + H(w) + '" target="_blank" rel="noopener">💬 Chamar no WhatsApp</a>' : '.')];
    }
    if (q) return ['ok', '🛵 Entrega até aqui: <b>' + KM(q.km) + ' km</b> · taxa <b>' + R(q.taxa) + '</b>'];
    if (estado === 'calculando') return ['', '🛵 Calculando a taxa de entrega pela distância…'];
    if (estado === 'erro') return ['av', '⚠️ ' + H(erroMsg) + '<br><button type="button" data-k10tx="tentar">Calcular de novo</button>'];
    if (g && g.fonte === 'endereco') return ['av', '🛵 Confirme o ponto (arraste o pino até o portão ou use a localização) para calcular a taxa de entrega.'];
    return ['av', '🛵 Marque o local no mapa para calcular a taxa de entrega (até ' + KM(maxKm()) + ' km).'];
  }
  function trocaTexto(el, t) { if (el.textContent !== t) el.textContent = t; }
  function trocaHtml(el, h, cls) { if (el.getAttribute('data-h') !== h) { el.innerHTML = h; el.setAttribute('data-h', h); } if (el.className !== cls) el.className = cls; }
  var agendado = 0;
  function atualizar() { if (!agendado) agendado = requestAnimationFrame(desenhar); }
  function desenhar() {
    agendado = 0;
    if (!K.ativa()) return;
    var t = K.texto(), md = modoAtual(), fee = K.fee(md), i, els;
    els = document.querySelectorAll('[data-k10taxa]');
    for (i = 0; i < els.length; i++) {
      trocaTexto(els[i], t);
      if (els[i].getAttribute('data-k10taxa') === 'chip') els[i].classList.toggle('k10-tx-fora', t === 'fora da área');
    }
    els = document.querySelectorAll('[data-k10tot]');
    for (i = 0; i < els.length; i++) trocaTexto(els[i], R((+els[i].getAttribute('data-k10tot') || 0) + fee));
    var det = document.querySelectorAll('[data-k10taxa-det]');
    if (det.length) {
      var tmp = document.createElement('div'); tmp.innerHTML = K.feeBox(); var nd = tmp.querySelector('[data-k10taxa-det]');
      for (i = 0; i < det.length; i++) if (nd && det[i].innerHTML !== nd.innerHTML) det[i].innerHTML = nd.innerHTML;
    }
    var caixas = document.querySelectorAll('.k10-geo');
    if (caixas.length) {
      estilo();
      var a = aviso();
      for (i = 0; i < caixas.length; i++) {
        var p = caixas[i].querySelector('.k10-tx-st');
        if (!p) { p = document.createElement('div'); caixas[i].appendChild(p); }
        trocaHtml(p, a[1], 'k10-tx-st' + (a[0] ? ' ' + a[0] : ''));
        var sm = caixas[i].querySelector('small');
        if (sm && !sm.getAttribute('data-k10tx')) { sm.setAttribute('data-k10tx', '1'); sm.textContent = 'O entregador vai direto para o ponto que você marcar, e a taxa sai pela distância.'; }
      }
    }
  }
  new MutationObserver(atualizar).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-k10tx="tentar"]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var g = pino(); if (confirmado(g)) { estado = 'sem'; cotar(g); }
  }, true);
  document.addEventListener('click', function (e) {     // trocou entrega/retirada: refaz os totais
    if (e.target.closest && e.target.closest('[data-action="choose-mode"]')) setTimeout(atualizar, 60);
  });

  /* ---------------- o pedido só segue com o ponto e a taxa ---------------- */
  if (typeof sell === 'function') {
    var venda0 = sell;
    sell = function (o) {
      if (!(o && o.origin === 'site' && o.delivery === 'entrega' && K.ativa())) return venda0.apply(this, arguments);
      var g = pino();
      if (!confirmado(g)) throw Error('Marque no mapa o local exato da entrega (use "Usar minha localização" ou arraste o pino) para calcular a taxa.');
      if (o.customer && g.end && g.end !== endDe(o.customer)) throw Error('O endereço mudou depois de marcar o ponto. Confira o pino no mapa para calcular a taxa.');
      var q = valeAgora();
      if (!q) {
        if (!pedindo && estado !== 'calculando') cotar(g);
        throw Error(estado === 'erro' ? 'Não consegui calcular a taxa de entrega. Toque em "Calcular de novo" no mapa.' : 'Calculando a taxa de entrega… confirme de novo em instantes.');
      }
      if (q.fora) throw Error('Fora da área de entrega (' + KM(q.km) + ' km). A K10 entrega até ' + KM(maxKm()) + ' km. Escolha Retirar na loja ou chame a K10 no WhatsApp.');
      if (o.customer) {
        o.customer.lat = (+g.lat).toFixed(6); o.customer.lng = (+g.lng).toFixed(6);
        o.customer.geo = g.fonte || 'mapa'; if (g.prec) o.customer.geoPrec = String(Math.round(g.prec));
      }
      var order = venda0.apply(this, arguments);
      if (order) { order.feeQuote = q.id; order.fee = q.taxa || 0; }
      return order;
    };
  }

  carregarInfo();
  setInterval(carregarInfo, 5 * 60000);
  atualizar();

  /* ================= Portal da Equipe (só CEO) ================= */
  function portal() {
    if (typeof staff !== 'function') return;
    var P = { dados: null, carregando: false, erro: '', msg: '', salvando: false, rasc: null };
    var MODOS = [['parado', 'Dia parado'], ['normal', 'Normal'], ['movimentado', 'Movimentado']];
    function souCeo() { try { var u = user(); return !!u && u.role === 'admin'; } catch (e) { return false; } }
    function naAba() { try { return staffTab === 'taxa'; } catch (e) { return false; } }
    function api(fn, body) {
      var r = (window.K10_SB_API && window.K10_SB_API.rest) || (typeof rest === 'function' ? rest : null);
      if (!r) return Promise.reject(new Error('Entre de novo no portal.'));
      return r('rpc/' + fn, { method: 'POST', body: body || {} });
    }
    function redesenhar() {
      if (!naAba()) return;
      var m = document.getElementById('modal'); if (m && !m.hidden) return;
      try { render(); } catch (e) { /* fora do portal */ }
    }
    function carregar(forcar) {
      if (P.carregando || (P.dados && !forcar)) return;
      P.carregando = true;
      api('k10_taxa_entrega_ler').then(function (d) { P.dados = d; P.erro = ''; if (forcar) P.rasc = null; },
        function (e) { P.erro = (e && e.message) || 'Não consegui carregar.'; })
        .then(function () { P.carregando = false; redesenhar(); });
    }
    function reais(c) { return (Number(c || 0) / 100).toFixed(2).replace('.', ','); }
    function centavos(s) {
      s = String(s == null ? '' : s).trim().replace(/[^\d,.\-]/g, '');
      if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
      var v = parseFloat(s); return isFinite(v) ? Math.round(v * 100) : NaN;
    }
    function numero(s) { var v = parseFloat(String(s == null ? '' : s).replace(',', '.')); return isFinite(v) ? v : NaN; }
    function base() {
      if (P.rasc) return P.rasc;
      var c = (P.dados && P.dados.cfg) || {};
      return {
        ativo: c.ativo !== false, modoFixo: c.modoFixo || 'auto', fatorRua: c.fatorRua || 1.3,
        movimento: { normalA: (c.movimento || {}).normalA || 3, movimentadoA: (c.movimento || {}).movimentadoA || 6, horas: (c.movimento || {}).horas || 6 },
        faixas: (c.faixas || []).map(function (f) { return { ate: f.ate, parado: f.parado, normal: f.normal, movimentado: f.movimentado }; })
      };
    }
    function lerTela() {                          // rascunho = o que está digitado agora
      var raiz = document.querySelector('.te-aba'); if (!raiz) return base();
      var v = function (n) { var el = raiz.querySelector('[name="' + n + '"]'); return el ? (el.type === 'checkbox' ? el.checked : el.value) : ''; };
      var fx = [];
      raiz.querySelectorAll('tr[data-te-faixa]').forEach(function (tr) {
        var g = function (n) { var el = tr.querySelector('[name="' + n + '"]'); return el ? el.value : ''; };
        fx.push({ ate: g('ate'), parado: g('parado'), normal: g('normal'), movimentado: g('movimentado'), _txt: true });
      });
      return {
        ativo: !!v('ativo'), modoFixo: v('modoFixo') || 'auto', fatorRua: v('fatorRua'),
        movimento: { normalA: v('normalA'), movimentadoA: v('movimentadoA'), horas: v('horas') }, faixas: fx
      };
    }
    function paraEnviar(r) {
      var fx = r.faixas.map(function (f, i) {
        var o = { ate: f._txt ? numero(f.ate) : +f.ate };
        MODOS.forEach(function (m) { o[m[0]] = f._txt ? centavos(f[m[0]]) : +f[m[0]]; });
        if (!isFinite(o.ate) || o.ate <= 0) throw Error('Confira os km da linha ' + (i + 1) + '.');
        MODOS.forEach(function (m) { if (!isFinite(o[m[0]]) || o[m[0]] < 0) throw Error('Confira o valor "' + m[1] + '" da linha ' + (i + 1) + '.'); });
        return o;
      });
      fx.sort(function (a, b) { return a.ate - b.ate; });
      return {
        ativo: !!r.ativo, modoFixo: r.modoFixo, fatorRua: numero(r.fatorRua),
        movimento: { normalA: parseInt(r.movimento.normalA, 10), movimentadoA: parseInt(r.movimento.movimentadoA, 10), horas: parseInt(r.movimento.horas, 10) },
        faixas: fx
      };
    }
    function valCampo(f, k) { return f._txt ? f[k] : (k === 'ate' ? String(f.ate).replace('.', ',') : reais(f[k])); }
    function linha(f, i) {
      var ant = i > 0 ? (P.lin && P.lin[i - 1]) : null;
      return '<tr data-te-faixa="' + i + '"><td class="te-de">' + (i === 0 ? '0 a' : 'acima de ' + H(ant != null ? ant : '…') + ' até') + '</td>' +
        '<td><input name="ate" inputmode="decimal" value="' + H(valCampo(f, 'ate')) + '" aria-label="Até quantos km"> km</td>' +
        MODOS.map(function (m) { return '<td>R$ <input name="' + m[0] + '" inputmode="decimal" value="' + H(valCampo(f, m[0])) + '" aria-label="' + m[1] + '"></td>'; }).join('') +
        '<td><button type="button" class="mini-btn" data-te="del" aria-label="Tirar esta faixa">✕</button></td></tr>';
    }
    function tela() {
      if (!P.dados && !P.erro) { carregar(false); return '<section class="panel"><h2>🛵 Taxa de entrega</h2><p class="muted">Carregando…</p></section>'; }
      if (!P.dados) return '<section class="panel"><h2>🛵 Taxa de entrega</h2><div class="notice">⚠️ ' + H(P.erro) + '</div><button type="button" class="button small" data-te="recarregar">Tentar de novo</button></section>';
      var r = base(), ag = P.dados.agora || {}, nome = { parado: 'Dia parado', normal: 'Normal', movimentado: 'Movimentado' };
      P.lin = r.faixas.map(function (f) { return f._txt ? f.ate : String(f.ate).replace('.', ','); });
      var quando = P.dados.atualizado_em ? new Date(P.dados.atualizado_em).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' }) : '';
      return '<section class="panel te-aba stack">' +
        '<style>.te-aba table input{width:5.2em;padding:6px 7px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.2);color:inherit;font:inherit}' +
        '.te-aba .te-de{white-space:nowrap;opacity:.8}.te-agora{display:flex;flex-wrap:wrap;gap:10px;align-items:center}' +
        '.te-agora b.te-m{font-size:1.15em;padding:4px 10px;border-radius:999px;background:#0f766e;color:#fff}.te-aba .grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}' +
        '.te-aba .te-ok{color:#4ade80;font-weight:700}</style>' +
        '<h2>🛵 Taxa de entrega por distância</h2>' +
        '<p class="page-summary">O cliente marca o local no mapa e o site cobra pela distância <b>pela rua</b> da K10 até lá, conforme a tabela. ' +
        'Acima da última faixa o pedido com entrega não segue (ele pode retirar na loja ou chamar no WhatsApp). Sem frete grátis.</p>' +
        '<div class="te-agora"><span>Agora:</span><b class="te-m">' + H(nome[ag.modo] || ag.modo || '—') + '</b>' +
        '<span class="muted">' + (ag.fixo ? 'fixado por você' : 'automático · ' + (ag.andamento || 0) + ' entrega(s) do site em andamento') + '</span></div>' +
        (P.msg ? '<div class="notice"><span class="te-ok">✅ ' + H(P.msg) + '</span></div>' : '') +
        '<label class="check"><input type="checkbox" name="ativo"' + (r.ativo ? ' checked' : '') + '><span>Taxa por distância ligada (desligada, o site volta à taxa fixa antiga)</span></label>' +
        '<div class="grid3"><label class="field">Modo da tabela<select name="modoFixo">' +
          [['auto', 'Automático pelo movimento'], ['parado', 'Fixar: Dia parado'], ['normal', 'Fixar: Normal'], ['movimentado', 'Fixar: Movimentado']].map(function (o) {
            return '<option value="' + o[0] + '"' + (r.modoFixo === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        '<label class="field">Normal a partir de (entregas em andamento)<input name="normalA" inputmode="numeric" value="' + H(r.movimento.normalA) + '"></label>' +
        '<label class="field">Movimentado a partir de<input name="movimentadoA" inputmode="numeric" value="' + H(r.movimento.movimentadoA) + '"></label>' +
        '<label class="field">Contar pedidos das últimas (horas)<input name="horas" inputmode="numeric" value="' + H(r.movimento.horas) + '"></label></div>' +
        '<div class="table-wrap"><table class="data-table"><tr><th>Distância</th><th>Até</th><th>Dia parado</th><th>Normal</th><th>Movimentado</th><th></th></tr>' +
        r.faixas.map(linha).join('') + '</table></div>' +
        '<div class="form-actions"><button type="button" class="button small dark" data-te="add">+ Faixa</button>' +
        '<button type="button" class="button" data-te="salvar"' + (P.salvando ? ' disabled' : '') + '>' + (P.salvando ? 'Salvando…' : '💾 Salvar tabela') + '</button></div>' +
        '<label class="field" style="max-width:360px">Se o mapa de rotas falhar: linha reta × <input name="fatorRua" inputmode="decimal" value="' + H(String(r.fatorRua).replace('.', ',')) + '"></label>' +
        '<p class="muted tiny">Cotações nas últimas 24 h: ' + (P.dados.cotacoes24h || 0) + (quando ? ' · Última alteração: ' + H(quando) + (P.dados.atualizado_por ? ' por ' + H(P.dados.atualizado_por) : '') : '') + '</p>' +
        '</section>';
    }

    var _staff = staff;
    staff = function () {
      if (!souCeo()) return _staff.apply(this, arguments);
      var na = naAba();
      if (na) staffTab = 'security';
      var html = _staff.apply(this, arguments);
      if (na) staffTab = 'taxa';
      var botao = '<button data-action="tab" data-id="taxa" class="' + (na ? 'active' : '') + '">🛵 Taxa de entrega</button>';
      var alvos = ['<button data-action="tab" data-id="orders"', '<button data-action="tab" data-id="fiscal"', '<button data-action="tab" data-id="security"'];
      for (var k = 0; k < alvos.length; k++) { if (html.indexOf(alvos[k]) >= 0) { html = html.replace(alvos[k], botao + alvos[k]); break; } }
      if (na) {
        html = html.replace('<button data-action="tab" data-id="security" class="active">', '<button data-action="tab" data-id="security" class="">');
        var i = html.indexOf('<div class="staff-layout">');
        if (i >= 0) {
          var corpo;
          try { corpo = tela(); } catch (e) { console.warn('taxa-entrega', e); corpo = '<div class="notice">⚠️ Não consegui montar a aba: ' + H(e.message) + '</div>'; }
          html = html.slice(0, i) + '<div class="staff-layout">' + corpo + '</div></div>';
        }
      }
      return html;
    };

    document.addEventListener('input', function (e) {
      if (e.target && e.target.closest && e.target.closest('.te-aba')) { P.rasc = lerTela(); P.msg = ''; }
    }, true);
    document.addEventListener('change', function (e) {
      if (e.target && e.target.closest && e.target.closest('.te-aba')) { P.rasc = lerTela(); P.msg = ''; }
    }, true);
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-te]');
      if (!b || b.disabled) return;
      e.preventDefault();
      var a = b.getAttribute('data-te');
      if (a === 'recarregar') { P.erro = ''; carregar(true); return redesenhar(); }
      var r = lerTela();
      if (a === 'add') {
        var ult = r.faixas[r.faixas.length - 1];
        var km = ult ? (numero(ult.ate) || 0) + 1 : 1;
        r.faixas.push({ ate: String(km).replace('.', ','), parado: ult ? ult.parado : '0,00', normal: ult ? ult.normal : '0,00', movimentado: ult ? ult.movimentado : '0,00', _txt: true });
        P.rasc = r; return redesenhar();
      }
      if (a === 'del') {
        var tr = b.closest('tr[data-te-faixa]'), idx = tr ? +tr.getAttribute('data-te-faixa') : -1;
        if (idx >= 0) r.faixas.splice(idx, 1);
        if (!r.faixas.length) { try { toast('A tabela precisa de pelo menos uma faixa.', true); } catch (x) { /* segue */ } return; }
        P.rasc = r; return redesenhar();
      }
      if (a === 'salvar') {
        var envio;
        try { envio = paraEnviar(r); } catch (x) { try { toast(x.message, true); } catch (y) { alert(x.message); } return; }
        P.salvando = true; P.rasc = r; redesenhar();
        api('k10_taxa_entrega_salvar', { p: envio }).then(function (d) {
          P.dados = d; P.rasc = null; P.msg = 'Tabela salva. Já vale para os próximos pedidos.';
          try { toast('Tabela de entrega salva.'); } catch (x) { /* segue */ }
        }, function (x) {
          try { toast((x && x.message) || 'Não consegui salvar.', true); } catch (y) { /* segue */ }
        }).then(function () { P.salvando = false; redesenhar(); });
      }
    });
    setInterval(function () { if (naAba() && P.dados && !P.rasc && !P.salvando) carregar(true); }, 60000);
  }
})();
