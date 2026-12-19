-- K10 Delivery · Taxa de entrega pela distância (19/12/2026)
-- Tabela do CEO: faixas de 1 km até 10 km, com valor para Dia parado, Normal e Movimentado.
-- O modo sai sozinho pelo movimento (pedidos de entrega do site em andamento), e o CEO pode fixar um modo.
-- Distância pela rua (calculada na função k10-taxa-entrega) ou, se a rota falhar, linha reta × fatorRua.
-- Acima da última faixa: fora da área (não deixa pedir). Sem frete grátis.

create table if not exists public.k10_taxa_entrega (
  id smallint primary key default 1 check (id = 1),
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.k10_taxa_entrega enable row level security;

insert into public.k10_taxa_entrega (id, dados, atualizado_por)
values (1, jsonb_build_object(
  'ativo', true,
  'origem', jsonb_build_object('lat', -15.5484082, 'lng', -56.0335975, 'nome', 'K10 · Av. Maria Auxiliadora Grisolia'),
  'fatorRua', 1.3,
  'modoFixo', 'auto',
  'movimento', jsonb_build_object('normalA', 3, 'movimentadoA', 6, 'horas', 6),
  'faixas', '[
    {"ate": 1,  "parado": 1000, "normal": 1200, "movimentado": 1500},
    {"ate": 2,  "parado": 1200, "normal": 1500, "movimentado": 1800},
    {"ate": 3,  "parado": 1400, "normal": 1700, "movimentado": 2000},
    {"ate": 4,  "parado": 1600, "normal": 1900, "movimentado": 2200},
    {"ate": 5,  "parado": 1800, "normal": 2000, "movimentado": 2500},
    {"ate": 6,  "parado": 3000, "normal": 3200, "movimentado": 3500},
    {"ate": 7,  "parado": 3500, "normal": 3700, "movimentado": 4000},
    {"ate": 8,  "parado": 4000, "normal": 4200, "movimentado": 4500},
    {"ate": 9,  "parado": 4300, "normal": 4500, "movimentado": 4800},
    {"ate": 10, "parado": 4500, "normal": 4800, "movimentado": 5000}
  ]'::jsonb), 'André · CEO (tabela de 19/12/2026)')
on conflict (id) do nothing;

create table if not exists public.k10_taxa_cotacoes (
  id uuid primary key default gen_random_uuid(),
  lat double precision not null,
  lng double precision not null,
  km numeric(7,2),
  km_reta numeric(7,2),
  fonte text,
  modo text,
  andamento integer,
  taxa integer,
  fora boolean not null default false,
  criado_em timestamptz not null default now()
);
alter table public.k10_taxa_cotacoes enable row level security;
create index if not exists k10_taxa_cotacoes_criado on public.k10_taxa_cotacoes (criado_em);

-- distância em linha reta (km)
create or replace function public.k10__km_reta(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path to 'public' as $$
  select 2 * 6371.0088 * asin(least(1, sqrt(power(sin(radians(lat2 - lat1) / 2), 2)
       + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;

create or replace function public.k10__taxa_cfg()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select dados from public.k10_taxa_entrega where id = 1
$$;

-- modo do momento: fixo pelo CEO ou pelo número de entregas do site em andamento
create or replace function public.k10__taxa_modo(p_cfg jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_n integer; v_h integer; v_a integer; v_b integer; v_fixo text;
begin
  v_h := least(greatest(coalesce((p_cfg #>> '{movimento,horas}')::integer, 6), 1), 48);
  select count(*)::integer into v_n from public.k10_pedidos
   where criado_em > now() - make_interval(hours => v_h)
     and dados->>'origin' = 'site' and coalesce(dados->>'delivery', 'entrega') = 'entrega'
     and status not in ('entregue', 'retirado', 'cancelado', 'recusado');
  v_fixo := coalesce(p_cfg->>'modoFixo', 'auto');
  if v_fixo in ('parado', 'normal', 'movimentado') then
    return jsonb_build_object('modo', v_fixo, 'andamento', v_n, 'fixo', true);
  end if;
  v_a := coalesce((p_cfg #>> '{movimento,normalA}')::integer, 3);
  v_b := coalesce((p_cfg #>> '{movimento,movimentadoA}')::integer, 6);
  return jsonb_build_object('modo', case when v_n >= v_b then 'movimentado' when v_n >= v_a then 'normal' else 'parado' end,
                            'andamento', v_n, 'fixo', false);
end $$;

-- valor da faixa (null = fora da área)
create or replace function public.k10__taxa_valor(p_cfg jsonb, p_km numeric, p_modo text)
returns integer language plpgsql immutable set search_path to 'public' as $$
declare v_f jsonb;
begin
  for v_f in select value from jsonb_array_elements(coalesce(p_cfg->'faixas', '[]'::jsonb)) order by (value->>'ate')::numeric loop
    if p_km <= (v_f->>'ate')::numeric then return greatest(coalesce((v_f->>p_modo)::integer, 0), 0); end if;
  end loop;
  return null;
end $$;

-- cotação: grava e devolve km, taxa e se está fora da área (uso interno: função k10-taxa-entrega e k10_criar_pedido)
create or replace function public.k10__taxa_cotar(p_lat double precision, p_lng double precision, p_km_rua numeric default null, p_gravar boolean default true)
returns jsonb language plpgsql volatile security definer set search_path to 'public' as $$
declare v_cfg jsonb; v_reta numeric; v_km numeric; v_fonte text; v_m jsonb; v_taxa integer; v_id uuid; v_max numeric;
begin
  v_cfg := public.k10__taxa_cfg();
  if v_cfg is null or coalesce((v_cfg->>'ativo')::boolean, false) = false then return jsonb_build_object('ativo', false); end if;
  if p_lat is null or p_lng is null
     or abs(p_lat - (v_cfg #>> '{origem,lat}')::double precision) > 1
     or abs(p_lng - (v_cfg #>> '{origem,lng}')::double precision) > 1 then
    raise exception 'Local da entrega inválido. Marque o ponto no mapa de novo.';
  end if;
  v_reta := round(public.k10__km_reta((v_cfg #>> '{origem,lat}')::double precision, (v_cfg #>> '{origem,lng}')::double precision, p_lat, p_lng)::numeric, 2);
  -- distância pela rua só vale se fizer sentido (não menor que a linha reta, nem absurda)
  if p_km_rua is not null and p_km_rua >= v_reta * 0.97 and p_km_rua <= v_reta * 4 + 2 then
    v_km := round(p_km_rua, 2); v_fonte := 'rua';
  else
    v_km := round(v_reta * least(greatest(coalesce((v_cfg->>'fatorRua')::numeric, 1.3), 1), 2), 2); v_fonte := 'reta';
  end if;
  v_m := public.k10__taxa_modo(v_cfg);
  v_taxa := public.k10__taxa_valor(v_cfg, v_km, v_m->>'modo');
  select max((f->>'ate')::numeric) into v_max from jsonb_array_elements(coalesce(v_cfg->'faixas', '[]'::jsonb)) f;
  if p_gravar then
    insert into public.k10_taxa_cotacoes (lat, lng, km, km_reta, fonte, modo, andamento, taxa, fora)
    values (p_lat, p_lng, v_km, v_reta, v_fonte, v_m->>'modo', (v_m->>'andamento')::integer, v_taxa, v_taxa is null)
    returning id into v_id;
    delete from public.k10_taxa_cotacoes where criado_em < now() - interval '3 days';
  end if;
  return jsonb_build_object('ativo', true, 'id', v_id, 'km', v_km, 'kmReta', v_reta, 'fonte', v_fonte,
    'modo', v_m->>'modo', 'andamento', (v_m->>'andamento')::integer, 'taxa', v_taxa, 'fora', v_taxa is null, 'maxKm', v_max);
end $$;

-- site: está ligada? até quantos km?
create or replace function public.k10_taxa_entrega_info()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_cfg jsonb; v_max numeric;
begin
  v_cfg := public.k10__taxa_cfg();
  if v_cfg is null or coalesce((v_cfg->>'ativo')::boolean, false) = false then return jsonb_build_object('ativo', false); end if;
  select max((f->>'ate')::numeric) into v_max from jsonb_array_elements(coalesce(v_cfg->'faixas', '[]'::jsonb)) f;
  return jsonb_build_object('ativo', true, 'maxKm', v_max);
end $$;

-- site (reserva, quando a função da rota não responde): cotação em linha reta × fator
create or replace function public.k10_taxa_entrega_cotar(p_lat double precision, p_lng double precision)
returns jsonb language plpgsql volatile security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if (select count(*) from public.k10_taxa_cotacoes where criado_em > now() - interval '1 minute') > 120 then
    raise exception 'Muitas consultas agora. Tente de novo em instantes.';
  end if;
  v := public.k10__taxa_cotar(p_lat, p_lng, null, true);
  return v - 'modo' - 'andamento' - 'kmReta';
end $$;

-- portal: ler (só CEO)
create or replace function public.k10_taxa_entrega_ler()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_t public.k10_taxa_entrega;
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Somente o CEO.'; end if;
  select * into v_t from public.k10_taxa_entrega where id = 1;
  return jsonb_build_object('cfg', v_t.dados, 'agora', public.k10__taxa_modo(v_t.dados),
    'atualizado_em', v_t.atualizado_em, 'atualizado_por', v_t.atualizado_por,
    'cotacoes24h', (select count(*) from public.k10_taxa_cotacoes where criado_em > now() - interval '24 hours'));
end $$;

-- portal: salvar (só CEO), com conferência de cada campo
create or replace function public.k10_taxa_entrega_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path to 'public' as $$
declare v_old jsonb; v_novo jsonb; v_f jsonb; v_faixas jsonb := '[]'::jsonb; v_ant numeric := 0; v_ate numeric; v_m text;
  v_val integer; v_linha jsonb; v_na integer; v_nb integer; v_h integer; v_fixo text; v_fator numeric; v_nome text;
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Somente o CEO.'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Dados inválidos.'; end if;
  select dados into v_old from public.k10_taxa_entrega where id = 1;
  if jsonb_typeof(p->'faixas') <> 'array' or jsonb_array_length(p->'faixas') < 1 or jsonb_array_length(p->'faixas') > 30 then
    raise exception 'A tabela precisa ter de 1 a 30 faixas.';
  end if;
  for v_f in select value from jsonb_array_elements(p->'faixas') loop
    begin v_ate := round((v_f->>'ate')::numeric, 2); exception when others then v_ate := null; end;
    if v_ate is null or v_ate <= v_ant or v_ate > 60 then
      raise exception 'Confira os km da tabela: cada faixa precisa ir mais longe que a anterior (até 60 km).';
    end if;
    v_linha := jsonb_build_object('ate', v_ate);
    foreach v_m in array array['parado', 'normal', 'movimentado'] loop
      begin v_val := (v_f->>v_m)::integer; exception when others then v_val := null; end;
      if v_val is null or v_val < 0 or v_val > 100000 then
        raise exception 'Valor inválido na faixa até % km.', replace(v_ate::text, '.', ',');
      end if;
      v_linha := v_linha || jsonb_build_object(v_m, v_val);
    end loop;
    v_faixas := v_faixas || jsonb_build_array(v_linha);
    v_ant := v_ate;
  end loop;
  begin v_na := (p #>> '{movimento,normalA}')::integer; v_nb := (p #>> '{movimento,movimentadoA}')::integer; v_h := (p #>> '{movimento,horas}')::integer;
  exception when others then v_na := null; end;
  if v_na is null or v_nb is null or v_h is null or v_na < 1 or v_nb <= v_na or v_nb > 500 or v_h < 1 or v_h > 48 then
    raise exception 'Confira o movimento: "Movimentado a partir de" precisa ser maior que "Normal a partir de".';
  end if;
  v_fixo := coalesce(p->>'modoFixo', 'auto');
  if v_fixo not in ('auto', 'parado', 'normal', 'movimentado') then raise exception 'Modo inválido.'; end if;
  begin v_fator := round(coalesce((p->>'fatorRua')::numeric, (v_old->>'fatorRua')::numeric, 1.3), 2); exception when others then v_fator := null; end;
  if v_fator is null or v_fator < 1 or v_fator > 2 then raise exception 'A margem da linha reta precisa ficar entre 1,0 e 2,0.'; end if;
  v_novo := jsonb_build_object(
    'ativo', coalesce((p->>'ativo')::boolean, true),
    'origem', coalesce(v_old->'origem', jsonb_build_object('lat', -15.5484082, 'lng', -56.0335975)),
    'fatorRua', v_fator, 'modoFixo', v_fixo,
    'movimento', jsonb_build_object('normalA', v_na, 'movimentadoA', v_nb, 'horas', v_h),
    'faixas', v_faixas);
  select e.nome into v_nome from public.k10_equipe e join auth.users u on lower(u.email) = lower(e.email) where u.id = auth.uid();
  update public.k10_taxa_entrega set dados = v_novo, atualizado_em = now(), atualizado_por = coalesce(v_nome, 'CEO') where id = 1;
  return public.k10_taxa_entrega_ler();
end $$;

revoke all on function public.k10__taxa_cfg() from public, anon, authenticated;
revoke all on function public.k10__taxa_modo(jsonb) from public, anon, authenticated;
revoke all on function public.k10__taxa_cotar(double precision, double precision, numeric, boolean) from public, anon, authenticated;
grant execute on function public.k10__taxa_cfg() to service_role;
grant execute on function public.k10__taxa_modo(jsonb) to service_role;
grant execute on function public.k10__taxa_cotar(double precision, double precision, numeric, boolean) to service_role;

revoke all on function public.k10_taxa_entrega_info() from public;
revoke all on function public.k10_taxa_entrega_cotar(double precision, double precision) from public;
revoke all on function public.k10_taxa_entrega_ler() from public, anon;
revoke all on function public.k10_taxa_entrega_salvar(jsonb) from public, anon;
grant execute on function public.k10_taxa_entrega_info() to anon, authenticated, service_role;
grant execute on function public.k10_taxa_entrega_cotar(double precision, double precision) to anon, authenticated, service_role;
grant execute on function public.k10_taxa_entrega_ler() to authenticated, service_role;
grant execute on function public.k10_taxa_entrega_salvar(jsonb) to authenticated, service_role;
