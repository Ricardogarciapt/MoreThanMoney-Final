import assert from 'node:assert/strict'
import { precisaDePessoa, comRastoInstagram, lerMarcaInstagram, chaveDoNegocioIg, handleDoLog, nomeParaLog } from './dm-pessoa'

/** Guardas das DMs do Instagram: o que passa a pessoa, o rasto da agenda e a chave do CRM (13/12). */
let n = 0
const caso = (nome: string, f: () => void) => { f(); n++; console.log(`  ok  ${nome}`) }

caso('dinheiro e devoluções passam a pessoa', () => {
  for (const t of ['Só quero é receber os meus 1000 euros', 'quero o reembolso', 'Isto é uma burla', 'vou fazer queixa', 'Tou á espera de receber os meus 1000 euros da pu prime', 'como faço a devolução?']) {
    assert.ok(precisaDePessoa(t), t)
  }
})
caso('conversa normal segue para o closer', () => {
  for (const t of ['Quero aprender trading do zero', 'Como funcionam os 3 dias grátis?', 'Obrigado', 'quanto custa o premium?', 'Quero marcar uma apresentação']) {
    assert.equal(precisaDePessoa(t), false, t)
  }
})
caso('link da agenda leva o rasto da DM e mantém o ag', () => {
  const t = comRastoInstagram('marca aqui: https://www.morethanmoney.pt/agendar?ag=AG-SETTER e já está', '1118603214146896')
  const url = new URL(t.split(' ').find((x) => x.startsWith('https'))!)
  assert.equal(url.searchParams.get('ag'), 'AG-SETTER')
  assert.equal(url.searchParams.get('utm_content'), 'igdm:1118603214146896')
  assert.equal(lerMarcaInstagram(url.searchParams.get('utm_content')), '1118603214146896')
  assert.equal(comRastoInstagram(t, '999'), t, 'idempotente')
})
caso('outros links ficam como estão', () => {
  const t = 'vê https://www.morethanmoney.pt/register?plan=premium'
  assert.equal(comRastoInstagram(t, '1'), t)
})
caso('chave do CRM: com @ é a mesma dos comentários', () => {
  assert.equal(chaveDoNegocioIg('123', handleDoLog(nomeParaLog({ username: 'fulano', nome: 'F' }))), 'ig-pessoa:fulano')
  assert.equal(chaveDoNegocioIg('123', handleDoLog('Fulano de Tal')), 'ig-dm:123')
})
console.log(`dm-pessoa: ${n} casos ok`)
