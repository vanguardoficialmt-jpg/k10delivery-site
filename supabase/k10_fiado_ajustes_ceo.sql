-- K10 · Fiado: o CEO corrige e exclui com a SENHA DO CEO (05/12/2026)
-- Rodar uma vez no Supabase (SQL Editor), depois do k10_fiado_gestao.sql. Pode rodar de novo.
--
-- Corrigir uma compra do fiado:
--   - dívida antiga (sem mercadoria): valor, lucro, data de pagamento, observação e cliente;
--   - venda com produtos: data de pagamento, observação e cliente (o valor fica, porque saiu do estoque).
-- Excluir:
--   - dívida antiga: apaga (se ele ainda não pagou nada dela);
--   - venda com produtos: tira do fiado sem receber ("perdoar"); a venda continua registrada e o estoque não volta.
-- A senha é a do CEO logado, conferida aqui no banco. 5 erros em 15 minutos trancam por 15 minutos.
-- Tudo o que é corrigido ou excluído fica guardado em k10_fiado_ajustes (o antes e o depois).

alter table public.k10_fiado_movimentos add column if not exists ref_id uuid;
alter table public.k10_fiado_movimentos add column if not exists corrigido_por text;
alter table public.k10_fiado_movimentos add column if not exists corrigido_em timestamptz;

create table if not exists public.k10_fiado_ajustes (
  id bigserial primary key,
  acao text not null,
  movimento_id uuid,
  cliente_id uuid,
  antes jsonb,
  depois jsonb,
  motivo text,
  por text,
  em timestamptz not null default now()
);
alter table public.k10_fiado_ajustes enable row level security;
revoke all on public.k10_fiado_ajustes from anon, authenticated;

create table if not exists public.k10_ceo_senha_falhas (
  id bigserial primary key,
  uid uuid,
  em timestamptz not null default now()
);
alter table public.k10_ceo_senha_falhas enable row level security;
revoke all on public.k10_ceo_senha_falhas from anon, authenticated;

/* senha do CEO logado (bcrypt do Supabase Auth) */
create or replace function public.k10__senha_ok(p_senha text)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_hash text;
begin
  if coalesce(p_senha, '') = '' then return false; end if;
  select encrypted_password into v_hash from auth.users where id = auth.uid();
  return v_hash is not null and extensions.crypt(p_senha, v_hash) = v_hash;
end
$function$;
revoke all on function public.k10__senha_ok(text) from public, anon, authenticated;

