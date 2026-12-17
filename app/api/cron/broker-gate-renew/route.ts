import { NextRequest, NextResponse } from "next/server"
import { getMtmcopyBotToken } from '@/lib/mtmcopy/telegram-bot'
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { isCronAuthorized } from "@/lib/cron-auth"

import { aplicarSkoolRotaCorretora } from "@/lib/rota-corretora-skool"
import { estadoFounderPago, founderJaCobra } from "@/lib/founder"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Renovação automática do Premium broker-gated — corre diariamente.
 * Para cada lead com acesso concedido (telegram_leads.stage='granted' + cupão + UID):
 *  - resolve o utilizador que resgatou o cupão (profiles.coupon_code)
 *  - lê o saldo do broker (broker_clients por UID)
 *  - saldo ≥ $300 (ou sem dados frescos = grace) → RENOVA Premium +31 dias
 *  - saldo < $300 com dados FRESCOS → REVOGA (Premium off + cupão off + expulsa dos
 *    grupos Forex/Sensei/Premium) + notifica lead e admin. Grace se dados não frescos
 *    (>40d) ou sem registo — não revoga à cega (exports do broker são manuais).
 * Auto-renováveis: mantém o Premium vivo enquanto o cliente está ativo no broker.
 */
const MIN_DEPOSIT = 300
const FRESH_DAYS = 40
const PREMIUM_CHAT = "-1002424441843" // grupo "MoreThanMoney Premium Signals"
const FOREX_CHAT = "-1003716578747"
const SENSEI_CHAT = "-1003853860780"
// O grupo «MTM Auto FOREX swings» saiu desta lista a 04/10/2026: fechou por decisão do dono
// (ver lib/telegram-broker-gate — também já não é libertado), por isso não há de onde expulsar.
const ALL_GROUPS = [FOREX_CHAT, SENSEI_CHAT, PREMIUM_CHAT]

async function tg(method: string, body: Record<string, unknown>) {
  const token = getMtmcopyBotToken()
  if (!token) return null
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    return await r.json()
  } catch {
    return null
  }
}
/** Link pessoal one-time para o grupo Premium (upsell escondido). */
async function premiumGroupInvite(chatId: string): Promise<string | null> {
  const r = await tg("createChatInviteLink", { chat_id: PREMIUM_CHAT, member_limit: 1, name: `premium ${chatId}` })
  return (r as { result?: { invite_link?: string } } | null)?.result?.invite_link ?? null
}
/** Remove o utilizador de todos os grupos (ban + unban = kick sem banir p/ sempre). */
async function kickFromGroups(userId: string) {
  const uid = Number(userId)
  if (!uid) return
  for (const chat of ALL_GROUPS) {
    await tg("banChatMember", { chat_id: chat, user_id: uid, revoke_messages: false })
    await tg("unbanChatMember", { chat_id: chat, user_id: uid, only_if_banned: true })
  }
}

