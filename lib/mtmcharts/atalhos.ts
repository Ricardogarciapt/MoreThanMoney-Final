/**
 * ATALHOS DE TECLADO DO MTM CHARTS (17/12, pedido do Ricardo): «todos os atalhos de teclado do
 * TradingView replicados no MTM Charts, o Espaço e todos os outros».
 *
 * Um só ouvinte (na app) traduz a tecla numa ação com `acaoDaTecla`. As ações da app (listas,
 * disposição, alertas…) trata-as a própria app; as do gráfico e dos desenhos vão por um evento
 * da janela (EVENTO_ATALHO) e só as aplica o gráfico ATIVO (o do contorno dourado).
 *
 * Teclas pelo `code` (posição física), não pelo `key`: no Mac, ⌥T dá «†» em `key`.
 * Ctrl e ⌘ valem o mesmo. Puro; testes em __tests__/atalhos.check.ts.
 */

export type AcaoApp =
  | "pesquisa_rapida" | "indicadores" | "carregar_layout" | "gravar_layout" | "alerta" | "janela_dados"
  | "lista_juntar" | "lista_escolher" | "lista_trocar" | "lista_seguinte" | "lista_anterior"
  | "grafico_seguinte" | "grafico_anterior" | "maximizar" | "ecra_inteiro"
  | "partilhar_link" | "imagem_gravar" | "imagem_copiar"
  | "painel_ordem" | "dom" | "comprar_mercado" | "vender_mercado" | "comprar_limite" | "vender_limite"
  | "sessoes" | "ajuda"

export type AcaoGrafico =
  | "repor_vista" | "escala_inv" | "escala_log" | "escala_pct" | "ir_para_data"
  | "barra_esq" | "barra_dir" | "mais_esq" | "mais_dir" | "primeira" | "ultima" | "zoom_mais" | "zoom_menos"
  | "replay_play" | "replay_passo" | "temporalidade"

export type AcaoDesenho =
  | "f_tendencia" | "f_horizontal" | "f_raioh" | "f_vertical" | "f_cruz" | "f_fibo" | "f_retangulo"
  | "ocultar_desenhos" | "copiar_desenho" | "colar_desenho"
  | "mover_esq" | "mover_dir" | "mover_cima" | "mover_baixo"

export type Acao = AcaoApp | AcaoGrafico | AcaoDesenho

export interface Tecla { key: string; code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }
export interface ContextoTecla {
  /** Há um desenho selecionado no gráfico ativo (as setas movem-no em vez de mexer no tempo). */
  desenhoSelecionado?: boolean
  /** Há mais de um gráfico na disposição (Tab muda de gráfico). */
  variosGraficos?: boolean
  /** O painel da lista de observação está aberto (↑/↓ mudam de símbolo, como no TV). */
  listaAberta?: boolean
  /** Há um desenho copiado (Ctrl+V cola-o; sem ele, Ctrl+C/V ficam para o texto). */
  desenhoCopiado?: boolean
}

const DESENHO_ALT: Record<string, AcaoDesenho> = {
  KeyT: "f_tendencia", KeyH: "f_horizontal", KeyJ: "f_raioh", KeyV: "f_vertical", KeyC: "f_cruz", KeyF: "f_fibo",
}

