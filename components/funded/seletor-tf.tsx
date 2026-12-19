"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronDown, Star } from "lucide-react"
import { type Tf, TIMEFRAMES, TV, TVC } from "./grafico-tipos"

/**
 * TEMPORALIDADES com favoritas (09/12, pedido do Ricardo): ao lado do menu só aparecem as favoritas
 * (de origem 1m · 3m · 15m · 1h); o menu tem todas, e a estrela de cada uma põe-na ou tira-a das
 * favoritas. Guardado no aparelho, o mesmo no SIMPLE e no PRO.
 */
// Sem temporalidades de segundos no menu (19/12, Ricardo: «não preciso de time frames de segundos»).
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
  const alternar = (c: Tf) => setFavoritas((f) => {
    const novo = (f.includes(c) ? f.filter((x) => x !== c) : [...f, c]).sort((a, b) => ordemDe(a) - ordemDe(b))
    try { localStorage.setItem(CHAVE_FAVORITAS, JSON.stringify(novo)) } catch { /* ok */ }
    return novo
  })
  return { favoritas, alternar }
}

export default function SeletorTf({ tf, setTf, dourado = false }: { tf: Tf; setTf: (t: Tf) => void; dourado?: boolean }) {
  const { favoritas, alternar } = useFavoritas()
  const [aberto, setAberto] = useState(false)
  // O menu é `fixed` (as barras do gráfico rolam na horizontal e cortavam um menu `absolute`).
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false) }
    document.addEventListener("pointerdown", fora)
    window.addEventListener("keydown", esc)
    return () => { document.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", esc) }
  }, [aberto])
  const corAtiva = dourado ? "#E9C46A" : TV.azul
  const fundoAtivo = dourado ? "rgba(210,166,60,0.18)" : "rgba(41,98,255,0.16)"

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <div ref={caixa} className="relative">
        <button ref={botao} type="button" onClick={() => {
            const r = botao.current?.getBoundingClientRect()
            if (r) setPos({ x: Math.max(4, Math.min(r.left, window.innerWidth - 196)), y: r.bottom + 4 })
            setAberto((x) => !x)
          }} aria-haspopup="listbox" aria-expanded={aberto} aria-label="Temporalidade (todas)"
          className="flex min-h-[30px] items-center gap-1 rounded border px-2 text-[11.5px] font-semibold" style={{ borderColor: TVC.borda, color: corAtiva }}>
          {rotulo(tf)} <ChevronDown className="h-3 w-3" />
        </button>
        {aberto && pos && (
          <div role="listbox" aria-label="Temporalidades" className="fixed z-[960] max-h-[70vh] w-48 overflow-y-auto rounded-md border p-1 shadow-xl" style={{ left: pos.x, top: pos.y, background: TVC.fundo, borderColor: TVC.borda }}>
            {GRUPOS.map(([grupo, chaves]) => (
              <div key={grupo} className="py-0.5">
                <p className="px-2 pb-0.5 pt-1 text-[9.5px] uppercase tracking-wide" style={{ color: TVC.textoFraco }}>{grupo}</p>
                {chaves.map((c) => {
                  const fav = favoritas.includes(c)
                  return (
                    <div key={c} className="flex items-center rounded hover:bg-white/5">
                      <button type="button" role="option" aria-selected={tf === c} onClick={() => { setTf(c); setAberto(false) }}
                        className="flex-1 px-2 py-1.5 text-left text-[12px]" style={{ color: tf === c ? corAtiva : TVC.texto }}>{rotulo(c)}</button>
                      <button type="button" onClick={() => alternar(c)} aria-pressed={fav} aria-label={fav ? `tirar ${rotulo(c)} das favoritas` : `pôr ${rotulo(c)} nas favoritas`}
                        title={fav ? "Tirar das favoritas" : "Pôr nas favoritas (fica ao lado do menu)"} className="grid h-7 w-8 place-items-center">
                        <Star className="h-3.5 w-3.5" style={fav ? { color: "#E9C46A", fill: "#E9C46A" } : { color: TVC.textoFraco }} />
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </div>
      {favoritas.map((c) => (
        <button key={c} type="button" onClick={() => setTf(c)} aria-pressed={tf === c}
          className="min-h-[30px] shrink-0 rounded px-2 text-[11.5px] font-medium" style={tf === c ? { color: corAtiva, background: fundoAtivo } : { color: TVC.texto }}>
          {rotulo(c)}
        </button>
      ))}
    </div>
  )
}
