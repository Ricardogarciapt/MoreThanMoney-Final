"use client"

import { useEffect, useRef, useState } from "react"
import { Camera, Copy, Download, ExternalLink, Link2, Loader2, MessagesSquare, X } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { lerDesenhos } from "@/lib/webtrader/desenhos"
import { eCanalDeSinais, resumoDoTrade, resumoTrade, tradeDosDesenhos, type TradePartilha } from "@/lib/mtmcharts/partilha"

/**
 * PARTILHA do MTM Charts (16/12, pedido do Ricardo), como a «Captura do gráfico» do TradingView:
 * baixar / copiar imagem, copiar link CURTO (/g/xxxxxxx), abrir numa nova aba, publicar no X e
 * partilhar a análise com o trade desenhado nos chats da comunidade ou no feed — nunca nos de sinais.
 * Quem abre o link vê a imagem e abre o gráfico com os mesmos desenhos.
 */

/** Junta numa só imagem todos os canvas da área do gráfico (velas, eixos e camada dos desenhos). */
export async function capturarGrafico(area: HTMLElement, titulo: string): Promise<HTMLCanvasElement> {
  const r = area.getBoundingClientRect()
  const esc = Math.min(2, window.devicePixelRatio || 1)
  const topo = 34
  const c = document.createElement("canvas")
  c.width = Math.round(r.width * esc); c.height = Math.round((r.height + topo) * esc)
  const g = c.getContext("2d")!
  g.scale(esc, esc)
  const fundo = getComputedStyle(area).getPropertyValue("--mc-fundo").trim() || "#131722"
  g.fillStyle = fundo; g.fillRect(0, 0, r.width, r.height + topo)
  for (const cv of Array.from(area.querySelectorAll("canvas"))) {
    const q = cv.getBoundingClientRect()
    if (!q.width || !q.height || getComputedStyle(cv).visibility === "hidden") continue
    try { g.drawImage(cv, q.left - r.left, q.top - r.top + topo, q.width, q.height) } catch { /* canvas protegido */ }
  }
  g.fillStyle = "#0B0D10"; g.fillRect(0, 0, r.width, topo)
  g.fillStyle = "#E9C46A"; g.font = "600 14px system-ui, sans-serif"; g.textBaseline = "middle"
  g.fillText(titulo, 12, topo / 2)
  g.fillStyle = "#D2A63C"; g.font = "700 12px system-ui, sans-serif"; g.textAlign = "right"
  g.fillText("MTM Charts · morethanmoney.pt", r.width - 12, topo / 2)
  return c
}

/** Para enviar ao servidor: JPEG, no máximo 1600 px de largura (o Vercel recusa corpos > 4,5 MB). */
function paraEnvio(c: HTMLCanvasElement): string {
  const f = Math.min(1, 1600 / c.width)
  if (f >= 1) return c.toDataURL("image/jpeg", 0.9)
  const d = document.createElement("canvas")
  d.width = Math.round(c.width * f); d.height = Math.round(c.height * f)
  d.getContext("2d")!.drawImage(c, 0, 0, d.width, d.height)
  return d.toDataURL("image/jpeg", 0.9)
}
const eIOS = () => typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))

const paraBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error("Sem imagem"))), "image/png"))

interface Canal { slug: string; name: string; pode_escrever?: boolean | null; escrita?: string | null; hidden?: boolean | null }

