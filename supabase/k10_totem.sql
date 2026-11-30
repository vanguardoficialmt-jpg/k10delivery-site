-- K10 Delivery · Totem de autoatendimento na K10 com a Point Pro 3 (29/11/2026)
-- Rodar uma vez no Supabase (SQL Editor).
-- ⚠️ JÁ FOI RODADO em 29/11/2026. Depois do k10_autoatendimento.sql, NÃO rode este arquivo de novo:
--    ele voltaria o caixa para "um aberto só" e a gravação da venda para a versão antiga.
--    Se precisar, rode de novo o k10_autoatendimento.sql logo em seguida.
--
-- k10_totem_caixas    : abertura e fechamento do caixa do totem (troco inicial, dinheiro contado, resumo).
-- k10_totem_cobrancas : cada compra feita no totem (itens, valor, cobrança na maquininha ou dinheiro, situação).
-- k10_totem_registrar : quando a maquininha aprova, grava o pedido em k10_pedidos (retirada na K10)
--                       e baixa o estoque K10, do mesmo jeito que o pedido do site.
-- papel 'totem'       : usuário do tablet, que só abre a tela do totem.
-- Só a função k10-totem (no servidor, com a chave secreta) lê e grava estas tabelas.

create sequence if not exists public.k10_totem_seq;

-- caixa do totem: o totem só vende com um caixa aberto; no fechamento fica o resumo para o CEO
create table if not exists public.k10_totem_caixas (
  id uuid primary key default gen_random_uuid(),
  aberto_em timestamptz not null default now(),
  aberto_por text not null,
  troco_inicial integer not null default 0 check (troco_inicial >= 0),   -- em centavos
  fechado_em timestamptz,
  fechado_por text,
  contado integer check (contado >= 0),                                  -- dinheiro contado no fechamento
  resumo jsonb,                                                          -- totais por forma, esperado e diferença
  observacao text
);
create unique index if not exists k10_totem_um_caixa_aberto on public.k10_totem_caixas ((true)) where fechado_em is null;
create index if not exists k10_totem_caixas_aberto_idx on public.k10_totem_caixas (aberto_em desc);
alter table public.k10_totem_caixas enable row level security;
revoke all on public.k10_totem_caixas from anon, authenticated;

