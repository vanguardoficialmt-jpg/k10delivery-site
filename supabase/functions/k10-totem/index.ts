// K10 Delivery · função k10-totem (Supabase Edge Function) · 30/11/2026 · maquininha da K11 em 02/12/2026
// 03/12/2026: pagamento dividido no balcão (forma 'misto': Pix + cartão + dinheiro + fiado na mesma venda)
//
// Autoatendimento da K10 e da K11.
//   - Totem (tablet de autoatendimento da K10, usuário "totem"): o cliente escolhe, paga na maquininha
//     Point Pro 3 ou em dinheiro no balcão. Igual a antes.
//   - Balcão (computador, celular ou tablet, com o usuário do funcionário): o funcionário passa a venda
//     na loja dele (K10 ou K11), no caixa dele. Tem mesas e comandas, fiado com limite e desconto.
//     Desconto acima do limite e fiado acima do limite do cliente só passam com a senha do CEO.
// O aparelho só manda "quais produtos e quantos". Preço, estoque, limite do fiado, desconto máximo,
// a cobrança na maquininha e o Access Token do Mercado Pago ficam aqui no servidor.
// Quando a venda é paga, ela vira um pedido da loja da venda (retirada) e baixa o estoque dessa loja.
//
// Quem pode usar:
//   totem                          → tela do totem (K10): catálogo, cobrar, acompanhar e desistir
//   caixa (funcionário), gerente,  → balcão na loja dele: caixa próprio, vendas, comandas, fiado
//   driver (motorista K10), admin
//   admin / driver                 → avisos do totem no portal (plim) e "entregue ao cliente"
//   admin (CEO)                    → painel do CEO, funcionários, limites do fiado, maquininha e opções
//
// Secrets (Supabase › Edge Functions › Secrets):
//   MP_TOTEM_ACCESS_TOKEN  opcional: Access Token da conta Mercado Pago do totem.
//                          Vazio = usa MP_ACCESS_TOKEN (a mesma conta do site).
//   MP_ACCESS_TOKEN        Access Token do site (já existe, usado pelos pagamentos online)
//   MP_K11_ACCESS_TOKEN    Access Token da conta do Mercado Pago da maquininha da K11 (02/12/2026: é OUTRA
//                          conta, no mesmo CPF). Vazio = a K11 não cobra na maquininha (só dinheiro, fiado
//                          ou "já cobrei em outra maquininha").
//   TOTEM_ORIGENS          opcional: sites que podem chamar a função (padrão: k10delivery.com.br)
//   K10_SERVICE_KEY        opcional: chave secreta (sb_secret_...) se a chave automática não funcionar
//   TOTEM_CUPOM_FISCAL     deixe vazio por enquanto (sem nota fiscal no autoatendimento).
//   GEMINI_API_KEY         chave do Google AI Studio para a busca por foto (vazio = busca por foto desligada).
//   GEMINI_MODEL           opcional: modelo do Gemini (padrão gemini-3.1-flash-lite; ex.: gemini-3-flash-preview).
//
// Ações (POST com JSON { acao: ... }):
//   papel       → quem está usando, loja(s) e modo (totem ou balcão)
//   inicio      → { loja? } produtos da loja, caixa, maquininha, desconto máximo
//   cobrar      → { chave, loja?, itens:[{id,q}] | comanda_id, forma: pix|debito|credito|dinheiro|fiado|misto,
//                   pagamentos?:[{forma,valor}] (misto: venda dividida, 2 a 6 partes que somam o total),
//                   manual?, recebido?, desconto?:{valor|pct, motivo}, autoriza?:{login,senha},
//                   acrescimo?:{valor|pct, motivo, senha}, fiado_cliente_id?, autoriza_fiado?:{login,senha} }
//   foto        → { loja, imagem (base64 JPEG), tipo } produtos e quantidades reconhecidos na foto (Gemini)
//   minha_senha → { atual, nova } o próprio funcionário troca a senha (obrigatório depois da senha provisória)
//   situacao / desistir → { id } cobrança na maquininha (na dividida, desistir cancela só a parte da maquininha)
//   misto_parte  → { id, forma, manual?, recebido?, fiado_cliente_id?, autoriza_fiado? } venda dividida parada:
//                  recebe o que falta de outro jeito (ou tenta de novo na maquininha)
//   misto_cancelar → { id } cancela a venda dividida parada (com parte paga, fica "verificar" com o que devolver)
//   avisos      → pedidos do totem esperando no balcão (portal)                  (admin, driver)
//   caixa_ver / caixa_abrir / caixa_fechar → caixa do totem (portal e tablet) ou, com { modo:'balcao', loja },
//                 o caixa do funcionário com a GAVETA DA LOJA compartilhada (03/12/2026: o dinheiro de todos soma;
//                 quem fecha antes não conta, o último conta a gaveta inteira),
//                 o caixa do próprio funcionário. Fechar pede a senha sempre. O CEO fecha qualquer caixa com { id }.
//   entregue / receber / cancelar_dinheiro → pedidos do totem no balcão
//   comandas, comanda_abrir {loja,nome}, comanda_itens {id,versao,itens}, comanda_renomear {id,nome},
//   comanda_cancelar {id, motivo, autoriza?}                                    (funcionários)
//   fiado_clientes {busca?}, fiado_cliente_salvar {id?,nome,telefone,obs,limite?}, fiado_extrato {id},
//   fiado_pagar {id, valor, forma, loja, data, senha}  (pede a senha de quem recebeu),
//   fiado_acordo {id, valor?, parcelas, primeiro, intervalo}, fiado_acordo_cancelar {id}, fiado_cobrado {id}
//                                                                                 (funcionários)
//   fiado_limite {id, limite, bloqueado?}                                       (CEO)
//   painel {mes}, equipe_lista, funcionario_salvar {login,nome,loja,senha?}, funcionario_ativo {email,ativo}
//   caixa_relatorio {mes, loja?}, caixa_vendas {id}, config_ver, terminais, modo_pdv, modo_normal,
//   configurar {terminal_id?, loja?, opcoes?}, equipe_totem {login,nome,senha?}  (CEO)
//   terminais / modo_pdv / modo_normal / configurar aceitam { loja: 'k10' | 'k11' }: cada loja tem a sua
//   maquininha e a sua conta do Mercado Pago (K10: MP_TOTEM_ACCESS_TOKEN ou MP_ACCESS_TOKEN; K11: MP_K11_ACCESS_TOKEN).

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
// 02/12/2026: a maquininha da K11 fica em outra conta do Mercado Pago (mesmo CPF), com o token dela.
const TOKEN_K11 = limparToken(Deno.env.get('MP_K11_ACCESS_TOKEN'));
const CONTA_K11 = 'conta da K11 (MP_K11_ACCESS_TOKEN)';
/** loja da cobrança/maquininha: só 'k11' muda a conta; o resto (inclusive vazio) é a K10 */
const lojaMp = (l: unknown) => (String(l || '').toLowerCase() === 'k11' ? 'k11' : 'k10');
const tokenDa = (l: unknown) => (lojaMp(l) === 'k11' ? TOKEN_K11 : MP_TOKEN);
const contaDa = (l: unknown) => (lojaMp(l) === 'k11' ? CONTA_K11 : CONTA_MP);
const MP = 'https://api.mercadopago.com';
const CUPOM_FISCAL = (Deno.env.get('TOTEM_CUPOM_FISCAL') || '').trim().toLowerCase() === 'sim';
const ORIGENS = (Deno.env.get('TOTEM_ORIGENS') || 'https://k10delivery.com.br,https://www.k10delivery.com.br')
  .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);

const LOJAS = ['k10', 'k11'];
const NOME_LOJA: Record<string, string> = { k10: 'K10', k11: 'K11' };
const OPERADORES = ['admin', 'driver', 'gerente', 'caixa'];   // podem vender no balcão
const MAX_LINHAS = 30;
const MAX_LINHAS_BALCAO = 60;
const MAX_QTD = 50;
const MAX_QTD_BALCAO = 500;
const MAX_TOTAL = 300000;          // R$ 3.000,00 por compra no totem
const MAX_TOTAL_BALCAO = 2000000;  // R$ 20.000,00 por venda no balcão
const EXPIRA = 'PT5M';             // a maquininha espera o cliente pagar por até 5 minutos
const CATEGORIAS_FORA = ['tabacaria'];
const FORMAS: Record<string, { tipo: string; nome: string }> = {
  pix: { tipo: 'qr', nome: 'Pix' },
  debito: { tipo: 'debit_card', nome: 'Débito' },
  credito: { tipo: 'credit_card', nome: 'Crédito' },
  dinheiro: { tipo: '', nome: 'Dinheiro' },          // pago no balcão, sem maquininha
  fiado: { tipo: '', nome: 'Fiado' },                // só no balcão, com cliente cadastrado
  misto: { tipo: '', nome: 'Dividido' },             // 03/12/2026: só no balcão, em partes (extras.pagamentos)
};
const FORMAS_CAIXA = ['pix', 'debito', 'credito', 'dinheiro', 'fiado'];
// pagamento dividido (03/12/2026): cada parte tem forma e valor; Pix/débito/crédito passam uma de cada vez na maquininha
const FORMAS_MAQ = ['pix', 'debito', 'credito'];
const MAX_PARTES = 6;
const DINHEIRO_EXPIRA_H = 4;       // pedido em dinheiro do totem não pago no balcão some depois de 4 horas
// mostrar_todos: todo o catálogo aparece no totem (inclusive tabacaria e produto desativado no site), sem conferir estoque.
// desconto_max_pct: desconto que o funcionário dá sozinho; acima disso, só com a senha do CEO.
// caixas_por_loja: quantos funcionários podem estar com o caixa aberto ao mesmo tempo na mesma loja (o CEO não conta).
// fiado_limite_func: limite que o funcionário pode dar ao cadastrar um cliente novo no fiado (centavos).
// pix_*: chave Pix que vai na cobrança do fiado pelo WhatsApp.
const OPCOES_PADRAO = {
  mostrar_todos: true, mostrar_sem_estoque: false, inatividade_s: 60, imprimir_itens: false, ocultar: [] as string[], desconto_max_pct: 10,
  caixas_por_loja: 2, fiado_limite_func: 5000, pix_tipo: 'CPF', pix_chave: '069.374.531-24', pix_nome: 'André Luiz Silva Camargo',
};
const MAX_PARCELAS = 12;
const PAGAMENTO_DIAS_ATRAS = 60;   // data do pagamento do fiado: até 60 dias para trás
const SENHAS_FRACAS = ['12345678', '123456789', '1234567890', '87654321', '00000000', '11111111', '12341234', 'senha123', 'senha1234', 'k10k10k10', 'k11k11k11', 'abc12345', 'qwerty123'];
const GEMINI_KEY = (Deno.env.get('GEMINI_API_KEY') || '').replace(/[^\x21-\x7e]/g, '');
const GEMINI_MODELOS = [...new Set([(Deno.env.get('GEMINI_MODEL') || '').trim(), 'gemini-3.1-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'].filter(Boolean))];
const MAX_FOTO = 3_500_000;        // tamanho máximo da foto em base64 (~2,6 MB)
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
const texto = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const diaCuiaba = (iso: string | Date) => new Date(new Date(iso).getTime() - 4 * 3600000).toISOString().slice(0, 10);
function limitesDoMes(mesTxt: unknown) {
  const mes = /^\d{4}-\d{2}$/.test(String(mesTxt || '')) ? String(mesTxt) : new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 7);
  const [a, m] = mes.split('-').map(Number);
  // meia-noite em Cuiabá (UTC-4)
  return { mes, ini: new Date(Date.UTC(a, m - 1, 1, 4)).toISOString(), fim: new Date(Date.UTC(a, m, 1, 4)).toISOString() };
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
  const corpo = await r.text();
  let j: any = null;
  try { j = corpo ? JSON.parse(corpo) : null; } catch (_) { j = null; }
  if (!r.ok) {
    const msg = String((j && (j.message || j.hint)) || r.status);
    if (/(k10_fiado_acordos|k10_caixa_balcao_abrir|acrescimo|senha_provisoria|senha_conferida|pago_em|cobrado_)/i.test(msg) && /(does not exist|não existe|could not find|schema cache)/i.test(msg)) {
      throw new Falha(503, 'Falta atualizar o banco: rode o arquivo supabase/k10_autoatendimento_ajustes.sql no SQL Editor do Supabase.');
    }
    if (/k10_(totem|comandas|fiado)/.test(msg) && /(does not exist|schema cache|não existe|could not find)/i.test(msg)) {
      throw new Falha(503, 'Falta atualizar o banco: rode o arquivo supabase/k10_autoatendimento.sql no SQL Editor do Supabase.');
    }
    if (/(column|coluna).*(tipo|loja|canal|operador|desconto)/i.test(msg) && /(does not exist|não existe|could not find)/i.test(msg)) {
      throw new Falha(503, 'Falta atualizar o banco: rode o arquivo supabase/k10_autoatendimento.sql no SQL Editor do Supabase.');
    }
    throw new Falha(r.status === 409 ? 409 : 500, 'Banco de dados: ' + msg, { codigo_banco: j && j.code });
  }
  return j;
}
const q = encodeURIComponent;
const um = (l: any) => (Array.isArray(l) ? l[0] || null : l || null);

/* ---------------- quem está chamando ---------------- */
type Pessoa = { email: string; login: string; nome: string; papel: string; loja: string; id?: string; senha_provisoria?: boolean };
function lojaPadrao(papel: string, loja: unknown): string {
  const l = String(loja || '');
  if (l === 'k10' || l === 'k11' || l === 'ambas') return l;
  return papel === 'admin' ? 'ambas' : papel === 'gerente' ? 'k11' : 'k10';
}
function pessoaDe(e: any, email: string): Pessoa {
  const papel = String(e.papel || '');
  return {
    email, login: String(e.login || email.split('@')[0]), nome: String(e.nome || e.login || email.split('@')[0]), papel, loja: lojaPadrao(papel, e.loja),
    senha_provisoria: e.senha_provisoria === true,
  };
}
async function equipeDe(email: string): Promise<any> {
  try {
    return um(await banco('k10_equipe?select=email,login,nome,papel,ativo,loja,senha_provisoria&email=eq.' + q(email)));
  } catch (e) {
    if (!(e instanceof Falha && e.status === 503)) throw e;
  }
  try {
    // banco ainda sem a coluna "senha_provisoria" (falta o k10_autoatendimento_ajustes.sql): segue sem ela
    return um(await banco('k10_equipe?select=email,login,nome,papel,ativo,loja&email=eq.' + q(email)));
  } catch (e) {
    // banco ainda sem a coluna "loja": segue sem ela
    if (e instanceof Falha && e.status === 503) return um(await banco('k10_equipe?select=email,login,nome,papel,ativo&email=eq.' + q(email)));
    throw e;
  }
}
async function quemChama(req: Request): Promise<Pessoa> {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt || jwt.split('.').length !== 3) throw new Falha(401, 'Sessão expirada. Entre de novo.');
  const r = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + jwt } });
  if (!r.ok) throw new Falha(401, 'Sessão expirada. Entre de novo.');
  const u = await r.json().catch(() => ({}));
  const email = String(u?.email || '').trim().toLowerCase();
  if (!email) throw new Falha(401, 'Sessão expirada. Entre de novo.');
  const e = await equipeDe(email);
  if (!e || e.ativo === false) throw new Falha(403, 'Este usuário não tem acesso ao autoatendimento.');
  return { ...pessoaDe(e, email), id: String(u.id || '') };
}
function lojasDe(p: Pessoa): string[] {
  if (p.papel === 'totem') return ['k10'];
  if (p.papel === 'admin' || p.loja === 'ambas') return LOJAS.slice();
  return [p.loja === 'k11' ? 'k11' : 'k10'];
}
/** loja em que a pessoa está vendendo: a pedida, se ela puder; senão a dela */
function lojaDa(p: Pessoa, b: any): string {
  const l = String(b && b.loja || '');
  const pode = lojasDe(p);
  if (l && !pode.includes(l)) throw new Falha(403, 'Você não vende na ' + (NOME_LOJA[l] || l) + '.');
  return l && pode.includes(l) ? l : pode[0];
}
const ehOperador = (p: Pessoa) => OPERADORES.includes(p.papel);

/* ---------------- usuário e senha (caixa e autorização do CEO) ---------------- */
function chavesPublicas(): string[] {
  const l: string[] = [];
  try { const pub = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}'); for (const v of Object.values(pub)) if (typeof v === 'string' && v) l.push(v); } catch (_) { /* sem chaves novas */ }
  const anon = (Deno.env.get('SUPABASE_ANON_KEY') || '').trim();
  if (anon) l.push(anon);
  if (SB_KEY) l.push(SB_KEY);
  return [...new Set(l)];
}
/** confere usuário e senha (com trava de 5 erros por 15 min) e devolve a pessoa da equipe */
async function conferirSenha(dominio: string, loginTxt: unknown, senhaTxt: unknown): Promise<Pessoa> {
  const login = String(loginTxt || '').trim().toLowerCase();
  const senha = typeof senhaTxt === 'string' ? senhaTxt : '';
  if (!login || !senha) throw new Falha(400, 'Informe o usuário e a senha.', { senha: false });
  if (login.length > 120 || senha.length > 200) throw new Falha(400, 'Usuário ou senha inválidos.', { senha: false });
  const email = login.includes('@') ? login : login + '@' + (dominio || 'k10delivery.app');
  const chave = 'caixa:' + email;
  const tr = await banco('k10_nfce_trava?select=falhas,bloqueado_ate&usuario=eq.' + q(chave)).catch(() => null);
  const t = um(tr);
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
    if (falhas >= MAX_FALHAS_SENHA) { await gravar(0, new Date(Date.now() + BLOQUEIO_MIN * 60000).toISOString()); throw new Falha(429, `Senha errada ${MAX_FALHAS_SENHA} vezes. Este usuário fica bloqueado por ${BLOQUEIO_MIN} minutos.`, { senha: false }); }
    await gravar(falhas, null);
    throw new Falha(403, 'Usuário ou senha incorretos.', { senha: false });
  }
  // a conferência não deixa sessão aberta (scope=local: encerra só esta conferência, não desconecta os aparelhos da pessoa)
  try { await fetch(SB_URL + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: chavesPublicas()[0], Authorization: 'Bearer ' + sessao.access_token } }); } catch (_) { /* segue */ }
  if (t && (Number(t.falhas) || t.bloqueado_ate)) await gravar(0, null);
  const e = await equipeDe(email);
  if (!e || e.ativo === false) throw new Falha(403, 'Este usuário não tem acesso.', { senha: false });
  return pessoaDe(e, email);
}
/** quem mexe no caixa: no tablet do totem, alguém da equipe da K10; no balcão, a própria pessoa */
async function conferirOperador(chamador: Pessoa, b: any): Promise<Pessoa> {
  const login = String(b.login || '').trim().toLowerCase() || (chamador.papel !== 'totem' ? chamador.email : '');
  if (!login) throw new Falha(400, 'Informe o usuário e a senha de quem está no caixa.', { senha: false });
  const p = await conferirSenha(chamador.email.split('@')[1], login, b.senha);
  if (!ehOperador(p)) throw new Falha(403, 'Este usuário não pode mexer no caixa.', { senha: false });
  if (chamador.papel === 'totem' && !lojasDe(p).includes('k10')) throw new Falha(403, 'Este usuário é da K11. No caixa do totem entra a equipe da K10.', { senha: false });
  if (chamador.papel !== 'totem' && p.email !== chamador.email && chamador.papel !== 'admin') throw new Falha(403, 'Use a sua própria senha.', { senha: false });
  return p;
}
/** autorização do CEO (desconto acima do limite, fiado acima do limite, cancelar comanda com itens) */
async function conferirCeo(chamador: Pessoa, a: any, para: string): Promise<Pessoa> {
  if (!a || typeof a !== 'object' || !a.senha) throw new Falha(403, 'Precisa da senha do CEO para ' + para + '.', { precisa_ceo: true });
  const p = await conferirSenha(chamador.email.split('@')[1], a.login, a.senha).catch((e) => {
    if (e instanceof Falha) throw new Falha(e.status === 400 ? 403 : e.status, e.message, { precisa_ceo: true, senha: false });
    throw e;
  });
  if (p.papel !== 'admin') throw new Falha(403, 'Só o CEO pode autorizar ' + para + '.', { precisa_ceo: true, senha: false });
  return p;
}

