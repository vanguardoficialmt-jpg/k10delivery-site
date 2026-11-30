-- K10 Delivery · Autoatendimento K10 e K11 no computador, no celular e no tablet (30/11/2026)
-- Rodar no Supabase (SQL Editor) DEPOIS do k10_totem.sql. Pode rodar de novo sem problema.
--
-- O que muda:
--   k10_equipe.loja          : funcionário cadastrado como K10 ou K11 (o CEO vale para as duas).
--   papel 'caixa'            : funcionário do autoatendimento (só abre a tela do autoatendimento).
--   k10_totem_caixas         : além do caixa do totem (tablet de autoatendimento), cada funcionário
--                              abre o próprio caixa na loja dele (tipo 'balcao', um aberto por pessoa e loja).
--   k10_totem_cobrancas      : loja, desconto (com quem autorizou), fiado, comanda e quem vendeu.
--   k10_comandas             : mesas e comandas abertas, guardadas no banco (abrem em qualquer aparelho).
--   k10_fiado_clientes       : clientes do fiado com o limite que só o CEO libera.
--   k10_fiado_movimentos     : compras no fiado e pagamentos recebidos (entram no caixa de quem recebeu).
--   k10_fiado_confirmar      : confere o limite do cliente na hora da venda (trava a linha do cliente).
--   k10_totem_registrar      : agora grava a venda na loja certa (K10 ou K11), com desconto, fiado e comanda,
--                              e baixa o estoque da loja da venda.
-- Só a função k10-totem (no servidor, com a chave secreta) lê e grava estas tabelas.

/* ---------------- equipe: loja e papel 'caixa' ---------------- */
alter table public.k10_equipe add column if not exists loja text;
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.k10_equipe'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%loja%'
  loop
    execute format('alter table public.k10_equipe drop constraint %I', c.conname);
  end loop;
  alter table public.k10_equipe add constraint k10_equipe_loja_check check (loja is null or loja in ('k10', 'k11', 'ambas'));

  for c in select conname from pg_constraint
            where conrelid = 'public.k10_equipe'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%papel%'
  loop
    execute format('alter table public.k10_equipe drop constraint %I', c.conname);
  end loop;
  alter table public.k10_equipe
    add constraint k10_equipe_papel_check check (papel in ('admin', 'driver', 'gerente', 'totem', 'caixa'));
end
$$;
-- quem já existe: gerente fica na K11, motorista e totem na K10, CEO nas duas
update public.k10_equipe set loja = case papel when 'gerente' then 'k11' when 'admin' then 'ambas' else 'k10' end where loja is null;

