-- K10 · Gestão do fiado e caixinha ↔ lata (05/12/2026)
-- Rodar uma vez no Supabase (SQL Editor). Pode rodar de novo sem problema. Não apaga nada.
--
-- 1) Cada compra no fiado ganha uma DATA DE PAGAMENTO (vencimento). Sem data, vale o prazo padrão (30 dias,
--    o CEO muda na aba Fiado). As compras que já existiam ganham criação + prazo.
-- 2) Dívida antiga: o CEO cadastra que o cliente já deve um valor à K10, sem lançar mercadoria (não mexe no
--    estoque e não vira venda). Pode dizer quanto daquele valor é lucro.
-- 3) Fiado lançado pelo CEO no portal: produtos + "valor a mais" (lucro do fiado) + data de pagamento.
--    Vira venda do balcão no fiado, baixa o estoque e entra no saldo do cliente.
-- 4) O balcão grava a data de pagamento logo depois da venda no fiado (só nas 3 primeiras horas; depois, só o CEO).
-- 5) Caixinha ↔ lata (k10_embalagens): o CEO vê, liga e desliga pelo portal.
-- O dinheiro do fiado só conta como venda no dia em que é pago: isso é feito na Visão geral (o banco só guarda).

/* ---------------- 1) colunas novas ---------------- */
alter table public.k10_fiado_movimentos add column if not exists vencimento date;
alter table public.k10_fiado_movimentos add column if not exists custo integer;
alter table public.k10_fiado_movimentos add column if not exists origem text;
alter table public.k10_fiado_movimentos add column if not exists vencimento_por text;
do $$ begin
  alter table public.k10_fiado_movimentos add constraint k10_fiado_movimentos_custo_check check (custo is null or (custo >= 0 and custo <= valor));
exception when duplicate_object then null; end $$;

