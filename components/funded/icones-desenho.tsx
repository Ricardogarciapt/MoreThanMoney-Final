/**
 * ÍCONES DAS FERRAMENTAS DE DESENHO (16/12, Ricardo: «tentamos manter o mesmo ícone da ferramenta
 * na barra lateral»). Desenho próprio na mesma linguagem visual do TradingView — traço fino e os
 * pontos de ancoragem como pequenos círculos — para quem vem do TV reconhecer cada ferramenta logo.
 * Não são cópias dos ficheiros do TV: são traçados nossos, 28×28.
 */
import type { ReactElement } from "react"
import type { FerramentaDesenho } from "@/lib/webtrader/desenhos"

type P = { className?: string }
const S = (filhos: ReactElement | ReactElement[]) => function Icone({ className }: P) {
  return (
    <svg viewBox="0 0 28 28" className={className} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {filhos}
    </svg>
  )
}
/** Ponto de ancoragem (círculo oco). */
const o = (x: number, y: number, k = 0) => <circle key={`o${x}-${y}-${k}`} cx={x} cy={y} r="2" fill="var(--mc-painel,#1e222d)" />
const l = (d: string, k = d) => <path key={k} d={d} />

export const ICONES_DESENHO: Partial<Record<FerramentaDesenho, (p: P) => ReactElement>> = {
  // Linhas
  tendencia: S([l("M7.5 20.5 20.5 7.5"), o(6, 22), o(22, 6)]),
  raio: S([l("M7.5 20.5 26 2"), o(6, 22), o(14, 14)]),
  infolinha: S([l("M7.5 20.5 20.5 7.5"), o(6, 22), o(22, 6), l("M15 21h9M15 24h6")]),
  alargada: S([l("M2 26 26 2"), o(10, 18), o(18, 10)]),
  angulo: S([l("M7.5 20.5 20.5 7.5"), l("M8 22h16"), l("M14 22a8 8 0 0 0-2.3-5.6"), o(6, 22), o(22, 6)]),
  horizontal: S([l("M2 14h9.5M16.5 14H26"), o(14, 14)]),
  raioh: S([l("M8.5 14H26"), o(6, 14)]),
  vertical: S([l("M14 2v9.5M14 16.5V26"), o(14, 14)]),
  cruz: S([l("M2 14h9.5M16.5 14H26M14 2v9.5M14 16.5V26"), o(14, 14)]),
  seta: S([l("M6 22 21 7"), l("M14 7h7v7")]),
  // Canais
  canal: S([l("M4 17 17 4M11 24 24 11"), l("M7.5 20.5 20.5 7.5", "m"), o(4, 17), o(17, 4), o(24, 11)]),
  regressao: S([l("M3 19 25 9"), l("M3 13 25 3M3 25 25 15"), o(3, 19), o(25, 9)]),
  topoplano: S([l("M3 6h22"), l("M3 22 25 12"), o(3, 22), o(25, 12), o(14, 6)]),
  fundoplano: S([l("M3 22h22"), l("M3 16 25 6"), o(3, 16), o(25, 6), o(14, 22)]),
  canaldisjunto: S([l("M3 8 25 4M3 20 25 24"), o(3, 8), o(25, 4), o(3, 20)]),
  // Forcados
  pitchfork: S([l("M4 24 14 12M14 6l11 2M14 12l11 2M14 18l11 2M14 6v12"), o(4, 24), o(14, 6), o(14, 18)]),
  schiff: S([l("M4 24 14 12M14 6l11 2M14 12l11 2M14 18l11 2M14 6v12"), l("M4 24h4"), o(4, 24), o(14, 6), o(14, 18)]),
  schiffmod: S([l("M4 24 14 12M14 6l11 2M14 12l11 2M14 18l11 2M14 6v12"), l("M4 24l3-5"), o(4, 24), o(14, 6), o(14, 18)]),
  pitchforkint: S([l("M4 24 14 12M14 6l11 2M14 12l11 2M14 18l11 2"), o(4, 24), o(14, 6), o(14, 18)]),
  pitchfan: S([l("M4 22 25 4M4 22 25 11M4 22 25 18M4 22 25 25"), o(4, 22)]),
  // Fibonacci
  fibo: S([l("M3 5h22M3 10h22M3 14.5h22M3 19h22M3 23h22"), l("M5 23 23 5", "d"), o(5, 23), o(23, 5)]),
  fiboext: S([l("M10 5h15M10 10h15M10 15h15M10 20h15"), l("M3 22 8 12l4 6"), o(3, 22), o(8, 12), o(12, 18)]),
  fibocanal: S([l("M3 14 15 3M6 20 18 9M9 26 21 15"), o(3, 14), o(15, 3), o(9, 26)]),
  fibotempo: S([l("M4 3v22M7 3v22M10 3v22M14 3v22M20 3v22"), o(4, 14), o(7, 14)]),
  fibotempotend: S([l("M10 3v22M15 3v22M22 3v22"), l("M3 20 7 10l3 6"), o(3, 20), o(7, 10)]),
  fibofan: S([l("M4 24 25 4M4 24 25 10M4 24 25 16M4 24 25 22"), o(4, 24), o(25, 4)]),
  fibocirculos: S([<circle key="c1" cx="14" cy="14" r="4" />, <circle key="c2" cx="14" cy="14" r="8" />, <circle key="c3" cx="14" cy="14" r="12" />, o(14, 14)]),
  fiboespiral: S([l("M14 14a2 2 0 0 1 2 2 4 4 0 0 1-4 4 6 6 0 0 1-6-6 9 9 0 0 1 9-9 13 13 0 0 1 13 13"), o(14, 14)]),
  fiboarcos: S([l("M4 24a10 10 0 0 1 10-10M4 24a15 15 0 0 1 15-15M4 24a20 20 0 0 1 20-20"), o(4, 24)]),
  fibocunha: S([l("M4 22 24 5M4 22l20 3M8 18.6l4 4.4M14 13.5l6 7.5M19 9.3l6 9"), o(4, 22)]),
  // Gann
  ganncaixa: S([<rect key="r" x="4" y="4" width="20" height="20" />, l("M4 9h20M4 14h20M4 19h20M9 4v20M14 4v20M19 4v20", "g"), o(4, 24), o(24, 4)]),
  gannquadrado: S([<rect key="r" x="4" y="4" width="20" height="20" />, l("M4 24 24 4M4 4l20 20M4 14h20M14 4v20", "g")]),
  gannquadradofixo: S([<rect key="r" x="4" y="4" width="20" height="20" />, l("M4 24 24 4M4 24a20 20 0 0 1 20-20", "g"), o(4, 24)]),
  gannfan: S([l("M4 24 25 3M4 24 25 9M4 24 25 15M4 24 25 21M4 24 10 3M4 24 17 3"), o(4, 24)]),
  // Padrões
  xabcd: S([l("M3 22 9 6l4 10 6-8 6 14M3 22l10-6M9 6l10 2M13 16l12 6"), o(3, 22), o(9, 6), o(13, 16), o(19, 8), o(25, 22)]),
  cypher: S([l("M3 22 9 6l4 10 6-12 6 18M3 22l10-6M13 16l12 6"), o(3, 22), o(9, 6), o(13, 16), o(19, 4), o(25, 22)]),
  ombros: S([l("M2 20 6 12l4 6 4-12 4 12 4-6 4 8"), l("M2 18h24", "n")]),
  abcd: S([l("M3 22 10 7l6 10 9-13"), o(3, 22), o(10, 7), o(16, 17), o(25, 4)]),
  triangulopad: S([l("M3 4 25 12 3 22"), l("M3 4l7 14 6-9 5 6")]),
  tresimpulsos: S([l("M2 24 6 16l3 4 5-10 3 4 5-10 4 4"), o(6, 16), o(14, 10), o(22, 4)]),
  elliott5: S([l("M2 24 7 14l3 5 7-14 3 6 6-9"), o(7, 14), o(10, 19), o(17, 5), o(20, 11), o(26, 2)]),
  elliottabc: S([l("M3 6 10 20l6-8 9 14"), o(10, 20), o(16, 12), o(25, 26)]),
  elliotttri: S([l("M2 4 7 22l4-14 5 10 4-7 5 6"), o(7, 22), o(11, 8), o(16, 18), o(20, 11), o(25, 17)]),
  elliottwxy: S([l("M3 4 10 18l5-6 10 12"), o(10, 18), o(15, 12), o(25, 24)]),
  elliottwxyxz: S([l("M2 4 7 16l4-5 5 9 4-4 6 9"), o(7, 16), o(11, 11), o(16, 20), o(20, 16), o(26, 25)]),
  // Ciclos
  ciclicas: S([l("M4 4v20M10 4v20M16 4v20M22 4v20"), o(4, 14), o(10, 14)]),
  ciclostempo: S([l("M2 20a5 5 0 0 1 10 0M12 20a5 5 0 0 1 10 0M22 20a3 3 0 0 1 4-2.8"), l("M2 20h24", "b")]),
  senoide: S([l("M2 14c3-10 6-10 8 0s5 10 8 0 5-10 8 0"), o(6, 6), o(14, 22)]),
  // Previsão e medição
  longa: S([<rect key="g" x="4" y="4" width="20" height="10" fill="currentColor" fillOpacity=".18" stroke="none" />, <rect key="r" x="4" y="14" width="20" height="10" fill="#F23645" fillOpacity=".25" stroke="none" />, l("M4 14h20M4 4h20M4 24h20", "x"), o(4, 14)]),
  curta: S([<rect key="r" x="4" y="4" width="20" height="10" fill="#F23645" fillOpacity=".25" stroke="none" />, <rect key="g" x="4" y="14" width="20" height="10" fill="currentColor" fillOpacity=".18" stroke="none" />, l("M4 14h20M4 4h20M4 24h20", "x"), o(4, 14)]),
  previsao: S([l("M3 20 12 11M12 11l12-6M12 11l12 4", "a"), o(3, 20), o(12, 11), o(24, 5)]),
  padraobarras: S([l("M5 8v12M5 11H3M5 17h2M11 5v10M11 7H9M11 12h2"), l("M17 13v10M17 15h-2M17 20h2M23 10v10M23 12h-2M23 17h2", "c")]),
  ghostfeed: S([l("M6 9v10M14 6v12M22 11v10"), <rect key="a" x="4" y="11" width="4" height="6" strokeDasharray="2 1.5" />, <rect key="b" x="12" y="8" width="4" height="8" strokeDasharray="2 1.5" />, <rect key="c" x="20" y="13" width="4" height="6" strokeDasharray="2 1.5" />]),
  projecao: S([l("M3 20 12 8l10 8"), l("M3 20 22 16", "b"), o(3, 20), o(12, 8), o(22, 16)]),
  vwap: S([l("M3 22c4-2 6-8 10-9s6 3 12-6"), o(3, 22)]),
  perfilvolume: S([l("M4 4v20"), l("M4 6h8M4 9h12M4 12h18M4 15h14M4 18h9M4 21h5", "b")]),
  intervalopreco: S([<rect key="r" x="6" y="5" width="16" height="18" strokeDasharray="2 2" />, l("M14 21V7M11 10l3-3 3 3", "s")]),
  intervalodatas: S([<rect key="r" x="5" y="6" width="18" height="16" strokeDasharray="2 2" />, l("M7 14h14M18 11l3 3-3 3", "s")]),
  regua: S([<rect key="r" x="5" y="5" width="18" height="18" strokeDasharray="2 2" />, l("M14 21V7M11 10l3-3 3 3M7 14h14M18 11l3 3-3 3", "s")]),
  setor: S([l("M5 23 23 23M5 23 19 7"), l("M13 23a8 8 0 0 0-2.4-5.6", "a"), o(5, 23)]),
  // Formas
  pincel: S([l("M4 22c3 0 4-3 6-6s4-8 7-8 3 4 1 6-6 2-4 5 5 2 10-3")]),
  marcador: S([l("M4 20c4-4 8-10 12-10s6 6 8 4", "x"), <path key="m" d="M4 20c4-4 8-10 12-10s6 6 8 4" strokeWidth="5" strokeOpacity=".3" />]),
  retangulo: S([<rect key="r" x="5" y="7" width="18" height="14" />, o(5, 7), o(23, 21)]),
  retrodado: S([l("M4 15 13 5l11 9-9 10Z"), o(4, 15), o(13, 5), o(24, 14)]),
  caminho: S([l("M3 22 9 12l7 6 8-12"), l("M21 6h3v3", "s"), o(3, 22), o(9, 12), o(16, 18)]),
  circulo: S([<circle key="c" cx="14" cy="14" r="10" />, o(14, 14), o(24, 14)]),
  elipse: S([<ellipse key="e" cx="14" cy="14" rx="11" ry="7" />, o(3, 14), o(25, 14)]),
  polilinha: S([l("M3 20 9 8l6 12 9-12"), o(3, 20), o(9, 8), o(15, 20), o(24, 8)]),
  triangulo: S([l("M4 23 14 5l10 18Z"), o(4, 23), o(14, 5), o(24, 23)]),
  arco: S([l("M4 22C6 8 22 8 24 22"), o(4, 22), o(24, 22), o(14, 11)]),
  curva: S([l("M4 22C8 4 18 4 24 20"), o(4, 22), o(24, 20)]),
  curvadupla: S([l("M3 18C6 6 11 6 14 14s8 8 11-4"), o(3, 18), o(25, 10)]),
  // Anotações
  texto: S([l("M7 7h14M14 7v15M11 22h6")]),
  textoancorado: S([l("M7 7h14M14 7v15M11 22h6"), <rect key="r" x="2.5" y="2.5" width="23" height="23" rx="2" strokeDasharray="2 2" />]),
  nota: S([l("M5 5h18v13l-5 5H5Z"), l("M18 23v-5h5M9 10h10M9 14h6", "t")]),
  notaancorada: S([l("M5 5h18v13l-5 5H5Z"), l("M18 23v-5h5M9 10h10M9 14h6", "t"), o(5, 5)]),
  notapreco: S([l("M4 20h12"), l("M16 20l4-4h5V8H13v8h3", "b"), o(4, 20)]),
  balao: S([l("M4 5h20v13H13l-6 5v-5H4Z"), l("M8 10h12M8 14h8", "t")]),
  comentario: S([l("M5 6h18v12h-8l-5 4v-4H5Z")]),
  etiquetapreco: S([l("M4 14 9 8h15v12H9Z"), o(9, 14)]),
  placa: S([l("M14 26V4M6 6h14l3 3-3 3H6ZM22 14H8l-3 3 3 3h14Z")]),
  pin: S([l("M14 25v-8M9 4h10l-1 6 3 4H7l3-4Z")]),
  tabela: S([<rect key="r" x="4" y="5" width="20" height="18" />, l("M4 11h20M4 17h20M11 5v18M17 5v18", "g")]),
  ideia: S([l("M10 21h8M11 24h6M14 4a7 7 0 0 0-4 12.7V19h8v-2.3A7 7 0 0 0 14 4Z")]),
  marcadorseta: S([l("M4 24 16 12M11 9h8v8Z"), o(4, 24)]),
  setacima: S([l("M14 24V7M8 13l6-6 6 6")]),
  setabaixo: S([l("M14 4v17M8 15l6 6 6-6")]),
  setaesq: S([l("M24 14H7M13 8l-6 6 6 6")]),
  setadir: S([l("M4 14h17M15 8l6 6-6 6")]),
  bandeira: S([l("M7 25V4M7 5h14l-3 4.5 3 4.5H7")]),
}
