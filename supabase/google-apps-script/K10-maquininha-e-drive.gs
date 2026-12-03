/* K10 Delivery · Maquininha Sicredi da K11 → Cupom fiscal K11 + pasta K10 no Google Drive · 02/12/2026
 *
 * Roda sozinho na conta Google que recebe os comprovantes (camargoohm@gmail.com), a cada 1 minuto:
 *   1. Lê os e-mails "Comprovante" da maquininha (comprovantes@firstdatacorp.com.br, CNPJ da K11),
 *      tira o valor, a forma (Pix, débito, crédito) e o código da transação, e manda para a função
 *      k10-nfce. No site, a venda aparece em Cupom fiscal K11 › "Maquininha Sicredi · sem nota".
 *   2. Guarda cada comprovante em PDF no Drive:  K10 › Comprovantes maquininha K11 › AAAA-MM
 *   3. A cada 10 minutos, guarda cada NFC-e autorizada (XML oficial + cupom em PDF) no Drive:
 *      K10 › Notas fiscais K11 (NFC-e) › AAAA-MM   (cancelamento entra junto, com o XML do cancelamento)
 *
 * Como instalar: veja supabase/MAQUININHA-SICREDI-COMO-ATIVAR.md
 * Nada de senha de banco, token da Focus ou dados de cartão fica aqui. O único segredo (MAQUININHA_SEGREDO)
 * é criado pela função instalar() e guardado nas Propriedades do script.
 */

var CONFIG = {
  FUNCAO: 'https://myknerrclisghgmlbgmj.supabase.co/functions/v1/k10-nfce',
  APIKEY: 'sb_publishable_8dqUHx0GrzJe7-LWo-pJwA_AbHR7EIy',   // chave pública do site (a mesma do k10-config.js)
  REMETENTE: 'comprovantes@firstdatacorp.com.br',               // quem manda o comprovante da maquininha Sicredi
  CNPJ_K11: '65759419000177',                                   // só comprovante com este CNPJ vira venda da K11
  PASTA_RAIZ: 'K10',
  PASTA_COMPROVANTES: 'Comprovantes maquininha K11',
  PASTA_NOTAS: 'Notas fiscais K11 (NFC-e)',
  NOTAS_A_CADA_MIN: 10,
  FUSO: 'America/Cuiaba'
};
var FORMA_TXT = { pix: 'PIX', debito: 'Debito', credito: 'Credito' };

/* ======================= rodar UMA vez ======================= */
/** Cria o segredo, as pastas no Drive e o gatilho de 1 em 1 minuto. Depois copie o segredo do registro. */
function instalar() {
  var props = PropertiesService.getScriptProperties();
  var seg = props.getProperty('MAQUININHA_SEGREDO');
  if (!seg) {
    seg = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('MAQUININHA_SEGREDO', seg);
  }
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'verificar') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('verificar').timeBased().everyMinutes(1).create();
  pasta_([CONFIG.PASTA_RAIZ, CONFIG.PASTA_COMPROVANTES]);
  pasta_([CONFIG.PASTA_RAIZ, CONFIG.PASTA_NOTAS]);
  Logger.log('Pronto: pastas criadas no Drive e o script vai rodar a cada 1 minuto.\n\n' +
    'AGORA: copie o segredo abaixo e cole no Supabase › Edge Functions › Secrets, com o nome MAQUININHA_SEGREDO:\n\n' + seg);
}

/** Mostra no registro como o script leu o último comprovante (não manda nada para o site). */
function testar() {
  var t = GmailApp.search('from:' + CONFIG.REMETENTE, 0, 1);
  if (!t.length) { Logger.log('Nenhum e-mail de ' + CONFIG.REMETENTE + ' encontrado.'); return; }
  var ms = t[0].getMessages(), m = ms[ms.length - 1], c = lerComprovante_(m);
  Logger.log(JSON.stringify({
    data: Utilities.formatDate(m.getDate(), CONFIG.FUSO, 'dd/MM/yyyy HH:mm:ss'),
    da_K11: c.k11, valor: 'R$ ' + reais_(c.valor), forma: c.forma, cancelamento: c.cancelamento,
    codigo: c.aut, doc: c.doc, tipo: c.tipo
  }, null, 2));
  var r = chamar_('script_ping', {});
  Logger.log(r.ok ? '✅ Ligação com a função k10-nfce: segredo certo.' : '❌ Ligação com a função k10-nfce: ' + r.erro);
}

