/**
 * DEFINIÇÕES DO GRÁFICO do MTM Charts (16/12, pedido do Ricardo) — o «Definições» do TradingView:
 * velas, grelha, mira, linha do último preço, marca de água, escalas, tempo. Guardadas no browser
 * (prefixo mtmcharts_, por isso vão para a conta com o resto do estado) e aplicadas em direto a
 * todos os gráficos abertos por um evento da janela.
 */
export interface DefinicoesGrafico {
  sobe: string
  desce: string
  contorno: boolean
  pavio: boolean
  /** Cores próprias do contorno e do pavio, como no TradingView ('' = a do corpo). */
  contornoSobe: string
  contornoDesce: string
  pavioSobe: string
  pavioDesce: string
  grelhaV: boolean
  grelhaH: boolean
  /** 0 normal, 1 íman (cola no OHLC), 3 íman forte, 2 livre. Valores do CrosshairMode. */
  mira: 0 | 1 | 2 | 3
  linhaPreco: boolean
  marcaAgua: boolean
  /** Fundo do gráfico ('' = o do tema). */
  fundo: string
  /** Espaço à direita da última vela, em barras. */
  margemDireita: number
  segundos: boolean
  /** Contagem decrescente para o fecho da vela no eixo (como no TradingView). */
  contagem: boolean
  // ── Símbolo ──
  /** Corpo das velas pintado (desligado = velas ocas). */
  corpo: boolean
  /** Casas decimais na escala ('' = as do símbolo). */
  precisao: "" | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8"
  /** Fuso horário dos eixos e da legenda ('' = o do browser). */
  fuso: string
  // ── Linha de estado ──
  legenda: boolean
  legendaVariacao: boolean
  botoesCompraVenda: boolean
  // ── Escalas e linhas ──
  fechoAnterior: boolean
  maxMinVisiveis: boolean
  formatoHoras: "24" | "12"
  diaDaSemana: boolean
  // ── Tela ──
  /** Segunda cor do fundo (gradiente vertical; '' = fundo liso). */
  fundo2: string
  corGrelha: string
  corMira: string
  /** 0 contínua, 1 pontilhada, 2 tracejada, 3 tracejado largo, 4 pontilhado esparso. */
  estiloMira: 0 | 1 | 2 | 3 | 4
  corTexto: string
  tamanhoTexto: number
  margemTopo: number
  margemBaixo: number
  // ── Negociação ──
  posicoesOrdens: boolean
  /** Negociações já feitas (entradas/saídas) no gráfico. Ocultas por omissão (17/12, Ricardo). */
  historicoNegociacao: boolean
  /** O que cada saída mostra: só a marca, pontos, pips ou saldo. */
  historicoModo: "marcas" | "pontos" | "pips" | "saldo"
  // ── Alertas ──
  linhasAlertas: boolean
  soAlertasAtivos: boolean
  // ── Orderflow e previsões (19/12) — calculados por nós na VPS (lib/mtmcharts/orderflow.ts) ──
  ofDelta: boolean
  ofCvd: boolean
  ofPerfil: boolean
  ofFootprint: boolean
  ofPerfilModo: "visivel" | "dia"
  prevCone: boolean
  prevRegressao: boolean
  /** velas para a frente nas previsões */
  prevHorizonte: number
}

export const CHAVE_DEFINICOES = "mtmcharts_definicoes"
export const EVENTO_DEFINICOES = "mtmcharts-definicoes"
export const DEFINICOES_OMISSAO: DefinicoesGrafico = {
  sobe: "#26A69A", desce: "#EF5350", contorno: false, pavio: true,
  contornoSobe: "", contornoDesce: "", pavioSobe: "", pavioDesce: "", grelhaV: true, grelhaH: true,
  mira: 0, linhaPreco: true, marcaAgua: true, fundo: "", margemDireita: 6, segundos: false, contagem: true,
  corpo: true, precisao: "", fuso: "",
  legenda: true, legendaVariacao: true, botoesCompraVenda: true,
  fechoAnterior: false, maxMinVisiveis: false, formatoHoras: "24", diaDaSemana: true,
  fundo2: "", corGrelha: "", corMira: "", estiloMira: 3, corTexto: "", tamanhoTexto: 12, margemTopo: 10, margemBaixo: 8,
  posicoesOrdens: true, historicoNegociacao: false, historicoModo: "marcas",
  linhasAlertas: true, soAlertasAtivos: true,
  ofDelta: false, ofCvd: false, ofPerfil: false, ofFootprint: false, ofPerfilModo: "visivel",
  prevCone: false, prevRegressao: false, prevHorizonte: 30,
}