/* ---------------- configuração ---------------- */
type Config = { terminal_id: string | null; terminal_nome: string | null; opcoes: typeof OPCOES_PADRAO & { k11_terminal_id?: string | null; k11_terminal_nome?: string | null } };
async function lerConfig(): Promise<Config> {
  const c = um(await banco('k10_totem_config?select=terminal_id,terminal_nome,opcoes&id=eq.1')) || {};
  const o = Object.assign({}, OPCOES_PADRAO, c.opcoes && typeof c.opcoes === 'object' ? c.opcoes : {});
  o.inatividade_s = Math.min(Math.max(Math.round(Number(o.inatividade_s) || 60), 20), 600);
  o.ocultar = Array.isArray(o.ocultar) ? o.ocultar.map(String).slice(0, 200) : [];
  const pct = Number(o.desconto_max_pct);
  o.desconto_max_pct = Number.isFinite(pct) ? Math.min(Math.max(Math.round(pct * 10) / 10, 0), 100) : OPCOES_PADRAO.desconto_max_pct;
  o.caixas_por_loja = Math.min(Math.max(Math.round(Number(o.caixas_por_loja) || OPCOES_PADRAO.caixas_por_loja), 1), 10);
  const lf = Math.round(Number(o.fiado_limite_func));
  o.fiado_limite_func = Number.isFinite(lf) ? Math.min(Math.max(lf, 0), 1000000) : OPCOES_PADRAO.fiado_limite_func;
  o.pix_tipo = texto(o.pix_tipo, 20) || OPCOES_PADRAO.pix_tipo;
  o.pix_chave = texto(o.pix_chave, 80);
  o.pix_nome = texto(o.pix_nome, 60);
  // maquininha da K11: guardada nas opções (a K10 continua nas colunas terminal_id/terminal_nome)
  o.k11_terminal_id = texto(o.k11_terminal_id, 80) || null;
  o.k11_terminal_nome = texto(o.k11_terminal_nome, 60) || null;
  return { terminal_id: c.terminal_id || null, terminal_nome: c.terminal_nome || null, opcoes: o };
}
/** maquininha escolhida para a loja (K10: a do totem e do balcão da K10; K11: a do balcão da K11) */
function maqDa(cfg: Config, loja: unknown): { id: string | null; nome: string | null } {
  return lojaMp(loja) === 'k11'
    ? { id: cfg.opcoes.k11_terminal_id || null, nome: cfg.opcoes.k11_terminal_nome || null }
    : { id: cfg.terminal_id, nome: cfg.terminal_nome };
}
/** as duas maquininhas, para o portal do CEO */
function maquininhas(cfg: Config) {
  const um_ = (l: string) => { const m = maqDa(cfg, l); return { terminal_id: m.id, terminal_nome: m.nome, conta: contaDa(l), token_ok: !!tokenDa(l) }; };
  return { k10: um_('k10'), k11: um_('k11') };
}

async function lojaPausada(): Promise<boolean> {
  const l = um(await banco('k10_loja?select=pausada&id=eq.1'));
  return !!(l && l.pausada);
}

/* ---------------- produtos (preço e estoque da loja) ---------------- */
type Produto = { id: string; nome: string; descricao: string; categoria: string; marca: string; preco: number; estoque: number | null; ean: string };
function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
async function produtos(cfg: Config, loja = 'k10', balcao = false): Promise<Produto[]> {
  // código de barras: o mesmo do cadastro fiscal (Preços e margem › Editar ou Cupom fiscal K11)
  const [linhas, est] = await Promise.all([
    banco('k10_catalogo?select=id,publico,privado,ordem&tipo=eq.p&order=ordem.asc'),
    banco('k10_estado?select=dados&chave=eq.fiscal').catch(() => null),
  ]);
  const fiscal = (um(est) && um(est).dados) || {};
  const fp = (fiscal && typeof fiscal.produtos === 'object' && fiscal.produtos) || {};
  const fora = new Set(cfg.opcoes.ocultar);
  // 30/11/2026: no autoatendimento aparece TODO o catálogo, na K10 e na K11, sem travar pelo estoque:
  // inclusive produto desativado no site e tabacaria (cigarro, essência e isqueiro) também na K11.
  // Isso vale só aqui: o site dos clientes continua escondendo desativado e estoque zerado, e o cupom
  // fiscal da K11 (função k10-nfce) continua sem tabacaria.
  const todos = balcao || !!cfg.opcoes.mostrar_todos;
  const lista: Produto[] = [];
  for (const l of Array.isArray(linhas) ? linhas : []) {
    const p = l.publico || {}, pv = l.privado || {};
    if (!todos && p.active === false) continue;
    const categoria = String(p.category || '');
    if ((!todos && CATEGORIAS_FORA.includes(semAcento(categoria))) || (!balcao && fora.has(String(l.id)))) continue;
    const nome = String(p.name || '').trim();
    if (!nome || (!todos && /cigarr|tabaco|narguil|essencia/.test(semAcento(nome)))) continue;
    const preco10 = Math.round(numero(p.price10) ?? numero(p.price) ?? 0);
    const preco = loja === 'k11' ? Math.round(numero(pv.price11) ?? preco10) : preco10;
    if (!(preco > 0)) continue;
    const est = loja === 'k11' ? numero(pv.stock11) : numero(p.stock10);
    // com "todas as mercadorias" não limita pelo estoque (a baixa continua acontecendo na venda)
    const estoque = todos || est === null ? null : Math.floor(est);
    if (!todos && (est === null ? !cfg.opcoes.mostrar_sem_estoque : est <= 0)) continue;
    const ean = String((fp[l.id] && fp[l.id].ean) || '').replace(/\D/g, '').slice(0, 14);
    lista.push({ id: String(l.id), nome, descricao: String(p.description || ''), categoria, marca: String(p.brand || ''), preco, estoque, ean });
  }
  return lista;
}

async function maisVendidos(loja = 'k10'): Promise<string[]> {
  try {
    const r = await banco('rpc/k10_auto_mais_vendidos', { method: 'POST', body: { p_loja: loja, p_dias: 45 } });
    return (Array.isArray(r) ? r : []).map((x: any) => String(x.id));
  } catch (_) {
    try {
      const r = await banco('rpc/k10_totem_mais_vendidos', { method: 'POST', body: { p_dias: 45 } });
      return (Array.isArray(r) ? r : []).map((x: any) => String(x.id));
    } catch (_2) { return []; }
  }
}

/** confere a lista de itens (ids e quantidades) e devolve os itens com nome e preço da loja */
function montarItens(lista: Produto[], pedidos: unknown, balcao: boolean) {
  const arr = Array.isArray(pedidos) ? pedidos : [];
  if (!arr.length) throw new Falha(400, 'O carrinho está vazio.');
  const maxL = balcao ? MAX_LINHAS_BALCAO : MAX_LINHAS, maxQ = balcao ? MAX_QTD_BALCAO : MAX_QTD;
  if (arr.length > maxL) throw new Falha(400, 'Muitos itens diferentes. Divida em duas vendas.');
  const porId = new Map(lista.map((x) => [x.id, x]));
  const somados = new Map<string, number>();
  for (const it of arr) {
    const id = String(it && it.id || '');
    const n = Math.floor(Number(it && it.q));
    if (!id || !Number.isFinite(n) || n < 1 || n > maxQ) throw new Falha(400, 'Quantidade inválida no carrinho.');
    somados.set(id, (somados.get(id) || 0) + n);
  }
  const itens: any[] = [];
  let total = 0;
  for (const [id, n] of somados) {
    const pr = porId.get(id);
    if (!pr) throw new Falha(409, 'Um produto do carrinho acabou ou saiu da venda. Confira o carrinho.', { indisponivel: id });
    if (n > maxQ) throw new Falha(400, 'Quantidade grande demais de ' + pr.nome + '.');
    if (pr.estoque !== null && pr.estoque < n) {
      throw new Falha(409, pr.estoque > 0 ? `Só temos ${pr.estoque} de ${pr.nome} agora.` : `${pr.nome} acabou.`, { indisponivel: id, disponivel: pr.estoque });
    }
    itens.push({ id, nome: pr.nome, q: n, preco: pr.preco, total: pr.preco * n });
    total += pr.preco * n;
  }
  return { itens, total };
}

/* ---------------- Mercado Pago ---------------- */
async function mp(metodo: string, caminho: string, corpo?: unknown, extra: Record<string, string> = {}, loja: unknown = 'k10'): Promise<{ http: number; j: any; rede: boolean }> {
  const token = tokenDa(loja);
  if (!token) {
    throw new Falha(503, lojaMp(loja) === 'k11'
      ? 'Falta o Access Token da conta do Mercado Pago da K11 nos secrets da função (MP_K11_ACCESS_TOKEN).'
      : 'Falta o Access Token do Mercado Pago nos secrets da função (MP_ACCESS_TOKEN ou MP_TOTEM_ACCESS_TOKEN).');
  }
  const h: Record<string, string> = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...extra };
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
  if (/terminal/i.test(m) && /(not found|invalid|nao encontrado|não encontrado)/i.test(m)) return 'A maquininha escolhida não foi encontrada nesta conta do Mercado Pago. Escolha a maquininha de novo no portal (aba Autoatendimento).';
  if (/pdv|operating.?mode|standalone/i.test(m)) return 'A maquininha não está no modo PDV (integrado). Ligue o modo PDV no portal (aba Autoatendimento) e reinicie a maquininha.';
  if (/(busy|in use|queued|already.*(order|queue)|pending order)/i.test(m)) return 'A maquininha já está com outra cobrança aberta. Cancele na maquininha e tente de novo.';
  return 'O Mercado Pago não aceitou a cobrança (' + m + ').';
}
/** erro de configuração: o cliente vê uma frase simples; o detalhe técnico fica gravado para o CEO */
function paraCliente(msg: string): string {
  return /Access Token|não foi encontrada|modo PDV|outra cobrança aberta/.test(msg) ? msg.replace(/ Confira o token nos secrets do Supabase\.| Escolha a maquininha de novo no portal \(aba Autoatendimento\)\.| Ligue o modo PDV no portal \(aba Autoatendimento\) e reinicie a maquininha\./, ' Peça ajuda no balcão ou pague em dinheiro.')
    : 'A maquininha não aceitou a cobrança agora. Peça ajuda no balcão ou pague em dinheiro.';
}

/* ---------------- cobranças ---------------- */
async function buscarCobranca(id: unknown) {
  if (!uuidOk(id)) throw new Falha(400, 'Cobrança inválida.');
  const c = um(await banco('k10_totem_cobrancas?select=*&id=eq.' + q(String(id))));
  if (!c) throw new Falha(404, 'Cobrança não encontrada.');
  return c;
}
async function atualizar(id: string, campos: Record<string, unknown>) {
  const r = await banco('k10_totem_cobrancas?id=eq.' + q(id), { method: 'PATCH', prefer: 'return=representation', body: { ...campos, atualizado_em: agoraIso() } });
  return um(r);
}

function paraTela(c: any) {
  return {
    id: c.id, codigo: c.codigo, status: c.status, forma: c.forma, total: c.total, itens: c.itens || [],
    mensagem: c.mensagem || '', mp_status: c.mp_status || '', criado_em: c.criado_em, pago_em: c.pago_em,
    entregue_em: c.entregue_em, entregue_por: c.entregue_por, pedido: !!c.pedido_id, recebido_por: c.recebido_por || null,
    loja: c.loja || 'k10', canal: c.canal || 'totem', operador: c.operador_nome || null,
    subtotal: c.subtotal ?? c.total, desconto: c.desconto || 0, desconto_autorizado_por: c.desconto_autorizado_por || null,
    acrescimo: c.acrescimo || 0, acrescimo_por: c.acrescimo_por || null, acrescimo_motivo: c.acrescimo_motivo || null,
    recebido: c.recebido ?? null, troco: c.recebido != null ? Math.max(0, c.recebido - c.total) : null,
    fiado_cliente_id: c.fiado_cliente_id || null, comanda_id: c.comanda_id || null, manual: !!(c.extras && c.extras.manual),
    ...(c.forma === 'misto' ? infoMisto(c) : {}),
  };
}

/* ---------------- pagamento dividido (misto) ---------------- */
/** partes da venda dividida (cópia, para mexer sem estragar o original) */
function partesDe(c: any): any[] {
  const l = c && c.extras && Array.isArray(c.extras.pagamentos) ? c.extras.pagamentos : [];
  return l.map((x: any) => ({ ...x }));
}
/** parte cobrada na maquininha desta loja (Pix, débito ou crédito que não foi lançado à mão) */
const naMaq = (x: any) => FORMAS_MAQ.includes(x.forma) && !x.manual;
const somaPartes = (l: any[], f: (x: any) => boolean = () => true) => l.filter(f).reduce((a, x) => a + (Number(x.valor) || 0), 0);
function infoMisto(c: any) {
  const pts = partesDe(c);
  const ativa = pts.findIndex((x) => x.status === 'aguardando');
  const din = somaPartes(pts, (x) => x.forma === 'dinheiro');
  return {
    pagamentos: pts.map((x) => ({ forma: x.forma, valor: x.valor, status: x.status, manual: !!x.manual, msg: x.msg || null })),
    parte_atual: ativa,
    travado: !!(c.extras && c.extras.travado) && c.status === 'aguardando',
    falta: somaPartes(pts, (x) => naMaq(x) && x.status !== 'pago'),
    pago_maquininha: somaPartes(pts, (x) => naMaq(x) && x.status === 'pago'),
    prazo_em: ativa >= 0 && pts[ativa].enviado_em ? new Date(new Date(pts[ativa].enviado_em).getTime() + 5 * 60000).toISOString() : null,
    troco: c.recebido != null && din ? Math.max(0, c.recebido - din) : null,
    historico: c.extras && Array.isArray(c.extras.historico) ? c.extras.historico.map((x: any) => ({ forma: x.forma, valor: x.valor, msg: x.msg || null })) : [],
  };
}
/** quanto de cada forma entrou numa venda paga (a dividida entra por parte) */
function formasDaVenda(c: any): { forma: string; valor: number }[] {
  if (c.forma !== 'misto') return [{ forma: c.forma, valor: c.total }];
  return partesDe(c).map((x) => ({ forma: String(x.forma), valor: Number(x.valor) || 0 }));
}
async function salvarMisto(c: any, pts: any[], campos: Record<string, unknown> = {}) {
  const { travado, ...resto } = campos as any;
  const extras = { ...(c.extras || {}), pagamentos: pts };
  if (travado !== undefined) extras.travado = !!travado;
  return await atualizar(c.id, { ...resto, extras });
}
/** fiado de uma parte (ou de toda a venda): confere cliente e limite; acima do limite só com a senha do CEO */
async function checarFiado(p: Pessoa, b: any, valor: number) {
  if (!uuidOk(b.fiado_cliente_id)) throw new Falha(400, 'Escolha o cliente do fiado.');
  const cli = um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(String(b.fiado_cliente_id))));
  if (!cli) throw new Falha(404, 'Cliente do fiado não encontrado.');
  let autorizado: string | null = null;
  if (cli.bloqueado || cli.limite <= 0 || cli.saldo + valor > cli.limite) {
    const disp = Math.max(0, cli.limite - cli.saldo);
    const msg = cli.bloqueado ? cli.nome + ' está bloqueado no fiado.' :
      cli.limite <= 0 ? cli.nome + ' ainda não tem limite de fiado liberado pelo CEO.' :
      'A parte no fiado (' + brl(valor) + ') passa do limite de ' + cli.nome + ': deve ' + brl(cli.saldo) + ' de ' + brl(cli.limite) + ' (disponível ' + brl(disp) + ').';
    if (!b.autoriza_fiado) throw new Falha(403, msg + ' Só com a senha do CEO.', { precisa_ceo: true, fiado: { saldo: cli.saldo, limite: cli.limite, disponivel: disp, bloqueado: cli.bloqueado } });
    autorizado = (await conferirCeo(p, b.autoriza_fiado, 'fiado acima do limite')).nome;
  }
  return { cli, autorizado };
}
function recebidoDinheiro(b: any, din: number): number | null {
  if (!din || b.recebido === undefined || b.recebido === null || b.recebido === '') return null;
  const r = Math.round(Number(b.recebido));
  if (!Number.isFinite(r) || r < din) throw new Falha(400, 'O dinheiro recebido é menor que a parte em dinheiro (' + brl(din) + ').');
  if (r > din + 100000) throw new Falha(400, 'Valor recebido alto demais. Confira.');
  return r;
}

/** venda dividida no balcão: monta as partes, confere o fiado e começa pela primeira parte da maquininha */
async function cobrarMisto(p: Pessoa, b: any, base: Record<string, unknown>, total: number, loja: string, caixa: any, cfg: Config) {
  const lista = Array.isArray(b.pagamentos) ? b.pagamentos : [];
  if (lista.length < 2) throw new Falha(400, 'Para dividir, coloque pelo menos duas partes.');
  if (lista.length > MAX_PARTES) throw new Falha(400, 'Divida em no máximo ' + MAX_PARTES + ' partes.');
  const partes = lista.map((x: any) => {
    const forma = String((x && x.forma) || '');
    if (!FORMAS_CAIXA.includes(forma)) throw new Falha(400, 'Forma de pagamento inválida numa das partes.');
    const valor = Math.round(Number(x.valor));
    if (!Number.isFinite(valor) || valor <= 0) throw new Falha(400, 'Valor inválido numa das partes.');
    return { forma, valor, manual: FORMAS_MAQ.includes(forma) && (!!b.manual || !!x.manual), status: 'pendente', tentativa: 0 };
  });
  const soma = somaPartes(partes);
  if (soma !== total) throw new Falha(400, 'As partes somam ' + brl(soma) + ', mas a venda é ' + brl(total) + '. Confira os valores.', { soma_partes: soma, total });
  const extra: Record<string, unknown> = {};
  extra.recebido = recebidoDinheiro(b, somaPartes(partes, (x) => x.forma === 'dinheiro'));
  const fiado = somaPartes(partes, (x) => x.forma === 'fiado');
  if (fiado) {
    const r = await checarFiado(p, b, fiado);
    extra.fiado_cliente_id = r.cli.id;
    extra.fiado_autorizado_por = r.autorizado;
  }
  const temMaq = partes.some(naMaq);
  const maq = maqDa(cfg, loja);
  if (temMaq) {
    if (!maq.id || !tokenDa(loja)) throw new Falha(409, 'A maquininha da ' + NOME_LOJA[loja] + ' não está conectada. Conecte a maquininha ou marque "Já cobrei em outra maquininha".', { sem_maquininha: true });
    await fecharAbertas(maq.id as string, caixa.id);
  }
  const nova = um(await banco('k10_totem_cobrancas', {
    method: 'POST', prefer: 'return=representation',
    body: { ...base, ...extra, terminal_id: temMaq ? maq.id : null, extras: { pagamentos: partes, travado: false } },
  }));
  return { cobranca: paraTela(temMaq ? await enviarParte(nova) : await concluirMisto(nova, p.nome)) };
}

/** manda para a maquininha a próxima parte que falta (uma de cada vez); sem parte pendente, conclui a venda */
async function enviarParte(c: any): Promise<any> {
  const pts = partesDe(c);
  const i = pts.findIndex((x) => naMaq(x) && x.status === 'pendente');
  if (i < 0) return pts.some((x) => x.status === 'aguardando') ? c : await concluirMisto(c);
  const pt = pts[i], daMaq = pts.filter(naMaq), n = daMaq.indexOf(pt) + 1;
  const temPago = pts.some((x) => naMaq(x) && x.status === 'pago');
  const base = {
    type: 'point',
    external_reference: ('k10totem_' + c.codigo + '_p' + (i + 1) + '_' + String(c.id).slice(0, 8)).slice(0, 64),
    expiration_time: EXPIRA,
    transactions: { payments: [{ amount: reais(pt.valor) }] },
  };
  const corpo = {
    ...base,
    description: (lojaMp(c.loja) === 'k11' ? 'K11 balcao ' : 'K10 balcao ') + c.codigo + ' parte ' + n + '/' + daMaq.length,
    config: {
      point: { terminal_id: c.terminal_id, print_on_terminal: 'seller_ticket' },
      ...(pt.forma === 'pix' ? {} : { payment_method: { default_type: FORMAS[pt.forma].tipo } }),
    },
  };
  const chave = c.id + '-p' + i + '-' + (pt.tentativa || 0);
  let { http, j, rede } = await mp('POST', '/v1/orders', corpo, { 'X-Idempotency-Key': chave }, c.loja);
  if (!rede && http === 400 && /unsupported_properties|property_value|not supported/i.test(mensagemMp(j))) {
    ({ http, j, rede } = await mp('POST', '/v1/orders', { ...base, config: { point: { terminal_id: c.terminal_id } } }, { 'X-Idempotency-Key': chave + '-s' }, c.loja));
  }
  if (rede || http >= 500) {
    if (temPago) {
      pt.msg = 'A cobrança não chegou na maquininha.';
      return await salvarMisto(c, pts, { travado: true, mp_order_id: null, mensagem: 'A parte de ' + brl(pt.valor) + ' não chegou na maquininha. Toque em Tentar de novo.' });
    }
    await atualizar(c.id, { mensagem: 'Sem resposta do Mercado Pago ao enviar a cobrança.' });
    throw new Falha(504, 'O Mercado Pago não respondeu. Toque de novo em Receber.');
  }
  if (http < 200 || http >= 300 || !j || !j.id) {
    const msg = explicarErroMp(http, j);
    console.error('k10-totem: parte recusada', http, mensagemMp(j));
    pt.status = 'falhou'; pt.msg = msg.slice(0, 200);
    return await falhouParte(c, pts, msg, 'falhou', { mp_status: 'erro_' + http }, true);
  }
  pt.status = 'aguardando'; pt.mp_order_id = String(j.id); pt.mp_status = String(j.status || 'created'); pt.enviado_em = agoraIso(); pt.msg = null;
  return await salvarMisto(c, pts, { travado: false, mp_order_id: pt.mp_order_id, mp_status: pt.mp_status, mensagem: null });
}

