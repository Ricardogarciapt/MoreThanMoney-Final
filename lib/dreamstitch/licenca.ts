/**
 * LICENÇA DA APP DREAMSTITCH — liga a app do Mac à IA da casa.
 *
 * Não há base de dados nova: a licença é `DS1-<id do utilizador>-<assinatura>`. A assinatura é um
 * HMAC com um segredo do servidor (`DREAMSTITCH_LICENCA_SEGREDO`; sem ele deriva-se da chave de
 * serviço, que nunca sai daqui). A cada pedido confirma-se também que a compra continua paga —
 * um reembolso desliga a IA sem ser preciso revogar nada.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { temAcessoAoProduto } from '@/lib/marketplace/regras'
import { comprasDoMembro } from '@/lib/marketplace/servidor'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import type { PerfilUi } from '@/lib/perfil-ui'

export const SLUG_DREAMSTITCH = 'dreamstitch'

function segredo(): string {
  const proprio = process.env.DREAMSTITCH_LICENCA_SEGREDO?.trim()
  if (proprio) return proprio
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!base) throw new Error('Sem segredo para licenças')
  return createHmac('sha256', base).update('dreamstitch-licenca-v1').digest('hex')
}

function assinatura(userId: string): string {
  return createHmac('sha256', segredo()).update(`DS1|${userId}`).digest('base64url').slice(0, 22)
}

export function gerarLicenca(userId: string): string {
  return `DS1-${userId}-${assinatura(userId)}`
}

/** Devolve o id do utilizador se a licença for autêntica (não verifica a compra). */
export function lerLicenca(codigo: string | null | undefined): string | null {
  const m = /^DS1-([0-9a-f-]{36})-([A-Za-z0-9_-]{22})$/.exec((codigo ?? '').trim())
  if (!m) return null
  const esperado = Buffer.from(assinatura(m[1]))
  const dado = Buffer.from(m[2])
  return esperado.length === dado.length && timingSafeEqual(esperado, dado) ? m[1] : null
}

/** A pessoa comprou (ou é admin) e a conta está activa? */
export async function temDreamStitch(userId: string): Promise<boolean> {
  const db = getSupabaseAdmin()
  const [{ data: produto }, { data: perfil }] = await Promise.all([
    db.from('marketplace_produtos').select('id').eq('slug', SLUG_DREAMSTITCH).maybeSingle(),
    db.from('profiles').select('user_type, member_category, membership_level, subscription_plan, is_active').eq('id', userId).maybeSingle(),
  ])
  if (!produto) return false
  const compras = await comprasDoMembro(userId)
  return temAcessoAoProduto(compras, produto.id as string, new Date().toISOString(), (perfil ?? {}) as PerfilUi)
}

/** Licença do pedido (cabeçalho Authorization: Bearer DS1-…) → id do utilizador com acesso, ou null. */
export async function utilizadorDaLicenca(req: Request): Promise<string | null> {
  const codigo = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const userId = lerLicenca(codigo)
  if (!userId) return null
  return (await temDreamStitch(userId)) ? userId : null
}

// Tecto simples por licença e por instância: protege a quota grátis de um ciclo que corra sozinho.
const usos = new Map<string, number[]>()
export function dentroDoLimite(userId: string, porHora = 120): boolean {
  const agora = Date.now()
  const lista = (usos.get(userId) ?? []).filter((t) => agora - t < 3600_000)
  if (lista.length >= porHora) {
    usos.set(userId, lista)
    return false
  }
  lista.push(agora)
  usos.set(userId, lista)
  return true
}
