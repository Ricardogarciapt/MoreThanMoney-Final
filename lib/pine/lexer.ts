/**
 * MOTOR PINE MTM — o lexer.
 *
 * Pine é por linhas e por indentação (blocos de 4 espaços ou um tab). Uma linha continua a anterior
 * quando: há parênteses/colchetes por fechar; a anterior acaba num operador ou vírgula; ou a
 * indentação não é múltipla de 4 (a regra do TradingView para quebrar linhas). O lexer emite
 * NEWLINE, INDENT e DEDENT, como o Python, e o parser não precisa de saber de espaços.
 */

export type TipoToken =
  | "num" | "str" | "cor" | "id" | "op" | "kw"
  | "newline" | "indent" | "dedent" | "eof"

export interface Token { t: TipoToken; v: string; linha: number; col: number }

export class ErroPine extends Error {
  constructor(msg: string, public linha: number, public col = 0) { super(`Linha ${linha}: ${msg}`) }
}

const KEYWORDS = new Set([
  "var", "varip", "if", "else", "for", "to", "by", "in", "while", "switch", "break", "continue",
  "import", "export", "method", "type", "enum", "true", "false", "and", "or", "not",
])

// Do mais comprido para o mais curto.
const OPS = [":=", "+=", "-=", "*=", "/=", "%=", "==", "!=", "<=", ">=", "=>",
  "+", "-", "*", "/", "%", "<", ">", "=", "?", ":", ",", ".", "(", ")", "[", "]"]

const TERMINA_CONTINUA = new Set(["+", "-", "*", "/", "%", "<", ">", "<=", ">=", "==", "!=", "and", "or", "not", "?", ":", ",", "=", ":=", "+=", "-=", "*=", "/=", "%=", "("])

interface Linha { indent: number; tokens: Token[]; numero: number }

function largura(prefixo: string): number {
  let n = 0
  for (const c of prefixo) n += c === "\t" ? 4 : 1
  return n
}

/** Os tokens de uma linha física (sem os da indentação). */
function tokensDaLinha(texto: string, numero: number, inicio: number): Token[] {
  const out: Token[] = []
  let i = inicio
  while (i < texto.length) {
    const c = texto[i]
    if (c === " " || c === "\t" || c === "\r") { i++; continue }
    if (c === "/" && texto[i + 1] === "/") break
    const col = i + 1
    // Número: 12, 1.5, .5, 1e-3
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(texto[i + 1] ?? ""))) {
      const m = texto.slice(i).match(/^(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)/)!
      out.push({ t: "num", v: m[0], linha: numero, col })
      i += m[0].length
      continue
    }
    if (c === '"' || c === "'") {
      let j = i + 1, s = ""
      while (j < texto.length && texto[j] !== c) {
        if (texto[j] === "\\" && j + 1 < texto.length) {
          const e = texto[j + 1]
          s += e === "n" ? "\n" : e === "t" ? "\t" : e
          j += 2
          continue
        }
        s += texto[j++]
      }
      if (j >= texto.length) throw new ErroPine("texto entre aspas sem fecho", numero, col)
      out.push({ t: "str", v: s, linha: numero, col })
      i = j + 1
      continue
    }
    if (c === "#") {
      const m = texto.slice(i).match(/^#([0-9a-fA-F]{8}|[0-9a-fA-F]{6})\b/)
      if (!m) throw new ErroPine("cor inválida (usa #RRGGBB ou #RRGGBBAA)", numero, col)
      out.push({ t: "cor", v: m[0], linha: numero, col })
      i += m[0].length
      continue
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = texto.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/)!
      out.push({ t: KEYWORDS.has(m[0]) ? "kw" : "id", v: m[0], linha: numero, col })
      i += m[0].length
      continue
    }
    const op = OPS.find((o) => texto.startsWith(o, i))
    if (!op) throw new ErroPine(`carácter inesperado «${c}»`, numero, col)
    out.push({ t: "op", v: op, linha: numero, col })
    i += op.length
  }
  return out
}

export function tokenizar(codigo: string): Token[] {
  const fisicas = codigo.replace(/\r\n?/g, "\n").split("\n")
  // 1) Juntar linhas físicas em lógicas (continuações).
  const logicas: Linha[] = []
  let profundidade = 0
  for (let n = 0; n < fisicas.length; n++) {
    const texto = fisicas[n]
    const pre = texto.match(/^[ \t]*/)![0]
    const resto = texto.slice(pre.length)
    if (resto === "" || resto.startsWith("//")) continue
    const toks = tokensDaLinha(texto, n + 1, pre.length)
    if (!toks.length) continue
    const ind = largura(pre)
    const ant = logicas[logicas.length - 1]
    const ultimo = ant?.tokens[ant.tokens.length - 1]
    const continua = ant && (
      profundidade > 0
      || (ultimo && (ultimo.t === "op" || ultimo.t === "kw") && TERMINA_CONTINUA.has(ultimo.v))
      || (ind % 4 !== 0 && ind > ant.indent)
    )
    if (continua) ant.tokens.push(...toks)
    else logicas.push({ indent: ind, tokens: toks, numero: n + 1 })
    for (const t of toks) {
      if (t.t !== "op") continue
      if (t.v === "(" || t.v === "[") profundidade++
      else if (t.v === ")" || t.v === "]") profundidade = Math.max(0, profundidade - 1)
    }
  }
  // 2) INDENT/DEDENT.
  const out: Token[] = []
  const pilha = [0]
  for (const l of logicas) {
    const ind = l.indent
    if (ind > pilha[pilha.length - 1]) { pilha.push(ind); out.push({ t: "indent", v: "", linha: l.numero, col: 1 }) }
    else {
      while (ind < pilha[pilha.length - 1]) { pilha.pop(); out.push({ t: "dedent", v: "", linha: l.numero, col: 1 }) }
      if (ind !== pilha[pilha.length - 1]) throw new ErroPine("indentação inconsistente", l.numero)
    }
    out.push(...l.tokens)
    out.push({ t: "newline", v: "", linha: l.numero, col: 1 })
  }
  while (pilha.length > 1) { pilha.pop(); out.push({ t: "dedent", v: "", linha: fisicas.length, col: 1 }) }
  out.push({ t: "eof", v: "", linha: fisicas.length, col: 1 })
  return out
}