/**
 * uma parte da maquininha não passou. Sem nenhuma parte paga, a venda inteira falha (nada foi cobrado, igual a antes).
 * Com parte já paga, a venda fica esperando o funcionário decidir como receber o que falta (ou cancelar).
 */
async function falhouParte(c: any, pts: any[], msg: string, final: string, base: Record<string, unknown>, lancar = false) {
  if (!pts.some((x) => naMaq(x) && x.status === 'pago')) {
    const f = await salvarMisto(c, pts, { ...base, travado: false, mp_order_id: null, status: final, mensagem: msg.slice(0, 300) });
    if (lancar) throw new Falha(502, msg, { cobranca: { ...paraTela(f), mensagem: msg } });
    return f;
  }
  const falta = somaPartes(pts, (x) => naMaq(x) && x.status !== 'pago');
  return await salvarMisto(c, pts, { ...base, travado: true, mp_order_id: null, mensagem: ('Falta receber ' + brl(falta) + '. ' + msg).slice(0, 300) });
}

/** confere a parte que está na maquininha; paga, manda a próxima ou conclui */
async function conferirMisto(c: any): Promise<any> {
  const pts = partesDe(c);
  const i = pts.findIndex((x) => x.status === 'aguardando');
  if (i < 0) {
    if (!pts.some((x) => naMaq(x) && x.status !== 'pago')) return await concluirMisto(c);
    if (c.extras && c.extras.travado) return c;                        // esperando o funcionário
    const idade = Date.now() - new Date(c.atualizado_em || c.criado_em).getTime();
    if (idade < 180000) return c;
    if (!pts.some((x) => naMaq(x) && x.status === 'pago')) {
      return await atualizar(c.id, { status: 'falhou', mensagem: 'A cobrança não chegou na maquininha. Se o cliente pagou, confira no app do Mercado Pago.' });
    }
    return await salvarMisto(c, pts, { travado: true, mp_order_id: null, mensagem: 'A próxima parte não chegou na maquininha. Toque em Tentar de novo.' });
  }
  const pt = pts[i];
  const { http, j, rede } = await mp('GET', '/v1/orders/' + encodeURIComponent(pt.mp_order_id), undefined, {}, c.loja);
  if (rede || http >= 500 || !j) return c;
  if (http === 404) {
    pt.status = 'falhou'; pt.msg = 'A cobrança não existe mais no Mercado Pago.';
    return await falhouParte(c, pts, pt.msg, 'falhou', { mp_status: 'not_found' });
  }
  if (http >= 400) return c;
  const st = String(j.status || '');
  const pg = j.transactions && Array.isArray(j.transactions.payments) ? j.transactions.payments[0] || {} : {};
  const det = String(pg.status_detail || j.status_detail || '');
  pt.mp_status = st;
  pt.mp_detalhe = [pg.status, det].filter(Boolean).join(' · ').slice(0, 200) || null;
  const base = { mp_status: st, mp_detalhe: pt.mp_detalhe };
  if (st === 'processed' || (st === 'action_required' && /^(processed|accredited|approved)$/.test(String(pg.status || '')))) {
    pt.status = 'pago'; pt.pago_em = agoraIso(); pt.msg = null;
    const novo = await salvarMisto(c, pts, { ...base, mp_order_id: null, mensagem: null });
    return await enviarParte(novo);                                    // a próxima parte, ou conclui a venda
  }
  if (st === 'failed') { pt.status = 'falhou'; pt.msg = MOTIVOS_FALHA[det] || 'Pagamento não aprovado na maquininha.'; return await falhouParte(c, pts, pt.msg, 'falhou', base); }
  if (st === 'canceled') { pt.status = 'falhou'; pt.msg = 'Cobrança cancelada.'; return await falhouParte(c, pts, pt.msg, 'cancelado', base); }
  if (st === 'expired') { pt.status = 'falhou'; pt.msg = 'O tempo para pagar acabou.'; return await falhouParte(c, pts, pt.msg, 'expirado', base); }
  if (st === 'refunded') return await atualizar(c.id, { ...base, status: 'verificar', mensagem: 'Um pagamento desta venda foi devolvido no Mercado Pago. Confira com o CEO.' });
  if (st !== String(c.mp_status || '') || pt.mp_detalhe !== (c.mp_detalhe || null)) return await salvarMisto(c, pts, base);
  return c;
}

/** tudo da maquininha pago: dinheiro, fiado e partes à mão entram agora e a venda vira pedido (baixa o estoque) */
async function concluirMisto(c: any, quem?: string | null): Promise<any> {
  if (c.status === 'pago') return c.pedido_id ? c : await registrarPago(c);
  if (c.status !== 'aguardando') return c;
  const pts = partesDe(c);
  if (pts.some((x) => naMaq(x) && x.status !== 'pago')) return c;
  const agora = agoraIso(), nome = quem || c.operador_nome || c.criado_por;
  for (const x of pts) if (x.status !== 'pago') { x.status = 'pago'; x.pago_em = agora; }
  await banco('k10_totem_cobrancas?id=eq.' + q(c.id) + '&status=eq.aguardando', {
    method: 'PATCH', prefer: 'return=minimal',
    body: { extras: { ...(c.extras || {}), pagamentos: pts, travado: false }, mp_order_id: null, mensagem: null, recebido_por: nome, atualizado_em: agora },
  });
  if (pts.some((x) => x.forma === 'fiado')) {
    // o limite do fiado já foi conferido (ou liberado pelo CEO) quando a venda foi montada
    const r = await banco('rpc/k10_fiado_confirmar', { method: 'POST', body: { p_id: c.id, p_liberar_acima: true } });
    if (!r || r.ok !== true) throw new Falha(409, 'Não deu para lançar a parte do fiado. Tente de novo.');
  } else {
    await banco('k10_totem_cobrancas?id=eq.' + q(c.id) + '&status=eq.aguardando', {
      method: 'PATCH', prefer: 'return=minimal',
      body: { status: 'pago', pago_em: agora, entregue_em: agora, entregue_por: nome, atualizado_em: agora },
    });
  }
  return await registrarPago(await buscarCobranca(c.id));
}

function donoDaVenda(p: Pessoa, c: any) {
  if (c.canal !== 'balcao') throw new Falha(400, 'Esta venda não é do balcão.');
  if (p.papel !== 'admin' && c.operador_email !== p.email) throw new Falha(403, 'Esta venda é do caixa de ' + (c.operador_nome || 'outra pessoa') + '.');
}

/** venda dividida parada (uma parte não passou): recebe o que falta de outro jeito ou tenta de novo na maquininha */
async function receberResto(p: Pessoa, b: any) {
  let c = await conferir(await buscarCobranca(b.id));
  if (c.forma !== 'misto') throw new Falha(400, 'Esta venda não é dividida.');
  if (c.status !== 'aguardando') return { cobranca: paraTela(c) };
  donoDaVenda(p, c);
  const pts = partesDe(c);
  if (pts.some((x) => x.status === 'aguardando')) throw new Falha(409, 'Uma parte ainda está na maquininha. Espere terminar ou cancele no X vermelho da maquininha.');
  const resto = pts.filter((x) => naMaq(x) && x.status !== 'pago');
  const falta = somaPartes(resto);
  if (!falta) return { cobranca: paraTela(await concluirMisto(c, p.nome)) };
  const forma = String(b.forma || '');
  if (!FORMAS_CAIXA.includes(forma)) throw new Falha(400, 'Escolha como receber o que falta.');
  const manual = FORMAS_MAQ.includes(forma) && !!b.manual;
  const ficam = pts.filter((x) => !(naMaq(x) && x.status !== 'pago'));
  const campos: Record<string, unknown> = {};
  if (forma === 'fiado') {
    const cliId = c.fiado_cliente_id || b.fiado_cliente_id;
    if (c.fiado_cliente_id && b.fiado_cliente_id && b.fiado_cliente_id !== c.fiado_cliente_id) throw new Falha(409, 'Esta venda já tem fiado de outro cliente. Use o mesmo cliente.');
    const r = await checarFiado(p, { ...b, fiado_cliente_id: cliId }, somaPartes(ficam, (x) => x.forma === 'fiado') + falta);
    campos.fiado_cliente_id = r.cli.id;
    if (r.autorizado) campos.fiado_autorizado_por = r.autorizado;
  }
  if (forma === 'dinheiro') {
    const rec = recebidoDinheiro(b, somaPartes(ficam, (x) => x.forma === 'dinheiro') + falta);
    if (rec !== null) campos.recebido = rec;
  }
  // a parte que falhou (e as que ainda não passaram) vão para o histórico e viram uma parte só
  const hist = c.extras && Array.isArray(c.extras.historico) ? c.extras.historico.slice() : [];
  for (const x of resto) hist.push({ forma: x.forma, valor: x.valor, status: x.status, msg: x.msg || null, mp_order_id: x.mp_order_id || null, em: agoraIso() });
  const tentativa = Math.max(0, ...pts.map((x) => Number(x.tentativa) || 0)) + 1;
  const nova = { forma, valor: falta, manual, status: 'pendente', tentativa };
  const igual = !naMaq(nova) ? ficam.find((x) => x.forma === forma && !!x.manual === manual && x.status !== 'pago') : null;
  if (igual) igual.valor += falta; else ficam.push(nova);
  const extras = { ...(c.extras || {}), pagamentos: ficam, historico: hist.slice(-20), travado: false };
  if (naMaq(nova)) {
    const cfg = await lerConfig();
    const maq = maqDa(cfg, c.loja);
    if (!maq.id || !tokenDa(c.loja)) throw new Falha(409, 'A maquininha da ' + NOME_LOJA[lojaMp(c.loja)] + ' não está conectada. Conecte a maquininha ou marque "Já cobrei em outra maquininha".', { sem_maquininha: true });
    await fecharAbertas(maq.id as string, c.caixa_id, c.id);
    c = await atualizar(c.id, { ...campos, extras, terminal_id: maq.id, mp_order_id: null, mensagem: null });
    return { cobranca: paraTela(await enviarParte(c)) };
  }
  c = await atualizar(c.id, { ...campos, extras, mp_order_id: null, mensagem: null });
  return { cobranca: paraTela(await concluirMisto(c, p.nome)) };
}

/** cancela a venda dividida parada. Se já passou alguma parte na maquininha, fica "verificar" com o que devolver. */
async function cancelarMisto(p: Pessoa, b: any) {
  const c = await conferir(await buscarCobranca(b.id));
  if (c.forma !== 'misto') throw new Falha(400, 'Esta venda não é dividida.');
  if (FINAIS.includes(c.status)) return { cobranca: paraTela(c) };
  donoDaVenda(p, c);
  const pts = partesDe(c);
  if (pts.some((x) => x.status === 'aguardando')) throw new Falha(409, 'Uma parte ainda está na maquininha. Cancele no X vermelho da maquininha e tente de novo.');
  const pagos = pts.filter((x) => naMaq(x) && x.status === 'pago');
  if (!pagos.length) return { cobranca: paraTela(await atualizar(c.id, { status: 'cancelado', mensagem: 'Venda cancelada por ' + p.nome + '.' })) };
  const txt = pagos.map((x) => FORMAS[x.forma].nome + ' ' + brl(x.valor)).join(' + ');
  const msg = 'Venda cancelada por ' + p.nome + ' com ' + brl(somaPartes(pagos)) + ' já pago na maquininha (' + txt + '). ' +
    'Devolva ao cliente pelo app do Mercado Pago (Atividade › a venda › Devolver dinheiro).';
  return { cobranca: paraTela(await atualizar(c.id, { status: 'verificar', mensagem: msg.slice(0, 300), extras: { ...(c.extras || {}), travado: false, cancelada_por: p.nome } })) };
}

/** "Cancelar" na tela da maquininha durante uma venda dividida: cancela só a parte que está na maquininha */
async function desistirMisto(c: any) {
  const pts = partesDe(c);
  const i = pts.findIndex((x) => x.status === 'aguardando');
  if (i < 0) return { cobranca: paraTela(c) };
  const pt = pts[i];
  const r = await mp('POST', '/v1/orders/' + encodeURIComponent(pt.mp_order_id) + '/cancel', undefined,
    { 'X-Idempotency-Key': 'cancel-' + c.id + '-p' + i + '-' + (pt.tentativa || 0), 'x-allow-cancelable-status': 'at_terminal' }, c.loja);
  if (r.http >= 200 && r.http < 300) {
    await esperar(r.http === 202 ? 1500 : 400);
    const d = await conferir(await buscarCobranca(c.id));
    const ainda = d.status === 'aguardando' && partesDe(d).some((x) => x.status === 'aguardando');
    return { cobranca: paraTela(d), ...(ainda ? { aviso: 'Cancelando na maquininha…' } : {}) };
  }
  return { cobranca: paraTela(c), aviso: 'Toque no X vermelho da maquininha para cancelar.' };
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
  if (c.forma === 'misto') return await conferirMisto(c);
  if (c.forma === 'dinheiro') {
    const idade = Date.now() - new Date(c.criado_em).getTime();
    return idade > DINHEIRO_EXPIRA_H * 3600000 ? await atualizar(c.id, { status: 'expirado', mensagem: 'Não foi pago no balcão.' }) : c;
  }
  if (c.forma === 'fiado') {
    const idade = Date.now() - new Date(c.criado_em).getTime();
    return idade > 300000 ? await atualizar(c.id, { status: 'falhou', mensagem: 'A venda no fiado não foi confirmada.' }) : c;
  }
  if (!c.mp_order_id) {
    const idade = Date.now() - new Date(c.criado_em).getTime();
    return idade > 180000 ? await atualizar(c.id, { status: 'falhou', mensagem: 'A cobrança não chegou na maquininha. Se o cliente pagou, confira no app do Mercado Pago.' }) : c;
  }
  const { http, j, rede } = await mp('GET', '/v1/orders/' + encodeURIComponent(c.mp_order_id), undefined, {}, c.loja);
  if (rede || http >= 500 || !j) return c;               // tenta de novo na próxima conferida
  if (http === 404) return await atualizar(c.id, { status: 'falhou', mp_status: 'not_found', mensagem: 'A cobrança não existe mais no Mercado Pago.' });
  if (http >= 400) return c;
  const st = String(j.status || '');
  const pg = j.transactions && Array.isArray(j.transactions.payments) ? j.transactions.payments[0] || {} : {};
  const det = String(pg.status_detail || j.status_detail || '');
  const base = { mp_status: st, mp_detalhe: [pg.status, det].filter(Boolean).join(' · ').slice(0, 200) || null };
  if (st === 'processed' || (st === 'action_required' && /^(processed|accredited|approved)$/.test(String(pg.status || '')))) {
    // no balcão o próprio funcionário entrega na hora
    const entrega = c.canal === 'balcao' ? { entregue_em: agoraIso(), entregue_por: c.operador_nome || c.criado_por } : {};
    const novo = await atualizar(c.id, { ...base, ...entrega, status: 'pago', pago_em: agoraIso(), mensagem: null });
    return await registrarPago(novo);
  }
  if (st === 'failed') return await atualizar(c.id, { ...base, status: 'falhou', mensagem: MOTIVOS_FALHA[det] || 'Pagamento não aprovado na maquininha.' });
  if (st === 'canceled') return await atualizar(c.id, { ...base, status: 'cancelado', mensagem: 'Cobrança cancelada.' });
  if (st === 'expired') return await atualizar(c.id, { ...base, status: 'expirado', mensagem: 'O tempo para pagar acabou.' });
  if (st === 'refunded') return await atualizar(c.id, { ...base, status: 'verificar', mensagem: 'O pagamento foi devolvido no Mercado Pago. Confira com o CEO.' });
  if (base.mp_status !== c.mp_status || base.mp_detalhe !== c.mp_detalhe) return await atualizar(c.id, base);
  return c;
}

/** venda paga: grava o pedido (retirada na loja da venda) e baixa o estoque, uma vez só */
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
  if (!extras.impresso && atual.mp_order_id) {
    const cfg = await lerConfig().catch(() => null);
    const terminal = atual.terminal_id || (cfg ? maqDa(cfg, atual.loja).id : null);
    if (cfg && cfg.opcoes.imprimir_itens && terminal) {
      extras.impresso = await imprimirItens(atual, terminal);
      mudou = true;
    }
  }
  if (CUPOM_FISCAL && !extras.cupom && atual.canal !== 'balcao') { extras.cupom = emitirCupomFiscal(atual); mudou = true; }
  if (mudou) atual = await atualizar(atual.id, { extras });
  return atual;
}

/** lista dos itens impressa na maquininha (opcional · a Point Pro 3 pode não aceitar impressão personalizada) */
async function imprimirItens(c: any, terminal: string): Promise<string> {
  const linhas = (c.itens || []).map((i: any) => `{s}${i.q}x ${String(i.nome).slice(0, 28)}  ${brl(i.total)}{/s}{br}`).join('');
  let conteudo = `{center}{b}${lojaMp(c.loja) === 'k11' ? 'K11' : 'K10 DELIVERY'}{/b}{/center}{br}{center}AUTOATENDIMENTO{/center}{br}--------------------------------{br}` +
    `{center}{w}PEDIDO ${c.codigo}{/w}{/center}{br}--------------------------------{br}${linhas}--------------------------------{br}` +
    `{b}TOTAL ${brl(c.total)}{/b}{br}{br}{center}Entregue este papel no balcao.{/center}{br}{br}`;
  if (conteudo.length < 100) conteudo += '{br}'.repeat(Math.ceil((100 - conteudo.length) / 4));
  conteudo = conteudo.slice(0, 4096);
  const { http, j } = await mp('POST', '/terminals/v1/actions', {
    type: 'print', external_reference: ('imp_' + c.codigo + '_' + c.id.slice(0, 8)).slice(0, 64),
    config: { point: { terminal_id: terminal, subtype: 'custom' } }, content: conteudo,
  }, { 'X-Idempotency-Key': 'imp-' + c.id }, c.loja);
  return http >= 200 && http < 300 ? 'ok' : 'falhou: ' + (mensagemMp(j) || http);
}

/**
 * CUPOM FISCAL DA K10 (desligado até o CNPJ da K10 ser regularizado). Sem nota fiscal no balcão por enquanto.
 * Com TOTEM_CUPOM_FISCAL=sim cada venda paga do totem fica marcada como "pendente" e aparece no painel.
 */
function emitirCupomFiscal(_c: any) {
  return { status: 'pendente', em: agoraIso() };
}

/**
 * antes de mandar uma cobrança nova para a maquininha: fecha as cobranças abertas DESTE caixa
 * (a pessoa desistiu e começou outra). Se a maquininha está com a cobrança de OUTRO caixa
 * (o totem e o balcão usam a mesma Point), não atropela: pede para esperar.
 */
