/**
 * GUARDA DA INGESTÃO (30/11/2026): as fontes de leads correm em paralelo, e isso só é seguro se
 * cada uma escrever numa chave_origem com prefixo PRÓPRIO. Se duas fontes partilharem um prefixo,
 * podem criar o mesmo negócio ao mesmo tempo e duplicá-lo. Este teste falha nesse caso.
 */
import { readFileSync } from 'fs'

const fonte = readFileSync('lib/backoffice-dia-ingestao.ts', 'utf8')

let falhas = 0
function teste(nome: string, ok: boolean) {
  if (!ok) falhas++
  console.log(`${ok ? '✓' : '✗'} ${nome}`)
}

// Cada prefixo de chave_origem escrito no ficheiro, com o nome da fonte que o usa.
const prefixos = [...fonte.matchAll(/(?:chave_origem:|const chave =)\s*`([a-z-]+):/g)].map((m) => m[1])
const unicos = new Set(prefixos)

teste('há prefixos de chave_origem a verificar (cinco fontes)', prefixos.length >= 5)
teste(`cada fonte tem prefixo próprio (${prefixos.join(', ')})`, unicos.size === prefixos.length)
teste('a corretora usa o prefixo ib:', /chave = `ib:/.test(fonte))
teste('a ingestão grava com upsert por chave_origem (sem duplicar)', /onConflict: 'chave_origem'/.test(fonte))
teste('as fontes correm em paralelo com Promise.all', /return Promise\.all\(\s*fontes\.map/.test(fonte))

console.log(falhas === 0 ? '\nbackoffice-dia-ingestao: tudo ✓' : `\nbackoffice-dia-ingestao: ${falhas} falha(s)`)
process.exit(falhas === 0 ? 0 : 1)
