/**
 * REGISTO DE USO DE ROTAS EM AVALIAÇÃO (23/12/2026, decisão do Ricardo).
 *
 * 27 rotas não têm chamador no site nem nos outros repositórios, mas as apps nativas (iPhone, Apple
 * Watch) podem chamá-las. Durante 7 dias cada chamada soma uma linha em `rotas_uso` (rota, método,
 * contagem, último user-agent). Depois decide-se: o que ninguém chamou sai.
 *
 * Nunca atrasa nem parte o pedido: a escrita corre depois da resposta (`after`) e qualquer erro é ignorado.
 */
import { headers } from 'next/headers'
import { after } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

export function marcarUso(rota: string, metodo: string): void {
  try {
    after(async () => {
      try {
        const ua = (await headers()).get('user-agent') ?? ''
        await getSupabaseAdmin().rpc('rotas_uso_marcar', { p_rota: rota, p_metodo: metodo, p_ua: ua })
      } catch {
        /* registo opcional */
      }
    })
  } catch {
    /* fora de um pedido: não regista */
  }
}