async function fecharAbertas(terminal: string, caixaId: string, ignorar: string | null = null) {
  const desde = new Date(Date.now() - 30 * 60000).toISOString();
  const abertas = await banco('k10_totem_cobrancas?select=*&forma=in.(pix,debito,credito,misto)&status=in.(aguardando,cancelando)&terminal_id=eq.' + q(terminal) + '&criado_em=gte.' + q(desde) + '&order=criado_em.desc&limit=8');
  for (let c of Array.isArray(abertas) ? abertas : []) {
    if (ignorar && c.id === ignorar) continue;
    c = await conferir(c);
    if (FINAIS.includes(c.status)) continue;
    if (c.forma === 'misto') {
      // venda dividida: com parte já paga, não some sozinha (o funcionário termina ou cancela)
      const pts = partesDe(c), ativa = pts.find((x) => x.status === 'aguardando');
      const pagas = pts.some((x) => naMaq(x) && x.status === 'pago');
      if (pagas && c.caixa_id === caixaId) {
        throw new Falha(409, 'A venda dividida ' + c.codigo + ' ainda tem ' + brl(somaPartes(pts, (x) => naMaq(x) && x.status !== 'pago')) + ' para receber. Termine ou cancele essa venda antes de começar outra.', { misto_pendente: c.id });
      }
      if (!ativa) { if (!pagas) await atualizar(c.id, { status: 'falhou', mensagem: 'Substituída por uma compra nova.' }); continue; }
      if (c.caixa_id !== caixaId && Date.now() - new Date(ativa.enviado_em || c.atualizado_em).getTime() < 5 * 60000) {
        throw new Falha(409, 'A maquininha está com outra cobrança (' + c.codigo + ', do balcão). Espere terminar ou use outra forma de pagamento.', { maquininha_ocupada: true });
      }
      const r = await mp('POST', '/v1/orders/' + encodeURIComponent(ativa.mp_order_id) + '/cancel', undefined,
        { 'X-Idempotency-Key': 'cancel-' + c.id + '-p' + pts.indexOf(ativa) + '-' + (ativa.tentativa || 0), 'x-allow-cancelable-status': 'at_terminal' }, c.loja);
      if (r.http >= 200 && r.http < 300) {
        await esperar(r.http === 202 ? 1500 : 400);
        c = await conferir(await buscarCobranca(c.id));
        if (c.status === 'aguardando' && partesDe(c).some((x) => x.status === 'aguardando')) {
          throw new Falha(409, 'A maquininha ainda está fechando a cobrança anterior (' + c.codigo + '). Espere alguns segundos e tente de novo.');
        }
        continue;
      }
      throw new Falha(409, 'A maquininha ainda está com a cobrança ' + c.codigo + ' aberta. Toque no X vermelho da maquininha para cancelar e tente de novo.');
    }
    if (c.caixa_id !== caixaId) {
      if (Date.now() - new Date(c.criado_em).getTime() < 5 * 60000) {
        throw new Falha(409, 'A maquininha está com outra cobrança (' + c.codigo + (c.canal === 'totem' ? ', do totem' : ', do balcão') + '). Espere terminar ou use outra forma de pagamento.', { maquininha_ocupada: true });
      }
    }
    if (c.mp_order_id) {
      const r = await mp('POST', '/v1/orders/' + encodeURIComponent(c.mp_order_id) + '/cancel', undefined,
        { 'X-Idempotency-Key': 'cancel-' + c.id, 'x-allow-cancelable-status': 'at_terminal' }, c.loja);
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

/** desconto pedido no balcão: valor em centavos ou porcentagem; acima do limite só com a senha do CEO */
async function calcularDesconto(p: Pessoa, b: any, subtotal: number, cfg: Config) {
  const d = b.desconto && typeof b.desconto === 'object' ? b.desconto : null;
  if (!d) return { desconto: 0, motivo: null as string | null, autorizado: null as string | null };
  let valor = 0;
  if (d.pct !== undefined && d.pct !== null && d.pct !== '') {
    const pct = Number(d.pct);
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) throw new Falha(400, 'Desconto inválido.');
    valor = Math.round(subtotal * pct / 100);
  } else {
    valor = Math.round(Number(d.valor));
    if (!Number.isFinite(valor) || valor < 0) throw new Falha(400, 'Desconto inválido.');
  }
  if (!valor) return { desconto: 0, motivo: null, autorizado: null };
  if (valor >= subtotal) throw new Falha(400, 'O desconto não pode ser igual ou maior que a venda.');
  const motivo = texto(d.motivo, 120) || null;
  const maxPct = cfg.opcoes.desconto_max_pct;
  const max = Math.floor(subtotal * maxPct / 100);
  let autorizado: string | null = null;
  if (valor > max) {
    if (!b.autoriza) {
      throw new Falha(403, `Desconto acima de ${String(maxPct).replace('.', ',')}% (${brl(max)}) só com a senha do CEO.`, { precisa_ceo: true, desconto_max: max, desconto_max_pct: maxPct });
    }
    const ceo = await conferirCeo(p, b.autoriza, 'este desconto');
    autorizado = ceo.nome;
  }
  return { desconto: valor, motivo, autorizado };
}

/** acréscimo (valor a mais) lançado no balcão: confirmado com a senha de quem está lançando; o CEO vê no painel */
async function calcularAcrescimo(p: Pessoa, b: any, subtotal: number) {
  const a = b.acrescimo && typeof b.acrescimo === 'object' ? b.acrescimo : null;
  if (!a) return { acrescimo: 0, motivo: null as string | null, por: null as string | null };
  let valor = 0;
  if (a.pct !== undefined && a.pct !== null && a.pct !== '') {
    const pct = Number(a.pct);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) throw new Falha(400, 'Acréscimo inválido.');
    valor = Math.round(subtotal * pct / 100);
  } else {
    valor = Math.round(Number(a.valor));
    if (!Number.isFinite(valor) || valor < 0) throw new Falha(400, 'Acréscimo inválido.');
  }
  if (!valor) return { acrescimo: 0, motivo: null, por: null };
  if (valor > subtotal) throw new Falha(400, 'O acréscimo não pode passar do valor da venda (' + brl(subtotal) + ').');
  if (!a.senha) throw new Falha(403, 'Digite a sua senha para lançar o acréscimo.', { precisa_senha_acrescimo: true });
  const quem = await conferirSenha(p.email.split('@')[1], p.email, a.senha).catch((e) => {
    if (e instanceof Falha) throw new Falha(e.status === 400 ? 403 : e.status, e.message === 'Usuário ou senha incorretos.' ? 'Senha incorreta. O acréscimo não foi lançado.' : e.message, { precisa_senha_acrescimo: true, senha: false });
    throw e;
  });
  return { acrescimo: valor, motivo: texto(a.motivo, 120) || null, por: quem.nome };
}

async function cobrar(p: Pessoa, b: any) {
  const chave = String(b.chave || '');
  if (!uuidOk(chave)) throw new Falha(400, 'Venda inválida. Toque em Finalizar de novo.');
  const ja = um(await banco('k10_totem_cobrancas?select=*&id=eq.' + q(chave)));
  if (ja) {
    // mesma compra de novo (ex.: a internet caiu ao enviar): reenvia com a mesma chave, sem duplicar
    const c = await conferir(ja);
    if (c.forma === 'misto') {
      const pts = partesDe(c);
      const parado = pts.some((x) => x.status === 'aguardando' || (naMaq(x) && x.status === 'pago')) || (c.extras && c.extras.travado);
      if (c.status === 'aguardando' && !parado && c.terminal_id) return { cobranca: paraTela(await enviarParte(c)) };
      return { cobranca: paraTela(c) };
    }
    if (c.status === 'aguardando' && !c.mp_order_id && ['pix', 'debito', 'credito'].includes(c.forma) && c.terminal_id) return { cobranca: paraTela(await enviarOrdem(c)) };
    return { cobranca: paraTela(c) };
  }
  const forma = String(b.forma || '');
  if (!FORMAS[forma]) throw new Falha(400, 'Escolha Pix, débito, crédito, dinheiro, fiado ou dividir.');
  const cfg = await lerConfig();
  return p.papel === 'totem' ? await cobrarTotem(p, b, chave, forma, cfg) : await cobrarBalcao(p, b, chave, forma, cfg);
}

/* ---- totem (tablet de autoatendimento da K10): igual a antes ---- */
async function cobrarTotem(p: Pessoa, b: any, chave: string, forma: string, cfg: Config) {
  if (forma === 'fiado') throw new Falha(400, 'Fiado só no balcão.');
  if (forma === 'misto') throw new Falha(400, 'Pagamento dividido só no balcão.');
  if (await lojaPausada()) throw new Falha(423, 'A K10 está fechada agora. Voltamos já!');
  const caixa = await caixaTotem();
  if (!caixa) throw new Falha(423, 'O caixa do totem está fechado. Peça ajuda no balcão.', { caixa_fechado: true });
  if (forma !== 'dinheiro' && !cfg.terminal_id) throw new Falha(503, 'O totem ainda não tem maquininha escolhida. Pague em dinheiro ou peça ajuda no balcão.');
  const { itens, total } = montarItens(await produtos(cfg, 'k10', false), b.itens, false);
  if (total <= 0) throw new Falha(400, 'O carrinho está vazio.');
  if (total > MAX_TOTAL) throw new Falha(400, 'Compra acima de ' + brl(MAX_TOTAL) + ' no totem. Finalize no balcão.');
  const base = { id: chave, status: 'aguardando', forma, total, subtotal: total, itens, caixa_id: caixa.id, criado_por: p.login, loja: 'k10', canal: 'totem' };
  if (forma === 'dinheiro') {
    // dinheiro: o cliente paga no balcão; a venda só entra quando a equipe marcar "Recebi"
    const nova = await banco('k10_totem_cobrancas', { method: 'POST', prefer: 'return=representation', body: { ...base, terminal_id: null, mensagem: 'Pagar em dinheiro no balcão.' } });
    return { cobranca: paraTela(um(nova)) };
  }
  await fecharAbertas(cfg.terminal_id as string, caixa.id);
  const nova = await banco('k10_totem_cobrancas', { method: 'POST', prefer: 'return=representation', body: { ...base, terminal_id: cfg.terminal_id } });
  return { cobranca: paraTela(await enviarOrdem(um(nova))) };
}

/* ---- balcão (funcionário no computador, celular ou tablet, na loja dele) ---- */
async function cobrarBalcao(p: Pessoa, b: any, chave: string, forma: string, cfg: Config) {
  if (!ehOperador(p)) throw new Falha(403, 'Este usuário não pode vender no balcão.');
  const loja = lojaDa(p, b);
  const caixa = await caixaBalcao(loja, p.email);
  if (!caixa) throw new Falha(423, 'Abra o seu caixa da ' + NOME_LOJA[loja] + ' antes de vender.', { caixa_fechado: true });

  // itens: da comanda (guardados no banco) ou do carrinho
  let comanda: any = null;
  if (b.comanda_id) {
    comanda = await buscarComanda(b.comanda_id);
    if (comanda.loja !== loja) throw new Falha(409, 'Esta comanda é da ' + NOME_LOJA[comanda.loja] + '.');
    if (comanda.status !== 'aberta') throw new Falha(409, 'Esta comanda já foi ' + (comanda.status === 'fechada' ? 'fechada' : 'cancelada') + '.', { comanda_encerrada: true });
    const pendente = um(await banco('k10_totem_cobrancas?select=id,codigo,status&comanda_id=eq.' + q(comanda.id) + '&status=in.(aguardando,cancelando)&limit=1'));
    if (pendente) throw new Falha(409, 'Esta comanda já está sendo paga na maquininha (' + pendente.codigo + '). Espere terminar.');
  }
  const { itens, total: subtotal } = montarItens(await produtos(cfg, loja, true), comanda ? comanda.itens : b.itens, true);
  if (subtotal > MAX_TOTAL_BALCAO) throw new Falha(400, 'Venda acima de ' + brl(MAX_TOTAL_BALCAO) + '. Divida em duas.');
  const d = await calcularDesconto(p, b, subtotal, cfg);
  const ac = await calcularAcrescimo(p, b, subtotal);
  const total = subtotal - d.desconto + ac.acrescimo;

  const base: Record<string, unknown> = {
    id: chave, status: 'aguardando', forma, total, subtotal, itens, caixa_id: caixa.id, criado_por: p.login, loja, canal: 'balcao',
    operador_email: p.email, operador_nome: p.nome, desconto: d.desconto, desconto_motivo: d.motivo, desconto_autorizado_por: d.autorizado,
    comanda_id: comanda ? comanda.id : null, terminal_id: null,
  };
  // só manda as colunas do acréscimo quando tem acréscimo (o banco antigo continua aceitando a venda normal)
  if (ac.acrescimo) Object.assign(base, { acrescimo: ac.acrescimo, acrescimo_motivo: ac.motivo, acrescimo_por: ac.por });
  const agora = agoraIso();
  const pagoAgora = { status: 'pago', pago_em: agora, entregue_em: agora, entregue_por: p.nome, recebido_por: p.nome };

  // 03/12/2026: pagamento dividido (ex.: Pix + débito, dinheiro + fiado)
  if (forma === 'misto') return await cobrarMisto(p, b, base, total, loja, caixa, cfg);

  if (forma === 'dinheiro') {
    let recebido: number | null = null;
    if (b.recebido !== undefined && b.recebido !== null && b.recebido !== '') {
      recebido = Math.round(Number(b.recebido));
      if (!Number.isFinite(recebido) || recebido < total) throw new Falha(400, 'O valor recebido é menor que o total (' + brl(total) + ').');
      if (recebido > total + 100000) throw new Falha(400, 'Valor recebido alto demais. Confira.');
    }
    const nova = um(await banco('k10_totem_cobrancas', { method: 'POST', prefer: 'return=representation', body: { ...base, ...pagoAgora, recebido } }));
    return { cobranca: paraTela(await registrarPago(nova)) };
  }

  if (forma === 'fiado') {
    if (!uuidOk(b.fiado_cliente_id)) throw new Falha(400, 'Escolha o cliente do fiado.');
    const cli = um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(String(b.fiado_cliente_id))));
    if (!cli) throw new Falha(404, 'Cliente do fiado não encontrado.');
    const precisa = cli.bloqueado || cli.limite <= 0 || cli.saldo + total > cli.limite;
    let autorizado: string | null = null;
    if (precisa) {
      const disp = Math.max(0, cli.limite - cli.saldo);
      const msg = cli.bloqueado ? cli.nome + ' está bloqueado no fiado.' :
        cli.limite <= 0 ? cli.nome + ' ainda não tem limite de fiado liberado pelo CEO.' :
        'Passa do limite de ' + cli.nome + ': deve ' + brl(cli.saldo) + ' de ' + brl(cli.limite) + ' (disponível ' + brl(disp) + ').';
      if (!b.autoriza_fiado) throw new Falha(403, msg + ' Só com a senha do CEO.', { precisa_ceo: true, fiado: { saldo: cli.saldo, limite: cli.limite, disponivel: disp, bloqueado: cli.bloqueado } });
      autorizado = (await conferirCeo(p, b.autoriza_fiado, 'fiado acima do limite')).nome;
    }
    await banco('k10_totem_cobrancas', { method: 'POST', prefer: 'return=minimal', body: { ...base, fiado_cliente_id: cli.id, fiado_autorizado_por: autorizado } });
    const r = await banco('rpc/k10_fiado_confirmar', { method: 'POST', body: { p_id: chave, p_liberar_acima: !!autorizado } });
    if (!r || r.ok !== true) {
      await atualizar(chave, { status: 'falhou', mensagem: 'Fiado recusado: limite do cliente.' });
      throw new Falha(403, 'Passa do limite de fiado de ' + cli.nome + '. Só com a senha do CEO.', { precisa_ceo: true, fiado: r || {} });
    }
    return { cobranca: paraTela(await registrarPago(await buscarCobranca(chave))) };
  }

  // Pix, débito ou crédito: na maquininha da loja (K10: Point Pro 3 da conta do site; K11: a maquininha da
  // conta da K11, com MP_K11_ACCESS_TOKEN) ou lançado à mão
  const maq = maqDa(cfg, loja);
  const naPoint = !!maq.id && !!tokenDa(loja) && !b.manual;
  if (!naPoint) {
    // sem maquininha pronta, só entra lançado à mão de propósito ("já cobrei em outra maquininha")
    if (!b.manual) throw new Falha(409, 'A maquininha da ' + NOME_LOJA[loja] + ' não está conectada. Conecte a maquininha ou marque "Já cobrei em outra maquininha".', { sem_maquininha: true });
    const nova = um(await banco('k10_totem_cobrancas', { method: 'POST', prefer: 'return=representation', body: { ...base, ...pagoAgora, extras: { manual: true } } }));
    return { cobranca: paraTela(await registrarPago(nova)) };
  }
  await fecharAbertas(maq.id as string, caixa.id);
  const nova = um(await banco('k10_totem_cobrancas', { method: 'POST', prefer: 'return=representation', body: { ...base, terminal_id: maq.id } }));
  return { cobranca: paraTela(await enviarOrdem(nova)) };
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
    description: (lojaMp(c.loja) === 'k11' ? 'K11 balcao ' : c.canal === 'balcao' ? 'K10 balcao ' : 'K10 autoatendimento ') + c.codigo,
    config: {
      point: { terminal_id: c.terminal_id, print_on_terminal: 'seller_ticket' },
      ...(c.forma === 'pix' ? {} : { payment_method: { default_type: tipo } }),
    },
  };
  let { http, j, rede } = await mp('POST', '/v1/orders', corpo, { 'X-Idempotency-Key': c.id }, c.loja);
  if (!rede && http === 400 && /unsupported_properties|property_value|not supported/i.test(mensagemMp(j))) {
    // alguma opção não é aceita por este modelo de maquininha: manda só o essencial (valor e maquininha)
    console.warn('k10-totem: Mercado Pago recusou opções da cobrança, reenviando simples:', mensagemMp(j));
    ({ http, j, rede } = await mp('POST', '/v1/orders', { ...base, config: { point: { terminal_id: c.terminal_id } } }, { 'X-Idempotency-Key': c.id + '-s' }, c.loja));
  }
  if (rede || http >= 500) {
    await atualizar(c.id, { mensagem: 'Sem resposta do Mercado Pago ao enviar a cobrança.' });
    throw new Falha(504, 'O Mercado Pago não respondeu. Toque de novo na forma de pagamento.');
  }
  if (http < 200 || http >= 300 || !j || !j.id) {
    const msg = explicarErroMp(http, j);
    console.error('k10-totem: cobrança recusada', http, mensagemMp(j));
    const f = await atualizar(c.id, { status: 'falhou', mp_status: 'erro_' + http, mensagem: msg.slice(0, 300) });
    const cli = c.canal === 'balcao' ? msg : paraCliente(msg);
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
  if (c.forma === 'misto') return await desistirMisto(c);
  if (!c.mp_order_id || c.forma === 'dinheiro') return { cobranca: paraTela(await atualizar(c.id, { status: 'cancelado', mensagem: 'Compra cancelada.' })) };
  const r = await mp('POST', '/v1/orders/' + encodeURIComponent(c.mp_order_id) + '/cancel', undefined,
    { 'X-Idempotency-Key': 'cancel-' + c.id, 'x-allow-cancelable-status': 'at_terminal' }, c.loja);
  if (r.http >= 200 && r.http < 300) {
    c = await atualizar(c.id, { status: r.http === 202 ? 'cancelando' : 'cancelado', mensagem: 'Compra cancelada.' });
    if (r.http === 202) { await esperar(1200); c = await conferir(await buscarCobranca(c.id)); }
    return { cobranca: paraTela(c) };
  }
  // já está na tela da maquininha: o cliente cancela no X vermelho
  return { cobranca: paraTela(c), aviso: 'Toque no X vermelho da maquininha para cancelar.' };
}

/* ---------------- painel da equipe (pedidos do totem) ---------------- */
/** todo desconto e acréscimo do balcão é informado ao CEO (avisos no portal, com plim) */
async function alertasCeo() {
  const [a, m, d] = hojeCuiaba().split('-').map(Number);
  const ini = new Date(Date.UTC(a, m - 1, d, 4)).toISOString();          // meia-noite de hoje em Cuiabá (UTC-4)
  const campos = 'id,codigo,loja,forma,operador_nome,criado_por,subtotal,total,desconto,desconto_motivo,desconto_autorizado_por,pago_em';
  let l: any[] = [];
  try {
    l = await banco('k10_totem_cobrancas?select=' + campos + ',acrescimo,acrescimo_motivo,acrescimo_por&status=eq.pago&canal=eq.balcao&pago_em=gte.' + q(ini) +
      '&or=(desconto.gt.0,acrescimo.gt.0)&order=pago_em.desc&limit=100') || [];
  } catch (e) {
    if (!(e instanceof Falha && e.status === 503)) throw e;
    l = await banco('k10_totem_cobrancas?select=' + campos + '&status=eq.pago&canal=eq.balcao&pago_em=gte.' + q(ini) + '&desconto=gt.0&order=pago_em.desc&limit=100') || [];
  }
  return l.map((c: any) => ({
    id: c.id, codigo: c.codigo, loja: c.loja, forma: c.forma, por: c.operador_nome || c.criado_por, em: c.pago_em, subtotal: c.subtotal ?? c.total, total: c.total,
    desconto: c.desconto || 0, desconto_motivo: c.desconto_motivo || '', desconto_autorizado_por: c.desconto_autorizado_por || null,
    acrescimo: c.acrescimo || 0, acrescimo_motivo: c.acrescimo_motivo || '', acrescimo_por: c.acrescimo_por || null,
  }));
}
async function avisos(p?: Pessoa) {
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const abertas = await banco('k10_totem_cobrancas?select=*&forma=in.(pix,debito,credito,misto)&status=in.(aguardando,cancelando)&criado_em=gte.' + q(new Date(Date.now() - 30 * 60000).toISOString()) + '&order=criado_em.asc&limit=6');
  for (const c of Array.isArray(abertas) ? abertas : []) {
    if (Date.now() - new Date(c.atualizado_em).getTime() > 4000) { try { await conferir(c); } catch (_) { /* tenta depois */ } }
  }
  const semPedido = await banco('k10_totem_cobrancas?select=*&status=eq.pago&pedido_id=is.null&limit=3');
  for (const c of Array.isArray(semPedido) ? semPedido : []) { try { await registrarPago(c); } catch (_) { /* tenta depois */ } }
  const pendentes = await banco('k10_totem_cobrancas?select=*&canal=eq.totem&status=eq.pago&entregue_em=is.null&pago_em=gte.' + q(desde) + '&order=pago_em.asc&limit=30');
  let aReceber = await banco('k10_totem_cobrancas?select=*&canal=eq.totem&forma=eq.dinheiro&status=eq.aguardando&order=criado_em.asc&limit=30');
  aReceber = await Promise.all((aReceber || []).map((c: any) => conferir(c)));
  const recentes = await banco('k10_totem_cobrancas?select=*&canal=eq.totem&criado_em=gte.' + q(desde) + '&order=criado_em.desc&limit=25');
  const caixa = await caixaTotem();
  let alertas: any[] = [];
  if (p && p.papel === 'admin') { try { alertas = await alertasCeo(); } catch (e) { console.error('k10-totem alertas', e instanceof Error ? e.message : e); } }
  return {
    agora: agoraIso(), pendentes: (pendentes || []).map(paraTela), recentes: (recentes || []).map(paraTela),
    a_receber: aReceber.filter((c: any) => c.status === 'aguardando').map(paraTela),
    caixa: caixa ? paraCaixa(caixa, await resumoCaixa(caixa)) : null,
    alertas,
  };
}

