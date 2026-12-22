"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

/**
 * FAIXA QUE ROLA (22/12, pedido do Ricardo): com a janela estreita, a barra de cima do MTM Charts
 * cortava as temporalidades e os botões do meio. Aqui eles ficam com o tamanho deles e a faixa
 * rola na horizontal: roda do rato (vertical vira horizontal), setas ‹ › nas pontas quando há
 * coisas escondidas, e arrastar com o dedo no telemóvel.
 *
 * Os menus que abrem daqui têm de ser `fixed` (a faixa corta tudo o que for `absolute`).
 */
export default function FaixaRolavel({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pontas, setPontas] = useState({ esq: false, dir: false })

  const medir = useCallback(() => {
    const el = ref.current
    if (!el) return
    const esq = el.scrollLeft > 1
    const dir = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setPontas((p) => (p.esq === esq && p.dir === dir ? p : { esq, dir }))
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    medir()
    // Roda vertical → horizontal, só quando há para onde rolar (senão a página fica com a roda).
    const roda = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener("wheel", roda, { passive: false })
    el.addEventListener("scroll", medir, { passive: true })
    // O conteúdo muda sozinho (a temporalidade entra por portal, botões aparecem e somem).
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    const mo = new MutationObserver(() => { for (const f of Array.from(el.children)) ro.observe(f); medir() })
    mo.observe(el, { childList: true, subtree: true })
    for (const f of Array.from(el.children)) ro.observe(f)
    return () => { el.removeEventListener("wheel", roda); el.removeEventListener("scroll", medir); ro.disconnect(); mo.disconnect() }
  }, [medir])

  const andar = (sentido: 1 | -1) => {
    const el = ref.current
    if (el) el.scrollBy({ left: sentido * Math.max(120, el.clientWidth * 0.7), behavior: "smooth" })
  }
  const mascara = pontas.esq || pontas.dir
    ? `linear-gradient(to right, ${pontas.esq ? "transparent 0, #000 28px" : "#000 0"}, ${pontas.dir ? "#000 calc(100% - 28px), transparent 100%" : "#000 100%"})`
    : undefined
  const seta = "absolute top-1/2 z-[2] grid h-7 w-6 -translate-y-1/2 place-items-center rounded bg-[var(--mc-fundo)] text-[var(--mc-fraco)] shadow hover:bg-[var(--mc-borda)] hover:text-[var(--mc-forte)]"

  return (
    <div className={`relative flex min-w-0 items-center ${className}`}>
      {pontas.esq && (
        <button type="button" onClick={() => andar(-1)} className={`${seta} left-0`} title="Ver as opções à esquerda" aria-label="Ver as opções à esquerda">
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
      <div ref={ref} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          // As pontas esbatem quando há coisas escondidas desse lado.
          maskImage: mascara, WebkitMaskImage: mascara,
        }}>
        {children}
      </div>
      {pontas.dir && (
        <button type="button" onClick={() => andar(1)} className={`${seta} right-0`} title="Ver mais opções à direita" aria-label="Ver mais opções à direita">
          <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
