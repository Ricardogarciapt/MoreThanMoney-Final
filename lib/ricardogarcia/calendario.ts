// Calendário do membro: um feed ICS com os dias do plano (39 dias, a partir do dia dele).
// Liga-se no Google Calendar, no Apple Calendário ou em qualquer app que aceite subscrições ICS.
// O link leva um token derivado do id do membro (HMAC com segredo do servidor): sem tabela nova.
import { createHmac, timingSafeEqual } from 'crypto'
import { db, hoje } from '@/lib/ricardogarcia/app'
import { DIAS_PLANO, diaDoPlano, idsDoDia, FASES } from '@/lib/ricardogarcia/plano39'

const segredo = () => process.env.MISSAO_CALENDARIO_SEGREDO || process.env.SUPABASE_SERVICE_ROLE_KEY || ''

export function tokenCalendario(membroId: string) {
  return createHmac('sha256', segredo()).update('cal:' + membroId).digest('hex').slice(0, 32)
}

export function tokenValido(membroId: string, token: string) {
  if (!segredo() || !/^[0-9a-f]{32}$/.test(token)) return false
  const esperado = Buffer.from(tokenCalendario(membroId))
  const recebido = Buffer.from(token)
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido)
}

const ics = (v: string) => v.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const ymd = (d: string) => d.replace(/-/g, '')
const soma = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10)
const carimbo = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Constrói o ICS dos próximos dias do plano do membro (de hoje até ao fim do plano). */
export async function icsDoMembro(m: any, origem: string) {
  const dia = hoje()
  const pd0 = diaDoPlano(m, dia)
  const ids = Array.from(new Set(Array.from({ length: DIAS_PLANO }, (_, k) => Object.values(idsDoDia(k + 1))).flat()))
  const { data: missoes } = await db().from('rg_app_missoes').select('id, titulo, tipo, min_seg').in('id', ids)
  const nomes = new Map((missoes || []).map(x => [x.id, x]))
  const linhas: string[] = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MoreThanMoney//Missão//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Missão · plano de 39 dias', 'X-WR-TIMEZONE:Europe/Lisbon', 'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
  ]
  // Do dia de hoje até ao dia 39 do ciclo atual; cada dia é um evento de dia inteiro.
  const restantes = DIAS_PLANO - pd0.dia + 1
  for (let i = 0; i < restantes; i++) {
    const d = soma(dia, i)
    const pd = diaDoPlano(m, d)
    const dd = idsDoDia(pd.dia)
    const titulos = (['treino', 'mente', 'rede', 'melhoria'] as const).map(slot => {
      const x = nomes.get(dd[slot])
      return x ? `• ${x.titulo}` : null
    }).filter(Boolean) as string[]
    const fase = FASES.find(f => pd.dia >= f.de && pd.dia <= f.ate)
    linhas.push(
      'BEGIN:VEVENT',
      `UID:missao-${m.id}-${ymd(d)}@morethanmoney.pt`,
      `DTSTAMP:${carimbo()}Z`,
      `DTSTART;VALUE=DATE:${ymd(d)}`,
      `DTEND;VALUE=DATE:${ymd(soma(d, 1))}`,
      `SUMMARY:${ics(`Missão · dia ${pd.dia} de ${DIAS_PLANO}`)}`,
      `DESCRIPTION:${ics(`Fase ${fase?.n ?? ''} · ${fase?.nome ?? ''}\n\n${titulos.join('\n')}\n\nAbre a app Missão para registar as missões.`)}`,
      `URL:${origem}/ricardogarcia/app`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  linhas.push('END:VCALENDAR')
  return linhas.join('\r\n') + '\r\n'
}