/* ---------------- dinheiro no balcão (pedidos do totem) ---------------- */
async function receber(p: Pessoa, b: any) {
  const c = await buscarCobranca(b.id);
  if (c.forma !== 'dinheiro') throw new Falha(400, 'Esta compra não é em dinheiro.');
  if (c.status === 'pago') return { cobranca: paraTela(c) };
  if (c.status !== 'aguardando') throw new Falha(409, 'Esta compra já foi ' + (c.status === 'cancelado' ? 'cancelada' : 'encerrada') + '.');
  if (!(await caixaTotem())) throw new Falha(423, 'Abra o caixa do totem antes de receber.');
  // marca como paga só se ainda estiver aguardando (dois atendentes ao mesmo tempo não duplicam)
  const r = await banco('k10_totem_cobrancas?id=eq.' + q(c.id) + '&status=eq.aguardando', {
    method: 'PATCH', prefer: 'return=representation',
    body: { status: 'pago', pago_em: agoraIso(), recebido_por: p.nome, entregue_em: agoraIso(), entregue_por: p.nome, mensagem: null, atualizado_em: agoraIso() },
  });
  const pago = um(r) || await buscarCobranca(c.id);
  return { cobranca: paraTela(await registrarPago(pago)) };
}
async function cancelarDinheiro(p: Pessoa, b: any) {
  const c = await buscarCobranca(b.id);
  if (c.forma !== 'dinheiro' || c.status !== 'aguardando') throw new Falha(409, 'Só dá para cancelar pedido em dinheiro ainda não pago.');
  return { cobranca: paraTela(await atualizar(c.id, { status: 'cancelado', mensagem: 'Cancelado no balcão por ' + p.nome + '.' })) };
}
async function entregue(p: Pessoa, b: any) {
  const c = await buscarCobranca(b.id);
  if (c.status !== 'pago') throw new Falha(409, 'Esta compra não está paga.');
  if (c.entregue_em) return { cobranca: paraTela(c) };
  return { cobranca: paraTela(await atualizar(c.id, { entregue_em: agoraIso(), entregue_por: p.nome })) };
}

/* ---------------- caixas: o do totem e o de cada funcionário ---------------- */
async function caixaTotem(): Promise<any> {
  return um(await banco('k10_totem_caixas?select=*&tipo=eq.totem&fechado_em=is.null&order=aberto_em.desc&limit=1'));
}
async function caixaBalcao(loja: string, email: string): Promise<any> {
  return um(await banco('k10_totem_caixas?select=*&tipo=eq.balcao&loja=eq.' + q(loja) + '&operador_email=eq.' + q(email) + '&fechado_em=is.null&limit=1'));
}
function centavos(v: unknown, campo: string): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 0 || n > 10000000) throw new Falha(400, campo + ' inválido.');
  return n;
}
async function resumoCaixa(cx: any) {
  const [l, movs] = await Promise.all([
    banco('k10_totem_cobrancas?select=forma,status,total,desconto,extras&caixa_id=eq.' + q(cx.id)),
    banco('k10_fiado_movimentos?select=tipo,valor,forma&tipo=eq.pagamento&caixa_id=eq.' + q(cx.id)).catch(() => []),
  ]);
  const formas: Record<string, { qtd: number; total: number }> = {};
  for (const f of FORMAS_CAIXA) formas[f] = { qtd: 0, total: 0 };
  let vendas = 0, total = 0, canceladas = 0, aReceber = 0, naMaquininha = 0, descontos = 0, divididas = 0, divididasPendentes = 0;
  for (const c of Array.isArray(l) ? l : []) {
    if (c.forma === 'misto') {
      if (c.status === 'pago') {
        for (const x of formasDaVenda(c)) if (formas[x.forma]) { formas[x.forma].qtd++; formas[x.forma].total += x.valor; }
        vendas++; total += c.total; descontos += c.desconto || 0; divididas++;
      } else if (c.status === 'aguardando' || c.status === 'cancelando') divididasPendentes++;
      else canceladas++;
      continue;
    }
    if (c.status === 'pago' && formas[c.forma]) { formas[c.forma].qtd++; formas[c.forma].total += c.total; vendas++; total += c.total; descontos += c.desconto || 0; }
    else if (c.status === 'aguardando' && c.forma === 'dinheiro') aReceber++;
    else if (c.status === 'aguardando' || c.status === 'cancelando') naMaquininha++;
    else canceladas++;
  }
  const fiadoRecebido: Record<string, { qtd: number; total: number }> = {};
  for (const f of ['dinheiro', 'pix', 'debito', 'credito']) fiadoRecebido[f] = { qtd: 0, total: 0 };
  let fiadoRecebidoTotal = 0;
  for (const m of Array.isArray(movs) ? movs : []) {
    const f = fiadoRecebido[m.forma] ? m.forma : 'dinheiro';
    fiadoRecebido[f].qtd++; fiadoRecebido[f].total += m.valor; fiadoRecebidoTotal += m.valor;
  }
  const esperado = (cx.troco_inicial || 0) + formas.dinheiro.total + fiadoRecebido.dinheiro.total;
  return {
    formas, vendas, total, descontos, nao_concluidas: canceladas, a_receber: aReceber, na_maquininha: naMaquininha,
    divididas, divididas_pendentes: divididasPendentes,
    fiado_recebido: fiadoRecebido, fiado_recebido_total: fiadoRecebidoTotal,
    troco_inicial: cx.troco_inicial || 0, esperado_dinheiro: esperado,
  };
}
function paraCaixa(cx: any, resumo: any) {
  return {
    id: cx.id, tipo: cx.tipo || 'totem', loja: cx.loja || 'k10', operador: cx.operador_nome || null, operador_email: cx.operador_email || null,
    aberto_em: cx.aberto_em, aberto_por: cx.aberto_por, troco_inicial: cx.troco_inicial, fechado_em: cx.fechado_em, fechado_por: cx.fechado_por,
    contado: cx.contado, observacao: cx.observacao || '', resumo,
  };
}
/**
 * GAVETA DA LOJA (03/12/2026): no balcão, quem trabalha ao mesmo tempo na mesma loja (ex.: Pia e Flávio na K11)
 * usa a MESMA gaveta de dinheiro. Cada um continua com o próprio caixa (vendas por pessoa), mas o dinheiro soma:
 *  - quem abre com a gaveta já aberta por outra pessoa não lança troco inicial de novo (fica 0);
 *  - quem fecha antes fecha o turno sem contar (gaveta 'pendente': o dinheiro fica na gaveta);
 *  - o último a fechar conta a gaveta inteira e confere contra a soma de todos (gaveta 'contada').
 */
async function gavetaDe(loja: string) {
  const desde = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const [abertos, fechados] = await Promise.all([
    banco('k10_totem_caixas?select=*&tipo=eq.balcao&loja=eq.' + q(loja) + '&fechado_em=is.null&order=aberto_em.asc&limit=20'),
    banco('k10_totem_caixas?select=*&tipo=eq.balcao&loja=eq.' + q(loja) + '&fechado_em=gte.' + q(desde) + '&order=aberto_em.asc&limit=100'),
  ]);
  const pendentes = (Array.isArray(fechados) ? fechados : []).filter((cx: any) => cx.resumo && cx.resumo.gaveta === 'pendente');
  return { abertos: Array.isArray(abertos) ? abertos : [], pendentes };
}
/** como está a gaveta da loja: quem está nela e quanto de dinheiro deve ter (soma de todos) */
async function gavetaInfo(loja: string, meu: any) {
  const { abertos, pendentes } = await gavetaDe(loja);
  const caixas: any[] = [];
  for (const cx of abertos) {
    const r = meu && cx.id === meu.id && meu.resumo_atual ? meu.resumo_atual : await resumoCaixa(cx);
    caixas.push({ id: cx.id, nome: cx.operador_nome || '—', aberto: true, eu: !!meu && cx.id === meu.id, troco_inicial: cx.troco_inicial || 0, dinheiro: r.esperado_dinheiro - (cx.troco_inicial || 0), esperado: r.esperado_dinheiro });
  }
  for (const cx of pendentes) {
    const r = cx.resumo || {};
    caixas.push({ id: cx.id, nome: cx.operador_nome || '—', aberto: false, eu: false, fechado_em: cx.fechado_em, troco_inicial: cx.troco_inicial || 0, dinheiro: (r.esperado_dinheiro || 0) - (cx.troco_inicial || 0), esperado: r.esperado_dinheiro || 0 });
  }
  const outros = caixas.filter((x) => x.aberto && !x.eu).map((x) => x.nome);
  return {
    loja, caixas, outros_abertos: outros, ultimo: outros.length === 0,
    compartilhada: caixas.filter((x) => !x.eu).length > 0,
    esperado: caixas.reduce((a, x) => a + x.esperado, 0),
  };
}
type Alvo = { tipo: 'totem' | 'balcao'; loja: string; email: string | null; nome: string | null };
async function caixaDoAlvo(a: Alvo) { return a.tipo === 'totem' ? await caixaTotem() : await caixaBalcao(a.loja, a.email as string); }
async function abrirCaixa(op: Pessoa, b: any, a: Alvo) {
  const nome = a.tipo === 'totem' ? 'O caixa do totem' : 'O seu caixa da ' + NOME_LOJA[a.loja];
  if (await caixaDoAlvo(a)) throw new Falha(409, nome + ' já está aberto.');
  let troco = centavos(b.troco ?? 0, 'Troco inicial');
  if (a.tipo === 'balcao') {
    // gaveta já aberta por outra pessoa da loja: o troco já está lá dentro (não conta duas vezes)
    const g = await gavetaDe(a.loja);
    if (g.abertos.length || g.pendentes.length) troco = 0;
    // no máximo N funcionários com o caixa aberto ao mesmo tempo na mesma loja (o CEO não conta)
    const cfg = await lerConfig();
    const r = await banco('rpc/k10_caixa_balcao_abrir', {
      method: 'POST',
      body: { p_loja: a.loja, p_email: a.email, p_nome: a.nome, p_aberto_por: op.nome, p_troco: troco, p_max: cfg.opcoes.caixas_por_loja, p_ceo: op.papel === 'admin' },
    });
    if (!r || r.ok !== true) {
      if (r && r.motivo === 'limite') {
        const nomes = (Array.isArray(r.abertos) ? r.abertos : []).map(String);
        throw new Falha(409, `Já tem ${nomes.length} ${nomes.length === 1 ? 'pessoa' : 'pessoas'} com o caixa aberto na ${NOME_LOJA[a.loja]} (${nomes.join(' e ')}). ` +
          `Só ${r.max} ${r.max === 1 ? 'pode trabalhar' : 'podem trabalhar'} no caixa ao mesmo tempo. Peça para alguém fechar o caixa dele.`, { limite_caixas: true, abertos: nomes });
      }
      throw new Falha(409, nome + ' já está aberto.');
    }
    const cx = um(await banco('k10_totem_caixas?select=*&id=eq.' + q(String(r.id))));
    return { caixa: paraCaixa(cx, await resumoCaixa(cx)) };
  }
  let r;
  try {
    r = await banco('k10_totem_caixas', {
      method: 'POST', prefer: 'return=representation',
      body: { tipo: a.tipo, loja: a.loja, operador_email: a.email, operador_nome: a.nome, aberto_por: op.nome, troco_inicial: troco },
    });
  } catch (e) {
    if (e instanceof Falha && e.status === 409) throw new Falha(409, nome + ' já está aberto.');
    throw e;
  }
  const cx = um(r);
  return { caixa: paraCaixa(cx, await resumoCaixa(cx)) };
}
async function fecharCaixa(op: Pessoa, b: any, cx: any) {
  if (!cx) throw new Falha(409, 'Não há caixa aberto.');
  if (cx.tipo === 'balcao') return await fecharCaixaBalcao(op, b, cx);
  const contado = centavos(b.contado, 'Dinheiro contado');
  // confere quem ainda está na maquininha antes de fechar
  const abertas = await banco('k10_totem_cobrancas?select=*&caixa_id=eq.' + q(cx.id) + '&status=in.(aguardando,cancelando)');
  for (const c of Array.isArray(abertas) ? abertas : []) { if (c.forma !== 'dinheiro') { try { await conferir(c); } catch (_) { /* segue */ } } }
  const resumo = await resumoCaixa(cx);
  if (resumo.na_maquininha) throw new Falha(409, 'Tem cliente pagando na maquininha agora. Espere terminar e feche de novo.');
  if (resumo.divididas_pendentes) throw new Falha(409, 'Tem venda dividida esperando o resto do pagamento. Termine ou cancele essa venda antes de fechar o caixa.');
  if (resumo.a_receber) throw new Falha(409, 'Ainda tem ' + resumo.a_receber + ' pedido(s) em dinheiro sem receber. Receba ou cancele antes de fechar.');
  const dif = contado - resumo.esperado_dinheiro;
  const final = { ...resumo, contado, diferenca: dif, conferencia: dif === 0 ? 'bateu' : dif < 0 ? 'faltou' : 'sobrou' };
  const obs = texto(b.obs, 300) || null;
  const r = await banco('k10_totem_caixas?id=eq.' + q(cx.id) + '&fechado_em=is.null', {
    method: 'PATCH', prefer: 'return=representation', body: { fechado_em: agoraIso(), fechado_por: op.nome, contado, resumo: final, observacao: obs },
  });
  const fechado = um(r) || cx;
  return { caixa: paraCaixa(fechado, final) };
}
/** fechar o caixa do balcão com a gaveta da loja (ver gavetaDe) */
async function fecharCaixaBalcao(op: Pessoa, b: any, cx: any) {
  const abertas = await banco('k10_totem_cobrancas?select=*&caixa_id=eq.' + q(cx.id) + '&status=in.(aguardando,cancelando)');
  for (const c of Array.isArray(abertas) ? abertas : []) { if (c.forma !== 'dinheiro') { try { await conferir(c); } catch (_) { /* segue */ } } }
  const resumo = await resumoCaixa(cx);
  if (resumo.na_maquininha) throw new Falha(409, 'Tem cliente pagando na maquininha agora. Espere terminar e feche de novo.');
  if (resumo.divididas_pendentes) throw new Falha(409, 'Tem venda dividida esperando o resto do pagamento. Termine ou cancele essa venda antes de fechar o caixa.');
  if (resumo.a_receber) throw new Falha(409, 'Ainda tem ' + resumo.a_receber + ' pedido(s) em dinheiro sem receber. Receba ou cancele antes de fechar.');
  const obs = texto(b.obs, 300) || null;
  const agora = agoraIso();
  const g = await gavetaDe(cx.loja);
  const outros = g.abertos.filter((x: any) => x.id !== cx.id);
  const fechar = async (final: any, contado: number | null) => {
    const r = await banco('k10_totem_caixas?id=eq.' + q(cx.id) + '&fechado_em=is.null', {
      method: 'PATCH', prefer: 'return=representation', body: { fechado_em: agora, fechado_por: op.nome, contado, resumo: final, observacao: obs },
    });
    return um(r) || cx;
  };
  if (outros.length) {
    // ainda tem gente trabalhando com a mesma gaveta: fecha o turno sem contar (o dinheiro fica na gaveta)
    const nomes = outros.map((x: any) => x.operador_nome || '—');
    const final = { ...resumo, contado: null, diferenca: null, conferencia: 'na_gaveta', gaveta: 'pendente', gaveta_com: nomes };
    return { caixa: paraCaixa(await fechar(final, null), final), gaveta: 'pendente', gaveta_com: nomes };
  }
  // último da gaveta: conta tudo e confere contra a soma de todos que usaram a gaveta
  const contado = centavos(b.contado, 'Dinheiro contado');
  const pend = g.pendentes.filter((x: any) => x.id !== cx.id);
  const caixas = [{ id: cx.id, nome: cx.operador_nome || op.nome, esperado: resumo.esperado_dinheiro }]
    .concat(pend.map((x: any) => ({ id: x.id, nome: x.operador_nome || '—', esperado: (x.resumo && x.resumo.esperado_dinheiro) || 0 })));
  const esperado = caixas.reduce((a2, x) => a2 + x.esperado, 0);
  const dif = contado - esperado;
  const conferencia = dif === 0 ? 'bateu' : dif < 0 ? 'faltou' : 'sobrou';
  const final: any = { ...resumo, contado, diferenca: dif, conferencia };
  if (pend.length) Object.assign(final, { esperado_proprio: resumo.esperado_dinheiro, esperado_dinheiro: esperado, gaveta: 'contada', gaveta_caixas: caixas });
  const fechado = await fechar(final, contado);
  for (const x of pend) {
    await banco('k10_totem_caixas?id=eq.' + q(x.id), {
      method: 'PATCH', prefer: 'return=minimal',
      body: { resumo: { ...(x.resumo || {}), gaveta: 'contada', gaveta_contada_por: op.nome, gaveta_contada_em: agora, gaveta_caixa: cx.id, gaveta_conferencia: conferencia, gaveta_diferenca: dif } },
    }).catch((e) => console.error('k10-totem gaveta', e instanceof Error ? e.message : e));
  }
  return { caixa: paraCaixa(fechado, final), gaveta: pend.length ? 'contada' : null };
}
async function verCaixa(op: Pessoa, a: Alvo) {
  const caixa = await caixaDoAlvo(a);
  let aReceber: any[] = [], pendentes: any[] = [];
  if (a.tipo === 'totem') {
    aReceber = await banco('k10_totem_cobrancas?select=*&canal=eq.totem&forma=eq.dinheiro&status=eq.aguardando&order=criado_em.asc&limit=30') || [];
    aReceber = await Promise.all(aReceber.map((c: any) => conferir(c)));
    const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    pendentes = await banco('k10_totem_cobrancas?select=*&canal=eq.totem&status=eq.pago&entregue_em=is.null&pago_em=gte.' + q(desde) + '&order=pago_em.asc&limit=30') || [];
  }
  let ultimas: any[] = [];
  if (caixa) ultimas = await banco('k10_totem_cobrancas?select=*&caixa_id=eq.' + q(caixa.id) + '&status=eq.pago&order=criado_em.desc&limit=15') || [];
  const resumo = caixa ? await resumoCaixa(caixa) : null;
  let gaveta = null;
  if (a.tipo === 'balcao') { try { gaveta = await gavetaInfo(a.loja, caixa ? { ...caixa, resumo_atual: resumo } : null); } catch (e) { console.error('k10-totem gaveta', e instanceof Error ? e.message : e); } }
  return {
    operador: { nome: op.nome, papel: op.papel },
    tipo: a.tipo, loja: a.loja, gaveta,
    caixa: caixa ? paraCaixa(caixa, resumo) : null,
    a_receber: aReceber.filter((c: any) => c.status === 'aguardando').map(paraTela),
    pendentes: pendentes.map(paraTela),
    ultimas: ultimas.map(paraTela),
  };
}
async function relatorioCaixas(b: any) {
  const { mes, ini, fim } = limitesDoMes(b.mes);
  let filtro = '';
  if (LOJAS.includes(String(b.loja || ''))) filtro += '&loja=eq.' + q(String(b.loja));
  if (b.tipo === 'totem' || b.tipo === 'balcao') filtro += '&tipo=eq.' + q(String(b.tipo));
  const l = await banco('k10_totem_caixas?select=*&aberto_em=gte.' + q(ini) + '&aberto_em=lt.' + q(fim) + filtro + '&order=aberto_em.desc&limit=300');
  const caixas = [];
  for (const cx of Array.isArray(l) ? l : []) caixas.push(paraCaixa(cx, cx.fechado_em && cx.resumo ? cx.resumo : await resumoCaixa(cx)));
  return { mes, caixas };
}
async function vendasDoCaixa(b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Caixa inválido.');
  const l = await banco('k10_totem_cobrancas?select=*&caixa_id=eq.' + q(String(b.id)) + '&order=criado_em.asc&limit=1000');
  return { vendas: (Array.isArray(l) ? l : []).map(paraTela) };
}

