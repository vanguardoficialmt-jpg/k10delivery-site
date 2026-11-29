// K10 Delivery · função k10-totem (Supabase Edge Function) · 29/11/2026
//
// Totem de autoatendimento da K10 (tablet) + maquininha Point Pro 3 do Mercado Pago.
// O tablet só manda "quais produtos e quantos" e a forma de pagamento. Preço, estoque,
// a cobrança na maquininha e o Access Token do Mercado Pago ficam aqui no servidor.
// Quando a maquininha aprova, a venda vira um pedido da K10 (retirada) e baixa o estoque.
//
// Quem pode usar:
//   totem   (usuário do tablet)  → catálogo, cobrar, acompanhar e desistir da cobrança
//   admin / driver (equipe K10)  → avisos de pagamento (plim) e "entregue ao cliente"
//   admin   (CEO)                → escolher a maquininha, modo PDV, opções e o login do tablet
//
// Secrets (Supabase › Edge Functions › Secrets):
//   MP_TOTEM_ACCESS_TOKEN  opcional: Access Token da conta Mercado Pago do totem.
//                          Vazio = usa MP_ACCESS_TOKEN (a mesma conta do site).
//                          Para trocar de conta (ex.: quando sair o CNPJ): salve este secret com o
//                          token da conta nova e escolha de novo a maquininha no portal (aba Totem K10).
//   MP_ACCESS_TOKEN        Access Token do site (já existe, usado pelos pagamentos online)
//   TOTEM_ORIGENS          opcional: sites que podem chamar a função (padrão: k10delivery.com.br)
//   K10_SERVICE_KEY        opcional: chave secreta (sb_secret_...) se a chave automática não funcionar
//   TOTEM_CUPOM_FISCAL     deixe vazio por enquanto. "sim" marca cada venda do totem como "cupom pendente"
//                          (ver emitirCupomFiscal abaixo) para quando o CNPJ da K10 estiver regularizado.
//
// Ações (POST com JSON { acao: ... }):
//   inicio      → loja, configuração, produtos à venda e os mais vendidos      (totem, admin)
//   cobrar      → { chave, itens:[{id,q}], forma: pix|debito|credito|dinheiro } (totem, admin)
//   situacao    → { id }  acompanha a cobrança na maquininha                   (totem, admin)
//   desistir    → { id }  cancela a cobrança que ainda não foi paga            (totem, admin)
//   avisos      → caixa, pedidos pagos esperando entrega, dinheiro a receber   (admin, driver)
//   caixa_ver   → { login, senha } caixa, resumo e pedidos no balcão           (equipe com senha; também no tablet)
//   No tablet (usuário totem), entregue/receber/cancelar_dinheiro/caixa_abrir/caixa_fechar pedem { login, senha }
//   de alguém da equipe (CEO ou motorista). Fechar o caixa pede a senha sempre, também no portal.
//   entregue    → { id }  atendente entregou os produtos                       (admin, driver)
//   receber     → { id }  recebeu o dinheiro no balcão (vira venda e entrega)  (admin, driver)
//   cancelar_dinheiro → { id } cliente desistiu de pagar em dinheiro           (admin, driver)
//   caixa_abrir → { troco } abre o caixa do totem (centavos)                   (admin, driver)
//   caixa_fechar→ { contado, obs? } fecha o caixa com o dinheiro contado       (admin, driver)
//   caixa_relatorio → { mes: AAAA-MM } caixas do mês com o resumo             (admin)
//   caixa_vendas → { id } vendas de um caixa                                   (admin)
//   config_ver  → configuração + conta do Mercado Pago em uso                  (admin)
//   terminais   → maquininhas da conta do Mercado Pago                         (admin)
//   modo_pdv    → { terminal_id } liga o modo PDV (integrado) na maquininha    (admin)
//   modo_normal → { terminal_id } volta a maquininha ao modo normal (sem totem) (admin)
//   configurar  → { terminal_id?, terminal_nome?, opcoes? }                    (admin)
//   equipe_totem→ { login, nome, senha? } cria/libera o login do tablet        (admin)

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

const limparToken = (v: string | undefined) => String(v || '').replace(/[^\x21-\x7e]/g, '').replace(/^["'`]+|["'`]+$/g, '');
const TOKEN_TOTEM = limparToken(Deno.env.get('MP_TOTEM_ACCESS_TOKEN'));
const MP_TOKEN = TOKEN_TOTEM || limparToken(Deno.env.get('MP_ACCESS_TOKEN'));
const CONTA_MP = TOKEN_TOTEM ? 'própria do totem (MP_TOTEM_ACCESS_TOKEN)' : 'a mesma do site (MP_ACCESS_TOKEN)';
const MP = 'https://api.mercadopago.com';
const CUPOM_FISCAL = (Deno.env.get('TOTEM_CUPOM_FISCAL') || '').trim().toLowerCase() === 'sim';
const ORIGENS = (Deno.env.get('TOTEM_ORIGENS') || 'https://k10delivery.com.br,https://www.k10delivery.com.br')
  .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);

const MAX_LINHAS = 30;
const MAX_QTD = 50;
const MAX_TOTAL = 300000;          // R$ 3.000,00 por compra no totem
const EXPIRA = 'PT5M';             // a maquininha espera o cliente pagar por até 5 minutos
const CATEGORIAS_FORA = ['tabacaria'];
const FORMAS: Record<string, { tipo: string; nome: string }> = {
  pix: { tipo: 'qr', nome: 'Pix' },
  debito: { tipo: 'debit_card', nome: 'Débito' },
  credito: { tipo: 'credit_card', nome: 'Crédito' },
  dinheiro: { tipo: '', nome: 'Dinheiro' },          // pago no balcão, sem maquininha
};
const DINHEIRO_EXPIRA_H = 4;       // pedido em dinheiro não pago no balcão some depois de 4 horas
// mostrar_todos: todas as mercadorias ativas aparecem no totem (inclusive tabacaria), sem conferir estoque.
// É o padrão porque quem passa as vendas no totem é a própria equipe da K10.
const OPCOES_PADRAO = { mostrar_todos: true, mostrar_sem_estoque: false, inatividade_s: 60, imprimir_itens: false, ocultar: [] as string[] };
const MAX_FALHAS_SENHA = 5;
const BLOQUEIO_MIN = 15;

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
const semAcento = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const reais = (centavos: number) => (Math.round(centavos) / 100).toFixed(2);
const brl = (centavos: number) => 'R$ ' + reais(centavos).replace('.', ',');
const agoraIso = () => new Date().toISOString();
const uuidOk = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
    if (/k10_totem/.test(msg) && /(does not exist|schema cache|não existe|could not find)/i.test(msg)) {
      throw new Falha(503, 'Falta criar as tabelas do totem: rode o arquivo supabase/k10_totem.sql no SQL Editor do Supabase.');
    }
    throw new Falha(r.status === 409 ? 409 : 500, 'Banco de dados: ' + msg);
  }
  return j;
}
const q = encodeURIComponent;

