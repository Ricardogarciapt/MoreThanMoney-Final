/**
 * Imagem do gráfico próprio para a partilha (Social e copiar). Vem do servidor
 * (/api/charts/snapshot), por isso inclui as velas e os desenhos do utilizador, ao contrário da
 * captura do iframe do TradingView, que não deixa ler os seus pixels.
 */
import type { DesenhoAnalise } from '@/lib/webtrader/analise-ficheiro'

const TFS = new Set(['1', '3', '5', '15', '30', '60', '120', '240', '1D', 'D'])

function base64url(texto: string): string {
  const bytes = new TextEncoder().encode(texto)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** URL do PNG do gráfico próprio. TF desconhecido cai para 60 (1 hora). */
export function urlSnapshotProprio(opts: { symbol: string; tf: string | null | undefined; desenhos?: DesenhoAnalise[] }): string {
  const tfBruto = String(opts.tf ?? '').trim().toUpperCase()
  const tf = TFS.has(tfBruto) ? tfBruto : '60'
  const p = new URLSearchParams({ symbol: opts.symbol.trim(), tf })
  if (opts.desenhos && opts.desenhos.length) p.set('desenhos', base64url(JSON.stringify(opts.desenhos)))
  return `/api/charts/snapshot?${p.toString()}`
}

/** Descarrega o PNG e devolve data URL, ou null se o servidor não tiver velas para o símbolo. */
export async function capturarSnapshotProprio(opts: Parameters<typeof urlSnapshotProprio>[0]): Promise<string | null> {
  try {
    const r = await fetch(urlSnapshotProprio(opts), { cache: 'no-store' })
    if (!r.ok) return null
    const blob = await r.blob()
    if (!blob.type.startsWith('image/')) return null
    return await new Promise<string | null>((ok) => {
      const fr = new FileReader()
      fr.onload = () => ok(typeof fr.result === 'string' ? fr.result : null)
      fr.onerror = () => ok(null)
      fr.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}
