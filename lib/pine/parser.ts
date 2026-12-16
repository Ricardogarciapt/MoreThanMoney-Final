/**
 * MOTOR PINE MTM — o parser (tokens → árvore). Cobre Pine v5/v6: declarações com e sem tipo,
 * `var`/`varip`, tuplos, funções e métodos, `type` e `enum`, if/switch/for/for…in/while como
 * instrução e como expressão, argumentos com nome, genéricos (`array.new<float>`) e o operador
 * de histórico `x[n]`.
 */
import type { Expr, Param, Programa, Stmt } from "./ast"
import { ErroPine, tokenizar, type Token } from "./lexer"

const QUALIFICADORES = new Set(["series", "simple", "const", "input"])
const ATRIB = new Set([":=", "+=", "-=", "*=", "/=", "%="])

export function analisar(codigo: string): Programa {
  const p = new Parser(tokenizar(codigo))
  const corpo = p.programa()
  const versao = Number(codigo.match(/\/\/\s*@version\s*=\s*(\d+)/)?.[1] ?? 5)
  return { corpo, versao }
}

class Parser {
  private i = 0
  private ids = 1
  constructor(private toks: Token[]) {}

  private get t(): Token { return this.toks[this.i] }
  private olhar(n = 1): Token { return this.toks[Math.min(this.i + n, this.toks.length - 1)] }
  private e(tipo: Token["t"], v?: string, tok = this.t) { return tok.t === tipo && (v === undefined || tok.v === v) }
  private op(v: string, tok = this.t) { return this.e("op", v, tok) }
  private kw(v: string, tok = this.t) { return this.e("kw", v, tok) }
  private avancar(): Token { return this.toks[this.i++] }
  private esperar(tipo: Token["t"], v?: string): Token {
    if (!this.e(tipo, v)) throw new ErroPine(`esperava ${v ?? tipo}, encontrei «${this.t.v || this.t.t}»`, this.t.linha, this.t.col)
    return this.avancar()
  }
  private no<T extends object>(o: T, linha = this.t.linha): T & { id: number; linha: number } { return { ...o, id: this.ids++, linha } }

  programa(): Stmt[] {
    const out: Stmt[] = []
    while (!this.e("eof")) {
      if (this.e("newline")) { this.avancar(); continue }
      if (this.e("indent") || this.e("dedent")) { this.avancar(); continue }
      out.push(...this.instrucao())
    }
    return out
  }

  private bloco(): Stmt[] {
    this.esperar("newline")
    this.esperar("indent")
    const out: Stmt[] = []
    while (!this.e("dedent") && !this.e("eof")) {
      if (this.e("newline")) { this.avancar(); continue }
      out.push(...this.instrucao())
    }
    if (this.e("dedent")) this.avancar()
    return out
  }

  /** Corpo depois de `=>`: expressão na mesma linha ou bloco indentado. */
  private corpoSeta(): Stmt[] {
    if (this.e("newline")) return this.bloco()
    const linha = this.t.linha
    const s = this.instrucaoSimples()
    this.fim()
    return s.length ? s : [this.no({ k: "expr" as const, e: this.no({ k: "na" as const }) }, linha)]
  }

  private fim() {
    if (this.e("newline")) { this.avancar(); return }
    if (this.e("eof") || this.e("dedent")) return
    // Depois de um bloco (if/for… como expressão) o newline já foi consumido.
    if (this.toks[this.i - 1]?.t === "dedent") return
    throw new ErroPine(`fim de instrução inesperado («${this.t.v}»)`, this.t.linha, this.t.col)
  }

  private instrucao(): Stmt[] {
    const s = this.instrucaoSimples()
    // Várias instruções na mesma linha, separadas por vírgulas.
    while (this.op(",")) { this.avancar(); s.push(...this.instrucaoSimples()) }
    this.fim()
    return s
  }

