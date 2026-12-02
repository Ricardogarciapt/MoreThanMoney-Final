/** Guarda das mensagens automáticas. Correr: ./node_modules/.bin/tsx lib/vendas/automatico-regras.check.ts */
import { accaoDeReciclar, canalDaPrimeira, horaDeEnviar, type LeadAuto } from './automatico-regras'
let falhas = 0
function teste(nome: string, ok: boolean) { if (!ok) falhas++; console.log(`${ok ? '✓' : '✗'} ${nome}`) }
const base: LeadAuto = { origem: 'formulario', estado: 'lead', telefone: '+351910000000', email: 'a@b.pt', telegram_id: null, etiquetas: [] }

teste('formulário com telefone: WhatsApp', canalDaPrimeira(base) === 'whatsapp')
teste('formulário só com email: email', canalDaPrimeira({ ...base, telefone: null }) === 'email')
teste('pedido de contacto já respondido: nada', canalDaPrimeira({ ...base, etiquetas: ['pedido-contacto'] }) === null)
teste('Telegram/Instagram têm bot próprio: nada', canalDaPrimeira({ ...base, origem: 'telegram' }) === null && canalDaPrimeira({ ...base, origem: 'instagram' }) === null)
teste('corretora com telefone: WhatsApp (1/12)', canalDaPrimeira({ ...base, origem: 'corretora', telefone: '912345678' }) === 'whatsapp')
teste('corretora sem telefone: nada', canalDaPrimeira({ ...base, origem: 'corretora', telefone: null, email: 'a@b.pt' }) === null)
teste('já contactado: nada', canalDaPrimeira({ ...base, estado: 'contactado' }) === null)

const r1 = accaoDeReciclar({ ...base, origem: 'telegram', telegram_id: '123' })
teste('parado do Telegram: última pelo bot', r1?.tipo === 'ultima' && r1.canal === 'telegram')
const r2 = accaoDeReciclar({ ...base, origem: 'instagram', telefone: null })
teste('email só a quem pediu: Instagram sem telefone fica sem canal', r2?.tipo === 'ultima' && r2.canal === null)
teste('reciclado outra vez parado: perdido', accaoDeReciclar({ ...base, etiquetas: ['reciclado'] })?.tipo === 'perder')
teste('importados do WhatsApp nunca', accaoDeReciclar({ ...base, origem: 'whatsapp_import' }) === null)
teste('qualificado/marcado não se recicla', accaoDeReciclar({ ...base, estado: 'qualificado' }) === null && accaoDeReciclar({ ...base, estado: 'marcado' }) === null)
teste('10h de Lisboa é hora; 23h não', horaDeEnviar(new Date('2026-11-30T10:00:00Z')) && !horaDeEnviar(new Date('2026-11-30T23:00:00Z')))
if (falhas) { console.error(`${falhas} falha(s)`); process.exit(1) }
console.log('tudo certo')
