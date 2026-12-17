"use client"

import { useSearchParams } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/contexts/auth-context"
import FundedWebtrader from "@/components/funded/funded-webtrader"
import MtmChartsApp from "./mtmcharts-app"

/**
 * A PORTA DO /webtrader (17/12, Ricardo): o MTM Charts substitui o WebTrader nas apps.
 *
 * Quem tem sessão MTM (membro) vê o MTM Charts — o mesmo trader (contas, ordens, posições) mais
 * os gráficos, desenhos, indicadores e alertas da casa. O caminho fica /webtrader de propósito: as
 * cascas nativas (iOS MTM System/MTM Auto, Android) têm o separador «Web trader» fixo nesse
 * endereço e os links «Negociar» (?symbol=&dir=&sl=&tp=) chegam cá; nada nativo precisa de mudar.
 *
 * Sem sessão MTM continua o WebTrader de sempre: contas de torneio e investors entram só com
 * Login + Password da conta simulada, e o /mtmcharts é só para membros.
 * `?classico=1` força o WebTrader antigo (recurso, se alguma coisa falhar no Charts).
 */
export default function PortaWebtrader() {
  const sp = useSearchParams()
  const { user, isLoading } = useAuth()
  const classico = sp.get("classico") === "1"
  if (!classico && isLoading) {
    return <div className="grid min-h-[60dvh] place-items-center"><Loader2 className="h-6 w-6 animate-spin text-[#D2A63C]" /></div>
  }
  if (!classico && user && user.is_active !== false) {
    const simbolo = (sp.get("symbol") ?? "").toUpperCase().replace(/^.*:/, "")
    return (
      <MtmChartsApp
        emApp
        simboloInicial={/^[A-Z0-9._#-]{1,24}$/.test(simbolo) ? simbolo : "XAUUSD"}
        tfInicial={(sp.get("tf") ?? "M15").toUpperCase()}
      />
    )
  }
  return <FundedWebtrader contexto="app" />
}