/* ---------------- quem está chamando ---------------- */
type Pessoa = { email: string; login: string; nome: string; papel: string };
async function quemChama(req: Request): Promise<Pessoa> {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt || jwt.split('.').length !== 3) throw new Falha(401, 'Sessão expirada. Entre de novo.');
  const r = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + jwt } });
  if (!r.ok) throw new Falha(401, 'Sessão expirada. Entre de novo.');
  const u = await r.json().catch(() => ({}));
  const email = String(u?.email || '').trim().toLowerCase();
  if (!email) throw new Falha(401, 'Sessão expirada. Entre de novo.');
  const linhas = await banco('k10_equipe?select=email,login,nome,papel,ativo&email=eq.' + q(email));
  const e = Array.isArray(linhas) ? linhas[0] : null;
  if (!e || e.ativo === false) throw new Falha(403, 'Este usuário não tem acesso ao totem.');
  return { email, login: String(e.login || email.split('@')[0]), nome: String(e.nome || e.login || email.split('@')[0]), papel: String(e.papel || '') };
}

/* ---------------- usuário e senha de quem mexe no caixa ---------------- */
function chavesPublicas(): string[] {
  const l: string[] = [];
  try { const pub = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}'); for (const v of Object.values(pub)) if (typeof v === 'string' && v) l.push(v); } catch (_) { /* sem chaves novas */ }
  const anon = (Deno.env.get('SUPABASE_ANON_KEY') || '').trim();
  if (anon) l.push(anon);
  if (SB_KEY) l.push(SB_KEY);
  return [...new Set(l)];
}
/** confere usuário e senha (com trava de 5 erros por 15 min) e devolve a pessoa, que precisa ser CEO ou equipe K10 */
async function conferirOperador(chamador: Pessoa, b: any): Promise<Pessoa> {
  const login = String(b.login || '').trim().toLowerCase() || (chamador.papel !== 'totem' ? chamador.email : '');
  const senha = typeof b.senha === 'string' ? b.senha : '';
  if (!login || !senha) throw new Falha(400, 'Informe o usuário e a senha de quem está no caixa.', { senha: false });
  if (login.length > 120 || senha.length > 200) throw new Falha(400, 'Usuário ou senha inválidos.', { senha: false });
  const email = login.includes('@') ? login : login + '@' + (chamador.email.split('@')[1] || 'k10delivery.app');
  const chave = 'caixa:' + email;
  const tr = await banco('k10_nfce_trava?select=falhas,bloqueado_ate&usuario=eq.' + q(chave)).catch(() => null);
  const t = Array.isArray(tr) ? tr[0] : null;
  if (t && t.bloqueado_ate && new Date(t.bloqueado_ate).getTime() > Date.now()) {
    const min = Math.max(1, Math.ceil((new Date(t.bloqueado_ate).getTime() - Date.now()) / 60000));
    throw new Falha(429, `Senha errada muitas vezes para este usuário. Aguarde ${min} min.`, { senha: false });
  }
  const gravar = (falhas: number, ate: string | null) => banco('k10_nfce_trava?on_conflict=usuario', {
    method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: [{ usuario: chave, falhas, bloqueado_ate: ate, atualizado_em: agoraIso() }],
  }).catch(() => null);
  let sessao: any = null, recusou = false;
  for (const chaveApi of chavesPublicas()) {
    const r = await fetch(SB_URL + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: chaveApi, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: senha }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.access_token) { sessao = j; break; }
    const msg = String(j.msg || j.message || j.error_description || j.error || '');
    if (r.status === 401 && /api ?key/i.test(msg)) continue;          // chave não aceita: tenta a próxima
    recusou = true; break;
  }
  if (!sessao) {
    if (!recusou) throw new Falha(503, 'Não consegui conferir a senha agora. Tente de novo.');
    const falhas = ((t && Number(t.falhas)) || 0) + 1;
    if (falhas >= MAX_FALHAS_SENHA) { await gravar(0, new Date(Date.now() + BLOQUEIO_MIN * 60000).toISOString()); throw new Falha(429, `Senha errada ${MAX_FALHAS_SENHA} vezes. O caixa fica bloqueado para este usuário por ${BLOQUEIO_MIN} minutos.`, { senha: false }); }
    await gravar(falhas, null);
    throw new Falha(403, 'Usuário ou senha incorretos.', { senha: false });
  }
  // a conferência não deixa sessão aberta
  try { await fetch(SB_URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: chavesPublicas()[0], Authorization: 'Bearer ' + sessao.access_token } }); } catch (_) { /* segue */ }
  if (t && (Number(t.falhas) || t.bloqueado_ate)) await gravar(0, null);
  const linhas = await banco('k10_equipe?select=email,login,nome,papel,ativo&email=eq.' + q(email));
  const e = Array.isArray(linhas) ? linhas[0] : null;
  if (!e || e.ativo === false || !['admin', 'driver'].includes(String(e.papel))) throw new Falha(403, 'Este usuário não pode mexer no caixa. Use o usuário do CEO ou da equipe K10.', { senha: false });
  return { email, login: String(e.login || login), nome: String(e.nome || e.login || login), papel: String(e.papel) };
}

/* ---------------- configuração ---------------- */
type Config = { terminal_id: string | null; terminal_nome: string | null; opcoes: typeof OPCOES_PADRAO };
async function lerConfig(): Promise<Config> {
  const linhas = await banco('k10_totem_config?select=terminal_id,terminal_nome,opcoes&id=eq.1');
  const c = Array.isArray(linhas) && linhas[0] ? linhas[0] : {};
  const o = Object.assign({}, OPCOES_PADRAO, c.opcoes && typeof c.opcoes === 'object' ? c.opcoes : {});
  o.inatividade_s = Math.min(Math.max(Math.round(Number(o.inatividade_s) || 60), 20), 600);
  o.ocultar = Array.isArray(o.ocultar) ? o.ocultar.map(String).slice(0, 200) : [];
  return { terminal_id: c.terminal_id || null, terminal_nome: c.terminal_nome || null, opcoes: o };
}

async function lojaPausada(): Promise<boolean> {
  const l = await banco('k10_loja?select=pausada&id=eq.1');
  return !!(Array.isArray(l) && l[0] && l[0].pausada);
}

