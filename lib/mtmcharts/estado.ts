/**
 * O ESPAÇO DE TRABALHO DO /mtmcharts NA CONTA.
 *
 * O gráfico guarda tudo no localStorage (desenhos por símbolo em `mtm_desenhos:<SÍMBOLO>`, e as
 * preferências em `mtmcharts_*` e nas chaves do gráfico partilhado). Aqui decide-se QUAIS dessas chaves
 * vão para a conta, para a pessoa as ter em qualquer dispositivo. Puro; testes em __tests__/estado.check.ts.
 */

/** Prefixos e chaves que se sincronizam (nada de sessões, tokens ou caches). */
const PREFIXOS = ['mtm_desenhos:', 'mtmcharts_', 'mtmfunded_tfmtmcharts']
const CHAVES = ['mtmfunded_grafico_tipo', 'mtmfunded_estudos']
const MAX_CHAVES = 400
const MAX_VALOR = 200_000

export function chaveSincronizada(k: string): boolean {
  return CHAVES.includes(k) || PREFIXOS.some((p) => k.startsWith(p))
}

/** Aceita só { chave: texto } com chaves sincronizadas; devolve null se não for um objecto. */
export function limparEstado(v: unknown): Record<string, string> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const out: Record<string, string> = {}
  let n = 0
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (n >= MAX_CHAVES) break
    if (typeof x !== 'string' || x.length > MAX_VALOR || k.length > 80 || !chaveSincronizada(k)) continue
    out[k] = x
    n++
  }
  return out
}

/** Fotografia das chaves sincronizadas de um armazém (localStorage). */
export function fotografar(armazem: Pick<Storage, 'length' | 'key' | 'getItem'>): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < armazem.length; i++) {
    const k = armazem.key(i)
    if (!k || !chaveSincronizada(k)) continue
    const v = armazem.getItem(k)
    if (v != null) out[k] = v
  }
  return out
}

/** Escreve no armazém o que veio da conta (a conta manda ao abrir). */
export function aplicar(armazem: Pick<Storage, 'setItem'>, dados: Record<string, string>) {
  for (const [k, v] of Object.entries(dados)) {
    if (!chaveSincronizada(k)) continue
    try { armazem.setItem(k, v) } catch { /* cheio */ }
  }
}