  private instrucaoSimples(): Stmt[] {
    const linha = this.t.linha
    if (this.kw("import")) {
      this.avancar()
      let caminho = ""
      while (!this.e("newline") && !this.kw("as") && !(this.e("id", "as"))) caminho += this.avancar().v
      let alias = caminho.split("/")[1] ?? caminho
      if (this.e("id", "as")) { this.avancar(); alias = this.esperar("id").v }
      return [this.no({ k: "importar" as const, caminho, alias }, linha)]
    }
    if (this.kw("export")) { this.avancar(); return this.instrucaoSimples() }
    if (this.kw("break")) { this.avancar(); return [this.no({ k: "parar" as const }, linha)] }
    if (this.kw("continue")) { this.avancar(); return [this.no({ k: "continuar" as const }, linha)] }
    if (this.kw("type")) return [this.definirTipo()]
    if (this.kw("enum")) return [this.definirEnum()]
    if (this.kw("method")) { this.avancar(); return [this.funcao(true)] }
    if (this.e("id") && this.op("(", this.olhar()) && this.eDefinicaoFuncao()) return [this.funcao(false)]

    // [a, b] = expr
    if (this.op("[") && this.eTuploDecl()) {
      this.avancar()
      const nomes: string[] = []
      while (!this.op("]")) { nomes.push(this.esperar("id").v); if (this.op(",")) this.avancar() }
      this.avancar()
      this.esperar("op", "=")
      return [this.no({ k: "declTuplo" as const, nomes, valor: this.expressao() }, linha)]
    }

    // [var|varip] [qualificador] [tipo] nome = valor
    let modo: "" | "var" | "varip" = ""
    if (this.kw("var") || this.kw("varip")) modo = this.avancar().v as "var" | "varip"
    const decl = this.tentarDeclaracao(modo, linha)
    if (decl) return [decl]
    if (modo) throw new ErroPine("declaração inválida depois de var", linha)

    const alvo = this.expressao()
    if (this.e("op") && ATRIB.has(this.t.v)) {
      const op = this.avancar().v
      return [this.no({ k: "atrib" as const, alvo, op, valor: this.expressao() }, linha)]
    }
    return [this.no({ k: "expr" as const, e: alvo }, linha)]
  }

  private tentarDeclaracao(modo: "" | "var" | "varip", linha: number): Stmt | null {
    const ini = this.i
    while (this.e("id") && QUALIFICADORES.has(this.t.v) && this.e("id", undefined, this.olhar())) this.avancar()
    // nome = …
    if (this.e("id") && this.op("=", this.olhar())) {
      const nome = this.avancar().v
      this.avancar()
      return this.no({ k: "decl" as const, nome, modo, tipo: null, valor: this.expressao() }, linha)
    }
    // tipo nome = …
    const tipo = this.tentarTipo()
    if (tipo && this.e("id") && this.op("=", this.olhar())) {
      const nome = this.avancar().v
      this.avancar()
      return this.no({ k: "decl" as const, nome, modo, tipo, valor: this.expressao() }, linha)
    }
    this.i = ini
    return null
  }

  /** Lê um tipo (`float`, `array<float>`, `int[]`, `map<string, float>`, `lib.Tipo`) ou nada. */
  private tentarTipo(): string | null {
    const ini = this.i
    if (!this.e("id")) return null
    let tipo = this.avancar().v
    while (this.op(".") && this.e("id", undefined, this.olhar())) { this.avancar(); tipo += "." + this.avancar().v }
    if (this.op("<")) {
      const fim = this.fechoGenerico(this.i)
      if (fim < 0) { this.i = ini; return null }
      tipo += this.toks.slice(this.i, fim + 1).map((t) => t.v).join("")
      this.i = fim + 1
    }
    if (this.op("[") && this.op("]", this.olhar())) { this.avancar(); this.avancar(); tipo = `array<${tipo}>` }
    return tipo
  }