/* ---------------- produtos ---------------- */
type Produto = { id: string; nome: string; descricao: string; categoria: string; marca: string; preco: number; estoque: number | null; ean: string };
function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
async function produtos(cfg: Config): Promise<Produto[]> {
  // código de barras: o mesmo do cadastro fiscal (Preços e margem › Editar ou Cupom fiscal K11)
  const [linhas, est] = await Promise.all([
    banco('k10_catalogo?select=id,publico,ordem&tipo=eq.p&order=ordem.asc'),
    banco('k10_estado?select=dados&chave=eq.fiscal').catch(() => null),
  ]);
  const fiscal = (Array.isArray(est) && est[0] && est[0].dados) || {};
  const fp = (fiscal && typeof fiscal.produtos === 'object' && fiscal.produtos) || {};
  const fora = new Set(cfg.opcoes.ocultar);
  const lista: Produto[] = [];
  for (const l of Array.isArray(linhas) ? linhas : []) {
    const p = l.publico || {};
    if (p.active === false) continue;
    const categoria = String(p.category || '');
    const todos = !!cfg.opcoes.mostrar_todos;
    if ((!todos && CATEGORIAS_FORA.includes(semAcento(categoria))) || fora.has(String(l.id))) continue;
    const nome = String(p.name || '').trim();
    if (!nome || (!todos && /cigarr|tabaco|narguil|essencia/.test(semAcento(nome)))) continue;
    const preco = Math.round(numero(p.price10) ?? numero(p.price) ?? 0);
    if (!(preco > 0)) continue;
    const est = numero(p.stock10);
    // com "todas as mercadorias" o totem não limita pelo estoque (a baixa continua acontecendo na venda)
    const estoque = todos || est === null ? null : Math.floor(est);
    if (!todos && (est === null ? !cfg.opcoes.mostrar_sem_estoque : est <= 0)) continue;
    const ean = String((fp[l.id] && fp[l.id].ean) || '').replace(/\D/g, '').slice(0, 14);
    lista.push({ id: String(l.id), nome, descricao: String(p.description || ''), categoria, marca: String(p.brand || ''), preco, estoque, ean });
  }
  return lista;
}

async function maisVendidos(): Promise<string[]> {
  try {
    const r = await banco('rpc/k10_totem_mais_vendidos', { method: 'POST', body: { p_dias: 45 } });
    return (Array.isArray(r) ? r : []).map((x: any) => String(x.id));
  } catch (_) { return []; }
}

/* ---------------- Mercado Pago ---------------- */
async function mp(metodo: string, caminho: string, corpo?: unknown, extra: Record<string, string> = {}): Promise<{ http: number; j: any; rede: boolean }> {
  if (!MP_TOKEN) throw new Falha(503, 'Falta o Access Token do Mercado Pago nos secrets da função (MP_ACCESS_TOKEN ou MP_TOTEM_ACCESS_TOKEN).');
  const h: Record<string, string> = { Authorization: 'Bearer ' + MP_TOKEN, 'Content-Type': 'application/json', ...extra };
  try {
    const r = await fetch(MP + caminho, { method: metodo, headers: h, body: corpo === undefined ? undefined : JSON.stringify(corpo), signal: AbortSignal.timeout(20000) });
    const t = await r.text();
    let j: any = null;
    try { j = t ? JSON.parse(t) : null; } catch (_) { j = { message: t.slice(0, 300) }; }
    return { http: r.status, j, rede: false };
  } catch (_) {
    return { http: 0, j: null, rede: true };
  }
}
function mensagemMp(j: any): string {
  if (!j) return 'sem resposta';
  const e = Array.isArray(j.errors) && j.errors[0] ? j.errors[0] : null;
  const det = e && Array.isArray(e.details) ? e.details.map(String).join(', ') : '';
  const partes = [e && e.code, e && e.message, det, j.message, j.error].filter(Boolean).map(String);
  return [...new Set(partes)].join(' · ').slice(0, 300) || 'erro desconhecido';
}
function explicarErroMp(http: number, j: any): string {
  const m = mensagemMp(j);
  if (http === 401 || http === 403) return 'O Mercado Pago recusou o Access Token (' + m + '). Confira o token nos secrets do Supabase.';
  if (/terminal/i.test(m) && /(not found|invalid|nao encontrado|não encontrado)/i.test(m)) return 'A maquininha escolhida não foi encontrada nesta conta do Mercado Pago. Escolha a maquininha de novo no portal (aba Totem K10).';
  if (/pdv|operating.?mode|standalone/i.test(m)) return 'A maquininha não está no modo PDV (integrado). Ligue o modo PDV no portal (aba Totem K10) e reinicie a maquininha.';
  if (/(busy|in use|queued|already.*(order|queue)|pending order)/i.test(m)) return 'A maquininha já está com outra cobrança aberta. Cancele na maquininha e tente de novo.';
  return 'O Mercado Pago não aceitou a cobrança (' + m + ').';
}
/** erro de configuração: o cliente vê uma frase simples; o detalhe técnico fica gravado para o CEO */
function paraCliente(msg: string): string {
  return /Access Token|não foi encontrada|modo PDV|outra cobrança aberta/.test(msg) ? msg.replace(/ Confira o token nos secrets do Supabase\.| Escolha a maquininha de novo no portal \(aba Totem K10\)\.| Ligue o modo PDV no portal \(aba Totem K10\) e reinicie a maquininha\./, ' Peça ajuda no balcão ou pague em dinheiro.')
    : 'A maquininha não aceitou a cobrança agora. Peça ajuda no balcão ou pague em dinheiro.';
}

/* ---------------- cobranças ---------------- */
async function buscarCobranca(id: unknown) {
  if (!uuidOk(id)) throw new Falha(400, 'Cobrança inválida.');
  const linhas = await banco('k10_totem_cobrancas?select=*&id=eq.' + q(String(id)));
  const c = Array.isArray(linhas) ? linhas[0] : null;
  if (!c) throw new Falha(404, 'Cobrança não encontrada.');
  return c;
}
async function atualizar(id: string, campos: Record<string, unknown>) {
  const r = await banco('k10_totem_cobrancas?id=eq.' + q(id), { method: 'PATCH', prefer: 'return=representation', body: { ...campos, atualizado_em: agoraIso() } });
  return Array.isArray(r) ? r[0] : r;
}

function paraTela(c: any) {
  return {
    id: c.id, codigo: c.codigo, status: c.status, forma: c.forma, total: c.total, itens: c.itens || [],
    mensagem: c.mensagem || '', mp_status: c.mp_status || '', criado_em: c.criado_em, pago_em: c.pago_em,
    entregue_em: c.entregue_em, entregue_por: c.entregue_por, pedido: !!c.pedido_id, recebido_por: c.recebido_por || null,
  };
}

const FINAIS = ['pago', 'falhou', 'cancelado', 'expirado', 'verificar'];
const MOTIVOS_FALHA: Record<string, string> = {
  insufficient_amount: 'Saldo insuficiente.', rejected_by_issuer: 'O banco do cartão recusou.',
  cc_rejected_insufficient_amount: 'Saldo insuficiente.', cc_rejected_bad_filled_security_code: 'Senha ou código errado.',
  rejected_high_risk: 'Pagamento recusado por segurança.', expired: 'O tempo para pagar acabou.',
};

