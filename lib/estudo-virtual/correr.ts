/**
 * ESTUDO VIRTUAL — corre o estudo sobre um ficheiro de sinais históricos (JSON: SinalHistorico[]).
 *   npx tsx lib/estudo-virtual/correr.ts <sinais.json> [--personas 150] [--gravar]
 *
 * As regras das fases são PLACEHOLDERS até confirmar contra a tabela de produtos MTM Funded; ficam
 * gravadas em estudo_virtual_execucoes.regras para que cada número saiba com que regras foi feito.
 */
import { readFileSync } from 'node:fs'
import { gerarPersonas, correrEstudo, type FaseDef, type SinalHistorico } from './motor'
import { resumirEstudo } from './resumo'
import { FASES_ESTUDO } from './correr-fases'


async function main() {
  const [, , ficheiro, ...resto] = process.argv
  // Sem ficheiro: usa o histórico real da conta «Todos os sinais» (leitura).
  let sinais: SinalHistorico[]
  let fonte: string
  if (ficheiro && ficheiro !== '--casa') {
    sinais = JSON.parse(readFileSync(ficheiro, 'utf8')) as SinalHistorico[]
    fonte = ficheiro
  } else {
    const { carregarSinaisCasa } = await import('./sinais-casa')
    const c = await carregarSinaisCasa()
    sinais = c.sinais
    fonte = `funded_positions conta ${c.contaId}`
  }
  const nIdx = resto.indexOf('--personas')
  const n = nIdx >= 0 ? Number(resto[nIdx + 1]) : 150
  const personas = gerarPersonas(n)
  const resultados = correrEstudo(personas, sinais, FASES_ESTUDO, { arranqueEscalonado: true })
  const resumo = resumirEstudo(resultados)
  console.log(JSON.stringify({ aviso: 'SIMULAÇÃO com público virtual. Não se publica.', sinais: sinais.length, ...resumo }, null, 2))

  if (resto.includes('--gravar')) {
    const { gravarEstudo } = await import('./persistir')
    const id = await gravarEstudo({ fonteSinais: fonte, sinaisN: sinais.length, fases: FASES_ESTUDO, resultados })
    console.log(`gravado: estudo_virtual_execucoes.id = ${id}`)
  }
}

if (process.argv[1]?.endsWith('correr.ts')) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
