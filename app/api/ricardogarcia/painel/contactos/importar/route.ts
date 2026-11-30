import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { requireSuperAdmin } from '@/lib/super-admin'

export const dynamic = 'force-dynamic'

const MAX_LINHAS = 2000

// CSV no formato do Google Contactos («Exportar» → Google CSV). Aceita aspas e vírgulas dentro de campos.
function lerCsv(texto: string): string[][] {
  const linhas: string[][] = []
  let campo = '', linha: string[] = [], aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++ } else if (c === '"') aspas = false; else campo += c
    } else if (c === '"') aspas = true
    else if (c === ',') { linha.push(campo); campo = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      linha.push(campo); campo = ''
      if (linha.some(x => x.trim())) linhas.push(linha)
      linha = []
    } else campo += c
  }
  linha.push(campo)
  if (linha.some(x => x.trim())) linhas.push(linha)
  return linhas
}

const limpaTel = (v: string) => v.replace(/[^\d+]/g, '')

// Extrai nome, email e telefone de cada contacto (colunas do Google: Name, E-mail 1 - Value, Phone 1 - Value…).
function contactosDoCsv(texto: string) {
  const [cab, ...dados] = lerCsv(texto)
  if (!cab) return []
  const idx = (re: RegExp) => cab.findIndex(h => re.test(h.trim()))
  const iNome = idx(/^name$/i), iNome1 = idx(/^given name$/i), iNome2 = idx(/^family name$/i)
  const iMail = idx(/^e-?mail 1 - value$/i), iTel = idx(/^phone 1 - value$/i)
  const out: { nome: string; email: string | null; telefone: string | null }[] = []
  for (const l of dados) {
    const nome = (iNome >= 0 && l[iNome]?.trim()) || [iNome1 >= 0 ? l[iNome1] : '', iNome2 >= 0 ? l[iNome2] : ''].join(' ').trim()
    const email = iMail >= 0 ? (l[iMail] || '').trim().toLowerCase() : ''
    const tel = iTel >= 0 ? limpaTel(l[iTel] || '') : ''
    if (!nome && !email && !tel) continue
    out.push({ nome: (nome || email || tel).slice(0, 120), email: /@/.test(email) ? email.slice(0, 200) : null, telefone: tel ? tel.slice(0, 30) : null })
  }
  return out
}

export async function POST(req: NextRequest) {
  const bloqueio = await requireSuperAdmin(req)
  if (bloqueio) return bloqueio
  let texto = ''
  try {
    const form = await req.formData()
    const f = form.get('ficheiro')
    if (!(f instanceof File)) return NextResponse.json({ ok: false, erro: 'Escolhe o ficheiro CSV do Google Contactos.' }, { status: 400 })
    if (f.size > 2_000_000) return NextResponse.json({ ok: false, erro: 'Ficheiro demasiado grande (máx. 2 MB).' }, { status: 400 })
    texto = await f.text()
  } catch {
    return NextResponse.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 })
  }
  const lidos = contactosDoCsv(texto).slice(0, MAX_LINHAS)
  if (!lidos.length) return NextResponse.json({ ok: false, erro: 'Não encontrei contactos com nome, email ou telefone neste ficheiro.' }, { status: 400 })

  const db = getSupabaseAdmin()
  const emails = lidos.map(c => c.email).filter(Boolean) as string[]
  const tels = lidos.map(c => c.telefone).filter(Boolean) as string[]
  const [pe, pt] = await Promise.all([
    emails.length ? db.from('rg_contactos').select('email').in('email', emails) : Promise.resolve({ data: [] as any[] }),
    tels.length ? db.from('rg_contactos').select('telefone').in('telefone', tels) : Promise.resolve({ data: [] as any[] }),
  ])
  const jaEmail = new Set((pe.data ?? []).map((x: any) => String(x.email).toLowerCase()))
  const jaTel = new Set((pt.data ?? []).map((x: any) => x.telefone))
  const novos = lidos.filter(c => !(c.email && jaEmail.has(c.email)) && !(c.telefone && jaTel.has(c.telefone)))
  // Evita duplicados dentro do próprio ficheiro.
  const vistos = new Set<string>()
  const unicos = novos.filter(c => { const k = c.email || c.telefone || c.nome; if (vistos.has(k)) return false; vistos.add(k); return true })

  let inseridos = 0
  for (let i = 0; i < unicos.length; i += 200) {
    const lote = unicos.slice(i, i + 200).map(c => ({ ...c, motivo: 'importado', estado: 'novo', origem: 'google-contactos', mensagem: null }))
    const { error, data } = await db.from('rg_contactos').insert(lote).select('id')
    if (error) return NextResponse.json({ ok: false, erro: 'Erro ao gravar: ' + error.message }, { status: 500 })
    inseridos += data?.length ?? lote.length
  }
  return NextResponse.json({ ok: true, lidos: lidos.length, inseridos, repetidos: lidos.length - unicos.length })
}
