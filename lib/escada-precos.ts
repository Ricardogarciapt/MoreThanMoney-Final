/**
 * A escada de preços da MoreThanMoney — a ÚNICA fonte dos números que o funil anuncia.
 *
 * Os preços estavam escritos à mão em cinco guiões diferentes (o /premium do bot, o antigo
 * closer do ManyChat — retirado a 04/10/2026 —, o cérebro do funil do Telegram, o closer das DMs
 * do Instagram e o desenhador de
 * funis do admin). Nenhum deles sabia dos outros: o desenhador de funis ainda dizia «300 $»
 * meses depois de o depósito mínimo ter passado a 350 — exactamente o incidente que o
 * `MIN_DEPOSIT` já tinha obrigado a resolver uma vez.
 *
 * Um preço anunciado por um guião e cobrado por outro não dá erro nenhum: dá um lead que se
 * sente enganado no momento em que chega ao pagamento. Por isso o número vive aqui e os textos
 * leem-no; quem quiser mudar o preço muda-o num sítio.
 *
 * O depósito da corretora NÃO se repete aqui — reexporta-se de `broker/deposito-minimo`, o mesmo
 * número que a validação do `telegram-broker-gate` lê. Duas constantes com o mesmo nome divergem no dia em que alguém muda
 * uma delas.
 */
import { MIN_DEPOSIT } from '@/lib/broker/deposito-minimo'
export { MIN_DEPOSIT }

/** Formata um valor em euros à portuguesa (vírgula decimal, sem casas quando é redondo). */
function eur(valor: number): string {
  return `${String(valor).replace('.', ',')}€`
}

// ───────────────────────── os degraus, por ordem de subida ─────────────────────────

export const MEMBRO_MENSAL_EUR = 35
/**
 * O pack Membro SAIU DA VENDA (anúncio do Ricardo à comunidade, 17/12/2026; efeito em janeiro).
 * Quem já tem o pack mensal ou anual ativo mantém as condições e os upgrades: o preço continua a
 * existir no Stripe e na Apple para as renovações, só deixa de se oferecer a quem entra.
 * Fica tudo no Premium de 65 €/mês; a rota barata passa a ser o {@link NOME_FOUNDER}.
 */
export const MEMBRO_A_VENDA = false
export const PREMIUM_MENSAL_EUR = 65

/**
 * MTM FOUNDER (17/12/2026): 35 €/mês com acesso a tudo o que o Premium tem, mais Mentoria VIP,
 * para quem tem conta numa corretora parceira (PU Prime ou TradeQuo, aberta pelo nosso link) com
 * pelo menos {@link MIN_DEPOSIT} € lá dentro, SEMPRE. Substitui o «Premium grátis enquanto
 * financiado» da rota corretora. Os acessos continuam a ser os do Premium (plano `mtm_founder_monthly`
 * → `premium` em `normalizeSubscriptionPlan`); a Mentoria VIP é acompanhamento, não um gate.
 *
 * Não confundir com o cupão MTMFOUNDER nem com o Elite anual ({@link NOME_DEGRAU_TOPO}).
 */
export const FOUNDER_MENSAL_EUR = 35
export const NOME_FOUNDER = 'MTM Founder'
export const FOUNDER_PLAN_ID = 'mtm_founder_monthly'
export const FOUNDER_HREF = '/founder'
/** Corretoras parceiras da rota corretora / Founder, em pé de igualdade (decisão de 3/12). */
export const CORRETORAS_PARCEIRAS = ['PU Prime', 'TradeQuo'] as const

/**
 * Valor de referência de cada oferta incluída no Premium, nas palavras do Ricardo (17/12/2026).
 * São preços de tabela das peças em separado, não resultados: servem para mostrar o que o plano junta.
 */
export const OFERTAS_PREMIUM: { nome: string; valor: string; nota?: string }[] = [
  { nome: 'App MTM System + MTM Auto', valor: '35 € + 25 €/mês', nota: 'aulas, cursos, mentor IA e a conta da corretora ligada' },
  { nome: 'MTM Charts', valor: '85 €/mês', nota: 'gráficos profissionais, ligas qualquer conta e negoceias direto' },
  { nome: 'Todos os scanners no Scanner ao Vivo', valor: '35 €/mês' },
  { nome: 'Apps de Marca Pessoal e UGC', valor: '15 €/mês' },
  { nome: 'Marketplace', valor: 'até 80 % da venda', nota: 'recomendas produtos e recebes a comissão' },
  { nome: 'Treino de Liderança IB', valor: '127 €' },
  { nome: 'Comunidade e cursos MTM', valor: '310 €' },
]
export const OFERTAS_VALOR_RESUMO = '195 €/mês em ferramentas + 437 € em formação'
/** Oferta de entrada do Premium (ativar já, sem trial): só o 1º mês. Vive no Stripe como INTRO_PREMIUM_35. */
export const PREMIUM_1O_MES_EUR = 35
/**
 * 17/12/2026 (Ricardo, cartão): o Premium é 65 € desde o 1.º mês. A promoção do 1.º mês a 35 € sai,
 * para os 35 € serem só do MTM Founder. Pôr `true` volta a aplicar o cupão no «ativar já».
 */
