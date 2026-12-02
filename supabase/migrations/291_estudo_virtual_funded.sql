-- 291 · Estudo virtual MTM Funded (pedido do dono, 02/12/2026).
--
-- O público virtual (MiroFish) segue o histórico REAL de sinais em contas de ESTUDO. Nada aqui é
-- conta real: estas tabelas não entram em extratos, estatísticas, torneio, certificados nem painel
-- de clientes. Só o servidor (service role) lê e escreve. Resultados são SIMULAÇÃO, sempre.

create table if not exists public.estudo_virtual_execucoes (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  personas_n int not null check (personas_n between 100 and 200),
  sinais_n int not null default 0,
  fonte_sinais text not null,
  regras jsonb not null,
  simulacao boolean not null default true check (simulacao = true),
  nota text not null default 'Simulação com público virtual. Não é desempenho real nem prova de resultados.'
);

create table if not exists public.estudo_virtual_personas (
  execucao_id uuid not null references public.estudo_virtual_execucoes(id) on delete cascade,
  persona_id text not null,
  capital numeric not null,
  risco_pct numeric not null,
  adesao numeric not null,
  custo_r numeric not null,
  chegou_funded boolean not null default false,
  simulacao boolean not null default true check (simulacao = true),
  primary key (execucao_id, persona_id)
);

create table if not exists public.estudo_virtual_fases (
  execucao_id uuid not null,
  persona_id text not null,
  fase int not null check (fase between 1 and 3),
  estado text not null check (estado in ('passou', 'falhou', 'tempo_esgotado', 'em_curso')),
  motivo text,
  dias int not null default 0,
  trades int not null default 0,
  resultado_pct numeric not null default 0,
  max_dd_pct numeric not null default 0,
  iniciada_em timestamptz,
  terminada_em timestamptz,
  simulacao boolean not null default true check (simulacao = true),
  primary key (execucao_id, persona_id, fase),
  foreign key (execucao_id, persona_id)
    references public.estudo_virtual_personas(execucao_id, persona_id) on delete cascade
);

create index if not exists estudo_virtual_fases_execucao_idx on public.estudo_virtual_fases (execucao_id, fase);

-- Sem políticas: RLS ligado = nenhum acesso pelo browser ou pela chave anónima.
alter table public.estudo_virtual_execucoes enable row level security;
alter table public.estudo_virtual_personas enable row level security;
alter table public.estudo_virtual_fases enable row level security;
