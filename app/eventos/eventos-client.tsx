'use client'

/**
 * /eventos — landing do MoreThanMoney Experience (27/02/2027).
 *
 * Página longa e deslizável, em cartões, com ritmo de lançamento: hero de palco com contagem,
 * fita a correr, razões, o Ricardo, programa, goodie bag, bilhetes com Early Bird, partilha com QR,
 * formulário curto e FAQ. O checkout é o do Eventbrite (janela modal oficial, eb_widgets.js); se o
 * script não carregar, o botão abre a página do evento no Eventbrite.
 *
 * Números (preços, datas, lotação) vêm todos de lib/eventos/experience.ts.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  BILHETES,
  CUPAO_FOUNDER,
  EARLY_BIRD_FIM_ISO,
  EVENTBRITE_EVENT_ID,
  EVENTBRITE_URL,
  EVENTO_CAPACIDADE,
  EVENTO_INICIO_ISO,
  GOODIE_BAG,
  emEarlyBird,
  euros,
  precoAtual,
  type Bilhete,
} from '@/lib/eventos/experience'

const OURO = '#D2A63C'
const OURO_CLARO = '#E9C46A'

declare global {
  interface Window {
    EBWidgets?: { createWidget: (o: Record<string, unknown>) => void }
  }
}

// ─── utilidades ─────────────────────────────────────────────────────────────

function useContagem(alvoIso: string) {
  const [agora, setAgora] = useState<number | null>(null)
  useEffect(() => {
    setAgora(Date.now())
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const ms = agora == null ? 0 : Math.max(0, Date.parse(alvoIso) - agora)
  return {
    pronto: agora != null,
    dias: Math.floor(ms / 86_400_000),
    horas: Math.floor((ms % 86_400_000) / 3_600_000),
    minutos: Math.floor((ms % 3_600_000) / 60_000),
    segundos: Math.floor((ms % 60_000) / 1000),
  }
}

/** Revela ao entrar no ecrã (uma vez). Sem biblioteca: IntersectionObserver e uma classe. */
function useRevelar() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-rev]'))
    if (!('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('rev-on'))
      return
    }
    const io = new IntersectionObserver(
      (entradas) => entradas.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('rev-on'); io.unobserve(en.target) } }),
      { rootMargin: '0px 0px -10% 0px', threshold: 0.12 }
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [])
}

function Digito({ v, rotulo }: { v: number; rotulo: string }) {
  return (
    <div className="flex min-w-[64px] flex-col items-center rounded-2xl border border-white/10 bg-black/40 px-3 py-2 backdrop-blur md:min-w-[84px]">
      <span className="font-anton text-3xl tabular-nums text-white md:text-5xl">{String(v).padStart(2, '0')}</span>
      <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">{rotulo}</span>
    </div>
  )
}

// ─── teaser em vídeo ────────────────────────────────────────────────────────
// Corre sem som enquanto está no ecrã; um toque liga o som e recomeça. 16:9 no largo, 9:16 no telemóvel.
// Os ficheiros vêm do thread do vídeo (public/social/morethanmoney/evento-experience) e são substituídos
// com o mesmo nome quando o acabamento final chega, por isso aqui nada muda.

const VIDEO_PASTA = '/social/morethanmoney/evento-experience'

/** Grupo da comunidade no Telegram: quem compra o bilhete segue para lá (pedido do Ricardo, 18/12). */
const MTM_CHAT = 'https://t.me/+8N6rh0B0HqYyZThk'

