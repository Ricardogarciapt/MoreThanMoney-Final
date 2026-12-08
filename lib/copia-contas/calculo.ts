/**
 * AS CONTAS DA CÓPIA ENTRE CONTAS — lote, símbolo, filtros, SL/TP, parciais e idempotência.
 *
 * Puro e testado (lib/copia-contas/__tests__/copia-contas.check.ts). Um arredondamento errado aqui é
 * dinheiro real no destino; por isso nada disto vive no serviço do VPS.
 *
 * Mesmas decisões do copiador MTM Funded (lib/mtmfunded/copia/dimensionar.ts), generalizadas para
 * as quatro plataformas: a regra de volume vem num formato neutro (RegraVolume) em vez da spec MT5.
 */
import { resolverSimboloDestino } from '@/lib/mtmcopy/resolucao-simbolos'
import { canonicoDe } from '@/lib/webtrader/corretoras/regras'
import type { ContextoDestino, Direcao, EventoCopia, ModoLoteCopia, RegraVolume, RotaCopia, TipoEventoCopia } from './tipos'

// ── lote ─────────────────────────────────────────────────────────────────────

export const REGRA_POR_OMISSAO: RegraVolume = { min: 0.01, max: null, step: 0.01 }

function casasDo(step: number): number {
  return Math.min(8, (String(step).split('.')[1] || '').length)
}

export function arredondarAoStep(v: number, r: RegraVolume, para: 'baixo' | 'perto' = 'perto'): number {
  const step = r.step > 0 ? r.step : 0.01
  const n = para === 'baixo' ? Math.floor(v / step + 1e-9) : Math.round(v / step)
  return Number((n * step).toFixed(casasDo(step)))
}

export interface EntradaLote {
  modo: ModoLoteCopia
  valor: number
  volumeOrigem: number
  /** proporcional_saldo: saldo (ou equity) da origem */
  saldoOrigem: number | null
  equityDestino: number | null
  loteMax: number | null
  regra: RegraVolume
  /** risco_pct: distância do SL em preço e valor de 1,0 de preço por lote no destino */
  distanciaSl?: number | null
  valorPorPrecoPorLote?: number | null
  /**
   * Risco máximo por trade da conta de destino, em % da equity (copia_rotas.risco_max_pct). Só
   * pesa num símbolo cujo mínimo da corretora é maior do que 0,01 (índices): abre-se no mínimo
   * quando o risco que isso dá cabe neste tecto; senão recusa e diz o risco que daria.
   */
  riscoMaxPct?: number | null
}

export type Lote =
  /** `subiuAoMinimo`: o cálculo dava menos do que o mínimo da corretora e abriu-se no mínimo — o
   *  risco real desta ordem é maior do que o configurado, e quem a regista tem de o poder dizer. */
  | { ok: true; volume: number; bruto: number; subiuAoMinimo?: boolean }
  | { ok: false; motivo: string }

/**
 * Lote no destino. Nunca se sobe um lote minúsculo até ao mínimo da corretora quando isso passa do
 * DOBRO do pedido: numa conta pequena recusa-se, em vez de abrir várias vezes o risco escolhido.
 */
/** Risco em % da equity que um dado volume teria, com o SL e o valor do ponto da entrada (null = não se sabe). */
function riscoPctNoVolume(volume: number, e: EntradaLote): number | null {
  const dist = e.distanciaSl, vpl = e.valorPorPrecoPorLote, eq = e.equityDestino
  if (!(dist != null && dist > 0 && vpl != null && vpl > 0 && eq != null && eq > 0)) return null
  const r = (volume * dist * vpl) / eq * 100
  return Number.isFinite(r) ? r : null
}