export const PROMO_1O_MES_ATIVA = false
/** O degrau de cima, anual. planId `elite_annual` (ver {@link NOME_DEGRAU_TOPO}). */
export const TOPO_ANUAL_EUR = 597
/**
 * Degraus de ENTRADA (pagamento único, 23/11/2026 — estudo da escada): o salto do grátis para uma
 * mensalidade era o único caminho, e em 4.173 leads houve 2 vendas. Estes dois produtos já
 * existiam e já cobram; passam a ser o primeiro passo pago a seguir ao íman.
 *  • «O Método Frio» + 7 dias de acompanhamento — preço em `marketplace_produtos` (slug o-metodo-frio).
 *  • Desafio MTM Funded Launch 10K, conta SIMULADA — `mtm_funded_programs.launch-10k-2f`, um por pessoa.
 * Se o preço mudar na base, muda aqui também (a guarda escada-caminhos não o lê da base).
 */
export const ENTRADA_LER_EUR = 5
export const ENTRADA_PRATICAR_EUR = 10
export const SLUG_ENTRADA_PRATICAR = 'launch-10k-2f'

/**
 * A escada do dono a 23/11/2026: grátis → Premium 65 €/mês (com a comunidade privada) → Bootcamp de
 * Trading completo 310 € (compra única, NÃO está no Premium) → Mentoria Privada MTM 2.000 €.
 * O Bootcamp vive no marketplace (`marketplace_produtos.bootcamp-morethanmoney`, 31000 cents).
 * A mentoria é high-ticket: fecha-a o Ricardo numa chamada (`regras-fecho.ts`), não há checkout.
 */
export const BOOTCAMP_PRECO_EUR = 310
export const BOOTCAMP_HREF = '/marketplace/bootcamp-morethanmoney'
export const MENTORIA_PRIVADA_EUR = 2000
export const MENTORIA_HREF = '/mentoria'

/** O bónus que a corretora dá sobre o depósito, em percentagem (mínimo e máximo, 17/12/2026). */
export const BONUS_DEPOSITO_PCT = 100
export const BONUS_DEPOSITO_MAX_PCT = 150

/**
 * O NOME do degrau de cima, como o cliente o lê.
 *
 * O dono pediu-o a 2026-09-24 como «o fundador anual 597€», e ao ser-lhe mostrada a colisão
 * decidiu: «podes usar o nome existente do pack». Fica <b>Elite</b> — que é como o produto se
 * chama no Stripe («Pack Elite — Anual») desde 4d7a37dc, quando foi renomeado DE «Fundador»
 * PARA «Elite» exactamente por isto: «Fundador» está reservado para os cupões e para o cohort
 * de acesso grátis concedido (a campanha de 31/08 ainda lhe chama isso em
 * `lib/broadcast-emails.ts`), e «estatuto Fundador vitalício» é um PERK dentro do Elite, não o
 * nome do pacote.
 *
 * Dois produtos com o mesmo nome e direitos diferentes é vender uma coisa e entregar outra.
 */
export const NOME_DEGRAU_TOPO = 'Elite'

export const PRECO_MEMBRO = `${eur(MEMBRO_MENSAL_EUR)}/mês`
export const PRECO_PREMIUM = `${eur(PREMIUM_MENSAL_EUR)}/mês`
export const PRECO_PREMIUM_1O_MES = eur(PREMIUM_1O_MES_EUR)
export const PRECO_TOPO = `${eur(TOPO_ANUAL_EUR)}/ano`
export const PRECO_FOUNDER = `${eur(FOUNDER_MENSAL_EUR)}/mês`
export const PRECO_BOOTCAMP = eur(BOOTCAMP_PRECO_EUR)
export const PRECO_MENTORIA = '2.000€'

/**
 * O bónus da PU Prime, nas palavras do dono (2026-09-24):
 *
 *   «o bónus de 100% acumula, é só para o Fundador ou clientes diretos na pu prime com deposito
 *   minimo de 350$»
 *
 * Três coisas, e só estas três — não há tecto, prazo nem escalões porque ele não os deu:
 *  • ACUMULA: não substitui nem anula nada do que já existe. Quem tem direito às duas coisas
 *    fica com as duas.
 *  • Tem DOIS caminhos, e só dois: ser {@link NOME_DEGRAU_TOPO}, ou ser cliente directo na PU
 *    Prime (conta aberta pelo nosso link) com depósito mínimo de {@link MIN_DEPOSIT} $.
 *  • Fora destes dois casos não há bónus. Escrever «só para quem é do degrau de cima» esconde
 *    metade das pessoas que têm direito; escrever «para toda a gente» promete a quem não tem.
 */
