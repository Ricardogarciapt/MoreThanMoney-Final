import { NextRequest } from "next/server"
import { DEPS_REAIS, correrCuracao } from "@/lib/instagram/curation"
import { publicarFlyerDiario } from "@/lib/mtm-flyer/daily-publish"
import { isCronAuthorized } from "@/lib/cron-auth"

/**
 * Rota fina: a lógica vive em `lib/instagram/curation.ts` para a guarda a poder correr com dependências falsas
 * (base, Instagram, IA) sem Next nem rede. Ver o cabeçalho de lá.
 *
 * 03/12/2026: este cron (de hora a hora) também dispara o flyer diário «Resultados de Hoje» no MTM Chat às
 * 22:00 de Lisboa — o projeto Vercel está no limite de 100 crons, por isso não há um cron novo. Best-effort:
 * uma falha no flyer não estraga a curadoria, e o flyer só sai uma vez por dia (dedup).
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const resposta = await correrCuracao(request, DEPS_REAIS)
  if (isCronAuthorized(request)) try {
    const flyer = await publicarFlyerDiario()
    if (!flyer.ok) console.error("[flyer-diario]", flyer.error)
  } catch (e) {
    console.error("[flyer-diario] falhou", e)
  }
  return resposta
}
