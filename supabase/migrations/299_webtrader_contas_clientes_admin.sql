-- 299 · Contas MT5 dos clientes no WebTrader do super admin (pedido do Ricardo, 10/12/2026).
--
-- webtrader_clientes_regras: clientes cujas contas ficam FORA do separador «Clientes» ('fora') ou
--   só para ver ('leitura'). Sem linha = a conta aparece e aceita ordens do super admin.
-- webtrader_ordens_admin: registo de CADA acção do super admin numa conta de cliente
--   (quem, quando, conta, acção, pedido e resultado). Só o servidor (service role) lê e escreve:
--   RLS ligada e nenhuma política para anon/authenticated.

create table if not exists public.webtrader_clientes_regras (
  user_id uuid primary key references auth.users(id) on delete cascade,
  modo text not null check (modo in ('fora', 'leitura')),
  nota text,
  created_at timestamptz not null default now()
);
alter table public.webtrader_clientes_regras enable row level security;

create table if not exists public.webtrader_ordens_admin (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  admin_user_id uuid not null,
  cliente_user_id uuid,
  metaapi_account_id text not null,
  login text,
  servidor text,
  acao text not null,
  pedido jsonb not null default '{}'::jsonb,
  ok boolean,
  resultado jsonb,
  erro text
);
alter table public.webtrader_ordens_admin enable row level security;
create index if not exists webtrader_ordens_admin_conta_idx on public.webtrader_ordens_admin (metaapi_account_id, created_at desc);
create index if not exists webtrader_ordens_admin_quando_idx on public.webtrader_ordens_admin (created_at desc);

revoke all on public.webtrader_clientes_regras from anon, authenticated;
revoke all on public.webtrader_ordens_admin from anon, authenticated;
