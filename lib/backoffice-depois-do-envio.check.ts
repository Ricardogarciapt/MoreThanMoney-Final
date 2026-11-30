/**
 * GUARDA DO «DEPOIS DO ENVIO» (30/11/2026): um envio pelo modal avança lead → contactado e inscreve
 * quem enviou num lead sem dono, na coluna certa. Correr: ./node_modules/.bin/tsx lib/backoffice-depois-do-envio.check.ts
 */
import { depoisDoEnvio } from './backoffice-depois-do-envio'

let falhas = 0
function teste(nome: string, ok: boolean) {
  if (!ok) falhas++
  console.log(`${ok ? '✓' : '✗'} ${nome}`)
}

const semDono = { prospector_id: null, setter_id: null, closer_id: null, team_leader_id: null, afiliado_id: null }

const a = depoisDoEnvio({ ...semDono, estado: 'lead' }, ['prospector'])
teste('prospector num lead cru: avança e fica prospector', a.novoEstado === 'contactado' && a.colunaParaPegar === 'prospector_id')

const b = depoisDoEnvio({ ...semDono, estado: 'lead' }, ['setter'])
teste('setter num lead cru: avança e fica setter', b.novoEstado === 'contactado' && b.colunaParaPegar === 'setter_id')

const c = depoisDoEnvio({ ...semDono, setter_id: 'x', estado: 'lead' }, ['setter'])
teste('lead com dono: avança mas ninguém lhe pega', c.novoEstado === 'contactado' && c.colunaParaPegar === null)

const d = depoisDoEnvio({ ...semDono, estado: 'qualificado' }, ['setter'])
teste('negócio já avançado não muda de estado', d.novoEstado === null && d.colunaParaPegar === 'setter_id')

const e = depoisDoEnvio({ ...semDono, estado: 'lead' }, ['afiliado'])
teste('afiliado não fica inscrito no pipeline', e.colunaParaPegar === null)

const f = depoisDoEnvio({ ...semDono, estado: 'lead' }, ['closer'])
teste('closer não pega num lead cru como closer', f.colunaParaPegar === null)

if (falhas) {
  console.error(`${falhas} falha(s)`)
  process.exit(1)
}
console.log('tudo certo')