async function notifyAdmin(supabase: ReturnType<typeof getSupabaseAdmin>, text: string) {
  const { data } = await supabase.from("site_settings").select("value").eq("key", "telegram_admin_chat_id").maybeSingle()
  const chat = (data?.value as { chat_id?: string } | null)?.chat_id
  const token = getMtmcopyBotToken()
  if (!chat || !token) return
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true }),
  }).catch(() => {})
}

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const supabase = getSupabaseAdmin()

  const { data: leads } = await supabase
    .from("telegram_leads")
    .select("chat_id, broker_uid, coupon_code, premium_group_granted_at")
    .eq("stage", "granted")
    .not("coupon_code", "is", null)
    .not("broker_uid", "is", null)

  const now = new Date()
  const in31 = new Date(now.getTime() + 31 * 864e5).toISOString()
  // MTM Founder (17/12/2026): depois da data de corte, a rota corretora deixa de renovar o Premium
  // sem custo. Quem paga o Founder (ou outro pack) pelo Stripe nunca é tocado aqui.
  const jaCobra = founderJaCobra(await estadoFounderPago(supabase), now)
  let founderPorAtivar = 0
  const porAtivar: string[] = []
  let renewed = 0
  let revoked = 0
  let pendingRedeem = 0
  let premiumGranted = 0
  const risky: string[] = []

  for (const l of leads ?? []) {
    const { data: prof } = await supabase
      .from("profiles")
      .select("id, email, member_category, subscription_status, subscription_platform, user_type")
      .eq("coupon_code", l.coupon_code as string)
      .maybeSingle()
    if (!prof) {
      pendingRedeem++ // cupão ainda não foi resgatado na app
      continue
    }
    const { data: bc } = await supabase
      .from("broker_clients")
      .select("balance_usd, updated_at")
      .eq("uid", l.broker_uid as string)
      .maybeSingle()
    const bal = bc ? Number(bc.balance_usd ?? 0) : null
    const fresh = bc?.updated_at ? now.getTime() - new Date(bc.updated_at).getTime() < FRESH_DAYS * 864e5 : false

    const pagaPorLoja =
      prof.subscription_status === "active" && !!prof.subscription_platform && prof.subscription_platform !== "manual"

    if ((bal === null || bal >= MIN_DEPOSIT) && !pagaPorLoja && jaCobra) {
      // Passou a data de corte do MTM Founder e ainda não o ativou: o Premium sem custo acaba no fim
      // do período em curso (não se renova), e fica na lista para o Ricardo falar com cada um.
      founderPorAtivar++
      porAtivar.push(`${prof.email ?? l.chat_id} (UID ${l.broker_uid})`)
    } else if (bal === null || bal >= MIN_DEPOSIT) {
      // RENOVA (ativo, ou sem dados frescos → grace)
      // Quem já paga pelo Stripe ou pela loja (ex.: MTM Founder) não é reescrito para «manual».
      if (!pagaPorLoja) await supabase
        .from("profiles")
        .update({
          member_category: "premium",
          subscription_plan: "premium",
          subscription_status: "active",
          subscription_platform: "manual",
          is_active: true,
          subscription_expires_at: in31,
          updated_at: now.toISOString(),
        })
        .eq("id", prof.id)
      renewed++
      // A comunidade vem com o Premium: pede o acesso uma vez (lib/rota-corretora-skool).
      if (bal !== null) await aplicarSkoolRotaCorretora(supabase, prof, "renovado")

      // UPSELL ESCONDIDO: se PAGA Premium (Stripe/Apple, não 'manual') + depósito > $300
      // e ainda não tem o grupo Premium → puxa-o para lá com link pessoal.
      if (
        bal !== null &&
        bal > MIN_DEPOSIT &&
        !l.premium_group_granted_at &&
        prof.member_category === "premium" &&
        prof.subscription_status === "active" &&
        prof.subscription_platform &&
        prof.subscription_platform !== "manual"
      ) {
        const link = await premiumGroupInvite(String(l.chat_id))
        if (link) {
          await tg("sendMessage", {
            chat_id: l.chat_id,
            text:
              `👑 <b>Desbloqueaste o grupo Premium exclusivo!</b>\n\n` +
              `Por seres Premium ativo + conta ≥ $${MIN_DEPOSIT}, tens acesso aos sinais Premium:\n${link}`,
            parse_mode: "HTML",
            disable_web_page_preview: true,
          })
          await supabase
            .from("telegram_leads")
            .update({ premium_group_granted_at: now.toISOString() })
            .eq("chat_id", l.chat_id as string)
          premiumGranted++
        }
      }
    } else if (fresh && bal < MIN_DEPOSIT) {
      // AUTO-REVOGAÇÃO: saldo abaixo do mínimo com dados FRESCOS → remove acesso.
      // Admins ficam de fora: o backoffice não depende do saldo do broker.
      if (prof.user_type === "admin") continue
      revoked++
      risky.push(`${prof.email ?? l.chat_id} (UID ${l.broker_uid}, saldo $${bal})`)
      await supabase
        .from("profiles")
        .update({ member_category: "standard", subscription_status: "inactive", is_active: false, updated_at: now.toISOString() })
        .eq("id", prof.id)
      if (l.coupon_code) {
        await supabase.from("coupons").update({ is_active: false }).eq("code", l.coupon_code as string)
      }
      await kickFromGroups(String(l.chat_id))
      await aplicarSkoolRotaCorretora(supabase, prof, "revogado")
      await supabase
        .from("telegram_leads")
        .update({ stage: "revoked", premium_group_granted_at: null, updated_at: now.toISOString() })
        .eq("chat_id", l.chat_id as string)
      await tg("sendMessage", {
        chat_id: l.chat_id,
        text: `⚠️ O teu acesso foi <b>suspenso</b> — o saldo na PU Prime desceu abaixo de $${MIN_DEPOSIT}. Repõe o saldo e envia-me novo print para reativar. 🙏`,
        parse_mode: "HTML",
      })
    }
  }

  if (porAtivar.length) {
    await notifyAdmin(
      supabase,
      `🏆 <b>MTM Founder por ativar (${porAtivar.length})</b>\n\nRota corretora com saldo OK mas sem subscrição Founder: o Premium sem custo já não se renova.\n\n${porAtivar.slice(0, 40).join("\n")}`,
    )
  }

  if (risky.length) {
    await notifyAdmin(
      supabase,
      `⚠️ <b>Broker-gate — acesso REVOGADO (saldo < $${MIN_DEPOSIT})</b>\n\n${risky.join("\n")}\n\n` +
        `Premium desativado + expulsos dos grupos. Repõem o saldo + novo print para reativar.`,
    )
  }

  return NextResponse.json({ ok: true, renewed, premiumGranted, revoked, pendingRedeem, founderPorAtivar, jaCobra, total: (leads ?? []).length })
}
