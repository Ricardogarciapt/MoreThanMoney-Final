import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { lerPartilha } from "@/lib/mtmcharts/partilha-servidor"
import { resumoDoTrade } from "@/lib/mtmcharts/partilha"

export const dynamic = "force-dynamic"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const p = await lerPartilha(slug)
  if (!p) return { title: "MTM Charts" }
  const titulo = `${p.simbolo}${p.tf ? ` · ${p.tf}` : ""} — MTM Charts`
  const desc = resumoDoTrade(p.desenhos) ?? p.texto?.slice(0, 160) ?? "Análise partilhada no MTM Charts."
  return {
    title: titulo, description: desc,
    openGraph: { title: titulo, description: desc, images: p.imagem_url ? [{ url: p.imagem_url }] : [] },
    twitter: { card: "summary_large_image", title: titulo, description: desc, images: p.imagem_url ? [p.imagem_url] : [] },
  }
}

/** /g/<slug> — a análise partilhada do MTM Charts (imagem + trade) e o botão para a abrir no gráfico. */
export default async function PaginaPartilha({ params }: Props) {
  const { slug } = await params
  const p = await lerPartilha(slug)
  if (!p) notFound()
  const trade = resumoDoTrade(p.desenhos, p.trade)
  return (
    <main className="min-h-dvh bg-[#0B0D10] px-4 py-8 text-zinc-200">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-semibold text-white">{p.simbolo}{p.tf ? ` · ${p.tf}` : ""}</h1>
          <span className="text-xs text-zinc-500">{p.autor ? `${p.autor} · ` : ""}{new Date(p.criado_em).toLocaleString("pt-PT")}</span>
        </div>
        {p.imagem_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imagem_url} alt={`Gráfico ${p.simbolo}`} className="w-full rounded-lg border border-white/10" />
        )}
        {trade && <p className="rounded-lg border border-[#D2A63C]/30 bg-[#D2A63C]/10 px-3 py-2 text-sm text-[#E9C46A]">{trade}</p>}
        {p.texto && <p className="whitespace-pre-wrap text-sm leading-relaxed">{p.texto}</p>}
        <Link href={`/mtmcharts?partilha=${slug}`} className="inline-flex items-center rounded-md bg-[#D2A63C] px-4 py-2 text-sm font-semibold text-black hover:bg-[#E9C46A]">
          Abrir no MTM Charts
        </Link>
        <p className="text-[11px] text-zinc-500">Conteúdo educativo, não é consultoria financeira.</p>
      </div>
    </main>
  )
}
