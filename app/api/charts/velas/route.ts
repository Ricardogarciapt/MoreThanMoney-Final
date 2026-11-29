import { NextRequest, NextResponse } from "next/server"
import { velasDoSinal, VELAS_MINIMAS, type SinalGrafico } from "@/lib/sinais/grafico-velas"

/**
 * VELAS PARA O GRÁFICO PRÓPRIO — JSON com as velas públicas (Binance/Yahoo) do símbolo, para o
 * lightweight-charts do scanner-access. Público: só velas de referência, nada de utilizadores.
 *
 *   GET /api/charts/velas?symbol=OANDA:XAUUSD&tf=60
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 20

const MAX_SIMBOLO = 64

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
    desenhos: [],
    offset: null,
  }

  const velas = await velasDoSinal(sig)
  if (velas.length < VELAS_MINIMAS) {
    return NextResponse.json({ error: "Sem velas para este símbolo." }, { status: 404 })
  }
  return NextResponse.json(
    { velas: velas.map((v) => ({ t: v.t, o: v.o, h: v.h, l: v.l, c: v.c })) },
    { headers: { "Cache-Control": "public, max-age=60" } }
  )
}
