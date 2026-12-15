-- 15/12/2026 · funil do bot «copy trading de eleição MTM 2027» (lib/telegram-copytrading-funnel.ts).
-- Aplicada via MCP Supabase a 15/12.
alter table public.telegram_leads drop constraint if exists telegram_leads_interesse_check;
alter table public.telegram_leads add constraint telegram_leads_interesse_check
  check (interesse is null or interesse = any (array['ecossistema','mtmauto','indeciso','copytrading']));