/** Fusos que o TradingView mostra primeiro (há mais; estes cobrem os mercados que seguimos). */
export const FUSOS: Array<[string, string]> = [
  ["", "Do browser"], ["UTC", "UTC"], ["Europe/Lisbon", "(UTC+0) Lisboa"], ["Europe/London", "(UTC+0) Londres"],
  ["Europe/Madrid", "(UTC+1) Madrid"], ["Europe/Paris", "(UTC+1) Paris"], ["Europe/Berlin", "(UTC+1) Frankfurt"],
  ["Europe/Zurich", "(UTC+1) Zurique"], ["Europe/Athens", "(UTC+2) Atenas"], ["Europe/Moscow", "(UTC+3) Moscovo"],
  ["Asia/Dubai", "(UTC+4) Dubai"], ["Asia/Kolkata", "(UTC+5:30) Calcutá"], ["Asia/Singapore", "(UTC+8) Singapura"],
  ["Asia/Hong_Kong", "(UTC+8) Hong Kong"], ["Asia/Shanghai", "(UTC+8) Xangai"], ["Asia/Tokyo", "(UTC+9) Tóquio"],
  ["Australia/Sydney", "(UTC+10) Sydney"], ["Pacific/Auckland", "(UTC+12) Auckland"],
  ["America/Sao_Paulo", "(UTC-3) São Paulo"], ["America/New_York", "(UTC-5) Nova Iorque"], ["America/Chicago", "(UTC-6) Chicago"],
  ["America/Denver", "(UTC-7) Denver"], ["America/Los_Angeles", "(UTC-8) Los Angeles"],
]

/** Formata um instante (segundos UTC) no fuso escolhido, como o eixo do tempo do TradingView. */
export function formatarTempo(seg: number, d: Pick<DefinicoesGrafico, "fuso" | "formatoHoras" | "diaDaSemana" | "segundos">, modo: "completo" | "ano" | "mes" | "dia" | "hora" | "segundos" = "completo"): string {
  const tz = d.fuso || undefined
  const h12 = d.formatoHoras === "12"
  const data = new Date(seg * 1000)
  try {
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-PT", { timeZone: tz, ...o }).format(data)
    if (modo === "ano") return f({ year: "numeric" })
    if (modo === "mes") return f({ month: "short" })
    if (modo === "dia") return f({ day: "numeric" })
    if (modo === "hora") return f({ hour: "2-digit", minute: "2-digit", hour12: h12 })
    if (modo === "segundos") return f({ hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: h12 })
    return f({ ...(d.diaDaSemana ? { weekday: "short" } : {}), day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", ...(d.segundos ? { second: "2-digit" } : {}), hour12: h12 })
  } catch {
    return data.toISOString().slice(0, 16).replace("T", " ")
  }
}

export function lerDefinicoes(): DefinicoesGrafico {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_DEFINICOES) || "null")
    return v && typeof v === "object" ? { ...DEFINICOES_OMISSAO, ...v } : DEFINICOES_OMISSAO
  } catch { return DEFINICOES_OMISSAO }
}

export function gravarDefinicoes(d: DefinicoesGrafico) {
  try { localStorage.setItem(CHAVE_DEFINICOES, JSON.stringify(d)) } catch { /* ok */ }
  try { window.dispatchEvent(new Event(EVENTO_DEFINICOES)) } catch { /* ok */ }
}

/**
 * MODELOS das definições (o «Template» do TradingView): conjuntos com nome que se aplicam de uma vez.
 * Também vão para a conta (prefixo mtmcharts_). 16/12: semeado com o aspecto do TradingView do Ricardo.
 */
export const CHAVE_MODELOS_DEFINICOES = "mtmcharts_modelos_definicoes"
export type ModelosDefinicoes = Record<string, Partial<DefinicoesGrafico>>

export function lerModelosDefinicoes(): ModelosDefinicoes {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_MODELOS_DEFINICOES) || "null")
    return v && typeof v === "object" && !Array.isArray(v) ? v as ModelosDefinicoes : {}
  } catch { return {} }
}

export function gravarModelosDefinicoes(m: ModelosDefinicoes) {
  try { localStorage.setItem(CHAVE_MODELOS_DEFINICOES, JSON.stringify(m)) } catch { /* cheio */ }
}

/** Aplica um modelo por cima das de origem (o que o modelo não diz fica como de origem). */
export const aplicarModelo = (m: Partial<DefinicoesGrafico>): DefinicoesGrafico => ({ ...DEFINICOES_OMISSAO, ...m })
