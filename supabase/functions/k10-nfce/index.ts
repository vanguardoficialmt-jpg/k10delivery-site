// K10 Delivery · função k10-nfce (Supabase Edge Function) · 28/11/2026
//
// Emite, consulta e cancela a NFC-e da K11 pela Focus NFe e guarda o histórico na
// tabela k10_nfce. O site só manda "quais produtos e quantos"; preço, código de barras,
// NCM, CNPJ da K11 e o token da Focus NFe ficam aqui no servidor.
//
// Quem pode usar: só quem está ativo na tabela k10_equipe com papel 'admin' (CEO) ou
// 'gerente'. Emitir e cancelar pedem também a senha do CEO para notas (NFCE_SENHA_CEO).
//
// Secrets (Supabase › Edge Functions › Secrets):
//   FOCUS_NFE_TOKEN               token de PRODUÇÃO da Focus NFe (obrigatório para emitir de verdade)
//   FOCUS_NFE_TOKEN_HOMOLOGACAO   token de teste da Focus NFe (opcional, para testar antes)
//   FOCUS_NFE_AMBIENTE            "producao" para emitir de verdade; qualquer outro valor = homologação (teste)
//   K11_CNPJ                      CNPJ da K11 (só números ou com pontos) · é o emitente de todas as notas
//   NFCE_SENHA_CEO                senha do CEO para autorizar emitir e cancelar nota (mínimo 6 caracteres)
//   NFCE_TRIBUTACAO               opcional: "produto" (padrão: tabela fiscal, CSOSN 500/CFOP 5405/PIS 08 + CEST) ou "simples" (CSOSN 102/CFOP 5102)
//   NFCE_ORIGENS                  opcional: sites que podem chamar a função (padrão: k10delivery.com.br)
//   K10_SERVICE_KEY               opcional: chave secreta (sb_secret_...) se a SUPABASE_SERVICE_ROLE_KEY não funcionar
//   MAQUININHA_SEGREDO            opcional: senha longa (20+ letras/números) que o script do Gmail usa para mandar
//                                 os valores da maquininha Sicredi da K11 (tabela k10_maquininha)
//
// Ações (POST com JSON { acao: ... }):
//   papel      → { papel, nome } de quem está logado (qualquer pessoa ativa da equipe)
//   inicio     → configuração + produtos da K11 que têm código de barras (o custo só vai para o CEO)
//   emitir     → { chave, itens:[{id,q}], pagamento, valor?, maquininha_id?, recebido?, cpf?, senha } emite a NFC-e
//                valor = quanto o cliente pagou (ex.: o que passou na maquininha). Se for menor que o preço K11
//                do cadastro, a diferença vira desconto na nota (rateado entre os itens), até 30% do total.
//   consultar  → { id } confere na Focus uma nota que ficou "processando"
//   cancelar   → { id, motivo, senha } cancela em até 30 minutos
//   historico  → { de, ate } notas do período (datas AAAA-MM-DD, horário de Cuiabá)
//   equipe_gerente → { login, nome, senha? } (só CEO) libera alguém como gerente (com senha, cria o login também)
//   maquininha_lista    → vendas da maquininha (últimos 3 dias) com a situação: sem nota, com nota, ignorada
//   maquininha_ignorar  → { id, voltar? } tira (ou devolve) uma venda da lista de "sem nota"
//   maquininha_registrar → { vendas:[{origem_id, valor, forma?, detalhe?, recebido_em?}] } chamada pelo script do
//                          Gmail, sem login, com o cabeçalho x-k10-segredo = MAQUININHA_SEGREDO
//   notas_drive          → { dias? } (mesmo segredo) notas autorizadas/canceladas que ainda não estão no Drive,
//                          com o XML, para o script salvar na pasta K10 do Google Drive
//   notas_drive_ok       → { salvas:[{id,status}] } (mesmo segredo) marca as notas que o script já salvou

const SB_URL = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');

