/**
 * MOTOR PINE MTM — o interpretador. Corre o script vela a vela, como o TradingView:
 *
 *  · cada variável tem uma SÉRIE (o valor no fim de cada vela) — `x[n]` lê-a; `var` guarda o valor
 *    de uma vela para a seguinte; sem `var`, a declaração volta a correr em cada vela;
 *  · o estado de cada chamada (ta.*, funções do utilizador, `var` dentro de funções) é por LOCAL DA
 *    CHAMADA (id do nó + cadeia de chamadas), como no Pine: duas `ta.ema(close, 9)` em sítios
 *    diferentes são duas médias diferentes;
 *  · `request.security` corre o script inteiro noutra temporalidade e junta o resultado com
 *    `lookahead_off` (o valor só aparece quando a vela maior fecha) ou `lookahead_on`.
 *
 * O resultado (plots, formas, cores, desenhos, tabelas, alertas e ordens de estratégia) é dado
 * neutro: quem desenha é o gráfico (lib/pine/desenhar.ts).
 */
import type { Expr, Programa, Stmt } from "./ast"
import { ErroPine } from "./lexer"
import { BUILTINS, constante, finalizar, variavelBuiltin } from "./builtins"
import type { Builtin } from "./builtins-tipos"
import { Caixa, Etiqueta, Linha, NA, PineArray, PineMap, PineObj, Preenchimento, Tabela, corHex, eCor, eNa, num, verdade, type PineEnum } from "./valores"

export interface VelaP { t: number; o: number; h: number; l: number; c: number; v?: number }

export interface OpcoesPine {
  velas: VelaP[]
  ticker: string
  mintick?: number
  /** Segundos da vela base (M15 = 900). */
  tfSeg: number
  /** Valores dos inputs por título (ou id) — o que o utilizador mudou na roda dentada. */
  inputs?: Record<string, unknown>
  /** Velas de outra temporalidade para request.security; por omissão agregam-se as da base. */
  velasDe?: (tf: string, tfSeg: number) => VelaP[] | null
  /** Fuso da bolsa (syminfo.timezone), como no TradingView: forex, metais e índices em America/New_York,
   *  cripto em Etc/UTC. É o de omissão de time(tf, sessão), hour(), timestamp()… Omissão: Etc/UTC. */
  fuso?: string
  /** Máximo de iterações em ciclos (protecção contra ciclos infinitos). */
  maxIteracoes?: number
  /** A última vela ainda está aberta (barstate.isrealtime / isconfirmed). */
  ultimaAberta?: boolean
  /** Interno: corrida secundária do request.security. */
  _secundaria?: { tf: string }
}

export interface InputDef { id: string; tipo: string; titulo: string; defeito: unknown; valor: unknown; opcoes?: unknown[]; grupo?: string; min?: number; max?: number; passo?: number }
export interface PlotSaida { id: string; tipo: "plot" | "shape" | "char" | "bgcolor" | "barcolor" | "candle" | "arrow"; titulo: string; valores: Array<number | null>; cores: Array<string | null>; opcoes: Record<string, unknown> }
export interface AlertaSaida { bar: number; t: number; mensagem: string; titulo?: string; tipo: "alert" | "alertcondition"; freq?: string }
export interface OrdemSaida { bar: number; t: number; accao: string; id: string; direcao?: string; qtd?: number; preco?: number; opcoes?: Record<string, unknown> }

export interface ResultadoPine {
  declaracao: { tipo: "indicator" | "strategy" | "library"; titulo: string; overlay: boolean; opcoes: Record<string, unknown> }
  inputs: InputDef[]
  plots: PlotSaida[]
  hlines: Array<{ preco: number; titulo: string; cor: string | null; estilo: string }>
  fills: Array<{ a: string; b: string; cor: string | null; cores?: Array<string | null> }>
  etiquetas: Etiqueta[]
  linhas: Linha[]
  caixas: Caixa[]
  tabelas: Tabela[]
  preenchimentos: Preenchimento[]
  alertas: AlertaSaida[]
  ordens: OrdemSaida[]
  erros: string[]
  logs: string[]
  ms: number
  velas: number
}

const VAZIO = Symbol("vazio")

