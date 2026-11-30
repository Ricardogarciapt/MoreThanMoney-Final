/** Guarda de `tarefasParaArrumar`. Correr: ./node_modules/.bin/tsx lib/backoffice-dia-arrumar.check.ts */
import { tarefasParaArrumar, type TarefaParaArrumar } from './backoffice-dia-arrumar'

let falhas = 0
function teste(nome: string, ok: boolean) {
  if (!ok) falhas++
  console.log(`${ok ? '✓' : '✗'} ${nome}`)
}
const t = (id: string, chave: string | null, negocio_id: string | null, prazo: string, estadoDoNegocio: string | null = 'lead'): TarefaParaArrumar => ({ id, chave, negocio_id, prazo, estadoDoNegocio })
const dia = '2026-11-30'
const r = tarefasParaArrumar([
  t('a1', 'dia:2026-11-28:A', 'A', '2026-11-28'),
  t('a2', 'dia:2026-11-29:A', 'A', '2026-11-29'),
  t('a3', 'dia:2026-11-30:A', 'A', '2026-11-30'),
  t('b1', 'dia:2026-11-20:B', 'B', '2026-11-20'),
  t('c1', null, 'C', '2026-11-01'),
  t('d1', null, 'D', '2026-11-01', 'ganho'),
  t('r1', 'radar:1', null, '2026-11-26'),
  t('r2', 'radar:2', null, '2026-11-28'),
  t('x1', null, null, '2026-10-01'),
], dia)

teste('do motor: fica só a mais recente do negócio', r.get('a1') === 'substituida' && r.get('a2') === 'substituida' && !r.has('a3'))
teste('única tarefa do motor num negócio fica, mesmo atrasada', !r.has('b1'))
teste('tarefa escrita à mão num negócio vivo fica', !r.has('c1'))
teste('negócio ganho: tarefa cancelada', r.get('d1') === 'negocio_fechado')
teste('radar com mais de 3 dias sai, o recente fica', r.get('r1') === 'radar_velho' && !r.has('r2'))
teste('tarefa à mão sem negócio fica', !r.has('x1'))

if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1) }
console.log('tudo certo')
