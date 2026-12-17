/**
 * DESENHOS NO GRÁFICO DO WEBTRADER — linha horizontal, linha de tendência, Fibonacci e texto, como
 * no MT5 e no TradeLocker. Guardam-se no browser, por símbolo (no /mtmcharts
 * também na conta, por lib/mtmcharts/estado.ts).
 *
 * Mais de 50 ferramentas do TradingView (linhas, Fibonacci, Gann, forquilhas, padrões, ondas de
 * Elliott, previsão, formas e anotações); cada desenho pode ter cor, espessura e tracejado.
 *
 * Um ponto guarda o tempo da vela (segundos unix) e o preço: assim o desenho fica no sítio ao mudar
 * de timeframe ou ao carregar mais histórico. Puro; testes em __tests__/desenhos.check.ts.
 */
export type FerramentaClassica =
  | 'horizontal' | 'vertical' | 'tendencia' | 'raio' | 'alargada' | 'seta' | 'retangulo' | 'canal'
  | 'fibo' | 'regua' | 'longa' | 'curta' | 'texto'

/**
 * As ferramentas do TradingView que vieram depois (lista do Ricardo, 16/12/2026): guardam os pontos
 * numa lista `pts`, por ordem de clique. 0 cliques = livre (polilinha acaba com duplo clique/Enter;
 * pincel desenha-se a arrastar).
 */
export type FerramentaPontos =
  // Linhas e canais
  | 'raioh' | 'cruz' | 'regressao' | 'ciclicas' | 'infolinha' | 'angulo' | 'topoplano' | 'fundoplano' | 'canaldisjunto' | 'vwap'
  // Fibonacci e Gann
  | 'fiboext' | 'fibotempo' | 'fibotempotend' | 'fibocirculos' | 'fiboarcos' | 'fibofan' | 'gannfan' | 'ganncaixa'
  | 'fibocanal' | 'fiboespiral' | 'fibocunha' | 'gannquadrado' | 'gannquadradofixo'
  | 'pitchfork' | 'schiff' | 'schiffmod' | 'pitchforkint' | 'pitchfan'
  // Padrões, ondas e ciclos
  | 'xabcd' | 'cypher' | 'abcd' | 'ombros' | 'triangulopad' | 'tresimpulsos'
  | 'elliott5' | 'elliottabc' | 'elliotttri' | 'elliottwxy' | 'elliottwxyxz' | 'ciclostempo' | 'senoide'
  // Previsão e medição
  | 'intervalopreco' | 'intervalodatas' | 'previsao' | 'projecao' | 'padraobarras' | 'ghostfeed' | 'perfilvolume' | 'setor'
  // Formas
  | 'circulo' | 'elipse' | 'triangulo' | 'arco' | 'curva' | 'curvadupla' | 'retrodado' | 'caminho' | 'polilinha' | 'pincel' | 'marcador'
  // Anotações
  | 'nota' | 'etiquetapreco' | 'setacima' | 'setabaixo' | 'setaesq' | 'setadir' | 'marcadorseta' | 'bandeira'
  | 'textoancorado' | 'notapreco' | 'notaancorada' | 'balao' | 'comentario' | 'placa' | 'pin' | 'tabela' | 'ideia'
  // Ícones, stickers e emojis (o símbolo vai no texto)
  | 'icone' | 'sticker'

export type FerramentaDesenho = FerramentaClassica | FerramentaPontos

