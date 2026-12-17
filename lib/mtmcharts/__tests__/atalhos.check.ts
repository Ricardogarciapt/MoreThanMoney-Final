/**
 *   npx tsx lib/mtmcharts/__tests__/atalhos.check.ts
 */
import assert from 'node:assert/strict'
import { acaoDaTecla, eAcaoDesenho, eAcaoGrafico, GRUPOS_ATALHOS, type Tecla } from '../atalhos'

let n = 0
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok  ${nome}`) }
const t = (code: string, o: Partial<Tecla> = {}): Tecla => ({ key: o.key ?? '', code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o })

caso('Espaço e Shift+Espaço andam na lista', () => {
  assert.equal(acaoDaTecla(t('Space', { key: ' ' })), 'lista_seguinte')
  assert.equal(acaoDaTecla(t('Space', { key: ' ', shiftKey: true })), 'lista_anterior')
})
caso('desenhos com Alt (pelo code, também no Mac onde ⌥T dá †)', () => {
  assert.equal(acaoDaTecla(t('KeyT', { key: '†', altKey: true })), 'f_tendencia')
  assert.equal(acaoDaTecla(t('KeyH', { altKey: true })), 'f_horizontal')
  assert.equal(acaoDaTecla(t('KeyJ', { altKey: true })), 'f_raioh')
  assert.equal(acaoDaTecla(t('KeyV', { altKey: true })), 'f_vertical')
  assert.equal(acaoDaTecla(t('KeyC', { altKey: true })), 'f_cruz')
  assert.equal(acaoDaTecla(t('KeyF', { altKey: true })), 'f_fibo')
  assert.equal(acaoDaTecla(t('KeyR', { altKey: true, shiftKey: true })), 'f_retangulo')
  assert.equal(acaoDaTecla(t('KeyH', { altKey: true, ctrlKey: true })), 'ocultar_desenhos')
  assert.equal(acaoDaTecla(t('KeyH', { altKey: true, metaKey: true })), 'ocultar_desenhos')
})
caso('escala, vista, data e janela de dados', () => {
  assert.equal(acaoDaTecla(t('KeyR', { altKey: true })), 'repor_vista')
  assert.equal(acaoDaTecla(t('KeyI', { altKey: true })), 'escala_inv')
  assert.equal(acaoDaTecla(t('KeyL', { altKey: true })), 'escala_log')
  assert.equal(acaoDaTecla(t('KeyP', { altKey: true })), 'escala_pct')
  assert.equal(acaoDaTecla(t('KeyG', { altKey: true })), 'ir_para_data')
  assert.equal(acaoDaTecla(t('KeyD', { altKey: true })), 'janela_dados')
})
caso('setas: velas, ou o desenho selecionado', () => {
  assert.equal(acaoDaTecla(t('ArrowLeft')), 'barra_esq')
  assert.equal(acaoDaTecla(t('ArrowRight'), { desenhoSelecionado: true }), 'mover_dir')
  assert.equal(acaoDaTecla(t('ArrowUp')), null)
  assert.equal(acaoDaTecla(t('ArrowUp'), { listaAberta: true }), 'lista_anterior')
  assert.equal(acaoDaTecla(t('ArrowDown'), { desenhoSelecionado: true, listaAberta: true }), 'mover_baixo')
  assert.equal(acaoDaTecla(t('ArrowUp', { ctrlKey: true })), 'zoom_mais')
  assert.equal(acaoDaTecla(t('ArrowLeft', { altKey: true })), 'mais_esq')
  assert.equal(acaoDaTecla(t('ArrowRight', { altKey: true, shiftKey: true })), 'ultima')
  assert.equal(acaoDaTecla(t('ArrowDown', { shiftKey: true })), 'replay_play')
  assert.equal(acaoDaTecla(t('ArrowRight', { shiftKey: true })), 'replay_passo')
})
caso('Ctrl+C/V só com desenho; Ctrl+S, Ctrl+K e imagens', () => {
  assert.equal(acaoDaTecla(t('KeyC', { ctrlKey: true })), null)
  assert.equal(acaoDaTecla(t('KeyC', { ctrlKey: true }), { desenhoSelecionado: true }), 'copiar_desenho')
  assert.equal(acaoDaTecla(t('KeyV', { metaKey: true })), null)
  assert.equal(acaoDaTecla(t('KeyV', { metaKey: true }), { desenhoCopiado: true }), 'colar_desenho')
  assert.equal(acaoDaTecla(t('KeyS', { ctrlKey: true })), 'gravar_layout')
  assert.equal(acaoDaTecla(t('KeyK', { metaKey: true })), 'pesquisa_rapida')
  assert.equal(acaoDaTecla(t('KeyS', { ctrlKey: true, altKey: true })), 'imagem_gravar')
  assert.equal(acaoDaTecla(t('KeyS', { ctrlKey: true, shiftKey: true })), 'imagem_copiar')
  assert.equal(acaoDaTecla(t('KeyS', { altKey: true })), 'partilhar_link')
})
caso('Tab só com vários gráficos; Alt+Enter; Shift+F', () => {
  assert.equal(acaoDaTecla(t('Tab')), null)
  assert.equal(acaoDaTecla(t('Tab'), { variosGraficos: true }), 'grafico_seguinte')
  assert.equal(acaoDaTecla(t('Tab', { shiftKey: true }), { variosGraficos: true }), 'grafico_anterior')
  assert.equal(acaoDaTecla(t('Enter', { altKey: true })), 'maximizar')
  assert.equal(acaoDaTecla(t('KeyF', { shiftKey: true })), 'ecra_inteiro')
})
caso('negociação, listas e alertas', () => {
  assert.equal(acaoDaTecla(t('KeyB', { shiftKey: true })), 'comprar_mercado')
  assert.equal(acaoDaTecla(t('KeyS', { shiftKey: true })), 'vender_mercado')
  assert.equal(acaoDaTecla(t('KeyB', { shiftKey: true, altKey: true })), 'comprar_limite')
  assert.equal(acaoDaTecla(t('KeyT', { shiftKey: true })), 'painel_ordem')
  assert.equal(acaoDaTecla(t('KeyW', { altKey: true })), 'lista_juntar')
  assert.equal(acaoDaTecla(t('KeyW', { altKey: true, ctrlKey: true })), 'lista_escolher')
  assert.equal(acaoDaTecla(t('KeyW', { shiftKey: true })), 'lista_trocar')
  assert.equal(acaoDaTecla(t('KeyA', { altKey: true })), 'alerta')
})
caso('/, ., , e ? (também «/» no teclado PT, Shift+7)', () => {
  assert.equal(acaoDaTecla(t('Slash', { key: '/' })), 'indicadores')
  assert.equal(acaoDaTecla(t('Digit7', { key: '/', shiftKey: true })), 'indicadores')
  assert.equal(acaoDaTecla(t('Period', { key: '.' })), 'carregar_layout')
  assert.equal(acaoDaTecla(t('Comma', { key: ',' })), 'temporalidade')
  assert.equal(acaoDaTecla(t('Minus', { key: '?', shiftKey: true })), 'ajuda')
})
caso('letras e números soltos ficam para a pesquisa e a temporalidade', () => {
  assert.equal(acaoDaTecla(t('KeyX', { key: 'x' })), null)
  assert.equal(acaoDaTecla(t('Digit5', { key: '5' })), null)
  assert.equal(acaoDaTecla(t('KeyZ', { key: 'z', ctrlKey: true })), null)
})
caso('a ajuda cobre os ids e as ações classificam-se', () => {
  const ids = GRUPOS_ATALHOS.flatMap((g) => g.linhas.map((l) => l.id)).filter(Boolean)
  assert.ok(ids.length >= 40)
  assert.ok(eAcaoGrafico('escala_log') && !eAcaoGrafico('f_fibo'))
  assert.ok(eAcaoDesenho('f_fibo') && !eAcaoDesenho('alerta'))
})
console.log(`\n${n} casos ok`)
