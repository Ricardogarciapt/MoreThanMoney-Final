-- MTM CHARTS — alertas próprios (substituem os alertas pagos do TradingView).
-- Cada alerta vigia um símbolo/timeframe: ou uma ESTRATÉGIA MTM (motor portado do Pine) ou um PREÇO.
-- O avaliador (lib/mtmcharts/avaliar.ts) corre nas velas fechadas e, num disparo, escreve aqui,
-- avisa na app e, se pedido, envia para o webhook — com o mesmo JSON do alert() do Pine.

create table if not exists public.mtmcharts_alertas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null default 'Alerta',
  simbolo text not null,                       -- símbolo do catálogo (funded_symbols), ex.: XAUUSD
  tf text not null default 'M15',              -- M1…D1 (o mesmo do WebTrader)
  tipo text not null check (tipo in ('estrategia', 'preco')),
  estrategia text,                             -- chave em lib/mtmcharts/estrategias.ts
  condicao text check (condicao in ('cruza', 'cruza_acima', 'cruza_abaixo')),
  preco numeric,
  -- app = só notificação; url = webhook teu; mtm = webhook MTM (só admin — alimenta os sinais reais)
  destino text not null default 'app' check (destino in ('app', 'url', 'mtm')),
  webhook_url text,
  mensagem text,                               -- modelo com {{ticker}} {{close}}…; vazio = JSON do Pine
  ativo boolean not null default true,
  uma_vez boolean not null default false,
  ultimo_sinal_t bigint,                       -- vela (s) do último sinal visto: nunca dispara duas vezes
  ultimo_disparo_em timestamptz,
  ultima_avaliacao_em timestamptz,
  erro text,
  criado_em timestamptz not null default now(),
  constraint mtmcharts_alerta_estrategia check (tipo <> 'estrategia' or estrategia is not null),
  constraint mtmcharts_alerta_preco check (tipo <> 'preco' or (preco is not null and condicao is not null)),
  constraint mtmcharts_alerta_url check (destino <> 'url' or webhook_url ~ '^https://')
);

create index if not exists mtmcharts_alertas_ativos on public.mtmcharts_alertas (simbolo, tf) where ativo;
create index if not exists mtmcharts_alertas_user on public.mtmcharts_alertas (user_id, criado_em desc);

create table if not exists public.mtmcharts_disparos (
  id uuid primary key default gen_random_uuid(),
  alerta_id uuid not null references public.mtmcharts_alertas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  chave text not null,                         -- vela do sinal/cruzamento: a deduplicação
  simbolo text not null,
  tf text not null,
  direcao text,
  corpo jsonb not null,
  destino text not null,
  webhook_estado int,
  webhook_resposta text,
  em timestamptz not null default now(),
  unique (alerta_id, chave)
);

create index if not exists mtmcharts_disparos_user on public.mtmcharts_disparos (user_id, em desc);

alter table public.mtmcharts_alertas enable row level security;
alter table public.mtmcharts_disparos enable row level security;

drop policy if exists mtmcharts_alertas_dono on public.mtmcharts_alertas;
create policy mtmcharts_alertas_dono on public.mtmcharts_alertas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists mtmcharts_disparos_dono on public.mtmcharts_disparos;
create policy mtmcharts_disparos_dono on public.mtmcharts_disparos
  for select using (auth.uid() = user_id);
