/**
 * MTM Charts (16/12, pedido do Ricardo: «os indicadores devem plotar o mesmo que no TradingView»):
 * as estratégias MTM desenham-se com o Pine ORIGINAL (docs/pine) a correr no motor Pine próprio, no
 * servidor — plots, caixas, linhas, etiquetas e tabelas iguais ao study. A fonte nunca sai do servidor.
 * Os ficheiros são as versões guardadas na conta TradingView do Ricardo a 16/12 (iguais byte a byte).
 */
export const PINE_CASA: Record<string, string> = {
  Goldkiller: 'mtm-goldkiller-alertas.pine',
  Sensei: 'MTM-Sensei-X-ajustado.txt',
  MTMScanner: 'mtm-scanner-v3.5.pine',
  PremiumScanner: 'mtm-premium-scanner.pine',
  RocketNova: 'rocketnova.pine',
  Sinergy: 'mtm-quantum.pine',
  AurumFlow: 'mtm-aurum-flow-orb.pine',
  TrendShot: 'trendshot.pine',
  Defy: 'defy.pine',
  // Indicadores MTM (os favoritos do Ricardo no TradingView), sem motor portado: só o Pine.
  GoldenZone: 'golden-zone.pine',
  SniperPro: 'sniperpro.pine',
  SniperProAsst: 'sniperpro-asst.pine',
  QuantumOsc: 'mtm-quantum-oscilador.pine',
  PremiumStrategy: 'mtm-premium-scanner-estrategia.pine',
  Momentum: 'momentum-mtm.pine',
}

/** Os indicadores MTM só em Pine, com o nome do TradingView. */
export const INDICADORES_CASA: Array<{ chave: string; nome: string; cor: string }> = [
  { chave: 'GoldenZone', nome: 'Golden Zone by MTM', cor: '#F5D90A' },
  { chave: 'SniperPro', nome: 'SniperPro by MTM', cor: '#EF4444' },
  { chave: 'SniperProAsst', nome: 'SniperPro Asst by MTM', cor: '#F97316' },
  { chave: 'QuantumOsc', nome: 'MTM Quantum · Oscilador', cor: '#3B7DDD' },
  { chave: 'PremiumStrategy', nome: 'MTM Premium Strategy', cor: '#E9C46A' },
  { chave: 'Momentum', nome: 'Momentum by MTM', cor: '#22C55E' },
]
export const eIndicadorCasa = (c: string) => INDICADORES_CASA.some((x) => x.chave === c)

/** Os nomes das estratégias como aparecem no TradingView (o diálogo mostra-os iguais). */
export const NOME_TV: Record<string, string> = {
  Defy: 'DEFY', Goldkiller: 'MTM Gold Killer', Sensei: 'Sensei', MTMScanner: 'MTM Scanner V3.5',
  PremiumScanner: 'MTM Premium Scanner', RocketNova: 'RocketNova by MTM', Sinergy: 'Quantum By MTM',
  AurumFlow: 'MoreThanMoney - Aurum Flow · ORB', TrendShot: 'Trendshot by MTM',
}

/** Velas que cada uma precisa para aquecer como no TradingView (o Sensei olha muito para trás). */
export const VELAS_PINE_CASA: Record<string, number> = { Sensei: 5000 }
export const VELAS_PINE_CASA_OMISSAO = 3000

export const temPineCasa = (chave: string) => chave in PINE_CASA
