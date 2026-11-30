-- K10 Delivery · NFC-e da K11 pela Focus NFe (28/11/2026)
-- Rodar uma vez no Supabase (SQL Editor). Pode rodar de novo sem problema.
--
-- k10_nfce         : histórico de todas as notas da K11 (autorizadas, canceladas, recusadas).
-- k10_nfce_trava   : conta as tentativas erradas da senha do CEO (5 erros = 15 min bloqueado).
-- k10_equipe.papel : passa a aceitar 'gerente' (gerente da K11: só vê o cupom fiscal).
--
-- As duas tabelas novas NÃO têm regra de leitura para o site: quem lê e grava é só a
-- função k10-nfce (no servidor, com a chave secreta). O navegador nunca acessa direto.

create table if not exists public.k10_nfce (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  ambiente text not null check (ambiente in ('producao', 'homologacao')),
  status text not null default 'processando'
    check (status in ('processando', 'autorizada', 'recusada', 'erro', 'cancelada')),
  numero text,
  serie text,
  chave text,
  total integer not null check (total > 0),            -- em centavos
  pagamento text not null check (pagamento in ('dinheiro', 'pix', 'debito', 'credito')),
  recebido integer,                                     -- dinheiro entregue pelo cliente (centavos)
  troco integer not null default 0,
  cpf text,                                             -- só se o cliente pediu CPF na nota
  itens jsonb not null,
  emitida_por text not null,                            -- e-mail de quem estava no portal
  emitida_por_nome text,
  mensagem text,                                        -- resposta da Sefaz / Focus
  caminho_xml text,
  caminho_danfe text,
  qrcode_url text,
  url_consulta text,
  autorizada_em timestamptz,
  cancelada_em timestamptz,
  cancelada_por text,
  justificativa text,
  caminho_xml_cancelamento text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists k10_nfce_criado_idx on public.k10_nfce (criado_em desc);
create index if not exists k10_nfce_status_idx on public.k10_nfce (status);

alter table public.k10_nfce enable row level security;
revoke all on public.k10_nfce from anon, authenticated;

create table if not exists public.k10_nfce_trava (
  usuario text primary key,
  falhas integer not null default 0,
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.k10_nfce_trava enable row level security;
revoke all on public.k10_nfce_trava from anon, authenticated;

-- papel 'gerente' na equipe (o gerente da K11 entra no portal e só vê o cupom fiscal)
do $$
declare
  c record;
  tipo regtype;
  enum_nome text;
begin
  if to_regclass('public.k10_equipe') is null then
    raise notice 'Tabela k10_equipe não encontrada: pulei o papel gerente.';
    return;
  end if;

  select a.atttypid::regtype into tipo
    from pg_attribute a
   where a.attrelid = 'public.k10_equipe'::regclass and a.attname = 'papel' and not a.attisdropped;

  select t.typname into enum_nome from pg_type t where t.oid = tipo::oid and t.typtype = 'e';

  if enum_nome is not null then
    -- papel é um tipo enum: só acrescenta o valor novo
    execute format('alter type %s add value if not exists %L', tipo, 'gerente');
  else
    -- papel é texto: troca a regra antiga (admin/driver) por uma que aceita gerente
    for c in
      select conname from pg_constraint
       where conrelid = 'public.k10_equipe'::regclass
         and contype = 'c'
         and pg_get_constraintdef(oid) ilike '%papel%'
    loop
      execute format('alter table public.k10_equipe drop constraint %I', c.conname);
    end loop;
    alter table public.k10_equipe
      add constraint k10_equipe_papel_check check (papel in ('admin', 'driver', 'gerente'));
  end if;
end
$$;

-- o CEO libera o gerente pelo portal (Equipe › Novo acesso): a função do portal passa a aceitar 'gerente'
create or replace function public.k10_admin_equipe_salvar(p_email text, p_login text, p_nome text, p_papel text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if public.k10_papel() is distinct from 'admin' then raise exception 'Sem permissão.'; end if;
  if p_papel not in ('admin', 'driver', 'gerente') then return jsonb_build_object('erro', 'Papel inválido.'); end if;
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

-- Para liberar um gerente sem usar o portal (troque usuario e nome):
--   1) Supabase › Authentication › Users › Add user: usuario@k10delivery.app + senha forte (Auto Confirm)
--   2) insert into public.k10_equipe (email, login, nome, papel, ativo)
--      values ('usuario@k10delivery.app', 'usuario', 'Nome do gerente', 'gerente', true)
--      on conflict (email) do update set papel = 'gerente', ativo = true, nome = excluded.nome;