/** A ação da tecla, ou null se não for atalho (deixa-se a tecla seguir). */
export function acaoDaTecla(e: Tecla, ctx: ContextoTecla = {}): Acao | null {
  const ctrl = e.ctrlKey || e.metaKey
  const { altKey: alt, shiftKey: shift, code } = e

  // Ctrl/⌘ + …
  if (ctrl && alt && !shift) {
    if (code === "KeyH") return "ocultar_desenhos"
    if (code === "KeyS") return "imagem_gravar"
    if (code === "KeyW") return "lista_escolher"
    return null
  }
  if (ctrl && shift && !alt) {
    if (code === "KeyS") return "imagem_copiar"
    return null
  }
  if (ctrl && !alt && !shift) {
    if (code === "KeyK") return "pesquisa_rapida"
    if (code === "KeyS") return "gravar_layout"
    if (code === "KeyC") return ctx.desenhoSelecionado ? "copiar_desenho" : null
    if (code === "KeyV") return ctx.desenhoCopiado ? "colar_desenho" : null
    if (code === "ArrowUp") return "zoom_mais"
    if (code === "ArrowDown") return "zoom_menos"
    if (code === "ArrowLeft") return "mais_esq"
    if (code === "ArrowRight") return "mais_dir"
    return null
  }
  if (ctrl) return null

  // Alt/⌥ + Shift + …
  if (alt && shift) {
    if (code === "KeyR") return "f_retangulo"
    if (code === "KeyB") return "comprar_limite"
    if (code === "KeyS") return "vender_limite"
    if (code === "KeyE") return "sessoes"
    if (code === "ArrowLeft") return "primeira"
    if (code === "ArrowRight") return "ultima"
    return null
  }
  // Alt/⌥ + …
  if (alt) {
    if (DESENHO_ALT[code]) return DESENHO_ALT[code]
    if (code === "KeyA") return "alerta"
    if (code === "KeyR") return "repor_vista"
    if (code === "KeyI") return "escala_inv"
    if (code === "KeyL") return "escala_log"
    if (code === "KeyP") return "escala_pct"
    if (code === "KeyG") return "ir_para_data"
    if (code === "KeyS") return "partilhar_link"
    if (code === "KeyD") return "janela_dados"
    if (code === "KeyW") return "lista_juntar"
    if (code === "Enter" || code === "NumpadEnter") return "maximizar"
    if (code === "ArrowLeft") return "mais_esq"
    if (code === "ArrowRight") return "mais_dir"
    return null
  }
  // Shift + …
  if (shift) {
    if (code === "KeyF") return "ecra_inteiro"
    if (code === "KeyW") return "lista_trocar"
    if (code === "KeyT") return "painel_ordem"
    if (code === "KeyD") return "dom"
    if (code === "KeyB") return "comprar_mercado"
    if (code === "KeyS") return "vender_mercado"
    if (code === "Space") return "lista_anterior"
    if (code === "Tab") return ctx.variosGraficos ? "grafico_anterior" : null
    if (code === "ArrowDown") return "replay_play"
    if (code === "ArrowRight") return "replay_passo"
    if (e.key === "?") return "ajuda"
    // Teclado português: «/» é Shift+7.
    if (e.key === "/") return "indicadores"
    return null
  }
  // Sem modificadores
  if (e.key === "/") return "indicadores"
  if (e.key === ".") return "carregar_layout"
  if (e.key === ",") return "temporalidade"
  if (e.key === "?") return "ajuda"
  if (code === "Space") return "lista_seguinte"
  if (code === "Tab") return ctx.variosGraficos ? "grafico_seguinte" : null
  if (code === "ArrowLeft") return ctx.desenhoSelecionado ? "mover_esq" : "barra_esq"
  if (code === "ArrowRight") return ctx.desenhoSelecionado ? "mover_dir" : "barra_dir"
  if (code === "ArrowUp") return ctx.desenhoSelecionado ? "mover_cima" : ctx.listaAberta ? "lista_anterior" : null
  if (code === "ArrowDown") return ctx.desenhoSelecionado ? "mover_baixo" : ctx.listaAberta ? "lista_seguinte" : null
  return null
}

const GRAFICO = new Set<Acao>(["repor_vista", "escala_inv", "escala_log", "escala_pct", "ir_para_data", "barra_esq", "barra_dir", "mais_esq", "mais_dir", "primeira", "ultima", "zoom_mais", "zoom_menos", "replay_play", "replay_passo", "temporalidade"])
const DESENHO = new Set<Acao>(["f_tendencia", "f_horizontal", "f_raioh", "f_vertical", "f_cruz", "f_fibo", "f_retangulo", "ocultar_desenhos", "copiar_desenho", "colar_desenho", "mover_esq", "mover_dir", "mover_cima", "mover_baixo"])
export const eAcaoGrafico = (a: Acao): a is AcaoGrafico => GRAFICO.has(a)
export const eAcaoDesenho = (a: Acao): a is AcaoDesenho => DESENHO.has(a)

