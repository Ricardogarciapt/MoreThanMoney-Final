/**
 * Recorte do histórico de uma trade grátis do Circle Hub, gerado ao vivo a partir da conta da casa.
 *
 *   GET /api/circlehub/resultado?msg=<chat_message_id>[&est=trendshot]            → PNG 1080×1080
 *   GET /api/circlehub/resultado?msg=<id>&f=story                                 → PNG 1080×1920 (stories)
 *   GET /api/circlehub/resultado?msg=<id>&formato=json                            → estado da posição
 *
 * O bot do Circle Hub (repo circlehub, bot/relay.mjs) pergunta o JSON até a posição fechar e depois
 * manda o PNG ao canal: o Telegram e o Graph API do Instagram fazem fetch deste URL diretamente, por
 * isso a rota é pública. Só mostra posições de contas da casa (ver lib/circlehub/resultado-trade.ts),
 * que já são públicas na auditoria. Marca Circle Hub (tinta + lima), sem «MTM» visível.
 */
import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'
import { resultadoDoSinal, type ResultadoTrade } from '@/lib/circlehub/resultado-trade'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

const TINTA = '#0b0d12'
const LIMA = '#c8f169'
const VERMELHO = '#ff6b6b'
const CINZA = '#9aa3b2'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const usd = (v: number) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const hora = (s?: string | null) => (s ? new Date(s).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '—')
const MOTIVO: Record<string, string> = { tp_parcial: 'Partial TP', tp: 'Take profit', sl: 'Stop', manual: 'Closed', be: 'Break-even', trailing: 'Trailing stop' }

function Linha({ a, b, c, cor }: { a: string; b: string; c: string; cor?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '18px 0', borderBottom: '1px solid rgba(255,255,255,0.08)', fontSize: 30 }}>
      <div style={{ display: 'flex', color: '#fff', width: 330 }}>{a}</div>
      <div style={{ display: 'flex', color: CINZA, width: 330 }}>{b}</div>
      <div style={{ display: 'flex', color: cor || '#fff', fontWeight: 700 }}>{c}</div>
    </div>
  )
}

function Cartao({ r, story }: { r: ResultadoTrade; story: boolean }) {
  const ganho = (r.resultado ?? 0) >= 0
  const cor = ganho ? LIMA : VERMELHO
  const lado = r.direcao === 'sell' ? 'SELL' : 'BUY'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: TINTA, padding: story ? '160px 70px 300px' : '70px', fontFamily: 'sans-serif', justifyContent: 'flex-start' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontSize: 34, color: LIMA, fontWeight: 700, letterSpacing: 2 }}>CIRCLE HUB</div>
        <div style={{ display: 'flex', fontSize: 26, color: CINZA }}>{`Account ${r.conta ?? ''} · trade history`}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 56, gap: 24 }}>
        <div style={{ display: 'flex', fontSize: 76, color: '#fff', fontWeight: 800 }}>{r.symbol}</div>
        <div style={{ display: 'flex', fontSize: 34, fontWeight: 700, color: TINTA, background: lado === 'BUY' ? LIMA : VERMELHO, padding: '6px 22px', borderRadius: 12 }}>{lado}</div>
        <div style={{ display: 'flex', fontSize: 34, color: CINZA }}>{`${r.volume} lot`}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 40 }}>
        <Linha a={`Open ${r.entrada}`} b={hora(r.abertaEm)} c="" />
        {(r.partes ?? []).slice(0, 5).map((p, i) => (
          <Linha key={i} a={`${MOTIVO[p.motivo ?? ''] ?? 'Closed'} ${p.preco ?? ''}`} b={`${p.volume} lot · ${hora(p.quando).slice(11)}`} c={usd(p.resultado)} cor={p.resultado >= 0 ? LIMA : VERMELHO} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 56, background: 'rgba(255,255,255,0.04)', border: `2px solid ${cor}`, borderRadius: 28, padding: '36px 44px' }}>
        <div style={{ display: 'flex', fontSize: 30, color: CINZA }}>Net P&L · closed trade</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 26 }}>
          <div style={{ display: 'flex', fontSize: 112, fontWeight: 800, color: cor }}>{usd(r.resultado ?? 0)}</div>
          {r.percentagem != null ? <div style={{ display: 'flex', fontSize: 40, color: cor }}>{`${r.percentagem >= 0 ? '+' : ''}${r.percentagem}%`}</div> : null}
        </div>
      </div>
      {story ? (
        // Convite escrito em grande: a API do Instagram não põe autocolante de link nas stories.
        // Fica no terço de baixo e acima dos 250 px finais (zona da barra de resposta).
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 'auto', background: LIMA, borderRadius: 32, padding: '34px 30px' }}>
          <div style={{ display: 'flex', fontSize: 50, fontWeight: 800, color: TINTA }}>Free signals every day</div>
          <div style={{ display: 'flex', fontSize: 46, fontWeight: 700, color: TINTA, marginTop: 8 }}>Join 👉 t.me/CircleHubSignals</div>
        </div>
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: story ? 30 : 'auto', paddingTop: story ? 0 : 40, fontSize: 24, color: CINZA }}>
        <div style={{ display: 'flex' }}>Free signal from t.me/CircleHubSignals · circlhub.online/audit</div>
        <div style={{ display: 'flex' }}>Educational content, not financial advice. Past results do not guarantee future results.</div>
      </div>
    </div>
  )
}

export async function GET(req: Request) {
  const u = new URL(req.url)
  const msg = u.searchParams.get('msg') || ''
  if (!UUID.test(msg)) return NextResponse.json({ erro: 'msg inválido' }, { status: 400 })
  const r = await resultadoDoSinal(msg, u.searchParams.get('est'))
  if (u.searchParams.get('formato') === 'json') {
    return NextResponse.json(r, { headers: { 'cache-control': 'no-store' } })
  }
  if (r.estado !== 'fechada') return NextResponse.json({ estado: r.estado }, { status: 404 })
  const story = u.searchParams.get('f') === 'story'
  return new ImageResponse(<Cartao r={r} story={story} />, {
    width: 1080,
    height: story ? 1920 : 1080,
    headers: { 'cache-control': 'public, max-age=86400, immutable' },
  })
}