function chaveServico(): string {
  const propria = (Deno.env.get('K10_SERVICE_KEY') || '').trim();
  if (propria) return propria;
  try {
    const novas = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    if (novas && typeof novas.default === 'string' && novas.default) return novas.default;
    const primeira = novas && typeof novas === 'object' ? Object.values(novas).find((x) => typeof x === 'string' && x) : null;
    if (typeof primeira === 'string') return primeira;
  } catch (_) { /* sem chaves novas */ }
  return (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
}
const SB_KEY = chaveServico();

const AMBIENTE: 'producao' | 'homologacao' =
  (Deno.env.get('FOCUS_NFE_AMBIENTE') || '').trim().toLowerCase() === 'producao' ? 'producao' : 'homologacao';
// token colado com espaço, quebra de linha, aspas ou caractere invisível: a Focus recusa ("caracteres inválidos").
// Token da Focus só tem letras e números, então fica só o que é visível e sem acento.
const limparToken = (v: string | undefined) => String(v || '').replace(/[^\x21-\x7e]/g, '').replace(/^["'`]+|["'`]+$/g, '');
const NOME_TOKEN = AMBIENTE === 'producao' ? 'FOCUS_NFE_TOKEN' : 'FOCUS_NFE_TOKEN_HOMOLOGACAO';
const FOCUS_TOKEN = limparToken(Deno.env.get(NOME_TOKEN));

/** descreve o token salvo sem mostrar o token: tamanho e símbolos que não são letras/números */
function pistaToken(): string {
  const estranhos = [...new Set(FOCUS_TOKEN.replace(/[A-Za-z0-9]/g, '').split(''))]
    .map((c) => (c.charCodeAt(0) > 126 || c.charCodeAt(0) < 33 ? 'U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') : c));
  return `O valor salvo tem ${FOCUS_TOKEN.length} caracteres` +
    (estranhos.length ? ` e contém ${estranhos.map((c) => `"${c}"`).join(' ')}, que não são letras nem números` : ', só letras e números') + '.';
}
const FOCUS_URL = AMBIENTE === 'producao' ? 'https://api.focusnfe.com.br' : 'https://homologacao.focusnfe.com.br';
const K11_CNPJ = (Deno.env.get('K11_CNPJ') || '').replace(/\D/g, '');
const SENHA_CEO = (Deno.env.get('NFCE_SENHA_CEO') || '').replace(/[\r\n]+$/, '');
// Padrão: tabela fiscal do app (padrão do contador: CSOSN 500 · CFOP 5405 · PIS/COFINS 08, com CEST).
// NFCE_TRIBUTACAO=simples volta para CSOSN 102 · CFOP 5102 em todas as notas.
const TRIBUTACAO: 'simples' | 'produto' =
  (Deno.env.get('NFCE_TRIBUTACAO') || '').trim().toLowerCase() === 'simples' ? 'simples' : 'produto';
const PADRAO_CONTADOR = { csosn: '500', cfop: '5405', pis: '08' };
const ORIGENS = (Deno.env.get('NFCE_ORIGENS') || 'https://k10delivery.com.br,https://www.k10delivery.com.br')
  .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);

const PRAZO_CANCELAR_MIN = 30;
const MAX_DESCONTO_PCT = 30;              // desconto maior que isso na nota é quase sempre valor digitado errado
const SEGREDO_MAQ = (Deno.env.get('MAQUININHA_SEGREDO') || '').trim();
const MAX_FALHAS_SENHA = 5;
const BLOQUEIO_MIN = 15;
const TEXTO_HOMOLOGACAO = 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL';
const FORMAS: Record<string, string> = { dinheiro: '01', credito: '03', debito: '04', pix: '17' };

class Falha extends Error {
  status: number;
  extra: Record<string, unknown>;
  constructor(status: number, mensagem: string, extra: Record<string, unknown> = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

/* ---------------- utilidades ---------------- */
const soNumeros = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const semAcento = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const reais = (centavos: number) => (Math.round(centavos) / 100).toFixed(2);
const agoraIso = () => new Date().toISOString();

function dataEmissaoCuiaba(d = new Date()): string {
  // Cuiabá fica em UTC-4 o ano todo (sem horário de verão)
  const local = new Date(d.getTime() - 4 * 3600 * 1000);
  return local.toISOString().slice(0, 19) + '-04:00';
}

function gtinValido(codigo: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(codigo)) return false;
  if (/^0+$/.test(codigo)) return false;
  const nums = codigo.split('').map(Number);
  const dv = nums.pop() as number;
  let soma = 0;
  nums.reverse().forEach((n, i) => { soma += n * (i % 2 === 0 ? 3 : 1); });
  return (10 - (soma % 10)) % 10 === dv;
}

function cpfValido(v: string): boolean {
  const c = soNumeros(v);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
}

function cnpjValido(v: string): boolean {
  const c = soNumeros(v);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => {
    let s = 0, p = n - 7;
    for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; }
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

function mascararDoc(v: string | null): string {
  const c = soNumeros(v);
  if (c.length === 11) return `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**`;
  if (c.length === 14) return `**.${c.slice(2, 5)}.${c.slice(5, 8)}/****-${c.slice(12)}`;
  return '';
}

function mascararCnpj(c: string): string {
  return c.length === 14 ? `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}` : '';
}

async function iguais(a: string, b: string): Promise<boolean> {
  // compara pelo resumo SHA-256, sempre no mesmo tempo (não entrega pista pelo relógio)
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode('k10|' + a)),
    crypto.subtle.digest('SHA-256', enc.encode('k10|' + b)),
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let dif = 0;
  for (let i = 0; i < x.length; i++) dif |= x[i] ^ y[i];
  return dif === 0;
}

/* ---------------- CORS ---------------- */
function cabecalhos(req: Request): Record<string, string> {
  const origem = (req.headers.get('origin') || '').replace(/\/+$/, '');
  return {
    'Access-Control-Allow-Origin': ORIGENS.includes(origem) ? origem : ORIGENS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
}
function responder(req: Request, status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: cabecalhos(req) });
}

/* ---------------- banco (PostgREST com a chave secreta) ---------------- */
type Opcoes = { method?: string; body?: unknown; prefer?: string };
async function banco(caminho: string, op: Opcoes = {}): Promise<any> {
  if (!SB_URL || !SB_KEY) throw new Falha(503, 'A função está sem a chave do banco. Confira os secrets da função no Supabase.');
  const h: Record<string, string> = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SB_KEY;
  if (op.prefer) h.Prefer = op.prefer;
  const r = await fetch(SB_URL + '/rest/v1/' + caminho, {
    method: op.method || 'GET',
    headers: h,
    body: op.body === undefined ? undefined : JSON.stringify(op.body),
  });
  const texto = await r.text();
  let j: any = null;
  try { j = texto ? JSON.parse(texto) : null; } catch (_) { j = null; }
  if (!r.ok) {
    const msg = String((j && (j.message || j.hint)) || r.status);
    if (/k10_maquininha|drive_salvo/.test(msg) && /(does not exist|schema cache|não existe)/i.test(msg)) {
      throw new Falha(503, 'Falta criar a tabela da maquininha: rode o arquivo supabase/k10_maquininha.sql no SQL Editor do Supabase.', { sem_tabela: true });
    }
    if (/k10_nfce/.test(msg) && /(does not exist|schema cache|não existe)/i.test(msg)) {
      throw new Falha(503, 'Falta criar as tabelas das notas: rode o arquivo supabase/k10_nfce.sql no SQL Editor do Supabase.');
    }
    const e = new Falha(r.status === 409 ? 409 : 500, 'Banco de dados: ' + msg);
    throw e;
  }
  return j;
}
const q = encodeURIComponent;

/* ---------------- quem está chamando ---------------- */
type Pessoa = { email: string; login: string; nome: string; papel: string };
async function quemChama(req: Request): Promise<Pessoa> {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt || jwt.split('.').length !== 3) throw new Falha(401, 'Sessão expirada. Entre de novo no portal.');
  const r = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + jwt } });
  if (!r.ok) throw new Falha(401, 'Sessão expirada. Entre de novo no portal.');
  const u = await r.json().catch(() => ({}));
  const email = String(u?.email || '').trim().toLowerCase();
  if (!email) throw new Falha(401, 'Sessão expirada. Entre de novo no portal.');
  const linhas = await banco('k10_equipe?select=email,login,nome,papel,ativo&email=eq.' + q(email));
  const e = Array.isArray(linhas) ? linhas[0] : null;
  if (!e || e.ativo === false) throw new Falha(403, 'Este usuário não tem acesso ao portal da equipe.');
  return {
    email,
    login: String(e.login || email.split('@')[0]),
    nome: String(e.nome || e.login || email.split('@')[0]),
    papel: String(e.papel || ''),
  };
}

/* ---------------- senha do CEO (com trava de 5 erros) ---------------- */
async function conferirSenhaCeo(p: Pessoa, senha: unknown) {
  if (SENHA_CEO.length < 6) {
    throw new Falha(503, 'A senha do CEO para notas ainda não foi cadastrada no Supabase (secret NFCE_SENHA_CEO).');
  }
  const linhas = await banco('k10_nfce_trava?select=falhas,bloqueado_ate&usuario=eq.' + q(p.email));
  const t = Array.isArray(linhas) ? linhas[0] : null;
  if (t && t.bloqueado_ate && new Date(t.bloqueado_ate).getTime() > Date.now()) {
    const min = Math.max(1, Math.ceil((new Date(t.bloqueado_ate).getTime() - Date.now()) / 60000));
    throw new Falha(429, `A senha do CEO foi digitada errado muitas vezes. Aguarde ${min} min para tentar de novo.`);
  }
  const ok = typeof senha === 'string' && senha.length > 0 && senha.length <= 200 && await iguais(senha, SENHA_CEO);
  const gravar = (falhas: number, bloqueado_ate: string | null) => banco('k10_nfce_trava?on_conflict=usuario', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: [{ usuario: p.email, falhas, bloqueado_ate, atualizado_em: agoraIso() }],
  });
  if (!ok) {
    const falhas = ((t && Number(t.falhas)) || 0) + 1;
    if (falhas >= MAX_FALHAS_SENHA) {
      await gravar(0, new Date(Date.now() + BLOQUEIO_MIN * 60000).toISOString());
      throw new Falha(429, `Senha do CEO errada ${MAX_FALHAS_SENHA} vezes. Emitir e cancelar ficam bloqueados por ${BLOQUEIO_MIN} minutos para este usuário.`);
    }
    await gravar(falhas, null);
    const resta = MAX_FALHAS_SENHA - falhas;
    throw new Falha(403, `Senha do CEO incorreta. ${resta === 1 ? 'Resta 1 tentativa' : `Restam ${resta} tentativas`}.`, { senha: false });
  }
  if (t && (Number(t.falhas) || t.bloqueado_ate)) await gravar(0, null);
}

