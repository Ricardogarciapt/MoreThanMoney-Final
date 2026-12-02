/**
 * Cron do FUNIL IG — Prospector + Setter (comment → DM). Corre a cada 30 min para apanhar a
 * intenção enquanto está quente. Deteta palavras-chave nos comentários e envia DM com a oferta.
 * O Closer (conversa na DM) é o motor nativo em lib/instagram/dm-closer.ts (webhook
 * /api/webhooks/instagram) + o link fecha (Telegram/register).
 */
import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { runIgFunnel } from "@/lib/instagram/funnel"
import { reenviarDmsPorSair } from "@/lib/instagram/setter"
import { runFbFunil } from "@/lib/facebook/funil-paginas"
import { runFunilCircleHub } from "@/lib/circlehub/funil-instagram"
import { runFunilMentoras } from "@/lib/mentoras/funil-instagram"

export const dynamic = "force-dynamic"
export const maxDuration = 120

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const result = await runIgFunnel()
  // As DMs do setter cujo envio imediato falhou: reenviam-se até 48 h depois do comentário; a
  // partir daí ficam `expirado` e nunca saem (lib/envios-aprovacao.ts, `dm_ao_comentador`).
  let reenvio = { enviadas: 0, expiradas: 0 }
  try { reenvio = await reenviarDmsPorSair() } catch {}
  // As Páginas do Facebook (MTM e Ricardo Garcia) com as mesmas palavras-chave (lib/facebook/funil-paginas.ts).
  let facebook: Awaited<ReturnType<typeof runFbFunil>> = []
  try { facebook = await runFbFunil() } catch (e) { console.error("[ig-funnel] facebook:", e) }
  // O @circlehub.online, em inglês e com links do Circle Hub (lib/circlehub/funil-instagram.ts).
  let circlehub: Awaited<ReturnType<typeof runFunilCircleHub>> | null = null
  try { circlehub = await runFunilCircleHub() } catch (e) { console.error("[ig-funnel] circlehub:", e) }
  // Íris e Ivy: os 3 guiões do portefólio UGC por DM a quem comenta a palavra (lib/mentoras/funil-instagram.ts).
  let mentoras: Awaited<ReturnType<typeof runFunilMentoras>> = []
  try { mentoras = await runFunilMentoras() } catch (e) { console.error("[ig-funnel] mentoras:", e) }
  const dms = result.accounts.reduce((s, a) => s + a.dmsSent, 0)
  const leads = result.accounts.reduce((s, a) => s + a.leads, 0)
  console.log(`[ig-funnel] leads=${leads} dms=${dms} ::`, JSON.stringify(result.accounts), "facebook:", JSON.stringify(facebook), "circlehub:", JSON.stringify(circlehub), "mentoras:", JSON.stringify(mentoras))
  return NextResponse.json({ leads, dms, reenvio, facebook, circlehub, mentoras, ...result })
}