/** Estilo opcional de cada desenho (a barra do desenho selecionado muda-o). */
export interface EstiloDesenho {
  cor?: string; w?: number; tr?: boolean
  /** Árvore de objetos: nome, pasta, oculto e bloqueado por desenho. */
  nome?: string; grupo?: string; oculto?: boolean; bloq?: boolean
  /** Visibilidade por temporalidade (vazio/ausente = em todas). */
  tfs?: string[]
  /** Definições do desenho (16/12, como no TradingView): estilo da linha, fundo e opacidade, prolongar,
   *  níveis editáveis (Fibonacci, Caixa de Gann), inverter, preços/rótulos e texto. Tudo opcional:
   *  ausente = o aspecto de sempre. */
  est?: 'solido' | 'tracejado' | 'pontilhado'
  fundo?: string
  opac?: number
  ext?: 'nao' | 'esq' | 'dir' | 'ambos'
  niveis?: NivelDesenho[]
  inv?: boolean
  semPrecos?: boolean
  semRotulos?: boolean
  /** Níveis em percentagem (61.8%) em vez de valores (0.618), como a opção «Levels» do TV. */
  nivPct?: boolean
  corTexto?: string
  tamTexto?: number
  negrito?: boolean
  /** Mais definições à TradingView (16/12 tarde, estudo ferramenta a ferramenta num gráfico do TV):
   *  texto em qualquer desenho e o seu alinhamento, itálico, fundo/borda do texto, pontas em seta,
   *  ponto/linha do meio, estatísticas das linhas e entradas da posição longa/curta. */
  rotulo?: string
  alH?: 'esq' | 'centro' | 'dir'
  alV?: 'cima' | 'meio' | 'baixo'
  italico?: boolean
  fundoTexto?: string
  bordaTexto?: string
  pIni?: 'normal' | 'seta'
  pFim?: 'normal' | 'seta'
  meio?: boolean
  estat?: EstatLinha[]
  estatSempre?: boolean
  /** Posição longa/curta: tamanho da conta, risco (em % ou na moeda), cores e modo compacto. */
  conta?: number
  risco?: number
  riscoModo?: 'pct' | 'usd'
  corLucro?: string
  corPerda?: string
  compacto?: boolean
}

export type EstatLinha = 'preco' | 'pct' | 'barras' | 'data' | 'dist' | 'ang'
/** Ferramentas de linha com estatísticas, pontas e ponto do meio (como «Trend line» no TV). */
export const LINHAS_TV = new Set(['tendencia', 'raio', 'alargada', 'seta', 'infolinha', 'angulo'])

/** Posição longa/curta: quantidade e valores a partir da conta e do risco (como no TradingView). */
export function contasPosicao(d: { conta?: number; risco?: number; riscoModo?: 'pct' | 'usd' }, entrada: number, stop: number, alvo: number) {
  const conta = d.conta && d.conta > 0 ? d.conta : 10000
  const risco = d.risco && d.risco > 0 ? d.risco : 1
  const emRisco = d.riscoModo === 'usd' ? risco : (conta * risco) / 100
  const dist = Math.abs(entrada - stop)
  const qtd = dist > 0 ? emRisco / dist : 0
  const ganho = qtd * Math.abs(alvo - entrada)
  return { conta, emRisco, qtd, ganho, rr: dist > 0 ? Math.abs(alvo - entrada) / dist : null }
}

export interface NivelDesenho { v: number; cor: string; on: boolean }

