import { NextRequest, NextResponse } from "next/server"
import { lerPartilha } from "@/lib/mtmcharts/partilha-servidor"

export const dynamic = "force-dynamic"

/** GET /api/mtmcharts/partilhas/<slug> — a partilha (símbolo, tf, desenhos, imagem) sem o id do autor. */
export async function GET(_r: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  const p = await lerPartilha(slug)
  if (!p) return NextResponse.json({ error: "Partilha não encontrada." }, { status: 404 })
  const { user_id: _u, ...publica } = p
  return NextResponse.json(publica)
}
