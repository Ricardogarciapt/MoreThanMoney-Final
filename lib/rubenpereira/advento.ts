/**
 * Calendário de advento cripto do Ruben Pereira — regras puras (sem base de dados).
 * Testes: ver advento.check.ts.
 */
import { createHash } from 'crypto'
import type { ImagemIA } from '@/lib/ia/tipos'

export const DIAS_ADVENTO = 25
/** Mais de 80 % de 25 dias = 21 ou mais. */
export const DIAS_PARA_PREMIUM = 21
export const LINGUAS_ADVENTO = ['pt', 'fr', 'en'] as const
export type LinguaAdvento = (typeof LINGUAS_ADVENTO)[number]

export function linguaValida(x: unknown): LinguaAdvento {
  return (LINGUAS_ADVENTO as readonly string[]).includes(String(x)) ? (x as LinguaAdvento) : 'pt'
}

/** Número de dias que ainda faltam para ganhar a mensalidade Premium. */
export function faltamParaPremium(diasAbertos: number): number {
  return Math.max(0, DIAS_PARA_PREMIUM - diasAbertos)
}

export function ganhouPremium(diasAbertos: number): boolean {
  return diasAbertos >= DIAS_PARA_PREMIUM
}

/** Lê uma data URL (data:image/png;base64,…) e devolve a imagem para a IA e o hash. */
export function lerImagemDataUrl(dataUrl: unknown): { imagem: ImagemIA; hash: string; bytes: number } | { erro: string } {
  const s = String(dataUrl || '')
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(s)
  if (!m) return { erro: 'formato' }
  const bytes = Math.floor((m[2].length * 3) / 4)
  if (bytes > 4 * 1024 * 1024) return { erro: 'tamanho' }
  const hash = createHash('sha256').update(Buffer.from(m[2], 'base64')).digest('hex')
  return {
    imagem: { mediaType: m[1] as ImagemIA['mediaType'], dataBase64: m[2] },
    hash,
    bytes,
  }
}

/** Prompt da validação. A IA só responde se a prova bate com a cripto do dia. */
export function promptValidacao(cripto: string, agora: Date = new Date()): string {
  const hoje = agora.toLocaleDateString('pt-PT', { timeZone: 'Europe/Lisbon', day: 'numeric', month: 'long', year: 'numeric' })
  return [
    `Data de hoje: ${hoje}. O teu conhecimento pode estar desatualizado: confia nesta data. Datas até hoje, inclusive, são válidas; só uma data DEPOIS de hoje é suspeita.`,
    `Analisa a imagem enviada. Pergunta: é um comprovativo REAL de compra de ${cripto} (recibo, extrato, ordem ou ecrã de uma app/corretora/exchange com a compra concluída)?`,
    'Aceita: confirmação de compra ou extrato com o ativo, quantidade e data.',
    'Rejeita: fotos de outras coisas, prints de gráficos, capturas de conversa, comprovativos de outra cripto, imagens editadas ou sem data/valor visível.',
    'Responde APENAS JSON: {"valido": true|false, "motivo": "frase curta em português europeu, sem tratar por você"}.',
  ].join('\n')
}

/** Interpreta a resposta da IA. Falha fechada: qualquer coisa que não seja JSON válido com valido=true é recusa. */
export function interpretarValidacao(texto: string): { valido: boolean; motivo: string } {
  const bruto = String(texto || '').trim()
  const ini = bruto.indexOf('{')
  const fim = bruto.lastIndexOf('}')
  if (ini < 0 || fim < ini) return { valido: false, motivo: 'Não consegui ler a resposta da validação. Tenta outra imagem.' }
  try {
    const j = JSON.parse(bruto.slice(ini, fim + 1)) as { valido?: unknown; motivo?: unknown }
    return {
      valido: j.valido === true,
      motivo: String(j.motivo || (j.valido === true ? 'Compra confirmada.' : 'Não é um comprovativo válido desta cripto.')).slice(0, 300),
    }
  } catch {
    return { valido: false, motivo: 'Não consegui ler a resposta da validação. Tenta outra imagem.' }
  }
}
