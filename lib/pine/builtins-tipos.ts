/** MOTOR PINE MTM — contrato das funções embutidas (sem dependências, para evitar ciclos). */
import type { Expr } from "./ast"
import type { Exec } from "./runtime"

export type Args = Record<string, unknown> & { __resto?: unknown[] }

export interface CtxPreguicoso {
  avaliar: (x: Expr) => unknown
  ex: Exec
  chave: string
  esc: unknown
  ctx: string
}

export interface Builtin {
  /** Nomes dos argumentos posicionais (ou função que escolhe a assinatura pelos argumentos). */
  params: string[] | ((pos: unknown[]) => string[])
  f: (a: Args, ex: Exec, chave: string, e: Expr) => unknown
  variadico?: boolean
  /** Recebe as expressões por avaliar (request.security, input.source). */
  preguicoso?: (e: Expr & { k: "chamada" }, c: CtxPreguicoso) => unknown
}

/** Histórico das chamadas de um local: um valor por vela em que a chamada correu (a mesma vela substitui). */
export class H {
  v: number[] = []
  b = -1
  put(bar: number, x: number): this {
    if (this.b === bar) this.v[this.v.length - 1] = x
    else { this.v.push(x); this.b = bar }
    return this
  }
  /** k = 0 → o valor desta chamada; k = 1 → o da chamada anterior… */
  at(k: number): number {
    const i = this.v.length - 1 - k
    return i >= 0 ? this.v[i] : NaN
  }
  get n() { return this.v.length }
  /** Valor anterior à vela `bar` (o último comprometido). */
  antes(bar: number): number { return this.b === bar ? this.at(1) : this.at(0) }
}

/** Estado com fotografia por vela: chamar duas vezes na mesma vela recalcula a partir do estado anterior. */
export class Snap<T extends object> {
  private b = -1
  private foto: T
  agora: T
  constructor(init: T) { this.agora = init; this.foto = { ...init } }
  /** Devolve o estado de trabalho para a vela `bar` (cópia do estado no fim da vela anterior). */
  em(bar: number): T {
    if (this.b !== bar) { this.foto = { ...this.agora }; this.b = bar }
    this.agora = { ...this.foto }
    return this.agora
  }
}