class Slot {
  hist: unknown[] = []
  ult: unknown = NA
  ultBar = -1
  init = false
  constructor(public var_: boolean) {}
  set(bar: number, v: unknown) { this.hist[bar] = v; this.ult = v; this.ultBar = bar }
  get(bar: number): unknown {
    const v = this.hist[bar]
    if (v !== undefined) return v
    return this.var_ && this.ultBar < bar ? this.ult : NA
  }
  /** Valor no fim da vela `i` (var: o último conhecido até lá). */
  em(i: number): unknown {
    if (i < 0) return NA
    const v = this.hist[i]
    if (v !== undefined) return v
    if (!this.var_) return NA
    for (let k = Math.min(i, this.hist.length - 1); k >= 0; k--) if (this.hist[k] !== undefined) return this.hist[k]
    return NA
  }
}

class Escopo {
  vars = new Map<string, Slot>()
  constructor(public pai: Escopo | null) {}
  procurar(n: string): Slot | undefined { return this.vars.get(n) ?? this.pai?.procurar(n) }
}

class Parar { }
class Continuar { }
class Tuplo { constructor(public itens: unknown[]) {} }

export interface FuncUtil { nome: string; params: Array<{ nome: string; tipo: string | null; defeito: Expr | null }>; corpo: Stmt[]; metodo: boolean }

export class Exec {
  bar = 0
  readonly velas: VelaP[]
  readonly mintick: number
  private estado = new Map<string, Slot>()
  private ta = new Map<string, unknown>()
  private histExpr = new Map<string, Slot>()
  funcs = new Map<string, FuncUtil[]>()
  tipos = new Map<string, Array<{ nome: string; tipo: string; defeito: Expr | null }>>()
  enums = new Map<string, Map<string, PineEnum>>()
  private global = new Escopo(null)
  private secundarias = new Map<string, { velas: VelaP[]; capturas: Map<string, Slot> } | null>()
  /** Na corrida secundária: o que cada request.security pediu, vela a vela. */
  capturas = new Map<string, Slot>()
  iter = 0
  /** Corre no início de cada vela, antes do script (ordens da strategy). */
  ganchos: Array<() => void> = []
  out: ResultadoPine

  constructor(public prog: Programa, public opts: OpcoesPine) {
    this.velas = opts.velas
    this.mintick = opts.mintick ?? 0.01
    this.out = {
      declaracao: { tipo: "indicator", titulo: "", overlay: false, opcoes: {} },
      inputs: [], plots: [], hlines: [], fills: [], etiquetas: [], linhas: [], caixas: [], tabelas: [], preenchimentos: [],
      alertas: [], ordens: [], erros: [], logs: [], ms: 0, velas: opts.velas.length,
    }
    for (const s of prog.corpo) {
      if (s.k === "func") {
        const lista = this.funcs.get(s.nome) ?? []
        lista.push({ nome: s.nome, params: s.params, corpo: s.corpo, metodo: s.metodo })
        this.funcs.set(s.nome, lista)
      } else if (s.k === "tipo") this.tipos.set(s.nome, s.campos)
      else if (s.k === "enum") {
        const m = new Map<string, PineEnum>()
        for (const v of s.valores) m.set(v.nome, { enumv: true, tipo: s.nome, nome: v.nome, titulo: v.titulo ?? v.nome })
        this.enums.set(s.nome, m)
      } else if (s.k === "importar") throw new ErroPine(`bibliotecas importadas (${s.caminho}) ainda não são suportadas`, s.linha)
    }
  }

  correr(): ResultadoPine {
    const ini = typeof performance !== "undefined" ? performance.now() : Date.now()
    for (this.bar = 0; this.bar < this.velas.length; this.bar++) {
      this.global = new Escopo(null)
      this.iter = 0
      for (const g of this.ganchos) g()
      this.executarBloco(this.prog.corpo, this.global, "")
    }
    finalizar(this)
    this.out.ms = (typeof performance !== "undefined" ? performance.now() : Date.now()) - ini
    return this.out
  }

  // ── Estado por local de chamada ──
  estadoTa<T>(chave: string, criar: () => T): T {
    let s = this.ta.get(chave) as T | undefined
    if (s === undefined) { s = criar(); this.ta.set(chave, s) }
    return s
  }

