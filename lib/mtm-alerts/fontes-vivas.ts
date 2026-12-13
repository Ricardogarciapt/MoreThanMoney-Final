import { scannerKeyFromStrategy, type ScannerKey } from "@/lib/mtm-alerts/scanners"

/**
 * Que scanners ainda contam como fonte viva nos Alertas MTM (11/12/2026, pedido do Ricardo:
 * «os alertas devem ser atualizados para a realidade que existe no site e nos sinais»).
 *
 * A fonte da verdade é a mesma do MTM Auto: `mtmauto_providers` (ativo, sem apagado_em nem
 * arquivada_em). Um scanner com estratégia registada mas parada sai do feed; um scanner sem
 * estratégia registada (RocketNova, Quantum…) não é tocado. Ligar de novo a estratégia no admin
 * do MTM Auto volta a pô-lo no feed, sem código.
 */
const SLUG_PARA_SCANNER: Record<string, ScannerKey> = {
  "aurum-flow": "aurum",
  "mtm-auto-defy": "defy",
  "mtm-auto-premium-ii": "premiumscanner",
  "mtm-auto-trendshot": "trendshot",
  "premium-ouro": "premium",
  "mtm-scanner": "mtmscanner",
  goldkiller: "goldkiller",
  sensei: "sensei",
}

type Linha = { slug: string | null; ativo: boolean | null; apagado_em: string | null; arquivada_em: string | null }

/** Devolve os scanners com estratégia registada mas parada (para esconder do feed). */
export function scannersParados(linhas: Linha[]): Set<ScannerKey> {
  const vivos = new Set<ScannerKey>()
  const registados = new Set<ScannerKey>()
  for (const l of linhas) {
    const k = SLUG_PARA_SCANNER[String(l.slug ?? "").toLowerCase()]
    if (!k) continue
    registados.add(k)
    if (l.ativo === true && !l.apagado_em && !l.arquivada_em) vivos.add(k)
  }
  return new Set([...registados].filter((k) => !vivos.has(k)))
}

export function alertaDeFonteViva(strategy: string | null | undefined, parados: Set<ScannerKey>): boolean {
  return !parados.has(scannerKeyFromStrategy(strategy))
}