export function calcularLote(e: EntradaLote): Lote {
  const valor = Number.isFinite(e.valor) ? Number(e.valor) : NaN
  let bruto: number
  switch (e.modo) {
    case 'multiplicador':
      if (!(valor > 0 && valor <= 100)) return { ok: false, motivo: 'multiplicador inválido (0–100)' }
      if (!(e.volumeOrigem > 0)) return { ok: false, motivo: 'volume da origem inválido' }
      bruto = e.volumeOrigem * valor
      break
    case 'fixo':
      if (!(valor > 0 && valor <= 100)) return { ok: false, motivo: 'lote fixo inválido' }
      bruto = valor
      break
    case 'proporcional_saldo':
      if (!(e.saldoOrigem != null && e.saldoOrigem > 0)) return { ok: false, motivo: 'saldo da origem desconhecido' }
      if (!(e.equityDestino != null && e.equityDestino > 0)) return { ok: false, motivo: 'equity do destino desconhecida' }
      if (!(e.volumeOrigem > 0)) return { ok: false, motivo: 'volume da origem inválido' }
      bruto = (e.volumeOrigem * e.equityDestino) / e.saldoOrigem * (valor > 0 ? valor : 1)
      break
    case 'risco_pct': {
      if (!(valor > 0 && valor <= 10)) return { ok: false, motivo: 'risco % inválido (0–10)' }
      if (!(e.distanciaSl != null && e.distanciaSl > 0)) return { ok: false, motivo: 'risco % precisa de SL na posição de origem' }
      if (!(e.equityDestino != null && e.equityDestino > 0)) return { ok: false, motivo: 'equity do destino desconhecida' }
      if (!(e.valorPorPrecoPorLote != null && e.valorPorPrecoPorLote > 0)) {
        /**
         * SEM VALOR DO TICK → LOTE MÍNIMO (dono, 04/11): «executam com a percentagem definida ou
         * com o lote mínimo — todas executam sempre que possível». A corretora às vezes não devolve
         * o tickValue (Maria 36561707 perdia metade dos sinais do Premium II por isto). Sem ele não
         * se mede o risco, por isso abre-se no mínimo — mas só quando o mínimo é 0,01, a mesma
         * fronteira da subida ao mínimo abaixo: num índice com mínimo 0,1/1 continua a recusar.
         */
        const minSemTick = e.regra.min > 0 ? e.regra.min : 0.01
        if (minSemTick > 0.01) return { ok: false, motivo: 'sem valor do tick no destino' }
        if (e.loteMax != null && e.loteMax > 0 && minSemTick > e.loteMax) return { ok: false, motivo: `lote máximo ${e.loteMax} abaixo do mínimo da corretora ${minSemTick}` }
        return { ok: true, volume: minSemTick, bruto: minSemTick, subiuAoMinimo: true }
      }
      bruto = (e.equityDestino * valor / 100) / (e.distanciaSl * e.valorPorPrecoPorLote)
      break
    }
    default:
      return { ok: false, motivo: 'modo de lote desconhecido' }
  }
  if (!Number.isFinite(bruto) || bruto <= 0) return { ok: false, motivo: 'lote calculado inválido' }

  const r = e.regra
  const min = r.min > 0 ? r.min : 0.01
  /**
   * LOTE ABAIXO DO MÍNIMO: abre no mínimo — mas só quando o mínimo é 0,01 (dono, 23-24/09).
   *
   * Antes recusava-se, para nunca abrir mais risco do que o cliente escolheu — e o resultado era
   * pior do que o problema: o Rúben (0,4 %) e o Mário (0,25 %) davam 0,0039 e 0,0024 lotes numa
   * corretora com mínimo de 0,01, e por isso **não recebiam trade nenhuma**. Pagavam e ficavam a
   * ver. Entre não copiar nada e copiar 0,01, o dono escolheu 0,01.
   *
   * O tecto da subida é esse: **0,01 lotes**. Há símbolos cujo mínimo da corretora é 0,1 ou 1 lote
   * (índices) — aí subir ao mínimo multiplicaria o risco por dez ou por cem, e não é disso que se
   * falava. Nesses, mantém-se o comportamento de sempre: até metade do mínimo sobe, abaixo disso
   * recusa e diz porquê.
   *
   * Fica dito em `subiuAoMinimo`: quem regista a ordem sabe que o risco real é maior do que o
   * configurado. Os tectos continuam todos a valer — `lote_max` da rota e o máximo da corretora.
   */
  const SUBIDA_ATE = 0.01
  const abaixoDoMinimo = bruto < min
  if (abaixoDoMinimo && min > SUBIDA_ATE) {
    /**
     * ÍNDICES COM TECTO CONHECIDO (dono, 01/11): quando a rota sabe o risco máximo por trade da
     * conta, a pergunta deixa de ser «é mais do que o dobro?» e passa a ser «abrir no mínimo cabe
     * no que o cliente aceitou arriscar por trade?» — em qualquer das bandas, acima ou abaixo de
     * metade do mínimo. Cabe → abre no mínimo e fica marcado que subiu.
     * Não cabe → recusa, com o risco que daria, para o cliente perceber que é a conta que é pequena.
     */
    const riscoNoMinimo = riscoPctNoVolume(min, e)
    if (e.riscoMaxPct != null && e.riscoMaxPct > 0 && riscoNoMinimo != null) {
      if (riscoNoMinimo <= e.riscoMaxPct + 1e-9) {
        let v = min
        if (e.loteMax != null && e.loteMax > 0 && v > e.loteMax) return { ok: false, motivo: `lote máximo ${e.loteMax} abaixo do mínimo da corretora ${min}` }
        if (r.max != null && r.max > 0 && v > r.max) v = arredondarAoStep(r.max, r, 'baixo')
        return { ok: true, volume: Number(v.toFixed(casasDo(r.step > 0 ? r.step : 0.01))), bruto, subiuAoMinimo: true }
      }
      return { ok: false, motivo: `lote ${bruto.toFixed(4)} abaixo do mínimo ${min}: abrir no mínimo arriscava ${riscoNoMinimo.toFixed(2)} % da conta (máximo por trade ${e.riscoMaxPct} %)` }
    }
    // Sem tecto conhecido: a regra de sempre — até metade do mínimo sobe, abaixo disso recusa.
    if (bruto < min / 2) return { ok: false, motivo: `lote ${bruto.toFixed(4)} abaixo de metade do mínimo ${min} (subir ao mínimo só vai até ${SUBIDA_ATE})` }
  }
  // Risco %: arredonda PARA BAIXO — um arredondamento nunca pode subir o risco escolhido.
  // (Excepto quando o próprio mínimo da corretora obriga a subir: ver acima.)
  let v = Math.max(min, arredondarAoStep(bruto, r, e.modo === 'risco_pct' ? 'baixo' : 'perto'))
  if (r.max != null && r.max > 0 && v > r.max) v = arredondarAoStep(r.max, r, 'baixo')
  if (e.loteMax != null && e.loteMax > 0 && v > e.loteMax) {
    v = arredondarAoStep(e.loteMax, r, 'baixo')
    if (v < min) return { ok: false, motivo: `lote máximo ${e.loteMax} abaixo do mínimo da corretora ${min}` }
  }
  return {
    ok: true,
    volume: Number(v.toFixed(casasDo(r.step > 0 ? r.step : 0.01))),
    bruto,
    ...(abaixoDoMinimo ? { subiuAoMinimo: true } : {}),
  }
}