  /** Série de valores de uma chamada (um por vela; a mesma vela substitui). */
  serie(chave: string, v: unknown): Slot {
    let s = this.histExpr.get(chave)
    if (!s) { s = new Slot(false); this.histExpr.set(chave, s) }
    s.set(this.bar, v)
    return s
  }

  // ── Instruções ──
  executarBloco(corpo: Stmt[], esc: Escopo, ctx: string): unknown {
    let ultimo: unknown = NA
    for (const s of corpo) ultimo = this.instrucao(s, esc, ctx)
    return ultimo
  }

  private slotDecl(s: Stmt & { id: number }, ctx: string, var_: boolean): Slot {
    const k = `${ctx}#${s.id}`
    let slot = this.estado.get(k)
    if (!slot) { slot = new Slot(var_); this.estado.set(k, slot) }
    return slot
  }

  private instrucao(s: Stmt, esc: Escopo, ctx: string): unknown {
    switch (s.k) {
      case "decl": {
        const slot = this.slotDecl(s, ctx, s.modo !== "")
        let v: unknown
        if (s.modo) {
          if (!slot.init) { v = this.converter(this.avaliar(s.valor, esc, ctx), s.tipo); slot.init = true }
          else v = slot.ult
        } else v = this.converter(this.avaliar(s.valor, esc, ctx), s.tipo)
        slot.set(this.bar, v)
        esc.vars.set(s.nome, slot)
        return v
      }
      case "declTuplo": {
        const v = this.avaliar(s.valor, esc, ctx)
        const itens = v instanceof Tuplo ? v.itens : Array.isArray(v) ? v : [v]
        s.nomes.forEach((n, i) => {
          const k = `${ctx}#${s.id}.${i}`
          let slot = this.estado.get(k)
          if (!slot) { slot = new Slot(false); this.estado.set(k, slot) }
          slot.set(this.bar, itens[i] ?? NA)
          if (n !== "_") esc.vars.set(n, slot)
        })
        return v
      }
      case "atrib": {
        const v = this.avaliar(s.valor, esc, ctx)
        if (s.alvo.k === "id") {
          const slot = esc.procurar(s.alvo.nome)
          if (!slot) throw new ErroPine(`variável «${s.alvo.nome}» não declarada (usa = para declarar)`, s.linha)
          const novo = s.op === ":=" ? v : this.binario(s.op[0], slot.get(this.bar), v)
          slot.set(this.bar, novo)
          return novo
        }
        if (s.alvo.k === "membro") {
          const o = this.avaliar(s.alvo.obj, esc, ctx)
          if (!(o instanceof PineObj)) throw new ErroPine("só se atribui a campos de objectos", s.linha)
          const novo = s.op === ":=" ? v : this.binario(s.op[0], o.campos[s.alvo.nome], v)
          o.campos[s.alvo.nome] = novo
          return novo
        }
        throw new ErroPine("atribuição inválida", s.linha)
      }
      case "expr": return this.avaliar(s.e, esc, ctx)
      case "parar": throw new Parar()
      case "continuar": throw new Continuar()
      default: return NA
    }
  }

  private converter(v: unknown, tipo: string | null): unknown {
    if (!tipo) return v
    if (tipo === "int" && typeof v === "number" && Number.isFinite(v)) return Math.trunc(v)
    if (tipo === "float" && typeof v === "boolean") return v ? 1 : 0
    if ((tipo === "float" || tipo === "int") && v === null) return NaN
    return v
  }

