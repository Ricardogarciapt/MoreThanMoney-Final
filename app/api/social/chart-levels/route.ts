import { NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { chamarIA, ErroIA, type ImagemIA } from "@/lib/ia/chamar"

/**
 * SUGESTÃO DE NÍVEIS POR IMAGEM — lê ENTRY / SL / TP rotulados numa captura do gráfico.
 *
 *   POST /api/social/chart-levels  { image: "data:image/png;base64,…", symbol: "OANDA:XAUUSD" }
 *
 * Devolve SÓ sugestões. Quem partilha confirma antes de publicar (o cliente marca-as como
 * «Sugestão por IA»). Não inventa valores: sem nível rotulado devolve null. Exige sessão.
 */
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 30

const MAX_IMAGEM = 4_000_000
const MAX_SIMBOLO = 64

const SISTEMA = `Lês níveis de trading de uma captura de gráfico TradingView.
Lê APENAS valores visíveis e rotulados no gráfico (ENTRY/ENTRADA, SL/STOP, TP1…TP5 ou linhas de
preço com rótulo). Não inventes nem calcules valores. Se um nível não estiver rotulado, devolve null.
Responde SÓ com JSON neste formato:
{"direcao":"bullish"|"bearish"|null,"entrada":string|null,"stopLoss":string|null,"takeProfits":[string|null,...],"simboloVisivel":string|null,"confianca":"alta"|"media"|"baixa"}
Os preços são números em texto, com ponto decimal, sem símbolo de moeda.`

async function criarCliente() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        },
      },
    }
  )
}

const PRECO_RE = /^\d+(\.\d+)?$/

function precoLimpo(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return String(v)
  if (typeof v !== "string") return null
  const s = v.trim().replace(",", ".")
  return PRECO_RE.test(s) ? s : null
}

function extrairJson(texto: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(texto)
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null
  } catch {
    const i = texto.indexOf("{")
    const j = texto.lastIndexOf("}")
    if (i < 0 || j <= i) return null
    try {
      const v = JSON.parse(texto.slice(i, j + 1))
      return v && typeof v === "object" ? (v as Record<string, unknown>) : null
    } catch {
      return null
    }
  }
}

export async function POST(request: NextRequest) {
  const supabase = await criarCliente()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth?.user) {
    return NextResponse.json({ error: "Sessão necessária." }, { status: 401 })
  }

  let corpo: { image?: unknown; symbol?: unknown }
  try {
    corpo = await request.json()
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 })
  }

  const image = typeof corpo.image === "string" ? corpo.image : ""
  const symbol = typeof corpo.symbol === "string" ? corpo.symbol.trim().slice(0, MAX_SIMBOLO) : ""
  const m = image.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/)
  if (!m || image.length > MAX_IMAGEM) {
    return NextResponse.json({ error: "Imagem inválida ou demasiado grande." }, { status: 400 })
  }

  const imagem: ImagemIA = { mediaType: m[1] as ImagemIA["mediaType"], dataBase64: m[2] }

  try {
    const resposta = await chamarIA({
      sistema: SISTEMA,
      mensagens: [{ role: "user", content: `Símbolo esperado: ${symbol || "desconhecido"}. Lê os níveis rotulados.` }],
      imagens: [imagem],
      json: true,
      maxTokens: 300,
      temperatura: 0,
      tarefa: "mtm-chart-niveis",
      prioridade: "interativo",
    })

    const j = extrairJson(resposta.texto) ?? {}
    const dir = j.direcao === "bullish" || j.direcao === "bearish" ? j.direcao : ""
    const tps = Array.isArray(j.takeProfits) ? j.takeProfits.slice(0, 5).map(precoLimpo) : []
    while (tps.length < 5) tps.push(null)

    const sugestao = {
      direction: dir,
      entry: precoLimpo(j.entrada) ?? "",
      stopLoss: precoLimpo(j.stopLoss) ?? "",
      takeProfits: tps.map((t) => t ?? "") as [string, string, string, string, string],
    }
    const simboloVisivel = typeof j.simboloVisivel === "string" ? j.simboloVisivel.slice(0, MAX_SIMBOLO) : null

    return NextResponse.json({
      suggestion: sugestao,
      simboloVisivel,
      confianca: typeof j.confianca === "string" ? j.confianca : "baixa",
      fornecedor: resposta.fornecedor,
    })
  } catch (e) {
    if (e instanceof ErroIA) {
      return NextResponse.json({ error: "Leitura por IA indisponível de momento." }, { status: 503 })
    }
    return NextResponse.json({ error: "Erro ao ler a imagem." }, { status: 500 })
  }
}
