-- Estudo virtual: fila de certificados para o grupo aberto do Circle Hub (Free Signals).
-- O site grava aqui o texto em inglês; o bot do Circle Hub (VPS) publica e marca publicado_circle_em.
-- Simulação interna: todo o texto leva «simulated accounts».
create table if not exists public.estudo_virtual_publicacoes (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  persona_id text not null,
  fase int not null,
  texto_en text not null check (texto_en ilike '%simulated%'),
  publicado_circle_em timestamptz,
  unique (persona_id, fase)
);
alter table public.estudo_virtual_publicacoes enable row level security;