  // ── Expressões ──
  avaliar(e: Expr, esc: Escopo, ctx: string): unknown {
    switch (e.k) {
      case "num": return e.v
      case "str": return e.v
      case "bool": return e.v
      case "na": return NA
      case "cor": return corHex(e.v)
      case "id": {
        const slot = esc.procurar(e.nome)
        if (slot) return slot.get(this.bar)
        const b = variavelBuiltin(e.nome, this, 0)
        if (b !== undefined) return b
        if (this.funcs.has(e.nome) || BUILTINS[e.nome]) return { funcRef: e.nome }
        throw new ErroPine(`«${e.nome}» não está definido`, e.linha)
      }
      case "membro": {
        const caminho = this.caminho(e, esc)
        if (caminho) {
          const c = constante(caminho, this, 0)
          if (c !== undefined) return c
          // Enum: MeuEnum.valor
          const [raiz, nome] = [caminho.slice(0, caminho.lastIndexOf(".")), caminho.slice(caminho.lastIndexOf(".") + 1)]
          const en = this.enums.get(raiz)?.get(nome)
          if (en) return en
          throw new ErroPine(`«${caminho}» não existe`, e.linha)
        }
        const o = this.avaliar(e.obj, esc, ctx)
        if (o instanceof PineObj) return o.campos[e.nome] ?? NA
        // Uma variável do utilizador com o nome de um espaço (ex.: `var string position`) não
        // esconde as constantes dele: position.top_right continua a ser a constante.
        const est = caminhoEstatico(e)
        if (est) { const c = constante(est, this, 0); if (c !== undefined) return c }
        if (eNa(o)) return NA
        throw new ErroPine(`campo «${e.nome}» inválido`, e.linha)
      }
      case "indice": {
        const n = Math.trunc(num(this.avaliar(e.i, esc, ctx)))
        if (!Number.isFinite(n) || n < 0) return NA
        const i = this.bar - n
        if (e.obj.k === "id") {
          const slot = esc.procurar(e.obj.nome)
          if (slot) return slot.em(i)
          const b = variavelBuiltin(e.obj.nome, this, n)
          if (b !== undefined) return b
        }
        if (e.obj.k === "membro") {
          const caminho = this.caminho(e.obj, esc)
          if (caminho) { const c = constante(caminho, this, n); if (c !== undefined) return c }
        }
        const v = this.avaliar(e.obj, esc, ctx)
        const s = this.serie(`${ctx}@${e.id}`, v)
        return s.em(i)
      }
      case "bin": {
        if (e.op === "and") return verdade(this.avaliar(e.a, esc, ctx)) && verdade(this.avaliar(e.b, esc, ctx))
        if (e.op === "or") return verdade(this.avaliar(e.a, esc, ctx)) || verdade(this.avaliar(e.b, esc, ctx))
        return this.binario(e.op, this.avaliar(e.a, esc, ctx), this.avaliar(e.b, esc, ctx))
      }
      case "un": {
        const a = this.avaliar(e.a, esc, ctx)
        if (e.op === "not") return !verdade(a)
        if (e.op === "-") return -num(a)
        return num(a)
      }
      case "ter": return verdade(this.avaliar(e.c, esc, ctx)) ? this.avaliar(e.a, esc, ctx) : this.avaliar(e.b, esc, ctx)
      case "tuplo": return new Tuplo(e.itens.map((x) => this.avaliar(x, esc, ctx)))
      case "se": {
        for (const r of e.ramos) {
          if (r.c === null || verdade(this.avaliar(r.c, esc, ctx))) return this.executarBloco(r.corpo, new Escopo(esc), ctx)
        }
        return NA
      }
      case "escolha": {
        const alvo = e.alvo ? this.avaliar(e.alvo, esc, ctx) : undefined
        for (const c of e.casos) {
          if (c.c === null) return this.executarBloco(c.corpo, new Escopo(esc), ctx)
          const v = this.avaliar(c.c, esc, ctx)
          if (e.alvo ? this.igual(alvo, v) : verdade(v)) return this.executarBloco(c.corpo, new Escopo(esc), ctx)
        }
        return NA
      }
      case "para": {
        const de = num(this.avaliar(e.de, esc, ctx)), ate = num(this.avaliar(e.ate, esc, ctx))
        if (!Number.isFinite(de) || !Number.isFinite(ate)) return NA
        let passo = e.passo ? Math.abs(num(this.avaliar(e.passo, esc, ctx))) : 1
        if (!passo) passo = 1
        const sobe = ate >= de
        const local = new Escopo(esc)
        const sv = new Slot(false)
        local.vars.set(e.var, sv)
        let ultimo: unknown = NA
        for (let i = de; sobe ? i <= ate : i >= ate; i += sobe ? passo : -passo) {
          this.contar(e.linha)
          sv.set(this.bar, i)
          try { ultimo = this.executarBloco(e.corpo, new Escopo(local), ctx) }
          catch (x) { if (x instanceof Parar) break; if (x instanceof Continuar) continue; throw x }
        }
        return ultimo
      }
      case "paraEm": {
        const col = this.avaliar(e.col, esc, ctx)
        const itens: Array<[unknown, unknown]> = col instanceof PineArray ? col.itens.map((v, i) => [i, v])
          : col instanceof PineMap ? Array.from(col.m.entries()) : []
        const local = new Escopo(esc)
        const sv = new Slot(false), si = new Slot(false)
        local.vars.set(e.var, sv)
        if (e.idx) local.vars.set(e.idx, si)
        let ultimo: unknown = NA
        for (const [k, v] of itens) {
          this.contar(e.linha)
          sv.set(this.bar, v); si.set(this.bar, k)
          try { ultimo = this.executarBloco(e.corpo, new Escopo(local), ctx) }
          catch (x) { if (x instanceof Parar) break; if (x instanceof Continuar) continue; throw x }
        }
        return ultimo
      }
      case "enquanto": {
        let ultimo: unknown = NA
        while (verdade(this.avaliar(e.c, esc, ctx))) {
          this.contar(e.linha)
          try { ultimo = this.executarBloco(e.corpo, new Escopo(esc), ctx) }
          catch (x) { if (x instanceof Parar) break; if (x instanceof Continuar) continue; throw x }
        }
        return ultimo
      }
      case "chamada": return this.chamar(e, esc, ctx)
    }
  }

