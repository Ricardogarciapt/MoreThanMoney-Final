"use client"

import { useEffect, useRef, useState } from "react"

export const CORES_DESENHO = ["#E9C46A", "#D2A63C", "#2962FF", "#089981", "#4CAF50", "#F23645", "#FF9800", "#9C27B0", "#00BCD4", "#E91E63", "#FFFFFF", "#787B86", "#131722"]

/** Um só círculo com a cor atual; ao carregar abre a paleta (cores da casa + seletor livre). */
export function SeletorCor({ valor, onCor, cores = CORES_DESENHO, titulo = "Cor", tamanho = 20, alinhar = "dir" }: {
  valor: string | undefined
  onCor: (c: string) => void
  cores?: string[]
  titulo?: string
  tamanho?: number
  alinhar?: "esq" | "dir"
}) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false) }
    document.addEventListener("pointerdown", fora, true)
    document.addEventListener("keydown", esc)
    return () => { document.removeEventListener("pointerdown", fora, true); document.removeEventListener("keydown", esc) }
  }, [aberto])
  const hex = /^#[0-9a-f]{6}$/i.test(valor ?? "") ? (valor as string) : cores[0]
  return (
    <span ref={ref} className="relative inline-flex">
      <button type="button" title={titulo} aria-label={titulo} aria-expanded={aberto} onClick={() => setAberto((v) => !v)}
        className={`rounded-full ring-1 ${aberto ? "ring-2 ring-[#D2A63C]" : "ring-black/30 hover:ring-[#D2A63C]/60"}`}
        style={{ background: valor ?? "transparent", width: tamanho, height: tamanho }} />
      {aberto && (
        <span className={`absolute top-full z-30 mt-1.5 flex w-max flex-col gap-2 rounded-lg border border-[var(--mc-borda,rgba(255,255,255,0.1))] bg-[var(--mc-fundo,#131722)] p-2 shadow-xl ${alinhar === "dir" ? "right-0" : "left-0"}`}>
          <span className="grid grid-cols-7 gap-1.5">
            {cores.map((c) => (
              <button key={c} type="button" aria-label={`Cor ${c}`} onClick={() => { onCor(c); setAberto(false) }}
                className={`h-5 w-5 rounded-full ring-1 ${valor === c ? "ring-2 ring-[#D2A63C]" : "ring-black/30"}`} style={{ background: c }} />
            ))}
          </span>
          <label className="flex cursor-pointer items-center justify-between gap-2 text-[11.5px] text-[var(--mc-fraco,#a1a1aa)]">
            Outra cor
            <input type="color" aria-label="Outra cor" value={hex} onChange={(e) => onCor(e.target.value)} className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0" />
          </label>
        </span>
      )}
    </span>
  )
}
