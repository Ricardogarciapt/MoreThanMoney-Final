// Grava contactos importados (Google ou CSV) em rg_contactos, sem duplicar email nem telefone.
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'

export type ContactoImportado = { nome: string; email: string | null; telefone: string | null }

export async function gravarContactos(lidos: ContactoImportado[]) {
  const db = getSupabaseAdmin()
  const emails = lidos.map(c => c.email).filter(Boolean) as string[]
  const tels = lidos.map(c => c.telefone).filter(Boolean) as string[]
  const [pe, pt] = await Promise.all([
    emails.length ? db.from('rg_contactos').select('email').in('email', emails) : Promise.resolve({ data: [] as any[] }),
    tels.length ? db.from('rg_contactos').select('telefone').in('telefone', tels) : Promise.resolve({ data: [] as any[] }),
  ])
  const jaEmail = new Set((pe.data ?? []).map((x: any) => String(x.email).toLowerCase()))
  const jaTel = new Set((pt.data ?? []).map((x: any) => x.telefone))
  const vistos = new Set<string>()
  const novos = lidos.filter(c => {
    if (c.email && jaEmail.has(c.email)) return false
    if (c.telefone && jaTel.has(c.telefone)) return false
    const k = c.email || c.telefone || c.nome
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
  let inseridos = 0
  for (let i = 0; i < novos.length; i += 200) {
    const lote = novos.slice(i, i + 200).map(c => ({ ...c, motivo: 'importado', estado: 'novo', origem: 'google-contactos', mensagem: null }))
    const { error, data } = await db.from('rg_contactos').insert(lote).select('id')
    if (error) throw new Error('Erro ao gravar: ' + error.message)
    inseridos += data?.length ?? lote.length
  }
  return { lidos: lidos.length, inseridos, repetidos: lidos.length - novos.length }
}
