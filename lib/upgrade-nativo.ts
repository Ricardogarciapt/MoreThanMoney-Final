/**
 * UPGRADE DENTRO DA APP iOS.
 *
 * Na app nativa (WKWebView) a compra é por StoreKit: o site nunca abre o Stripe lá dentro
 * (regra da Apple). Pedimos à app que mostre o ecrã de subscrição nativo pela ponte `mtmNative`
 * (acção `showSubscription`). Devolve `true` se o pedido foi entregue à app; `false` fora da app
 * (aí quem chama segue para /upgrade). Versões antigas da app ignoram a acção sem erro, por isso
 * quem chama deve ainda mostrar o aviso «Mais → Subscrição».
 */
export function pedirUpgradeNativo(plano: 'premium' | 'app_member' = 'premium'): boolean {
  if (typeof window === 'undefined') return false
  const ponte = (window as unknown as {
    webkit?: { messageHandlers?: { mtmNative?: { postMessage: (m: unknown) => void } } }
  }).webkit?.messageHandlers?.mtmNative
  if (!ponte) return false
  try {
    ponte.postMessage({ action: 'showSubscription', plan: plano })
    return true
  } catch {
    return false
  }
}
