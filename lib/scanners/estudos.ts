/**
 * OS ESTUDOS PUBLICADOS DOS SCANNERS MTM — fonte única para o scanner da app e o WebTrader.
 *
 * Cada scanner é um (ou vários) scripts Pine publicados no TradingView, que o widget gratuito
 * carrega por `studies: ["PUB;<id>"]`. Esta tabela vivia dentro de components/mobile/scanner-mobile.tsx;
 * saiu para aqui quando o WebTrader do MTM Funded passou a oferecer GoldKiller, Sensei e MTM
 * Scanner no gráfico de análise — duas cópias da mesma lista acabam sempre por divergir num id.
 *
 * Módulo PURO (sem imports): serve cliente e servidor.
 */

// Ordem explícita dos scanners (mantém a ordem dos botões)
export const scannerOrder = [
  "GoldenZone",
  "Momentum",
  "AurumFlow",
  "TrendShot",
  "RocketNova",
  "Winzone",
  "Sinergy",
  "Goldkiller",
  "MTMScanner",
  "Sensei",
  "PremiumScanner",
  "Defy",
] as const

export type ScannerKey = (typeof scannerOrder)[number]

// Scanners MTM
export const scannerStudies: Record<ScannerKey, string[]> = {
  // Golden Zone by MTM (08/11/2026): código próprio em docs/pine/golden-zone.pine, publicado invite-only em
  // https://www.tradingview.com/script/GOiBzAoB-Golden-Zone-by-MTM/ (lib/scanners/links-tradingview.ts). O id
  // abaixo ainda é o estudo antigo: o PUB; do script da casa só se lê no widget com o script carregado — trocar
  // quando o Ricardo o copiar do URL do gráfico (Ver código-fonte → PUB;…).
  GoldenZone: ["PUB;0b373fb0e6634a73bc8b838cf0690725"],
  Momentum: ["PUB;00ec48baf0ee43f0a43e1658bb54cdab", "PUB;38080827cf244587b5e7dbb9f272db0a"],
  // v2 (29/09/2026): só o motor de rompimento. O de reversão media −0,200R por trade com um
  // intervalo que não tocava o zero — era o único resultado significativo do estudo, e era
  // negativo. Ver docs/aurum-orb-vs-smc.md. O id anterior era 4ca56ac1…
  AurumFlow: ["PUB;7a37672ce0bf426eb038be265b6b4aba"],
  TrendShot:["PUB;be1c60d3c15249e4b609bb40a4412d1f"],
  // RocketNova by MTM (08/11/2026): substitui o Supernova com código próprio — docs/pine/rocketnova.pine.
  // Estudo publicado (invite-only) pelo Ricardo a 08/11/2026.
  RocketNova: ["PUB;f2e9cd6359e946e99e6b843429ae6592"],
  // SniperPro by MTM (08/11/2026): versão própria em docs/pine/sniperpro.pine (painel de preço: bandas,
  // trend screener, nuvem Kalman, pivots e níveis-chave) + docs/pine/sniperpro-asst.pine (painel inferior).
  // Publicado a 08/11/2026: https://br.tradingview.com/script/1v31p5j3/ (link de entrega em lib/scanners/links-tradingview.ts).
  // Decisão do dono (08/11/2026): o WebTrader continua com estes estudos; não se trocam os ids.
  Winzone: [
    "PUB;6c003d30b2154ef3a31074d5c703954f",
    "PUB;e6adb5e5246c43f4a8dcffde5c98db4e",
    "PUB;162198dcae874d5da28f7b048feb76e7",
    "PUB;b6587ba7dc7b4489927cfd94d1fb8a9f",
    "PUB;0bf15eb0edba447f84e19fce69391ccb",
  ],
  Sinergy: ["PUB;3b86bd1192124fd98583490bb7508041"],
  Goldkiller: ["PUB;a3eaa6af54de4202a2c2f807fd8baa08"],
  MTMScanner: ["PUB;134fd950920e435694c40be33e3aa98f"],
  Sensei: ["PUB;0aba45d8eeed42368922a344f547eeb6"],
  // MTM Premium Scanner (27/10/2026): zonas de recuo no ouro por sessão — docs/pine/mtm-premium-scanner.pine
  PremiumScanner: ["PUB;37deee45abee4dcea91b381f3c4d10b9"],
  // DEFY by MTM (05/11/2026): docs/pine/defy.pine
  Defy: ["PUB;1dc8e6e75c9649dd952ddaeedabe6835"],
}

export const scannerLabels: Record<ScannerKey, string> = {
  GoldenZone: "Golden Zone",
  Momentum: "Momentum",
  AurumFlow: "MTM Aurum Flow Cripto",
  TrendShot: "TrendShot",
  RocketNova: "RocketNova",
  Winzone: "Sniper Pro",
  Sinergy: "Quantum",
  Goldkiller: "GoldKiller",
  MTMScanner: "MTM",
  Sensei: "Sensei",
  PremiumScanner: "Premium Scanner",
  Defy: "DEFY",
}

