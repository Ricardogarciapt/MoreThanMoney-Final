import MtmChartsApp from "@/components/mtmcharts/mtmcharts-app"
import { painelDoUrl } from "@/lib/mtmcharts/paineis-url"

export const dynamic = "force-dynamic"

/** /mtmcharts?symbol=XAUUSD&tf=M15&painel=dca */
export default async function MtmChartsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ""
  const simbolo = um(sp.symbol).toUpperCase().replace(/^.*:/, "")
  const tf = um(sp.tf).toUpperCase()
  return <MtmChartsApp simboloInicial={/^[A-Z0-9._#-]{1,24}$/.test(simbolo) ? simbolo : "XAUUSD"} tfInicial={tf || "M15"} painelInicial={painelDoUrl(um(sp.painel))} />
}
