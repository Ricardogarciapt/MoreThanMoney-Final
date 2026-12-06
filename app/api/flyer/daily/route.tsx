/**
 * FLYER "Resultados de Hoje" — imagem 1080×1920 gerada ao vivo com os números do dia
 * (lib/mtm-flyer/daily-stats). O cron diário (22:00 Lisboa) envia este URL ao MTM Chat;
 * o Telegram faz fetch dele, por isso a rota é pública. `?d=YYYY-MM-DD` regenera um dia.
 */

import { ImageResponse } from 'next/og'
import { createClient } from '@supabase/supabase-js'
import { medirDia, diaLisboa } from '@/lib/mtm-flyer/daily-stats'
import { fmtNum, fmtSignedNum, fmtUsd, winRatePct } from '@/lib/mtm-flyer/weekly-stats'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const GOLD = '#efb810'
const GREY = '#bdbdbd'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const dRaw = url.searchParams.get('d')
  const dia = dRaw && /^\d{4}-\d{2}-\d{2}$/.test(dRaw) ? dRaw : diaLisboa()
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
  const stats = await medirDia(db, dia)
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || `${url.protocol}//${url.host}`
  const lista = stats.estrategias.slice(0, 8)
  const compacto = lista.length > 4
  const wrTotal = winRatePct(stats.totalWins, stats.totalLosses)

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#000', color: '#fff', padding: '56px 64px 52px', fontFamily: 'sans-serif', position: 'relative' }}>
        <div style={{ position: 'absolute', top: 28, left: 28, right: 28, bottom: 28, border: '2px solid rgba(239,184,16,0.5)', borderRadius: 36, display: 'flex' }} />
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${origin}/logo-mtm-transparent.png`} alt="" width={compacto ? 130 : 190} height={compacto ? 130 : 190} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', fontSize: 64, fontWeight: 700 }}>
          <span style={{ color: '#fff' }}>RESULTADOS </span>
          <span style={{ color: GOLD }}>DE HOJE</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14, marginBottom: 24 }}>
          <div style={{ display: 'flex', fontSize: 30, color: '#d9d9d9', letterSpacing: 2, border: '1px solid rgba(239,184,16,0.55)', borderRadius: 999, padding: '12px 34px', background: 'rgba(239,184,16,0.07)' }}>
            {stats.dataLabel}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: compacto ? 18 : 26 }}>
          <div style={{ display: 'flex', fontSize: compacto ? 104 : 128, fontWeight: 700, color: GOLD, lineHeight: 1 }}>{fmtSignedNum(stats.totalPips, 'pt')}</div>
          <div style={{ display: 'flex', fontSize: 34, letterSpacing: 4, fontWeight: 700, marginTop: 8 }}>PIPS EM TRADES FECHADAS</div>
          {stats.totalPoints !== 0 ? (
            <div style={{ display: 'flex', fontSize: 28, color: GREY, marginTop: 6 }}>{`${fmtSignedNum(stats.totalPoints, 'pt')} pontos em índices e cripto`}</div>
          ) : null}
          {wrTotal != null ? (
            <div style={{ display: 'flex', fontSize: 30, color: '#fff', marginTop: 10 }}>{`${stats.totalTrades} trades · ${wrTotal}% win rate`}</div>
          ) : null}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: compacto ? 10 : 18 }}>
          {lista.length === 0 ? <div style={{ display: 'flex', justifyContent: 'center', fontSize: 30, color: GREY }}>Sem trades fechadas hoje.</div> : null}
          {lista.map((e) => {
            const emPips = e.pips !== 0 || e.points === 0
            const wr = winRatePct(e.wins, e.losses)
            return (
              <div key={e.slug} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(239,184,16,0.35)', borderRadius: 24, padding: compacto ? '12px 28px' : '22px 32px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', fontSize: compacto ? 30 : 36, fontWeight: 700, color: '#fff' }}>{e.nome}</div>
                  <div style={{ display: 'flex', fontSize: compacto ? 21 : 24, color: GREY }}>
                    {`${e.trades} trades${wr != null ? ` · ${wr}% win rate` : ''}${e.bestPips > 0 ? ` · melhor +${fmtNum(e.bestPips, 'pt')}${e.bestSymbol ? ` ${e.bestSymbol}` : ''}` : ''}`}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <div style={{ display: 'flex', fontSize: compacto ? 42 : 52, fontWeight: 700, color: GOLD, lineHeight: 1 }}>
                    {emPips ? fmtSignedNum(e.pips, 'pt') : `${fmtSignedNum(e.points, 'pt')} pts`}
                  </div>
                  <div style={{ display: 'flex', fontSize: compacto ? 19 : 22, color: GREY, marginTop: 4 }}>
                    {emPips ? `pips ≈ ${fmtUsd(Math.round(e.pips * 0.1), 'pt')} c/ 0.01` : 'pontos'}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 'auto', gap: 10 }}>
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, color: GOLD }}>morethanmoney.pt</div>
          <div style={{ display: 'flex', fontSize: 18, color: GREY, textAlign: 'center' }}>
            Medido nas contas-mestre MTM (simuladas). Conteúdo educativo, não constitui consultoria financeira. Resultados passados não garantem resultados futuros.
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920 },
  )
}
