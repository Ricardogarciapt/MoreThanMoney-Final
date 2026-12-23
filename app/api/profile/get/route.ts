import { NextRequest, NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/lib/supabase-admin-client"
import { userIdDoPedido } from "@/lib/sessao-do-pedido"
import { verifyAdminAccess } from "@/lib/admin-api-helpers"

const supabaseAdmin = getSupabaseAdmin()

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    // Aceitar tanto 'userId' quanto 'id' como parâmetro
    const userId = searchParams.get('userId') || searchParams.get('id')

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 })
    }

    // O perfil inteiro (email, telefone, ids de pagamento…) só para o próprio ou para um admin.
    // Antes bastava saber o id para ler o perfil de qualquer pessoa (auditoria 23/12/2026).
    const sessao = await userIdDoPedido(request)
    if (!sessao) return NextResponse.json({ error: 'Sessão necessária' }, { status: 401 })
    if (sessao !== userId && !(await verifyAdminAccess()).isAdmin) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }


    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()

    if (error) {
      console.error('❌ [PROFILE API] Erro ao buscar perfil:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!profile) {
      console.warn('⚠️ [PROFILE API] Perfil não encontrado para:', userId)
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    return NextResponse.json({ profile })
  } catch (error: any) {
    console.error('❌ [PROFILE API] Erro inesperado:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}



