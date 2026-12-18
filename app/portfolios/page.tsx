import { permanentRedirect } from "next/navigation"

/**
 * 18/12 (Ricardo, «limpar o código morto»): os Portfólios DCA vivem no MTM Charts (painel lateral
 * «Portfólios DCA», components/mtmcharts/painel-dca.tsx). A página antiga saiu; quem tiver o link
 * guardado (notificações, atalho da PWA, favoritos) cai lá com o painel aberto.
 * Ficam em uso: /api/portfolio/* (painel do Charts, separador Portfólio da app-mobile, crons) e lib/portfolio-data.ts.
 */
export default function PortfoliosAntigo() {
  permanentRedirect("/mtmcharts?painel=dca")
}