  /** Índice do `>` que fecha o `<` em `j`, se for um genérico (só ids, pontos, vírgulas e <>). */
  private fechoGenerico(j: number): number {
    let prof = 0
    for (let k = j; k < this.toks.length; k++) {
      const t = this.toks[k]
      if (this.op("<", t)) prof++
      else if (this.op(">", t)) { prof--; if (prof === 0) return k }
      else if (!(t.t === "id" || this.op(",", t) || this.op(".", t) || this.op("[", t) || this.op("]", t))) return -1
    }
    return -1
  }

  private eDefinicaoFuncao(): boolean {
    let prof = 0
    for (let k = this.i + 1; k < this.toks.length; k++) {
      const t = this.toks[k]
      if (t.t === "newline" || t.t === "eof") return false
      if (this.op("(", t)) prof++
      else if (this.op(")", t)) { prof--; if (prof === 0) return this.op("=>", this.toks[k + 1]) }
    }
    return false
  }

  private eTuploDecl(): boolean {
    for (let k = this.i + 1; k < this.toks.length; k++) {
      const t = this.toks[k]
      if (this.op("]", t)) return this.op("=", this.toks[k + 1])
      if (!(t.t === "id" || this.op(",", t))) return false
    }
    return false
  }

  private funcao(metodo: boolean): Stmt {
    const linha = this.t.linha
    const nome = this.esperar("id").v
    this.esperar("op", "(")
    const params: Param[] = []
    while (!this.op(")")) {
      const partes: string[] = []
      while (this.e("id") || this.op("<") || this.op(">") || this.op(".") || (this.op(",") && this.dentroDeGenerico(partes)) || this.op("[") || this.op("]")) {
        partes.push(this.avancar().v)
      }
      const nomeP = partes.pop()
      if (!nomeP) throw new ErroPine("parâmetro inválido", this.t.linha)
      const tipo = partes.filter((x) => !QUALIFICADORES.has(x)).join("") || null
      let defeito: Expr | null = null
      if (this.op("=")) { this.avancar(); defeito = this.expressao() }
      params.push({ nome: nomeP, tipo, defeito })
      if (this.op(",")) this.avancar()
    }
    this.avancar()
    this.esperar("op", "=>")
    const corpo = this.corpoSeta()
    // corpoSeta já consumiu o fim da linha: devolve-se um nó e a instrução não pede outro newline.
    this.i--
    if (!this.e("newline") && !this.e("dedent")) this.i++
    return this.no({ k: "func" as const, nome, params, corpo, metodo }, linha)
  }

  private dentroDeGenerico(partes: string[]): boolean {
    let prof = 0
    for (const p of partes) { if (p === "<") prof++; else if (p === ">") prof-- }
    return prof > 0
  }

  private definirTipo(): Stmt {
    const linha = this.t.linha
    this.avancar()
    const nome = this.esperar("id").v
    this.esperar("newline")
    this.esperar("indent")
    const campos: Array<{ nome: string; tipo: string; defeito: Expr | null }> = []
    while (!this.e("dedent") && !this.e("eof")) {
      if (this.e("newline")) { this.avancar(); continue }
      if (this.kw("varip")) this.avancar()
      const tipo = this.tentarTipo() ?? "float"
      const n = this.esperar("id").v
      let defeito: Expr | null = null
      if (this.op("=")) { this.avancar(); defeito = this.expressao() }
      campos.push({ nome: n, tipo, defeito })
      this.fim()
    }
    if (this.e("dedent")) this.avancar()
    this.i--
    return this.no({ k: "tipo" as const, nome, campos }, linha)
  }

  private definirEnum(): Stmt {
    const linha = this.t.linha
    this.avancar()
    const nome = this.esperar("id").v
    this.esperar("newline")
    this.esperar("indent")
    const valores: Array<{ nome: string; titulo: string | null }> = []
    while (!this.e("dedent") && !this.e("eof")) {
      if (this.e("newline")) { this.avancar(); continue }
      const n = this.esperar("id").v
      let titulo: string | null = null
      if (this.op("=")) { this.avancar(); titulo = this.esperar("str").v }
      valores.push({ nome: n, titulo })
      this.fim()
    }
    if (this.e("dedent")) this.avancar()
    this.i--
    return this.no({ k: "enum" as const, nome, valores }, linha)
  }

