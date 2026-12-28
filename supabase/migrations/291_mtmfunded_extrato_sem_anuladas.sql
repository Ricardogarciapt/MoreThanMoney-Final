-- 291 — Extrato mensal ignora trades anuladas por erro e marca de teste nas estatísticas (01/12/2026).
--
-- O ERRO: o monthly statement de novembro saiu com capital contado duas vezes e posições duplicadas
-- pelo sistema a 01/12. Na base, essas posições ficaram com fora_estatisticas='anulada_erro' e os
-- ajustes duplicados com estado='anulado'.
--
-- REGRAS NOVAS (só mudam o que a função LÊ; nenhuma linha é alterada):
--  · 'anulada_erro' sai do resultado, das comissões e das operações (o saldo já não as conta).
--  · 'teste_interno' sai SÓ das operações (contagem de ganhos/perdas/melhor/pior). Continua nos
--    movimentos de saldo, porque o saldo real da conta as incluiu e a reposição AJ261023-RG-9206.7
--    compensou-as; retirá-las aqui quebrava a conciliação com sim_saldo.
--  · Ajustes só entram com estado='aplicado' (os 'anulado' já ficavam de fora; agora fica explícito).
--
-- Assinatura e colunas do JSON iguais à 287. Só o corpo muda.

create or replace function public.mtm_funded_extrato(p_account uuid, p_ini timestamptz, p_fim timestamptz)
returns jsonb
language plpgsql
stable
set search_path to 'public', 'extensions', 'pg_temp'
as $$
declare
  a record;
  v jsonb;
begin
  select id, etiqueta, tipo, saldo_inicial, sim_saldo, sim_equity, sim_pico_equity
    into a from public.mtm_trading_accounts where id = p_account;
  if not found then return null; end if;

  with mov as (
    select fechada_em as t, coalesce(pnl, 0) as x, 'resultado'::text as k
      from public.funded_positions
     where account_id = p_account and estado = 'fechada' and fechada_em is not null
       and coalesce(fora_estatisticas, '') <> 'anulada_erro'
    union all
    select aberta_em, -coalesce(comissao, 0), 'comissao'
      from public.funded_positions
     where account_id = p_account and aberta_em is not null and coalesce(comissao, 0) <> 0
       and coalesce(fora_estatisticas, '') <> 'anulada_erro'
    union all
    select aplicado_em, delta, 'ajuste'
      from public.mtm_funded_ajustes_saldo
     where account_id = p_account and estado = 'aplicado' and estado <> 'anulado' and aplicado_em is not null
    union all
    select pago_em, -coalesce(valor_usd, 0), 'levantamento'
      from public.mtm_funded_withdrawals
     where account_id = p_account and pago_em is not null
  ),
  per as (
    select
      coalesce(sum(x) filter (where t < p_ini), 0) as antes,
      coalesce(sum(x) filter (where t >= p_ini and t < p_fim and k = 'resultado'), 0) as res,
      coalesce(sum(x) filter (where t >= p_ini and t < p_fim and k = 'comissao'), 0) as com,
      coalesce(sum(x) filter (where t >= p_ini and t < p_fim and k = 'ajuste'), 0) as aj,
      coalesce(sum(x) filter (where t >= p_ini and t < p_fim and k = 'levantamento'), 0) as lev,
      coalesce(sum(x), 0) as tot
    from mov
  ),
  ops as (
    select count(*) as n,
           count(*) filter (where pnl > 0) as g,
           count(*) filter (where pnl < 0) as p,
           coalesce(sum(pnl) filter (where pnl > 0), 0) as gb,
           coalesce(sum(pnl) filter (where pnl < 0), 0) as pb,
           max(pnl) as mx, min(pnl) as mn
      from public.funded_positions
     where account_id = p_account and estado = 'fechada' and fechada_em >= p_ini and fechada_em < p_fim
       and coalesce(fora_estatisticas, '') not in ('anulada_erro', 'teste_interno')
  ),
  ab as (
    select count(*) as n from public.funded_positions where account_id = p_account and estado = 'aberta'
  )
  select jsonb_build_object(
    'conta_id', a.id, 'etiqueta', a.etiqueta, 'tipo', a.tipo,
    'capital_inicial', a.saldo_inicial,
    'saldo_inicio', round(a.saldo_inicial + per.antes, 2),
    'resultado', round(per.res, 2),
    'comissoes', round(per.com, 2),
    'ajustes', round(per.aj, 2),
    'levantamentos', round(per.lev, 2),
    'saldo_fim', round(a.saldo_inicial + per.antes + per.res + per.com + per.aj + per.lev, 2),
    'saldo_atual', a.sim_saldo, 'equity_atual', a.sim_equity, 'pico_equity', a.sim_pico_equity,
    'abertas_agora', ab.n,
    'operacoes', ops.n, 'ganhos', ops.g, 'perdas', ops.p,
    'ganho_bruto', round(ops.gb, 2), 'perda_bruta', round(ops.pb, 2),
    'melhor', ops.mx, 'pior', ops.mn,
    'diferenca_conciliacao', round(a.saldo_inicial + per.tot - coalesce(a.sim_saldo, 0), 2),
    'conciliado', abs(a.saldo_inicial + per.tot - coalesce(a.sim_saldo, 0)) < 0.05
  ) into v
  from per, ops, ab;

  return v;
end;
$$;

comment on function public.mtm_funded_extrato(uuid, timestamptz, timestamptz) is
  'Extrato mensal de uma conta MTM Funded. Ignora trades anuladas por erro e ajustes anulados; testes internos saem só das estatísticas.';