/** Os níveis de origem, como no TradingView (os desligados ficam na lista para se ligarem à mão). */
export const NIVEIS_OMISSAO: Record<'fibo' | 'fiboext' | 'ganncaixa', NivelDesenho[]> = {
  fibo: [
    { v: 0, cor: '#787B86', on: true }, { v: 0.236, cor: '#F23645', on: true }, { v: 0.382, cor: '#FF9800', on: true },
    { v: 0.5, cor: '#4CAF50', on: true }, { v: 0.618, cor: '#089981', on: true }, { v: 0.786, cor: '#00BCD4', on: true },
    { v: 1, cor: '#787B86', on: true }, { v: 1.618, cor: '#2962FF', on: true }, { v: 2.618, cor: '#F23645', on: true },
    { v: 3.618, cor: '#9C27B0', on: true }, { v: 4.236, cor: '#E91E63', on: true },
    { v: 1.272, cor: '#FF9800', on: false }, { v: 1.414, cor: '#F23645', on: false }, { v: 2, cor: '#089981', on: false },
    { v: 2.272, cor: '#FF9800', on: false }, { v: 2.414, cor: '#4CAF50', on: false }, { v: 3, cor: '#00BCD4', on: false },
    { v: 3.272, cor: '#787B86', on: false }, { v: 3.414, cor: '#2962FF', on: false }, { v: 4, cor: '#F23645', on: false },
    { v: 4.272, cor: '#9C27B0', on: false }, { v: 4.414, cor: '#E91E63', on: false }, { v: 4.618, cor: '#FF9800', on: false },
    { v: 4.764, cor: '#089981', on: false },
  ],
  fiboext: [
    { v: 0, cor: '#787B86', on: true }, { v: 0.236, cor: '#F23645', on: true }, { v: 0.382, cor: '#FF9800', on: true },
    { v: 0.5, cor: '#4CAF50', on: true }, { v: 0.618, cor: '#089981', on: true }, { v: 0.786, cor: '#00BCD4', on: true },
    { v: 1, cor: '#787B86', on: true }, { v: 1.272, cor: '#FF9800', on: true }, { v: 1.618, cor: '#2962FF', on: true },
    { v: 2.618, cor: '#F23645', on: true }, { v: 3.618, cor: '#9C27B0', on: true }, { v: 4.236, cor: '#E91E63', on: true },
    { v: 1.414, cor: '#F23645', on: false }, { v: 2, cor: '#089981', on: false }, { v: 3, cor: '#00BCD4', on: false },
  ],
  ganncaixa: [
    { v: 0, cor: '#787B86', on: true }, { v: 0.25, cor: '#FF9800', on: true }, { v: 0.382, cor: '#4CAF50', on: true },
    { v: 0.5, cor: '#089981', on: true }, { v: 0.618, cor: '#00BCD4', on: true }, { v: 0.75, cor: '#2962FF', on: true },
    { v: 1, cor: '#787B86', on: true },
  ],
}
export const temNiveis = (tipo: string): tipo is keyof typeof NIVEIS_OMISSAO => tipo in NIVEIS_OMISSAO

/** Os níveis ligados de um desenho (os seus, ou os de origem), por ordem de valor. */
export function niveisDe(d: { tipo: string; niveis?: NivelDesenho[] }): NivelDesenho[] {
  const base = d.niveis ?? (temNiveis(d.tipo) ? NIVEIS_OMISSAO[d.tipo] : [])
  return base.filter((n) => n.on && Number.isFinite(n.v)).sort((a, b) => a.v - b.v)
}

/** O tracejado do canvas para o estilo da linha. */
export function tracoDe(d: { tr?: boolean; est?: EstiloDesenho['est'] }): number[] {
  const e = d.est ?? (d.tr ? 'tracejado' : 'solido')
  return e === 'tracejado' ? [6, 4] : e === 'pontilhado' ? [1.5, 3] : []
}

export interface PontoDesenho { t: number; p: number }

export type Desenho = EstiloDesenho & (
  | { id: string; tipo: 'horizontal'; p: number }
  | { id: string; tipo: 'vertical'; t: number }
  | { id: string; tipo: 'tendencia' | 'raio' | 'alargada' | 'seta' | 'retangulo' | 'fibo' | 'regua'; a: PontoDesenho; b: PontoDesenho }
  /** Canal paralelo: A–B é a primeira linha; C dá a distância da paralela. */
  | { id: string; tipo: 'canal'; a: PontoDesenho; b: PontoDesenho; c: PontoDesenho }
  /** Posição longa/curta (TradingView): A = entrada, B = stop, C = alvo (só o preço; o fim do caixote é o tempo de C). */
  | { id: string; tipo: 'longa' | 'curta'; a: PontoDesenho; b: PontoDesenho; c: PontoDesenho }
  | { id: string; tipo: 'texto'; a: PontoDesenho; texto: string }
  | { id: string; tipo: FerramentaPontos; pts: PontoDesenho[]; texto?: string }
)