/* confere CEO + senha; devolve null se deu certo ou a mensagem de erro (sem desfazer o registro da falha) */
create or replace function public.k10__ceo_confere(p_senha text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  eu record;
  n integer;
begin
  select * into eu from public.k10__quem();
  if eu.papel is distinct from 'admin' then return 'Só o CEO corrige ou exclui o fiado.'; end if;
  select count(*) into n from public.k10_ceo_senha_falhas where uid = auth.uid() and em > now() - interval '15 minutes';
  if n >= 5 then return 'Senha errada muitas vezes. Espere 15 minutos e tente de novo.'; end if;
  if not public.k10__senha_ok(p_senha) then
    insert into public.k10_ceo_senha_falhas (uid) values (auth.uid());
    return 'Senha do CEO incorreta. Nada foi mudado.';
  end if;
  delete from public.k10_ceo_senha_falhas where uid = auth.uid();
  return null;
end
$function$;
revoke all on function public.k10__ceo_confere(text) from public, anon, authenticated;

/* corrigir uma compra do fiado */
create or replace function public.k10_fiado_compra_corrigir(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  eu record;
  m record;
  v_erro text;
  v_valor integer;
  v_custo integer;
  v_lucro integer;
  v_cli uuid;
  v_venc date;
  v_obs text;
  v_saldo integer;
  v_depois jsonb;
begin
  v_erro := public.k10__ceo_confere(p->>'senha');
  if v_erro is not null then return jsonb_build_object('ok', false, 'erro', v_erro); end if;
  select * into eu from public.k10__quem();
  select * into m from public.k10_fiado_movimentos where id = nullif(p->>'id', '')::uuid and tipo = 'compra' for update;
  if not found then return jsonb_build_object('ok', false, 'erro', 'Compra do fiado não encontrada.'); end if;

  v_valor := m.valor; v_custo := m.custo; v_cli := m.cliente_id; v_venc := m.vencimento; v_obs := m.obs;

  if nullif(p->>'valor', '') is not null then
    v_valor := (p->>'valor')::numeric::integer;
    if v_valor <> m.valor and m.origem <> 'divida' then
      return jsonb_build_object('ok', false, 'erro', 'Fiado de venda com produtos: o valor não muda aqui (os produtos saíram do estoque). Para tirar do fiado, use Excluir.');
    end if;
    if v_valor <= 0 or v_valor > 100000000 then return jsonb_build_object('ok', false, 'erro', 'Valor inválido.'); end if;
  end if;
  if m.origem = 'divida' and p ? 'lucro' then
    if nullif(p->>'lucro', '') is null then v_custo := null;
    else
      v_lucro := (p->>'lucro')::numeric::integer;
      if v_lucro < 0 or v_lucro > v_valor then return jsonb_build_object('ok', false, 'erro', 'O lucro tem que ficar entre zero e o valor.'); end if;
      v_custo := v_valor - v_lucro;
    end if;
  elsif v_custo is not null and v_custo > v_valor then
    v_custo := null;
  end if;
  if nullif(p->>'cliente_id', '') is not null then
    v_cli := (p->>'cliente_id')::uuid;
    perform 1 from public.k10_fiado_clientes where id = v_cli;
    if not found then return jsonb_build_object('ok', false, 'erro', 'Cliente não encontrado.'); end if;
  end if;
  if nullif(p->>'vencimento', '') is not null then
    v_venc := (p->>'vencimento')::date;
    if v_venc < public.k10__hoje() - 365 or v_venc > public.k10__hoje() + 366 then return jsonb_build_object('ok', false, 'erro', 'Data de pagamento inválida.'); end if;
  end if;
  if p ? 'obs' then v_obs := nullif(btrim(coalesce(p->>'obs', '')), ''); end if;

  update public.k10_fiado_movimentos
     set valor = v_valor, custo = v_custo, cliente_id = v_cli, vencimento = v_venc, obs = v_obs,
         corrigido_por = eu.nome, corrigido_em = now()
   where id = m.id;
  if v_cli <> m.cliente_id and m.cobranca_id is not null then
    update public.k10_totem_cobrancas set fiado_cliente_id = v_cli, atualizado_em = now() where id = m.cobranca_id;
  end if;

  -- ninguém pode ficar com saldo negativo por causa da correção
  select saldo into v_saldo from public.k10_fiado_saldos where id = m.cliente_id;
  if v_saldo < 0 then raise exception 'Não deu: o cliente já pagou mais do que ficaria devendo (sobraria % de crédito). Confira o valor.', public.k10_brl(-v_saldo); end if;

  select to_jsonb(x) into v_depois from public.k10_fiado_movimentos x where x.id = m.id;
  insert into public.k10_fiado_ajustes (acao, movimento_id, cliente_id, antes, depois, motivo, por)
  values ('corrigir', m.id, m.cliente_id, to_jsonb(m), v_depois, nullif(btrim(coalesce(p->>'motivo', '')), ''), eu.nome);
  return jsonb_build_object('ok', true);
end
$function$;
revoke all on function public.k10_fiado_compra_corrigir(jsonb) from public, anon;
grant execute on function public.k10_fiado_compra_corrigir(jsonb) to authenticated;

/* excluir uma compra do fiado */
create or replace function public.k10_fiado_compra_excluir(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  eu record;
  m record;
  v_erro text;
  v_saldo integer;
  v_valor integer;
  v_id uuid;
begin
  v_erro := public.k10__ceo_confere(p->>'senha');
  if v_erro is not null then return jsonb_build_object('ok', false, 'erro', v_erro); end if;
  select * into eu from public.k10__quem();
  select * into m from public.k10_fiado_movimentos where id = nullif(p->>'id', '')::uuid and tipo = 'compra' for update;
  if not found then return jsonb_build_object('ok', false, 'erro', 'Compra do fiado não encontrada.'); end if;
  select saldo into v_saldo from public.k10_fiado_saldos where id = m.cliente_id;

  if m.origem = 'divida' and m.cobranca_id is null then
    if v_saldo - m.valor < 0 then
      return jsonb_build_object('ok', false, 'erro', 'Ele já pagou parte desta dívida. Corrija o valor em vez de excluir.');
    end if;
    delete from public.k10_fiado_movimentos where id = m.id;
    insert into public.k10_fiado_ajustes (acao, movimento_id, cliente_id, antes, motivo, por)
    values ('excluir', m.id, m.cliente_id, to_jsonb(m), nullif(btrim(coalesce(p->>'motivo', '')), ''), eu.nome);
    return jsonb_build_object('ok', true, 'apagada', true);
  end if;

  -- venda com produtos (ou dívida que entrou como venda): tira do fiado sem receber
  v_valor := least(coalesce(nullif(p->>'valor', '')::numeric::integer, m.valor), m.valor, greatest(v_saldo, 0));
  if v_valor <= 0 then return jsonb_build_object('ok', false, 'erro', 'Não tem nada em aberto para tirar do fiado.'); end if;
  if exists (select 1 from public.k10_fiado_movimentos where tipo = 'estorno' and ref_id = m.id) then
    return jsonb_build_object('ok', false, 'erro', 'Esta compra já foi tirada do fiado.');
  end if;
  insert into public.k10_fiado_movimentos (cliente_id, tipo, valor, loja, por, autorizado_por, obs, pago_em, ref_id, senha_conferida)
  values (m.cliente_id, 'estorno', v_valor, m.loja, eu.nome, eu.nome,
          coalesce(nullif(btrim(coalesce(p->>'motivo', '')), ''), 'Tirado do fiado pelo CEO'), public.k10__hoje(), m.id, true)
  returning id into v_id;
  insert into public.k10_fiado_ajustes (acao, movimento_id, cliente_id, antes, depois, motivo, por)
  values ('tirar_do_fiado', m.id, m.cliente_id, to_jsonb(m), jsonb_build_object('estorno', v_id, 'valor', v_valor), nullif(btrim(coalesce(p->>'motivo', '')), ''), eu.nome);
  return jsonb_build_object('ok', true, 'estorno', v_valor);
end
$function$;
revoke all on function public.k10_fiado_compra_excluir(jsonb) from public, anon;
grant execute on function public.k10_fiado_compra_excluir(jsonb) to authenticated;

/* a aba Fiado passa a receber ref_id (estorno de uma compra) e quem corrigiu */
create or replace function public.k10_fiado_ceo()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Só o CEO vê o fiado completo.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'hoje', to_char(public.k10__hoje(), 'YYYY-MM-DD'),
    'prazo', coalesce((select prazo_dias from public.k10_fiado_config where id = 1), 30),
    'clientes', coalesce((select jsonb_agg(to_jsonb(s) order by s.nome) from public.k10_fiado_saldos s), '[]'::jsonb),
    'movimentos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'cliente_id', m.cliente_id, 'tipo', m.tipo, 'valor', m.valor, 'forma', m.forma, 'loja', m.loja,
        'cobranca_id', m.cobranca_id, 'por', m.por, 'obs', m.obs, 'em', m.criado_em,
        'dia', to_char(m.criado_em at time zone 'America/Cuiaba', 'YYYY-MM-DD'),
        'pago_em', m.pago_em, 'vencimento', m.vencimento, 'custo', m.custo, 'origem', m.origem, 'ref_id', m.ref_id,
        'corrigido_por', m.corrigido_por, 'corrigido_em', m.corrigido_em,
        'codigo', c.codigo, 'itens', c.itens, 'total', c.total, 'acrescimo', c.acrescimo, 'forma_venda', c.forma
      ) order by m.criado_em)
      from public.k10_fiado_movimentos m
      left join public.k10_totem_cobrancas c on c.id = m.cobranca_id), '[]'::jsonb),
    'acordos', coalesce((select jsonb_agg(to_jsonb(a)) from public.k10_fiado_acordos a where a.ativo), '[]'::jsonb)
  );
end
$function$;
revoke all on function public.k10_fiado_ceo() from public, anon;
grant execute on function public.k10_fiado_ceo() to authenticated;