/** Ferramenta de desenho de cada atalho (nomes de lib/webtrader/desenhos.ts). */
export const FERRAMENTA_DO_ATALHO: Partial<Record<AcaoDesenho, string>> = {
  f_tendencia: "tendencia", f_horizontal: "horizontal", f_raioh: "raioh", f_vertical: "vertical", f_cruz: "cruz", f_fibo: "fibo", f_retangulo: "retangulo",
}

// ── Ligação entre a app e o gráfico ativo ────────────────────────────────────────────────────────
export const EVENTO_ATALHO = "mtmcharts-atalho"
export interface PedidoAtalho { acao: AcaoGrafico | AcaoDesenho }

let graficoAtivo: unknown = null
/** A app diz qual é o gráfico ativo (o objeto `chart` do lightweight-charts). */
export function definirGraficoAtivo(chart: unknown) { graficoAtivo = chart }
/** Este gráfico deve reagir? Sem gráfico ativo definido (fora do MTM Charts), reage. */
export function eGraficoAtivo(chart: unknown) { return graficoAtivo == null || chart === graficoAtivo }

const selecoes = new Map<unknown, boolean>()
/** Os desenhos dizem se há um selecionado no seu gráfico (as setas passam a movê-lo). */
export function marcarSelecaoDesenho(chart: unknown, sel: boolean) { if (sel) selecoes.set(chart, true); else selecoes.delete(chart) }
export function haDesenhoSelecionadoNoAtivo() { return graficoAtivo != null ? selecoes.has(graficoAtivo) : selecoes.size > 0 }

/** Memória do Ctrl+C dos desenhos (serve para colar noutro gráfico ou noutro símbolo). */
let copiado: unknown = null
export function copiarDesenho(d: unknown) { copiado = d }
export function desenhoCopiado<T>(): T | null { return copiado as T | null }

// ── Lista para a ajuda («?») e para a pesquisa rápida (Ctrl+K) ──────────────────────────────────
export interface LinhaAtalho { teclas: string; acao: string; id?: Acao }
export interface GrupoAtalhos { nome: string; linhas: LinhaAtalho[] }

