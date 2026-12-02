/**
 * Guarda do estudo virtual MTM Funded.   npx tsx lib/estudo-virtual/motor.check.ts
 * Garante: contagem de personas, reprodutibilidade, quebra e passagem pelas regras reais, cadeia de
 * fases, e que o código do estudo NUNCA toca em tabelas de produção nem em contas reais.
 */
import { readFileSync } from 'node:fs'
import { gerarPersonas, rotacionar, correrEstudo, correrFase, type SinalHistorico, type FaseDef, type Persona } from './motor'
import { resumirEstudo } from './resumo'

let falhas = 0
const ok = (c: boolean, n: string) => { console.log((c ? '  ok  ' : '  XX  ') + n); if (!c) falhas++ }

const REGRAS_TESTE: FaseDef = {
  fase: 1, nome: 'teste',
  regras: { perda_diaria_pct: 5, perda_maxima_pct: 10, objetivo_pct: 10, dias_minimos: 3, dias_maximos: 60 },
}

// Sinais em dias distintos: 3 ganhos de 2R em 4 dias (≈ +5 % se adesão=1, risco 1 %) e depois uma série de perdas.
const sinais = (r: number[]): SinalHistorico[] =>
  r.map((x, i) => ({
    id: `s${i}`, ts: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(), simbolo: 'XAUUSD', lado: 'buy', r: x,
  }))

ok(gerarPersonas(100).length === 100 && gerarPersonas(200).length === 200, 'entre 100 e 200 personas')
let recusou = false
try { gerarPersonas(99) } catch { recusou = true }
ok(recusou, 'recusa 99 personas')
ok(JSON.stringify(gerarPersonas(120)) === JSON.stringify(gerarPersonas(120)), 'personas reproduzíveis (mesma semente)')

const p = { id: 'P-T', capital: 10000, risco_pct: 1, adesao: 1, custo_r: 0 }
const ganhos = sinais([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2])
const r1 = correrFase(p, ganhos, REGRAS_TESTE, () => 0)
ok(r1.estado === 'passou', 'ganhos consistentes passam o objetivo com regras reais')

const perdas = sinais([-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1])
const r2 = correrFase(p, perdas, REGRAS_TESTE, () => 0)
ok(r2.estado === 'falhou' && r2.motivo === 'perda_maxima', 'série de perdas quebra a perda máxima')
const mesmoDia: SinalHistorico[] = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ id: `d${i}`, ts: '2026-01-05T1' + i + ':00:00Z', simbolo: 'XAUUSD', lado: 'buy', r: -1 }))
const r3 = correrFase(p, mesmoDia, REGRAS_TESTE, () => 0)
ok(r3.estado === 'falhou' && r3.motivo === 'perda_diaria', 'perdas no mesmo dia quebram a perda diária')

const sem = correrFase({ ...p, adesao: 0 }, ganhos, REGRAS_TESTE, () => 0.5)
ok(sem.trades === 0 && sem.estado === 'em_curso', 'sem adesão não há trades e a fase fica em curso')

const fases: FaseDef[] = [
  REGRAS_TESTE,
  { fase: 2, nome: 'teste2', regras: { ...REGRAS_TESTE.regras, objetivo_pct: 5 } },
  { fase: 3, nome: 'patrocinio', regras: { perda_diaria_pct: 5, perda_maxima_pct: 10 } },
]
const pers = correrEstudo([p], ganhos, fases)
ok(pers[0].fases.length === 3 && pers[0].chegou_funded, 'cadeia fase 1 → 2 → patrocínio completa')
const pers2 = correrEstudo([p], perdas, fases)
ok(pers2[0].fases.length === 1 && !pers2[0].chegou_funded, 'quem falha a fase 1 não avança')

const rot = rotacionar(gerarPersonas(100).slice(0, 30), 120, '2026-12')
ok(rot.length === 120 && rot.slice(0, 30).every((p, i) => p.id === gerarPersonas(100)[i].id) && rot[119].id.startsWith('N-2026-12'), 'rotação mantém até metade e completa com personas novas')
const resumo = resumirEstudo([...pers, ...pers2])
ok(resumo.personas === 2 && resumo.porFase[0].entraram === 2, 'resumo conta personas por fase')

// Isolamento: o código do estudo não escreve nas tabelas de produção nem lê contas reais.
const PROIBIDO = ['funded_positions', 'funded_orders', 'mtm_trading_accounts', 'mtm_funded_extrato', 'funded_accounts']
for (const f of ['motor.ts', 'resumo.ts', 'persistir.ts']) {
  let src = ''
  try { src = readFileSync(new URL(f, import.meta.url), 'utf8') } catch { continue }
  const codigo = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  ok(!PROIBIDO.some((t) => codigo.includes(t)), `isolamento: ${f} não toca em tabelas de produção`)
}

// Variantes: máx. trades por dia, paragem diária e risco fixo.
{
  const p: Persona = { id: 'V', capital: 10000, risco_pct: 1, adesao: 1, custo_r: 0 }
  const dia = (h: number, r: number, i: number): SinalHistorico => ({ id: `v${i}`, ts: `2026-01-05T${String(h).padStart(2, '0')}:00:00Z`, simbolo: 'X', lado: 'buy', r })
  const sinais = [1, 2, 3, 4, 5].map((h, i) => dia(h, -1, i))
  const fase: FaseDef = { fase: 1, nome: 'F1', regras: { perda_diaria_pct: 5, perda_maxima_pct: 10, objetivo_pct: 8 } }
  const a = correrFase(p, sinais, fase, () => 0, { maxTradesDia: 3 })
  ok(a.trades === 3, 'máx. 3 trades por dia')
  const c = correrFase(p, sinais, fase, () => 0, { paragemDiariaPct: 2.5 })
  ok(c.trades === 3 && c.estado === 'em_curso', 'paragem diária a −2,5 % evita quebrar a diária')
  const d = correrFase(p, sinais, fase, () => 0, { riscoFixoPct: 0.25 })
  ok(Math.abs(d.resultado_pct + 1.24) < 0.02, 'risco fixo 0,25 %')
}

console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo ok.')
process.exit(falhas ? 1 : 0)
