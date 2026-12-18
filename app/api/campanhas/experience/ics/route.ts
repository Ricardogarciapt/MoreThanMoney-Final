import { NextResponse } from 'next/server'
import { ficheiroIcs, lerEventoExperience } from '@/lib/campanhas/experience'

export const dynamic = 'force-dynamic'

/** GET /api/campanhas/experience/ics — o evento para a agenda (Apple, Outlook, Google). */
export async function GET() {
  const ev = await lerEventoExperience()
  return new NextResponse(ficheiroIcs(ev), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="morethanmoney-experience.ics"',
      'Cache-Control': 'public, max-age=600',
    },
  })
}