  // ── Expressões ──
  expressao(): Expr {
    if (this.kw("if")) return this.seExpr()
    if (this.kw("switch")) return this.escolhaExpr()
    if (this.kw("for")) return this.paraExpr()
    if (this.kw("while")) return this.enquantoExpr()
    return this.ternario()
  }

  private seExpr(): Expr {
    const linha = this.t.linha
    const ramos: Array<{ c: Expr | null; corpo: Stmt[] }> = []
    this.avancar()
    ramos.push({ c: this.ternario(), corpo: this.bloco() })
    while (this.kw("else")) {
      this.avancar()
      if (this.kw("if")) { this.avancar(); ramos.push({ c: this.ternario(), corpo: this.bloco() }) }
      else { ramos.push({ c: null, corpo: this.bloco() }); break }
    }
    return this.no({ k: "se" as const, ramos }, linha)
  }

  private escolhaExpr(): Expr {
    const linha = this.t.linha
    this.avancar()
    const alvo = this.e("newline") ? null : this.ternario()
    this.esperar("newline")
    this.esperar("indent")
    const casos: Array<{ c: Expr | null; corpo: Stmt[] }> = []
    while (!this.e("dedent") && !this.e("eof")) {
      if (this.e("newline")) { this.avancar(); continue }
      let c: Expr | null = null
      if (!this.op("=>")) c = this.ternario()
      this.esperar("op", "=>")
      casos.push({ c, corpo: this.corpoSeta() })
    }
    if (this.e("dedent")) this.avancar()
    return this.no({ k: "escolha" as const, alvo, casos }, linha)
  }

  private paraExpr(): Expr {
    const linha = this.t.linha
    this.avancar()
    if (this.op("[")) {
      this.avancar()
      const idx = this.esperar("id").v
      this.esperar("op", ",")
      const v = this.esperar("id").v
      this.esperar("op", "]")
      this.esperar("kw", "in")
      const col = this.ternario()
      return this.no({ k: "paraEm" as const, var: v, idx, col, corpo: this.bloco() }, linha)
    }
    const v = this.esperar("id").v
    if (this.kw("in")) {
      this.avancar()
      const col = this.ternario()
      return this.no({ k: "paraEm" as const, var: v, idx: null, col, corpo: this.bloco() }, linha)
    }
    this.esperar("op", "=")
    const de = this.ternario()
    this.esperar("kw", "to")
    const ate = this.ternario()
    let passo: Expr | null = null
    if (this.kw("by")) { this.avancar(); passo = this.ternario() }
    return this.no({ k: "para" as const, var: v, de, ate, passo, corpo: this.bloco() }, linha)
  }

  private enquantoExpr(): Expr {
    const linha = this.t.linha
    this.avancar()
    const c = this.ternario()
    return this.no({ k: "enquanto" as const, c, corpo: this.bloco() }, linha)
  }

  private ternario(): Expr {
    const c = this.ou()
    if (this.op("?")) {
      const linha = this.t.linha
      this.avancar()
      const a = this.expressao()
      this.esperar("op", ":")
      const b = this.expressao()
      return this.no({ k: "ter" as const, c, a, b }, linha)
    }
    return c
  }

  private binario(prox: () => Expr, ops: string[], kws = false): Expr {
    let a = prox()
    while ((kws ? this.e("kw") : this.e("op")) && ops.includes(this.t.v)) {
      const linha = this.t.linha
      const op = this.avancar().v
      a = this.no({ k: "bin" as const, op, a, b: prox() }, linha)
    }
    return a
  }
  private ou = (): Expr => this.binario(this.e_, ["or"], true)
  private e_ = (): Expr => this.binario(this.igual, ["and"], true)
  private igual = (): Expr => this.binario(this.relacao, ["==", "!="])
  private relacao = (): Expr => this.binario(this.soma, ["<", ">", "<=", ">="])
  private soma = (): Expr => this.binario(this.produto, ["+", "-"])
  private produto = (): Expr => this.binario(this.unario, ["*", "/", "%"])

