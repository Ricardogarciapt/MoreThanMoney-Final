-- 298 · WebTrader: aviso (push) quando uma trade do utilizador atinge a saída (09/12, pedido do Ricardo).
--
-- Quando uma posição MTM Funded fecha por SL, TP, TP parcial ou stop out, e foi o utilizador que a
-- abriu ou aceitou (origem ≠ 'estrategia': as cópias das contas-mestre não contam, eram milhares por
-- mês), a base pede ao site o aviso. O site confirma tudo na base antes de avisar e só avisa uma vez
-- por posição (funded_avisos_saida). O pedido nunca trava o motor: qualquer erro é engolido.
--
-- funded_avisos_conta: o interruptor por conta («Avisar quando as minhas trades atingem a saída»),
-- ligado por omissão (sem linha = ligado).

create table if not exists public.funded_avisos_saida (
  position_id uuid primary key,
  criado_em timestamptz not null default now()
);
alter table public.funded_avisos_saida enable row level security;

create table if not exists public.funded_avisos_conta (
  account_id uuid primary key references public.mtm_trading_accounts(id) on delete cascade,
  saidas boolean not null default true,
  atualizado_em timestamptz not null default now()
);
alter table public.funded_avisos_conta enable row level security;

create or replace function public.funded_aviso_saida_emitir()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not (
    (tg_op = 'UPDATE' and old.estado = 'aberta' and new.estado = 'fechada')
    or (tg_op = 'INSERT' and new.estado = 'fechada' and new.mae_id is not null)
  ) then
    return null;
  end if;
  if coalesce(new.motivo_fecho, '') not in ('sl', 'tp', 'tp_parcial', 'stop_out') then return null; end if;
  if coalesce(new.origem, 'manual') = 'estrategia' then return null; end if;
  begin
    perform net.http_post(
      url := 'https://www.morethanmoney.pt/api/mtmfunded/simulado/aviso-saida',
      body := jsonb_build_object('positionId', new.id),
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 5000
    );
  exception when others then
    null;
  end;
  return null;
end;
$$;

drop trigger if exists funded_aviso_saida_trg on public.funded_positions;
create trigger funded_aviso_saida_trg
  after insert or update on public.funded_positions
  for each row execute function public.funded_aviso_saida_emitir();