export const BONUS_PUPRIME_PCT = BONUS_DEPOSITO_PCT
export const BONUS_PUPRIME_TITULO = `Bónus da corretora — ${BONUS_PUPRIME_PCT}% a ${BONUS_DEPOSITO_MAX_PCT}% sobre o teu depósito`

/**
 * O plano do degrau de cima no Stripe. O preço EXISTE e está ligado: produto LIVE
 * `prod_UvZtjsvWzgR99U`, preço `price_1Tvik0B0TQE8czM3sKsCDYQR` (597 EUR/ano recorrente), com
 * `STRIPE_PRICE_ELITE_ANNUAL` em Production e Preview na Vercel. Não aparece no `.env.local`,
 * o que faz parecer localmente que falta — não falta.
 */
export const TOPO_PLAN_ID = 'elite_annual'

/**
 * A página onde o cliente compra o degrau de cima.
 *
 * A coluna do Elite tinha saído do /upgrade em f36aeeb8 (20/08, «Elite retirado da oferta») e,
 * enquanto esteve fora, este valor era `null` de propósito: dar um link para uma página onde o
 * pacote não está é perder o lead no único momento em que ele já tinha decidido pagar. **Voltou a
 * 24/09** (pedido do dono), com o preço a vir daqui em vez de escrito no JSX — que foi o que fez
 * a página anunciar 50€/mês para um pacote de 597€/ano até 21/07.
 *
 * O checkout é o mesmo dos outros packs: POST /api/stripe/create-checkout-session com
 * `planId: 'elite_annual'`. Exige sessão iniciada, por isso o /upgrade trata do resto.
 *
 * Se `STRIPE_PRICE_ELITE_ANNUAL` faltar, a coluna não se desenha e este link leva a uma página
 * sem ela — mas essa variável está em Production e em Preview, e a página é `force-dynamic` para
 * a ler a cada pedido em vez de a congelar no build.
 */
export const TOPO_LINK_PAGAMENTO: string | null = '/upgrade'

// ───────────────────────── a escada escrita, para os guiões ─────────────────────────

/**
 * A escada numa linha, para os prompts dos closers (IA).
 *
 * A ordem é a ordem de venda (docs/mtm-sales-brain.md): Membro primeiro, o degrau anual no topo,
 * e a rota da corretora no fim — nunca a abrir, porque não se lidera com o grátis.
 */
export function escadaNumaLinha(): string {
  return (
    `ESCADA (anúncio do Ricardo, 17/12; o pack Membro de ${PRECO_MEMBRO} JÁ NÃO SE VENDE, quem o tem ativo mantém): grátis → ` +
    `Premium ${PRECO_PREMIUM} com TUDO incluído (${OFERTAS_PREMIUM.map((o) => o.nome).join(', ')}; valor de referência ${OFERTAS_VALOR_RESUMO}) → ` +
    `Bootcamp de Trading completo ${PRECO_BOOTCAMP} (compra única; NÃO está incluído no Premium) → ` +
    `Mentoria Privada MTM ${PRECO_MENTORIA} (high-ticket, fecha-a o Ricardo numa chamada) · ` +
    `ROTA CORRETORA = ${NOME_FOUNDER} ${PRECO_FOUNDER}: conta numa corretora parceira (${CORRETORAS_PARCEIRAS.join(' ou ')}) com pelo menos ${MIN_DEPOSIT} € lá, SEMPRE → acesso a tudo + Mentoria VIP, ` +
    `mais o bónus de depósito de ${BONUS_DEPOSITO_PCT}% a ${BONUS_DEPOSITO_MAX_PCT}% da corretora · ` +
    `alternativas: ${NOME_DEGRAU_TOPO} ${PRECO_TOPO} (o Premium pago ao ano) · ${entradaNumaLinha()}`
  )
}

/**
 * Os degraus de entrada numa linha (pagamento único). Entram na escada dos prompts para a IA os
 * oferecer a quem recusa a mensalidade, em vez de deixar a conversa morrer no «agora não».
 */
export function entradaNumaLinha(): string {
  return (
    `degrau de ENTRADA, pagamento único, para quem recusa a mensalidade: «O Método Frio» + 7 dias de acompanhamento ${eur(ENTRADA_LER_EUR)} ` +
    `(morethanmoney.pt/ebooks/o-metodo-frio) ou Desafio MTM Funded Launch 10K em conta SIMULADA ${eur(ENTRADA_PRATICAR_EUR)} ` +
    `(morethanmoney.pt/mtmfunded/checkout?programa=${SLUG_ENTRADA_PRATICAR}; sem dinheiro real em risco)`
  )
}

