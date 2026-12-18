-- Rastreio do cupão FounderMTM: o link do email do Premium leva ?aff=<código da compra>, e o
-- Eventbrite devolve esse código no campo `affiliate` da encomenda. Fica aqui para ligar o bilhete
-- à compra do Premium mesmo quando a pessoa usa outro email no Eventbrite.
alter table public.eventos_vendas add column if not exists afiliado text;
create index if not exists eventos_vendas_afiliado_idx on public.eventos_vendas (afiliado);