/* ---------------- produtos da K11 ---------------- */
type Produto = {
  id: string; nome: string; categoria: string; preco: number; estoque: number | null;
  ean: string; ncm: string; cest: string; csosn: string; cfop: string; pis: string; origem: string;
  custo: number | null;                    // custo de compra (centavos) · só vai para o CEO
  pronto: boolean; falta: string[];
};

function proibidoNaK11(id: string, nome: string, categoria: string, ncm: string): boolean {
  const t = semAcento(id + ' ' + nome);
  if (/isqueiro|(^|\s)bic(-|\s|$)/.test(t)) return true;                  // isqueiro
  if (/^(2402|9613)/.test(ncm)) return true;                               // NCM de cigarro / isqueiro
  if (/cigarr|palheiro|marlboro|rothmans|lucky|kent|carlton|new york|ny-azul/.test(t)) return true;
  if (semAcento(categoria) === 'tabacaria' && !/essencia|narguil|(^|\s)ess-/.test(t)) return true;
  if (id === 'ficha-sinuca') return true;                                  // serviço, não é mercadoria
  return false;
}

type SemCodigo = { id: string; nome: string; categoria: string };
async function produtosK11(): Promise<{ lista: Produto[]; porId: Map<string, Produto>; semCodigo: number; semCodigoLista: SemCodigo[] }> {
  const [cat, est] = await Promise.all([
    banco('k10_catalogo?select=id,publico,privado&tipo=eq.p&order=ordem.asc'),
    banco('k10_estado?select=dados&chave=eq.fiscal'),
  ]);
  const fiscal = (Array.isArray(est) && est[0] && est[0].dados) || {};
  const fp = (fiscal && typeof fiscal.produtos === 'object' && fiscal.produtos) || {};
  const lista: Produto[] = [];
  let semCodigo = 0;
  const semCodigoLista: SemCodigo[] = [];
  for (const r of Array.isArray(cat) ? cat : []) {
    const pu = r.publico || {}, pr = r.privado || {}, f = fp[r.id] || {};
    const id = String(r.id);
    const nome = String(pu.name || id).replace(/\s+/g, ' ').trim().slice(0, 120);
    const categoria = String(pu.category || '');
    const ncm = soNumeros(f.ncm);
    if (pu.active === false || f.k11 === false) continue;
    if (proibidoNaK11(id, nome, categoria, ncm)) continue;
    const preco = Math.round(Number(pr.price11 ?? pu.price11));
    const ean = soNumeros(f.ean);
    const falta: string[] = [];
    if (!gtinValido(ean)) { semCodigo++; semCodigoLista.push({ id, nome, categoria }); continue; }   // só produto com código de barras
    if (!/^\d{8}$/.test(ncm)) falta.push('NCM');
    if (!(preco > 0)) falta.push('preço K11');
    const cest = soNumeros(f.cest);
    const csosn = soNumeros(f.csosn) || PADRAO_CONTADOR.csosn;
    const cfop = soNumeros(f.cfop) || PADRAO_CONTADOR.cfop;
    const pis = soNumeros(f.pis) || PADRAO_CONTADOR.pis;
    if (TRIBUTACAO === 'produto') {
      if (!/^\d{7}$/.test(cest)) falta.push('CEST');                        // CEST obrigatório (padrão do contador)
      if (!/^\d{3}$/.test(csosn)) falta.push('CSOSN');
      if (!/^5\d{3}$/.test(cfop)) falta.push('CFOP');
      if (!/^\d{2}$/.test(pis)) falta.push('PIS/COFINS');
    }
    const origem = /^[0-8]$/.test(String(f.origem ?? '')) ? String(f.origem) : (ncm.startsWith('220830') ? '2' : '0');
    const estoque = pr.stock11 === null || pr.stock11 === undefined ? null : Math.round(Number(pr.stock11));
    const custo = typeof pr.cost === 'number' && Number.isFinite(pr.cost) && pr.cost >= 0 ? Math.round(pr.cost) : null;
    lista.push({ id, nome, categoria, preco, estoque, ean, ncm, cest, csosn, cfop, pis, origem, custo, pronto: !falta.length, falta });
  }
  lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  semCodigoLista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return { lista, porId: new Map(lista.map((p) => [p.id, p])), semCodigo, semCodigoLista };
}

function configuracao() {
  const faltando: string[] = [];
  if (!FOCUS_TOKEN) faltando.push(AMBIENTE === 'producao' ? NOME_TOKEN : NOME_TOKEN + ' (ou FOCUS_NFE_AMBIENTE=producao)');
  if (!cnpjValido(K11_CNPJ)) faltando.push('K11_CNPJ');
  if (SENHA_CEO.length < 6) faltando.push('NFCE_SENHA_CEO');
  return {
    ambiente: AMBIENTE,
    pronto: !faltando.length,
    faltando,
    cnpj: mascararCnpj(K11_CNPJ),
    tributacao: TRIBUTACAO,
    tributacao_texto: TRIBUTACAO === 'simples'
      ? 'Simples Nacional · CSOSN 102 · CFOP 5102 em todas as notas'
      : 'Simples Nacional · tabela fiscal do app (padrão do contador: CSOSN 500 · CFOP 5405 · PIS/COFINS 08, com CEST)',
    prazo_cancelar_min: PRAZO_CANCELAR_MIN,
  };
}

