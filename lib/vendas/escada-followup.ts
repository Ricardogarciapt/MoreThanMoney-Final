/**
 * O FOLLOW-UP DO TELEGRAM EMPURRA SEMPRE O PRÓXIMO PASSO PAGO — nunca o grátis.
 *
 * Decisão do dono (06/10, F4), pela escada da casa (memória «funil escada»): NÃO se lidera com
 * grátis. Membro 35€/mês → abrir conta PU Prime e depositar → aí o Premium e os grupos de sinais
 * ficam incluídos. O teste grátis da app deixou de ser o que o follow-up oferece: era o isco que
 * matava a venda.
 *
 * Cada lead recebe o próximo degrau PAGO que ainda não deu. O `?ag=` é o do agente dono dessa
 * oferta: AG-FORMACAO para o Membro (a Vendedora vende os packs). Para a corretora não há agente
 * próprio em `lib/agentes/codigos.ts`, por isso fica também AG-FORMACAO — quando houver, troca-se
 * a linha em `AGENTE_DO_PASSO` e a guarda continua a provar o resto.
 *
 * Puro: a guarda (`escada-followup.check.ts`) prova que nenhum texto oferece algo grátis como
 * passo principal.
 */
import { AG, linkAssinado } from '@/lib/agentes/codigos'
import { MIN_DEPOSIT, NOME_FOUNDER, PRECO_FOUNDER, PRECO_PREMIUM } from '@/lib/escada-precos'
import { porta } from '@/lib/escada-caminhos'
const SITE_FU = 'https://www.morethanmoney.pt'

export type PassoPago = 'membro' | 'corretora'

export interface EstadoDoLead {
  /** Tem pack Membro (ou acima) activo, pelo perfil ligado ao email do lead. */
  ehMembro: boolean
  /** Já mandou o UID da corretora (abriu conta). */
  temContaCorretora: boolean
  /** O depósito já foi validado (Premium concedido pelo broker-gate). */
  depositoValidado: boolean
}

/** O próximo degrau pago, ou `null` quando já subiu a escada toda (não há follow-up a fazer). */
export function proximoPassoPago(e: EstadoDoLead): PassoPago | null {
  if (e.depositoValidado) return null
  if (!e.ehMembro && !e.temContaCorretora) return 'membro'
  return 'corretora'
}

export const AGENTE_DO_PASSO: Readonly<Record<PassoPago, string>> = Object.freeze({
  membro: AG.FORMACAO,
  corretora: AG.FORMACAO,
})

/** O link do passo, já assinado. `/register?plano=membro` abre directamente o pack pago. */
export function linkDoPasso(passo: PassoPago): string {
  return passo === 'membro'
    ? linkAssinado('/register?plan=premium', AGENTE_DO_PASSO.membro)
    : linkAssinado('/abrir-conta', AGENTE_DO_PASSO.corretora)
}

/**
 * O texto de cada toque. Quatro toques (16/11: no dia, +24 h, +48 h, +72 h), sem pressão inventada, sem lucro prometido, sem euros de
 * resultado. O preço do Membro diz-se (é o que se vende); o Premium aparece como o que o
 * depósito DESBLOQUEIA, nunca como oferta grátis.
 */
export function textoDoToque(passo: PassoPago, toque: number, primeiroNome?: string | null): string {
  const ola = primeiroNome ? `${primeiroNome}, ` : ''
  const link = linkDoPasso(passo)
  // Último toque: o degrau de entrada (pagamento único) para quem recusa — lib/escada-caminhos.ts.
  const ler = porta('entrada_ler')
  const desafio = porta('entrada_praticar')
  if (passo === 'membro') {
    if (toque <= 1) {
      return `Ei ${primeiroNome || ''} 👋 fiquei a pensar na tua mensagem. O próximo passo é entrar no Premium (${PRECO_PREMIUM}), que agora tem tudo: apps, scanners, MTM Charts, formação, sessões ao vivo e a comunidade, com cada sinal mostrado do início ao fim em pips e percentagem. Entras aqui 👉 ${link}`.replace('Ei  👋', 'Ei 👋')
    }
    if (toque === 2) {
      return `${ola}quem entra no Premium começa logo pelas sessões desta semana. São ${PRECO_PREMIUM} e cancelas quando quiseres. Se tiveres conta numa corretora parceira com ${MIN_DEPOSIT} €, pagas só ${PRECO_FOUNDER} como ${NOME_FOUNDER}. Queres que te guie no registo? 👉 ${link}`
    }
    if (toque === 3) {
      return `${ola}uma pergunta só: o que te está a travar — o preço, o tempo, ou não saberes se é para ti? Diz-me e eu respondo-te com franqueza. Se já estiveres decidido, é aqui 👉 ${link}`
    }
    return `${ola}não te volto a chatear com isto 🙏 Se quiseres avançar, o Premium está aqui: ${link}. Se ainda não for altura de mensalidade, há um primeiro passo de pagamento único: ${ler.titulo} 👉 ${SITE_FU}${ler.href}. Fico por aqui para qualquer dúvida.`
  }
  if (toque <= 1) {
    return `${ola}o passo seguinte é abrir a tua conta na PU Prime e depositar a partir de ${MIN_DEPOSIT} € — com a conta validada e esse saldo mantido, tens acesso a tudo como ${NOME_FOUNDER} (${PRECO_FOUNDER}), além do bónus da corretora. Abres aqui 👉 ${link}`
  }
  if (toque === 3) {
    return `${ola}uma dúvida comum: o depósito fica na TUA conta, em teu nome, numa corretora regulada — a MTM não toca no teu dinheiro. Só deves depositar o que podes arriscar, porque trading tem risco. Se tiveres dúvidas, pergunta-me aqui. Abres em 👉 ${link}`
  }
  if (toque === 2) {
    return `${ola}ficou a faltar a conta na corretora. É o que desbloqueia o Premium e os sinais. Abres em 2 minutos 👉 ${link} e depois mandas-me o UID aqui.`
  }
  return `${ola}vou deixar-te à vontade 🙏 Quando quiseres desbloquear o Premium, abre a conta aqui: ${link} e manda-me o UID. Se primeiro quiseres treinar sem arriscar o teu dinheiro: ${desafio.titulo} 👉 ${SITE_FU}${desafio.href}`
}

/** Palavras que fariam de um follow-up uma oferta grátis. A guarda proíbe-as. */
export const PALAVRAS_DE_GRATIS = /gr[áa]tis|gratuit|\btrial\b|\bfree\b|teste\b|sem cart[ãa]o|(?<![\d,.])0\s*€/i