create or replace function public.k10_admin_equipe_salvar(p_email text, p_login text, p_nome text, p_papel text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Sem permissão.'; end if;
  if p_papel not in ('admin', 'driver', 'gerente', 'totem', 'caixa') then return jsonb_build_object('erro', 'Papel inválido.'); end if;
  if coalesce(p_login, '') !~ '^[a-z0-9._-]{3,30}$' then
    return jsonb_build_object('erro', 'Usuário inválido (use letras minúsculas, números, ponto ou traço).');
  end if;
  if not exists (select 1 from auth.users where lower(email) = lower(p_email)) then
    return jsonb_build_object('erro', 'Crie primeiro o usuário ' || p_email || ' no Supabase (Authentication › Users).');
  end if;
  insert into public.k10_equipe (email, login, nome, papel, ativo, loja)
  values (lower(p_email), lower(p_login), left(coalesce(nullif(trim(p_nome), ''), p_login), 60), p_papel, true,
          case p_papel when 'gerente' then 'k11' when 'admin' then 'ambas' else 'k10' end)
  on conflict (email) do update set login = excluded.login, nome = excluded.nome, papel = excluded.papel, ativo = true,
    loja = coalesce(public.k10_equipe.loja, excluded.loja);
  return jsonb_build_object('ok', true);
end
$function$;

/* ---------------- caixas: totem (tablet) e balcão (um por funcionário e loja) ---------------- */
alter table public.k10_totem_caixas add column if not exists tipo text not null default 'totem';
alter table public.k10_totem_caixas add column if not exists loja text not null default 'k10';
alter table public.k10_totem_caixas add column if not exists operador_email text;
alter table public.k10_totem_caixas add column if not exists operador_nome text;
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.k10_totem_caixas'::regclass and contype = 'c'
              and (pg_get_constraintdef(oid) ilike '%tipo%' or pg_get_constraintdef(oid) ilike '%loja%')
  loop
    execute format('alter table public.k10_totem_caixas drop constraint %I', c.conname);
  end loop;
  alter table public.k10_totem_caixas add constraint k10_totem_caixas_tipo_check check (tipo in ('totem', 'balcao'));
  alter table public.k10_totem_caixas add constraint k10_totem_caixas_loja_check check (loja in ('k10', 'k11'));
end
$$;
-- antes: um caixa aberto no total. Agora: um do totem + um por funcionário em cada loja.
drop index if exists public.k10_totem_um_caixa_aberto;
create unique index if not exists k10_caixa_totem_aberto on public.k10_totem_caixas ((true)) where fechado_em is null and tipo = 'totem';
create unique index if not exists k10_caixa_balcao_aberto on public.k10_totem_caixas (loja, operador_email) where fechado_em is null and tipo = 'balcao';
create index if not exists k10_caixas_loja_idx on public.k10_totem_caixas (loja, aberto_em desc);

/* ---------------- comandas e mesas ---------------- */
create sequence if not exists public.k10_comanda_seq;
create table if not exists public.k10_comandas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default ('C' || lpad(nextval('public.k10_comanda_seq')::text, 4, '0')),
  loja text not null check (loja in ('k10', 'k11')),
  nome text not null check (length(nome) between 1 and 40),     -- "Mesa 3" ou o nome do cliente
  itens jsonb not null default '[]'::jsonb,                     -- [{id, q}] (preço e nome vêm do catálogo na hora de fechar)
  status text not null default 'aberta' check (status in ('aberta', 'fechada', 'cancelada')),
  versao integer not null default 1,                            -- dois aparelhos mexendo na mesma comanda não se atropelam
  aberta_por text,
  aberta_em timestamptz not null default now(),
  atualizado_por text,
  atualizado_em timestamptz not null default now(),
  fechada_por text,
  fechada_em timestamptz,
  cobranca_id uuid,
  motivo text
);
create unique index if not exists k10_comanda_nome_aberta on public.k10_comandas (loja, lower(nome)) where status = 'aberta';
create index if not exists k10_comandas_loja_idx on public.k10_comandas (loja, status, aberta_em desc);
alter table public.k10_comandas enable row level security;
revoke all on public.k10_comandas from anon, authenticated;

/* ---------------- fiado ---------------- */
create table if not exists public.k10_fiado_clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 2 and 60),
  telefone text,
  obs text,
  limite integer not null default 0 check (limite >= 0),       -- em centavos; 0 = esperando o CEO liberar
  bloqueado boolean not null default false,
  liberado_por text,
  liberado_em timestamptz,
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index if not exists k10_fiado_tel_unico on public.k10_fiado_clientes (telefone) where telefone is not null;
alter table public.k10_fiado_clientes enable row level security;
revoke all on public.k10_fiado_clientes from anon, authenticated;

create table if not exists public.k10_fiado_movimentos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.k10_fiado_clientes (id),
  tipo text not null check (tipo in ('compra', 'pagamento', 'estorno')),
  valor integer not null check (valor > 0),                     -- em centavos
  forma text check (forma is null or forma in ('dinheiro', 'pix', 'debito', 'credito')),
  loja text check (loja is null or loja in ('k10', 'k11')),
  caixa_id uuid references public.k10_totem_caixas (id),
  cobranca_id uuid,
  por text,
  autorizado_por text,
  obs text,
  criado_em timestamptz not null default now()
);
create unique index if not exists k10_fiado_compra_unica on public.k10_fiado_movimentos (cobranca_id) where tipo = 'compra';
create index if not exists k10_fiado_mov_cliente_idx on public.k10_fiado_movimentos (cliente_id, criado_em desc);
create index if not exists k10_fiado_mov_caixa_idx on public.k10_fiado_movimentos (caixa_id);
alter table public.k10_fiado_movimentos enable row level security;
revoke all on public.k10_fiado_movimentos from anon, authenticated;

