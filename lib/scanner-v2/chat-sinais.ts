/**
 * SINAIS DO CHAT → GRÁFICO — puro. Lê as mensagens dos chats de trading e cripto da app-mobile
 * (e as que chegam de canais Telegram, que entram no chat com message_type telegram_forward) e
 * devolve os que estão no formato único de sinal (lib/sinais/formato-sinal). Assim, uma trade que
 * o educador escreve no chat aparece no gráfico como um sinal, sem texto livre a adivinhar.
 */
import { lerSinal } from '@/lib/sinais/formato-sinal'
import type { AlertaScanner } from './niveis'

/** Chats de onde vêm as trades para o gráfico. */
export const CANAIS_CHAT_TRADING_CRIPTO = ['trading', 'cripto'] as const

export interface MensagemChat {
  id: string
  content: string | null
  channel_slug: string
  created_at: string | null
}

/** Uma mensagem vira alerta se tiver o formato único de sinal; o resto fica de fora. */
export function sinaisDoChat(mensagens: MensagemChat[]): AlertaScanner[] {
  const out: AlertaScanner[] = []
  for (const m of mensagens) {
    const s = lerSinal(m.content)
    if (!s) continue
    out.push({
      id: `chat-${m.id}`,
      ticker: s.simbolo,
      timeframe: s.timeframe,
      direction: s.direcao === 'buy' ? 'buy' : 'sell',
      entry: s.entrada,
      stopLoss: s.sl,
      takeProfits: s.tps,
      strategy: s.estrategia || null,
      createdAt: m.created_at,
    })
  }
  return out
}
