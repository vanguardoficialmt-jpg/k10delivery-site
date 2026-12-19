CREATE OR REPLACE FUNCTION public.k10_criar_pedido(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id uuid; v_tel text; v_linhas jsonb := '[]'::jsonb; v_l jsonb; v_key text; v_q integer;
  v_cat record; v_preco integer; v_soma integer := 0; v_fee integer; v_codigo text;
  v_needs jsonb := '{}'::jsonb; v_comp jsonb; v_pid text; v_n integer; v_prod record; v_dados jsonb;
  v_cli public.k10_clientes; v_cust jsonb; v_conta boolean := false; v_cfg jsonb; v_entrega text; v_pag text;
  v_troco integer; v_dcode text; v_custos jsonb := '{}'::jsonb; v_frete_gratis integer; v_taxa integer;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 40000 then raise exception 'Pedido inválido.'; end if;
  begin v_id := (p->>'id')::uuid; exception when others then raise exception 'Pedido inválido.'; end;
  if v_id is null then raise exception 'Pedido inválido.'; end if;
  -- reenvio do mesmo pedido: devolve o que já foi gravado (idempotente)
  if exists (select 1 from k10_pedidos where id = v_id) then
    return (select jsonb_build_object('id', id, 'code', codigo, 'total', total, 'status', status,
      'fee', (dados->>'fee')::integer, 'customer_id', dados#>>'{customer,id}', 'created', dados->>'created',
      'dateKey', dados->>'dateKey', 'deliveryCode', dados->>'deliveryCode') from k10_pedidos where id = v_id);
  end if;

  v_tel := public.k10__so_numeros(p#>>'{customer,phone}');
  if length(coalesce(trim(p#>>'{customer,name}'), '')) < 2 or length(v_tel) < 10 or length(v_tel) > 13 then
    raise exception 'Informe nome e telefone com DDD.';
  end if;
  if (select count(*) from k10_pedidos where telefone = v_tel and criado_em > now() - interval '10 minutes') >= 5 then
    raise exception 'Muitos pedidos seguidos. Aguarde alguns minutos ou chame a K10 no WhatsApp.';
  end if;
  if jsonb_typeof(p->'lines') <> 'array' or jsonb_array_length(p->'lines') = 0 or jsonb_array_length(p->'lines') > 60 then
    raise exception 'Carrinho vazio.';
  end if;
  if not exists (select 1 from k10_catalogo) then raise exception 'A loja ainda está sendo preparada. Tente de novo em instantes.'; end if;
  v_entrega := case when p->>'delivery' = 'retirada' then 'retirada' else 'entrega' end;
  v_pag := case when p->>'payment' in ('pix','cartao','dinheiro') then p->>'payment' else 'pix' end;

  for v_l in select * from jsonb_array_elements(p->'lines') loop
    if jsonb_typeof(v_l) <> 'object' then raise exception 'Pedido inválido.'; end if;
    v_key := coalesce(v_l->>'key', '');
    begin v_q := (v_l->>'q')::integer; exception when others then v_q := null; end;
    if v_q is null or v_q < 1 or v_q > 500 then raise exception 'Quantidade inválida.'; end if;
    select * into v_cat from k10_catalogo where id = substr(v_key, 3)
      and tipo = case left(v_key, 2) when 'p:' then 'p' when 'c:' then 'c' else '?' end;
    if not found then raise exception 'Produto indisponível: %', left(coalesce(v_l->>'name', v_key), 60); end if;
    if v_cat.tipo = 'p' then
      if coalesce(v_cat.publico->>'active', 'true') = 'false' then raise exception 'Produto indisponível: %', v_cat.publico->>'name'; end if;
      v_preco := (v_cat.publico->>'price10')::integer;
      v_needs := jsonb_set(v_needs, array[v_cat.id], to_jsonb(coalesce((v_needs->>v_cat.id)::integer, 0) + v_q));
    else
      if coalesce(v_cat.publico->>'enabled', 'true') = 'false' then raise exception 'Combo indisponível: %', v_cat.publico->>'name'; end if;
      v_preco := (v_cat.publico->>'price')::integer;
      for v_comp in select * from jsonb_array_elements(coalesce(v_cat.publico->'items', '[]'::jsonb)) loop
        v_pid := v_comp->>0; v_n := coalesce((v_comp->>1)::integer, 1) * v_q;
        v_needs := jsonb_set(v_needs, array[v_pid], to_jsonb(coalesce((v_needs->>v_pid)::integer, 0) + v_n));
      end loop;
    end if;
    if v_preco is null or v_preco <= 0 then raise exception 'Produto sem preço: %', v_cat.publico->>'name'; end if;
    v_soma := v_soma + v_preco * v_q;
    -- a linha gravada só tem campos conhecidos, com quantidade inteira e preço do catálogo
    v_linhas := v_linhas || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'key', v_key, 'q', v_q, 'price', v_preco, 'name', coalesce(v_cat.publico->>'name', left(v_l->>'name', 80)),
      'photo', case when jsonb_typeof(v_l->'photo') = 'string' and length(v_l->>'photo') <= 200 then v_l->'photo' end,
      'components', case when jsonb_typeof(v_l->'components') = 'array' and octet_length((v_l->'components')::text) <= 4000 then v_l->'components' end,
      'flavors', case when jsonb_typeof(v_l->'flavors') in ('array','object') and octet_length((v_l->'flavors')::text) <= 2000 then v_l->'flavors' end)));
  end loop;

  for v_pid, v_n in select key, value::integer from jsonb_each_text(v_needs) loop
    select * into v_prod from k10_catalogo where id = v_pid and tipo = 'p' for update;
    if found then
      if jsonb_typeof(v_prod.publico->'stock10') = 'number' then
        if (v_prod.publico->>'stock10')::integer < v_n then raise exception 'Estoque insuficiente: %', v_prod.publico->>'name'; end if;
        update k10_catalogo set publico = jsonb_set(publico, '{stock10}', to_jsonb((publico->>'stock10')::integer - v_n)) where id = v_pid;
      end if;
      -- custo do momento da venda, para o relatório do mês não mudar depois (C48)
      if jsonb_typeof(v_prod.privado->'cost') = 'number' then v_custos := v_custos || jsonb_build_object(v_pid, v_prod.privado->'cost'); end if;
    end if;
  end loop;

  -- cliente: conta só pelo token; visitante nunca é "ligado" a uma conta pelo telefone (C12)
  v_cust := jsonb_strip_nulls(jsonb_build_object(
    'name', left(trim(p#>>'{customer,name}'), 80), 'phone', left(p#>>'{customer,phone}', 20),
    'street', left(p#>>'{customer,street}', 120), 'number', left(p#>>'{customer,number}', 20),
    'neighborhood', left(p#>>'{customer,neighborhood}', 80), 'reference', left(p#>>'{customer,reference}', 140)));
  v_cli := public.k10__cliente_por_token(p->>'_tok');
  if v_cli.id is not null then
    v_conta := true;
  else
    select * into v_cli from k10_clientes where telefone = v_tel;
    if not found then
      insert into k10_clientes (id, telefone, dados)
      values (gen_random_uuid()::text, v_tel, v_cust || jsonb_build_object('status', 'pendente', 'created', public.k10__agora()->>'created'))
      returning * into v_cli;
      update k10_clientes set dados = dados || jsonb_build_object('id', id, 'code', codigo) where id = v_cli.id;
    end if;
  end if;
  v_cust := v_cust || jsonb_build_object('id', v_cli.id, 'viaConta', v_conta);

  -- taxa de entrega calculada aqui, com a mesma regra do site (C65)
  select dados into v_cfg from k10_estado where chave = 'settings';
  v_taxa := coalesce((v_cfg->>'fee')::integer, 700);
  v_frete_gratis := coalesce((v_cfg->>'freeShipping')::integer, 15000);
  v_fee := case when v_entrega = 'retirada' then 0
                when v_frete_gratis > 0 and v_soma >= v_frete_gratis then 0
                else greatest(v_taxa, 0) end;

  begin v_troco := (p->>'changeFor')::integer; exception when others then v_troco := 0; end;
  v_troco := case when v_pag = 'dinheiro' then least(greatest(coalesce(v_troco, 0), 0), 100000) else 0 end;
  v_dcode := case when coalesce(p->>'deliveryCode', '') ~ '^[0-9]{4}$' then p->>'deliveryCode'
                  else lpad((floor(random() * 9000) + 1000)::int::text, 4, '0') end;
  v_codigo := 'K' || lpad(nextval('k10_pedido_seq')::text, 5, '0');

  v_dados := public.k10__agora() || jsonb_build_object(
    'id', v_id, 'code', v_codigo, 'lines', v_linhas, 'total', v_soma, 'fee', v_fee, 'needs', v_needs, 'costs', v_custos,
    'status', 'pendente', 'origin', 'site', 'unit', 'k10', 'delivery', v_entrega, 'payment', v_pag,
    'changeFor', v_troco, 'deliveryCode', v_dcode, 'customer', v_cust,
    'sellerId', null, 'shiftId', null, 'driverId', null, 'approvedBy', null, 'approvedAt', null, 'canceledBy', null, 'rating', null);

  insert into k10_pedidos (id, codigo, status, total, telefone, dados)
  values (v_id, v_codigo, 'pendente', v_soma, v_tel, v_dados);

  return jsonb_build_object('id', v_id, 'code', v_codigo, 'total', v_soma, 'fee', v_fee, 'status', 'pendente',
    'customer_id', v_cli.id, 'created', v_dados->>'created', 'dateKey', v_dados->>'dateKey', 'deliveryCode', v_dcode);
end $function$