/** Quantos cliques cada ferramenta pede. */
export const CLIQUES: Record<FerramentaDesenho, number> = {
  horizontal: 1, vertical: 1, texto: 1,
  tendencia: 2, raio: 2, alargada: 2, seta: 2, retangulo: 2, fibo: 2, regua: 2,
  canal: 3, longa: 3, curta: 3,
  raioh: 1, cruz: 1, regressao: 2, ciclicas: 2,
  fiboext: 3, fibotempo: 2, fibotempotend: 3, fibocirculos: 2, fiboarcos: 2, fibofan: 2, gannfan: 2, ganncaixa: 2,
  pitchfork: 3, schiff: 3, schiffmod: 3, pitchforkint: 3,
  xabcd: 5, abcd: 4, ombros: 7, triangulopad: 4, tresimpulsos: 7,
  elliott5: 6, elliottabc: 4, elliotttri: 6, elliottwxy: 4, elliottwxyxz: 6,
  intervalopreco: 2, intervalodatas: 2, previsao: 2, projecao: 3,
  circulo: 2, elipse: 2, triangulo: 3, arco: 3, curva: 3, polilinha: 0, pincel: 0, marcador: 0,
  nota: 2, etiquetapreco: 1, setacima: 1, setabaixo: 1, bandeira: 1,
  infolinha: 2, angulo: 2, topoplano: 3, fundoplano: 3, canaldisjunto: 3, vwap: 1,
  fibocanal: 3, fiboespiral: 2, fibocunha: 3, gannquadrado: 2, gannquadradofixo: 1, pitchfan: 3,
  cypher: 5, ciclostempo: 2, senoide: 2,
  padraobarras: 2, ghostfeed: 0, perfilvolume: 2, setor: 3,
  curvadupla: 3, retrodado: 3, caminho: 0,
  setaesq: 1, setadir: 1, marcadorseta: 2,
  textoancorado: 1, notapreco: 2, notaancorada: 1, balao: 2, comentario: 1, placa: 1, pin: 1, tabela: 1, ideia: 1,
  icone: 1, sticker: 1,
}

/** Presos ao ecrã (não ao preço/tempo): t e p guardam a fração de largura e altura (0–1). */
export const ANCORADOS = new Set<FerramentaDesenho>(['textoancorado', 'notaancorada'])

/** Ferramentas que pedem texto ao acabar. */
export const COM_TEXTO = new Set<FerramentaDesenho>([
  'texto', 'nota', 'textoancorado', 'notapreco', 'notaancorada', 'balao', 'comentario', 'placa', 'pin', 'tabela', 'ideia', 'icone', 'sticker',
])

/** Rótulos das ondas e padrões, ponto a ponto (vazio = sem rótulo). */
export const ROTULOS: Partial<Record<FerramentaPontos, string[]>> = {
  xabcd: ['X', 'A', 'B', 'C', 'D'],
  cypher: ['X', 'A', 'B', 'C', 'D'],
  abcd: ['A', 'B', 'C', 'D'],
  ombros: ['', 'Ombro', '', 'Cabeça', '', 'Ombro', ''],
  triangulopad: ['A', 'B', 'C', 'D'],
  tresimpulsos: ['', '1', '', '2', '', '3', ''],
  elliott5: ['(0)', '(1)', '(2)', '(3)', '(4)', '(5)'],
  elliottabc: ['(0)', '(A)', '(B)', '(C)'],
  elliotttri: ['(0)', '(A)', '(B)', '(C)', '(D)', '(E)'],
  elliottwxy: ['(0)', '(W)', '(X)', '(Y)'],
  elliottwxyxz: ['(0)', '(W)', '(X)', '(Y)', '(X)', '(Z)'],
}