/** confere a cobrança no Mercado Pago e atualiza a tabela (e grava o pedido quando pagou) */
async function conferir(c: any): Promise<any> {
  if (c.status === 'pago') return c.pedido_id ? c : await registrarPago(c);
  if (FINAIS.includes(c.status)) return c;
  if (c.forma === 'dinheiro') {
    const idade = Date.now() - new Date(c.criado_em).getTime();
    return idade > DINHEIRO_EXPIRA_H * 3600000 ? await atualizar(c.id, { status: 'expirado', mensagem: 'Não foi pago no balcão.' }) : c;
  }
  if (!c.mp_order_id) {
    const idade = Date.now() - new Date(c.criado_em).getTime();
    return idade > 180000 ? await atualizar(c.id, { status: 'falhou', mensagem: 'A cobrança não chegou na maquininha. Se o cliente pagou, confira no app do Mercado Pago.' }) : c;
  }
  const { http, j, rede } = await mp('GET', '/v1/orders/' + encodeURIComponent(c.mp_order_id));
  if (rede || http >= 500 || !j) return c;               // tenta de novo na próxima conferida
  if (http === 404) return await atualizar(c.id, { status: 'falhou', mp_status: 'not_found', mensagem: 'A cobrança não existe mais no Mercado Pago.' });
  if (http >= 400) return c;
  const st = String(j.status || '');
  const pg = j.transactions && Array.isArray(j.transactions.payments) ? j.transactions.payments[0] || {} : {};
  const det = String(pg.status_detail || j.status_detail || '');
  const base = { mp_status: st, mp_detalhe: [pg.status, det].filter(Boolean).join(' · ').slice(0, 200) || null };
  if (st === 'processed' || (st === 'action_required' && /^(processed|accredited|approved)$/.test(String(pg.status || '')))) {
    const novo = await atualizar(c.id, { ...base, status: 'pago', pago_em: agoraIso(), mensagem: null });
    return await registrarPago(novo);
  }
  if (st === 'failed') return await atualizar(c.id, { ...base, status: 'falhou', mensagem: MOTIVOS_FALHA[det] || 'Pagamento não aprovado na maquininha.' });
  if (st === 'canceled') return await atualizar(c.id, { ...base, status: 'cancelado', mensagem: 'Cobrança cancelada.' });
  if (st === 'expired') return await atualizar(c.id, { ...base, status: 'expirado', mensagem: 'O tempo para pagar acabou.' });
  if (st === 'refunded') return await atualizar(c.id, { ...base, status: 'verificar', mensagem: 'O pagamento foi devolvido no Mercado Pago. Confira com o CEO.' });
  if (base.mp_status !== c.mp_status || base.mp_detalhe !== c.mp_detalhe) return await atualizar(c.id, base);
  return c;
}

/** venda paga: grava o pedido (retirada na K10) e baixa o estoque, uma vez só */
async function registrarPago(c: any): Promise<any> {
  let atual = c;
  try {
    await banco('rpc/k10_totem_registrar', { method: 'POST', body: { p_id: c.id } });
    atual = await buscarCobranca(c.id);
  } catch (e) {
    console.error('k10-totem registrar', e instanceof Error ? e.message : e);
    return atual;                                        // fica "pago" sem pedido: a próxima conferida tenta de novo
  }
  const extras = Object.assign({}, atual.extras || {});
  let mudou = false;
  if (!extras.impresso) {
    const cfg = await lerConfig().catch(() => null);
    if (cfg && cfg.opcoes.imprimir_itens && cfg.terminal_id) {
      extras.impresso = await imprimirItens(atual, cfg.terminal_id);
      mudou = true;
    }
  }
  if (CUPOM_FISCAL && !extras.cupom) { extras.cupom = emitirCupomFiscal(atual); mudou = true; }
  if (mudou) atual = await atualizar(atual.id, { extras });
  return atual;
}

/** lista dos itens impressa na maquininha (opcional · a Point Pro 3 pode não aceitar impressão personalizada) */
async function imprimirItens(c: any, terminal: string): Promise<string> {
  const linhas = (c.itens || []).map((i: any) => `{s}${i.q}x ${String(i.nome).slice(0, 28)}  ${brl(i.total)}{/s}{br}`).join('');
  let conteudo = `{center}{b}K10 DELIVERY{/b}{/center}{br}{center}AUTOATENDIMENTO{/center}{br}--------------------------------{br}` +
    `{center}{w}PEDIDO ${c.codigo}{/w}{/center}{br}--------------------------------{br}${linhas}--------------------------------{br}` +
    `{b}TOTAL ${brl(c.total)}{/b}{br}{br}{center}Entregue este papel no balcao.{/center}{br}{br}`;
  if (conteudo.length < 100) conteudo += '{br}'.repeat(Math.ceil((100 - conteudo.length) / 4));
  conteudo = conteudo.slice(0, 4096);
  const { http, j } = await mp('POST', '/terminals/v1/actions', {
    type: 'print', external_reference: ('imp_' + c.codigo + '_' + c.id.slice(0, 8)).slice(0, 64),
    config: { point: { terminal_id: terminal, subtype: 'custom' } }, content: conteudo,
  }, { 'X-Idempotency-Key': 'imp-' + c.id });
  return http >= 200 && http < 300 ? 'ok' : 'falhou: ' + (mensagemMp(j) || http);
}

/**
 * CUPOM FISCAL DA K10 (desligado até o CNPJ da K10 ser regularizado).
 * Com TOTEM_CUPOM_FISCAL=sim cada venda paga fica marcada como "pendente" e aparece no painel.
 * Quando o CNPJ e o certificado da K10 estiverem prontos na Focus NFe, a emissão entra aqui
 * (mesma lógica da função k10-nfce, com o CNPJ e o token da K10).
 */
function emitirCupomFiscal(_c: any) {
  return { status: 'pendente', em: agoraIso() };
}

async function fecharAbertas(terminal: string) {
  const desde = new Date(Date.now() - 30 * 60000).toISOString();
  const abertas = await banco('k10_totem_cobrancas?select=*&forma=neq.dinheiro&status=in.(aguardando,cancelando)&terminal_id=eq.' + q(terminal) + '&criado_em=gte.' + q(desde) + '&order=criado_em.desc&limit=5');
  for (let c of Array.isArray(abertas) ? abertas : []) {
    c = await conferir(c);
    if (FINAIS.includes(c.status)) continue;
    if (c.mp_order_id) {
      const r = await mp('POST', '/v1/orders/' + encodeURIComponent(c.mp_order_id) + '/cancel', undefined,
        { 'X-Idempotency-Key': 'cancel-' + c.id, 'x-allow-cancelable-status': 'at_terminal' });
      if (r.http >= 200 && r.http < 300) {
        await atualizar(c.id, { status: r.http === 202 ? 'cancelando' : 'cancelado', mensagem: 'Cancelada para começar uma compra nova.' });
        if (r.http === 202) { await esperar(1500); c = await conferir(await buscarCobranca(c.id)); }
        if (!FINAIS.includes(c.status) && r.http === 202) {
          throw new Falha(409, 'A maquininha ainda está fechando a cobrança anterior (' + c.codigo + '). Espere alguns segundos e toque em Tentar de novo.');
        }
        continue;
      }
      throw new Falha(409, 'A maquininha ainda está com a cobrança ' + c.codigo + ' aberta. Toque no X vermelho da maquininha para cancelar e tente de novo.');
    } else {
      await atualizar(c.id, { status: 'falhou', mensagem: 'Substituída por uma compra nova.' });
    }
  }
}

