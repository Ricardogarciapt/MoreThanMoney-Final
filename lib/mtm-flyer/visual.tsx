/**
 * Desenho único dos flyers de resultados (diário e semanal), escolhido pelo Ricardo a 19/12/2026.
 *
 * Nada de nomes de estratégias nem de scanners: só «trades partilhadas», «trades ganhas», a
 * percentagem de ganhas e os pips. Pips só de forex e metais; índices e cripto contam nas trades e
 * nas ganhas, mas não nos pips (misturar pontos de BTC/NAS100 com pips dava números sem sentido).
 *
 * Duas variantes, ambas publicadas em PT e EN:
 *   · `pips`  (modelo C) — pips em grande, barra ganhas/partilhadas, melhor trade;
 *   · `frase` (modelo D) — «148 trades partilhadas. 95 ganhas.» e pips/percentagem lado a lado.
 * Duas marcas: `mtm` (ouro sobre carvão, QR para o registo na app) e `circlehub` (lima sobre tinta,
 * sem nada da MTM visível, QR para o bot do Circle Hub).
 *
 * É JSX para `next/og` (Satori): só flexbox, cada div com vários filhos leva display:flex.
 */

import QRCode from 'qrcode'
import type { FlyerLang } from './weekly-stats'

/** 23900 → «23.900» (PT) / «23,900» (EN). Cópia local para o desenho não puxar o Supabase. */
function fmtNum(n: number, lang: FlyerLang): string {
  return Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'en' ? ',' : '.')
}

export type VarianteFlyer = 'pips' | 'frase'
export type MarcaFlyer = 'mtm' | 'circlehub'
export type PeriodoFlyer = 'dia' | 'semana'

export interface ResumoFlyer {
  trades: number
  ganhas: number
  /** Pips em forex e metais (índices e cripto ficam de fora). */
  pips: number
  melhorPips: number
  melhorSimbolo: string | null
}

export function lerVariante(v: string | null | undefined): VarianteFlyer {
  return v === 'frase' ? 'frase' : 'pips'
}
export function lerMarca(v: string | null | undefined): MarcaFlyer {
  return v === 'circlehub' ? 'circlehub' : 'mtm'
}

/** Percentagem de trades ganhas sobre as partilhadas (BE conta como não ganha). */
export function pctGanhas(r: ResumoFlyer): number {
  return r.trades > 0 ? Math.round((r.ganhas / r.trades) * 100) : 0
}

export const LINK_REGISTO: Record<MarcaFlyer, string> = {
  mtm: 'https://www.morethanmoney.pt/register?utm_source=flyer&utm_medium=resultados',
  circlehub: 'https://t.me/MTMCircleBot?start=src_flyer',
}