/** Níveis da extensão de Fibonacci baseada na tendência (preço = C + (B − A) × nível). */
export const NIVEIS_FIBO_EXT = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618, 2.618, 3.618, 4.236]
/** Sequência das zonas temporais de Fibonacci (em unidades A→B). */
export const SEQ_FIBO_TEMPO = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144]
/** Níveis do tempo de Fibonacci baseado na tendência (a partir de C, em unidades A→B). */
export const NIVEIS_FIBO_TEMPO_TEND = [0, 0.382, 0.5, 0.618, 1, 1.382, 1.618, 2, 2.618, 4.236]
/** Níveis dos círculos, arcos e leque de Fibonacci. */
export const NIVEIS_FIBO_CIRC = [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]
export const NIVEIS_FIBO_FAN = [0.25, 0.382, 0.5, 0.618, 0.75]
/** Ângulos do leque de Gann, em preço por tempo relativo à 1×1 (A→B). */
export const ANGULOS_GANN: Array<[string, number]> = [
  ['8×1', 8], ['4×1', 4], ['3×1', 3], ['2×1', 2], ['1×1', 1], ['1×2', 1 / 2], ['1×3', 1 / 3], ['1×4', 1 / 4], ['1×8', 1 / 8],
]

/** Preços dos níveis da extensão de Fibonacci (A, B = impulso; C = fim da correção). */
export function niveisFiboExt(a: number, b: number, c: number): Array<{ nivel: number; preco: number }> {
  return NIVEIS_FIBO_EXT.map((nivel) => ({ nivel, preco: c + (b - a) * nivel }))
}

/** Reta de regressão linear (mínimos quadrados) e desvio-padrão dos resíduos. x = índice da vela. */
export function regressaoLinear(valores: number[]): { declive: number; origem: number; desvio: number } | null {
  const n = valores.length
  if (n < 2) return null
  let sx = 0, sy = 0, sxx = 0, sxy = 0
  valores.forEach((v, i) => { sx += i; sy += v; sxx += i * i; sxy += i * v })
  const den = n * sxx - sx * sx
  if (!den) return null
  const declive = (n * sxy - sx * sy) / den
  const origem = (sy - declive * sx) / n
  const desvio = Math.sqrt(valores.reduce((s, v, i) => s + (v - (origem + declive * i)) ** 2, 0) / n)
  return { declive, origem, desvio }
}

/**
 * VWAP ancorado: a partir do índice `inicio`, Σ(preço típico × volume) ÷ Σ volume, vela a vela.
 * Sem volume (0) cada vela pesa 1 (média do preço típico).
 */
export function vwapAncorado(velas: Array<{ high: number; low: number; close: number; volume?: number }>, inicio: number): number[] {
  const out: number[] = []
  let pv = 0, v = 0
  for (let i = Math.max(0, inicio); i < velas.length; i++) {
    const c = velas[i]
    const tp = (c.high + c.low + c.close) / 3
    const vol = c.volume && c.volume > 0 ? c.volume : 1
    pv += tp * vol; v += vol
    out.push(pv / v)
  }
  return out
}

/**
 * Perfil de volume de intervalo fixo: divide [min, max] em `linhas` faixas e soma o volume de cada
 * vela pelas faixas que ela toca (repartido por igual). Devolve as faixas e o POC (faixa de maior volume).
 */
export function perfilVolume(velas: Array<{ high: number; low: number; close: number; open?: number; volume?: number }>, linhas = 24):
  { min: number; max: number; faixas: Array<{ de: number; ate: number; vol: number; sobe: number }>; poc: number } | null {
  if (!velas.length) return null
  const min = Math.min(...velas.map((c) => c.low)), max = Math.max(...velas.map((c) => c.high))
  if (!(max > min)) return null
  const passo = (max - min) / linhas
  const faixas = Array.from({ length: linhas }, (_, i) => ({ de: min + i * passo, ate: min + (i + 1) * passo, vol: 0, sobe: 0 }))
  for (const c of velas) {
    const vol = c.volume && c.volume > 0 ? c.volume : 1
    const i1 = Math.max(0, Math.min(linhas - 1, Math.floor((c.low - min) / passo)))
    const i2 = Math.max(0, Math.min(linhas - 1, Math.floor((c.high - min) / passo)))
    const parte = vol / (i2 - i1 + 1)
    const alta = c.open == null || c.close >= c.open
    for (let i = i1; i <= i2; i++) { faixas[i].vol += parte; if (alta) faixas[i].sobe += parte }
  }
  let poc = 0
  faixas.forEach((f, i) => { if (f.vol > faixas[poc].vol) poc = i })
  return { min, max, faixas, poc }
}

