-- MTM CHARTS — scripts do utilizador (consola Pine). Cada utilizador guarda os seus; só o dono lê.
-- Os scripts MTM (docs/pine) não vivem aqui: lêem-se do servidor e só os admins veem a fonte.

create table if not exists public.mtmcharts_scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null default 'Script sem nome',
  codigo text not null default '',
  tipo text not null default 'indicador' check (tipo in ('indicador', 'estrategia', 'biblioteca')),
  -- Importado do TradingView (script open-source): link PUB, autor e licença (a maioria é MPL-2.0).
  origem_url text,
  autor text,
  licenca text,
  -- O admin marca «permanente»: fica no menu de indicadores de TODOS (só leitura para os outros).
  permanente boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint mtmcharts_script_tamanho check (char_length(codigo) <= 200000)
);

create index if not exists mtmcharts_scripts_user on public.mtmcharts_scripts (user_id, atualizado_em desc);
create index if not exists mtmcharts_scripts_permanentes on public.mtmcharts_scripts (nome) where permanente;

alter table public.mtmcharts_scripts enable row level security;

drop policy if exists mtmcharts_scripts_dono on public.mtmcharts_scripts;
create policy mtmcharts_scripts_dono on public.mtmcharts_scripts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