export async function qrDataUrl(marca: MarcaFlyer): Promise<string> {
  return QRCode.toDataURL(LINK_REGISTO[marca], { margin: 0, width: 520, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
}

/** Montserrat 800 (servida pelo próprio site). Sem ela o flyer cai na letra por omissão. */
export async function fontesFlyer(origin: string) {
  try {
    const r = await fetch(`${origin}/fonts/Montserrat-800.woff`)
    if (!r.ok) return undefined
    return [{ name: 'Montserrat', data: await r.arrayBuffer(), weight: 800 as const, style: 'normal' as const }]
  } catch {
    return undefined
  }
}

const TEMA = {
  mtm: { acento: '#D2A63C', claro: '#E9C46A', fundo: '#09090a', grad: 'linear-gradient(180deg, #F6DE93 0%, #E9C46A 35%, #D2A63C 70%, #A87C22 100%)', btnTexto: '#000' },
  circlehub: { acento: '#c8f169', claro: '#dcf79a', fundo: '#0b0d12', grad: 'linear-gradient(180deg, #ecfcc4 0%, #dcf79a 35%, #c8f169 70%, #93b83f 100%)', btnTexto: '#0b0d12' },
} as const

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

const TXT = {
  pt: {
    titulo: (p: PeriodoFlyer) => (p === 'semana' ? ['RESULTADOS', 'DA SEMANA'] : ['RESULTADOS', 'DE HOJE']),
    pipsQuando: (p: PeriodoFlyer) => (p === 'semana' ? 'PIPS NA SEMANA' : 'PIPS HOJE'),
    kicker: (p: PeriodoFlyer) => (p === 'semana' ? 'ESTA SEMANA' : 'HOJE'),
    ganhas: 'ganhas',
    acerto: 'de acerto',
    partilhadas: 'partilhadas',
    frase1: (n: string) => `${n} trades partilhadas.`,
    frase2: (n: string) => `${n} ganhas.`,
    lblPips: 'PIPS',
    lblGanhas: 'TRADES GANHAS',
    melhor: 'Melhor trade:',
    em: 'em',
    vazio: 'Sem trades fechadas.',
  },
  en: {
    titulo: (p: PeriodoFlyer) => (p === 'semana' ? ['WEEKLY', 'RESULTS'] : ["TODAY'S", 'RESULTS']),
    pipsQuando: (p: PeriodoFlyer) => (p === 'semana' ? 'PIPS THIS WEEK' : 'PIPS TODAY'),
    kicker: (p: PeriodoFlyer) => (p === 'semana' ? 'THIS WEEK' : 'TODAY'),
    ganhas: 'won',
    acerto: 'win rate',
    partilhadas: 'shared',
    frase1: (n: string) => `${n} trades shared.`,
    frase2: (n: string) => `${n} won.`,
    lblPips: 'PIPS',
    lblGanhas: 'TRADES WON',
    melhor: 'Best trade:',
    em: 'on',
    vazio: 'No closed trades.',
  },
} as const

const RODAPE = {
  mtm: {
    pt: {
      h1: 'Recebe os sinais',
      h2: 'na app MTM',
      s: 'Aponta a câmara ao código e cria a tua conta grátis em 1 minuto.',
      contacto: 'WhatsApp +351 912 666 699',
      btn: 'REGISTO GRÁTIS',
      qr: 'REGISTA-TE JÁ',
      d1: 'Contas-mestre MTM (simuladas) que o MTM Auto copia · pips em forex e ouro.',
      d2: 'Conteúdo educativo, não é consultoria financeira. Resultados passados não garantem futuros.',
    },
    en: {
      h1: 'Get the signals',
      h2: 'in the MTM app',
      s: 'Point your camera at the code and create your free account in 1 minute.',
      contacto: 'WhatsApp +351 912 666 699',
      btn: 'FREE SIGN-UP',
      qr: 'SIGN UP NOW',
      d1: 'MTM master accounts (simulated) copied by MTM Auto · pips on forex and gold.',
      d2: 'Educational content, not financial advice. Past results do not guarantee future results.',
    },
  },
  circlehub: {
    pt: {
      h1: 'Todos os sinais',
      h2: 'ao vivo no Telegram',
      s: 'Aponta a câmara ao código e fala com o bot do Circle Hub.',
      contacto: 'circlhub.online',
      btn: 'ENTRAR GRÁTIS',
      qr: 'ENTRA JÁ',
      d1: 'Contas da casa que os grupos Circle Hub seguem · pips em forex e ouro.',
      d2: 'Conteúdo educativo, não é consultoria financeira. Resultados passados não garantem futuros.',
    },
    en: {
      h1: 'Get every signal',
      h2: 'live on Telegram',
      s: 'Point your camera at the code and talk to the Circle Hub bot.',
      contacto: 'circlhub.online',
      btn: 'JOIN FREE',
      qr: 'JOIN NOW',
      d1: 'House accounts followed by the Circle Hub groups · pips on forex and gold.',
      d2: 'Educational content, not financial advice. Past results do not guarantee future results.',
    },
  },
} as const

export interface PropsFlyer {
  r: ResumoFlyer
  variante: VarianteFlyer
  periodo: PeriodoFlyer
  lang: FlyerLang
  marca: MarcaFlyer
  /** «14 – 18 DEZEMBRO 2026 · SEG–SEX» ou «18 DEZEMBRO 2026». */
  periodoLabel: string
  /** URL absoluto do logótipo MTM (ignorado no Circle Hub). */
  logoUrl: string
  qr: string
  /** true quando a Montserrat carregou. */
  comFonte: boolean
}

export function FlyerResultados(p: PropsFlyer) {
  const t = TXT[p.lang]
  const ro = RODAPE[p.marca][p.lang]
  const c = TEMA[p.marca]
  const F = p.comFonte ? 'Montserrat' : 'sans-serif'
  const pct = pctGanhas(p.r)
  const fmt = (n: number) => fmtNum(n, p.lang)
  const pipsTxt = (p.r.pips > 0 ? '+' : p.r.pips < 0 ? '−' : '') + fmt(Math.abs(p.r.pips))
  const ouro = { backgroundImage: c.grad, backgroundClip: 'text' as const, color: 'transparent' }
  const corPips = p.r.pips >= 0 ? ouro : { color: '#ffffff' }
  const [t1, t2] = t.titulo(p.periodo)
  const melhor =
    p.r.melhorPips > 0 && p.r.melhorSimbolo ? (
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 40, fontSize: 34, color: '#e0e0e0' }}>
        <span>{`🏆 ${t.melhor}`}</span>
        <span style={{ color: c.claro, fontWeight: 700, margin: '0 10px' }}>{`+${fmt(p.r.melhorPips)} pips`}</span>
        <span>{`${t.em} ${p.r.melhorSimbolo}`}</span>
      </div>
    ) : null

  const corpoPips = (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontFamily: F, fontWeight: 800, fontSize: pipsTxt.length > 6 ? 200 : 236, lineHeight: 1, letterSpacing: -6, ...corPips }}>{pipsTxt}</div>
        <div style={{ display: 'flex', fontSize: 38, fontWeight: 700, letterSpacing: 7, marginTop: 14 }}>{t.pipsQuando(p.periodo)}</div>
      </div>
      <div style={{ display: 'flex', marginTop: 74, height: 66, borderRadius: 999, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', width: `${Math.max(pct, p.r.trades > 0 ? 3 : 0)}%`, height: '100%', backgroundImage: `linear-gradient(90deg, ${c.acento}, ${c.claro})`, borderRadius: 999 }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 24, fontSize: 32, color: '#e6e6e6' }}>
        <div style={{ display: 'flex', alignItems: 'baseline' }}>
          <span style={{ fontFamily: F, fontWeight: 800, fontSize: 48, color: c.claro, marginRight: 10 }}>{fmt(p.r.ganhas)}</span>
          <span>{t.ganhas}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline' }}>
          <span style={{ fontFamily: F, fontWeight: 800, fontSize: 48, color: '#fff', marginRight: 10 }}>{`${pct}%`}</span>
          <span>{t.acerto}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline' }}>
          <span style={{ fontFamily: F, fontWeight: 800, fontSize: 48, color: '#fff', marginRight: 10 }}>{fmt(p.r.trades)}</span>
          <span>{t.partilhadas}</span>
        </div>
      </div>
      {melhor}
    </div>
  )

  const corpoFrase = (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', fontSize: 32, letterSpacing: 6, color: '#9a9a9a', fontWeight: 700 }}>{t.kicker(p.periodo)}</div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 16, fontFamily: F, fontWeight: 800, fontSize: p.lang === 'en' ? 92 : 100, lineHeight: 1.05, letterSpacing: -2 }}>
        <div style={{ display: 'flex', color: '#fff' }}>{t.frase1(fmt(p.r.trades))}</div>
        <div style={{ display: 'flex', ...ouro }}>{t.frase2(fmt(p.r.ganhas))}</div>
      </div>
      <div style={{ display: 'flex', height: 2, marginTop: 64, marginBottom: 64, backgroundImage: `linear-gradient(90deg, ${c.acento}, rgba(0,0,0,0))` }} />
      <div style={{ display: 'flex' }}>
        {[
          { v: pipsTxt, l: t.lblPips, estilo: corPips },
          { v: `${pct}%`, l: t.lblGanhas, estilo: { color: '#fff' } },
        ].map((x) => (
          <div key={x.l} style={{ display: 'flex', flexDirection: 'column', flex: 1, borderLeft: `6px solid ${c.acento}`, paddingLeft: 30, marginRight: 24 }}>
            <div style={{ display: 'flex', fontFamily: F, fontWeight: 800, fontSize: 124, lineHeight: 1, letterSpacing: -3, ...x.estilo }}>{x.v}</div>
            <div style={{ display: 'flex', fontSize: 30, color: '#aaa', letterSpacing: 3, marginTop: 14, fontWeight: 700 }}>{x.l}</div>
          </div>
        ))}
      </div>
      {melhor}
    </div>
  )

  const marcaTopo =
    p.marca === 'mtm' ? (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.logoUrl} alt="" width={210} height={210} />
        <div style={{ display: 'flex', fontSize: 24, letterSpacing: 10, color: c.claro, fontWeight: 700 }}>MORE THAN MONEY</div>
      </div>
    ) : (
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 40, marginBottom: 30 }}>
        <svg width="96" height="96" viewBox="0 0 32 32">
          <circle cx="16" cy="16" r="11" fill="none" stroke="#c8f169" strokeWidth="2.4" />
          <circle cx="16" cy="16" r="5.5" fill="none" stroke="#eceef3" strokeWidth="2.4" />
          <circle cx="16" cy="5" r="2.4" fill="#c8f169" />
        </svg>
        <div style={{ display: 'flex', fontFamily: F, fontWeight: 800, fontSize: 50, letterSpacing: 4, marginLeft: 22, color: '#eceef3' }}>CIRCLE HUB</div>
      </div>
    )

  const grelha: number[] = []
  for (let i = 90; i < 1920; i += 90) grelha.push(i)

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', color: '#fff', fontFamily: 'sans-serif', backgroundColor: c.fundo, backgroundImage: `radial-gradient(ellipse 80% 40% at 50% -5%, ${rgba(c.acento, 0.28)}, rgba(0,0,0,0) 70%), radial-gradient(ellipse 70% 30% at 50% 105%, ${rgba(c.acento, 0.14)}, rgba(0,0,0,0) 70%)` }}>
      <svg width="1080" height="1920" style={{ position: 'absolute', top: 0, left: 0 }}>
        {grelha.map((g) => (
          <line key={`h${g}`} x1="0" y1={g} x2="1080" y2={g} stroke="rgba(255,255,255,0.03)" />
        ))}
        {grelha.filter((g) => g < 1080).map((g) => (
          <line key={`v${g}`} x1={g} y1="0" x2={g} y2="1920" stroke="rgba(255,255,255,0.03)" />
        ))}
        <path d="M0 1500 L120 1460 L210 1480 L320 1390 L420 1410 L520 1320 L610 1350 L720 1250 L820 1270 L930 1170 L1080 1120 L1080 1920 L0 1920 Z" fill={rgba(c.acento, 0.07)} />
        <path d="M0 1500 L120 1460 L210 1480 L320 1390 L420 1410 L520 1320 L610 1350 L720 1250 L820 1270 L930 1170 L1080 1120" fill="none" stroke={rgba(c.acento, 0.3)} strokeWidth="3" />
      </svg>
      <div style={{ position: 'absolute', top: 26, left: 26, right: 26, bottom: 26, display: 'flex', border: `2px solid ${rgba(c.acento, 0.5)}`, borderRadius: 44 }} />
      <div style={{ position: 'absolute', top: 38, left: 38, right: 38, bottom: 38, display: 'flex', border: `1px solid ${rgba(c.acento, 0.14)}`, borderRadius: 34 }} />

      <div style={{ position: 'absolute', top: 64, left: 76, right: 76, bottom: 56, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {marcaTopo}
        <div style={{ display: 'flex', fontFamily: F, fontWeight: 800, fontSize: 64, letterSpacing: -1, marginTop: 18 }}>
          <span style={{ color: '#fff', marginRight: 18 }}>{t1}</span>
          <span style={ouro}>{t2}</span>
        </div>
        <div style={{ display: 'flex', marginTop: 22, fontSize: 28, color: '#e6e6e6', letterSpacing: 3, fontWeight: 700, border: `1px solid ${rgba(c.acento, 0.6)}`, borderRadius: 999, padding: '12px 34px', background: rgba(c.acento, 0.08) }}>
          {p.periodoLabel}
        </div>
      </div>

      <div style={{ display: 'flex', flexGrow: 1 }} />
      {p.r.trades === 0 ? (
        <div style={{ display: 'flex', justifyContent: 'center', fontSize: 44, color: '#bbb' }}>{t.vazio}</div>
      ) : p.variante === 'frase' ? (
        corpoFrase
      ) : (
        corpoPips
      )}
      <div style={{ display: 'flex', flexGrow: 1.2 }} />

      <div style={{ display: 'flex', alignItems: 'stretch', backgroundImage: `linear-gradient(135deg, ${rgba(c.acento, 0.16)}, ${rgba(c.acento, 0.04)})`, border: `2px solid ${rgba(c.acento, 0.55)}`, borderRadius: 34, padding: 30 }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1, paddingRight: 28 }}>
          <div style={{ display: 'flex', flexDirection: 'column', fontFamily: F, fontWeight: 800, fontSize: 44, lineHeight: 1.1 }}>
            <span style={{ color: '#fff' }}>{ro.h1}</span>
            <span style={ouro}>{ro.h2}</span>
          </div>
          <div style={{ display: 'flex', fontSize: 27, color: '#d8d8d8', marginTop: 14, lineHeight: 1.35 }}>{ro.s}</div>
          <div style={{ display: 'flex', fontSize: 27, color: c.claro, fontWeight: 700, marginTop: 6 }}>{ro.contacto}</div>
          <div style={{ display: 'flex', alignSelf: 'flex-start', marginTop: 22, backgroundImage: `linear-gradient(180deg, ${c.claro}, ${c.acento})`, color: c.btnTexto, fontWeight: 800, fontSize: 26, borderRadius: 999, padding: '14px 30px' }}>
            {ro.btn}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 300, background: '#fff', borderRadius: 26, padding: 22, boxShadow: `0 0 0 6px ${rgba(c.acento, 0.35)}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.qr} alt="" width={256} height={256} />
          <div style={{ display: 'flex', color: '#000', fontWeight: 800, fontSize: 21, marginTop: 10, letterSpacing: 1 }}>{ro.qr}</div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 22, fontSize: 18, color: '#7e7e7e', lineHeight: 1.5 }}>
        <div style={{ display: 'flex' }}>{ro.d1}</div>
        <div style={{ display: 'flex' }}>{ro.d2}</div>
      </div>
      </div>
    </div>
  )
}

/** Junta as estratégias num só resumo (o flyer não nomeia estratégias). */
export function resumoDaSemana(
  estrategias: { trades: number; wins: number; pips: number; bestPips: number; bestSymbol: string | null }[],
): ResumoFlyer {
  const melhor = [...estrategias].sort((a, b) => b.bestPips - a.bestPips)[0]
  return {
    trades: estrategias.reduce((a, e) => a + e.trades, 0),
    ganhas: estrategias.reduce((a, e) => a + e.wins, 0),
    pips: Math.round(estrategias.reduce((a, e) => a + e.pips, 0)),
    melhorPips: Math.round(melhor?.bestPips ?? 0),
    melhorSimbolo: melhor?.bestSymbol ?? null,
  }
}

const MESES_PT = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO']
const MESES_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']

/** `2026-12-18` → «18 DEZEMBRO 2026» / «18 DECEMBER 2026». */
export function rotuloDia(dia: string, lang: FlyerLang): string {
  const [a, m, d] = dia.split('-').map(Number) as [number, number, number]
  return `${d} ${(lang === 'en' ? MESES_EN : MESES_PT)[m - 1]} ${a}`
}