/* ---------------- comandas e mesas ---------------- */
async function buscarComanda(id: unknown) {
  if (!uuidOk(id)) throw new Falha(400, 'Comanda inválida.');
  const c = um(await banco('k10_comandas?select=*&id=eq.' + q(String(id))));
  if (!c) throw new Falha(404, 'Comanda não encontrada.');
  return c;
}
function comandaParaTela(c: any, lista?: Produto[]) {
  const porId = new Map((lista || []).map((x) => [x.id, x]));
  const itens = (Array.isArray(c.itens) ? c.itens : []).map((i: any) => {
    const p = porId.get(String(i.id));
    return { id: String(i.id), q: Number(i.q) || 0, nome: p ? p.nome : String(i.id), preco: p ? p.preco : 0, total: p ? p.preco * (Number(i.q) || 0) : 0 };
  });
  return {
    id: c.id, codigo: c.codigo, loja: c.loja, nome: c.nome, status: c.status, versao: c.versao, itens,
    qtd: itens.reduce((a: number, i: any) => a + i.q, 0), total: itens.reduce((a: number, i: any) => a + i.total, 0),
    aberta_por: c.aberta_por, aberta_em: c.aberta_em, atualizado_por: c.atualizado_por, atualizado_em: c.atualizado_em,
  };
}
function nomeComanda(v: unknown) {
  const n = texto(v, 40);
  if (!n) throw new Falha(400, 'Informe a mesa ou o nome do cliente.');
  return n;
}
async function listarComandas(p: Pessoa, b: any) {
  const loja = lojaDa(p, b);
  const [l, lista] = await Promise.all([
    banco('k10_comandas?select=*&loja=eq.' + q(loja) + '&status=eq.aberta&order=aberta_em.asc&limit=200'),
    produtos(await lerConfig(), loja, true),
  ]);
  return { loja, comandas: (Array.isArray(l) ? l : []).map((c: any) => comandaParaTela(c, lista)) };
}
async function abrirComanda(p: Pessoa, b: any) {
  const loja = lojaDa(p, b);
  const nome = nomeComanda(b.nome);
  const ja = um(await banco('k10_comandas?select=*&loja=eq.' + q(loja) + '&status=eq.aberta&nome=ilike.' + q(nome.replace(/[%_*]/g, '')) + '&limit=1'));
  if (ja) return { comanda: comandaParaTela(ja, await produtos(await lerConfig(), loja, true)), ja_aberta: true };
  try {
    const r = await banco('k10_comandas', { method: 'POST', prefer: 'return=representation', body: { loja, nome, itens: [], aberta_por: p.nome, atualizado_por: p.nome } });
    return { comanda: comandaParaTela(um(r), []) };
  } catch (e) {
    if (e instanceof Falha && e.status === 409) throw new Falha(409, 'Já existe uma comanda aberta com o nome ' + nome + '.');
    throw e;
  }
}
async function itensComanda(p: Pessoa, b: any) {
  const c = await buscarComanda(b.id);
  if (!lojasDe(p).includes(c.loja)) throw new Falha(403, 'Esta comanda é de outra loja.');
  const lista = await produtos(await lerConfig(), c.loja, true);
  if (c.status !== 'aberta') throw new Falha(409, 'Esta comanda já foi ' + (c.status === 'fechada' ? 'fechada' : 'cancelada') + '.', { comanda: comandaParaTela(c, lista), comanda_encerrada: true });
  const versao = Math.floor(Number(b.versao));
  if (versao !== c.versao) throw new Falha(409, 'A comanda ' + c.nome + ' foi mudada em outro aparelho. Carreguei a versão nova.', { comanda: comandaParaTela(c, lista), conflito: true });
  const arr = Array.isArray(b.itens) ? b.itens : [];
  if (arr.length > MAX_LINHAS_BALCAO) throw new Falha(400, 'Muitos itens diferentes na comanda.');
  const porId = new Map(lista.map((x) => [x.id, x]));
  const somados = new Map<string, number>();
  for (const it of arr) {
    const id = String(it && it.id || '');
    const n = Math.floor(Number(it && it.q));
    if (!id || !Number.isFinite(n) || n < 0 || n > MAX_QTD_BALCAO) throw new Falha(400, 'Quantidade inválida na comanda.');
    if (!n) continue;
    if (!porId.has(id) && !(c.itens || []).some((x: any) => String(x.id) === id)) throw new Falha(409, 'Produto não encontrado na ' + NOME_LOJA[c.loja] + '.', { indisponivel: id });
    somados.set(id, Math.min(MAX_QTD_BALCAO, (somados.get(id) || 0) + n));
  }
  const itens = [...somados].map(([id, n]) => ({ id, q: n }));
  const r = await banco('k10_comandas?id=eq.' + q(c.id) + '&versao=eq.' + versao + '&status=eq.aberta', {
    method: 'PATCH', prefer: 'return=representation', body: { itens, versao: versao + 1, atualizado_por: p.nome, atualizado_em: agoraIso() },
  });
  const nova = um(r);
  if (!nova) {
    const atual = await buscarComanda(c.id);
    throw new Falha(409, 'A comanda ' + c.nome + ' foi mudada em outro aparelho. Carreguei a versão nova.', { comanda: comandaParaTela(atual, lista), conflito: true });
  }
  return { comanda: comandaParaTela(nova, lista) };
}
async function renomearComanda(p: Pessoa, b: any) {
  const c = await buscarComanda(b.id);
  if (!lojasDe(p).includes(c.loja)) throw new Falha(403, 'Esta comanda é de outra loja.');
  if (c.status !== 'aberta') throw new Falha(409, 'Esta comanda já foi encerrada.');
  const nome = nomeComanda(b.nome);
  try {
    const r = await banco('k10_comandas?id=eq.' + q(c.id), { method: 'PATCH', prefer: 'return=representation', body: { nome, versao: c.versao + 1, atualizado_por: p.nome, atualizado_em: agoraIso() } });
    return { comanda: comandaParaTela(um(r), await produtos(await lerConfig(), c.loja, true)) };
  } catch (e) {
    if (e instanceof Falha && e.status === 409) throw new Falha(409, 'Já existe uma comanda aberta com o nome ' + nome + '.');
    throw e;
  }
}
async function cancelarComanda(p: Pessoa, b: any) {
  const c = await buscarComanda(b.id);
  if (!lojasDe(p).includes(c.loja)) throw new Falha(403, 'Esta comanda é de outra loja.');
  if (c.status !== 'aberta') throw new Falha(409, 'Esta comanda já foi encerrada.');
  const temItens = (c.itens || []).some((i: any) => Number(i.q) > 0);
  let autorizado: string | null = null;
  // comanda com itens só some com a senha do CEO (evita sumir com consumo sem pagar)
  if (temItens) autorizado = (await conferirCeo(p, b.autoriza, 'cancelar uma comanda com itens')).nome;
  const motivo = texto(b.motivo, 200) || null;
  await banco('k10_comandas?id=eq.' + q(c.id) + '&status=eq.aberta', {
    method: 'PATCH', prefer: 'return=minimal',
    body: { status: 'cancelada', motivo: [motivo, autorizado ? 'autorizado por ' + autorizado : null].filter(Boolean).join(' · ') || null, fechada_por: p.nome, fechada_em: agoraIso(), versao: c.versao + 1 },
  });
  return { ok: true };
}

/* ---------------- fiado ---------------- */
function clienteParaTela(c: any) {
  return {
    id: c.id, nome: c.nome, telefone: c.telefone || '', obs: c.obs || '', limite: c.limite || 0, bloqueado: !!c.bloqueado,
    saldo: c.saldo || 0, disponivel: Math.max(0, (c.limite || 0) - (c.saldo || 0)), comprado: c.comprado || 0, pago: c.pago || 0,
    liberado_por: c.liberado_por || null, liberado_em: c.liberado_em || null, criado_por: c.criado_por || null, criado_em: c.criado_em,
    ultimo_movimento: c.ultimo_movimento || null,
    situacao: c.bloqueado ? 'bloqueado' : (c.limite || 0) <= 0 ? 'aguardando' : 'liberado',
    cobrado_em: c.cobrado_em || null, cobrado_por: c.cobrado_por || null,
  };
}
const hojeCuiaba = () => diaCuiaba(new Date());
function somarDias(dia: string, dias: number): string {
  const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10);
}
function somarMeses(dia: string, meses: number): string {
  const [a, m, d] = dia.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate();      // dia 31 vira o último dia do mês
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimo), 12)).toISOString().slice(0, 10);
}
const diaOk = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T12:00:00Z').getTime()) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v;
/** situação das parcelas: os pagamentos recebidos depois do acordo quitam as parcelas na ordem */
function situacaoAcordo(a: any, pagoDepois: number, saldo: number) {
  if (!a) return null;
  const hoje = hojeCuiaba();
  let resta = Math.max(0, pagoDepois);
  const quitado = saldo <= 0;
  const parcelas = (Array.isArray(a.parcelas) ? a.parcelas : []).map((x: any) => {
    const valor = Math.round(Number(x.valor) || 0), pago = quitado ? valor : Math.min(valor, resta);
    resta -= Math.min(valor, resta);
    const st = pago >= valor ? 'paga' : pago > 0 ? 'parcial' : 'aberta';
    return { n: Number(x.n) || 0, valor, pago, falta: valor - pago, vencimento: String(x.vencimento || ''), situacao: st, vencida: st !== 'paga' && String(x.vencimento || '') < hoje };
  });
  const proxima = parcelas.find((x: any) => x.situacao !== 'paga') || null;
  return {
    id: a.id, valor: a.valor, criado_em: a.criado_em, criado_por: a.criado_por || null, obs: a.obs || '', parcelas, total_parcelas: parcelas.length,
    pago: Math.min(a.valor, Math.max(0, pagoDepois)), concluido: !proxima, proxima, vencidas: parcelas.filter((x: any) => x.vencida).length,
  };
}
/** acordos ativos de vários clientes, já com a situação das parcelas */
async function acordosDe(clientes: any[]): Promise<Map<string, any>> {
  const mapa = new Map<string, any>();
  const ids = clientes.map((c) => c.id).filter(uuidOk);
  if (!ids.length) return mapa;
  let acs: any[] = [];
  try { acs = await banco('k10_fiado_acordos?select=*&ativo=eq.true&cliente_id=in.(' + ids.map(q).join(',') + ')') || []; }
  catch (e) { if (e instanceof Falha && e.status === 503) return mapa; throw e; }       // banco ainda sem a tabela de acordos
  if (!acs.length) return mapa;
  const desde = acs.reduce((m: string, a: any) => (a.criado_em < m ? a.criado_em : m), acs[0].criado_em);
  const movs = await banco('k10_fiado_movimentos?select=cliente_id,valor,criado_em&tipo=in.(pagamento,estorno)&criado_em=gte.' + q(desde) +
    '&cliente_id=in.(' + acs.map((a: any) => q(a.cliente_id)).join(',') + ')&limit=5000') || [];
  const porCli = new Map(clientes.map((c) => [c.id, c]));
  for (const a of acs) {
    const pago = movs.filter((m: any) => m.cliente_id === a.cliente_id && m.criado_em >= a.criado_em).reduce((t: number, m: any) => t + (m.valor || 0), 0);
    const c: any = porCli.get(a.cliente_id);
    mapa.set(a.cliente_id, situacaoAcordo(a, pago, c ? c.saldo || 0 : 1));
  }
  return mapa;
}
function resumoAcordo(s: any) {
  if (!s || s.concluido) return null;
  return { total_parcelas: s.total_parcelas, vencidas: s.vencidas, proxima: s.proxima ? { n: s.proxima.n, falta: s.proxima.falta, vencimento: s.proxima.vencimento, vencida: s.proxima.vencida } : null };
}
async function clientesFiado(b: any) {
  const busca = texto(b.busca, 40).replace(/[%_*(),.]/g, ' ').trim();
  let f = '';
  if (busca) {
    const dig = busca.replace(/\D/g, '');
    f = '&or=(' + ['nome.ilike.*' + busca.replace(/\s+/g, '*') + '*'].concat(dig.length >= 3 ? ['telefone.like.*' + dig + '*'] : []).map(q).join(',') + ')';
  }
  const l = await banco('k10_fiado_saldos?select=*' + f + '&order=nome.asc&limit=300');
  const lista = (Array.isArray(l) ? l : []).map(clienteParaTela);
  const acs = await acordosDe(lista.filter((c: any) => c.saldo > 0));
  return { clientes: lista.map((c: any) => ({ ...c, acordo: resumoAcordo(acs.get(c.id)) })) };
}
function telefone(v: unknown) {
  const d = String(v || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (!d) return null;
  if (d.length < 10 || d.length > 11) throw new Falha(400, 'Telefone inválido. Use DDD + número (ex.: 65 99999-0000).');
  return d;
}
async function salvarClienteFiado(p: Pessoa, b: any) {
  const nome = texto(b.nome, 60);
  if (nome.length < 2) throw new Falha(400, 'Informe o nome do cliente.');
  const tel = telefone(b.telefone);
  const obs = texto(b.obs, 200) || null;
  const ceo = p.papel === 'admin';
  const campos: Record<string, unknown> = { nome, telefone: tel, obs, atualizado_em: agoraIso() };
  const temLimite = b.limite !== undefined && b.limite !== null && b.limite !== '';
  if (ceo && temLimite) {
    campos.limite = centavos(b.limite, 'Limite');
    campos.liberado_por = p.nome; campos.liberado_em = agoraIso();
  } else if (temLimite && !b.id) {
    // funcionário: no cadastro de cliente novo libera até o limite das opções (padrão R$ 50,00); maior que isso, só o CEO
    const lim = centavos(b.limite, 'Limite'), max = (await lerConfig()).opcoes.fiado_limite_func;
    if (lim > max) throw new Falha(400, 'Você pode liberar até ' + brl(max) + ' de limite. Limite maior só o CEO libera.');
    if (lim > 0) { campos.limite = lim; campos.liberado_por = p.nome + ' (no cadastro)'; campos.liberado_em = agoraIso(); }
  }
  try {
    if (b.id) {
      if (!uuidOk(b.id)) throw new Falha(400, 'Cliente inválido.');
      await banco('k10_fiado_clientes?id=eq.' + q(String(b.id)), { method: 'PATCH', prefer: 'return=minimal', body: campos });
      return { cliente: clienteParaTela(um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(String(b.id))))) };
    }
    const r = um(await banco('k10_fiado_clientes', { method: 'POST', prefer: 'return=representation', body: { ...campos, criado_por: p.nome } }));
    return { cliente: clienteParaTela(um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(r.id)))), novo: true };
  } catch (e) {
    if (e instanceof Falha && e.status === 409) throw new Falha(409, 'Já existe um cliente do fiado com este telefone.');
    throw e;
  }
}
async function limiteFiado(p: Pessoa, b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Cliente inválido.');
  const campos: Record<string, unknown> = { atualizado_em: agoraIso() };
  if (b.limite !== undefined) { campos.limite = centavos(b.limite, 'Limite'); campos.liberado_por = p.nome; campos.liberado_em = agoraIso(); }
  if (b.bloqueado !== undefined) campos.bloqueado = !!b.bloqueado;
  await banco('k10_fiado_clientes?id=eq.' + q(String(b.id)), { method: 'PATCH', prefer: 'return=minimal', body: campos });
  return { cliente: clienteParaTela(um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(String(b.id))))) };
}
async function extratoFiado(b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Cliente inválido.');
  const [cli, movs] = await Promise.all([
    banco('k10_fiado_saldos?select=*&id=eq.' + q(String(b.id))),
    banco('k10_fiado_movimentos?select=*&cliente_id=eq.' + q(String(b.id)) + '&order=criado_em.desc&limit=300'),
  ]);
  if (!um(cli)) throw new Falha(404, 'Cliente não encontrado.');
  const cliente = clienteParaTela(um(cli));
  const acs = await acordosDe([cliente]);
  const ids = (Array.isArray(movs) ? movs : []).filter((m: any) => m.cobranca_id).map((m: any) => m.cobranca_id);
  const cobs = ids.length ? await banco('k10_totem_cobrancas?select=id,codigo,itens,loja&id=in.(' + ids.map(q).join(',') + ')') : [];
  const porId = new Map((Array.isArray(cobs) ? cobs : []).map((c: any) => [c.id, c]));
  return {
    cliente: { ...cliente, acordo: resumoAcordo(acs.get(cliente.id)) },
    acordo: acs.get(cliente.id) || null,
    movimentos: (Array.isArray(movs) ? movs : []).map((m: any) => {
      const c: any = porId.get(m.cobranca_id);
      return {
        id: m.id, tipo: m.tipo, valor: m.valor, forma: m.forma, loja: m.loja, por: m.por, autorizado_por: m.autorizado_por, obs: m.obs, em: m.criado_em,
        pago_em: m.pago_em || null, senha_conferida: m.senha_conferida === true, codigo: c ? c.codigo : null, itens: c ? c.itens : null,
      };
    }),
  };
}
async function pagarFiado(p: Pessoa, b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Cliente inválido.');
  const valor = centavos(b.valor, 'Valor');
  if (!valor) throw new Falha(400, 'Informe o valor recebido.');
  const forma = String(b.forma || 'dinheiro');
  if (!['dinheiro', 'pix', 'debito', 'credito'].includes(forma)) throw new Falha(400, 'Forma de pagamento inválida.');
  const cli = um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(String(b.id))));
  if (!cli) throw new Falha(404, 'Cliente não encontrado.');
  if (valor > cli.saldo) throw new Falha(400, cli.nome + ' deve ' + brl(cli.saldo) + '. O pagamento não pode ser maior.');
  // data em que o cliente pagou (padrão: hoje), até 60 dias para trás
  const hoje = hojeCuiaba();
  const data = b.data ? String(b.data) : hoje;
  if (!diaOk(data)) throw new Falha(400, 'Data do pagamento inválida.');
  if (data > hoje) throw new Falha(400, 'A data do pagamento não pode ser no futuro.');
  if (data < somarDias(hoje, -PAGAMENTO_DIAS_ATRAS)) throw new Falha(400, 'Data do pagamento muito antiga (até ' + PAGAMENTO_DIAS_ATRAS + ' dias).');
  // não dá baixa só com um clique: quem recebeu confirma com a própria senha
  if (!b.senha) throw new Falha(403, 'Digite a sua senha para confirmar que você recebeu.', { precisa_senha: true });
  await conferirSenha(p.email.split('@')[1], p.email, b.senha).catch((e) => {
    if (e instanceof Falha) throw new Falha(e.status === 400 ? 403 : e.status, e.message === 'Usuário ou senha incorretos.' ? 'Senha incorreta. O pagamento não foi lançado.' : e.message, { precisa_senha: true, senha: false });
    throw e;
  });
  // o recebimento entra no caixa de quem recebeu (o CEO pelo portal pode receber sem caixa)
  let caixaId: string | null = null, loja: string | null = null;
  if (b.loja || p.papel !== 'admin') {
    loja = lojaDa(p, b);
    const cx = await caixaBalcao(loja, p.email);
    if (!cx && p.papel !== 'admin') throw new Falha(423, 'Abra o seu caixa da ' + NOME_LOJA[loja] + ' antes de receber.', { caixa_fechado: true });
    caixaId = cx ? cx.id : null;
  }
  await banco('k10_fiado_movimentos', {
    method: 'POST', prefer: 'return=minimal',
    body: { cliente_id: cli.id, tipo: 'pagamento', valor, forma, loja, caixa_id: caixaId, por: p.nome, obs: texto(b.obs, 200) || null, pago_em: data, senha_conferida: true },
  });
  return { cliente: clienteParaTela(um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(cli.id)))), no_caixa: !!caixaId, pago_em: data };
}

