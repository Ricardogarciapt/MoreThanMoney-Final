/**
 * ACHAR UMA CÓPIA NA CORRETORA SEM O CLIENTID — puro e testado (__tests__/copia-contas.check.ts).
 *
 * Porque existe (10/12/2026): as contas de clientes abrem SEM comentário (lib/mtmcopy/no-comment-accounts:
 * as prop firms banem contas com comentário/magic de copy). O clientId viaja no comentário, por isso
 * nessas contas nunca volta na leitura das posições. Quando a MetaApi demorava a responder à ordem
 * («incerto»), o motor procurava a posição só pelo clientId, não a achava e dava-a como «não
 * encontrada»: a posição tinha aberto e ficava ÓRFÃ, sem gestão nem fecho (André, 10/12 13:30, 3 SELL).
 *
 * A impressão: mesmo símbolo, direção e volume, aberta perto da hora do envio, e ainda não ligada a
 * nenhuma outra cópia da mesma conta. Várias cópias iguais por confirmar ao mesmo tempo (três vendas
 * no mesmo segundo) emparelham por ordem: a N.ª enviada fica com a N.ª aberta. Todos os processos
 * fazem a mesma conta, por isso dois leitores ao mesmo tempo escolhem o mesmo par.
 */
import type { Direcao } from './tipos'

export interface PosicaoImpressao {
  id: string
  symbol: string | null | undefined
  direcao: Direcao | string | null | undefined
  volume: number | null | undefined
  /** hora de abertura na corretora (ISO); sem ela não se filtra pela hora */
  abertaEm?: string | null
}

export interface CopiaPorConfirmar {
  id: string
  destino_simbolo: string | null | undefined
  direcao: string | null | undefined
  volume_destino_abertura: number | string | null | undefined
  enviado_em?: string | null
}

const ANTES_MS = 30_000 // relógios da corretora e do VPS desacertados
const DEPOIS_MS = 5 * 60_000

const sim = (s: string | null | undefined) => String(s ?? '').trim().toUpperCase()
const dir = (d: string | null | undefined) => (/sell/i.test(String(d ?? '')) ? 'sell' : /buy/i.test(String(d ?? '')) ? 'buy' : '')
const vol = (v: number | string | null | undefined) => (v == null || v === '' ? NaN : Number(v))
const hora = (s: string | null | undefined) => (s ? Date.parse(s) : NaN)

function mesmaEspecie(a: CopiaPorConfirmar, b: CopiaPorConfirmar): boolean {
  return sim(a.destino_simbolo) === sim(b.destino_simbolo) && dir(a.direcao) === dir(b.direcao) && Math.abs(vol(a.volume_destino_abertura) - vol(b.volume_destino_abertura)) < 1e-9
}

/** id da posição no destino que corresponde à cópia `alvo`, ou null se não há uma inequívoca. */
export function acharPorImpressao(p: {
  alvo: CopiaPorConfirmar
  /** outras cópias da MESMA conta ainda sem posição (o alvo pode ou não vir aqui) */
  pendentes: CopiaPorConfirmar[]
  posicoes: PosicaoImpressao[]
  /** ids de posição já ligados a cópias desta conta (nunca se reclamam duas vezes) */
  reclamadas: Set<string>
  antesMs?: number
  depoisMs?: number
}): string | null {
  const { alvo } = p
  const s = sim(alvo.destino_simbolo)
  const d = dir(alvo.direcao)
  const v = vol(alvo.volume_destino_abertura)
  if (!s || !d || !Number.isFinite(v) || v <= 0) return null
  const t0 = hora(alvo.enviado_em)
  const antes = p.antesMs ?? ANTES_MS
  const depois = p.depoisMs ?? DEPOIS_MS

  const candidatas = p.posicoes
    .filter((x) => !p.reclamadas.has(String(x.id)))
    .filter((x) => sim(x.symbol) === s && dir(x.direcao) === d && Math.abs(vol(x.volume) - v) < 1e-9)
    .filter((x) => {
      const t = hora(x.abertaEm)
      return !Number.isFinite(t) || !Number.isFinite(t0) || (t >= t0 - antes && t <= t0 + depois)
    })
    .sort((a, b) => (hora(a.abertaEm) || 0) - (hora(b.abertaEm) || 0) || String(a.id).localeCompare(String(b.id)))
  if (!candidatas.length) return null

  const grupo = [alvo, ...p.pendentes.filter((x) => x.id !== alvo.id && mesmaEspecie(x, alvo))]
    .sort((a, b) => (hora(a.enviado_em) || 0) - (hora(b.enviado_em) || 0) || a.id.localeCompare(b.id))
  const i = grupo.findIndex((x) => x.id === alvo.id)
  return candidatas[i]?.id ?? null
}