/* ======================= roda sozinho (gatilho) ======================= */
function verificar() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;   // a rodada anterior ainda está trabalhando
  try {
    lerComprovantes_();
    var props = PropertiesService.getScriptProperties();
    var ultima = Number(props.getProperty('NOTAS_ULTIMA') || 0);
    if (Date.now() - ultima > CONFIG.NOTAS_A_CADA_MIN * 60000) {
      props.setProperty('NOTAS_ULTIMA', String(Date.now()));
      salvarNotas_();
    }
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- comprovantes da maquininha ---------------- */
function lerComprovantes_() {
  var props = PropertiesService.getScriptProperties();
  var feitos = JSON.parse(props.getProperty('COMPROVANTES_FEITOS') || '[]');
  var ja = {};
  feitos.forEach(function (id) { ja[id] = 1; });

  var novos = [], vendas = [];
  GmailApp.search('from:' + CONFIG.REMETENTE + ' newer_than:3d', 0, 100).forEach(function (t) {
    t.getMessages().forEach(function (m) {
      var id = m.getId();
      if (ja[id] || m.isInTrash()) return;
      var c = lerComprovante_(m);
      novos.push({ id: id, m: m, c: c });
      if (c.k11 && !c.cancelamento && c.valor > 0) {
        vendas.push({
          origem_id: 'sicredi:' + (c.aut || id),     // o mesmo comprovante (via do cliente) não entra duas vezes
          valor: c.valor, forma: c.forma, detalhe: c.detalhe,
          recebido_em: m.getDate().toISOString()
        });
      }
    });
  });
  if (!novos.length) return;

  if (vendas.length) {
    var r = chamar_('maquininha_registrar', { vendas: vendas });
    if (!r.ok) throw new Error('A função k10-nfce não aceitou as vendas: ' + r.erro);   // tenta de novo no próximo minuto
  }
  novos.forEach(function (n) {
    try { guardarComprovante_(n.m, n.c); } catch (e) { console.warn('Drive (comprovante): ' + e.message); }
  });
  feitos = feitos.concat(novos.map(function (n) { return n.id; })).slice(-300);
  props.setProperty('COMPROVANTES_FEITOS', JSON.stringify(feitos));
}

/** Lê o texto do comprovante Sicredi (Fiserv). Ex.:
 *  SICREDI / VENDA PIX COMPRA / VIA - ESTABELECIMENTO / CNPJ: 65.759.419/0001-77 / ... /
 *  AUT=SE001000000002M7XLZ... / CV=000240 DOC=000240 / VALOR TOTAL R$ 3,00 / ... / Pix */
function lerComprovante_(m) {
  var txt = String(m.getPlainBody() || '');
  var corpo = txt.split(/The information in this message/i)[0];
  var up = corpo.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  var c = { texto: corpo.trim() };
  c.k11 = up.replace(/\D/g, '').indexOf(CONFIG.CNPJ_K11) >= 0;
  var v = up.match(/VALOR\s+TOTAL\s*:?\s*R\$\s*([\d.]+,\d{2})/) ||
          up.match(/VALOR[^\n\r]*?R\$\s*([\d.]+,\d{2})/) ||
          up.match(/R\$\s*([\d.]+,\d{2})/);
  c.valor = v ? Math.round(Number(v[1].replace(/\./g, '').replace(',', '.')) * 100) : 0;
  c.cancelamento = /CANCELAMENTO|ESTORNO|CANCELAD|DESFEITA/.test(up);
  c.forma = /\bPIX\b/.test(up) ? 'pix' : /DEBITO/.test(up) ? 'debito' : /CREDITO/.test(up) ? 'credito' : '';
  var aut = up.match(/\bAUT\s*[=:]\s*([A-Z0-9]+)/);
  var doc = up.match(/\bDOC\s*[=:]\s*(\d+)/);
  c.aut = aut ? aut[1] : '';
  c.doc = doc ? doc[1] : '';
  c.tipo = (corpo.split(/\r?\n/).map(function (l) { return l.trim(); })
    .filter(function (l) { return /^(VENDA|CANCELAMENTO|ESTORNO)/i.test(l); })[0] || '');
  c.detalhe = [c.tipo, c.doc ? 'DOC ' + c.doc : ''].filter(Boolean).join(' · ');
  return c;
}

function guardarComprovante_(m, c) {
  var d = m.getDate();
  var pasta = pasta_([CONFIG.PASTA_RAIZ, CONFIG.PASTA_COMPROVANTES, Utilities.formatDate(d, CONFIG.FUSO, 'yyyy-MM')]);
  var nome = Utilities.formatDate(d, CONFIG.FUSO, 'yyyy-MM-dd HH-mm') + ' - ' +
    (c.k11 ? '' : 'OUTRO CNPJ - ') + (c.cancelamento ? 'CANCELAMENTO - ' : '') +
    'R$ ' + reais_(c.valor) + (c.forma ? ' - ' + FORMA_TXT[c.forma] : '') + (c.doc ? ' - DOC ' + c.doc : '') + '.pdf';
  if (pasta.getFilesByName(nome).hasNext()) return;
  var html = '<html><body style="font-family:Courier New,monospace;font-size:13px">' +
    '<pre>' + esc_(c.texto) + '</pre>' +
    '<p style="font-family:Arial,sans-serif;font-size:11px;color:#555">Recebido no Gmail em ' +
    Utilities.formatDate(d, CONFIG.FUSO, 'dd/MM/yyyy HH:mm:ss') + ' (horário de Cuiabá) · de ' + esc_(m.getFrom()) + '</p></body></html>';
  pasta.createFile(Utilities.newBlob(html, 'text/html', 'comprovante.html').getAs('application/pdf').setName(nome));
}

/* ---------------- notas fiscais (NFC-e) da K11 ---------------- */
function salvarNotas_() {
  for (var volta = 0; volta < 5; volta++) {
    var r = chamar_('notas_drive', { dias: 7 });
    if (!r.ok) { console.warn('Notas para o Drive: ' + r.erro); return; }
    var notas = (r.dados && r.dados.notas) || [], salvas = [];
    notas.forEach(function (n) {
      try { guardarNota_(n); salvas.push({ id: n.id, status: n.status }); }
      catch (e) { console.warn('Drive (nota ' + (n.numero || n.id) + '): ' + e.message); }
    });
    if (salvas.length) chamar_('notas_drive_ok', { salvas: salvas });
    if (!r.dados.restam || !salvas.length) return;
  }
}

function guardarNota_(n) {
  var d = new Date(n.autorizada_em || n.criado_em);
  var caminho = n.ambiente === 'producao'
    ? [CONFIG.PASTA_RAIZ, CONFIG.PASTA_NOTAS, Utilities.formatDate(d, CONFIG.FUSO, 'yyyy-MM')]
    : [CONFIG.PASTA_RAIZ, CONFIG.PASTA_NOTAS, 'Testes (sem valor fiscal)'];
  var pasta = pasta_(caminho);
  var base = 'NFC-e ' + String(n.numero || 'sem-numero').padStart(6, '0') + ' - ' +
    Utilities.formatDate(d, CONFIG.FUSO, 'yyyy-MM-dd HH-mm') + ' - R$ ' + reais_(n.total);
  if (!n.xml) throw new Error('XML ainda não disponível na Focus NFe');
  criarSeNaoTem_(pasta, base + '.xml', n.xml, 'application/xml');
  if (n.danfe && !pasta.getFilesByName(base + ' - cupom.pdf').hasNext()) {
    try {
      var h = UrlFetchApp.fetch(n.danfe, { muteHttpExceptions: true, followRedirects: true });
      if (h.getResponseCode() === 200) {
        var tipo = String(h.getHeaders()['Content-Type'] || h.getHeaders()['content-type'] || '');
        var blob = /pdf/i.test(tipo) ? h.getBlob() : Utilities.newBlob(h.getContentText(), 'text/html', 'cupom.html').getAs('application/pdf');
        pasta.createFile(blob.setName(base + ' - cupom.pdf'));
      }
    } catch (e) { console.warn('Cupom em PDF da nota ' + n.numero + ': ' + e.message); }   // o XML já é o documento oficial
  }
  if (n.status === 'cancelada') {
    if (n.xml_cancelamento) criarSeNaoTem_(pasta, base + ' - CANCELAMENTO.xml', n.xml_cancelamento, 'application/xml');
    else throw new Error('XML do cancelamento ainda não disponível');
  }
}

/* ---------------- utilidades ---------------- */
function chamar_(acao, dados) {
  var seg = PropertiesService.getScriptProperties().getProperty('MAQUININHA_SEGREDO');
  if (!seg) return { ok: false, erro: 'Rode a função instalar() primeiro.' };
  var r;
  try {
    r = UrlFetchApp.fetch(CONFIG.FUNCAO, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { apikey: CONFIG.APIKEY, 'x-k10-segredo': seg },
      payload: JSON.stringify(Object.assign({ acao: acao }, dados || {}))
    });
  } catch (e) { return { ok: false, erro: 'Sem conexão com o Supabase: ' + e.message }; }
  var j = {};
  try { j = JSON.parse(r.getContentText()); } catch (e) { j = {}; }
  return r.getResponseCode() === 200 ? { ok: true, dados: j } : { ok: false, erro: (j && j.erro) || ('HTTP ' + r.getResponseCode()) };
}

/** pega (ou cria) a pasta pelo caminho, a partir de "Meu Drive" */
function pasta_(nomes) {
  var atual = DriveApp.getRootFolder();
  nomes.forEach(function (nome) {
    var it = atual.getFoldersByName(nome);
    atual = it.hasNext() ? it.next() : atual.createFolder(nome);
  });
  return atual;
}

function criarSeNaoTem_(pasta, nome, conteudo, tipo) {
  if (pasta.getFilesByName(nome).hasNext()) return;
  pasta.createFile(Utilities.newBlob(conteudo, tipo, nome));
}

function reais_(c) { return (Number(c || 0) / 100).toFixed(2).replace('.', ','); }
function esc_(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