create or replace view public.k10_fiado_saldos as
  select c.id, c.nome, c.telefone, c.obs, c.limite, c.bloqueado, c.liberado_por, c.liberado_em, c.criado_por, c.criado_em,
         coalesce(sum(m.valor) filter (where m.tipo = 'compra'), 0)::integer as comprado,
         coalesce(sum(m.valor) filter (where m.tipo in ('pagamento', 'estorno')), 0)::integer as pago,
         (coalesce(sum(m.valor) filter (where m.tipo = 'compra'), 0) - coalesce(sum(m.valor) filter (where m.tipo in ('pagamento', 'estorno')), 0))::integer as saldo,
         max(m.criado_em) as ultimo_movimento
    from public.k10_fiado_clientes c
    left join public.k10_fiado_movimentos m on m.cliente_id = c.id
   group by c.id;
revoke all on public.k10_fiado_saldos from anon, authenticated;

/* ---------------- cobranças: loja, canal, desconto, fiado, comanda ---------------- */
alter table public.k10_totem_cobrancas add column if not exists loja text not null default 'k10';
alter table public.k10_totem_cobrancas add column if not exists canal text not null default 'totem';     -- totem | balcao
alter table public.k10_totem_cobrancas add column if not exists operador_email text;
alter table public.k10_totem_cobrancas add column if not exists operador_nome text;
alter table public.k10_totem_cobrancas add column if not exists subtotal integer;
alter table public.k10_totem_cobrancas add column if not exists desconto integer not null default 0;
alter table public.k10_totem_cobrancas add column if not exists desconto_motivo text;
alter table public.k10_totem_cobrancas add column if not exists desconto_autorizado_por text;
alter table public.k10_totem_cobrancas add column if not exists fiado_cliente_id uuid references public.k10_fiado_clientes (id);
alter table public.k10_totem_cobrancas add column if not exists fiado_autorizado_por text;
alter table public.k10_totem_cobrancas add column if not exists comanda_id uuid references public.k10_comandas (id);
alter table public.k10_totem_cobrancas add column if not exists recebido integer;          -- dinheiro entregue pelo cliente (para o troco)
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.k10_totem_cobrancas'::regclass and contype = 'c'
              and (pg_get_constraintdef(oid) ilike '%forma%' or pg_get_constraintdef(oid) ilike '%canal%'
                   or pg_get_constraintdef(oid) ilike '%loja%' or pg_get_constraintdef(oid) ilike '%desconto%')
  loop
    execute format('alter table public.k10_totem_cobrancas drop constraint %I', c.conname);
  end loop;
  alter table public.k10_totem_cobrancas add constraint k10_totem_cobrancas_forma_check check (forma in ('pix', 'debito', 'credito', 'dinheiro', 'fiado'));
  alter table public.k10_totem_cobrancas add constraint k10_totem_cobrancas_canal_check check (canal in ('totem', 'balcao'));
  alter table public.k10_totem_cobrancas add constraint k10_totem_cobrancas_loja_check check (loja in ('k10', 'k11'));
  alter table public.k10_totem_cobrancas add constraint k10_totem_cobrancas_desconto_check check (desconto >= 0);
end
$$;
create index if not exists k10_totem_cob_loja_idx on public.k10_totem_cobrancas (loja, criado_em desc);
create index if not exists k10_totem_cob_fiado_idx on public.k10_totem_cobrancas (fiado_cliente_id);

