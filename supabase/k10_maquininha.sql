-- K10 Delivery · vendas da maquininha Sicredi da K11, lidas do Gmail (02/12/2026)
-- Rodar uma vez no Supabase (SQL Editor), DEPOIS do k10_nfce.sql. Pode rodar de novo sem problema.
--
-- Cada e-mail de venda da maquininha que chega no Gmail vira uma linha aqui (o script do Gmail manda
-- o valor para a função k10-nfce). No Cupom fiscal K11 elas aparecem em "Vendas da maquininha sem nota".
-- Quando a nota é autorizada, a venda fica ligada à nota (nota_id). Nota recusada ou cancelada devolve
-- a venda para "sem nota".
--
-- A tabela NÃO tem regra de leitura para o site: só a função k10-nfce (no servidor) lê e grava.

create table if not exists public.k10_maquininha (
  id uuid primary key default gen_random_uuid(),
  origem_id text not null unique,                       -- id do e-mail no Gmail (o mesmo e-mail não entra duas vezes)
  valor integer not null check (valor > 0),             -- centavos
  forma text check (forma in ('credito', 'debito', 'pix')),
  detalhe text,                                         -- assunto do e-mail (sem dados do cartão)
  recebido_em timestamptz not null default now(),
  status text not null default 'pendente' check (status in ('pendente', 'ignorada')),
  nota_id uuid references public.k10_nfce (id) on delete set null,
  marcado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists k10_maquininha_recebido_idx on public.k10_maquininha (recebido_em desc);

alter table public.k10_maquininha enable row level security;
revoke all on public.k10_maquininha from anon, authenticated;

-- notas já guardadas na pasta K10 do Google Drive (o script grava aqui 'autorizada' ou 'cancelada')
alter table public.k10_nfce add column if not exists drive_salvo text;
