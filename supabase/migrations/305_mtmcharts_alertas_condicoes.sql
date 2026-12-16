-- MTM Charts · alertas com as condições do TradingView (maior/menor, canal, sobe/desce %) e expiração.
alter table public.mtmcharts_alertas add column if not exists preco2 numeric;
alter table public.mtmcharts_alertas add column if not exists expira_em timestamptz;
alter table public.mtmcharts_alertas drop constraint if exists mtmcharts_alertas_condicao_check;
alter table public.mtmcharts_alertas add constraint mtmcharts_alertas_condicao_check check (condicao in (
  'cruza','cruza_acima','cruza_abaixo','maior','menor',
  'entra_canal','sai_canal','dentro_canal','fora_canal','sobe_pct','desce_pct'));
