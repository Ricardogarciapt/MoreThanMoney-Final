import { NextRequest, NextResponse } from "next/server"
import { desenhoVelasSinal, velasDoSinal, VELAS_MINIMAS, type SinalGrafico } from "@/lib/sinais/grafico-velas"
import { pngDoDesenho } from "@/lib/sinais/grafico-png"
import { desenhoValido, MAX_DESENHOS_ANALISE, type DesenhoAnalise } from "@/lib/webtrader/analise-ficheiro"

/**
 * IMAGEM DO GRÁFICO PRÓPRIO — PNG gerado no servidor com as velas públicas (Binance/Yahoo) e os
 * desenhos do utilizador. Não depende do iframe do TradingView, que não deixa ler os seus pixels.
 *
 *   GET /api/charts/snapshot?symbol=OANDA:XAUUSD&tf=60&desenhos=<JSON em base64url>
 *
 * Sem desenhos, mostra só o gráfico. Se não houver velas para o símbolo, responde 404 (nunca uma
 * imagem vazia). Público: não expõe dados de utilizadores, só velas públicas e os desenhos pedidos.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 20

const MAX_SIMBOLO = 64
const MAX_PEDIDO = 60_000

function desenhosDoPedido(raw: string | null): DesenhoAnalise[] | null {
  if (!raw) return []
  if (raw.length > MAX_PEDIDO) return null
  try {
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/")
    const json = Buffer.from(b64, "base64").toString("utf8")
    const v = JSON.parse(json)
    if (!Array.isArray(v) || v.length > MAX_DESENHOS_ANALISE) return null
    return v.every(desenhoValido) ? (v as DesenhoAnalise[]) : null
  } catch {
    return null
  }
}

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams
  const symbol = (p.get("symbol") ?? "").trim()
  const tf = (p.get("tf") ?? "60").trim()
  if (!symbol || symbol.length > MAX_SIMBOLO || !/^[A-Za-z0-9:._-]+$/.test(symbol)) {
    return NextResponse.json({ error: "Símbolo inválido." }, { status: 400 })
  }
  if (!/^(1|3|5|15|30|60|120|240|1D|D)$/.test(tf)) {
    return NextResponse.json({ error: "Intervalo inválido." }, { status: 400 })
  }
  const desenhos = desenhosDoPedido(p.get("desenhos"))
  if (desenhos === null) {
    return NextResponse.json({ error: "Desenhos inválidos." }, { status: 400 })
  }

  const sig: SinalGrafico = {
    ticker: symbol,
    timeframe: tf,
    direcao: "buy",
    neutro: true,
    entry: null,
    sl: null,
    tps: [],
    emSeg: Math.floor(Date.now() / 1000),
    largura: 1200,
    altura: 760,
    desenhos,
    offset: null,
  }

  const velas = await velasDoSinal(sig)
  if (velas.length < VELAS_MINIMAS) {
    return NextResponse.json({ error: "Sem velas para este símbolo." }, { status: 404 })
  }

  const desenho = desenhoVelasSinal(sig, velas)
  return pngDoDesenho(desenho, "public, max-age=60")
}