async function cobrar(p: Pessoa, b: any) {
  const chave = String(b.chave || '');
  if (!uuidOk(chave)) throw new Falha(400, 'Compra inválida. Toque em Finalizar compra de novo.');
  const ja = await banco('k10_totem_cobrancas?select=*&id=eq.' + q(chave));
  if (Array.isArray(ja) && ja[0]) {
    // mesma compra de novo (ex.: a internet caiu ao enviar): reenvia com a mesma chave, sem duplicar
    const c = await conferir(ja[0]);
    if (c.status === 'aguardando' && !c.mp_order_id && c.forma !== 'dinheiro') return { cobranca: paraTela(await enviarOrdem(c)) };
    return { cobranca: paraTela(c) };
  }

  const forma = String(b.forma || '');
  if (!FORMAS[forma]) throw new Falha(400, 'Escolha Pix, débito, crédito ou dinheiro.');
  if (await lojaPausada()) throw new Falha(423, 'A K10 está fechada agora. Voltamos já!');
  const caixa = await caixaAberto();
  if (!caixa) throw new Falha(423, 'O caixa do totem está fechado. Peça ajuda no balcão.', { caixa_fechado: true });
  const cfg = await lerConfig();
  if (forma !== 'dinheiro' && !cfg.terminal_id) throw new Falha(503, 'O totem ainda não tem maquininha escolhida. Pague em dinheiro ou peça ajuda no balcão.');

  const itensPedidos = Array.isArray(b.itens) ? b.itens : [];
  if (!itensPedidos.length) throw new Falha(400, 'O carrinho está vazio.');
  if (itensPedidos.length > MAX_LINHAS) throw new Falha(400, 'Muitos itens diferentes. Divida em duas compras.');
  const lista = await produtos(cfg);
  const porId = new Map(lista.map((x) => [x.id, x]));
  const somados = new Map<string, number>();
  for (const it of itensPedidos) {
    const id = String(it && it.id || '');
    const n = Math.floor(Number(it && it.q));
    if (!id || !Number.isFinite(n) || n < 1 || n > MAX_QTD) throw new Falha(400, 'Quantidade inválida no carrinho.');
    somados.set(id, (somados.get(id) || 0) + n);
  }
  const itens: any[] = [];
  let total = 0;
  for (const [id, n] of somados) {
    const pr = porId.get(id);
    if (!pr) throw new Falha(409, 'Um produto do carrinho acabou ou saiu do totem. Confira o carrinho.', { indisponivel: id });
    if (n > MAX_QTD) throw new Falha(400, 'Quantidade grande demais de ' + pr.nome + '.');
    if (pr.estoque !== null && pr.estoque < n) {
      throw new Falha(409, pr.estoque > 0 ? `Só temos ${pr.estoque} de ${pr.nome} agora.` : `${pr.nome} acabou.`, { indisponivel: id, disponivel: pr.estoque });
    }
    itens.push({ id, nome: pr.nome, q: n, preco: pr.preco, total: pr.preco * n });
    total += pr.preco * n;
  }
  if (total <= 0) throw new Falha(400, 'O carrinho está vazio.');
  if (total > MAX_TOTAL) throw new Falha(400, 'Compra acima de ' + brl(MAX_TOTAL) + ' no totem. Finalize no balcão.');

  if (forma === 'dinheiro') {
    // dinheiro: o cliente paga no balcão; a venda só entra quando a equipe marcar "Recebi"
    const nova = await banco('k10_totem_cobrancas', {
      method: 'POST', prefer: 'return=representation',
      body: { id: chave, status: 'aguardando', forma, total, itens, terminal_id: null, caixa_id: caixa.id, criado_por: p.login, mensagem: 'Pagar em dinheiro no balcão.' },
    });
    return { cobranca: paraTela(Array.isArray(nova) ? nova[0] : nova) };
  }

  await fecharAbertas(cfg.terminal_id as string);

  const nova = await banco('k10_totem_cobrancas', {
    method: 'POST', prefer: 'return=representation',
    body: { id: chave, status: 'aguardando', forma, total, itens, terminal_id: cfg.terminal_id, caixa_id: caixa.id, criado_por: p.login },
  });
  const c = Array.isArray(nova) ? nova[0] : nova;

  return { cobranca: paraTela(await enviarOrdem(c)) };
}

/** manda a cobrança para a maquininha (mesma chave de idempotência: reenviar não duplica) */
async function enviarOrdem(c: any): Promise<any> {
  const base = {
    type: 'point',
    external_reference: ('k10totem_' + c.codigo + '_' + String(c.id).slice(0, 8)).slice(0, 64),
    expiration_time: EXPIRA,
    transactions: { payments: [{ amount: reais(c.total) }] },
  };
  // cartão: a maquininha já abre em débito ou crédito. Pix: o cliente escolhe Pix na tela da maquininha.
  const tipo = (FORMAS[c.forma] || FORMAS.debito).tipo;
  const corpo = {
    ...base,
    description: 'K10 autoatendimento ' + c.codigo,
    config: {
      point: { terminal_id: c.terminal_id, print_on_terminal: 'seller_ticket' },
      ...(c.forma === 'pix' ? {} : { payment_method: { default_type: tipo } }),
    },
  };
  let { http, j, rede } = await mp('POST', '/v1/orders', corpo, { 'X-Idempotency-Key': c.id });
  if (!rede && http === 400 && /unsupported_properties|property_value|not supported/i.test(mensagemMp(j))) {
    // alguma opção não é aceita por este modelo de maquininha: manda só o essencial (valor e maquininha)
    console.warn('k10-totem: Mercado Pago recusou opções da cobrança, reenviando simples:', mensagemMp(j));
    ({ http, j, rede } = await mp('POST', '/v1/orders', { ...base, config: { point: { terminal_id: c.terminal_id } } }, { 'X-Idempotency-Key': c.id + '-s' }));
  }
  if (rede || http >= 500) {
    await atualizar(c.id, { mensagem: 'Sem resposta do Mercado Pago ao enviar a cobrança.' });
    throw new Falha(504, 'O Mercado Pago não respondeu. Toque de novo na forma de pagamento.');
  }
  if (http < 200 || http >= 300 || !j || !j.id) {
    const msg = explicarErroMp(http, j);
    console.error('k10-totem: cobrança recusada', http, mensagemMp(j));
    const f = await atualizar(c.id, { status: 'falhou', mp_status: 'erro_' + http, mensagem: msg.slice(0, 300) });
    const cli = paraCliente(msg);
    throw new Falha(502, cli, { cobranca: { ...paraTela(f), mensagem: cli } });
  }
  return await atualizar(c.id, { mp_order_id: String(j.id), mp_status: String(j.status || 'created'), mensagem: null });
}

async function situacao(b: any) {
  const c = await conferir(await buscarCobranca(b.id));
  return { cobranca: paraTela(c) };
}

