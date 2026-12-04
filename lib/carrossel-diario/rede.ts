/**
 * Rede de segurança do carrossel diário (10/11/2026).
 *
 * A 10/11 o cron das 07:00 não correu e o dia ficou sem carrosséis. O ig-publish corre de 5 em
 * 5 minutos, por isso é ele que chama isto: a partir das 07:15 UTC, se um perfil ainda não
 * tem o carrossel de hoje na fila, agenda-o agora (o agendarDia respeita o interruptor e não
 * duplica). Um dia normal custa uma consulta por ronda.
 */
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { agendarDia, type Resultado } from './motor'
import { CRIADO_POR, type Perfil } from './tipos'

const PERFIS: Perfil[] = ['mtm', 'ricardo', 'circlehub']

export async function garantirCarrosselDoDia(agora = new Date()): Promise<Resultado[]> {
  if (agora.getUTCHours() * 60 + agora.getUTCMinutes() < 7 * 60 + 15) return []
  const inicioDia = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate())).toISOString()
  const { data, error } = await getSupabaseAdmin()
    .from('social_scheduled_posts')
    .select('created_by')
    .like('created_by', 'carrossel-diario:%')
    .gte('created_at', inicioDia)
  if (error) return []
  const feitos = new Set((data ?? []).map((r) => String(r.created_by)))
  const resultados: Resultado[] = []
  for (const perfil of PERFIS) {
    if (feitos.has(CRIADO_POR[perfil])) continue
    try {
      resultados.push(await agendarDia(perfil, { agora }))
    } catch (e) {
      resultados.push({ perfil, estado: 'falhou', motivo: e instanceof Error ? e.message : String(e) })
    }
  }
  try {
    resultados.push(...(await atenderPedidos(agora)))
  } catch (e) {
    resultados.push({ perfil: 'mtm', estado: 'falhou', motivo: `pedidos: ${e instanceof Error ? e.message : String(e)}` })
  }
  return resultados
}

/**
 * PEDIDOS DE PUBLICAÇÕES EXTRA (02/12/2026, Ricardo: «faz já 3 publicações em cada local»).
 *
 * `site_settings.carrossel_diario_pedidos` = { circlehub: 3, mtm: 0, ricardo: 0 }. Em cada ronda
 * do ig-publish atende-se UM pedido por perfil (desenhar um carrossel leva tempo) e desconta-se;
 * cada um sai 15 minutos depois do anterior. Escreve-se por SQL ou pelo painel, e volta a zero
 * sozinho.
 */
export const CHAVE_PEDIDOS = 'carrossel_diario_pedidos'

async function atenderPedidos(agora: Date): Promise<Resultado[]> {
  const db = getSupabaseAdmin()
  const { data } = await db.from('site_settings').select('value').eq('key', CHAVE_PEDIDOS).maybeSingle()
  const pedidos = { ...((data?.value as Record<string, number> | null) ?? {}) }
  const out: Resultado[] = []
  let mudou = false
  for (const perfil of PERFIS) {
    const n = Math.min(Number(pedidos[perfil]) || 0, 10)
    if (n <= 0) continue
    pedidos[perfil] = n - 1
    mudou = true
    // Desconta antes de desenhar: uma falha não deve repetir em ciclo a cada 5 minutos.
    await db.from('site_settings').upsert({ key: CHAVE_PEDIDOS, value: pedidos }, { onConflict: 'key' })
    out.push(await agendarDia(perfil, { forcar: true, agora, quando: new Date(agora.getTime() + 2 * 60_000) }))
  }
  if (!mudou) return []
  return out
}
