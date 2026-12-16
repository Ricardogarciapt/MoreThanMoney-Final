"use client"

/**
 * Pop-up e som dos alertas com o MTM Charts aberto (como o «Show pop-up» e «Play sound» do
 * TradingView). Pergunta ao servidor de 15 em 15 s só pelos disparos novos desta pessoa; com o
 * separador em segundo plano usa a notificação do navegador. Cada alerta respeita os canais escolhidos.
 */
import { useEffect, useRef, useState } from "react"
import { BellRing, X } from "lucide-react"
import { canaisDoAlerta, lerMapaCanais, CHAVE_NOTIFICAR } from "@/lib/mtmcharts/notificar"

interface DisparoNovo { id: string; alerta_id: string; simbolo: string; tf: string; direcao: string | null; corpo: Record<string, unknown>; em: string; mtmcharts_alertas?: { nome?: string } | null }

function tocar() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    ;[[880, 0], [1320, 0.18], [880, 0.36]].forEach(([f, t]) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = f; o.type = "sine"
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.16)
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.17)
    })
    setTimeout(() => ctx.close().catch(() => undefined), 1000)
  } catch { /* sem som */ }
}

function textoDe(d: DisparoNovo): string {
  const c = d.corpo ?? {}
  const m = typeof c.message === "string" ? c.message : null
  return m ?? Object.entries(c).filter(([k]) => k !== "alert").slice(0, 6).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ")
}

export default function AvisosAlertas({ onAbrir }: { onAbrir: (simbolo: string) => void }) {
  const [lista, setLista] = useState<DisparoNovo[]>([])
  const desde = useRef(new Date().toISOString())
  useEffect(() => {
    let vivo = true
    const ver = async () => {
      try {
        const r = await fetch(`/api/mtmcharts/alertas?desde=${encodeURIComponent(desde.current)}`, { cache: "no-store" })
        if (!r.ok) return
        const { disparos } = (await r.json()) as { disparos: DisparoNovo[] }
        if (!vivo || !disparos?.length) return
        desde.current = disparos[disparos.length - 1].em
        const mapa = lerMapaCanais(localStorage.getItem(CHAVE_NOTIFICAR))
        const mostrar: DisparoNovo[] = []
        let som = false
        for (const d of disparos) {
          const c = canaisDoAlerta(mapa, d.alerta_id)
          if (c.som) som = true
          if (!c.popup) continue
          mostrar.push(d)
          if (document.hidden && typeof Notification !== "undefined" && Notification.permission === "granted") {
            try { new Notification(`🔔 ${d.mtmcharts_alertas?.nome ?? "Alerta MTM Charts"}`, { body: `${d.simbolo} ${d.tf} · ${textoDe(d)}`.slice(0, 200), tag: d.id }) } catch { /* ok */ }
          }
        }
        if (som) tocar()
        if (mostrar.length) setLista((l) => [...mostrar.reverse(), ...l].slice(0, 5))
      } catch { /* tenta na próxima */ }
    }
    const id = setInterval(() => { if (!document.hidden || typeof Notification !== "undefined") void ver() }, 15_000)
    return () => { vivo = false; clearInterval(id) }
  }, [])

  if (!lista.length) return null
  return (
    <div className="pointer-events-none fixed right-3 top-16 z-[970] flex w-[min(92vw,340px)] flex-col gap-2">
      {lista.map((d) => (
        <div key={d.id} role="alert" className="pointer-events-auto rounded-lg border border-[#D2A63C]/60 bg-[var(--mc-painel)] p-3 text-[12px] text-[var(--mc-texto)] shadow-2xl">
          <div className="flex items-start gap-2">
            <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mc-ouro)]" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-[var(--mc-forte)]">{d.mtmcharts_alertas?.nome ?? "Alerta"}</p>
              <p className="text-[var(--mc-fraco)]" translate="no">{d.simbolo} · {d.tf}{d.direcao ? ` · ${d.direcao === "buy" ? "compra" : "venda"}` : ""} · {new Date(d.em).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}</p>
              <p className="mt-1 line-clamp-3 break-words font-mono text-[11px]" translate="no">{textoDe(d)}</p>
            </div>
            <button type="button" onClick={() => setLista((l) => l.filter((x) => x.id !== d.id))} className="text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => { onAbrir(d.simbolo); setLista((l) => l.filter((x) => x.id !== d.id)) }} className="rounded bg-[#D2A63C] px-2.5 py-1 text-[11px] font-semibold text-black">Abrir gráfico</button>
          </div>
        </div>
      ))}
    </div>
  )
}
