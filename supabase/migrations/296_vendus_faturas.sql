-- Faturas-recibo emitidas no Vendus, uma por pagamento Stripe (charge_id).
-- Só o servidor (service role) lê e escreve; sem políticas para clientes.
create table if not exists public.vendus_faturas (
  charge_id text primary key,
  estado text not null check (estado in ('pendente', 'emitida', 'erro')),
  documento_id text,
  numero text,
  atcud text,
  erro text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.vendus_faturas enable row level security;
