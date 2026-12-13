-- 300 · Corretoras parceiras geridas no admin (11/12/2026, pedido do Ricardo).
-- O nome, a descrição e os links de IB de cada corretora passam a vir daqui: o site, a app-mobile,
-- os APK, a app iOS nativa e os funis leem /api/corretoras e /abrir-conta?corretora=<slug>.
create table if not exists public.corretoras_parceiras (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,30}$'),
  nome text not null,
  descricao text,
  ativo boolean not null default true,
  ordem int not null default 0,
  valida_premium boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.corretoras_parceiras enable row level security;
insert into public.corretoras_parceiras (slug,nome,descricao,ativo,ordem,valida_premium) values
 ('puprime','PU Prime','Spreads competitivos, execução rápida, MT4/MT5 e depósitos flexíveis. Suporte em português.',true,1,true),
 ('tradequo','TradeQuo','Corretora internacional com MT5, conta a partir de valores baixos e registo rápido. Confirma no site se aceita o teu país.',true,2,false)
on conflict (slug) do nothing;
alter table public.broker_referral_links add column if not exists corretora text not null default 'puprime';
insert into public.broker_referral_links (etiqueta,url,peso,ativo,corretora,notas)
select 'Ricardo','https://my.tradequo.com/register?referral=01a2382d-7c5e-7683-89fe-ede7f243472a',1,true,'tradequo','IB do Ricardo na TradeQuo (migração 300)'
where not exists (select 1 from public.broker_referral_links where corretora='tradequo');
