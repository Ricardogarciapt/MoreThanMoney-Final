import { permanentRedirect } from "next/navigation"

/**
 * 17/12 (Ricardo): o Terminal MTM passou a viver dentro do MTM Charts (painel lateral,
 * por baixo do relâmpago). A página antiga saiu; quem tiver o link guardado vai para lá.
 * Ficam em uso: components/mtm-terminal/use-terminal.ts, lib/mtm-terminal-*.ts,
 * /api/mtm-terminal/* e o cron mtm-terminal-daily.
 */
export default function TerminalMtmAntigo() {
  permanentRedirect("/mtmcharts")
}