/** Ângulo (graus) de uma linha no ecrã; positivo a subir. */
export function anguloEcra(x1: number, y1: number, x2: number, y2: number): number {
  return (Math.atan2(y1 - y2, x2 - x1) * 180) / Math.PI
}

/** Razão de Fibonacci entre duas pernas (|perna2| ÷ |perna1|), para os rótulos dos padrões. */
export function razao(p1: number, p2: number, p3: number): number | null {
  const l1 = Math.abs(p2 - p1)
  return l1 > 0 ? Math.abs(p3 - p2) / l1 : null
}

/** Os pontos-âncora de qualquer desenho (por ordem), para mover, editar e selecionar. */
export function pontosDe(d: Desenho): PontoDesenho[] {
  if (d.tipo === 'horizontal') return [{ t: 0, p: d.p }]
  if (d.tipo === 'vertical') return [{ t: d.t, p: 0 }]
  if ('pts' in d) return d.pts
  if (d.tipo === 'texto') return [d.a]
  if ('c' in d) return [d.a, d.b, d.c]
  return [d.a, d.b]
}

/** O mesmo desenho com outros pontos (mesma ordem de pontosDe). */
export function comPontos(d: Desenho, pts: PontoDesenho[]): Desenho {
  if (d.tipo === 'horizontal') return { ...d, p: pts[0].p }
  if (d.tipo === 'vertical') return { ...d, t: pts[0].t }
  if ('pts' in d) return { ...d, pts }
  if (d.tipo === 'texto') return { ...d, a: pts[0] }
  if ('c' in d) return { ...d, a: pts[0], b: pts[1], c: pts[2] }
  return { ...d, a: pts[0], b: pts[1] } as Desenho
}

/**
 * Pegas à TradingView (17/12, pedido do Ricardo: «o arrastar, as percentagens, os valores, os
 * dimensionamentos»). Cada pega tem uma chave que diz o que mexe:
 *  - `i:k`     o ponto k inteiro (tempo e preço);
 *  - `c:T:P`   caixas (retângulo, régua…): o tempo do ponto T e o preço do ponto P (`-` = não mexe),
 *              o que dá os 4 cantos e os 4 meios das arestas do TV;
 *  - `pos:e|s|a|r` posição longa/curta: entrada, stop, alvo (só o preço) e aresta direita (só o tempo).
 */
export const CAIXA8 = new Set<string>(['retangulo', 'regua', 'elipse', 'ganncaixa', 'intervalopreco', 'intervalodatas'])

/** Limita v a [a, b] (por qualquer ordem). */
const prender = (v: number, a: number, b: number) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b))

/** O desenho depois de arrastar a pega `chave` até ao ponto q. */
export function arrastarPega(d: Desenho, chave: string, q: PontoDesenho): Desenho {
  if ((d.tipo === 'longa' || d.tipo === 'curta') && chave.startsWith('pos:')) {
    const longa = d.tipo === 'longa'
    const k = chave.slice(4)
    if (k === 'e') {
      // A entrada fica sempre entre o stop e o alvo (como no TV); a aresta direita não passa para trás.
      const p = prender(q.p, d.b.p, d.c.p)
      return { ...d, a: { t: d.c.t > d.a.t && q.t >= d.c.t ? d.a.t : q.t, p } }
    }
    if (k === 's') return { ...d, b: { t: d.b.t, p: longa ? Math.min(q.p, d.a.p) : Math.max(q.p, d.a.p) } }
    if (k === 'a') return { ...d, c: { t: d.c.t, p: longa ? Math.max(q.p, d.a.p) : Math.min(q.p, d.a.p) } }
    if (k === 'r') return q.t > d.a.t ? { ...d, c: { t: q.t, p: d.c.p } } : d
    return d
  }
  const pts = pontosDe(d).slice()
  if (chave.startsWith('c:')) {
    const [, T, P] = chave.split(':')
    const it = T === '-' ? -1 : Number(T), ip = P === '-' ? -1 : Number(P)
    if (pts[it]) pts[it] = { ...pts[it], t: q.t }
    if (pts[ip]) pts[ip] = { ...pts[ip], p: q.p }
    return comPontos(d, pts)
  }
  const k = Number(chave.startsWith('i:') ? chave.slice(2) : chave)
  if (!Number.isInteger(k) || !pts[k]) return d
  pts[k] = q
  return comPontos(d, pts)
}