/* ---------------- nota → resposta para o site ---------------- */
function urlFocus(caminho: unknown): string | null {
  const c = String(caminho || '');
  if (!c) return null;
  if (/^https:\/\//.test(c)) return c;
  return c.startsWith('/') ? FOCUS_URL + c : null;
}

function paraSite(n: any) {
  const autorizada = n.autorizada_em ? new Date(n.autorizada_em).getTime() : 0;
  const limite = autorizada ? autorizada + PRAZO_CANCELAR_MIN * 60000 : 0;
  const itens = Array.isArray(n.itens) ? n.itens : [];
  const desconto = itens.reduce((s: number, i: any) => s + (Number(i?.desconto) || 0), 0);
  return {
    id: n.id,
    ambiente: n.ambiente,
    status: n.status,
    numero: n.numero,
    serie: n.serie,
    chave: n.chave,
    total: n.total,
    desconto,                                   // centavos de desconto na nota (0 = preço do cadastro)
    total_bruto: n.total + desconto,            // total pelo preço K11 do cadastro
    pagamento: n.pagamento,
    recebido: n.recebido,
    troco: n.troco,
    cpf: mascararDoc(n.cpf),
    itens: n.itens,
    emitida_por: n.emitida_por_nome || n.emitida_por,
    mensagem: n.mensagem,
    xml: n.caminho_xml,
    danfe: n.caminho_danfe,
    qrcode: n.qrcode_url,
    consulta: n.url_consulta,
    xml_cancelamento: n.caminho_xml_cancelamento,
    criado_em: n.criado_em,
    autorizada_em: n.autorizada_em,
    cancelar_ate: n.status === 'autorizada' && limite ? new Date(limite).toISOString() : null,
    cancelada_em: n.cancelada_em,
    cancelada_por: n.cancelada_por,
    justificativa: n.justificativa,
  };
}

/* ---------------- Focus NFe ---------------- */
async function focus(metodo: string, caminho: string, corpo?: unknown): Promise<{ http: number; j: any; rede: boolean }> {
  if (!FOCUS_TOKEN) throw new Falha(503, 'O token da Focus NFe não está cadastrado no Supabase.');
  try {
    const r = await fetch(FOCUS_URL + caminho, {
      method: metodo,
      headers: { Authorization: 'Basic ' + btoa(FOCUS_TOKEN + ':'), 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(55000),
    });
    const texto = await r.text();
    let j: any = null;
    try { j = texto ? JSON.parse(texto) : null; } catch (_) { j = { mensagem: texto.slice(0, 300) }; }
    return { http: r.status, j: j || {}, rede: false };
  } catch (_) {
    return { http: 0, j: {}, rede: true };
  }
}

function mensagemFocus(j: any): string {
  const partes: string[] = [];
  if (j?.mensagem_sefaz) partes.push(String(j.mensagem_sefaz));
  if (j?.mensagem && !partes.includes(String(j.mensagem))) partes.push(String(j.mensagem));
  if (Array.isArray(j?.erros)) for (const e of j.erros.slice(0, 5)) partes.push(String(e?.mensagem || e?.campo || e));
  const s = partes.join(' · ').replace(/\s+/g, ' ').trim();
  return (j?.status_sefaz ? `[${j.status_sefaz}] ` : '') + (s || 'Sem resposta da Sefaz.');
}

function camposAutorizada(j: any) {
  return {
    status: 'autorizada',
    numero: j.numero ? String(j.numero) : null,
    serie: j.serie ? String(j.serie) : null,
    chave: j.chave_nfe ? String(j.chave_nfe).replace(/^NFe/i, '') : null,
    caminho_xml: urlFocus(j.caminho_xml_nota_fiscal),
    caminho_danfe: urlFocus(j.caminho_danfe),
    qrcode_url: j.qrcode_url ? String(j.qrcode_url) : null,
    url_consulta: j.url_consulta_nf ? String(j.url_consulta_nf) : null,
    mensagem: mensagemFocus(j),
  };
}

async function atualizar(id: string, campos: Record<string, unknown>) {
  const r = await banco('k10_nfce?id=eq.' + q(id), {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { ...campos, atualizado_em: agoraIso() },
  });
  return Array.isArray(r) ? r[0] : r;
}

/** aplica uma resposta da Focus (emissão ou consulta) na nota guardada */
async function aplicarResposta(nota: any, http: number, j: any, rede: boolean) {
  const st = String(j?.status || '');
  if (rede || http === 0 || http >= 500 || st === 'processando_autorizacao' || j?.codigo === 'pending_operation') {
    return nota.status === 'processando' ? nota
      : await atualizar(nota.id, { status: 'processando', mensagem: 'Aguardando a resposta da Sefaz. Toque em "Conferir" em instantes.' });
  }
  if (st === 'autorizado') {
    return await atualizar(nota.id, { ...camposAutorizada(j), autorizada_em: nota.autorizada_em || agoraIso() });
  }
  if (st === 'cancelado') {
    return await atualizar(nota.id, {
      ...camposAutorizada(j),
      status: 'cancelada',
      autorizada_em: nota.autorizada_em || nota.criado_em,
      cancelada_em: nota.cancelada_em || agoraIso(),
      caminho_xml_cancelamento: urlFocus(j.caminho_xml_cancelamento) || nota.caminho_xml_cancelamento,
    });
  }
  if (st === 'erro_autorizacao' || st === 'denegado') {
    return await atualizar(nota.id, { status: 'recusada', mensagem: mensagemFocus(j) });
  }
  if (http === 401 || http === 403) {
    return await atualizar(nota.id, { status: 'erro', mensagem: `A Focus NFe recusou o token: confira o secret ${NOME_TOKEN} no Supabase (ambiente de ${AMBIENTE === 'producao' ? 'produção' : 'teste'}). ${pistaToken()} ` + mensagemFocus(j) });
  }
  if (http === 404 && nota.status === 'processando') {
    return await atualizar(nota.id, { status: 'erro', mensagem: 'A nota não chegou à Focus NFe. Nenhuma nota foi emitida; faça a venda de novo.' });
  }
  return await atualizar(nota.id, { status: 'erro', mensagem: mensagemFocus(j) });
}

/* ---------------- desconto na nota ----------------
   Reparte o desconto entre os itens, proporcional ao valor de cada um (o último fica com o resto
   dos centavos). Nenhum item fica com valor zero. Grava em cada item: desconto e liquido. */
function ratearDesconto(itens: any[], desconto: number) {
  const bruto = itens.reduce((s, it) => s + it.total, 0);
  let resto = desconto;
  itens.forEach((it, i) => {
    let d = i === itens.length - 1 ? resto : Math.floor(desconto * it.total / bruto);
    d = Math.max(0, Math.min(d, it.total - 1));
    it.desconto = d;
    resto -= d;
  });
  for (const it of itens) {                    // sobra de centavos (item que bateu no limite)
    if (resto <= 0) break;
    const x = Math.min(it.total - 1 - it.desconto, resto);
    if (x > 0) { it.desconto += x; resto -= x; }
  }
  if (resto > 0) throw new Falha(400, 'Desconto grande demais para estes produtos.');
  for (const it of itens) it.liquido = it.total - it.desconto;
}

/* ---------------- vendas da maquininha Sicredi (lidas do Gmail) ---------------- */
const FORMAS_MAQ = ['credito', 'debito', 'pix'];

async function buscarMaquininha(id: unknown) {
  const s = String(id || '');
  if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Falha(400, 'Venda da maquininha inválida.');
  const r = await banco('k10_maquininha?select=*&id=eq.' + q(s));
  if (!Array.isArray(r) || !r[0]) throw new Falha(404, 'Venda da maquininha não encontrada. Atualize a lista.');
  return r[0];
}

/** situação da venda olhando a nota ligada: sem nota, processando, com nota (autorizada) ou ignorada */
async function estadoMaquininha(m: any, notas?: Map<string, any>): Promise<string> {
  if (m.status === 'ignorada') return 'ignorada';
  if (!m.nota_id) return 'pendente';
  let n = notas ? notas.get(m.nota_id) : null;
  if (!notas) { const r = await banco('k10_nfce?select=id,status,numero&id=eq.' + q(m.nota_id)); n = Array.isArray(r) ? r[0] : null; }
  if (!n) return 'pendente';
  if (n.status === 'autorizada') return 'com_nota';
  if (n.status === 'processando') return 'processando';
  return 'pendente';                           // recusada, erro ou cancelada: precisa de nota de novo
}

async function maquininhaLista() {
  const desde = new Date(Date.now() - 3 * 864e5).toISOString();
  const r = await banco('k10_maquininha?select=*&recebido_em=gte.' + q(desde) + '&order=recebido_em.desc&limit=200');
  const lista = Array.isArray(r) ? r : [];
  const ids = [...new Set(lista.map((m: any) => m.nota_id).filter(Boolean))];
  const notas = new Map<string, any>();
  if (ids.length) {
    const ns = await banco('k10_nfce?select=id,status,numero&id=in.(' + ids.map(q).join(',') + ')');
    for (const n of Array.isArray(ns) ? ns : []) notas.set(n.id, n);
  }
  const vendas = [];
  for (const m of lista) {
    const estado = await estadoMaquininha(m, notas);
    const n = m.nota_id ? notas.get(m.nota_id) : null;
    vendas.push({
      id: m.id, valor: m.valor, forma: m.forma || '', detalhe: m.detalhe || '', recebido_em: m.recebido_em,
      estado, nota_numero: estado === 'com_nota' && n ? n.numero : null, marcado_por: m.marcado_por || null,
    });
  }
  return { vendas, ligada: !!SEGREDO_MAQ };
}

async function maquininhaIgnorar(p: Pessoa, b: any) {
  const m = await buscarMaquininha(b.id);
  const voltar = b.voltar === true;
  if (!voltar && (await estadoMaquininha(m)) === 'com_nota') throw new Falha(400, 'Essa venda já tem nota.');
  await banco('k10_maquininha?id=eq.' + q(m.id), {
    method: 'PATCH', prefer: 'return=minimal',
    body: { status: voltar ? 'pendente' : 'ignorada', marcado_por: p.nome, atualizado_em: agoraIso() },
  });
  return maquininhaLista();
}

/** o script do Gmail/Drive não tem login no portal: entra só com o segredo MAQUININHA_SEGREDO */
async function conferirSegredoScript(req: Request) {
  if (SEGREDO_MAQ.length < 20) throw new Falha(503, 'Cadastre o secret MAQUININHA_SEGREDO (20 letras/números ou mais) na função k10-nfce.');
  const enviado = String(req.headers.get('x-k10-segredo') || '');
  if (!enviado || !(await iguais(enviado, SEGREDO_MAQ))) throw new Falha(401, 'Segredo da maquininha incorreto.');
}

/** chamada pelo script do Gmail (sem login): grava os valores lidos dos e-mails da maquininha */
async function maquininhaRegistrar(req: Request, b: any) {
  await conferirSegredoScript(req);
  const vendas = Array.isArray(b.vendas) ? b.vendas.slice(0, 50) : [];
  const linhas: any[] = [];
  for (const v of vendas) {
    const origem = String(v?.origem_id || '');
    const valor = Math.round(Number(v?.valor));
    if (!/^[\w.:@<>+=-]{6,200}$/.test(origem)) continue;
    if (!Number.isInteger(valor) || valor < 1 || valor > 1000000) continue;
    const forma = FORMAS_MAQ.includes(String(v?.forma)) ? String(v.forma) : null;
    const quando = new Date(String(v?.recebido_em || ''));
    const ok = !isNaN(quando.getTime()) && quando.getTime() > Date.now() - 7 * 864e5 && quando.getTime() < Date.now() + 600000;
    linhas.push({
      origem_id: origem, valor, forma,
      detalhe: String(v?.detalhe || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140) || null,
      recebido_em: ok ? quando.toISOString() : agoraIso(),
    });
  }
  if (linhas.length) {
    await banco('k10_maquininha?on_conflict=origem_id', {
      method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal', body: linhas,
    });
  }
  return { ok: true, recebidas: vendas.length, gravadas: linhas.length };
}

/** chamada pelo script do Drive (sem login): notas autorizadas/canceladas que ainda não foram salvas na
 *  pasta K10 do Google Drive (coluna drive_salvo diferente da situação), com o XML oficial. */
async function notasParaDrive(req: Request, b: any) {
  await conferirSegredoScript(req);
  const dias = Math.min(Math.max(Math.round(Number(b.dias) || 7), 1), 31);
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  const r = await banco('k10_nfce?select=id,numero,serie,chave,status,ambiente,total,itens,pagamento,criado_em,autorizada_em,cancelada_em,justificativa,' +
    'caminho_xml,caminho_danfe,caminho_xml_cancelamento,drive_salvo&status=in.(autorizada,cancelada)&criado_em=gte.' + q(desde) + '&order=criado_em.asc&limit=2000');
  const pendentes = (Array.isArray(r) ? r : []).filter((n: any) => n.drive_salvo !== n.status);
  const lote = pendentes.slice(0, 15);
  const notas = [];
  for (const n of lote) {
    const itens = Array.isArray(n.itens) ? n.itens : [];
    notas.push({
      id: n.id, numero: n.numero, serie: n.serie, chave: n.chave, status: n.status, ambiente: n.ambiente,
      total: n.total, desconto: itens.reduce((s: number, i: any) => s + (Number(i?.desconto) || 0), 0),
      pagamento: n.pagamento, criado_em: n.criado_em, autorizada_em: n.autorizada_em, cancelada_em: n.cancelada_em,
      justificativa: n.justificativa, danfe: n.caminho_danfe,
      itens: itens.map((i: any) => ({ nome: i.nome, q: i.q, preco: i.preco, total: i.total, desconto: i.desconto || 0 })),
      xml: await baixarFocus(n.caminho_xml),
      xml_cancelamento: n.status === 'cancelada' ? await baixarFocus(n.caminho_xml_cancelamento) : null,
    });
  }
  return { notas, restam: pendentes.length - lote.length };
}

/** o script avisa quais notas já estão no Drive: b.salvas = [{ id, status }] */
async function notasDriveOk(req: Request, b: any) {
  await conferirSegredoScript(req);
  const salvas = (Array.isArray(b.salvas) ? b.salvas : []).slice(0, 50);
  let marcadas = 0;
  for (const s of salvas) {
    const id = String(s?.id || ''), st = String(s?.status || '');
    if (!/^[0-9a-f-]{36}$/i.test(id) || !['autorizada', 'cancelada'].includes(st)) continue;
    await banco('k10_nfce?id=eq.' + q(id) + '&status=eq.' + q(st), { method: 'PATCH', prefer: 'return=minimal', body: { drive_salvo: st } });
    marcadas++;
  }
  return { ok: true, marcadas };
}

/** baixa um arquivo da Focus NFe (XML) com o token; null se não vier */
async function baixarFocus(url: string | null): Promise<string | null> {
  if (!url || !/^https:\/\/(api|homologacao)\.focusnfe\.com\.br\//.test(url)) return null;
  try {
    const r = await fetch(url, { headers: FOCUS_TOKEN ? { Authorization: 'Basic ' + btoa(FOCUS_TOKEN + ':') } : {}, signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    const t = await r.text();
    return t.trim().startsWith('<') ? t : null;
  } catch (_) { return null; }
}

/* ---------------- ações ---------------- */
async function emitir(p: Pessoa, b: any) {
  const cfg = configuracao();
  if (!cfg.pronto) throw new Falha(503, 'A emissão ainda não está configurada no Supabase. Falta: ' + cfg.faltando.join(', ') + '.');
  const chave = String(b.chave || '').toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(chave)) throw new Falha(400, 'Pedido inválido. Atualize a página.');
  const ref = 'k11' + chave.replace(/-/g, '');

  await conferirSenhaCeo(p, b.senha);

  // a mesma venda enviada duas vezes (internet caiu, toque duplo) não vira duas notas
  const ja = await banco('k10_nfce?select=*&ref=eq.' + q(ref));
  if (Array.isArray(ja) && ja[0]) {
    let n = ja[0];
    if (n.status === 'processando') {
      const r = await focus('GET', '/v2/nfce/' + q(ref));
      n = await aplicarResposta(n, r.http, r.j, r.rede);
    }
    return { nota: paraSite(n), repetida: true };
  }

  const pagamento = String(b.pagamento || '');
  if (!FORMAS[pagamento]) throw new Falha(400, 'Escolha a forma de pagamento.');
  const pedidos = Array.isArray(b.itens) ? b.itens : [];
  if (!pedidos.length) throw new Falha(400, 'Adicione pelo menos um produto.');
  if (pedidos.length > 60) throw new Falha(400, 'Máximo de 60 produtos diferentes por nota.');

  const { porId } = await produtosK11();
  const juntos = new Map<string, number>();
  for (const it of pedidos) {
    const id = String(it?.id || '');
    const qtd = Number(it?.q);
    if (!Number.isInteger(qtd) || qtd < 1 || qtd > 999) throw new Falha(400, 'Quantidade inválida.');
    juntos.set(id, (juntos.get(id) || 0) + qtd);
  }
  const itens: any[] = [];
  let total = 0;
  for (const [id, qtd] of juntos) {
    const pr = porId.get(id);
    if (!pr) throw new Falha(422, 'Um dos produtos não pode sair na nota da K11 (sem código de barras, inativo, cigarro ou isqueiro). Atualize a lista.');
    if (!pr.pronto) throw new Falha(422, `${pr.nome}: falta ${pr.falta.join(', ')} no cadastro fiscal. Peça ao CEO para completar.`);
    if (qtd > 999) throw new Falha(400, 'Quantidade inválida.');
    const valor = pr.preco * qtd;
    total += valor;
    itens.push({ id, nome: pr.nome, q: qtd, preco: pr.preco, total: valor, ean: pr.ean, ncm: pr.ncm, cest: pr.cest, csosn: pr.csosn, cfop: pr.cfop, pis: pr.pis, origem: pr.origem });
  }
  if (!(total > 0)) throw new Falha(400, 'Total inválido.');
  if (total > 1000000) throw new Falha(400, 'Total acima de R$ 10.000,00: confira as quantidades.');
  const totalBruto = total;

  // venda da maquininha (lida do e-mail): a nota tem que sair com o mesmo valor
  let maq: any = null;
  if (b.maquininha_id) {
    maq = await buscarMaquininha(b.maquininha_id);
    const estado = await estadoMaquininha(maq);
    if (estado === 'com_nota' || estado === 'processando') throw new Falha(409, 'Essa venda da maquininha já tem nota. Atualize a lista.');
    if (b.valor === undefined || b.valor === null || b.valor === '') b.valor = maq.valor;
    if (Math.round(Number(b.valor)) !== maq.valor) {
      throw new Falha(400, `O valor da nota tem que ser o mesmo da maquininha (R$ ${reais(maq.valor).replace('.', ',')}).`);
    }
  }

  // valor cobrado menor que o preço do cadastro: a diferença vira desconto na nota
  let desconto = 0;
  if (b.valor !== undefined && b.valor !== null && b.valor !== '') {
    const valor = Math.round(Number(b.valor));
    if (!Number.isInteger(valor) || valor < 1) throw new Falha(400, 'Valor cobrado inválido.');
    if (valor > totalBruto) {
      throw new Falha(400, `O valor cobrado (R$ ${reais(valor).replace('.', ',')}) é maior que os produtos do cupom (R$ ${reais(totalBruto).replace('.', ',')}). Falta pôr produto no cupom.`);
    }
    desconto = totalBruto - valor;
    if (desconto * 100 > totalBruto * MAX_DESCONTO_PCT) {
      throw new Falha(400, `Desconto de R$ ${reais(desconto).replace('.', ',')} passa de ${MAX_DESCONTO_PCT}% do total. Confira o valor cobrado e os produtos.`);
    }
  }
  ratearDesconto(itens, desconto);
  total = totalBruto - desconto;

  let recebido: number | null = null, troco = 0;
  if (pagamento === 'dinheiro' && b.recebido !== undefined && b.recebido !== null && b.recebido !== '') {
    recebido = Math.round(Number(b.recebido));
    if (!Number.isFinite(recebido) || recebido < total) throw new Falha(400, 'O dinheiro recebido é menor que o total.');
    if (recebido > total + 50000) throw new Falha(400, 'Troco acima de R$ 500,00: confira o valor recebido.');
    troco = recebido - total;
  }

  const cpf = soNumeros(b.cpf);
  if (cpf && !(cpfValido(cpf) || cnpjValido(cpf))) throw new Falha(400, 'CPF ou CNPJ do cliente inválido.');

  // 1) guarda a nota como "processando" antes de falar com a Focus
  let nota: any;
  try {
    const r = await banco('k10_nfce', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        ref, ambiente: AMBIENTE, status: 'processando', total, pagamento, recebido, troco,
        cpf: cpf || null, itens, emitida_por: p.email, emitida_por_nome: p.nome,
        mensagem: 'Enviando para a Sefaz…',
      },
    });
    nota = Array.isArray(r) ? r[0] : r;
  } catch (e) {
    if (e instanceof Falha && e.status === 409) {
      const again = await banco('k10_nfce?select=*&ref=eq.' + q(ref));
      return { nota: paraSite(again[0]), repetida: true };
    }
    throw e;
  }
  // liga a venda da maquininha a esta nota (se a nota for recusada, a venda volta para "sem nota")
  if (maq) {
    try {
      await banco('k10_maquininha?id=eq.' + q(maq.id), {
        method: 'PATCH', prefer: 'return=minimal',
        body: { nota_id: nota.id, status: 'pendente', marcado_por: p.nome, atualizado_em: agoraIso() },
      });
    } catch (e) { console.error('k10-nfce maquininha', e instanceof Error ? e.message : e); }   // não segura a nota
  }

  // 2) monta a NFC-e
  const homolog = AMBIENTE === 'homologacao';
  const pag: Record<string, unknown> = {
    forma_pagamento: FORMAS[pagamento],
    valor_pagamento: reais(pagamento === 'dinheiro' && recebido ? recebido : total),
  };
  if (pagamento !== 'dinheiro') pag.tipo_integracao = '2';               // maquininha / PIX fora do sistema
  const corpo: Record<string, unknown> = {
    cnpj_emitente: K11_CNPJ,
    data_emissao: dataEmissaoCuiaba(),
    natureza_operacao: 'VENDA AO CONSUMIDOR',
    presenca_comprador: '1',
    consumidor_final: '1',
    modalidade_frete: '9',
    local_destino: '1',
    indicador_inscricao_estadual_destinatario: '9',
    items: itens.map((it, i) => {
      const linha: Record<string, unknown> = {
        numero_item: String(i + 1),
        codigo_produto: it.id.slice(0, 60),
        descricao: homolog && i === 0 ? TEXTO_HOMOLOGACAO : it.nome,
        codigo_ncm: it.ncm,
        codigo_barras_comercial: it.ean,
        codigo_barras_tributavel: it.ean,
        unidade_comercial: 'UN',
        unidade_tributavel: 'UN',
        quantidade_comercial: it.q.toFixed(4),
        quantidade_tributavel: it.q.toFixed(4),
        valor_unitario_comercial: reais(it.preco),
        valor_unitario_tributavel: reais(it.preco),
        valor_bruto: reais(it.total),
        icms_origem: it.origem,
      };
      if (it.desconto > 0) linha.valor_desconto = reais(it.desconto);
      if (TRIBUTACAO === 'produto') {
        linha.cfop = it.cfop;
        linha.icms_situacao_tributaria = it.csosn;
        if (/^\d{7}$/.test(it.cest)) linha.cest = it.cest;
        if (/^\d{2}$/.test(it.pis)) {
          linha.pis_situacao_tributaria = it.pis;
          linha.cofins_situacao_tributaria = it.pis;
          if (Number(it.pis) >= 49) {
            Object.assign(linha, {
              pis_base_calculo: '0.00', pis_aliquota_porcentual: '0.00', pis_valor: '0.00',
              cofins_base_calculo: '0.00', cofins_aliquota_porcentual: '0.00', cofins_valor: '0.00',
            });
          }
        }
      } else {
        // padrão simples do Simples Nacional, até o contador confirmar a tributação de cada produto
        linha.cfop = '5102';
        linha.icms_situacao_tributaria = '102';
      }
      return linha;
    }),
    formas_pagamento: [pag],
  };
  if (troco > 0) corpo.valor_troco = reais(troco);
  if (cpf.length === 11) corpo.cpf_destinatario = cpf;
  if (cpf.length === 14) corpo.cnpj_destinatario = cpf;
  if (cpf && homolog) corpo.nome_destinatario = 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL';

  // 3) envia (a NFC-e é autorizada ou recusada na mesma hora)
  const r = await focus('POST', '/v2/nfce?ref=' + q(ref), corpo);
  if (r.http === 422 && r.j?.codigo === 'already_processed') {
    const c = await focus('GET', '/v2/nfce/' + q(ref));
    nota = await aplicarResposta(nota, c.http, c.j, c.rede);
  } else {
    nota = await aplicarResposta(nota, r.http, r.j, r.rede);
  }
  return { nota: paraSite(nota) };
}

async function buscarNota(id: unknown) {
  const s = String(id || '');
  if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Falha(400, 'Nota inválida.');
  const r = await banco('k10_nfce?select=*&id=eq.' + q(s));
  if (!Array.isArray(r) || !r[0]) throw new Falha(404, 'Nota não encontrada.');
  return r[0];
}

async function consultar(b: any) {
  let n = await buscarNota(b.id);
  if (n.status === 'processando') {
    const r = await focus('GET', '/v2/nfce/' + q(n.ref));
    n = await aplicarResposta(n, r.http, r.j, r.rede);
  } else if (n.status === 'autorizada') {
    // nota autorizada só muda se a Focus disser com certeza que foi cancelada (ex.: pelo painel da Focus)
    const r = await focus('GET', '/v2/nfce/' + q(n.ref));
    if (!r.rede && r.http === 200 && r.j?.status === 'cancelado') n = await aplicarResposta(n, r.http, r.j, r.rede);
  }
  return { nota: paraSite(n) };
}

async function cancelar(p: Pessoa, b: any) {
  let n = await buscarNota(b.id);
  if (n.status === 'cancelada') return { nota: paraSite(n) };
  if (n.status !== 'autorizada') throw new Falha(400, 'Só dá para cancelar nota autorizada.');
  const desde = new Date(n.autorizada_em || n.criado_em).getTime();
  if (Date.now() - desde > PRAZO_CANCELAR_MIN * 60000) {
    throw new Falha(400, `Passou o prazo de ${PRAZO_CANCELAR_MIN} minutos para cancelar esta nota. Fale com o contador.`);
  }
  const justificativa = String(b.motivo || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\w .,;:()\/-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (justificativa.length < 15 || justificativa.length > 255) throw new Falha(400, 'Escreva o motivo do cancelamento (de 15 a 255 letras).');
  await conferirSenhaCeo(p, b.senha);

  let r = await focus('DELETE', '/v2/nfce/' + q(n.ref), { justificativa });
  if (String(r.j?.status || '') !== 'cancelado' && !r.rede && r.http !== 0) {
    // pode já ter sido cancelada antes (toque duplo ou painel da Focus): confere
    const c = await focus('GET', '/v2/nfce/' + q(n.ref));
    if (!c.rede && c.http === 200 && c.j?.status === 'cancelado') r = c;
  }
  const st = String(r.j?.status || '');
  if (st === 'cancelado') {
    n = await atualizar(n.id, {
      status: 'cancelada',
      cancelada_em: agoraIso(),
      cancelada_por: p.nome,
      justificativa,
      caminho_xml_cancelamento: urlFocus(r.j.caminho_xml_cancelamento) || n.caminho_xml_cancelamento,
      mensagem: mensagemFocus(r.j),
    });
    return { nota: paraSite(n) };
  }
  if (r.rede || r.http === 0 || r.http >= 500) throw new Falha(502, 'A Focus NFe não respondeu. Tente cancelar de novo em instantes.');
  throw new Falha(422, 'A Sefaz não cancelou: ' + mensagemFocus(r.j));
}

function diaValido(s: unknown): string | null {
  const v = String(s || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T12:00:00Z').getTime()) ? v : null;
}

async function historico(b: any) {
  const hoje = dataEmissaoCuiaba().slice(0, 10);
  const de = diaValido(b.de) || hoje;
  const ate = diaValido(b.ate) || hoje;
  if (ate < de) throw new Falha(400, 'A data final é antes da inicial.');
  const dias = (new Date(ate + 'T12:00:00Z').getTime() - new Date(de + 'T12:00:00Z').getTime()) / 864e5;
  if (dias > 93) throw new Falha(400, 'Escolha no máximo 3 meses por vez.');
  const fim = new Date(new Date(ate + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
  const r = await banco('k10_nfce?select=*&criado_em=gte.' + q(de + 'T00:00:00-04:00') +
    '&criado_em=lt.' + q(fim + 'T00:00:00-04:00') + '&order=criado_em.desc&limit=2000');
  return { de, ate, notas: (Array.isArray(r) ? r : []).map(paraSite) };
}

async function liberarGerente(p: Pessoa, b: any) {
  if (p.papel !== 'admin') throw new Falha(403, 'Somente o CEO libera gerente.');
  const login = String(b.login || '').trim().toLowerCase();
  const nome = String(b.nome || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw new Falha(400, 'Usuário inválido (3 a 30 letras minúsculas, números, ponto ou traço).');
  if (nome.length < 2) throw new Falha(400, 'Informe o nome do gerente.');
  const dominio = p.email.split('@')[1] || 'k10delivery.app';
  const email = login + '@' + dominio;
  if (email === p.email) throw new Falha(400, 'Você não pode mudar o seu próprio acesso.');
  let conta = 'existente';
  const senha = typeof b.senha === 'string' ? b.senha : '';
  if (senha) {
    if (senha.length < 10 || senha.length > 72) throw new Falha(400, 'A senha do gerente precisa ter de 10 a 72 caracteres.');
    const h: Record<string, string> = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    if (SB_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SB_KEY;
    const r = await fetch(SB_URL + '/auth/v1/admin/users', {
      method: 'POST', headers: h, body: JSON.stringify({ email, password: senha, email_confirm: true }),
    });
    if (r.ok) conta = 'criada';
    else {
      const j = await r.json().catch(() => ({}));
      const msg = String(j?.msg || j?.message || j?.error_description || r.status);
      if (!/already|registered|exists/i.test(msg)) throw new Falha(400, 'Não consegui criar o login do gerente: ' + msg);
    }
  }
  const ja = await banco('k10_equipe?select=email,papel&email=eq.' + q(email));
  if (Array.isArray(ja) && ja[0]) {
    if (ja[0].papel === 'admin') throw new Falha(400, 'Esse usuário é CEO. Desative ou use outro usuário.');
    await banco('k10_equipe?email=eq.' + q(email), { method: 'PATCH', prefer: 'return=minimal', body: { login, nome, papel: 'gerente', ativo: true } });
  } else {
    await banco('k10_equipe', { method: 'POST', prefer: 'return=minimal', body: { email, login, nome, papel: 'gerente', ativo: true } });
  }
  return { ok: true, email, conta };
}

/** só o formato dos tokens (tamanho e tipos de caractere), nunca o valor: ajuda a achar token colado errado */
function formaDoToken(nome: string) {
  const bruto = String(Deno.env.get(nome) || '');
  const removidos = [...new Set([...bruto].filter((c) => !/[\x21-\x7e]/.test(c)).map((c) =>
    'U+' + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0') + (/\s/.test(c) ? ' (espaço/quebra)' : /[\u200b-\u200f\u2060\ufeff\u00ad]/.test(c) ? ' (invisível)' : ' (acento/símbolo)')))];
  const t = limparToken(bruto);
  const nomes: Record<string, string> = { '*': 'asterisco', ':': 'dois-pontos', '-': 'traço', '_': 'sublinhado', '.': 'ponto', '/': 'barra', '@': 'arroba' };
  const outros = [...new Set(t.replace(/[A-Za-z0-9]/g, '').split('').filter(Boolean))].map((c) => nomes[c] || (/[^\x20-\x7e]/.test(c) ? 'acento ou símbolo especial' : 'outro símbolo'));
  return { secret: nome, cadastrado: !!t, tamanho_salvo: bruto.length, tamanho_usado: t.length, removidos, so_letras_e_numeros: /^[A-Za-z0-9]+$/.test(t), outros_caracteres: [...new Set(outros)] };
}

/** XML oficial (e o do cancelamento) de cada nota, para o pacote do contador */
async function xmlsDasNotas(b: any) {
  const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 400);
  if (!ids.length) return { xmls: [] };
  const linhas = await banco('k10_nfce?select=id,numero,serie,chave,status,ambiente,caminho_xml,caminho_xml_cancelamento&id=in.(' + ids.map(q).join(',') + ')');
  const notas = (Array.isArray(linhas) ? linhas : []).filter((n: any) => n.caminho_xml);
  const baixar = baixarFocus;
  const saida: any[] = [];
  for (let i = 0; i < notas.length; i += 6) {
    const lote = notas.slice(i, i + 6);
    const feitos = await Promise.all(lote.map(async (n: any) => ({
      id: n.id, numero: n.numero, serie: n.serie, chave: n.chave, status: n.status,
      xml: await baixar(n.caminho_xml),
      xml_cancelamento: n.status === 'cancelada' ? await baixar(n.caminho_xml_cancelamento) : null,
    })));
    saida.push(...feitos);
  }
  return { xmls: saida };
}

/* ---------------- entrada ---------------- */
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabecalhos(req) });
  if (req.method !== 'POST') return responder(req, 405, { erro: 'Use POST.' });
  try {
    if (Number(req.headers.get('content-length') || 0) > 65536) throw new Falha(413, 'Pedido grande demais.');
    const b = await req.json().catch(() => ({}));
    const acao = String(b?.acao || '');
    // o script do Gmail não tem login no portal: entra só com o segredo da maquininha
    if (acao === 'maquininha_registrar') return responder(req, 200, await maquininhaRegistrar(req, b));
    if (acao === 'script_ping') { await conferirSegredoScript(req); return responder(req, 200, { ok: true }); }
    if (acao === 'notas_drive') return responder(req, 200, await notasParaDrive(req, b));
    if (acao === 'notas_drive_ok') return responder(req, 200, await notasDriveOk(req, b));
    const p = await quemChama(req);

    if (acao === 'papel') return responder(req, 200, { papel: p.papel, nome: p.nome });
    if (acao === 'equipe_gerente') return responder(req, 200, await liberarGerente(p, b));

    if (p.papel !== 'admin' && p.papel !== 'gerente') throw new Falha(403, 'Somente o gerente e o CEO usam o cupom fiscal da K11.');

    if (acao === 'diagnostico') {
      if (p.papel !== 'admin') throw new Falha(403, 'Somente o CEO.');
      return responder(req, 200, { ambiente: AMBIENTE, tokens: [formaDoToken('FOCUS_NFE_TOKEN_HOMOLOGACAO'), formaDoToken('FOCUS_NFE_TOKEN')] });
    }
    if (acao === 'inicio') {
      const { lista, semCodigo, semCodigoLista } = await produtosK11();
      return responder(req, 200, {
        config: configuracao(),
        sem_codigo: semCodigo,
        sem_codigo_lista: semCodigoLista,
        // custo de compra só para o CEO (o gerente vê a diferença e o desconto, não a margem)
        produtos: lista.map(({ csosn: _a, cfop: _b, pis: _c, origem: _d, custo, ...resto }) =>
          p.papel === 'admin' ? { ...resto, custo } : resto),
        desconto_max_pct: MAX_DESCONTO_PCT,
      });
    }
    if (acao === 'maquininha_lista') return responder(req, 200, await maquininhaLista());
    if (acao === 'maquininha_ignorar') return responder(req, 200, await maquininhaIgnorar(p, b));
    if (acao === 'emitir') return responder(req, 200, await emitir(p, b));
    if (acao === 'consultar') return responder(req, 200, await consultar(b));
    if (acao === 'cancelar') return responder(req, 200, await cancelar(p, b));
    if (acao === 'historico') return responder(req, 200, await historico(b));
    if (acao === 'xmls') {
      if (p.papel !== 'admin') throw new Falha(403, 'Somente o CEO gera o pacote do contador.');
      return responder(req, 200, await xmlsDasNotas(b));
    }
    throw new Falha(400, 'Ação desconhecida.');
  } catch (e) {
    if (e instanceof Falha) return responder(req, e.status, { erro: e.message, ...e.extra });
    console.error('k10-nfce', e instanceof Error ? e.message : e);
    return responder(req, 500, { erro: 'Erro inesperado na função de notas. Tente de novo.' });
  }
});