  private contar(linha: number) {
    if (++this.iter > (this.opts.maxIteracoes ?? 2_000_000)) throw new ErroPine("ciclo demasiado longo (limite de iterações por vela)", linha)
  }

  /** «ta.ema», «color.red», «label.style_label_up» — se a raiz não for uma variável. */
  private caminho(e: Expr, esc: Escopo): string | null {
    if (e.k === "id") return esc.procurar(e.nome) ? null : e.nome
    if (e.k === "membro") { const r = this.caminho(e.obj, esc); return r ? `${r}.${e.nome}` : null }
    return null
  }

  igual(a: unknown, b: unknown): boolean {
    if (this.prog.versao >= 6) {
      // v6: um bool nunca é na — na de um lado de uma comparação com bool vale false
      if (typeof a === "boolean" && eNa(b)) b = false
      if (typeof b === "boolean" && eNa(a)) a = false
    } else if (typeof a === "boolean" || typeof b === "boolean") {
      // v5: comparar com na dá na (falso)
      if (eNa(a) || eNa(b)) return false
    }
    if (typeof a === "number" || typeof b === "number") {
      const x = num(a), y = num(b)
      return !Number.isNaN(x) && !Number.isNaN(y) && x === y
    }
    if (eCor(a) && eCor(b)) return a.r === b.r && a.g === b.g && a.b === b.b && a.t === b.t
    if (a && b && typeof a === "object" && (a as PineEnum).enumv && (b as PineEnum).enumv) return (a as PineEnum).tipo === (b as PineEnum).tipo && (a as PineEnum).nome === (b as PineEnum).nome
    return a === b
  }

  binario(op: string, a: unknown, b: unknown): unknown {
    switch (op) {
      case "+":
        if (typeof a === "string" || typeof b === "string") {
          if (eNa(a) || eNa(b)) return NA
          return String(a) + String(b)
        }
        return num(a) + num(b)
      case "-": return num(a) - num(b)
      case "*": return num(a) * num(b)
      case "/": { const d = num(b); return d === 0 ? NaN : num(a) / d }
      case "%": { const d = num(b); return d === 0 ? NaN : num(a) % d }
      case "==": return this.igual(a, b)
      case "!=": {
        if (typeof a === "boolean" || typeof b === "boolean") {
          if (this.prog.versao < 6 && (eNa(a) || eNa(b))) return false
          return !this.igual(a, b)
        }
        if (typeof a === "number" || typeof b === "number") { const x = num(a), y = num(b); return !Number.isNaN(x) && !Number.isNaN(y) && x !== y }
        return !this.igual(a, b)
      }
      case "<": return num(a) < num(b)
      case ">": return num(a) > num(b)
      case "<=": return num(a) <= num(b)
      case ">=": return num(a) >= num(b)
    }
    throw new Error(`operador ${op}`)
  }

