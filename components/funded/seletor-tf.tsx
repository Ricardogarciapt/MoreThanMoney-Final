"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ChevronDown, Star } from "lucide-react"
import { type Tf, TIMEFRAMES, TV, TVC } from "./grafico-tipos"

const CHAVE_FAVORITAS = "mtmfunded_tf_favoritas"
const FAVORITAS_DE_ORIGEM: Tf[] = ["M1", "M3", "M15", "H1"]
const GRUPOS: Array<[string, Tf[]]> = [
  ["Minutos", ["M1", "M2", "M3", "M5", "M10", "M15", "M30"]],
  ["Horas", ["H1", "H2", "H4", "H6", "H8", "H12"]],
  ["Dias", ["D1", "W1", "MN"]],
]
const rotulo = (c: Tf) => TIMEFRAMES.find((t) => t.chave === c)?.rotulo ?? c
const ordemDe = (c: Tf) => TIMEFRAMES.findIndex((t) => t.chave === c)

function useFavoritas() {
  const [favoritas, setFavoritas] = useState<Tf[]>(FAVORITAS_DE_ORIGEM)
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_FAVORITAS) || "null")
      if (Array.isArray(v)) setFavoritas(v.filter((c): c is Tf => TIMEFRAMES.some((t) => t.chave === c && t.seg >= 60)))
    } catch { /* sem armazenamento */ }
  }, [])
  const alternar = (c: Tf) => {
    const novo = (favoritas.includes(c) ? favoritas.filter((x) => x !== c) : [...favoritas, c]).sort((a, b) => ordemDe(a) - ordemDe(b))
    try { localStorage.setItem(CHAVE_FAVORITAS, JSON.stringify(novo)) } catch { /* ok */ }
    setFavoritas(novo)
  }
  return { favoritas, alternar }
}

export default function SeletorTf({ tf, setTf, dourado = false }: { tf: Tf; setTf: (t: Tf) => void; dourado?: boolean }) {
  const { favoritas, alternar } = useFavoritas()
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number; largura: number; altura: number } | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!aberto) return
    const posicionar = () => {
      const r = botao.current?.getBoundingClientRect()
      if (!r) return
      const vv = window.visualViewport
      const esquerda = vv?.offsetLeft ?? 0
      const topo = vv?.offsetTop ?? 0
      const larguraJanela = vv?.width ?? window.innerWidth
      const alturaJanela = vv?.height ?? window.innerHeight
      const largura = Math.min(larguraJanela < 640 ? 272 : 192, larguraJanela - 16)
      const abaixo = Math.max(0, topo + alturaJanela - r.bottom - 12)
      const acima = Math.max(0, r.top - topo - 12)
      const usarAbaixo = abaixo >= Math.min(320, alturaJanela * 0.7) || abaixo >= acima
      const altura = Math.min(560, usarAbaixo ? abaixo : acima)
      setPos({
        x: Math.max(esquerda + 8, Math.min(r.left, esquerda + larguraJanela - largura - 8)),
        y: usarAbaixo ? r.bottom + 4 : Math.max(topo + 8, r.top - altura - 4),
        largura, altura,
      })
    }
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node
      if (!botao.current?.contains(alvo) && !menu.current?.contains(alvo)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setAberto(false); botao.current?.focus() }
    }
    posicionar()
    document.addEventListener("pointerdown", fora)
    window.addEventListener("keydown", esc)
    window.addEventListener("resize", posicionar)
    window.addEventListener("scroll", posicionar, true)
    window.visualViewport?.addEventListener("resize", posicionar)
    window.visualViewport?.addEventListener("scroll", posicionar)
    return () => {
      document.removeEventListener("pointerdown", fora)
      window.removeEventListener("keydown", esc)
      window.removeEventListener("resize", posicionar)
      window.removeEventListener("scroll", posicionar, true)
      window.visualViewport?.removeEventListener("resize", posicionar)
      window.visualViewport?.removeEventListener("scroll", posicionar)
    }
  }, [aberto])
  const corAtiva = dourado ? "#E9C46A" : TV.azul
  const fundoAtivo = dourado ? "rgba(210,166,60,0.18)" : "rgba(41,98,255,0.16)"

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button ref={botao} type="button" onClick={() => setAberto((x) => !x)}
        aria-haspopup="dialog" aria-expanded={aberto} aria-label="Temporalidade (todas)"
        className="flex min-h-[44px] touch-manipulation items-center gap-1 rounded border px-2 text-[11.5px] font-semibold sm:min-h-[30px]"
        style={{ borderColor: TVC.borda, color: corAtiva }}>
        {rotulo(tf)} <ChevronDown className="h-3 w-3" />
      </button>
      {aberto && pos && createPortal(
        <div ref={menu} role="dialog" aria-label="Temporalidades"
          className="fixed z-[960] overflow-y-auto overscroll-contain rounded-md border p-1 shadow-xl"
          style={{ left: pos.x, top: pos.y, width: pos.largura, maxHeight: pos.altura, background: TVC.fundo, borderColor: TVC.borda }}>
          {GRUPOS.map(([grupo, chaves]) => (
            <div key={grupo} className="py-0.5">
              <p className="px-2 pb-0.5 pt-1 text-[9.5px] uppercase tracking-wide" style={{ color: TVC.textoFraco }}>{grupo}</p>
              {chaves.map((c) => {
                const fav = favoritas.includes(c)
                return (
                  <div key={c} className="flex items-center rounded hover:bg-white/5">
                    <button type="button" aria-pressed={tf === c}
                      onClick={() => { setTf(c); setAberto(false); botao.current?.focus() }}
                      className="min-h-[44px] flex-1 touch-manipulation px-2 py-1.5 text-left text-[12px] sm:min-h-0"
                      style={{ color: tf === c ? corAtiva : TVC.texto }}>{rotulo(c)}</button>
                    <button type="button" onClick={() => alternar(c)} aria-pressed={fav}
                      aria-label={fav ? `tirar ${rotulo(c)} das favoritas` : `pÃ´r ${rotulo(c)} nas favoritas`}
                      title={fav ? "Tirar das favoritas" : "PÃ´r nas favoritas (fica ao lado do menu)"}
                      className="grid h-11 w-11 touch-manipulation place-items-center sm:h-7 sm:w-8">
                      <Star className="h-3.5 w-3.5" style={fav ? { color: "#E9C46A", fill: "#E9C46A" } : { color: TVC.textoFraco }} />
                    </button>
                  </div>
                )
              })}
            </div>
          ))}
        </div>, document.body,
      )}
      {favoritas.map((c) => (
        <button key={c} type="button" onClick={() => setTf(c)} aria-pressed={tf === c}
          className="min-h-[44px] shrink-0 touch-manipulation rounded px-2 text-[11.5px] font-medium sm:min-h-[30px]"
          style={tf === c ? { color: corAtiva, background: fundoAtivo } : { color: TVC.texto }}>
          {rotulo(c)}
        </button>
      ))}
    </div>
  )
}
