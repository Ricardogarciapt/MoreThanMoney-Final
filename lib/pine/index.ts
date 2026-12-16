/** MOTOR PINE MTM — ponto de entrada: analisa e corre um script Pine sobre velas. */
import { analisar } from "./parser"
import { ErroPine } from "./lexer"
import { Exec, type OpcoesPine, type ResultadoPine } from "./runtime"

export type { OpcoesPine, ResultadoPine, VelaP, PlotSaida, AlertaSaida, OrdemSaida, InputDef } from "./runtime"

export interface FalhaPine { erro: string; linha?: number; col?: number; bar?: number }

export function correrPine(codigo: string, opts: OpcoesPine): ResultadoPine | FalhaPine {
  let prog
  try { prog = analisar(codigo) }
  catch (e) { return falha(e) }
  const ex = new Exec(prog, opts)
  try { return ex.correr() }
  catch (e) { return { ...falha(e), bar: ex.bar } }
}

function falha(e: unknown): FalhaPine {
  if (e instanceof ErroPine) return { erro: e.message, linha: e.linha, col: e.col }
  return { erro: (e as Error)?.message ?? String(e) }
}

export const eFalha = (r: ResultadoPine | FalhaPine): r is FalhaPine => "erro" in r
