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

export const FASES_ESTUDO: FaseDef[] = [
  { fase: 1, nome: 'Desafio 1', regras: { perda_diaria_pct: 5, perda_maxima_pct: 10, objetivo_pct: 10, dias_minimos: 4, dias_maximos: 30 } },
  { fase: 2, nome: 'Desafio 2', regras: { perda_diaria_pct: 5, perda_maxima_pct: 10, objetivo_pct: 5, dias_minimos: 4, dias_maximos: 60 } },
  { fase: 3, nome: 'Patrocínio', regras: { perda_diaria_pct: 5, perda_maxima_pct: 10 } },
]

async function main() {
  const [, , ficheiro, ...resto] = process.argv
  if (!ficheiro) throw new Error('Uso: npx tsx lib/estudo-virtual/correr.ts <sinais.json> [--personas N] [--gravar]')
  const sinais = JSON.parse(readFileSync(ficheiro, 'utf8')) as SinalHistorico[]
  const nIdx = resto.indexOf('--personas')
  const n = nIdx >= 0 ? Number(resto[nIdx + 1]) : 150
  const personas = gerarPersonas(n)
  const resultados = correrEstudo(personas, sinais, FASES_ESTUDO)
  const resumo = resumirEstudo(resultados)
  console.log(JSON.stringify({ aviso: 'SIMULAÇÃO com público virtual. Não se publica.', sinais: sinais.length, ...resumo }, null, 2))

  if (resto.includes('--gravar')) {
    const { gravarEstudo } = await import('./persistir')
    const id = await gravarEstudo({ fonteSinais: ficheiro, sinaisN: sinais.length, fases: FASES_ESTUDO, resultados })
    console.log(`gravado: estudo_virtual_execucoes.id = ${id}`)
  }
}

if (process.argv[1]?.endsWith('correr.ts')) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