// ── símbolo ──────────────────────────────────────────────────────────────────

/**
 * Símbolo da origem → símbolo no destino.
 *  1. mapa manual da rota (pelo símbolo da corretora de origem OU pelo canónico);
 *  2. MTM Funded: o canónico (o catálogo é canónico);
 *  3. o que a resolução automática já decidiu antes para esta conta (`guardadas`), enquanto o
 *     símbolo continuar a existir no catálogo — para a escolha não mudar de ordem para ordem;
 *  4. MT4/MT5/TradeLocker: a resolução automática pelo ranking de sempre. Quando dois candidatos
 *     ficam empatados em TUDO, devolve `ambiguo` e NÃO escolhe — ver `lib/mtmcopy/resolucao-simbolos.ts`.
 *     A escolha fina por tradeMode (salta DISABLED/CLOSEONLY) faz-se no escritor, com as specs.
 */
export function mapearSimbolo(
  simboloOrigem: string,
  destinoTipo: RotaCopia['destino_tipo'],
  mapa: Record<string, string> | null | undefined,
  simbolosDestino: string[] | null,
  guardadas?: Record<string, string> | null,
): {
  simbolo: string | null
  canonico: string
  via: 'mapa' | 'canonico' | 'corretora' | 'guardado' | 'ambiguo' | 'nenhum'
  /** Só em `ambiguo`: a frase que explica o empate e o que fazer. */
  motivo?: string
  /** Só em `corretora`: vale a pena guardar esta resolução. */
  guardar?: boolean
} {
  const bruto = String(simboloOrigem ?? '').toUpperCase().trim()
  const canonico = canonicoDe(bruto)
  const m = Object.fromEntries(Object.entries(mapa ?? {}).map(([k, v]) => [k.toUpperCase().trim(), String(v).trim()]))
  const manual = m[bruto] ?? m[canonico]
  if (manual) return { simbolo: manual, canonico, via: 'mapa' }
  if (destinoTipo === 'mtmfunded') return { simbolo: canonico, canonico, via: 'canonico' }
  if (!simbolosDestino) return { simbolo: null, canonico, via: 'nenhum' }

  const r = resolverSimboloDestino(canonico, { simbolosDestino, guardadas })
  if (r.via === 'guardado') return { simbolo: r.simbolo, canonico, via: 'guardado' }
  if (r.via === 'automatico') return { simbolo: r.simbolo, canonico, via: 'corretora', guardar: true }
  if (r.via === 'ambiguo') return { simbolo: null, canonico, via: 'ambiguo', motivo: r.motivo }
  return { simbolo: null, canonico, via: 'nenhum' }
}

