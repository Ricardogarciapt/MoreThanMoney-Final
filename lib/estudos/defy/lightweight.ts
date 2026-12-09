/**
 * DEFY — adaptador para Lightweight Charts v5.
 *
 *  - média das bandas (cinzento) e banda interior de cima/baixo (vermelho/azul, cores «Classic»);
 *  - setas nas ideias, com a pontuação («DEFY +7 ★»);
 *  - a ideia viva (sem SL nem TP3 tocados): ENTRY, WARNING, SL e os TPs ainda por tocar.
 */
import {
  LineSeries,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type SeriesType,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import type { Vela } from '../comum/velas'
import { calcularDefy, type ResultadoDefy } from './motor'

const BULL = '#1E4FD8'
const BEAR = '#C0262D'
const NEUTRO = '#9AA0A6'
const COR_ENTRADA = '#8E44EC'
const COR_WARNING = '#F59E0B'
const COR_SL = '#D6401F'
const COR_TP = '#12B886'

export interface DefyLW {
  update: (velas: Vela[]) => ResultadoDefy
  remove: () => void
}

export function anexarDefy(chart: IChartApi, serie: ISeriesApi<SeriesType>, opcoes: { etiquetasEixo?: boolean } = {}): DefyLW {
  const etiquetas = opcoes.etiquetasEixo !== false
  const comum = { lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null }
  const media = chart.addSeries(LineSeries, { ...comum, color: `${NEUTRO}cc` })
  const cima = chart.addSeries(LineSeries, { ...comum, color: `${BEAR}cc` })
  const baixo = chart.addSeries(LineSeries, { ...comum, color: `${BULL}cc` })
  const marcas: ISeriesMarkersPluginApi<Time> = createSeriesMarkers(serie, [])
  let linhas: IPriceLine[] = []

  const linha = (v: number[], velas: Vela[]) =>
    velas.flatMap((x, i) => (Number.isNaN(v[i]) ? [] : [{ time: x.t as UTCTimestamp, value: v[i] }]))

  return {
    update(velas) {
      const r = calcularDefy(velas)
      media.setData(linha(r.basis, velas))
      cima.setData(linha(r.up1, velas))
      baixo.setData(linha(r.lo1, velas))
      const m: SeriesMarker<Time>[] = r.sinais.map((s) => ({
        time: s.t as UTCTimestamp,
        position: s.direcao === 'buy' ? 'belowBar' : 'aboveBar',
        color: s.direcao === 'buy' ? BULL : BEAR,
        shape: s.direcao === 'buy' ? 'arrowUp' : 'arrowDown',
        text: s.king ? 'DEFY 👑' : `DEFY +${s.pontuacao}${s.estrelas ? ` ${'★'.repeat(s.estrelas)}` : ''}`,
      }))
      marcas.setMarkers(m)
      for (const l of linhas) serie.removePriceLine(l)
      linhas = []
      const u = r.ultima
      if (u && !u.slTocado && !u.tpTocado[2]) {
        const s = u.sinal
        const seta = s.direcao === 'buy' ? '▲' : '▼'
        const nova = (price: number, color: string, title: string) =>
          linhas.push(serie.createPriceLine({ price, color, title: `DEFY ${seta} ${title}`, lineWidth: 1, lineStyle: 2, axisLabelVisible: etiquetas }))
        nova(s.entrada, COR_ENTRADA, 'ENTRY')
        nova(s.warning, COR_WARNING, 'WARNING')
        nova(s.sl, COR_SL, 'SL')
        s.tps.forEach((tp, k) => { if (!u.tpTocado[k]) nova(tp, COR_TP, `TP${k + 1}`) })
      }
      return r
    },
    remove() {
      try { for (const l of linhas) serie.removePriceLine(l) } catch { /* série já removida */ }
      try { marcas.detach() } catch { /* idem */ }
      chart.removeSeries(media)
      chart.removeSeries(cima)
      chart.removeSeries(baixo)
    },
  }
}
