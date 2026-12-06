"use client"

import ProtectedPage from "@/components/protected-page"
import ScannerMobile from "@/components/mobile/scanner-mobile"

/**
 * SCANNER V2 — o mesmo scanner do /scanner-access (estratégias, estudos, screener, alertas, diário),
 * com o gráfico a ocupar cerca de 85% da altura do ecrã. O widget do TradingView (iframe) não é
 * alterado; só a altura do contentor muda.
 */
export default function ScannerV2Page() {
  return (
    <ProtectedPage redirectPath="/login?redirect=/scannerV2" loadingMessage="A preparar o Scanner V2...">
      <main className="min-h-screen bg-black">
        <ScannerMobile integration="scanner-access" showScreener alturaGraficoVh={85} />
      </main>
    </ProtectedPage>
  )
}
