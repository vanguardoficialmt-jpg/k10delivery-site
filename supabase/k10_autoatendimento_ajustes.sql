-- K10 Delivery · Ajustes do autoatendimento (30/11/2026)
-- Rodar no Supabase (SQL Editor) DEPOIS do k10_autoatendimento.sql. Pode rodar de novo sem problema.
--
-- O que muda:
--   k10_equipe.senha_provisoria   : senha criada pelo CEO é provisória; no primeiro acesso o funcionário troca.
--   k10_fiado_movimentos.pago_em  : data em que o cliente pagou (o funcionário informa) e senha conferida.
--   k10_fiado_clientes.cobrado_*  : quando e quem mandou a última cobrança pelo WhatsApp.
--   k10_fiado_acordos             : pagamento combinado / parcelado (ex.: 2x de R$ 100,00 com as datas).
--   k10_totem_cobrancas.acrescimo : valor a mais lançado na venda (com a senha de quem lançou).
--   k10_caixa_balcao_abrir        : abre o caixa do funcionário com no máximo N caixas abertos por loja (padrão 2).
--   k10_totem_registrar           : o pedido gravado leva também o acréscimo.
-- Só a função k10-totem (no servidor, com a chave secreta) lê e grava estas tabelas.

/* ---------------- equipe: senha provisória ---------------- */
alter table public.k10_equipe add column if not exists senha_provisoria boolean not null default false;

/* ---------------- fiado: data do pagamento, senha conferida e cobrança ---------------- */
alter table public.k10_fiado_movimentos add column if not exists pago_em date;
alter table public.k10_fiado_movimentos add column if not exists senha_conferida boolean not null default false;
alter table public.k10_fiado_clientes add column if not exists cobrado_em timestamptz;
alter table public.k10_fiado_clientes add column if not exists cobrado_por text;

create or replace view public.k10_fiado_saldos as
  select c.id, c.nome, c.telefone, c.obs, c.limite, c.bloqueado, c.liberado_por, c.liberado_em, c.criado_por, c.criado_em,
         coalesce(sum(m.valor) filter (where m.tipo = 'compra'), 0)::integer as comprado,
         coalesce(sum(m.valor) filter (where m.tipo in ('pagamento', 'estorno')), 0)::integer as pago,
         (coalesce(sum(m.valor) filter (where m.tipo = 'compra'), 0) - coalesce(sum(m.valor) filter (where m.tipo in ('pagamento', 'estorno')), 0))::integer as saldo,
         max(m.criado_em) as ultimo_movimento,
         c.cobrado_em, c.cobrado_por
    from public.k10_fiado_clientes c
    left join public.k10_fiado_movimentos m on m.cliente_id = c.id
   group by c.id;
revoke all on public.k10_fiado_saldos from anon, authenticated;

/* ---------------- fiado: pagamento combinado / parcelado ---------------- */
-- Um acordo ativo por cliente. Os pagamentos recebidos depois do acordo quitam as parcelas na ordem.
create table if not exists public.k10_fiado_acordos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.k10_fiado_clientes (id),
  valor integer not null check (valor > 0),                     -- total combinado, em centavos
  parcelas jsonb not null,                                      -- [{n, valor, vencimento: 'AAAA-MM-DD'}]
  ativo boolean not null default true,
  obs text,
  criado_por text,
  criado_em timestamptz not null default now(),
  encerrado_por text,
  encerrado_em timestamptz
);
create unique index if not exists k10_fiado_acordo_ativo on public.k10_fiado_acordos (cliente_id) where ativo;
create index if not exists k10_fiado_acordos_cliente_idx on public.k10_fiado_acordos (cliente_id, criado_em desc);
alter table public.k10_fiado_acordos enable row level security;
revoke all on public.k10_fiado_acordos from anon, authenticated;

/* ---------------- cobranças: acréscimo ---------------- */
alter table public.k10_totem_cobrancas add column if not exists acrescimo integer not null default 0;
alter table public.k10_totem_cobrancas add column if not exists acrescimo_motivo text;
alter table public.k10_totem_cobrancas add column if not exists acrescimo_por text;
do $$
begin
  alter table public.k10_totem_cobrancas drop constraint if exists k10_totem_cobrancas_acrescimo_check;
  alter table public.k10_totem_cobrancas add constraint k10_totem_cobrancas_acrescimo_check check (acrescimo >= 0);
end
$$;

/* ---------------- caixa do funcionário: no máximo N abertos por loja ---------------- */
-- p_max = quantos caixas de funcionário podem ficar abertos ao mesmo tempo na loja (o CEO não conta e não é barrado).
create or replace function public.k10_caixa_balcao_abrir(p_loja text, p_email text, p_nome text, p_aberto_por text, p_troco integer, p_max integer default 2, p_ceo boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_cx public.k10_totem_caixas;
  v_n integer;
  v_nomes jsonb;
begin
  if p_loja not in ('k10', 'k11') then raise exception 'Loja inválida.'; end if;
  -- uma abertura por vez em cada loja (dois funcionários abrindo no mesmo segundo não passam do limite)
  perform pg_advisory_xact_lock(hashtext('k10_caixa_balcao_' || p_loja));
  select * into v_cx from public.k10_totem_caixas
   where tipo = 'balcao' and loja = p_loja and operador_email = lower(p_email) and fechado_em is null limit 1;
  if found then return jsonb_build_object('ok', false, 'motivo', 'ja_aberto', 'id', v_cx.id); end if;
  if not coalesce(p_ceo, false) then
    select count(*)::integer, coalesce(jsonb_agg(coalesce(x.operador_nome, x.operador_email) order by x.aberto_em), '[]'::jsonb)
      into v_n, v_nomes
      from public.k10_totem_caixas x
     where x.tipo = 'balcao' and x.loja = p_loja and x.fechado_em is null
       and not exists (select 1 from public.k10_equipe e where lower(e.email) = lower(x.operador_email) and e.papel = 'admin');
    if v_n >= greatest(coalesce(p_max, 2), 1) then
      return jsonb_build_object('ok', false, 'motivo', 'limite', 'abertos', v_nomes, 'max', greatest(coalesce(p_max, 2), 1));
    end if;
  end if;
  insert into public.k10_totem_caixas (tipo, loja, operador_email, operador_nome, aberto_por, troco_inicial)
  values ('balcao', p_loja, lower(p_email), p_nome, p_aberto_por, greatest(coalesce(p_troco, 0), 0))
  returning * into v_cx;
  return jsonb_build_object('ok', true, 'id', v_cx.id);
end
$function$;
revoke all on function public.k10_caixa_balcao_abrir(text, text, text, text, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.k10_caixa_balcao_abrir(text, text, text, text, integer, integer, boolean) to service_role;

/* ---------------- venda paga → pedido na loja certa (agora com o acréscimo) ---------------- */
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
    'surcharge', coalesce(c.acrescimo, 0), 'surchargeBy', c.acrescimo_por, 'surchargeReason', c.acrescimo_motivo,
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