/* prazo padrão do fiado (dias) */
create table if not exists public.k10_fiado_config (
  id smallint primary key default 1 check (id = 1),
  prazo_dias integer not null default 30 check (prazo_dias between 1 and 365),
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
insert into public.k10_fiado_config (id) values (1) on conflict (id) do nothing;
alter table public.k10_fiado_config enable row level security;
revoke all on public.k10_fiado_config from anon, authenticated;

/* compra sem data ganha a data padrão; origem diz de onde veio */
create or replace function public.k10__fiado_venc_padrao()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.tipo = 'compra' then
    if new.vencimento is null then
      new.vencimento := (coalesce(new.criado_em, now()) at time zone 'America/Cuiaba')::date
                        + coalesce((select prazo_dias from public.k10_fiado_config where id = 1), 30);
    end if;
    if new.origem is null then
      new.origem := case when new.cobranca_id is null then 'divida' else 'venda' end;
    end if;
  end if;
  return new;
end
$function$;
revoke all on function public.k10__fiado_venc_padrao() from public, anon, authenticated;
drop trigger if exists k10_fiado_venc_padrao on public.k10_fiado_movimentos;
create trigger k10_fiado_venc_padrao before insert on public.k10_fiado_movimentos
  for each row execute function public.k10__fiado_venc_padrao();

update public.k10_fiado_movimentos
   set vencimento = coalesce(vencimento, (criado_em at time zone 'America/Cuiaba')::date
                    + coalesce((select prazo_dias from public.k10_fiado_config where id = 1), 30)),
       origem = coalesce(origem, case when cobranca_id is null then 'divida' else 'venda' end)
 where tipo = 'compra' and (vencimento is null or origem is null);

/* ---------------- quem está chamando (e-mail, nome e papel da equipe) ---------------- */
create or replace function public.k10__quem()
returns table (email text, nome text, papel text)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select e.email, coalesce(nullif(e.nome, ''), e.login, e.email), e.papel
    from public.k10_equipe e
    join auth.users u on lower(u.email) = lower(e.email)
   where e.ativo and u.id = auth.uid() and u.email_confirmed_at is not null
   limit 1
$function$;
revoke all on function public.k10__quem() from public, anon, authenticated;

create or replace function public.k10__hoje()
returns date language sql stable as $function$ select (now() at time zone 'America/Cuiaba')::date $function$;

/* ---------------- tudo do fiado para o CEO (aba Fiado e Visão geral) ---------------- */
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
        'pago_em', m.pago_em, 'vencimento', m.vencimento, 'custo', m.custo, 'origem', m.origem,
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

/* ---------------- dívida antiga: o cliente deve à K10 sem mercadoria ---------------- */
create or replace function public.k10_fiado_divida(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  eu record;
  v_cli uuid;
  v_nome text;
  v_tel text;
  v_lim integer;
  v_valor integer;
  v_lucro integer;
  v_venc date;
  v_id uuid;
begin
  select * into eu from public.k10__quem();
  if eu.papel is distinct from 'admin' then raise exception 'Só o CEO lança dívida antiga.' using errcode = '42501'; end if;
  v_valor := nullif(p->>'valor', '')::numeric::integer;
  if v_valor is null or v_valor <= 0 or v_valor > 100000000 then raise exception 'Valor da dívida inválido.'; end if;
  if nullif(p->>'lucro', '') is not null then
    v_lucro := (p->>'lucro')::numeric::integer;
    if v_lucro < 0 or v_lucro > v_valor then raise exception 'O lucro tem que ficar entre zero e o valor da dívida.'; end if;
  end if;
  if nullif(p->>'vencimento', '') is not null then
    v_venc := (p->>'vencimento')::date;
    if v_venc < public.k10__hoje() - 365 or v_venc > public.k10__hoje() + 366 then raise exception 'Data de pagamento inválida.'; end if;
  end if;

  if nullif(p->>'cliente_id', '') is not null then
    v_cli := (p->>'cliente_id')::uuid;
    perform 1 from public.k10_fiado_clientes where id = v_cli;
    if not found then raise exception 'Cliente não encontrado.'; end if;
  else
    v_nome := btrim(coalesce(p->>'nome', ''));
    if length(v_nome) < 2 or length(v_nome) > 60 then raise exception 'Informe o nome do cliente.'; end if;
    v_tel := regexp_replace(coalesce(p->>'telefone', ''), '\D', '', 'g');
    if length(v_tel) in (12, 13) and v_tel like '55%' then v_tel := substr(v_tel, 3); end if;
    if v_tel = '' then v_tel := null;
    elsif length(v_tel) not in (10, 11) then raise exception 'Telefone inválido. Use DDD + número (ex.: 65 99999-0000).'; end if;
    v_lim := coalesce(nullif(p->>'limite', '')::numeric::integer, 0);
    if v_lim < 0 then raise exception 'Limite inválido.'; end if;
    begin
      insert into public.k10_fiado_clientes (nome, telefone, obs, limite, liberado_por, liberado_em, criado_por)
      values (v_nome, v_tel, nullif(btrim(coalesce(p->>'cliente_obs', '')), ''), v_lim,
              case when v_lim > 0 then eu.nome end, case when v_lim > 0 then now() end, eu.nome)
      returning id into v_cli;
    exception when unique_violation then
      raise exception 'Já existe um cliente do fiado com este telefone.';
    end;
  end if;

  insert into public.k10_fiado_movimentos (cliente_id, tipo, valor, loja, por, autorizado_por, obs, vencimento, custo, origem, vencimento_por)
  values (v_cli, 'compra', v_valor, case when p->>'loja' = 'k11' then 'k11' else 'k10' end, eu.nome, eu.nome,
          coalesce(nullif(btrim(coalesce(p->>'obs', '')), ''), 'Dívida anterior (sem mercadoria)'),
          v_venc, case when v_lucro is null then null else v_valor - v_lucro end, 'divida', eu.nome)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'cliente_id', v_cli, 'movimento_id', v_id);
end
$function$;
revoke all on function public.k10_fiado_divida(jsonb) from public, anon;
grant execute on function public.k10_fiado_divida(jsonb) to authenticated;

/* ---------------- fiado lançado pelo CEO: produtos + valor a mais + data ---------------- */
create or replace function public.k10_fiado_lancar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  eu record;
  cli record;
  v_loja text;
  v_itens jsonb := '[]'::jsonb;
  v_sub integer := 0;
  it jsonb;
  v_prod record;
  v_q integer;
  v_preco integer;
  v_acr integer;
  v_total integer;
  v_venc date;
  v_id uuid := gen_random_uuid();
  v_cod text;
begin
  select * into eu from public.k10__quem();
  if eu.papel is distinct from 'admin' then raise exception 'Só o CEO lança fiado pelo portal.' using errcode = '42501'; end if;
  select * into cli from public.k10_fiado_clientes where id = nullif(p->>'cliente_id', '')::uuid;
  if not found then raise exception 'Escolha o cliente do fiado.'; end if;
  v_loja := case when p->>'loja' = 'k11' then 'k11' else 'k10' end;
  if jsonb_typeof(p->'itens') is distinct from 'array' or jsonb_array_length(p->'itens') = 0 then
    raise exception 'Escolha pelo menos um produto.';
  end if;
  if jsonb_array_length(p->'itens') > 60 then raise exception 'Produtos demais numa venda só.'; end if;
  for it in select * from jsonb_array_elements(p->'itens') loop
    v_q := nullif(it->>'q', '')::numeric::integer;
    if v_q is null or v_q < 1 or v_q > 500 then raise exception 'Quantidade inválida.'; end if;
    select * into v_prod from public.k10_catalogo where id = it->>'id' and tipo = 'p';
    if not found then raise exception 'Produto não encontrado: %', it->>'id'; end if;
    v_preco := case when v_loja = 'k11'
      then coalesce((v_prod.privado->>'price11')::numeric::integer, (v_prod.publico->>'price10')::numeric::integer, (v_prod.publico->>'price')::numeric::integer)
      else coalesce((v_prod.publico->>'price10')::numeric::integer, (v_prod.publico->>'price')::numeric::integer) end;
    if v_preco is null or v_preco < 0 then raise exception 'Produto sem preço: %', v_prod.publico->>'name'; end if;
    v_itens := v_itens || jsonb_build_array(jsonb_build_object('id', v_prod.id, 'q', v_q, 'nome', v_prod.publico->>'name', 'preco', v_preco, 'total', v_preco * v_q));
    v_sub := v_sub + v_preco * v_q;
  end loop;
  v_acr := coalesce(nullif(p->>'acrescimo', '')::numeric::integer, 0);
  if v_acr < 0 or v_acr > 10000000 then raise exception 'Valor a mais inválido.'; end if;
  v_total := v_sub + v_acr;
  if v_total <= 0 then raise exception 'A venda ficou sem valor.'; end if;
  if v_total > 2000000 then raise exception 'Venda no fiado acima de R$ 20.000,00.'; end if;
  if nullif(p->>'vencimento', '') is not null then
    v_venc := (p->>'vencimento')::date;
    if v_venc < public.k10__hoje() then raise exception 'A data de pagamento não pode ser no passado.'; end if;
    if v_venc > public.k10__hoje() + 366 then raise exception 'Data de pagamento longe demais.'; end if;
  end if;

  insert into public.k10_totem_cobrancas (
    id, status, forma, total, itens, extras, criado_por, criado_em, pago_em, entregue_em, entregue_por, atualizado_em,
    loja, canal, operador_email, operador_nome, subtotal, desconto, fiado_cliente_id, fiado_autorizado_por,
    acrescimo, acrescimo_motivo, acrescimo_por)
  values (
    v_id, 'pago', 'fiado', v_total, v_itens, jsonb_build_object('origem', 'portal_ceo'), eu.nome, now(), now(), now(), eu.nome, now(),
    v_loja, 'balcao', eu.email, eu.nome, v_sub, 0, cli.id, eu.nome,
    v_acr, case when v_acr > 0 then coalesce(nullif(btrim(coalesce(p->>'acrescimo_motivo', '')), ''), 'Valor a mais do fiado') end,
    case when v_acr > 0 then eu.nome end)
  returning codigo into v_cod;

  insert into public.k10_fiado_movimentos (cliente_id, tipo, valor, loja, cobranca_id, por, autorizado_por, obs, vencimento, origem, vencimento_por)
  values (cli.id, 'compra', v_total, v_loja, v_id, eu.nome, eu.nome, nullif(btrim(coalesce(p->>'obs', '')), ''), v_venc, 'portal', eu.nome);

  perform public.k10_totem_registrar(v_id);     -- pedido no portal + baixa do estoque (igual ao balcão)
  return jsonb_build_object('ok', true, 'id', v_id, 'codigo', v_cod, 'total', v_total,
                            'saldo', (select saldo from public.k10_fiado_saldos where id = cli.id));
end
$function$;
revoke all on function public.k10_fiado_lancar(jsonb) from public, anon;
grant execute on function public.k10_fiado_lancar(jsonb) to authenticated;

/* ---------------- data de pagamento de uma ou mais compras ----------------
   p_ids: id do movimento OU id da venda (cobrança). CEO muda qualquer uma; o funcionário só a da venda que acabou de fazer. */
create or replace function public.k10_fiado_vencimento(p_ids uuid[], p_data date)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  eu record;
  m record;
  n integer := 0;
begin
  select * into eu from public.k10__quem();
  if eu.papel is null then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  if p_data is null or p_data < public.k10__hoje() - 365 or p_data > public.k10__hoje() + 366 then raise exception 'Data de pagamento inválida.'; end if;
  if p_ids is null or array_length(p_ids, 1) is null or array_length(p_ids, 1) > 500 then raise exception 'Nada para mudar.'; end if;
  for m in select * from public.k10_fiado_movimentos where tipo = 'compra' and (id = any(p_ids) or cobranca_id = any(p_ids)) for update loop
    if eu.papel <> 'admin' then
      if m.criado_em < now() - interval '3 hours' then raise exception 'Só o CEO muda a data de pagamento de um fiado antigo.'; end if;
      if p_data < public.k10__hoje() then raise exception 'A data de pagamento não pode ser no passado.'; end if;
    end if;
    update public.k10_fiado_movimentos set vencimento = p_data, vencimento_por = eu.nome where id = m.id;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Fiado não encontrado.'; end if;
  return jsonb_build_object('ok', true, 'alterados', n, 'vencimento', p_data);
end
$function$;
revoke all on function public.k10_fiado_vencimento(uuid[], date) from public, anon;
grant execute on function public.k10_fiado_vencimento(uuid[], date) to authenticated;

/* ---------------- prazo padrão: qualquer um da equipe lê; só o CEO muda ---------------- */
create or replace function public.k10_fiado_prazo(p_dias integer default null)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  eu record;
begin
  select * into eu from public.k10__quem();
  if eu.papel is null then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  if p_dias is not null then
    if eu.papel <> 'admin' then raise exception 'Só o CEO muda o prazo do fiado.' using errcode = '42501'; end if;
    if p_dias < 1 or p_dias > 365 then raise exception 'Prazo de 1 a 365 dias.'; end if;
    update public.k10_fiado_config set prazo_dias = p_dias, atualizado_em = now(), atualizado_por = eu.nome where id = 1;
  end if;
  return coalesce((select prazo_dias from public.k10_fiado_config where id = 1), 30);
end
$function$;
revoke all on function public.k10_fiado_prazo(integer) from public, anon;
grant execute on function public.k10_fiado_prazo(integer) to authenticated;

/* ---------------- caixinha ↔ lata ---------------- */
-- o CEO lê a lista direto (só leitura); ligar e desligar pelas funções abaixo
grant select on public.k10_embalagens to authenticated;
drop policy if exists k10_embalagens_ceo_ler on public.k10_embalagens;
create policy k10_embalagens_ceo_ler on public.k10_embalagens for select to authenticated using (public.k10_papel() = 'admin');

-- p_modo 'total': a lata já tem o total de latas (caixinhas fechadas inclusas) → caixinhas = latas ÷ qtd
-- p_modo 'separado': latas avulsas e caixinhas contadas separado → latas = avulsas + caixinhas × qtd
create or replace function public.k10_embalagem_ligar(p_pack text, p_base text, p_qtd integer, p_modo text default 'total')
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_pack record;
  v_base record;
  v_b10 integer;
  v_b11 integer;
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Só o CEO liga caixinha e lata.' using errcode = '42501'; end if;
  if p_pack is null or p_base is null or p_pack = p_base then raise exception 'Escolha a caixinha e a unidade (produtos diferentes).'; end if;
  if p_qtd is null or p_qtd < 2 or p_qtd > 200 then raise exception 'Quantidade por caixinha: de 2 a 200.'; end if;
  if exists (select 1 from public.k10_embalagens where pack_id = p_base) then raise exception 'A unidade escolhida já é uma caixinha de outro produto.'; end if;
  if exists (select 1 from public.k10_embalagens where base_id = p_pack) then raise exception 'A caixinha escolhida já é a unidade de outra caixinha.'; end if;
  select * into v_pack from public.k10_catalogo where id = p_pack and tipo = 'p' for update;
  if not found then raise exception 'Caixinha não encontrada.'; end if;
  select * into v_base from public.k10_catalogo where id = p_base and tipo = 'p' for update;
  if not found then raise exception 'Unidade não encontrada.'; end if;

  perform set_config('k10.emb', '1', true);      -- o gatilho k10__embalagem não mexe enquanto ajusta
  insert into public.k10_embalagens (pack_id, base_id, qtd) values (p_pack, p_base, p_qtd)
  on conflict (pack_id) do update set base_id = excluded.base_id, qtd = excluded.qtd;

  if jsonb_typeof(v_base.publico->'stock10') = 'number' then
    v_b10 := (v_base.publico->>'stock10')::numeric::integer;
    if p_modo = 'separado' and jsonb_typeof(v_pack.publico->'stock10') = 'number' then
      v_b10 := v_b10 + (v_pack.publico->>'stock10')::numeric::integer * p_qtd;
      update public.k10_catalogo set publico = jsonb_set(publico, '{stock10}', to_jsonb(v_b10)) where id = p_base and tipo = 'p';
    end if;
    update public.k10_catalogo set publico = jsonb_set(publico, '{stock10}', to_jsonb(v_b10 / p_qtd)) where id = p_pack and tipo = 'p';
  end if;
  if jsonb_typeof(v_base.privado->'stock11') = 'number' then
    v_b11 := (v_base.privado->>'stock11')::numeric::integer;
    if p_modo = 'separado' and jsonb_typeof(v_pack.privado->'stock11') = 'number' then
      v_b11 := v_b11 + (v_pack.privado->>'stock11')::numeric::integer * p_qtd;
      update public.k10_catalogo set privado = jsonb_set(privado, '{stock11}', to_jsonb(v_b11)) where id = p_base and tipo = 'p';
    end if;
    update public.k10_catalogo set privado = jsonb_set(privado, '{stock11}', to_jsonb(v_b11 / p_qtd)) where id = p_pack and tipo = 'p';
  end if;
  perform set_config('k10.emb', '', true);
  return jsonb_build_object('ok', true, 'pack', p_pack, 'base', p_base, 'qtd', p_qtd, 'unidades_k10', v_b10, 'unidades_k11', v_b11);
end
$function$;
revoke all on function public.k10_embalagem_ligar(text, text, integer, text) from public, anon;
grant execute on function public.k10_embalagem_ligar(text, text, integer, text) to authenticated;

create or replace function public.k10_embalagem_desligar(p_pack text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Só o CEO desliga caixinha e lata.' using errcode = '42501'; end if;
  delete from public.k10_embalagens where pack_id = p_pack;
  if not found then raise exception 'Essa caixinha não estava ligada.'; end if;
  return jsonb_build_object('ok', true);
end
$function$;
revoke all on function public.k10_embalagem_desligar(text) from public, anon;
grant execute on function public.k10_embalagem_desligar(text) to authenticated;