/** Rótulo de um nível de Fibonacci/Gann: 0.618 ou 61.8% (opção «Níveis em percentagem»). */
export function rotuloNivel(v: number, pct?: boolean): string {
  return pct ? `${Number((v * 100).toFixed(2))}%` : String(v)
}

/** Duração como no TV: «45m», «3h 20m», «2d 4h». */
export function fmtDuracao(seg: number): string {
  const s = Math.abs(seg)
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.round((s % 3600) / 60)
  return d ? `${d}d${h ? ` ${h}h` : ''}` : h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`
}

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
/** Data da etiqueta no eixo do tempo (como o TV: «Ter 16 Dez '26 14:30»), na hora do eixo (UTC das velas). */
export function fmtTempoEixo(t: number, comHora = true): string {
  const x = new Date(t * 1000)
  const p2 = (n: number) => String(n).padStart(2, '0')
  const data = `${DIAS[x.getUTCDay()]} ${x.getUTCDate()} ${MESES[x.getUTCMonth()]} '${String(x.getUTCFullYear()).slice(2)}`
  return comHora ? `${data} ${p2(x.getUTCHours())}:${p2(x.getUTCMinutes())}` : data
}

/** Variação entre dois preços como no TV: diferença, % e ticks («−2.13 (−0.08%) −213»). */
export function variacao(de: number, para: number, tick: number) {
  const dif = para - de
  return { dif, pct: de ? (dif / de) * 100 : 0, ticks: tick > 0 ? Math.round(dif / tick) : 0 }
}

/** Desloca o desenho inteiro (arrastar). */
export function moverDesenho(d: Desenho, dt: number, dp: number): Desenho {
  return comPontos(d, pontosDe(d).map((q) => ({ t: q.t + dt, p: q.p + dp })))
}

/** Cópia com novo id, ligeiramente deslocada (clonar). */
export function clonarDesenho(d: Desenho, dp = 0): Desenho {
  return { ...moverDesenho(d, 0, dp), id: novoId() }
}

/** Distância de um ponto a um segmento, em píxeis. */
export function distSegmento(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1
  const l2 = dx * dx + dy * dy
  const k = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0
  return Math.hypot(px - (x1 + k * dx), py - (y1 + k * dy))
}

/** Pincel: descarta pontos a menos de `minPx` do anterior e limita o total. */
export function simplificarTraco<T extends { x: number; y: number }>(pts: T[], minPx = 3, max = 400): T[] {
  const out: T[] = []
  for (const q of pts) {
    const u = out[out.length - 1]
    if (!u || Math.hypot(q.x - u.x, q.y - u.y) >= minPx) out.push(q)
  }
  if (out.length <= max) return out
  const passo = out.length / max
  return Array.from({ length: max }, (_, i) => out[Math.floor(i * passo)])
}

/** Risco:retorno de uma posição desenhada (alvo ÷ stop, em distância ao preço de entrada). */
export function riscoRetorno(entrada: number, stop: number, alvo: number): number | null {
  const r = Math.abs(entrada - stop)
  return r > 0 ? Math.abs(alvo - entrada) / r : null
}

/** Preço da linha A–B no tempo t (prolongada para os dois lados). */
export function precoNaLinha(a: PontoDesenho, b: PontoDesenho, t: number): number {
  return b.t === a.t ? b.p : a.p + ((b.p - a.p) * (t - a.t)) / (b.t - a.t)
}

/** Os níveis clássicos da retração de Fibonacci (0 = ponto B, 1 = ponto A). */
export const NIVEIS_FIBO = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

