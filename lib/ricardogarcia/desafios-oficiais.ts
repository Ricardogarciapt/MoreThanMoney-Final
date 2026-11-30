// Desafios oficiais da Missão: de 30 dias, publicados no diário pela própria app (autor «Missão»).
// Ficam na mesma tabela dos desafios dos membros, por isso o check-in, o XP e a contagem funcionam igual.
import { db } from '@/lib/ricardogarcia/app'

const AUTOR_ID = '00000000-0000-4000-8000-00000000a001'

const OFICIAIS = [
  { id: '00000000-0000-4000-8000-00000000d001', titulo: '30 dias de corpo em movimento', descricao: 'Faz a missão de corpo todos os dias durante 30 dias. Não precisa de ser perfeita: precisa de acontecer. Um check-in por dia.' },
  { id: '00000000-0000-4000-8000-00000000d002', titulo: '30 dias de diário de campo', descricao: 'Escreve uma linha por dia sobre o que aprendeste ou sentiste. Relê ao fim de 30 dias e vais perceber o caminho que fizeste.' },
  { id: '00000000-0000-4000-8000-00000000d003', titulo: '30 dias sem ecrã na primeira hora', descricao: 'Os primeiros 60 minutos do dia são teus: água, movimento e silêncio antes do telemóvel. Um check-in por dia.' },
  { id: '00000000-0000-4000-8000-00000000d004', titulo: '30 dias de uma conversa nova por semana', descricao: 'Uma vez por semana, fala com alguém que ainda não conheces melhor. Um check-in por dia, quando tiveres feito a conversa da semana.' },
]

let semeado: Promise<void> | null = null

/** Cria (uma vez por instância) o autor «Missão» e os desafios oficiais. Idempotente. */
export function semearDesafiosOficiais() {
  return (semeado ||= (async () => {
    // Autor de sistema: conta bloqueada, sem login (não recebe sessões nem aparece como membro ativo).
    const { error: e1 } = await db().from('rg_app_membros').upsert({
      id: AUTOR_ID, nome: 'Missão', email: 'missao-sistema@morethanmoney.pt', pass_hash: '!sistema', estado: 'bloqueado',
    }, { onConflict: 'id', ignoreDuplicates: true })
    if (e1) throw e1
    const { error: e2 } = await db().from('rg_app_desafios_m').upsert(
      OFICIAIS.map(d => ({ id: d.id, autor_id: AUTOR_ID, titulo: d.titulo, descricao: d.descricao, dias: 30, publico: true, oculto: false })),
      { onConflict: 'id', ignoreDuplicates: true },
    )
    if (e2) throw e2
  })().catch(e => { semeado = null; console.error('[desafios-oficiais]', e) }))
}
