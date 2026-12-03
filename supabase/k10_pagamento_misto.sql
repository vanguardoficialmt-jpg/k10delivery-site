-- K10 Delivery · pagamento dividido (misto) no balcão · 03/12/2026
-- Uma venda do balcão pode ser paga em mais de uma forma: ex. Pix R$ 20 + Débito R$ 30, Dinheiro + Fiado.
-- A venda fica com forma = 'misto' e as partes em extras.pagamentos:
--   [{ forma: pix|debito|credito|dinheiro|fiado, valor (centavos), status: pendente|aguardando|pago|falhou, ... }]
-- As partes no Pix/cartão passam uma de cada vez na maquininha (função k10-totem).
-- Rode no SQL Editor do Supabase (pode rodar de novo sem problema).

-- 1) a venda aceita a forma 'misto'
alter table public.k10_totem_cobrancas drop constraint if exists k10_totem_cobrancas_forma_check;
alter table public.k10_totem_cobrancas add constraint k10_totem_cobrancas_forma_check
  check (forma = any (array['pix', 'debito', 'credito', 'dinheiro', 'fiado', 'misto']));

-- 2) fiado: na venda dividida entra no fiado só a parte do fiado (não o total da venda)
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
  v_valor integer;
begin
  select * into c from public.k10_totem_cobrancas where id = p_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if c.forma not in ('fiado', 'misto') then raise exception 'Esta venda não é no fiado.'; end if;
  if c.status = 'pago' then return jsonb_build_object('ok', true, 'ja', true); end if;
  if c.status <> 'aguardando' then raise exception 'Esta venda já foi encerrada.'; end if;
  if c.forma = 'misto' then
    select coalesce(sum((x->>'valor')::integer), 0)::integer into v_valor
      from jsonb_array_elements(coalesce(c.extras->'pagamentos', '[]'::jsonb)) x
     where x->>'forma' = 'fiado';
  else
    v_valor := c.total;
  end if;
  if v_valor is null or v_valor <= 0 then raise exception 'Esta venda não tem parte no fiado.'; end if;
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
    if v_saldo + v_valor > cli.limite then
      return jsonb_build_object('ok', false, 'motivo', 'acima', 'saldo', v_saldo, 'limite', cli.limite, 'disponivel', greatest(cli.limite - v_saldo, 0));
    end if;
  end if;
  insert into public.k10_fiado_movimentos (cliente_id, tipo, valor, loja, caixa_id, cobranca_id, por, autorizado_por)
  values (cli.id, 'compra', v_valor, c.loja, c.caixa_id, c.id, coalesce(c.operador_nome, c.criado_por), c.fiado_autorizado_por)
  on conflict (cobranca_id) where tipo = 'compra' do nothing;
  update public.k10_totem_cobrancas
     set status = 'pago', pago_em = now(), entregue_em = now(), entregue_por = coalesce(c.operador_nome, c.criado_por),
         mensagem = null, atualizado_em = now()
   where id = c.id;
  return jsonb_build_object('ok', true, 'saldo', v_saldo + v_valor, 'limite', cli.limite);
end
$function$;

-- 3) pedido da venda paga: pagamento 'misto' com as partes (payments) para o portal e a visão geral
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
  v_partes jsonb;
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

  v_pag := case c.forma when 'pix' then 'pix' when 'dinheiro' then 'dinheiro' when 'fiado' then 'fiado' when 'misto' then 'misto' else 'cartao' end;
  if c.forma = 'misto' then
    select jsonb_agg(jsonb_build_object('forma', x->>'forma', 'valor', (x->>'valor')::integer, 'manual', coalesce((x->>'manual')::boolean, false)))
      into v_partes
      from jsonb_array_elements(coalesce(c.extras->'pagamentos', '[]'::jsonb)) x;
  end if;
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
  if v_partes is not null then v_dados := v_dados || jsonb_build_object('payments', v_partes); end if;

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
