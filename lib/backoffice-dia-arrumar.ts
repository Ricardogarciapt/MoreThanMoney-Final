/**
 * ARRUMAR AS TAREFAS VELHAS (30/11/2026).
 *
 * O motor do dia cria uma tarefa por negócio por dia (`dia:<dia>:<negócio>`), e nunca fechava a de
 * ontem. Ao fim de três semanas havia 2.416 tarefas atrasadas para 179 negócios (≈10 por negócio) e
 * 29 feitas: uma lista que ninguém consegue usar. Esta regra corre antes do motor, todas as manhãs:
 *
 *  1. Tarefa do motor substituída — o mesmo negócio já tem uma tarefa do motor mais recente.
 *  2. Negócio fechado (ganho ou perdido) — não há nada a fazer num negócio que acabou.
 *  3. Interacção do radar com mais de 3 dias — a publicação já não está quente.
 *
 * CANCELAR, NUNCA APAGAR: a tarefa fica na base, com o estado `cancelada`. Tarefas escritas à mão
 * (sem chave do motor) só se cancelam pela regra 2: o que uma pessoa escreveu, a pessoa decide.
 *
 * Pura: decide que ids cancelar. Quem escreve é `arrumarTarefas`, no motor.
 */
export interface TarefaParaArrumar {
  id: string
  chave: string | null
  negocio_id: string | null
  prazo: string | null
  estadoDoNegocio: string | null
}

export type MotivoDeArrumar = 'substituida' | 'negocio_fechado' | 'radar_velho'

function menosDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

export function tarefasParaArrumar(tarefas: readonly TarefaParaArrumar[], dia: string): Map<string, MotivoDeArrumar> {
  const cancelar = new Map<string, MotivoDeArrumar>()

  // 2. Negócio fechado.
  for (const t of tarefas) {
    if (t.negocio_id && (t.estadoDoNegocio === 'ganho' || t.estadoDoNegocio === 'perdido')) cancelar.set(t.id, 'negocio_fechado')
  }

  // 1. Do motor, substituída por uma mais recente do mesmo negócio.
  const porNegocio = new Map<string, TarefaParaArrumar[]>()
  for (const t of tarefas) {
    if (!t.negocio_id || !t.chave?.startsWith('dia:') || cancelar.has(t.id)) continue
    const l = porNegocio.get(t.negocio_id) ?? []
    l.push(t)
    porNegocio.set(t.negocio_id, l)
  }
  for (const l of porNegocio.values()) {
    if (l.length < 2) continue
    l.sort((a, b) => String(b.prazo ?? b.chave).localeCompare(String(a.prazo ?? a.chave)))
    for (const t of l.slice(1)) cancelar.set(t.id, 'substituida')
  }

  // 3. Radar velho.
  const limite = menosDias(dia, 3)
  for (const t of tarefas) {
    if (t.chave?.startsWith('radar:') && t.prazo && t.prazo < limite && !cancelar.has(t.id)) cancelar.set(t.id, 'radar_velho')
  }

  return cancelar
}