async function desistir(b: any) {
  let c = await conferir(await buscarCobranca(b.id));
  if (FINAIS.includes(c.status)) return { cobranca: paraTela(c) };
  if (!c.mp_order_id || c.forma === 'dinheiro') return { cobranca: paraTela(await atualizar(c.id, { status: 'cancelado', mensagem: 'Compra cancelada no totem.' })) };
  const r = await mp('POST', '/v1/orders/' + encodeURIComponent(c.mp_order_id) + '/cancel', undefined,
    { 'X-Idempotency-Key': 'cancel-' + c.id, 'x-allow-cancelable-status': 'at_terminal' });
  if (r.http >= 200 && r.http < 300) {
    c = await atualizar(c.id, { status: r.http === 202 ? 'cancelando' : 'cancelado', mensagem: 'Compra cancelada no totem.' });
    if (r.http === 202) { await esperar(1200); c = await conferir(await buscarCobranca(c.id)); }
    return { cobranca: paraTela(c) };
  }
  // já está na tela da maquininha: o cliente cancela no X vermelho
  return { cobranca: paraTela(c), aviso: 'Toque no X vermelho da maquininha para cancelar.' };
}

/* ---------------- painel da equipe ---------------- */
async function avisos() {
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const abertas = await banco('k10_totem_cobrancas?select=*&forma=neq.dinheiro&status=in.(aguardando,cancelando)&criado_em=gte.' + q(new Date(Date.now() - 30 * 60000).toISOString()) + '&order=criado_em.asc&limit=4');
  for (const c of Array.isArray(abertas) ? abertas : []) {
    if (Date.now() - new Date(c.atualizado_em).getTime() > 4000) { try { await conferir(c); } catch (_) { /* tenta depois */ } }
  }
  const semPedido = await banco('k10_totem_cobrancas?select=*&status=eq.pago&pedido_id=is.null&limit=3');
  for (const c of Array.isArray(semPedido) ? semPedido : []) { try { await registrarPago(c); } catch (_) { /* tenta depois */ } }
  const pendentes = await banco('k10_totem_cobrancas?select=*&status=eq.pago&entregue_em=is.null&pago_em=gte.' + q(desde) + '&order=pago_em.asc&limit=30');
  let aReceber = await banco('k10_totem_cobrancas?select=*&forma=eq.dinheiro&status=eq.aguardando&order=criado_em.asc&limit=30');
  aReceber = await Promise.all((aReceber || []).map((c: any) => conferir(c)));
  const recentes = await banco('k10_totem_cobrancas?select=*&criado_em=gte.' + q(desde) + '&order=criado_em.desc&limit=25');
  const caixa = await caixaAberto();
  return {
    agora: agoraIso(), pendentes: (pendentes || []).map(paraTela), recentes: (recentes || []).map(paraTela),
    a_receber: aReceber.filter((c: any) => c.status === 'aguardando').map(paraTela),
    caixa: caixa ? paraCaixa(caixa, await resumoCaixa(caixa)) : null,
  };
}

/* ---------------- dinheiro no balcão ---------------- */
async function receber(p: Pessoa, b: any) {
  const c = await buscarCobranca(b.id);
  if (c.forma !== 'dinheiro') throw new Falha(400, 'Esta compra não é em dinheiro.');
  if (c.status === 'pago') return { cobranca: paraTela(c) };
  if (c.status !== 'aguardando') throw new Falha(409, 'Esta compra já foi ' + (c.status === 'cancelado' ? 'cancelada' : 'encerrada') + '.');
  if (!(await caixaAberto())) throw new Falha(423, 'Abra o caixa do totem antes de receber.');
  // marca como paga só se ainda estiver aguardando (dois atendentes ao mesmo tempo não duplicam)
  const r = await banco('k10_totem_cobrancas?id=eq.' + q(c.id) + '&status=eq.aguardando', {
    method: 'PATCH', prefer: 'return=representation',
    body: { status: 'pago', pago_em: agoraIso(), recebido_por: p.nome, entregue_em: agoraIso(), entregue_por: p.nome, mensagem: null, atualizado_em: agoraIso() },
  });
  const pago = Array.isArray(r) && r[0] ? r[0] : await buscarCobranca(c.id);
  return { cobranca: paraTela(await registrarPago(pago)) };
}
async function cancelarDinheiro(p: Pessoa, b: any) {
  const c = await buscarCobranca(b.id);
  if (c.forma !== 'dinheiro' || c.status !== 'aguardando') throw new Falha(409, 'Só dá para cancelar pedido em dinheiro ainda não pago.');
  return { cobranca: paraTela(await atualizar(c.id, { status: 'cancelado', mensagem: 'Cancelado no balcão por ' + p.nome + '.' })) };
}