/** A regra do bónus numa linha, para os prompts dos closers (IA). */
export function bonusNumaLinha(): string {
  return (
    `${BONUS_PUPRIME_TITULO}: dá-o a corretora parceira (${CORRETORAS_PARCEIRAS.join(' ou ')}) a quem abre conta pelo nosso link e deposita pelo menos ${MIN_DEPOSIT} €; ` +
    `acumula com tudo o resto. Com esse saldo mantido, a pessoa pode ser ${NOME_FOUNDER} (${PRECO_FOUNDER}). Não prometas percentagem exata: varia entre ${BONUS_DEPOSITO_PCT}% e ${BONUS_DEPOSITO_MAX_PCT}% e as condições são da corretora.`
  )
}

/**
 * A escada em HTML, um degrau por linha — é o corpo do /premium do bot.
 *
 * Fica aqui, e não no comando, para o texto do funil e o dos closers não poderem divergir.
 */
export function escadaEmLinhas(): string {
  return (
    `👑 <b>Premium · ${PRECO_PREMIUM}</b> — tudo incluído: app MTM System + MTM Auto, MTM Charts, todos os scanners ao vivo, apps de Marca Pessoal e UGC, marketplace (até 80% da venda), Treino de Liderança IB e a comunidade com os cursos.\n` +
    `🏆 <b>${NOME_FOUNDER} · ${PRECO_FOUNDER}</b> — acesso a tudo + Mentoria VIP, se tens conta numa corretora parceira (${CORRETORAS_PARCEIRAS.join(' ou ')}) com pelo menos ${MIN_DEPOSIT} € lá, sempre.\n` +
    `🎓 <b>Bootcamp de Trading · ${PRECO_BOOTCAMP}</b> — o curso completo, compra única (não está incluído no Premium).\n` +
    `🤝 <b>Mentoria Privada MTM · ${PRECO_MENTORIA}</b> — o Método MTM com acompanhamento pessoal do Ricardo. Fecha-se numa chamada.\n` +
    `🏅 <b>${NOME_DEGRAU_TOPO} · ${PRECO_TOPO}</b> — o Premium pago ao ano, com estatuto VIP.\n` +
    `🎟️ <b>Primeiro passo de pagamento único</b> (para quem ainda não quer mensalidade): «O Método Frio» + 7 dias de acompanhamento · ${eur(ENTRADA_LER_EUR)}, ou o Desafio MTM Funded Launch 10K em conta simulada · ${eur(ENTRADA_PRATICAR_EUR)}.`
  )
}

/**
 * O bónus em HTML, para as mensagens do funil.
 *
 * Fica numa linha SÓ SUA, a seguir aos degraus e à rota da corretora, de propósito: colado ao
 * degrau de cima lia-se como perk exclusivo dele, e colado à rota dos {@link MIN_DEPOSIT}$ lia-se
 * como se bastasse depositar. São dois caminhos para a mesma coisa, e é assim que tem de sair.
 */
export function bonusEmLinhas(): string {
  return (
    `🎁 <b>${BONUS_PUPRIME_TITULO}</b> — dá-o a corretora parceira a quem abre conta pelo nosso link com ` +
    `<b>depósito mínimo de ${MIN_DEPOSIT} €</b>. Acumula com o resto (condições da corretora).`
  )
}

/**
 * A frase que um closer diz sobre ONDE se compra o degrau de cima.
 *
 * Existe por causa de um desencontro que durou até 25/09: o closer das DMs do Instagram e o do
 * funil do Telegram traziam os preços daqui, mas escreviam à mão a parte que decide a venda — e
 * escreviam-na ao contrário um do outro. O do Telegram ainda dizia «não dês link de pagamento:
 * esse fecho é com o Ricardo», herdado dos 35 dias (20/08→24/09) em que o pacote esteve mesmo
 * fora do /upgrade. Recusar fechar uma venda que já se pode fechar não dá erro nenhum: dá um
 * lead que já tinha decidido pagar e fica à espera de um humano que pode nunca aparecer.
 *
 * Por isso a frase vive aqui, ao lado do {@link TOPO_LINK_PAGAMENTO} que a decide. Quando o link
 * é `null` — o pacote está fora de venda, como esteve — a frase diz-se sozinha ao contrário, e
 * os dois guiões mudam juntos em vez de um deles ficar para trás.
 */
export function ondeComprarTopoNumaLinha(): string {
  return TOPO_LINK_PAGAMENTO
    ? `JÁ se compra no site, em ${TOPO_LINK_PAGAMENTO} — manda esse link quando a pessoa quiser fechar, e não inventes outro.`
    : `NÃO se compra sozinho no site neste momento: esse fecho é com o Ricardo. Não inventes link de pagamento.`
}
