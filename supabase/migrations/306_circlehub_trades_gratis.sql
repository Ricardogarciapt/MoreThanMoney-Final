-- Circle Hub: sinais grátis do canal Free Signals (3 por sessão) e o resultado da posição na conta da casa.
-- Escreve o bot do VPS (service key, repo circlehub bot/relay.mjs); lê o motor de stories IG/FB do Circle Hub.
-- Aplicada a 17/12/2026 por MCP.
create table if not exists public.circlehub_trades_gratis (
  msg_id uuid primary key,
  estrategia text not null,
  sessao text,
  symbol text,
  direcao text,
  resultado numeric,
  percentagem numeric,
  fechada_em timestamptz,
  imagem_url text,
  story_url text,
  publicado_telegram_em timestamptz,
  story_agendada_em timestamptz,
  criado_em timestamptz not null default now()
);
alter table public.circlehub_trades_gratis enable row level security;