/* ---------------- caixa do totem ---------------- */
async function caixaAberto(): Promise<any> {
  const l = await banco('k10_totem_caixas?select=*&fechado_em=is.null&order=aberto_em.desc&limit=1');
  return Array.isArray(l) && l[0] ? l[0] : null;
}
function centavos(v: unknown, campo: string): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0 || n > 10000000) throw new Falha(400, campo + ' inválido.');
  return n;
}
async function resumoCaixa(cx: any) {
  const l = await banco('k10_totem_cobrancas?select=forma,status,total&caixa_id=eq.' + q(cx.id));
  const formas: Record<string, { qtd: number; total: number }> = {};
  for (const f of Object.keys(FORMAS)) formas[f] = { qtd: 0, total: 0 };
  let vendas = 0, total = 0, canceladas = 0, aReceber = 0, naMaquininha = 0;
  for (const c of Array.isArray(l) ? l : []) {
    if (c.status === 'pago' && formas[c.forma]) { formas[c.forma].qtd++; formas[c.forma].total += c.total; vendas++; total += c.total; }
    else if (c.status === 'aguardando' && c.forma === 'dinheiro') aReceber++;
    else if (c.status === 'aguardando' || c.status === 'cancelando') naMaquininha++;
    else canceladas++;
  }
  const esperado = (cx.troco_inicial || 0) + formas.dinheiro.total;
  return { formas, vendas, total, nao_concluidas: canceladas, a_receber: aReceber, na_maquininha: naMaquininha, troco_inicial: cx.troco_inicial || 0, esperado_dinheiro: esperado };
}
function paraCaixa(cx: any, resumo: any) {
  return {
    id: cx.id, aberto_em: cx.aberto_em, aberto_por: cx.aberto_por, troco_inicial: cx.troco_inicial, fechado_em: cx.fechado_em, fechado_por: cx.fechado_por,
    contado: cx.contado, observacao: cx.observacao || '', resumo,
  };
}
async function abrirCaixa(p: Pessoa, b: any) {
  if (await caixaAberto()) throw new Falha(409, 'O caixa do totem já está aberto.');
  const troco = centavos(b.troco ?? 0, 'Troco inicial');
  let r;
  try {
    r = await banco('k10_totem_caixas', { method: 'POST', prefer: 'return=representation', body: { aberto_por: p.nome, troco_inicial: troco } });
  } catch (e) {
    if (e instanceof Falha && e.status === 409) throw new Falha(409, 'O caixa do totem já está aberto.');
    throw e;
  }
  const cx = Array.isArray(r) ? r[0] : r;
  return { caixa: paraCaixa(cx, await resumoCaixa(cx)) };
}
async function fecharCaixa(p: Pessoa, b: any) {
  const cx = await caixaAberto();
  if (!cx) throw new Falha(409, 'Não há caixa do totem aberto.');
  const contado = centavos(b.contado, 'Dinheiro contado');
  // confere quem ainda está na maquininha antes de fechar
  const abertas = await banco('k10_totem_cobrancas?select=*&caixa_id=eq.' + q(cx.id) + '&status=in.(aguardando,cancelando)');
  for (const c of Array.isArray(abertas) ? abertas : []) { if (c.forma !== 'dinheiro') { try { await conferir(c); } catch (_) { /* segue */ } } }
  const resumo = await resumoCaixa(cx);
  if (resumo.na_maquininha) throw new Falha(409, 'Tem cliente pagando na maquininha agora. Espere terminar e feche de novo.');
  if (resumo.a_receber) throw new Falha(409, 'Ainda tem ' + resumo.a_receber + ' pedido(s) em dinheiro sem receber. Receba ou cancele antes de fechar.');
  const dif = contado - resumo.esperado_dinheiro;
  const final = { ...resumo, contado, diferenca: dif, conferencia: dif === 0 ? 'bateu' : dif < 0 ? 'faltou' : 'sobrou' };
  const obs = String(b.obs || '').replace(/\s+/g, ' ').trim().slice(0, 300) || null;
  const r = await banco('k10_totem_caixas?id=eq.' + q(cx.id) + '&fechado_em=is.null', {
    method: 'PATCH', prefer: 'return=representation', body: { fechado_em: agoraIso(), fechado_por: p.nome, contado, resumo: final, observacao: obs },
  });
  const fechado = Array.isArray(r) && r[0] ? r[0] : cx;
  return { caixa: paraCaixa(fechado, final) };
}
async function verCaixa(op: Pessoa) {
  const caixa = await caixaAberto();
  let aReceber = await banco('k10_totem_cobrancas?select=*&forma=eq.dinheiro&status=eq.aguardando&order=criado_em.asc&limit=30');
  aReceber = await Promise.all((aReceber || []).map((c: any) => conferir(c)));
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const pendentes = await banco('k10_totem_cobrancas?select=*&status=eq.pago&entregue_em=is.null&pago_em=gte.' + q(desde) + '&order=pago_em.asc&limit=30');
  return {
    operador: { nome: op.nome, papel: op.papel },
    caixa: caixa ? paraCaixa(caixa, await resumoCaixa(caixa)) : null,
    a_receber: aReceber.filter((c: any) => c.status === 'aguardando').map(paraTela),
    pendentes: (pendentes || []).map(paraTela),
  };
}
async function relatorioCaixas(b: any) {
  const mes = /^\d{4}-\d{2}$/.test(String(b.mes || '')) ? String(b.mes) : new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 7);
  const [a, m] = mes.split('-').map(Number);
  const ini = new Date(Date.UTC(a, m - 1, 1, 4)).toISOString(), fim = new Date(Date.UTC(a, m, 1, 4)).toISOString();   // meia-noite em Cuiabá
  const l = await banco('k10_totem_caixas?select=*&aberto_em=gte.' + q(ini) + '&aberto_em=lt.' + q(fim) + '&order=aberto_em.desc&limit=200');
  const caixas = [];
  for (const cx of Array.isArray(l) ? l : []) caixas.push(paraCaixa(cx, cx.fechado_em && cx.resumo ? cx.resumo : await resumoCaixa(cx)));
  return { mes, caixas };
}
async function vendasDoCaixa(b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Caixa inválido.');
  const l = await banco('k10_totem_cobrancas?select=*&caixa_id=eq.' + q(String(b.id)) + '&order=criado_em.asc&limit=1000');
  return { vendas: (Array.isArray(l) ? l : []).map(paraTela) };
}

async function entregue(p: Pessoa, b: any) {
  const c = await buscarCobranca(b.id);
  if (c.status !== 'pago') throw new Falha(409, 'Esta compra não está paga.');
  if (c.entregue_em) return { cobranca: paraTela(c) };
  return { cobranca: paraTela(await atualizar(c.id, { entregue_em: agoraIso(), entregue_por: p.nome })) };
}

/* ---------------- CEO: maquininha, opções e login do tablet ---------------- */
async function terminais() {
  const { http, j, rede } = await mp('GET', '/terminals/v1/list?limit=50');
  if (rede) throw new Falha(504, 'O Mercado Pago não respondeu. Tente de novo.');
  if (http < 200 || http >= 300) throw new Falha(502, explicarErroMp(http, j));
  const lista = (j && j.data && Array.isArray(j.data.terminals) ? j.data.terminals : Array.isArray(j?.terminals) ? j.terminals : [])
    .map((t: any) => ({ id: String(t.id || ''), modo: String(t.operating_mode || ''), loja: t.store_id || null, caixa: t.pos_id || null, caixa_ext: t.external_pos_id || null }))
    .filter((t: any) => t.id);
  return { terminais: lista, conta: CONTA_MP };
}

async function modoPdv(b: any, modo: 'PDV' | 'STANDALONE' = 'PDV') {
  const id = String(b.terminal_id || '').trim();
  if (!/^[A-Za-z0-9_\-]{6,80}$/.test(id)) throw new Falha(400, 'Maquininha inválida.');
  const { http, j, rede } = await mp('PATCH', '/terminals/v1/setup', { terminals: [{ id, operating_mode: modo }] });
  if (rede) throw new Falha(504, 'O Mercado Pago não respondeu. Tente de novo.');
  if (http < 200 || http >= 300) throw new Falha(502, explicarErroMp(http, j));
  return {
    ok: true,
    aviso: modo === 'PDV' ? 'Pronto. Agora reinicie a maquininha (desligue e ligue) para ela entrar no modo PDV.'
      : 'Pronto. Reinicie a maquininha para ela voltar ao modo normal (digitar o valor nela). O totem não cobra mais nela.',
  };
}

async function configurar(p: Pessoa, b: any) {
  const atual = await lerConfig();
  const campos: Record<string, unknown> = { atualizado_em: agoraIso(), atualizado_por: p.nome };
  if (b.terminal_id !== undefined) {
    const id = String(b.terminal_id || '').trim();
    if (id && !/^[A-Za-z0-9_\-]{6,80}$/.test(id)) throw new Falha(400, 'Maquininha inválida.');
    campos.terminal_id = id || null;
    campos.terminal_nome = String(b.terminal_nome || '').replace(/\s+/g, ' ').trim().slice(0, 60) || null;
  }
  if (b.opcoes && typeof b.opcoes === 'object') {
    const o: any = Object.assign({}, atual.opcoes);
    if ('mostrar_todos' in b.opcoes) o.mostrar_todos = !!b.opcoes.mostrar_todos;
    if ('mostrar_sem_estoque' in b.opcoes) o.mostrar_sem_estoque = !!b.opcoes.mostrar_sem_estoque;
    if ('imprimir_itens' in b.opcoes) o.imprimir_itens = !!b.opcoes.imprimir_itens;
    if ('inatividade_s' in b.opcoes) o.inatividade_s = Math.min(Math.max(Math.round(Number(b.opcoes.inatividade_s) || 60), 20), 600);
    if (Array.isArray(b.opcoes.ocultar)) o.ocultar = b.opcoes.ocultar.map(String).filter((x: string) => /^[a-z0-9._-]{1,60}$/i.test(x)).slice(0, 200);
    campos.opcoes = o;
  }
  await banco('k10_totem_config?id=eq.1', { method: 'PATCH', prefer: 'return=minimal', body: campos });
  return { config: await lerConfig(), conta: CONTA_MP };
}

