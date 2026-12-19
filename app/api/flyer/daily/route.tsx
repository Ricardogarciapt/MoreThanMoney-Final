/**
 * FLYER "Resultados de Hoje" — imagem 1080×1920 gerada ao vivo com os números do dia
 * (lib/mtm-flyer/daily-stats) e o desenho de lib/mtm-flyer/visual. O cron diário (22:00 Lisboa)
 * publica este URL; o Telegram e o IG fazem fetch dele, por isso a rota é pública.
 *   ?d=YYYY-MM-DD   ?lang=pt|en   ?v=pips|frase   ?marca=mtm|circlehub
 */

import { ImageResponse } from 'next/og'
import { createClient } from '@supabase/supabase-js'
import { medirDia, diaLisboa } from '@/lib/mtm-flyer/daily-stats'
import type { FlyerLang } from '@/lib/mtm-flyer/weekly-stats'
import { FlyerResultados, fontesFlyer, lerMarca, lerVariante, qrDataUrl, resumoDaSemana, rotuloDia } from '@/lib/mtm-flyer/visual'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request) {
  const url = new URL(request.url)
  const dRaw = url.searchParams.get('d')
  const dia = dRaw && /^\d{4}-\d{2}-\d{2}$/.test(dRaw) ? dRaw : diaLisboa()
  const lang: FlyerLang = url.searchParams.get('lang') === 'en' ? 'en' : 'pt'
  const variante = lerVariante(url.searchParams.get('v'))
  const marca = lerMarca(url.searchParams.get('marca'))
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || `${url.protocol}//${url.host}`
  const [stats, qr, fonts] = await Promise.all([medirDia(db, dia), qrDataUrl(marca), fontesFlyer(origin)])

  return new ImageResponse(
    FlyerResultados({
      r: resumoDaSemana(stats.estrategias),
      variante,
      periodo: 'dia',
      lang,
      marca,
      periodoLabel: rotuloDia(dia, lang),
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