  // ── Chamadas ──
  private chamar(e: Expr & { k: "chamada" }, esc: Escopo, ctx: string): unknown {
    const chave = `${ctx}>${e.id}`
    if (e.fn.k === "na") return this.chamarBuiltin("na", e, esc, ctx, chave, undefined)
    // Função do utilizador por nome
    if (e.fn.k === "id" && !esc.procurar(e.fn.nome)) {
      const nome = e.fn.nome
      const util = this.funcs.get(nome)?.find((f) => !f.metodo)
      if (util) return this.chamarUtil(util, this.argumentos(e, esc, ctx), e, chave)
      return this.chamarBuiltin(nome, e, esc, ctx, chave, undefined)
    }
    if (e.fn.k === "membro") {
      const caminho = this.caminho(e.fn, esc)
      // Tipo.new(...) / Tipo.copy(obj)
      if (caminho) {
        const raiz = caminho.slice(0, caminho.lastIndexOf("."))
        const nome = e.fn.nome
        if (this.tipos.has(raiz)) {
          if (nome === "new") return this.novoObjecto(raiz, e, esc, ctx)
          if (nome === "copy") { const o = this.avaliar(e.args[0], esc, ctx); return o instanceof PineObj ? new PineObj(o.tipo, { ...o.campos }) : NA }
        }
        if (BUILTINS[caminho]) return this.chamarBuiltin(caminho, e, esc, ctx, chave, undefined)
        // método do utilizador chamado como Namespace? não existe — cai para valor
        if (!esc.procurar(raiz.split(".")[0])) throw new ErroPine(`função «${caminho}» não suportada`, e.linha)
      }
      // Método sobre um valor: arr.push(x), lbl.set_text(…), obj.metodo(…)
      const alvo = this.avaliar(e.fn.obj, esc, ctx)
      const nome = e.fn.nome
      const util = this.funcs.get(nome)?.find((f) => f.metodo)
      if (util) {
        const a = this.argumentos(e, esc, ctx)
        return this.chamarUtil(util, { pos: [alvo, ...a.pos], nom: a.nom }, e, chave)
      }
      if (alvo instanceof PineObj && nome === "copy") return new PineObj(alvo.tipo, { ...alvo.campos })
      const ns = alvo instanceof PineArray ? "array" : alvo instanceof PineMap ? "map" : alvo instanceof Etiqueta ? "label"
        : alvo instanceof Linha ? "line" : alvo instanceof Caixa ? "box" : alvo instanceof Tabela ? "table"
        : alvo instanceof Preenchimento ? "linefill" : null
      if (ns && BUILTINS[`${ns}.${nome}`]) return this.chamarBuiltin(`${ns}.${nome}`, e, esc, ctx, chave, alvo)
      if (eNa(alvo)) return NA
      throw new ErroPine(`método «${nome}» não suportado`, e.linha)
    }
    throw new ErroPine("chamada inválida", e.linha)
  }

