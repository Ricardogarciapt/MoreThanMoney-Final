-- MTM Charts: o espaço de trabalho de cada pessoa na conta (desenhos por símbolo, indicadores,
-- disposição dos gráficos, tema, temporalidades). Uma linha por utilizador; o browser guarda uma cópia
-- e sincroniza com esta, para os desenhos aparecerem em qualquer dispositivo.
create table if not exists public.mtmcharts_estado (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  constraint mtmcharts_estado_tamanho check (pg_column_size(dados) <= 1048576)
);

alter table public.mtmcharts_estado enable row level security;

drop policy if exists mtmcharts_estado_dono on public.mtmcharts_estado;
create policy mtmcharts_estado_dono on public.mtmcharts_estado
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
