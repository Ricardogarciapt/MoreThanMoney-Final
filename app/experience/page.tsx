"use client"

import { useEffect, useRef, useState } from "react"

/**
 * /experience — para quem respondeu «ainda não conheço a MTM» na conversa de WhatsApp de Natal
 * (18/12/2026). Mostra o vídeo de apresentação e, quando acaba, abre sozinho o checkout do link único
 * (/api/campanhas/experience/checkout: Premium 65 €/mês + livros + bilhete VIP). O botão está sempre
 * à mão para quem não quer esperar pelo fim. Atalho: /l/conhecer.
 */
const OURO = "#D2A63C"
const OURO_CLARO = "#E9C46A"

export default function ExperiencePage() {
  const [contagem, setContagem] = useState<number | null>(null)
  const [checkout, setCheckout] = useState("/api/campanhas/experience/checkout?utm_source=video")
  const video = useRef<HTMLVideoElement>(null)

  // O ?ref= e o ?ag= de quem partilhou seguem até ao checkout.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const u = new URLSearchParams({ utm_source: q.get("utm_source") || "video" })
    for (const k of ["ref", "ag"]) { const v = q.get(k); if (v) u.set(k, v) }
    setCheckout(`/api/campanhas/experience/checkout?${u}`)
  }, [])

  useEffect(() => {
    if (contagem === null) return
    if (contagem <= 0) { window.location.href = checkout; return }
    const t = window.setTimeout(() => setContagem((c) => (c === null ? null : c - 1)), 1000)
    return () => window.clearTimeout(t)
  }, [contagem, checkout])

  return (
    <main className="min-h-screen text-[#f3ede1]" style={{ background: "radial-gradient(ellipse at top, #1a150a 0%, #0b0a08 55%)" }} lang="pt-PT">
      <section className="mx-auto max-w-3xl px-5 pb-28 pt-10 sm:pt-16">
        <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: OURO }}>MoreThanMoney · Natal 2026</p>
        <h1 className="mt-3 text-3xl font-extrabold leading-tight sm:text-5xl">
          Conhece a MoreThanMoney <span style={{ color: OURO_CLARO }}>em poucos minutos</span>
        </h1>
        <p className="mt-4 text-[17px] leading-relaxed text-[#d8d0bf]">
          Vê o vídeo até ao fim. Quando acabar, abrimos o teu acesso ao Premium com a oferta de Natal.
        </p>

        <div className="relative mt-8 overflow-hidden rounded-2xl border" style={{ borderColor: `${OURO}55`, boxShadow: `0 30px 80px -30px ${OURO}55` }}>
          <video
            ref={video}
            className="aspect-video w-full bg-black"
            controls
            playsInline
            preload="metadata"
            poster="/videos/apresentacao-poster-pt.jpg"
            onEnded={() => setContagem(5)}
          >
            <source src="/videos/apresentacao-pt.mp4" type="video/mp4" />
            <track kind="subtitles" src="/videos/apresentacao-pt.vtt" srcLang="pt" label="PT" default />
          </video>
          {contagem !== null && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/85 p-6 text-center">
              <p className="text-lg">A abrir o teu acesso em <strong style={{ color: OURO_CLARO }}>{contagem}</strong>…</p>
              <a href={checkout} className="rounded-xl px-6 py-3 font-bold text-black" style={{ background: OURO }}>Abrir já</a>
              <button type="button" onClick={() => { setContagem(null); video.current?.play() }} className="text-sm text-[#bdb3a0] underline">Ver outra vez</button>
            </div>
          )}
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-3">
          {[
            ["🎓", "Premium com tudo", "Formação, comunidade, ferramentas e acompanhamento. 65 €/mês, cancelas quando quiseres."],
            ["🎟️", "Bilhete VIP oferecido", "MoreThanMoney Experience, 27 de fevereiro, com goodie bag."],
            ["📚", "Dois livros", "«O Método Frio» e «Destruí Tudo. E Ainda Bem.» no teu email logo a seguir."],
          ].map(([i, t, d]) => (
            <div key={t} className="rounded-2xl border p-5" style={{ borderColor: "#ffffff14", background: "#ffffff08" }}>
              <div className="text-2xl">{i}</div>
              <h2 className="mt-2 font-bold" style={{ color: OURO_CLARO }}>{t}</h2>
              <p className="mt-1 text-sm leading-relaxed text-[#cfc6b4]">{d}</p>
            </div>
          ))}
        </div>

        <p className="mt-10 text-xs leading-relaxed text-[#8f8778]">
          Conteúdo educativo, não constitui consultoria financeira. Não há garantia de resultados. A tua conta é criada no checkout e entras logo no onboarding.
        </p>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t p-3 backdrop-blur" style={{ borderColor: `${OURO}33`, background: "#0b0a08e6" }}>
        <a href={checkout} className="mx-auto block max-w-3xl rounded-xl py-3.5 text-center font-bold text-black" style={{ background: `linear-gradient(90deg, ${OURO}, ${OURO_CLARO})` }}>
          Quero o Premium + bilhete VIP
        </a>
      </div>
    </main>
  )
}
