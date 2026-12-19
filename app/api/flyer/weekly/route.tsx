/**
 * FLYER "Resultados da Semana" — imagem 1080×1920 (formato story) gerada ao vivo com os números
 * canónicos da semana (lib/mtm-flyer/weekly-stats) e o desenho de lib/mtm-flyer/visual.
 *
 * É esta imagem que o cron semanal envia por Telegram e agenda como Instagram Story: o Telegram e
 * o Graph API do IG fazem fetch deste URL diretamente, por isso a rota é pública e devolve PNG.
 *   ?w=YYYY-MM-DD   segunda-feira (regenera semanas passadas)
 *   ?lang=pt|en     ?v=pips|frase (modelos C e D, 19/12/2026)   ?marca=mtm|circlehub
 */

import { ImageResponse } from 'next/og'
import { getWeeklyFlyerStats, type FlyerLang } from '@/lib/mtm-flyer/weekly-stats'
import { FlyerResultados, fontesFlyer, lerMarca, lerVariante, qrDataUrl, resumoDaSemana } from '@/lib/mtm-flyer/visual'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request) {
  const url = new URL(request.url)
  const lang: FlyerLang = url.searchParams.get('lang') === 'en' ? 'en' : 'pt'
  const variante = lerVariante(url.searchParams.get('v'))
  const marca = lerMarca(url.searchParams.get('marca'))
  const stats = await getWeeklyFlyerStats(url.searchParams.get('w'))
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || `${url.protocol}//${url.host}`
  const [qr, fonts] = await Promise.all([qrDataUrl(marca), fontesFlyer(origin)])
  const periodoLabel = lang === 'en' ? `${stats.periodLabelEn} · MON–FRI` : `${stats.periodLabel} · SEG–SEX`

  return new ImageResponse(
    FlyerResultados({
      r: resumoDaSemana(stats.estrategias),
      variante,
      periodo: 'semana',
      lang,
      marca,
      periodoLabel,
      logoUrl: `${origin}/logo-mtm-transparent.png`,
      qr,
      comFonte: !!fonts,
    }),
    {
      width: 1080,
      height: 1920,
      emoji: 'twemoji',
      fonts,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300' },
    },
  )
}