/** combinar o pagamento: 1x numa data ou parcelado (ex.: 2x de R$ 100,00), mensal, quinzenal ou semanal */
async function acordoFiado(p: Pessoa, b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Cliente inválido.');
  const cli = um(await banco('k10_fiado_saldos?select=*&id=eq.' + q(String(b.id))));
  if (!cli) throw new Falha(404, 'Cliente não encontrado.');
  if (cli.saldo <= 0) throw new Falha(400, cli.nome + ' não está devendo.');
  const valor = b.valor !== undefined && b.valor !== null && b.valor !== '' ? centavos(b.valor, 'Valor') : cli.saldo;
  if (!valor) throw new Falha(400, 'Informe o valor combinado.');
  if (valor > cli.saldo) throw new Falha(400, cli.nome + ' deve ' + brl(cli.saldo) + '. O valor combinado não pode ser maior.');
  const n = Math.floor(Number(b.parcelas));
  if (!Number.isFinite(n) || n < 1 || n > MAX_PARCELAS) throw new Falha(400, 'Parcelas: de 1 a ' + MAX_PARCELAS + '.');
  const hoje = hojeCuiaba();
  const primeiro = String(b.primeiro || '');
  if (!diaOk(primeiro)) throw new Falha(400, 'Escolha a data do primeiro pagamento.');
  if (primeiro < hoje) throw new Falha(400, 'A data do primeiro pagamento não pode ser no passado.');
  if (primeiro > somarDias(hoje, 366)) throw new Falha(400, 'Data do primeiro pagamento longe demais.');
  const intervalo = ['mensal', 'quinzenal', 'semanal'].includes(String(b.intervalo)) ? String(b.intervalo) : 'mensal';
  const base = Math.floor(valor / n), sobra = valor - base * n;
  const parcelas = [];
  for (let i = 0; i < n; i++) {
    const venc = intervalo === 'mensal' ? somarMeses(primeiro, i) : somarDias(primeiro, i * (intervalo === 'quinzenal' ? 15 : 7));
    parcelas.push({ n: i + 1, valor: base + (i === n - 1 ? sobra : 0), vencimento: venc });   // os centavos que sobram vão na última
  }
  const agora = agoraIso();
  await banco('k10_fiado_acordos?cliente_id=eq.' + q(cli.id) + '&ativo=eq.true', { method: 'PATCH', prefer: 'return=minimal', body: { ativo: false, encerrado_por: p.nome + ' (novo acordo)', encerrado_em: agora } });
  await banco('k10_fiado_acordos', { method: 'POST', prefer: 'return=minimal', body: { cliente_id: cli.id, valor, parcelas, ativo: true, obs: texto(b.obs, 200) || null, criado_por: p.nome } });
  return await extratoFiado({ id: cli.id });
}
async function cancelarAcordo(p: Pessoa, b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Cliente inválido.');
  await banco('k10_fiado_acordos?cliente_id=eq.' + q(String(b.id)) + '&ativo=eq.true', { method: 'PATCH', prefer: 'return=minimal', body: { ativo: false, encerrado_por: p.nome, encerrado_em: agoraIso() } });
  return await extratoFiado({ id: b.id });
}
/** cobrança mandada pelo WhatsApp: guarda quando e quem (o texto é montado no aparelho) */
async function cobradoFiado(p: Pessoa, b: any) {
  if (!uuidOk(b.id)) throw new Falha(400, 'Cliente inválido.');
  await banco('k10_fiado_clientes?id=eq.' + q(String(b.id)), { method: 'PATCH', prefer: 'return=minimal', body: { cobrado_em: agoraIso(), cobrado_por: p.nome } });
  return { ok: true };
}

/* ---------------- busca por foto (Gemini) ---------------- */
function textoGemini(j: any): string {
  const c = j && Array.isArray(j.candidates) ? j.candidates[0] : null;
  const partes = c && c.content && Array.isArray(c.content.parts) ? c.content.parts : [];
  return partes.map((x: any) => (x && typeof x.text === 'string' && !x.thought ? x.text : '')).join('').trim();
}
function lerJson(t: string): any {
  const limpo = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(limpo); } catch (_) { /* tenta achar o objeto */ }
  const i = limpo.indexOf('{'), f = limpo.lastIndexOf('}');
  if (i >= 0 && f > i) { try { return JSON.parse(limpo.slice(i, f + 1)); } catch (_) { /* segue */ } }
  return null;
}
async function reconhecerFoto(p: Pessoa, b: any) {
  if (!GEMINI_KEY) throw new Falha(503, 'A busca por foto ainda não está ligada: falta a chave do Gemini (GEMINI_API_KEY) nos Secrets do Supabase.', { sem_chave: true });
  const loja = lojaDa(p, b);
  const tipo = ['image/jpeg', 'image/png', 'image/webp'].includes(String(b.tipo)) ? String(b.tipo) : 'image/jpeg';
  const img = String(b.imagem || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  if (img.length < 1000) throw new Falha(400, 'A foto não chegou. Tire de novo.');
  if (img.length > MAX_FOTO) throw new Falha(413, 'Foto grande demais. Tire de novo, um pouco mais de longe.');
  if (!/^[A-Za-z0-9+/=]+$/.test(img)) throw new Falha(400, 'Foto inválida.');
  const lista = await produtos(await lerConfig(), loja, true);
  if (!lista.length) throw new Falha(409, 'Nenhum produto na ' + NOME_LOJA[loja] + '.');
  const catalogo = lista.map((x) => [x.id, x.nome, x.marca, x.descricao, x.categoria].map((v) => String(v || '').replace(/[|\n]/g, ' ').trim()).join(' | ')).join('\n');
  const pedido = 'Você é o caixa da ' + NOME_LOJA[loja] + ' (distribuidora de bebidas e conveniência em Cuiabá). A foto mostra os produtos que o cliente quer comprar, em cima do balcão ou na mão.\n' +
    'Identifique cada produto da foto usando SOMENTE a lista abaixo e conte quantas unidades de cada um.\n' +
    'Regras:\n' +
    '- Conte cada lata, garrafa ou unidade separada. Unidades iguais lado a lado ou empilhadas: conte todas.\n' +
    '- Pack ou fardo fechado: use o produto de pack/caixinha da lista se existir; se não existir, conte as unidades de dentro.\n' +
    '- Diferencie marca, sabor e tamanho (lata 269 ml, 350 ml, 473 ml, long neck, 600 ml, litrão, 1 L, 2 L) pelo rótulo e pelo formato. Na dúvida entre tamanhos, escolha o mais comum e marque certeza "baixa".\n' +
    '- Não invente: produto que não está na lista vai em "nao_reconhecidos" com uma descrição curta (ex.: "lata de Brahma Duplo Malte 350 ml").\n' +
    '- Ignore pessoas, mãos, o balcão, sacolas, geladeiras ao fundo e produtos que claramente não estão sendo comprados.\n' +
    'Lista (id | nome | marca | detalhe | categoria):\n' + catalogo;
  const ids = lista.map((x) => x.id);
  const esquema = {
    type: 'OBJECT',
    properties: {
      itens: { type: 'ARRAY', items: { type: 'OBJECT', properties: { id: { type: 'STRING', enum: ids }, q: { type: 'INTEGER' }, certeza: { type: 'STRING', enum: ['alta', 'media', 'baixa'] } }, required: ['id', 'q'] } },
      nao_reconhecidos: { type: 'ARRAY', items: { type: 'STRING' } },
    },
    required: ['itens'],
  };
  const conteudo = [{ role: 'user', parts: [{ inlineData: { mimeType: tipo, data: img } }, { text: pedido }] }];
  let ultimoErro = '';
  for (const modelo of GEMINI_MODELOS) {
    // tenta com o formato de resposta travado; se o modelo não aceitar alguma opção, tenta mais simples
    const variantes: any[] = [
      { responseMimeType: 'application/json', responseSchema: esquema, ...(/^gemini-3/.test(modelo) ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) },
      { responseMimeType: 'application/json', responseSchema: esquema },
      { responseMimeType: 'application/json' },
    ];
    for (const generationConfig of variantes) {
      let r: Response;
      try {
        r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
          body: JSON.stringify({ contents: conteudo, generationConfig }), signal: AbortSignal.timeout(45000),
        });
      } catch (_) { throw new Falha(504, 'O Gemini não respondeu. Tente de novo.'); }
      const j = await r.json().catch(() => null);
      const msg = String((j && j.error && (j.error.message || j.error.status)) || r.status);
      if (r.status === 404) { ultimoErro = msg; break; }                                   // modelo não existe: próximo modelo
      if (r.status === 400 && /api key|API_KEY/i.test(msg)) throw new Falha(503, 'O Google recusou a chave do Gemini. Confira a GEMINI_API_KEY nos Secrets do Supabase.');
      if (r.status === 400) { ultimoErro = msg; continue; }                                 // opção não aceita: formato mais simples
      if (r.status === 401 || r.status === 403) throw new Falha(503, 'O Google recusou a chave do Gemini (' + msg.slice(0, 120) + '). Confira a GEMINI_API_KEY nos Secrets do Supabase.');
      if (r.status === 429) throw new Falha(429, 'O limite do Gemini acabou por agora (plano grátis). Espere um minuto ou busque pelo nome.');
      if (!r.ok) throw new Falha(502, 'O Gemini deu erro (' + msg.slice(0, 120) + '). Tente de novo.');
      const fb = j && j.promptFeedback && j.promptFeedback.blockReason;
      if (fb) throw new Falha(422, 'O Gemini não aceitou esta foto. Tire outra, só dos produtos.');
      const dados = lerJson(textoGemini(j));
      if (!dados || !Array.isArray(dados.itens)) { ultimoErro = 'resposta fora do formato'; continue; }
      const porId = new Map(lista.map((x) => [x.id, x]));
      const somados = new Map<string, { q: number; certeza: string }>();
      for (const it of dados.itens) {
        const id = String(it && it.id || ''), n = Math.floor(Number(it && it.q));
        if (!porId.has(id) || !Number.isFinite(n) || n < 1) continue;
        const atual = somados.get(id);
        const cert = ['alta', 'media', 'baixa'].includes(String(it.certeza)) ? String(it.certeza) : 'media';
        somados.set(id, { q: Math.min(MAX_QTD_BALCAO, (atual ? atual.q : 0) + n), certeza: atual && atual.certeza === 'baixa' ? 'baixa' : cert });
      }
      const uso = j && j.usageMetadata ? Number(j.usageMetadata.totalTokenCount) || 0 : 0;
      console.log('k10-totem foto', modelo, 'tokens', uso, 'itens', somados.size, 'por', p.login);
      return {
        loja, modelo,
        itens: [...somados].map(([id, v]) => { const x = porId.get(id) as Produto; return { id, q: v.q, certeza: v.certeza, nome: x.nome, preco: x.preco }; }),
        nao_reconhecidos: (Array.isArray(dados.nao_reconhecidos) ? dados.nao_reconhecidos : []).map((x: unknown) => texto(x, 80)).filter(Boolean).slice(0, 10),
      };
    }
  }
  throw new Falha(502, 'Não consegui usar o Gemini (' + ultimoErro.slice(0, 160) + '). Confira o modelo em GEMINI_MODEL ou tente de novo.');
}

/* ---------------- painel do CEO ---------------- */
function vazioLoja() {
  const formas: Record<string, { qtd: number; total: number }> = {};
  for (const f of FORMAS_CAIXA) formas[f] = { qtd: 0, total: 0 };
  return { vendas: 0, total: 0, subtotal: 0, descontos: 0, qtd_descontos: 0, acrescimos: 0, qtd_acrescimos: 0, fiado_vendido: 0, fiado_recebido: 0, totem: 0, balcao: 0, formas, ticket: 0 };
}
function somar(alvo: any, c: any) {
  alvo.vendas++; alvo.total += c.total; alvo.subtotal += c.subtotal ?? c.total; alvo.descontos += c.desconto || 0;
  if (c.desconto) alvo.qtd_descontos++;
  alvo.acrescimos += c.acrescimo || 0; if (c.acrescimo) alvo.qtd_acrescimos++;
  for (const x of formasDaVenda(c)) {
    if (x.forma === 'fiado') alvo.fiado_vendido += x.valor;
    if (alvo.formas[x.forma]) { alvo.formas[x.forma].qtd++; alvo.formas[x.forma].total += x.valor; }
  }
  if (c.canal === 'balcao') alvo.balcao += c.total; else alvo.totem += c.total;
}
async function painel(b: any) {
  const { mes, ini, fim } = limitesDoMes(b.mes);
  const camposCob = 'id,codigo,loja,canal,forma,total,subtotal,desconto,desconto_motivo,desconto_autorizado_por,operador_nome,operador_email,criado_por,pago_em,criado_em,extras';
  const filtroCob = '&status=eq.pago&pago_em=gte.' + q(ini) + '&pago_em=lt.' + q(fim) + '&order=pago_em.desc&limit=20000';
  const [cobs, movs, abertos, saldos, comandas] = await Promise.all([
    banco('k10_totem_cobrancas?select=' + camposCob + ',acrescimo,acrescimo_motivo,acrescimo_por' + filtroCob)
      .catch((e) => { if (e instanceof Falha && e.status === 503) return banco('k10_totem_cobrancas?select=' + camposCob + filtroCob); throw e; }),
    banco('k10_fiado_movimentos?select=tipo,valor,forma,loja,por,criado_em&tipo=eq.pagamento&criado_em=gte.' + q(ini) + '&criado_em=lt.' + q(fim) + '&limit=20000'),
    banco('k10_totem_caixas?select=*&fechado_em=is.null&order=aberto_em.asc&limit=100'),
    banco('k10_fiado_saldos?select=*&limit=2000'),
    banco('k10_comandas?select=id,loja,nome,itens,aberta_em,aberta_por&status=eq.aberta&limit=500'),
  ]);
  const hoje = diaCuiaba(new Date());
  const lojas: Record<string, any> = { k10: vazioLoja(), k11: vazioLoja() };
  const lojasHoje: Record<string, any> = { k10: vazioLoja(), k11: vazioLoja() };
  const porDia: Record<string, Record<string, number>> = {};
  const pessoas: Record<string, any> = {};
  const descontos: any[] = [];
  const acrescimos: any[] = [];
  for (const c of Array.isArray(cobs) ? cobs : []) {
    const loja = c.loja === 'k11' ? 'k11' : 'k10';
    somar(lojas[loja], c);
    const dia = diaCuiaba(c.pago_em || c.criado_em);
    if (dia === hoje) somar(lojasHoje[loja], c);
    porDia[dia] = porDia[dia] || { k10: 0, k11: 0 };
    porDia[dia][loja] += c.total;
    const quem = c.canal === 'balcao' ? (c.operador_nome || c.criado_por || '—') : 'Totem (autoatendimento)';
    const k = loja + '|' + quem;
    pessoas[k] = pessoas[k] || { nome: quem, loja, canal: c.canal || 'totem', vendas: 0, total: 0, descontos: 0, acrescimos: 0, fiado: 0 };
    pessoas[k].vendas++; pessoas[k].total += c.total; pessoas[k].descontos += c.desconto || 0; pessoas[k].acrescimos += c.acrescimo || 0; pessoas[k].fiado += formasDaVenda(c).filter((x) => x.forma === 'fiado').reduce((a, x) => a + x.valor, 0);
    if (c.acrescimo) acrescimos.push({ codigo: c.codigo, loja, em: c.pago_em, por: c.acrescimo_por || c.operador_nome || c.criado_por, subtotal: c.subtotal ?? c.total, acrescimo: c.acrescimo, total: c.total, forma: c.forma, motivo: c.acrescimo_motivo || '' });
    if (c.desconto) descontos.push({ codigo: c.codigo, loja, em: c.pago_em, por: c.operador_nome || c.criado_por, subtotal: c.subtotal ?? (c.total + c.desconto), desconto: c.desconto, total: c.total, motivo: c.desconto_motivo || '', autorizado_por: c.desconto_autorizado_por || null });
  }
  for (const m of Array.isArray(movs) ? movs : []) {
    const loja = m.loja === 'k11' ? 'k11' : 'k10';
    lojas[loja].fiado_recebido += m.valor;
    if (diaCuiaba(m.criado_em) === hoje) lojasHoje[loja].fiado_recebido += m.valor;
  }
  for (const o of [lojas, lojasHoje]) for (const l of LOJAS) o[l].ticket = o[l].vendas ? Math.round(o[l].total / o[l].vendas) : 0;
  const caixasAbertos = [];
  for (const cx of Array.isArray(abertos) ? abertos : []) caixasAbertos.push(paraCaixa(cx, await resumoCaixa(cx)));
  const cl = (Array.isArray(saldos) ? saldos : []).map(clienteParaTela);
  const fiado = {
    clientes: cl.length,
    em_aberto: cl.reduce((a: number, c: any) => a + Math.max(0, c.saldo), 0),
    devendo: cl.filter((c: any) => c.saldo > 0).length,
    acima_do_limite: cl.filter((c: any) => c.saldo > c.limite).length,
    aguardando: cl.filter((c: any) => c.situacao === 'aguardando').length,
    maiores: cl.filter((c: any) => c.saldo > 0).sort((a: any, b2: any) => b2.saldo - a.saldo).slice(0, 8),
  };
  const comandasAbertas = (Array.isArray(comandas) ? comandas : []).map((c: any) => ({ id: c.id, loja: c.loja, nome: c.nome, aberta_em: c.aberta_em, aberta_por: c.aberta_por, itens: (c.itens || []).reduce((a: number, i: any) => a + (Number(i.q) || 0), 0) }));
  return {
    mes, hoje, lojas, hoje_lojas: lojasHoje,
    dias: Object.keys(porDia).sort().map((d) => ({ dia: d, k10: porDia[d].k10, k11: porDia[d].k11 })),
    pessoas: Object.values(pessoas).sort((a: any, b2: any) => b2.total - a.total),
    descontos: descontos.slice(0, 200), acrescimos: acrescimos.slice(0, 200), caixas_abertos: caixasAbertos, fiado, comandas: comandasAbertas,
  };
}

/* ---------------- CEO: funcionários ---------------- */
function cabAdmin(): Record<string, string> {
  const h: Record<string, string> = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SB_KEY;
  return h;
}
async function idDoUsuario(email: string): Promise<string | null> {
  for (let pagina = 1; pagina <= 10; pagina++) {
    const r = await fetch(SB_URL + '/auth/v1/admin/users?page=' + pagina + '&per_page=200', { headers: cabAdmin() });
    if (!r.ok) return null;
    const j = await r.json().catch(() => ({}));
    const l = Array.isArray(j.users) ? j.users : Array.isArray(j) ? j : [];
    const u = l.find((x: any) => String(x.email || '').toLowerCase() === email);
    if (u) return String(u.id);
    if (l.length < 200) return null;
  }
  return null;
}
/** cria o login (ou troca a senha de quem já existe) */
async function garantirLogin(email: string, senha: string): Promise<'criada' | 'senha_trocada'> {
  const r = await fetch(SB_URL + '/auth/v1/admin/users', { method: 'POST', headers: cabAdmin(), body: JSON.stringify({ email, password: senha, email_confirm: true }) });
  if (r.ok) return 'criada';
  const j = await r.json().catch(() => ({}));
  const msg = String(j?.msg || j?.message || j?.error_description || r.status);
  if (!/already|registered|exists/i.test(msg)) throw new Falha(400, 'Não consegui criar o login: ' + msg);
  const id = await idDoUsuario(email);
  if (!id) throw new Falha(400, 'O login já existe, mas não consegui trocar a senha. Troque no Supabase (Authentication › Users).');
  const t = await fetch(SB_URL + '/auth/v1/admin/users/' + id, { method: 'PUT', headers: cabAdmin(), body: JSON.stringify({ password: senha }) });
  if (!t.ok) throw new Falha(400, 'Não consegui trocar a senha deste login.');
  return 'senha_trocada';
}
async function listarEquipe() {
  const l = await banco('k10_equipe?select=email,login,nome,papel,ativo,loja,senha_provisoria&order=nome.asc')
    .catch((e) => { if (e instanceof Falha && e.status === 503) return banco('k10_equipe?select=email,login,nome,papel,ativo,loja&order=nome.asc'); throw e; });
  return { equipe: (Array.isArray(l) ? l : []).map((e: any) => ({ ...e, loja: lojaPadrao(String(e.papel || ''), e.loja) })) };
}
async function salvarFuncionario(p: Pessoa, b: any) {
  const login = String(b.login || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw new Falha(400, 'Usuário inválido (3 a 30 letras minúsculas, números, ponto ou traço).');
  const nome = texto(b.nome, 60) || login;
  const loja = String(b.loja || '');
  if (!['k10', 'k11', 'ambas'].includes(loja)) throw new Falha(400, 'Escolha a loja: K10, K11 ou as duas.');
  const email = login + '@' + (p.email.split('@')[1] || 'k10delivery.app');
  if (email === p.email) throw new Falha(400, 'Esse é o seu próprio acesso de CEO.');
  const senha = typeof b.senha === 'string' ? b.senha : '';
  const ja = um(await banco('k10_equipe?select=email,papel&email=eq.' + q(email)));
  if (ja && ja.papel === 'admin') throw new Falha(400, 'Esse usuário é CEO.');
  if (ja && ja.papel === 'totem') throw new Falha(400, 'Esse usuário é o login do tablet do totem. Use outro nome de usuário.');
  if (!ja && !senha) throw new Falha(400, 'Crie uma senha para o funcionário (mínimo 8 caracteres).');
  let conta = 'existente';
  if (senha) {
    if (senha.length < 8 || senha.length > 72) throw new Falha(400, 'A senha precisa ter de 8 a 72 caracteres.');
    conta = await garantirLogin(email, senha);
  }
  // senha criada ou trocada pelo CEO é provisória: no primeiro acesso o funcionário escolhe uma senha dele
  const prov = senha ? { senha_provisoria: true } : {};
  if (ja) {
    // motorista e gerente continuam com o papel deles; só muda a loja e o nome
    await banco('k10_equipe?email=eq.' + q(email), { method: 'PATCH', prefer: 'return=minimal', body: { login, nome, loja, ativo: true, ...prov } });
  } else {
    await banco('k10_equipe', { method: 'POST', prefer: 'return=minimal', body: { email, login, nome, papel: 'caixa', loja, ativo: true, ...prov } });
  }
  return { ok: true, login, conta, provisoria: !!senha };
}

/** o próprio funcionário troca a senha (confere a senha atual; a nova não pode ser fraca) */
function senhaFraca(senha: string, login: string): string | null {
  const s = senha.toLowerCase();
  if (senha.length < 8) return 'A senha nova precisa ter pelo menos 8 caracteres.';
  if (senha.length > 72) return 'Senha longa demais (até 72 caracteres).';
  if (SENHAS_FRACAS.includes(s) || /^(.)\1+$/.test(s)) return 'Essa senha é fácil de adivinhar. Escolha outra.';
  const seq = '01234567890123456789', seqL = 'abcdefghijklmnopqrstuvwxyz';
  if (seq.includes(s) || seq.split('').reverse().join('').includes(s) || seqL.includes(s)) return 'Não use números ou letras em sequência. Escolha outra.';
  if (login && s.includes(login.toLowerCase())) return 'A senha não pode ter o seu usuário.';
  if (/^(k10|k11)/.test(s) && s.length < 10) return 'Essa senha é fácil de adivinhar. Escolha outra.';
  return null;
}
async function minhaSenha(p: Pessoa, b: any) {
  if (p.papel === 'totem') throw new Falha(403, 'A senha do tablet do totem é trocada pelo CEO no portal.');
  const nova = typeof b.nova === 'string' ? b.nova : '';
  if (!b.atual) throw new Falha(400, 'Digite a sua senha atual.', { campo: 'atual' });
  const fraca = senhaFraca(nova, p.login);
  if (fraca) throw new Falha(400, fraca, { campo: 'nova' });
  if (nova === b.atual) throw new Falha(400, 'A senha nova precisa ser diferente da atual.', { campo: 'nova' });
  await conferirSenha(p.email.split('@')[1], p.email, b.atual).catch((e) => {
    if (e instanceof Falha) throw new Falha(e.status === 400 ? 403 : e.status, e.message === 'Usuário ou senha incorretos.' ? 'A senha atual está errada.' : e.message, { campo: 'atual' });
    throw e;
  });
  const id = p.id || await idDoUsuario(p.email);
  if (!id) throw new Falha(500, 'Não encontrei o seu login para trocar a senha. Peça ao CEO.');
  const r = await fetch(SB_URL + '/auth/v1/admin/users/' + encodeURIComponent(id), { method: 'PUT', headers: cabAdmin(), body: JSON.stringify({ password: nova }) });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const msg = String(j?.msg || j?.message || j?.error_description || r.status);
    throw new Falha(400, /weak|pwned|leaked|characters/i.test(msg) ? 'O sistema recusou essa senha por ser fraca. Escolha outra (misture letras e números).' : 'Não consegui trocar a senha: ' + msg);
  }
  await banco('k10_equipe?email=eq.' + q(p.email), { method: 'PATCH', prefer: 'return=minimal', body: { senha_provisoria: false } }).catch(() => null);
  return { ok: true };
}
async function ativarFuncionario(p: Pessoa, b: any) {
  const email = String(b.email || '').trim().toLowerCase();
  if (!email || email === p.email) throw new Falha(400, 'Funcionário inválido.');
  const ja = um(await banco('k10_equipe?select=email,papel&email=eq.' + q(email)));
  if (!ja) throw new Falha(404, 'Funcionário não encontrado.');
  if (ja.papel === 'admin') throw new Falha(400, 'Não dá para desativar um CEO por aqui.');
  await banco('k10_equipe?email=eq.' + q(email), { method: 'PATCH', prefer: 'return=minimal', body: { ativo: !!b.ativo } });
  return { ok: true };
}