  private unario = (): Expr => {
    const linha = this.t.linha
    if (this.kw("not")) { this.avancar(); return this.no({ k: "un" as const, op: "not", a: this.unario() }, linha) }
    if (this.op("-") || this.op("+")) { const op = this.avancar().v; return this.no({ k: "un" as const, op, a: this.unario() }, linha) }
    return this.posfixo()
  }

  private posfixo(): Expr {
    let e = this.primario()
    for (;;) {
      const linha = this.t.linha
      if (this.op(".") && (this.e("id", undefined, this.olhar()) || this.e("kw", undefined, this.olhar()))) {
        this.avancar()
        e = this.no({ k: "membro" as const, obj: e, nome: this.avancar().v }, linha)
        continue
      }
      if (this.op("<") && (e.k === "id" || e.k === "membro")) {
        const fim = this.fechoGenerico(this.i)
        if (fim > 0 && this.op("(", this.toks[fim + 1])) {
          const tipos = this.toks.slice(this.i + 1, fim).map((t) => t.v).join("").split(",")
          this.i = fim + 1
          e = this.chamada(e, linha, tipos)
          continue
        }
      }
      if (this.op("(")) { e = this.chamada(e, linha); continue }
      if (this.op("[")) {
        this.avancar()
        const i = this.expressao()
        this.esperar("op", "]")
        e = this.no({ k: "indice" as const, obj: e, i }, linha)
        continue
      }
      return e
    }
  }

  private chamada(fn: Expr, linha: number, tipos?: string[]): Expr {
    this.esperar("op", "(")
    const args: Expr[] = []
    const nomeados: Record<string, Expr> = {}
    while (!this.op(")")) {
      if (this.e("id") && this.op("=", this.olhar())) {
        const n = this.avancar().v
        this.avancar()
        nomeados[n] = this.expressao()
      } else args.push(this.expressao())
      if (this.op(",")) this.avancar()
      else if (!this.op(")")) throw new ErroPine(`esperava «,» ou «)», encontrei «${this.t.v || this.t.t}»`, this.t.linha, this.t.col)
    }
    this.avancar()
    return this.no({ k: "chamada" as const, fn, args, nomeados, tipos }, linha)
  }

  private primario(): Expr {
    const t = this.t
    const linha = t.linha
    switch (t.t) {
      case "num": this.avancar(); return this.no({ k: "num" as const, v: Number(t.v) }, linha)
      case "str": this.avancar(); return this.no({ k: "str" as const, v: t.v }, linha)
      case "cor": this.avancar(); return this.no({ k: "cor" as const, v: t.v }, linha)
      case "kw":
        if (t.v === "true" || t.v === "false") { this.avancar(); return this.no({ k: "bool" as const, v: t.v === "true" }, linha) }
        if (t.v === "if" || t.v === "switch" || t.v === "for" || t.v === "while") return this.expressao()
        // `type`/`method` usados como nome de campo/variável noutros contextos
        this.avancar()
        return this.no({ k: "id" as const, nome: t.v }, linha)
      case "id":
        this.avancar()
        if (t.v === "na") return this.no({ k: "na" as const }, linha)
        return this.no({ k: "id" as const, nome: t.v }, linha)
      case "op":
        if (t.v === "(") {
          this.avancar()
          const e = this.expressao()
          this.esperar("op", ")")
          return e
        }
        if (t.v === "[") {
          this.avancar()
          const itens: Expr[] = []
          while (!this.op("]")) { itens.push(this.expressao()); if (this.op(",")) this.avancar() }
          this.avancar()
          return this.no({ k: "tuplo" as const, itens }, linha)
        }
    }
    throw new ErroPine(`expressão inesperada «${t.v || t.t}»`, t.linha, t.col)
  }
}
