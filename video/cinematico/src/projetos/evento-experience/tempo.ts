// Linha de tempo única (30 fps): o vídeo e o som (som/eventoexperience) lêem daqui.
export const CENAS = {
  abertura: { de: 0, dur: 195 },
  regras: { de: 195, dur: 195 },
  juntos: { de: 390, dur: 180 },
  revelacao: { de: 570, dur: 270 },
  pilares: { de: 840, dur: 270 },
  bilhetes: { de: 1110, dur: 270 },
  lugares: { de: 1380, dur: 180 },
  cta: { de: 1560, dur: 240 },
} as const
export const TOTAL = 1800
/** Início de cada fala (s), pela mesma ordem de narracao/pt.txt. */
export const FALAS = [0.8, 7.0, 13.4, 21.4, 28.6, 37.8, 46.3, 52.4]
