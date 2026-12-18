-- MoreThanMoney Experience (27/02/2027): interessados da landing /eventos e vendas do Eventbrite.
-- Escrevem: /api/eventos/interesse (landing) e /api/eventos/eventbrite-webhook (Eventbrite).
-- Lê: /admin/eventos (controlo de vendas) e a campanha de WhatsApp (confirmação para a agenda).

create table if not exists public.eventos_interessados (
  id uuid primary key default gen_random_uuid(),
  evento text not null default 'morethanmoney-experience-2027',
  nome text,
  telefone text,
  email text,
  bilhete_interesse text,
  origem text,
  utm jsonb,
  consentimento boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists eventos_interessados_evento_idx on public.eventos_interessados (evento, criado_em desc);
alter table public.eventos_interessados enable row level security;

create table if not exists public.eventos_vendas (
  id uuid primary key default gen_random_uuid(),
  evento text not null default 'morethanmoney-experience-2027',
  eventbrite_order_id text unique,
  eventbrite_event_id text,
  nome text,
  email text,
  telefone text,
  bilhetes jsonb,            -- [{ tipo, quantidade, valor }]
  quantidade int not null default 0,
  valor_bruto numeric not null default 0,
  moeda text default 'EUR',
  cupao text,
  estado text default 'placed', -- placed | refunded | cancelled
  origem text,
  confirmado_whatsapp_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists eventos_vendas_evento_idx on public.eventos_vendas (evento, criado_em desc);
alter table public.eventos_vendas enable row level security;
