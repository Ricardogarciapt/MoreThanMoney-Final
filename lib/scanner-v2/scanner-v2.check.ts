import { normalizarConfigScannerV2, estrategiaVisivel, CONFIG_SCANNER_V2_POR_DEFEITO as D } from './config'
import { marcadorDoSinal, niveisDoSinal, sinalDesenhavel } from './niveis'
const c = normalizarConfigScannerV2({ intervaloSinaisSegundos: 2, tfPadrao: '999', simbolos: ['xauusd', 'xauusd', 'bad name!'], linkTradeQuo: 'http://x' })
console.assert(c.intervaloSinaisSegundos === 15, 'min 15')
console.assert(c.tfPadrao === D.tfPadrao, 'tf invalido cai')
console.assert(JSON.stringify(c.simbolos) === '["XAUUSD"]', 'simbolos ' + JSON.stringify(c.simbolos))
console.assert(c.linkTradeQuo === D.linkTradeQuo, 'link http rejeitado')
console.assert(estrategiaVisivel({ ...D, estrategiasVisiveis: ['premium'] }, 'Premium'), 'visivel')
console.assert(!estrategiaVisivel({ ...D, estrategiasVisiveis: ['premium'] }, 'trendshot'), 'oculta')
const a = { id: '1', ticker: 'OANDA:XAUUSD', timeframe: '15', direction: 'buy' as const, entry: 4070, stopLoss: 4069, takeProfits: [4072, 4073.5], strategy: 'premium', createdAt: new Date(1000 * 1000).toISOString() }
console.assert(sinalDesenhavel(a, 'XAUUSD'), 'desenhavel')
console.assert(niveisDoSinal(a).length === 4, 'niveis')
const m = marcadorDoSinal(a, [{ time: 900 }, { time: 950 }, { time: 1100 }])
console.assert(m?.time === 950 && m?.forma === 'arrowUp', 'marcador antes do sinal')
console.log('ok')
