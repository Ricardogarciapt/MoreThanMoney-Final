-- 297 — MTM Auto: modo de lote «proporcional à mestre» (08/12/2026, pedido do Ricardo).
--
-- O Ivo (37300956) tem de copiar TODAS as trades da mestre Premium II, sinais e manuais, com o mesmo
-- risco. lib/mestres/lote.ts passa a ler 'proportional' (conta) e 'proporcional' (subscrição) e gera
-- rotas proporcional_saldo. Só se alargam as listas permitidas; nada muda nas linhas existentes.
alter table public.mtmauto_accounts drop constraint if exists mtmauto_accounts_modo_lote_ck;
alter table public.mtmauto_accounts add constraint mtmauto_accounts_modo_lote_ck
  check (modo_lote = any (array['risk_percent', 'fixed', 'multiplier', 'proportional'])) not valid;

alter table public.mtmauto_subscriptions drop constraint if exists mtmauto_subscriptions_modo_risco_ck;
alter table public.mtmauto_subscriptions add constraint mtmauto_subscriptions_modo_risco_ck
  check (modo_risco = any (array['conta', 'percent', 'lote', 'multiplicador', 'proporcional'])) not valid;