async function liberarTotem(p: Pessoa, b: any) {
  const login = String(b.login || '').trim().toLowerCase();
  const nome = String(b.nome || 'Totem K10').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw new Falha(400, 'Usuário inválido (3 a 30 letras minúsculas, números, ponto ou traço).');
  const dominio = p.email.split('@')[1] || 'k10delivery.app';
  const email = login + '@' + dominio;
  if (email === p.email) throw new Falha(400, 'Você não pode transformar o seu próprio acesso em totem.');
  let conta = 'existente';
  const senha = typeof b.senha === 'string' ? b.senha : '';
  if (senha) {
    if (senha.length < 10 || senha.length > 72) throw new Falha(400, 'A senha do totem precisa ter de 10 a 72 caracteres.');
    const h: Record<string, string> = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    if (SB_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SB_KEY;
    const r = await fetch(SB_URL + '/auth/v1/admin/users', { method: 'POST', headers: h, body: JSON.stringify({ email, password: senha, email_confirm: true }) });
    if (r.ok) conta = 'criada';
    else {
      const j = await r.json().catch(() => ({}));
      const msg = String(j?.msg || j?.message || j?.error_description || r.status);
      if (!/already|registered|exists/i.test(msg)) throw new Falha(400, 'Não consegui criar o login do totem: ' + msg);
    }
  }
  const ja = await banco('k10_equipe?select=email,papel&email=eq.' + q(email));
  if (Array.isArray(ja) && ja[0]) {
    if (ja[0].papel === 'admin') throw new Falha(400, 'Esse usuário é CEO. Use outro usuário para o totem.');
    await banco('k10_equipe?email=eq.' + q(email), { method: 'PATCH', prefer: 'return=minimal', body: { login, nome, papel: 'totem', ativo: true } });
  } else {
    await banco('k10_equipe', { method: 'POST', prefer: 'return=minimal', body: { email, login, nome, papel: 'totem', ativo: true } });
  }
  return { ok: true, login, conta };
}

/* ---------------- entrada ---------------- */
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabecalhos(req) });
  if (req.method !== 'POST') return responder(req, 405, { erro: 'Use POST.' });
  try {
    if (Number(req.headers.get('content-length') || 0) > 65536) throw new Falha(413, 'Pedido grande demais.');
    const b = await req.json().catch(() => ({}));
    const acao = String(b?.acao || '');
    const p = await quemChama(req);
    const equipe = p.papel === 'admin' || p.papel === 'driver';
    const totem = p.papel === 'totem' || equipe;          // o totem abre com o usuário do totem ou da equipe

    if (acao === 'papel') return responder(req, 200, { papel: p.papel, nome: p.nome });
    if (['inicio', 'cobrar', 'situacao', 'desistir'].includes(acao)) {
      if (!totem) throw new Falha(403, 'Este acesso não é do totem.');
      if (acao === 'inicio') {
        const cfg = await lerConfig();
        const [lista, vendidos, pausada, caixa] = await Promise.all([produtos(cfg), maisVendidos(), lojaPausada(), caixaAberto()]);
        return responder(req, 200, {
          loja_pausada: pausada,
          caixa_aberto: !!caixa,
          pronto: !!cfg.terminal_id && !!MP_TOKEN,
          inatividade_s: cfg.opcoes.inatividade_s,
          produtos: lista,
          mais_vendidos: vendidos.filter((id) => lista.some((x) => x.id === id)),
          agora: agoraIso(),
        });
      }
      if (acao === 'cobrar') return responder(req, 200, await cobrar(p, b));
      if (acao === 'situacao') return responder(req, 200, await situacao(b));
      return responder(req, 200, await desistir(b));
    }
    if (acao === 'avisos') {
      if (!equipe) throw new Falha(403, 'Somente a equipe da K10.');
      return responder(req, 200, await avisos());
    }
    if (['caixa_ver', 'entregue', 'receber', 'cancelar_dinheiro', 'caixa_abrir', 'caixa_fechar'].includes(acao)) {
      // no tablet (usuário totem) tudo do caixa pede usuário e senha; fechar o caixa pede senha sempre
      let op = p;
      if (p.papel === 'totem' || acao === 'caixa_fechar' || acao === 'caixa_ver' || (typeof b.senha === 'string' && b.senha)) op = await conferirOperador(p, b);
      else if (!equipe) throw new Falha(403, 'Somente a equipe da K10.');
      if (acao === 'caixa_ver') return responder(req, 200, await verCaixa(op));
      if (acao === 'entregue') return responder(req, 200, await entregue(op, b));
      if (acao === 'receber') return responder(req, 200, await receber(op, b));
      if (acao === 'cancelar_dinheiro') return responder(req, 200, await cancelarDinheiro(op, b));
      if (acao === 'caixa_abrir') return responder(req, 200, await abrirCaixa(op, b));
      return responder(req, 200, await fecharCaixa(op, b));
    }
    if (p.papel !== 'admin') throw new Falha(403, 'Somente o CEO.');
    if (acao === 'caixa_relatorio') return responder(req, 200, await relatorioCaixas(b));
    if (acao === 'caixa_vendas') return responder(req, 200, await vendasDoCaixa(b));
    if (acao === 'config_ver') return responder(req, 200, { config: await lerConfig(), conta: CONTA_MP, token_ok: !!MP_TOKEN, cupom_fiscal: CUPOM_FISCAL });
    if (acao === 'terminais') return responder(req, 200, await terminais());
    if (acao === 'modo_pdv') return responder(req, 200, await modoPdv(b, 'PDV'));
    if (acao === 'modo_normal') return responder(req, 200, await modoPdv(b, 'STANDALONE'));
    if (acao === 'configurar') return responder(req, 200, await configurar(p, b));
    if (acao === 'equipe_totem') return responder(req, 200, await liberarTotem(p, b));
    throw new Falha(400, 'Ação desconhecida.');
  } catch (e) {
    if (e instanceof Falha) return responder(req, e.status, { erro: e.message, ...e.extra });
    console.error('k10-totem', e instanceof Error ? e.message : e);
    return responder(req, 500, { erro: 'Erro inesperado no totem. Tente de novo.' });
  }
});