create table if not exists public.k10_totem_cobrancas (
  id uuid primary key,
  codigo text not null unique default ('T' || lpad(nextval('public.k10_totem_seq')::text, 4, '0')),
  status text not null default 'aguardando'
    check (status in ('aguardando', 'cancelando', 'pago', 'falhou', 'cancelado', 'expirado', 'verificar')),
  forma text not null,
  total integer not null check (total > 0),          -- em centavos
  itens jsonb not null,                               -- [{id, nome, q, preco, total}]
  terminal_id text,
  mp_order_id text,
  mp_status text,
  mp_detalhe text,
  mensagem text,
  pedido_id uuid,                                     -- pedido gravado em k10_pedidos depois do pagamento
  extras jsonb not null default '{}'::jsonb,          -- impressão na maquininha, cupom fiscal (quando ligar)
  criado_por text,
  criado_em timestamptz not null default now(),
  pago_em timestamptz,
  entregue_em timestamptz,
  entregue_por text,
  atualizado_em timestamptz not null default now()
);
-- configuração do totem (uma linha só): maquininha escolhida e opções
create table if not exists public.k10_totem_config (
  id integer primary key default 1 check (id = 1),
  terminal_id text,
  terminal_nome text,
  opcoes jsonb not null default '{}'::jsonb,   -- mostrar_sem_estoque, inatividade_s, imprimir_itens, cupom_fiscal
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
insert into public.k10_totem_config (id) values (1) on conflict (id) do nothing;
alter table public.k10_totem_config enable row level security;
revoke all on public.k10_totem_config from anon, authenticated;

alter table public.k10_totem_cobrancas add column if not exists extras jsonb not null default '{}'::jsonb;
alter table public.k10_totem_cobrancas add column if not exists caixa_id uuid references public.k10_totem_caixas (id);
alter table public.k10_totem_cobrancas add column if not exists recebido_por text;
-- formas aceitas: Pix, débito e crédito na maquininha; dinheiro pago no balcão
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.k10_totem_cobrancas'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%forma%'
  loop
    execute format('alter table public.k10_totem_cobrancas drop constraint %I', c.conname);
  end loop;
  alter table public.k10_totem_cobrancas add constraint k10_totem_cobrancas_forma_check check (forma in ('pix', 'debito', 'credito', 'dinheiro'));
end
$$;
create index if not exists k10_totem_cob_caixa_idx on public.k10_totem_cobrancas (caixa_id);
create index if not exists k10_totem_cob_criado_idx on public.k10_totem_cobrancas (criado_em desc);
create index if not exists k10_totem_cob_status_idx on public.k10_totem_cobrancas (status);
alter table public.k10_totem_cobrancas enable row level security;
revoke all on public.k10_totem_cobrancas from anon, authenticated;

-- papéis aceitos na equipe: admin (CEO), driver (motorista), gerente (K11) e totem (tablet)
do $$
declare c record;
begin
  if to_regclass('public.k10_equipe') is null then return; end if;
  for c in
    select conname from pg_constraint
     where conrelid = 'public.k10_equipe'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%papel%'
  loop
    execute format('alter table public.k10_equipe drop constraint %I', c.conname);
  end loop;
  alter table public.k10_equipe
    add constraint k10_equipe_papel_check check (papel in ('admin', 'driver', 'gerente', 'totem'));
end
$$;

-- o CEO libera o totem pelo portal (Equipe › Novo acesso › Totem)
create or replace function public.k10_admin_equipe_salvar(p_email text, p_login text, p_nome text, p_papel text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Sem permissão.'; end if;
  if p_papel not in ('admin', 'driver', 'gerente', 'totem') then return jsonb_build_object('erro', 'Papel inválido.'); end if;
  if coalesce(p_login, '') !~ '^[a-z0-9._-]{3,30}$' then
    return jsonb_build_object('erro', 'Usuário inválido (use letras minúsculas, números, ponto ou traço).');
  end if;
  if not exists (select 1 from auth.users where lower(email) = lower(p_email)) then
    return jsonb_build_object('erro', 'Crie primeiro o usuário ' || p_email || ' no Supabase (Authentication › Users).');
  end if;
  insert into public.k10_equipe (email, login, nome, papel, ativo)
  values (lower(p_email), lower(p_login), left(coalesce(nullif(trim(p_nome), ''), p_login), 60), p_papel, true)
  on conflict (email) do update set login = excluded.login, nome = excluded.nome, papel = excluded.papel, ativo = true;
  return jsonb_build_object('ok', true);
end
$function$;

-- "Pausar loja" continua barrando pedidos novos, mas não a venda do totem que JÁ FOI PAGA na maquininha
-- (o totem não deixa começar compra com a loja pausada; isto só protege quem pagou no meio da pausa)
create or replace function public.k10_trava_loja_pausada()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare papel text;
begin
  if coalesce(current_setting('k10.totem_pago', true), '') = '1' then return new; end if;
  if exists (select 1 from public.k10_loja where id = 1 and pausada) then
    begin papel := public.k10_papel(); exception when others then papel := null; end;
    if coalesce(papel, '') <> 'admin' then
      raise exception 'A K10 está fechada agora. Voltamos já!' using errcode = 'P0001';
    end if;
  end if;
  return new;
end
$function$;
revoke all on function public.k10_trava_loja_pausada() from public, anon, authenticated;

-- grava a venda paga do totem como pedido de retirada na K10 (já como "retirado", para contar no caixa
-- e nos relatórios) e baixa o estoque K10, uma vez só. A entrega ao cliente fica marcada na cobrança.
create or replace function public.k10_totem_registrar(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  c public.k10_totem_cobrancas;
  v_linhas jsonb := '[]'::jsonb;
  v_needs jsonb := '{}'::jsonb;
  v_custos jsonb := '{}'::jsonb;
  v_it jsonb;
  v_pid text;
  v_n integer;
  v_prod record;
  v_dados jsonb;
  v_pag text;
begin
  select * into c from public.k10_totem_cobrancas where id = p_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if c.pedido_id is not null then return jsonb_build_object('pedido_id', c.pedido_id, 'codigo', c.codigo); end if;
  if c.status <> 'pago' then raise exception 'Cobrança ainda não paga.'; end if;

  for v_it in select * from jsonb_array_elements(c.itens) loop
    v_pid := v_it->>'id';
    v_n := (v_it->>'q')::integer;
    v_linhas := v_linhas || jsonb_build_array(jsonb_build_object(
      'key', 'p:' || v_pid, 'q', v_n, 'price', (v_it->>'preco')::integer, 'name', v_it->>'nome',
      'photo', v_pid, 'components', jsonb_build_array(jsonb_build_array(v_pid, v_n))));
    v_needs := jsonb_set(v_needs, array[v_pid], to_jsonb(coalesce((v_needs->>v_pid)::integer, 0) + v_n));
  end loop;

  -- baixa o estoque K10 (já foi pago: se faltar, zera em vez de recusar)
  for v_pid, v_n in select key, value::integer from jsonb_each_text(v_needs) loop
    select * into v_prod from public.k10_catalogo where id = v_pid and tipo = 'p' for update;
    if found then
      if jsonb_typeof(v_prod.publico->'stock10') = 'number' then
        update public.k10_catalogo
           set publico = jsonb_set(publico, '{stock10}', to_jsonb(greatest((publico->>'stock10')::integer - v_n, 0)))
         where id = v_pid;
      end if;
      if jsonb_typeof(v_prod.privado->'cost') = 'number' then
        v_custos := v_custos || jsonb_build_object(v_pid, v_prod.privado->'cost');
      end if;
    end if;
  end loop;

  v_pag := case when c.forma = 'pix' then 'pix' when c.forma = 'dinheiro' then 'dinheiro' else 'cartao' end;
  v_dados := public.k10__agora() || jsonb_build_object(
    'id', c.id, 'code', c.codigo, 'lines', v_linhas, 'total', c.total, 'fee', 0, 'needs', v_needs, 'costs', v_custos,
    'status', 'retirado', 'origin', 'totem', 'unit', 'k10', 'delivery', 'retirada', 'payment', v_pag,
    'paidConfirmed', true, 'changeFor', 0,
    'customer', jsonb_build_object('name', 'Cliente do totem · ' || c.codigo),
    'totem', jsonb_build_object('forma', c.forma, 'mpOrder', c.mp_order_id, 'terminal', c.terminal_id),
    'sellerId', null, 'shiftId', null, 'driverId', null, 'approvedBy', 'Totem', 'approvedAt', null, 'canceledBy', null, 'rating', null);

  perform set_config('k10.totem_pago', '1', true);
  insert into public.k10_pedidos (id, codigo, status, total, telefone, dados)
  values (c.id, c.codigo, 'retirado', c.total, null, v_dados)
  on conflict (id) do nothing;
  perform set_config('k10.totem_pago', '', true);

  update public.k10_totem_cobrancas set pedido_id = c.id, atualizado_em = now() where id = c.id;
  return jsonb_build_object('pedido_id', c.id, 'codigo', c.codigo);
end
$function$;

revoke all on function public.k10_totem_registrar(uuid) from public, anon, authenticated;
grant execute on function public.k10_totem_registrar(uuid) to service_role;

-- produtos avulsos mais vendidos na K10 (para o totem mostrar mais nos anúncios)
create or replace function public.k10_totem_mais_vendidos(p_dias integer default 45)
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
     and coalesce(p.dados->>'unit', 'k10') = 'k10'
     and coalesce(l->>'key', '') like 'p:%'
   group by 1
   order by 2 desc
   limit 40
$function$;
revoke all on function public.k10_totem_mais_vendidos(integer) from public, anon, authenticated;
grant execute on function public.k10_totem_mais_vendidos(integer) to service_role;