function Teaser({ vertical }: { vertical: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [comSom, setComSom] = useState(false)
  useEffect(() => {
    const v = ref.current
    if (!v || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(
      ([en]) => {
        if (en.isIntersecting) v.play().catch(() => {})
        else v.pause()
      },
      { threshold: 0.35 }
    )
    io.observe(v)
    return () => io.disconnect()
  }, [])
  const ligarSom = () => {
    const v = ref.current
    if (!v) return
    v.muted = false
    v.currentTime = 0
    v.play().catch(() => {})
    setComSom(true)
  }
  return (
    <div className={`relative overflow-hidden rounded-[28px] border border-[#D2A63C]/40 bg-black shadow-[0_40px_120px_-30px_rgba(210,166,60,.45)] ${vertical ? 'mx-auto aspect-[9/16] max-w-[420px]' : 'aspect-video'}`}>
      <video
        ref={ref}
        className="h-full w-full object-cover"
        src={`${VIDEO_PASTA}/${vertical ? 'apresentacao-reel.mp4' : 'apresentacao-16x9.mp4'}`}
        poster={vertical ? '/eventos/teaser-poster-9x16.jpg' : '/eventos/teaser-poster.jpg'}
        muted
        loop
        playsInline
        preload="metadata"
        controls={comSom}
        aria-label="Teaser do MoreThanMoney Experience"
      />
      {!comSom && (
        <button onClick={ligarSom} className="group absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/70 via-transparent to-transparent pb-8" aria-label="Ver o teaser com som">
          <span className="flex items-center gap-3 rounded-full px-6 py-3 font-bold text-black transition group-hover:scale-105" style={{ background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})`, animation: 'pulso 2.4s infinite' }}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            Ver com som · 60 s
          </span>
        </button>
      )}
    </div>
  )
}

// ─── programa ───────────────────────────────────────────────────────────────

type Bloco = { h: string; fim: string; tipo: 'Palco' | 'Ao vivo' | 'Pausa' | 'Painel' | 'Exclusive'; t: string; d: string; levas?: string }

const PROGRAMA: { parte: string; blocos: Bloco[] }[] = [
  {
    parte: 'Manhã',
    blocos: [
      { h: '09:00', fim: '10:00', tipo: 'Pausa', t: 'Portas abertas', d: 'Acreditação, entrega dos goodie bags VIP e Exclusive e café de boas-vindas.' },
      { h: '10:00', fim: '11:00', tipo: 'Palco', t: '«Destruí tudo. E ainda bem.»', d: 'Abertura com o Ricardo Garcia: a história, os erros caros e o sistema que nasceu deles.', levas: 'As 3 decisões que mudaram tudo' },
      { h: '11:00', fim: '12:30', tipo: 'Ao vivo', t: 'Mercados ao vivo', d: 'Como a casa lê o gráfico, define o risco antes da entrada e decide quando não entrar. Ecrã aberto, sem cortes.', levas: 'Checklist de gestão de risco' },
    ],
  },
  {
    parte: 'Tarde',
    blocos: [
      { h: '12:30', fim: '14:00', tipo: 'Pausa', t: 'Almoço livre e networking', d: 'Tempo para conhecer quem está a fazer o mesmo caminho que tu.' },
      { h: '14:00', fim: '15:30', tipo: 'Ao vivo', t: 'Negócio digital por dentro', d: 'Conteúdo, funis e automações: a máquina que corre por trás da MoreThanMoney, mostrada passo a passo.', levas: 'Mapa do funil MTM' },
      { h: '15:30', fim: '16:00', tipo: 'Exclusive', t: 'Coffee break Exclusive', d: 'Pausa reservada com os educadores. É aqui que escolhes o teu educador para os 7 dias de imersão.' },
      { h: '16:00', fim: '17:30', tipo: 'Painel', t: 'Painel dos educadores MTM', d: 'Trading, negócio e mentalidade em conversa aberta, com as perguntas da sala.' },
      { h: '17:30', fim: '19:00', tipo: 'Palco', t: 'O teu plano de 90 dias', d: 'Encerramento: sais com o plano escrito, não só com motivação. Depois, sessão de autógrafos do livro.', levas: 'Plano de 90 dias preenchido' },
    ],
  },
]

const COR_TIPO: Record<Bloco['tipo'], string> = {
  Palco: 'bg-[#D2A63C] text-black',
  'Ao vivo': 'border border-[#D2A63C]/60 text-[#E9C46A]',
  Pausa: 'border border-white/15 text-white/60',
  Painel: 'border border-[#E9C46A]/40 text-white',
  Exclusive: 'bg-gradient-to-r from-[#D2A63C] to-[#E9C46A] text-black',
}

// ─── ilustrações do goodie bag (linha a ouro; os renders fotográficos entram em /eventos/mockups) ───

function IlustracaoGoodie({ id }: { id: string }) {
  const p = { fill: 'none', stroke: OURO, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (id) {
    case 'saco':
      return (
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <path {...p} d="M28 44h64l-6 62H34z" />
          <path {...p} d="M44 44c0-14 8-22 16-22s16 8 16 22" />
          <text x="60" y="80" textAnchor="middle" fill={OURO} fontSize="7.5" fontFamily="Anton, sans-serif" letterSpacing="1">MORETHANMONEY</text>
        </svg>
      )
    case 'bloco':
      return (
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <rect {...p} x="32" y="20" width="56" height="80" rx="4" />
          <path {...p} d="M80 20v80" opacity=".6" />
          <text x="56" y="66" textAnchor="middle" fill={OURO} fontSize="16" fontFamily="Anton, sans-serif">MTM</text>
        </svg>
      )
    case 'portachaves':
      return (
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <circle {...p} cx="60" cy="26" r="10" />
          <path {...p} d="M60 36v10" />
          <rect {...p} x="30" y="46" width="60" height="40" rx="8" />
          {[54, 60, 66, 72, 78].map((y) => <path key={y} d={`M34 ${y}h52`} stroke={OURO} strokeWidth=".6" opacity=".35" />)}
          <text x="60" y="74" textAnchor="middle" fill={OURO} fontSize="18" fontFamily="Anton, sans-serif">MTM</text>
        </svg>
      )
    case 'livro':
      return (
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <rect {...p} x="18" y="36" width="84" height="48" rx="4" />
          <path {...p} d="M80 36v48" strokeDasharray="3 4" />
          <text x="49" y="58" textAnchor="middle" fill={OURO} fontSize="7" fontFamily="Montserrat, sans-serif" fontWeight="800">VOUCHER</text>
          <text x="49" y="70" textAnchor="middle" fill={OURO_CLARO} fontSize="5.2" fontFamily="Montserrat, sans-serif">LIVRO IMPRESSO</text>
        </svg>
      )
    default:
      return (
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <path {...p} d="M42 22l-22 12 8 18 10-4v52h44V48l10 4 8-18-22-12c-2 8-8 12-18 12s-16-4-18-12z" />
          <text x="60" y="66" textAnchor="middle" fill={OURO} fontSize="6.5" fontFamily="Anton, sans-serif" letterSpacing="1">MORETHANMONEY</text>
        </svg>
      )
  }
}

// ─── página ─────────────────────────────────────────────────────────────────

export default function EventosClient() {
  useRevelar()
  const evento = useContagem(EVENTO_INICIO_ISO)
  const early = useContagem(EARLY_BIRD_FIM_ISO)
  const [ebPronto, setEbPronto] = useState(false)
  const [comprou, setComprou] = useState(false)
  const [scrollY, setScrollY] = useState(0)
  const utmRef = useRef<Record<string, string>>({})
  const earlyAtivo = useMemo(() => (evento.pronto ? emEarlyBird() : true), [evento.pronto])

  // UTM da visita (QR, anúncios, WhatsApp) — segue para o formulário.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const u: Record<string, string> = {}
    q.forEach((v, k) => { if (k.startsWith('utm_') || k === 'ref') u[k] = v.slice(0, 80) })
    utmRef.current = u
  }, [])

  useEffect(() => {
    const on = () => setScrollY(window.scrollY)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  // Checkout oficial do Eventbrite em janela modal.
  useEffect(() => {
    const ligar = () => {
      if (!window.EBWidgets) return
      ;['eb-geral', 'eb-vip', 'eb-exclusive', 'eb-hero', 'eb-barra'].forEach((id) => {
        if (!document.getElementById(id)) return
        try {
          window.EBWidgets!.createWidget({ widgetType: 'checkout', eventId: EVENTBRITE_EVENT_ID, modal: true, modalTriggerElementId: id, onOrderComplete: () => setComprou(true), promoCode: new URLSearchParams(window.location.search).get('cupao') || undefined })
        } catch { /* o fallback abre o Eventbrite */ }
      })
      setEbPronto(true)
    }
    if (window.EBWidgets) { ligar(); return }
    const s = document.createElement('script')
    s.src = 'https://www.eventbrite.pt/static/widgets/eb_widgets.js'
    s.async = true
    s.onload = ligar
    document.body.appendChild(s)
  }, [])

  const abrirEventbrite = useCallback(
    (e: React.MouseEvent) => {
      if (ebPronto) return // o widget trata do clique
      e.preventDefault()
      window.open(EVENTBRITE_URL, '_blank', 'noopener')
    },
    [ebPronto]
  )

  const irBilhetes = () => document.getElementById('bilhetes')?.scrollIntoView({ behavior: 'smooth' })

  const partilharTexto = encodeURIComponent('Vou estar no MoreThanMoney Experience a 27 de fevereiro. Bora? https://www.morethanmoney.pt/eventos?utm_source=whatsapp&utm_medium=partilha')

  return (
    <main className="relative overflow-x-clip bg-[#0A0A0B] text-white selection:bg-[#D2A63C] selection:text-black">
      <style>{`
        .font-anton{font-family:'Anton','Impact',sans-serif;letter-spacing:.01em}
        [data-rev]{opacity:0;transform:translateY(36px) scale(.98);transition:opacity .9s cubic-bezier(.2,.7,.2,1),transform .9s cubic-bezier(.2,.7,.2,1)}
        [data-rev].rev-on{opacity:1;transform:none}
        [data-rev="2"]{transition-delay:.12s}[data-rev="3"]{transition-delay:.24s}[data-rev="4"]{transition-delay:.36s}
        @keyframes fita{from{transform:translateX(0)}to{transform:translateX(-50%)}}
        @keyframes brilho{0%{background-position:-200% 0}100%{background-position:200% 0}}
        @keyframes grao{0%,100%{transform:translate(0,0)}25%{transform:translate(-2%,1%)}50%{transform:translate(1%,-2%)}75%{transform:translate(2%,2%)}}
        @keyframes pulso{0%,100%{box-shadow:0 0 0 0 rgba(210,166,60,.55)}50%{box-shadow:0 0 0 14px rgba(210,166,60,0)}}
        @keyframes feixe{0%,100%{opacity:.25;transform:rotate(-8deg)}50%{opacity:.55;transform:rotate(-4deg)}}
        .ouro-brilho{background:linear-gradient(100deg,#D2A63C 20%,#FFF1C9 40%,#E9C46A 50%,#D2A63C 70%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:brilho 6s linear infinite}
        .grao::after{content:'';position:absolute;inset:-50%;pointer-events:none;opacity:.07;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");animation:grao 1.2s steps(4) infinite}
        .cartao{background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015));border:1px solid rgba(255,255,255,.08);border-radius:28px}
        .cartao-ouro{background:radial-gradient(120% 80% at 50% 0%,rgba(210,166,60,.22),rgba(10,10,11,0) 60%),linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.01));border:1px solid rgba(210,166,60,.55);border-radius:28px}
        @media (prefers-reduced-motion: reduce){[data-rev]{opacity:1;transform:none;transition:none}.ouro-brilho,.grao::after{animation:none}}
      `}</style>

      {comprou && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-5 backdrop-blur" role="dialog" aria-modal="true">
          <div className="cartao-ouro w-full max-w-md p-8 text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">Lugar garantido</p>
            <h2 className="mt-3 font-anton text-4xl leading-none">Bem-vindo ao Experience</h2>
            <p className="mt-4 text-white/70">Próximo passo: entra no MTM Chat no Telegram. É lá que sai primeiro o local, o programa final e as novidades do evento.</p>
            <a href={MTM_CHAT} target="_blank" rel="noopener" className="mt-6 inline-flex rounded-full px-8 py-4 font-bold text-black" style={{ background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})` }}>Entrar no MTM Chat</a>
            <button onClick={() => setComprou(false)} className="mt-4 block w-full text-sm text-white/40 hover:text-white/70">Fechar</button>
          </div>
        </div>
      )}

      {/* ─── HERO ─────────────────────────────────────────────────────── */}
      <section className="grao relative flex min-h-[100svh] items-end overflow-hidden pb-16 pt-28 md:items-center md:pb-0">
        {/* No telemóvel a foto enche o ecrã; no largo fica na metade direita, para o título não tapar a cara. */}
        <div className="absolute inset-0 md:left-[42%]" style={{ transform: `translateY(${scrollY * 0.25}px) scale(${1.08 + scrollY * 0.0002})` }}>
          <Image src="/eventos/ricardo-palco.jpg" alt="Ricardo Garcia em palco" fill priority sizes="(min-width:768px) 58vw, 100vw" className="object-cover object-[60%_15%] md:object-[50%_18%]" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/70 to-[#0A0A0B]/20 md:bg-gradient-to-r md:from-[#0A0A0B] md:from-40% md:via-[#0A0A0B]/60 md:via-55% md:to-transparent" />
        <div className="pointer-events-none absolute -left-20 top-0 h-[120%] w-[40%] origin-top bg-gradient-to-b from-[#E9C46A]/30 to-transparent blur-3xl" style={{ animation: 'feixe 7s ease-in-out infinite' }} />
        {/* barras de cinema */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-6 bg-black md:h-10" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-black md:h-10" />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-5 md:px-10">
          <p data-rev className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D2A63C]/40 bg-black/40 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-[#E9C46A] backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-[#D2A63C]" style={{ animation: 'pulso 2s infinite' }} /> Edição #01 · 27.02.2027
          </p>
          <h1 data-rev="2" className="font-anton text-[15vw] leading-[0.88] md:text-[7vw]">
            MORETHANMONEY
            <br />
            <span className="ouro-brilho">EXPERIENCE</span>
          </h1>
          <p data-rev="3" className="mt-6 max-w-xl text-lg text-white/80 md:text-xl">
            Um dia ao vivo com o Ricardo Garcia e os educadores MoreThanMoney. Mercados, negócio digital e mentalidade, na mesma sala, com as pessoas que estão a fazer o mesmo caminho que tu.
          </p>
          <div data-rev="3" className="mt-6 flex flex-wrap items-center gap-2 text-sm text-white/60">
            <span className="rounded-full border border-white/15 px-3 py-1">{EVENTO_CAPACIDADE} lugares</span>
            <span className="rounded-full border border-white/15 px-3 py-1">Sábado · 10h–19h</span>
            <span className="rounded-full border border-white/15 px-3 py-1">Local a anunciar</span>
          </div>

          <div data-rev="4" className="mt-8 flex gap-2 md:gap-3" aria-label="Contagem até ao evento">
            <Digito v={evento.dias} rotulo="dias" />
            <Digito v={evento.horas} rotulo="horas" />
            <Digito v={evento.minutos} rotulo="min" />
            <Digito v={evento.segundos} rotulo="seg" />
          </div>

          <div data-rev="4" className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button id="eb-hero" onClick={abrirEventbrite} className="rounded-full px-8 py-4 text-base font-bold text-black transition hover:scale-[1.03]" style={{ background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})`, animation: 'pulso 2.4s infinite' }}>
              Garantir o meu lugar
            </button>
            <button onClick={irBilhetes} className="rounded-full border border-white/20 bg-white/5 px-8 py-4 text-base font-semibold backdrop-blur transition hover:bg-white/10">
              Ver bilhetes {earlyAtivo ? '· Early Bird ativo' : ''}
            </button>
          </div>
        </div>
      </section>

      {/* ─── FITA ─────────────────────────────────────────────────────── */}
      <div className="relative z-10 -rotate-1 border-y border-[#D2A63C]/40 bg-[#D2A63C] py-3 text-black">
        <div className="flex w-max whitespace-nowrap font-anton text-xl tracking-wide md:text-2xl" style={{ animation: 'fita 28s linear infinite' }}>
          {Array.from({ length: 2 }).map((_, k) => (
            <span key={k} className="flex">
              {['27.02.2027', 'MORETHANMONEY EXPERIENCE', `${EVENTO_CAPACIDADE} LUGARES`, 'EARLY BIRD 15 DIAS', 'GOODIE BAG VIP', '1 DIA · AO VIVO', 'LOCAL A ANUNCIAR'].map((t) => (
                <span key={t + k} className="px-6">{t} ✦</span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* ─── TEASER ───────────────────────────────────────────────────── */}
      <section className="relative mx-auto max-w-7xl px-5 pt-24 md:px-10 md:pt-32">
        <div className="pointer-events-none absolute left-1/2 top-24 h-[500px] w-[80%] -translate-x-1/2 rounded-full bg-[#D2A63C]/10 blur-[120px]" />
        <p data-rev className="relative text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">O teaser</p>
        <h2 data-rev="2" className="relative mt-3 max-w-3xl font-anton text-5xl leading-none md:text-7xl">60 segundos. Depois decides.</h2>
        <div data-rev="3" className="relative mt-12">
          <div className="hidden md:block"><Teaser vertical={false} /></div>
          <div className="md:hidden"><Teaser vertical /></div>
        </div>
        <div data-rev="4" className="relative mt-6 flex flex-wrap items-center justify-center gap-3">
          <button onClick={irBilhetes} className="rounded-full border border-white/20 bg-white/5 px-6 py-3 text-sm font-semibold backdrop-blur transition hover:bg-white/10">Ver bilhetes</button>
          <a href={`https://wa.me/?text=${partilharTexto}`} target="_blank" rel="noopener" className="rounded-full border border-[#D2A63C]/50 px-6 py-3 text-sm font-semibold text-[#E9C46A] transition hover:bg-[#D2A63C]/10">Enviar a um amigo</a>
        </div>
      </section>

      {/* ─── EM NÚMEROS ───────────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-5 pt-24 md:px-10 md:pt-32">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [String(EVENTO_CAPACIDADE), 'lugares, nem mais um'],
            ['9 h', 'de conteúdo ao vivo'],
            ['5', 'peças no goodie bag'],
            ['7 dias', 'de imersão no Exclusive'],
          ].map(([n, r], i) => (
            <div key={r} data-rev={String(i + 1)} className="cartao px-5 py-7 text-center">
              <p className="ouro-brilho font-anton text-5xl md:text-6xl">{n}</p>
              <p className="mt-2 text-xs uppercase tracking-[0.2em] text-white/50">{r}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4">
          {[1, 2, 3, 4, 7, 8].map((n, i) => (
            <div key={n} data-rev={String((i % 4) + 1)} className="relative aspect-[4/5] w-[62%] shrink-0 snap-center overflow-hidden rounded-[24px] border border-white/10 sm:w-[38%] md:w-[24%]">
              <Image src={`${VIDEO_PASTA}/carrossel-0${n}.jpg`} alt="" fill sizes="(min-width:768px) 24vw, 62vw" className="object-cover transition duration-700 hover:scale-105" />
            </div>
          ))}
        </div>
      </section>

      {/* ─── PORQUÊ ───────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-5 py-24 md:px-10 md:py-32">
        <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">Porque é que isto é diferente</p>
        <h2 data-rev="2" className="mt-3 max-w-3xl font-anton text-5xl leading-none md:text-7xl">Não é mais uma palestra. É o dia em que a comunidade se encontra.</h2>
        <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            { n: '01', t: 'Palco sem filtros', d: 'O Ricardo conta o que fez, o que correu mal e o que mudou. Com processo, não com promessas.' },
            { n: '02', t: 'Mercados e negócio', d: 'Do gráfico ao negócio digital: as ferramentas que a casa usa todos os dias, mostradas ao vivo.' },
            { n: '03', t: 'Educadores MTM', d: 'Os educadores da comunidade em sessões curtas e práticas, com tempo para perguntas.' },
            { n: '04', t: 'A sala certa', d: 'Duzentas pessoas que querem sair da armadilha das 40 horas. O networking vale o bilhete.' },
          ].map((c, i) => (
            <article key={c.n} data-rev={String((i % 4) + 1)} className="cartao group relative overflow-hidden p-7 transition duration-500 hover:-translate-y-1 hover:border-[#D2A63C]/50">
              <span className="font-anton text-6xl text-white/10 transition group-hover:text-[#D2A63C]/30">{c.n}</span>
              <h3 className="mt-6 text-xl font-bold">{c.t}</h3>
              <p className="mt-2 text-white/60">{c.d}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ─── RICARDO ──────────────────────────────────────────────────── */}
      <section className="relative mx-auto max-w-7xl px-5 pb-24 md:px-10 md:pb-32">
        <div className="cartao grid overflow-hidden md:grid-cols-2">
          <div data-rev className="relative min-h-[420px]">
            <Image src="/eventos/ricardo-palco.jpg" alt="Ricardo Garcia" fill sizes="(min-width:768px) 50vw, 100vw" className="object-cover object-top" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-transparent to-transparent md:bg-gradient-to-r md:from-transparent md:to-[#0A0A0B]" />
          </div>
          <div className="flex flex-col justify-center p-8 md:p-14">
            <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">Quem sobe ao palco</p>
            <h2 data-rev="2" className="mt-3 font-anton text-5xl leading-none md:text-6xl">Ricardo Garcia</h2>
            <p data-rev="3" className="mt-5 text-lg text-white/70">
              Fundador da MoreThanMoney e autor de «Destruí Tudo. E Ainda Bem.». Construiu a comunidade a partir do zero, com método, transparência e sem atalhos. No palco, vais ver o que está por trás: os erros, as decisões e o sistema que hoje ensina.
            </p>
            <blockquote data-rev="4" className="mt-8 border-l-2 border-[#D2A63C] pl-5 text-xl italic text-white/90">
              «Há dias que mudam a direção de um ano inteiro. Quero que este seja um deles para ti.»
            </blockquote>
          </div>
        </div>
      </section>

      {/* ─── PROGRAMA ─────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-5 pb-24 md:px-10 md:pb-32">
        <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">O dia</p>
        <h2 data-rev="2" className="mt-3 font-anton text-5xl md:text-7xl">Programa</h2>
        <p data-rev="2" className="mt-2 text-sm text-white/40">Sábado, 27 de fevereiro · 09:00–19:00. Programa provisório: os nomes de todos os oradores saem com o local.</p>

        {PROGRAMA.map((p) => (
          <div key={p.parte} className="mt-14">
            <p data-rev className="font-anton text-3xl text-white/20 md:text-4xl">{p.parte}</p>
            <ol className="relative mt-6 space-y-4 border-l border-[#D2A63C]/30 pl-6 md:pl-10">
              {p.blocos.map((b, i) => (
                <li key={b.h} data-rev={String((i % 3) + 1)} className="relative">
                  <span className="absolute -left-[31px] top-7 h-3 w-3 rounded-full bg-[#D2A63C] ring-4 ring-[#0A0A0B] md:-left-[47px]" />
                  <article className={`${b.tipo === 'Exclusive' ? 'cartao-ouro' : 'cartao'} group p-6 transition duration-500 hover:-translate-y-1 hover:border-[#D2A63C]/50 md:p-7`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-anton text-2xl tabular-nums text-[#D2A63C] md:text-3xl">{b.h}</span>
                      <span className="text-xs text-white/40">até {b.fim}</span>
                      <span className={`ml-auto rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.15em] ${COR_TIPO[b.tipo]}`}>{b.tipo}</span>
                    </div>
                    <h3 className="mt-3 text-xl font-bold md:text-2xl">{b.t}</h3>
                    <p className="mt-2 text-white/65">{b.d}</p>
                    {b.levas && (
                      <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/[0.04] px-3 py-1.5 text-sm text-[#E9C46A]">
                        <span aria-hidden>✦</span> Levas: {b.levas}
                      </p>
                    )}
                  </article>
                </li>
              ))}
            </ol>
          </div>
        ))}

        <div className="mt-16">
          <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">Durante todo o dia</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { t: 'Mesa do livro', d: '«Destruí Tudo. E Ainda Bem.» à venda e autografado no fim.' },
              { t: 'Zona de networking', d: 'Espaço aberto entre blocos para conheceres a comunidade.' },
              { t: 'Perguntas da sala', d: 'Cada bloco fecha com tempo para as tuas perguntas.' },
              { t: 'Parede MTM', d: 'A fotografia do dia para levares contigo e partilhares.' },
            ].map((c, i) => (
              <article key={c.t} data-rev={String(i + 1)} className="cartao p-6 transition hover:border-[#D2A63C]/40">
                <h3 className="font-bold">{c.t}</h3>
                <p className="mt-2 text-sm text-white/60">{c.d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ─── GOODIE BAG ───────────────────────────────────────────────── */}
      <section className="relative overflow-hidden py-24 md:py-32">
        <div className="pointer-events-none absolute left-1/2 top-0 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-[#D2A63C]/10 blur-[120px]" />
        <div className="relative mx-auto max-w-7xl px-5 md:px-10">
          <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">VIP e Exclusive</p>
          <h2 data-rev="2" className="mt-3 max-w-3xl font-anton text-5xl leading-none md:text-7xl">O goodie bag que levas para casa</h2>
          <div className="mt-14 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-6 md:grid md:grid-cols-5 md:overflow-visible">
            {GOODIE_BAG.map((g, i) => (
              <article key={g.id} data-rev={String((i % 4) + 1)} className="cartao group w-[72%] shrink-0 snap-center p-6 transition duration-500 hover:-translate-y-2 hover:border-[#D2A63C]/60 md:w-auto">
                <div className="mx-auto aspect-square w-full max-w-[200px] rounded-2xl bg-gradient-to-b from-white/[0.04] to-transparent p-4 transition duration-700 group-hover:rotate-[-3deg] group-hover:scale-105">
                  <IlustracaoGoodie id={g.id} />
                </div>
                <h3 className="mt-4 font-bold">{g.nome}</h3>
                <p className="mt-1 text-sm text-white/55">{g.texto}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ─── BILHETES ─────────────────────────────────────────────────── */}
      <section id="bilhetes" className="mx-auto max-w-7xl scroll-mt-20 px-5 pb-24 md:px-10 md:pb-32">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">Bilhetes</p>
            <h2 data-rev="2" className="mt-3 font-anton text-5xl md:text-7xl">Escolhe o teu lugar</h2>
          </div>
          {earlyAtivo ? (
            <div data-rev="3" className="cartao-ouro px-5 py-4">
              <p className="text-xs uppercase tracking-[0.25em] text-[#E9C46A]">Early Bird acaba em</p>
              <p className="mt-1 font-anton text-3xl tabular-nums">
                {early.dias}d {String(early.horas).padStart(2, '0')}h {String(early.minutos).padStart(2, '0')}m {String(early.segundos).padStart(2, '0')}s
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {BILHETES.map((b: Bilhete, i) => {
            const preco = precoAtual(b)
            const desconto = b.precoEarlyBird != null && earlyAtivo
            const destaque = b.id === 'exclusive'
            return (
              <article key={b.id} data-rev={String(i + 1)} className={`${destaque ? 'cartao-ouro lg:-translate-y-4' : 'cartao'} relative flex flex-col p-8`}>
                {b.destaque ? (
                  <span className="absolute -top-3 left-8 rounded-full px-3 py-1 text-xs font-bold text-black" style={{ background: OURO }}>{desconto || b.id !== 'exclusive' ? b.destaque : 'Mais completo'}</span>
                ) : null}
                <h3 className="text-2xl font-bold">{b.nome}</h3>
                <div className="mt-4 flex items-baseline gap-3">
                  <span className="font-anton text-6xl">{euros(preco)}</span>
                  {desconto ? <span className="text-xl text-white/40 line-through">{euros(b.preco)}</span> : null}
                </div>
                <ul className="mt-6 flex-1 space-y-3 text-white/75">
                  {b.inclui.map((x) => (
                    <li key={x} className="flex gap-3"><span className="mt-1 text-[#D2A63C]">✦</span><span>{x}</span></li>
                  ))}
                </ul>
                <button
                  id={b.id === 'general' ? 'eb-geral' : b.id === 'vip' ? 'eb-vip' : 'eb-exclusive'}
                  onClick={abrirEventbrite}
                  className={`mt-8 rounded-full px-6 py-4 font-bold transition hover:scale-[1.02] ${destaque ? 'text-black' : 'border border-white/20 bg-white/5 hover:bg-white/10'}`}
                  style={destaque ? { background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})` } : undefined}
                >
                  Comprar {b.nome}
                </button>
              </article>
            )
          })}
        </div>

        <div data-rev className="cartao mt-6 flex flex-col items-start gap-3 p-6 md:flex-row md:items-center md:justify-between">
          <p className="text-white/75">
            <strong className="text-white">Entraste no Premium com a oferta de Natal?</strong> O teu bilhete VIP é oferta: usa o código <span className="rounded bg-[#D2A63C]/15 px-2 py-0.5 font-mono text-[#E9C46A]">{CUPAO_FOUNDER}</span> que recebeste por email, no checkout.
          </p>
          <Link href="/upgrade" className="shrink-0 rounded-full border border-[#D2A63C]/50 px-5 py-2.5 text-sm font-semibold text-[#E9C46A] hover:bg-[#D2A63C]/10">Ver o Premium</Link>
        </div>
        <p className="mt-4 text-xs text-white/35">Pagamento e bilhete pelo Eventbrite. Lugares limitados à lotação da sala ({EVENTO_CAPACIDADE}).</p>
      </section>

      {/* ─── PARTILHA + QR ────────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-5 pb-24 md:px-10 md:pb-32">
        <div className="cartao grid items-center gap-10 p-8 md:grid-cols-[1fr_auto] md:p-14">
          <div>
            <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#D2A63C]">Não venhas sozinho</p>
            <h2 data-rev="2" className="mt-3 font-anton text-4xl md:text-6xl">Traz quem precisa de ouvir isto</h2>
            <p data-rev="3" className="mt-4 max-w-xl text-white/65">Aponta a câmara do telemóvel ao código ou manda o link pelo WhatsApp.</p>
            <a data-rev="4" href={`https://wa.me/?text=${partilharTexto}`} target="_blank" rel="noreferrer" className="mt-6 inline-flex rounded-full bg-[#25D366] px-6 py-3 font-bold text-black">Partilhar no WhatsApp</a>
          </div>
          <div data-rev="3" className="mx-auto w-56 overflow-hidden rounded-3xl border border-[#D2A63C]/40 p-3 md:w-64">
            <Image src="/eventos/qr-experience.png" alt="QR code para a página do evento" width={512} height={512} className="h-auto w-full rounded-2xl" />
          </div>
        </div>
      </section>

      {/* ─── AVISA-ME ─────────────────────────────────────────────────── */}
      <FormularioInteresse utmRef={utmRef} />

      {/* ─── FAQ ──────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-4xl px-5 pb-32 md:px-10">
        <h2 data-rev className="font-anton text-5xl md:text-6xl">Perguntas</h2>
        <div className="mt-10 space-y-3">
          {[
            ['Onde é?', 'O local é anunciado primeiro a quem já tem bilhete (email e WhatsApp). Será em Portugal, num espaço para 200 pessoas.'],
            ['O que é o Early Bird?', 'Durante 15 dias, até 2 de janeiro, o bilhete Exclusive custa 37,50 € em vez de 60 €. São 40 lugares a esse preço.'],
            ['O que traz o goodie bag?', 'Saco, bloco de notas, porta-chaves impresso em 3D e t-shirt MoreThanMoney. O Exclusive junta o ticket para o livro impresso «Destruí Tudo. E Ainda Bem.».'],
            ['Como funcionam os 7 dias de imersão?', 'Com o Exclusive escolhes um educador MTM e acompanhas o trabalho dele durante 7 dias, no formato combinado com ele depois do evento.'],
            ['Tenho o código FounderMTM. Como o uso?', 'No checkout do Eventbrite escolhe o bilhete VIP e escreve o código. O VIP fica a 0 €.'],
            ['Posso pedir reembolso?', 'Aplica-se a política de reembolso indicada na página do evento no Eventbrite.'],
          ].map(([q, a]) => (
            <details key={q} data-rev className="cartao group px-6 py-5 open:border-[#D2A63C]/40">
              <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
                {q}
                <span className="text-2xl text-[#D2A63C] transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-white/65">{a}</p>
            </details>
          ))}
        </div>
        <p className="mt-12 text-xs leading-relaxed text-white/35">
          Conteúdo educativo, não constitui consultoria financeira. Resultados não garantidos: o trading envolve risco de perda de capital. O evento é formação e networking; não há venda de produtos financeiros.
        </p>
      </section>

      {/* ─── BARRA FIXA (telemóvel) ───────────────────────────────────── */}
      <div className={`fixed inset-x-3 bottom-3 z-40 transition duration-500 md:hidden ${scrollY > 600 ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-24 opacity-0'}`}>
        <button id="eb-barra" onClick={abrirEventbrite} className="flex w-full items-center justify-between rounded-full px-6 py-4 font-bold text-black shadow-2xl" style={{ background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})` }}>
          <span>Garantir lugar · 27.02</span>
          <span>desde {euros(Math.min(...BILHETES.map((b) => precoAtual(b))))}</span>
        </button>
      </div>
    </main>
  )
}

function FormularioInteresse({ utmRef }: { utmRef: React.MutableRefObject<Record<string, string>> }) {
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [bilhete, setBilhete] = useState('')
  const [consentimento, setConsentimento] = useState(false)
  const [estado, setEstado] = useState<'livre' | 'a_enviar' | 'ok' | 'erro'>('livre')
  const [erro, setErro] = useState('')

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEstado('a_enviar')
    setErro('')
    const r = await fetch('/api/eventos/interesse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, telefone, bilhete, consentimento, origem: utmRef.current.utm_source || 'landing', utm: utmRef.current }),
    }).catch(() => null)
    const j = (await r?.json().catch(() => ({}))) as { ok?: boolean; erro?: string } | undefined
    if (j?.ok) setEstado('ok')
    else { setEstado('erro'); setErro(j?.erro || 'Não foi possível guardar. Tenta outra vez.') }
  }

  return (
    <section className="mx-auto max-w-3xl px-5 pb-24 md:px-10 md:pb-32">
      <div className="cartao-ouro p-8 md:p-12">
        <p data-rev className="text-sm font-semibold uppercase tracking-[0.3em] text-[#E9C46A]">Ainda a decidir?</p>
        <h2 data-rev="2" className="mt-3 font-anton text-4xl md:text-5xl">Sabe o local antes de toda a gente</h2>
        {estado === 'ok' ? (
          <p className="mt-6 text-lg text-white/85">Fica combinado. Assim que o local for anunciado, és dos primeiros a saber. ✦</p>
        ) : (
          <form onSubmit={enviar} className="mt-8 grid gap-3">
            <input required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="O teu nome" className="rounded-2xl border border-white/15 bg-black/40 px-5 py-4 outline-none focus:border-[#D2A63C]" />
            <input required value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="WhatsApp (ex.: +351 912 345 678)" inputMode="tel" className="rounded-2xl border border-white/15 bg-black/40 px-5 py-4 outline-none focus:border-[#D2A63C]" />
            <select value={bilhete} onChange={(e) => setBilhete(e.target.value)} className="rounded-2xl border border-white/15 bg-black/40 px-5 py-4 outline-none focus:border-[#D2A63C]">
              <option value="">Que bilhete te interessa?</option>
              {BILHETES.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
            </select>
            <label className="flex items-start gap-3 text-sm text-white/65">
              <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} className="mt-1 accent-[#D2A63C]" />
              Aceito receber pelo WhatsApp as novidades do MoreThanMoney Experience. Podes sair quando quiseres.
            </label>
            <button disabled={estado === 'a_enviar'} className="mt-2 rounded-full px-6 py-4 font-bold text-black disabled:opacity-60" style={{ background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})` }}>
              {estado === 'a_enviar' ? 'A guardar…' : 'Quero saber primeiro'}
            </button>
            {estado === 'erro' ? <p className="text-sm text-red-300">{erro}</p> : null}
            <p className="text-xs text-white/40">Os teus dados ficam com a MoreThanMoney e só servem para este evento. <Link href="/privacidade" className="underline">Privacidade</Link>.</p>
          </form>
        )}
      </div>
    </section>
  )
}