export default function MenuPartilha({ simbolo, tf, onFechar }: { simbolo: string; tf: string; onFechar: () => void }) {
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [comunidade, setComunidade] = useState(false)
  const link = useRef<{ slug: string; url: string } | null>(null)
  const titulo = `${simbolo} · ${tf}`

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar() }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }, [onFechar])

  const area = () => document.getElementById("mtmcharts-area")
  const imagem = async () => {
    const a = area()
    if (!a) throw new Error("O gráfico ainda não está pronto.")
    return capturarGrafico(a, titulo)
  }
  /** Cria (uma vez por abertura do menu) a partilha no servidor e devolve o link curto. */
  const criarLink = async (texto?: string, trade?: TradePartilha | null) => {
    if (link.current && texto == null && trade === undefined) return link.current
    const c = await imagem()
    const r = await fetch("/api/mtmcharts/partilhas", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ simbolo, tf, texto: texto ?? null, desenhos: lerDesenhos(simbolo), trade: trade ?? tradeDosDesenhos(lerDesenhos(simbolo)), imagem: paraEnvio(c) }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error ?? "Não deu para criar o link.")
    link.current = { slug: j.slug, url: j.url }
    return link.current
  }
  const correr = async (nome: string, fn: () => Promise<string | void>) => {
    setOcupado(nome); setAviso(null)
    try { const m = await fn(); if (m) setAviso(m) } catch (e) { setAviso(e instanceof Error ? e.message : "Falhou.") } finally { setOcupado(null) }
  }

  const [previa, setPrevia] = useState<{ url: string; ficheiro: File } | null>(null)
  const nomeFicheiro = () => `${simbolo}_${tf}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.png`
  const baixar = () => correr("baixar", async () => {
    const b = await paraBlob(await imagem())
    const url = URL.createObjectURL(b)
    // iPhone/iPad: o Safari ignora o «download» do link; mostra-se a imagem com «Guardar/Partilhar»
    // (o toque nesse botão é um gesto novo, que o navigator.share exige).
    if (eIOS()) { setPrevia({ url, ficheiro: new File([b], nomeFicheiro(), { type: "image/png" }) }); return }
    const a = document.createElement("a")
    a.href = url; a.download = nomeFicheiro()
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return "Imagem guardada."
  })
  const guardarPrevia = async () => {
    if (!previa) return
    try {
      if (navigator.canShare?.({ files: [previa.ficheiro] })) { await navigator.share({ files: [previa.ficheiro], title: titulo }); return }
    } catch { /* cancelado */ }
    window.open(previa.url, "_blank")
  }
  const copiarImagem = () => correr("copiar", async () => {
    const b = await paraBlob(await imagem())
    if (!("ClipboardItem" in window)) throw new Error("Este browser não deixa copiar imagens: usa «Descarregar imagem».")
    await navigator.clipboard.write([new ClipboardItem({ "image/png": b })])
    return "Imagem copiada."
  })
  const [linkVisivel, setLinkVisivel] = useState<string | null>(null)
  const copiarLink = () => {
    // A escrita no clipboard tem de COMEÇAR no próprio toque (Safari): passa-se uma promessa ao
    // ClipboardItem; onde não há, escreve-se no fim e, se falhar, mostra-se o link para copiar à mão.
    const p = criarLink()
    let comecou = false
    try {
      if ("ClipboardItem" in window && navigator.clipboard?.write) {
        void navigator.clipboard.write([new ClipboardItem({ "text/plain": p.then(({ url }) => new Blob([url], { type: "text/plain" })) })]).catch(() => undefined)
        comecou = true
      }
    } catch { comecou = false }
    void correr("link", async () => {
      const { url } = await p
      let ok = comecou
      if (!ok) ok = await navigator.clipboard?.writeText(url).then(() => true, () => false) ?? false
      setLinkVisivel(url)
      return ok ? "Link copiado." : "Copia o link abaixo."
    })
  }
  const novaAba = () => {
    // A aba abre-se já (o browser bloqueia janelas abertas depois de um await) e recebe o link depois.
    const w = window.open("about:blank", "_blank")
    void correr("aba", async () => { const { url } = await criarLink(); if (w) w.location.href = url; else window.open(url, "_blank") })
  }
  const publicarX = () => {
    const w = window.open("about:blank", "_blank")
    void correr("x", async () => {
      const { url } = await criarLink()
      const t = `${titulo}${resumoDoTrade(lerDesenhos(simbolo)) ? `\n${resumoDoTrade(lerDesenhos(simbolo))}` : ""}`
      const alvo = `https://x.com/intent/post?text=${encodeURIComponent(t)}&url=${encodeURIComponent(url)}`
      if (w) w.location.href = alvo; else window.open(alvo, "_blank")
    })
  }

  // Atalhos como o TradingView: ⌥⌘S baixar, ⇧⌘S copiar imagem, ⌥S copiar link.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "s" && e.code !== "KeyS") return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.altKey) { e.preventDefault(); baixar() }
      else if (mod && e.shiftKey) { e.preventDefault(); copiarImagem() }
      else if (e.altKey && !mod) { e.preventDefault(); copiarLink() }
    }
    window.addEventListener("keydown", f)
    return () => window.removeEventListener("keydown", f)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const it = (nome: string, Icone: typeof Camera, rotulo: string, fn: () => void, atalho?: string) => (
    <button type="button" onClick={fn} disabled={ocupado != null}
      className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-[13.5px] text-[var(--mc-forte)] hover:bg-[var(--mc-hover)] disabled:opacity-60">
      {ocupado === nome ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icone className="h-4 w-4" />}
      <span className="flex-1">{rotulo}</span>
      {atalho && <span className="text-[11px] text-[var(--mc-fraco)]">{atalho}</span>}
    </button>
  )

  if (comunidade) return <DialogoComunidade simbolo={simbolo} tf={tf} criarLink={criarLink} onFechar={onFechar} onVoltar={() => setComunidade(false)} />

  return (
    <div className="fixed inset-0 z-[960]" onClick={onFechar}>
      <div role="menu" aria-label="Captura do gráfico" onClick={(e) => e.stopPropagation()}
        className="absolute inset-x-2 bottom-2 rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-1.5 shadow-2xl md:inset-x-auto md:bottom-auto md:right-24 md:top-12 md:w-80">
        <p className="px-3 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--mc-fraco)]">Captura do gráfico</p>
        {it("baixar", Download, "Descarregar imagem", baixar, "⌥⌘S")}
        {it("copiar", Copy, "Copiar imagem", copiarImagem, "⇧⌘S")}
        {it("link", Link2, "Copiar link", copiarLink, "⌥S")}
        {it("aba", ExternalLink, "Abrir numa nova aba", novaAba)}
        {it("x", X, "Publicar no X", publicarX)}
        <div className="my-1 h-px bg-[var(--mc-borda)]" />
        {it("comunidade", MessagesSquare, "Partilhar na comunidade…", () => setComunidade(true))}
        {aviso && <p className="break-all px-3 py-1.5 text-[11.5px] text-[var(--mc-ouro)]">{aviso}</p>}
        {linkVisivel && (
          <input readOnly value={linkVisivel} onFocus={(e) => e.currentTarget.select()} className="mx-3 mb-1.5 h-8 w-[calc(100%-1.5rem)] rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-xs text-[var(--mc-forte)]" translate="no" />
        )}
        {previa && (
          <div className="space-y-1.5 px-3 pb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previa.url} alt="Captura do gráfico" className="max-h-56 w-full rounded border border-[var(--mc-borda)] object-contain" />
            <button type="button" onClick={guardarPrevia} className="w-full rounded-md bg-[#D2A63C] py-2 text-sm font-semibold text-black">Guardar / partilhar imagem</button>
            <p className="text-[10.5px] text-[var(--mc-fraco)]">Ou toca e mantém a imagem para a guardar nas Fotografias.</p>
          </div>
        )}
      </div>
    </div>
  )
}

