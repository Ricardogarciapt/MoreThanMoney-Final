/**
 * MTM Charts (16/12, pedido do Ricardo: «os indicadores devem plotar o mesmo que no TradingView»):
 * as estratégias MTM desenham-se com o Pine ORIGINAL (docs/pine) a correr no motor Pine próprio, no
 * servidor — plots, caixas, linhas, etiquetas e tabelas iguais ao study. A fonte nunca sai do servidor.
 * Sem ficheiro (TrendShot): fica o motor portado.
 */
export const PINE_CASA: Record<string, string> = {
  Goldkiller: 'mtm-goldkiller-alertas.pine',
  Sensei: 'MTM-Sensei-X-ajustado.txt',
  MTMScanner: 'mtm-scanner-v3.5.pine',
  PremiumScanner: 'mtm-premium-scanner.pine',
  RocketNova: 'rocketnova.pine',
  Sinergy: 'mtm-quantum.pine',
  AurumFlow: 'MTM-Aurum-Flow-v8.txt',
  Defy: 'defy.pine',
}

/** Velas que cada uma precisa para aquecer como no TradingView (o Sensei olha muito para trás). */
export const VELAS_PINE_CASA: Record<string, number> = { Sensei: 5000 }
export const VELAS_PINE_CASA_OMISSAO = 3000

export const temPineCasa = (chave: string) => chave in PINE_CASA