/* ---------------- CEO: maquininha, opções e login do tablet ---------------- */
async function terminais(b: any = {}) {
  const loja = lojaMp(b.loja);
  const { http, j, rede } = await mp('GET', '/terminals/v1/list?limit=50', undefined, {}, loja);
  if (rede) throw new Falha(504, 'O Mercado Pago não respondeu. Tente de novo.');
  if (http < 200 || http >= 300) throw new Falha(502, explicarErroMp(http, j));
  const lista = (j && j.data && Array.isArray(j.data.terminals) ? j.data.terminals : Array.isArray(j?.terminals) ? j.terminals : [])
    .map((t: any) => ({ id: String(t.id || ''), modo: String(t.operating_mode || ''), loja: t.store_id || null, caixa: t.pos_id || null, caixa_ext: t.external_pos_id || null }))
    .filter((t: any) => t.id);
  return { terminais: lista, conta: contaDa(loja), loja };
}

async function modoPdv(b: any, modo: 'PDV' | 'STANDALONE' = 'PDV') {
  const id = String(b.terminal_id || '').trim();
  if (!/^[A-Za-z0-9_\-]{6,80}$/.test(id)) throw new Falha(400, 'Maquininha inválida.');
  const { http, j, rede } = await mp('PATCH', '/terminals/v1/setup', { terminals: [{ id, operating_mode: modo }] }, {}, lojaMp(b.loja));
  if (rede) throw new Falha(504, 'O Mercado Pago não respondeu. Tente de novo.');
  if (http < 200 || http >= 300) throw new Falha(502, explicarErroMp(http, j));
  return {
    ok: true,
    aviso: modo === 'PDV' ? 'Pronto. Agora reinicie a maquininha (desligue e ligue) para ela entrar no modo PDV.'
      : 'Pronto. Reinicie a maquininha para ela voltar ao modo normal (digitar o valor nela). O autoatendimento não cobra mais nela.',
  };
}

async function configurar(p: Pessoa, b: any) {
  const atual = await lerConfig();
  const campos: Record<string, unknown> = { atualizado_em: agoraIso(), atualizado_por: p.nome };
  const o: any = Object.assign({}, atual.opcoes);
  if (b.terminal_id !== undefined) {
    const id = String(b.terminal_id || '').trim();
    if (id && !/^[A-Za-z0-9_\-]{6,80}$/.test(id)) throw new Falha(400, 'Maquininha inválida.');
    const loja = lojaMp(b.loja), outra = maqDa(atual, loja === 'k11' ? 'k10' : 'k11');
    if (id && outra.id === id) throw new Falha(409, 'Essa maquininha já está escolhida para a ' + (loja === 'k11' ? 'K10' : 'K11') + '. Cada loja usa a sua.');
    const nome = texto(b.terminal_nome, 60) || null;
    if (loja === 'k11') { o.k11_terminal_id = id || null; o.k11_terminal_nome = id ? nome : null; campos.opcoes = o; }
    else { campos.terminal_id = id || null; campos.terminal_nome = id ? nome : null; }
  }
  if (b.opcoes && typeof b.opcoes === 'object') {
    if ('mostrar_todos' in b.opcoes) o.mostrar_todos = !!b.opcoes.mostrar_todos;
    if ('mostrar_sem_estoque' in b.opcoes) o.mostrar_sem_estoque = !!b.opcoes.mostrar_sem_estoque;
    if ('imprimir_itens' in b.opcoes) o.imprimir_itens = !!b.opcoes.imprimir_itens;
    if ('inatividade_s' in b.opcoes) o.inatividade_s = Math.min(Math.max(Math.round(Number(b.opcoes.inatividade_s) || 60), 20), 600);
    if ('desconto_max_pct' in b.opcoes) {
      const pct = Number(b.opcoes.desconto_max_pct);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw new Falha(400, 'Desconto máximo inválido (0 a 100%).');
      o.desconto_max_pct = Math.round(pct * 10) / 10;
    }
    if (Array.isArray(b.opcoes.ocultar)) o.ocultar = b.opcoes.ocultar.map(String).filter((x: string) => /^[a-z0-9._-]{1,60}$/i.test(x)).slice(0, 200);
    if ('caixas_por_loja' in b.opcoes) {
      const n = Math.round(Number(b.opcoes.caixas_por_loja));
      if (!Number.isFinite(n) || n < 1 || n > 10) throw new Falha(400, 'Caixas abertos por loja: de 1 a 10.');
      o.caixas_por_loja = n;
    }
    if ('fiado_limite_func' in b.opcoes) o.fiado_limite_func = centavos(b.opcoes.fiado_limite_func, 'Limite do fiado do funcionário');
    if ('pix_tipo' in b.opcoes) o.pix_tipo = texto(b.opcoes.pix_tipo, 20) || 'CPF';
    if ('pix_chave' in b.opcoes) o.pix_chave = texto(b.opcoes.pix_chave, 80);
    if ('pix_nome' in b.opcoes) o.pix_nome = texto(b.opcoes.pix_nome, 60);
    campos.opcoes = o;
  }
  await banco('k10_totem_config?id=eq.1', { method: 'PATCH', prefer: 'return=minimal', body: campos });
  const cfg = await lerConfig();
  return { config: cfg, conta: CONTA_MP, maquininhas: maquininhas(cfg) };
}

async function liberarTotem(p: Pessoa, b: any) {
  const login = String(b.login || '').trim().toLowerCase();
  const nome = texto(b.nome || 'Totem K10', 60);
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw new Falha(400, 'Usuário inválido (3 a 30 letras minúsculas, números, ponto ou traço).');
  const dominio = p.email.split('@')[1] || 'k10delivery.app';
  const email = login + '@' + dominio;
  if (email === p.email) throw new Falha(400, 'Você não pode transformar o seu próprio acesso em totem.');
  let conta = 'existente';
  const senha = typeof b.senha === 'string' ? b.senha : '';
  if (senha) {
    if (senha.length < 10 || senha.length > 72) throw new Falha(400, 'A senha do totem precisa ter de 10 a 72 caracteres.');
    const r = await fetch(SB_URL + '/auth/v1/admin/users', { method: 'POST', headers: cabAdmin(), body: JSON.stringify({ email, password: senha, email_confirm: true }) });
    if (r.ok) conta = 'criada';
    else {
      const j = await r.json().catch(() => ({}));
      const msg = String(j?.msg || j?.message || j?.error_description || r.status);
      if (!/already|registered|exists/i.test(msg)) throw new Falha(400, 'Não consegui criar o login do totem: ' + msg);
    }
  }
  const ja = um(await banco('k10_equipe?select=email,papel&email=eq.' + q(email)));
  if (ja) {
    if (ja.papel === 'admin') throw new Falha(400, 'Esse usuário é CEO. Use outro usuário para o totem.');
    await banco('k10_equipe?email=eq.' + q(email), { method: 'PATCH', prefer: 'return=minimal', body: { login, nome, papel: 'totem', ativo: true, loja: 'k10' } });
  } else {
    await banco('k10_equipe', { method: 'POST', prefer: 'return=minimal', body: { email, login, nome, papel: 'totem', ativo: true, loja: 'k10' } });
  }
  return { ok: true, login, conta };
}

/* ---------------- entrada ---------------- */
async function tratar(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabecalhos(req) });
  if (req.method !== 'POST') return responder(req, 405, { erro: 'Use POST.' });
  try {
    // só a busca por foto manda corpo grande (a foto); o resto é pequeno
    if (Number(req.headers.get('content-length') || 0) > MAX_FOTO + 4096) throw new Falha(413, 'Pedido grande demais.');
    const bruto = await req.text();
    if (bruto.length > MAX_FOTO + 4096) throw new Falha(413, 'Pedido grande demais.');
    let b: any = {};
    try { b = bruto ? JSON.parse(bruto) : {}; } catch (_) { b = {}; }
    if (!b || typeof b !== 'object') b = {};
    const acao = String(b?.acao || '');
    if (acao !== 'foto' && bruto.length > 65536) throw new Falha(413, 'Pedido grande demais.');
    const p = await quemChama(req);
    const equipe = p.papel === 'admin' || p.papel === 'driver';
    const operador = ehOperador(p);
    const podeTela = p.papel === 'totem' || operador;
    const ok = (corpo: unknown) => responder(req, 200, corpo);

    if (acao === 'papel') {
      if (!podeTela && p.papel !== 'admin') throw new Falha(403, 'Este usuário não tem acesso ao autoatendimento.');
      const cfg = await lerConfig();
      return ok({
        papel: p.papel, nome: p.nome, login: p.login, loja: p.loja, lojas: lojasDe(p), modo: p.papel === 'totem' ? 'totem' : 'balcao', desconto_max_pct: cfg.opcoes.desconto_max_pct,
        trocar_senha: p.papel !== 'totem' && p.papel !== 'admin' && !!p.senha_provisoria,
      });
    }
    if (acao === 'misto_parte' || acao === 'misto_cancelar') {
      if (p.papel === 'totem' || !operador) throw new Falha(403, 'Somente os funcionários do balcão.');
      return ok(acao === 'misto_parte' ? await receberResto(p, b) : await cancelarMisto(p, b));
    }
    if (['inicio', 'cobrar', 'situacao', 'desistir'].includes(acao)) {
      if (!podeTela) throw new Falha(403, 'Este acesso não é do autoatendimento.');
      if (acao === 'inicio') {
        const cfg = await lerConfig();
        const balcao = p.papel !== 'totem';
        const loja = balcao ? lojaDa(p, b) : 'k10';
        const [lista, vendidos, pausada, caixa] = await Promise.all([
          produtos(cfg, loja, balcao), maisVendidos(loja), lojaPausada(), balcao ? caixaBalcao(loja, p.email) : caixaTotem(),
        ]);
        return ok({
          modo: balcao ? 'balcao' : 'totem', loja, lojas: lojasDe(p), papel: p.papel, nome: p.nome,
          loja_pausada: pausada && !balcao,
          caixa_aberto: !!caixa,
          caixa: balcao && caixa ? { id: caixa.id, aberto_em: caixa.aberto_em, troco_inicial: caixa.troco_inicial } : null,
          pronto: !!maqDa(cfg, loja).id && !!tokenDa(loja),
          maquininha: maqDa(cfg, loja).id ? (maqDa(cfg, loja).nome || (loja === 'k11' ? 'Maquininha da K11' : 'Point Pro 3')) : null,
          desconto_max_pct: cfg.opcoes.desconto_max_pct,
          inatividade_s: cfg.opcoes.inatividade_s,
          ...(balcao ? {
            pix: { tipo: cfg.opcoes.pix_tipo, chave: cfg.opcoes.pix_chave, nome: cfg.opcoes.pix_nome },
            fiado_limite_func: cfg.opcoes.fiado_limite_func, caixas_por_loja: cfg.opcoes.caixas_por_loja,
            foto: !!GEMINI_KEY, ceo: p.papel === 'admin',
          } : {}),
          produtos: lista,
          mais_vendidos: vendidos.filter((id) => lista.some((x) => x.id === id)),
          agora: agoraIso(),
        });
      }
      if (acao === 'cobrar') return ok(await cobrar(p, b));
      if (acao === 'situacao') return ok(await situacao(b));
      return ok(await desistir(b));
    }
    if (acao === 'avisos') {
      if (!equipe) throw new Falha(403, 'Somente a equipe da K10.');
      return ok(await avisos(p));
    }
    if (['caixa_ver', 'entregue', 'receber', 'cancelar_dinheiro', 'caixa_abrir', 'caixa_fechar'].includes(acao)) {
      // balcão: o caixa do próprio funcionário na loja dele
      if (b.modo === 'balcao' && p.papel !== 'totem') {
        if (!operador) throw new Falha(403, 'Este usuário não tem caixa.');
        const loja = lojaDa(p, b);
        const alvo: Alvo = { tipo: 'balcao', loja, email: p.email, nome: p.nome };
        if (acao === 'caixa_ver') return ok(await verCaixa(p, alvo));
        if (acao === 'caixa_abrir') return ok(await abrirCaixa(p, b, alvo));
        if (acao === 'caixa_fechar') {
          const op = await conferirOperador(p, { senha: b.senha });     // fechar pede a própria senha
          return ok(await fecharCaixa(op, b, await caixaBalcao(loja, p.email)));
        }
        throw new Falha(400, 'Ação desconhecida.');
      }
      // CEO fechando o caixa de outra pessoa (pelo painel), com a senha dele
      if (acao === 'caixa_fechar' && b.id && p.papel === 'admin') {
        const op = await conferirOperador(p, { senha: b.senha });
        if (!uuidOk(b.id)) throw new Falha(400, 'Caixa inválido.');
        const cx = um(await banco('k10_totem_caixas?select=*&id=eq.' + q(String(b.id)) + '&fechado_em=is.null'));
        return ok(await fecharCaixa(op, b, cx));
      }
      // totem: no tablet tudo do caixa pede usuário e senha; fechar o caixa pede senha sempre
      let op = p;
      if (p.papel === 'totem' || acao === 'caixa_fechar' || acao === 'caixa_ver' || (typeof b.senha === 'string' && b.senha)) op = await conferirOperador(p, b);
      else if (!equipe && !(operador && lojasDe(p).includes('k10'))) throw new Falha(403, 'Somente a equipe da K10.');
      const alvo: Alvo = { tipo: 'totem', loja: 'k10', email: null, nome: 'Totem' };
      if (acao === 'caixa_ver') return ok(await verCaixa(op, alvo));
      if (acao === 'entregue') return ok(await entregue(op, b));
      if (acao === 'receber') return ok(await receber(op, b));
      if (acao === 'cancelar_dinheiro') return ok(await cancelarDinheiro(op, b));
      if (acao === 'caixa_abrir') return ok(await abrirCaixa(op, b, alvo));
      return ok(await fecharCaixa(op, b, await caixaTotem()));
    }
    // comandas e fiado: quem vende no balcão
    if (acao === 'minha_senha') {
      if (!operador) throw new Falha(403, 'Este usuário não troca a senha por aqui.');
      return ok(await minhaSenha(p, b));
    }
    if (acao === 'foto') {
      if (!operador) throw new Falha(403, 'Somente os funcionários do balcão.');
      return ok(await reconhecerFoto(p, b));
    }
    if (['comandas', 'comanda_abrir', 'comanda_itens', 'comanda_renomear', 'comanda_cancelar', 'fiado_clientes', 'fiado_cliente_salvar', 'fiado_extrato', 'fiado_pagar',
      'fiado_acordo', 'fiado_acordo_cancelar', 'fiado_cobrado'].includes(acao)) {
      if (!operador) throw new Falha(403, 'Somente os funcionários do balcão.');
      if (acao === 'comandas') return ok(await listarComandas(p, b));
      if (acao === 'comanda_abrir') return ok(await abrirComanda(p, b));
      if (acao === 'comanda_itens') return ok(await itensComanda(p, b));
      if (acao === 'comanda_renomear') return ok(await renomearComanda(p, b));
      if (acao === 'comanda_cancelar') return ok(await cancelarComanda(p, b));
      if (acao === 'fiado_clientes') return ok(await clientesFiado(b));
      if (acao === 'fiado_cliente_salvar') return ok(await salvarClienteFiado(p, b));
      if (acao === 'fiado_extrato') return ok(await extratoFiado(b));
      if (acao === 'fiado_acordo') return ok(await acordoFiado(p, b));
      if (acao === 'fiado_acordo_cancelar') return ok(await cancelarAcordo(p, b));
      if (acao === 'fiado_cobrado') return ok(await cobradoFiado(p, b));
      return ok(await pagarFiado(p, b));
    }
    if (p.papel !== 'admin') throw new Falha(403, 'Somente o CEO.');
    if (acao === 'painel') return ok(await painel(b));
    if (acao === 'fiado_limite') return ok(await limiteFiado(p, b));
    if (acao === 'equipe_lista') return ok(await listarEquipe());
    if (acao === 'funcionario_salvar') return ok(await salvarFuncionario(p, b));
    if (acao === 'funcionario_ativo') return ok(await ativarFuncionario(p, b));
    if (acao === 'caixa_relatorio') return ok(await relatorioCaixas(b));
    if (acao === 'caixa_vendas') return ok(await vendasDoCaixa(b));
    if (acao === 'config_ver') { const cfg = await lerConfig(); return ok({ config: cfg, conta: CONTA_MP, token_ok: !!MP_TOKEN, cupom_fiscal: CUPOM_FISCAL, maquininhas: maquininhas(cfg) }); }
    if (acao === 'terminais') return ok(await terminais(b));
    if (acao === 'modo_pdv') return ok(await modoPdv(b, 'PDV'));
    if (acao === 'modo_normal') return ok(await modoPdv(b, 'STANDALONE'));
    if (acao === 'configurar') return ok(await configurar(p, b));
    if (acao === 'equipe_totem') return ok(await liberarTotem(p, b));
    throw new Falha(400, 'Ação desconhecida.');
  } catch (e) {
    if (e instanceof Falha) return responder(req, e.status, { erro: e.message, ...e.extra });
    console.error('k10-totem', e instanceof Error ? e.message : e);
    return responder(req, 500, { erro: 'Erro inesperado no autoatendimento. Tente de novo.' });
  }
}
Deno.serve(tratar);