function DialogoComunidade({ simbolo, tf, criarLink, onFechar, onVoltar }: {
  simbolo: string; tf: string; criarLink: (texto?: string, trade?: TradePartilha | null) => Promise<{ slug: string; url: string }>; onFechar: () => void; onVoltar: () => void
}) {
  const [canais, setCanais] = useState<Canal[] | null>(null)
  const [destino, setDestino] = useState<string>("")
  const [texto, setTexto] = useState("")
  const [estado, setEstado] = useState<{ a: boolean; msg: string | null; abrir?: string }>({ a: false, msg: null })
  // Pontos de entrada e saída detetados sozinhos: o desenho Long/Short do gráfico ou, sem ele, o
  // último sinal MTM deste símbolo (24 h). Tudo editável antes de publicar.
  const [trade, setTrade] = useState<TradePartilha | null>(() => tradeDosDesenhos(lerDesenhos(simbolo)))
  const [comTrade, setComTrade] = useState(true)
  useEffect(() => {
    if (trade) return
    let vivo = true
    fetch(`/api/mtm-alerts?symbol=${encodeURIComponent(simbolo)}&limit=5`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { alerts?: Array<{ direction?: string; entry?: number | null; stopLoss?: number | null; takeProfits?: unknown[]; strategy?: string | null; createdAt?: string }> } | null) => {
        if (!vivo) return
        const a = (j?.alerts ?? []).find((x) => (x.direction === "buy" || x.direction === "sell") && x.entry && Date.now() - Date.parse(x.createdAt ?? "") < 86_400_000)
        if (!a) return
        setTrade((t) => t ?? { direcao: a.direction as "buy" | "sell", entrada: Number(a.entry), sl: a.stopLoss ?? null, tps: (a.takeProfits ?? []).map(Number).filter((x) => Number.isFinite(x) && x > 0).slice(0, 5), origem: `sinal ${a.strategy ?? "MTM"}` })
      })
      .catch(() => {})
    return () => { vivo = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const mudarTrade = (p: Partial<TradePartilha>) => setTrade((t) => ({ ...(t ?? { direcao: "buy", entrada: 0, sl: null, tps: [], origem: "manual" }), ...p, origem: t?.origem && !t.origem.startsWith("manual") ? `${t.origem} (editado)`.replace(/( \(editado\))+/, " (editado)") : "manual" }))

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      const r = await fetch("/api/chat/canais", { headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => null)
      const j = await r?.json().catch(() => null)
      if (!vivo) return
      const lista = ((j?.canais ?? []) as Canal[]).filter((c) => !c.hidden && c.pode_escrever !== false && !eCanalDeSinais(c.slug, c))
      setCanais(lista)
      setDestino((d) => d || (lista.find((c) => c.slug === "trading")?.slug ?? lista[0]?.slug ?? "feed"))
    })()
    return () => { vivo = false }
  }, [])

  const publicar = async () => {
    setEstado({ a: true, msg: null })
    try {
      const { slug } = await criarLink(texto, comTrade && trade && trade.entrada > 0 ? trade : null)
      const r = await fetch(`/api/mtmcharts/partilhas/${slug}/publicar`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(destino === "feed" ? { destino: "feed", texto } : { destino: "chat", canal: destino, texto }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error ?? "Não deu para publicar.")
      setEstado({ a: false, msg: destino === "feed" ? "Publicado no feed." : "Publicado no chat.", abrir: j.abrir })
    } catch (e) {
      setEstado({ a: false, msg: e instanceof Error ? e.message : "Falhou." })
    }
  }

  return (
    <div className="fixed inset-0 z-[960] flex items-end justify-center bg-black/50 p-2 md:items-center" onClick={onFechar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Partilhar na comunidade"
        className="w-full max-w-md space-y-3 rounded-xl border border-[var(--mc-borda)] bg-[var(--mc-painel)] p-4 text-[var(--mc-texto)] shadow-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-[var(--mc-forte)]">Partilhar a análise</h2>
          <button type="button" onClick={onFechar} className="ml-auto text-[var(--mc-fraco)] hover:text-[var(--mc-forte)]" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <p className="text-xs text-[var(--mc-fraco)]">{simbolo} · {tf} — vai a imagem do gráfico, os desenhos e o link para abrir com os mesmos parâmetros.</p>
        <div className="space-y-1.5 rounded-md border border-[#D2A63C]/30 bg-[#D2A63C]/[0.06] p-2.5">
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--mc-ouro)]">
            <input type="checkbox" checked={comTrade} onChange={(e) => setComTrade(e.target.checked)} /> Incluir o trade
            {trade?.origem && <span className="ml-auto font-normal text-[var(--mc-fraco)]">detetado: {trade.origem}</span>}
          </label>
          {comTrade && (<>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] text-[var(--mc-fraco)]">
              <label>Direção
                <select value={trade?.direcao ?? "buy"} onChange={(e) => mudarTrade({ direcao: e.target.value as "buy" | "sell" })} className="mt-0.5 h-8 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-1 text-xs text-[var(--mc-forte)]">
                  <option value="buy">Compra</option><option value="sell">Venda</option>
                </select>
              </label>
              <label>Entrada
                <input inputMode="decimal" value={trade?.entrada || ""} onChange={(e) => mudarTrade({ entrada: Number(e.target.value.replace(",", ".")) || 0 })} className="mt-0.5 h-8 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-1.5 text-xs text-[var(--mc-forte)]" translate="no" />
              </label>
              <label>SL
                <input inputMode="decimal" value={trade?.sl ?? ""} onChange={(e) => mudarTrade({ sl: Number(e.target.value.replace(",", ".")) || null })} className="mt-0.5 h-8 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-1.5 text-xs text-[var(--mc-forte)]" translate="no" />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] text-[var(--mc-fraco)]">
              {[0, 1, 2].map((i) => (
                <label key={i}>TP{i + 1}
                  <input inputMode="decimal" value={trade?.tps[i] ?? ""} onChange={(e) => { const tps = [...(trade?.tps ?? [])]; tps[i] = Number(e.target.value.replace(",", ".")) || 0; mudarTrade({ tps: tps.filter((x, k) => x > 0 || k < i) }) }}
                    className="mt-0.5 h-8 w-full rounded border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-1.5 text-xs text-[var(--mc-forte)]" translate="no" />
                </label>
              ))}
            </div>
            {trade && trade.entrada > 0 && <p className="text-[11px] text-[var(--mc-ouro)]">{resumoTrade({ ...trade, tps: trade.tps.filter((x) => x > 0) })}</p>}
            {!trade && <p className="text-[11px] text-[var(--mc-fraco)]">Sem operação desenhada nem sinal recente: preenche à mão ou desenha uma posição longa/curta.</p>}
          </>)}
        </div>
        <label className="block text-xs text-[var(--mc-fraco)]">Onde
          <select value={destino} onChange={(e) => setDestino(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] px-2 text-sm text-[var(--mc-forte)]">
            {canais == null && <option value="">A carregar os chats…</option>}
            {canais?.map((c) => <option key={c.slug} value={c.slug}>#{c.name || c.slug}</option>)}
            <option value="feed">Feed da comunidade</option>
          </select>
        </label>
        <p className="text-[11px] text-[var(--mc-fraco)]">Os chats de sinais não recebem partilhas.</p>
        <textarea value={texto} onChange={(e) => setTexto(e.target.value.slice(0, 1500))} rows={4} placeholder="O que vês neste gráfico? (opcional)"
          className="w-full rounded-md border border-[var(--mc-borda)] bg-[var(--mc-fundo2)] p-2 text-sm text-[var(--mc-forte)]" />
        {estado.msg && (
          <p className="text-xs text-[var(--mc-ouro)]">{estado.msg}{estado.abrir && <> · <a href={estado.abrir} className="underline">ver no chat</a></>}</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onVoltar} className="rounded-md border border-[var(--mc-borda)] px-3 py-1.5 text-sm">Voltar</button>
          <button type="button" onClick={publicar} disabled={estado.a || !destino}
            className="flex items-center gap-1.5 rounded-md bg-[#D2A63C] px-3 py-1.5 text-sm font-semibold text-black hover:bg-[#E9C46A] disabled:opacity-60">
            {estado.a && <Loader2 className="h-4 w-4 animate-spin" />}Publicar
          </button>
        </div>
      </div>
    </div>
  )
}
