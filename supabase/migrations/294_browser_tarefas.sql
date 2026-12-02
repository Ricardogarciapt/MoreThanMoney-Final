-- Fila de tarefas de browser (swarm no Mac mini) — 02/12/2026.
-- Cada linha é uma tarefa que um worker do Mac executa num separador próprio do Chromium
-- (concorrência limitada em services/swarm-mac/). Só o service role toca nisto.
create table if not exists public.browser_tarefas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  -- tipo fechado: o worker só sabe executar o que está no catálogo (services/swarm-mac/tarefas/)
  tipo text not null,
  -- parâmetros da tarefa (URLs, ficheiros já em disco, texto a escrever)
  params jsonb not null default '{}'::jsonb,
  -- fila: pendente → a_correr → feita | falhou | aguarda_dono (login ou decisão humana)
  estado text not null default 'pendente'
    check (estado in ('pendente','a_correr','feita','falhou','aguarda_dono','cancelada')),
  prioridade int not null default 5,
  worker text,
  tentativas int not null default 0,
  resultado jsonb,
  erro text,
  -- rasto de passos para o painel do MTMOS (o que o agente está a fazer agora)
  passo text,
  criado_em timestamptz not null default now(),
  iniciado_em timestamptz,
  atualizado_em timestamptz not null default now(),
  concluido_em timestamptz
);
create index if not exists browser_tarefas_fila_idx
  on public.browser_tarefas (estado, prioridade, criado_em);
alter table public.browser_tarefas enable row level security;
revoke all on public.browser_tarefas from anon, authenticated;

-- Reserva atómica: um worker pega na tarefa mais prioritária que ainda esteja pendente.
-- SKIP LOCKED garante que três workers nunca apanham a mesma linha.
create or replace function public.browser_tarefas_reservar(p_worker text)
returns setof public.browser_tarefas
language sql
security definer
set search_path = public
as $$
  update public.browser_tarefas t
     set estado = 'a_correr', worker = p_worker, iniciado_em = now(),
         tentativas = t.tentativas + 1, atualizado_em = now()
   where t.id = (
     select id from public.browser_tarefas
      where estado = 'pendente'
      order by prioridade, criado_em
      for update skip locked
      limit 1
   )
  returning t.*;
$$;
revoke all on function public.browser_tarefas_reservar(text) from public, anon, authenticated;
grant execute on function public.browser_tarefas_reservar(text) to service_role;
