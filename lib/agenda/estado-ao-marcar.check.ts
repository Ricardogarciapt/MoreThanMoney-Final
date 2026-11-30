/** Guarda de `estadoAoMarcar`. Correr: ./node_modules/.bin/tsx lib/agenda/estado-ao-marcar.check.ts */
import { estadoAoMarcar, estadoDeNegocioNovo } from './estado-ao-marcar'
let falhas = 0
function teste(nome: string, ok: boolean) { if (!ok) falhas++; console.log(`${ok ? '✓' : '✗'} ${nome}`) }
teste('chamada de venda num negócio novo: marcado', estadoDeNegocioNovo('qualificado') === 'marcado')
teste('onboarding num negócio novo: ganho', estadoDeNegocioNovo('ganho') === 'ganho')
teste('lead e contactado avançam para marcado', estadoAoMarcar('qualificado', 'lead') === 'marcado' && estadoAoMarcar('qualificado', 'contactado') === 'marcado')
teste('no_show que remarca volta a marcado', estadoAoMarcar('qualificado', 'no_show') === 'marcado')
teste('apresentado e ganho não recuam', estadoAoMarcar('qualificado', 'apresentado') === null && estadoAoMarcar('qualificado', 'ganho') === null)
teste('onboarding não mexe no estado', estadoAoMarcar('ganho', 'contactado') === null)
if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1) }
console.log('tudo certo')
