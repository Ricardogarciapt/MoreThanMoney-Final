-- 23/12/2026 — registo de uso das rotas que as apps nativas podem chamar (decisão do Ricardo:
-- registar 7 dias e depois decidir o que apagar). Aplicada pelo MCP. Pode sair quando a decisão estiver tomada.
create table if not exists public.rotas_uso (
  rota text not null,
  metodo text not null,
  chamadas bigint not null default 0,
  primeira timestamptz not null default now(),
  ultima timestamptz not null default now(),
  ultimo_ua text,
  primary key (rota, metodo)
);
alter table public.rotas_uso enable row level security;
create or replace function public.rotas_uso_marcar(p_rota text, p_metodo text, p_ua text)
returns void language sql security definer set search_path = public as $$
  insert into public.rotas_uso (rota, metodo, chamadas, ultimo_ua) values (p_rota, p_metodo, 1, left(p_ua, 300))
  on conflict (rota, metodo) do update set chamadas = rotas_uso.chamadas + 1, ultima = now(), ultimo_ua = left(p_ua, 300);
$$;
revoke all on function public.rotas_uso_marcar(text, text, text) from public, anon, authenticated;
