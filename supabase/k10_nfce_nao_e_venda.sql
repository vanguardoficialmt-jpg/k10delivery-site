-- K10 Delivery · 04/12/2026 · Cupom fiscal (NFC-e) da K11 NÃO é venda
--
-- A venda de verdade é a do autoatendimento/balcão. A NFC-e só documenta essa venda para o fisco.
-- Até hoje, cada NFC-e autorizada virava também uma venda "B11-…" em k10_pedidos (dados.fiscal.nfceId),
-- e a mesma venda contava duas vezes nas vendas da K11, no caixa e na Visão geral.
--
-- 1) guarda uma cópia dessas vendas; 2) apaga; 3) trava: o banco ignora qualquer venda nova criada a
--    partir de nota (aparelho ainda com a versão antiga do site não consegue recriar).
-- As notas continuam inteiras na tabela k10_nfce (histórico, XML, pacote do contador).

create table if not exists public.k10_bkp_pedidos_nfce_20261204 as
  select * from public.k10_pedidos where jsonb_typeof(dados->'fiscal') = 'object' and (dados->'fiscal') ? 'nfceId';
alter table public.k10_bkp_pedidos_nfce_20261204 enable row level security;

delete from public.k10_pedidos where jsonb_typeof(dados->'fiscal') = 'object' and (dados->'fiscal') ? 'nfceId';

create or replace function public.k10_pedidos_sem_nfce() returns trigger
language plpgsql set search_path = public as $$
begin
  if jsonb_typeof(new.dados->'fiscal') = 'object' and (new.dados->'fiscal') ? 'nfceId' then
    return null;   -- nota fiscal não vira venda: ignora sem erro
  end if;
  return new;
end $$;
revoke all on function public.k10_pedidos_sem_nfce() from public, anon, authenticated;

drop trigger if exists k10_pedidos_sem_nfce on public.k10_pedidos;
create trigger k10_pedidos_sem_nfce before insert on public.k10_pedidos
  for each row execute function public.k10_pedidos_sem_nfce();