/**
 * O QUE A LISTA DE SÍMBOLOS DO DESTINO DIZ. Três respostas, não duas.
 *
 *  · `lida`           — a conta respondeu e sabemos o que tem. Sem candidato = o símbolo não existe mesmo.
 *  · `porSincronizar` — respondeu com a lista VAZIA: conta MetaApi undeployada, ou ainda sem o primeiro
 *                       getSymbols (`metaapi_simbolos_cache` com `atualizado_em` a NULL). Vazio não é
 *                       uma resposta sobre o símbolo — é a ausência de resposta.
 *  · `falhou`         — não respondeu (excepção, timeout, quota bloqueada e sem lista guardada).
 *  · `dispensada`     — não há lista a consultar e isso está certo: MTM Funded resolve pelo catálogo
 *                       canónico, e em sombra sem escritor não há a quem perguntar.
 */
export type LeituraSimbolosDestino =
  | { tipo: 'lida'; simbolos: string[] }
  | { tipo: 'porSincronizar' }
  | { tipo: 'falhou' }
  | { tipo: 'dispensada' }

export type DecisaoSimboloDestino =
  | { decisao: 'seguir' }
  | { decisao: 'recusar'; motivo: string }
  | { decisao: 'repetir'; motivo: string }

/**
 * Abrir, recusar em definitivo, ou voltar a tentar? (função pura — teste em
 * `__tests__/copia-contas.check.ts`)
 *
 * DEFEITO CORRIGIDO A 24/09. O motor decidia com `if (!simboloDestino && lista)`, e em JavaScript
 * `[]` é truthy: uma lista VAZIA passava por «a conta respondeu e não tem o símbolo» e a cópia era
 * RECUSADA em definitivo, sem repetir. Só uma excepção (que dava `null`) levava ao caminho da
 * repetição. Medido: as duas rotas do Sensei para contas VT Markets com sufixo `-VIP` tentaram 12
 * vezes e falharam 12, entre 21 e 23/09, sempre com «XAUUSD não existe no destino» — quando o
 * símbolo lá se chama `XAUUSD-VIP` e o resolver o apanha sem problema. O que faltava era a lista:
 * as duas contas tinham a linha da cache partilhada com zero símbolos e `atualizado_em` a NULL.
 *
 * Agora só se recusa com a lista NA MÃO. Sem lista repete-se, e o serviço trata do resto (backoff
 * de `proximaTentativa`, que desiste sozinho ao fim de 4 tentativas — não há ciclo infinito).
 */