export const GRUPOS_ATALHOS: GrupoAtalhos[] = [
  { nome: "Gráfico", linhas: [
    { teclas: "Ctrl+K", acao: "Pesquisa rápida (ações e símbolos)", id: "pesquisa_rapida" },
    { teclas: "/", acao: "Indicadores e estratégias", id: "indicadores" },
    { teclas: ".", acao: "Carregar disposição gravada", id: "carregar_layout" },
    { teclas: "Ctrl+S", acao: "Gravar disposição", id: "gravar_layout" },
    { teclas: "Ctrl+Z / Ctrl+Y", acao: "Desfazer / refazer" },
    { teclas: "Começar a escrever", acao: "Mudar de símbolo" },
    { teclas: "Números ou ,", acao: "Mudar de temporalidade", id: "temporalidade" },
    { teclas: "← / →", acao: "Andar uma vela", id: "barra_esq" },
    { teclas: "Ctrl+← / → ou Alt+← / →", acao: "Andar mais depressa", id: "mais_esq" },
    { teclas: "Alt+Shift+← / →", acao: "Primeira / última vela", id: "ultima" },
    { teclas: "Ctrl+↑ / ↓", acao: "Aproximar / afastar", id: "zoom_mais" },
    { teclas: "Shift+roda do rato", acao: "Andar para os lados" },
    { teclas: "Ctrl+roda do rato", acao: "Aproximar onde está o rato" },
    { teclas: "Alt+G", acao: "Ir para a data", id: "ir_para_data" },
    { teclas: "Alt+R", acao: "Repor a vista do gráfico", id: "repor_vista" },
    { teclas: "Alt+I", acao: "Inverter a escala", id: "escala_inv" },
    { teclas: "Alt+L", acao: "Escala logarítmica", id: "escala_log" },
    { teclas: "Alt+P", acao: "Escala em percentagem", id: "escala_pct" },
    { teclas: "Alt+D", acao: "Janela de dados", id: "janela_dados" },
    { teclas: "Alt+Shift+E", acao: "Mostrar / esconder as sessões", id: "sessoes" },
    { teclas: "Shift+F", acao: "Ecrã inteiro", id: "ecra_inteiro" },
  ] },
  { nome: "Vários gráficos, replay e imagens", linhas: [
    { teclas: "Tab / Shift+Tab", acao: "Gráfico seguinte / anterior", id: "grafico_seguinte" },
    { teclas: "Alt+Enter", acao: "Maximizar / repor o gráfico", id: "maximizar" },
    { teclas: "Shift+↓", acao: "Replay: reproduzir / pausa", id: "replay_play" },
    { teclas: "Shift+→", acao: "Replay: avançar uma vela", id: "replay_passo" },
    { teclas: "Ctrl+Alt+S", acao: "Gravar imagem do gráfico", id: "imagem_gravar" },
    { teclas: "Ctrl+Shift+S", acao: "Copiar imagem do gráfico", id: "imagem_copiar" },
    { teclas: "Alt+S", acao: "Partilhar (link da imagem)", id: "partilhar_link" },
  ] },
  { nome: "Desenhos", linhas: [
    { teclas: "Alt+T", acao: "Linha de tendência", id: "f_tendencia" },
    { teclas: "Alt+H", acao: "Linha horizontal", id: "f_horizontal" },
    { teclas: "Alt+J", acao: "Raio horizontal", id: "f_raioh" },
    { teclas: "Alt+V", acao: "Linha vertical", id: "f_vertical" },
    { teclas: "Alt+C", acao: "Linha cruzada", id: "f_cruz" },
    { teclas: "Alt+F", acao: "Retração de Fibonacci", id: "f_fibo" },
    { teclas: "Alt+Shift+R", acao: "Retângulo", id: "f_retangulo" },
    { teclas: "Ctrl+Alt+H", acao: "Esconder / mostrar todos os desenhos", id: "ocultar_desenhos" },
    { teclas: "Ctrl+C / Ctrl+V", acao: "Copiar / colar o desenho", id: "copiar_desenho" },
    { teclas: "Delete / Backspace", acao: "Apagar o desenho" },
    { teclas: "Setas", acao: "Mover o desenho selecionado", id: "mover_dir" },
    { teclas: "Ctrl+arrastar", acao: "Clonar o desenho" },
    { teclas: "Shift ao desenhar", acao: "Ângulos de 45° / quadrado / círculo" },
    { teclas: "Shift+clique", acao: "Régua (medir)" },
    { teclas: "Esc", acao: "Cancelar / largar a ferramenta" },
  ] },
  { nome: "Lista de observação", linhas: [
    { teclas: "Espaço ou ↓", acao: "Símbolo seguinte", id: "lista_seguinte" },
    { teclas: "Shift+Espaço ou ↑", acao: "Símbolo anterior", id: "lista_anterior" },
    { teclas: "Alt+W", acao: "Juntar o símbolo à lista ativa", id: "lista_juntar" },
    { teclas: "Ctrl+Alt+W", acao: "Escolher a lista", id: "lista_escolher" },
    { teclas: "Shift+W", acao: "Trocar de lista", id: "lista_trocar" },
  ] },
  { nome: "Negociação e alertas", linhas: [
    { teclas: "Shift+T ou F9", acao: "Abrir / fechar o painel de ordem", id: "painel_ordem" },
    { teclas: "Shift+D", acao: "Profundidade de mercado (DOM)", id: "dom" },
    { teclas: "Shift+B / Shift+S", acao: "Comprar / vender a mercado (com confirmação)", id: "comprar_mercado" },
    { teclas: "Alt+Shift+B / S", acao: "Comprar / vender limite", id: "comprar_limite" },
    { teclas: "Alt+A", acao: "Criar alerta", id: "alerta" },
  ] },
  { nome: "Consola Pine", linhas: [
    { teclas: "Ctrl+Enter", acao: "Pôr / atualizar no gráfico" },
    { teclas: "Ctrl+S", acao: "Gravar o script" },
  ] },
  { nome: "Ajuda", linhas: [{ teclas: "?", acao: "Esta lista de atalhos", id: "ajuda" }] },
]
