/**
 * Regras das fases do estudo = programa real «10K · 2 fases» (mtm_funded_programs.regras, 02/12/2026).
 */
import type { FaseDef } from './motor'

export const BASE = { perda_diaria_pct: 5, perda_maxima_pct: 10, dias_minimos: 5, consistencia_pct: 40 }
export const FASES_ESTUDO: FaseDef[] = [
  { fase: 1, nome: 'Fase 1', regras: { ...BASE, objetivo_pct: 8 } },
  { fase: 2, nome: 'Fase 2', regras: { ...BASE, objetivo_pct: 5 } },
  { fase: 3, nome: 'Patrocínio', regras: { perda_diaria_pct: 5, perda_maxima_pct: 10, consistencia_pct: 40 } },
]