export function decidirSimboloDestino(
  simboloDestino: string | null,
  canonico: string,
  leitura: LeituraSimbolosDestino,
  /**
   * O motivo do empate, quando a resolução automática se RECUSOU a adivinhar entre dois
   * candidatos igualmente prováveis. Recusa-se a cópia com a frase que diz o que fazer — repetir
   * não adiantava nada, porque o catálogo vai dar o mesmo empate na tentativa seguinte.
   */
  motivoAmbiguo?: string | null,
): DecisaoSimboloDestino {
  if (simboloDestino) return { decisao: 'seguir' }
  if (motivoAmbiguo) return { decisao: 'recusar', motivo: motivoAmbiguo }
  switch (leitura.tipo) {
    // A única recusa legítima: perguntou-se, respondeu, e não há candidato nenhum.
    case 'lida':
      return { decisao: 'recusar', motivo: `${canonico} não existe no destino` }
    case 'porSincronizar':
      return { decisao: 'repetir', motivo: `${canonico}: a conta de destino ainda não deu a lista de símbolos (undeployada ou por sincronizar)` }
    case 'falhou':
      return { decisao: 'repetir', motivo: `${canonico}: a conta de destino não respondeu à lista de símbolos` }
    // Sem lista por desenho (MTM Funded, sombra sem escritor): segue com o canónico, como sempre.
    case 'dispensada':
      return { decisao: 'seguir' }
  }
}

/**
 * O tradeMode do MT5 deixa ABRIR nesta direcção? (DISABLED/CLOSEONLY não; LONG/SHORTONLY conforme;
 * desconhecido = null). Igual a lib/mtmcopy/metaapi.tradeModeAllowsOpen, sem o SDK.
 */
export function tradeModeDeixaAbrir(tradeMode: string | null | undefined, direcao: Direcao): boolean | null {
  if (!tradeMode) return null
  const t = String(tradeMode).toUpperCase()
  if (t.includes('DISABLED') || t.includes('CLOSE')) return false
  if (t.includes('LONGONLY') || t.includes('LONG_ONLY')) return direcao === 'buy'
  if (t.includes('SHORTONLY') || t.includes('SHORT_ONLY')) return direcao === 'sell'
  return true
}

/**
 * Índice do primeiro candidato NEGOCIÁVEL (lista já ordenada pelo ranking). Duas passagens: primeiro
 * um tradeMode que definitivamente deixa abrir; só sem nenhum, o primeiro de tradeMode desconhecido;
 * nunca um DISABLED/CLOSEONLY explícito. -1 = nenhum.
 */
export function escolherNegociavel(candidatos: Array<{ simbolo: string; tradeMode?: string | null }>, direcao: Direcao): number {
  const i = candidatos.findIndex((c) => tradeModeDeixaAbrir(c.tradeMode, direcao) === true)
  if (i >= 0) return i
  return candidatos.findIndex((c) => tradeModeDeixaAbrir(c.tradeMode, direcao) === null)
}

// ── filtros ──────────────────────────────────────────────────────────────────

export function motivoFiltro(
  rota: Pick<RotaCopia, 'filtro_simbolos' | 'filtro_direcao' | 'max_abertas'>,
  p: { symbol: string; direcao: Direcao },
  abertasNoDestino: number,
): string | null {
  const lista = (rota.filtro_simbolos ?? []).map((s) => String(s).toUpperCase().trim()).filter(Boolean)
  if (lista.length) {
    const s = String(p.symbol).toUpperCase()
    const c = canonicoDe(s)
    if (!lista.includes(s) && !lista.includes(c)) return `símbolo ${c} fora do filtro`
  }
  if (rota.filtro_direcao !== 'ambas' && rota.filtro_direcao !== p.direcao) return `direcção ${p.direcao} fora do filtro`
  if (rota.max_abertas != null && abertasNoDestino >= rota.max_abertas) return `máximo de ${rota.max_abertas} posições abertas`
  return null
}

// ── SL/TP ────────────────────────────────────────────────────────────────────

/**
 * SL/TP como DISTÂNCIAS a partir do preço de referência do destino. Os preços de duas corretoras
 * não batem ao pip; copiar o nível dava um SL a 3 pips numa posição que na origem tinha 30.
 * Sem preço do destino, copia-se o nível (melhor do que nenhum stop).
 */
