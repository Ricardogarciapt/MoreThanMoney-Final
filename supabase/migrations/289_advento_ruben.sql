-- Calendário de advento cripto do Ruben Pereira (/rubenpereira/advento).
-- Cada inscrito deixa nome + contacto e entra no CRM (vendas_negocios, origem 'advento-ruben').
-- Cada dia abre-se com um comprovativo de compra da cripto desse dia, validado por IA.
-- Recompensas por dia editáveis pelo admin. ≥21 dias abertos (mais de 80 % de 25) = mensalidade Premium oferta.

create table if not exists public.advento_ruben_inscritos (
  id            uuid primary key default gen_random_uuid(),
  -- Token opaco que a página guarda no navegador; sem ele não se lê o calendário de ninguém.
  token         text not null unique,
  nome          text not null,
  email         text,
  telefone      text,
  lingua        text not null default 'pt' check (lingua in ('pt', 'fr', 'en')),
  negocio_id    uuid references public.vendas_negocios(id) on delete set null,
  premium_ganho boolean not null default false,
  criado_em     timestamptz not null default now(),
  constraint advento_ruben_contacto check (email is not null or telefone is not null)
);

create index if not exists idx_advento_ruben_inscritos_email on public.advento_ruben_inscritos (lower(email));

create table if not exists public.advento_ruben_dias (
  inscrito_id     uuid not null references public.advento_ruben_inscritos(id) on delete cascade,
  dia             int  not null check (dia between 1 and 25),
  -- SHA-256 da imagem do comprovativo. Um comprovativo só serve uma vez, em todo o calendário.
  comprovativo_hash text not null,
  validado        boolean not null default false,
  ia_fornecedor   text,
  ia_motivo       text,
  aberto_em       timestamptz not null default now(),
  primary key (inscrito_id, dia)
);

create unique index if not exists idx_advento_ruben_dias_comprovativo on public.advento_ruben_dias (comprovativo_hash);

create table if not exists public.advento_ruben_recompensas (
  dia        int primary key check (dia between 1 and 25),
  cripto     text,
  oferta_pt  text,
  oferta_fr  text,
  oferta_en  text,
  link       text,
  ativo      boolean not null default true,
  atualizado_em timestamptz not null default now()
);

-- 25 dias de RASCUNHO (ativo = false). As criptos são propostas que NÃO foram verificadas
-- contra o preço de hoje: o dono confirma no admin, cada uma abaixo de 0,20 €, antes de ativar.
-- As ofertas são os freebies já existentes no catálogo da Missão; links e traduções ficam para o admin.
insert into public.advento_ruben_recompensas (dia, cripto, oferta_pt, ativo)
values
  (1, 'Dogecoin', 'Guia · O Primeiro Passo', false),
  (2, 'Shiba Inu', 'Guia · O Plano de 3 Passos', false),
  (3, 'Stellar', 'Guia · Scanners MTM', false),
  (4, 'Tron', 'E-book · A Decisão Que Adias', false),
  (5, 'Cardano', 'E-book · O Método Frio', false),
  (6, 'Hedera', 'Guia · O Primeiro Passo', false),
  (7, 'Algorand', 'Guia · O Plano de 3 Passos', false),
  (8, 'VeChain', 'Guia · Scanners MTM', false),
  (9, 'IOTA', 'E-book · A Decisão Que Adias', false),
  (10, 'Cronos', 'E-book · O Método Frio', false),
  (11, 'Kaspa', 'Guia · O Primeiro Passo', false),
  (12, 'Sui', 'Guia · O Plano de 3 Passos', false),
  (13, 'Injective', 'Guia · Scanners MTM', false),
  (14, 'Stacks', 'E-book · A Decisão Que Adias', false),
  (15, 'Theta', 'E-book · O Método Frio', false),
  (16, 'Filecoin', 'Guia · O Primeiro Passo', false),
  (17, 'Arweave', 'Guia · O Plano de 3 Passos', false),
  (18, 'Decentraland', 'Guia · Scanners MTM', false),
  (19, 'Sandbox', 'E-book · A Decisão Que Adias', false),
  (20, 'Chiliz', 'E-book · O Método Frio', false),
  (21, 'Flow', 'Guia · O Primeiro Passo', false),
  (22, 'Harmony', 'Guia · O Plano de 3 Passos', false),
  (23, 'Mina', 'Guia · Scanners MTM', false),
  (24, 'Zilliqa', 'E-book · A Decisão Que Adias', false),
  (25, 'Axie', 'E-book · O Método Frio', false)
on conflict (dia) do nothing;

-- Só o servidor (service role) lê e escreve. A página fala com as rotas /api/rubenpereira/advento/*.
alter table public.advento_ruben_inscritos enable row level security;
alter table public.advento_ruben_dias enable row level security;
alter table public.advento_ruben_recompensas enable row level security;