  private argumentos(e: Expr & { k: "chamada" }, esc: Escopo, ctx: string) {
    const pos = e.args.map((a) => this.avaliar(a, esc, ctx))
    const nom: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(e.nomeados)) nom[k] = this.avaliar(v, esc, ctx)
    return { pos, nom }
  }

  private chamarUtil(f: FuncUtil, a: { pos: unknown[]; nom: Record<string, unknown> }, e: Expr, chave: string): unknown {
    const esc = new Escopo(this.global)
    f.params.forEach((p, i) => {
      let v = i < a.pos.length ? a.pos[i] : p.nome in a.nom ? a.nom[p.nome] : undefined
      if (v === undefined) v = p.defeito ? this.avaliar(p.defeito, this.global, chave) : NA
      const s = this.estado.get(`${chave}$${p.nome}`) ?? new Slot(false)
      this.estado.set(`${chave}$${p.nome}`, s)
      s.set(this.bar, v)
      esc.vars.set(p.nome, s)
    })
    if (chave.split(">").length > 64) throw new ErroPine("recursão demasiado funda", e.linha)
    return this.executarBloco(f.corpo, esc, chave)
  }

  private novoObjecto(tipo: string, e: Expr & { k: "chamada" }, esc: Escopo, ctx: string): PineObj {
    const campos = this.tipos.get(tipo)!
    const a = this.argumentos(e, esc, ctx)
    const o: Record<string, unknown> = {}
    campos.forEach((c, i) => {
      let v = i < a.pos.length ? a.pos[i] : c.nome in a.nom ? a.nom[c.nome] : undefined
      if (v === undefined) v = c.defeito ? this.avaliar(c.defeito, this.global, ctx) : (c.tipo === "float" || c.tipo === "int" ? NaN : NA)
      o[c.nome] = v
    })
    return new PineObj(tipo, o)
  }

  private chamarBuiltin(nome: string, e: Expr & { k: "chamada" }, esc: Escopo, ctx: string, chave: string, alvo: unknown): unknown {
    const b: Builtin | undefined = BUILTINS[nome]
    if (!b) throw new ErroPine(`função «${nome}» não suportada pelo motor MTM`, e.linha)
    if (b.preguicoso) return b.preguicoso(e, { avaliar: (x: Expr) => this.avaliar(x, esc, ctx), ex: this, chave, esc, ctx })
    const pos = e.args.map((a) => this.avaliar(a, esc, ctx))
    if (alvo !== undefined) pos.unshift(alvo)
    const a: Record<string, unknown> & { __resto?: unknown[] } = {}
    const params = typeof b.params === "function" ? b.params(pos) : b.params
    params.forEach((p, i) => { if (i < pos.length) a[p] = pos[i] })
    for (const [k, v] of Object.entries(e.nomeados)) a[k] = this.avaliar(v, esc, ctx)
    if (b.variadico) a.__resto = pos.slice(params.length)
    try { return b.f(a, this, chave, e) }
    catch (x) {
      if (x instanceof ErroPine) throw x
      throw new ErroPine(`${nome}: ${(x as Error).message}`, e.linha)
    }
  }

  // ── request.security ──
  /** Corre (uma vez por temporalidade) o script inteiro nas velas `tf` e devolve as capturas. */
  secundaria(tf: string, tfSeg: number): { velas: VelaP[]; capturas: Map<string, Slot> } | null {
    if (this.secundarias.has(tf)) return this.secundarias.get(tf)!
    let velas = this.opts.velasDe?.(tf, tfSeg) ?? null
    if (!velas) velas = agregar(this.velas, tfSeg)
    if (!velas.length) { this.secundarias.set(tf, null); return null }
    const sub = new Exec(this.prog, { ...this.opts, velas, tfSeg, _secundaria: { tf } })
    try { sub.correr() } catch (e) { this.out.erros.push(`request.security(${tf}): ${(e as Error).message}`); this.secundarias.set(tf, null); return null }
    const r = { velas, capturas: sub.capturas }
    this.secundarias.set(tf, r)
    return r
  }

  registarCaptura(chave: string, v: unknown) {
    let s = this.capturas.get(chave)
    if (!s) { s = new Slot(false); this.capturas.set(chave, s) }
    s.set(this.bar, v)
  }

  /** Para os builtins: guardar/ler uma série arbitrária por chave. */
  historico(chave: string): Slot | undefined { return this.histExpr.get(chave) }
  get escopoGlobal() { return this.global }
  emTuplo(itens: unknown[]) { return new Tuplo(itens) }
  eTuplo(v: unknown): v is Tuplo { return v instanceof Tuplo }
  get VAZIO() { return VAZIO }
}

function caminhoEstatico(e: Expr): string | null {
  if (e.k === "id") return e.nome
  if (e.k === "membro") { const r = caminhoEstatico(e.obj); return r ? `${r}.${e.nome}` : null }
  return null
}

/** Agrega velas da base numa temporalidade maior (alinhada à época UTC; D1 à meia-noite UTC). */
export function agregar(velas: VelaP[], tfSeg: number): VelaP[] {
  const out: VelaP[] = []
  let atual: VelaP | null = null
  for (const v of velas) {
    const ini = tfSeg >= 604800 ? inicioSemana(v.t) : Math.floor(v.t / tfSeg) * tfSeg
    if (!atual || atual.t !== ini) {
      if (atual) out.push(atual)
      atual = { t: ini, o: v.o, h: v.h, l: v.l, c: v.c, v: v.v ?? 0 }
    } else {
      atual.h = Math.max(atual.h, v.h); atual.l = Math.min(atual.l, v.l); atual.c = v.c; atual.v = (atual.v ?? 0) + (v.v ?? 0)
    }
  }
  if (atual) out.push(atual)
  return out
}

function inicioSemana(t: number): number {
  const d = new Date(t * 1000)
  const dia = (d.getUTCDay() + 6) % 7
  return Math.floor(t / 86400) * 86400 - dia * 86400
}

export { Slot, Escopo, Tuplo }