export function stopsNoDestino(p: {
  direcao: Direcao
  entradaOrigem: number | null
  slOrigem: number | null
  tpOrigem: number | null
  precoDestino: number | null
  digits?: number | null
  copiarSl: boolean
  copiarTp: boolean
  /**
   * Modificações: o SL pode estar do lado do LUCRO (break-even, tranca de lucro, trailing). Sem isto
   * um BE da origem (SL acima da entrada numa compra) era descartado e nunca chegava ao destino.
   */
  permitirSlNoLucro?: boolean
}): { sl: number | null; tp: number | null } {
  const r = (x: number) => (p.digits != null ? Number(x.toFixed(p.digits)) : Number(x.toFixed(8)))
  const sinal = p.direcao === 'buy' ? 1 : -1
  const porDistancia = p.entradaOrigem != null && p.entradaOrigem > 0 && p.precoDestino != null && p.precoDestino > 0
  let sl: number | null = null
  let tp: number | null = null
  if (p.copiarSl && p.slOrigem != null && p.slOrigem > 0) {
    if (!porDistancia) sl = r(p.slOrigem)
    else {
      const d = (p.entradaOrigem! - p.slOrigem) * sinal
      if (d > 0 || (p.permitirSlNoLucro && d !== 0 && Number.isFinite(d))) sl = r(p.precoDestino! - d * sinal)
      else if (p.permitirSlNoLucro && d === 0) sl = r(p.precoDestino!)
    }
  }
  if (p.copiarTp && p.tpOrigem != null && p.tpOrigem > 0) {
    if (!porDistancia) tp = r(p.tpOrigem)
    else {
      const d = (p.tpOrigem - p.entradaOrigem!) * sinal
      if (d > 0) tp = r(p.precoDestino! + d * sinal)
    }
  }
  return { sl: sl != null && sl > 0 ? sl : null, tp: tp != null && tp > 0 ? tp : null }
}

// ── parciais ─────────────────────────────────────────────────────────────────

/** Diferenças abaixo disto (fracção do lote inicial do destino) não se enviam. */
export const LIMIAR_PARCIAL = 0.05

export type PlanoParcial =
  | { tipo: 'nada'; fechadoPct: number; motivo: string }
  | { tipo: 'parcial'; volume: number; fechadoPct: number }
  | { tipo: 'total'; fechadoPct: number }

/**
 * Parcial PROPORCIONAL. A fracção fechada acumula-se a multiplicar (50% e depois 50% = 75%). O
 * alvo é «o destino fica com (1 − fechado) do lote inicial»; fecha-se a diferença para o que está
 * REALMENTE aberto — um parcial saltado (abaixo de 5%) apanha-se no seguinte.
 */
export function planoParcial(p: {
  volumeDestinoAbertura: number
  fechadoPctAntes: number
  /** fecho ÷ volume que havia na origem antes do parcial */
  pct: number
  volumeAbertoDestino: number
  regra: RegraVolume
}): PlanoParcial {
  const lim = (x: number) => Math.min(1, Math.max(0, x))
  const fechadoPct = Math.min(1, 1 - (1 - lim(p.fechadoPctAntes)) * (1 - lim(p.pct)))
  if (fechadoPct >= 1 - 1e-9) return { tipo: 'total', fechadoPct: 1 }
  if (!(p.volumeDestinoAbertura > 0)) return { tipo: 'nada', fechadoPct, motivo: 'volume de abertura do destino desconhecido' }
  const min = p.regra.min > 0 ? p.regra.min : 0.01
  const alvoAberto = p.volumeDestinoAbertura * (1 - fechadoPct)
  const aFechar = p.volumeAbertoDestino - alvoAberto
  if (aFechar / p.volumeDestinoAbertura < LIMIAR_PARCIAL) return { tipo: 'nada', fechadoPct, motivo: 'diferença abaixo de 5%' }
  const volume = arredondarAoStep(aFechar, p.regra, 'perto')
  const fica = Number((p.volumeAbertoDestino - volume).toFixed(8))
  if (fica < min - 1e-9) return { tipo: 'total', fechadoPct }
  if (volume < min - 1e-9) return { tipo: 'nada', fechadoPct, motivo: `parcial ${volume} abaixo do lote mínimo` }
  return { tipo: 'parcial', volume, fechadoPct }
}

