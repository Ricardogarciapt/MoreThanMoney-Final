/**
 * MOTOR PINE MTM — num Web Worker, para o gráfico não prender enquanto o script corre (os scripts
 * grandes, como o MTM Quantum ou o SniperPro, levam ~1 s em 2000 velas num portátil).
 *
 * Protocolo: { id, codigo, opts } → { id, r } | { id, falha }. O resultado é só objetos simples.
 */
import { correrPine, eFalha, type FalhaPine } from './index'
import type { OpcoesPine, ResultadoPine } from './runtime'

export interface PedidoPine { id: number; codigo: string; opts: Omit<OpcoesPine, 'velasDe' | '_secundaria'> }
export type RespostaPine = { id: number; r: ResultadoPine } | { id: number; falha: FalhaPine }

const ctx = self as unknown as { onmessage: ((e: MessageEvent<PedidoPine>) => void) | null; postMessage: (m: RespostaPine) => void }

ctx.onmessage = (e) => {
  const { id, codigo, opts } = e.data
  const r = correrPine(codigo, opts)
  if (eFalha(r)) ctx.postMessage({ id, falha: r })
  else ctx.postMessage({ id, r: JSON.parse(JSON.stringify(r, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v))) })
}