/**
 * Os estudos que o WebTrader oferece (TrendShot desde 23/10: só as setas dos sinais e o estudo
 * publicado no gráfico de análise — o cálculo local no gráfico Lightweight ainda não existe). Para cada um:
 *  · `alerta` — a chave canónica dos alertas (lib/mtm-alerts/scanners → scannerKeyFromStrategy),
 *    para sobrepor no gráfico de negociação os SINAIS que o estudo gerou;
 *  · `acesso` — o nome que lib/mtmfunded/acesso.ts usa (o participante de torneio só tem GoldKiller);
 *  · `curto` — o texto das setas no gráfico.
 */
export const ESTUDOS_WEBTRADER = [
  { chave: "Goldkiller", rotulo: "GoldKiller", alerta: "goldkiller", acesso: "GoldKiller", curto: "GK", cor: "#EAB308" },
  { chave: "Sensei", rotulo: "Sensei", alerta: "sensei", acesso: "Sensei", curto: "Sensei", cor: "#F472B6" },
  { chave: "MTMScanner", rotulo: "MTM Scanner", alerta: "mtmscanner", acesso: "MTMScanner", curto: "MTM", cor: "#A78BFA" },
  { chave: "TrendShot", rotulo: "TrendShot", alerta: "trendshot", acesso: "TrendShot", curto: "TS", cor: "#38BDF8" },
  // Premium Scanner (27/10): só cálculo local (os alertas dele ficam em sombra, sem setas por webhook).
  { chave: "PremiumScanner", rotulo: "Premium Scanner", alerta: "premiumscanner", acesso: "PremiumScanner", curto: "PS", cor: "#E9C46A" },
  // RocketNova (08/11): as setas dos sinais por webhook; o estudo publicado entra quando existir.
  { chave: "RocketNova", rotulo: "RocketNova", alerta: "rocketnova", acesso: "RocketNova", curto: "RN", cor: "#D2A63C" },
  // Quantum by MTM (08/11): as setas dos sinais por webhook; o estudo publicado troca o de terceiros quando existir.
  { chave: "Sinergy", rotulo: "Quantum", alerta: "quantum", acesso: "Quantum", curto: "QT", cor: "#3B7DDD" },
  // Aurum Flow e DEFY (09/12): as estratégias do MTM Auto no WebTrader — entradas, SL e TP dos sinais
  // reais (webhook), desenhados no gráfico. O cálculo local entra quando o estudo for portado.
  { chave: "AurumFlow", rotulo: "Aurum Flow", alerta: "aurum", acesso: "AurumFlow", curto: "AF", cor: "#F59E0B" },
  { chave: "Defy", rotulo: "Defy", alerta: "defy", acesso: "Defy", curto: "DF", cor: "#22D3EE" },
] as const

/**
 * As ESTRATÉGIAS do WebTrader (09/12, pedido do Ricardo): só estas quatro aparecem no menu do gráfico,
 * pela ordem e com os nomes dele. O Premium é o Premium Scanner (cálculo local no ouro).
 */
export const ESTRATEGIAS_WEBTRADER: ReadonlyArray<{ chave: "PremiumScanner" | "TrendShot" | "AurumFlow" | "Defy"; nome: string }> = [
  { chave: "PremiumScanner", nome: "Premium" },
  { chave: "TrendShot", nome: "Trendshot" },
  { chave: "AurumFlow", nome: "Aurum Flow" },
  { chave: "Defy", nome: "Defy" },
]

export type EstudoWebtrader = (typeof ESTUDOS_WEBTRADER)[number]
export type ChaveEstudoWebtrader = EstudoWebtrader["chave"]

/**
 * Proporções das saídas parciais ao copiar um sinal no WebTrader («Usar este sinal»), as mesmas das
 * mestres MTM Auto: Premium 75/10/15 (mtmauto_providers.saidas_pct de premium-ouro); as outras usam o
 * padrão da conta-espelho, 50/25 e o resto no último alvo (CONFIG_PADRAO). Normalizado ao número de
 * alvos do sinal; soma sempre 100.
 */
const SAIDAS_PCT: Partial<Record<ChaveEstudoWebtrader, number[]>> = { PremiumScanner: [75, 10, 15] }
export function saidasDaEstrategia(chave: ChaveEstudoWebtrader, nAlvos: number): number[] {
  if (nAlvos <= 0) return []
  const base = (SAIDAS_PCT[chave] ?? [50, 25, 25]).slice(0, nAlvos)
  while (base.length < nAlvos) base.push(0)
  const soma = base.reduce((a, b) => a + b, 0)
  const pcts = soma > 0 ? base.map((p) => Math.round((p / soma) * 100)) : base.map(() => Math.round(100 / nAlvos))
  pcts[pcts.length - 1] = 100 - pcts.slice(0, -1).reduce((a, b) => a + b, 0)
  return pcts
}