/** Preço de cada nível entre A (início do movimento) e B (fim). */
export function niveisFibo(a: number, b: number): Array<{ nivel: number; preco: number }> {
  return NIVEIS_FIBO.map((nivel) => ({ nivel, preco: b - (b - a) * nivel }))
}

let seq = 0
const novoId = () => `${Date.now().toString(36)}${(seq++).toString(36)}`

/** O desenho que os cliques dados completam, ou null se ainda faltam cliques. */
export function criarDesenho(ferramenta: FerramentaDesenho, pontos: PontoDesenho[], texto = ''): Desenho | null {
  const precisa = CLIQUES[ferramenta]
  if (precisa === 0) {
    // Livres: polilinha precisa de 2 pontos; pincel/marcador também.
    return pontos.length >= 2 ? { id: novoId(), tipo: ferramenta as FerramentaPontos, pts: pontos.slice(0, 400) } : null
  }
  if (pontos.length < precisa) return null
  if (!CLASSICAS.has(ferramenta)) {
    const tx = texto.trim().slice(0, 120)
    if (COM_TEXTO.has(ferramenta) && !tx) return null
    return { id: novoId(), tipo: ferramenta as FerramentaPontos, pts: pontos.slice(0, precisa), ...(tx ? { texto: tx } : {}) }
  }
  const [a, b, c] = pontos
  if (ferramenta === 'horizontal') return { id: novoId(), tipo: 'horizontal', p: a.p }
  if (ferramenta === 'vertical') return { id: novoId(), tipo: 'vertical', t: a.t }
  if (ferramenta === 'texto') return texto.trim() ? { id: novoId(), tipo: 'texto', a, texto: texto.trim().slice(0, 80) } : null
  if (ferramenta === 'canal' || ferramenta === 'longa' || ferramenta === 'curta') return { id: novoId(), tipo: ferramenta, a, b, c }
  return { id: novoId(), tipo: ferramenta as "tendencia", a, b }
}

const chave = (symbol: string) => `mtm_desenhos:${symbol}`

/** Lê os desenhos guardados; um valor estragado dá lista vazia, nunca um gráfico partido. */
export function lerDesenhos(symbol: string, armazem: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): Desenho[] {
  try {
    const v = JSON.parse(armazem?.getItem(chave(symbol)) ?? '[]')
    return Array.isArray(v) ? v.filter(valido) : []
  } catch { return [] }
}

export function guardarDesenhos(symbol: string, desenhos: Desenho[], armazem: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage) {
  try { armazem?.setItem(chave(symbol), JSON.stringify(desenhos.slice(-200))) } catch { /* cheio ou bloqueado */ }
}

const CLASSICAS = new Set<string>(['horizontal', 'vertical', 'tendencia', 'raio', 'alargada', 'seta', 'retangulo', 'canal', 'fibo', 'regua', 'longa', 'curta', 'texto'])
const DOIS = new Set<string>(['tendencia', 'raio', 'alargada', 'seta', 'retangulo', 'fibo', 'regua'])
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const ponto = (x: unknown) => !!x && num((x as PontoDesenho).t) && num((x as PontoDesenho).p)
function valido(d: unknown): d is Desenho {
  const x = d as Desenho
  if (!x || typeof x.id !== 'string') return false
  if (x.tipo === 'horizontal') return num(x.p)
  if (x.tipo === 'vertical') return num(x.t)
  if (x.tipo === 'canal' || x.tipo === 'longa' || x.tipo === 'curta') return ponto(x.a) && ponto(x.b) && ponto(x.c)
  if (DOIS.has(x.tipo)) return ponto((x as { a: unknown }).a) && ponto((x as { b: unknown }).b)
  if (x.tipo === 'texto') return ponto(x.a) && typeof x.texto === 'string'
  if (x.tipo in CLIQUES && !CLASSICAS.has(x.tipo)) {
    const pts = (x as { pts?: unknown }).pts
    return Array.isArray(pts) && pts.length >= (CLIQUES[x.tipo as FerramentaDesenho] || 2) && pts.every(ponto)
  }
  return false
}