/* ---------------- fiado: confere o limite na hora da venda ---------------- */
-- p_liberar_acima = o CEO digitou a senha para liberar esta venda acima do limite
create or replace function public.k10_fiado_confirmar(p_id uuid, p_liberar_acima boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c public.k10_totem_cobrancas;
  cli public.k10_fiado_clientes;
  v_saldo integer;
begin
  select * into c from public.k10_totem_cobrancas where id = p_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if c.forma <> 'fiado' then raise exception 'Esta venda não é no fiado.'; end if;
  if c.status = 'pago' then return jsonb_build_object('ok', true, 'ja', true); end if;
  if c.status <> 'aguardando' then raise exception 'Esta venda já foi encerrada.'; end if;
  select * into cli from public.k10_fiado_clientes where id = c.fiado_cliente_id for update;
  if not found then raise exception 'Cliente do fiado não encontrado.'; end if;
  select coalesce(sum(case when tipo = 'compra' then valor else -valor end), 0)::integer into v_saldo
    from public.k10_fiado_movimentos where cliente_id = cli.id;
  if not p_liberar_acima then
    if cli.bloqueado then
      return jsonb_build_object('ok', false, 'motivo', 'bloqueado', 'saldo', v_saldo, 'limite', cli.limite);
    end if;
    if cli.limite <= 0 then
      return jsonb_build_object('ok', false, 'motivo', 'sem_limite', 'saldo', v_saldo, 'limite', cli.limite);
    end if;
    if v_saldo + c.total > cli.limite then
      return jsonb_build_object('ok', false, 'motivo', 'acima', 'saldo', v_saldo, 'limite', cli.limite, 'disponivel', greatest(cli.limite - v_saldo, 0));
    end if;
  end if;
  insert into public.k10_fiado_movimentos (cliente_id, tipo, valor, loja, caixa_id, cobranca_id, por, autorizado_por)
  values (cli.id, 'compra', c.total, c.loja, c.caixa_id, c.id, coalesce(c.operador_nome, c.criado_por), c.fiado_autorizado_por)
  on conflict (cobranca_id) where tipo = 'compra' do nothing;
  update public.k10_totem_cobrancas
     set status = 'pago', pago_em = now(), entregue_em = now(), entregue_por = coalesce(c.operador_nome, c.criado_por),
         mensagem = null, atualizado_em = now()
   where id = c.id;
  return jsonb_build_object('ok', true, 'saldo', v_saldo + c.total, 'limite', cli.limite);
end
$function$;
revoke all on function public.k10_fiado_confirmar(uuid, boolean) from public, anon, authenticated;
grant execute on function public.k10_fiado_confirmar(uuid, boolean) to service_role;

/* ---------------- venda paga → pedido na loja certa + baixa do estoque da loja ---------------- */
create or replace function public.k10_totem_registrar(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c public.k10_totem_cobrancas;
  v_loja text;
  v_linhas jsonb := '[]'::jsonb;
  v_needs jsonb := '{}'::jsonb;
  v_custos jsonb := '{}'::jsonb;
  v_it jsonb;
  v_pid text;
  v_n integer;
  v_prod record;
  v_dados jsonb;
  v_pag text;
  v_cliente jsonb;
  v_nome_cli text;
  v_comanda text;
begin
  select * into c from public.k10_totem_cobrancas where id = p_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if c.pedido_id is not null then return jsonb_build_object('pedido_id', c.pedido_id, 'codigo', c.codigo); end if;
  if c.status <> 'pago' then raise exception 'Cobrança ainda não paga.'; end if;
  v_loja := case when c.loja = 'k11' then 'k11' else 'k10' end;

  for v_it in select * from jsonb_array_elements(c.itens) loop
    v_pid := v_it->>'id';
    v_n := (v_it->>'q')::integer;
    v_linhas := v_linhas || jsonb_build_array(jsonb_build_object(
      'key', 'p:' || v_pid, 'q', v_n, 'price', (v_it->>'preco')::integer, 'name', v_it->>'nome',
      'photo', v_pid, 'components', jsonb_build_array(jsonb_build_array(v_pid, v_n))));
    v_needs := jsonb_set(v_needs, array[v_pid], to_jsonb(coalesce((v_needs->>v_pid)::integer, 0) + v_n));
  end loop;

  -- baixa o estoque da loja da venda (já foi vendido: se faltar, zera em vez de recusar)
  for v_pid, v_n in select key, value::integer from jsonb_each_text(v_needs) loop
    select * into v_prod from public.k10_catalogo where id = v_pid and tipo = 'p' for update;
    if found then
      if v_loja = 'k10' and jsonb_typeof(v_prod.publico->'stock10') = 'number' then
        update public.k10_catalogo
           set publico = jsonb_set(publico, '{stock10}', to_jsonb(greatest((publico->>'stock10')::integer - v_n, 0)))
         where id = v_pid and tipo = 'p';
      elsif v_loja = 'k11' and jsonb_typeof(v_prod.privado->'stock11') = 'number' then
        update public.k10_catalogo
           set privado = jsonb_set(privado, '{stock11}', to_jsonb(greatest((privado->>'stock11')::integer - v_n, 0)))
         where id = v_pid and tipo = 'p';
      end if;
      if jsonb_typeof(v_prod.privado->'cost') = 'number' then
        v_custos := v_custos || jsonb_build_object(v_pid, v_prod.privado->'cost');
      end if;
    end if;
  end loop;

  v_pag := case c.forma when 'pix' then 'pix' when 'dinheiro' then 'dinheiro' when 'fiado' then 'fiado' else 'cartao' end;
  if c.comanda_id is not null then select nome into v_comanda from public.k10_comandas where id = c.comanda_id; end if;
  if c.fiado_cliente_id is not null then
    select jsonb_build_object('name', nome, 'phone', coalesce(telefone, ''), 'fiadoId', id), nome into v_cliente, v_nome_cli
      from public.k10_fiado_clientes where id = c.fiado_cliente_id;
  end if;
  if v_cliente is null then
    v_cliente := jsonb_build_object('name',
      case when v_comanda is not null then 'Comanda ' || v_comanda || ' · ' || c.codigo
           when c.canal = 'balcao' then 'Balcão ' || upper(v_loja) || ' · ' || c.codigo
           else 'Cliente do totem · ' || c.codigo end);
  end if;

  v_dados := public.k10__agora() || jsonb_build_object(
    'id', c.id, 'code', c.codigo, 'lines', v_linhas, 'total', c.total, 'fee', 0, 'needs', v_needs, 'costs', v_custos,
    'status', 'retirado', 'origin', 'totem', 'canal', c.canal, 'unit', v_loja, 'delivery', 'retirada', 'payment', v_pag,
    'paidConfirmed', c.forma <> 'fiado', 'fiado', c.forma = 'fiado', 'changeFor', coalesce(c.recebido, 0),
    'subtotal', coalesce(c.subtotal, c.total), 'discount', coalesce(c.desconto, 0),
    'discountBy', c.operador_nome, 'discountAuthorizedBy', c.desconto_autorizado_por, 'discountReason', c.desconto_motivo,
    'tab', v_comanda, 'customer', v_cliente,
    'totem', jsonb_build_object('forma', c.forma, 'mpOrder', c.mp_order_id, 'terminal', c.terminal_id, 'caixa', c.caixa_id),
    'sellerId', null, 'sellerName', c.operador_nome, 'shiftId', null, 'driverId', null,
    'approvedBy', case when c.canal = 'balcao' then coalesce(c.operador_nome, 'Balcão') else 'Totem' end,
    'approvedAt', null, 'canceledBy', null, 'rating', null);

  perform set_config('k10.totem_pago', '1', true);
  insert into public.k10_pedidos (id, codigo, status, total, telefone, dados)
  values (c.id, c.codigo, 'retirado', c.total, null, v_dados)
  on conflict (id) do nothing;
  perform set_config('k10.totem_pago', '', true);

  if c.comanda_id is not null then
    update public.k10_comandas
       set status = 'fechada', fechada_em = now(), fechada_por = coalesce(c.operador_nome, c.criado_por), cobranca_id = c.id,
           versao = versao + 1, atualizado_em = now()
     where id = c.comanda_id and status = 'aberta';
  end if;

  update public.k10_totem_cobrancas set pedido_id = c.id, atualizado_em = now() where id = c.id;
  return jsonb_build_object('pedido_id', c.id, 'codigo', c.codigo);
end
$function$;
revoke all on function public.k10_totem_registrar(uuid) from public, anon, authenticated;
grant execute on function public.k10_totem_registrar(uuid) to service_role;

/* ---------------- mais vendidos por loja (para ordenar os produtos) ---------------- */
create or replace function public.k10_auto_mais_vendidos(p_loja text default 'k10', p_dias integer default 45)
returns table (id text, qtd bigint)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select regexp_replace(l->>'key', '^p:', '') as id, sum(greatest(coalesce((l->>'q')::numeric, 0), 0))::bigint as qtd
    from public.k10_pedidos p, jsonb_array_elements(case when jsonb_typeof(p.dados->'lines') = 'array' then p.dados->'lines' else '[]'::jsonb end) l
   where p.criado_em > now() - make_interval(days => greatest(least(coalesce(p_dias, 45), 365), 1))
     and p.status <> 'cancelado'
     and coalesce(p.dados->>'unit', 'k10') = case when p_loja = 'k11' then 'k11' else 'k10' end
     and coalesce(l->>'key', '') like 'p:%'
   group by 1
   order by 2 desc
   limit 40
$function$;
revoke all on function public.k10_auto_mais_vendidos(text, integer) from public, anon, authenticated;
grant execute on function public.k10_auto_mais_vendidos(text, integer) to service_role;