/** pct de um parcial a partir do evento: fechado ÷ (fechado + restante). */
export function pctDoEvento(payload: EventoCopia['payload']): number {
  const fechado = Number(payload.volume_fechado ?? 0)
  const restante = Number(payload.volume ?? 0)
  const total = fechado + restante
  return total > 0 ? Math.min(1, Math.max(0, fechado / total)) : 0
}

// ── idempotência ─────────────────────────────────────────────────────────────

/**
 * Chave única de um facto por rota. Abrir e fechar acontecem uma vez por posição; um parcial e
 * uma modificação precisam de um discriminador (volume restante / níveis) — o mesmo facto visto
 * duas vezes (reinício, dois leitores) dá a mesma chave e a base (unique) fica com um.
 */
export function chaveEvento(rotaId: string, posicaoId: string, tipo: TipoEventoCopia, discriminador: string | number = '0'): string {
  return `${rotaId}:${posicaoId}:${tipo}:${discriminador}`
}

/** clientId da ordem no destino: «MTMC_<rota8>_<pos8>» — cabe no limite da MetaApi e é único por cópia. */
export function clientIdDaCopia(rotaId: string, posicaoId: string): string {
  const curto = (x: string) => String(x).replace(/[^0-9a-zA-Z]/g, '').slice(-8)
  return `MTMC_${curto(rotaId.replace(/-/g, '').slice(0, 8))}_${curto(posicaoId)}`
}

/** Distância do SL em preço (para risco %), a partir dos factos da origem. */
export function distanciaDoSl(direcao: Direcao, entrada: number | null, sl: number | null): number | null {
  if (entrada == null || sl == null || !(entrada > 0) || !(sl > 0)) return null
  const d = direcao === 'buy' ? entrada - sl : sl - entrada
  return d > 0 ? d : null
}

export function precoDeReferencia(ctx: Pick<ContextoDestino, 'bid' | 'ask'>, direcao: Direcao): number | null {
  const v = direcao === 'buy' ? ctx.ask : ctx.bid
  return v != null && v > 0 ? v : null
}

/**
 * SL DA MODIFICAÇÃO CONTRA O PREÇO DA CORRETORA (dono, 08/12). O SL que se envia ao destino é a
 * distância da mestre aplicada à entrada REAL da cópia (`stopsNoDestino`). Quando a cópia entrou a
 * um preço diferente e o trailing da mestre é curto, esse SL cai do lado errado do preço da
 * corretora e a ordem é recusada («Invalid stops»): a cópia ficava com o SL antigo e saía muito
 * depois da mestre, a pior preço. Regra:
 *   1. SL ainda válido no preço do destino → envia-se como está;
 *   2. já ultrapassado → tenta-se o nível ABSOLUTO da mestre, se esse ainda for válido;
 *   3. os dois ultrapassados → a mestre já estaria fora: fecha-se a cópia a mercado.
 * Sem preço do destino não se decide nada (envia-se como antes).
 */
export type AjusteStops =
  | { acao: 'modificar'; sl: number | null; tp: number | null; nota?: string }
  | { acao: 'fechar'; motivo: string }

export function ajustarStopsAoPreco(p: {
  direcao: Direcao
  sl: number | null
  tp: number | null
  slMestre: number | null
  bid: number | null
  ask: number | null
}): AjusteStops {
  // Um SL de compra dispara no bid; um de venda, no ask.
  const ref = p.direcao === 'buy' ? p.bid : p.ask
  if (p.sl == null || ref == null || !(ref > 0)) return { acao: 'modificar', sl: p.sl, tp: p.tp }
  const ultrapassado = (sl: number) => (p.direcao === 'buy' ? sl >= ref : sl <= ref)
  if (!ultrapassado(p.sl)) return { acao: 'modificar', sl: p.sl, tp: p.tp }
  if (p.slMestre != null && p.slMestre > 0 && !ultrapassado(p.slMestre)) {
    return { acao: 'modificar', sl: p.slMestre, tp: p.tp, nota: `SL ancorado (${p.sl}) já ultrapassado no destino (${ref}); usado o nível da mestre` }
  }
  return { acao: 'fechar', motivo: `SL da mestre já ultrapassado no preço da corretora (${ref}): fecha com a mestre` }
}
